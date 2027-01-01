import {test} from 'node:test';
import assert from 'node:assert/strict';
import {practiceOrders,isPractice,addPractice,removePractice} from '../dev/ensayo-pedidos.mjs';
import {createOrdersStore} from '../src/orders-store.mjs';
import {PEDIDOS_HEADERS,PEDIDOS_EXTRA,DEFAULT_ZONES,PICKUP} from '../src/defaults.mjs';
import {stage,balanceOf,parsePayments} from '../src/payments.mjs';
import {slotOf} from '../src/slots.mjs';
import {missingOf} from '../src/workshop-lists.mjs';
import {dayOrders} from '../dev/ensayo.mjs';

const DAY='2027-02-03',NOW=Date.UTC(2027,1,2,18,0,0);
// Una hoja mínima que sí sabe borrar filas, como la de Google.
function sheet(rows=[]){
  const all=[[...PEDIDOS_HEADERS,...PEDIDOS_EXTRA],...rows.map(row=>[...row])],log=[];
  return {all,log,readRows:async()=>all.map(row=>[...row]),append:async(tab,row)=>{log.push('append');all.push([...row]);return all.length;},writeRanges:async()=>{},meta:async()=>[{title:'Otra',sheetId:1},{title:'Pedidos',sheetId:77}],
    batchUpdate:async requests=>{log.push(requests.length);for(const {deleteDimension:{range}} of requests){assert.equal(range.sheetId,77);assert.equal(range.dimension,'ROWS');all.splice(range.startIndex,range.endIndex-range.startIndex);}}};
}
const listed=async sheets=>createOrdersStore({sheets,tab:'Pedidos'}).list();

test('los pedidos de prueba cubren lo que hay que ensayar y se reconocen por su nombre',async()=>{
  const sheets=sheet();assert.equal(await addPractice({sheets,tab:'Pedidos',day:DAY,now:()=>NOW}),practiceOrders(DAY,NOW).length);
  const orders=await listed(sheets),work=orders.filter(order=>stage(order)==='armar');
  assert.ok(orders.length>=10&&orders.length<=14);assert.ok(orders.every(isPractice));assert.ok(orders.every(order=>/^ENSAYO /.test(order.name)&&order.deliveryDate===DAY&&!order.email&&!order.paymentId));
  assert.deepEqual([...new Set(work.map(order=>slotOf(order.time)))].sort(),['09-13','13-17','17-20','flexible']);
  assert.ok(work.some(order=>order.zone===PICKUP));assert.ok(new Set(work.map(order=>order.zone)).size>=4);assert.ok(work.every(order=>order.zone===PICKUP||DEFAULT_ZONES.some(([zone])=>zone===order.zone)));
  assert.ok(work.some(order=>balanceOf(order)>0)&&work.some(order=>!balanceOf(order)));assert.ok(orders.some(order=>stage(order)==='sin_anticipo'));
  assert.ok(work.some(order=>missingOf(order).includes('dirección')),'uno sin dirección, para ver el aviso');assert.ok(work.some(order=>order.stems));assert.ok(work.some(order=>order.dedication)&&work.some(order=>order.notes));
  for(const order of orders)assert.equal(parsePayments(order.payments).reduce((sum,{cents})=>sum+cents,0),order.paidCents,order.name);
});
test('quitarlos borra solo los de prueba: los de verdad quedan idénticos y en su orden',async()=>{
  const real=dayOrders(9),sheets=sheet(real.slice(0,4));await addPractice({sheets,tab:'Pedidos',day:DAY,now:()=>NOW});
  sheets.all.push(['nota a mano'],...real.slice(4).map(row=>[...row]));
  // Uno anotado a mano durante el ensayo, una clienta de verdad con un nombre parecido y una compra de la página que dice ensayo.
  const copy=(name,origin,id)=>{const row=[...real[2]];row[0]=id;row[8]=name;row[10]=row[18]='';row[21]=origin;return row;};
  const byHand=copy('Ensayo de Ana','Mostrador','AL-270202-HHHH'),alike=copy('Ensayos Teatrales MX','WhatsApp','AL-270202-TTTT'),bought=copy('Ensayo Pérez','Página','AL-270202-PPPP');sheets.all.push(byHand,alike,bought);
  const before=JSON.stringify([...sheets.all.slice(0,5),['nota a mano'],...real.slice(4),alike,bought]);
  const plan=await removePractice({sheets,tab:'Pedidos'});assert.equal(plan.found.length,practiceOrders(DAY,NOW).length+1);assert.equal(plan.removed,0,'sin confirmar no borra nada');assert.ok(!sheets.log.includes(plan.found.length));
  const done=await removePractice({sheets,tab:'Pedidos',apply:true});assert.equal(done.removed,plan.found.length);assert.equal(JSON.stringify(sheets.all),before);
  assert.equal((await removePractice({sheets,tab:'Pedidos',apply:true})).removed,0);assert.equal(JSON.stringify(sheets.all),before);
});
