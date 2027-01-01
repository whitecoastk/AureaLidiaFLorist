// taller.html: página privada del propietario y de quienes le ayudan. No lleva el encabezado ni el pie del sitio, ni analítica, ni código de terceros,
// y su política de contenido solo le deja hablar con el servidor de la tienda. No está en menús, mapa del sitio ni buscadores.
const field=(id,label,control,hint='')=>`<div class="field" id="${id}-box"><label for="${id}">${label}</label>${control}${hint?`<span class="hint">${hint}</span>`:''}<span class="error" id="${id}-error"></span></div>`;
const input=(id,label,{type='text',attrs='',hint=''}={})=>field(id,label,`<input id="${id}" type="${type}" ${attrs} aria-describedby="${id}-error">`,hint);
const area=(id,label,max,hint='')=>field(id,label,`<textarea id="${id}" rows="2" maxlength="${max}" aria-describedby="${id}-error"></textarea>`,hint);
const money=(id,label,hint='')=>input(id,label,{attrs:'inputmode="decimal" autocomplete="off" maxlength="12" placeholder="$"',hint});
const choices=(name,label,options,extra=()=>'')=>`<fieldset class="field choices" id="${name}-box"><legend>${label}</legend><div class="chips">${options.map(([value,text])=>`<label class="chip"><input type="radio" id="${name}-${value}" name="${name}" value="${value}" aria-describedby="${name}-error"><span>${text}${extra(value)}</span></label>`).join('')}</div><span class="error" id="${name}-error"></span></fieldset>`;
const METHODS=[['efectivo','Efectivo'],['transferencia','Transferencia'],['tarjeta','Tarjeta']];

