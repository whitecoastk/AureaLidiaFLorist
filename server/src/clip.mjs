// Cliente de la API de pagos de Clip (flujo del SDK de Checkout Transparente).
// Contrato tomado de developer.clip.mx el 16 de noviembre de 2026; pendiente de comprobar con credenciales de prueba.
import net from 'node:net';

const API='https://api.payclip.com/payments';
// Clip solo acepta IPv4 en location.ip («location.ip is invalid» con IPv6, comprobado en su API de prueba):
// una IPv4 escrita como IPv6 (::ffff:a.b.c.d, como la entrega Node) se convierte; una IPv6 real se omite.
const ipv4=value=>{const ip=String(value||'').replace(/^::ffff:/i,'');return net.isIP(ip)===4?ip:'';};
const STATUSES=['approved','rejected','cancelled','pending','authorized','refunded'];

// kind: 'invalid' (token o datos rechazados antes de cobrar) · 'config' (credenciales) · 'not_found' · 'unknown' (no se sabe si se cobró).
export class ClipError extends Error{
  constructor(kind,message){super(message);this.kind=kind;}
}

// La verificación 3D Secure se abre en un marco: solo se acepta una dirección HTTPS de los dominios de Clip.
export function safeActionUrl(value){
  if(typeof value!=='string')return null;
  try{
    const url=new URL(value);
    const host=url.hostname.toLowerCase();
    const trusted=['payclip.com','payclip.io','clip.mx'].some(domain=>host===domain||host.endsWith('.'+domain));
    return url.protocol==='https:'&&!url.username&&!url.password&&trusted?value:null;
  }catch{return null;}
}

function normalize(body){
  if(!body||typeof body!=='object'||typeof body.id!=='string'||!body.id||!STATUSES.includes(body.status))return null;
  const amount=Number(body.amount);
  return {
    id:body.id,status:body.status,code:typeof body.status_detail?.code==='string'?body.status_detail.code:'',
    amountCents:Number.isFinite(amount)?Math.round(amount*100):null,currency:typeof body.currency==='string'?body.currency:'',
    receipt:typeof body.receipt_no==='string'?body.receipt_no:'',reference:typeof body.external_reference==='string'?body.external_reference:'',
    actionUrl:safeActionUrl(body.pending_action?.url),
  };
}

export function createClip({apiKey,apiSecret='',fetcher=fetch}){
  const bearer='Bearer '+apiKey,basic=apiSecret?'Basic '+Buffer.from(apiKey+':'+apiSecret).toString('base64'):'';

  async function call(url,{method='GET',body,authorization=bearer,timeout=20000}={}){
    let response,parsed=null;
    try{
      response=await fetcher(url,{method,headers:{Authorization:authorization,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(timeout)});
      try{parsed=await response.json();}catch{}
    }catch{
      // Red caída o tiempo agotado: Clip pudo haber procesado el cobro.
      throw new ClipError('unknown','Clip no respondió.');
    }
    return {status:response.status,payment:normalize(parsed)};
  }

  async function charge({amountCents,token,description,email,phone,reference,webhookUrl,prevention=null,ip=''}){
    const buyerIp=ipv4(ip);
    const body={amount:amountCents/100,currency:'MXN',description,payment_method:{token},
      // Clip documenta el teléfono con 10 dígitos, sin lada de país.
      customer:{email,phone:String(phone).replace(/^\+52/,'')},external_reference:reference,
      ...(webhookUrl?{webhook_url:webhookUrl}:{}),
      // Sesión y navegador (los entrega el SDK con card.preventionData) e IP del comprador: Clip los usa contra el fraude.
      ...(prevention?{prevention_data:{session_id:prevention.sessionId,user_agent:prevention.userAgent}}:{}),
      ...(buyerIp?{location:{ip:buyerIp}}:{})};
    const {status,payment}=await call(API,{method:'POST',body});
    // Un cuerpo con forma de pago manda sobre el código HTTP: un rechazo del banco puede llegar con 4xx.
    if(payment&&status<500)return payment;
    if(status===400||status===422)throw new ClipError('invalid','Clip no aceptó los datos de la tarjeta.');
    if(status===401||status===403)throw new ClipError('config','Clip rechazó las credenciales.');
    throw new ClipError('unknown','Respuesta inesperada de Clip.');
  }

  async function get(id){
    if(typeof id!=='string'||!/^[A-Za-z0-9-]{8,64}$/.test(id))throw new ClipError('invalid','Identificador de pago inválido.');
    const url=API+'/'+encodeURIComponent(id);
    let result=await call(url,{timeout:10000});
    // La documentación usa Bearer en el flujo del SDK y Basic en la API directa; si Bearer no basta se intenta Basic.
    if(result.status===401&&basic)result=await call(url,{authorization:basic,timeout:10000});
    if(result.payment&&result.status<300)return result.payment;
    if(result.status===404)throw new ClipError('not_found','Clip no encontró ese pago.');
    if(result.status===401||result.status===403)throw new ClipError('config','Clip rechazó las credenciales.');
    throw new ClipError('unknown','Respuesta inesperada de Clip.');
  }

  return {charge,get};
}
