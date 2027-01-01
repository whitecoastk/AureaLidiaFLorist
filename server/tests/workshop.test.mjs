// Taller: pedidos anotados por el propietario, con anticipo y saldo, contra el mismo cupo que usa la página.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createWorkshop} from '../src/workshop.mjs';
import {createDeliveries} from '../src/deliveries.mjs';
import {createCatalog} from '../src/catalog.mjs';
import {createOrders,noticeProof} from '../src/orders.mjs';
import {createOrdersStore} from '../src/orders-store.mjs';
import {createMemoryDocuments} from '../src/documents.mjs';
import {createLocks} from '../src/locks.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';
import {createFakeClip} from '../dev/fake-clip.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',entregas:'Entregas',temporadas:'Temporadas'};
const ENTREGAS=['Fecha','Máximo de pedidos','Hora límite','Nota','Ramos 9–13','Ramos 13–17','Ramos 17–20'];
const TEMPORADAS=['Temporada','Desde','Hasta','Multiplicador'];
const me={role:'propietario',name:'Propietario'},DAY='2027-02-14';
const at=(hour,minute=0)=>Date.UTC(2027,1,8,hour+6,minute);

async function setup({slots=[25,25,15],seasons=[],now=at(10)}={}){
  const state={now,n:0},clock=()=>state.now,clip=createFakeClip(),sheets=createFixtureSheets({root,tabs,prices:new Map(previous.map(product=>[product.id,product.price])),temporadas:[TEMPORADAS,...seasons]});
  await sheets.writeRange('Entregas','A1',[ENTREGAS,...(slots?[['14/02/2027','','','',...slots]]:[])]);
  const store=createOrdersStore({sheets,tab:'Pedidos'}),docs=createMemoryDocuments(),withLock=createLocks();
  const catalog=createCatalog({sheets,tabs,previous,convert,now:clock}),deliveries=createDeliveries({catalog,store,now:clock});
  const orders=createOrders({store,catalog,deliveries,clip,mailer:{send:async()=>{}},core,ivaRate:0,appSecret:'secreto-de-prueba-con-mas-de-32-caracteres',withLock,now:clock});
  const workshop=createWorkshop({store,catalog,deliveries,core,docs,withLock,ivaRate:0,now:clock});
  const request=()=>'pedido-de-prueba-'+String(++state.n).padStart(6,'0');
  const item=extra=>({items:[{name:'Ramo Mediano',quantity:1}],totalCents:79900,date:DAY,time:'13-17',name:'Lucía Ramos',pickup:false,...extra});
  const save=(extra,payment=null,more={})=>workshop.save(me,{request:request(),item:item(extra),payment,...more}).then(({order})=>order);
  const cash=cents=>({cents,method:'efectivo'});
  const pay=(order,cents,more={})=>workshop.pay(me,{request:request(),order:order.order,cents,method:'transferencia',...more}).then(({order})=>order);
  const edit=(order,changes,more={})=>workshop.edit(me,{order:order.order,changes,...more}).then(({order})=>order);
  const mark=(order,status,more={})=>workshop.mark(me,{order:order.order,status,...more}).then(({order})=>order);
  const day=(date=DAY)=>workshop.day(me,{date});
  const buy=async({quantity=1,time='13-17',date=DAY}={})=>{
    const {order,key}=await orders.create({items:[{id:'1',quantity}],zone:'Cuauhtémoc',expectedTotalCents:59900*quantity,name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María Pérez',street:'Calle 12',neighborhood:'Centro',postalCode:'06000',date,time,dedication:'',notes:'Tocar el timbre'});
    return orders.pay({order,key,token:'tok_aprobada'});
  };
  const cells=async id=>{const rows=await sheets.readRows('Pedidos'),row=rows.find(line=>line[0]===id);return Object.fromEntries(rows[0].map((label,index)=>[label,row[index]??'']));};
  const write=async(id,column,value)=>{const rows=await sheets.readRows('Pedidos');await sheets.writeRange('Pedidos',column+(rows.findIndex(line=>line[0]===id)+1),[[value]]);state.now+=11000;};
  return {state,sheets,store,docs,clip,orders,deliveries,workshop,item,request,save,cash,pay,edit,mark,day,buy,cells,write};
}
const refused=(code,status=400)=>error=>error.status===status&&error.code===code;
const full=(reason,used,limit)=>error=>error.status===409&&error.code==='full'&&assert.deepEqual(error.body,{full:{reason,used,limit}})===undefined;

test('anotar con anticipo escribe una fila completa y queda apartado',async()=>{
  const {save,cells,state}=await setup();state.now=Date.UTC(2027,1,8,20,5,33);
  const order=await save({items:[{name:'Ramo Mediano',quantity:2},{name:'Ramo de 50 rosas; rojas',quantity:1}],totalCents:250000,zone:'coyoacan',phone:'55 1234 5678',recipient:'Julia',address:'Calle 5, Del Carmen',dedication:'Feliz día',notes:'Sin lirios',stems:'50 rosa roja;5 follaje'},{cents:50000,method:'efectivo'});
  assert.match(order.order,/^AL-270208-[A-HJ-NP-Z2-9]{4}$/);
  assert.deepEqual(await cells(order.order),{Pedido:order.order,Fecha:'2027-02-08 14:05:33',Estado:'apartado',Productos:'2 × Ramo Mediano; 1 × Ramo de 50 rosas, rojas',Subtotal:2300,IVA:'','Envío':200,'Total MXN':2500,Nombre:'Lucía Ramos','Teléfono':'+525512345678',Correo:'',Destinatario:'Julia',Zona:'Coyoacán','Dirección':'Calle 5, Del Carmen','Fecha de entrega':DAY,Horario:'13:00–17:00',Dedicatoria:'Feliz día',Notas:'Sin lirios','Pago Clip':'',Recibo:'',Actualizado:'2027-02-08 14:05:33',Origen:'WhatsApp','Abonado MXN':500,Abonos:'2027-02-08 14:05:33 · $500 · efectivo · Propietario',Tallos:'50 rosa roja; 5 follaje'});
  assert.equal(order.balanceCents,200000);assert.equal(order.stage,'armar');assert.deepEqual(order.missing,[]);assert.equal(order.page,false);
});
test('sin anticipo se ve pero no aparta lugar; el primer abono lo aparta y el último lo deja pagado',async()=>{
  const {save,pay,day,cells}=await setup();
  const order=await save({items:[{name:'Ramo Mediano',quantity:3}]});
  assert.equal(order.stage,'sin_anticipo');let view=await day();
  assert.equal(view.slots[1].used,0);assert.equal(view.slots[1].toMake,0);assert.equal(view.slots[1].orders.length,1);assert.equal(view.pendingCents,0);
  const some=await pay(order,10000);assert.equal(some.status,'apartado');assert.equal(some.balanceCents,69900);
  view=await day();assert.deepEqual([view.slots[1].used,view.slots[1].limit,view.slots[1].toMake,view.slots[1].toDeliver,view.pendingCents],[3,25,3,1,69900]);
  const all=await pay(order,69900);assert.equal(all.status,'pagado');assert.equal(all.balanceCents,0);assert.equal(all.payments.length,2);
  assert.equal((await cells(order.order))['Abonado MXN'],799);
});
test('no se acepta un abono mayor que el saldo, en cero o con decimales de centavo',async()=>{
  const {save,pay,cash,cells}=await setup(),order=await save({},cash(20000));
  for(const cents of [59901,0,-5,10.5,'100',null])await assert.rejects(pay(order,cents),refused('cents'),String(cents));
  await assert.rejects(pay(order,100,{method:'cheque'}),refused('method'));await assert.rejects(save({},cash(79901)),refused('cents'));
  assert.equal((await cells(order.order))['Abonado MXN'],200);
});
test('bajar el total por debajo de lo abonado se rechaza; subirlo vuelve a dejar saldo',async()=>{
  const {save,edit,cash}=await setup(),order=await save({},cash(79900));assert.equal(order.status,'pagado');
  await assert.rejects(edit(order,{totalCents:50000}),refused('totalCents'));
  const more=await edit(order,{totalCents:99900});assert.equal(more.status,'apartado');assert.equal(more.balanceCents,20000);
});
test('el camino completo: listo, en camino y entregado, con o sin saldo',async()=>{
  const {save,mark,pay,cash,day}=await setup(),order=await save({},cash(20000));
  for(const [status,text,toMake,toDeliver] of [['listo','listo',0,1],['en_camino','en camino',0,1],['entregado','entregado',0,0]]){
    assert.equal((await mark(order,status)).status,text);const slot=(await day()).slots[1];assert.deepEqual([slot.toMake,slot.toDeliver,slot.used],[toMake,toDeliver,1],status);
  }
  assert.equal((await day()).pendingCents,59900,'entregado con saldo sigue a la vista');
  const settled=await pay(order,59900);assert.equal(settled.status,'entregado','cobrar no regresa el pedido');assert.equal(settled.balanceCents,0);
  assert.equal((await mark(order,'armar')).status,'pagado');await assert.rejects(mark(order,'volando'),refused('status'));
});
test('cancelar libera el lugar y conserva lo abonado; reactivar vuelve a revisar el cupo',async()=>{
  const {save,mark,pay,cash,day}=await setup({slots:[5,1,5]}),order=await save({},cash(20000));
  const gone=await mark(order,'cancelado');assert.equal(gone.balanceCents,0);assert.equal(gone.paidCents,20000);
  const view=await day();assert.equal(view.slots[1].used,0);assert.deepEqual(view.cancelled.map(entry=>entry.order),[order.order]);assert.equal(view.pendingCents,0);
  await assert.rejects(pay(order,100),refused('cancelled',409));
  await save({},cash(100));await assert.rejects(mark(order,'armar'),full('horario_lleno',1,1));
  assert.equal((await mark(order,'armar',{force:true})).status,'apartado');
});

test('un horario lleno avisa con números y solo se acepta confirmando',async()=>{
  const {save,cash,day}=await setup({slots:[5,2,5]});await save({items:[{name:'Ramo Mediano',quantity:2}]},cash(100));
  await assert.rejects(save({},cash(100)),full('horario_lleno',2,2));await assert.rejects(save({}),full('horario_lleno',2,2),'también sin anticipo: se está prometiendo');
  assert.equal((await day()).slots[1].orders.length,1,'no se guardó nada');
  await save({},cash(100),{force:true});assert.equal((await day()).slots[1].used,3);
});
test('el primer abono de un pedido sin anticipo revisa si todavía hay lugar',async()=>{
  const {save,pay,cash}=await setup({slots:[5,1,5]}),waiting=await save({});await save({},cash(100));
  await assert.rejects(pay(waiting,5000),full('horario_lleno',1,1));assert.equal((await pay(waiting,5000,{force:true})).status,'apartado');
});
test('mover de horario o de día libera el lugar anterior, y no choca consigo mismo',async()=>{
  const {save,edit,cash,day}=await setup({slots:[1,1,1]}),order=await save({},cash(100));
  await edit(order,{name:'Lucía R.'});await edit(order,{time:'09-13'});
  const view=await day();assert.deepEqual(view.slots.map(slot=>slot.used),[1,0,0,0]);
  await save({},cash(100));await assert.rejects(edit(order,{time:'13-17'}),full('horario_lleno',1,1));
  await edit(order,{date:'2027-02-20'});assert.deepEqual((await day()).slots.map(slot=>slot.used),[0,1,0,0]);assert.equal((await day('2027-02-20')).slots[0].used,1);
});
test('el último lugar: la página y el taller al mismo tiempo no lo venden dos veces',async()=>{
  for(let round=0;round<4;round++){
    const {buy,save,cash,store,clip}=await setup({slots:[0,1,0]});
    const results=await Promise.allSettled(round%2?[buy(),save({},cash(100))]:[save({},cash(100)),buy()]);
    assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
    const kept=(await store.list()).filter(order=>['pagado','apartado'].includes(order.status));assert.equal(kept.length,1);assert.equal(clip.payments().length,kept[0].status==='pagado'?1:0);
  }
});

test('reintentar un guardado no duplica, aunque se haya perdido la respuesta o se corrija algo antes',async()=>{
  const {workshop,item,request,store,docs,state}=await setup(),id=request(),send=extra=>workshop.save(me,{request:id,item:item(extra),payment:{cents:10000,method:'efectivo'}});
  const first=await send();state.now+=86400000;const again=await send({name:'Lucía Ramos Díaz'});
  assert.equal(again.order.order,first.order.order);assert.equal(again.repeated,true);assert.equal(again.order.name,'Lucía Ramos');assert.equal((await store.list()).length,1);
  const both=request();await Promise.all([1,2,3].map(()=>workshop.save(me,{request:both,item:item(),payment:null})));assert.equal((await store.list()).length,2);
  assert.equal((await docs.expired('guardados',state.now+3*86400000)).length,2,'el recuerdo del envío se borra solo');
});
test('si la hoja falla al guardar, el reintento conserva el número apartado y queda un solo pedido',async()=>{
  const {workshop,item,request,sheets,store}=await setup(),append=sheets.append,id=request(),send=()=>workshop.save(me,{request:id,item:item(),payment:null});
  sheets.append=async()=>{throw Error('sin red');};await assert.rejects(send());
  sheets.append=async(...args)=>{await append(...args);throw Error('se escribió, pero la respuesta no llegó');};await assert.rejects(send());
  sheets.append=append;const saved=await send();assert.equal(saved.repeated,true);assert.equal((await store.list()).length,1);
});
test('reintentar un abono no lo cobra dos veces; dos abonos iguales sí cuentan los dos',async()=>{
  const {save,workshop,request,cells,state,sheets}=await setup(),order=await save({}),id=request();
  const send=key=>workshop.pay(me,{request:key,order:order.order,cents:10000,method:'efectivo'});
  const write=sheets.writeRanges;sheets.writeRanges=async(...args)=>{await write(...args);throw Error('sin respuesta');};
  await assert.rejects(send(id));sheets.writeRanges=write;state.now+=60000;
  assert.equal((await send(id)).order.paidCents,10000);await send(id);assert.equal((await cells(order.order))['Abonado MXN'],100);
  const [one,two]=[request(),request()];await Promise.all([send(one),send(two)]);assert.equal((await cells(order.order))['Abonado MXN'],300);
});
test('dos personas que corrigen el mismo pedido a la vez conservan los dos cambios',async()=>{
  const {save,edit,cells}=await setup(),order=await save({});
  await Promise.all([edit(order,{address:'Calle 5'}),edit(order,{dedication:'Te quiero'}),edit(order,{time:'17-20'})]);
  const row=await cells(order.order);assert.deepEqual([row['Dirección'],row.Dedicatoria,row.Horario],['Calle 5','Te quiero','17:00–20:00']);
});

test('en un pedido de la página solo cambian fecha, horario y estado, y nunca debe',async()=>{
  const {buy,day,edit,mark,pay,cells}=await setup();const bought=await buy();let [order]=(await day()).slots[1].orders;
  assert.equal(order.order,bought.order);assert.deepEqual([order.page,order.origin,order.balanceCents,order.paidCents,order.email],[true,'Página',0,59900,'ana@example.com']);
  for(const changes of [{totalCents:100},{name:'Otra'},{items:[{name:'X uno',quantity:1}]},{time:'09-13',address:'Otra'}])await assert.rejects(edit(order,changes),refused('page',409),JSON.stringify(changes));
  await assert.rejects(pay(order,100),refused('page',409));
  order=await edit(order,{time:'09-13',date:'2027-02-13'});assert.equal(order.time,'09-13');assert.equal((await mark(order,'listo')).status,'listo');assert.equal((await mark(order,'armar')).status,'pagado');
  const row=await cells(order.order);assert.equal(row.Notas.startsWith('Tocar el timbre'),true);assert.equal(row['Abonado MXN'],'');
});
test('un pago en verificación ocupa lugar pero no se arma ni se toca; los intentos sin pagar no aparecen',async()=>{
  const {orders,day,edit,mark,buy,state}=await setup(),created=await orders.create({items:[{id:'1',quantity:1}],zone:'Cuauhtémoc',expectedTotalCents:59900,name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María',street:'Calle 12',neighborhood:'Centro',postalCode:'06000',date:DAY,time:'13-17',dedication:'',notes:''});
  assert.equal((await day()).slots[1].orders.length,0);
  await orders.pay({order:created.order,key:created.key,token:'tok_3ds'});await buy({time:'09-13'});state.now+=10000;
  const view=await day();assert.deepEqual([view.slots[1].used,view.slots[1].toMake,view.slots[1].toDeliver,view.slots[1].orders[0].stage],[1,0,0,'verificando']);
  await assert.rejects(edit(created,{time:'09-13'}),refused('checking',409));await assert.rejects(mark(created,'cancelado'),refused('checking',409));
});
test('lo que el propietario escribe a mano en la hoja sigue a la vista y manda',async()=>{
  const {save,day,write,pay,cash}=await setup(),order=await save({},cash(10000)),find=async()=>(await day()).slots.flatMap(slot=>slot.orders).find(entry=>entry.order===order.order);
  await write(order.order,'O','14/02/2027');await write(order.order,'P','de 9 a 12');await write(order.order,'C','falta el moño');await write(order.order,'W','$300');
  const found=await find();assert.deepEqual([found.stage,found.label,found.time,found.balanceCents],['armar','Falta el moño','09-13',49900]);
  const paid=await pay(order,49900);assert.equal(paid.status,'falta el moño');assert.equal(paid.balanceCents,0);assert.equal(paid.paidCents,79900);
  await write(order.order,'O','el domingo');const view=await day();assert.deepEqual(view.loose.map(entry=>entry.order),[order.order],'una fecha que no se entiende no esconde el pedido');
});

test('a domicilio sin dirección, teléfono o zona se marca; si recoge, no falta nada ni hay envío',async()=>{
  const {save,edit}=await setup();
  assert.deepEqual((await save({})).missing,['dirección','teléfono','zona']);
  const order=await save({pickup:true,zone:'Coyoacán',address:''});assert.deepEqual([order.missing,order.zone,order.shippingCents,order.pickup],[[],'Recoge en tienda',0,true]);
  const sent=await edit(order,{pickup:false,zone:'Coyoacán',totalCents:99900});assert.deepEqual([sent.pickup,sent.zone,sent.shippingCents,sent.missing],[false,'Coyoacán',20000,['dirección','teléfono']]);
  const far=await save({zone:'Cuautitlán Izcalli',shippingCents:45000,totalCents:124900,address:'Av. 1',phone:'5512345678'});assert.deepEqual([far.zone,far.shippingCents,far.missing],['Cuautitlán Izcalli',45000,[]]);
});
test('lo que se escribe se valida campo por campo y con una explicación',async()=>{
  const {save,workshop,item,request}=await setup();
  const cases={items:[[],[{name:'',quantity:1}],[{name:'Ramo',quantity:0}],[{name:'Ramo',quantity:1.5}],[{name:'Ramo',quantity:100}],'Ramo',[{name:'Ramo',quantity:1,id:'1'}]],totalCents:[0,-1,1.5,'799',null,100000001],date:['2027-02-07','2028-03-01','14/02/2027','',null],time:['14:00','',null],name:['','A',7],pickup:['si',null],phone:['123','abc'],zone:['x'.repeat(61)],shippingCents:[-1,1.5],address:['x'.repeat(301)],dedication:['x'.repeat(501)],stems:['rosas','24 rosa roja; follaje'],origin:['Instagram','Página']};
  for(const [field,values] of Object.entries(cases))for(const value of values)await assert.rejects(save({[field]:value}),error=>error.status===400&&error.code===field&&error.message.length>10,field+': '+JSON.stringify(value));
  for(const field of ['items','totalCents','date','time','name','pickup']){const partial=item();delete partial[field];await assert.rejects(workshop.save(me,{request:request(),item:partial,payment:null}),refused(field),field);}
  await assert.rejects(save({zone:'Coyoacán',totalCents:10000}),refused('totalCents'),'el total no puede ser menor que el envío');
  await assert.rejects(save({otra:1}),error=>error.status===400);for(const id of ['','corto',null,'x'.repeat(65),'../'.repeat(8)])await assert.rejects(workshop.save(me,{request:id,item:item(),payment:null}),error=>error.status===400);
  assert.equal((await save({date:'2027-06-30'})).date,'2027-06-30','puede anotar más allá de los 90 días de la página');
});
test('corregir un pedido de un día que ya pasó no obliga a cambiarle la fecha',async()=>{
  const {save,edit,state,cash}=await setup(),order=await save({date:'2027-02-08'},cash(100));state.now+=3*86400000;
  assert.equal((await edit(order,{notes:'Le encantó'})).notes,'Le encantó');assert.equal((await edit(order,{date:'2027-02-08',notes:'x'})).date,'2027-02-08');await assert.rejects(edit(order,{date:'2027-02-09'}),refused('date'));
});

test('el total sugerido usa la hoja, la temporada del día de entrega y el envío',async()=>{
  const {workshop}=await setup({seasons:[['San Valentín','08/02/2027','16/02/2027',1.9],['Primavera','21/03/2027','21/03/2027','']]}),ask=extra=>workshop.total(me,{items:[{name:'ramo mediano',quantity:2}],date:'2027-02-20',pickup:false,zone:'Coyoacán',...extra});
  assert.deepEqual(await ask(),{totalCents:139800,productsCents:119800,shippingCents:20000,unpriced:[],season:null});
  const season=await ask({date:DAY});assert.equal(season.totalCents,247600);assert.equal(season.season.name,'San Valentín');
  assert.equal((await ask({pickup:true})).totalCents,119800);assert.equal((await ask({zone:'Toluca',shippingCents:50000})).totalCents,169800);
  const custom=await ask({items:[{name:'Ramo Mediano',quantity:1},{name:'Ramo de 50 rosas',quantity:1}]});assert.deepEqual([custom.totalCents,custom.unpriced],[null,['Ramo de 50 rosas']]);
  const blank=await ask({date:'2027-03-21'});assert.deepEqual([blank.totalCents,blank.season.priced],[null,false]);
  assert.equal((await ask({items:[]})).totalCents,null);
});
test('el día resume cupo, trabajo y saldos, y trae lo que el formulario necesita',async()=>{
  const {save,cash,day,workshop}=await setup();await save({items:[{name:'Ramo Mediano',quantity:4}],time:'flexible'},cash(100));
  const view=await day();assert.equal(view.label,'domingo 14 de febrero de 2027');assert.equal(view.today,'2027-02-08');
  assert.deepEqual(view.slots.map(slot=>[slot.time,slot.used,slot.limit,slot.toMake]),[['09-13',0,25,0],['13-17',0,25,0],['17-20',0,15,0],['flexible',4,null,4]]);
  assert.deepEqual(view.usage,{orders:1,max:null,total:4,limit:65});assert.ok(view.products.includes('Ramo Mediano'));assert.deepEqual(view.zones[6],{name:'Coyoacán',feeCents:20000});assert.deepEqual(view.trouble,[]);
  assert.equal((await workshop.day(me,{})).date,'2027-02-08');await assert.rejects(day('ayer'),refused('date'));
});
test('faltan columnas: se ve el día, se dice cuáles faltan y no se guarda a medias',async()=>{
  const {sheets,save,day,store,buy}=await setup();await buy();await sheets.writeRange('Pedidos','V1',[['','','Abonos','Tallos']]);
  const view=await day();assert.match(view.trouble.join(),/Origen.*Abonado MXN/);assert.equal(view.slots[1].orders.length,1);
  await assert.rejects(save({}),refused('sheet',409));assert.equal((await store.list()).length,1);
});
test('un cupo mal escrito se muestra al propietario y siguen las reglas anteriores',async()=>{
  const {sheets,day,state}=await setup();await day();await sheets.writeRange('Entregas','F2',[['veinte']]);state.now+=61000;
  const view=await day();assert.match(view.trouble.join(),/fila 2/);assert.equal(view.slots[1].limit,25);
});
test('si nunca se pudo leer el cupo, el pedido se puede anotar confirmando',async()=>{
  const {sheets,save,day,cash}=await setup();await sheets.writeRange('Entregas','F2',[['veinte']]);
  await assert.rejects(save({},cash(100)),full('sin_reglas',null,null));assert.equal((await save({},cash(100),{force:true})).status,'apartado');
  const view=await day();assert.deepEqual([view.slots[1].used,view.slots[1].limit],[1,null]);
});
test('el taller relee la lista como mucho cada 10 segundos, y de inmediato después de guardar',async()=>{
  const {sheets,day,save,state}=await setup(),read=sheets.readRows;let count=0;sheets.readRows=async tab=>{if(tab==='Pedidos')count++;return read(tab);};
  await day();await day();await day();assert.equal(count,1);state.now+=10000;await day();assert.equal(count,2);
  // Una lectura que empezó antes de guardar no puede quedar como la reciente.
  state.now+=10000;const early=day();await save({time:'17-20'});await early;assert.equal((await day()).slots[2].orders.length,1);
  await save({});const before=count;assert.equal((await day()).slots[1].orders.length,1);assert.equal(count,before+1);
});
test('un pedido pagado en la página que el propietario cancela o entrega no vuelve a «pagado» si Clip avisa otra vez',async()=>{
  for(const status of ['cancelado','entregado']){
    const {orders,buy,mark,clip,store}=await setup(),bought=await buy();await mark({order:bought.order},status);
    await orders.notify({order:bought.order,proof:noticeProof(bought.order,'secreto-de-prueba-con-mas-de-32-caracteres'),paymentId:clip.payments()[0].id});
    assert.equal((await store.find(bought.order)).status,status);
  }
});
