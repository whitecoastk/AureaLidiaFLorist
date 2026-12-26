import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createAccounts} from '../src/accounts.mjs';
import {createMemoryDocuments} from '../src/documents.mjs';

const core=createRequire(import.meta.url)('../../assets/core.js');
const MINUTE=60000,HOUR=60*MINUTE,DAY=24*HOUR,START=Date.UTC(2026,11,25,18);
const product=(id,name,extra={})=>({id,name,status:'published',availability:'available',priceType:'fixed',price:100,variations:[],...extra});
const address={label:'Casa de mamá',recipient:'María Pérez',street:'Av. Universidad 1200',neighborhood:'Del Valle',postalCode:'03100',zone:'Benito Juárez'};

function setup({google=null}={}){
  const state={now:START,mails:[],mailFails:false,ordersFail:false,catalogFails:false,asked:[],stale:false,
    products:[product('1','Ramo Mediano'),product('2','Rosas; especiales'),product('3','Agotado',{availability:'unavailable'})],
    orders:[{order:'AL-261220-ABCD',key:'k',items:[{quantity:2,name:'Ramo Mediano'},{quantity:1,name:'Agotado'},{quantity:1,name:'Ya no existe'}]}]};
  const docs=createMemoryDocuments();
  const accounts=createAccounts({docs,core,google,now:()=>state.now,log:()=>{},appSecret:'secreto-de-prueba-con-mas-de-32-caracteres',
    mailer:{send:async mail=>{if(state.mailFails)throw Error('SMTP caído');state.mails.push(mail);}},
    orders:{forEmail:async email=>{state.asked.push(email);if(state.ordersFail)throw Error('hoja caída');return {orders:email==='ana@example.com'?state.orders:[],contact:email==='ana@example.com'?{name:'Ana López'}:null};}},
    catalog:{get:async()=>{if(state.catalogFails)throw Error('catálogo caído');return {products:state.products,zones:[{name:'Benito Juárez'},{name:'Coyoacán'}],stale:state.stale};}}});
  const code=()=>state.mails.at(-1).text.match(/\b\d{6}\b/)[0];
  const login=async(email='ana@example.com',remember=false)=>{const {request}=await accounts.requestCode({email});return (await accounts.enter({request,code:code(),remember})).session;};
  return {state,docs,accounts,code,login};
}
const fails=(status,code)=>error=>error.status===status&&(!code||error.code===code);
const wrong=code=>code==='000000'?'000001':'000000';

