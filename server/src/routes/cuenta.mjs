// Rutas de las cuentas de clientes. Solo se registran con ACCOUNTS_ENABLED; apagadas, no existen.
// La sesión viaja en el cuerpo, no en una cookie: otro sitio no puede usarla en nombre del cliente.
import {json,readJson,createLimiter} from '../http.mjs';
import {exact} from './pedidos.mjs';

export function cuentaRoutes({accounts,google=false,now=Date.now}){
  const route=(path,limit,keys,optional,task)=>({method:'POST',path:'/api/cuenta'+path,limiter:createLimiter({limit,windowMs:3600000,now}),handler:async request=>json(200,await task(exact(await readJson(request,4096),keys,optional)))});
  return [
    route('/codigo',10,['email'],[],accounts.requestCode),
    route('/entrar',30,['request','code'],['remember'],accounts.enter),
    ...(google?[route('/google',30,['credential'],['remember'],accounts.enterWithGoogle)]:[]),
    route('',240,['session'],[],accounts.view),
    route('/guardar',120,['session','kind','item'],[],accounts.save),
    route('/borrar',120,['session','kind','id'],[],accounts.discard),
    route('/repetir',120,['session','order'],[],accounts.repeat),
    route('/salir',120,['session'],['everywhere'],accounts.leave),
    route('/eliminar',30,['session','confirm'],[],accounts.erase),
  ];
}
