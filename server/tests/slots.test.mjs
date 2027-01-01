// Cupo por horario: cuenta ramos, no pedidos, y vale igual para la página y para lo que anota el taller.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {parseDeliveries,createDeliveries} from '../src/deliveries.mjs';
import {slotOf,bouquets,holds} from '../src/slots.mjs';
import {createCatalog} from '../src/catalog.mjs';
import {createOrders} from '../src/orders.mjs';
import {createOrdersStore} from '../src/orders-store.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';
import {createFakeClip} from '../dev/fake-clip.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',entregas:'Entregas'};
const HEADER=['Fecha','Máximo de pedidos','Hora límite','Nota','Ramos 9–13','Ramos 13–17','Ramos 17–20'];
const at=(hour,minute=0)=>Date.UTC(2027,1,8,hour+6,minute);// Lunes 8 de febrero de 2027, hora de la Ciudad de México.
const row=(when,slots,max='')=>[when,max,'','',...slots];

async function setup({rows=[],header=HEADER,now=at(10)}={}){
  const state={now},clip=createFakeClip(),sheets=createFixtureSheets({root,tabs});
  await sheets.writeRange('Entregas','A1',[header,...rows]);
  const store=createOrdersStore({sheets,tab:'Pedidos'}),clock=()=>state.now;
  const catalog=createCatalog({sheets,tabs,previous,convert,now:clock}),deliveries=createDeliveries({catalog,store,now:clock});
  const orders=createOrders({store,catalog,deliveries,clip,mailer:{send:async()=>{}},core,ivaRate:0,appSecret:'secreto-de-prueba-con-mas-de-32-caracteres',now:clock});
  const input=({quantity=1,...extra}={})=>({items:[{id:'1',quantity}],zone:'Cuauhtémoc',expectedTotalCents:59900*quantity,name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María Pérez',street:'Calle 12',neighborhood:'Centro',postalCode:'06000',date:'2027-02-14',time:'13-17',dedication:'',notes:'',...extra});
  const create=extra=>orders.create(input(extra)),pay=({order,key})=>orders.pay({order,key,token:'tok_aprobada'});
  return {state,sheets,store,catalog,deliveries,orders,clip,create,pay,buy:async extra=>pay(await create(extra))};
}
const refused=(field,reason,next)=>error=>error.status===400&&error.code===field&&error.body.delivery.reason===reason&&(next===undefined||error.body.delivery.next===next);

test('las columnas de ramos se leen por horario; lo vacío se hereda y 0 cierra',()=>{
  const {rule,limited}=parseDeliveries([HEADER,row('General',[25,25,15]),row('Domingo',[0,'','']),row('14/02/2027',['',40,0])]);
  assert.deepEqual(rule('2027-02-10').slots,{'09-13':25,'13-17':25,'17-20':15});
  assert.deepEqual(rule('2027-02-21').slots,{'09-13':0,'13-17':25,'17-20':15});
  assert.deepEqual(rule('2027-02-14').slots,{'09-13':0,'13-17':40,'17-20':0},'la fecha manda, y su celda vacía toma la del domingo');
  assert.equal(limited,true);
});
test('el encabezado se reconoce con guion corto, guion largo o con «a»; sin las columnas no hay cupo',()=>{
  for(const names of [['Ramos 9-13','Ramos 13-17','Ramos 17-20'],['RAMOS 09 – 13','ramos 13 a 17','Ramos 17—20']])
    assert.deepEqual(parseDeliveries([['Fecha','Máximo de pedidos','Hora límite',...names],['General','','',1,2,3]]).rule('2027-02-14').slots,{'09-13':1,'13-17':2,'17-20':3},names[0]);
  const old=parseDeliveries([HEADER.slice(0,4),['General',5,'','']]);
  assert.deepEqual(old.rule('2027-02-14').slots,{'09-13':null,'13-17':null,'17-20':null});assert.equal(old.rule('2027-02-14').max,5);
});
test('un cupo mal escrito se rechaza nombrando la fila y el horario',()=>{
  for(const value of ['veinte',-1,2.5,1001])assert.throws(()=>parseDeliveries([HEADER,row('14/02/2027',['',value,''])]),/fila 2.*14\/02\/2027.*13–17/,String(value));
});
test('slotOf entiende la etiqueta, la clave y lo que se escribe a mano; lo demás es flexible',()=>{
  for(const [text,slot] of [['9:00–13:00','09-13'],['09-13','09-13'],['13:00–17:00','13-17'],['17:00–20:00','17-20'],['de 5 a 8 pm','17-20'],['1 a 5','13-17'],['10 am','09-13'],['Horario flexible','flexible'],['cuando sea','flexible'],['','flexible']])assert.equal(slotOf(text),slot,text);
});
test('bouquets suma cantidades y cuenta uno cuando no hay número; holds dice qué estados ocupan lugar',()=>{
  assert.equal(bouquets('2 × Ramo Mediano; 1 × Orquídea Triple'),3);assert.equal(bouquets('Arreglo que escribió el dueño'),1);assert.equal(bouquets(''),0);
  for(const status of ['pagado','apartado','verificando','listo','en camino','entregado','pendiente de entrega','algo raro',''])assert.equal(holds(status),true,status);
  for(const status of ['pendiente','vencido','cancelado','cancelada','rechazado','reembolsado','sin anticipo'])assert.equal(holds(status),false,status);
});

test('un pedido de 3 ocupa 3 lugares y los demás horarios siguen abiertos',async()=>{
  const {buy,create}=await setup({rows:[row('14/02/2027',[10,4,10])]});
  await buy({quantity:3});
  await assert.rejects(create({quantity:2}),refused('time','horario_lleno',null));
  assert.equal((await buy({quantity:1})).status,'pagado');
  await assert.rejects(create(),refused('time','horario_lleno'));
  assert.equal((await buy({time:'17-20',quantity:5})).status,'pagado');
});
test('la respuesta a la clientela no dice cuántos lugares quedan',async()=>{
  const {create,deliveries,buy}=await setup({rows:[row('14/02/2027',[10,4,10])]});await buy({quantity:3});
  const error=await create({quantity:2}).catch(error=>error);
  assert.deepEqual(error.body,{delivery:{reason:'horario_lleno',next:null,times:['09-13','17-20','flexible']}},'solo dice dónde sí cabe');assert.doesNotMatch(error.message,/\d/);
  assert.doesNotMatch(JSON.stringify((await deliveries.overview()).times),/used|limit/);
});
test('si no cabe en ningún horario se propone el siguiente día donde sí cabe completo',async()=>{
  const {create}=await setup({rows:[row('14/02/2027',[2,2,2]),row('15/02/2027',[3,3,0]),row('16/02/2027',[0,8,0])]});
  await assert.rejects(create({quantity:7}),refused('date','lleno','2027-02-16'));
});
test('0 cierra un horario; los tres en 0 cierran el día',async()=>{
  const {create,deliveries}=await setup({rows:[row('14/02/2027',[0,5,5]),row('15/02/2027',[0,0,0])]});
  await assert.rejects(create({time:'09-13'}),refused('time','horario_lleno'));
  await assert.rejects(create({date:'2027-02-15'}),refused('date','cerrado','2027-02-16'));
  const view=await deliveries.overview();assert.deepEqual(view.times,{'2027-02-14':['09-13']});assert.equal(view.closed['2027-02-15'],'cerrado');
});
test('flexible no ocupa un horario pero sí el total del día',async()=>{
  const {buy,create}=await setup({rows:[row('14/02/2027',[2,2,2])]});
  await buy({time:'flexible',quantity:4});
  assert.equal((await buy({time:'13-17',quantity:2})).status,'pagado','los flexibles se acomodan en los otros horarios');
  await assert.rejects(create({time:'09-13'}),refused('date','lleno'));
});
test('con un horario sin límite, los flexibles tampoco tienen',async()=>{
  const {buy}=await setup({rows:[row('14/02/2027',[1,1,''])]});
  for(let index=0;index<3;index++)assert.equal((await buy({time:'flexible',quantity:5})).status,'pagado');
  assert.equal((await buy({time:'13-17'})).status,'pagado');
});
test('el máximo de pedidos del día sigue valiendo junto con el cupo',async()=>{
  const {buy,create}=await setup({rows:[row('14/02/2027',[50,50,50],1)]});
  await buy();await assert.rejects(create({time:'09-13'}),refused('date','lleno'));
});
test('dos pagos al mismo tiempo por los últimos ramos producen un solo cobro',async()=>{
  const {create,pay,clip,store}=await setup({rows:[row('14/02/2027',[9,3,9])]});
  const pending=[await create({quantity:2}),await create({quantity:2})];
  const results=await Promise.allSettled(pending.map(pay));
  assert.deepEqual(results.map(result=>result.status==='fulfilled'?result.value.status:result.reason.code+':'+result.reason.body.delivery.reason).sort(),['date_unavailable:horario_lleno','pagado']);
  assert.equal(clip.payments().length,1);assert.deepEqual((await store.list()).map(order=>order.status).sort(),['cancelado','pagado']);
});
test('sin anticipo no aparta; apartado y un horario escrito a mano sí; cancelar libera',async()=>{
  const {sheets,store,buy,create}=await setup({rows:[row('14/02/2027',[9,1,9])]});
  const {order}=await buy(),line=(await store.find(order)).row,status=value=>sheets.writeRange('Pedidos','C'+line,[[value]]);
  await status('sin anticipo');assert.equal((await create()).totalCents,59900);
  await status('Apartado');await assert.rejects(create(),refused('time','horario_lleno'));
  await sheets.writeRange('Pedidos','P'+line,[['de 1 a 5 pm']]);await assert.rejects(create(),refused('time','horario_lleno'));
  await status('cancelado');await create();
});
test('sin las columnas nuevas la tienda vende como antes',async()=>{
  const {buy,deliveries}=await setup({header:HEADER.slice(0,4),rows:[['14/02/2027',2,'','']]});
  await buy({quantity:10});await buy();await assert.rejects(buy(),refused('date','lleno'));
  assert.deepEqual((await deliveries.overview()).times,{});
});
test('un cupo mal escrito conserva las reglas anteriores y deja dicho qué corregir',async()=>{
  const {sheets,state,catalog,create}=await setup({rows:[row('14/02/2027',[9,0,9])]});
  assert.equal((await catalog.get()).deliveriesError,'');
  await sheets.writeRange('Entregas','F2',[['veinte']]);state.now+=61000;
  await assert.rejects(create(),refused('time','horario_lleno'));
  assert.match((await catalog.get()).deliveriesError,/fila 2.*13–17/);
  await sheets.writeRange('Entregas','F2',[[5]]);state.now+=61000;await create();assert.equal((await catalog.get()).deliveriesError,'');
});
test('hoy, los lugares de un horario que ya empezó no se prestan a los flexibles',async()=>{
  const {state,buy,create,deliveries}=await setup({rows:[row('08/02/2027',[10,2,2])],now:at(8)});
  const today={date:'2027-02-08'};
  await buy({...today,time:'09-13',quantity:3});await buy({...today,time:'flexible',quantity:3});
  state.now=at(9,5);// El primer horario ya empezó: sus 7 lugares libres ya no sirven.
  await buy({...today,time:'13-17',quantity:1});
  await assert.rejects(create({...today,time:'flexible'}),refused('date','lleno'));
  state.now+=31000;assert.equal((await deliveries.overview()).closed['2027-02-08'],'lleno');
});
test('quien pidió antes de que empezara su horario puede terminar de pagar unos minutos después',async()=>{
  const {state,create,pay}=await setup({rows:[row('08/02/2027',[3,3,3])],now:at(12,55)});
  const order=await create({date:'2027-02-08',time:'13-17'});state.now=at(13,5);
  assert.equal((await pay(order)).status,'pagado');
});

test('al taller se le dice cuánto hay, sin contar el pedido que está moviendo y sin reglas de hora ni de temporada',async()=>{
  const {buy,deliveries,store,state}=await setup({rows:[row('General',[5,3,5],9),row('21/02/2027',[0,0,0])]});
  const {order}=await buy({quantity:3});state.now=at(19);
  assert.deepEqual(await deliveries.room({date:'2027-02-14',time:'13-17',bouquets:1}),{reason:'horario_lleno',used:3,limit:3});
  assert.equal(await deliveries.room({date:'2027-02-14',time:'13-17',bouquets:3,except:order}),null);
  assert.equal(await deliveries.room({date:'2027-02-08',time:'09-13',bouquets:1}),null,'puede anotar en un horario que ya empezó');
  assert.deepEqual(await deliveries.room({date:'2027-02-21',time:'flexible',bouquets:1}),{reason:'cerrado',used:0,limit:0});
  assert.deepEqual(await deliveries.room({date:'2027-02-14',time:'flexible',bouquets:11}),{reason:'lleno',used:3,limit:13});
  const usage=await deliveries.usage('2027-02-14',await store.list());
  assert.deepEqual(usage,{orders:1,max:9,total:3,limit:13,flexible:0,slots:[{time:'09-13',used:0,limit:5},{time:'13-17',used:3,limit:3},{time:'17-20',used:0,limit:5}]});
});
