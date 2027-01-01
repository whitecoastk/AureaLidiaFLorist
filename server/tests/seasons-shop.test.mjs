// La temporada en el recorrido completo: catálogo, carrito, fechas, pedido y pago.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createCatalog} from '../src/catalog.mjs';
import {createDeliveries} from '../src/deliveries.mjs';
import {createOrders} from '../src/orders.mjs';
import {createOrdersStore} from '../src/orders-store.mjs';
import {catalogRoute} from '../src/routes/catalogo.mjs';
import {carritoRoute} from '../src/routes/carrito.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';
import {createFakeClip} from '../dev/fake-clip.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',entregas:'Entregas',temporadas:'Temporadas'};
const HEADER=['Temporada','Desde','Hasta','Multiplicador'];
const rows=[['San Valentín','08/02/2027','16/02/2027',1.9],['Primavera','21/03/2027','21/03/2027','']];
const noon=(year,month,day)=>Date.UTC(year,month-1,day,18);
const input=(extra={})=>({items:[{id:'1',quantity:1}],zone:'Miguel Hidalgo',expectedTotalCents:123800,name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María Pérez',street:'Calle 12',neighborhood:'Centro',postalCode:'11000',date:'2027-02-14',time:'13-17',dedication:'',notes:'',...extra});
function setup({now=noon(2026,12,31),table=rows}={}){
  const state={now},clock=()=>state.now;
  const sheets=createFixtureSheets({root,tabs,temporadas:[HEADER,...table]});
  const store=createOrdersStore({sheets,tab:'Pedidos'}),catalog=createCatalog({sheets,tabs,previous,convert,now:clock}),deliveries=createDeliveries({catalog,store,now:clock});
  const orders=createOrders({store,catalog,deliveries,clip:createFakeClip(),mailer:{send:async()=>{}},core,ivaRate:0,appSecret:'secreto-de-prueba-con-mas-de-32-caracteres',now:clock,log:()=>{}});
  const list=async()=>(await catalogRoute({catalog,ivaRate:0,core,checkout:true,now:clock})()).json();
  const cart=async body=>(await carritoRoute({catalog,ivaRate:0,core,now:clock})(new Request('http://api.test/api/carrito',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:[{id:'1',quantity:1}],zone:'Miguel Hidalgo',...body})}))).json();
  const price=async(name,multiplier)=>{await sheets.writeRange('Temporadas','D'+(2+table.findIndex(row=>row[0]===name)),[[multiplier]]);state.now+=61000;};
  return {state,store,deliveries,orders,list,cart,price};
}

test('comprar hoy para el 14 de febrero cuesta el precio de temporada, aunque la página envíe el normal',async()=>{
  const {orders,store,cart}=setup();
  // Una página abierta antes del cambio cotiza sin fecha y manda el total normal.
  assert.equal((await cart({})).totalCents,69900);
  await assert.rejects(orders.create(input({expectedTotalCents:69900})),error=>error.status===409&&error.code==='total_changed'&&error.body.quote.totalCents===123800&&error.body.quote.season.name==='San Valentín');
  assert.equal((await store.list()).length,0);
  const created=await orders.create(input());
  assert.equal(created.totalCents,123800);assert.equal(created.season.name,'San Valentín');
  assert.equal((await orders.pay({order:created.order,key:created.key,token:'tok_aprobada'})).status,'pagado');
});
test('el precio de temporada tampoco se cobra fuera de ella',async()=>{
  const {orders}=setup();
  for(const date of ['2027-02-07','2027-02-17']){
    await assert.rejects(orders.create(input({date})),error=>error.code==='total_changed'&&error.body.quote.totalCents===69900,date);
    assert.equal((await orders.create(input({date,expectedTotalCents:69900}))).season,null);
  }
});
test('una temporada sin multiplicador no se vende: se dice el motivo y el siguiente día',async()=>{
  const {orders,deliveries,store,price}=setup();
  for(const expectedTotalCents of [69900,123800])await assert.rejects(orders.create(input({date:'2027-03-21',expectedTotalCents})),error=>error.status===400&&error.code==='date'&&error.body.delivery.reason==='temporada'&&error.body.delivery.next==='2027-03-22');
  assert.equal((await store.list()).length,0);
  assert.equal((await deliveries.overview()).closed['2027-03-21'],'temporada');
  await price('Primavera',1.5);
  assert.equal((await orders.create(input({date:'2027-03-21',expectedTotalCents:99900}))).totalCents,99900);
});
test('quien ya hizo su pedido paga lo que vio, aunque después cambie o se vacíe el multiplicador',async()=>{
  for(const multiplier of [2.5,'']){
    const {orders,price}=setup();
    const {order,key}=await orders.create(input());
    await price('San Valentín',multiplier);
    const paid=await orders.pay({order,key,token:'tok_aprobada'});
    assert.equal(paid.status,'pagado');assert.equal(paid.totalCents,123800);
  }
});
test('el catálogo anuncia las temporadas próximas con el precio de cada arreglo',async()=>{
  const {list}=setup();
  const data=await list(),product=data.products.find(({id})=>id==='1');
  assert.deepEqual(data.seasons,[{name:'San Valentín',from:'2027-02-08',to:'2027-02-16',priced:true},{name:'Primavera',from:'2027-03-21',to:'2027-03-21',priced:false}]);
  assert.equal(product.price,599);assert.equal(product.season,null);assert.deepEqual(product.seasonal,[{name:'San Valentín',from:'2027-02-08',to:'2027-02-16',price:1138}]);
  assert.equal(data.checkout,true);
});
test('durante la temporada el catálogo muestra el precio de entregar hoy, igual que el carrito sin fecha',async()=>{
  const {list,cart}=setup({now:noon(2027,2,10)});
  const product=(await list()).products.find(({id})=>id==='1');
  assert.equal(product.price,1138);assert.equal(product.season,'San Valentín');
  assert.equal((await cart({})).lines[0].unitCents,113800);assert.equal((await cart({date:'2027-02-20'})).lines[0].unitCents,59900);
  const spring=setup({now:noon(2027,3,21)}),today=(await spring.list()).products.find(({id})=>id==='1');
  assert.equal(today.price,599);assert.equal(today.season,null);
});
test('si la tabla no se pudo leer nunca, se ve el catálogo pero no se cobra',async()=>{
  const {list,cart,orders,deliveries}=setup({table:[['San Valentín','8 feb','16/02/2027',1.9]]});
  const data=await list();assert.equal(data.checkout,false);assert.deepEqual(data.seasons,[]);assert.ok(data.products.length);
  assert.equal((await cart({date:'2027-02-14'})).payable,false);
  await assert.rejects(orders.create(input()),error=>error.status===503);await assert.rejects(deliveries.overview(),error=>error.status===503);
});
