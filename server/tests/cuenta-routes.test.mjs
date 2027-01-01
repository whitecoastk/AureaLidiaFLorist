import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/http.mjs';
import {loadEnv} from '../src/env.mjs';
import {buildRoutes} from '../src/main.mjs';

const ORIGIN='http://127.0.0.1:4173',secret='secreto-de-prueba-con-mas-de-32-caracteres';
const PATHS=['/api/cuenta','/api/cuenta/codigo','/api/cuenta/entrar','/api/cuenta/google','/api/cuenta/guardar','/api/cuenta/borrar','/api/cuenta/repetir','/api/cuenta/salir','/api/cuenta/eliminar'];
async function setup(extra={}){
  const env=loadEnv({CATALOG_SOURCE:'fixture',APP_SECRET:secret,...extra}),built=await buildRoutes(env);
  const app=createApp({routes:built.routes,allowedOrigins:env.allowedOrigins});
  const call=async(path,body,{ip='1.1.1.1',origin=ORIGIN}={})=>{
    const response=await app(new Request('http://api.test'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),{ip});
    return {status:response.status,data:await response.json().catch(()=>null)};
  };
  return {env,call,...built};
}
const on={ACCOUNTS_ENABLED:'si',GOOGLE_SIGNIN_CLIENT_ID:'demo'};
const inDays=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
const order=(extra={})=>({items:[{id:'1',quantity:2}],zone:'Coyoacán',expectedTotalCents:139800,name:'Ana López',phone:'55 1234 5678',email:'ana@example.com',recipient:'María Pérez',street:'Av. Universidad 1200',neighborhood:'Del Valle',postalCode:'03100',date:inDays(3),time:'13-17',dedication:'',notes:'',accepted:true,...extra});

test('apagado (valor por defecto): las rutas de cuenta no existen y lo demás es idéntico',async()=>{
  const off=await setup(),same=await setup({ACCOUNTS_ENABLED:'no',GOOGLE_SIGNIN_CLIENT_ID:''}),enabled=await setup(on);
  for(const path of PATHS)for(const server of [off,same])assert.equal((await server.call(path,{})).status,404,path);
  const list=built=>built.routes.map(route=>route.method+' '+route.path);
  assert.deepEqual(list(off),list(same));assert.ok(!list(off).some(route=>/cuenta/.test(route)));
  assert.deepEqual(list(enabled).filter(route=>!/cuenta/.test(route)),list(off));
});
test('recorrido: comprar sin cuenta, entrar con código, ver el pedido, pedir de nuevo y eliminar',async()=>{
  const {call,mails}=await setup(on);
  const bought=(await call('/api/pedidos',order())).data;await call('/api/pedidos/pago',{order:bought.order,key:bought.key,token:'tok_aprobada'});
  await call('/api/pedidos',order({name:'Sin Pagar'}));
  const {data:{request}}=await call('/api/cuenta/codigo',{email:'ana@example.com'});
  const code=mails.at(-1).text.match(/\b\d{6}\b/)[0];
  const entered=await call('/api/cuenta/entrar',{request,code,remember:false});assert.equal(entered.status,200);
  const {session}=entered.data,view=await call('/api/cuenta',{session});
  assert.equal(view.data.orders.length,1,'los intentos sin pagar no aparecen');assert.equal(view.data.orders[0].order,bought.order);assert.equal(view.data.orders[0].key,bought.key);assert.equal(view.data.orders[0].label,'Pago confirmado');
  assert.equal(view.data.contact.name,'Ana López');for(const secret of ['Universidad','5512345678','1234 5678'])assert.ok(!JSON.stringify(view.data).includes(secret),secret);
  assert.deepEqual((await call('/api/cuenta/repetir',{session,order:bought.order})).data,{items:[{id:'1',quantity:2}],missing:[]});
  assert.equal((await call('/api/cuenta/eliminar',{session,confirm:true})).status,200);assert.equal((await call('/api/cuenta',{session})).status,401);
  assert.equal((await call('/api/pedidos/estado',{order:bought.order,key:bought.key})).data.status,'pagado','el pedido se conserva');
});
test('Google de ejemplo solo existe con datos de ejemplo',async()=>{
  const {call}=await setup(on);
  assert.equal((await call('/api/cuenta/google',{credential:'demo:eva@gmail.com',remember:true})).data.email,'eva@gmail.com');
  assert.equal((await call('/api/cuenta/google',{credential:'otra cosa',remember:true})).status,401);
  const real={SHEET_ID:'1AYMtAh_G8P3jXRv8aSu3-QT6foWwG8HfGVHRjaa15PU',APP_SECRET:secret,CLIP_API_KEY:'llave-de-prueba',SMTP_USER:'a@example.com',SMTP_PASS:'x',NOTIFY_EMAIL:'b@example.com',ACCOUNTS_ENABLED:'si',GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',project_id:'proyecto-1',client_email:'a@b.iam.gserviceaccount.com',private_key:'x'})};
  assert.throws(()=>loadEnv({...real,GOOGLE_SIGNIN_CLIENT_ID:'demo'}),/GOOGLE_SIGNIN_CLIENT_ID/);
  assert.deepEqual(loadEnv({...real,GOOGLE_SIGNIN_CLIENT_ID:'123-abc.apps.googleusercontent.com'}).accounts,{projectId:'proyecto-1',googleClientId:'123-abc.apps.googleusercontent.com'});
  assert.deepEqual(loadEnv(real).accounts,{projectId:'proyecto-1',googleClientId:''});
  assert.equal(loadEnv({...real,ACCOUNTS_ENABLED:''}).accounts,null);
  // Encender las cuentas sin lo necesario se detecta al arrancar: Cloud Run conserva la versión anterior.
  assert.throws(()=>loadEnv({...real,SMTP_PASS:''}),/SMTP/);assert.throws(()=>loadEnv({...real,APP_SECRET:''}),/APP_SECRET/);assert.throws(()=>loadEnv({...real,CLIP_API_KEY:''}),/CLIP_API_KEY/);assert.throws(()=>loadEnv({...real,ACCOUNTS_ENABLED:'quizá'}),/ACCOUNTS_ENABLED/);
});
test('límites por conexión y cuerpos exactos',async()=>{
  const {call}=await setup(on);
  for(const [path,body] of [['/api/cuenta',{session:'x',extra:1}],['/api/cuenta/codigo',{}],['/api/cuenta/entrar',{request:'x'}],['/api/cuenta/codigo',[]]])assert.equal((await call(path,body,{ip:'9.9.9.9'})).status,400,path);
  let last;for(let i=0;i<11;i++)last=await call('/api/cuenta/codigo',{email:'c'+i+'@example.com'},{ip:'2.2.2.2'});assert.equal(last.status,429);
  assert.equal((await call('/api/cuenta/codigo',{email:'a@example.com'},{ip:'3.3.3.3',origin:'https://malo.example'})).status,403);
});
