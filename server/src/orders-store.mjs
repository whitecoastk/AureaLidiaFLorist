// Pedidos en la pestaña de la hoja. Cada operación relee la pestaña y localiza el pedido por su número:
// el propietario puede ordenar o borrar filas, así que nunca se confía en un número de fila guardado.
import crypto from 'node:crypto';
import {HttpError} from './http.mjs';
import {PEDIDOS_HEADERS,PEDIDOS_EXTRA} from './defaults.mjs';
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

// Número de pedido: fecha y cuatro letras sin las que se confunden al dictarlas.
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newOrderId=(ms,random=crypto.randomInt)=>'AL-'+stamp(ms).slice(2,10).replaceAll('-','')+'-'+Array.from({length:4},()=>ALPHABET[random(ALPHABET.length)]).join('');

const COLUMN=Object.fromEntries(['id','createdAt','status','products','subtotal','iva','shipping','total','name','phone','email','recipient','zone','address','deliveryDate','time','dedication','notes','paymentId','receipt','updatedAt'].map((key,index)=>[key,index]));
const PATCHABLE=['status','notes','paymentId','receipt','updatedAt'];
const EXTRA=Object.fromEntries(['origin','paid','payments','stems'].map((key,index)=>[key,PEDIDOS_EXTRA[index]]));
// Lo que el taller puede corregir: campo del pedido → columna. Nada que identifique el pago en línea ni al cliente de la página.
const EDITABLE={status:'status',products:'products',subtotalCents:'subtotal',shippingCents:'shipping',totalCents:'total',name:'name',phone:'phone',recipient:'recipient',zone:'zone',address:'address',deliveryDate:'deliveryDate',time:'time',dedication:'dedication',notes:'notes',updatedAt:'updatedAt',paidCents:'paid',payments:'payments',stems:'stems'};
const pesos=cents=>cents/100;
// El propietario puede escribir «$1,200» a mano.
const cents=value=>{const number=typeof value==='string'?Number(value.replace(/[$,\s]/g,'')):Number(value??0);return Number.isFinite(number)?Math.round(number*100):0;};
const text=value=>value===null||value===undefined?'':String(value);

// IVA vacío: el precio ya lo incluye y no se desglosa. extra: posición de cada columna nueva; null deja intacta la celda.
function toRow(order,extra){
  const row=[order.id,stamp(order.createdAt),order.status,order.products,pesos(order.subtotalCents),order.ivaCents?pesos(order.ivaCents):'',pesos(order.shippingCents),pesos(order.totalCents),
    order.name,order.phone,order.email,order.recipient,order.zone,order.address,order.deliveryDate,order.time,order.dedication,order.notes,order.paymentId||'',order.receipt||'',stamp(order.updatedAt??order.createdAt)];
  const values={origin:order.origin||'',paid:order.paidCents?pesos(order.paidCents):'',payments:order.payments||'',stems:order.stems||''};
  for(const [key,index] of Object.entries(extra)){while(row.length<=index)row.push(null);row[index]=values[key];}
  return row;
}
function fromRow(values,row,extra){
  const get=key=>values[COLUMN[key]??extra[key]];
  return {id:text(get('id')),createdAt:parseStamp(get('createdAt')),status:text(get('status')).trim().toLowerCase(),products:text(get('products')),
    subtotalCents:cents(get('subtotal')),ivaCents:cents(get('iva')),shippingCents:cents(get('shipping')),totalCents:cents(get('total')),
    name:text(get('name')),phone:text(get('phone')),email:text(get('email')),recipient:text(get('recipient')),zone:text(get('zone')),address:text(get('address')),
    deliveryDate:text(get('deliveryDate')),time:text(get('time')),dedication:text(get('dedication')),notes:text(get('notes')),paymentId:text(get('paymentId')),receipt:text(get('receipt')),
    updatedAt:parseStamp(get('updatedAt')),origin:text(get('origin')).trim(),paidCents:cents(get('paid')),payments:text(get('payments')),stems:text(get('stems')),row};
}

