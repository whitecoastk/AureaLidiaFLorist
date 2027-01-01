import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planSetup,applySetup,describeSetup,columnLetter} from '../src/sheet-setup.mjs';
import {parseDeliveries} from '../src/deliveries.mjs';
import {parseSeasons,seasonOn} from '../src/seasons.mjs';
import {DEFAULT_ZONES,SHIPPING_HEADERS,PEDIDOS_HEADERS,PEDIDOS_EXTRA,ENTREGAS_SLOTS,COTIZACIONES_HEADERS} from '../src/defaults.mjs';

const tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',cotizaciones:'Cotizaciones'};
const today=[{title:'Hoja 1',sheetId:0,columns:26},{title:'PreciosBase',sheetId:19,columns:26},{title:'FechasEspeciales',sheetId:65,columns:26}];
const headers=['id','name','price','image','description','category','popular','badge'];

test('la hoja actual necesita cinco cambios, en orden y sin tocar las otras pestañas',()=>{
  const plan=planSetup({meta:today,catalogHeaders:headers,tabs,currentCatalog:'Hoja 1'});
  assert.deepEqual(plan.map(step=>step.action),['rename','addColumn','addSheet','addSheet','addSheet']);
  assert.deepEqual(plan[0],{action:'rename',sheetId:0,from:'Hoja 1',to:'Catalogo'});
  assert.deepEqual(plan[1],{action:'addColumn',tab:'Catalogo',sheetId:0,index:8,header:'Disponible',options:['Sí','No','Disponibilidad'],grow:false});
  assert.equal(plan[2].title,'Envio');assert.deepEqual(plan[2].rows,[SHIPPING_HEADERS,...DEFAULT_ZONES]);assert.equal(plan[2].rows.length,17);
  assert.deepEqual(plan[3],{action:'addSheet',title:'Pedidos',rows:[[...PEDIDOS_HEADERS,...PEDIDOS_EXTRA]]});
  assert.deepEqual(plan[4],{action:'addSheet',title:'Cotizaciones',rows:[COTIZACIONES_HEADERS]});
  assert.ok(!JSON.stringify(plan).includes('PreciosBase'));
});
test('una hoja ya preparada no necesita cambios y lo existente nunca se sobrescribe',()=>{
  const ready=[{title:'Catalogo',sheetId:0,columns:26},{title:'Envio',sheetId:1,columns:26},{title:'Pedidos',sheetId:2,columns:26},{title:'Cotizaciones',sheetId:3,columns:26}];
  assert.deepEqual(planSetup({meta:ready,catalogHeaders:[...headers,'Disponible'],tabs,currentCatalog:'Hoja 1'}),[]);
  // Envio existe con otras tarifas: no se toca. "Disponibilidad" cuenta como la columna.
  const partial=planSetup({meta:[...today,{title:'envio',sheetId:7,columns:26}],catalogHeaders:[...headers,' disponibilidad '],tabs,currentCatalog:'Hoja 1'});
  assert.deepEqual(partial.map(step=>step.action+':'+(step.title||step.to)),['rename:Catalogo','addSheet:Pedidos','addSheet:Cotizaciones']);
});
test('si la cuadrícula no tiene columna libre se pide una, y sin pestaña de catálogo se detiene',()=>{
  const tight=planSetup({meta:[{title:'Hoja 1',sheetId:0,columns:8}],catalogHeaders:headers,tabs,currentCatalog:'Hoja 1'});
  assert.equal(tight.find(step=>step.action==='addColumn').grow,true);
  assert.throws(()=>planSetup({meta:[{title:'Otra',sheetId:5,columns:26}],catalogHeaders:[],tabs,currentCatalog:'Hoja 1'}),/pestaña del catálogo/);
});
test('columnLetter convierte índices a letras',()=>{
  assert.deepEqual([0,7,8,25,26,27,701,702].map(columnLetter),['A','H','I','Z','AA','AB','ZZ','AAA']);
});
test('applySetup ejecuta el plan con texto literal y congela encabezados',async()=>{
  const calls=[];
  const sheets={batchUpdate:async requests=>{calls.push(['batch',requests]);return {};},writeRange:async(tab,cell,values)=>{calls.push(['write',tab,cell,values]);return {};}};
  const plan=planSetup({meta:[{title:'Hoja 1',sheetId:0,columns:8}],catalogHeaders:headers,tabs,currentCatalog:'Hoja 1'});
  await applySetup(plan,sheets);
  assert.deepEqual(calls[0],['batch',[{updateSheetProperties:{properties:{sheetId:0,title:'Catalogo'},fields:'title'}}]]);
  assert.deepEqual(calls[1][1][0],{appendDimension:{sheetId:0,dimension:'COLUMNS',length:1}});
  assert.deepEqual(calls[2],['write','Catalogo','I1',[['Disponible']]]);
  const validation=calls[3][1][0].setDataValidation;
  assert.deepEqual(validation.range,{sheetId:0,startRowIndex:1,startColumnIndex:8,endColumnIndex:9});
  assert.deepEqual(validation.rule.condition.values.map(v=>v.userEnteredValue),['Sí','No','Disponibilidad']);
  assert.deepEqual(calls[4],['batch',[{addSheet:{properties:{title:'Envio',gridProperties:{frozenRowCount:1}}}}]]);
  assert.deepEqual(calls[5].slice(0,3),['write','Envio','A1']);assert.equal(calls[5][3].length,17);
  assert.equal(calls.filter(call=>call[0]==='write').length,4);
});
test('describeSetup explica el plan en palabras del propietario',()=>{
  const text=describeSetup(planSetup({meta:today,catalogHeaders:headers,tabs,currentCatalog:'Hoja 1'}));
  assert.match(text,/Renombrar la pestaña «Hoja 1» a «Catalogo»/);assert.match(text,/columna «Disponible»/);assert.match(text,/Crear la pestaña «Envio» con 16 zonas/);assert.match(text,/«Pedidos»/);assert.match(text,/«Cotizaciones»/);
  assert.match(describeSetup([]),/ya está preparada/);
});
test('Entregas se crea con celdas de texto, para que la fecha y la hora queden como se escriben, y sin límites puestos',async()=>{
  const all={...tabs,entregas:'Entregas'},ready=['Catalogo','Envio','Pedidos','Cotizaciones'].map((title,sheetId)=>({title,sheetId,columns:26}));
  const plan=planSetup({meta:ready,catalogHeaders:[...headers,'Disponible'],tabs:all,currentCatalog:'Hoja 1'});
  assert.deepEqual(plan.map(step=>step.action+':'+step.title),['addSheet:Entregas']);
  assert.deepEqual(parseDeliveries(plan[0].rows).rule('2027-02-14'),{max:null,cutoff:null,slots:{'09-13':null,'13-17':null,'17-20':null}});
  const calls=[];
  const sheets={batchUpdate:async requests=>{calls.push(...requests);return requests[0].addSheet?{replies:[{addSheet:{properties:{sheetId:77}}}]}:{};},writeRange:async(tab,cell,values)=>{calls.push({write:[tab,cell,values.length]});return {};}};
  await applySetup(plan,sheets);
  const text=calls.filter(call=>call.repeatCell).map(call=>call.repeatCell);
  assert.deepEqual(text.map(cell=>cell.range),[{sheetId:77,startColumnIndex:0,endColumnIndex:1},{sheetId:77,startColumnIndex:2,endColumnIndex:3}]);
  assert.ok(text.every(cell=>cell.cell.userEnteredFormat.numberFormat.type==='TEXT'));
  const limit=calls.find(call=>call.setDataValidation).setDataValidation;
  assert.deepEqual(limit.range,{sheetId:77,startRowIndex:1,startColumnIndex:1,endColumnIndex:2});assert.equal(limit.rule.condition.type,'NUMBER_GREATER_THAN_EQ');assert.equal(limit.rule.strict,true);
  assert.ok(calls.findIndex(call=>call.repeatCell)<calls.findIndex(call=>call.write),'el formato va antes que los datos');
  assert.match(describeSetup(plan),/«Entregas»/);assert.doesNotMatch(describeSetup(plan),/zonas/);
  assert.deepEqual(planSetup({meta:[...ready,{title:'Entregas',sheetId:9,columns:26}],catalogHeaders:[...headers,'Disponible'],tabs:all,currentCatalog:'Hoja 1'}),[]);
});
test('Temporadas se crea con las cuatro fechas sin multiplicador: ninguna se vende en línea hasta que tenga precio',async()=>{
  const all={...tabs,entregas:'Entregas',temporadas:'Temporadas'},ready=['Catalogo','Envio','Pedidos','Cotizaciones','Entregas'].map((title,sheetId)=>({title,sheetId,columns:26}));
  const plan=planSetup({meta:ready,catalogHeaders:[...headers,'Disponible'],tabs:all,currentCatalog:'Hoja 1'});
  assert.deepEqual(plan.map(step=>step.action+':'+step.title),['addSheet:Temporadas']);
  const seasons=parseSeasons(plan[0].rows),state=day=>seasonOn(seasons,day)?.multiplier;
  assert.deepEqual(seasons.problems,[]);
  for(const day of ['2027-02-08','2027-02-14','2027-02-16','2027-03-21','2027-05-10','2027-05-12','2027-09-21'])assert.equal(state(day),null,day);
  for(const day of ['2027-02-07','2027-02-17','2027-03-20','2027-03-22','2027-05-09','2027-05-13','2027-09-20','2027-09-22'])assert.equal(state(day),undefined,day);
  const calls=[];
  const sheets={batchUpdate:async requests=>{calls.push(...requests);return requests[0].addSheet?{replies:[{addSheet:{properties:{sheetId:78}}}]}:{};},writeRange:async(tab,cell,values)=>{calls.push({write:[tab,cell,values.length]});return {};}};
  await applySetup(plan,sheets);
  assert.deepEqual(calls.filter(call=>call.repeatCell).map(call=>call.repeatCell.range),[{sheetId:78,startColumnIndex:1,endColumnIndex:2},{sheetId:78,startColumnIndex:2,endColumnIndex:3}]);
  const limit=calls.find(call=>call.setDataValidation).setDataValidation;
  assert.deepEqual(limit.range,{sheetId:78,startRowIndex:1,startColumnIndex:3,endColumnIndex:4});
  assert.deepEqual(limit.rule,{condition:{type:'NUMBER_BETWEEN',values:[{userEnteredValue:'1'},{userEnteredValue:'5'}]},strict:true});
  assert.match(describeSetup(plan),/«Temporadas».*no se venden en línea/);
});

