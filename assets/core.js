(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FloristCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const occasions = {cumpleanos:'Cumpleaños', aniversario:'Aniversario', amor:'Amor', agradecimiento:'Agradecimiento', condolencias:'Condolencias', madres:'Día de las Madres', boda:'Boda', graduacion:'Graduación', otro:'Otra ocasión'};
  const money = n => new Intl.NumberFormat('es-MX', {style:'currency', currency:'MXN', minimumFractionDigits:Number.isInteger(Number(n))?0:2, maximumFractionDigits:2}).format(n);
  function safeImage(value) {
    if (typeof value !== 'string') return '';
    if (/^resources\/[a-zA-Z0-9_./-]+\.(jpg|jpeg|png|webp|avif)$/i.test(value) && !value.includes('..')) return value;
    try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; }
  }
  // Transformaciones de entrega: conserva originales y evita tocar URLs firmadas.
  function deliveryImage(source,width=800){
    try{
      const u=new URL(source);
      if(u.hostname==='res.cloudinary.com'&&!u.search&&!u.hash&&/^\/[\w-]+\/image\/upload\/v\d+\//.test(u.pathname)){
        u.pathname=u.pathname.replace('/image/upload/','/image/upload/f_auto,q_auto,c_limit,w_'+Math.max(100,Math.min(1600,Math.round(width)))+'/');
        return u.href;
      }
    }catch{}
    return source;
  }
  function validateProducts(products) {
    if (!Array.isArray(products)) throw Error('El catálogo debe ser una lista.');
    const ids = new Set(), slugs = new Set();
    for (const p of products) {
      if (!p || typeof p.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(p.id) || ids.has(p.id)) throw Error('ID inválido o duplicado.');
      if (typeof p.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug) || slugs.has(p.slug)) throw Error('URL de producto inválida o duplicada.');
      ids.add(p.id); slugs.add(p.slug);
      if (!['published','draft','retired'].includes(p.status)) throw Error('Estado inválido: '+p.id);
      if (p.availability!==undefined&&!['available','unavailable','confirm'].includes(p.availability)) throw Error('Disponibilidad inválida: '+p.id);
      if (typeof p.name !== 'string' || !p.name.trim() || p.name.length > 150 || typeof p.description !== 'string') throw Error('Nombre o descripción inválidos: '+p.id);
      if (!['reference','fixed','from','quote'].includes(p.priceType)) throw Error('Modalidad de precio inválida: '+p.id);
      if (p.priceType !== 'quote' && (!Number.isFinite(p.price) || p.price <= 0 || p.price > 1000000)) throw Error('Precio inválido: '+p.id);
      if (!Array.isArray(p.images) || (p.status === 'published' && !p.images.length) || p.images.some(i => !safeImage(i))) throw Error('Fotografía inválida: '+p.id);
      for (const key of ['occasions','flowers','colors']) if (!Array.isArray(p[key]) || p[key].some(v => typeof v !== 'string' || v.length > 100)) throw Error('Etiquetas inválidas: '+p.id);
      if (p.occasions.some(o => !occasions[o])) throw Error('Ocasión desconocida: '+p.id);
      if (typeof p.category !== 'string') throw Error('Categoría inválida: '+p.id);
      if (!Array.isArray(p.variations)) throw Error('Variaciones inválidas: '+p.id);
      const vids = new Set();
      for (const v of p.variations) {
        if (!v || typeof v.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(v.id) || vids.has(v.id) || typeof v.label !== 'string' || !v.label.trim() || !['reference','fixed','from','quote'].includes(v.priceType) || (v.priceType !== 'quote' && (!Number.isFinite(v.price) || v.price <= 0))) throw Error('Variación inválida: '+p.id);
        vids.add(v.id);
      }
    }
    return products;
  }
  function priceLabel(p) {
    if (p.priceType === 'quote') return 'Solicita cotización';
    return (p.priceType === 'from' ? 'Desde ' : '') + money(p.price) + ' MXN';
  }
  function filterProducts(products, f = {}) {
    const normalize = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim();
    let result = products.filter(p => p.status === 'published' && (!f.category || p.category === f.category) && (!f.occasion || p.occasions.includes(f.occasion)) && (!f.flower || p.flowers.includes(f.flower)) && (!f.color || p.colors.includes(f.color)) && (!f.budget || (p.priceType !== 'quote' && p.price <= Number(f.budget))) && (!f.query || normalize(p.name+' '+p.description).includes(normalize(f.query))));
    if (f.sort === 'price-low') result.sort((a,b)=>(a.priceType==='quote'?Infinity:a.price)-(b.priceType==='quote'?Infinity:b.price));
    else if (f.sort === 'price-high') result.sort((a,b)=>(b.priceType==='quote'?-Infinity:b.price)-(a.priceType==='quote'?-Infinity:a.price));
    else if(f.sort!=='random')result.sort((a,b)=>a.name.localeCompare(b.name,'es'));
    return result;
  }
  function shuffleProducts(products,random=Math.random){
    const result=[...products];
    for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
    return result;
  }
  // Importes en centavos enteros. La tasa se lleva a diezmilésimas para no arrastrar error de coma flotante.
  const toCents=price=>Math.round(Number(price)*100);
  const taxedCents=(baseCents,rate)=>Math.round(baseCents*(10000+Math.round(rate*10000))/10000);
  const taxedPrice=(item,rate)=>item.priceType==='quote'||!Number.isFinite(item.price)?item.price:taxedCents(toCents(item.price),rate)/100;
  // Con tasa 0, la vigente, el precio de la hoja ya incluye IVA y queda igual. Con otra tasa, se suma.
  const applyTax=(products,rate)=>products.map(p=>({...p,price:taxedPrice(p,rate),variations:(p.variations||[]).map(v=>({...v,price:taxedPrice(v,rate)}))}));
  // Rótulos del subtotal y del IVA. Con IVA en cero el precio ya lo incluye; si el importe lo trae, se muestra su desglose:
  // así los pedidos anteriores al cambio se ven como se cobraron.
  const amountLabels=({subtotalCents,ivaCents})=>!ivaCents?{products:'Arreglos (IVA incluido)',tax:''}:{products:'Subtotal sin IVA',tax:'IVA'+(subtotalCents>0?' ('+Math.round(ivaCents/subtotalCents*100)+' %)':'')};
  // Dirección del servidor de la tienda: vacía (sitio solo estático) o un origen exacto.
  function apiBaseUrl(value){
    if(value===undefined||value===null||value==='')return '';
    try{const u=new URL(value);if(typeof value==='string'&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&u.origin===value)return value;}catch{}
    throw Error('api.baseUrl debe quedar vacío o ser un origen como https://dominio, sin barra final ni ruta.');
  }
  const canRequest=p=>p.status==='published'&&p.availability!=='unavailable';
  // Compra en línea: solo lo que el negocio marcó disponible, con precio final y sin opciones por definir.
  const canBuy=p=>Boolean(p)&&p.status==='published'&&p.availability==='available'&&p.priceType==='fixed'&&!(p.variations||[]).length;
  const availabilityLabel=p=>p.availability==='unavailable'?'No Disponible':p.availability==='available'?'Disponible':'Disponibilidad por confirmar';
  const requestLabel=p=>p&&p.availability==='available'?'Solicitar este arreglo':'Preguntar por disponibilidad';
  function localDate(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {timeZone:'America/Mexico_City', year:'numeric', month:'2-digit', day:'2-digit'}).format(date);
  }
  // Días y horarios de entrega que informa el servidor de la tienda (GET /api/entregas).
  const dayName = day => new Intl.DateTimeFormat('es-MX', {timeZone:'UTC', weekday:'long', day:'numeric', month:'long'}).format(new Date(day+'T12:00:00Z')).replace(',','');
  const addDays = (day, count) => new Date(Date.parse(day+'T12:00:00Z')+count*86400000).toISOString().slice(0,10);
  const isDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value||'');
  // La respuesta de /api/entregas, o null si no tiene la forma esperada: entonces decide el servidor al enviar.
  const deliveryView = data => data&&isDay(data.today)&&isDay(data.last)&&Array.isArray(data.todayTimes)&&data.closed&&typeof data.closed==='object' ? data : null;
  // Temporadas: «del 8 al 16 de febrero», «el 21 de marzo», «del 30 de diciembre al 2 de enero».
  function seasonRange(from, to) {
    const date = day => new Intl.DateTimeFormat('es-MX', {timeZone:'UTC', day:'numeric', month:'long'}).format(new Date(day+'T12:00:00Z'));
    return from===to ? 'el '+date(from) : 'del '+(from.slice(0,7)===to.slice(0,7) ? Number(from.slice(8)) : date(from))+' al '+date(to);
  }
  const seasonName = name => (/^d[ií]a /i.test(name) ? 'del ' : 'de ')+name;
  const seasonText = ({name, from, to}) => 'Precio '+seasonName(name)+', '+seasonRange(from, to)+'.';
  const seasonDeliveries = ({from, to}) => 'Entregas '+seasonRange(from, to).replace(/^el /,'del ');
  function seasonNotice(season, today) {
    const which = seasonDeliveries(season).toLowerCase();
    if (!season.priced) return 'Para '+which+' ('+season.name+') escríbenos por WhatsApp: todavía no las vendemos en línea.';
    if (season.from<=today && today<=season.to) return 'Estás viendo los precios '+seasonName(season.name)+', para '+which+'. Para otro día, elige la fecha en tu carrito y verás su precio.';
    return 'Las '+which+' tienen precio '+seasonName(season.name)+'. Lo ves en la página de cada arreglo y en tu carrito al elegir el día.';
  }
  const timeLabels = {'09-13':'9:00–13:00','13-17':'13:00–17:00','17-20':'17:00–20:00',flexible:'Horario flexible'};
  // times: horarios de ese día donde el pedido sí cabe.
  function deliveryText(reason, next, times) {
    if (reason==='temporada') return 'Para esa fecha todavía no vendemos en línea. Escríbenos por WhatsApp y te damos el precio.'+(next ? ' El siguiente día que puedes comprar aquí es el '+dayName(next)+'.' : '');
    if (reason==='horario') return 'Ese horario ya empezó. Elige otro o cambia la fecha.';
    if (reason==='horario_lleno') {
      const free = (Array.isArray(times) ? times : []).filter(time=>timeLabels[time]).map(time=>time==='flexible' ? 'horario flexible' : timeLabels[time]);
      const list = free.length>1 ? free.slice(0,-1).join(', ')+(/^ho/.test(free.at(-1)) ? ' u ' : ' o ')+free.at(-1) : free[0];
      return 'Ese horario ya no tiene lugar para tu pedido. '+(list ? 'Todavía puedes elegir '+list+'.' : 'Elige otro o cambia la fecha.');
    }
    const why = {cerrado:'Ese día no hacemos entregas.',lleno:'Ese día ya no recibe más pedidos.',hora:'Ya no recibimos pedidos para hoy.'}[reason] || 'Ese día no está disponible.';
    return why+(next ? ' El siguiente día disponible es el '+dayName(next)+'.' : ' Escríbenos por WhatsApp para buscar otra fecha.');
  }
  function deliveryProblem(view, {date, time}) {
    if (!view) return null;
    if (view.closed[date]) {
      let next = date;
      do next = addDays(next, 1); while (next<=view.last && view.closed[next]);
      return {field:'date', text:deliveryText(view.closed[date], next<=view.last ? next : null)};
    }
    if (!time) return null;
    if (date===view.today && !view.todayTimes.includes(time)) return {field:'time', text:deliveryText('horario')};
    const full = view.times?.[date] || [];
    return full.includes(time) ? {field:'time', text:deliveryText('horario_lleno', null, Object.keys(timeLabels).filter(slot=>!full.includes(slot) && (date!==view.today || view.todayTimes.includes(slot))))} : null;
  }
  function validateOrder(o, today = localDate(), minimumBudget = 250) {
    const errors = {};
    if (!Number.isFinite(Number(o.budget)) || Number(o.budget)<minimumBudget || Number(o.budget)>1000000) errors.budget = 'Indica un presupuesto entre '+money(minimumBudget)+' y $1,000,000 MXN.';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(o.date || '') ? new Date(o.date+'T12:00:00Z') : null;
    if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0,10)!==o.date || o.date<today) errors.date = 'Elige una fecha válida a partir de hoy. La disponibilidad se confirmará.';
    if (!['09-13','13-17','17-20','flexible'].includes(o.time)) errors.time = 'Selecciona un horario preferido.';
    if (!['cdmx','edomex'].includes(o.region)) errors.region = 'Selecciona CDMX o Estado de México.';
    if (!(o.neighborhood || '').trim() || o.neighborhood.length>100) errors.neighborhood = 'Indica la colonia (máximo 100 caracteres).';
    const boroughs = ['Álvaro Obregón','Azcapotzalco','Benito Juárez','Coyoacán','Cuajimalpa de Morelos','Cuauhtémoc','Gustavo A. Madero','Iztacalco','Iztapalapa','La Magdalena Contreras','Miguel Hidalgo','Milpa Alta','Tláhuac','Tlalpan','Venustiano Carranza','Xochimilco'];
    if (!(o.borough || '').trim() || o.borough.length>100 || (o.region==='cdmx' && !boroughs.includes(o.borough))) errors.borough = 'Indica una alcaldía válida o el municipio de entrega.';
    if (!/^\d{5}$/.test(o.postalCode || '')) errors.postalCode = 'Escribe un código postal de cinco dígitos.';
    if ((o.dedication || '').length>500) errors.dedication='La dedicatoria admite hasta 500 caracteres.';
    if ((o.customization || '').length>1000) errors.customization='Usa hasta 1,000 caracteres.';
    for(const field of ['flowerPreference','colorPreference','presentation'])if((o[field]||'').length>160)errors[field]='Usa hasta 160 caracteres.';
    if ((o.notes || '').length>1000) errors.notes='Usa hasta 1,000 caracteres.';
    if (!o.accepted) errors.accepted='Confirma que la solicitud está sujeta a disponibilidad, precio y entrega.';
    return errors;
  }
  function orderMessage(o, p, attribution = {}) {
    return [p&&p.availability!=='available'?'Hola, quisiera preguntar por disponibilidad de este arreglo de Áurea Lidia.':'Hola, quisiera solicitar un arreglo de Áurea Lidia.', '', 'SOLICITUD '+o.requestId,
      'Arreglo: '+(p ? p.name+' (ref. '+p.id+')' : 'Ramo personalizado'),
      ...(o.variation ? ['Variación: '+o.variation.label] : []),
      ...(p ? ['Precio de referencia: '+priceLabel(o.variation || p)] : []),
      'Presupuesto: '+money(Number(o.budget))+' MXN', 'Fecha solicitada: '+o.date,
      ...(o.flowerPreference?['Flores preferidas: '+o.flowerPreference]:[]),
      ...(o.colorPreference?['Colores preferidos: '+o.colorPreference]:[]),
      ...(o.presentation?['Tamaño o presentación preferida: '+o.presentation]:[]),
      'Horario preferido: '+timeLabels[o.time],
      'Zona: '+[o.neighborhood,o.borough,o.postalCode,o.region==='edomex'?'Estado de México':'CDMX'].join(', '),
      'Dedicatoria: '+(o.dedication || 'Sin dedicatoria'),
      'Personalizaciones: '+(o.customization || 'Sin preferencias adicionales'),
      'Observaciones: '+(o.notes || 'Sin observaciones'),
      ...(o.hasReference ? ['Fotografía de referencia: seleccionada en la web. La adjuntaré aquí; no se ha enviado automáticamente.'] : []),
      'Marca de procedencia: '+(attribution.brand || 'Áurea Lidia'),
      ...(attribution.utm_source ? ['Origen: '+attribution.utm_source] : []),
      ...(attribution.utm_medium ? ['Medio: '+attribution.utm_medium] : []),
      ...(attribution.utm_campaign ? ['Campaña: '+attribution.utm_campaign] : []),
      '', 'Solicito confirmación de flores disponibles, precio final y costo y disponibilidad de entrega. Esta solicitud no confirma compra ni pago.'
    ].join('\n');
  }
  function whatsappUrl(number, text) {
    if (!/^[1-9]\d{7,14}$/.test(number || '')) throw Error('Número de WhatsApp inválido.');
    return 'https://wa.me/'+number+'?text='+encodeURIComponent(text);
  }
  function attributionFrom(search) {
    const params = new URLSearchParams(search), result = {brand:'Áurea Lidia'};
    for (const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term']) {
      const v = params.get(key); if (v && /^[\p{L}\p{N}_ .+-]{1,100}$/u.test(v)) result[key]=v;
    }
    if (params.get('marca') === 'jardin-eterno-cdmx') result.brand='Jardín Eterno CDMX';
    return result;
  }
  function consumeDedication(storage,productId,now=Date.now()){
    try{
      const raw=storage.getItem('aurea-product-dedication-v1');storage.removeItem('aurea-product-dedication-v1');if(!raw)return '';
      const draft=JSON.parse(raw);
      return draft.productId===productId&&typeof draft.text==='string'&&draft.text.length<=500&&Number.isFinite(draft.at)&&draft.at<=now&&now-draft.at<=600000?draft.text:'';
    }catch{return '';}
  }
  return {occasions, money, safeImage, deliveryImage, validateProducts, priceLabel, filterProducts, localDate, addDays, isDay, dayName, deliveryView, deliveryText, deliveryProblem, seasonRange, seasonText, seasonName, seasonDeliveries, seasonNotice, validateOrder, orderMessage, whatsappUrl, attributionFrom, timeLabels, canRequest, availabilityLabel, requestLabel, consumeDedication, shuffleProducts, toCents, taxedCents, applyTax, amountLabels, canBuy, apiBaseUrl};
});
