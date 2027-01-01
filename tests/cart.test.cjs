const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const cart=require('../assets/cart.js'),core=require('../assets/core.js'),view=require('../assets/catalog-view.js'),products=require('../data/products.json');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('parse nunca lanza y descarta datos rotos, viejos o manipulados',()=>{
  for(const raw of [null,undefined,'','{','{"a":1}','"x"','42','null','[{"id":"1","quantity":"2"}]','[{"id":1,"quantity":1}]','[{"id":"<script>","quantity":1}]','[{"id":"1","quantity":0}]','[{"id":"1","quantity":1.5}]','[null,[],"x"]'])assert.deepEqual(cart.parse(raw),[],String(raw));
  assert.deepEqual(cart.parse('[{"id":"1","quantity":2,"price":1,"name":"x"}]'),[{id:'1',quantity:2}]);
  assert.deepEqual(cart.parse('[{"id":"1","quantity":99}]'),[{id:'1',quantity:10}]);
  assert.deepEqual(cart.parse('[{"id":"1","quantity":2},{"id":"1","quantity":3}]'),[{id:'1',quantity:2}]);
  assert.equal(cart.parse(JSON.stringify(Array.from({length:30},(_,i)=>({id:'p'+i,quantity:1})))).length,20);
});
test('add suma hasta 10 por arreglo y admite 20 arreglos distintos',()=>{
  assert.deepEqual(cart.add([],'3'),[{id:'3',quantity:1}]);
  let items=cart.add([],'3',4);items=cart.add(items,'3',4);assert.deepEqual(items,[{id:'3',quantity:8}]);
  assert.deepEqual(cart.add(items,'3',9),[{id:'3',quantity:10}]);
  const full=Array.from({length:20},(_,i)=>({id:'p'+i,quantity:1}));
  assert.equal(cart.add(full,'nuevo').length,20);assert.equal(cart.add(full,'p0')[0].quantity,2);
  assert.deepEqual(cart.add([],'<b>'),[]);
  const original=[{id:'1',quantity:1}];cart.add(original,'1');assert.equal(original[0].quantity,1);
});
test('setQuantity ajusta, limita y elimina; count suma piezas',()=>{
  const items=[{id:'1',quantity:2},{id:'2',quantity:1}];
  assert.deepEqual(cart.setQuantity(items,'1',5),[{id:'1',quantity:5},{id:'2',quantity:1}]);
  assert.deepEqual(cart.setQuantity(items,'1',0),[{id:'2',quantity:1}]);
  assert.deepEqual(cart.setQuantity(items,'1',99)[0],{id:'1',quantity:10});
  assert.deepEqual(cart.setQuantity(items,'no-existe',3),items);
  assert.equal(cart.count(items),3);assert.equal(cart.count([]),0);
});
test('load y save toleran un almacenamiento bloqueado',()=>{
  const blocked={getItem(){throw Error('SecurityError');},setItem(){throw Error('QuotaExceeded');}};
  assert.deepEqual(cart.load(blocked),[]);assert.equal(cart.save(blocked,[{id:'1',quantity:1}]),false);
  assert.deepEqual(cart.load(undefined),[]);assert.equal(cart.save(undefined,[]),false);
  const memory={data:{},getItem(k){return this.data[k]??null;},setItem(k,v){this.data[k]=v;}};
  assert.equal(cart.save(memory,[{id:'1',quantity:2,price:5}]),true);
  assert.equal(memory.data['aurea-cart-v2'],'[{"id":"1","quantity":2}]');
  assert.deepEqual(cart.load(memory),[{id:'1',quantity:2}]);
});
test('el mensaje de WhatsApp resume el carrito con importes del servidor',()=>{
  const quote={lines:[{id:'1',name:'Ramo Mediano',quantity:2,unitCents:69484,lineCents:138968},{id:'2',name:'Ramo Elegante Rosas',quantity:1,unitCents:104284,lineCents:104284}],subtotalCents:209700,ivaCents:33552,shippingCents:10000,zone:'Miguel Hidalgo',totalCents:253252};
  const text=cart.message(quote,core.money);
  assert.match(text,/2 × Ramo Mediano/);assert.match(text,/\$1,389\.68/);assert.match(text,/Zona de entrega: Miguel Hidalgo/);assert.match(text,/Envío: \$100/);assert.match(text,/Total: \$2,532\.52 MXN/);
  const noZone=cart.message({...quote,shippingCents:null,zone:null,totalCents:243252},core.money);
  assert.match(noZone,/Zona de entrega: por confirmar/);assert.match(noZone,/Envío: por cotizar/);
  assert.match(cart.message({...quote,shippingCents:0,zone:'Cuauhtémoc',totalCents:243252},core.money),/Envío: sin costo/);
  assert.match(cart.reason('unavailable'),/no está disponible/);assert.match(cart.reason('not_found'),/ya no está en el catálogo/);assert.match(cart.reason('not_buyable'),/WhatsApp/);assert.equal(typeof cart.reason('otro'),'string');
});
test('el mensaje de WhatsApp lleva el día de entrega y, si todavía no tiene precio, lo pide',()=>{
  const quote={lines:[{id:'1',name:'Ramo Mediano',quantity:1,unitCents:113800,lineCents:113800}],shippingCents:10000,zone:'Miguel Hidalgo',totalCents:123800};
  assert.match(cart.message(quote,core.money,'domingo 14 de febrero'),/Día de entrega: domingo 14 de febrero\n[\s\S]*Total: \$1,238 MXN/);
  const open=cart.message({...quote,lines:[{...quote.lines[0],unitCents:null,lineCents:null}],totalCents:null},core.money,'domingo 21 de marzo');
  assert.match(open,/1 × Ramo Mediano\n/);assert.match(open,/Total: por confirmar/);assert.match(open,/¿Me dicen el precio/);assert.doesNotMatch(open,/\$0|NaN|null/);
});
test('solo los arreglos que el servidor marca comprables muestran Agregar al carrito',()=>{
  const config={staticIds:[]},p=products.find(p=>p.status==='published');
  const buyable={...p,priceType:'fixed',availability:'available',buyable:true};
  const card=view.card(buyable,config);
  assert.match(card,/<button type="button" class="btn" data-add-to-cart="[^"]+" data-product-name="[^"]+">Agregar al carrito<\/button>/);assert.doesNotMatch(card,/solicitud\.html/);
  const detail=view.product(buyable,config);assert.match(detail,/data-add-to-cart=/);assert.match(detail,/href="\/carrito\.html"/);
  for(const other of [{...p,availability:'confirm'},{...p,availability:'available'},{...buyable,buyable:'true'}]){
    assert.doesNotMatch(view.card(other,config),/data-add-to-cart/);assert.doesNotMatch(view.product(other,config),/data-add-to-cart/);
  }
  assert.doesNotMatch(view.card({...p,availability:'unavailable',buyable:false},config),/data-add-to-cart|solicitud\.html/);
  const hostile=view.card({...buyable,name:'"><img src=x onerror=1>'},config);assert.ok(!hostile.includes('<img src=x'));
});
test('la ficha dice cuánto costará en cada temporada y la tarjeta avisa si ya es precio de temporada',()=>{
  const config={staticIds:[]},base=products.find(p=>p.status==='published'),p={...base,priceType:'fixed',price:599,availability:'available',buyable:true,season:null,seasonal:[{name:'San Valentín',from:'2027-02-08',to:'2027-02-16',price:1138},{name:'<b>x</b>',from:'2027-03-21',to:'2027-03-21',price:899}]};
  const detail=view.product(p,config);
  assert.match(detail,/Entregas del 8 al 16 de febrero \(San Valentín\): <strong>\$1,138 MXN<\/strong>/);assert.match(detail,/Entregas del 21 de marzo \(&lt;b&gt;x/);
  assert.doesNotMatch(view.card(p,config),/San Valentín/);assert.match(view.card({...p,season:'San Valentín'},config),/Precio de San Valentín · IVA incluido/);
  // Lo que se confirma por WhatsApp no promete un precio de temporada, y una respuesta rara no rompe la ficha.
  assert.doesNotMatch(view.product({...p,buyable:false},config),/Entregas del 8/);
  for(const seasonal of [undefined,null,'x',[null,{name:'X',from:'8 feb',to:'',price:1}]])assert.doesNotMatch(view.product({...p,seasonal},config),/Entregas del/);
});
test('carrito.html está generado, sin indexar y con controles etiquetados',()=>{
  const html=read('carrito.html'),manifest=JSON.parse(read('deploy-manifest.json'));
  assert.match(html,/<meta name="robots" content="noindex, follow">/);assert.equal((html.match(/<h1\b/g)||[]).length,1);
  assert.match(html,/<label for="cart-zone">/);assert.match(html,/<select id="cart-zone"/);
  assert.match(html,/id="cart-totals"[^>]*aria-live="polite"/);assert.match(html,/<script src="\/assets\/cart-page\.js" defer><\/script>/);
  assert.match(html,/<noscript>/);
  for(const file of ['carrito.html','assets/cart.js','assets/cart-page.js'])assert.ok(manifest.includes(file),file);
  for(const file of manifest.filter(f=>f.endsWith('.html')&&f!=='taller.html')){
    const page=read(file);assert.match(page,/<script src="\/assets\/cart\.js" defer><\/script>/,file);assert.match(page,/<a class="cart-link" href="\/carrito\.html"/,file);
  }
  assert.ok(!read('sitemap.xml').includes('carrito.html'));
});
test('el script del carrito se inicia en el navegador sin almacenamiento disponible',()=>{
  const listeners={},link={hidden:true,setAttribute(k,v){this[k]=v;}},count={hidden:true,textContent:''};
  const document={addEventListener:(name,fn)=>listeners[name]=fn,dispatchEvent(){},getElementById:id=>id==='cart-count'?count:null,querySelector:s=>s==='.cart-link'?link:null,createElement:()=>({setAttribute(){},className:''}),body:{append(){}}};
  const window={FLORIST_CONFIG:{api:{baseUrl:'http://127.0.0.1:8787'}},addEventListener(){},get localStorage(){throw Error('SecurityError');}};
  window.document=document;
  assert.doesNotThrow(()=>vm.runInNewContext(read('assets/cart.js'),{window,document,CustomEvent:class{constructor(type){this.type=type;}},globalThis:window}));
  listeners.DOMContentLoaded?.();
  assert.equal(window.FloristCart.items().length,0);
  assert.equal(window.FloristCart.addItem('1'),true);assert.equal(window.FloristCart.items()[0].quantity,1);
  assert.equal(link.hidden,false);assert.equal(count.textContent,'1');
});
