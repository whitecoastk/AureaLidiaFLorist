// Fuente de datos de ejemplo para desarrollo y pruebas: no toca Google ni necesita credenciales.
// El catálogo sale del respaldo de las 20 filas originales con la columna Disponible; las demás pestañas viven en memoria.
import fs from 'node:fs';
import path from 'node:path';
import {SHIPPING_HEADERS,DEFAULT_ZONES,PEDIDOS_HEADERS,PEDIDOS_EXTRA,COTIZACIONES_HEADERS,ENTREGAS_ROWS,TEMPORADAS_ROWS} from '../src/defaults.mjs';

const from=now=>count=>new Date(now-6*3600000+count*86400000).toISOString().slice(0,10);
// Reglas de entrega para probar la tienda, contadas desde hoy: un día cerrado, otro con un solo lugar y otro con cupo por horario.
export function demoDeliveries(now=Date.now()){
  const day=from(now);
  return [ENTREGAS_ROWS[0],['General',20,'',''],[day(10),0,'','Cerrado'],[day(12),1,'','Un solo lugar'],[day(5),'','','Cupo por horario',2,6,0]];
}

// Una temporada con precio y otra sin él. El 31 de diciembre de 2026 caen en San Valentín y el 21 de marzo.
export function demoSeasons(now=Date.now()){
  const day=from(now);
  return [TEMPORADAS_ROWS[0],['San Valentín',day(39),day(47),1.9],['Primavera',day(80),day(80),'']];
}

// prices: precios vigentes por id. Sin ellos quedan los de las filas originales, anteriores al IVA incluido.
export function createFixtureSheets({root,tabs,entregas=[ENTREGAS_ROWS[0]],temporadas=[TEMPORADAS_ROWS[0]],prices=new Map()}){
  const availability=index=>index<14?'Sí':index<17?'No':'Disponibilidad';
  function catalogTable(){
    const source=JSON.parse(fs.readFileSync(path.join(root,'catalog-source.json'),'utf8'));
    const priceAt=source.cols.findIndex(col=>col.label==='price'),cells=row=>row.c.map((cell,index)=>index===priceAt&&prices.has(String(row.c[0].v))?{v:prices.get(String(row.c[0].v))}:cell);
    return {cols:[...source.cols.map(col=>({label:col.label})),{label:'Disponible'}],rows:source.rows.map((row,index)=>({c:[...cells(row),{v:availability(index)}]}))};
  }
  // Copias propias: escribir en una pestaña de ejemplo no debe alterar las constantes compartidas.
  const memory=new Map([[tabs.envio,[SHIPPING_HEADERS,...DEFAULT_ZONES].map(row=>[...row])]]);
  if(tabs.entregas)memory.set(tabs.entregas,entregas.map(row=>[...row]));
  if(tabs.temporadas)memory.set(tabs.temporadas,temporadas.map(row=>[...row]));
  if(tabs.pedidos)memory.set(tabs.pedidos,[[...PEDIDOS_HEADERS,...PEDIDOS_EXTRA]]);
  if(tabs.cotizaciones)memory.set(tabs.cotizaciones,[[...COTIZACIONES_HEADERS]]);
  const table=tab=>{if(!memory.has(tab))throw Error('Pestaña de ejemplo desconocida.');return memory.get(tab);};
  const columnIndex=letters=>[...letters].reduce((total,letter)=>total*26+letter.charCodeAt(0)-64,0)-1;

  async function writeRange(tab,cell,values){
    const match=String(cell).match(/^([A-Z]+)(\d+)$/);if(!match)throw Error('Celda inválida.');
    const rows=table(tab),startColumn=columnIndex(match[1]),startRow=Number(match[2])-1;
    values.forEach((line,rowOffset)=>{
      const target=rows[startRow+rowOffset]||(rows[startRow+rowOffset]=[]);
      line.forEach((value,columnOffset)=>{target[startColumn+columnOffset]=value;});
      for(let index=0;index<target.length;index++)if(target[index]===undefined)target[index]='';
    });
  }

  return {
    async readTable(tab){
      if(tab!==tabs.catalogo)throw Error('Pestaña de ejemplo desconocida.');
      return catalogTable();
    },
    async readRows(tab){return table(tab).map(row=>[...row]);},
    async append(tab,row){const rows=table(tab);rows.push([...row]);return rows.length;},
    writeRange,
    async writeRanges(tab,ranges){for(const {cell,values} of ranges)await writeRange(tab,cell,values);},
    async updateRow(tab,rowNumber,row){table(tab)[rowNumber-1]=[...row];},
    async meta(){return [tabs.catalogo,...memory.keys()].map((title,index)=>({title,sheetId:index,columns:26}));},
  };
}
