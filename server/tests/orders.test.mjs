import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createOrders,orderKey,noticeProof,verifyHmac} from '../src/orders.mjs';
import {createOrdersStore} from '../src/orders-store.mjs';
import {createDeliveries} from '../src/deliveries.mjs';
import {createCatalog} from '../src/catalog.mjs';
import {ClipError} from '../src/clip.mjs';
import {createMailer} from '../src/mailer.mjs';
import {HttpError} from '../src/http.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';
import {createFakeClip} from '../dev/fake-clip.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',cotizaciones:'Cotizaciones'};
const secret='secreto-de-prueba-con-mas-de-32-caracteres';
const START=Date.UTC(2026,10,16,18,0,0),MINUTE=60000;
// 2 × Ramo Mediano (599) a Coyoacán: 2 × 694.84 + 200 = 1,589.68
const input=(extra={})=>({items:[{id:'1',quantity:2}],zone:'Coyoacán',expectedTotalCents:158968,name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María Pérez',street:'Av. Universidad 1200',neighborhood:'Del Valle',postalCode:'03100',date:'2026-11-20',time:'13-17',dedication:'Feliz día',notes:'',...extra});

function setup({mailFails=false,customerFails=false,noteFails=false,clip}={}){
  // mails: avisos al propietario · customer: confirmaciones al cliente.
  const state={now:START,mails:[],customer:[]};
  const sheets=createFixtureSheets({root,tabs});
  const store=createOrdersStore({sheets,tab:'Pedidos'});
  if(noteFails){const patch=store.patch;store.patch=async(id,changes)=>{if('notes' in changes)throw Error('Google no respondió');return patch(id,changes);};}
  const fake=clip||createFakeClip();
  const catalog=createCatalog({sheets,tabs,previous,convert,now:()=>state.now});
  // El correo real con un transporte de prueba: así también se prueba a quién se le puede escribir.
  const mailer=createMailer({user:'tienda@example.com',pass:'x',to:'dueno@example.com',transport:{sendMail:async mail=>{
    const customer=mail.to!=='dueno@example.com';
    if(mailFails||(customerFails&&customer))throw Error('SMTP caído');
    if(customer)state.customer.push({...mail,to:mail.to.address});else state.mails.push(mail);
  }}});
  const orders=createOrders({store,catalog,deliveries:createDeliveries({catalog,store,now:()=>state.now}),clip:fake,mailer,core,ivaRate:0.16,appSecret:secret,publicApiUrl:'https://api.example',siteUrl:'https://tienda.example',sheetLink:async row=>'https://hoja.example/#fila='+row,now:()=>state.now,log:()=>{}});
  return {state,sheets,store,fake,orders};
}
const paid=fake=>fake.payments().filter(p=>p.status==='approved').length;

test('llaves HMAC: correctas, distintas por uso y verificadas en tiempo constante',()=>{
  const key=orderKey('AL-261116-ABCD',secret);
  assert.match(key,/^[a-f0-9]{64}$/);assert.notEqual(key,noticeProof('AL-261116-ABCD',secret));assert.notEqual(key,orderKey('AL-261116-ABCE',secret));
  assert.equal(verifyHmac(key,key),true);assert.equal(verifyHmac(key,key.slice(1)+'0'),false);assert.equal(verifyHmac(key,'corta'),false);assert.equal(verifyHmac(key,null),false);
});
test('create escribe la fila pendiente con importes del servidor',async()=>{
  const {orders,store}=setup();
  const result=await orders.create(input());
  assert.match(result.order,/^AL-261116-[A-HJ-NP-Z2-9]{4}$/);assert.equal(result.key,orderKey(result.order,secret));assert.equal(result.totalCents,158968);
  const row=await store.find(result.order);
  assert.equal(row.status,'pendiente');assert.equal(row.products,'2 × Ramo Mediano');assert.equal(row.subtotalCents,119800);assert.equal(row.ivaCents,19168);assert.equal(row.shippingCents,20000);assert.equal(row.totalCents,158968);
  assert.equal(row.address,'Av. Universidad 1200, Del Valle, C.P. 03100');assert.equal(row.time,'13:00–17:00');assert.equal(row.zone,'Coyoacán');assert.equal(row.recipient,'María Pérez');
});
test('si el total o el carrito cambiaron no se crea el pedido y se devuelve la cotización nueva',async()=>{
  const {orders,store}=setup();
  await assert.rejects(orders.create(input({expectedTotalCents:100})),e=>e instanceof HttpError&&e.status===409&&e.code==='total_changed'&&e.body.quote.totalCents===158968);
  await assert.rejects(orders.create(input({items:[{id:'15',quantity:1}],expectedTotalCents:1})),e=>e.status===409&&e.code==='cart_changed'&&e.body.quote.removed.length===1);
  await assert.rejects(orders.create(input({zone:'Ecatepec'})),e=>e.status===409&&e.code==='cart_changed');
  assert.equal((await store.list()).length,0);
});
test('pago aprobado: se verifica en Clip, queda pagado y se avisa una sola vez',async()=>{
  const {orders,store,fake,state}=setup();
  const {order,key}=await orders.create(input());
  assert.deepEqual(await orders.pay({order,key,token:'tok_aprobada'}),{status:'pagado',order,totalCents:158968,mailed:true});
  const row=await store.find(order);
  assert.equal(row.status,'pagado');assert.equal(row.paymentId,fake.payments()[0].id);assert.match(row.receipt,/^DEMO/);
  assert.equal(state.mails.length,1);assert.match(state.mails[0].subject,new RegExp(order));assert.match(state.mails[0].text,/\$1,589\.68/);assert.match(state.mails[0].text,/https:\/\/hoja\.example\/#fila=2/);assert.match(state.mails[0].text,/María Pérez/);
  // Reintentos del navegador no cobran de nuevo ni repiten el correo.
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'pagado');assert.equal((await orders.status({order,key})).status,'pagado');
  assert.equal(paid(fake),1);assert.equal(state.mails.length,1);
});
test('doble clic: dos pagos simultáneos producen un solo cobro',async()=>{
  const {orders,fake}=setup();
  const {order,key}=await orders.create(input());
  const results=await Promise.all([orders.pay({order,key,token:'tok_aprobada'}),orders.pay({order,key,token:'tok_aprobada'}),orders.pay({order,key,token:'tok_aprobada'})]);
  assert.deepEqual(results.map(r=>r.status),['pagado','pagado','pagado']);assert.equal(fake.payments().length,1);
});
test('pago rechazado: el pedido vuelve a pendiente y admite otra tarjeta',async()=>{
  const {orders,store,state}=setup();
  const {order,key}=await orders.create(input());
  const rejected=await orders.pay({order,key,token:'tok_rechazada'});
  assert.equal(rejected.status,'rechazado');assert.match(rejected.message,/fondos|rechazó/);assert.equal((await store.find(order)).status,'pendiente');assert.equal(state.mails.length,0);
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'pagado');
});
test('token inválido se trata como rechazo; credenciales malas dejan el pedido pendiente y responden 503',async()=>{
  const {orders,store}=setup();
  const {order,key}=await orders.create(input());
  assert.equal((await orders.pay({order,key,token:'token_desconocido'})).status,'rechazado');
  for(const token of ['','x',null,'con espacios','x'.repeat(300)])await assert.rejects(orders.pay({order,key,token}),e=>e.status===400);
  const broken=setup({clip:{charge:async()=>{throw new ClipError('config','x');},get:async()=>{throw new ClipError('config','x');}}});
  const second=await broken.orders.create(input());
  await assert.rejects(broken.orders.pay({order:second.order,key:second.key,token:'tok_aprobada'}),e=>e.status===503);
  assert.equal((await broken.store.find(second.order)).status,'pendiente');assert.equal((await store.find(order)).status,'pendiente');
});
test('respuesta perdida: queda verificando, no admite otro cobro y el aviso de Clip lo resuelve',async()=>{
  const {orders,store,fake,state}=setup();
  const {order,key}=await orders.create(input());
  assert.equal((await orders.pay({order,key,token:'tok_perdida'})).status,'verificando');
  assert.equal((await store.find(order)).status,'verificando');
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'verificando');assert.equal(fake.payments().length,1);
  assert.equal((await orders.status({order,key})).status,'verificando');
  const paymentId=fake.payments()[0].id,proof=noticeProof(order,secret);
  await orders.notify({order,proof,paymentId});
  assert.equal((await store.find(order)).status,'pagado');assert.equal((await store.find(order)).paymentId,paymentId);
  await orders.notify({order,proof,paymentId});await orders.notify({order,proof,paymentId});
  assert.equal(state.mails.length,1);
});
test('aviso falso: sin prueba válida se rechaza y un pago ajeno no cambia nada',async()=>{
  const {orders,store,fake,state}=setup();
  const first=await orders.create(input()),second=await orders.create(input({items:[{id:'1',quantity:1}],expectedTotalCents:89484}));
  await assert.rejects(orders.notify({order:first.order,proof:'0'.repeat(64),paymentId:'x'.repeat(20)}),e=>e.status===403);
  await assert.rejects(orders.notify({order:first.order,proof:noticeProof(second.order,secret),paymentId:'x'.repeat(20)}),e=>e.status===403);
  // Un pago real y aprobado, pero de otro pedido y otro importe.
  await orders.pay({order:second.order,key:second.key,token:'tok_aprobada'});
  const foreign=fake.payments()[0].id;
  await orders.notify({order:first.order,proof:noticeProof(first.order,secret),paymentId:foreign});
  assert.equal((await store.find(first.order)).status,'pendiente');assert.equal((await store.find(first.order)).paymentId,'');
  await orders.notify({order:first.order,proof:noticeProof(first.order,secret),paymentId:'no-existe-en-clip-000'});
  assert.equal((await store.find(first.order)).status,'pendiente');assert.equal(state.mails.length,1);
  for(const paymentId of ['','../x',null,'a b'])await assert.rejects(orders.notify({order:first.order,proof:noticeProof(first.order,secret),paymentId}),e=>e.status===400);
});
test('3D Secure: pide verificación, sobrevive a una recarga y se resuelve al confirmar',async()=>{
  const {orders,store,fake,state}=setup();
  const {order,key}=await orders.create(input());
  const pending=await orders.pay({order,key,token:'tok_3ds'});
  assert.equal(pending.status,'requiere_3ds');assert.match(pending.url,/pago=/);assert.equal(pending.paymentId,fake.payments()[0].id);
  assert.equal((await store.find(order)).status,'verificando');
  const again=await orders.status({order,key});assert.equal(again.status,'requiere_3ds');assert.equal(again.url,pending.url);
  fake.confirm(pending.paymentId);
  assert.equal((await orders.status({order,key})).status,'pagado');assert.equal(state.mails.length,1);
  // Verificación fallida: vuelve a pendiente para intentar con otra tarjeta.
  const other=await orders.create(input());const failing=await orders.pay({order:other.order,key:other.key,token:'tok_3ds'});
  fake.confirm(failing.paymentId,false);
  assert.equal((await orders.status({order:other.order,key:other.key})).status,'rechazado');assert.equal((await store.find(other.order)).status,'pendiente');
});
test('un pedido vence a los 60 minutos y la limpieza cierra los abandonados',async()=>{
  const {orders,store,state,fake}=setup();
  const first=await orders.create(input()),second=await orders.create(input());
  state.now=START+59*MINUTE;assert.equal((await orders.status({order:first.order,key:first.key})).status,'pendiente');
  state.now=START+61*MINUTE;
  assert.equal((await orders.pay({order:first.order,key:first.key,token:'tok_aprobada'})).status,'vencido');assert.equal(fake.payments().length,0);
  await orders.sweep();
  assert.equal((await store.find(second.order)).status,'vencido');
  await assert.rejects(orders.pay({order:second.order,key:second.key,token:'tok_aprobada'}).then(r=>{if(r.status==='vencido')throw new HttpError(409,'vencido');}),e=>e.status===409);
});
test('limpieza: un cobro sin respuesta y sin aviso se marca para revisión y alerta una sola vez',async()=>{
  const {orders,store,state}=setup();
  const {order,key}=await orders.create(input());
  await orders.pay({order,key,token:'tok_perdida'});
  state.now=START+30*MINUTE;await orders.sweep();assert.equal(state.mails.length,0);
  state.now=START+61*MINUTE;await orders.sweep();await orders.sweep();
  const row=await store.find(order);
  assert.equal(row.status,'verificando');assert.match(row.notes,/\[sistema\] Revisar en el panel de Clip/);
  assert.equal(state.mails.length,1);assert.match(state.mails[0].subject,/Revisar/);
});
test('un pago aprobado que llega tarde gana sobre vencido; un segundo pago se señala',async()=>{
  const {orders,store,state,fake}=setup();
  const {order,key}=await orders.create(input());
  await orders.pay({order,key,token:'tok_perdida'});
  state.now=START+61*MINUTE;await orders.sweep();
  const paymentId=fake.payments()[0].id;
  await orders.notify({order,proof:noticeProof(order,secret),paymentId});
  assert.equal((await store.find(order)).status,'pagado');
  // Otro pago aprobado para el mismo pedido (no debería ocurrir): se anota y se alerta, sin tocar el estado.
  const extra=await fake.charge({amountCents:158968,token:'tok_aprobada',reference:order});
  await orders.notify({order,proof:noticeProof(order,secret),paymentId:extra.id});
  const row=await store.find(order);
  assert.equal(row.status,'pagado');assert.equal(row.paymentId,paymentId);assert.match(row.notes,/Segundo pago/);
  assert.ok(state.mails.some(mail=>/Segundo pago/.test(mail.subject)));
});
test('cancelar, llaves ajenas y pedidos inexistentes',async()=>{
  const {orders,store}=setup();
  const {order,key}=await orders.create(input());
  await assert.rejects(orders.status({order,key:orderKey('AL-261116-ZZZZ',secret)}),e=>e.status===403);
  await assert.rejects(orders.pay({order,key:'0'.repeat(64),token:'tok_aprobada'}),e=>e.status===403);
  await assert.rejects(orders.status({order:'AL-261116-ZZZZ',key:orderKey('AL-261116-ZZZZ',secret)}),e=>e.status===404);
  for(const id of ['', 'x', null, 'AL-261116-abcd', '../../etc'])await assert.rejects(orders.status({order:id,key}),e=>e.status===400||e.status===403);
  assert.equal((await orders.cancel({order,key})).status,'cancelado');assert.equal((await store.find(order)).status,'cancelado');
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'cancelado');
  const other=await orders.create(input());await orders.pay({order:other.order,key:other.key,token:'tok_perdida'});
  await assert.rejects(orders.cancel({order:other.order,key:other.key}),e=>e.status===409);
});
test('pago aprobado aunque Clip no permita consultar el pago: basta la respuesta del cobro',async()=>{
  const fake=createFakeClip();
  const {orders,store,state}=setup({clip:{...fake,get:async()=>{throw new ClipError('config','sin permiso');}}});
  const {order,key}=await orders.create(input());
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'pagado');
  const row=await store.find(order);
  assert.equal(row.status,'pagado');assert.equal(row.paymentId,fake.payments()[0].id);assert.equal(state.mails.length,1);
});
test('si Clip no devuelve la referencia, el pago propio se acepta y uno desconocido no',async()=>{
  const fake=createFakeClip(),blank=payment=>({...payment,reference:''});
  const {orders,store}=setup({clip:{...fake,charge:async data=>blank(await fake.charge(data)),get:async id=>blank(await fake.get(id))}});
  const first=await orders.create(input());
  const pending=await orders.pay({order:first.order,key:first.key,token:'tok_3ds'});
  fake.confirm(pending.paymentId);
  assert.equal((await orders.status({order:first.order,key:first.key})).status,'pagado');
  // Cobro sin respuesta: sin referencia, nada liga el pago del aviso con este pedido.
  const second=await orders.create(input());
  await orders.pay({order:second.order,key:second.key,token:'tok_perdida'});
  await orders.notify({order:second.order,proof:noticeProof(second.order,secret),paymentId:fake.payments().at(-1).id});
  assert.equal((await store.find(second.order)).status,'verificando');
});
test('limpieza: un pago identificado que no se puede confirmar alerta una sola vez',async()=>{
  const fake=createFakeClip();
  const {orders,store,state}=setup({clip:{...fake,get:async()=>{throw new ClipError('config','sin permiso');}}});
  const {order,key}=await orders.create(input());
  assert.equal((await orders.pay({order,key,token:'tok_3ds'})).status,'requiere_3ds');
  state.now=START+61*MINUTE;await orders.sweep();await orders.sweep();
  state.now=START+130*MINUTE;await orders.sweep();
  const row=await store.find(order);
  assert.equal(row.status,'verificando');assert.match(row.notes,/\[sistema\] Revisar en el panel de Clip: el pago \S+ sigue sin confirmarse/);
  assert.equal(state.mails.length,1);assert.match(state.mails[0].subject,/Revisar pedido/);assert.ok(state.mails[0].text.includes(row.paymentId));
});
test('pago: los datos de prevención y la IP llegan a Clip solo si tienen la forma esperada',async()=>{
  const fake=createFakeClip(),seen=[];
  const {orders}=setup({clip:{...fake,charge:async data=>{seen.push(data);return fake.charge(data);}}});
  const {order,key}=await orders.create(input());
  await orders.pay({order,key,token:'tok_rechazada',prevention:{sessionId:'f47ac10b-58cc',userAgent:'Mozilla/5.0 (iPhone)'},ip:'130.41.173.243'});
  assert.deepEqual(seen[0].prevention,{sessionId:'f47ac10b-58cc',userAgent:'Mozilla/5.0 (iPhone)'});assert.equal(seen[0].ip,'130.41.173.243');
  for(const prevention of [{sessionId:1,userAgent:'x'},{sessionId:'a'.repeat(300),userAgent:'x'},{sessionId:'a',userAgent:'x\u0000'},{sessionId:'a',userAgent:'x'.repeat(600)},'texto',{sessionId:'a',userAgent:'b',extra:1},undefined]){
    assert.equal((await orders.pay({order,key,token:'tok_rechazada',prevention,ip:'no es una ip'})).status,'rechazado');
    assert.equal(seen.at(-1).prevention,null);assert.equal(seen.at(-1).ip,'');
  }
});
test('si el correo falla el pedido sigue pagado y queda una nota',async()=>{
  const {orders,store}=setup({mailFails:true});
  const {order,key}=await orders.create(input());
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'pagado');
  const row=await store.find(order);assert.equal(row.status,'pagado');assert.match(row.notes,/\[sistema\] No se pudo enviar el correo de aviso/);
});

