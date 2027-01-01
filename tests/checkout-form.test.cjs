const {test}=require('node:test'),assert=require('node:assert/strict');
const {open}=require('./fixtures/mini-dom.cjs'),core=require('../assets/core.js');
const inDays=count=>core.localDate(new Date(Date.now()+count*86400000));
const quote={payable:true,lines:[{name:'Ramo Mediano',quantity:1,lineCents:104284}],subtotalCents:89900,ivaCents:14384,shippingCents:0,totalCents:104284,zone:'Cuauhtémoc'};
const good={name:'Ana López',phone:'5512345678',email:'ana@example.com',recipient:'María Pérez',street:'Av. Universidad 1200',neighborhood:'Del Valle',postalCode:'06000',date:core.localDate(new Date(Date.now()+3*86400000)),time:'13-17'};
// Página de pedido en el paso 1, con carrito y zona elegidos. order: lo que responde POST /api/pedidos.
async function page(order,values={},priced=quote,{session={},days,pay}={}){
  const p=open({html:'pedido.html',scripts:['assets/checkout.js'],url:'https://aurealidiaflorist.com/pedido.html',session:{'aurea-cart-zone':'Cuauhtémoc',...session},dataset:{catalogSource:'api'},
    responses:{'/api/carrito':typeof priced==='function'?priced:{status:200,body:priced},'/api/entregas':days&&{status:200,body:days},'/api/pedidos':order,'/api/pedidos/pago':pay},catalog:{FloristCart:{items:()=>[{id:'1',quantity:1}],update(){}},FloristProducts:async()=>[],FloristCheckout:async()=>true}});
  await p.ready();assert.equal(p.ids['checkout-form'].hidden,false,'el formulario está a la vista');
  for(const [id,value] of Object.entries({...good,...values}))p.ids[id].value=value;p.ids.accepted.checked=true;
  const type=(id,value)=>{p.ids[id].value=value;return p.ids['checkout-form'].fire('input');};
  const pick=date=>{p.ids.date.value=date;return p.ids.date.fire('change');};
  return Object.assign(p,{type,pick,submit:()=>p.ids['checkout-form'].fire('submit'),error:id=>p.ids[id+'-error'].textContent,notice:()=>p.ids['checkout-notice'].textContent,sent:()=>p.calls.filter(call=>call.path==='/api/pedidos')});
}

test('si los pedidos no están disponibles se dice así, sin culpar a la conexión del cliente',async()=>{
  for(const status of [503,500]){
    const p=await page({status,body:{error:'x'}});await p.submit();
    assert.equal(p.sent().length,1);assert.match(p.notice(),/Por ahora no podemos recibir/,String(status));assert.doesNotMatch(p.notice(),/conexión/);assert.ok(p.ids['checkout-notice'].button('Escribir por WhatsApp ↗'));
  }
  const offline=await page(null);await offline.submit();assert.match(offline.notice(),/Revisa tu conexión/);
});
test('el resumen del pago dice «IVA incluido», o muestra el desglose si el servidor todavía lo envía',async()=>{
  const p=await page(null,{},{...quote,lines:[{name:'Ramo Mediano',quantity:1,lineCents:69500}],subtotalCents:69500,ivaCents:0,totalCents:69500});
  assert.equal(p.ids['checkout-iva-row'].hidden,true);assert.equal(p.ids['checkout-subtotal-label'].textContent,'Arreglos (IVA incluido)');assert.equal(p.ids['checkout-total'].textContent,'$695 MXN');
  const before=await page(null);
  assert.equal(before.ids['checkout-iva-row'].hidden,false);assert.equal(before.ids['checkout-iva-label'].textContent,'IVA (16 %)');assert.equal(before.ids['checkout-iva'].textContent,'$143.84');
});
test('el correo vacío y el mal escrito se explican distinto',async()=>{
  const p=await page(null,{email:'  '});await p.submit();assert.equal(p.error('email'),'Escribe tu correo electrónico.');
  for(const email of ['ana','ana@gmail','ana gmail.com','ana@gmail.']){await p.type('email',email);await p.submit();assert.match(p.error('email'),/nombre@ejemplo\.com/,email);}
  assert.equal(p.sent().length,0);
  const refused=await page({status:400,body:{code:'email'}});await refused.submit();assert.match(refused.error('email'),/nombre@ejemplo\.com/);
});
test('el aviso de un campo se quita al corregirlo, sin tocar los demás ni adelantar avisos nuevos',async()=>{
  const p=await page(null,{email:'ana@gmail',street:'x'});await p.submit();
  assert.ok(p.error('email'));assert.ok(p.error('street'));
  await p.type('email','ana@gmail.c');assert.ok(p.error('email'),'todavía incompleto');
  await p.type('email','ana@gmail.com');assert.equal(p.error('email'),'');assert.equal(p.ids.email.getAttribute('aria-invalid'),'false');assert.ok(p.error('street'));
  await p.type('name','');assert.equal(p.error('name'),'','los avisos nuevos esperan al botón');
});
test('lo que rechazó el servidor sigue señalado hasta que ese campo cambie',async()=>{
  const p=await page({status:400,body:{code:'date'}});await p.submit();assert.ok(p.error('date'));
  await p.type('notes','Tocar el timbre');assert.ok(p.error('date'));
  await p.type('date',core.localDate(new Date(Date.now()+5*86400000)));assert.equal(p.error('date'),'');
});

