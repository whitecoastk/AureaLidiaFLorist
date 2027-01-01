import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {quote,parseCart} from '../src/pricing.mjs';
import {parseShipping} from '../src/shipping.mjs';
import {parseSeasons} from '../src/seasons.mjs';
import {DEFAULT_ZONES} from '../src/defaults.mjs';
import {HttpError} from '../src/http.mjs';

const require=createRequire(import.meta.url);
const core=require('../../assets/core.js');
const product=(id,name,price,extra={})=>({id,name,slug:'p-'+id,status:'published',availability:'available',priceType:'fixed',price,images:['resources/foto-'+id+'.jpg'],description:'',category:'ramos',occasions:[],flowers:[],colors:[],variations:[],...extra});
const products=[product('1','Ramo Mediano',599),product('2','Ramo Elegante Rosas',899),product('3','Agotado',700,{availability:'unavailable'}),product('4','Por confirmar',700,{availability:'confirm'}),product('5','Referencia',700,{priceType:'reference'}),product('6','Borrador',700,{status:'draft'}),product('7','Con opciones',700,{variations:[{id:'a',label:'A',priceType:'fixed',price:700}]})];
const zones=parseShipping([['Zona','Tarifa MXN'],...DEFAULT_ZONES]);
const run=(items,zone=null)=>quote({items,zone},{products,zones,ivaRate:0.16,core});

test('dos arreglos de 599 y uno de 899 a Miguel Hidalgo',()=>{
  const result=run([{id:'1',quantity:2},{id:'2',quantity:1}],'Miguel Hidalgo');
  assert.deepEqual(result.lines[0],{id:'1',name:'Ramo Mediano',image:'resources/foto-1.jpg',quantity:2,unitCents:69484,lineCents:138968});
  assert.equal(result.lines[1].unitCents,104284);
  assert.equal(result.subtotalCents,209700);assert.equal(result.ivaCents,33552);assert.equal(result.shippingCents,10000);assert.equal(result.totalCents,253252);
  assert.equal(result.zone,'Miguel Hidalgo');assert.equal(result.zoneKnown,true);assert.equal(result.payable,true);assert.deepEqual(result.removed,[]);
});
test('la zona coincide sin importar acentos, mayúsculas o espacios',()=>{
  const result=run([{id:'1',quantity:1}],'  coyoacan ');
  assert.equal(result.zone,'Coyoacán');assert.equal(result.shippingCents,20000);assert.equal(result.totalCents,89484);assert.equal(result.payable,true);
});
test('zona desconocida o ausente: total solo de productos y no se puede pagar',()=>{
  const unknown=run([{id:'1',quantity:1}],'Ecatepec');
  assert.equal(unknown.zoneKnown,false);assert.equal(unknown.shippingCents,null);assert.equal(unknown.zone,null);assert.equal(unknown.totalCents,69484);assert.equal(unknown.payable,false);
  const missing=run([{id:'1',quantity:1}]);
  assert.equal(missing.zone,null);assert.equal(missing.zoneKnown,false);assert.equal(missing.payable,false);assert.equal(missing.totalCents,69484);
});
test('zona sin costo se puede pagar con envío en cero',()=>{
  const result=run([{id:'1',quantity:1}],'Cuauhtémoc');
  assert.equal(result.shippingCents,0);assert.equal(result.totalCents,69484);assert.equal(result.payable,true);
});
test('lo que ya no se vende se retira con su motivo y bloquea el pago',()=>{
  const result=run([{id:'1',quantity:1},{id:'999',quantity:1},{id:'3',quantity:2},{id:'4',quantity:1},{id:'5',quantity:1},{id:'6',quantity:1},{id:'7',quantity:1}],'Cuauhtémoc');
  assert.deepEqual(result.lines.map(line=>line.id),['1']);
  assert.deepEqual(result.removed,[{id:'999',name:null,reason:'not_found'},{id:'3',name:'Agotado',reason:'unavailable'},{id:'4',name:'Por confirmar',reason:'not_buyable'},{id:'5',name:'Referencia',reason:'not_buyable'},{id:'6',name:null,reason:'not_found'},{id:'7',name:'Con opciones',reason:'not_buyable'}]);
  assert.equal(result.totalCents,69484);assert.equal(result.payable,false);
});
test('si todo se retira el total es cero y no hay envío',()=>{
  const result=run([{id:'3',quantity:1}],'Miguel Hidalgo');
  assert.deepEqual(result.lines,[]);assert.equal(result.subtotalCents,0);assert.equal(result.ivaCents,0);assert.equal(result.shippingCents,null);assert.equal(result.totalCents,0);assert.equal(result.payable,false);
});
test('el precio usado es siempre el del catálogo actual',()=>{
  const cheaper=quote({items:[{id:'1',quantity:1}],zone:'Cuauhtémoc'},{products:[product('1','Ramo Mediano',650)],zones,ivaRate:0.16,core});
  assert.equal(cheaper.lines[0].unitCents,75400);assert.equal(cheaper.totalCents,75400);
});
test('parseCart acepta un carrito correcto y normaliza la zona',()=>{
  assert.deepEqual(parseCart({items:[{id:'1',quantity:2}],zone:' Coyoacán '}),{items:[{id:'1',quantity:2}],zone:'Coyoacán',date:null});
  assert.deepEqual(parseCart({items:[{id:'a-B_9',quantity:10}]}),{items:[{id:'a-B_9',quantity:10}],zone:null,date:null});
  assert.equal(parseCart({items:[{id:'1',quantity:1}],zone:''}).zone,null);
  assert.equal(parseCart({items:[{id:'1',quantity:1}],zone:null}).zone,null);
});
test('parseCart rechaza cualquier carrito manipulado',()=>{
  const item={id:'1',quantity:1};
  const bad=[null,[],'x',42,{},{items:[]},{items:'1'},{items:Array.from({length:21},(_,i)=>({id:String(i),quantity:1}))},
    {items:[item,item]},{items:[item],total:1},{items:[{...item,price:1}]},{items:[{id:'1'}]},{items:[null]},{items:[[]]},
    {items:[{id:1,quantity:1}]},{items:[{id:'',quantity:1}]},{items:[{id:'<script>',quantity:1}]},{items:[{id:'x'.repeat(65),quantity:1}]},
    ...[-1,0,1.5,11,'2',null,NaN,Infinity,true].map(quantity=>({items:[{id:'1',quantity}]})),
    {items:[item],zone:'x'.repeat(101)},{items:[item],zone:5},{items:[item],zone:{}}];
  for(const input of bad)assert.throws(()=>parseCart(input),error=>error instanceof HttpError&&error.status===400&&error.message==='Carrito inválido.',JSON.stringify(input)?.slice(0,80));
});
test('con el IVA incluido se cobra el precio de la hoja, sin sumarle nada',()=>{
  const result=quote({items:[{id:'1',quantity:2}],zone:'Cuauhtémoc'},{products:[product('1','Ramo Mediano',695)],zones,ivaRate:0,core});
  assert.equal(result.lines[0].unitCents,69500);assert.equal(result.subtotalCents,139000);assert.equal(result.ivaCents,0);assert.equal(result.totalCents,139000);assert.equal(result.payable,true);
});

