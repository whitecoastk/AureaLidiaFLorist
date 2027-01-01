import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicStatus,publicOrder,itemsOf,longDate} from '../src/order-view.mjs';

const row=(extra={})=>({id:'AL-261116-ABCD',status:'pagado',products:'2 × Ramo Mediano; 1 × Centro de Mesa Elegante',subtotalCents:119800,ivaCents:19168,shippingCents:20000,totalCents:158968,
  name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María Pérez Gómez',zone:'Coyoacán',address:'Av. Universidad 1200, Del Valle, C.P. 03100',deliveryDate:'2026-11-20',time:'13:00–17:00',
  dedication:'Feliz día',notes:'Tocar el timbre | [sistema] Algo interno',paymentId:'pago-1',receipt:'R1',...extra});

test('los estados del sistema y los que escribe el propietario se traducen a un estado conocido',()=>{
  const cases={pendiente:'pendiente',verificando:'verificando',pagado:'pagado',vencido:'vencido',cancelado:'cancelado',
    'Entregado':'entregado','ENTREGADA':'entregado','entregado a la vecina':'entregado','En camino':'en_camino','en ruta':'en_camino','Enviado':'en_camino',
    'En preparación':'preparando','preparando':'preparando','Listo':'listo','lista para entregar':'listo','Cancelado por el cliente':'cancelado','reembolsado':'reembolsado','Devuelto':'reembolsado'};
  for(const [typed,code] of Object.entries(cases))assert.equal(publicStatus(typed),code,typed);
});
test('una nota escrita en la columna Estado nunca llega al cliente ni se confunde con una entrega',()=>{
  for(const typed of ['no entregado','no contesta, volver a llamar','pendiente de entrega','???','',null,undefined])assert.equal(publicStatus(typed),'en_proceso',String(typed));
  const view=publicOrder(row({status:'cliente molesto, llamar'}));
  assert.equal(view.status,'en_proceso');assert.ok(!JSON.stringify(view).includes('molesto'));
});
test('la vista del cliente solo lleva lo necesario: sin teléfono, correo, dirección, dedicatoria ni notas',()=>{
  const view=publicOrder(row());
  assert.deepEqual(Object.keys(view).sort(),['delivery','items','ivaCents','label','order','recipient','shippingCents','status','subtotalCents','text','time','totalCents']);
  assert.deepEqual(view.items,[{quantity:2,name:'Ramo Mediano'},{quantity:1,name:'Centro de Mesa Elegante'}]);
  assert.equal(view.delivery,'viernes 20 de noviembre de 2026');assert.equal(view.recipient,'María');assert.equal(view.label,'Pago confirmado');
  const text=JSON.stringify(view);
  for(const secret of ['5512345678','ana@example.com','Universidad','Feliz día','timbre','sistema','pago-1','Pérez'])assert.ok(!text.includes(secret),secret);
});
test('cada estado tiene título y explicación; un pedido cancelado no afirma que no hubo cobro si ya se había pagado',()=>{
  for(const status of ['pendiente','verificando','pagado','preparando','listo','en camino','entregado','cancelado','reembolsado','vencido','otra cosa']){
    const {label,text}=publicOrder(row({status}));assert.ok(label&&text,status);
  }
  assert.doesNotMatch(publicOrder(row({status:'cancelado'})).text,/ningún cobro/);
  assert.match(publicOrder(row({status:'cancelado',paymentId:'',receipt:''})).text,/ningún cobro/);
});
test('productos y fecha toleran ediciones a mano en la hoja',()=>{
  assert.deepEqual(itemsOf('1 × Ramo; rosas y lilas; 2 × Otro'),[{quantity:1,name:'Ramo; rosas y lilas'},{quantity:2,name:'Otro'}]);
  assert.deepEqual(itemsOf('Ramo especial acordado'),[{quantity:null,name:'Ramo especial acordado'}]);assert.deepEqual(itemsOf(''),[]);
  assert.equal(longDate('20/11/2026'),'viernes 20 de noviembre de 2026');assert.equal(longDate('por acordar'),'por acordar');assert.equal(longDate(''),'Por confirmar');
});

test('un pedido apartado o sin anticipo se explica sin decir cuánto falta por pagar',()=>{
  for(const [status,key,label] of [['apartado','apartado','Apartado'],['Apartada','apartado','Apartado'],['sin anticipo','sin_anticipo','Por apartar']]){
    const view=publicOrder({...row(),status,paidCents:10000,payments:'2027-02-01 14:05:33 · $100 · efectivo · Propietario',origin:'WhatsApp'});
    assert.equal(view.status,key);assert.equal(view.label,label);assert.doesNotMatch(JSON.stringify(view),/efectivo|Propietario|10000|WhatsApp/);
  }
});