// Servidor de ejemplo: los días 20 a 25 son San Valentín y el 30 es una temporada sin precio.
const season={name:'San Valentín',from:inDays(20),to:inDays(25),priced:true};
const priceFor=date=>{const on=date>=season.from&&date<=season.to,cents=on?113800:59900;return {...quote,lines:[{name:'Ramo Mediano',quantity:1,lineCents:cents}],subtotalCents:cents,ivaCents:0,totalCents:cents,date:date||null,season:on?season:null};};
const seasonal=body=>({status:200,body:priceFor(body.date)});
const days={today:inDays(0),last:inDays(90),todayTimes:['09-13','13-17','17-20','flexible'],closed:{[inDays(30)]:'temporada'}};
test('la fecha elegida en el carrito llega puesta y con su precio',async()=>{
  const p=open({html:'pedido.html',scripts:['assets/checkout.js'],url:'https://aurealidiaflorist.com/pedido.html',session:{'aurea-cart-zone':'Cuauhtémoc','aurea-cart-date':inDays(21)},dataset:{catalogSource:'api'},
    responses:{'/api/carrito':seasonal,'/api/entregas':{status:200,body:days}},catalog:{FloristCart:{items:()=>[{id:'1',quantity:1}],update(){}},FloristProducts:async()=>[],FloristCheckout:async()=>true}});
  await p.ready();
  assert.equal(p.ids.date.value,inDays(21));assert.equal(p.ids['checkout-total'].textContent,'$1,138 MXN');
  assert.equal(p.ids['checkout-season'].hidden,false);assert.equal(p.ids['checkout-season'].textContent,core.seasonText(season));
});
test('una fecha guardada que ya pasó se descarta',async()=>{
  const p=await page(null,{},seasonal,{days,session:{'aurea-cart-date':inDays(-1)}});
  assert.equal(p.calls.find(call=>call.path==='/api/carrito').body.date,undefined);
});
test('cambiar la fecha recalcula el total, lo explica junto al campo y se envía el precio nuevo',async()=>{
  const p=await page({status:503,body:{}},{},seasonal,{days});
  await p.pick(inDays(22));
  assert.equal(p.ids['checkout-total'].textContent,'$1,138 MXN');assert.match(p.ids['checkout-day-note'].textContent,/Precio de San Valentín.*Tu total ahora es de \$1,138 MXN/);
  assert.equal(p.session['aurea-cart-date'],inDays(22));
  await p.submit();assert.equal(p.sent()[0].body.expectedTotalCents,113800);assert.equal(p.sent()[0].body.date,inDays(22));
  await p.pick(inDays(3));
  assert.equal(p.ids['checkout-total'].textContent,'$599 MXN');assert.match(p.ids['checkout-day-note'].textContent,/Tu total ahora es de \$599 MXN/);assert.equal(p.ids['checkout-season'].hidden,true);
});
test('si se cambia dos veces seguidas gana la última fecha, aunque la primera respuesta llegue después; mientras tanto no se envía',async()=>{
  const waiting=[],p=await page({status:503,body:{}},{},body=>body.date?new Promise(resolve=>waiting.push(()=>resolve(seasonal(body)))):seasonal(body),{days});
  const first=p.pick(inDays(22)),second=p.pick(inDays(5));
  assert.equal(p.ids['checkout-submit'].disabled,true);await p.submit();assert.equal(p.sent().length,0);
  waiting[1]();await second;waiting[0]();await first;await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.ids['checkout-total'].textContent,'$599 MXN');assert.equal(p.ids['checkout-submit'].disabled,false);
});
test('una fecha de temporada sin precio lleva a WhatsApp y no se envía',async()=>{
  const p=await page({status:201,body:{}},{},seasonal,{days});
  await p.pick(inDays(30));
  assert.match(p.error('date'),/todavía no vendemos en línea/);
  const link=p.ids['checkout-day-note'].button('Pedir precio por WhatsApp ↗');assert.match(decodeURIComponent(link.href),/Ramo Mediano/);assert.ok(decodeURIComponent(link.href).includes(core.dayName(inDays(30))));
  await p.submit();assert.equal(p.sent().length,0);
  // Aunque la página no lo sepa, el servidor la rechaza y se explica igual.
  const unaware=await page({status:400,body:{code:'date',delivery:{reason:'temporada',next:inDays(31)}}},{},seasonal);
  await unaware.submit();assert.match(unaware.error('date'),/todavía no vendemos en línea/);assert.ok(unaware.ids['checkout-day-note'].button('Pedir precio por WhatsApp ↗'));
});
test('si el servidor responde que el total cambió por la temporada, se dice cuál',async()=>{
  const p=await page({status:409,body:{code:'total_changed',quote:priceFor(inDays(21))}},{},seasonal,{days});
  await p.submit();assert.match(p.notice(),/San Valentín/);assert.match(p.notice(),/\$1,138/);assert.equal(p.ids['checkout-total'].textContent,'$1,138 MXN');
});

