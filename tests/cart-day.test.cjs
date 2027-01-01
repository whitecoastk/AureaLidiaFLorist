const {test}=require('node:test'),assert=require('node:assert/strict');
const {open}=require('./fixtures/mini-dom.cjs'),core=require('../assets/core.js'),cart=require('../assets/cart.js');
const inDays=count=>core.localDate(new Date(Date.now()+count*86400000));
const season={name:'San Valentín',from:inDays(20),to:inDays(25),priced:true},spring={name:'Primavera',from:inDays(30),to:inDays(30),priced:false};
const days={today:inDays(0),last:inDays(90),todayTimes:['flexible'],closed:{[inDays(30)]:'temporada',[inDays(12)]:'lleno'}};
// Responde como el servidor: precio según el día, y sin importes si la temporada no tiene precio.
function quote({items,zone,date}){
  const found=[season,spring].find(({from,to})=>date>=from&&date<=to)||null,unit=found?(found.priced?113800:null):59900,shippingCents=zone?10000:null;
  return {status:200,body:{lines:items.map(({id,quantity})=>({id,name:'Ramo Mediano',image:null,quantity,unitCents:unit,lineCents:unit&&unit*quantity})),removed:[],subtotalCents:unit,ivaCents:unit&&0,shippingCents,zone:zone||null,zoneKnown:Boolean(zone),totalCents:unit&&unit+(shippingCents||0),date:date||null,season:found,payable:Boolean(zone&&unit),stale:false}};
}
async function page({session={},responses={},canPay=true}={}){
  const items=[{id:'1',quantity:1}];
  const p=open({html:'carrito.html',scripts:['assets/cart-page.js'],url:'https://aurealidiaflorist.com/carrito.html',session,dataset:{catalogSource:'api'},
    responses:{'/api/carrito':quote,'/api/entregas':{status:200,body:days},...responses},
    catalog:{FloristCart:{...cart,items:()=>items,update(){}},FloristProducts:async()=>[],FloristZones:async()=>[{name:'Miguel Hidalgo',feeCents:10000}],FloristCheckout:async()=>canPay}});
  await p.ready();
  const settle=()=>new Promise(resolve=>setTimeout(resolve,5)); // La página no espera la respuesta; la prueba sí.
  const set=async(id,value)=>{p.ids[id].value=value;await p.ids[id].fire('change');await settle();};
  const text=id=>p.ids[id].textContent;
  return Object.assign(p,{pick:value=>set('cart-date',value),zone:value=>set('cart-zone',value),text,pay:()=>p.ids['cart-checkout'].hidden?null:text('cart-checkout'),note:()=>p.ids['cart-date-note'].hidden?'':text('cart-date-note'),ready2pay:()=>!p.ids['cart-checkout'].hidden&&text('cart-checkout')==='Continuar con mi pedido',
    async click(){let stopped=false;await p.ids['cart-checkout'].fire('click',{preventDefault(){stopped=true;}});return stopped;}});
}

test('primero el día y luego la zona: sin los dos no se puede continuar',async()=>{
  const p=await page();
  assert.equal(p.ids['cart-date'].min,inDays(0));assert.equal(p.ids['cart-date'].max,inDays(90));
  assert.equal(p.text('cart-total'),'$599 MXN');assert.equal(p.pay(),'Elige el día y la zona para pagar con tarjeta');assert.match(p.text('cart-note'),/Elige el día y la zona/);
  assert.equal(await p.click(),true,'no avanza');assert.equal(p.focused(),p.ids['cart-date']);assert.equal(p.ids['cart-date'].getAttribute('aria-invalid'),'true');
  await p.zone('Miguel Hidalgo');assert.equal(p.pay(),'Elige el día para pagar con tarjeta');assert.equal(await p.click(),true);
  await p.pick(inDays(3));assert.equal(p.ready2pay(),true);assert.equal(p.text('cart-total'),'$699 MXN');assert.equal(p.note(),'');assert.equal(await p.click(),false,'con día y zona sí avanza');assert.equal(p.ids['cart-date'].getAttribute('aria-invalid'),null);
});
test('una fecha de temporada cambia el precio y dice por qué; la elección se recuerda',async()=>{
  const p=await page({session:{'aurea-cart-zone':'Miguel Hidalgo'}});
  await p.pick(inDays(21));
  assert.equal(p.text('cart-total'),'$1,238 MXN');assert.equal(p.note(),core.seasonText(season));assert.equal(p.ready2pay(),true);
  assert.equal(p.session['aurea-cart-date'],inDays(21));assert.ok(decodeURIComponent(p.ids['cart-whatsapp'].href).includes('Día de entrega: '+core.dayName(inDays(21))));
  const back=await page({session:p.session});
  assert.equal(back.ids['cart-date'].value,inDays(21));assert.equal(back.text('cart-total'),'$1,238 MXN');
});
test('una temporada sin precio no muestra importes y lleva a WhatsApp con el arreglo y la fecha',async()=>{
  const p=await page({session:{'aurea-cart-zone':'Miguel Hidalgo'}});
  await p.pick(inDays(30));
  assert.equal(p.text('cart-total'),'Por confirmar');assert.equal(p.pay(),null,'sin precio no se ofrece tarjeta');assert.match(p.note(),/todavía no vendemos en línea/);
  assert.equal(p.text('cart-whatsapp'),'Pedir precio por WhatsApp ↗');const message=decodeURIComponent(p.ids['cart-whatsapp'].href);
  assert.match(message,/Ramo Mediano/);assert.ok(message.includes(core.dayName(inDays(30))));assert.doesNotMatch(message,/NaN|null|\$0/);
  await p.pick(inDays(3));assert.equal(p.text('cart-whatsapp'),'Enviar pedido por WhatsApp ↗');assert.equal(p.ready2pay(),true);
});
test('un día lleno o fuera de rango se explica y no deja continuar; lo guardado que ya pasó se descarta',async()=>{
  const p=await page({session:{'aurea-cart-zone':'Miguel Hidalgo','aurea-cart-date':inDays(-2)}});
  assert.equal(p.ids['cart-date'].value,'');
  await p.pick(inDays(12));assert.match(p.note(),/ya no recibe más pedidos/);assert.equal(p.pay(),'Elige otro día para pagar con tarjeta');
  await p.pick(inDays(200));assert.match(p.note(),/próximos 90 días/);assert.equal(p.ready2pay(),false);assert.equal(p.calls.at(-1).body.date,undefined);
});
test('si no se pueden consultar los días, el carrito sigue funcionando y decide el servidor',async()=>{
  const p=await page({session:{'aurea-cart-zone':'Miguel Hidalgo'},responses:{'/api/entregas':null}});
  await p.pick(inDays(30));assert.match(p.note(),/todavía no vendemos en línea/);assert.equal(p.ready2pay(),false);
  await p.pick(inDays(3));assert.equal(p.ready2pay(),true);
});
