// Correo por Gmail (SMTP con contraseña de aplicación): avisos al propietario y mensajes a clientes.
import {EMAIL} from './order-input.mjs';

export function createMailer({user,pass,to:owner,transport}={}){
  if(!user||!pass||!owner)return {configured:false,async send(){throw Error('Correo no configurado.');}};
  let transporter=transport;
  // Sin «to» va al propietario. Con «to», a un cliente: una sola dirección, sin nombres, listas ni saltos de línea.
  return {configured:true,async send({to,subject,text,html}){
    const customer=to!==undefined;
    if(customer&&(typeof to!=='string'||!EMAIL.test(to)))throw Error('El destinatario del correo no es válido.');
    if(!transporter){
      const nodemailer=(await import('nodemailer')).default;
      // Plazos cortos: el cliente espera la respuesta de su pago mientras se envían los correos.
      transporter=nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user,pass},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000});
    }
    // Asunto en una sola línea: evita inyectar cabeceras.
    await transporter.sendMail({from:{name:customer?'Áurea Lidia Florería':'Áurea Lidia · Tienda',address:user},to:customer?{name:'',address:to}:owner,
      subject:String(subject).replace(/[\r\n]+/g,' ').slice(0,200),text:String(text),
      ...(html?{html:String(html)}:{}),...(customer?{headers:{'Auto-Submitted':'auto-generated'}}:{})});
  }};
}
