import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createOrdersStore,stamp,parseStamp} from '../src/orders-store.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';
import {PEDIDOS_HEADERS,PEDIDOS_EXTRA} from '../src/defaults.mjs';
import {HttpError} from '../src/http.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',cotizaciones:'Cotizaciones'};
const setup=()=>{const sheets=createFixtureSheets({root,tabs});return {sheets,store:createOrdersStore({sheets,tab:'Pedidos'})};};
const order=(id='AL-261116-ABCD',extra={})=>({id,createdAt:Date.UTC(2026,10,16,20,5,33),status:'pendiente',products:'2 × Ramo Mediano',subtotalCents:119800,ivaCents:19168,shippingCents:20000,totalCents:158968,name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María Pérez',zone:'Coyoacán',address:'Av. Universidad 1200, Del Valle, C.P. 03100',deliveryDate:'2026-11-20',time:'13:00–17:00',dedication:'=HYPERLINK("http://malo.example","clic")',notes:'',...extra});

test('stamp escribe hora de Ciudad de México y parseStamp la recupera',()=>{
  const ms=Date.UTC(2026,10,16,20,5,33);
  assert.equal(stamp(ms),'2026-11-16 14:05:33');assert.equal(parseStamp('2026-11-16 14:05:33'),ms);
  assert.equal(parseStamp('ayer'),null);assert.equal(parseStamp(''),null);assert.equal(parseStamp(45000),null);
});
test('create escribe una fila con las columnas en orden y find la recupera',async()=>{
  const {sheets,store}=setup();
  await store.create(order());
  const rows=await sheets.readRows('Pedidos');
  assert.deepEqual(rows[0],[...PEDIDOS_HEADERS,...PEDIDOS_EXTRA]);assert.equal(PEDIDOS_HEADERS.length,21);assert.equal(rows[1].length,25);
  assert.deepEqual(rows[1].slice(0,8),['AL-261116-ABCD','2026-11-16 14:05:33','pendiente','2 × Ramo Mediano',1198,191.68,200,1589.68]);
  assert.equal(rows[1][16],'=HYPERLINK("http://malo.example","clic")');
  const found=await store.find('AL-261116-ABCD');
  assert.equal(found.row,2);assert.equal(found.totalCents,158968);assert.equal(found.subtotalCents,119800);assert.equal(found.status,'pendiente');
  assert.equal(found.createdAt,Date.UTC(2026,10,16,20,5,33));assert.equal(found.email,'ana@example.com');assert.equal(found.paymentId,'');
  assert.equal(await store.find('AL-000000-ZZZZ'),null);
});
test('sin IVA desglosado la celda queda vacía y el pedido se recupera igual',async()=>{
  const {sheets,store}=setup();await store.create(order(undefined,{subtotalCents:139000,ivaCents:0,totalCents:159000}));
  assert.deepEqual((await sheets.readRows('Pedidos'))[1].slice(4,8),[1390,'',200,1590]);
  const found=await store.find('AL-261116-ABCD');assert.equal(found.ivaCents,0);assert.equal(found.totalCents,159000);
});
test('no se crean dos pedidos con el mismo número',async()=>{
  const {store}=setup();await store.create(order());
  await assert.rejects(store.create(order()),/ya existe/);
});
test('patch localiza por número de pedido aunque el propietario reordene filas',async()=>{
  const {sheets,store}=setup();
  await store.create(order('AL-261116-AAAA'));await store.create(order('AL-261116-BBBB'));await store.create(order('AL-261116-CCCC'));
  // El propietario ordena la pestaña: la fila del pedido B cambia de lugar.
  const rows=await sheets.readRows('Pedidos');
  await sheets.writeRange('Pedidos','A2',[rows[3],rows[1],rows[2]]);
  const updated=await store.patch('AL-261116-BBBB',{status:'pagado',paymentId:'pago-1',receipt:'R123',updatedAt:Date.UTC(2026,10,16,20,10,0)});
  assert.equal(updated.row,4);assert.equal(updated.status,'pagado');
  const after=await sheets.readRows('Pedidos');
  assert.equal(after[3][0],'AL-261116-BBBB');assert.equal(after[3][2],'pagado');assert.deepEqual(after[3].slice(17,21),['','pago-1','R123','2026-11-16 14:10:00']);
  assert.equal(after[1][2],'pendiente');assert.equal(after[2][2],'pendiente');
  assert.equal(after[3][8],'Ana López');
});
test('patch solo admite campos de estado y falla si el pedido ya no existe',async()=>{
  const {sheets,store}=setup();await store.create(order());
  await assert.rejects(store.patch('AL-261116-ABCD',{totalCents:1}),/no admitido/);
  await sheets.writeRange('Pedidos','A2',[Array(21).fill('')]);
  await assert.rejects(store.patch('AL-261116-ABCD',{status:'pagado'}),error=>error instanceof HttpError&&error.status===404);
});
test('si el propietario cambió los encabezados el almacén se detiene en lugar de escribir en otra columna',async()=>{
  const {sheets,store}=setup();await store.create(order());
  await sheets.writeRange('Pedidos','C1',[['Situación']]);
  await assert.rejects(store.find('AL-261116-ABCD'),/encabezados/i);
});
test('list devuelve todos los pedidos e ignora filas vacías o sin número',async()=>{
  const {sheets,store}=setup();await store.create(order('AL-261116-AAAA'));await store.create(order('AL-261116-BBBB',{status:'verificando'}));
  await sheets.append('Pedidos',['nota suelta del propietario']);
  const all=await store.list();
  assert.deepEqual(all.map(o=>o.id+':'+o.status),['AL-261116-AAAA:pendiente','AL-261116-BBBB:verificando']);
});

const noted={origin:'WhatsApp',paidCents:20000,payments:'2027-02-01 14:05:33 · $200 · efectivo · Propietario',stems:'24 rosa roja'};
test('las columnas nuevas se guardan y se leen por su encabezado, aunque el propietario tenga una suya en medio',async()=>{
  const {sheets,store}=setup();
  await sheets.writeRange('Pedidos','V1',[['Mis notas','Origen','Tallos','Abonado MXN','Abonos']]);
  await store.create(order('AL-270201-ABCD',noted));
  const {orders,missing}=await store.table();
  assert.deepEqual(missing,[]);for(const [key,value] of Object.entries(noted))assert.equal(orders[0][key],value,key);
  assert.deepEqual((await sheets.readRows('Pedidos'))[1].slice(21).map(value=>value??''),['','WhatsApp','24 rosa roja',200,noted.payments]);
});
test('sin las columnas nuevas se vende igual y se dice cuáles faltan',async()=>{
  const {sheets,store}=setup();await sheets.writeRange('Pedidos','V1',[['','Abonado MXN','','']]);
  await store.create(order('AL-270201-ABCD',{origin:'Página'}));
  const {orders,missing}=await store.table();
  assert.deepEqual(missing,['Origen','Abonos','Tallos']);assert.deepEqual([orders[0].origin,orders[0].paidCents,orders[0].payments],['',0,'']);
  assert.equal((await sheets.readRows('Pedidos'))[1][7],1589.68);
});
test('update escribe solo lo que cambió, en una sola llamada, y respeta lo que el propietario tocó',async()=>{
  const {sheets,store}=setup();await store.create(order('AL-270201-ABCD',noted));
  await sheets.writeRange('Pedidos','K2',[['a-mano@example.com']]);
  const calls=[],write=sheets.writeRanges;sheets.writeRanges=async(tab,ranges)=>{calls.push(ranges.map(({cell,values})=>cell+':'+values[0].length));return write(tab,ranges);};
  const next=await store.update('AL-270201-ABCD',{status:'pagado',paidCents:158968,payments:'x',totalCents:158968,time:'17:00–20:00',updatedAt:Date.UTC(2027,1,2,18,0,0)});
  assert.deepEqual(calls,[['C2:1','P2:1','U2:1','W2:2']]);
  const found=await store.find('AL-270201-ABCD');
  for(const key of ['status','paidCents','payments','time','email','updatedAt'])assert.equal(next[key],found[key],key);
  assert.equal(found.email,'a-mano@example.com');assert.equal(found.time,'17:00–20:00');assert.equal(found.paidCents,158968);
});
test('update no admite campos que identifican el pago ni pedidos que ya no están',async()=>{
  const {store}=setup();await store.create(order());
  for(const field of ['id','email','paymentId','receipt','createdAt','origin'])await assert.rejects(store.update('AL-261116-ABCD',{[field]:'x'}),/no admitido/,field);
  await assert.rejects(store.update('AL-261116-ZZZZ',{status:'listo'}),error=>error.status===404);
});
test('un importe escrito a mano con signo y coma se entiende; una palabra no cuenta como dinero',async()=>{
  const {sheets,store}=setup();await store.create(order());
  for(const [typed,expected] of [['$1,200',120000],[' 300.50 ',30050],[300,30000],['pagó algo',0],['',0]]){await sheets.writeRange('Pedidos','W2',[[typed]]);assert.equal((await store.find('AL-261116-ABCD')).paidCents,expected,String(typed));}
});
test('si falta una columna, update se niega en lugar de perder el dato',async()=>{
  const {sheets,store}=setup();await store.create(order());await sheets.writeRange('Pedidos','W1',[['']]);
  await assert.rejects(store.update('AL-261116-ABCD',{paidCents:100}),/Abonado MXN/);
});
