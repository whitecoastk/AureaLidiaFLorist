// Armar, repartir y flor: qué ve cada función, en qué orden y qué pasa cuando dos personas tocan lo mismo.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createWorkshop} from '../src/workshop.mjs';
import {createDeliveries} from '../src/deliveries.mjs';
import {createCatalog} from '../src/catalog.mjs';
import {createOrdersStore} from '../src/orders-store.mjs';
import {createMemoryDocuments} from '../src/documents.mjs';
import {createLocks} from '../src/locks.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',entregas:'Entregas',temporadas:'Temporadas'};
const DAY='2027-02-14',owner={role:'propietario',name:'Propietario',until:null},ana={role:'armar',name:'Ana',until:'2027-02-15'},beto={role:'repartir',name:'Beto',until:'2027-02-15'};
// Cada dato que no toca lleva un valor único, para buscarlo en la respuesta completa.
const base={status:'apartado',products:'2 × Bouquet de Rosas Rojas',total:1398,shipping:200,name:'CLIENTE-X',phone:'+525511112222',recipient:'RECIBE-X',zone:'Coyoacán',address:'DIRECCION-X 12, C.P. 04100',date:DAY,time:'13:00–17:00',dedication:'DEDICATORIA-X',notes:'NOTA-X',paid:500,stems:'',origin:'WhatsApp',email:'CORREO-X@example.com',payment:'',receipt:''};
async function setup(list=[{}],{recipes}={}){
  const state={now:Date.UTC(2027,1,13,18)},rows=list.map((extra,index)=>{const o={...base,...extra};return ['AL-270201-'+(extra.id||'AAA'+'ABCDEFGH'[index]),'2027-02-01 10:00:'+String(index).padStart(2,'0'),o.status,o.products,o.total-o.shipping,'',o.shipping,o.total,o.name,o.phone,o.email,o.recipient,o.zone,o.address,o.date,o.time,o.dedication,o.notes,o.payment,o.receipt,'2027-02-01 10:00:00',o.origin,o.paid,o.paid?'2027-02-01 10:00:00 · $'+o.paid+' · efectivo · Propietario':'',o.stems];});
  const clock=()=>state.now,sheets=createFixtureSheets({root,tabs,pedidos:rows,...(recipes?{recipes}:{})}),store=createOrdersStore({sheets,tab:'Pedidos'}),withLock=createLocks();
  const catalog=createCatalog({sheets,tabs,previous,convert,now:clock}),deliveries=createDeliveries({catalog,store,now:clock});
  const workshop=createWorkshop({store,catalog,deliveries,core,docs:createMemoryDocuments(),withLock,ivaRate:0,now:clock});
  const go=(who,order,from,to,more={})=>workshop.advance(who,{order:'AL-270201-'+order,from,to,...more}),cell=async(id,label)=>{const [head,...all]=await sheets.readRows('Pedidos');return all.find(row=>row[0]==='AL-270201-'+id)[head.indexOf(label)];};
  const slot=(view,time='13-17')=>view.slots.find(entry=>entry.time===time);
  return {state,sheets,store,workshop,go,cell,slot};
}
const refused=(status,code)=>error=>error.status===status&&error.code===code;

