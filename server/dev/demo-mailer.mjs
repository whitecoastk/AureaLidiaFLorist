// Bandeja de correos de ejemplo: no envía nada. GET /dev/correos muestra lo que se habría enviado, para revisarlo en el navegador.
import {escapeHtml} from '../src/customer-mail.mjs';

export function createDemoMailer({log=console.log}={}){
  const mails=[];
  const page=()=>'<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Correos de ejemplo</title>'
    +'<style>body{font:16px/1.5 system-ui;margin:0 auto;padding:24px 16px;max-width:760px;background:#fff8f1;color:#2c1620}article{margin:0 0 32px;border-top:1px solid #ecd5cf;padding-top:16px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#fff;padding:16px;border:1px solid #ecd5cf}iframe{width:100%;height:900px;border:1px solid #ecd5cf;background:#fff}</style>'
    +'<h1>Correos de ejemplo</h1><p>Nada de esto se envió. Recarga para ver los nuevos.</p>'
    +(mails.length?[...mails].reverse().map(mail=>'<article><p><strong>Para:</strong> '+escapeHtml(mail.to||'el propietario')+'<br><strong>Asunto:</strong> '+escapeHtml(mail.subject)+'</p>'
      +(mail.html?'<iframe title="'+escapeHtml(mail.subject)+'" sandbox="allow-popups allow-popups-to-escape-sandbox" srcdoc="'+escapeHtml(mail.html.replace('<head>','<head><base target="_blank">'))+'"></iframe><details><summary>Versión de texto</summary><pre>'+escapeHtml(mail.text)+'</pre></details>':'<pre>'+escapeHtml(mail.text)+'</pre>')+'</article>').join(''):'<p>Todavía no hay correos.</p>');
  return {
    mails,
    async send(mail){mails.push({...mail});if(mails.length>50)mails.shift();log('[correo de ejemplo] '+(mail.to?'cliente: ':'')+mail.subject);},
    routes:[{method:'GET',path:'/dev/correos',handler:()=>new Response(page(),{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})}],
  };
}
