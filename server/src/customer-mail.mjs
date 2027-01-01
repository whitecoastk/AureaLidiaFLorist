// Correo de confirmación para el cliente, en texto y en HTML. Todo lo que escribió una persona se escapa.
import {WHATSAPP} from './defaults.mjs';
import {itemsOf,line,longDate} from './order-view.mjs';

export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Envoltura común de los correos a clientes. body ya viene escapado.
export function layout(body){
  return '<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>'
    +'<body style="margin:0;padding:0;background:#fce9ed;color:#2c1620;font:16px/1.6 system-ui,-apple-system,\'Segoe UI\',sans-serif">'
    +'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fce9ed"><tr><td align="center" style="padding:24px 12px">'
    +'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff8f1;border:1px solid #ecd5cf">'
    +'<tr><td style="background:#97264b;border-bottom:3px solid #c9a15a;padding:22px 28px;color:#fff8f1;font:400 22px/1.3 Georgia,\'Times New Roman\',serif">Áurea Lidia · Florería</td></tr>'
    +'<tr><td style="padding:28px">'+body+'</td></tr></table></td></tr></table></body></html>';
}
export const button=(href,text)=>'<p style="margin:24px 0"><a href="'+escapeHtml(href)+'" style="display:inline-block;background:#97264b;color:#fff8f1;text-decoration:none;padding:14px 26px;border-radius:999px">'+escapeHtml(text)+'</a></p>';

// Código para entrar a la cuenta o al taller. Sin enlaces: así nadie se acostumbra a entrar desde un correo.
export function codeMail(code,{taller=false}={}){
  const intro='Escribe este código en la página para entrar '+(taller?'al taller':'a tu cuenta')+'. Vence en 10 minutos.',warning='No compartas este código: nadie de la florería te lo va a pedir. Si tú no lo solicitaste, ignora este correo.';
  return {subject:'Tu código para entrar'+(taller?' al taller':'')+': '+code,
    text:['Tu código es: '+code,'',intro,'',warning,'','Áurea Lidia · Florería'].join('\n'),
    html:layout('<h1 style="margin:0 0 12px;font:400 28px/1.2 Georgia,\'Times New Roman\',serif">Tu código para entrar</h1><p style="margin:0">'+intro+'</p><p style="margin:20px 0;font-size:34px;font-weight:650;letter-spacing:6px;color:#97264b">'+escapeHtml(code)+'</p><p style="margin:0;color:#6b4a57;font-size:14px">'+warning+'</p>')};
}

export function customerMail(order,{core,link}){
  const money=cents=>core.money(cents/100)+' MXN',name=line(order.name).split(' ')[0];
  const items=itemsOf(order.products).map(item=>(item.quantity?item.quantity+' × ':'')+item.name);
  const labels=core.amountLabels(order);
  const amounts=[[labels.products,money(order.subtotalCents)],...(labels.tax?[[labels.tax,money(order.ivaCents)]]:[]),['Envío',order.shippingCents?money(order.shippingCents):'sin costo'],['Total pagado',money(order.totalCents)]];
  const delivery=[['Fecha',longDate(order.deliveryDate)],['Horario preferido',line(order.time)],['Recibe',line(order.recipient)]];
  const whatsapp=core.whatsappUrl(WHATSAPP,'Hola, tengo una duda sobre mi pedido '+order.id+'.');
  const intro='Recibimos tu pago. Te contactaremos para coordinar la entrega.',keep='El enlace es personal: quien lo tenga puede ver este pedido.';
  const text=['Hola, '+name+':','',intro,'','Pedido: '+order.id,'',...items.map(item=>'- '+item),'',...amounts.map(([label,value])=>label+': '+value),'','Entrega',...delivery.map(([label,value])=>label+': '+value),'',
    ...(link?['Ver mi pedido: '+link,keep,'']:[]),'¿Dudas o cambios? Escríbenos por WhatsApp: '+whatsapp,'','Áurea Lidia · Florería'].join('\n');
  const h2=title=>'<h2 style="margin:24px 0 8px;color:#97264b;font:400 20px/1.3 Georgia,\'Times New Roman\',serif">'+title+'</h2>';
  const rows=list=>'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'+list.map(([label,value],index)=>{
    const strong=label==='Total pagado'?'font-weight:650;':'';
    return '<tr><td style="padding:7px 0;'+(index?'border-top:1px solid #ecd5cf;':'')+strong+'color:#6b4a57">'+escapeHtml(label)+'</td><td align="right" style="padding:7px 0 7px 12px;'+(index?'border-top:1px solid #ecd5cf;':'')+strong+'">'+escapeHtml(value)+'</td></tr>';
  }).join('')+'</table>';
  const html=layout('<h1 style="margin:0 0 12px;font:400 28px/1.2 Georgia,\'Times New Roman\',serif">Gracias por tu pedido, '+escapeHtml(name)+'.</h1><p style="margin:0">'+intro+'</p>'
    +'<p style="margin:16px 0 0">Pedido <strong>'+escapeHtml(order.id)+'</strong></p>'
    +h2('Tus arreglos')+items.map(item=>'<p style="margin:0 0 6px">'+escapeHtml(item)+'</p>').join('')+rows(amounts)+h2('Entrega')+rows(delivery)
    +(link?button(link,'Ver mi pedido')+'<p style="margin:0;color:#6b4a57;font-size:14px">'+keep+'</p>':'')
    +'<p style="margin:20px 0 0">¿Dudas o cambios? <a href="'+escapeHtml(whatsapp)+'" style="color:#97264b">Escríbenos por WhatsApp</a>.</p>');
  return {subject:'Recibimos tu pago · Pedido '+order.id,text,html};
}
