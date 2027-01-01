const {test}=require('node:test'),assert=require('node:assert/strict');
const {open}=require('./fixtures/mini-dom.cjs'),core=require('../assets/core.js');
const quote={payable:true,lines:[{name:'Ramo Mediano',quantity:1,lineCents:104284}],subtotalCents:89900,ivaCents:14384,shippingCents:0,totalCents:104284,zone:'Cuauhtémoc'};
const good={name:'Ana López',phone:'5512345678',email:'ana@example.com',recipient:'María Pérez',street:'Av. Universidad 1200',neighborhood:'Del Valle',postalCode:'06000',date:core.localDate(new Date(Date.now()+3*86400000)),time:'13-17'};
// Página de pedido en el paso 1, con carrito y zona elegidos. order: lo que responde POST /api/pedidos.
async function page(order,values={},priced=quote){
  const p=open({html:'pedido.html',scripts:['assets/checkout.js'],url:'https://aurealidiaflorist.com/pedido.html',session:{'aurea-cart-zone':'Cuauhtémoc'},dataset:{catalogSource:'api'},
    responses:{'/api/carrito':{status:200,body:priced},'/api/pedidos':order},catalog:{FloristCart:{items:()=>[{id:'1',quantity:1}],update(){}},FloristProducts:async()=>[],FloristCheckout:async()=>true}});
  await p.ready();assert.equal(p.ids['checkout-form'].hidden,false,'el formulario está a la vista');
  for(const [id,value] of Object.entries({...good,...values}))p.ids[id].value=value;p.ids.accepted.checked=true;
  const type=(id,value)=>{p.ids[id].value=value;return p.ids['checkout-form'].fire('input');};
  return Object.assign(p,{type,submit:()=>p.ids['checkout-form'].fire('submit'),error:id=>p.ids[id+'-error'].textContent,notice:()=>p.ids['checkout-notice'].textContent,sent:()=>p.calls.filter(call=>call.path==='/api/pedidos')});
}

test('si los pedidos no están disponibles se dice así, sin culpar a la conexión del cliente',async()=>{
  for(const status of [503,500]){
    const p=await page({status,body:{error:'x'}});await p.submit();
    assert.equal(p.sent().length,1);assert.match(p.notice(),/Por ahora no podemos recibir/,String(status));assert.doesNotMatch(p.notice(),/conexión/);assert.ok(p.ids['checkout-notice'].button('Escribir por WhatsApp ↗'));
  }
  const offline=await page(null);await offline.submit();assert.match(offline.notice(),/Revisa tu conexión/);
});
test('el resumen del pago dice «IVA incluido», o muestra el desglose si el servidor todavía lo envía',async()=>{
  const p=await page(null,{},{...quote,lines:[{name:'Ramo Mediano',quantity:1,lineCents:69500}],subtotalCents:69500,ivaCents:0,totalCents:69500});
  assert.equal(p.ids['checkout-iva-row'].hidden,true);assert.equal(p.ids['checkout-subtotal-label'].textContent,'Arreglos (IVA incluido)');assert.equal(p.ids['checkout-total'].textContent,'$695 MXN');
  const before=await page(null);
  assert.equal(before.ids['checkout-iva-row'].hidden,false);assert.equal(before.ids['checkout-iva-label'].textContent,'IVA (16 %)');assert.equal(before.ids['checkout-iva'].textContent,'$143.84');
});
test('el correo vacío y el mal escrito se explican distinto',async()=>{
  const p=await page(null,{email:'  '});await p.submit();assert.equal(p.error('email'),'Escribe tu correo electrónico.');
  for(const email of ['ana','ana@gmail','ana gmail.com','ana@gmail.']){await p.type('email',email);await p.submit();assert.match(p.error('email'),/nombre@ejemplo\.com/,email);}
  assert.equal(p.sent().length,0);
  const refused=await page({status:400,body:{code:'email'}});await refused.submit();assert.match(refused.error('email'),/nombre@ejemplo\.com/);
});
test('el aviso de un campo se quita al corregirlo, sin tocar los demás ni adelantar avisos nuevos',async()=>{
  const p=await page(null,{email:'ana@gmail',street:'x'});await p.submit();
  assert.ok(p.error('email'));assert.ok(p.error('street'));
  await p.type('email','ana@gmail.c');assert.ok(p.error('email'),'todavía incompleto');
  await p.type('email','ana@gmail.com');assert.equal(p.error('email'),'');assert.equal(p.ids.email.getAttribute('aria-invalid'),'false');assert.ok(p.error('street'));
  await p.type('name','');assert.equal(p.error('name'),'','los avisos nuevos esperan al botón');
});
test('lo que rechazó el servidor sigue señalado hasta que ese campo cambie',async()=>{
  const p=await page({status:400,body:{code:'date'}});await p.submit();assert.ok(p.error('date'));
  await p.type('notes','Tocar el timbre');assert.ok(p.error('date'));
  await p.type('date',core.localDate(new Date(Date.now()+5*86400000)));assert.equal(p.error('date'),'');
});
