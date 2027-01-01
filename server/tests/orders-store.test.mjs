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

// ---- Lectura compartida: Google limita las lecturas por minuto ----
async function shared(){
  const sheets=createFixtureSheets({root,tabs}),state={now:1000000,reads:0,writes:0,gate:null},readRows=sheets.readRows;
  sheets.readRows=async tab=>{state.reads++;const rows=await readRows(tab);if(state.gate)await state.gate;return rows;};
  for(const name of ['append','writeRange','writeRanges']){const write=sheets[name];sheets[name]=async(...args)=>{state.writes++;if(state.fail)throw Object.assign(Error('Google Sheets respondió 500'),{status:500});return write(...args);};}
  const store=createOrdersStore({sheets,tab:'Pedidos',reuseMs:2000,now:()=>state.now}),truth=createOrdersStore({sheets:{...sheets,readRows},tab:'Pedidos'});
  await store.create(order('AL-270214-AAAA',noted));await store.create(order('AL-270214-BBBB'));state.now+=2000;state.reads=state.writes=0;
  return {sheets,state,store,truth};
}
test('los cambios seguidos comparten la lectura durante dos segundos, y después se vuelve a leer',async()=>{
  const {state,store}=await shared();
  await store.find('AL-270214-AAAA');await store.update('AL-270214-AAAA',{status:'listo',updatedAt:state.now});await store.list();await store.patch('AL-270214-BBBB',{status:'pagado',paymentId:'p-1',receipt:'R1'});
  assert.deepEqual([state.reads,state.writes],[1,2],'cada cambio se escribe en una sola llamada');
  state.now+=1999;await store.list();assert.equal(state.reads,1);state.now+=1;await store.list();assert.equal(state.reads,2);
  state.now+=2000;await Promise.all([store.list(),store.table(),store.find('AL-270214-AAAA')]);assert.equal(state.reads,3,'las simultáneas también');
});
test('lo que el servidor acaba de escribir se ve al momento, igual que si se releyera la hoja',async()=>{
  const {sheets,state,store,truth}=await shared();await store.list();
  await store.create(order('AL-270214-CCCC',{...noted,totalCents:158950,ivaCents:0,status:'apartado'}));
  await store.update('AL-270214-AAAA',{status:'en camino',paidCents:158968,payments:'uno; dos',time:'17:00–20:00',deliveryDate:'2027-02-15',updatedAt:Date.UTC(2027,1,14,18,0,0)});
  await store.patch('AL-270214-BBBB',{status:'verificando',paymentId:'',notes:'una | dos',updatedAt:Date.UTC(2027,1,14,18,0,5)});
  assert.equal(state.reads,1);assert.deepEqual(await store.table(),await truth.table());assert.equal(state.reads,1);
  // El propietario agregó renglones a mano al final: el pedido nuevo cae más abajo de lo que se conocía.
  await sheets.append('Pedidos',['nota a mano']);await sheets.append('Pedidos',['otra']);await store.create(order('AL-270214-DDDD'));
  assert.deepEqual((await store.find('AL-270214-DDDD')),await truth.find('AL-270214-DDDD'));
});
test('una lectura que iba a medias no esconde lo que se escribió mientras tanto',async()=>{
  const {state,store,truth}=await shared();await store.list();state.now+=1500;
  let open;state.gate=new Promise(resolve=>{open=resolve;});
  state.now+=500;const slow=store.list();await new Promise(setImmediate);
  state.gate=null;state.now+=2000;await store.update('AL-270214-AAAA',{status:'listo'});await store.create(order('AL-270214-DDDD'));open();
  assert.deepEqual(await slow,await truth.list(),'quien esperaba ve lo nuevo');assert.deepEqual(await store.list(),await truth.list());
});
test('si una escritura falla no se confía en lo que había: se vuelve a leer',async()=>{
  const {state,store}=await shared();await store.list();state.fail=true;await assert.rejects(store.update('AL-270214-AAAA',{status:'listo'}));state.fail=false;
  assert.equal((await store.find('AL-270214-AAAA')).status,'pendiente');assert.equal(state.reads,2);
});
test('sin actividad reciente se lee justo antes de escribir, aunque el propietario haya ordenado las filas',async()=>{
  const {sheets,state,store,truth}=await shared();await store.list();
  const rows=await sheets.readRows('Pedidos');await sheets.writeRange('Pedidos','A2',[rows[2],rows[1]]);state.now+=2000;
  await store.update('AL-270214-AAAA',{status:'entregado'});
  assert.deepEqual((await truth.list()).map(({id,status})=>[id,status]),[['AL-270214-BBBB','pendiente'],['AL-270214-AAAA','entregado']]);
});

test('si la hoja tiene un renglón vacío en medio, Google mete ahí el pedido nuevo: los de abajo se recorren y nadie escribe en la fila de otro',async()=>{
  const rows=[[...PEDIDOS_HEADERS,...PEDIDOS_EXTRA]],sheets={readRows:async()=>rows.map(row=>[...row]),append:async(tab,row)=>{const gap=rows.findIndex(row=>!row.length),at=gap<0?rows.length:gap;rows.splice(at,0,row.map(value=>value??''));return at+1;},
    writeRanges:async(tab,ranges)=>{for(const {cell,values} of ranges){const [,letters,number]=cell.match(/^([A-Z]+)(\d+)$/);rows[number-1][[...letters].reduce((total,letter)=>total*26+letter.charCodeAt(0)-64,0)-1]=values[0][0];}}};
  const store=createOrdersStore({sheets,tab:'Pedidos',reuseMs:2000,now:()=>5000});
  await store.create(order('AL-270214-AAAA'));await store.create(order('AL-270214-BBBB'));rows.splice(2,0,[]);
  const again=createOrdersStore({sheets,tab:'Pedidos',reuseMs:2000,now:()=>5000});await again.list();await again.create(order('AL-270214-CCCC'));await again.update('AL-270214-BBBB',{status:'listo'});
  assert.deepEqual(rows.filter(row=>row.length).slice(1).map(row=>[row[0],row[2]]),[['AL-270214-AAAA','pendiente'],['AL-270214-CCCC','pendiente'],['AL-270214-BBBB','listo']]);
});
