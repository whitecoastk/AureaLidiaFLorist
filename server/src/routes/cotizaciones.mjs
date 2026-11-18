// POST /api/cotizaciones: formulario con una foto. Límites de tamaño, de intentos y de cotizaciones aceptadas.
import {json,HttpError,createLimiter} from '../http.mjs';
import {parseQuote,newFolio} from '../quotes.mjs';
import {sniffImage} from '../image.mjs';

export const MAX_IMAGE_BYTES=8*1024*1024;
const HOUR=3600000,FIELDS=['name','contact','message','website','image'];

async function readForm(request,maxBytes){
  const type=request.headers.get('content-type')||'';
  if(!/^multipart\/form-data;\s*boundary=/i.test(type))throw new HttpError(415,'Envía el formulario con la foto.');
  const declared=Number(request.headers.get('content-length'));
  if(Number.isFinite(declared)&&declared>maxBytes)throw new HttpError(413,'La foto es demasiado grande. El máximo es 8 MB.','image');
  const reader=request.body?.getReader();
  if(!reader)throw new HttpError(400,'Formulario inválido.');
  const chunks=[];let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>maxBytes){await reader.cancel();throw new HttpError(413,'La foto es demasiado grande. El máximo es 8 MB.','image');}
    chunks.push(value);
  }
  try{return await new Response(Buffer.concat(chunks),{headers:{'Content-Type':type}}).formData();}
  catch{throw new HttpError(400,'Formulario inválido.');}
}

export function cotizacionesRoutes({quotes,now=Date.now}){
  // Intentos (incluye errores) y cotizaciones aceptadas se limitan por separado: equivocarse de archivo no agota el cupo.
  const attempts=createLimiter({limit:20,windowMs:HOUR,now}),accepted=createLimiter({limit:3,windowMs:HOUR,now});
  return [{method:'POST',path:'/api/cotizaciones',limiter:attempts,handler:async(request,ctx)=>{
    const form=await readForm(request,MAX_IMAGE_BYTES+64*1024);
    if([...form.keys()].some(key=>!FIELDS.includes(key)))throw new HttpError(400,'Formulario inválido.');
    const field=name=>{const value=form.get(name);return typeof value==='string'?value:'';};
    // Campo trampa invisible para personas: un bot recibe una respuesta normal y no se guarda nada.
    if(field('website').trim())return json(201,{folio:newFolio(now())});
    const input={name:field('name'),contact:field('contact'),message:field('message')};
    parseQuote(input);
    const file=form.get('image');
    if(!file||typeof file==='string'||!file.size)throw new HttpError(400,'Agrega una foto JPG, PNG o WebP.','image');
    if(file.size>MAX_IMAGE_BYTES)throw new HttpError(413,'La foto es demasiado grande. El máximo es 8 MB.','image');
    const image=Buffer.from(await file.arrayBuffer());
    if(!sniffImage(image))throw new HttpError(400,'Agrega una foto JPG, PNG o WebP.','image');
    if(!accepted.take(ctx?.ip||'desconocido'))throw new HttpError(429,'Ya enviaste varias cotizaciones. Espera una hora o escríbenos por WhatsApp.');
    return json(201,await quotes.submit(input,image));
  }}];
}

export function cotizacionesDisabledRoutes(){
  return [{method:'POST',path:'/api/cotizaciones',handler:()=>json(503,{error:'Las cotizaciones con foto no están disponibles. Envíanos tu foto por WhatsApp.'})}];
}