function tallerPage({url,apiBaseUrl}){
  const policy=`default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' https://res.cloudinary.com; connect-src ${apiBaseUrl||"'none'"}; form-action 'none'; base-uri 'none'`;
  return `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Taller | Áurea Lidia</title><meta name="description" content="Página privada de trabajo."><link rel="canonical" href="${url}/taller.html"><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer"><meta name="format-detection" content="telephone=no"><meta name="theme-color" content="#4a1027"><link rel="icon" href="/resources/favicon.png" sizes="32x32"><link rel="icon" href="/resources/logo/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/resources/logo/apple-touch-icon.png"><link rel="stylesheet" href="/assets/taller.css"></head><body>
<header class="bar"><button id="back" class="bar-button" type="button" hidden><span aria-hidden="true">‹</span> Atrás</button><h1>Taller</h1><button id="refresh" class="bar-button" type="button" hidden>Actualizar</button></header>
<nav id="tabs" class="tabs" aria-label="Partes del taller" hidden></nav>
<main id="contenido">
<noscript><p class="note">El taller necesita JavaScript.</p></noscript>
<p id="loading" class="note" role="status">Abriendo el taller…</p>

<section id="entrar" class="narrow" aria-labelledby="entrar-title" hidden><h2 id="entrar-title" tabindex="-1">Entra al taller</h2>
<form id="email-form" novalidate><p>Escribe el correo del negocio y te llega un código de 6 números.</p>${input('email','Correo del negocio',{type:'email',attrs:'autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254"'})}<button id="email-submit" class="btn" type="submit">Enviarme un código</button></form>
<form id="code-form" novalidate hidden><p>Si ese es el correo del negocio, el código ya va en camino. Vence en 10 minutos.</p>${input('code','Código de 6 números',{attrs:'inputmode="numeric" autocomplete="one-time-code" maxlength="9"'})}<button id="code-submit" class="btn" type="submit">Entrar</button><button id="code-again" class="btn secondary" type="button">Pedir otro código</button></form></section>

<section id="fuera" class="narrow" aria-labelledby="fuera-title" hidden><h2 id="fuera-title" tabindex="-1"></h2><p id="fuera-text"></p><button id="fuera-owner" class="link" type="button">Soy del negocio: entrar con el correo</button></section>

<p id="fresh" hidden></p>
<div id="when" hidden><h2 id="dia-title" tabindex="-1"></h2>
<div class="days"><button id="day-before" class="square" type="button" aria-label="Día anterior">‹</button><label class="visually-hidden" for="day-date">Ir a una fecha</label><input id="day-date" type="date"><button id="day-after" class="square" type="button" aria-label="Día siguiente">›</button><button id="day-today" class="btn secondary small" type="button">Hoy</button></div></div>

<section id="dia" aria-labelledby="dia-title" hidden>
<div id="day-trouble"></div>
<ul id="day-slots" class="slots" aria-label="Ramos apartados por horario"></ul>
<dl id="day-sums" class="sums"></dl>
<div id="day-orders"></div>
<div class="dock"><button id="new-order" class="btn" type="button">Anotar pedido</button></div></section>

<section id="armar" aria-labelledby="dia-title" hidden><div id="armar-notes"></div><div id="armar-list" class="jobs"></div></section>
<section id="repartir" aria-labelledby="dia-title" hidden><div id="repartir-notes"></div><div id="repartir-list" class="jobs"></div></section>

<section id="flor" aria-labelledby="flor-title" hidden><h2 id="flor-title" tabindex="-1">Flor por comprar</h2><p class="quiet">Para los ramos que todavía no están listos.</p>
<div class="range">${input('flor-from','Desde',{type:'date'})}${input('flor-to','Hasta',{type:'date'})}</div><div id="flor-notes"></div><div id="flor-list"></div></section>

<section id="accesos" aria-labelledby="accesos-title" hidden><h2 id="accesos-title" tabindex="-1">Accesos</h2><p class="quiet">Un enlace para cada persona que te ayuda. Quien arma ve ramos, flor y dedicatorias; quien reparte ve direcciones, teléfonos y lo que falta cobrar. Nadie más ve tus totales.</p>
<div id="access-new" class="ticket" hidden><p id="access-new-text"></p><div class="field"><label for="access-link">Enlace</label><input id="access-link" type="text" readonly aria-describedby="access-link-hint"><span class="hint" id="access-link-hint">Se muestra una sola vez. Quien lo tenga puede entrar: mándalo solo a esa persona.</span></div><div class="row"><button id="access-copy" class="btn small" type="button">Copiar</button><button id="access-share" class="btn secondary small" type="button" hidden>Compartir</button></div></div>
<ul id="access-list" class="people"></ul>
<form id="access-form" novalidate><h3>Nuevo acceso</h3>${input('access-name','Nombre de quien te ayuda',{attrs:'autocomplete="off" maxlength="40"'})}${choices('access-role','¿Qué va a hacer?',[['armar','Armar'],['repartir','Repartir']])}${input('access-until','Último día que puede entrar',{type:'date'})}<button id="access-submit" class="btn" type="submit">Crear enlace</button></form></section>
<footer id="exit" class="exit" hidden><button id="leave" class="link" type="button">Salir en este aparato</button><button id="leave-all" class="link" type="button">Salir en todos mis aparatos</button></footer>

<section id="pedido" aria-labelledby="pedido-title" hidden><h2 id="pedido-title" tabindex="-1"></h2><p id="pedido-number" class="quiet"></p>
<p id="pedido-missing" class="note warn" hidden></p>
<ul id="pedido-items" class="what"></ul>
<div id="pedido-steps" class="chips steps" role="group" aria-label="Estado del pedido"></div><p id="pedido-step-note" class="quiet" hidden></p>
<section class="block" aria-labelledby="money-title"><h3 id="money-title">Dinero</h3><dl id="pedido-money" class="money"></dl><ul id="pedido-payments" class="payments"></ul>
<details id="pay-box" hidden><summary>Registrar un pago</summary><form id="pay-form" novalidate>${money('pay-amount','¿Cuánto pagó?')}<button id="pay-all" class="link" type="button"></button>${choices('pay-method','Cómo pagó',METHODS)}<button id="pay-submit" class="btn secondary" type="submit">Guardar pago</button></form></details></section>
<section class="block" aria-labelledby="delivery-title"><h3 id="delivery-title">Entrega y cliente</h3><dl id="pedido-details" class="details"></dl><div id="pedido-contact" class="row"></div></section>
<div class="row"><button id="pedido-edit" class="btn secondary" type="button">Corregir</button><button id="pedido-cancel" class="btn danger" type="button">Cancelar pedido</button><button id="pedido-revive" class="btn secondary" type="button" hidden>Reactivar pedido</button></div></section>

<section id="anotar" aria-labelledby="anotar-title" hidden><h2 id="anotar-title" tabindex="-1"></h2>
<form id="order-form" novalidate>
<div id="items-box" class="field" role="group" aria-labelledby="items-label"><p id="items-label" class="label">Ramos</p><div id="items"></div><span class="error" id="items-error"></span><button id="items-add" class="link" type="button">Agregar otro ramo</button></div>
${input('stems','Tallos <span class="optional">(opcional)</span>',{attrs:'autocomplete="off" maxlength="300"',hint:'El total de flor de los ramos escritos a mano: 24 rosa roja; 5 follaje'})}
${input('date','Fecha de entrega',{type:'date'})}
${choices('time','Horario',[['09-13','9 a 13'],['13-17','13 a 17'],['17-20','17 a 20'],['flexible','Flexible']],value=>` <small id="time-${value}-room"></small>`)}
${choices('pickup','¿Cómo se entrega?',[['domicilio','A domicilio'],['recoge','Recoge en tienda']])}
<div id="zone-group">${field('zone','Zona','<select id="zone" aria-describedby="zone-error"></select>')}${input('other-zone','¿Qué zona?',{attrs:'autocomplete="off" maxlength="60"'})}${money('shipping','Costo del envío')}</div>
${input('name','Nombre del cliente',{attrs:'autocomplete="off" maxlength="100"'})}
<div id="money-group">${money('total','Total')}<p id="total-hint" class="hint" role="status"></p><button id="total-use" class="link" type="button" hidden></button>
<div id="deposit-group">${money('deposit','Anticipo <span class="optional">(opcional)</span>','Sin anticipo se anota, pero no aparta lugar.')}${choices('method','Cómo pagó',METHODS)}</div></div>
<details id="more"><summary>Más datos <span class="optional">(se pueden llenar después)</span></summary>
${input('phone','Teléfono del cliente',{type:'tel',attrs:'autocomplete="off" inputmode="tel" maxlength="20"'})}
<div id="address-group">${input('recipient','Quién recibe',{attrs:'autocomplete="off" maxlength="100"'})}${area('address','Dirección',300)}</div>
${area('dedication','Dedicatoria',500)}${area('notes','Notas',500,'También las ven quien arma y quien reparte.')}
${choices('origin','¿Por dónde lo pidió?',[['WhatsApp','WhatsApp'],['Mostrador','Mostrador']])}</details>
<button id="form-discard" class="link" type="button"></button>
<div class="dock"><button id="form-submit" class="btn" type="submit"></button></div></form></section>
</main>
<div class="messages"><div id="done" role="status"></div><div id="problem" role="alert"></div></div>
<dialog id="confirm" aria-labelledby="confirm-text"><p id="confirm-text"></p><div class="row"><button id="confirm-yes" class="btn" type="button"></button><button id="confirm-no" class="btn secondary" type="button">Regresar</button></div></dialog>
<dialog id="cobro" aria-labelledby="cobro-text"><p id="cobro-text"></p>${choices('cobro-method','Cómo pagó',METHODS)}<div class="row"><button id="cobro-yes" class="btn" type="button"></button><button id="cobro-no" class="btn secondary" type="button">No me pagó</button><button id="cobro-back" class="btn danger" type="button">Regresar</button></div></dialog>
<dialog id="foto" aria-labelledby="foto-name"><div id="foto-box"></div><p id="foto-name"></p><button id="foto-close" class="btn secondary" type="button">Cerrar</button></dialog>
<script src="/assets/config.js"></script><script src="/assets/core.js"></script><script src="/assets/taller-listas.js"></script><script src="/assets/taller.js"></script></body></html>`;
}
module.exports={tallerPage};
