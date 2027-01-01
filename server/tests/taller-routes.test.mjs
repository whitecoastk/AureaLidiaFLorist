import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/http.mjs';
import {loadEnv} from '../src/env.mjs';
import {buildRoutes} from '../src/main.mjs';

const ORIGIN='http://127.0.0.1:4173',PATHS=['codigo','entrar','salir','dia','total','guardar','corregir','abono','estado','accesos','acceso','quitar','armar','repartir','flor','avance'].map(name=>'/api/taller/'+name);
const inDays=n=>new Date(Date.now()-6*3600000+n*86400000).toISOString().slice(0,10);
async function setup(extra={TALLER_ENABLED:'si',NOTIFY_EMAIL:'duena@example.com'}){
  const env=loadEnv({CATALOG_SOURCE:'fixture',...extra}),built=await buildRoutes(env),app=createApp({routes:built.routes,allowedOrigins:env.allowedOrigins});
  const call=async(path,body,{ip='1.1.1.1',origin=ORIGIN}={})=>{
    const response=await app(new Request('http://api.test'+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),{ip});
    return {status:response.status,data:await response.json().catch(()=>null)};
  };
  const enter=async()=>{const {data}=await call('/api/taller/codigo',{email:'duena@example.com'});return (await call('/api/taller/entrar',{request:data.request,code:built.mails.at(-1).text.match(/\b\d{6}\b/)[0]})).data.session;};
  return {call,enter,...built};
}
const item=(extra={})=>({items:[{name:'Ramo Mediano',quantity:1}],totalCents:79900,date:inDays(3),time:'13-17',name:'Lucía Ramos',pickup:true,...extra});
const request=n=>'pedido-de-prueba-'+String(n).padStart(6,'0');

test('apagado (valor por defecto): las rutas del taller no existen y lo demás es idéntico',async()=>{
  const off=await setup({}),on=await setup(),list=built=>built.routes.map(route=>route.method+' '+route.path);
  for(const path of PATHS)assert.equal((await off.call(path,{})).status,404,path);
  assert.deepEqual(list(on).filter(route=>!/taller/.test(route)),list(off));assert.deepEqual(list(on).filter(route=>/taller/.test(route)),PATHS.map(path=>'POST '+path));
});
test('sin sesión no se ve ni se escribe nada, y lo primero que se revisa es la sesión',async()=>{
  const {call}=await setup(),bodies={dia:{},total:{items:[],date:inDays(3),pickup:true},guardar:{request:request(1),item:item()},corregir:{order:'AL-270101-AAAA',changes:{}},abono:{request:request(1),order:'AL-270101-AAAA',cents:1,method:'efectivo'},estado:{order:'AL-270101-AAAA',status:'listo'}};
  for(const [name,body] of Object.entries(bodies))for(const session of ['x'.repeat(43),'',null]){
    const answer=await call('/api/taller/'+name,{session,...body});assert.equal(answer.status,401,name);assert.deepEqual(answer.data,{error:'Tu sesión terminó.',code:'session'});
  }
  for(const [name,body] of Object.entries(bodies))assert.equal((await call('/api/taller/'+name,body)).status,400,name);
});
test('recorrido: entrar, anotar con anticipo, abonar, mover, entregar y salir',async()=>{
  const {call,enter}=await setup(),session=await enter(),ask=async(name,body={})=>{const answer=await call('/api/taller/'+name,{session,...body});assert.equal(answer.status,200,name+' '+JSON.stringify(answer.data));return answer.data;};
  const {order}=await ask('guardar',{request:request(1),item:item(),payment:{cents:30000,method:'efectivo'}});assert.equal(order.status,'apartado');
  assert.equal((await ask('abono',{request:request(2),order:order.order,cents:49900,method:'tarjeta'})).order.status,'pagado');
  await ask('corregir',{order:order.order,changes:{date:inDays(4)}});await ask('estado',{order:order.order,status:'entregado'});
  assert.equal((await ask('dia',{date:inDays(3)})).slots[1].orders.length,0);const day=await ask('dia',{date:inDays(4)});assert.equal(day.slots[1].orders[0].stage,'entregado');
  assert.equal((await ask('total',{items:[{name:'Ramo Mediano',quantity:1}],date:inDays(4),pickup:true})).totalCents,59900);
  await ask('salir');assert.equal((await call('/api/taller/dia',{session})).status,401);
});
test('lo que anota el taller cierra el horario en la página, sin decir cuántos hay',async()=>{
  const {call,enter}=await setup(),session=await enter(),day=inDays(5);// En los datos de ejemplo ese día admite 2, 6 y 0 ramos; las mañanas ya están llenas.
  const view=(await call('/api/entregas')).data;assert.deepEqual(view.times[day],['09-13','17-20']);
  const full=await call('/api/taller/guardar',{session,request:request(1),item:item({date:day,time:'09-13'})});assert.equal(full.status,409);assert.deepEqual(full.data.full,{reason:'horario_lleno',used:2,limit:2});
  const shop=await call('/api/pedidos',{items:[{id:'1',quantity:1}],zone:'Coyoacán',expectedTotalCents:79900,name:'Ana López',phone:'5512345678',email:'ana@example.com',recipient:'María',street:'Calle 12',neighborhood:'Centro',postalCode:'06000',date:day,time:'09-13',dedication:'',notes:'',accepted:true});
  assert.equal(shop.status,400);assert.equal(shop.data.code,'time');assert.deepEqual(shop.data.delivery,{reason:'horario_lleno',next:null,times:['13-17','flexible']});assert.doesNotMatch(JSON.stringify(shop.data),/used|limit/);
});
test('otro sitio no puede usar el taller y los intentos de entrar tienen tope por conexión',async()=>{
  const {call}=await setup();assert.equal((await call('/api/taller/dia',{session:'x'},{origin:'https://otro.example'})).status,403);
  for(let index=0;index<10;index++)assert.equal((await call('/api/taller/codigo',{email:'x@example.com'},{ip:'9.9.9.9'})).status,200);
  assert.equal((await call('/api/taller/codigo',{email:'x@example.com'},{ip:'9.9.9.9'})).status,429);assert.equal((await call('/api/taller/codigo',{email:'x@example.com'},{ip:'8.8.8.8'})).status,200);
});
test('una falla de la base o de la hoja en el taller no dice nada por dentro ni detiene la venta',async()=>{
  const {call,enter}=await setup(),session=await enter();
  const bad=await call('/api/taller/estado',{session,order:{},status:'listo'});assert.equal(bad.status,404);
  assert.equal((await call('/api/taller/guardar',{session,request:request(1),item:item({nombre:'x'})})).status,400);assert.equal((await call('/api/entregas')).status,200);
});

