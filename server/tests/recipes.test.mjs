// Ramos por armar y flor por comprar a partir de la columna Tallos.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseRecipe,recipesFrom,flowerList} from '../src/recipes.mjs';

const table=rows=>({cols:['id','name','Tallos'].map(label=>({label})),rows:rows.map(row=>({c:row.map(v=>v===null?null:{v})}))});
const recipes=recipesFrom(table([[1,'Ramo Mediano','24 rosa roja; 5 follaje'],[2,'Tulipanes','10 tulipán'],[3,'Sin cantidad',null],[4,'Mal escrito','muchas rosas'],[5,'Mixto','3 Rosas Rojas, 2 tulipanes']]));
const order=(products,stems='')=>({products,stems});

test('una receta se lee con punto y coma, coma o renglones; lo dudoso es null, no una adivinanza',()=>{
  const two=[{count:24,flower:'rosa roja'},{count:5,flower:'follaje'}];
  for(const text of ['24 rosa roja; 5 follaje','24 rosa roja;5 follaje;',' 24  rosa roja, 5 follaje','24 rosa roja\n5 follaje'])assert.deepEqual(parseRecipe(text),two,text);
  for(const text of ['',null,undefined,24,'rosa','24','24 rosas 5 follaje','0 rosa','-3 rosa','24 rosa; follaje','99999 rosa','1.5 rosa','24 '+'x'.repeat(61)])assert.equal(parseRecipe(text),null,String(text));
});
test('la flor suma ramos, cantidades, mayúsculas, acentos, singular y plural',()=>{
  const list=flowerList([order('2 × Ramo Mediano; 1 × Mixto'),order('1 × TULIPANES')],recipes);
  assert.deepEqual(list,{bouquets:[{name:'Mixto',quantity:1},{name:'Ramo Mediano',quantity:2},{name:'TULIPANES',quantity:1}],stems:[{flower:'rosa roja',count:51},{flower:'tulipanes',count:12},{flower:'follaje',count:10}],unknown:[]});
  const same=text=>flowerList([order('1 × Ramo inventado',text)],recipes).stems.length;
  for(const pair of ['1 girasol; 2 girasoles','1 clavel; 2 Claveles','1 follaje; 2 follajes','1 rosa inglesa; 2 rosas inglesas','1 lirio; 2 lirios'])assert.equal(same(pair),1,pair);assert.equal(same('1 rosa roja; 1 rosa blanca'),2);
});
test('un ramo sin receta, con una ilegible o que ya no está en el catálogo sale aparte con su cantidad',()=>{
  const list=flowerList([order('2 × Sin cantidad; 1 × Mal escrito'),order('3 × Nombre viejo'),order('1 × sin cantidad')],recipes);
  assert.deepEqual(list.stems,[]);assert.deepEqual(list.unknown,[{name:'Mal escrito',quantity:1,wrong:true},{name:'Nombre viejo',quantity:3,wrong:false},{name:'Sin cantidad',quantity:3,wrong:false}]);
});
test('los tallos anotados en el pedido cubren lo escrito a mano, una sola vez y sin sumarse a una receta',()=>{
  const byHand=flowerList([order('2 × Ramo de 50 rosas','100 rosa blanca')],recipes);assert.deepEqual([byHand.stems,byHand.unknown],[[{flower:'rosa blanca',count:100}],[]],'es el total, no por ramo');
  const mixed=flowerList([order('1 × Ramo de 50 rosas; 1 × Ramo Mediano; 1 × Sin cantidad','50 rosa blanca')],recipes);assert.deepEqual(mixed.stems.map(({flower,count})=>[flower,count]),[['rosa blanca',50],['rosa roja',24],['follaje',5]]);assert.deepEqual(mixed.unknown.map(({name})=>name),['Sin cantidad']);
  assert.deepEqual(flowerList([order('1 × Sin cantidad','8 lirio')],recipes).unknown,[],'si no hay otro ramo a mano, son de ese');
  assert.deepEqual(flowerList([order('1 × Ramo Mediano','24 rosa roja')],recipes).stems[0],{flower:'rosa roja',count:24},'con receta no se duplican');
  assert.deepEqual(flowerList([order('1 × Ramo a mano','como el de la foto')],recipes).unknown,[{name:'Ramo a mano',quantity:1,wrong:true}]);
});
test('sin la columna, o con una hoja rara, no falla: todo queda sin receta',()=>{
  const plain=recipesFrom({cols:[{label:'id'},{label:'Nombre'}],rows:[{c:[{v:1},{v:'Ramo Mediano'}]},{c:[null,null]},{}]});assert.deepEqual([...plain.keys()],['ramo mediano']);
  assert.deepEqual(flowerList([order('1 × Ramo Mediano')],plain).unknown,[{name:'Ramo Mediano',quantity:1,wrong:false}]);assert.deepEqual(flowerList([],plain),{bouquets:[],stems:[],unknown:[]});
});
