import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/http.mjs';
import {loadEnv} from '../src/env.mjs';
import {buildRoutes} from '../src/main.mjs';
import {noticeProof} from '../src/orders.mjs';

const ORIGIN='http://127.0.0.1:4173';
const secret='secreto-de-prueba-con-mas-de-32-caracteres';
async function setup(extra={}){
  const env=loadEnv({CATALOG_SOURCE:'fixture',APP_SECRET:secret,TASKS_SECRET:'tareas-secreto-de-prueba',...extra});
  const built=await buildRoutes(env);
  const app=createApp({routes:built.routes,allowedOrigins:env.allowedOrigins});
  const call=async(path,body,{method='POST',headers={},ip='1.1.1.1',origin=ORIGIN}={})=>{
    const response=await app(new Request('http://api.test'+path,{method,headers:{...(origin?{Origin:origin}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})}),{ip});
    let data=null;try{data=await response.json();}catch{}
    return {status:response.status,data};
  };
  return {env,call,...built};
}
const tomorrow=()=>new Date(Date.now()+3*86400000).toISOString().slice(0,10);
const order=(extra={})=>({items:[{id:'1',quantity:2}],zone:'Coyoacán',expectedTotalCents:139800,name:'Ana López',phone:'55 1234 5678',email:'ana@example.com',recipient:'María Pérez',street:'Av. Universidad 1200',neighborhood:'Del Valle',postalCode:'03100',date:tomorrow(),time:'13-17',dedication:'',notes:'',accepted:true,...extra});