test('cada función solo entra a lo suyo: lo demás responde 403 y no trae datos',async()=>{
  const {call,enter}=await setup(),session=await enter(),day=inDays(5),keys={};
  for(const role of ['armar','repartir']){const answer=await call('/api/taller/acceso',{session,name:'Ayuda '+role,role,until:day});assert.equal(answer.status,200,JSON.stringify(answer.data));keys[role]=answer.data.key;}
  const bodies={dia:{},total:{items:[],date:day,pickup:true},guardar:{request:request(1),item:item()},corregir:{order:'AL-270101-AAAA',changes:{}},abono:{request:request(1),order:'AL-270101-AAAA',cents:1,method:'efectivo'},estado:{order:'AL-270101-AAAA',status:'listo'},
    accesos:{},acceso:{name:'Otra',role:'armar',until:day},quitar:{id:'a'.repeat(64)},armar:{date:day},repartir:{date:day},flor:{from:day,to:day}};
  const allowed={armar:['armar','flor'],repartir:['repartir']};
  for(const [role,key] of Object.entries(keys))for(const [name,body] of Object.entries(bodies)){
    const answer=await call('/api/taller/'+name,{session:key,...body});
    if(allowed[role].includes(name)){assert.equal(answer.status,200,role+' '+name+' '+JSON.stringify(answer.data));continue;}
    assert.equal(answer.status,403,role+' '+name);assert.deepEqual(answer.data,{error:'Tu acceso no incluye esto.',code:'role'});
  }
  assert.equal((await call('/api/taller/accesos',{session})).data.helpers.length,2,'ningún ayudante creó ni quitó accesos');
  for(const name of ['armar','repartir','flor'])assert.equal((await call('/api/taller/'+name,{session,...bodies[name]})).status,200,'el propietario ve '+name);
});
