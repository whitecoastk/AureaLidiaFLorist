// Cuentas de clientes, opcionales y sin contraseñas: se entra con un código de un solo uso por correo o con Google.
// Guardan direcciones, fechas importantes y sesiones. Los pedidos siguen en la hoja; aquí solo se buscan por correo verificado.
import crypto from 'node:crypto';
import {HttpError} from './http.mjs';
import {EMAIL,single} from './order-input.mjs';
import {zoneKey} from './shipping.mjs';
import {codeMail} from './customer-mail.mjs';

const MINUTE=60000,HOUR=60*MINUTE,DAY=24*HOUR;
const CODE_LIFE=10*MINUTE,ATTEMPTS=5,SESSION_LIFE=12*HOUR,REMEMBERED_LIFE=30*DAY;
// Topes de códigos: por correo en 15 minutos y en un día, y de toda la tienda en un día (Gmail limita los envíos).
const RECENT=3,PER_DAY=10,STORE_PER_DAY=150;
const MAX={address:10,date:20};
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
const sha=text=>crypto.createHash('sha256').update(text).digest('hex');
const secret=()=>crypto.randomBytes(32).toString('base64url');
const accountId=email=>sha('cuenta:'+email);
const invalid=(field,message='Revisa los datos.')=>{throw new HttpError(400,message,field);};

function only(item,fields){
  if(!item||typeof item!=='object'||Array.isArray(item)||!Object.keys(item).every(key=>key==='id'||fields.includes(key)))invalid(undefined);
}
function parseAddress(item,{zones}){
  only(item,['label','recipient','street','neighborhood','postalCode','zone']);
  const label=single(item.label??'','label',0,40),recipient=single(item.recipient,'recipient',2,100),street=single(item.street,'street',5,150),neighborhood=single(item.neighborhood,'neighborhood',2,100);
  if(typeof item.postalCode!=='string'||!/^\d{5}$/.test(item.postalCode))invalid('postalCode');
  const zone=single(item.zone??'','zone',0,60);
  if(zone&&zones.length&&!zones.includes(zone))invalid('zone');
  return {label,recipient,street,neighborhood,postalCode:item.postalCode,zone};
}
function parseDate(item){
  only(item,['title','day','month','remind']);
  const title=single(item.title,'title',1,60),{day,month,remind}=item;
  // 2028 es bisiesto: el 29 de febrero se acepta.
  if(!Number.isInteger(day)||!Number.isInteger(month)||month<1||month>12||day<1||day>new Date(Date.UTC(2028,month,0)).getUTCDate())invalid('day');
  if(typeof remind!=='boolean')invalid('remind');
  return {title,day,month,remind};
}
const LISTS={address:'addresses',date:'dates'};
const sameAddress=(a,b)=>['recipient','street','postalCode'].every(field=>zoneKey(a[field])===zoneKey(b[field]));