// reuseMs: durante ese tiempo los cambios seguidos comparten la misma lectura, porque Google limita las lecturas por minuto.
// Lo que este servidor escribe se anota también en la copia. Con un solo servidor, lo único que puede faltarle por un momento
// es lo que el propietario escriba a mano; pasado ese tiempo se vuelve a leer, siempre antes de escribir en una fila.
export function createOrdersStore({sheets,tab,reuseMs=0,now=Date.now}){
  let copy=null,latest=null;const flights=new Set();
  async function values(){
    const asked=now();
    if(copy&&asked-copy.at<reuseMs)return copy.rows;
    if(latest&&asked-latest.at<reuseMs)return latest.rows;
    const flight=latest={at:asked,written:[],trusted:true};flights.add(flight);
    flight.rows=sheets.readRows(tab).then(rows=>{
      // Lo que se escribió mientras esta lectura iba en camino.
      for(const change of flight.written)change(rows);
      if(flight.trusted&&(!copy||copy.at<=flight.at))copy={at:flight.at,rows};
      return rows;
    }).finally(()=>{flights.delete(flight);if(latest===flight)latest=null;});
    return flight.rows;
  }
  // task escribe en la hoja; change hace lo mismo en las copias. Si la escritura falla no se sabe qué quedó: se olvida todo.
  async function write(task,change){
    try{
      const answer=await task(),apply=rows=>change(rows,answer);
      if(copy)apply(copy.rows);
      for(const flight of flights)flight.written.push(apply);
      return answer;
    }catch(error){copy=latest=null;for(const flight of flights)flight.trusted=false;throw error;}
  }
  const writeCells=(order,runs)=>write(()=>sheets.writeRanges(tab,runs.map(({index,values})=>({cell:columnLetter(index)+order.row,values:[values]}))),rows=>{
    const row=rows.find(row=>row[COLUMN.id]===order.id);
    if(row)for(const {index,values} of runs)values.forEach((value,offset)=>{row[index+offset]=value;});
  });

  async function read(){
    const [header=[],...rest]=await values();
    // Si alguien movió o renombró columnas, escribir sería peligroso: se detiene.
    if(!PEDIDOS_HEADERS.every((label,index)=>text(header[index]).trim()===label))throw Error('Los encabezados de la pestaña de pedidos cambiaron.');
    const extra={},missing=[];
    for(const [key,label] of Object.entries(EXTRA)){
      const index=header.findIndex((value,position)=>position>=PEDIDOS_HEADERS.length&&text(value).trim()===label);
      if(index<0)missing.push(label);else extra[key]=index;
    }
    return {orders:rest.map((values,index)=>fromRow(values,index+2,extra)).filter(order=>/^AL-\d{6}-[A-Z0-9]{4}$/.test(order.id)),missing,extra};
  }
  const list=async()=>(await read()).orders;
  // missing: columnas del taller que faltan en la hoja.
  const table=async()=>{const {orders,missing}=await read();return {orders,missing};};
  const find=async id=>(await list()).find(order=>order.id===id)||null;

  async function create(order){
    const {orders,extra}=await read();
    if(orders.some(({id})=>id===order.id))throw Error('El pedido '+order.id+' ya existe.');
    // Google inserta la fila: si quedó en medio, las de abajo se recorren.
    const row=toRow(order,extra);
    await write(()=>sheets.append(tab,row),(rows,number)=>{if(rows.some(other=>other[COLUMN.id]===order.id))return;while(rows.length<number-1)rows.push([]);rows.splice(number-1,0,row.map(value=>value??''));});
  }

  async function patch(id,changes){
    if(!Object.keys(changes).every(key=>PATCHABLE.includes(key)))throw Error('Campo no admitido al actualizar un pedido.');
    const current=await find(id);
    if(!current)throw new HttpError(404,'No encontramos ese pedido.');
    const next={...current,...changes};
    await writeCells(current,[...('status' in changes?[{index:COLUMN.status,values:[next.status]}]:[]),{index:COLUMN.notes,values:[next.notes,next.paymentId,next.receipt,stamp(next.updatedAt??current.updatedAt??current.createdAt)]}]);
    return next;
  }

  // Corrección desde el taller: escribe solo las celdas que cambian, todas en una llamada.
  async function update(id,changes){
    for(const key of Object.keys(changes))if(!Object.hasOwn(EDITABLE,key))throw Error('Campo no admitido al corregir un pedido.');
    const {orders,extra}=await read(),current=orders.find(order=>order.id===id);
    if(!current)throw new HttpError(404,'No encontramos ese pedido.');
    const cells=[];
    for(const [key,value] of Object.entries(changes)){
      if(value===current[key])continue;
      const name=EDITABLE[key],index=COLUMN[name]??extra[name];
      if(index===undefined)throw Error('Falta la columna '+EXTRA[name]+' en la pestaña de pedidos.');
      cells.push({index,value:key==='updatedAt'?stamp(value):key.endsWith('Cents')?pesos(value):value});
    }
    cells.sort((a,b)=>a.index-b.index);
    const runs=[];
    for(const {index,value} of cells){const last=runs.at(-1);if(last&&last.index+last.values.length===index)last.values.push(value);else runs.push({index,values:[value]});}
    if(runs.length)await writeCells(current,runs);
    return {...current,...changes};
  }

  return {create,find,patch,update,list,table};
}
