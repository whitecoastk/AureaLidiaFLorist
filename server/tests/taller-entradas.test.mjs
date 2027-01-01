// Entradas hostiles contra las rutas del taller: nunca un error interno, nunca una escritura a medias, nunca datos sin sesión.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../src/http.mjs';
import {loadEnv} from '../src/env.mjs';
import {buildRoutes} from '../src/main.mjs';

const ORIGIN='http://127.0.0.1:4173',day=new Date(Date.now()-6*3600000+3*86400000).toISOString().slice(0,10);
const ODD=[null,true,0,-1,1e309,'','x',' ','\u0000','<img src=x onerror=alert(1)>','=HYPERLINK("http://x")','x'.repeat(5000),[],[[]],{},{toString:1},{length:3},['a'],'__proto__','constructor','2027-02-31'];
test('ningún valor raro en ningún campo provoca un error interno ni se guarda',async()=>{
  const env=loadEnv({CATALOG_SOURCE:'fixture',TALLER_ENABLED:'si',NOTIFY_EMAIL:'duena@example.com'}),{routes,mails}=await buildRoutes(env),errors=[],app=createApp({routes,allowedOrigins:env.allowedOrigins,log:error=>errors.push(error)});
  let ip=0;const call=async(name,body)=>{const response=await app(new Request('http://api.test/api/taller/'+name,{method:'POST',headers:{Origin:ORIGIN,'Content-Type':'application/json'},body:typeof body==='string'?body:JSON.stringify(body)}),{ip:String(ip++)});return {status:response.status,data:await response.json()};};
  const {data:{request}}=await call('codigo',{email:'duena@example.com'}),{data:{session}}=await call('entrar',{request,code:mails.at(-1).text.match(/\b\d{6}\b/)[0]});
  const item={items:[{name:'Ramo Mediano',quantity:1}],totalCents:79900,date:day,time:'13-17',name:'Lucía',pickup:false,zone:'Coyoacán',shippingCents:20000,phone:'5512345678',recipient:'Julia',address:'Calle 5',dedication:'Feliz día',notes:'x',stems:'5 rosa',origin:'WhatsApp'};
  const good=await call('guardar',{session,request:'pedido-de-prueba-000001',item,payment:{cents:100,method:'efectivo'}});assert.equal(good.status,200,JSON.stringify(good.data));const id=good.data.order.order;
  const count=async()=>{let total=0;const view=(await call('dia',{session,date:day})).data;for(const slot of view.slots)total+=slot.orders.length;return total;},before=await count();
  const base={codigo:{email:'a@example.com'},entrar:{request,code:'123456'},dia:{session,date:day},total:{session,items:item.items,date:day,pickup:false,zone:'Coyoacán',shippingCents:null},guardar:{session,request:'pedido-de-prueba-000002',item,payment:null,force:false},corregir:{session,order:id,changes:{notes:'y'},force:false},abono:{session,request:'pedido-de-prueba-000003',order:id,cents:100,method:'efectivo'},estado:{session,order:id,status:'listo'},
    accesos:{session},acceso:{session,name:'Ana',role:'armar',until:day},quitar:{session,id:'a'.repeat(64)},armar:{session,date:day},repartir:{session,date:day},flor:{session,from:day,to:day},avance:{session,order:id,from:'listo',to:'armar'}};
  for(const [name,body] of Object.entries(base))for(const key of Object.keys(body))for(const value of ODD){
    const answer=await call(name,{...body,[key]:value});assert.ok(answer.status<500,name+'.'+key+' = '+JSON.stringify(value)+' → '+answer.status);
    if(key==='session')assert.equal(answer.status,401,name);
  }
  for(const key of Object.keys(item))for(const value of ODD){
    const changed=await call('corregir',{session,order:id,changes:{[key]:value}});assert.ok(changed.status<500,'corregir '+key+' = '+JSON.stringify(value));
    if(!['name','recipient','address','dedication','notes','stems','zone','phone','shippingCents'].includes(key))assert.notEqual(changed.status===200&&typeof value!=='boolean',true,key+' = '+JSON.stringify(value));
  }
  for(const raw of ['','null','[]','{','"x"','{"session":'+'['.repeat(5000)+'}'])for(const name of Object.keys(base))assert.ok((await call(name,raw)).status<500,name+' '+raw.slice(0,20));
  assert.deepEqual(errors.map(error=>error.message),[]);assert.ok(await count()<=before+1,'«guardar» con un campo opcional raro no multiplica pedidos');
  // Una fórmula se guarda como texto: la escritura en la hoja es literal (RAW).
  const formula=await call('corregir',{session,order:id,changes:{notes:'=IMPORTXML("http://x")'}});assert.equal(formula.data.order.notes,'=IMPORTXML("http://x")');
});
test('con la llave de un ayudante, tampoco: ni errores internos, ni cambios en pedidos que no ve, ni datos ajenos en los avisos',async()=>{
  const env=loadEnv({CATALOG_SOURCE:'fixture',TALLER_ENABLED:'si',NOTIFY_EMAIL:'duena@example.com'}),{routes,mails}=await buildRoutes(env),errors=[],app=createApp({routes,allowedOrigins:env.allowedOrigins,log:error=>errors.push(error)});
  let ip=0;const call=async(name,body)=>{const response=await app(new Request('http://api.test/api/taller/'+name,{method:'POST',headers:{Origin:ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(body)}),{ip:String(ip++)});return {status:response.status,data:await response.json()};};
  const {data:{request}}=await call('codigo',{email:'duena@example.com'}),{data:{session}}=await call('entrar',{request,code:mails.at(-1).text.match(/\b\d{6}\b/)[0]});
  const date=n=>new Date(Date.now()-6*3600000+n*86400000).toISOString().slice(0,10),find=async(n,name)=>(await call('dia',{session,date:date(n)})).data.slots.flatMap(slot=>slot.orders).find(order=>order.name===name);
  const near=await find(1,'Nora Ejemplo'),far=await find(5,'Lucía Ejemplo'),shop=await find(1,'Alma Ejemplo');
  for(const role of ['armar','repartir']){
    const {key}=(await call('acceso',{session,name:'Ayuda',role,until:date(2)})).data,to=role==='armar'?'listo':'entregado';
    const bodies={[role]:{session:key,date:date(1)},avance:{session:key,order:near.order,from:'armar',to,...(role==='repartir'?{payment:{cents:1,method:'efectivo'}}:{})},...(role==='armar'?{flor:{session:key,from:date(1),to:date(1)}}:{})};
    for(const [name,body] of Object.entries(bodies))for(const field of Object.keys(body))for(const value of ODD){
      const answer=await call(name,{...body,[field]:value});assert.ok(answer.status<500,role+' '+name+'.'+field+' = '+JSON.stringify(value)+' → '+answer.status);
      assert.doesNotMatch(JSON.stringify(answer.data),role==='armar'?/Cents|Nora|Coyoac|5500000006/:/totalCents|paidCents|Feliz cumpl/,role+' '+name+'.'+field);
    }
    assert.equal((await call('avance',{session:key,order:far.order,from:'armar',to})).status,404,'un pedido fuera de sus días');
    if(role==='repartir')assert.equal((await call('avance',{session:key,order:shop.order,from:'armar',to,payment:null})).status,404,'lo que se recoge en tienda');
  }
  assert.deepEqual(errors.map(error=>error.message),[]);assert.equal((await find(5,'Lucía Ejemplo')).stage,far.stage);assert.equal((await find(1,'Nora Ejemplo')).paidCents,near.paidCents);
});
