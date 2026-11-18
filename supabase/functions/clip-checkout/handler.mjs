const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const checkout='https://api.payclip.com/v2/checkout';
const states={CHECKOUT_CREATED:'open',CHECKOUT_PENDING:'open',CHECKOUT_COMPLETED:'paid',CHECKOUT_EXPIRED:'expired',CHECKOUT_CANCELLED:'cancelled'};
const encoder=new TextEncoder();

export function createHandler({dbUrl,publicKey,dbSecret,clipAuth,callbackSecret,adminOrigin,fetcher=fetch}){
  async function call(url,options){
    const response=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!response.ok){let code='';if(url.startsWith(dbUrl+'/rest/')){try{code=(await response.json()).message;}catch{}}
      throw Object.assign(new Error('Upstream rejected request'),{code});}
    return response.json();
  }
  const service={apikey:dbSecret,...(dbSecret.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+dbSecret})};
  const rpc=(name,body,headers=service)=>call(dbUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const clip=(suffix,body)=>call(checkout+suffix,{method:body?'POST':'GET',headers:{Authorization:clipAuth,'Content-Type':'application/json',Accept:'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const lookup=async order=>(await call(dbUrl+'/rest/v1/clip_checkouts?order_id=eq.'+order+'&select=*',{headers:service}))[0];
  async function proof(order){
    const key=await crypto.subtle.importKey('raw',encoder.encode(callbackSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(order))),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function reconcile(c){
    if(c.status!=='open')return c;
    const result=await clip('/'+c.request_id);
    const state=Object.hasOwn(states,result.status)?states[result.status]:null;
    if(!state||result.payment_request_id!==c.request_id||result.currency!=='MXN'||cents(result.amount)!==Number(c.amount_cents))throw Error('Clip mismatch');
    if(state==='open')return c;
    return rpc('clip_reconcile',{p_request:c.request_id,p_amount:c.amount_cents,p_currency:'MXN',p_status:state,p_receipt:state==='paid'?result.receipt_no??null:null});
  }
  return async request=>{
    const url=new URL(request.url),origin=request.headers.get('origin'),callback=url.searchParams.has('clip_order');
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
    if(origin===adminOrigin)headers['Access-Control-Allow-Origin']=adminOrigin;
    const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
    if(!callback&&origin&&origin!==adminOrigin)return reply(403,{error:'Origen no autorizado.'});
    if(request.method==='OPTIONS'&&!callback)return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'}});
    if(request.method!=='POST')return reply(405,{error:'Método no permitido.'});
    if(!dbUrl||!publicKey||!dbSecret||!/^Basic [A-Za-z0-9+/]+=*$/.test(clipAuth)||callbackSecret.length<32)return reply(503,{error:'Clip aún no está configurado.'});
    try{
      if(callback){
        const order=url.searchParams.get('clip_order'),token=url.searchParams.get('proof')||'';
        if(!uuid.test(order)||!(/^[a-f0-9]{64}$/.test(token)))return reply(403,{error:'No autorizado.'});
        const expected=await proof(order);let diff=0;for(let i=0;i<64;i++)diff|=expected.charCodeAt(i)^token.charCodeAt(i);
        if(diff)return reply(403,{error:'No autorizado.'});
        const c=await lookup(order);
        if(!c||c.status==='creating')return reply(503,{error:'Intenta nuevamente.'});
        // El aviso solo despierta la consulta. No se utiliza su cuerpo ni su estado.
        await reconcile(c);return reply(200,{ok:true});
      }
      const authorization=request.headers.get('authorization');
      if(!authorization?.startsWith('Bearer '))return reply(401,{error:'Inicia sesión.'});
      let allowed=false;try{allowed=await rpc('clip_can_manage',{}, {apikey:publicKey,Authorization:authorization});}catch{}
      if(allowed!==true)return reply(403,{error:'Requiere administración con segundo factor.'});
      const input=await smallJson(request);
      if(!input||typeof input.order_id!=='string'||!uuid.test(input.order_id)||!['create','check'].includes(input.action)||Object.keys(input).length!==2)return reply(400,{error:'Solicitud inválida.'});
      const order=input.order_id.toLowerCase();let c;
      if(input.action==='check'){
        c=await lookup(order);if(!c)return reply(404,{error:'Este pedido aún no tiene enlace Clip.'});
        c=await reconcile(c);
      }else{
        c=await rpc('clip_reserve',{p_order:order});
        if(c.reserved){
          const callbackUrl=new URL(dbUrl+'/functions/v1/clip-checkout');
          callbackUrl.searchParams.set('clip_order',order);callbackUrl.searchParams.set('proof',await proof(order));
          const result=await clip('',{amount:Number(c.amount_cents)/100,currency:'MXN',purchase_description:'Pedido Áurea Lidia '+order.slice(0,8),metadata:{external_reference:order},override_settings:{tip_enabled:false},custom_payment_options:{payment_method_types:['debit','credit']},webhook_url:callbackUrl.href});
          if(result.status!=='CHECKOUT_CREATED'||!uuid.test(result.payment_request_id)||result.currency!=='MXN'||cents(result.amount)!==Number(c.amount_cents)||!safeClipUrl(result.payment_request_url))throw Error('Invalid Clip response');
          c=await rpc('clip_save',{p_order:order,p_request:result.payment_request_id,p_url:result.payment_request_url});
        }else c=await reconcile(c);
      }
      if(c.status==='creating')return reply(409,{error:'La creación está en curso o no se pudo confirmar. Revisa el panel de Clip antes de reintentar.'});
      return reply(200,{status:c.status,amount_cents:Number(c.amount_cents),checkout_url:c.status==='open'&&safeClipUrl(c.checkout_url)?c.checkout_url:null});
    }catch(error){
      if(error.code==='CLIP_ORDER')return reply(409,{error:'Confirma la cotización, resuelve los movimientos pendientes y verifica que el saldo sea de al menos $1 MXN.'});
      if(error instanceof SyntaxError)return reply(400,{error:'Solicitud inválida.'});
      return reply(503,{error:'No se pudo confirmar el estado con Clip. No generes un segundo enlace para el mismo pedido.'});
    }
  };
}
function cents(value){
  if(!['string','number'].includes(typeof value)||!/^\d{1,10}(?:\.\d{1,2})?$/.test(String(value)))return null;
  const [whole,decimal='']=String(value).split('.');return Number(whole)*100+Number(decimal.padEnd(2,'0'));
}
export function safeClipUrl(value){
  try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['pago.payclip.com','dev-pago.payclip.com','pago.clip.mx'].includes(u.hostname);}catch{return false;}
}
async function smallJson(request){
  const reader=request.body?.getReader();if(!reader)throw new SyntaxError();
  let text='',size=0;const decoder=new TextDecoder();
  try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();throw new SyntaxError();}text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}finally{reader.releaseLock();}
}
