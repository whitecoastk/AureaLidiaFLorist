const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('../assets/core.js'),view=require('../assets/catalog-view.js'),product=require('../data/products.json')[0];
test('Buscar admite acentos, mayúsculas y espacios sin cambiar nombres reales',()=>{
 const fixture={...product,name:'Orquídea blanca',description:'Composición botánica'};
 for(const query of ['orquidea','ORQUÍDEA','  orquídea ','composicion'])assert.equal(core.filterProducts([fixture],{query}).length,1);
 assert.equal(fixture.name,'Orquídea blanca');assert.equal(core.filterProducts([fixture],{query:'rosas'}).length,0);
});
test('Entrega imágenes responsivas solo para Cloudinary sin firma y conserva otras fuentes',()=>{
 const source='https://res.cloudinary.com/fixture/image/upload/v123/real.jpg';
 assert.match(core.deliveryImage(source,400),/upload\/f_auto,q_auto,c_limit,w_400\/v123\/real.jpg/);
 for(const image of ['resources/hero-flores.jpg','https://other.invalid/x.jpg',source+'?signature=private','https://res.cloudinary.com/fixture/image/upload/s--signed--/v123/a.jpg'])assert.equal(core.deliveryImage(image),image);
 const html=view.card({...product,images:[source]},{staticIds:[]},'h2');assert.match(html,/<h2 class="card-title">/);assert.match(html,/w_400/);assert.match(html,/w_1200/);assert.match(html,/sizes=/);
});
test('Un fallo inicial del respaldo permite reintentar y no conserva una promesa rechazada',async()=>{
 let count=0;const context={AbortSignal,CustomEvent:class{},document:{addEventListener(){},dispatchEvent(){}},window:{FloristCore:core,FloristCatalogView:view,FLORIST_CONFIG:{}},fetch:async()=>{if(++count===1)throw Error();return {ok:true,json:async()=>[product]};}};
 vm.runInNewContext(fs.readFileSync('assets/live-catalog.js','utf8'),context);
 await assert.rejects(context.window.FloristProducts());assert.equal((await context.window.FloristProducts()).length,1);assert.equal(count,2);
});
test('n8n web no depende de Meta ni incluye credenciales y detiene lotes vacíos',()=>{
 const w=JSON.parse(fs.readFileSync('automations/n8n/workflows/03-web-solicitudes-manual.json','utf8'));assert.equal(w.active,false);assert.equal(w.settings.saveManualExecutions,false);assert.ok(w.nodes.every(n=>!n.credentials));
 const code=w.nodes.find(n=>n.id==='prepare').parameters.jsCode;
 assert.equal(vm.runInNewContext('(function(){'+code+'})()',{$input:{first:()=>({json:{items:[]}})}}).length,0);
 const result=vm.runInNewContext('(function(){'+code+'})()',{$input:{first:()=>({json:{items:[{id:'synthetic'}]}})}});assert.equal(result[0].json.ids[0],'synthetic');
});
test('La función autocontenida para el editor corresponde a las fuentes y arranca sin módulos externos',()=>{
 const {bundle}=require('../scripts/build-web-function.cjs'),source=bundle();assert.equal(fs.readFileSync('supabase/web-requests-dashboard.ts','utf8'),source);
 let handler;vm.runInNewContext(source,{URL,URLSearchParams,AbortSignal,Response,Request,TextEncoder,TextDecoder,fetch,crypto:require('node:crypto').webcrypto,Deno:{env:{get:()=>''},serve:fn=>handler=fn}});
 assert.equal(typeof handler,'function');assert.ok(!source.includes('import catalogMetadata'));
});
