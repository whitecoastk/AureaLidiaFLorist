import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {customerMail} from '../src/customer-mail.mjs';
import {createMailer} from '../src/mailer.mjs';
import {WHATSAPP} from '../src/defaults.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),config=require('../../site.config.json');
const link='https://aurealidiaflorist.com/mi-pedido.html#AL-261116-ABCD.'+'a'.repeat(64);
const row=(extra={})=>({id:'AL-261116-ABCD',status:'pagado',products:'2 × Ramo Mediano',subtotalCents:119800,ivaCents:19168,shippingCents:20000,totalCents:158968,
  name:'Ana López',email:'ana@example.com',recipient:'María Pérez',address:'Av. Universidad 1200',deliveryDate:'2026-11-20',time:'13:00–17:00',dedication:'Feliz día',notes:'',phone:'+525512345678',...extra});
const render=(extra,options={})=>customerMail(row(extra),{core,link,...options});

test('el correo al cliente lleva pedido, arreglos, importes, entrega, quien recibe, WhatsApp y enlace, en texto y en HTML',()=>{
  const {subject,text,html}=render();
  assert.match(subject,/AL-261116-ABCD/);
  for(const part of ['AL-261116-ABCD','2 × Ramo Mediano','$1,198','$191.68','$200','$1,589.68','viernes 20 de noviembre de 2026','13:00–17:00','María Pérez',link,'https://wa.me/'+WHATSAPP]){
    assert.ok(text.includes(part),'texto: '+part);assert.ok(html.includes(part),'html: '+part);
  }
  assert.match(text,/IVA \(16 %\)/);assert.match(html,/<html lang="es-MX">/);
  // La dirección, el teléfono y la dedicatoria no viajan: el correo pudo escribirse con un error.
  for(const part of ['Universidad','5512345678','Feliz día']){assert.ok(!text.includes(part),part);assert.ok(!html.includes(part),part);}
});
test('con el IVA ya incluido, el correo no lo desglosa',()=>{
  const {text,html}=render({products:'1 × Ramo Mediano',subtotalCents:69500,ivaCents:0,shippingCents:0,totalCents:69500});
  assert.match(text,/Arreglos \(IVA incluido\): \$695 MXN/);assert.match(text,/Total pagado: \$695 MXN/);assert.match(html,/Arreglos \(IVA incluido\)/);
  for(const body of [text,html])assert.doesNotMatch(body,/Subtotal|IVA \(\d/);
});
test('el envío gratuito se dice con palabras y sin dirección del sitio no se inventa un enlace',()=>{
  assert.match(render({shippingCents:0}).text,/Envío: sin costo/);
  const {text,html}=render({},{link:''});
  assert.ok(!text.includes('mi-pedido'));assert.ok(!html.includes('mi-pedido'));
});
test('lo que escribió el cliente se escapa en HTML y no crea líneas nuevas',()=>{
  const {subject,text,html}=render({name:'<img src=x onerror=alert(1)> Ana',recipient:'"María" <b>&\r\nBcc: otro@example.com',products:'1 × <script>alert(1)</script>'});
  assert.ok(!html.includes('<img'));assert.ok(!html.includes('<script'));assert.ok(!html.includes('<b>'));
  assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('&quot;María&quot; &lt;b&gt;&amp;'));
  assert.doesNotMatch(text,/^Bcc:/m);assert.doesNotMatch(subject,/[\r\n]/);
});
test('el correo usa la paleta de la marca, sin imágenes externas ni fucsia',()=>{
  const {html}=render();
  assert.match(html,/#97264b/);assert.doesNotMatch(html,/<img|<link|url\(|#ff00ff|fuchsia|magenta/i);
});
test('el WhatsApp del servidor es el mismo que publica el sitio',()=>assert.equal(WHATSAPP,config.whatsapp));

const outbox=()=>{const sent=[];return {sent,mailer:createMailer({user:'tienda@example.com',pass:'x',to:'dueno@example.com',transport:{sendMail:async mail=>{sent.push(mail);}}})};};
test('el aviso al propietario sigue saliendo a su dirección, solo con texto',async()=>{
  const {sent,mailer}=outbox();
  await mailer.send({subject:'Pedido pagado\r\nBcc: otro@example.com',text:'Hola'});
  assert.equal(sent[0].to,'dueno@example.com');assert.equal(sent[0].subject,'Pedido pagado Bcc: otro@example.com');assert.equal(sent[0].text,'Hola');assert.equal(sent[0].html,undefined);
});
test('un correo a un cliente va a una sola dirección válida, con texto y HTML',async()=>{
  const {sent,mailer}=outbox();
  await mailer.send({to:'ana@example.com',subject:'Tu pedido',text:'Hola',html:'<p>Hola</p>'});
  assert.deepEqual(sent[0].to,{name:'',address:'ana@example.com'});assert.equal(sent[0].html,'<p>Hola</p>');assert.equal(sent[0].from.address,'tienda@example.com');
  for(const to of ['ana@example.com, otro@example.com','ana@example.com\r\nBcc: otro@example.com','Ana <ana@example.com>','sin-arroba','',null])await assert.rejects(mailer.send({to,subject:'x',text:'x'}),/destinatario/i,String(to));
  assert.equal(sent.length,1);
});