test('código por correo: llega un número de 6 dígitos y con él se entra una sola vez',async()=>{
  const {accounts,state,code}=setup();
  const {request}=await accounts.requestCode({email:' Ana@Example.com '});
  assert.equal(state.mails.length,1);assert.equal(state.mails[0].to,'ana@example.com');assert.match(state.mails[0].text,/No compartas/);assert.ok(state.mails[0].html.includes(code()));
  assert.ok(!JSON.stringify(request).includes(code()));
  const entered=await accounts.enter({request,code:code(),remember:false});
  assert.match(entered.session,/^[A-Za-z0-9_-]{43}$/);assert.equal(entered.email,'ana@example.com');
  await assert.rejects(()=>accounts.enter({request,code:code(),remember:false}),fails(400,'expired'),'el código no se puede reutilizar');
});
test('la base nunca guarda el código, la sesión ni el identificador en claro',async()=>{
  const seen=[],docs=createMemoryDocuments(),spy={...docs,set:async(kind,id,data,options)=>{seen.push(kind+' '+id+' '+JSON.stringify(data)+' '+JSON.stringify(options||{}));return docs.set(kind,id,data,options);}};
  let mail;const accounts=createAccounts({docs:spy,core,now:()=>START,appSecret:'secreto-de-prueba-con-mas-de-32-caracteres',mailer:{send:async m=>{mail=m;}},orders:{},catalog:{}});
  const {request}=await accounts.requestCode({email:'ana@example.com'}),code=mail.text.match(/\b\d{6}\b/)[0];
  const {session}=await accounts.enter({request,code,remember:true});
  for(const secret of [request,session,'"'+code+'"'])assert.ok(!seen.some(line=>line.includes(secret)));
});
test('cinco intentos por código y diez minutos de vida',async()=>{
  const {accounts,state,code}=setup();
  const first=await accounts.requestCode({email:'ana@example.com'}),right=code();
  for(let i=0;i<5;i++)await assert.rejects(()=>accounts.enter({request:first.request,code:wrong(right)}),fails(400,i<4?'wrong_code':'expired'));
  await assert.rejects(()=>accounts.enter({request:first.request,code:right}),fails(400,'expired'),'agotado: ni el correcto sirve');
  const second=await accounts.requestCode({email:'ana@example.com'});state.now+=10*MINUTE+1;
  await assert.rejects(()=>accounts.enter({request:second.request,code:code()}),fails(400,'expired'));
});
test('intentos simultáneos no superan el máximo',async()=>{
  const {accounts,code}=setup();
  const {request}=await accounts.requestCode({email:'ana@example.com'}),bad=wrong(code());
  const results=await Promise.allSettled(Array.from({length:20},()=>accounts.enter({request,code:bad})));
  assert.equal(results.filter(r=>r.reason?.code==='wrong_code').length,4);
  await assert.rejects(()=>accounts.enter({request,code:code()}),fails(400,'expired'));
});
test('solicitudes, códigos y sesiones con forma rara se rechazan',async()=>{
  const {accounts}=setup();
  for(const email of ['','no','a@b','a@b.mx,c@d.mx','a@b.mx\nBcc: x@y.mx',null,{},'<a@b.mx>','a'.repeat(250)+'@b.mx'])await assert.rejects(()=>accounts.requestCode({email}),fails(400,'email'),String(email));
  for(const [request,code] of [['x','123456'],[null,'123456'],['a'.repeat(43),'12345'],['a'.repeat(43),123456],['a'.repeat(43),'123456']])await assert.rejects(()=>accounts.enter({request,code}),error=>error.status===400);
  for(const session of ['',null,{},'a'.repeat(43),'../x'])await assert.rejects(()=>accounts.view({session}),fails(401,'session'));
});
test('tope de códigos por correo y por día, también si el servidor se reinicia',async()=>{
  const {accounts,state,docs}=setup();
  for(let i=0;i<3;i++)await accounts.requestCode({email:'ana@example.com'});
  await assert.rejects(()=>accounts.requestCode({email:'ANA@example.com'}),fails(429,'wait'));
  await accounts.requestCode({email:'otra@example.com'});
  const restarted=createAccounts({docs,core,now:()=>state.now,appSecret:'secreto-de-prueba-con-mas-de-32-caracteres',mailer:{send:async()=>{}},orders:{},catalog:{}});
  await assert.rejects(()=>restarted.requestCode({email:'ana@example.com'}),fails(429,'wait'));
  for(let i=0;i<7;i++){state.now+=16*MINUTE;await accounts.requestCode({email:'ana@example.com'});}
  state.now+=16*MINUTE;await assert.rejects(()=>accounts.requestCode({email:'ana@example.com'}),fails(429,'wait'),'diez al día');
  state.now+=DAY;await accounts.requestCode({email:'ana@example.com'});
  state.now+=2*DAY;for(let i=0;i<150;i++)await accounts.requestCode({email:'c'+i+'@example.com'});
  await assert.rejects(()=>accounts.requestCode({email:'uno-mas@example.com'}),fails(503,'closed'));
});
test('si el correo falla se avisa y el código no queda vivo',async()=>{
  const {accounts,state,docs}=setup();state.mailFails=true;
  await assert.rejects(()=>accounts.requestCode({email:'ana@example.com'}),fails(503,'mail'));
  assert.deepEqual(await docs.expired('codigos',START+DAY),[]);
});
test('sesión: 12 horas, o 30 días si se pide mantenerla; salir la termina',async()=>{
  const {accounts,state,login}=setup();
  const short=await login(),long=await login('ana@example.com',true);
  state.now+=12*HOUR+1;
  await assert.rejects(()=>accounts.view({session:short}),fails(401,'session'));assert.equal((await accounts.view({session:long})).email,'ana@example.com');
  state.now+=30*DAY;await assert.rejects(()=>accounts.view({session:long}),fails(401,'session'));
  const a=await login(),b=await login();
  await accounts.leave({session:a});await assert.rejects(()=>accounts.view({session:a}),fails(401,'session'));assert.ok(await accounts.view({session:b}));
  const c=await login();await accounts.leave({session:b,everywhere:true});await assert.rejects(()=>accounts.view({session:c}),fails(401,'session'));
  await accounts.leave({session:'a'.repeat(43)});
});
test('la cuenta muestra solo los pedidos del correo verificado y sigue abriendo si la hoja falla',async()=>{
  const {accounts,state,login}=setup();
  const ana=await accounts.view({session:await login()});
  assert.deepEqual(ana.orders,state.orders);assert.deepEqual(ana.contact,{name:'Ana López'});assert.deepEqual(ana.zones,['Benito Juárez','Coyoacán']);
  const luis=await accounts.view({session:await login('luis@example.com')});assert.deepEqual(luis.orders,[]);assert.deepEqual(state.asked,['ana@example.com','luis@example.com']);
  state.ordersFail=true;state.catalogFails=true;const partial=await accounts.view({session:await login('eva@example.com')});assert.equal(partial.orders,null);assert.deepEqual(partial.addresses,[]);assert.deepEqual(partial.zones,[]);
});
test('direcciones: guardar, corregir, no duplicar, borrar y validar',async()=>{
  const {accounts,login}=setup(),session=await login();
  const saved=await accounts.save({session,kind:'address',item:address});
  assert.equal(saved.addresses.length,1);const {id,...rest}=saved.addresses[0];assert.match(id,/^[a-f0-9]{16}$/);assert.deepEqual(rest,address);
  assert.equal((await accounts.save({session,kind:'address',item:{...address,label:'Mamá',street:'av.  universidad 1200'}})).addresses.length,1,'la misma dirección se actualiza');
  const edited=await accounts.save({session,kind:'address',item:{...address,id,recipient:'Rosa'}});assert.equal(edited.addresses.length,1);assert.equal(edited.addresses[0].recipient,'Rosa');
  for(const [field,value] of [['recipient',''],['street','x'],['neighborhood',''],['postalCode','123'],['zone','Narnia'],['label','x'.repeat(41)],['recipient','a\nb']])await assert.rejects(()=>accounts.save({session,kind:'address',item:{...address,[field]:value}}),fails(400,field),field);
  await assert.rejects(()=>accounts.save({session,kind:'address',item:{...address,admin:true}}),fails(400));
  await assert.rejects(()=>accounts.save({session,kind:'address',item:{...address,id:'0'.repeat(16)}}),fails(404));
  await assert.rejects(()=>accounts.save({session,kind:'cuenta',item:{}}),fails(400));
  for(let i=1;i<10;i++)await accounts.save({session,kind:'address',item:{...address,street:'Calle número '+i}});
  await assert.rejects(()=>accounts.save({session,kind:'address',item:{...address,street:'Una más 11'}}),fails(400,'full'));
  assert.equal((await accounts.discard({session,kind:'address',id})).addresses.length,9);
});
test('fechas importantes: día y mes reales, con la preferencia de recordatorio',async()=>{
  const {accounts,login}=setup(),session=await login();
  const saved=await accounts.save({session,kind:'date',item:{title:'Cumpleaños de mamá',day:29,month:2,remind:true}});
  assert.deepEqual(saved.dates.map(({id,...rest})=>rest),[{title:'Cumpleaños de mamá',day:29,month:2,remind:true}]);
  for(const [field,item] of [['day',{day:31,month:4}],['day',{day:0,month:1}],['day',{day:1.5,month:1}],['day',{day:1,month:13}],['title',{title:''}],['remind',{remind:'sí'}]])await assert.rejects(()=>accounts.save({session,kind:'date',item:{title:'Boda',day:1,month:1,remind:false,...item}}),fails(400,field),JSON.stringify(item));
  assert.deepEqual((await accounts.discard({session,kind:'date',id:saved.dates[0].id})).dates,[]);
});
test('una cuenta no puede tocar las direcciones de otra',async()=>{
  const {accounts,login}=setup(),ana=await login(),luis=await login('luis@example.com');
  const {addresses:[mine]}=await accounts.save({session:ana,kind:'address',item:address});
  await assert.rejects(()=>accounts.save({session:luis,kind:'address',item:{...address,id:mine.id}}),fails(404));
  assert.deepEqual((await accounts.discard({session:luis,kind:'address',id:mine.id})).addresses,[]);
  assert.equal((await accounts.view({session:ana})).addresses.length,1);assert.deepEqual((await accounts.view({session:luis})).addresses,[]);
});
test('cambios simultáneos no se pisan',async()=>{
  const {accounts,login}=setup(),session=await login();
  await Promise.all([1,2,3,4].map(n=>accounts.save({session,kind:'address',item:{...address,street:'Calle número '+n}})));
  assert.equal((await accounts.view({session})).addresses.length,4);
});
test('pedir de nuevo devuelve lo que hoy se puede comprar y lo que falta; nunca precios viejos',async()=>{
  const {accounts,state,login}=setup(),session=await login();
  assert.deepEqual(await accounts.repeat({session,order:'AL-261220-ABCD'}),{items:[{id:'1',quantity:2}],missing:['Agotado','Ya no existe']});
  await assert.rejects(()=>accounts.repeat({session,order:'AL-261220-ZZZZ'}),fails(404));
  const luis=await login('luis@example.com');await assert.rejects(()=>accounts.repeat({session:luis,order:'AL-261220-ABCD'}),fails(404),'un pedido ajeno no existe');
  state.stale=true;await assert.rejects(()=>accounts.repeat({session,order:'AL-261220-ABCD'}),fails(503));
});
test('eliminar la cuenta borra direcciones, fechas y todas las sesiones',async()=>{
  const {accounts,login}=setup(),a=await login(),b=await login();
  await accounts.save({session:a,kind:'address',item:address});
  await assert.rejects(()=>accounts.erase({session:a}),fails(400));
  await accounts.erase({session:a,confirm:true});
  for(const session of [a,b])await assert.rejects(()=>accounts.view({session}),fails(401,'session'));
  assert.deepEqual((await accounts.view({session:await login()})).addresses,[],'al volver a entrar empieza vacía');
  for(const session of [a,b])await assert.rejects(()=>accounts.view({session}),fails(401,'session'),'una sesión anterior no revive con la cuenta nueva');
});
test('Google: entra con el correo verificado y comparte cuenta con el código por correo',async()=>{
  const {accounts,login}=setup({google:{verify:async credential=>{if(credential!=='bueno')throw Object.assign(Error('no'),{status:401,code:'google'});return {email:'ana@example.com'};}}});
  await accounts.save({session:await login(),kind:'address',item:address});
  const {session,email}=await accounts.enterWithGoogle({credential:'bueno',remember:false});
  assert.equal(email,'ana@example.com');assert.equal((await accounts.view({session})).addresses.length,1);
  await assert.rejects(()=>accounts.enterWithGoogle({credential:'malo'}),fails(401,'google'));
});
test('lo vencido se limpia solo al entrar',async()=>{
  const {accounts,state,docs,login}=setup();
  await login();await accounts.requestCode({email:'luis@example.com'});state.now+=2*DAY;
  await login('eva@example.com');await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(await docs.expired('sesiones',state.now),[]);assert.deepEqual(await docs.expired('codigos',state.now),[]);assert.deepEqual(await docs.expired('envios',state.now),[]);
});