// Cupo por horario: el día 7 ya no tiene lugar por la mañana.
const slots={...days,times:{[inDays(7)]:['09-13']}};
async function slotPage(order,values,extra={}){
  const {Element}=require('./fixtures/mini-dom.cjs'),p=await page(order,values,quote,{days:structuredClone(slots),...extra}),time=p.ids.time;
  time.append(...[['','Elige un horario'],...Object.entries(core.timeLabels)].map(([value,text])=>{const option=new Element('option',{value});option.textContent=text;return option;}));
  return Object.assign(p,{options:()=>time.options.filter(option=>option.value).map(option=>option.textContent+(option.disabled?' [no]':''))});
}
const LIBRES=['9:00–13:00','13:00–17:00','17:00–20:00','Horario flexible'];
test('un horario sin lugar se ve deshabilitado ese día, y vuelve al cambiar de fecha',async()=>{
  const p=await slotPage(null,{time:'09-13'});
  await p.pick(inDays(7));assert.deepEqual(p.options(),['9:00–13:00 · sin lugar [no]',...LIBRES.slice(1)]);
  assert.equal(p.ids.time.value,'','la elección que ya no cabe se quita');assert.match(p.error('time'),/ya no tiene lugar.*13:00–17:00/);assert.equal(p.error('date'),'');
  await p.pick(inDays(8));assert.deepEqual(p.options(),LIBRES);assert.equal(p.error('time'),'','el aviso era de la otra fecha');
  p.ids.time.value='13-17';await p.pick(inDays(7));assert.equal(p.ids.time.value,'13-17');assert.equal(p.error('time'),'');
});
test('si el horario se llenó mientras se escribía, el servidor lo dice y la página recuerda los que quedan',async()=>{
  const p=await slotPage({status:400,body:{code:'time',delivery:{reason:'horario_lleno',next:null,times:['17-20','flexible']}}},{date:inDays(9)});
  await p.submit();assert.match(p.error('time'),/Todavía puedes elegir 17:00–20:00 u horario flexible/);assert.equal(p.error('date'),'');
  assert.deepEqual(p.options(),['9:00–13:00 · sin lugar [no]','13:00–17:00 · sin lugar [no]','17:00–20:00','Horario flexible']);assert.equal(p.ids.time.value,'');
  p.ids.time.value='17-20';await p.ids['checkout-form'].fire('change');assert.equal(p.error('time'),'');
});
test('si el servidor no informó los días, el horario lleno se explica igual',async()=>{
  const p=await page({status:400,body:{code:'time',delivery:{reason:'horario_lleno',next:null,times:['flexible']}}},{});
  await p.submit();assert.match(p.error('time'),/Todavía puedes elegir horario flexible/);
});
test('si el lugar se acaba al pagar, no se cobra, se dice, y se elige otro horario con el mismo carrito',async()=>{
  const paid=delivery=>({status:409,body:{code:'date_unavailable',delivery}}),created={status:201,body:{order:'AL-270101-ABCD',key:'a'.repeat(64),totalCents:59900,clipKey:'demo',lines:quote.lines,subtotalCents:59900,ivaCents:0,shippingCents:0,zone:'Cuauhtémoc'}};
  const attempt=async delivery=>{
    const p=await slotPage(created,{date:inDays(9)},{pay:paid(delivery)});await p.submit();assert.equal(p.ids['checkout-payment'].hidden,false);
    p.ids['clip-card'].all().find(node=>node.tagName==='SELECT').value='tok_aprobada';await p.ids['payment-form'].fire('submit');assert.equal(p.ids['checkout-form'].hidden,false);return p;
  };
  const slot=await attempt({reason:'horario_lleno',next:null,times:['17-20','flexible']});
  assert.match(slot.notice(),/horario.*No se hizo ningún cobro: elige otro horario/);assert.match(slot.error('time'),/17:00–20:00/);assert.equal(slot.error('date'),'');assert.equal(slot.ids.date.value,inDays(9));
  const day=await attempt({reason:'lleno',next:inDays(10)});assert.match(day.notice(),/fecha.*No se hizo ningún cobro: elige otra fecha/);assert.match(day.error('date'),/ya no recibe más pedidos/);assert.equal(day.error('time'),'');
});
