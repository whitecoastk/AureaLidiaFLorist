import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createCatalog} from '../src/catalog.mjs';
import {catalogRoute} from '../src/routes/catalogo.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tabs={catalogo:'Catalogo',envio:'Envio'};
const header=['id','name','price','image','description','category','Disponible'];
const row=(id,name,price,available='Sí')=>[id,name,price,'ramo-rojo.jpg','',  'ramos',available];
const table=rows=>({cols:header.map(label=>({label})),rows:rows.map(r=>({c:r.map(v=>v===''?null:{v})}))});
const shipping=[['Zona','Tarifa MXN'],['Cuauhtémoc',0],['Miguel Hidalgo',100]];

function setup({catalogRows=[row(1,'Ramo Mediano',599),row(2,'Ramo Elegante Rosas',899,'No')],shippingRows=shipping}={}){
  const state={now:0,reads:0,catalogRows,shippingRows,failCatalog:false,failShipping:false,delay:0,logged:[]};
  const sheets={
    readTable:async()=>{state.reads++;if(state.delay)await new Promise(r=>setTimeout(r,state.delay));if(state.failCatalog)throw Error('Google Sheets respondió 500');return table(state.catalogRows);},
    readRows:async()=>{if(state.failShipping)throw Error('Google Sheets respondió 400');return state.shippingRows;},
  };
  const catalog=createCatalog({sheets,tabs,previous,convert,now:()=>state.now,log:e=>state.logged.push(e)});
  return {state,catalog,route:catalogRoute({catalog,ivaRate:0.16,core})};
}

