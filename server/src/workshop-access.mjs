// Entrada al taller: un código de un solo uso al correo del propietario. Con cualquier otro correo la respuesta es idéntica
// y no se envía nada, para que nadie pueda averiguar cuál es.
// Quien ayuda entra con un enlace que crea el propietario: dice su nombre, su función y hasta qué día sirve.
import crypto from 'node:crypto';
import {HttpError} from './http.mjs';
import {EMAIL,single} from './order-input.mjs';
import {codeMail} from './customer-mail.mjs';
import {createLocks} from './locks.mjs';
import {parseDay,addDays} from './days.mjs';
import {stamp,parseStamp} from './orders-store.mjs';
import {zoneKey} from './shipping.mjs';

const MINUTE=60000,DAY=24*60*MINUTE,CODE_LIFE=10*MINUTE,ATTEMPTS=5,SESSION_LIFE=30*DAY;
const RECENT=4,PER_DAY=12; // Códigos en 15 minutos y en un día.
const TOKEN=/^[A-Za-z0-9_-]{43}$/,KEY=/^a\.[A-Za-z0-9_-]{43}$/; // El prefijo dice dónde buscar cada llave.
const ROLES=['armar','repartir'],MAX_HELPERS=20,MAX_AHEAD=92;
const sha=text=>crypto.createHash('sha256').update(text).digest('hex');
const secret=()=>crypto.randomBytes(32).toString('base64url');

export function createWorkshopAccess({docs,mailer,owner,appSecret,now=Date.now,log=()=>{},settleMs=3000}){
  const email=owner.toLowerCase(),ownerId=sha('taller:'+email),withLock=createLocks();
  // Distinta de la de las cuentas de clientes: un código de un lado no sirve en el otro.
  const codeHash=(id,code)=>crypto.createHmac('sha256',appSecret).update('taller:'+id+':'+code).digest('hex');

  const allowed=()=>withLock('envios',async()=>{
    const time=now(),times=((await docs.get('envios',ownerId))?.data.times||[]).filter(sent=>time-sent<DAY);
    if(times.length>=PER_DAY||times.filter(sent=>time-sent<15*MINUTE).length>=RECENT)return false;
    await docs.set('envios',ownerId,{times:[...times,time]},{expiresAt:time+DAY});
    return true;
  });
  async function sendCode(request){
    if(!await allowed())return;
    const id=sha(request),code=String(crypto.randomInt(1000000)).padStart(6,'0');
    await docs.set('codigos',id,{taller:true,hash:codeHash(id,code),attempts:0},{expiresAt:now()+CODE_LIFE});
    await mailer.send({to:email,...codeMail(code,{taller:true})});
  }
  async function requestCode({email:given}){
    const typed=typeof given==='string'?given.trim().toLowerCase():'';
    if(typed.length>254||!EMAIL.test(typed))throw new HttpError(400,'Escribe un correo electrónico válido.','email');
    const request=secret();
    // Enviar un correo tarda: las dos respuestas esperan al menos settleMs, más de lo que suele tardar. Una falla se registra, pero no se le cuenta a quien pregunta.
    await Promise.all([typed===email?sendCode(request).catch(log):null,new Promise(resolve=>setTimeout(resolve,settleMs))]);
    return {request};
  }

  async function enter({request,code}){
    const refuse=()=>{throw new HttpError(400,'El código no coincide o ya venció.','wrong_code');};
    if(typeof request!=='string'||!TOKEN.test(request)||typeof code!=='string'||!/^\d{6}$/.test(code))refuse();
    const id=sha(request);
    await withLock('codigo '+id,async()=>{
      const doc=await docs.get('codigos',id);
      if(!doc||doc.data.taller!==true||doc.expiresAt<=now())refuse();
      const {data}=doc,right=crypto.timingSafeEqual(Buffer.from(data.hash),Buffer.from(codeHash(id,code)));
      if(right||data.attempts+1>=ATTEMPTS)await docs.remove([['codigos',id]]);
      else await docs.set('codigos',id,{...data,attempts:data.attempts+1},{expiresAt:doc.expiresAt});
      if(!right)refuse();
    });
    const session=secret();
    await docs.set('taller',sha(session),{role:'propietario',name:'Propietario'},{owner:ownerId,expiresAt:now()+SESSION_LIFE});
    sweep().catch(log);
    return {session};
  }
  async function sweep(){
    for(const kind of ['codigos','taller','accesos','guardados'])await docs.remove((await docs.expired(kind,now())).map(id=>[kind,id]));
  }

  async function authenticate(session){
    const refuse=()=>{throw new HttpError(401,'Tu sesión terminó.','session');};
    const kind=typeof session!=='string'?null:TOKEN.test(session)?'taller':KEY.test(session)?'accesos':null;
    if(!kind)refuse();
    const doc=await docs.get(kind,sha(session));
    if(!doc||doc.owner!==ownerId||doc.expiresAt<=now())refuse();
    return {role:doc.data.role,name:doc.data.name,until:doc.data.until??null};
  }
  async function leave({session,everywhere=false}){
    try{await authenticate(session);}catch(error){if(error.status===401)return {ok:true};throw error;}
    // El enlace de un ayudante sigue sirviendo hasta que venza o el propietario lo quite.
    if(KEY.test(session))return {ok:true};
    await docs.remove(everywhere===true?(await docs.owned('taller',ownerId)).map(id=>['taller',id]):[['taller',sha(session)]]);
    return {ok:true};
  }

  // ---- Ayudantes: solo el propietario llega aquí, lo comprueban las rutas ----
  async function helpers(){
    const list=await Promise.all((await docs.owned('accesos',ownerId)).map(async id=>({id,doc:await docs.get('accesos',id)})));
    return {helpers:list.filter(({doc})=>doc&&doc.expiresAt>now()).map(({id,doc:{data}})=>({id,name:data.name,role:data.role,until:data.until,at:data.at})).sort((a,b)=>a.at-b.at).map(({at,...helper})=>helper)};
  }
  async function invite(who,{name:given,role,until}){
    const refuse=(field,message)=>{throw new HttpError(400,message,field);},today=stamp(now()).slice(0,10);
    let name='';try{name=single(given,'name',2,40);}catch{}
    if(!name||zoneKey(name)==='propietario')refuse('name','Escribe el nombre de quien te ayuda, de 2 a 40 letras.');
    if(!ROLES.includes(role))refuse('role','Elige si va a armar o a repartir.');
    if(typeof until!=='string'||parseDay(until)!==until||until<today||until>addDays(today,MAX_AHEAD))refuse('until','Elige el último día, de hoy a tres meses.');
    return withLock('accesos',async()=>{
      if((await helpers()).helpers.length>=MAX_HELPERS)throw new HttpError(409,'Ya hay '+MAX_HELPERS+' accesos. Quita los que no uses.','many');
      // La llave se entrega una sola vez; aquí queda su huella. Vence cuando empieza el día siguiente.
      const key='a.'+secret(),id=sha(key);
      await docs.set('accesos',id,{name,role,until,at:now()},{owner:ownerId,expiresAt:parseStamp(addDays(until,1)+' 00:00:00')});
      return {helper:{id,name,role,until},key};
    });
  }
  async function revoke(who,{id}){
    if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))throw new HttpError(400,'Solicitud inválida.');
    if((await docs.get('accesos',id))?.owner===ownerId)await docs.remove([['accesos',id]]);
    return {ok:true};
  }
  return {requestCode,enter,authenticate,leave,helpers,invite,revoke};
}
