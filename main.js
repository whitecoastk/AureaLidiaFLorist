(function(){
  'use strict';
  const core=window.FloristCore,analytics=window.FloristAnalytics;
  let productsPromise;
  window.FloristProducts=window.FloristProducts||(()=>productsPromise||(productsPromise=fetch('/data/catalog.json').then(r=>{if(!r.ok)throw Error('No fue posible leer el catálogo.');return r.json();}).then(core.validateProducts)));
  document.addEventListener('DOMContentLoaded',()=>{
    const toggle=document.getElementById('menu-toggle'),menu=document.getElementById('nav-links');
    if(document.getElementById('order-form'))document.querySelector('.contact-float').hidden=true;
    toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));menu.classList.toggle('open',open);});
    document.addEventListener('keydown',e=>{if(e.key==='Escape' && toggle.getAttribute('aria-expanded')==='true'){toggle.setAttribute('aria-expanded','false');menu.classList.remove('open');toggle.focus();}});
    // El carrito legado incluía datos personales sin caducidad. Retirar esa copia local tras la migración.
    try{localStorage.removeItem('cart');}catch{}
    if(!window.FloristCatalogView)for(const link of document.querySelectorAll('[data-select-item]'))link.addEventListener('click',()=>analytics.track('select_item',{item_id:link.dataset.selectItem,item_list_name:'catalogo'},link.dataset.selectItem));
    for(const link of document.querySelectorAll('[data-contact]'))link.addEventListener('click',()=>analytics.track('contact',{method:'whatsapp',flow:link.dataset.contact},'contact-'+link.dataset.contact));
    const view=document.querySelector('[data-view-product]');
    if(view&&!window.FLORIST_CONFIG.sheet?.enabled){
      const viewEvent=()=>analytics.track('view_item',{item_id:view.dataset.viewProduct,item_name:document.querySelector('h1').textContent},view.dataset.viewProduct);
      document.addEventListener('florist:analytics-ready',viewEvent);viewEvent();
      const variation=document.getElementById('product-variation');
      if(variation)window.FloristProducts().then(products=>{
        const p=products.find(p=>p.id===view.dataset.viewProduct);
        const update=()=>{const v=p.variations.find(v=>v.id===variation.value);if(!v)return;document.getElementById('product-price').textContent=core.priceLabel(v);const a=document.getElementById('product-request'),u=new URL(a.href);u.searchParams.set('variacion',v.id);a.href=u.pathname+u.search;};
        variation.addEventListener('change',update);update();
      }).catch(()=>{variation.disabled=true;});
    }
    document.querySelectorAll('[data-gallery-image]').forEach(b=>b.addEventListener('click',()=>{const img=document.getElementById('product-photo');img.removeAttribute('srcset');img.removeAttribute('sizes');img.src=b.dataset.galleryImage;}));
    motion();
  });
  // Movimiento: las secciones entran una sola vez al desplazarse y el collage de la portada se pausa
  // fuera de la vista. Sin JavaScript o con «reducir movimiento» todo queda visible y quieto; lo que ya
  // está en pantalla al cargar no se oculta.
  const REVEAL=[['.section-top,.faq,.prose,.empty','sube'],['.grid>.card,.steps>article','sube'],['.choice:first-child','izquierda'],['.choice:last-child','derecha'],['.occasion-links','crece']];
  function motion(){
    if(!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches||!('IntersectionObserver' in window))return;
    const hero=document.querySelector('.hero');
    if(hero)new IntersectionObserver(([entry])=>hero.classList.toggle('quieta',!entry.isIntersecting)).observe(hero);
    const reveal=new IntersectionObserver(entries=>{
      let order=0;
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        const el=entry.target;
        reveal.unobserve(el);
        el.style.transitionDelay=Math.min(order++,4)*90+'ms';
        // Solo cuenta el final de su propia entrada, no el de un botón o una foto dentro de él.
        const done=e=>{if(e.target!==el)return;el.removeEventListener('transitionend',done);el.classList.remove('revela','visto','sube','izquierda','derecha','crece');el.style.transitionDelay='';};
        el.addEventListener('transitionend',done);
        el.classList.add('visto');
      }
    },{rootMargin:'0px 0px -8% 0px'});
    for(const [selector,variant] of REVEAL)for(const el of document.querySelectorAll(selector)){
      if(el.getBoundingClientRect().top<innerHeight)continue;
      el.classList.add('revela',variant);
      reveal.observe(el);
    }
    // El catálogo y los destacados se vuelven a dibujar con los datos en vivo, al filtrar y con «Ver más»:
    // las tarjetas nuevas que quedan más abajo también entran al desplazarse.
    const seen=new WeakSet();
    const register=card=>{
      if(card.hidden||seen.has(card))return;
      seen.add(card);
      if(card.getBoundingClientRect().top<innerHeight)return;
      card.classList.add('revela','sube');
      reveal.observe(card);
    };
    for(const grid of document.querySelectorAll('#products-grid,#home-products'))new MutationObserver(records=>{
      for(const r of records){
        if(r.type==='attributes'){if(r.target.matches('.card'))register(r.target);}
        else for(const node of r.addedNodes)if(node.nodeType===1&&node.matches('.card'))register(node);
      }
    }).observe(grid,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  }
  // Al abrir un arreglo, su foto viaja de la tarjeta a la ficha. Solo esa tarjeta recibe nombre de transición
  // (justo antes de salir): si todas lo tuvieran, volver a dibujar el catálogo cancelaría la animación de entrada.
  addEventListener('pageswap',e=>{
    if(!e.viewTransition||!e.activation?.entry?.url)return;
    const target=e.activation.entry.url.split('#')[0];
    for(const media of document.querySelectorAll('.card-media'))media.style.removeProperty('view-transition-name');
    const media=[...document.querySelectorAll('.card .card-media')].find(a=>a.href.split('#')[0]===target);
    const id=media?.closest('[data-product-id]')?.dataset.productId;
    if(id)media.style.viewTransitionName='foto-'+id;
  });
})();
