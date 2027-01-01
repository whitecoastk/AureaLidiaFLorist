// Carrito del navegador: guarda solo ids y cantidades. Precios, IVA, envío y total los calcula el servidor.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.FloristCart=api;api.start(root);}
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const KEY='aurea-cart-v2',MAX_LINES=20,MAX_QUANTITY=10;
  const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id);

  // Acepta únicamente {id, quantity} válidos; cualquier otro dato guardado se descarta.
  function clean(list){
    const seen=new Set(),result=[];
    for(const entry of Array.isArray(list)?list:[]){
      if(result.length>=MAX_LINES)break;
      if(!entry||typeof entry!=='object'||!validId(entry.id)||seen.has(entry.id)||!Number.isInteger(entry.quantity)||entry.quantity<1)continue;
      seen.add(entry.id);result.push({id:entry.id,quantity:Math.min(entry.quantity,MAX_QUANTITY)});
    }
    return result;
  }
  function parse(raw){try{return clean(JSON.parse(raw));}catch{return [];}}
  function add(items,id,quantity=1){
    if(!validId(id)||!Number.isInteger(quantity)||quantity<1)return items;
    const existing=items.find(item=>item.id===id);
    if(existing)return existing.quantity>=MAX_QUANTITY?items:items.map(item=>item.id===id?{id,quantity:Math.min(MAX_QUANTITY,item.quantity+quantity)}:item);
    if(items.length>=MAX_LINES)return items;
    return [...items,{id,quantity:Math.min(MAX_QUANTITY,quantity)}];
  }
  function setQuantity(items,id,quantity){
    if(!Number.isInteger(quantity)||quantity<=0)return items.filter(item=>item.id!==id);
    return items.map(item=>item.id===id?{id,quantity:Math.min(MAX_QUANTITY,quantity)}:item);
  }
  const count=items=>items.reduce((total,item)=>total+item.quantity,0);
  function load(storage){try{return parse(storage.getItem(KEY));}catch{return [];}}
  function save(storage,items){try{storage.setItem(KEY,JSON.stringify(clean(items)));return true;}catch{return false;}}

  const reasons={unavailable:'no está disponible por ahora',not_found:'ya no está en el catálogo',not_buyable:'se confirma por WhatsApp antes de venderse'};
  const reason=code=>reasons[code]||'ya no se puede comprar en línea';

  // Resumen para enviar el carrito por WhatsApp. Usa los importes que devolvió el servidor; una fecha sin precio no los trae.
  function message(quote,money,day=''){
    const priced=Number.isInteger(quote.totalCents);
    const pesos=cents=>money(cents/100);
    return ['Hola, quisiera pedir estos arreglos de Áurea Lidia:','',
      ...quote.lines.map(line=>'• '+line.quantity+' × '+line.name+(priced?' — '+pesos(line.lineCents):'')),'',
      ...(day?['Día de entrega: '+day]:[]),
      'Zona de entrega: '+(quote.zone||'por confirmar'),
      'Envío: '+(quote.shippingCents===null||quote.shippingCents===undefined?'por cotizar':quote.shippingCents===0?'sin costo':pesos(quote.shippingCents)),
      'Total: '+(priced?pesos(quote.totalCents)+' MXN'+(quote.zone?'':' (sin envío)'):'por confirmar'),
      '',priced?'Precios con IVA incluido según la web. Solicito confirmar disponibilidad, entrega y forma de pago.':'La página todavía no tiene precio para esa fecha. ¿Me dicen el precio y si hay disponibilidad?'].join('\n');
  }

  let items=[],storage,win;
  function start(root){
    win=root;const document=root.document;if(!document)return;
    try{storage=root.localStorage;}catch{storage=undefined;}
    items=load(storage);
    document.addEventListener('DOMContentLoaded',()=>{
      refresh();
      let live=document.getElementById('cart-status');
      if(!live){live=document.createElement('div');live.id='cart-status';live.className='sr-only';live.setAttribute('role','status');live.setAttribute('aria-live','polite');document.body.append(live);}
    });
    document.addEventListener('click',event=>{
      const button=event.target?.closest?.('[data-add-to-cart]');if(!button)return;
      const name=button.dataset.productName||'El arreglo',before=count(items),added=addItem(button.dataset.addToCart);
      const status=document.getElementById('cart-status');
      if(added&&count(items)>before){
        button.textContent='Agregado ✓';button.classList.add('is-added');
        root.setTimeout(()=>{button.textContent='Agregar otro';button.classList.remove('is-added');},1600);
        if(status)status.textContent=name+' se agregó a tu carrito. Llevas '+count(items)+(count(items)===1?' arreglo.':' arreglos.');
      }else if(status)status.textContent=items.some(item=>item.id===button.dataset.addToCart)?'Ya tienes el máximo de '+MAX_QUANTITY+' piezas de este arreglo.':'Tu carrito ya tiene el máximo de '+MAX_LINES+' arreglos distintos.';
    });
    // Otra pestaña cambió el carrito.
    root.addEventListener('storage',event=>{if(event.key===KEY){items=parse(event.newValue);refresh();announce();}});
  }
  function refresh(){
    const document=win?.document;if(!document)return;
    const link=document.querySelector('.cart-link'),badge=document.getElementById('cart-count'),total=count(items);
    if(link){
      // El carrito solo existe cuando hay servidor de tienda configurado.
      link.hidden=!win.FLORIST_CONFIG?.api?.baseUrl;
      link.setAttribute('aria-label',total?'Carrito, '+total+(total===1?' arreglo':' arreglos'):'Carrito vacío');
    }
    if(badge){
      const previous=Number(badge.textContent)||0;badge.textContent=String(total);badge.hidden=total===0;
      if(total>previous&&badge.classList){badge.classList.remove('is-bumped');void badge.offsetWidth;badge.classList.add('is-bumped');}
    }
    // Enlaces que solo sirven con el servidor de la tienda (por ejemplo, cotizar con una foto).
    if(win.FLORIST_CONFIG?.api?.baseUrl&&document.querySelectorAll)for(const link of document.querySelectorAll('[data-needs-api]'))link.hidden=false;
  }
  function announce(){try{win.document.dispatchEvent(new win.CustomEvent('florist:cart-changed'));}catch{try{win.document.dispatchEvent(new CustomEvent('florist:cart-changed'));}catch{}}}
  // Si el almacenamiento está bloqueado, el carrito sigue funcionando en memoria durante la visita.
  function update(next){items=clean(next);const saved=save(storage,items);refresh();announce();return saved;}
  function addItem(id,quantity=1){const next=add(items,id,quantity);const changed=next!==items;if(changed)update(next);return changed;}

  return {KEY,MAX_LINES,MAX_QUANTITY,parse,add,setQuantity,count,load,save,message,reason,start,items:()=>items.map(item=>({...item})),update,addItem};
});
