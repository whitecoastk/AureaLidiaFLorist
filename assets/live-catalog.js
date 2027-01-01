(function(){
  'use strict';
  const core=window.FloristCore,view=window.FloristCatalogView,config=window.FLORIST_CONFIG;
  let pending,zones=[],seasons=[],checkout=false,api='';
  try{api=core.apiBaseUrl(config.api?.baseUrl);}catch{}
  // Zonas de entrega con tarifa; solo existen cuando responde el servidor de la tienda.
  window.FloristZones=()=>window.FloristProducts().then(()=>zones,()=>[]);
  // true cuando el servidor puede cobrar en línea; sin él, el carrito termina en WhatsApp.
  window.FloristCheckout=()=>window.FloristProducts().then(()=>checkout,()=>false);
  window.FloristProducts=()=>pending||(pending=(async()=>{
    const r=await fetch('/data/catalog.json',{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('No fue posible leer el catálogo.');
    const backup=core.validateProducts(await r.json());
    const fallback=()=>{
      zones=[];seasons=[];checkout=false;document.documentElement.dataset.catalogSource='backup';document.dispatchEvent(new CustomEvent('florist:catalog-fallback'));
      return backup.map(p=>({...p,buyable:false,availability:p.availability==='unavailable'?'unavailable':'confirm'}));
    };
    if(api){
      // El servidor lee la hoja privada; el navegador nunca habla con Google ni recibe credenciales.
      try{
        const response=await fetch(api+'/api/catalogo',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw Error('Servidor no disponible.');
        const data=await response.json(),products=core.validateProducts(data.products);
        if(!products.length)throw Error('Catálogo vacío.');
        zones=(Array.isArray(data.zones)?data.zones:[]).filter(z=>z&&typeof z.name==='string'&&z.name.trim()&&z.name.length<=100&&Number.isInteger(z.feeCents)&&z.feeCents>=0).map(z=>({name:z.name,feeCents:z.feeCents}));
        seasons=(Array.isArray(data.seasons)?data.seasons:[]).filter(s=>s&&typeof s.name==='string'&&core.isDay(s.from)&&core.isDay(s.to));
        const stale=data.stale===true;checkout=data.checkout===true&&!stale;
        document.documentElement.dataset.catalogSource=stale?'api-stale':'api';
        if(stale)document.dispatchEvent(new CustomEvent('florist:catalog-fallback'));
        // Solo el servidor decide qué se puede comprar; con una copia vencida, nada.
        return products.map(p=>({...p,buyable:!stale&&p.buyable===true}));
      }catch{return fallback();}
    }
    if(!config.sheet?.enabled)return backup;
    // Misma tasa que la copia estática y el servidor: con 0, el precio de la hoja ya es el final.
    // Las variaciones vienen de la copia estática, que ya la lleva aplicada.
    const rate=Number.isFinite(config.pricing?.ivaRate)?config.pricing.ivaRate:0;
    const withIva=p=>p.priceType==='quote'||!Number.isFinite(p.price)?p:{...p,price:core.taxedCents(core.toCents(p.price),rate)/100};
    try{const products=(await window.FloristSheet.load(config.sheet,backup)).map(withIva);document.documentElement.dataset.catalogSource='google-sheets';return products;}
    catch{return fallback();}
  })().catch(error=>{pending=null;document.dispatchEvent(new CustomEvent('florist:catalog-fallback'));throw error;}));
  document.addEventListener('florist:catalog-fallback',()=>{
    if(document.getElementById('catalog-retry'))return;
    const main=document.getElementById('contenido'),notice=document.createElement('div'),retry=document.createElement('button');notice.className='wrap notice';notice.setAttribute('role','status');notice.textContent='No pudimos consultar el catálogo vigente. Si ves arreglos de respaldo, pregunta por disponibilidad y precio. ';
    retry.id='catalog-retry';retry.type='button';retry.className='btn secondary';retry.textContent='Volver a consultar catálogo';retry.addEventListener('click',()=>location.reload());notice.append(retry);main.prepend(notice);
  });
  document.addEventListener('DOMContentLoaded',async()=>{
    const grid=document.getElementById('products-grid'),home=document.getElementById('home-products'),existing=document.querySelector('.product-layout'),generic=document.getElementById('live-product');
    if(!grid&&!home&&!existing&&!generic)return;
    if(grid){grid.setAttribute('aria-busy','true');document.getElementById('results-count').textContent='Consultando catálogo…';}
    const id=generic?new URLSearchParams(location.search).get('arreglo'):existing?.querySelector('[data-view-product]')?.dataset.viewProduct;
    // La página de personalización también tiene dos columnas, pero no es una ficha.
    if(existing&&!id&&!grid&&!home&&!generic)return;
    // No permitir pedir una referencia mientras se comprueba el estado en la hoja.
    if(existing){existing.querySelectorAll('#product-request').forEach(a=>{a.removeAttribute('href');a.setAttribute('aria-disabled','true');a.textContent='Consultando disponibilidad…';});}
    try{
      const products=await window.FloristProducts(),published=products.filter(p=>p.status==='published');
      const notices=document.getElementById('season-notices');
      if(notices&&checkout&&seasons.length){
        notices.replaceChildren(...seasons.map(season=>{const line=document.createElement('p');line.textContent=core.seasonNotice(season,core.localDate());return line;}));notices.hidden=false;
      }
      if(grid)grid.innerHTML=published.map(p=>view.card(p,config,'h2')).join('');
      if(home){const featured=published.filter(p=>p.featured);home.innerHTML=(featured.length?featured:published).slice(0,6).map(p=>view.card(p,config)).join('');}
      if(existing||generic){
        // La foto llega animada desde la tarjeta; reemplazar la ficha a media transición la cancela.
        await window.FloristEntrada?.finished.catch(()=>{});
        const p=published.find(p=>p.id===id),target=generic||existing.parentElement;
        if(!p){target.innerHTML='<h1>Este arreglo ya no está publicado.</h1><a class="btn" href="/catalogo.html">Volver al catálogo</a>';return;}
        const dedication=existing?.querySelector('#product-dedication')?.value||'',chosen=existing?.querySelector('[name="product-variant"]:checked')?.value;
        if(existing)existing.outerHTML=view.product(p,config);else generic.innerHTML=view.product(p,config);
        if(dedication&&document.getElementById('product-dedication'))document.getElementById('product-dedication').value=dedication;
        const selected=p.variations.find(v=>v.id===chosen);
        if(selected&&core.canRequest(p)){
          document.querySelectorAll('[name="product-variant"]').forEach(input=>input.checked=input.value===selected.id);
          document.getElementById('product-price').textContent=core.priceLabel(selected);document.getElementById('product-request').href=view.request(p)+'&variacion='+encodeURIComponent(selected.id);
        }
        document.title=p.name+' | Áurea Lidia';
        for(const selector of ['meta[name="description"]','meta[property="og:description"]'])document.querySelector(selector)?.setAttribute('content',p.description||'Arreglo floral bajo pedido. Consulta disponibilidad, precio final y entrega.');
        document.querySelector('meta[property="og:title"]')?.setAttribute('content',document.title);
        document.querySelector('meta[property="og:image"]')?.setAttribute('content',new URL(p.images[0].startsWith('resources/')?'/'+p.images[0]:p.images[0],location.origin).href);
        const schema=document.querySelector('script[type="application/ld+json"]');
        if(schema){
          const updated={'@context':'https://schema.org','@type':'Product',name:p.name,sku:p.id,description:p.description,image:p.images.map(image=>new URL(image.startsWith('resources/')?'/'+image:image,location.origin).href),brand:{'@type':'Brand',name:config.name},...(p.priceType==='fixed'?{offers:{'@type':'Offer',price:p.price,priceCurrency:'MXN'}}:{})};
          let previous;try{previous=JSON.parse(schema.textContent);}catch{}
          // Conservar BreadcrumbList y los identificadores de la ficha estática al refrescarla.
          schema.textContent=JSON.stringify(Array.isArray(previous?.['@graph'])?{...previous,'@graph':previous['@graph'].map(node=>node['@type']==='Product'?{...updated,...(node['@id']?{'@id':node['@id']}:{}),...(node.url?{url:node.url}:{})}:node)}:updated);
        }
        const track=()=>window.FloristAnalytics.track('view_item',{item_id:p.id,item_name:p.name},p.id);track();document.addEventListener('florist:analytics-ready',track);
      }
    }catch{
      if(generic)generic.innerHTML='<h1>No pudimos cargar este arreglo.</h1><a class="btn" href="/catalogo.html">Volver al catálogo</a>';
    }finally{window.FloristAnalytics.propagate();if(grid)grid.setAttribute('aria-busy','false');}
  });
  document.addEventListener('click',e=>{
    const link=e.target.closest('[data-select-item]');if(link)window.FloristAnalytics.track('select_item',{item_id:link.dataset.selectItem,item_list_name:'catalogo'},link.dataset.selectItem);
    const thumb=e.target.closest('[data-live-image]');if(thumb){const image=document.querySelector('.product-image img');image.removeAttribute('srcset');image.removeAttribute('sizes');image.src=thumb.dataset.liveImage;document.querySelectorAll('[data-live-image]').forEach(b=>b.setAttribute('aria-pressed',String(b===thumb)));}
  });
})();
