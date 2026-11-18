import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseOrder} from '../src/order-input.mjs';
import {HttpError} from '../src/http.mjs';

const today='2026-11-16';
const valid=()=>({items:[{id:'1',quantity:2}],zone:'Coyoacán',expectedTotalCents:158968,name:'Ana  López',phone:'55 1234-5678',email:'Ana@Example.com ',recipient:'María Pérez',street:'Av. Universidad 1200, int. 4',neighborhood:'Del Valle',postalCode:'03100',date:'2026-11-20',time:'13-17',dedication:'Feliz cumpleaños\ncon cariño',notes:'',accepted:true});
const bad=(change,field)=>{
  const input={...valid(),...change};
  assert.throws(()=>parseOrder(input,{today}),error=>error instanceof HttpError&&error.status===400&&error.message==='Revisa los datos del pedido.'&&error.code===field,JSON.stringify(change)+' → '+field);
};

test('un pedido correcto se normaliza',()=>{
  const order=parseOrder(valid(),{today});
  assert.deepEqual(order,{items:[{id:'1',quantity:2}],zone:'Coyoacán',expectedTotalCents:158968,name:'Ana López',phone:'+525512345678',email:'ana@example.com',recipient:'María Pérez',street:'Av. Universidad 1200, int. 4',neighborhood:'Del Valle',postalCode:'03100',date:'2026-11-20',time:'13-17',dedication:'Feliz cumpleaños\ncon cariño',notes:''});
  for(const phone of ['5512345678','+52 55 1234 5678','52 5512345678','+52 1 55 1234 5678','(55) 1234.5678'])assert.equal(parseOrder({...valid(),phone},{today}).phone,'+525512345678',phone);
  assert.equal(parseOrder({...valid(),date:today},{today}).date,today);
  assert.equal(parseOrder({...valid(),date:'2027-02-14'},{today}).date,'2027-02-14');
});
test('cada campo se valida y el error nombra el primero inválido',()=>{
  bad({name:'A'},'name');bad({name:'x'.repeat(101)},'name');bad({name:5},'name');bad({name:'Ana\nLópez'},'name');
  bad({phone:'12345'},'phone');bad({phone:'551234567890123'},'phone');bad({phone:'cinco cinco'},'phone');
  bad({email:'ana@'},'email');bad({email:'ana example.com'},'email');bad({email:'a@b.c'+'d'.repeat(260)},'email');bad({email:'<a@b.com>'},'email');
  bad({recipient:''},'recipient');
  bad({street:'x'},'street');bad({street:'x'.repeat(151)},'street');
  bad({neighborhood:''},'neighborhood');
  bad({postalCode:'3100'},'postalCode');bad({postalCode:'0310A'},'postalCode');bad({postalCode:3100},'postalCode');
  bad({date:'2026-11-15'},'date');bad({date:'2026-02-30'},'date');bad({date:'20/11/2026'},'date');bad({date:'2027-02-15'},'date');
  bad({time:'08-10'},'time');bad({time:''},'time');
  bad({dedication:'x'.repeat(501)},'dedication');bad({notes:'x'.repeat(501)},'notes');bad({notes:'hola\u0000'},'notes');
  bad({accepted:false},'accepted');bad({accepted:'true'},'accepted');
  bad({expectedTotalCents:0},'expectedTotalCents');bad({expectedTotalCents:1589.5},'expectedTotalCents');bad({expectedTotalCents:'158968'},'expectedTotalCents');
  bad({zone:''},'zone');bad({zone:null},'zone');
});
test('rechaza estructura manipulada',()=>{
  for(const input of [null,[],'x',{...valid(),total:1},{...valid(),items:[]},{...valid(),items:[{id:'1',quantity:99}]},{...valid(),items:[{id:'1',quantity:1,price:1}]}])
    assert.throws(()=>parseOrder(input,{today}),error=>error instanceof HttpError&&error.status===400);
});
test('una fórmula en un texto libre se conserva como texto, sin interpretarse',()=>{
  const order=parseOrder({...valid(),dedication:'=HYPERLINK("http://malo.example","clic")',notes:'+52 @todos -1'},{today});
  assert.equal(order.dedication,'=HYPERLINK("http://malo.example","clic")');assert.equal(order.notes,'+52 @todos -1');
});
