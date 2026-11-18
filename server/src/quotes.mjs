// Cotizaciones con foto: valida, comprime, guarda la imagen en Drive, escribe la fila y avisa por correo.
import crypto from 'node:crypto';
import {HttpError} from './http.mjs';
import {sniffImage} from './image.mjs';
import {stamp} from './orders-store.mjs';

const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CONTROL=/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const fail=field=>{throw new HttpError(400,'Revisa los datos de tu cotización.',field);};
export const newFolio=(time,random=crypto.randomInt)=>'CT-'+stamp(time).slice(2,10).replaceAll('-','')+'-'+Array.from({length:4},()=>ALPHABET[random(ALPHABET.length)]).join('');

export function parseQuote(input){
  const text=value=>typeof value==='string'?value:'';
  if(CONTROL.test(text(input.name))||/[\n\r\t]/.test(text(input.name)))fail('name');
  const name=text(input.name).replace(/\s+/g,' ').trim();
  if(name.length<2||name.length>100)fail('name');
  const raw=text(input.contact).trim();
  let contact;
  if(raw.includes('@')){
    contact=raw.toLowerCase();
    if(contact.length>254||!/^[^\s@<>"'(),;:\\]+@[^\s@<>"'(),;:\\]+\.[^\s@<>"'(),;:\\.]{2,}$/.test(contact))fail('contact');
  }else{
    let digits=raw.replace(/[\s().+-]/g,'');
    if(!/^\d{10,13}$/.test(digits))fail('contact');
    if(digits.length===13&&digits.startsWith('521'))digits=digits.slice(3);
    else if(digits.length===12&&digits.startsWith('52'))digits=digits.slice(2);
    if(digits.length!==10)fail('contact');
    contact='+52'+digits;
  }
  if(CONTROL.test(text(input.message)))fail('message');
  const message=text(input.message).replace(/\r\n?/g,'\n').replace(/\t/g,' ').trim();
  if(message.length>1000)fail('message');
  return {name,contact,message};
}

export function createQuotes({sheets,tab,drive,mailer,compress,sheetLink=async()=>'',now=Date.now,random=crypto.randomInt,dailyLimit=40,log=()=>{}}){
  // Tope global por día (hora de Ciudad de México): protege el espacio de Drive y la bandeja de correo.
  let day='',count=0;
  function reserve(){
    const today=stamp(now()).slice(0,10);
    if(today!==day){day=today;count=0;}
    if(count>=dailyLimit)throw new HttpError(429,'Hoy ya recibimos muchas cotizaciones. Escríbenos por WhatsApp y te atendemos.');
    count++;
  }

  async function submit(input,image){
    const quote=parseQuote(input);
    if(!Buffer.isBuffer(image)||!sniffImage(image))throw new HttpError(400,'Agrega una foto JPG, PNG o WebP.','image');
    reserve();
    const compressed=await compress(image);
    const time=now(),folio=newFolio(time,random);
    let file,row;
    try{
      file=await drive.upload({name:folio+'.jpg',buffer:compressed.buffer,mimeType:compressed.mimeType});
      row=await sheets.append(tab,[folio,stamp(time),quote.name,quote.contact,quote.message,file.link,'nueva']);
    }catch(error){
      log(error);
      throw new HttpError(503,'No pudimos guardar tu cotización. Intenta de nuevo o envíanos la foto por WhatsApp.');
    }
    try{
      const link=await sheetLink(row).catch(()=>'');
      await mailer.send({subject:'Nueva cotización '+folio+' · '+quote.name,text:['Llegó una cotización con foto.','','Folio: '+folio,'Nombre: '+quote.name,'Contacto: '+quote.contact,'Mensaje: '+(quote.message||'(sin mensaje)'),'','Foto: '+file.link,...(link?['Fila en la hoja: '+link]:[])].join('\n')});
    }catch(error){
      log(error);
      await sheets.writeRange(tab,'G'+row,[['nueva (sin correo de aviso)']]).catch(log);
    }
    return {folio};
  }
  return {submit};
}
