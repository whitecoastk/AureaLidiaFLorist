import {test} from 'node:test';
import assert from 'node:assert/strict';
import {zoneKey,parseShipping} from '../src/shipping.mjs';
import {DEFAULT_ZONES} from '../src/defaults.mjs';

test('zoneKey ignora acentos, mayúsculas y espacios',()=>{
  assert.equal(zoneKey(' Coyoacán '),zoneKey('COYOACAN'));
  assert.equal(zoneKey('Gustavo  A.   Madero'),'gustavo a. madero');
  assert.equal(zoneKey(null),'');
});
test('parseShipping convierte filas en zonas con tarifa en centavos',()=>{
  const zones=parseShipping([['Zona','Tarifa MXN'],['Cuauhtémoc',0],['Miguel Hidalgo',100],[],['Coyoacán','200.50']]);
  assert.deepEqual(zones,[{name:'Cuauhtémoc',key:'cuauhtemoc',feeCents:0},{name:'Miguel Hidalgo',key:'miguel hidalgo',feeCents:10000},{name:'Coyoacán',key:'coyoacan',feeCents:20050}]);
  assert.equal(parseShipping([['  zona ','TARIFA mxn','Notas'],['Tlalpan',300,'lejos']])[0].feeCents,30000);
  assert.deepEqual(parseShipping([['Zona','Tarifa MXN']]),[]);
});
test('parseShipping rechaza tarifas y zonas inválidas',()=>{
  for(const fee of ['',-5,'cien',20000,null,true,'1e3',10000.001])assert.throws(()=>parseShipping([['Zona','Tarifa MXN'],['Tlalpan',fee]]),/Tarifa/,'tarifa '+String(fee));
  assert.throws(()=>parseShipping([['Zona','Tarifa MXN'],['Coyoacán',100],['coyoacan',200]]),/repetida/);
  assert.throws(()=>parseShipping([['Zona','Costo'],['Tlalpan',100]]),/Zona y Tarifa MXN/);
  assert.throws(()=>parseShipping([]),/Zona y Tarifa MXN/);
  assert.throws(()=>parseShipping([['Zona','Tarifa MXN'],['x'.repeat(101),100]]),/Zona/);
  assert.throws(()=>parseShipping([['Zona','Tarifa MXN'],['',100]]),/Zona/);
});
test('las zonas iniciales son las 16 alcaldías con las tarifas decididas por el propietario',()=>{
  const zones=parseShipping([['Zona','Tarifa MXN'],...DEFAULT_ZONES]);
  assert.equal(zones.length,16);
  const fee=name=>zones.find(z=>z.key===zoneKey(name)).feeCents;
  for(const name of ['Cuauhtémoc','Benito Juárez','Azcapotzalco'])assert.equal(fee(name),0);
  for(const name of ['Miguel Hidalgo','Gustavo A. Madero','Iztacalco'])assert.equal(fee(name),10000);
  for(const name of ['Coyoacán','Iztapalapa','Cuajimalpa de Morelos'])assert.equal(fee(name),20000);
  for(const name of ['Álvaro Obregón','La Magdalena Contreras','Milpa Alta','Tláhuac','Tlalpan','Venustiano Carranza','Xochimilco'])assert.equal(fee(name),30000);
});
