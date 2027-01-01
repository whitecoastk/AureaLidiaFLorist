const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const core=require('../assets/core.js'),view=require('../assets/catalog-view.js'),products=require('../data/products.json');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const published=products.filter(p=>p.status==='published');
const live=p=>({...p,price:core.applyTax([p],0.16)[0].price,priceType:'fixed',availability:'available',buyable:true});

function browser({api='http://api.test',apiResponse,backup=[published[0]]}={}){
  const calls=[],events=[],html={dataset:{}};
  const document={documentElement:html,addEventListener(){},dispatchEvent:event=>events.push(event.type),getElementById:()=>null};
  const context={AbortSignal,document,CustomEvent:class{constructor(type){this.type=type;}},
    window:{FloristCore:core,FloristCatalogView:view,FLORIST_CONFIG:{api:{baseUrl:api},sheet:{enabled:true,id:'x'.repeat(20)}},FloristSheet:{load:async()=>{calls.push('google');throw Error('no debe usarse');}}},
    fetch:async url=>{calls.push(String(url));if(String(url)==='/data/catalog.json')return {ok:true,json:async()=>backup};return apiResponse();}};
  vm.runInNewContext(read('assets/live-catalog.js'),context);
  return {context,calls,events,html};
}

test('apiBaseUrl acepta vacío u origen sin barra final y rechaza lo demás',()=>{
  assert.equal(core.apiBaseUrl(''),'');assert.equal(core.apiBaseUrl(undefined),'');
  assert.equal(core.apiBaseUrl('https://api.aurealidiaflorist.com'),'https://api.aurealidiaflorist.com');
  assert.equal(core.apiBaseUrl('http://127.0.0.1:8787'),'http://127.0.0.1:8787');
  for(const bad of ['https://x.example/','https://x.example/ruta','ftp://x.example','//x.example','javascript:alert(1)','https://user:pass@x.example','https://x.example?a=1',42])assert.throws(()=>core.apiBaseUrl(bad),/api\.baseUrl/,String(bad));
});
test('Con servidor configurado el catálogo viene de /api/catalogo y nunca de Google',async()=>{
  const {context,calls,events,html}=browser({apiResponse:async()=>({ok:true,json:async()=>({products:[live(published[0])],zones:[{name:'Coyoacán',feeCents:20000},{name:'<b>x',feeCents:-1},{name:'Cuauhtémoc',feeCents:0}],ivaRate:0.16,stale:false})})});
  const loaded=await context.window.FloristProducts();
  assert.equal(loaded[0].buyable,true);assert.equal(loaded[0].price,core.applyTax([published[0]],0.16)[0].price);
  assert.equal(html.dataset.catalogSource,'api');assert.deepEqual(events,[]);
  assert.ok(calls.includes('http://api.test/api/catalogo'));assert.ok(!calls.includes('google'));assert.ok(calls.every(url=>!url.includes('docs.google.com')));
  assert.deepEqual(JSON.parse(JSON.stringify(await context.window.FloristZones())),[{name:'Coyoacán',feeCents:20000},{name:'Cuauhtémoc',feeCents:0}]);
});
test('Si el servidor falla se usa el respaldo: nada es comprable y se avisa',async()=>{
  for(const apiResponse of [async()=>({ok:false,status:503,json:async()=>({error:'x'})}),async()=>{throw Error('sin red');},async()=>({ok:true,json:async()=>({products:[{...live(published[0]),price:-1}],zones:[]})}),async()=>({ok:true,json:async()=>({products:[],zones:[]})})]){
    const {context,events,html}=browser({apiResponse,backup:[{...published[0],availability:'available'}]});
    const loaded=await context.window.FloristProducts();
    assert.equal(html.dataset.catalogSource,'backup');assert.equal(loaded[0].availability,'confirm');assert.ok(loaded.every(p=>!p.buyable));
    assert.deepEqual(events,['florist:catalog-fallback']);
    assert.equal((await context.window.FloristZones()).length,0);
  }
});
test('Una copia vencida del servidor se muestra sin opción de compra',async()=>{
  const {context,events,html}=browser({apiResponse:async()=>({ok:true,json:async()=>({products:[live(published[0])],zones:[{name:'Coyoacán',feeCents:20000}],stale:true})})});
  const loaded=await context.window.FloristProducts();
  assert.equal(loaded[0].buyable,false);assert.equal(html.dataset.catalogSource,'api-stale');assert.deepEqual(events,['florist:catalog-fallback']);
});
test('Sin servidor configurado se conserva la lectura actual de la hoja',async()=>{
  const {context,calls}=browser({api:''});
  await context.window.FloristProducts();
  assert.ok(calls.includes('google'));assert.ok(!calls.some(url=>url.includes('/api/catalogo')));
});
test('La tarjeta distingue precio final comprable de precio por confirmar',()=>{
  const config={staticIds:[]};
  const buyable=view.card(live(published[0]),config);
  assert.match(buyable,/IVA incluido · envío según tu zona/);assert.doesNotMatch(buyable,/sujetos a confirmación/);
  const pending=view.card({...published[0],availability:'confirm'},config);
  assert.match(pending,/Precio final y entrega sujetos a confirmación/);assert.doesNotMatch(pending,/IVA incluido · envío/);
  // El indicador solo lo concede el servidor: un producto local "disponible" no basta.
  assert.doesNotMatch(view.card({...published[0],availability:'available',priceType:'fixed'},config),/IVA incluido · envío/);
});
test('El sitio generado publica precios con IVA y la configuración del servidor',()=>{
  const config=JSON.parse(read('site.config.json'));
  assert.equal(config.pricing.ivaRate,0);assert.equal(typeof config.api.baseUrl,'string');
  const generated=read('assets/config.js');assert.match(generated,/"api":\{"baseUrl":/);
  assert.ok(generated.includes('"api":'+JSON.stringify({baseUrl:config.api.baseUrl})),'El sitio generado apunta a un servidor distinto al de site.config.json: ejecuta node scripts/build.cjs');assert.match(generated,/"pricing":\{"ivaRate":0\}/);
  const first=published.find(p=>p.id==='1'),catalog=JSON.parse(read('data/catalog.json'));
  // Precios aprobados por el propietario el 31 de diciembre de 2026. La copia se ve cuando el servidor no responde.
  assert.deepEqual(products.slice(0,20).map(p=>p.price),[695,1100,1505,635,1160,580,1565,440,345,1390,2085,1390,1045,925,580,1390,1505,465,695,1045]);
  assert.equal(first.price,695);assert.equal(catalog.find(p=>p.id==='1').price,695);
  const page=read('catalogo.html');assert.ok(page.includes('$695 MXN'));assert.ok(!page.includes('$694.84 MXN'));assert.ok(!page.includes('$599 MXN'));
  assert.ok(read('arreglos/'+first.slug+'.html').includes('$695 MXN'));
  assert.ok(!read('index.html').includes('por kilómetro'));assert.ok(!read('contacto.html').includes('$10 MXN'));
});
