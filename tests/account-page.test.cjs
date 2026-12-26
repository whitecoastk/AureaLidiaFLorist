const {test,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {open}=require('./fixtures/mini-dom.cjs'),{copy}=require('./fixtures/site-copy.cjs');
const site=copy();after(()=>site.remove());
const built=site.build(config=>{config.accounts={enabled:true,googleClientId:''};});assert.ok(built.ok,built.error);
const html=site.read('cuenta.html'),checkoutHtml=site.read('pedido.html');
const SESSION='aurea-account-v1',session='s'.repeat(43),request='r'.repeat(43),key='a1'.repeat(32);
const saved=JSON.stringify({session,email:'ana@example.com'});
const address={id:'0011223344556677',label:'Mamá',recipient:'María <b>Pérez</b>',street:'Av. Universidad 1200',neighborhood:'Del Valle',postalCode:'03100',zone:'Benito Juárez'};
const account=(extra={})=>({email:'ana@example.com',addresses:[address],dates:[{id:'8899aabbccddeeff',title:'Aniversario',day:14,month:2,remind:true}],zones:['Benito Juárez','Coyoacán'],contact:{name:'Ana López'},
  orders:[{order:'AL-261220-ABCD',key,status:'entregado',label:'Entregado',text:'Gracias.',items:[{quantity:2,name:'Ramo Mediano'}],totalCents:138968,delivery:'domingo 20 de diciembre de 2026',time:'13:00–17:00',recipient:'María'}],...extra});
const ok=body=>({status:200,body});
function page({cart=[],...options}={}){
  const state={cart};
  const p=open({html,scripts:['assets/account.js'],url:'https://aurealidiaflorist.com/cuenta.html',config:{api:{baseUrl:'https://api.test'},whatsapp:'525618689260',accounts:{googleClientId:'',...options.accounts}},
    catalog:{FloristCart:{items:()=>state.cart,update(next){state.cart=next;return true;}}},...options});
  return Object.assign(p,{state,shown:()=>['account-signin','account-panel'].filter(id=>!p.ids[id].hidden)});
}
const paths=p=>p.calls.map(call=>call.path);

test('sin sesión: se ofrece entrar y no se consulta nada',async()=>{
  const p=page();await p.ready();
  assert.deepEqual(p.shown(),['account-signin']);assert.equal(p.calls.length,0);assert.equal(p.ids['account-code-form'].hidden,true);
  assert.equal(p.document.head.children.length,0,'sin ID de cliente no se carga nada de Google');
});
test('entrar con código: la sesión queda solo en la pestaña salvo que se pida mantenerla',async()=>{
  for(const remember of [false,true]){
    const p=page({responses:{'/api/cuenta/codigo':ok({request}),'/api/cuenta/entrar':ok({session,email:'ana@example.com'}),'/api/cuenta':ok(account())}});await p.ready();
    p.ids['account-email'].value=' ana@example.com ';p.ids['account-remember'].checked=remember;await p.ids['account-email-form'].fire('submit');
    assert.equal(p.ids['account-code-form'].hidden,false);assert.equal(p.ids['account-email-form'].hidden,true);
    p.ids['account-code'].value=' 123 456 ';await p.ids['account-code-form'].fire('submit');
    assert.deepEqual(p.calls.map(call=>call.body),[{email:'ana@example.com'},{request,code:'123456',remember},{session}]);
    assert.deepEqual(p.shown(),['account-panel']);
    assert.equal(p.session[SESSION],remember?undefined:saved);assert.equal(p.local[SESSION],remember?saved:undefined);
    for(const call of p.calls){assert.equal(call.options.credentials,'omit');assert.ok(!call.url.includes(session));}
  }
});
test('errores al entrar: correo mal escrito, código incorrecto, vencido, demasiados intentos y sin red',async()=>{
  const p=page();await p.ready();p.ids['account-email'].value='no-es-correo';await p.ids['account-email-form'].fire('submit');
  assert.equal(p.calls.length,0);assert.match(p.ids['account-email-error'].textContent,/válido/);
  for(const [answer,pattern] of [[{status:429,body:{code:'wait'}},/varios códigos/],[{status:503,body:{code:'closed'}},/hoy/],[null,/conexión/]]){
    const q=page({responses:{'/api/cuenta/codigo':answer}});await q.ready();q.ids['account-email'].value='ana@example.com';await q.ids['account-email-form'].fire('submit');
    assert.match(q.ids['account-email-error'].textContent,pattern);assert.equal(q.ids['account-email-form'].hidden,false);
  }
  for(const [answer,pattern] of [[{status:400,body:{code:'wrong_code'}},/no coincide/],[{status:400,body:{code:'expired'}},/venció/]]){
    const q=page({responses:{'/api/cuenta/codigo':ok({request}),'/api/cuenta/entrar':answer}});await q.ready();q.ids['account-email'].value='ana@example.com';await q.ids['account-email-form'].fire('submit');
    q.ids['account-code'].value='123456';await q.ids['account-code-form'].fire('submit');assert.match(q.ids['account-code-error'].textContent,pattern);assert.deepEqual(q.shown(),['account-signin']);
  }
});
test('con sesión: pedidos, direcciones y fechas se muestran como texto y con su enlace privado',async()=>{
  const p=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account())}});await p.ready();
  assert.deepEqual(p.shown(),['account-panel']);assert.equal(p.ids['account-who'].textContent,'ana@example.com');
  const orders=p.ids['account-orders'];assert.match(orders.textContent,/AL-261220-ABCD/);assert.match(orders.textContent,/Entregado/);assert.match(orders.textContent,/2 × Ramo Mediano/);assert.equal(orders.button('Ver pedido').href,'/mi-pedido.html#AL-261220-ABCD.'+key);
  assert.match(p.ids['account-addresses'].textContent,/María <b>Pérez<\/b>/);assert.match(p.ids['account-dates'].textContent,/14 de febrero/);
  const empty=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account({orders:[],addresses:[],dates:[]}))}});await empty.ready();assert.match(empty.ids['account-orders'].textContent,/Todavía no/);
  const down=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account({orders:null}))}});await down.ready();assert.match(down.ids['account-orders'].textContent,/No pudimos/);
});
test('sesión vencida: se borra y se pide entrar de nuevo; sin red se conserva',async()=>{
  const p=page({local:{[SESSION]:saved},responses:{'/api/cuenta':{status:401,body:{code:'session'}}}});await p.ready();
  assert.deepEqual(p.shown(),['account-signin']);assert.equal(p.local[SESSION],undefined);assert.match(p.ids['account-notice'].textContent,/terminó/);
  const q=page({local:{[SESSION]:saved}});await q.ready();
  assert.equal(q.local[SESSION],saved);assert.match(q.ids['account-notice'].textContent,/conexión/);assert.ok(q.ids['account-notice'].button('Reintentar'));
});
test('pedir de nuevo llena el carrito sin borrar lo que había; repetirlo no duplica',async()=>{
  const p=page({session:{[SESSION]:saved},cart:[{id:'9',quantity:1},{id:'1',quantity:1}],responses:{'/api/cuenta':ok(account()),'/api/cuenta/repetir':ok({items:[{id:'1',quantity:2}],missing:[]})}});await p.ready();
  for(let i=0;i<2;i++)await p.ids['account-orders'].button('Pedir de nuevo').fire('click');
  assert.deepEqual(p.calls.at(-1).body,{session,order:'AL-261220-ABCD'});
  assert.equal(JSON.stringify(p.state.cart),JSON.stringify([{id:'9',quantity:1},{id:'1',quantity:2}]));assert.deepEqual(p.visited,['/carrito.html','/carrito.html']);
});
test('pedir de nuevo avisa lo que falta y no cambia el carrito si ya no hay nada',async()=>{
  const some=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account()),'/api/cuenta/repetir':ok({items:[{id:'1',quantity:2}],missing:['Rosas <i>']})}});await some.ready();await some.ids['account-orders'].button('Pedir de nuevo').fire('click');
  assert.deepEqual(some.visited,[]);assert.match(some.ids['account-notice'].textContent,/Rosas <i>/);assert.equal(some.ids['account-notice'].button('Ver carrito').href,'/carrito.html');assert.equal(some.state.cart.length,1);
  const none=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account()),'/api/cuenta/repetir':ok({items:[],missing:['Ramo Mediano']})}});await none.ready();await none.ids['account-orders'].button('Pedir de nuevo').fire('click');
  assert.equal(none.state.cart.length,0);assert.match(none.ids['account-notice'].textContent,/ya no/);assert.equal(none.ids['account-notice'].button('Explorar arreglos').href,'/catalogo.html');
});
test('guardar, corregir y borrar una dirección',async()=>{
  const p=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account()),'/api/cuenta/guardar':body=>body.item.street==='x'?{status:400,body:{code:'street'}}:ok({addresses:[{...body.item,id:address.id}]}),'/api/cuenta/borrar':ok({addresses:[]})}});await p.ready();
  await p.ids['account-addresses'].button('Editar').fire('click');
  assert.equal(p.ids['address-form'].hidden,false);assert.equal(p.ids['address-street'].value,address.street);assert.equal(p.ids['address-zone'].value,address.zone);
  p.ids['address-street'].value='x';await p.ids['address-form'].fire('submit');assert.match(p.ids['address-street-error'].textContent,/calle/i);assert.equal(p.ids['address-form'].hidden,false);
  p.ids['address-street'].value='Calle 5 número 10';await p.ids['address-form'].fire('submit');
  assert.equal(p.calls.at(-1).body.kind,'address');assert.equal(p.calls.at(-1).body.item.id,address.id);assert.equal(p.ids['address-form'].hidden,true);assert.match(p.ids['account-addresses'].textContent,/Calle 5 número 10/);
  await p.ids['address-add'].fire('click');assert.equal(p.ids['address-street'].value,'');await p.ids['address-form'].fire('submit');assert.ok(!('id' in p.calls.at(-1).body.item));
  await p.ids['account-addresses'].button('Borrar').fire('click');assert.deepEqual(p.calls.at(-1).body,{session,kind:'address',id:address.id});assert.match(p.ids['account-addresses'].textContent,/Todavía no/);
});
test('guardar una fecha con su preferencia de recordatorio',async()=>{
  const p=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account({dates:[]})),'/api/cuenta/guardar':body=>ok({dates:[{...body.item,id:'1'.repeat(16)}]})}});await p.ready();
  await p.ids['date-add'].fire('click');p.ids['date-title'].value='Cumpleaños';p.ids['date-day'].value='5';p.ids['date-month'].value='6';p.ids['date-remind'].checked=false;await p.ids['date-form'].fire('submit');
  assert.deepEqual(p.calls.at(-1).body.item,{title:'Cumpleaños',day:5,month:6,remind:false});assert.match(p.ids['account-dates'].textContent,/5 de junio/);
  // No se promete algo que todavía no existe.
  assert.match(html,/[Tt]odavía no enviamos recordatorios/);
});
test('cerrar sesión limpia el dispositivo aunque no haya red',async()=>{
  const p=page({session:{[SESSION]:saved,'aurea-my-order-v1':'{}'},local:{[SESSION]:saved},responses:{'/api/cuenta':ok(account())}});await p.ready();
  await p.ids['account-leave'].fire('click');
  assert.equal(p.session[SESSION],undefined);assert.equal(p.local[SESSION],undefined);assert.equal(p.session['aurea-my-order-v1'],undefined);assert.deepEqual(p.shown(),['account-signin']);
  for(const id of ['account-orders','account-addresses','account-dates','account-who'])assert.equal(p.ids[id].textContent,'',id);
  assert.deepEqual(p.calls.at(-1).body,{session,everywhere:false});
});
test('cerrar sesión limpia la pantalla de inmediato, aunque el servidor tarde; en todos los dispositivos dice la verdad',async()=>{
  let answer;const p=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account()),'/api/cuenta/salir':()=>new Promise(resolve=>{answer=resolve;}),'/api/cuenta/codigo':ok({request})}});await p.ready();
  const leaving=p.ids['account-leave-all'].fire('click');
  assert.deepEqual(p.shown(),['account-signin']);assert.equal(p.session[SESSION],undefined);assert.equal(p.ids['account-orders'].textContent,'');assert.doesNotMatch(p.ids['account-notice'].textContent,/^Cerraste/);
  await new Promise(resolve=>setImmediate(resolve));answer(ok({ok:true}));await leaving;assert.match(p.ids['account-notice'].textContent,/en todos tus dispositivos/);assert.equal(p.ids['account-notice'].hidden,false);assert.equal(p.calls.at(-1).body.everywhere,true);
  p.ids['account-email'].value='ana@example.com';await p.ids['account-email-form'].fire('submit');assert.equal(p.ids['account-notice'].hidden,true,'el aviso anterior se quita al pedir un código');
  const q=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account())}});await q.ready();await q.ids['account-leave-all'].fire('click');assert.match(q.ids['account-notice'].textContent,/no pudimos cerrarla/);
});
test('eliminar la cuenta pide confirmar y solo dice que terminó si el servidor lo confirma',async()=>{
  let up=false;const p=page({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account()),'/api/cuenta/eliminar':()=>up?ok({ok:true}):{status:500,body:{}}}});await p.ready();
  await p.ids['account-erase'].fire('click');assert.ok(!paths(p).includes('/api/cuenta/eliminar'));assert.match(p.ids['account-erase-error'].textContent,/Marca/);
  p.ids['account-erase-confirm'].checked=true;await p.ids['account-erase'].fire('click');assert.deepEqual(p.shown(),['account-panel']);assert.match(p.ids['account-erase-error'].textContent,/No pudimos/);
  up=true;await p.ids['account-erase'].fire('click');assert.deepEqual(p.calls.at(-1).body,{session,confirm:true});assert.deepEqual(p.shown(),['account-signin']);assert.equal(p.session[SESSION],undefined);assert.match(p.ids['account-notice'].textContent,/Eliminamos/);
});
test('Google: el botón se carga solo sin sesión y su token va al servidor',async()=>{
  const client='123-abc.apps.googleusercontent.com';let options,holder;
  const p=page({accounts:{googleClientId:client},responses:{'/api/cuenta/google':ok({session,email:'ana@example.com'}),'/api/cuenta':ok(account())}});await p.ready();
  const [script]=p.document.head.children;assert.equal(script.getAttribute('src'),'https://accounts.google.com/gsi/client');
  p.window.google={accounts:{id:{initialize(value){options=value;},renderButton(element){holder=element;}}}};await script.fire('load');
  assert.equal(options.client_id,client);assert.equal(options.auto_select,false);assert.equal(holder,p.ids['account-google']);
  await options.callback({credential:'token.de.google'});assert.deepEqual(p.calls[0].body,{credential:'token.de.google',remember:false});assert.deepEqual(p.shown(),['account-panel']);
  const inside=page({accounts:{googleClientId:client},session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account())}});await inside.ready();assert.equal(inside.document.head.children.length,0);
});
const checkout=(options={})=>open({html:checkoutHtml,scripts:['assets/account.js'],url:'https://aurealidiaflorist.com/pedido.html',config:{api:{baseUrl:'https://api.test'},accounts:{googleClientId:''}},...options});
test('en el pedido, sin sesión se ofrece entrar como algo opcional, sin preguntar al servidor si un correo tiene cuenta',async()=>{
  assert.match(checkoutHtml,/<a[^>]*href="\/cuenta\.html\?volver=pedido"[^>]*>Iniciar sesión<\/a>/);assert.match(checkoutHtml,/puedes comprar sin (?:cuenta|iniciar sesión)/i);
  const p=checkout();await p.ready();p.ids.email.value='ana@example.com';await p.ids['checkout-form'].fire('input');await p.ids['checkout-form'].fire('submit');
  assert.equal(p.ids['account-invite'].hidden,false);assert.equal(p.calls.length,0);
  const inside=checkout({session:{[SESSION]:saved},responses:{'/api/cuenta':ok(account())}});await inside.ready();assert.equal(inside.ids['account-invite'].hidden,true);
  const ended=checkout({session:{[SESSION]:saved},responses:{'/api/cuenta':{status:401,body:{}}}});await ended.ready();assert.equal(ended.ids['account-invite'].hidden,false);
});
test('quien entra desde su pedido vuelve a él; no se acepta ninguna otra dirección de regreso',async()=>{
  const responses={'/api/cuenta/codigo':ok({request}),'/api/cuenta/entrar':ok({session,email:'ana@example.com'}),'/api/cuenta':ok(account())};
  for(const [query,expected] of [['?volver=pedido',['/pedido.html']],['',[]],['?volver=https://malo.example',[]],['?volver=//malo.example',[]]]){
    const p=page({url:'https://aurealidiaflorist.com/cuenta.html'+query,responses});await p.ready();
    if(expected.length)assert.equal(p.ids['account-notice'].button('Seguir sin iniciar sesión').href,'/pedido.html');else assert.equal(p.ids['account-notice'].hidden,true);
    p.ids['account-email'].value='ana@example.com';await p.ids['account-email-form'].fire('submit');p.ids['account-code'].value='123456';await p.ids['account-code-form'].fire('submit');
    assert.deepEqual(p.visited,expected,query);assert.equal(p.session[SESSION],saved);
  }
});
test('en el pedido, sin sesión no se consulta ni se muestra nada de la cuenta',async()=>{
  const p=checkout();await p.ready();
  assert.equal(p.calls.length,0);assert.equal(p.ids['account-saved'].hidden,true);assert.equal(p.ids['account-keep'].hidden,true);
});
test('en el pedido, con sesión se elige una dirección guardada sin pisar lo ya escrito',async()=>{
  const p=checkout({session:{[SESSION]:saved,'aurea-cart-zone':'Coyoacán'},responses:{'/api/cuenta':ok(account()),'/api/cuenta/guardar':ok({addresses:[address]})}});
  p.ids.name.value='Otro nombre';await p.ready();
  assert.equal(p.ids.name.value,'Otro nombre');assert.equal(p.ids.phone.value,'');assert.equal(p.ids.email.value,'ana@example.com');assert.equal(p.ids.street.value,'','la dirección la elige el cliente');
  assert.equal(p.ids['account-saved'].hidden,false);p.ids['account-address'].value=address.id;await p.ids['account-address'].fire('change');
  assert.equal(p.ids.recipient.value,address.recipient);assert.equal(p.ids.postalCode.value,'03100');assert.match(p.ids['account-address-hint'].textContent,/Benito Juárez.*Coyoacán/);
  await p.ids['checkout-form'].fire('submit');assert.ok(!paths(p).includes('/api/cuenta/guardar'),'guardar es opcional');
  p.ids['account-keep-address'].checked=true;await p.ids['checkout-form'].fire('submit');
  assert.deepEqual(p.calls.at(-1).body.item,{label:'',recipient:address.recipient,street:address.street,neighborhood:address.neighborhood,postalCode:'03100',zone:'Coyoacán'});
});
test('en el pedido, si la cuenta falla la compra sigue igual',async()=>{
  for(const responses of [{},{'/api/cuenta':{status:500,body:{}}}]){const p=checkout({session:{[SESSION]:saved},responses});await p.ready();assert.equal(p.ids['account-saved'].hidden,true);assert.equal(p.session[SESSION],saved);}
  const p=checkout({session:{[SESSION]:saved},responses:{'/api/cuenta':{status:401,body:{}}}});await p.ready();assert.equal(p.session[SESSION],undefined);
});
test('el script no inserta HTML',()=>{
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../assets/account.js'),'utf8'),/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
});
