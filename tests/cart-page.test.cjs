const {test}=require('node:test'),assert=require('node:assert/strict');
const {open}=require('./fixtures/mini-dom.cjs');
const soon=require('../assets/core.js').localDate(new Date(Date.now()+3*86400000)); // El día ya está elegido; lo que falta es la zona.
const zones=[{name:'Cuauhtémoc',feeCents:0},{name:'Coyoacán',feeCents:20000}];
// Carrito con un arreglo. La respuesta imita al servidor: sin zona conocida no se puede pagar todavía.
async function page({canPay=true,stale=false,session={}}={}){
  const carrito=({items,zone})=>{const match=zones.find(entry=>entry.name===zone);return {status:200,body:{lines:items.map(item=>({...item,name:'Ramo Mediano',image:null,unitCents:59900,lineCents:59900})),removed:[],subtotalCents:59900,ivaCents:0,shippingCents:match?match.feeCents:null,zone:match?match.name:null,zoneKnown:Boolean(match),totalCents:59900+(match?.feeCents||0),payable:Boolean(match)&&!stale,stale}};};
  const p=open({html:'carrito.html',scripts:['assets/cart-page.js'],url:'https://aurealidiaflorist.com/carrito.html',session:{'aurea-cart-date':soon,...session},dataset:{catalogSource:'api'},responses:{'/api/carrito':carrito},
    catalog:{FloristCart:{MAX_QUANTITY:10,items:()=>[{id:'1',quantity:1}],update(){},message:()=>'pedido',reason:()=>''},FloristProducts:async()=>[],FloristZones:async()=>zones,FloristCheckout:async()=>canPay}});
  await p.ready();
  const pay=p.ids['cart-checkout'];
  return Object.assign(p,{pay,label:()=>pay.hidden?null:pay.textContent,note:()=>p.ids['cart-note'].textContent,
    async click(){let stopped=false;await pay.fire('click',{preventDefault(){stopped=true;}});return stopped;},
    async choose(zone){p.ids['cart-zone'].value=zone;await p.ids['cart-zone'].fire('change');await new Promise(resolve=>setImmediate(resolve));}});
}

test('sin zona elegida, el pago con tarjeta se ve y lleva a elegirla; no deja solo WhatsApp',async()=>{
  const p=await page();
  assert.equal(p.label(),'Elige tu zona para pagar con tarjeta');assert.match(p.note(),/pagar con tarjeta/);assert.doesNotMatch(p.note(),/no se realiza ningún cobro/);
  assert.equal(await p.click(),true,'no avanza sin zona');assert.equal(p.focused(),p.ids['cart-zone']);assert.equal(p.ids['cart-zone'].getAttribute('aria-invalid'),'true');
  await p.choose('Coyoacán');
  assert.equal(p.label(),'Continuar con mi pedido');assert.equal(p.ids['cart-zone'].getAttribute('aria-invalid'),null);assert.equal(await p.click(),false,'con zona sí avanza');assert.equal(p.pay.href,'/pedido.html');
});
test('con la zona recordada se puede continuar de inmediato',async()=>{
  const p=await page({session:{'aurea-cart-zone':'Cuauhtémoc'}});assert.equal(p.label(),'Continuar con mi pedido');
});
test('solo WhatsApp cuando de verdad no se puede pagar en línea',async()=>{
  const off=await page({canPay:false});assert.equal(off.label(),null);assert.match(off.note(),/no se realiza ningún cobro/);
  const old=await page({stale:true});assert.equal(old.label(),null);
  const other=await page();await other.choose('__otra');assert.equal(other.label(),null,'zona sin tarifa: se cotiza por WhatsApp');assert.equal(other.ids['cart-zone-help'].hidden,false);
});