test('quien arma recibe exactamente ramos, foto, tallos, dedicatoria y notas; ni un monto, nombre, teléfono o dirección',async()=>{
  const {workshop,slot}=await setup([{stems:'5 lirio'}]),view=await workshop.make(ana,{date:DAY}),text=JSON.stringify(view);
  assert.deepEqual(Object.keys(view).sort(),['date','first','label','last','loose','slots','today']);assert.deepEqual(Object.keys(slot(view)).sort(),['bouquets','label','orders','time','toMake']);
  assert.deepEqual(slot(view).orders,[{order:'AL-270201-AAAA',stage:'armar',items:[{quantity:2,name:'Bouquet de Rosas Rojas',image:'resources/bouquet-roses.jpg'}],stems:'5 lirio',dedication:'DEDICATORIA-X',notes:'NOTA-X'}]);
  for(const secret of ['CLIENTE-X','RECIBE-X','DIRECCION-X','CORREO-X','11112222','Coyoac','1398','139800','500','898','apartado','WhatsApp','Cents'])assert.equal(text.includes(secret),false,secret);
});
test('quien reparte recibe a quién, dónde, teléfono y saldo; ni dedicatoria, ni totales, ni anticipos',async()=>{
  const {workshop,slot}=await setup(),view=await workshop.carry(beto,{date:DAY}),text=JSON.stringify(view);
  assert.deepEqual(Object.keys(view).sort(),['date','first','label','last','loose','slots','today']);assert.deepEqual(Object.keys(slot(view)).sort(),['label','time','toDeliver','zones']);
  assert.deepEqual(slot(view).zones,[{zone:'Coyoacán',orders:[{order:'AL-270201-AAAA',stage:'armar',items:[{quantity:2,name:'Bouquet de Rosas Rojas',image:'resources/bouquet-roses.jpg'}],notes:'NOTA-X',name:'CLIENTE-X',phone:'+525511112222',recipient:'RECIBE-X',zone:'Coyoacán',address:'DIRECCION-X 12, C.P. 04100',balanceCents:89800,missing:[]}]}]);
  for(const secret of ['DEDICATORIA-X','CORREO-X','139800','119800','20000','50000','apartado','WhatsApp','efectivo','totalCents','paidCents'])assert.equal(text.includes(secret),false,secret);
});
test('la flor por comprar no lleva nombres, direcciones ni montos',async()=>{
  const {workshop}=await setup(),view=await workshop.flowers(ana,{from:DAY,to:DAY});
  assert.deepEqual(view,{from:DAY,to:DAY,today:'2027-02-13',first:'2027-02-13',last:'2027-02-15',loose:0,checking:0,total:2,bouquets:[{name:'Bouquet de Rosas Rojas',quantity:2}],stems:[{flower:'rosa roja',count:48}],unknown:[]});
});
test('las notas del sistema no llegan a quien ayuda; las de la persona sí',async()=>{
  const {workshop,slot}=await setup([{notes:'Tocar el timbre | [sistema] Segundo pago recibido PAGO-X; revisar reembolso en Clip. | [sistema] Confirmación enviada al cliente.'},{notes:'[sistema] Confirmación enviada al cliente.'}]);
  for(const orders of [slot(await workshop.make(ana,{date:DAY})).orders,slot(await workshop.carry(beto,{date:DAY})).zones[0].orders])assert.deepEqual(orders.map(({notes})=>notes),['Tocar el timbre','']);
});
test('solo entra lo que hay que trabajar; un estado escrito a mano cuenta como por armar',async()=>{
  const {workshop,slot}=await setup([{status:'sin anticipo',paid:0},{status:'cancelado'},{status:'verificando',origin:'Página'},{status:'pendiente',origin:'Página'},{status:'le falta el moño'},{status:'listo'},{zone:'Recoge en tienda',shipping:0},{status:'entregado'}]);
  const make=slot(await workshop.make(ana,{date:DAY}));assert.deepEqual(make.orders.map(({order,stage})=>[order.slice(-1),stage]),[['E','armar'],['F','listo'],['G','armar'],['H','entregado']]);assert.equal(make.toMake,4);assert.deepEqual(make.bouquets,[{name:'Bouquet de Rosas Rojas',quantity:4}]);
  const carry=slot(await workshop.carry(beto,{date:DAY}));assert.deepEqual(carry.zones.flatMap(({orders})=>orders.map(({order})=>order.slice(-1))),['E','F','H'],'lo que recogen en tienda no se reparte');assert.equal(carry.toDeliver,2);
  const flor=await workshop.flowers(ana,{from:DAY,to:DAY});assert.equal(flor.total,4);assert.equal(flor.checking,1);
});
test('repartir va por horario, por zona en el orden de Envio y por código postal; lo desconocido al final, nunca fuera',async()=>{
  const {workshop,slot}=await setup([{zone:'Tlalpan',address:'A, C.P. 14000'},{zone:'Coyoacán',address:'B 12345 int 2, CP 04300'},{zone:'coyoacan',address:'C, 04100'},{zone:'Toluca',address:'D'},{zone:'',address:''},{zone:'Cuauhtémoc',address:'sin código'},{zone:'Cuauhtémoc',address:'F, C.P. 06700'},{time:'cuando se pueda'}]);
  const view=await workshop.carry(beto,{date:DAY});
  assert.deepEqual(slot(view).zones.map(({zone,orders})=>[zone,orders.map(({order})=>order.slice(-1)).join('')]),[['Cuauhtémoc','GF'],['coyoacan','CB'],['Tlalpan','A'],['Toluca','D'],['Sin zona','E']]);
  assert.deepEqual(slot(view,'flexible').zones[0].orders.length,1);assert.deepEqual(slot(view).zones.at(-1).orders[0].missing,['dirección','zona']);
});
test('dentro de cada horario, los mismos ramos quedan juntos',async()=>{
  const {workshop,slot}=await setup([{products:'1 × Ramo Mediano'},{products:'1 × Amor Eterno'},{products:'3 × Ramo Mediano'},{products:'1 × Ramo a mano'}]),view=slot(await workshop.make(ana,{date:DAY}));
  assert.deepEqual(view.orders.map(({items})=>items[0].name),['Amor Eterno','Ramo a mano','Ramo Mediano','Ramo Mediano']);assert.deepEqual(view.bouquets.at(-1),{name:'Ramo Mediano',quantity:4});assert.equal(view.orders[1].items[0].image,'');
});
test('un ayudante no sale de sus días: ni hacia atrás, ni después de su acceso, ni marcando',async()=>{
  const {workshop,go}=await setup([{date:'2027-02-12'},{date:'2027-02-16'},{date:'14/02/2027'},{date:'el domingo'}]);
  assert.equal((await workshop.make(ana,{date:'2027-02-01'})).date,'2027-02-13');assert.equal((await workshop.carry(beto,{date:'2027-03-01'})).date,'2027-02-15');assert.equal((await workshop.make(ana,{})).date,'2027-02-13');
  const wide=await workshop.flowers(ana,{from:'2027-02-01',to:'2027-03-30'});assert.deepEqual([wide.from,wide.to,wide.total,wide.loose],['2027-02-13','2027-02-15',2,1]);
  for(const id of ['AAAA','AAAB','AAAD'])await assert.rejects(go(ana,id,'armar','listo'),refused(404,'missing'),id);
  assert.equal((await go(ana,'AAAC','armar','listo')).stage,'listo');assert.equal((await workshop.make(owner,{date:'2027-02-12'})).slots[1].orders.length,1,'el propietario ve cualquier día');await go(owner,'AAAA','armar','listo');
});
test('la flor abarca varios días seguidos, hasta 31, y baja conforme se marca listo',async()=>{
  const {workshop,go}=await setup([{},{date:'2027-02-15',products:'1 × Rosa Inglesa; 1 × Ramo Mediano'}]),list=()=>workshop.flowers(owner,{from:DAY,to:'2027-02-15'});
  assert.deepEqual((await list()).stems,[{flower:'rosa roja',count:48},{flower:'rosa inglesa',count:10}]);assert.deepEqual((await list()).unknown,[{name:'Ramo Mediano',quantity:1,wrong:false}]);
  await go(ana,'AAAA','armar','listo');assert.deepEqual((await list()).stems,[{flower:'rosa inglesa',count:10}]);
  await assert.rejects(workshop.flowers(owner,{from:DAY,to:'2027-02-13'}),refused(400,'to'));await assert.rejects(workshop.flowers(owner,{from:'2027-02-01',to:'2027-03-04'}),refused(400,'to'));await workshop.flowers(owner,{from:'2027-02-01',to:'2027-03-03'});
  await assert.rejects(workshop.flowers(owner,{from:'hoy',to:DAY}),refused(400,'date'));
});
test('cada función avanza y deshace solo lo suyo',async()=>{
  const {go,cell}=await setup([{},{origin:'Página',status:'pagado',payment:'pago-1',paid:''}]);
  await go(ana,'AAAA','armar','listo');assert.equal(await cell('AAAA','Estado'),'listo');await go(ana,'AAAA','listo','armar');assert.equal(await cell('AAAA','Estado'),'apartado');
  await go(ana,'AAAB','armar','listo');await go(ana,'AAAB','listo','armar');assert.equal(await cell('AAAB','Estado'),'pagado');
  for(const [who,from,to] of [[ana,'listo','en_camino'],[ana,'en_camino','entregado'],[ana,'entregado','en_camino'],[beto,'armar','listo'],[beto,'listo','armar'],[owner,'entregado','armar'],[owner,'armar','cancelado'],[owner,'__proto__','listo'],[owner,'armar','armar']])await assert.rejects(go(who,'AAAB',from,to),refused(400,'step'),who.role+' '+from+' '+to);
  await go(beto,'AAAB','armar','en_camino');assert.equal(await cell('AAAB','Estado'),'en camino');await go(beto,'AAAB','en_camino','listo');assert.equal(await cell('AAAB','Estado'),'listo');
  await go(beto,'AAAB','listo','entregado');await go(beto,'AAAB','entregado','en_camino');assert.equal(await cell('AAAB','Estado'),'en camino');
});
test('un teléfono con la pantalla vieja no deshace ni repite: recibe cómo va el pedido',async()=>{
  const {go,cell}=await setup([{origin:'Página',status:'pagado',payment:'pago-1',paid:''}]);
  await go(beto,'AAAA','armar','entregado');
  await assert.rejects(go(beto,'AAAA','listo','en_camino'),error=>refused(409,'moved')(error)&&error.body.stage==='entregado');await assert.rejects(go(ana,'AAAA','armar','listo'),refused(409,'moved'));assert.equal(await cell('AAAA','Estado'),'entregado');
  assert.deepEqual(await go(beto,'AAAA','armar','entregado'),{order:'AL-270201-AAAA',stage:'entregado',repeated:true});
});
test('entregar con saldo exige decir si se cobró; el abono lleva el nombre de quien cobró',async()=>{
  const {go,cell}=await setup(),balance=cents=>error=>refused(409,'balance')(error)&&error.body.balanceCents===cents;
  await assert.rejects(go(beto,'AAAA','armar','entregado'),balance(89800));await assert.rejects(go(beto,'AAAA','armar','entregado',{payment:{cents:50000,method:'efectivo'}}),balance(89800),'completo o nada');
  await assert.rejects(go(beto,'AAAA','armar','entregado',{payment:{cents:89800,method:'cheque'}}),refused(400,'method'));assert.equal(await cell('AAAA','Estado'),'apartado');
  await go(beto,'AAAA','armar','entregado',{payment:{cents:89800,method:'efectivo'}});
  assert.equal(await cell('AAAA','Abonado MXN'),1398);assert.match(await cell('AAAA','Abonos'),/ · \$500 · efectivo · Propietario; 2027-02-13 12:00:00 · \$898 · efectivo · Beto$/);
});
test('si se pierde la respuesta al cobrar, o dos lo intentan a la vez, se cobra una sola vez',async()=>{
  const {go,cell}=await setup(),pay={payment:{cents:89800,method:'efectivo'}};
  const answers=await Promise.all([go(beto,'AAAA','armar','entregado',pay),go(beto,'AAAA','armar','entregado',pay)]);assert.deepEqual(answers.map(({repeated})=>Boolean(repeated)),[false,true]);
  assert.equal((await go(beto,'AAAA','armar','entregado',pay)).repeated,true);assert.equal(await cell('AAAA','Abonado MXN'),1398);assert.equal((await cell('AAAA','Abonos')).split(';').length,2);
});
test('entregado sin cobrar queda con saldo; se puede cobrar después, y deshacer no borra el cobro',async()=>{
  const {go,cell,workshop}=await setup();await go(beto,'AAAA','armar','entregado',{payment:null});
  const view=(await workshop.day(owner,{date:DAY}));assert.equal(view.pendingCents,89800);assert.equal(view.slots[1].orders[0].stage,'entregado');
  assert.equal((await go(beto,'AAAA','en_camino','entregado',{payment:null})).repeated,true);await go(beto,'AAAA','en_camino','entregado',{payment:{cents:89800,method:'transferencia'}});assert.equal(await cell('AAAA','Abonado MXN'),1398);
  await go(beto,'AAAA','entregado','en_camino');assert.equal(await cell('AAAA','Abonado MXN'),1398);assert.equal((await go(beto,'AAAA','en_camino','entregado')).repeated,undefined,'ya sin saldo no pregunta');
});
test('sin el catálogo las listas siguen saliendo; la flor dice por qué no puede',async()=>{
  const {workshop,sheets,slot}=await setup();sheets.readTable=async()=>{throw Error('500');};
  assert.equal(slot(await workshop.make(ana,{date:DAY})).orders[0].items[0].image,'');assert.equal(slot(await workshop.carry(beto,{date:DAY})).zones[0].zone,'Coyoacán');
  await assert.rejects(workshop.flowers(ana,{from:DAY,to:DAY}),error=>error.status===503);
});
test('deshacer «listo» en un pedido sin anticipo no lo saca de la lista',async()=>{
  const {go,cell,workshop,slot}=await setup([{status:'listo',paid:0}]);await go(ana,'AAAA','listo','armar');assert.equal(await cell('AAAA','Estado'),'apartado');
  assert.equal(slot(await workshop.make(ana,{date:DAY})).orders[0].stage,'armar');
});
test('el nombre de un ayudante no puede falsificar otro abono en la celda',async()=>{
  const {go,cell,workshop}=await setup();await go({...beto,name:'Beto; 2027-02-01 10:00:00 · $1 · efectivo · Ana'},'AAAA','armar','entregado',{payment:{cents:89800,method:'efectivo'}});
  assert.equal((await cell('AAAA','Abonos')).split(';').length,2);const [,paid]=(await workshop.day(owner,{date:DAY})).slots[1].orders[0].payments;assert.equal(paid.cents,89800);
});
test('un ayudante no distingue entre un pedido que no existe y uno que no le toca',async()=>{
  const {go}=await setup([{date:'2027-03-20'},{zone:'Recoge en tienda'},{status:'cancelado'},{status:'sin anticipo',paid:0}]),seen=[];
  for(const id of ['ZZZZ','AAAA','AAAB','AAAC','AAAD'])await go(beto,id,'armar','entregado',{payment:null}).catch(error=>seen.push([error.status,error.code,error.message,error.body]));
  assert.equal(seen.length,5);for(const answer of seen)assert.deepEqual(answer,seen[0]);
});