test('lee una vez, reutiliza durante 60 s y vuelve a leer después',async()=>{
  const {state,catalog}=setup();
  const first=await catalog.get();assert.equal(first.stale,false);assert.equal(first.zones.length,2);assert.equal(state.reads,1);
  state.now=59000;await catalog.get();assert.equal(state.reads,1);
  state.now=60001;await catalog.get();assert.equal(state.reads,2);
});
test('diez consultas simultáneas comparten una sola lectura',async()=>{
  const {state,catalog}=setup();state.delay=20;
  const results=await Promise.all(Array.from({length:10},()=>catalog.get()));
  assert.equal(state.reads,1);assert.ok(results.every(r=>r.products.length>=2));
});
test('un error de captura en la hoja conserva la última copia buena marcada stale',async()=>{
  const {state,catalog}=setup();
  await catalog.get();
  state.now=61000;state.catalogRows=[row(1,'Ramo Mediano','599 pesos')];
  const stale=await catalog.get();
  assert.equal(stale.stale,true);assert.equal(stale.products.find(p=>p.id==='1').price,599);assert.equal(state.logged.length,1);
  // Mientras siga fallando se reintenta cada 15 s, no en cada visita.
  state.now=62000;await catalog.get();assert.equal(state.reads,2);
  state.now=61000+15001;state.catalogRows=[row(1,'Ramo Mediano',650)];
  const fresh=await catalog.get();assert.equal(fresh.stale,false);assert.equal(fresh.products.find(p=>p.id==='1').price,650);
});
test('ID repetido o disponibilidad desconocida también conservan la copia buena',async()=>{
  for(const bad of [[row(1,'A',599),row(1,'B',700)],[row(1,'A',599,'tal vez')]]){
    const {state,catalog}=setup();await catalog.get();
    state.now=61000;state.catalogRows=bad;
    const result=await catalog.get();assert.equal(result.stale,true);assert.equal(result.products.find(p=>p.id==='1').name,'Ramo Mediano');
  }
});
test('si la primera lectura falla no hay catálogo y la ruta responde 503 sin detalles',async()=>{
  const {state,catalog,route}=setup();state.failCatalog=true;
  await assert.rejects(catalog.get());
  const response=await route(new Request('http://api.test/api/catalogo'));
  assert.equal(response.status,503);assert.equal(await response.text(),'{"error":"Catálogo no disponible."}');
  // Sin copia previa no se martillea a Google en cada visita.
  const reads=state.reads;await assert.rejects(catalog.get());assert.equal(state.reads,reads);
  state.now=15001;state.failCatalog=false;assert.equal((await catalog.get()).stale,false);
});
test('si falla solo la pestaña de envío, el catálogo se sirve y las zonas conservan su último valor',async()=>{
  const first=setup();first.state.failShipping=true;
  const empty=await first.catalog.get();assert.equal(empty.stale,false);assert.deepEqual(empty.zones,[]);
  const {state,catalog}=setup();await catalog.get();
  state.now=61000;state.shippingRows=[['Zona','Tarifa MXN'],['Cuauhtémoc','gratis']];
  const kept=await catalog.get();assert.equal(kept.zones.length,2);assert.equal(kept.stale,false);
});
test('la ruta publica precios con IVA, disponibilidad y si se puede comprar',async()=>{
  const {route}=setup({catalogRows:[row(1,'Ramo Mediano',599),row(2,'Ramo Elegante Rosas',899,'No'),row(3,'Amor Eterno',1299,'Disponibilidad')]});
  const response=await route(new Request('http://api.test/api/catalogo'));
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'public, max-age=30');
  const body=await response.json();
  const byId=id=>body.products.find(p=>p.id===id);
  assert.equal(byId('1').price,694.84);assert.equal(byId('1').availability,'available');assert.equal(byId('1').buyable,true);
  assert.equal(byId('2').availability,'unavailable');assert.equal(byId('2').buyable,false);
  assert.equal(byId('3').availability,'confirm');assert.equal(byId('3').buyable,false);
  assert.ok(body.products.every(p=>p.status==='published'));
  assert.deepEqual(body.zones,[{name:'Cuauhtémoc',feeCents:0},{name:'Miguel Hidalgo',feeCents:10000}]);
  assert.equal(body.ivaRate,0.16);assert.equal(body.stale,false);
});
test('con copia stale nada se puede comprar',async()=>{
  const {state,route,catalog}=setup();await catalog.get();
  state.now=61000;state.failCatalog=true;
  const body=await (await route(new Request('http://api.test/api/catalogo'))).json();
  assert.equal(body.stale,true);assert.ok(body.products.length>0);assert.ok(body.products.every(p=>p.buyable===false));
});
test('fuente de ejemplo: 20 arreglos, 16 zonas, 14 comprables',async()=>{
  const sheets=createFixtureSheets({root,tabs});
  const catalog=createCatalog({sheets,tabs,previous,convert});
  const body=await (await catalogRoute({catalog,ivaRate:0.16,core})(new Request('http://api.test/api/catalogo'))).json();
  assert.equal(body.products.length,20);assert.equal(body.zones.length,16);
  assert.equal(body.products.filter(p=>p.buyable).length,14);
  assert.equal(body.products.filter(p=>p.availability==='unavailable').length,3);
});
test('si las reglas de entrega no se pudieron leer, el catálogo se muestra pero no ofrece pago en línea',async()=>{
  const {state}=setup();
  const sheets={readTable:async()=>table(state.catalogRows),readRows:async tab=>tab==='Entregas'?[['Fecha','Máximo de pedidos','Hora límite'],['14 feb',0]]:shipping};
  const catalog=createCatalog({sheets,tabs:{...tabs,entregas:'Entregas'},previous,convert});
  const response=await catalogRoute({catalog,ivaRate:0.16,core,checkout:true})(),data=await response.json();
  assert.equal(response.status,200);assert.equal(data.checkout,false);assert.equal(data.stale,false);assert.equal(data.products.find(p=>p.id==='1').buyable,true);
});
test('las recetas las usa el taller y nunca salen en el catálogo público, aunque estén mal escritas',async()=>{
  const withStems=async text=>({cols:[...header,'Tallos'].map(label=>({label})),rows:[{c:[...row(1,'Ramo Mediano',599),text].map(v=>v===''?null:{v})}]});
  const sheets={readRows:async()=>shipping,readTable:()=>withStems('24 rosa secreta')},first=createCatalog({sheets,tabs,previous,convert,log:()=>{}});
  assert.deepEqual((await first.get()).recipes.get('ramo mediano').stems,[{count:24,flower:'rosa secreta'}]);
  const body=await (await catalogRoute({catalog:first,ivaRate:0,core})()).text();assert.match(body,/Ramo Mediano/);assert.doesNotMatch(body,/secreta|tallos|recipe|stems/i);
  sheets.readTable=()=>withStems('=#REF!');const second=createCatalog({sheets,tabs,previous,convert,log:()=>{}}),data=await second.get();assert.equal(data.stale,false);assert.equal(data.recipes.get('ramo mediano').wrong,true);
});
