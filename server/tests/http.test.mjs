import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp,json,readJson,HttpError,createLimiter,healthRoute} from '../src/http.mjs';

const origins=['https://aurealidiaflorist.com'];
const app=(routes=[])=>createApp({routes:[healthRoute,...routes],allowedOrigins:origins});
const get=(path,headers={})=>new Request('http://api.test'+path,{headers});
const post=(path,body,headers={'Content-Type':'application/json'})=>new Request('http://api.test'+path,{method:'POST',headers,body});

test('healthz responde 200 con nosniff y sin caché',async()=>{
  const r=await app()(get('/healthz'),{ip:'1.1.1.1'});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('cache-control'),'no-store');
});
test('ruta desconocida 404 y método no admitido 405',async()=>{
  const a=app();
  const r=await a(get('/nada'),{ip:'1'});assert.equal(r.status,404);assert.deepEqual(await r.json(),{error:'No encontrado.'});
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  const m=await a(post('/healthz','{}'),{ip:'1'});assert.equal(m.status,405);assert.equal(m.headers.get('allow'),'GET');
});
test('CORS: origen permitido, origen ajeno y sin origen',async()=>{
  const a=app();
  const ok=await a(get('/healthz',{Origin:origins[0]}),{ip:'1'});
  assert.equal(ok.headers.get('access-control-allow-origin'),origins[0]);assert.match(ok.headers.get('vary'),/Origin/);
  const bad=await a(get('/healthz',{Origin:'https://malo.example'}),{ip:'1'});
  assert.equal(bad.status,403);assert.deepEqual(await bad.json(),{error:'Origen no autorizado.'});assert.equal(bad.headers.get('access-control-allow-origin'),null);
  const none=await a(get('/healthz'),{ip:'1'});assert.equal(none.status,200);assert.equal(none.headers.get('access-control-allow-origin'),null);
});
test('OPTIONS con origen permitido responde 204 con métodos y cabeceras',async()=>{
  const r=await app()(new Request('http://api.test/healthz',{method:'OPTIONS',headers:{Origin:origins[0],'Access-Control-Request-Method':'GET'}}),{ip:'1'});
  assert.equal(r.status,204);assert.match(r.headers.get('access-control-allow-methods'),/GET/);assert.equal(r.headers.get('access-control-allow-headers'),'content-type');
});
test('readJson limita tamaño, exige JSON válido y tipo de contenido',async()=>{
  await assert.rejects(readJson(post('/x','{"a":"'+'x'.repeat(9000)+'"}')),e=>e instanceof HttpError&&e.status===413);
  await assert.rejects(readJson(post('/x','{')),e=>e instanceof HttpError&&e.status===400);
  await assert.rejects(readJson(post('/x','{}',{'Content-Type':'text/plain'})),e=>e instanceof HttpError&&e.status===415);
  await assert.rejects(readJson(new Request('http://api.test/x',{method:'POST',headers:{'Content-Type':'application/json'}})),e=>e.status===400);
  assert.deepEqual(await readJson(post('/x','{"a":1}',{'Content-Type':'application/json; charset=utf-8'})),{a:1});
});
test('errores internos no filtran detalles; HttpError conserva su mensaje',async()=>{
  const logged=[];
  const a=createApp({allowedOrigins:origins,log:e=>logged.push(e),routes:[
    {method:'GET',path:'/boom',handler:()=>{throw Error('secreto interno');}},
    {method:'GET',path:'/mal',handler:()=>{throw new HttpError(400,'Carrito inválido.');}},
    {method:'GET',path:'/obj',handler:()=>({status:201,body:{a:1}})}]});
  const r=await a(get('/boom'),{ip:'1'});assert.equal(r.status,500);assert.equal(await r.text(),'{"error":"Error interno."}');assert.equal(logged.length,1);
  const m=await a(get('/mal'),{ip:'1'});assert.equal(m.status,400);assert.deepEqual(await m.json(),{error:'Carrito inválido.'});
  const o=await a(get('/obj'),{ip:'1'});assert.equal(o.status,201);assert.deepEqual(await o.json(),{a:1});
});
test('limitador por ventana y por ruta',async()=>{
  let now=1000;const limiter=createLimiter({limit:2,windowMs:1000,now:()=>now});
  assert.equal(limiter.take('a'),true);assert.equal(limiter.take('a'),true);assert.equal(limiter.take('a'),false);assert.equal(limiter.take('b'),true);
  now+=1001;assert.equal(limiter.take('a'),true);
  const a=createApp({allowedOrigins:origins,routes:[{method:'GET',path:'/l',limiter:createLimiter({limit:1,windowMs:60000,now:()=>now}),handler:()=>json(200,{ok:1})}]});
  assert.equal((await a(get('/l'),{ip:'9'})).status,200);
  const r=await a(get('/l'),{ip:'9'});assert.equal(r.status,429);assert.deepEqual(await r.json(),{error:'Demasiadas solicitudes. Intenta en un minuto.'});
  assert.equal((await a(get('/l'),{ip:'8'})).status,200);
});
