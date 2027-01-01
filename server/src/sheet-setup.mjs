// Preparación de la hoja: calcula qué falta y lo aplica. Nunca borra ni sobrescribe celdas con contenido.
import {zoneKey} from './shipping.mjs';
import {SHIPPING_HEADERS,DEFAULT_ZONES,PEDIDOS_HEADERS,PEDIDOS_EXTRA,COTIZACIONES_HEADERS,ENTREGAS_ROWS,ENTREGAS_SLOTS,TEMPORADAS_ROWS,STARTING_RECIPES} from './defaults.mjs';
import {MIN,MAX} from './seasons.mjs';
import {SLOTS,slotColumn} from './slots.mjs';

export const AVAILABILITY_OPTIONS=['Sí','No','Disponibilidad'];

export function columnLetter(index){
  let letters='';
  for(let n=index+1;n>0;n=Math.floor((n-1)/26))letters=String.fromCharCode(65+(n-1)%26)+letters;
  return letters;
}

// meta: [{title, sheetId, columns}] · catalogHeaders: primera fila de la pestaña del catálogo · currentCatalog: su nombre actual.
// existing: {entregas,pedidos} con sus encabezados y su ancho, para agregar al final lo que falte sin tapar nada.
// existing.catalogo lleva además names: el nombre del arreglo de cada fila, para escribir su receta en la fila que le toca.
export function planSetup({meta,catalogHeaders,tabs,currentCatalog,existing={}}){
  const find=title=>meta.find(sheet=>zoneKey(sheet.title)===zoneKey(title));
  const plan=[];
  let catalog=find(tabs.catalogo);
  if(!catalog){
    catalog=find(currentCatalog);
    if(!catalog)throw Error('No encuentro la pestaña del catálogo («'+tabs.catalogo+'» o «'+currentCatalog+'»).');
    plan.push({action:'rename',sheetId:catalog.sheetId,from:catalog.title,to:tabs.catalogo});
  }
  if(!catalogHeaders.some(header=>['disponible','disponibilidad'].includes(zoneKey(header)))){
    const index=catalogHeaders.length;
    plan.push({action:'addColumn',tab:tabs.catalogo,sheetId:catalog.sheetId,index,header:'Disponible',options:AVAILABILITY_OPTIONS,grow:Number.isInteger(catalog.columns)&&catalog.columns<=index});
  }
  const sheetNow=existing.catalogo;
  if(sheetNow&&!sheetNow.headers.some(header=>zoneKey(header)==='tallos')){
    const taken=plan.find(step=>step.action==='addColumn'),index=Math.max(sheetNow.width,sheetNow.headers.length,taken?taken.index+1:0),known=new Map(STARTING_RECIPES.map(([name,recipe])=>[zoneKey(name),recipe]));
    const cells=sheetNow.names.map(name=>known.get(zoneKey(name))||'');
    plan.push({action:'addRecipes',tab:tabs.catalogo,sheetId:catalog.sheetId,index,header:'Tallos',cells,filled:sheetNow.names.filter((_,row)=>cells[row]),grow:Number.isInteger(catalog.columns)&&catalog.columns<=index});
  }
  const columns=(title,current,missing,extra)=>{
    const sheet=title&&current?find(title):null;
    if(!sheet||!missing.length)return;
    const index=Math.max(current.width,current.headers.length);
    plan.push({action:'addColumns',tab:sheet.title,sheetId:sheet.sheetId,index,headers:missing,grow:Number.isInteger(sheet.columns)?Math.max(0,index+missing.length-sheet.columns):0,...extra});
  };
  if(existing.entregas)columns(tabs.entregas,existing.entregas,ENTREGAS_SLOTS.filter((_,position)=>slotColumn(existing.entregas.headers.map(zoneKey),SLOTS[position])<0),{min:0});
  if(existing.pedidos)columns(tabs.pedidos,existing.pedidos,PEDIDOS_EXTRA.filter(label=>!existing.pedidos.headers.some(header=>String(header??'').trim()===label)));
  if(!find(tabs.envio))plan.push({action:'addSheet',title:tabs.envio,rows:[SHIPPING_HEADERS,...DEFAULT_ZONES]});
  // Fecha y hora van como texto: quedan tal como se escriben, sin depender del idioma de la hoja.
  if(tabs.entregas&&!find(tabs.entregas))plan.push({action:'addSheet',title:tabs.entregas,rows:ENTREGAS_ROWS,textColumns:[0,2],numbers:[{column:1,min:0},{column:4,count:SLOTS.length,min:0}],summary:'para el máximo de pedidos por día, el cupo de ramos por horario, los días cerrados y la hora límite. Los números quedan vacíos: no limita nada hasta que los escribas.'});
  if(tabs.temporadas&&!find(tabs.temporadas))plan.push({action:'addSheet',title:tabs.temporadas,rows:TEMPORADAS_ROWS,textColumns:[1,2],numbers:[{column:3,min:MIN,max:MAX}],summary:'para los precios según el día de entrega: San Valentín, 21 de marzo, Día de las Madres y 21 de septiembre. El multiplicador queda vacío: esas fechas no se venden en línea hasta que lo escribas.'});
  if(!find(tabs.pedidos))plan.push({action:'addSheet',title:tabs.pedidos,rows:[[...PEDIDOS_HEADERS,...PEDIDOS_EXTRA]]});
  if(!find(tabs.cotizaciones))plan.push({action:'addSheet',title:tabs.cotizaciones,rows:[COTIZACIONES_HEADERS]});
  return plan;
}

