// Preparación de la hoja: calcula qué falta y lo aplica. Nunca borra ni sobrescribe celdas con contenido.
import {zoneKey} from './shipping.mjs';
import {SHIPPING_HEADERS,DEFAULT_ZONES,PEDIDOS_HEADERS,COTIZACIONES_HEADERS} from './defaults.mjs';

export const AVAILABILITY_OPTIONS=['Sí','No','Disponibilidad'];

export function columnLetter(index){
  let letters='';
  for(let n=index+1;n>0;n=Math.floor((n-1)/26))letters=String.fromCharCode(65+(n-1)%26)+letters;
  return letters;
}

// meta: [{title, sheetId, columns}] · catalogHeaders: primera fila de la pestaña del catálogo · currentCatalog: su nombre actual.
export function planSetup({meta,catalogHeaders,tabs,currentCatalog}){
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
  if(!find(tabs.envio))plan.push({action:'addSheet',title:tabs.envio,rows:[SHIPPING_HEADERS,...DEFAULT_ZONES]});
  if(!find(tabs.pedidos))plan.push({action:'addSheet',title:tabs.pedidos,rows:[PEDIDOS_HEADERS]});
  if(!find(tabs.cotizaciones))plan.push({action:'addSheet',title:tabs.cotizaciones,rows:[COTIZACIONES_HEADERS]});
  return plan;
}

export async function applySetup(plan,sheets){
  for(const step of plan){
    if(step.action==='rename')await sheets.batchUpdate([{updateSheetProperties:{properties:{sheetId:step.sheetId,title:step.to},fields:'title'}}]);
    else if(step.action==='addColumn'){
      if(step.grow)await sheets.batchUpdate([{appendDimension:{sheetId:step.sheetId,dimension:'COLUMNS',length:1}}]);
      await sheets.writeRange(step.tab,columnLetter(step.index)+'1',[[step.header]]);
      // Lista desplegable: evita errores de captura que dejarían el catálogo sin actualizar.
      await sheets.batchUpdate([{setDataValidation:{range:{sheetId:step.sheetId,startRowIndex:1,startColumnIndex:step.index,endColumnIndex:step.index+1},rule:{condition:{type:'ONE_OF_LIST',values:step.options.map(option=>({userEnteredValue:option}))},showCustomUi:true,strict:true}}}]);
    }else if(step.action==='addSheet'){
      await sheets.batchUpdate([{addSheet:{properties:{title:step.title,gridProperties:{frozenRowCount:1}}}}]);
      await sheets.writeRange(step.title,'A1',step.rows);
    }
  }
}

export function describeSetup(plan){
  if(!plan.length)return 'La hoja ya está preparada: no hay nada que cambiar.';
  return plan.map((step,index)=>(index+1)+'. '+(
    step.action==='rename'?'Renombrar la pestaña «'+step.from+'» a «'+step.to+'».':
    step.action==='addColumn'?'Agregar la columna «'+step.header+'» en '+columnLetter(step.index)+'1 de «'+step.tab+'», con lista desplegable: '+step.options.join(' / ')+'. Las celdas quedan vacías para que tú las llenes.':
    step.rows.length>1?'Crear la pestaña «'+step.title+'» con '+(step.rows.length-1)+' zonas y sus tarifas.':
    'Crear la pestaña «'+step.title+'» con sus encabezados ('+step.rows[0].length+' columnas).')).join('\n');
}
