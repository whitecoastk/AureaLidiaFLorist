// Correo de aviso al propietario por Gmail (SMTP con contraseña de aplicación).
export function createMailer({user,pass,to,transport}={}){
  if(!user||!pass||!to)return {configured:false,async send(){throw Error('Correo no configurado.');}};
  let transporter=transport;
  return {configured:true,async send({subject,text}){
    if(!transporter){
      const nodemailer=(await import('nodemailer')).default;
      transporter=nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user,pass}});
    }
    // Asunto en una sola línea: evita inyectar cabeceras.
    await transporter.sendMail({from:{name:'Áurea Lidia · Tienda',address:user},to,subject:String(subject).replace(/[\r\n]+/g,' ').slice(0,200),text:String(text)});
  }};
}
