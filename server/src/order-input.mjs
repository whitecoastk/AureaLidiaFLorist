// Validación de los datos de un pedido. Todo lo que no cumple se rechaza; nada se "corrige" en silencio salvo espacios.
import {HttpError} from './http.mjs';
import {parseCart} from './pricing.mjs';

// Una sola dirección, sin nombre ni listas. También la usa el correo antes de enviar a un cliente.
export const EMAIL=/^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\.]{2,}$/;
export const TIME_SLOTS=['09-13','13-17','17-20','flexible'],HORIZON_DAYS=90;
const FIELDS=['items','zone','expectedTotalCents','name','phone','email','recipient','street','neighborhood','postalCode','date','time','dedication','notes','accepted'];
const CONTROL=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const fail=field=>{throw new HttpError(400,'Revisa los datos del pedido.',field);};

export function single(value,field,min,max){
  if(typeof value!=='string'||CONTROL.test(value)||/[\n\r\t]/.test(value))fail(field);
  const text=value.replace(/\s+/g,' ').trim();
  if(text.length<min||text.length>max)fail(field);
  return text;
}
export function multi(value,field,max){
  if(value===undefined||value===null)return '';
  if(typeof value!=='string'||CONTROL.test(value))fail(field);
  const text=value.replace(/\r\n?/g,'\n').replace(/\t/g,' ').trim();
  if(text.length>max)fail(field);
  return text;
}
export function phone(value){
  if(typeof value!=='string')fail('phone');
  let digits=value.replace(/[\s().+-]/g,'');
  if(!/^\d{10,13}$/.test(digits))fail('phone');
  if(digits.length===13&&digits.startsWith('521'))digits=digits.slice(3);
  else if(digits.length===12&&digits.startsWith('52'))digits=digits.slice(2);
  if(digits.length!==10)fail('phone');
  return '+52'+digits;
}
function date(value,today){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail('date');
  const parsed=new Date(value+'T12:00:00Z');
  if(Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==value)fail('date');
  const last=new Date(new Date(today+'T12:00:00Z').getTime()+HORIZON_DAYS*86400000).toISOString().slice(0,10);
  if(value<today||value>last)fail('date');
  return value;
}

export function parseOrder(input,{today}){
  if(input===null||typeof input!=='object'||Array.isArray(input)||!Object.keys(input).every(key=>FIELDS.includes(key)))throw new HttpError(400,'Revisa los datos del pedido.');
  const {items,zone}=parseCart({items:input.items,zone:input.zone});
  if(!zone)fail('zone');
  if(!Number.isInteger(input.expectedTotalCents)||input.expectedTotalCents<=0)fail('expectedTotalCents');
  const name=single(input.name,'name',2,100),phoneNumber=phone(input.phone);
  const email=single(input.email,'email',5,254).toLowerCase();
  if(!EMAIL.test(email))fail('email');
  const recipient=single(input.recipient,'recipient',2,100),street=single(input.street,'street',5,150),neighborhood=single(input.neighborhood,'neighborhood',2,100);
  if(typeof input.postalCode!=='string'||!/^\d{5}$/.test(input.postalCode))fail('postalCode');
  const deliveryDate=date(input.date,today);
  if(!TIME_SLOTS.includes(input.time))fail('time');
  const dedication=multi(input.dedication,'dedication',500),notes=multi(input.notes,'notes',500);
  if(input.accepted!==true)fail('accepted');
  return {items,zone,expectedTotalCents:input.expectedTotalCents,name,phone:phoneNumber,email,recipient,street,neighborhood,postalCode:input.postalCode,date:deliveryDate,time:input.time,dedication,notes};
}