const seasons=parseSeasons([['Temporada','Desde','Hasta','Multiplicador'],['San Valentín','08/02/2027','16/02/2027',1.9],['Primavera','21/03/2027','21/03/2027','']]);
const dated=(date,extra={})=>quote({items:[{id:'1',quantity:2}],zone:'Miguel Hidalgo',date},{products,zones,ivaRate:0,core,seasons,today:'2026-12-31',...extra});
test('el precio depende del día de entrega: cambia el arreglo, no el envío',()=>{
  for(const day of ['2027-02-07','2027-02-17']){const result=dated(day);assert.equal(result.totalCents,129800,day);assert.equal(result.season,null);assert.equal(result.date,day);}
  for(const day of ['2027-02-08','2027-02-14','2027-02-16']){
    const result=dated(day);
    assert.equal(result.lines[0].unitCents,113800,day);assert.equal(result.shippingCents,10000);assert.equal(result.totalCents,237600);assert.equal(result.payable,true);
    assert.deepEqual(result.season,{name:'San Valentín',from:'2027-02-08',to:'2027-02-16',priced:true});
  }
});
test('una fecha de temporada sin precio no se cobra ni muestra importes',()=>{
  const result=dated('2027-03-21');
  assert.equal(result.payable,false);assert.equal(result.season.priced,false);
  for(const amount of [result.totalCents,result.subtotalCents,result.ivaCents,result.lines[0].unitCents,result.lines[0].lineCents])assert.equal(amount,null);
  assert.equal(result.lines[0].name,'Ramo Mediano');assert.equal(result.shippingCents,10000);
});
test('sin fecha se cotiza para entregar hoy; si hoy no tiene precio de temporada, queda el de siempre',()=>{
  assert.equal(dated(null).totalCents,129800);assert.equal(dated(null).date,null);
  assert.equal(dated(null,{today:'2027-02-10'}).totalCents,237600);
  const spring=dated(null,{today:'2027-03-21'});assert.equal(spring.totalCents,129800);assert.equal(spring.season,null);assert.equal(spring.payable,true);
});
test('si no se sabe qué fechas son de temporada, no se cobra',()=>{
  const result=dated('2027-02-14',{seasons:null});assert.equal(result.payable,false);assert.equal(result.totalCents,129800);
});
test('parseCart acepta una fecha real y rechaza cualquier otra cosa',()=>{
  const items=[{id:'1',quantity:1}];
  assert.equal(parseCart({items,date:'2027-02-14'}).date,'2027-02-14');assert.equal(parseCart({items}).date,null);assert.equal(parseCart({items,date:null}).date,null);
  for(const date of ['14/02/2027','2027-02-30','2027-2-14','',20270214,{}])assert.throws(()=>parseCart({items,date}),HttpError,String(date));
});