const sheetsReady=['Catalogo','Envio','Pedidos','Cotizaciones','Entregas'].map((title,sheetId)=>({title,sheetId,columns:title==='Pedidos'?22:26}));
const prepared=existing=>planSetup({meta:sheetsReady,catalogHeaders:[...headers,'Disponible'],tabs:{...tabs,entregas:'Entregas'},currentCatalog:'Hoja 1',existing});
test('a una hoja ya en uso se le agregan al final solo las columnas que faltan',async()=>{
  const plan=prepared({entregas:{headers:['Fecha','Máximo de pedidos','Hora límite','Nota'],width:4},pedidos:{headers:PEDIDOS_HEADERS,width:22}});
  assert.deepEqual(plan,[
    {action:'addColumns',tab:'Entregas',sheetId:4,index:4,headers:ENTREGAS_SLOTS,grow:0,min:0},
    {action:'addColumns',tab:'Pedidos',sheetId:2,index:22,headers:PEDIDOS_EXTRA,grow:4},
  ],'a la derecha de cualquier celda con contenido, aunque no tenga encabezado');
  const calls=[],sheets={batchUpdate:async requests=>{calls.push(...requests);return {};},writeRange:async(tab,cell,values)=>{calls.push([tab,cell,values]);return {};}};
  await applySetup(plan,sheets);
  assert.deepEqual(calls.filter(Array.isArray),[['Entregas','E1',[ENTREGAS_SLOTS]],['Pedidos','W1',[PEDIDOS_EXTRA]]]);
  assert.deepEqual(calls.find(call=>call.appendDimension).appendDimension,{sheetId:2,dimension:'COLUMNS',length:4});
  const limits=calls.filter(call=>call.setDataValidation);assert.equal(limits.length,1);
  assert.deepEqual(limits[0].setDataValidation.range,{sheetId:4,startRowIndex:1,startColumnIndex:4,endColumnIndex:7});
  assert.match(describeSetup(plan),/«Entregas».*«Ramos 9–13», «Ramos 13–17» y «Ramos 17–20»/);assert.match(describeSetup(plan),/«Pedidos».*«Origen»/);
});
test('repetir la preparación no cambia nada, y una columna que ya está no se repite',()=>{
  assert.deepEqual(prepared({entregas:{headers:['Fecha','Máximo de pedidos','Hora límite','Nota','ramos 9 - 13','Ramos 13-17','Ramos 17–20'],width:7},pedidos:{headers:[...PEDIDOS_HEADERS,...PEDIDOS_EXTRA],width:25}}),[]);
  assert.deepEqual(prepared({entregas:{headers:['Fecha','Máximo de pedidos','Hora límite','Ramos 13–17'],width:4},pedidos:{headers:[...PEDIDOS_HEADERS,'Abonos','Origen'],width:23}}).map(step=>step.headers),[['Ramos 9–13','Ramos 17–20'],['Abonado MXN','Tallos']]);
});
test('una hoja de Entregas nueva ya trae los horarios, con la misma regla de números',async()=>{
  const plan=planSetup({meta:sheetsReady.slice(0,4),catalogHeaders:[...headers,'Disponible'],tabs:{...tabs,entregas:'Entregas'},currentCatalog:'Hoja 1'});
  const calls=[],sheets={batchUpdate:async requests=>{calls.push(...requests);return requests[0].addSheet?{replies:[{addSheet:{properties:{sheetId:77}}}]}:{};},writeRange:async()=>({})};
  await applySetup(plan,sheets);
  assert.deepEqual(calls.filter(call=>call.setDataValidation).map(call=>[call.setDataValidation.range.startColumnIndex,call.setDataValidation.range.endColumnIndex]),[[1,2],[4,7]]);
});
test('Catalogo recibe la columna Tallos con las recetas conocidas, cada una en la fila de su arreglo',async()=>{
  const names=['Ramo Mediano','  bouquet de rosas rojas ','','Tulipanes que alegran el corazon'],plan=prepared({catalogo:{headers:[...headers,'Disponible'],width:11,names}});
  assert.deepEqual(plan,[{action:'addRecipes',tab:'Catalogo',sheetId:0,index:11,header:'Tallos',cells:['','24 rosa roja','','10 tulipán'],filled:[names[1],names[3]],grow:false}],'a la derecha de todo lo escrito');
  const calls=[],sheets={batchUpdate:async requests=>{calls.push(...requests);return {};},writeRange:async(...args)=>{calls.push(args);return {};}};
  await applySetup(plan,sheets);assert.deepEqual(calls,[['Catalogo','L1',[['Tallos'],[''],['24 rosa roja'],[''],['10 tulipán']]]]);assert.match(describeSetup(plan),/«Tallos» con la receta de 2 arreglos.*Los otros 2 quedan vacíos/);
  assert.deepEqual(prepared({catalogo:{headers:[...headers,'Disponible',' tallos '],width:10,names}}),[],'repetirlo no cambia nada');
  const fresh=planSetup({meta:[{title:'Hoja 1',sheetId:0,columns:9}],catalogHeaders:headers,tabs,currentCatalog:'Hoja 1',existing:{catalogo:{headers,width:8,names}}});
  assert.deepEqual(fresh.slice(1,3).map(({action,tab,index,grow})=>[action,tab,index,grow]),[['addColumn','Catalogo',8,false],['addRecipes','Catalogo',9,true]],'no se encima con Disponible');
});
