const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const core=require('../assets/core.js'),view=require('../assets/catalog-view.js'),products=require('../data/products.json');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('pedido.html está generado, sin indexar y con cada campo etiquetado y con su error asociado',()=>{
  const html=read('pedido.html'),manifest=JSON.parse(read('deploy-manifest.json'));
  assert.match(html,/<meta name="robots" content="noindex, follow">/);assert.equal((html.match(/<h1\b/g)||[]).length,1);
  for(const id of ['name','phone','email','recipient','street','neighborhood','postalCode','date','time','dedication','notes']){
    assert.match(html,new RegExp('<label for="'+id+'">'),id);assert.match(html,new RegExp('id="'+id+'"[^>]*aria-describedby="'+id+'-error"'),id);assert.match(html,new RegExp('id="'+id+'-error"'),id);
  }
  for(const [id,token] of [['name','name'],['phone','tel'],['email','email'],['street','street-address'],['postalCode','postal-code']])assert.match(html,new RegExp('id="'+id+'"[^>]*autocomplete="'+token+'"'),id);
  assert.match(html,/<input id="accepted" name="accepted" type="checkbox"/);
  assert.match(html,/<dialog id="secure-dialog"[^>]*aria-labelledby="secure-title"/);assert.match(html,/<iframe id="secure-frame" title="[^"]+"/);
  assert.match(html,/id="payment-error" class="error" role="alert"/);assert.match(html,/<script src="\/assets\/checkout\.js" defer><\/script>/);assert.match(html,/<noscript>/);
  for(const file of ['pedido.html','assets/checkout.js'])assert.ok(manifest.includes(file),file);
  assert.ok(!read('sitemap.xml').includes('pedido.html'));
  // El SDK de Clip se carga solo al llegar al pago, nunca como script fijo de la página.
  assert.ok(!html.includes('sdk.clip.mx'));assert.ok(read('assets/checkout.js').includes("'https://sdk.clip.mx/js/clip-sdk.js'"));
});
test('el carrito ofrece continuar al pedido solo cuando el servidor lo habilita',()=>{
  const html=read('carrito.html');
  assert.match(html,/<a id="cart-checkout" class="btn" href="\/pedido\.html" hidden>Continuar con mi pedido<\/a>/);
  const script=read('assets/cart-page.js');assert.match(script,/canPay&&result\.payable===true/);
});
test('FloristCheckout solo es verdadero con respuesta vigente del servidor que lo declare',async()=>{
  const p=products.find(p=>p.status==='published');
  const live={...p,price:core.applyTax([p],0.16)[0].price,priceType:'fixed',availability:'available',buyable:true};
  const run=async response=>{
    const html={dataset:{}},document={documentElement:html,addEventListener(){},dispatchEvent(){},getElementById:()=>null};
    const context={AbortSignal,document,CustomEvent:class{constructor(type){this.type=type;}},window:{FloristCore:core,FloristCatalogView:view,FLORIST_CONFIG:{api:{baseUrl:'http://api.test'}}},
      fetch:async url=>String(url)==='/data/catalog.json'?{ok:true,json:async()=>[p]}:response()};
    vm.runInNewContext(read('assets/live-catalog.js'),context);
    return context.window.FloristCheckout();
  };
  const body=extra=>async()=>({ok:true,json:async()=>({products:[live],zones:[],stale:false,...extra})});
  assert.equal(await run(body({checkout:true})),true);
  assert.equal(await run(body({checkout:false})),false);assert.equal(await run(body({})),false);assert.equal(await run(body({checkout:'true'})),false);
  assert.equal(await run(body({checkout:true,stale:true})),false);
  assert.equal(await run(async()=>({ok:false,status:503,json:async()=>({})})),false);
});
test('sin servidor de la tienda, los precios que se leen de la hoja se muestran con IVA',async()=>{
  const base=products.find(p=>p.status==='published');
  // La hoja trae el precio sin IVA; las variaciones vienen de la copia estática, que ya lo incluye.
  const fromSheet={...base,price:599,priceType:'fixed',variations:[{id:'grande',label:'Grande',price:812,priceType:'fixed'}]};
  const quoted={...base,id:'cotizar-1',price:null,priceType:'quote',variations:[]};
  const html={dataset:{}},document={documentElement:html,addEventListener(){},dispatchEvent(){},getElementById:()=>null};
  const context={AbortSignal,document,CustomEvent:class{constructor(type){this.type=type;}},
    window:{FloristCore:core,FloristCatalogView:view,FLORIST_CONFIG:{api:{baseUrl:''},sheet:{enabled:true},pricing:{ivaRate:0.16}},FloristSheet:{load:async()=>[fromSheet,quoted]}},
    fetch:async()=>({ok:true,json:async()=>[base]})};
  vm.runInNewContext(read('assets/live-catalog.js'),context);
  const [first,second]=await context.window.FloristProducts();
  assert.equal(html.dataset.catalogSource,'google-sheets');
  assert.equal(first.price,694.84);assert.equal(first.variations[0].price,812);assert.equal(second.price,null);
});
test('la página de pedido nunca envía importes propios ni datos de tarjeta al servidor de la tienda',()=>{
  const script=read('assets/checkout.js');
  // Lo único numérico que viaja es el total que el servidor ya cotizó, para detectar cambios.
  assert.match(script,/expectedTotalCents:quote\.totalCents/);
  assert.doesNotMatch(script,/cardNumber|cvv|card_number|expir/i);
  assert.match(script,/event\.origin!==secureOrigin/);assert.match(script,/event\.source!==frame\.contentWindow/);
  assert.doesNotMatch(script,/innerHTML/);
});
test('el pago envía los datos de prevención de fraude que entrega el SDK de Clip, si existen',()=>{
  const script=read('assets/checkout.js');
  assert.match(script,/card\.preventionData/);assert.match(script,/data\.session_id/);assert.match(script,/data\.user_agent/);
  assert.match(script,/\.\.\.\(prevention\?\{prevention\}:\{\}\)/);
});
test('aviso de privacidad y condiciones describen la compra en línea y el papel de Clip',()=>{
  const privacy=read('privacidad.html'),terms=read('terminos.html');
  assert.match(privacy,/Compras en línea/);assert.match(privacy,/Clip/);assert.match(privacy,/no los ven ni los guardan/);assert.match(privacy,/17 de noviembre de 2026/);
  // Clip recibe también la IP y datos del navegador para su análisis de fraude: el aviso lo dice.
  assert.match(privacy,/prevenir fraudes/);assert.match(privacy,/dirección IP/);
  assert.match(terms,/Compras en línea/);assert.match(terms,/incluye IVA/);assert.doesNotMatch(terms,/Esta web no procesa pagos/);
});
test('las temporadas se escriben como se dicen',()=>{
  assert.equal(core.seasonRange('2027-02-08','2027-02-16'),'del 8 al 16 de febrero');assert.equal(core.seasonRange('2027-03-21','2027-03-21'),'el 21 de marzo');
  assert.equal(core.seasonRange('2026-12-30','2027-01-02'),'del 30 de diciembre al 2 de enero');
  assert.equal(core.seasonText({name:'San Valentín',from:'2027-02-08',to:'2027-02-16',priced:true}),'Precio de San Valentín, del 8 al 16 de febrero.');
  assert.equal(core.seasonText({name:'Día de las Madres',from:'2027-05-10',to:'2027-05-12',priced:true}),'Precio del Día de las Madres, del 10 al 12 de mayo.');
  assert.match(core.deliveryText('temporada','2027-03-22'),/^Para esa fecha todavía no vendemos en línea\. Escríbenos por WhatsApp y te damos el precio\..*lunes 22 de marzo\.$/);
  assert.match(core.deliveryText('temporada',null),/precio\.$/);
});
test('el catálogo anuncia cada temporada según tenga precio, no lo tenga o esté en curso',()=>{
  const valentine={name:'San Valentín',from:'2027-02-08',to:'2027-02-16',priced:true},spring={name:'Primavera',from:'2027-03-21',to:'2027-03-21',priced:false};
  assert.match(core.seasonNotice(valentine,'2026-12-31'),/^Las entregas del 8 al 16 de febrero tienen precio de San Valentín\./);
  assert.match(core.seasonNotice(valentine,'2027-02-10'),/^Estás viendo los precios de San Valentín, para entregas del 8 al 16 de febrero\. Para otro día/);
  assert.match(core.seasonNotice(spring,'2026-12-31'),/^Para entregas del 21 de marzo \(Primavera\) escríbenos por WhatsApp/);
});
test('las condiciones explican el precio por fecha y el cambio de una entrega a temporada',()=>{
  const terms=read('terminos.html');assert.match(terms,/depende del día de entrega/);assert.match(terms,/se paga la diferencia/);
});
test('la página de pedido explica por qué un día no se puede elegir y propone el siguiente libre',()=>{
  const view={today:'2027-02-08',last:'2027-05-09',todayTimes:['17-20','flexible'],closed:{'2027-02-14':'lleno','2027-02-15':'cerrado','2027-05-09':'cerrado'}};
  const problem=(date,time='13-17')=>core.deliveryProblem(view,{date,time});
  assert.deepEqual(problem('2027-02-14'),{field:'date',text:'Ese día ya no recibe más pedidos. El siguiente día disponible es el martes 16 de febrero.'});
  assert.equal(problem('2027-02-16'),null);
  assert.deepEqual(problem('2027-02-08'),{field:'time',text:'Ese horario ya empezó. Elige otro o cambia la fecha.'});
  assert.equal(problem('2027-02-08','17-20'),null);assert.equal(problem('2027-02-08',''),null);
  // Sin más días libres se ofrece WhatsApp en lugar de una fecha inventada.
  assert.match(problem('2027-05-09').text,/^Ese día no hacemos entregas\..*WhatsApp/);
  // Si el servidor no informó los días, la página no bloquea nada: el servidor valida al enviar.
  assert.equal(core.deliveryProblem(null,{date:'2027-02-14',time:'13-17'}),null);
});
test('un horario lleno se explica en su campo y dice cuáles quedan; sin esa información todo sigue igual',()=>{
  const view={today:'2027-02-08',last:'2027-05-09',todayTimes:['17-20','flexible'],closed:{},times:{'2027-02-14':['09-13','17-20']}};
  const problem=(date,time)=>core.deliveryProblem(view,{date,time});
  assert.deepEqual(problem('2027-02-14','09-13'),{field:'time',text:'Ese horario ya no tiene lugar para tu pedido. Todavía puedes elegir 13:00–17:00 u horario flexible.'});
  assert.equal(problem('2027-02-14','13-17'),null);assert.equal(problem('2027-02-14',''),null);assert.equal(problem('2027-02-13','09-13'),null);
  assert.equal(core.deliveryText('horario_lleno',null,['flexible']),'Ese horario ya no tiene lugar para tu pedido. Todavía puedes elegir horario flexible.');
  assert.equal(core.deliveryText('horario_lleno',null,['09-13','13-17','flexible']),'Ese horario ya no tiene lugar para tu pedido. Todavía puedes elegir 9:00–13:00, 13:00–17:00 u horario flexible.');
  assert.equal(core.deliveryText('horario_lleno'),'Ese horario ya no tiene lugar para tu pedido. Elige otro o cambia la fecha.');
  const {times,...old}=view;assert.equal(core.deliveryProblem(old,{date:'2027-02-14',time:'09-13'}),null);
});
