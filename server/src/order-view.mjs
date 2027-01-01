// Cómo ve el cliente su pedido. La columna Estado también la edita el propietario a mano, así que su texto
// nunca se muestra tal cual: se traduce a un estado conocido o, si no se reconoce, a «en proceso».
import {zoneKey} from './shipping.mjs';
import {parseDay} from './days.mjs';

const SYSTEM=['pendiente','verificando','pagado','vencido'];
// «sin anticipo» y «apartado» los escribe el taller.
// Se compara el inicio del texto: «entregado a la vecina» cuenta, «no entregado» no.
const TYPED=[[/^sin anticipo\b/,'sin_anticipo'],[/^apartad[oa]\b/,'apartado'],[/^entregad[oa]\b/,'entregado'],[/^(?:en camino|en ruta|en reparto|enviad[oa])\b/,'en_camino'],[/^list[oa]\b/,'listo'],[/^(?:preparando|en preparacion)\b/,'preparando'],[/^cancelad[oa]\b/,'cancelado'],[/^(?:reembolsad[oa]|reembolso|devuelt[oa])\b/,'reembolsado']];
export function publicStatus(value){
  const text=zoneKey(value);
  return SYSTEM.includes(text)?text:TYPED.find(([pattern])=>pattern.test(text))?.[1]||'en_proceso';
}

const STATUS={
  pendiente:['Pendiente de pago','Todavía no recibimos el pago de este pedido.'],
  verificando:['Estamos verificando tu pago','No intentes pagar de nuevo. En cuanto Clip confirme el resultado, lo verás aquí.'],
  sin_anticipo:['Por apartar','Anotamos tu pedido. Queda apartado cuando recibamos tu anticipo.'],
  apartado:['Apartado','Recibimos tu anticipo y tu pedido está apartado.'],
  pagado:['Pago confirmado','Recibimos tu pago. Te contactaremos para coordinar la entrega.'],
  preparando:['En preparación','Estamos preparando tus flores.'],
  listo:['Listo para entregar','Tus flores están listas para salir a entrega.'],
  en_camino:['En camino','Tus flores van en camino.'],
  entregado:['Entregado','Tu pedido fue entregado. Gracias por elegirnos.'],
  reembolsado:['Reembolsado','Registramos el reembolso de este pedido. Si tienes dudas, escríbenos.'],
  vencido:['Pedido vencido','Pasó más de una hora sin completar el pago y no se hizo ningún cobro.'],
  en_proceso:['En proceso','Tu pedido está en proceso. Si quieres saber más, escríbenos.'],
};
function describe(order){
  const status=publicStatus(order.status);
  const [label,text]=STATUS[status]||['Pedido cancelado',order.paymentId?'Este pedido está cancelado. Si tienes dudas sobre tu pago, escríbenos.':'Este pedido está cancelado y no se hizo ningún cobro.'];
  return {status,label,text};
}

export const line=value=>String(value??'').replace(/\s+/g,' ').trim();
// «2 × Ramo Mediano; 1 × Otro»: se separa solo donde empieza otra cantidad.
export const itemsOf=products=>line(products).split(/;\s*(?=\d+\s*×\s)/).filter(Boolean).map(part=>{
  const match=part.match(/^(\d+)\s*×\s*(.+)$/);
  return match?{quantity:Number(match[1]),name:match[2]}:{quantity:null,name:part};
});
export function longDate(value){
  const day=parseDay(value);
  if(!day)return line(value).slice(0,60)||'Por confirmar';
  return new Intl.DateTimeFormat('es-MX',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(day+'T12:00:00Z')).replace(',','');
}

// Solo lo que el comprador necesita para reconocer su pedido. Quien tenga el enlace puede verlo,
// así que no lleva teléfono, correo, dirección, dedicatoria ni notas, y de quien recibe solo el nombre de pila.
export function publicOrder(order){
  return {order:order.id,...describe(order),items:itemsOf(order.products),
    subtotalCents:order.subtotalCents,ivaCents:order.ivaCents,shippingCents:order.shippingCents,totalCents:order.totalCents,
    delivery:longDate(order.deliveryDate),time:line(order.time),recipient:line(order.recipient).split(' ')[0]};
}
