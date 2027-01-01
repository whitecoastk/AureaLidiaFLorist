// Estado de un pedido a partir de su enlace privado: /mi-pedido.html#AL-…-….llave
// La llave va después de «#», así que nunca viaja en la dirección a ningún servidor. Se quita de la barra en cuanto
// carga la página y se recuerda solo en esta pestaña (sessionStorage): en un dispositivo compartido no queda guardada.
(function(){
  'use strict';
  const core=window.FloristCore,config=window.FLORIST_CONFIG,SAVED='aurea-my-order-v1';
  const session={
    read(){try{const saved=JSON.parse(sessionStorage.getItem(SAVED));return saved&&/^AL-\d{6}-[A-Z0-9]{4}$/.test(saved.order)&&/^[a-f0-9]{64}$/.test(saved.key)?{order:saved.order,key:saved.key}:null;}catch{return null;}},
    write(value){try{sessionStorage.setItem(SAVED,JSON.stringify(value));}catch{}},
    clear(){try{sessionStorage.removeItem(SAVED);}catch{}},
  };
  // Lee la llave del enlace y limpia la dirección. invalid: había algo, pero no es un enlace completo.
  function take(){
    const hash=location.hash;if(!hash||hash==='#'||hash==='#contenido')return {};
    const match=hash.match(/^#(AL-\d{6}-[A-Z0-9]{4})\.([a-f0-9]{64})$/);
    history.replaceState(null,'',location.pathname+location.search);
    if(!match)return {invalid:true};
    const link={order:match[1],key:match[2]};session.write(link);return {link};
  }
  let arrived=take(),current=null;

  document.addEventListener('DOMContentLoaded',()=>{
    const $=id=>document.getElementById('my-order'+(id?'-'+id:''));
    const card=$(''),loading=$('loading'),noticeBox=$('notice');if(!card)return;
    const float=document.querySelector('.contact-float');if(float)float.hidden=true; // La página ya tiene su botón de WhatsApp.
    const money=cents=>core.money(cents/100);
    let api='';try{api=core.apiBaseUrl(config.api?.baseUrl);}catch{}
    const el=(tag,props={},children=[])=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(props)){if(key==='text')node.textContent=value;else node.setAttribute(key,value);}node.append(...children);return node;};
    const whatsapp=text=>core.whatsappUrl(config.whatsapp,text);

    function notice(text,{retry=false,contact=true}={}){
      const actions=[];
      if(retry){const button=el('button',{type:'button',class:'btn',text:'Reintentar'});button.addEventListener('click',()=>show());actions.push(button);}
      if(contact)actions.push(el('a',{href:whatsapp('Hola, quiero consultar el estado de mi pedido'+(current?' '+current.order:'')+'.'),class:'btn'+(retry?' secondary':''),target:'_blank',rel:'noopener noreferrer',text:'Escribir por WhatsApp ↗'}));
      noticeBox.replaceChildren(el('p',{text}),...(actions.length?[el('div',{class:'actions'},actions)]:[]));
      loading.hidden=true;card.hidden=true;noticeBox.hidden=false;
    }
    function empty(){
      for(const id of ['number','status','text','delivery','time','recipient','subtotal','iva','shipping','total'])$(id).textContent='';
      $('items').replaceChildren();
    }
    function render(data){
      $('number').textContent=data.order;$('status').textContent=data.label;$('text').textContent=data.text;
      $('delivery').textContent=data.delivery;$('time').textContent=data.time;$('recipient').textContent=data.recipient;
      $('items').replaceChildren(...data.items.map(item=>el('li',{text:(item.quantity?item.quantity+' × ':'')+item.name})));
      const labels=core.amountLabels(data);
      $('subtotal-label').textContent=labels.products;$('iva-label').textContent=labels.tax;$('iva-row').hidden=!labels.tax;
      $('subtotal').textContent=money(data.subtotalCents);$('iva').textContent=money(data.ivaCents);
      $('shipping').textContent=data.shippingCents===0?'Sin costo':money(data.shippingCents);$('total').textContent=money(data.totalCents)+' MXN';
      $('whatsapp').href=whatsapp('Hola, tengo una duda sobre mi pedido '+data.order+'.');
      loading.hidden=true;noticeBox.hidden=true;card.hidden=false;
    }

    async function show({focus=false}={}){
      if(!current){
        notice(arrived.invalid?'El enlace está incompleto. Ábrelo de nuevo desde el correo de confirmación de tu pedido.':'Para ver tu pedido, abre el enlace que viene en tu correo de confirmación.');
        return;
      }
      if(!api){notice('Por ahora no podemos consultar tu pedido en línea. Escríbenos y te decimos cómo va.');return;}
      const asked=current,refresh=$('refresh');refresh.disabled=true;if(card.hidden){noticeBox.hidden=true;loading.hidden=false;}
      let status=0,data=null;
      try{
        const response=await fetch(api+'/api/pedidos/ver',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(asked),signal:AbortSignal.timeout(20000)});
        status=response.status;data=await response.json();
      }catch{}
      refresh.disabled=false;
      if(asked!==current)return; // Se cerró o se abrió otro pedido mientras tanto.
      if(status===200&&data&&Array.isArray(data.items)){render(data);if(focus)$('status').focus();return;}
      empty();
      if([400,403,404].includes(status)){session.clear();notice('Este enlace no es válido o el pedido ya no existe. Ábrelo de nuevo desde el correo de confirmación.');current=null;return;}
      notice(status===429?'Consultaste este pedido varias veces seguidas. Espera un momento y vuelve a intentar.':status===0?'No pudimos consultar tu pedido. Revisa tu conexión y vuelve a intentar.':'No pudimos consultar tu pedido en este momento. Intenta en unos minutos.',{retry:true});
    }

    $('refresh').addEventListener('click',()=>show({focus:true}));
    $('forget').addEventListener('click',()=>{current=null;arrived={};session.clear();empty();notice('Listo, cerramos tu pedido en este dispositivo. Para volver a verlo, abre el enlace de tu correo.',{contact:false});});
    // Otro enlace abierto en esta misma pestaña solo cambia lo que va después de «#», sin recargar la página.
    window.addEventListener('hashchange',()=>{const next=take();if(!next.link&&!next.invalid)return;arrived=next;current=next.link||null;empty();card.hidden=true;return show();});
    current=arrived.link||(arrived.invalid?null:session.read());
    return show();
  });
})();