test('el catálogo informa si hay pago en línea',async()=>{
  const {call}=await setup();
  const catalog=await call('/api/catalogo',undefined,{method:'GET'});
  assert.equal(catalog.status,200);assert.equal(catalog.data.checkout,true);
});
test('recorrido completo por HTTP: crear, pagar y consultar',async()=>{
  const {call}=await setup();
  const created=await call('/api/pedidos',order());
  assert.equal(created.status,201);assert.match(created.data.order,/^AL-\d{6}-[A-Z2-9]{4}$/);assert.match(created.data.key,/^[a-f0-9]{64}$/);assert.equal(created.data.totalCents,139800);assert.equal(created.data.clipKey,'demo');
  const {order:id,key}=created.data;
  const paid=await call('/api/pedidos/pago',{order:id,key,token:'tok_aprobada'});
  assert.equal(paid.status,200);assert.deepEqual(paid.data,{status:'pagado',order:id,totalCents:139800,mailed:true});
  assert.equal((await call('/api/pedidos/estado',{order:id,key})).data.status,'pagado');
});
test('datos inválidos nombran el campo; total distinto devuelve la cotización vigente',async()=>{
  const {call}=await setup();
  const bad=await call('/api/pedidos',order({phone:'123'}));
  assert.equal(bad.status,400);assert.deepEqual(bad.data,{error:'Revisa los datos del pedido.',code:'phone'});
  const changed=await call('/api/pedidos',order({expectedTotalCents:1}));
  assert.equal(changed.data.quote.subtotalCents,119800);assert.equal(changed.data.quote.ivaCents,0,'el precio ya incluye IVA');
  assert.equal(changed.status,409);assert.equal(changed.data.code,'total_changed');assert.equal(changed.data.quote.totalCents,139800);
  assert.equal((await call('/api/pedidos',{...order(),totalCents:1})).status,400);
});
test('las rutas de pedido rechazan llaves extra, llaves ajenas y orígenes ajenos',async()=>{
  const {call}=await setup();
  const {data}=await call('/api/pedidos',order());
  assert.equal((await call('/api/pedidos/pago',{order:data.order,key:data.key,token:'tok_aprobada',amount:1})).status,400);
  assert.equal((await call('/api/pedidos/estado',{order:data.order,key:'0'.repeat(64)})).status,403);
  assert.equal((await call('/api/pedidos/estado',{order:data.order,key:data.key},{origin:'https://malo.example'})).status,403);
  assert.equal((await call('/api/pedidos/cancelar',{order:data.order,key:data.key})).data.status,'cancelado');
});
test('el pago acepta datos de prevención de fraude opcionales',async()=>{
  const {call}=await setup();
  const {data}=await call('/api/pedidos',order());
  const paid=await call('/api/pedidos/pago',{order:data.order,key:data.key,token:'tok_aprobada',prevention:{sessionId:'f47ac10b-58cc',userAgent:'Mozilla/5.0'}});
  assert.equal(paid.status,200);assert.equal(paid.data.status,'pagado');
});
test('aviso de Clip: exige la prueba del pedido y resuelve un cobro sin respuesta',async()=>{
  const {call,fakeClip}=await setup();
  const {data}=await call('/api/pedidos',order());
  assert.equal((await call('/api/pedidos/pago',{order:data.order,key:data.key,token:'tok_perdida'})).data.status,'verificando');
  const paymentId=fakeClip.payments()[0].id,path=proof=>'/api/clip/aviso?pedido='+data.order+'&prueba='+proof;
  assert.equal((await call(path('0'.repeat(64)),{id:paymentId,status:'approved'},{origin:null})).status,403);
  assert.equal((await call('/api/clip/aviso',{id:paymentId},{origin:null})).status,403);
  // El cuerpo dice "rejected", pero lo que cuenta es la consulta a Clip.
  const ok=await call(path(noticeProof(data.order,secret)),{id:paymentId,status:'rejected'},{origin:null});
  assert.equal(ok.status,200);assert.deepEqual(ok.data,{ok:true});
  assert.equal((await call('/api/pedidos/estado',{order:data.order,key:data.key})).data.status,'pagado');
  assert.equal((await call(path(noticeProof(data.order,secret)),{status:'approved'},{origin:null})).status,400);
});
test('la tarea de limpieza exige su secreto',async()=>{
  const {call}=await setup();
  assert.equal((await call('/api/tareas/vencer',{},{origin:null})).status,403);
  assert.equal((await call('/api/tareas/vencer',{},{origin:null,headers:{'X-Tasks-Secret':'otro'}})).status,403);
  const ok=await call('/api/tareas/vencer',{},{origin:null,headers:{'X-Tasks-Secret':'tareas-secreto-de-prueba'}});
  assert.equal(ok.status,200);assert.deepEqual(ok.data,{ok:true});
});
test('límite de pedidos por visitante',async()=>{
  const {call}=await setup();
  for(let i=0;i<10;i++)assert.equal((await call('/api/pedidos',order(),{ip:'7.7.7.7'})).status,201);
  assert.equal((await call('/api/pedidos',order(),{ip:'7.7.7.7'})).status,429);
});
test('página de verificación de ejemplo solo existe con datos de ejemplo',async()=>{
  const {call,routes}=await setup();
  assert.ok(routes.some(route=>route.path==='/dev/3ds'));
  const page=await call('/dev/3ds?pago=x',undefined,{method:'GET',origin:null});assert.equal(page.status,200);
});
test('cotización por HTTP con el servidor de ejemplo: foto comprimida y guardada',async()=>{
  const sharp=(await import('sharp')).default;
  const env=loadEnv({CATALOG_SOURCE:'fixture'});
  const built=await buildRoutes(env);
  const app=createApp({routes:built.routes,allowedOrigins:env.allowedOrigins});
  const form=new FormData();form.set('name','Ana López');form.set('contact','ana@example.com');form.set('message','Para una boda');form.set('website','');
  form.set('image',new Blob([await sharp({create:{width:2400,height:1800,channels:3,noise:{type:'gaussian',mean:128,sigma:60}}}).jpeg({quality:95}).toBuffer()],{type:'image/jpeg'}),'foto.jpg');
  const response=await app(new Request('http://api.test/api/cotizaciones',{method:'POST',headers:{Origin:ORIGIN},body:form}),{ip:'3.3.3.3'});
  assert.equal(response.status,201);assert.match((await response.json()).folio,/^CT-\d{6}-[A-Z2-9]{4}$/);
  assert.equal(built.files.length,1);assert.ok(built.files[0].buffer.length<=300*1024);
});
test('sin carpeta de Drive las cotizaciones responden 503 y la configuración incompleta de Drive se rechaza',async()=>{
  const key=JSON.stringify({type:'service_account',client_email:'a@b.iam.gserviceaccount.com',private_key:'x',token_uri:'https://oauth2.googleapis.com/token'});
  const base={GOOGLE_SERVICE_ACCOUNT_JSON:key,SHEET_ID:'1AYMtAh_G8P3jXRv8aSu3-QT6foWwG8HfGVHRjaa15PU'};
  const env=loadEnv(base);assert.equal(env.quotes,false);assert.equal(env.checkout,false);
  const {routes}=await buildRoutes(env);
  const app=createApp({routes,allowedOrigins:env.allowedOrigins});
  const response=await app(new Request('http://api.test/api/cotizaciones',{method:'POST',body:new FormData()}),{ip:'1'});
  assert.equal(response.status,503);
  assert.equal((await app(new Request('http://api.test/api/pedidos',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}),{ip:'1'})).status,503);
  assert.throws(()=>loadEnv({...base,DRIVE_FOLDER_ID:'carpeta_valida_123',GOOGLE_OAUTH_CLIENT_ID:'solo-uno'}),/GOOGLE_OAUTH_REFRESH_TOKEN/);
  assert.throws(()=>loadEnv({...base,DRIVE_FOLDER_ID:'../x'}),/DRIVE_FOLDER_ID/);
  const ready=loadEnv({...base,DRIVE_FOLDER_ID:'carpeta_valida_123',GOOGLE_OAUTH_CLIENT_ID:'a',GOOGLE_OAUTH_CLIENT_SECRET:'b',GOOGLE_OAUTH_REFRESH_TOKEN:'c'});
  assert.equal(ready.quotes,true);assert.deepEqual(ready.drive,{folderId:'carpeta_valida_123',oauth:{clientId:'a',clientSecret:'b',refreshToken:'c'}});
});
test('GET /api/entregas informa los días disponibles y el rechazo por fecha nombra el campo',async()=>{
  const {call}=await setup();
  const free=await call('/api/entregas',undefined,{method:'GET'});
  assert.equal(free.status,200);assert.match(free.data.today,/^\d{4}-\d{2}-\d{2}$/);assert.equal(typeof free.data.closed,'object');
  const closed=Object.keys(free.data.closed).find(day=>free.data.closed[day]==='cerrado');
  const response=await call('/api/pedidos',order({date:closed}));
  assert.equal(response.status,400);assert.equal(response.data.code,'date');assert.equal(response.data.delivery.reason,'cerrado');assert.ok(response.data.delivery.next>closed);
});
test('POST /api/pedidos/ver muestra el pedido solo con su llave, y el correo de ejemplo trae ese enlace',async()=>{
  const {call,mails}=await setup();
  const {data}=await call('/api/pedidos',order());
  await call('/api/pedidos/pago',{order:data.order,key:data.key,token:'tok_aprobada'});
  const seen=await call('/api/pedidos/ver',{order:data.order,key:data.key});
  assert.equal(seen.status,200);assert.equal(seen.data.label,'Pago confirmado');assert.equal(seen.data.items[0].quantity,2);assert.equal(seen.data.address,undefined);
  assert.equal((await call('/api/pedidos/ver',{order:data.order,key:'0'.repeat(64)})).status,403);
  assert.equal((await call('/api/pedidos/ver',{order:data.order,key:data.key,extra:1})).status,400);
  assert.equal((await call('/api/pedidos/ver?order='+data.order+'&key='+data.key,undefined,{method:'GET'})).status,405);
  // La dirección del sitio sale del primer origen permitido: no hace falta otra variable.
  const customer=mails.find(mail=>mail.to==='ana@example.com');
  assert.ok(customer.text.includes('http://127.0.0.1:4173/mi-pedido.html#'+data.order+'.'+data.key));
});
test('la bandeja de correos de ejemplo solo existe con datos de ejemplo y escapa su contenido',async()=>{
  const {routes,call}=await setup();
  await call('/api/pedidos',order({name:'<b>Ana</b> López'})).then(({data})=>call('/api/pedidos/pago',{order:data.order,key:data.key,token:'tok_aprobada'}));
  const page=await routes.find(route=>route.path==='/dev/correos').handler(new Request('http://api.test/dev/correos'));
  const html=await page.text();assert.match(html,/ana@example\.com/);assert.ok(!html.includes('<b>Ana</b>'));
});
