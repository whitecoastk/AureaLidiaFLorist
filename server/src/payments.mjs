// Dinero y etapa de un pedido: abonos, saldo y en qué parte del trabajo va. El saldo nunca se guarda: sale de Total y Abonado.
import {stamp} from './orders-store.mjs';
import {zoneKey} from './shipping.mjs';
import {publicStatus} from './order-view.mjs';
import {holds} from './slots.mjs';

export const METHODS=['efectivo','transferencia','tarjeta'];

// Cada abono es un renglón legible en la celda: «2027-02-01 14:05:33 · $300 · efectivo · Propietario».
const amount=cents=>'$'+(cents%100?(cents/100).toFixed(2):cents/100);
export const entry=({at,cents,method,by})=>[stamp(at),amount(cents),method,String(by).replace(/[;·]/g,' ')].join(' · ');
export const addEntry=(cell,text)=>cell.trim()?cell.trim().replace(/;$/,'')+'; '+text:text;
export const parsePayments=cell=>cell.split(/;\s*/).map(part=>part.trim()).filter(Boolean).map(text=>{
  const match=text.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) · \$(\d+(?:\.\d{2})?) · ([^·]+) · ([^·]+)$/);
  return match?{when:match[1],cents:Math.round(Number(match[2])*100),method:match[3].trim(),by:match[4].trim()}:{text};
});

export const moneyStatus=(totalCents,paidCents)=>paidCents<=0?'sin anticipo':paidCents<totalCents?'apartado':'pagado';
// Comprado en la página. Los pedidos anteriores a la columna Origen la tienen vacía, pero llevan correo o pago de Clip.
export const isPage=({origin,email,paymentId})=>zoneKey(origin).startsWith('pagina')||!origin.trim()&&Boolean(email||paymentId);

// Etapa del trabajo, o null si no es un pedido (un intento de compra sin pagar). Lo que no se reconoce queda por armar.
export function stage(order){
  const status=publicStatus(order.status),page=isPage(order);
  if(['sin_anticipo','verificando','listo','en_camino','entregado'].includes(status))return status;
  if(holds(order.status))return 'armar';
  if(['pendiente','vencido'].some(word=>zoneKey(order.status).startsWith(word)))return page?null:'sin_anticipo';
  return page&&!order.paymentId?null:'cancelado';
}
export const paidOf=order=>isPage(order)?([null,'verificando'].includes(stage(order))?0:order.totalCents):order.paidCents;
export const balanceOf=order=>isPage(order)||stage(order)==='cancelado'?0:Math.max(0,order.totalCents-order.paidCents);
