// Rutas del taller. Solo se registran con TALLER_ENABLED; apagado, no existen.
// La sesión viaja en el cuerpo, no en una cookie: otro sitio no puede usarla en nombre del propietario.
import {json,readJson,createLimiter,HttpError} from '../http.mjs';
import {exact} from './pedidos.mjs';

export function tallerRoutes({access,workshop,now=Date.now}){
  const route=(path,limit,keys,optional,task)=>({method:'POST',path:'/api/taller/'+path,limiter:createLimiter({limit,windowMs:3600000,now}),handler:async request=>json(200,await task(exact(await readJson(request,16384),keys,optional)))});
  // Todo lo demás exige sesión, y se comprueba antes de mirar el resto de la solicitud.
  // roles: quién más puede, además del propietario. Sin decirlo, solo él.
  const inside=(path,limit,keys,optional,task,roles=[])=>route(path,limit,['session',...keys],optional,async({session,...body})=>{
    const who=await access.authenticate(session);
    if(who.role!=='propietario'&&!roles.includes(who.role))throw new HttpError(403,'Tu acceso no incluye esto.','role');
    return task(who,body);
  });
  return [
    route('codigo',10,['email'],[],access.requestCode),
    route('entrar',30,['request','code'],[],access.enter),
    route('salir',60,['session'],['everywhere'],access.leave),
    inside('dia',1800,[],['date'],workshop.day),
    inside('total',1800,['items','date','pickup'],['zone','shippingCents'],workshop.total),
    inside('guardar',300,['request','item'],['payment','force'],workshop.save),
    inside('corregir',600,['order','changes'],['force'],workshop.edit),
    inside('abono',300,['request','order','cents','method'],['force'],workshop.pay),
    inside('estado',900,['order','status'],['force'],workshop.mark),
    inside('accesos',600,[],[],access.helpers),
    inside('acceso',60,['name','role','until'],[],access.invite),
    inside('quitar',60,['id'],[],access.revoke),
    inside('armar',1800,[],['date'],workshop.make,['armar']),
    inside('repartir',1800,[],['date'],workshop.carry,['repartir']),
    inside('flor',1800,['from','to'],[],workshop.flowers,['armar']),
    inside('avance',1800,['order','from','to'],['payment'],workshop.advance,['armar','repartir']),
  ];
}
