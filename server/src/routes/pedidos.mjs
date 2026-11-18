// Rutas de pedidos, aviso de Clip y tarea de limpieza.
import {json,readJson,HttpError,createLimiter} from '../http.mjs';
import {parseOrder} from '../order-input.mjs';
import {verifyHmac} from '../orders.mjs';

const HOUR=3600000;
function exact(body,keys){
  if(body===null||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==keys.length||!keys.every(key=>key in body))throw new HttpError(400,'Solicitud inválida.');
  return body;
}

export function pedidosRoutes({orders,core,clipKey,tasksSecret='',now=Date.now}){
  const hourly=limit=>createLimiter({limit,windowMs:HOUR,now});
  return [
    {method:'POST',path:'/api/pedidos',limiter:hourly(10),handler:async request=>{
      const input=parseOrder(await readJson(request,16384),{today:core.localDate(new Date(now()))});
      // clipKey es la llave pública que usa el formulario de tarjeta de Clip en el navegador.
      return json(201,{...await orders.create(input),clipKey});
    }},
    {method:'POST',path:'/api/pedidos/pago',limiter:hourly(20),handler:async request=>json(200,await orders.pay(exact(await readJson(request,2048),['order','key','token'])))},
    {method:'POST',path:'/api/pedidos/estado',limiter:hourly(900),handler:async request=>json(200,await orders.status(exact(await readJson(request,2048),['order','key'])))},
    {method:'POST',path:'/api/pedidos/cancelar',limiter:hourly(20),handler:async request=>json(200,await orders.cancel(exact(await readJson(request,2048),['order','key'])))},
    // Aviso de Clip (servidor a servidor). La prueba HMAC va en la URL que nosotros mismos generamos por pedido.
    {method:'POST',path:'/api/clip/aviso',limiter:hourly(600),handler:async request=>{
      const params=new URL(request.url).searchParams,order=params.get('pedido')||'',proof=params.get('prueba')||'';
      // Primero la prueba: un aviso sin ella no llega ni a leerse.
      orders.checkNotice({order,proof});
      const body=await readJson(request,8192);
      return json(200,await orders.notify({order,proof,paymentId:body?.id}));
    }},
    {method:'POST',path:'/api/tareas/vencer',limiter:hourly(120),handler:async request=>{
      const given=request.headers.get('x-tasks-secret')||'';
      if(!tasksSecret||!verifyHmac(tasksSecret,given))throw new HttpError(403,'No autorizado.');
      await orders.sweep();
      return json(200,{ok:true});
    }},
  ];
}

// Sin pago en línea configurado, las rutas existen pero lo dicen con claridad.
export function pedidosDisabledRoutes(){
  const handler=()=>json(503,{error:'El pago en línea no está disponible.'});
  return ['/api/pedidos','/api/pedidos/pago','/api/pedidos/estado','/api/pedidos/cancelar'].map(path=>({method:'POST',path,handler}));
}
