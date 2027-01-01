// Pedidos en la pestaña de la hoja. Cada operación relee la pestaña y localiza el pedido por su número:
// el propietario puede ordenar o borrar filas, así que nunca se confía en un número de fila guardado.
import {HttpError} from './http.mjs';
import {PEDIDOS_HEADERS} from './defaults.mjs';
import {columnLetter} from './sheet-setup.mjs';

// Hora de Ciudad de México (UTC−6 todo el año desde 2022), legible en la hoja y recuperable por el servidor.
const OFFSET=6*3600000;
export const stamp=ms=>new Date(ms-OFFSET).toISOString().slice(0,19).replace('T',' ');
export function parseStamp(text){
  const match=typeof text==='string'&&text.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if(!match)return null;
  const [,y,m,d,h,min,s]=match.map(Number);
  return Date.UTC(y,m-1,d,h,min,s)+OFFSET;
}

const COLUMN=Object.fromEntries(['id','createdAt','status','products','subtotal','iva','shipping','total','name','phone','email','recipient','zone','address','deliveryDate','time','dedication','notes','paymentId','receipt','updatedAt'].map((key,index)=>[key,index]));
const PATCHABLE=['status','notes','paymentId','receipt','updatedAt'];
const pesos=cents=>cents/100;
const cents=value=>value===''||value===null||value===undefined||!Number.isFinite(Number(value))?0:Math.round(Number(value)*100);
const text=value=>value===null||value===undefined?'':String(value);

// IVA vacío: el precio ya lo incluye y no se desglosa.
function toRow(order){
  return [order.id,stamp(order.createdAt),order.status,order.products,pesos(order.subtotalCents),order.ivaCents?pesos(order.ivaCents):'',pesos(order.shippingCents),pesos(order.totalCents),
    order.name,order.phone,order.email,order.recipient,order.zone,order.address,order.deliveryDate,order.time,order.dedication,order.notes,order.paymentId||'',order.receipt||'',stamp(order.updatedAt??order.createdAt)];
}
function fromRow(values,row){
  const get=key=>values[COLUMN[key]];
  return {id:text(get('id')),createdAt:parseStamp(get('createdAt')),status:text(get('status')).trim().toLowerCase(),products:text(get('products')),
    subtotalCents:cents(get('subtotal')),ivaCents:cents(get('iva')),shippingCents:cents(get('shipping')),totalCents:cents(get('total')),
    name:text(get('name')),phone:text(get('phone')),email:text(get('email')),recipient:text(get('recipient')),zone:text(get('zone')),address:text(get('address')),
    deliveryDate:text(get('deliveryDate')),time:text(get('time')),dedication:text(get('dedication')),notes:text(get('notes')),paymentId:text(get('paymentId')),receipt:text(get('receipt')),
    updatedAt:parseStamp(get('updatedAt')),row};
}

export function createOrdersStore({sheets,tab}){
  async function read(){
    const [header=[],...rest]=await sheets.readRows(tab);
    // Si alguien movió o renombró columnas, escribir sería peligroso: se detiene.
    if(!PEDIDOS_HEADERS.every((label,index)=>text(header[index]).trim()===label))throw Error('Los encabezados de la pestaña de pedidos cambiaron.');
    return rest.map((values,index)=>fromRow(values,index+2)).filter(order=>/^AL-\d{6}-[A-Z0-9]{4}$/.test(order.id));
  }
  const find=async id=>(await read()).find(order=>order.id===id)||null;

  async function create(order){
    if(await find(order.id))throw Error('El pedido '+order.id+' ya existe.');
    await sheets.append(tab,toRow(order));
  }

  async function patch(id,changes){
    if(!Object.keys(changes).every(key=>PATCHABLE.includes(key)))throw Error('Campo no admitido al actualizar un pedido.');
    const current=await find(id);
    if(!current)throw new HttpError(404,'No encontramos ese pedido.');
    const next={...current,...changes};
    if('status' in changes)await sheets.writeRange(tab,columnLetter(COLUMN.status)+current.row,[[next.status]]);
    await sheets.writeRange(tab,columnLetter(COLUMN.notes)+current.row,[[next.notes,next.paymentId,next.receipt,stamp(next.updatedAt??current.updatedAt??current.createdAt)]]);
    return next;
  }

  return {create,find,patch,list:read};
}