export function createAccounts({docs,mailer,google=null,orders,catalog,core,appSecret,now=Date.now,log=()=>{}}){
  const locks=new Map();
  let lastSweep=-Infinity;
  // Una operación a la vez por código o cuenta. Vive en memoria: el servicio corre con una sola instancia.
  function withLock(id,task){
    const run=(locks.get(id)||Promise.resolve()).then(task,task),tail=run.catch(()=>{});
    locks.set(id,tail);tail.then(()=>{if(locks.get(id)===tail)locks.delete(id);});
    return run;
  }

  // ---- Entrar ----
  // Cuenta un envío si todavía cabe. Se guarda en la base para que reiniciar el servidor no lo ponga en cero.
  const allow=(id,{perDay,recent=Infinity})=>withLock('envios '+id,async()=>{
    const time=now(),times=((await docs.get('envios',id))?.data.times||[]).filter(sent=>time-sent<DAY);
    if(times.length>=perDay||times.filter(sent=>time-sent<15*MINUTE).length>=recent)return false;
    await docs.set('envios',id,{times:[...times,time]},{expiresAt:time+DAY});
    return true;
  });
  const codeHash=(id,code)=>crypto.createHmac('sha256',appSecret).update('codigo:'+id+':'+code).digest('hex');

  async function requestCode({email:given}){
    const email=typeof given==='string'?given.trim().toLowerCase():'';
    if(email.length>254||!EMAIL.test(email))invalid('email','Escribe un correo electrónico válido.');
    if(!await allow(accountId(email),{perDay:PER_DAY,recent:RECENT}))throw new HttpError(429,'Ya enviamos varios códigos a ese correo.','wait');
    if(!await allow('tienda',{perDay:STORE_PER_DAY}))throw new HttpError(503,'Por hoy no podemos enviar más códigos.','closed');
    const request=secret(),id=sha(request),code=String(crypto.randomInt(1000000)).padStart(6,'0');
    await docs.set('codigos',id,{email,hash:codeHash(id,code),attempts:0},{expiresAt:now()+CODE_LIFE});
    try{await mailer.send({to:email,...codeMail(code)});}
    catch(error){log(error);await docs.remove([['codigos',id]]).catch(log);throw new HttpError(503,'No pudimos enviar el correo.','mail');}
    return {request};
  }

  async function enter({request,code,remember=false}){
    if(typeof request!=='string'||!TOKEN.test(request)||typeof code!=='string'||!/^\d{6}$/.test(code))invalid('code','Escribe los 6 números del código.');
    const id=sha(request);
    const email=await withLock('codigo '+id,async()=>{
      const doc=await docs.get('codigos',id),expired=()=>{throw new HttpError(400,'El código venció.','expired');};
      if(!doc||doc.expiresAt<=now())expired();
      const {data}=doc,right=crypto.timingSafeEqual(Buffer.from(data.hash),Buffer.from(codeHash(id,code)));
      // Se descarta al acertar o al agotar los intentos; si no, el intento se guarda antes de responder.
      if(right||data.attempts+1>=ATTEMPTS)await docs.remove([['codigos',id]]);
      else await docs.set('codigos',id,{...data,attempts:data.attempts+1},{expiresAt:doc.expiresAt});
      if(right)return data.email;
      if(data.attempts+1>=ATTEMPTS)expired();
      throw new HttpError(400,'El código no coincide.','wrong_code');
    });
    return open(email,remember);
  }
  async function enterWithGoogle({credential,remember=false}){
    if(!google)throw new HttpError(404,'No encontrado.');
    return open((await google.verify(credential)).email,remember);
  }

  async function open(email,remember){
    const id=accountId(email),session=secret();
    await withLock(id,async()=>{
      if(!await docs.get('cuentas',id))await docs.set('cuentas',id,{email,createdAt:now(),addresses:[],dates:[]});
      // En la base solo queda la huella de la sesión: quien la leyera no podría usarla.
      await docs.set('sesiones',sha(session),{},{owner:id,expiresAt:now()+(remember===true?REMEMBERED_LIFE:SESSION_LIFE)});
    });
    if(now()-lastSweep>HOUR)sweep().catch(log);
    return {session,email};
  }
  async function sweep(){
    lastSweep=now();
    for(const kind of ['codigos','sesiones','envios'])await docs.remove((await docs.expired(kind,lastSweep)).map(id=>[kind,id]));
  }

  async function authenticate(session){
    const refuse=()=>{throw new HttpError(401,'Tu sesión terminó.','session');};
    if(typeof session!=='string'||!TOKEN.test(session))refuse();
    const doc=await docs.get('sesiones',sha(session));
    if(!doc||doc.expiresAt<=now())refuse();
    return doc.owner;
  }
  async function load(id){
    const doc=await docs.get('cuentas',id);
    if(!doc)throw new HttpError(401,'Tu sesión terminó.','session');
    return doc.data;
  }

  // ---- Dentro de la cuenta ----
  const zoneNames=()=>catalog.get().then(data=>data.zones.map(zone=>zone.name),error=>{log(error);return [];});
  async function view({session}){
    const account=await load(await authenticate(session));
    // orders null: la hoja no respondió. Lo demás de la cuenta se puede seguir usando.
    const [history,zones]=await Promise.all([orders.forEmail(account.email).catch(error=>{log(error);return {orders:null,contact:null};}),zoneNames()]);
    return {email:account.email,addresses:account.addresses,dates:account.dates,...history,zones};
  }

  async function change(session,kind,edit){
    const list=LISTS[Object.hasOwn(LISTS,String(kind))?kind:''];
    if(!list)invalid(undefined);
    const id=await authenticate(session);
    return withLock(id,async()=>{
      const account=await load(id);
      const next={...account,[list]:edit(account[list])};
      await docs.set('cuentas',id,next);
      return {[list]:next[list]};
    });
  }
  async function save({session,kind,item}){
    const parsed=kind==='address'?parseAddress(item,{zones:await zoneNames()}):kind==='date'?parseDate(item):null;
    return change(session,kind,list=>{
      const same=item.id===undefined?list.find(entry=>kind==='address'&&sameAddress(entry,parsed)):list.find(entry=>entry.id===item.id);
      if(same)return list.map(entry=>entry===same?{id:same.id,...parsed}:entry);
      if(item.id!==undefined)throw new HttpError(404,'No encontramos ese dato en tu cuenta.');
      if(list.length>=MAX[kind])invalid('full','Llegaste al máximo.');
      return [...list,{id:crypto.randomBytes(8).toString('hex'),...parsed}];
    });
  }
  const discard=({session,kind,id})=>change(session,kind,list=>list.filter(entry=>entry.id!==id));

  // Arreglos de un pedido anterior que hoy se pueden comprar. Precio y envío los calcula el carrito, como siempre.
  async function repeat({session,order:id}){
    const account=await load(await authenticate(session));
    const order=(await orders.forEmail(account.email)).orders.find(entry=>entry.order===id);
    if(!order)throw new HttpError(404,'No encontramos ese pedido.');
    let data;try{data=await catalog.get();}catch{}
    if(!data||data.stale)throw new HttpError(503,'Catálogo no disponible.');
    const items=new Map(),missing=[];
    for(const {quantity,name} of order.items){
      const product=data.products.find(entry=>zoneKey(entry.name)===zoneKey(name)&&core.canBuy(entry));
      if(product)items.set(product.id,Math.min(10,(items.get(product.id)||0)+(quantity||1)));else missing.push(name);
    }
    return {items:[...items].map(([productId,quantity])=>({id:productId,quantity})),missing};
  }

  // ---- Salir ----
  async function leave({session,everywhere=false}){
    let id;try{id=await authenticate(session);}catch(error){if(error.status===401)return {ok:true};throw error;}
    await docs.remove(everywhere===true?(await docs.owned('sesiones',id)).map(key=>['sesiones',key]):[['sesiones',sha(session)]]);
    return {ok:true};
  }
  // Borra direcciones, fechas y sesiones. Los pedidos son registros de la venta y siguen en la hoja del negocio.
  async function erase({session,confirm}){
    if(confirm!==true)invalid('confirm','Confirma que quieres eliminar tu cuenta.');
    const id=await authenticate(session);
    return withLock(id,async()=>{
      await docs.remove([['cuentas',id],...(await docs.owned('sesiones',id)).map(key=>['sesiones',key])]);
      return {ok:true};
    });
  }

  return {requestCode,enter,enterWithGoogle,view,save,discard,repeat,leave,erase};
}
