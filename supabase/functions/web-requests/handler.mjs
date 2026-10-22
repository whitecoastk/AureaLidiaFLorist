const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fields=['productId','variationId','budget','date','time','region','neighborhood','borough','postalCode','dedication','flowerPreference','colorPreference','presentation','customization','notes','accepted','hasReference','attribution','privacyVersion','website'];
export function createHandler({core,loadCatalog,dbUrl,dbSecret,allowedOrigin,ipSalt,n8nToken='',fetcher=fetch}){
  return async request=>{
    const origin=request.headers.get('origin');
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
    if(origin===allowedOrigin)headers['Access-Control-Allow-Origin']=allowedOrigin;
    const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
    const error=(status,code,message)=>reply(status,{error:{code,message}});
    if(!dbUrl||!dbSecret||!ipSalt||!allowedOrigin)return error(503,'NOT_CONFIGURED','Recepción web no disponible. Continúa por WhatsApp.');
    if(origin&&origin!==allowedOrigin)return error(403,'ORIGIN_DENIED','Origen no permitido.');
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Idempotency-Key','Access-Control-Max-Age':'600'}});
    async function rpc(name,args){
      const authHeaders={apikey:dbSecret,'Content-Type':'application/json'};
      if(!dbSecret.startsWith('sb_secret_'))authHeaders.Authorization='Bearer '+dbSecret;
      const response=await fetcher(dbUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:authHeaders,body:JSON.stringify(args),signal:AbortSignal.timeout(12000)});
      const result=await response.json();if(!response.ok)throw result;return result;
    }
    try{
      const mode=new URL(request.url).searchParams.get('mode');
      if(mode){
        const supplied=request.headers.get('x-inbox-token')||'';
        // Comparación de hashes de longitud fija; no registrar credenciales.
        const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
        const a=await digest(supplied),b=await digest(n8nToken);let difference=0;for(let i=0;i<a.length;i++)difference|=a[i]^b[i];
        if(!n8nToken||difference)return error(403,'UNAUTHORIZED','No autorizado.');
        if(mode==='pending'&&request.method==='GET')return reply(200,{items:await rpc('web_requests_pending',{p_limit:20})});
        if(mode==='ready'&&request.method==='POST'){
          const body=await readBody(request);
          if(!Array.isArray(body.ids)||body.ids.length<1||body.ids.length>100||body.ids.some(id=>typeof id!=='string'||!uuid.test(id)))return error(422,'VALIDATION_ERROR','IDs inválidos.');
          return reply(200,{updated:await rpc('web_requests_ready',{p_ids:body.ids})});
        }
        return error(405,'METHOD_NOT_ALLOWED','Operación no permitida.');
      }
      if(request.method!=='POST')return error(405,'METHOD_NOT_ALLOWED','Usa POST para enviar tu solicitud.');
      if(!request.headers.get('content-type')?.startsWith('application/json'))return error(415,'CONTENT_TYPE','Se requiere JSON.');
      const key=request.headers.get('idempotency-key');if(!key||!uuid.test(key))return error(422,'VALIDATION_ERROR','Referencia inválida.');
      const body=await readBody(request);
      if(!body||Array.isArray(body)||Object.keys(body).some(key=>!fields.includes(key)))return error(422,'VALIDATION_ERROR','Campos inválidos.');
      if(body.website)return error(422,'VALIDATION_ERROR','Solicitud inválida.');
      for(const field of fields.filter(f=>!['accepted','hasReference','attribution','budget'].includes(f)))if(body[field]!==undefined&&typeof body[field]!=='string')return error(422,'VALIDATION_ERROR','Campos inválidos.');
      if(typeof body.budget!=='string'||!/^\d{1,7}(\.\d{1,2})?$/.test(body.budget)||body.accepted!==true||typeof body.hasReference!=='boolean'||body.privacyVersion!=='2026-10-21')return error(422,'VALIDATION_ERROR','Revisa presupuesto y consentimiento.');
      const validation=core.validateOrder(body);
      if(Object.keys(validation).length)return reply(422,{error:{code:'VALIDATION_ERROR',message:'Revisa los campos señalados.',fields:Object.keys(validation)}});
      if(!body.attribution||Array.isArray(body.attribution)||typeof body.attribution!=='object')return error(422,'VALIDATION_ERROR','Campaña inválida.');
      const attribution=core.attributionFrom(new URLSearchParams({...body.attribution,marca:body.attribution.brand==='Jardín Eterno CDMX'?'jardin-eterno-cdmx':''}).toString());
      const payload={};for(const field of fields.filter(f=>!['website','attribution'].includes(f)))payload[field]=body[field]??'';
      payload.attribution=attribution;
      const ip=request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ipSalt+'\0'+ip)))).map(n=>n.toString(16).padStart(2,'0')).join('');
      const receipt=await rpc('web_request_admit',{p_key:key.toLowerCase(),p_payload:payload,p_ip_hash:hash});
      if(receipt)return reply(200,receipt);
      let snapshot=null;
      if(body.productId){
        const catalog=await loadCatalog(),product=catalog.find(p=>p.id===body.productId);
        if(!product||!core.canRequest(product))return error(409,'PRODUCT_UNAVAILABLE','Este arreglo ya no está disponible. Vuelve al catálogo o personaliza tu ramo.');
        const variation=body.variationId?product.variations.find(v=>v.id===body.variationId):null;
        if((body.variationId&&!variation)||(!body.variationId&&product.variations.length))return error(422,'VARIATION_INVALID','Selecciona una opción del catálogo vigente.');
        const price=variation||product;
        snapshot={id:product.id,name:product.name,variation:variation?.label||null,price:price.price,priceType:price.priceType,availability:product.availability||'confirm'};
      }else if(body.variationId)return error(422,'VARIATION_INVALID','Falta el arreglo.');
      // El proxy de Supabase establece estas cabeceras; la cuota GLOBAL también
      // limita abuso si se distribuyen IP o se falsifican en otro alojamiento.
      const result=await rpc('receive_web_request',{p_key:key.toLowerCase(),p_payload:payload,p_catalog:snapshot,p_ip_hash:hash});
      return reply(result.replayed?200:201,result);
    }catch(e){
      if(e.code==='BODY_TOO_LARGE')return error(413,e.code,'Solicitud demasiado grande.');
      if(e instanceof SyntaxError)return error(400,'INVALID_JSON','JSON inválido.');
      if(e.code==='54000')return new Response(JSON.stringify({error:{code:'RATE_LIMITED',message:'Intenta más tarde o continúa por WhatsApp.'}}),{status:429,headers:{...headers,'Retry-After':'600'}});
      if(e.message==='IDEMPOTENCY_CONFLICT')return error(409,'IDEMPOTENCY_CONFLICT','La referencia ya tiene otro contenido. Revisa tu solicitud.');
      return error(503,'SERVICE_UNAVAILABLE','No pudimos confirmar el registro. Reintenta con la misma referencia o continúa por WhatsApp.');
    }
  };
}
async function readBody(request){
  if(Number(request.headers.get('content-length'))>16000)throw {code:'BODY_TOO_LARGE'};
  const reader=request.body?.getReader();if(!reader)throw new SyntaxError();
  let size=0,text='';const decoder=new TextDecoder();
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();throw {code:'BODY_TOO_LARGE'};}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
  return JSON.parse(text);
}
