// @ts-nocheck
// GENERADO: node scripts/build-web-function.cjs. No editar esta copia.
const catalogMetadata = [{"id":"1","slug":"ramo-mediano-1","status":"published","name":"Ramo Mediano","description":"Ramo rojo mediano con ese rojo intenso que le encantara.","price":599,"priceType":"reference","images":["resources/ramo-rojo.jpg"],"category":"ramos","occasions":[],"flowers":[],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","availability":"confirm"},{"id":"2","slug":"ramo-elegante-rosas-2","status":"published","name":"Ramo Elegante Rosas","description":"florero con 25 rosas ideal de centro de mesa y escritorio","price":949,"priceType":"reference","images":["resources/arreglo-rosas-pink.jpg"],"category":"ramos","occasions":["aniversario"],"flowers":["Rosas"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"3","slug":"amor-eterno-3","status":"published","name":"Amor Eterno","description":"Ramo premium con rosas rojas.","price":1299,"priceType":"reference","images":["resources/ramo-romantico.jpg"],"category":"ramos","occasions":[],"flowers":["Rosas"],"colors":["Rojo"],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"4","slug":"dulce-encanto-4","status":"published","name":"Dulce Encanto","description":"Arreglo delicado con rosas rosadas y blancas, perfecto para cumpleaños.","price":549,"priceType":"reference","images":["resources/rosas-pink-arrangement.jpg"],"category":"ramos","occasions":["cumpleanos"],"flowers":["Rosas"],"colors":["Rosa","Blanco"],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"5","slug":"centro-de-mesa-elegante-5","status":"published","name":"Centro de Mesa Elegante","description":"Hermoso centro de mesa con rosas y follaje, perfecto para eventos especiales.","price":999,"priceType":"reference","images":["resources/centro-mesa-pink.jpg"],"category":"centros","occasions":[],"flowers":["Rosas"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"6","slug":"bouquet-de-rosas-rojas-6","status":"published","name":"Bouquet de Rosas Rojas","description":"Clásico bouquet de 24 rosas rojas con verde ornamental y envoltura premium.","price":499,"priceType":"reference","images":["resources/bouquet-roses.jpg"],"category":"ramos","occasions":["amor"],"flowers":["Rosas"],"colors":["Rojo"],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"7","slug":"ramo-elegante-blanco-7","status":"published","name":"Ramo Elegante Blanco","description":"Sofisticado ramo de rosas blancas y lirios, ideal para celebraciones elegantes.","price":1349,"priceType":"reference","images":["resources/ramo-elegante.jpg"],"category":"ramos","occasions":[],"flowers":["Rosas","Lirios"],"colors":["Blanco"],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"8","slug":"rosas-romanticas-8","status":"published","name":"Rosas Románticas","description":"Encantador ramo de rosas rosadas con detalles de follaje y envoltura especial.","price":380,"priceType":"reference","images":["resources/rosas-romanticas.jpg"],"category":"ramos","occasions":[],"flowers":["Rosas"],"colors":["Rosa"],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"9","slug":"para-mama-9","status":"published","name":"Para Mamá","description":"Arreglo especial para el Día de las Madres con sus flores favoritas.","price":299,"priceType":"reference","images":["resources/flores-mama.jpg"],"category":"especiales","occasions":["madres"],"flowers":[],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","availability":"confirm"},{"id":"10","slug":"ramo-de-rosas-grande-10","status":"published","name":"Ramo de rosas grande","description":"Ramo de 50 rosas de 2 colores, perfecto para esa persona ideal.","price":1199,"priceType":"reference","images":["resources/Ramo-Cincuenta2Colores.jpg"],"category":"ramos","occasions":[],"flowers":["Rosas"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"11","slug":"florero-grande-11","status":"published","name":"Florero Grande","description":"Florero con Lirios y rosas ideal para aniversario.","price":1799,"priceType":"reference","images":["resources/Florero-GrandeACAROS.jpg"],"category":"centros","occasions":["aniversario"],"flowers":["Lirios","Rosas"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"12","slug":"ramo-de-50-gerberas-12","status":"published","name":"Ramo de 50 gerberas","description":"Ramo de 50 gerberas ideal para aniversario.","price":1200,"priceType":"reference","images":["resources/Ramo-Gerberas-G.jpg"],"category":"especiales","occasions":["aniversario"],"flowers":["Gerberas"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"13","slug":"ramo-de-novia-blanco-13","status":"published","name":"Ramo de Novia blanco","description":"Ramo de novia con lisianthus ideal para quien busca elegancia y belleza.","price":899,"priceType":"reference","images":["resources/Ramo-De_Novia.jpg"],"category":"especiales","occasions":["boda"],"flowers":["Lisianthus"],"colors":["Blanco"],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"14","slug":"el-amor-de-mi-vida-14","status":"published","name":"El Amor de mi Vida","description":"Ramo de 25 rosas con 4 girasoles tamaño jumbo.","price":799,"priceType":"reference","images":["https://res.cloudinary.com/dhgqyjyee/image/upload/v1770090889/20260120_172508_uzq6v3.jpg"],"category":"ramos","occasions":[],"flowers":["Rosas","Girasoles"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"15","slug":"rosa-inglesa-15","status":"published","name":"Rosa Inglesa","description":"Ramo de 10 rosas inglesas perfecto para apreciar la belleza blanca.","price":499,"priceType":"reference","images":["https://res.cloudinary.com/dhgqyjyee/image/upload/v1770090921/IMG_20250219_164840_vhare7.jpg"],"category":"ramos","occasions":["amor"],"flowers":["Rosas inglesas"],"colors":["Blanco"],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"16","slug":"orquidea-blanca-16","status":"published","name":"Orquidea Blanca","description":"Orquidea con base de ceramica en planta con follajes.","price":1199,"priceType":"reference","images":["https://res.cloudinary.com/dhgqyjyee/image/upload/v1770090859/20250908_113843_ajgmqv.jpg"],"category":"centros","occasions":["aniversario"],"flowers":["Orquídeas"],"colors":["Blanco"],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"17","slug":"rosas-con-tulipanes-17","status":"published","name":"Rosas con tulipanes","description":"Ramo perfecto para esa persona especial.","price":1299,"priceType":"reference","images":["https://res.cloudinary.com/dhgqyjyee/image/upload/v1770090868/20251123_110400_sruhyf.jpg"],"category":"ramos","occasions":["amor"],"flowers":["Rosas","Tulipanes"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"18","slug":"rosas-con-margaritas-18","status":"published","name":"Rosas con Margaritas","description":"Se diferente con margaritas.","price":399,"priceType":"reference","images":["https://res.cloudinary.com/dhgqyjyee/image/upload/v1770090879/20251223_140401_mh20we.jpg"],"category":"ramos","occasions":[],"flowers":["Rosas","Margaritas"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"19","slug":"amor-naranja-19","status":"published","name":"Amor Naranja","description":"Las rosas mas preciosas que podras encontrar.","price":599,"priceType":"reference","images":["https://res.cloudinary.com/dhgqyjyee/image/upload/v1770090880/20260105_135601_ppix9m.jpg"],"category":"ramos","occasions":[],"flowers":["Rosas"],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","metadataSource":"Etiquetas tomadas del nombre y descripción del catálogo original; no inferidas de la fotografía.","availability":"confirm"},{"id":"20","slug":"amor-que-sabe-20","status":"published","name":"Amor que Sabe","description":"Que sea un amor chocolatoso.","price":899,"priceType":"reference","images":["https://res.cloudinary.com/dhgqyjyee/image/upload/v1770090887/20260115_132830_bcbeho.jpg"],"category":"ramos","occasions":[],"flowers":[],"colors":[],"variations":[],"featured":false,"source":"Google Sheets del sitio original","availability":"confirm"}];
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

(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'));
  else root.FloristSheet=factory(root.FloristCore);
})(typeof globalThis!=='undefined'?globalThis:this,function(core){
  'use strict';
  const key=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const aliases={nombre:'name',producto:'name','precio mxn':'price',precio:'price',imagen:'image',fotografias:'images',descripcion:'description',categoria:'category',disponible:'availability',disponibilidad:'availability',estado:'status',modalidad:'pricetype',ocasiones:'occasions',flores:'flowers',colores:'colors',url:'slug',destacado:'featured'};
  const slug=s=>key(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  function parse(text){
    if(typeof text!=='string'||text.length>3000000)throw Error('Respuesta de catálogo inválida.');
    const match=text.match(/^\s*(?:\/\*O_o\*\/\s*)?google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
    if(!match)throw Error('Respuesta de Google Sheets inesperada.');
    const data=JSON.parse(match[1]);if(data.status!=='ok')throw Error('Google Sheets no devolvió datos válidos.');
    return data.table;
  }
  function convert(table,previous=[]){
    if(!Array.isArray(table?.cols)||!Array.isArray(table?.rows)||!table.rows.length||table.rows.length>10000)throw Error('Hoja vacía o respuesta inválida.');
    const headers=table.cols.map(c=>aliases[key(c.label)]||key(c.label));
    if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length)throw Error('Columnas duplicadas.');
    for(const name of ['id','name','price'])if(!headers.includes(name))throw Error('Falta columna '+name);
    if(!headers.includes('image')&&!headers.includes('images'))throw Error('Falta columna image o images.');
    const list=v=>String(v??'').split('|').map(s=>s.trim()).filter(Boolean),seen=new Set(),result=[];
    const lookup=(map,value,label)=>{const v=map[key(value)];if(!v)throw Error('Valor inválido en '+label+': '+value);return v;};
    for(const row of table.rows){
      const value=name=>row.c?.[headers.indexOf(name)]?.v;
      if(!row.c?.some(c=>c?.v!==null&&c?.v!==undefined&&c.v!==''))continue;
      const id=String(value('id')??'').trim();if(!id)throw Error('Falta ID de un producto.');
      if(seen.has(id))throw Error('ID duplicado: '+id);seen.add(id);
      const old=previous.find(p=>p.id===id);
      const optional=(name,fallback)=>headers.includes(name)?value(name):fallback;
      const name=String(value('name')??'').trim();
      const priceType=lookup({reference:'reference',referencia:'reference',fixed:'fixed',fijo:'fixed',from:'from',desde:'from',quote:'quote',cotizar:'quote'},optional('pricetype',old&&['from','quote'].includes(old.priceType)?old.priceType:'fixed')||'fixed','modalidad');
      const rawPrice=value('price');
      if(priceType!=='quote'&&(rawPrice===null||rawPrice===undefined||rawPrice===''||typeof rawPrice==='boolean'||!Number.isFinite(Number(rawPrice))))throw Error('Precio inválido: '+id);
      const imagePaths=list(headers.includes('images')?value('images'):value('image')).map(image=>/^https:\/\//i.test(image)||image.startsWith('resources/')?image:'resources/'+image);
      const availabilityInput=optional('availability',old?.availability||'confirm');
      const availability=lookup({si:'available',true:'available',available:'available',disponible:'available',no:'unavailable',false:'unavailable',unavailable:'unavailable','no disponible':'unavailable',disponibilidad:'confirm',confirm:'confirm','por confirmar':'confirm'},availabilityInput===null||availabilityInput===undefined||availabilityInput===''?'confirm':availabilityInput,'disponibilidad');
      const status=lookup({published:'published',publicado:'published',draft:'draft',borrador:'draft',retired:'retired',retirado:'retired'},optional('status',old?.status||'published')||'draft','estado');
      const badge=key(value('badge')),known=badge==='aniversario'?['aniversario']:badge.includes('san valentin')?['amor']:badge.includes('madres')?['madres']:[];
      const requestedSlug=String(value('slug')??'').trim();if(old&&requestedSlug&&requestedSlug!==old.slug)throw Error('No cambies la URL existente: '+id);
      result.push({...old,id,name,slug:old?.slug||requestedSlug||slug(name)+'-'+slug(id),status,availability,price:priceType==='quote'?null:Number(rawPrice),priceType,images:imagePaths,description:String(value('description')??'').trim(),category:String(value('category')??''),occasions:list(optional('occasions',(old?.occasions||known).join('|'))),flowers:list(optional('flowers',(old?.flowers||[]).join('|'))),colors:list(optional('colors',(old?.colors||[]).join('|'))),variations:headers.includes('variations')&&value('variations')?JSON.parse(value('variations')):old?.variations||[],featured:headers.includes('featured')?['si','true'].includes(key(value('featured'))):old?.featured||false,source:'Google Sheets del sitio original'});
    }
    if(!result.length)throw Error('Catálogo vacío.');
    for(const old of previous)if(!seen.has(old.id))result.push({...old,status:'retired'});
    return core.validateProducts(result);
  }
  function url(config){
    if(!/^[a-zA-Z0-9_-]{10,150}$/.test(config?.id||''))throw Error('Identificador de hoja inválido.');
    const u=new URL('https://docs.google.com/spreadsheets/d/'+config.id+'/gviz/tq');
    u.searchParams.set('gid',String(config.gid??0));u.searchParams.set('headers','1');u.searchParams.set('tqx','out:json');return u.href;
  }
  async function load(config,previous,fetcher=fetch){
    const response=await fetcher(url(config),{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Google Sheets respondió '+response.status);
    return convert(parse(await response.text()),previous);
  }
  return {parse,convert,url,load};
});

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fields=['productId','variationId','budget','date','time','region','neighborhood','borough','postalCode','dedication','flowerPreference','colorPreference','presentation','customization','notes','accepted','hasReference','attribution','privacyVersion','website'];
function createHandler({core,loadCatalog,dbUrl,dbSecret,allowedOrigin,ipSalt,n8nToken='',fetcher=fetch}){
  return async request=>{
    const origin=request.headers.get('origin');
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
    if(origin===allowedOrigin)headers['Access-Control-Allow-Origin']=allowedOrigin;
    const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
    const error=(status,code,message)=>reply(status,{error:{code,message}});
    if(!dbUrl||!dbSecret||!ipSalt||!allowedOrigin)return error(503,'NOT_CONFIGURED','Recepción web no disponible. Continúa por WhatsApp.');
    if(origin&&origin!==allowedOrigin)return error(403,'ORIGIN_DENIED','Origen no permitido.');
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Idempotency-Key','Access-Control-Max-Age':'600'}});
    async function rpc(name,args){
      const authHeaders={apikey:dbSecret,'Content-Type':'application/json'};
      if(!dbSecret.startsWith('sb_secret_'))authHeaders.Authorization='Bearer '+dbSecret;
      const response=await fetcher(dbUrl+'/rest/v1/rpc/'+name,{method:'POST',headers:authHeaders,body:JSON.stringify(args),signal:AbortSignal.timeout(12000)});
      const result=await response.json();if(!response.ok)throw result;return result;
    }
    try{
      const mode=new URL(request.url).searchParams.get('mode');
      if(mode){
        const supplied=request.headers.get('x-inbox-token')||'';
        // Comparación de hashes de longitud fija; no registrar credenciales.
        const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
        const a=await digest(supplied),b=await digest(n8nToken);let difference=0;for(let i=0;i<a.length;i++)difference|=a[i]^b[i];
        if(!n8nToken||difference)return error(403,'UNAUTHORIZED','No autorizado.');
        if(mode==='pending'&&request.method==='GET')return reply(200,{items:await rpc('web_requests_pending',{p_limit:20})});
        if(mode==='ready'&&request.method==='POST'){
          const body=await readBody(request);
          if(!Array.isArray(body.ids)||body.ids.length<1||body.ids.length>100||body.ids.some(id=>typeof id!=='string'||!uuid.test(id)))return error(422,'VALIDATION_ERROR','IDs inválidos.');
          return reply(200,{updated:await rpc('web_requests_ready',{p_ids:body.ids})});
        }
        return error(405,'METHOD_NOT_ALLOWED','Operación no permitida.');
      }
      if(request.method!=='POST')return error(405,'METHOD_NOT_ALLOWED','Usa POST para enviar tu solicitud.');
      if(!request.headers.get('content-type')?.startsWith('application/json'))return error(415,'CONTENT_TYPE','Se requiere JSON.');
      const key=request.headers.get('idempotency-key');if(!key||!uuid.test(key))return error(422,'VALIDATION_ERROR','Referencia inválida.');
      const body=await readBody(request);
      if(!body||Array.isArray(body)||Object.keys(body).some(key=>!fields.includes(key)))return error(422,'VALIDATION_ERROR','Campos inválidos.');
      if(body.website)return error(422,'VALIDATION_ERROR','Solicitud inválida.');
      for(const field of fields.filter(f=>!['accepted','hasReference','attribution','budget'].includes(f)))if(body[field]!==undefined&&typeof body[field]!=='string')return error(422,'VALIDATION_ERROR','Campos inválidos.');
      if(typeof body.budget!=='string'||!/^\d{1,7}(\.\d{1,2})?$/.test(body.budget)||body.accepted!==true||typeof body.hasReference!=='boolean'||body.privacyVersion!=='2026-10-21')return error(422,'VALIDATION_ERROR','Revisa presupuesto y consentimiento.');
      const validation=core.validateOrder(body);
      if(Object.keys(validation).length)return reply(422,{error:{code:'VALIDATION_ERROR',message:'Revisa los campos señalados.',fields:Object.keys(validation)}});
      if(!body.attribution||Array.isArray(body.attribution)||typeof body.attribution!=='object')return error(422,'VALIDATION_ERROR','Campaña inválida.');
      const attribution=core.attributionFrom(new URLSearchParams({...body.attribution,marca:body.attribution.brand==='Jardín Eterno CDMX'?'jardin-eterno-cdmx':''}).toString());
      const payload={};for(const field of fields.filter(f=>!['website','attribution'].includes(f)))payload[field]=body[field]??'';
      payload.attribution=attribution;
      const ip=request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown';
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ipSalt+'\0'+ip)))).map(n=>n.toString(16).padStart(2,'0')).join('');
      const receipt=await rpc('web_request_admit',{p_key:key.toLowerCase(),p_payload:payload,p_ip_hash:hash});
      if(receipt)return reply(200,receipt);
      let snapshot=null;
      if(body.productId){
        const catalog=await loadCatalog(),product=catalog.find(p=>p.id===body.productId);
        if(!product||!core.canRequest(product))return error(409,'PRODUCT_UNAVAILABLE','Este arreglo ya no está disponible. Vuelve al catálogo o personaliza tu ramo.');
        const variation=body.variationId?product.variations.find(v=>v.id===body.variationId):null;
        if((body.variationId&&!variation)||(!body.variationId&&product.variations.length))return error(422,'VARIATION_INVALID','Selecciona una opción del catálogo vigente.');
        const price=variation||product;
        snapshot={id:product.id,name:product.name,variation:variation?.label||null,price:price.price,priceType:price.priceType,availability:product.availability||'confirm'};
      }else if(body.variationId)return error(422,'VARIATION_INVALID','Falta el arreglo.');
      // El proxy de Supabase establece estas cabeceras; la cuota GLOBAL también
      // limita abuso si se distribuyen IP o se falsifican en otro alojamiento.
      const result=await rpc('receive_web_request',{p_key:key.toLowerCase(),p_payload:payload,p_catalog:snapshot,p_ip_hash:hash});
      return reply(result.replayed?200:201,result);
    }catch(e){
      if(e.code==='BODY_TOO_LARGE')return error(413,e.code,'Solicitud demasiado grande.');
      if(e instanceof SyntaxError)return error(400,'INVALID_JSON','JSON inválido.');
      if(e.code==='54000')return new Response(JSON.stringify({error:{code:'RATE_LIMITED',message:'Intenta más tarde o continúa por WhatsApp.'}}),{status:429,headers:{...headers,'Retry-After':'600'}});
      if(e.message==='IDEMPOTENCY_CONFLICT')return error(409,'IDEMPOTENCY_CONFLICT','La referencia ya tiene otro contenido. Revisa tu solicitud.');
      return error(503,'SERVICE_UNAVAILABLE','No pudimos confirmar el registro. Reintenta con la misma referencia o continúa por WhatsApp.');
    }
  };
}
async function readBody(request){
  if(Number(request.headers.get('content-length'))>16000)throw {code:'BODY_TOO_LARGE'};
  const reader=request.body?.getReader();if(!reader)throw new SyntaxError();
  let size=0,text='';const decoder=new TextDecoder();
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();throw {code:'BODY_TOO_LARGE'};}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
  return JSON.parse(text);
}

// Comparte las mismas reglas y conversor que el sitio. Desplegar con CLI desde
// la raíz del repositorio para incluir estos módulos (no pegar solo este archivo).
const shared = globalThis;
const injected=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
Deno.serve(createHandler({
  core:shared.FloristCore,
  loadCatalog:()=>shared.FloristSheet.load({id:Deno.env.get('CATALOG_SHEET_ID')||'',gid:Number(Deno.env.get('CATALOG_SHEET_GID')||0)},catalogMetadata),
  dbUrl:Deno.env.get('SUPABASE_URL')||'',
  dbSecret:Deno.env.get('WEB_REQUESTS_DB_SECRET')||injected.default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',
  allowedOrigin:Deno.env.get('WEB_ALLOWED_ORIGIN')||'',
  ipSalt:Deno.env.get('WEB_IP_HASH_SALT')||'',
  n8nToken:Deno.env.get('N8N_WEB_INBOX_TOKEN')||''
}));
