// Avisos al propietario que no deben repetirse en cada visita: uno al día por asunto.
// docs recuerda el envío entre reinicios del servidor; sin él, solo la memoria.
import {stamp} from './orders-store.mjs';

const RETRY_MS=3600000;
export function createDailyAlert({mailer,docs=null,now=Date.now,log=()=>{}}){
  const last=new Map();
  return async function alert(key,subject,text){
    const day=stamp(now()).slice(0,10),previous=last.get(key);
    if(previous&&(previous.day===day||now()-previous.at<RETRY_MS))return;
    const current={day:'',at:now()};last.set(key,current);
    try{
      if((docs?(await docs.get('avisos',key))?.data.day:'')!==day){
        await mailer.send({subject,text});
        current.day=day;
        await docs?.set('avisos',key,{day});
      }
      current.day=day;
    }catch(error){log(error);}
  };
}