// ---- Confirmación al cliente y enlace del pedido ----
const SENT=/\[sistema\] Confirmación enviada al cliente/,UNSENT=/\[sistema\] No se pudo enviar la confirmación al cliente/;
test('al pagarse el pedido el cliente recibe un solo correo con el enlace privado de su pedido',async()=>{
  const {orders,store,state}=setup();
  const {order,key}=await orders.create(input());
  await orders.pay({order,key,token:'tok_aprobada'});await orders.pay({order,key,token:'tok_aprobada'});await orders.status({order,key});
  assert.equal(state.customer.length,1);
  const [mail]=state.customer;
  assert.equal(mail.to,'ana@example.com');assert.ok(mail.subject.includes(order));
  for(const part of [mail.text,mail.html])assert.ok(part.includes('https://tienda.example/mi-pedido.html#'+order+'.'+key));
  assert.match((await store.find(order)).notes,SENT);
});
test('antes de pagar no se envía nada al cliente, tampoco si el banco rechaza o el pedido vence',async()=>{
  const {orders,state}=setup();
  const {order,key}=await orders.create(input());
  await orders.pay({order,key,token:'tok_rechazada'});state.now=START+61*MINUTE;await orders.sweep();
  assert.equal(state.customer.length,0);
});
test('un pago resuelto después (aviso de Clip repetido y limpieza) también envía una sola confirmación',async()=>{
  const {orders,state,fake,store}=setup();
  const first=await orders.create(input());
  await orders.pay({order:first.order,key:first.key,token:'tok_perdida'});assert.equal(state.customer.length,0);
  const paymentId=fake.payments()[0].id,proof=noticeProof(first.order,secret);
  await Promise.all([1,2,3].map(()=>orders.notify({order:first.order,proof,paymentId})));
  assert.equal(state.customer.length,1);
  // Verificación del banco que nadie volvió a consultar: la resuelve la limpieza.
  const second=await orders.create(input());
  const pending=await orders.pay({order:second.order,key:second.key,token:'tok_3ds'});
  fake.confirm(pending.paymentId);state.now=START+61*MINUTE;await orders.sweep();await orders.sweep();
  assert.equal((await store.find(second.order)).status,'pagado');assert.equal(state.customer.length,2);assert.equal(state.mails.length,2);
});
test('si falla el correo del cliente, el pago y el aviso al propietario siguen igual y queda una nota',async()=>{
  const {orders,store,state}=setup({customerFails:true});
  const {order,key}=await orders.create(input({notes:'Tocar el timbre'}));
  assert.deepEqual(await orders.pay({order,key,token:'tok_aprobada'}),{status:'pagado',order,totalCents:158968});
  const row=await store.find(order);
  assert.equal(row.status,'pagado');assert.equal(state.mails.length,1);assert.match(row.notes,UNSENT);assert.match(row.notes,/^Tocar el timbre/);assert.doesNotMatch(row.notes,/correo de aviso/);
});
test('si no se puede escribir la nota, el pedido sigue pagado y no se repite el correo',async()=>{
  const {orders,store,state,fake}=setup({noteFails:true});
  const {order,key}=await orders.create(input());
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'pagado');
  await orders.notify({order,proof:noticeProof(order,secret),paymentId:fake.payments()[0].id});
  assert.equal((await store.find(order)).status,'pagado');assert.equal(state.customer.length,1);assert.equal(state.mails.length,1);
});
test('un correo mal escrito en la hoja no detiene nada: se anota y listo',async()=>{
  const {orders,store,state,sheets}=setup();
  const {order,key}=await orders.create(input());
  await sheets.writeRange('Pedidos','K2',[['ana@example.com, otra@example.com']]);
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'pagado');
  assert.equal(state.customer.length,0);assert.match((await store.find(order)).notes,UNSENT);
});
test('un aviso repetido de Clip no regresa a pagado lo que el propietario ya marcó ni repite correos',async()=>{
  for(const typed of ['Entregado','en camino','cancelado','reembolsado']){
    const {orders,store,state,sheets,fake}=setup();
    const {order,key}=await orders.create(input());
    await orders.pay({order,key,token:'tok_aprobada'});
    await sheets.writeRange('Pedidos','C2',[[typed]]);
    const proof=noticeProof(order,secret);
    await orders.notify({order,proof,paymentId:fake.payments()[0].id});
    assert.equal((await store.find(order)).status,typed.toLowerCase(),typed);assert.equal(state.customer.length,1,typed);assert.equal(state.mails.length,1,typed);
    // Un segundo pago distinto sí se señala, sin tocar lo que escribió el propietario.
    const extra=await fake.charge({amountCents:158968,token:'tok_aprobada',reference:order});
    await orders.notify({order,proof,paymentId:extra.id});
    const row=await store.find(order);assert.equal(row.status,typed.toLowerCase(),typed);assert.match(row.notes,/Segundo pago/);assert.equal(state.customer.length,1,typed);
  }
});
test('si el propietario canceló a mano un pago en verificación y luego Clip lo aprueba, el pago gana',async()=>{
  const {orders,store,state,sheets,fake}=setup();
  const {order,key}=await orders.create(input());
  const pending=await orders.pay({order,key,token:'tok_3ds'});
  await sheets.writeRange('Pedidos','C2',[['cancelado']]);fake.confirm(pending.paymentId);
  await orders.notify({order,proof:noticeProof(order,secret),paymentId:pending.paymentId});
  assert.equal((await store.find(order)).status,'pagado');assert.equal(state.customer.length,1);
});
test('ver: exige la llave del pedido y muestra el estado que escribió el propietario',async()=>{
  const {orders,sheets}=setup();
  const {order,key}=await orders.create(input());
  assert.equal((await orders.view({order,key})).status,'pendiente');
  await orders.pay({order,key,token:'tok_aprobada'});
  const view=await orders.view({order,key});
  assert.equal(view.order,order);assert.equal(view.status,'pagado');assert.equal(view.totalCents,158968);assert.equal(view.recipient,'María');
  await sheets.writeRange('Pedidos','C2',[['Entregado']]);
  assert.equal((await orders.view({order,key})).label,'Entregado');assert.equal((await orders.status({order,key})).status,'entregado');
  await sheets.writeRange('Pedidos','C2',[['no contesta el timbre']]);
  assert.equal((await orders.status({order,key})).status,'en_proceso');
  await assert.rejects(orders.view({order,key:'0'.repeat(64)}),e=>e.status===403);
  await assert.rejects(orders.view({order:'AL-261116-ZZZZ',key:orderKey('AL-261116-ZZZZ',secret)}),e=>e.status===404);
});
test('ver resuelve un pago en verificación y cierra un pedido vencido, igual que la consulta de estado',async()=>{
  const {orders,state,fake}=setup();
  const first=await orders.create(input()),second=await orders.create(input());
  const pending=await orders.pay({order:first.order,key:first.key,token:'tok_3ds'});
  assert.equal((await orders.view({order:first.order,key:first.key})).status,'verificando');
  fake.confirm(pending.paymentId);assert.equal((await orders.view({order:first.order,key:first.key})).status,'pagado');
  state.now=START+61*MINUTE;assert.equal((await orders.view({order:second.order,key:second.key})).status,'vencido');
});
test('pedidos de un correo: solo los suyos, los más nuevos primero, sin intentos sin pagar y con su llave',async()=>{
  const {orders,store,state,sheets}=setup();
  const buy=async(extra,token='tok_aprobada')=>{state.now+=MINUTE;const created=await orders.create(input(extra));if(token)await orders.pay({...created,token});return created;};
  const first=await buy(),second=await buy({name:'Ana Nueva',phone:'+525587654321'});await buy({},null);await buy({email:'luis@example.com'});const lost=await buy({},'tok_perdida');
  const row=(await store.find(first.order)).row;await sheets.writeRange('Pedidos','K'+row,[[' ANA@Example.com ']]);await sheets.writeRange('Pedidos','C'+row,[['Entregado']]);
  const unpaid=await orders.create(input());await orders.cancel(unpaid);
  const {orders:list,contact}=await orders.forEmail('ana@example.com');
  assert.deepEqual(list.map(item=>item.order),[lost.order,second.order,first.order]);
  assert.deepEqual(list.map(item=>item.status),['verificando','pagado','entregado']);assert.equal(list[1].key,second.key);
  for(const secretText of ['Universidad','5512345678','Feliz día'])assert.ok(!JSON.stringify(list).includes(secretText));
  assert.deepEqual(contact,{name:'Ana López'},'sin teléfono: quien compró pudo escribir mal su correo');
  assert.deepEqual(await orders.forEmail('nadie@example.com'),{orders:[],contact:null});assert.deepEqual(await orders.forEmail(''),{orders:[],contact:null});
});
