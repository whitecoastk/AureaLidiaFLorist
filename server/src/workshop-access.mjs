// Entrada al taller: un código de un solo uso al correo del propietario. Con cualquier otro correo la respuesta es idéntica
// y no se envía nada, para que nadie pueda averiguar cuál es.
import crypto from 'node:crypto';
import {HttpError} from './http.mjs';
import {EMAIL} from './order-input.mjs';
import {codeMail} from './customer-mail.mjs';
import {createLocks} from './locks.mjs';

const MINUTE=60000,DAY=24*60*MINUTE,CODE_LIFE=10*MINUTE,ATTEMPTS=5,SESSION_LIFE=30*DAY;
const RECENT=4,PER_DAY=12; // Códigos en 15 minutos y en un día.
const TOKEN=/^[A-Za-z0-9_-]{43}$/;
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
    for(const kind of ['codigos','taller','guardados'])await docs.remove((await docs.expired(kind,now())).map(id=>[kind,id]));
  }

  async function authenticate(session){
    const refuse=()=>{throw new HttpError(401,'Tu sesión terminó.','session');};
    if(typeof session!=='string'||!TOKEN.test(session))refuse();
    const doc=await docs.get('taller',sha(session));
    if(!doc||doc.owner!==ownerId||doc.expiresAt<=now())refuse();
    return {role:doc.data.role,name:doc.data.name};
  }
  async function leave({session,everywhere=false}){
    try{await authenticate(session);}catch(error){if(error.status===401)return {ok:true};throw error;}
    await docs.remove(everywhere===true?(await docs.owned('taller',ownerId)).map(id=>['taller',id]):[['taller',sha(session)]]);
    return {ok:true};
  }
  return {requestCode,enter,authenticate,leave};
}
