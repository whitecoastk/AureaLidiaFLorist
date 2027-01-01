import {test} from 'node:test';
import assert from 'node:assert/strict';
import {METHODS,entry,addEntry,parsePayments,moneyStatus,isPage,paidOf,balanceOf,stage} from '../src/payments.mjs';

const at=Date.UTC(2027,1,1,20,5,33);
test('un abono se escribe legible y se vuelve a leer',()=>{
  const text=entry({at,cents:30050,method:'transferencia',by:'Propietario'});
  assert.equal(text,'2027-02-01 14:05:33 · $300.50 · transferencia · Propietario');
  assert.deepEqual(parsePayments(addEntry('',text)),[{when:'2027-02-01 14:05:33',cents:30050,method:'transferencia',by:'Propietario'}]);
  const two=addEntry(text,entry({at:at+1000,cents:120000,method:'efectivo',by:'Propietario'}));
  assert.equal(two.split('; ').length,2);assert.deepEqual(parsePayments(two).map(payment=>payment.cents),[30050,120000]);
  assert.deepEqual(METHODS,['efectivo','transferencia','tarjeta']);
});
test('lo que el propietario anotó a mano en Abonos se conserva y se muestra tal cual',()=>{
  const cell=addEntry('200 en efectivo el martes',entry({at,cents:10000,method:'efectivo',by:'Propietario'}));
  assert.match(cell,/^200 en efectivo el martes; 2027-02-01/);
  assert.deepEqual(parsePayments(cell)[0],{text:'200 en efectivo el martes'});
});
test('el estado sale del dinero: sin anticipo, apartado o pagado',()=>{
  assert.deepEqual([[69500,0],[69500,1],[69500,69499],[69500,69500],[69500,70000]].map(pair=>moneyStatus(...pair)),['sin anticipo','apartado','apartado','pagado','pagado']);
});
test('un pedido pagado en la página nunca tiene saldo; el anotado debe lo que falta, y nunca menos de cero',()=>{
  const order=extra=>({origin:'WhatsApp',status:'apartado',totalCents:69500,paidCents:20000,...extra});
  assert.equal(balanceOf(order()),49500);assert.equal(balanceOf(order({paidCents:90000})),0);
  for(const origin of ['','Página','pagina'])assert.deepEqual([isPage({origin,email:'ana@example.com'}),balanceOf(order({origin,email:'ana@example.com',status:'pagado',paidCents:0})),paidOf(order({origin,email:'ana@example.com',status:'listo',paidCents:0}))],[true,0,69500],origin);
  assert.equal(paidOf(order({origin:'Página',status:'verificando'})),0);assert.equal(isPage({origin:'Mostrador'}),false);assert.equal(isPage({origin:'',email:''}),false,'un pedido anotado al que le borraron el origen sigue debiendo');
  assert.equal(balanceOf(order({status:'cancelado'})),0);
});
test('stage agrupa los estados; uno desconocido cuenta como por armar y nunca desaparece',()=>{
  for(const [status,expected] of [['apartado','armar'],['Pagado','armar'],['preparando','armar'],['no entregado','armar'],['le falta el moño','armar'],['','armar'],['listo','listo'],['en camino','en_camino'],['entregado','entregado'],['sin anticipo','sin_anticipo'],['verificando','verificando'],['cancelado','cancelado'],['reembolsado','cancelado'],['rechazado','cancelado'],['pendiente','sin_anticipo']])assert.equal(stage({status,origin:'WhatsApp'}),expected,status);
  for(const status of ['pendiente','vencido','cancelado'])assert.equal(stage({status,origin:'Página',paymentId:''}),null,'un intento que nunca se pagó no es un pedido');
  assert.equal(stage({status:'cancelado',origin:'',paymentId:'pago-1'}),'cancelado');
});
