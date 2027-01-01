import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {parseDeliveries,parseDay,createDeliveries} from '../src/deliveries.mjs';
import {createCatalog} from '../src/catalog.mjs';
import {createOrders} from '../src/orders.mjs';
import {createOrdersStore} from '../src/orders-store.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';
import {createFakeClip} from '../dev/fake-clip.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',entregas:'Entregas'};
const NONE={'09-13':null,'13-17':null,'17-20':null};// Sin las columnas de ramos no hay cupo por horario.
const HEADER=['Fecha','Máximo de pedidos','Hora límite','Nota'];
// Lunes 8 de febrero de 2027. Ciudad de México es UTC−6: las 10:00 locales son las 16:00 UTC.
const at=(hour,minute=0)=>Date.UTC(2027,1,8,hour+6,minute);
const input=(extra={})=>({items:[{id:'1',quantity:1}],zone:'Cuauhtémoc',expectedTotalCents:69484,name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María Pérez',street:'Calle 12',neighborhood:'Centro',postalCode:'06000',date:'2027-02-14',time:'13-17',dedication:'',notes:'',...extra});

async function setup({rows=[],now=at(10),clip=createFakeClip()}={}){
  const state={now};
  const sheets=createFixtureSheets({root,tabs});
  await sheets.writeRange('Entregas','A1',[HEADER,...rows]);
  const store=createOrdersStore({sheets,tab:'Pedidos'});
  const catalog=createCatalog({sheets,tabs,previous,convert,now:()=>state.now});
  const deliveries=createDeliveries({catalog,store,now:()=>state.now});
  const orders=createOrders({store,catalog,deliveries,clip,mailer:{send:async()=>{}},core,ivaRate:0.16,appSecret:'secreto-de-prueba-con-mas-de-32-caracteres',now:()=>state.now,log:()=>{}});
  const buy=async extra=>{const {order,key}=await orders.create(input(extra));return orders.pay({order,key,token:'tok_aprobada'});};
  return {state,sheets,store,catalog,deliveries,orders,buy,clip};
}
const refused=(code,reason)=>error=>error.status===400&&error.code===code&&error.body.delivery.reason===reason;

test('parseDay entiende la fecha como se escribe en México y rechaza las imposibles',()=>{
  for(const text of ['14/02/2027','14/2/2027','14-02-2027','2027-02-14',' 14/02/2027 '])assert.equal(parseDay(text),'2027-02-14',text);
  for(const text of ['2/14/2027','30/02/2027','14/02','14/02/27','14 de febrero','',null,46067])assert.equal(parseDay(text),null,String(text));
});
test('una fila de fecha manda sobre la del día de la semana y esta sobre General; lo vacío se hereda',()=>{
  const {rule}=parseDeliveries([HEADER,['General',20,'14:00'],['Domingo',0,''],['14/02/2027',40,''],['15/02/2027','','11:30']]);
  assert.deepEqual(rule('2027-02-10'),{max:20,cutoff:840,slots:NONE});
  assert.deepEqual(rule('2027-02-21'),{max:0,cutoff:840,slots:NONE});
  assert.deepEqual(rule('2027-02-14'),{max:40,cutoff:840,slots:NONE});
  assert.deepEqual(rule('2027-02-15'),{max:20,cutoff:690,slots:NONE});
});
test('sin filas, o con General vacío, no hay límites',()=>{
  for(const rows of [[],[HEADER],[HEADER,['General','','']]])assert.deepEqual(parseDeliveries(rows).rule('2027-02-14'),{max:null,cutoff:null,slots:NONE});
});
test('la hora límite se acepta en los formatos que entrega Google Sheets',()=>{
  const cutoff=value=>parseDeliveries([HEADER,['General','',value]]).rule('2027-02-14').cutoff;
  for(const value of ['14:00','14:00:00','2:00 PM','2:00:00 p.m.',14,'14'])assert.equal(cutoff(value),840,String(value));
  assert.equal(cutoff('12:30 AM'),30);
});
test('un dato inválido se rechaza nombrando la fila, para no vender de más por un error de captura',()=>{
  for(const [row,pattern] of [[['14 feb',10],/14 feb/],[['General','muchos'],/General/],[['General',-1],/General/],[['General',2.5],/General/],[['General',5,'mediodía'],/General/],[['General',5,'25:00'],/General/],[['',5],/fila/i]])
    assert.throws(()=>parseDeliveries([HEADER,row]),pattern,JSON.stringify(row));
  assert.throws(()=>parseDeliveries([HEADER,['14/02/2027',5],['2027-02-14',8]]),/repetid/);
  assert.throws(()=>parseDeliveries([['Día','Tope'],['General',5]]),/columnas/);
});

test('un día lleno deja de venderse y se propone el siguiente disponible',async()=>{
  const {buy}=await setup({rows:[['14/02/2027',2],['15/02/2027',0]]});
  assert.equal((await buy()).status,'pagado');assert.equal((await buy()).status,'pagado');
  await assert.rejects(buy(),error=>refused('date','lleno')(error)&&error.body.delivery.next==='2027-02-16');
  assert.equal((await buy({date:'2027-02-13'})).status,'pagado');
});
test('un día con máximo 0 está cerrado',async()=>{
  const {buy,store}=await setup({rows:[['Domingo',0]]});
  await assert.rejects(buy(),refused('date','cerrado'));
  assert.equal((await store.list()).length,0);
});
test('un pedido sin pagar no aparta lugar: gana quien paga primero y al otro no se le cobra',async()=>{
  const {orders,store,clip}=await setup({rows:[['14/02/2027',1]]});
  const first=await orders.create(input()),second=await orders.create(input());
  assert.equal((await orders.pay({order:second.order,key:second.key,token:'tok_aprobada'})).status,'pagado');
  await assert.rejects(orders.pay({order:first.order,key:first.key,token:'tok_aprobada'}),error=>error.status===409&&error.code==='date_unavailable'&&error.body.delivery.reason==='lleno');
  assert.equal(clip.payments().length,1);assert.equal((await store.find(first.order)).status,'cancelado');
});
test('dos pagos al mismo tiempo por el último lugar producen un solo cobro',async()=>{
  const {orders,clip}=await setup({rows:[['14/02/2027',1]]});
  const pending=[await orders.create(input()),await orders.create(input()),await orders.create(input())];
  const results=await Promise.allSettled(pending.map(({order,key})=>orders.pay({order,key,token:'tok_aprobada'})));
  assert.deepEqual(results.map(r=>r.status==='fulfilled'?r.value.status:r.reason.code).sort(),['date_unavailable','date_unavailable','pagado']);
  assert.equal(clip.payments().length,1);
});
test('un pago rechazado libera el lugar',async()=>{
  const {orders,buy}=await setup({rows:[['14/02/2027',1]]});
  const {order,key}=await orders.create(input());
  assert.equal((await orders.pay({order,key,token:'tok_rechazada'})).status,'rechazado');
  assert.equal((await buy()).status,'pagado');
});
test('un pago en verificación sí aparta lugar',async()=>{
  const {orders,buy}=await setup({rows:[['14/02/2027',1]]});
  const {order,key}=await orders.create(input());
  assert.equal((await orders.pay({order,key,token:'tok_3ds'})).status,'requiere_3ds');
  await assert.rejects(buy(),refused('date','lleno'));
});
test('cuenta los pedidos aunque el dueño cambie el estado o reescriba la fecha; los cancelados liberan lugar',async()=>{
  const {sheets,store,buy}=await setup({rows:[['14/02/2027',1]]});
  const {order}=await buy();
  const row=(await store.find(order)).row;
  await sheets.writeRange('Pedidos','C'+row,[['Entregado']]);await sheets.writeRange('Pedidos','O'+row,[['14/02/2027']]);
  await assert.rejects(buy(),refused('date','lleno'));
  await sheets.writeRange('Pedidos','C'+row,[['Cancelado']]);
  assert.equal((await buy()).status,'pagado');
});

test('hoy no se venden horarios que ya empezaron, aunque no haya límites en la hoja',async()=>{
  const {buy}=await setup({now:at(12,30)});
  await assert.rejects(buy({date:'2027-02-08',time:'09-13'}),refused('time','horario'));
  assert.equal((await buy({date:'2027-02-08',time:'13-17'})).status,'pagado');
  assert.equal((await buy({date:'2027-02-09',time:'09-13'})).status,'pagado');
});
test('después de las 17:00 ya no hay entregas para hoy, tampoco con horario flexible',async()=>{
  const {buy}=await setup({now:at(17)});
  for(const time of ['17-20','flexible'])await assert.rejects(buy({date:'2027-02-08',time}),error=>refused('date','hora')(error)&&error.body.delivery.next==='2027-02-09');
});
test('la hora límite cierra solo el mismo día',async()=>{
  const {state,buy}=await setup({rows:[['General','','11:00']],now:at(10,59)});
  assert.equal((await buy({date:'2027-02-08'})).status,'pagado');
  state.now=at(11);
  await assert.rejects(buy({date:'2027-02-08'}),refused('date','hora'));
  assert.equal((await buy({date:'2027-02-09'})).status,'pagado');
});

test('quien hizo su pedido antes de la hora límite puede terminar de pagarlo unos minutos después',async()=>{
  const {state,orders}=await setup({rows:[['General','','11:00']],now:at(10,55)});
  const {order,key}=await orders.create(input({date:'2027-02-08',time:'13-17'}));
  state.now=at(11,5);
  assert.equal((await orders.pay({order,key,token:'tok_aprobada'})).status,'pagado');
});

test('pagar después de la hora límite no salta el tope del día',async()=>{
  const {state,orders,buy,clip}=await setup({rows:[['08/02/2027',1,'11:00']],now:at(10,55)});
  const late=await orders.create(input({date:'2027-02-08',time:'13-17'}));await buy({date:'2027-02-08',time:'13-17'});
  state.now=at(11,5);
  await assert.rejects(orders.pay({order:late.order,key:late.key,token:'tok_aprobada'}),error=>error.code==='date_unavailable'&&error.body.delivery.reason==='lleno');
  assert.equal(clip.payments().length,1);
});

test('overview resume los próximos 90 días sin revelar cuántos pedidos hay',async()=>{
  const {buy,deliveries,state}=await setup({rows:[['14/02/2027',1],['Domingo',0],['General',5]],now:at(12,30)});
  await buy();
  const view=await deliveries.overview();
  assert.deepEqual(Object.keys(view).sort(),['closed','last','times','today','todayTimes']);assert.deepEqual(view.times,{});
  assert.equal(view.today,'2027-02-08');assert.equal(view.last,'2027-05-09');assert.deepEqual(view.todayTimes,['13-17','17-20','flexible']);
  assert.equal(view.closed['2027-02-14'],'lleno');assert.equal(view.closed['2027-02-21'],'cerrado');assert.equal(view.closed['2027-02-13'],undefined);
  state.now=at(18);
  const evening=await deliveries.overview();
  assert.equal(evening.closed['2027-02-08'],'hora');assert.deepEqual(evening.todayTimes,[]);
});

test('sin topes no se lee la pestaña Pedidos de más: Google limita las lecturas por minuto',async()=>{
  const {sheets,deliveries}=await setup({rows:[['Domingo',0],['General','','14:00']]});
  const readRows=sheets.readRows,read=[];
  sheets.readRows=async tab=>{read.push(tab);return readRows(tab);};
  await deliveries.overview();await deliveries.refusal({date:'2027-02-14',time:'13-17'});
  assert.ok(!read.includes('Pedidos'),read.join());
});

test('un error de captura en Entregas conserva las reglas anteriores; sin reglas previas no se vende',async()=>{
  const {sheets,state,buy}=await setup({rows:[['14/02/2027',0]]});
  await assert.rejects(buy(),refused('date','cerrado'));
  await sheets.writeRange('Entregas','A2',[['14 feb',0]]);state.now+=61000;
  await assert.rejects(buy(),refused('date','cerrado'));
  const fresh=await setup({rows:[['14 feb',0]]});
  await assert.rejects(fresh.buy(),error=>error.status===503);
  await assert.rejects(fresh.deliveries.overview(),error=>error.status===503);
});
test('si la pestaña Entregas todavía no existe, la tienda vende como antes',async()=>{
  const {sheets,catalog,buy}=await setup();
  const readRows=sheets.readRows;
  sheets.readRows=async tab=>{if(tab==='Entregas')throw Object.assign(Error('Google Sheets respondió 400'),{status:400});return readRows(tab);};
  assert.equal((await buy()).status,'pagado');assert.equal((await catalog.get()).stale,false);
});
