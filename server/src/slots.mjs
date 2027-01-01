// Cupo de ramos por horario: cuántos hay apartados y cuáles caben. Funciones puras; los límites llegan de la pestaña Entregas.
import {zoneKey} from './shipping.mjs';
import {parseDay} from './days.mjs';
import {itemsOf} from './order-view.mjs';

export const SLOTS=['09-13','13-17','17-20'];
// Columna «Ramos 9–13», con cualquier guion o con «a». -1 si falta: ese horario no tiene límite.
export const slotColumn=(labels,slot)=>labels.findIndex(label=>{
  const match=label.match(/^ramos (\d{1,2})\s*(?:[-‐-―]|a)\s*(\d{1,2})$/);
  return match&&match[1].padStart(2,'0')+'-'+match[2]===slot;
});
// Un pedido sin pagar ni abonar no aparta lugar. Cualquier otro estado, incluso uno que escriba el propietario, sí cuenta.
const FREES=/^(?:pendiente(?: de pago)?$|vencid|cancelad|rechazad|reembols|sin anticipo)/;
export const holds=status=>!FREES.test(zoneKey(status));
// El propietario puede escribir el horario a mano («de 1 a 5»). Lo que no se entiende es flexible: sigue contando en el día.
export function slotOf(value){
  const text=zoneKey(value),match=!text.includes('flexible')&&text.match(/(\d{1,2})(?::\d{2})?\s*(p\.?\s?m)?/);
  if(!match)return 'flexible';
  const hour=Number(match[1])+(Number(match[1])<9||match[2]&&Number(match[1])<12?12:0);
  return hour<13?'09-13':hour<17?'13-17':hour<21?'17-20':'flexible';
}
// Floreros, orquídeas y centros de mesa cuentan como un ramo cada uno.
export const bouquets=products=>itemsOf(products).reduce((total,{quantity})=>total+(quantity||1),0);

const EMPTY={orders:0,total:0,flexible:0,...Object.fromEntries(SLOTS.map(slot=>[slot,0]))};
// Lo apartado por día: pedidos, ramos en total y ramos por horario.
export function occupancy(orders,{except=''}={}){
  const days=new Map();
  for(const order of orders){
    const day=order.id!==except&&holds(order.status)?parseDay(order.deliveryDate):null;
    if(!day)continue;
    const taken=days.get(day)||{...EMPTY},count=bouquets(order.products);
    taken.orders++;taken.total+=count;taken[slotOf(order.time)]+=count;
    days.set(day,taken);
  }
  return {on:day=>days.get(day)||EMPTY};
}

// Total de ramos del día: la suma de los tres horarios. Con uno sin límite, el día tampoco lo tiene.
// started: horarios de hoy que ya empezaron; lo que les sobró ya no se puede prestar a los flexibles.
export function capacity(limits,taken,started=[]){
  const each=Object.fromEntries(SLOTS.map(slot=>[slot,started.includes(slot)?taken[slot]:limits[slot]]));
  const values=Object.values(each);
  return {...each,total:values.includes(null)?null:values.reduce((sum,value)=>sum+value,0)};
}
// null si cabe; si no, qué se llenó.
export function overflow({time,bouquets:count},taken,limit){
  if(time!=='flexible'&&limit[time]!==null&&taken[time]+count>limit[time])return {reason:'horario_lleno',used:taken[time],limit:limit[time]};
  if(limit.total!==null&&taken.total+count>limit.total)return {reason:'lleno',used:taken.total,limit:limit.total};
  return null;
}
