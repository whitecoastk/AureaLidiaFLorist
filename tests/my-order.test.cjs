const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {open}=require('./fixtures/mini-dom.cjs');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const id='AL-261116-ABCD',key='a1'.repeat(32),SAVED='aurea-my-order-v1';
const view=(extra={})=>({order:id,status:'pagado',label:'Pago confirmado',text:'Recibimos tu pago.',items:[{quantity:2,name:'Ramo <b>Mediano</b>'},{quantity:null,name:'Ramo especial'}],subtotalCents:119800,ivaCents:19168,shippingCents:0,totalCents:138968,delivery:'viernes 20 de noviembre de 2026',time:'13:00–17:00',recipient:'María',...extra});
const page=(options={})=>open({html:'mi-pedido.html',scripts:['assets/my-order.js'],url:'https://aurealidiaflorist.com/mi-pedido.html#'+id+'.'+key,responses:{'/api/pedidos/ver':{status:200,body:view()}},...options});

test('mi-pedido.html está generado, sin indexar, fuera del sitemap y publicado con su script',()=>{
  const html=read('mi-pedido.html'),manifest=JSON.parse(read('deploy-manifest.json'));
  assert.match(html,/<meta name="robots" content="noindex, follow">/);assert.equal((html.match(/<h1\b/g)||[]).length,1);assert.match(html,/<noscript>/);
  assert.match(html,/<script src="\/assets\/my-order\.js" defer><\/script>/);
  for(const file of ['mi-pedido.html','assets/my-order.js'])assert.ok(manifest.includes(file),file);
  assert.ok(!read('sitemap.xml').includes('mi-pedido'));
});
test('abre el pedido del enlace: la llave viaja en el cuerpo y desaparece de la barra de direcciones antes que nada',async()=>{
  const p=page();
  // Al cargar el script, antes de DOMContentLoaded, que es cuando arranca la medición opcional.
  assert.equal(p.atLoad,'https://aurealidiaflorist.com/mi-pedido.html');
  await p.ready();
  assert.equal(p.calls.length,1);assert.equal(p.calls[0].url,'https://api.test/api/pedidos/ver');assert.deepEqual(p.calls[0].body,{order:id,key});assert.equal(p.calls[0].options.credentials,'omit');assert.equal(p.calls[0].options.referrerPolicy,'no-referrer');
  assert.equal(p.ids['my-order'].hidden,false);assert.equal(p.ids['my-order-loading'].hidden,true);
  assert.equal(p.ids['my-order-status'].textContent,'Pago confirmado');assert.equal(p.ids['my-order-number'].textContent,id);
  assert.equal(p.ids['my-order-items'].children[0].textContent,'2 × Ramo <b>Mediano</b>');assert.equal(p.ids['my-order-items'].children[1].textContent,'Ramo especial');
  assert.equal(p.ids['my-order-shipping'].textContent,'Sin costo');assert.equal(p.ids['my-order-total'].textContent,'$1,389.68 MXN');assert.equal(p.ids['my-order-recipient'].textContent,'María');
  assert.ok(p.ids['my-order-whatsapp'].href.includes(id));
});
test('un pedido nuevo dice «IVA incluido» y uno anterior conserva su desglose',async()=>{
  const nuevo=page({responses:{'/api/pedidos/ver':{status:200,body:view({subtotalCents:139000,ivaCents:0,totalCents:139000})}}});await nuevo.ready();
  assert.equal(nuevo.ids['my-order-iva-row'].hidden,true);assert.equal(nuevo.ids['my-order-subtotal-label'].textContent,'Arreglos (IVA incluido)');assert.equal(nuevo.ids['my-order-subtotal'].textContent,'$1,390');
  const anterior=page();await anterior.ready();
  assert.equal(anterior.ids['my-order-iva-row'].hidden,false);assert.equal(anterior.ids['my-order-subtotal-label'].textContent,'Subtotal sin IVA');
  assert.equal(anterior.ids['my-order-iva-label'].textContent,'IVA (16 %)');assert.equal(anterior.ids['my-order-iva'].textContent,'$191.68');
});
test('la llave se recuerda solo en la pestaña: recargar funciona y nada queda en el dispositivo',async()=>{
  const p=page();await p.ready();
  assert.deepEqual(JSON.parse(p.session[SAVED]),{order:id,key});assert.deepEqual(p.local,{});
  const again=page({url:'https://aurealidiaflorist.com/mi-pedido.html',session:p.session});await again.ready();
  assert.equal(again.ids['my-order'].hidden,false);
});
test('«Cerrar este pedido» borra la llave y los datos de la pantalla',async()=>{
  const p=page();await p.ready();await p.ids['my-order-forget'].fire('click');
  assert.equal(p.session[SAVED],undefined);assert.equal(p.ids['my-order'].hidden,true);
  assert.equal(p.ids['my-order-items'].children.length,0);assert.equal(p.ids['my-order-recipient'].textContent,'');assert.match(p.ids['my-order-notice'].textContent,/cerramos/i);
});
test('sin enlace, con enlace incompleto o con llave ajena se explica qué hacer y no se guarda nada',async()=>{
  for(const url of ['https://aurealidiaflorist.com/mi-pedido.html','https://aurealidiaflorist.com/mi-pedido.html#'+id+'.abc','https://aurealidiaflorist.com/mi-pedido.html#<script>']){
    const p=page({url});await p.ready();
    assert.equal(p.calls.length,0,url);assert.equal(p.ids['my-order'].hidden,true);assert.match(p.ids['my-order-notice'].textContent,/enlace.*correo/i);assert.ok(p.ids['my-order-notice'].button('Escribir por WhatsApp ↗'));
  }
  for(const status of [400,403,404]){
    const p=page({responses:{'/api/pedidos/ver':{status}}});await p.ready();
    assert.equal(p.session[SAVED],undefined);assert.equal(p.ids['my-order'].hidden,true);assert.match(p.ids['my-order-notice'].textContent,/no es válido/);
  }
});
test('si el servidor falla se conserva la llave y se puede reintentar',async()=>{
  let up=false;
  const p=page({responses:{'/api/pedidos/ver':()=>up?{status:200,body:view()}:null}});await p.ready();
  assert.match(p.ids['my-order-notice'].textContent,/No pudimos consultar/);assert.ok(p.session[SAVED]);
  up=true;await p.ids['my-order-notice'].button('Reintentar').fire('click');
  assert.equal(p.ids['my-order'].hidden,false);assert.equal(p.ids['my-order-notice'].hidden,true);
  const busy=page({responses:{'/api/pedidos/ver':{status:429}}});await busy.ready();assert.match(busy.ids['my-order-notice'].textContent,/varias veces/);
});
test('si el servidor falla no se culpa a la conexión; sin red sí',async()=>{
  const down=page({responses:{'/api/pedidos/ver':{status:503}}});await down.ready();assert.doesNotMatch(down.ids['my-order-notice'].textContent,/conexión/);assert.ok(down.ids['my-order-notice'].button('Reintentar'));
  const offline=page({responses:{}});await offline.ready();assert.match(offline.ids['my-order-notice'].textContent,/conexión/);
});
test('pegar otro enlace con la página abierta muestra el otro pedido',async()=>{
  const p=page();await p.ready();
  const other='AL-261117-WXYZ';p.location.hash='#'+other+'.'+'b2'.repeat(32);await p.emit('hashchange');
  assert.equal(p.calls.at(-1).body.order,other);assert.equal(p.location.hash,'');
});
test('sin servidor de la tienda configurado se ofrece WhatsApp',async()=>{
  const p=page({config:{whatsapp:'525618689260',api:{baseUrl:''}}});await p.ready();
  assert.equal(p.calls.length,0);assert.ok(p.ids['my-order-notice'].button('Escribir por WhatsApp ↗'));
});
test('el script no inserta HTML ni usa almacenamiento permanente',()=>{
  const script=read('assets/my-order.js');assert.doesNotMatch(script,/innerHTML|outerHTML|insertAdjacentHTML|localStorage/);
});
// Página de pago abierta con un pedido guardado en la pestaña.
const checkout=async(state,{tracked=false,items=[{id:'ramo-mediano',quantity:1}]}={})=>{
  let cart=items;const saved={order:id,key,totalCents:138968,clipKey:'demo',...(tracked?{tracked}:{})};
  const p=open({html:'pedido.html',scripts:['assets/checkout.js'],url:'https://aurealidiaflorist.com/pedido.html',session:{'aurea-order-v1':JSON.stringify(saved),'aurea-cart-zone':'Roma'},dataset:{catalogSource:'api'},
    responses:{'/api/pedidos/estado':{status:200,body:state}},catalog:{FloristCart:{items:()=>cart,update(next){cart=next;}},FloristProducts:async()=>[],FloristCheckout:async()=>true}});
  await p.ready();
  return {...p,cart:()=>cart,saved:()=>p.session['aurea-order-v1']?JSON.parse(p.session['aurea-order-v1']):null,text:()=>p.ids['result-title'].textContent+' '+p.ids['result-text'].textContent};
};
const LINK='/mi-pedido.html#'+id+'.'+key;
test('después de pagar se ofrece el enlace del pedido y se avisa del correo solo si salió',async()=>{
  const sent=await checkout({status:'pagado',mailed:true});
  assert.equal(sent.ids['result-actions'].button('Ver mi pedido').href,LINK);assert.match(sent.text(),/confirmación por correo/);assert.equal(sent.cart().length,0);
  const unsent=await checkout({status:'pagado'});
  assert.equal(unsent.ids['result-actions'].button('Ver mi pedido').href,LINK);assert.doesNotMatch(unsent.text(),/correo/);
});
test('un pedido que la florería ya movió de estado lleva a su enlace, nunca dice que no hubo cobro y no bloquea otra compra',async()=>{
  for(const status of ['preparando','en_camino','entregado','reembolsado','en_proceso']){
    const p=await checkout({status});
    assert.equal(p.ids['result-actions'].button('Ver mi pedido').href,LINK,status);assert.doesNotMatch(p.text(),/ningún cobro/,status);
    assert.equal(p.cart().length,0,status+': lo ya comprado sale del carrito');assert.equal(p.saved().tracked,true,status);
    const next=await checkout({status},{tracked:true});
    assert.ok(next.calls.some(call=>call.path==='/api/carrito'),status+': con otro carrito se empieza un pedido nuevo');
  }
});
test('un pedido cancelado después de pagar no dice que no hubo cobro; cancelado sin pagar sí',async()=>{
  const paid=await checkout({status:'cancelado'},{tracked:true,items:[]});
  assert.doesNotMatch(paid.text(),/ningún cobro/);assert.equal(paid.ids['result-actions'].button('Ver mi pedido').href,LINK);
  const unpaid=await checkout({status:'cancelado'});
  assert.match(unpaid.text(),/ningún cobro/);assert.equal(unpaid.cart().length,1);assert.equal(unpaid.saved(),null);
});
