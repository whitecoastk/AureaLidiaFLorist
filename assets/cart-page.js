// Página del carrito. Nunca calcula importes: muestra lo que responde POST /api/carrito.
(function(){
  'use strict';
  const core=window.FloristCore,cart=window.FloristCart,view=window.FloristCatalogView,config=window.FLORIST_CONFIG;
  document.addEventListener('DOMContentLoaded',async()=>{
    const content=document.getElementById('cart-content');if(!content||!cart)return;
    const $=id=>document.getElementById(id);
    const els={notice:$('cart-notice'),loading:$('cart-loading'),empty:$('cart-empty'),lines:$('cart-lines'),title:$('cart-lines-title'),zone:$('cart-zone'),zoneField:$('cart-zone').closest('.field'),zoneHelp:$('cart-zone-help'),date:$('cart-date'),dateField:$('cart-date').closest('.field'),dateNote:$('cart-date-note'),totals:$('cart-totals'),whatsapp:$('cart-whatsapp')};
    const OTHER='__otra',ZONE_KEY='aurea-cart-zone',DATE_KEY='aurea-cart-date';
    // El resumen ya ofrece WhatsApp; el botón flotante taparía los importes.
    const float=document.querySelector('.contact-float');if(float)float.hidden=true;
    const money=cents=>core.money(cents/100);
    let api='';try{api=core.apiBaseUrl(config.api?.baseUrl);}catch{}
    let controller=null,online=false,ownChange=false,canPay=false,days=null,choose=null;
    const catalog=new Map();

    const el=(tag,props={},children=[])=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(props)){if(key==='text')node.textContent=value;else if(key==='class')node.className=value;else node.setAttribute(key,value);}node.append(...children);return node;};
    const whatsapp=text=>core.whatsappUrl(config.whatsapp,text);
    const plainMessage=()=>['Hola, quisiera pedir estos arreglos de Áurea Lidia:','',...cart.items().map(item=>'• '+item.quantity+' × '+(catalog.get(item.id)?.name||'Arreglo ref. '+item.id)),'','Solicito confirmar disponibilidad, precio, entrega y forma de pago.'].join('\n');

    function notice(text,{retry=false}={}){
      els.notice.replaceChildren(document.createTextNode(text+' '));
      if(retry){const button=el('button',{type:'button',class:'btn secondary',text:'Reintentar'});button.addEventListener('click',()=>quote());els.notice.append(button);}
      els.notice.hidden=false;
    }
    function showEmpty(){content.hidden=true;els.loading.hidden=true;els.empty.hidden=false;}
    function change(next){ownChange=true;cart.update(next);ownChange=false;}

    function imageSource(image){
      const safe=core.safeImage(image||'');if(!safe)return '';
      if(!safe.startsWith('resources/'))return core.deliveryImage(safe,200);
      return '/'+(config.images?.[safe]?.[0]?.src||safe);
    }
    // lines: [{id,name,image,quantity,unitCents?,lineCents?}]
    function renderLines(lines){
      els.lines.replaceChildren(...lines.map(line=>{
        const product=catalog.get(line.id),href=product&&view?view.detail(product,config):'/catalogo.html',src=imageSource(line.image||product?.images?.[0]);
        const minus=el('button',{type:'button',class:'qty-button','data-action':'dec','data-id':line.id,'aria-label':'Quitar una pieza de '+line.name,text:'−'});
        const plus=el('button',{type:'button',class:'qty-button','data-action':'inc','data-id':line.id,'aria-label':'Agregar una pieza de '+line.name,text:'+'});
        if(line.quantity>=cart.MAX_QUANTITY)plus.disabled=true;
        const remove=el('button',{type:'button',class:'inline-link','data-action':'remove','data-id':line.id,'aria-label':'Quitar '+line.name+' del carrito',text:'Quitar'});
        return el('li',{class:'cart-line','data-id':line.id},[
          src?el('img',{class:'cart-thumb',src,alt:'',width:'96',height:'96',loading:'lazy',decoding:'async'}):el('span',{class:'cart-thumb','aria-hidden':'true'}),
          el('div',{class:'cart-line-body'},[
            el('h3',{class:'cart-line-title'},[el('a',{href,text:line.name})]),
            el('p',{class:'micro',text:Number.isInteger(line.unitCents)?money(line.unitCents)+' MXN c/u · IVA incluido':'Precio por confirmar'}),
            el('div',{class:'cart-line-controls'},[
              el('div',{class:'qty',role:'group','aria-label':'Cantidad de '+line.name},[minus,el('span',{class:'qty-value','aria-live':'off',text:String(line.quantity)}),plus]),
              remove]),
          ]),
          el('p',{class:'cart-line-total',text:Number.isInteger(line.lineCents)?money(line.lineCents):'—'}),
        ]);
      }));
    }
    const chosenDay=()=>{const value=els.date.value;return core.isDay(value)&&value>=els.date.min&&value<=els.date.max?value:'';};
    // Explica la fecha elegida: temporada, día lleno o fuera de rango. Devuelve '' si con ella se puede continuar, o qué falta elegir.
    function renderDay(result){
      const date=chosenDay(),problem=date?core.deliveryProblem(days,{date}):null,season=result?.season;
      const text=els.date.value&&!date?'Elige una fecha a partir de hoy y dentro de los próximos 90 días.':problem?.text||(season?(season.priced?core.seasonText(season):core.deliveryText('temporada')):'');
      els.dateNote.textContent=text;els.dateNote.hidden=!text;
      return !els.date.value?'el día':!date||problem?'otro día':'';
    }
    function renderTotals(result){
      const set=(id,text)=>{$(id).textContent=text;},show=cents=>Number.isInteger(cents)?money(cents):'Por confirmar';
      const day=renderDay(result),unpriced=result?.season?.priced===false;
      els.whatsapp.textContent=unpriced?'Pedir precio por WhatsApp ↗':'Enviar pedido por WhatsApp ↗';
      if(!result){for(const id of ['cart-subtotal','cart-iva','cart-shipping','cart-total'])set(id,'—');els.whatsapp.href=whatsapp(plainMessage());choose=null;$('cart-checkout').hidden=true;els.whatsapp.classList.remove('secondary');return;}
      const labels=core.amountLabels(result);
      set('cart-subtotal-label',labels.products);set('cart-iva-label',labels.tax);$('cart-iva-row').hidden=!labels.tax;
      set('cart-subtotal',show(result.subtotalCents));set('cart-iva',show(result.ivaCents));
      set('cart-shipping',result.zoneKnown?(result.shippingCents===0?'Sin costo':money(result.shippingCents)):els.zone.value===OTHER?'Por cotizar':'Elige tu zona');
      set('cart-total',show(result.totalCents)+(unpriced?'':' MXN'));
      els.whatsapp.href=whatsapp(cart.message(result,core.money,chosenDay()?core.dayName(chosenDay()):''));
      // Con pago en línea disponible, día elegido y carrito pagable, el paso principal es continuar; WhatsApp queda como alternativa.
      const ready=canPay&&result.payable===true&&!day&&!unpriced;
      // Si solo falta el día o la zona, el pago con tarjeta sigue a la vista: el botón lleva a elegirlos. Antes parecía que solo había WhatsApp.
      const missing=canPay&&!ready&&!unpriced&&!result.stale&&!result.removed.length&&els.zone.value!==OTHER?[day,!result.zoneKnown&&(day?'la zona':'tu zona')].filter(Boolean).join(' y '):'';
      const offer=ready||Boolean(missing);choose=missing?(day?els.date:els.zone):null;
      $('cart-checkout').hidden=!offer;els.whatsapp.classList.toggle('secondary',offer);
      $('cart-checkout').textContent=missing?'Elige '+missing+' para pagar con tarjeta':'Continuar con mi pedido';
      $('cart-note').textContent='Importes en pesos mexicanos, calculados con el catálogo vigente. '+(ready?'Pagarás con tarjeta en el siguiente paso.':missing?'Elige '+missing+' de entrega para pagar con tarjeta.':'En esta página todavía no se realiza ningún cobro.');
    }

    async function quote(focus){
      const items=cart.items();if(!items.length){showEmpty();return;}
      controller?.abort();const current=controller=new AbortController();
      const timer=setTimeout(()=>current.abort(),12000);
      els.totals.setAttribute('aria-busy','true');
      const zone=els.zone.value&&els.zone.value!==OTHER?els.zone.value:null,date=chosenDay();
      try{
        const response=await fetch(api+'/api/carrito',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify({items,...(zone?{zone}:{}),...(date?{date}:{})}),signal:current.signal});
        if(current!==controller)return;
        if(response.status===429)throw Object.assign(Error(),{friendly:'Hiciste muchos cambios seguidos. Espera un minuto y vuelve a intentar.'});
        if(!response.ok)throw Error();
        const result=await response.json();
        if(!Array.isArray(result.lines)||!Array.isArray(result.removed)||!Number.isInteger(result.totalCents)&&result.season?.priced!==false)throw Error();
        if(result.removed.length){
          change(cart.items().filter(item=>!result.removed.some(gone=>gone.id===item.id)));
          notice('Actualizamos tu carrito: '+result.removed.map(gone=>'«'+(gone.name||catalog.get(gone.id)?.name||'un arreglo')+'» '+cart.reason(gone.reason)).join('; ')+'.');
        }else if(result.stale)notice('Estamos actualizando el catálogo. El total puede cambiar; vuelve a intentar en un momento.',{retry:true});
        else{els.notice.hidden=true;els.notice.replaceChildren();}
        if(!result.lines.length){showEmpty();return;}
        renderLines(result.lines);renderTotals(result);
        const target=focus&&els.lines.querySelector('[data-id="'+CSS.escape(focus.id)+'"] [data-action="'+focus.action+'"]:not(:disabled)');
        if(focus)(target||els.title).focus();
      }catch(error){
        if(current!==controller)return;
        // Sin respuesta del servidor no se muestra ningún importe calculado en el navegador.
        renderLines(items.map(item=>({id:item.id,name:catalog.get(item.id)?.name||'Arreglo ref. '+item.id,quantity:item.quantity})));renderTotals(null);
        notice(error.friendly||'No pudimos calcular tu total. Revisa tu conexión y vuelve a intentar.',{retry:true});
      }finally{
        clearTimeout(timer);
        if(current===controller)els.totals.setAttribute('aria-busy','false');
      }
    }

    els.lines.addEventListener('click',event=>{
      const button=event.target.closest('[data-action]');if(!button)return;
      const id=button.dataset.id,action=button.dataset.action,item=cart.items().find(entry=>entry.id===id);if(!item)return;
      change(cart.setQuantity(cart.items(),id,action==='remove'?0:item.quantity+(action==='inc'?1:-1)));
      if(online)quote({id,action});else offline();
    });
    $('cart-checkout').addEventListener('click',event=>{
      if(!choose)return;
      event.preventDefault();choose.setAttribute('aria-invalid','true');choose.scrollIntoView({block:'center'});choose.focus();
    });
    els.date.addEventListener('change',()=>{
      els.date.removeAttribute('aria-invalid');
      try{if(chosenDay())sessionStorage.setItem(DATE_KEY,chosenDay());else sessionStorage.removeItem(DATE_KEY);}catch{}
      quote();
    });
    els.zone.addEventListener('change',()=>{
      els.zone.removeAttribute('aria-invalid');
      try{sessionStorage.setItem(ZONE_KEY,els.zone.value);}catch{}
      els.zoneHelp.hidden=els.zone.value!==OTHER;
      quote();
    });
    document.addEventListener('florist:cart-changed',()=>{if(ownChange)return;if(online)quote();else offline();});

    // Sin servidor o con catálogo de respaldo: el carrito se puede revisar y enviar por WhatsApp, sin importes.
    function offline(){
      const items=cart.items();if(!items.length){showEmpty();return;}
      els.loading.hidden=true;els.empty.hidden=true;content.hidden=false;els.zoneField.hidden=true;els.dateField.hidden=true;
      renderLines(items.map(item=>({id:item.id,name:catalog.get(item.id)?.name||'Arreglo ref. '+item.id,quantity:item.quantity})));renderTotals(null);
      notice('Por ahora no podemos calcular tu total en línea. Envíanos tu pedido por WhatsApp y te confirmamos precio y entrega.');
    }

    // Días llenos, cerrados o de temporada sin precio. Si no se pueden consultar, decide el servidor.
    async function loadDays(){
      try{const response=await fetch(api+'/api/entregas',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});return response.ok?core.deliveryView(await response.json()):null;}catch{return null;}
    }
    let zones=[];
    try{for(const product of await window.FloristProducts())catalog.set(product.id,product);zones=await window.FloristZones();canPay=await window.FloristCheckout();}catch{}
    online=Boolean(api)&&document.documentElement.dataset.catalogSource==='api';
    if(!cart.items().length){showEmpty();return;}
    if(!online){offline();return;}
    for(const zone of zones)els.zone.append(el('option',{value:zone.name,text:zone.name+' — '+(zone.feeCents===0?'sin costo':money(zone.feeCents))}));
    els.zone.append(el('option',{value:OTHER,text:'Mi zona no aparece'}));
    try{const saved=sessionStorage.getItem(ZONE_KEY);if(saved&&[...els.zone.options].some(option=>option.value===saved))els.zone.value=saved;}catch{}
    if(canPay)days=await loadDays();
    els.date.min=days?.today||core.localDate();els.date.max=days?.last||core.addDays(els.date.min,90);
    try{els.date.value=sessionStorage.getItem(DATE_KEY)||'';if(!chosenDay())els.date.value='';}catch{}
    els.zoneHelp.hidden=els.zone.value!==OTHER;
    els.loading.hidden=true;els.empty.hidden=true;content.hidden=false;
    await quote();
  });
})();