// Solo números: evita que una palabra deje la pestaña sin leerse.
function numberRule(sheetId,{column,count=1,min,max}){
  const condition=max===undefined?{type:'NUMBER_GREATER_THAN_EQ',values:[min]}:{type:'NUMBER_BETWEEN',values:[min,max]};
  return {setDataValidation:{range:{sheetId,startRowIndex:1,startColumnIndex:column,endColumnIndex:column+count},rule:{condition:{...condition,values:condition.values.map(value=>({userEnteredValue:String(value)}))},strict:true}}};
}

export async function applySetup(plan,sheets){
  for(const step of plan){
    if(step.action==='rename')await sheets.batchUpdate([{updateSheetProperties:{properties:{sheetId:step.sheetId,title:step.to},fields:'title'}}]);
    else if(step.action==='addColumn'){
      if(step.grow)await sheets.batchUpdate([{appendDimension:{sheetId:step.sheetId,dimension:'COLUMNS',length:1}}]);
      await sheets.writeRange(step.tab,columnLetter(step.index)+'1',[[step.header]]);
      // Lista desplegable: evita errores de captura que dejarían el catálogo sin actualizar.
      await sheets.batchUpdate([{setDataValidation:{range:{sheetId:step.sheetId,startRowIndex:1,startColumnIndex:step.index,endColumnIndex:step.index+1},rule:{condition:{type:'ONE_OF_LIST',values:step.options.map(option=>({userEnteredValue:option}))},showCustomUi:true,strict:true}}}]);
    }else if(step.action==='addRecipes'){
      if(step.grow)await sheets.batchUpdate([{appendDimension:{sheetId:step.sheetId,dimension:'COLUMNS',length:1}}]);
      await sheets.writeRange(step.tab,columnLetter(step.index)+'1',[step.header,...step.cells].map(cell=>[cell]));
    }else if(step.action==='addColumns'){
      if(step.grow)await sheets.batchUpdate([{appendDimension:{sheetId:step.sheetId,dimension:'COLUMNS',length:step.grow}}]);
      await sheets.writeRange(step.tab,columnLetter(step.index)+'1',[step.headers]);
      if(step.min!==undefined)await sheets.batchUpdate([numberRule(step.sheetId,{column:step.index,count:step.headers.length,min:step.min})]);
    }else if(step.action==='addSheet'){
      const created=await sheets.batchUpdate([{addSheet:{properties:{title:step.title,gridProperties:{frozenRowCount:1}}}}]);
      if(step.textColumns){
        const {sheetId}=created.replies[0].addSheet.properties;
        await sheets.batchUpdate([
          ...step.textColumns.map(index=>({repeatCell:{range:{sheetId,startColumnIndex:index,endColumnIndex:index+1},cell:{userEnteredFormat:{numberFormat:{type:'TEXT'}}},fields:'userEnteredFormat.numberFormat'}})),
          ...step.numbers.map(rule=>numberRule(sheetId,rule)),
        ]);
      }
      await sheets.writeRange(step.title,'A1',step.rows);
    }
  }
}

export function describeSetup(plan){
  if(!plan.length)return 'La hoja ya está preparada: no hay nada que cambiar.';
  return plan.map((step,index)=>(index+1)+'. '+(
    step.action==='rename'?'Renombrar la pestaña «'+step.from+'» a «'+step.to+'».':
    step.action==='addColumn'?'Agregar la columna «'+step.header+'» en '+columnLetter(step.index)+'1 de «'+step.tab+'», con lista desplegable: '+step.options.join(' / ')+'. Las celdas quedan vacías para que tú las llenes.':
    step.action==='addRecipes'?'Agregar al final de «'+step.tab+'», en '+columnLetter(step.index)+'1, la columna «'+step.header+'» con la receta de '+step.filled.length+' arreglos para que la revises'+(step.filled.length?': '+new Intl.ListFormat('es').format(step.filled):'')+'. Los otros '+step.cells.filter((cell,row)=>!cell).length+' quedan vacíos.':
    step.action==='addColumns'?'Agregar al final de «'+step.tab+'», desde '+columnLetter(step.index)+'1, '+(step.headers.length>1?'las columnas ':'la columna ')+new Intl.ListFormat('es').format(step.headers.map(header=>'«'+header+'»'))+'. Las celdas quedan vacías.':
    step.summary?'Crear la pestaña «'+step.title+'» '+step.summary:
    step.rows.length>1?'Crear la pestaña «'+step.title+'» con '+(step.rows.length-1)+' zonas y sus tarifas.':
    'Crear la pestaña «'+step.title+'» con sus encabezados ('+step.rows[0].length+' columnas).')).join('\n');
}
