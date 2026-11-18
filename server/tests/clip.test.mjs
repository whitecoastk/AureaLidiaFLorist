import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClip,ClipError,safeActionUrl} from '../src/clip.mjs';
import {createFakeClip} from '../dev/fake-clip.mjs';

const reply=(status,body)=>new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const approved={id:'363330aa-2ced-4e22-a6db-d652e1b75f00',amount:1589.68,currency:'MXN',external_reference:'AL-261116-ABCD',receipt_no:'IC3mzA',pending_action:{},status:'approved',status_detail:{code:'AP-PAI01',message:'paid'}};
const input={amountCents:158968,token:'tok-1',description:'Pedido AL-261116-ABCD',email:'ana@example.com',phone:'+525512345678',reference:'AL-261116-ABCD',webhookUrl:'https://api.example/api/clip/aviso?pedido=AL-261116-ABCD&prueba=abc'};
const withFetch=handler=>{const calls=[];return {calls,clip:createClip({apiKey:'test_llave',apiSecret:'secreto',fetcher:async(url,options={})=>{calls.push({url:String(url),options});return handler(String(url),options,calls.length);}})};};

test('charge envía el contrato documentado y normaliza la respuesta',async()=>{
  const {clip,calls}=withFetch(()=>reply(200,approved));
  const payment=await clip.charge(input);
  assert.deepEqual(payment,{id:approved.id,status:'approved',code:'AP-PAI01',amountCents:158968,currency:'MXN',receipt:'IC3mzA',reference:'AL-261116-ABCD',actionUrl:null});
  assert.equal(calls[0].url,'https://api.payclip.com/payments');assert.equal(calls[0].options.method,'POST');
  assert.equal(calls[0].options.headers.Authorization,'Bearer test_llave');
  // Clip documenta el teléfono con 10 dígitos, sin lada de país.
  assert.deepEqual(JSON.parse(calls[0].options.body),{amount:1589.68,currency:'MXN',description:'Pedido AL-261116-ABCD',payment_method:{token:'tok-1'},customer:{email:'ana@example.com',phone:'5512345678'},external_reference:'AL-261116-ABCD',webhook_url:input.webhookUrl});
  const without=withFetch(()=>reply(200,approved));await without.clip.charge({...input,webhookUrl:''});
  assert.equal('webhook_url' in JSON.parse(without.calls[0].options.body),false);
});
test('charge envía los datos de prevención de fraude y la IP del comprador solo cuando existen',async()=>{
  const {clip,calls}=withFetch(()=>reply(200,approved));
  await clip.charge({...input,prevention:{sessionId:'f47ac10b-58cc-4372-a567-0e02b2c3d479',userAgent:'Mozilla/5.0 (iPhone)'},ip:'130.41.173.243'});
  const body=JSON.parse(calls[0].options.body);
  assert.deepEqual(body.prevention_data,{session_id:'f47ac10b-58cc-4372-a567-0e02b2c3d479',user_agent:'Mozilla/5.0 (iPhone)'});assert.deepEqual(body.location,{ip:'130.41.173.243'});
  const plain=withFetch(()=>reply(200,approved));await plain.clip.charge({...input,prevention:null,ip:''});
  const bare=JSON.parse(plain.calls[0].options.body);assert.equal('prevention_data' in bare,false);assert.equal('location' in bare,false);
});
test('charge manda la IP solo en IPv4: Clip rechaza IPv6 y convierte la IPv4 escrita como IPv6',async()=>{
  // Respuesta real de la API de prueba de Clip (17 nov 2026): "location.ip is invalid" para ::ffff:127.0.0.1 y para IPv6.
  const body=async ip=>{const {clip,calls}=withFetch(()=>reply(200,approved));await clip.charge({...input,ip});return JSON.parse(calls[0].options.body);};
  assert.deepEqual((await body('::ffff:127.0.0.1')).location,{ip:'127.0.0.1'});
  assert.deepEqual((await body('::FFFF:130.41.173.243')).location,{ip:'130.41.173.243'});
  assert.deepEqual((await body('130.41.173.243')).location,{ip:'130.41.173.243'});
  for(const ip of ['2806:2f0:9020:8c1a::1','::1','no es una ip',''])assert.equal('location' in await body(ip),false,ip);
});
test('importes en centavos sin error de coma flotante',async()=>{
  for(const [cents,amount] of [[69484,694.84],[10000,100],[1,0.01],[253252,2532.52]]){
    const {clip,calls}=withFetch(()=>reply(200,{...approved,amount}));
    assert.equal((await clip.charge({...input,amountCents:cents})).amountCents,cents);assert.equal(JSON.parse(calls[0].options.body).amount,amount);
  }
});
test('3D Secure devuelve la URL solo si pertenece a Clip',async()=>{
  const pending={...approved,status:'pending',status_detail:{code:'PE-3DS01'},receipt_no:''};
  const ok=await withFetch(()=>reply(200,{...pending,pending_action:{url:'https://3ds.payclip.com/auth?x=1'}})).clip.charge(input);
  assert.equal(ok.status,'pending');assert.equal(ok.code,'PE-3DS01');assert.equal(ok.actionUrl,'https://3ds.payclip.com/auth?x=1');
  for(const url of ['http://3ds.payclip.com/a','https://payclip.com.malo.example/a','https://malo.example/payclip.com','javascript:alert(1)','https://user:pass@3ds.payclip.com/a',42,undefined])assert.equal(safeActionUrl(url),null,String(url));
  for(const url of ['https://3ds.payclip.io/a','https://api.clip.mx/3ds','https://payclip.com/x'])assert.equal(safeActionUrl(url),url);
});
test('rechazos, datos inválidos y resultados desconocidos se distinguen',async()=>{
  const rejected=await withFetch(()=>reply(200,{...approved,status:'rejected',status_detail:{code:'RE-ISS01'}})).clip.charge(input);
  assert.equal(rejected.status,'rejected');assert.equal(rejected.code,'RE-ISS01');
  const declined=await withFetch(()=>reply(402,{...approved,status:'rejected',status_detail:{code:'RE-ISS02'}})).clip.charge(input);
  assert.equal(declined.status,'rejected');
  await assert.rejects(withFetch(()=>reply(400,{error_code:'CL2200',message:'token inválido DETALLE'})).clip.charge(input),e=>e instanceof ClipError&&e.kind==='invalid'&&!/DETALLE/.test(e.message));
  await assert.rejects(withFetch(()=>reply(401,{message:'unauthorized'})).clip.charge(input),e=>e.kind==='config');
  for(const handler of [()=>reply(500,'oops'),()=>reply(200,'no es json'),()=>reply(200,{status:'approved'}),()=>reply(200,{...approved,status:'inventado'}),()=>{throw Error('ECONNRESET');},()=>{throw Object.assign(Error('timeout'),{name:'TimeoutError'});}])
    await assert.rejects(withFetch(handler).clip.charge(input),e=>e instanceof ClipError&&e.kind==='unknown');
});
test('get consulta por id, valida el id y reintenta con Basic ante 401',async()=>{
  const {clip,calls}=withFetch((url,options,count)=>count===1?reply(401,{}):reply(200,approved));
  const payment=await clip.get(approved.id);
  assert.equal(payment.status,'approved');assert.equal(calls[0].url,'https://api.payclip.com/payments/'+approved.id);
  assert.equal(calls[0].options.headers.Authorization,'Bearer test_llave');
  assert.equal(calls[1].options.headers.Authorization,'Basic '+Buffer.from('test_llave:secreto').toString('base64'));
  for(const id of ['../admin','a b','',null,'x'.repeat(80),'abc/def'])await assert.rejects(clip.get(id),e=>e instanceof ClipError&&e.kind==='invalid');
  await assert.rejects(withFetch(()=>reply(404,{})).clip.get(approved.id),e=>e.kind==='not_found');
});
test('el Clip de ejemplo cubre aprobado, rechazado, 3D Secure y respuesta perdida',async()=>{
  const fake=createFakeClip();
  const ok=await fake.charge({...input,token:'tok_aprobada'});assert.equal(ok.status,'approved');assert.equal(ok.amountCents,158968);assert.equal(ok.reference,'AL-261116-ABCD');
  assert.deepEqual(await fake.get(ok.id),ok);
  assert.equal((await fake.charge({...input,token:'tok_rechazada'})).status,'rejected');
  const pending=await fake.charge({...input,token:'tok_3ds'});assert.equal(pending.status,'pending');assert.match(pending.actionUrl,/^https?:\/\//);
  assert.equal((await fake.get(pending.id)).status,'pending');fake.confirm(pending.id);assert.equal((await fake.get(pending.id)).status,'approved');
  await assert.rejects(fake.charge({...input,token:'tok_perdida'}),e=>e instanceof ClipError&&e.kind==='unknown');
  assert.equal(fake.payments().filter(p=>p.status==='approved').length,3);
  await assert.rejects(fake.charge({...input,token:'otro'}),e=>e.kind==='invalid');
  await assert.rejects(fake.get('no-existe'),e=>e.kind==='not_found');
});
