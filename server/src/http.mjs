// Aplicación HTTP mínima: rutas exactas, CORS por lista, límites y errores sin detalles internos.
const SECURITY={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};

export class HttpError extends Error{
  constructor(status,message,code){super(message);this.status=status;this.code=code;}
}

export function json(status,body,headers={}){
  return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});
}

export async function readJson(request,maxBytes=8192){
  const type=(request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  if(type!=='application/json')throw new HttpError(415,'Envía los datos como JSON.');
  const declared=Number(request.headers.get('content-length'));
  if(Number.isFinite(declared)&&declared>maxBytes)throw new HttpError(413,'La solicitud es demasiado grande.');
  const reader=request.body?.getReader();
  if(!reader)throw new HttpError(400,'Solicitud inválida.');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let text='',size=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>maxBytes){await reader.cancel();throw new HttpError(413,'La solicitud es demasiado grande.');}
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  }catch(error){
    if(error instanceof HttpError)throw error;
    throw new HttpError(400,'Solicitud inválida.');
  }
}

// Ventana fija por clave. Vive en memoria: el servicio corre con una sola instancia.
export function createLimiter({limit,windowMs,now=Date.now}){
  const hits=new Map();
  return {take(key){
    const time=now(),entry=hits.get(key);
    if(!entry||time-entry.start>=windowMs){
      if(hits.size>5000)for(const [k,v] of hits)if(time-v.start>=windowMs)hits.delete(k);
      hits.set(key,{start:time,count:1});return true;
    }
    if(entry.count>=limit)return false;
    entry.count++;return true;
  }};
}

export const healthRoute={method:'GET',path:'/healthz',handler:()=>json(200,{ok:true})};

export function createApp({routes,allowedOrigins,log=()=>{}}){
  const allowed=new Set(allowedOrigins);
  return async function app(request,ctx={ip:''}){
    const origin=request.headers.get('origin');
    const finish=response=>{
      const headers=new Headers(response.headers);
      for(const [name,value] of Object.entries(SECURITY))headers.set(name,value);
      headers.append('Vary','Origin');
      if(origin&&allowed.has(origin))headers.set('Access-Control-Allow-Origin',origin);
      return new Response(response.body,{status:response.status,headers});
    };
    try{
      // Las llamadas de servidor a servidor (avisos de pago) no envían Origin.
      if(origin&&!allowed.has(origin))return finish(json(403,{error:'Origen no autorizado.'}));
      const path=new URL(request.url).pathname;
      const matches=routes.filter(route=>route.path===path);
      if(!matches.length)return finish(json(404,{error:'No encontrado.'}));
      const methods=[...new Set(matches.map(route=>route.method))];
      if(request.method==='OPTIONS')return finish(new Response(null,{status:204,headers:{'Access-Control-Allow-Methods':[...methods,'OPTIONS'].join(', '),'Access-Control-Allow-Headers':'content-type','Access-Control-Max-Age':'600'}}));
      const route=matches.find(candidate=>candidate.method===request.method);
      if(!route)return finish(json(405,{error:'Método no permitido.'},{Allow:methods.join(', ')}));
      if(route.limiter&&!route.limiter.take(ctx.ip||'desconocido'))return finish(json(429,{error:'Demasiadas solicitudes. Intenta en un minuto.'},{'Retry-After':'60'}));
      const result=await route.handler(request,ctx);
      return finish(result instanceof Response?result:json(result.status,result.body));
    }catch(error){
      // body: datos adicionales que la ruta decide mostrar (por ejemplo, la cotización vigente).
      if(error instanceof HttpError)return finish(json(error.status,{error:error.message,...(error.code?{code:error.code}:{}),...(error.body||{})}));
      log(error);
      return finish(json(500,{error:'Error interno.'}));
    }
  };
}
