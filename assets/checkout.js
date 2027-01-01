// Página de pedido: datos de entrega, pago con el formulario de tarjeta de Clip y resultado.
// Los importes vienen siempre del servidor; aquí no se calcula ni se decide ningún estado de pago.
(function(){
  'use strict';
  const core=window.FloristCore,cart=window.FloristCart,config=window.FLORIST_CONFIG,analytics=window.FloristAnalytics;
  const ORDER_KEY='aurea-order-v1',ZONE_KEY='aurea-cart-zone',DATE_KEY='aurea-cart-date',SDK='https://sdk.clip.mx/js/clip-sdk.js';
  const FIELDS=['name','phone','email','recipient','street','neighborhood','postalCode','date','time','dedication','notes','accepted'];
  const MESSAGES={name:'Escribe tu nombre.',phone:'Escribe un teléfono de 10 dígitos.',email:'Revisa tu correo: debe tener la forma nombre@ejemplo.com.',recipient:'Escribe el nombre de quien recibe.',street:'Escribe la calle y el número.',neighborhood:'Escribe la colonia.',postalCode:'Escribe un código postal de cinco dígitos.',date:'Elige una fecha de entrega a partir de hoy y dentro de los próximos 90 días.',time:'Elige un horario preferido.',dedication:'La dedicatoria admite hasta 500 caracteres.',notes:'Las indicaciones admiten hasta 500 caracteres.',accepted:'Confirma que leíste las condiciones y el aviso de privacidad.',zone:'Vuelve al carrito y elige tu zona de entrega.'};

  document.addEventListener('DOMContentLoaded',async()=>{
    const content=document.getElementById('checkout-content');if(!content||!cart)return;
    const $=id=>document.getElementById(id);
    const form=$('checkout-form'),payment=$('checkout-payment'),resultBox=$('checkout-result'),noticeBox=$('checkout-notice'),dialog=$('secure-dialog'),frame=$('secure-frame');
    const money=cents=>core.money(cents/100);
    const float=document.querySelector('.contact-float');if(float)float.hidden=true;
    let api='';try{api=core.apiBaseUrl(config.api?.baseUrl);}catch{}
    let quote=null,order=null,card=null,polling=null,busy=false,days=null,asked=0,pricing=false;

    const el=(tag,props={},children=[])=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(props)){if(key==='text')node.textContent=value;else if(key==='class')node.className=value;else node.setAttribute(key,value);}node.append(...children);return node;};
    const store={
      read(){try{const saved=JSON.parse(sessionStorage.getItem(ORDER_KEY));return saved&&/^AL-\d{6}-[A-Z0-9]{4}$/.test(saved.order)&&/^[a-f0-9]{64}$/.test(saved.key)&&Number.isInteger(saved.totalCents)&&typeof saved.clipKey==='string'?saved:null;}catch{return null;}},
      write(value){try{sessionStorage.setItem(ORDER_KEY,JSON.stringify(value));}catch{}},
      clear(){try{sessionStorage.removeItem(ORDER_KEY);}catch{}},
    };
    async function call(path,body){
      try{
        const response=await fetch(api+path,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
        let data=null;try{data=await response.json();}catch{}
        return {status:response.status,data:data||{}};
      }catch{return {status:0,data:{}};}
    }
    // Días llenos o cerrados y horarios de hoy. Si no se pueden consultar, el servidor valida la fecha al enviar.
    async function loadDays(){
      try{
        const response=await fetch(api+'/api/entregas',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
        return response.ok?core.deliveryView(await response.json()):null;
      }catch{return null;}
    }
    function notice(text,link){
      noticeBox.replaceChildren(document.createTextNode(text+' '));
      if(link)noticeBox.append(el('a',{href:link.href,class:'btn secondary',text:link.text,...(link.external?{target:'_blank',rel:'noopener noreferrer'}:{})}));
      noticeBox.hidden=false;noticeBox.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }
    const clearNotice=()=>{noticeBox.hidden=true;noticeBox.replaceChildren();};
    const whatsapp=text=>core.whatsappUrl(config.whatsapp,text);
    function stop(text,link={href:'/carrito.html',text:'Volver al carrito'}){$('checkout-loading').hidden=true;content.hidden=true;notice(text,link);}

    function step(number){
      form.hidden=number!==1;payment.hidden=number!==2;resultBox.hidden=number!==3;
      document.querySelectorAll('[data-checkout-progress]').forEach(item=>{if(Number(item.dataset.checkoutProgress)===number)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');});
      $('checkout-loading').hidden=true;content.hidden=false;
      const heading=number===1?form.querySelector('legend'):number===2?$('payment-title'):$('result-title');
      heading.focus({preventScroll:false});
    }
    function summary(data){
      $('checkout-lines').replaceChildren(...(data.lines||[]).map(line=>el('li',{},[el('span',{text:line.quantity+' × '+line.name}),el('span',{text:money(line.lineCents)})])));
      const labels=core.amountLabels(data);
      $('checkout-subtotal-label').textContent=labels.products;$('checkout-iva-label').textContent=labels.tax;$('checkout-iva-row').hidden=!labels.tax;
      $('checkout-subtotal').textContent=money(data.subtotalCents);$('checkout-iva').textContent=money(data.ivaCents);
      $('checkout-shipping').textContent=data.shippingCents===0?'Sin costo':money(data.shippingCents);
      $('checkout-total').textContent=money(data.totalCents)+' MXN';
      $('checkout-season').hidden=!data.season;$('checkout-season').textContent=data.season?core.seasonText(data.season):'';
      $('checkout-zone').textContent='Zona de entrega: '+data.zone+'. Para cambiarla, vuelve al carrito.';
    }

    // ---- Paso 1: datos de entrega ----
    const refused={}; // Valor que tenía cada campo cuando se mostró su aviso.
    const current=id=>id==='accepted'?form.elements.accepted.checked:form.elements[id].value;
    function fieldError(id,text){
      const input=form.elements[id],error=$(id+'-error');
      if(text)refused[id]=current(id);else delete refused[id];
      if(error)error.textContent=text||'';
      if(input)input.setAttribute('aria-invalid',String(Boolean(text)));
    }
    function readForm(){
      const value=id=>form.elements[id].value.trim();
      return {name:value('name'),phone:value('phone'),email:value('email'),recipient:value('recipient'),street:value('street'),neighborhood:value('neighborhood'),postalCode:value('postalCode'),date:form.elements.date.value,time:form.elements.time.value,dedication:value('dedication'),notes:value('notes'),accepted:form.elements.accepted.checked};
    }
    // Misma lógica que el servidor, para avisar antes de enviar. El servidor vuelve a validar todo.
    function validate(data){
      const errors={},digits=data.phone.replace(/[\s().+-]/g,''),today=core.localDate(),last=new Date(new Date(today+'T12:00:00Z').getTime()+90*86400000).toISOString().slice(0,10);
      if(data.name.length<2)errors.name=MESSAGES.name;
      if(!/^(?:521?)?\d{10}$/.test(digits))errors.phone=MESSAGES.phone;
      if(!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(data.email))errors.email=data.email?MESSAGES.email:'Escribe tu correo electrónico.';
      if(data.recipient.length<2)errors.recipient=MESSAGES.recipient;
      if(data.street.length<5)errors.street=MESSAGES.street;
      if(data.neighborhood.length<2)errors.neighborhood=MESSAGES.neighborhood;
      if(!/^\d{5}$/.test(data.postalCode))errors.postalCode=MESSAGES.postalCode;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||data.date<today||data.date>last)errors.date=MESSAGES.date;
      if(!data.time)errors.time=MESSAGES.time;
      const problem=errors.date?null:core.deliveryProblem(days,data);
      if(problem)errors[problem.field]=problem.text;
      if(data.dedication.length>500)errors.dedication=MESSAGES.dedication;
      if(data.notes.length>500)errors.notes=MESSAGES.notes;
      if(!data.accepted)errors.accepted=MESSAGES.accepted;
      return errors;
    }
    function showErrors(errors){
      for(const id of FIELDS)fieldError(id,errors[id]);
      const first=FIELDS.find(id=>errors[id]);
      if(first)form.elements[first].focus();
      return !first;
    }
    // Al corregir un campo se quita su aviso. Los avisos nuevos esperan al botón, para no interrumpir mientras se escribe.
    function recheck(){const errors=validate(readForm());for(const id of Object.keys(refused))if(!errors[id]&&current(id)!==refused[id])fieldError(id);}
    form.addEventListener('input',recheck);form.addEventListener('change',recheck);
    // Al elegir la fecha se avisa de inmediato y se quitan los horarios que ya empezaron o que ya no tienen lugar.
    function checkDay(){
      const date=form.elements.date.value,time=form.elements.time,full=days?.times?.[date]||[];
      const problem=date?core.deliveryProblem(days,{date,time:''}):null,taken=problem?null:core.deliveryProblem(days,{date,time:time.value});
      for(const option of time.options){
        const label=option.dataset.label||=option.textContent,noRoom=Boolean(option.value)&&full.includes(option.value);
        option.disabled=noRoom||Boolean(days&&option.value&&date===days.today&&!days.todayTimes.includes(option.value));
        option.textContent=label+(noRoom?' · sin lugar':'');
      }
      if(time.selectedOptions[0]?.disabled)time.value='';
      fieldError('date',problem?.text);fieldError('time',taken?.text);
    }
    const validDay=value=>core.isDay(value)&&value>=form.elements.date.min&&value<=form.elements.date.max;
    // Nota junto a la fecha: está a la vista al elegirla, a diferencia del resumen en un teléfono.
    function dayNote(text,link){
      const box=$('checkout-day-note');box.hidden=!text&&!link;
      box.replaceChildren(document.createTextNode(text||''),...(link?[el('a',{href:link,class:'btn secondary',text:'Pedir precio por WhatsApp ↗',target:'_blank',rel:'noopener noreferrer'})]:[]));
    }
    // Temporada sin precio: el mensaje lleva los arreglos y la fecha.
    const askPrice=date=>dayNote('',whatsapp(['Hola, quisiera saber el precio de estos arreglos para el '+core.dayName(date)+':','',...(quote?.lines||[]).map(line=>'• '+line.quantity+' × '+line.name),'','Zona de entrega: '+(quote?.zone||'por confirmar')].join('\n')));
    function setPricing(on){pricing=on;const button=$('checkout-submit');button.disabled=on||busy;button.textContent=on?'Calculando tu total…':'Continuar al pago';$('checkout-totals').setAttribute('aria-busy',String(on));}
    // El precio depende del día de entrega: cada cambio se vuelve a cotizar. Si dos respuestas se cruzan, vale la última fecha.
    async function requote(){
      const date=form.elements.date.value,turn=++asked;
      setPricing(false);dayNote('');
      if(!quote||!validDay(date))return;
      try{sessionStorage.setItem(DATE_KEY,date);}catch{}
      if(days?.closed[date]){if(days.closed[date]==='temporada')askPrice(date);return;}
      setPricing(true);
      const response=await call('/api/carrito',{items:cart.items(),zone:quote.zone,date});
      if(turn!==asked)return;
      setPricing(false);
      if(response.status===200&&response.data.season?.priced===false){refuseDay('date',{reason:'temporada',next:null});return;}
      // Sin respuesta útil se conserva el resumen: al enviar, el servidor compara el total con el de esa fecha.
      if(response.status!==200||!response.data.payable)return;
      const before=quote.totalCents;quote=response.data;summary(quote);
      if(quote.season||quote.totalCents!==before)dayNote((quote.season?core.seasonText(quote.season):'Ese día tiene el precio normal.')+(quote.totalCents!==before?' Tu total ahora es de '+money(quote.totalCents)+' MXN.':''));
    }
    form.elements.date.addEventListener('change',()=>{checkDay();return requote();});
    // El servidor rechazó la fecha: se recuerda para no volver a ofrecerla y se explica en el campo.
    function refuseDay(field,delivery){
      const date=form.elements.date.value;
      if(days&&field==='date'&&date)days.closed[date]=delivery.reason;
      if(days&&delivery.reason==='horario_lleno'&&date&&Array.isArray(delivery.times)){
        (days.times||={})[date]=Object.keys(core.timeLabels).filter(time=>!delivery.times.includes(time));checkDay();
      }
      showErrors({[field]:core.deliveryText(delivery.reason,delivery.next,delivery.times)});
      if(delivery.reason==='temporada'&&form.elements.date.value)askPrice(form.elements.date.value);
    }
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(busy||pricing||!quote)return;
      const data=readForm();
      if(!showErrors(validate(data)))return;
      const button=$('checkout-submit');busy=true;button.disabled=true;button.textContent='Guardando tu pedido…';clearNotice();
      const response=await call('/api/pedidos',{items:cart.items(),zone:quote.zone,expectedTotalCents:quote.totalCents,...data});
      busy=false;button.disabled=false;button.textContent='Continuar al pago';
      if(response.status===201&&response.data.order&&response.data.key){
        order={order:response.data.order,key:response.data.key,totalCents:response.data.totalCents,clipKey:response.data.clipKey||'',summary:{lines:response.data.lines,subtotalCents:response.data.subtotalCents,ivaCents:response.data.ivaCents,shippingCents:response.data.shippingCents,totalCents:response.data.totalCents,zone:response.data.zone,season:response.data.season}};
        store.write(order);showPayment();return;
      }
      if(response.status===400&&response.data.code&&MESSAGES[response.data.code]){
        if(response.data.code==='zone'){notice(MESSAGES.zone,{href:'/carrito.html',text:'Volver al carrito'});return;}
        if(response.data.delivery){refuseDay(response.data.code,response.data.delivery);return;}
        showErrors({[response.data.code]:MESSAGES[response.data.code]});return;
      }
      if(response.status===409&&response.data.code==='total_changed'&&response.data.quote){
        quote=response.data.quote;summary(quote);
        notice(quote.season?core.seasonText(quote.season)+' El total de tu pedido ahora es de '+money(quote.totalCents)+' MXN. Revisa el resumen y vuelve a continuar.':'El total de tu pedido cambió porque se actualizó un precio o el envío. Revisa el resumen y vuelve a continuar.');return;
      }
      if(response.status===409){stop('Tu carrito cambió: algún arreglo ya no está disponible o falta la zona de entrega.');return;}
      if(response.status===429){notice('Hiciste varios intentos seguidos. Espera unos minutos y vuelve a intentar.');return;}
      notice(response.status===0?'No pudimos guardar tu pedido. Revisa tu conexión e intenta de nuevo, o haz tu pedido por WhatsApp.':'Por ahora no podemos recibir tu pedido en línea. Intenta en unos minutos o haz tu pedido por WhatsApp.',{href:whatsapp('Hola, quiero hacer un pedido y la página no me dejó continuar.'),text:'Escribir por WhatsApp ↗',external:true});
    });

    // ---- Paso 2: pago ----
    function loadSdk(){
      return new Promise((resolve,reject)=>{
        if(window.ClipSDK){resolve();return;}
        const script=el('script',{src:SDK});script.addEventListener('load',()=>window.ClipSDK?resolve():reject(Error()));script.addEventListener('error',()=>reject(Error()));document.head.append(script);
      });
    }
    async function mountCard(){
      const holder=$('clip-card');holder.replaceChildren();card=null;
      if(order.clipKey==='demo'){
        // Solo con el servidor de ejemplo: elige el resultado del cobro simulado. No existe en producción.
        const select=el('select',{id:'demo-card','aria-describedby':'demo-card-hint'},[['tok_aprobada','Tarjeta aprobada'],['tok_rechazada','Tarjeta rechazada (fondos insuficientes)'],['tok_3ds','Tarjeta que pide verificación del banco'],['tok_perdida','Cobro sin respuesta (se verifica después)']].map(([value,text])=>el('option',{value,text})));
        holder.append(el('div',{class:'demo-card field'},[el('label',{for:'demo-card',text:'Tarjeta de ejemplo'}),select,el('span',{class:'hint',id:'demo-card-hint',text:'Modo de demostración: no se cobra nada.'})]));
        card={cardToken:async()=>({id:select.value})};return;
      }
      try{
        await loadSdk();
        const element=new window.ClipSDK(order.clipKey).element.create('Card',{locale:'es'});
        element.mount('clip-card');card=element;
      }catch{
        $('payment-error').textContent='No pudimos cargar el formulario de pago. Recarga la página; tu pedido queda guardado.';$('payment-submit').disabled=true;
      }
    }
    function showPayment(){
      summary(order.summary||{lines:[],subtotalCents:0,ivaCents:0,shippingCents:0,totalCents:order.totalCents,zone:''});
      $('payment-order').textContent=order.order;$('payment-total').textContent=money(order.totalCents)+' MXN';
      $('payment-submit').textContent='Pagar '+money(order.totalCents);$('payment-submit').disabled=false;$('payment-error').textContent='';
      step(2);mountCard();
    }
    function payBusy(on){busy=on;const button=$('payment-submit');button.disabled=on;button.setAttribute('aria-busy',String(on));button.textContent=on?'Procesando el pago…':'Pagar '+money(order.totalCents);$('payment-cancel').disabled=on;}
    $('payment-form').addEventListener('submit',async event=>{
      event.preventDefault();if(busy||!card)return;
      payBusy(true);$('payment-error').textContent='';clearNotice();
      let token;
      try{token=(await card.cardToken())?.id;if(!token)throw Error();}
      catch(error){
        payBusy(false);
        $('payment-error').textContent=error?.code==='CL2200'?'Revisa los datos de la tarjeta: hay algún campo incompleto o incorrecto.':'No pudimos leer los datos de la tarjeta. Revísalos e intenta de nuevo.';
        return;
      }
      // Sesión y navegador que el SDK entrega para el análisis de fraude de Clip; sin ellos el pago sigue igual.
      let prevention=null;
      try{const data=typeof card.preventionData==='function'?await card.preventionData():null;if(data&&typeof data.session_id==='string'&&typeof data.user_agent==='string')prevention={sessionId:data.session_id,userAgent:data.user_agent};}catch{}
      const response=await call('/api/pedidos/pago',{order:order.order,key:order.key,token,...(prevention?{prevention}:{})});
      payBusy(false);
      // Sin respuesta clara no se sabe si el cobro pasó: se consulta el estado, nunca se cobra de nuevo a ciegas.
      if(response.status===200)handle(response.data);
      else if(response.status===0||response.status>=500&&response.status!==503)wait();
      else if(response.status===503)$('payment-error').textContent='El pago en línea no está disponible en este momento. Tu pedido queda guardado; intenta en unos minutos o escríbenos por WhatsApp.';
      else if(response.status===429)$('payment-error').textContent='Hiciste varios intentos seguidos. Espera unos minutos y vuelve a intentar.';
      else if(response.status===409&&response.data.code==='date_unavailable'&&response.data.delivery){
        // El día o el horario se llenó entre el pedido y el pago. No hubo cobro: se elige otro con el mismo carrito.
        const {delivery}=response.data,slot=/^horario/.test(delivery.reason),other=slot?'otro horario':'otra fecha';
        store.clear();order=null;
        if(!quote){stop('No se hizo ningún cobro. '+core.deliveryText(delivery.reason,delivery.next,delivery.times),{href:'/pedido.html',text:'Elegir '+other});return;}
        summary(quote);step(1);notice('Tu '+(slot?'horario':'fecha')+' de entrega se llenó mientras pagabas. No se hizo ningún cobro: elige '+other+' y continúa.');refuseDay(slot?'time':'date',delivery);
      }
      else if(response.status===404||response.status===403){store.clear();stop('No encontramos este pedido. Empieza de nuevo desde tu carrito.');}
      else $('payment-error').textContent='No pudimos procesar el pago. Intenta de nuevo.';
    });
    $('payment-cancel').addEventListener('click',async()=>{
      if(busy)return;
      const response=await call('/api/pedidos/cancelar',{order:order.order,key:order.key});
      if(response.status===409){$('payment-error').textContent='Estamos verificando un pago de este pedido; no se puede cancelar ahora.';return;}
      store.clear();location.href='/carrito.html';
    });

    // ---- Verificación del banco (3D Secure) ----
    function trustedSecureUrl(value){
      try{
        const url=new URL(value),host=url.hostname.toLowerCase();
        if(api&&url.origin===new URL(api).origin&&order.clipKey==='demo')return url;
        return url.protocol==='https:'&&['payclip.com','payclip.io','clip.mx'].some(domain=>host===domain||host.endsWith('.'+domain))?url:null;
      }catch{return null;}
    }
    let secureOrigin='';
    function openSecure(value){
      const url=trustedSecureUrl(value);
      if(!url){wait();return;}
      secureOrigin=url.origin;frame.src=url.href;
      if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    }
    function closeSecure(){secureOrigin='';frame.removeAttribute('src');if(dialog.open)dialog.close();}
    window.addEventListener('message',event=>{
      // Solo se escucha al marco de verificación; el mensaje únicamente indica que terminó. El resultado se consulta al servidor.
      if(!secureOrigin||event.origin!==secureOrigin||event.source!==frame.contentWindow||!event.data||typeof event.data.paymentId!=='string')return;
      closeSecure();wait();
    });
    $('secure-close').addEventListener('click',()=>{closeSecure();wait();});
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeSecure();wait();});

    // ---- Estado y resultado ----
    async function check(){const response=await call('/api/pedidos/estado',{order:order.order,key:order.key});return response.status===200?response.data:response.status===404||response.status===403?{status:'desconocido'}:null;}
    function wait(){
      clearInterval(polling);let attempts=0;
      showResult('Estamos verificando tu pago…','No cierres esta página ni intentes pagar de nuevo. Esto puede tardar unos segundos.',[]);
      const tick=async()=>{
        attempts++;const state=await check();
        if(state&&state.status!=='verificando'){clearInterval(polling);handle(state);return;}
        if(attempts>=30){
          clearInterval(polling);
          showResult('Seguimos verificando tu pago','No intentes pagar de nuevo. Guarda tu número de pedido '+order.order+': en cuanto Clip confirme el resultado lo registramos. Si tienes dudas, escríbenos.',[{href:whatsapp('Hola, mi pedido '+order.order+' quedó en verificación de pago. ¿Me ayudan a confirmarlo?'),text:'Escribir por WhatsApp ↗',external:true},{action:()=>wait(),text:'Volver a consultar'}]);
        }
      };
      tick();polling=setInterval(tick,4000);
    }
    function showResult(title,text,actions){
      $('result-title').textContent=title;$('result-text').textContent=text;
      $('result-actions').replaceChildren(...actions.map((action,index)=>{
        if(action.action){const button=el('button',{type:'button',class:'btn'+(index?' secondary':''),text:action.text});button.addEventListener('click',action.action);return button;}
        return el('a',{href:action.href,class:'btn'+(index?' secondary':''),text:action.text,...(action.external?{target:'_blank',rel:'noopener noreferrer'}:{})});
      }));
      step(3);
    }
    // Enlace privado del pedido: la llave va después de «#» y no se envía a ningún servidor.
    const orderLink=()=>({href:'/mi-pedido.html#'+order.order+'.'+order.key,text:'Ver mi pedido'});
    // Pedido concretado: lo ya comprado sale del carrito y la siguiente compra empieza desde cero.
    function done(){if(!order.tracked){order.tracked=true;store.write(order);cart.update([]);try{sessionStorage.removeItem(DATE_KEY);}catch{}analytics?.track('purchase',{request_id:order.order},order.order);}}
    function handle(state){
      if(state.status==='pagado'){
        clearInterval(polling);closeSecure();done();
        showResult('¡Gracias! Tu pedido está pagado','Tu número de pedido es '+order.order+' por '+money(order.totalCents)+' MXN. '+(state.mailed?'Te enviamos la confirmación por correo; si no la ves, revisa la carpeta de spam. Te contactaremos para coordinar la entrega.':'Guárdalo: te contactaremos para coordinar la entrega.'),[{href:whatsapp('Hola, acabo de pagar el pedido '+order.order+' en la página.'),text:'Avisar por WhatsApp ↗',external:true},orderLink(),{href:'/index.html',text:'Volver al inicio'}]);
        return;
      }
      if(state.status==='requiere_3ds'&&state.url){clearInterval(polling);if(payment.hidden)showPayment();openSecure(state.url);return;}
      if(state.status==='rechazado'||state.status==='pendiente'){
        clearInterval(polling);closeSecure();
        if(payment.hidden)showPayment();
        if(state.status==='rechazado')$('payment-error').textContent=state.message||'Tu banco rechazó el pago. Intenta con otra tarjeta.';
        return;
      }
      if(state.status==='verificando'){wait();return;}
      // Ya pagado y con un estado que escribió la florería (en camino, entregado, reembolsado…): el detalle está en su enlace.
      if(!['vencido','cancelado','desconocido'].includes(state.status)||state.status==='cancelado'&&order.tracked){
        clearInterval(polling);closeSecure();done();
        showResult('Tu pedido '+order.order,'Consulta cómo va tu pedido en su página.',[orderLink(),{href:'/catalogo.html',text:'Explorar arreglos'}]);return;
      }
      // vencido, cancelado o pedido desconocido: se empieza de nuevo con el carrito intacto.
      clearInterval(polling);closeSecure();store.clear();
      showResult(state.status==='vencido'?'Tu pedido venció':'Este pedido ya no está activo',state.status==='vencido'?'Pasó más de una hora sin completar el pago y no se hizo ningún cobro. Tu carrito sigue guardado.':'No se hizo ningún cobro. Puedes empezar de nuevo desde tu carrito.',[{href:'/carrito.html',text:'Volver al carrito'}]);
    }

    // ---- Arranque ----
    let online=false,canPay=false;
    try{await window.FloristProducts();canPay=await window.FloristCheckout();online=Boolean(api)&&document.documentElement.dataset.catalogSource==='api';}catch{}
    if(!online||!canPay){stop('Por ahora no podemos cobrar en línea. Puedes enviar tu pedido por WhatsApp desde el carrito.');return;}

    const saved=store.read();
    if(saved){
      order=saved;
      const state=await check();
      // Un pedido ya pagado se muestra de nuevo, salvo que el cliente haya armado otro carrito.
      if(state&&!(saved.tracked&&cart.items().length)){
        if(state.status==='desconocido'){store.clear();order=null;}
        else{content.hidden=false;handle(state);return;}
      }else if(!state){stop('No pudimos consultar tu pedido '+saved.order+'. Revisa tu conexión y recarga la página.',{href:'/pedido.html',text:'Reintentar'});return;}
      else{store.clear();order=null;}
    }

    const items=cart.items();
    if(!items.length){stop('Tu carrito está vacío.',{href:'/catalogo.html',text:'Explorar arreglos'});return;}
    let zone='';try{zone=sessionStorage.getItem(ZONE_KEY)||'';}catch{}
    if(!zone||zone==='__otra'){stop('Elige tu zona de entrega en el carrito para calcular el envío.');return;}
    form.elements.date.min=core.localDate();form.elements.date.max=core.addDays(core.localDate(),90);
    let date='';try{date=sessionStorage.getItem(DATE_KEY)||'';}catch{}
    if(!validDay(date))date='';
    const [quoted,available]=await Promise.all([call('/api/carrito',{items,zone,...(date?{date}:{})}),loadDays()]);days=available;
    if(quoted.status!==200){stop('No pudimos calcular tu total. Revisa tu conexión e intenta de nuevo.',{href:'/pedido.html',text:'Reintentar'});return;}
    if(quoted.data.season?.priced===false){stop(core.deliveryText('temporada'));return;}
    if(!quoted.data.payable){stop('Tu carrito cambió: algún arreglo ya no está disponible o falta la zona de entrega.');return;}
    quote=quoted.data;summary(quote);
    form.elements.date.value=date;
    step(1);checkDay();
  });
})();
