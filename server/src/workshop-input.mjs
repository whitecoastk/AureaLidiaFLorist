// Lo que se escribe en el taller, campo por campo y con una explicación para quien lo corrige.
// Un campo ausente no se toca: así, corregir la dirección no pisa lo que otra persona cambió al mismo tiempo.
import {HttpError} from './http.mjs';
import {single,multi,phone,TIME_SLOTS} from './order-input.mjs';
import {zoneKey} from './shipping.mjs';
import {parseDay,addDays} from './days.mjs';
import {METHODS} from './payments.mjs';
import {parseRecipe} from './recipes.mjs';
import {PICKUP} from './defaults.mjs';

const MAX_CENTS=100000000,MAX_ITEMS=20,MAX_EACH=99,YEAR=366;
export const ORIGINS=['WhatsApp','Mostrador'];
const REQUIRED=['items','totalCents','date','time','name','pickup'];
const FIELDS=[...REQUIRED,'zone','shippingCents','phone','recipient','address','dedication','notes','stems','origin'];
const fail=(field,message)=>{throw new HttpError(400,message,field);};
const attempt=(field,message,task)=>{try{return task();}catch(error){if(error instanceof HttpError)fail(field,message);throw error;}};
const one=(value,field,min,max,message)=>attempt(field,message,()=>single(value,field,min,max));
const money=value=>Number.isInteger(value)&&value>=0&&value<=MAX_CENTS;
export const plain=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));

// «;» separa arreglos en la celda y «×» separa la cantidad: dentro de un nombre se cambian.
export function parseItems(value){
  const wrong='Elige o escribe cada ramo y cuántos son, de 1 a '+MAX_EACH+'.';
  if(!Array.isArray(value)||value.length>MAX_ITEMS||!value.every(item=>plain(item,['name','quantity'])&&Number.isInteger(item.quantity)&&item.quantity>=1&&item.quantity<=MAX_EACH))fail('items',wrong);
  return value.map(({name,quantity})=>({quantity,name:one(name,'items',2,120,wrong).replaceAll(';',',').replaceAll('×','x')}));
}
// Mismo formato que las recetas del catálogo: «24 rosa roja; 5 follaje».
function parseStems(value){
  const wrong='Escribe los tallos como «24 rosa roja; 5 follaje».',text=one(value,'stems',0,300,wrong),stems=text?parseRecipe(text):[];
  if(!stems)fail('stems',wrong);
  return stems.map(({count,flower})=>count+' '+flower).join('; ');
}
// Zona y envío van juntos. La tarifa sale de la hoja; una zona que no está ahí lleva su propio costo.
export function parseDelivery(input,{zones,base}){
  if('pickup' in input&&typeof input.pickup!=='boolean')fail('pickup','Elige si se entrega o lo recogen.');
  if(input.pickup??base.zone===PICKUP)return {zone:PICKUP,shippingCents:0};
  const typed='zone' in input?one(input.zone??'','zone',0,60,'Escribe la zona en menos de 60 letras.'):base.zone===PICKUP?'':base.zone;
  const known=zones.find(zone=>zone.key===zoneKey(typed)),given=input.shippingCents??null;
  if(given!==null&&!money(given))fail('shippingCents','Escribe el costo del envío con números.');
  const same=!('zone' in input)&&!('pickup' in input)&&given===null;
  return {zone:known?.name??typed,shippingCents:same?base.shippingCents:given??known?.feeCents??0};
}
const BLANK={zone:'',shippingCents:0,totalCents:0,deliveryDate:''};

// current: el pedido que se corrige, o null si es nuevo. Devuelve solo las columnas que cambian.
export function parseFields(input,{current=null,zones,today,core}){
  if(!plain(input,FIELDS))throw new HttpError(400,'Solicitud inválida.');
  const base=current||BLANK,fields={},has=key=>key in input;
  const missing={items:'Agrega al menos un ramo.',totalCents:'Escribe el total.',date:'Elige la fecha.',time:'Elige el horario.',name:'Escribe el nombre del cliente.',pickup:'Elige si se entrega o lo recogen.'};
  if(!current)for(const key of REQUIRED)if(!has(key))fail(key,missing[key]);
  if(has('items')){const items=parseItems(input.items);if(!items.length)fail('items',missing.items);fields.products=items.map(({quantity,name})=>quantity+' × '+name).join('; ');}
  if(has('date')){
    const day=typeof input.date==='string'&&parseDay(input.date)===input.date?input.date:null,kept=day!==null&&day===parseDay(base.deliveryDate);
    if(!day||!kept&&(day<today||day>addDays(today,YEAR)))fail('date','Elige una fecha de hoy en adelante.');
    fields.deliveryDate=day;
  }
  if(has('time')){if(!TIME_SLOTS.includes(input.time))fail('time',missing.time);fields.time=core.timeLabels[input.time];}
  if(has('name'))fields.name=one(input.name,'name',2,100,missing.name);
  if(has('phone'))fields.phone=input.phone===''?'':attempt('phone','Escribe el teléfono con 10 números.',()=>phone(input.phone));
  if(has('recipient'))fields.recipient=one(input.recipient,'recipient',0,100,'Escribe quién recibe en menos de 100 letras.');
  for(const [key,max] of [['address',300],['dedication',500],['notes',500]])if(has(key))fields[key]=attempt(key,'Usa menos de '+max+' letras.',()=>multi(input[key],key,max));
  if(has('stems'))fields.stems=parseStems(input.stems);
  if(has('origin')){if(current||!ORIGINS.includes(input.origin))fail('origin','Elige WhatsApp o Mostrador.');fields.origin=input.origin;}
  if(has('totalCents')){if(!money(input.totalCents)||!input.totalCents)fail('totalCents','Escribe el total con números.');fields.totalCents=input.totalCents;}
  if(['pickup','zone','shippingCents'].some(has))Object.assign(fields,parseDelivery(input,{zones,base}));
  if('totalCents' in fields||'shippingCents' in fields){
    const total=fields.totalCents??base.totalCents,shipping=fields.shippingCents??base.shippingCents;
    if(total<=shipping)fail('totalCents','El total debe ser mayor que el envío.');
    fields.subtotalCents=total-shipping;
  }
  return fields;
}

export function parsePayment(value,limitCents){
  if(!plain(value,['cents','method']))throw new HttpError(400,'Solicitud inválida.');
  if(!money(value.cents)||!value.cents)fail('cents','Escribe cuánto pagó.');
  if(value.cents>limitCents)fail('cents','Es más de lo que falta por pagar.');
  if(!METHODS.includes(value.method))fail('method','Elige cómo pagó.');
  return value;
}
