import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createApp,createLimiter} from '../src/http.mjs';
import {createCatalog} from '../src/catalog.mjs';
import {carritoRoute} from '../src/routes/carrito.mjs';
import {SHIPPING_HEADERS,DEFAULT_ZONES} from '../src/defaults.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const tabs={catalogo:'Catalogo',envio:'Envio'};
const header=['id','name','price','image','description','category','Disponible'];
const table=rows=>({cols:header.map(label=>({label})),rows:rows.map(r=>({c:r.map(v=>({v}))}))});

function setup(){
  const state={now:0,price:599,available:'Sí',fail:false};
  const sheets={
    readTable:async()=>{if(state.fail)throw Error('Google Sheets respondió 500');return table([[1,'Ramo Mediano',state.price,'ramo-rojo.jpg','x','ramos',state.available],[2,'Ramo Elegante Rosas',899,'ramo-rojo.jpg','x','ramos','Sí']]);},
    readRows:async()=>[SHIPPING_HEADERS,...DEFAULT_ZONES],
  };
  const catalog=createCatalog({sheets,tabs,previous,convert,now:()=>state.now});
  const app=createApp({allowedOrigins:['https://aurealidiaflorist.com'],routes:[{method:'POST',path:'/api/carrito',limiter:createLimiter({limit:60,windowMs:60000,now:()=>state.now}),handler:carritoRoute({catalog,ivaRate:0.16,core})}]});
  const send=(body,{ip='1.1.1.1',type='application/json'}={})=>app(new Request('http://api.test/api/carrito',{method:'POST',headers:{'Content-Type':type,Origin:'https://aurealidiaflorist.com'},body:typeof body==='string'?body:JSON.stringify(body)}),{ip});
  return {state,send};
}
const cart={items:[{id:'1',quantity:2},{id:'2',quantity:1}],zone:'Miguel Hidalgo'};

test('cotiza con IVA y envío, y responde solo al origen del sitio',async()=>{
  const {send}=setup();const response=await send(cart);
  assert.equal(response.status,200);assert.equal(response.headers.get('access-control-allow-origin'),'https://aurealidiaflorist.com');assert.equal(response.headers.get('cache-control'),'no-store');
  const body=await response.json();
  assert.equal(body.totalCents,253252);assert.equal(body.shippingCents,10000);assert.equal(body.ivaCents,33552);assert.equal(body.payable,true);assert.equal(body.stale,false);
  assert.equal(body.lines[0].name,'Ramo Mediano');
});
test('carritos manipulados responden 400 sin cotizar',async()=>{
  const {send}=setup();
  const bad=[{items:[{id:'1',quantity:-1}]},{items:[{id:'1',quantity:0}]},{items:[{id:'1',quantity:1.5}]},{items:[{id:'1',quantity:11}]},{items:[{id:'1',quantity:'2'}]},
    {items:Array.from({length:21},(_,i)=>({id:String(i),quantity:1}))},{items:[{id:'1',quantity:1},{id:'1',quantity:1}]},{items:[{id:'1',quantity:1,price:1}]},
    {items:[{id:'1',quantity:1}],total:1},{items:[]},{items:[{id:'1',quantity:1}],zone:'x'.repeat(101)}];
  for(const input of bad){
    const response=await send(input);assert.equal(response.status,400,JSON.stringify(input).slice(0,80));assert.deepEqual(await response.json(),{error:'Carrito inválido.'});
  }
});
test('cuerpo enorme 413, tipo distinto de JSON 415, JSON roto 400',async()=>{
  const {send}=setup();
  assert.equal((await send({items:[{id:'1',quantity:1}],zone:'x'.repeat(9000)})).status,413);
  assert.equal((await send(cart,{type:'text/plain'})).status,415);
  assert.equal((await send('{"items":')).status,400);
});
test('la petición 61 de una misma IP en un minuto recibe 429',async()=>{
  const {send}=setup();
  for(let i=0;i<60;i++)assert.equal((await send(cart,{ip:'9.9.9.9'})).status,200);
  const blocked=await send(cart,{ip:'9.9.9.9'});
  assert.equal(blocked.status,429);assert.deepEqual(await blocked.json(),{error:'Demasiadas solicitudes. Intenta en un minuto.'});
  assert.equal((await send(cart,{ip:'8.8.8.8'})).status,200);
});
test('si la hoja cambia, la siguiente cotización usa el precio y la disponibilidad nuevos',async()=>{
  const {state,send}=setup();
  assert.equal((await (await send(cart)).json()).lines[0].unitCents,69484);
  state.now=61000;state.price=650;
  assert.equal((await (await send(cart)).json()).lines[0].unitCents,75400);
  state.now=122000;state.available='No';
  const body=await (await send(cart)).json();
  assert.deepEqual(body.removed,[{id:'1',name:'Ramo Mediano',reason:'unavailable'}]);assert.equal(body.payable,false);assert.deepEqual(body.lines.map(line=>line.id),['2']);
});
test('con copia vencida se cotiza pero no se puede pagar; sin catálogo responde 503',async()=>{
  const {state,send}=setup();
  await send(cart);state.now=61000;state.fail=true;
  const stale=await (await send(cart)).json();
  assert.equal(stale.stale,true);assert.equal(stale.payable,false);assert.equal(stale.totalCents,253252);
  const down=setup();down.state.fail=true;
  const response=await down.send(cart);assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:'Catálogo no disponible.'});
});
