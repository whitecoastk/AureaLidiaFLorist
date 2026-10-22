const {test}=require('node:test'),assert=require('node:assert/strict'),core=require('../assets/core.js');
const product={...require('../data/products.json')[0],availability:'available'};
const key='71000000-0000-4000-8000-000000000001';
const payload=()=>({productId:product.id,variationId:'',budget:'500',date:core.localDate(new Date(Date.now()+86400000)),time:'flexible',region:'cdmx',neighborhood:'Zona sintética',borough:'Cuauhtémoc',postalCode:'06500',dedication:'Texto sintético <>&',flowerPreference:'',colorPreference:'',presentation:'',customization:'',notes:'',accepted:true,hasReference:true,attribution:{brand:'Áurea Lidia',utm_source:'instagram'},privacyVersion:'2026-10-21',website:''});
async function fixture(overrides={}){
 const {createHandler}=await import('../supabase/functions/web-requests/handler.mjs');const calls=[];let original;
 const handler=createHandler({core,loadCatalog:async()=>[product],dbUrl:'https://fixture.supabase.co',dbSecret:'sb_secret_synthetic_not_real',allowedOrigin:'https://fixture.invalid',ipSalt:'synthetic-not-real',n8nToken:'synthetic-inbox-not-real',fetcher:async(url,opts)=>{
   const args=JSON.parse(opts.body);calls.push({url,opts,args});
   if(url.endsWith('web_request_admit')){if(!original)return Response.json(null);if(JSON.stringify(original)!==JSON.stringify(args.p_payload))return Response.json({code:'22023',message:'IDEMPOTENCY_CONFLICT'},{status:400});return Response.json({id:'synthetic-receipt',reference:'AL-'+key,state:'received',replayed:true});}
   if(url.endsWith('web_requests_pending'))return Response.json([]);
   if(url.endsWith('web_requests_ready'))return Response.json(1);
   if(original&&JSON.stringify(original)!==JSON.stringify(args.p_payload))return Response.json({code:'22023',message:'IDEMPOTENCY_CONFLICT'},{status:400});
   const replayed=!!original;original=args.p_payload;return Response.json({id:'synthetic-receipt',reference:'AL-'+key,state:'received',replayed});
 },...overrides});
 const send=(body=payload(),headers={},method='POST',query='')=>handler(new Request('https://fixture.supabase.co/functions/v1/web-requests'+query,{method,headers:{origin:'https://fixture.invalid','Content-Type':'application/json','Idempotency-Key':key,'cf-connecting-ip':'192.0.2.1',...headers},...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})}));
 return {send,calls};
}
test('Recepción web guarda campos mínimos y catálogo verificado, con reintento idéntico y conflicto explícito',async()=>{
 const f=await fixture();let result=await f.send();assert.equal(result.status,201);assert.equal((await result.json()).reference,'AL-'+key);
 const call=f.calls.at(-1);assert.equal(call.args.p_catalog.name,product.name);assert.equal(call.args.p_catalog.price,product.price);assert.equal(call.args.p_payload.hasReference,true);assert.equal(call.args.p_ip_hash.length,64);
 assert.ok(!JSON.stringify(call.args).includes('192.0.2.1'));assert.ok(!call.opts.headers.Authorization);assert.ok(!JSON.stringify(call.args).includes('blob:'));
 assert.equal((await f.send()).status,200);assert.equal((await f.send({...payload(),notes:'otra intención'})).status,409);
});
test('No admite campos privilegiados, precios, variantes falsas, falta de aceptación ni JSON o cuerpos excesivos',async()=>{
 const f=await fixture();for(const bad of [{status:'confirmed'},{price:1},{accepted:false},{hasReference:'true'},{date:'2000-01-01'},{variationId:'inexistente'},{website:'bot'},{attribution:null},{budget:[]},{budget:'1e999'}])assert.equal((await f.send({...payload(),...bad})).status,422,JSON.stringify(bad));
 assert.equal((await f.send('{')).status,400);assert.equal((await f.send('x'.repeat(16001))).status,413);assert.ok(f.calls.every(c=>c.url.endsWith('web_request_admit')));
});
test('Producto retirado, no disponible o Sheets caído no producen un recibo falso',async()=>{
 for(const overrides of [{loadCatalog:async()=>[]},{loadCatalog:async()=>[{...product,availability:'unavailable'}]}]){const f=await fixture(overrides);assert.equal((await f.send()).status,409);assert.ok(f.calls.every(c=>c.url.endsWith('web_request_admit')));}
 const f=await fixture({loadCatalog:async()=>{throw Error('detalle privado');}});const response=await f.send();assert.equal(response.status,503);assert.ok(!(await response.text()).includes('privado'));
});
test('Origen, credencial n8n, métodos y errores no exponen secretos o contenido personal',async()=>{
 const f=await fixture();assert.equal((await f.send(payload(),{origin:'https://other.invalid'})).status,403);
 assert.equal((await f.send({}, {},'GET','?mode=pending')).status,403);
 const response=await f.send({}, {'x-inbox-token':'synthetic-inbox-not-real'},'GET','?mode=pending');assert.equal(response.status,200);assert.deepEqual(await response.json(),{items:[]});
 assert.equal((await f.send({ids:['incorrecto']},{'x-inbox-token':'synthetic-inbox-not-real'},'POST','?mode=ready')).status,422);
 assert.equal((await f.send({ids:[key]},{'x-inbox-token':'synthetic-inbox-not-real'},'POST','?mode=ready')).status,200);
 assert.equal((await f.send({}, {},'GET')).status,405);
 const denied=await fixture({fetcher:async()=>Response.json({code:'54000',message:'PII que no debe mostrarse'},{status:400})});const limit=await denied.send();assert.equal(limit.status,429);assert.equal(limit.headers.get('Retry-After'),'600');assert.ok(!(await limit.text()).includes('PII'));
});
test('Cuotas y CORS no se presentan como autenticación del cliente; sin configuración no recibe solicitudes',async()=>{
 const f=await fixture({ipSalt:''});assert.equal((await f.send()).status,503);assert.ok(f.calls.every(c=>c.url.endsWith('web_request_admit')));
 const active=await fixture();const preflight=await active.send({}, {},'OPTIONS');assert.equal(preflight.status,204);assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),'https://fixture.invalid');
});

test('Un recibo previo puede recuperarse aunque Sheets deje de responder',async()=>{
 let available=true,loads=0;const f=await fixture({loadCatalog:async()=>{loads++;if(!available)throw Error('sin red');return [product];}});
 assert.equal((await f.send()).status,201);available=false;assert.equal((await f.send()).status,200);assert.equal(loads,1);
});
