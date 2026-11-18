// Fuente de datos de ejemplo para desarrollo y pruebas: no toca Google ni necesita credenciales.
// El catálogo sale del respaldo de las 20 filas originales con la columna Disponible; las demás pestañas viven en memoria.
import fs from 'node:fs';
import path from 'node:path';
import {SHIPPING_HEADERS,DEFAULT_ZONES,PEDIDOS_HEADERS,COTIZACIONES_HEADERS} from '../src/defaults.mjs';

export function createFixtureSheets({root,tabs}){
  const availability=index=>index<14?'Sí':index<17?'No':'Disponibilidad';
  function catalogTable(){
    const source=JSON.parse(fs.readFileSync(path.join(root,'catalog-source.json'),'utf8'));
    return {cols:[...source.cols.map(col=>({label:col.label})),{label:'Disponible'}],rows:source.rows.map((row,index)=>({c:[...row.c,{v:availability(index)}]}))};
  }
  // Copias propias: escribir en una pestaña de ejemplo no debe alterar las constantes compartidas.
  const memory=new Map([[tabs.envio,[SHIPPING_HEADERS,...DEFAULT_ZONES].map(row=>[...row])]]);
  if(tabs.pedidos)memory.set(tabs.pedidos,[[...PEDIDOS_HEADERS]]);
  if(tabs.cotizaciones)memory.set(tabs.cotizaciones,[[...COTIZACIONES_HEADERS]]);
  const table=tab=>{if(!memory.has(tab))throw Error('Pestaña de ejemplo desconocida.');return memory.get(tab);};
  const columnIndex=letters=>[...letters].reduce((total,letter)=>total*26+letter.charCodeAt(0)-64,0)-1;

  return {
    async readTable(tab){
      if(tab!==tabs.catalogo)throw Error('Pestaña de ejemplo desconocida.');
      return catalogTable();
    },
    async readRows(tab){return table(tab).map(row=>[...row]);},
    async append(tab,row){const rows=table(tab);rows.push([...row]);return rows.length;},
    async writeRange(tab,cell,values){
      const match=String(cell).match(/^([A-Z]+)(\d+)$/);if(!match)throw Error('Celda inválida.');
      const rows=table(tab),startColumn=columnIndex(match[1]),startRow=Number(match[2])-1;
      values.forEach((line,rowOffset)=>{
        const target=rows[startRow+rowOffset]||(rows[startRow+rowOffset]=[]);
        line.forEach((value,columnOffset)=>{target[startColumn+columnOffset]=value;});
        for(let index=0;index<target.length;index++)if(target[index]===undefined)target[index]='';
      });
    },
    async updateRow(tab,rowNumber,row){table(tab)[rowNumber-1]=[...row];},
    async meta(){return [tabs.catalogo,...memory.keys()].map((title,index)=>({title,sheetId:index,columns:26}));},
  };
}
