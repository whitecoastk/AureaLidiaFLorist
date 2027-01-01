// Precios de temporada según el día de ENTREGA, leídos de la pestaña Temporadas.
import {zoneKey} from './shipping.mjs';
import {parseDay,addDays,blank} from './days.mjs';

export const MIN=1,MAX=5;
export const NO_SEASONS={entries:[],problems:[]};

// undefined si no se entiende. Acepta 1.9 y 1,9.
function parseMultiplier(value){
  const number=typeof value==='string'&&/^\d+(?:[.,]\d+)?$/.test(value.trim())?Number(value.trim().replace(',','.')):value;
  return typeof number==='number'&&number>=MIN&&number<=MAX?number:undefined;
}

// multiplier null: esas fechas no se venden en línea. Un multiplicador mal escrito cierra solo su temporada y queda en
// problems; una fecha mal escrita no dice qué días cerrar, así que descarta la tabla completa.
export function parseSeasons(rows){
  const [header,...rest]=Array.isArray(rows)?rows:[];
  if(!header)return NO_SEASONS;
  const labels=header.map(zoneKey),columns=['temporada','desde','hasta','multiplicador'].map(label=>labels.indexOf(label));
  if(columns.includes(-1))throw Error('La pestaña Temporadas necesita las columnas Temporada, Desde, Hasta y Multiplicador.');
  const entries=[],problems=[];
  rest.forEach((row,index)=>{
    const [rawName,rawFrom,rawTo,rawMultiplier]=columns.map(column=>Array.isArray(row)?row[column]:undefined);
    if([rawName,rawFrom,rawTo,rawMultiplier].every(blank))return;
    const name=String(rawName??'').replace(/\s+/g,' ').trim().slice(0,60),where='Temporadas, fila '+(index+2)+' («'+name+'»): ';
    const from=parseDay(rawFrom),to=parseDay(rawTo);
    if(!from||!to)throw Error(where+'escribe Desde y Hasta como 14/02/2027.');
    if(to<from)throw Error(where+'«Hasta» es anterior a «Desde».');
    const multiplier=blank(rawMultiplier)?null:parseMultiplier(rawMultiplier);
    if(multiplier===undefined)problems.push({text:where+'el multiplicador debe ser un número entre '+MIN+' y '+MAX+', como 1.9. Mientras tanto, esas fechas no se venden en línea.',to});
    entries.push({name:name||'temporada',from,to,multiplier:multiplier??null});
  });
  return {entries,problems};
}

const length=({from,to})=>Date.parse(to)-Date.parse(from);
// Si se enciman gana la más corta; si duran lo mismo, la más alta. Sin precio se trata como la más alta: no se vende a ciegas.
export function seasonOn({entries},day){
  return entries.filter(({from,to})=>from<=day&&day<=to).sort((a,b)=>length(a)-length(b)||(b.multiplier??Infinity)-(a.multiplier??Infinity)||0)[0]||null;
}
// Temporadas que de verdad aplican algún día del periodo, en orden de fecha.
export function upcomingSeasons(seasons,today,last){
  const found=new Set();
  for(let day=today;day<=last;day=addDays(day,1)){const season=seasonOn(seasons,day);if(season)found.add(season);}
  return [...found];
}
// Lo que se cuenta a la página: priced false = escribir por WhatsApp.
export const publicSeason=season=>season?{name:season.name,from:season.from,to:season.to,priced:season.multiplier!==null}:null;
// Redondeado al peso, igual que la fórmula de la hoja. El multiplicador se lleva a diezmilésimas para no arrastrar error de coma flotante.
export const seasonCents=(cents,multiplier)=>multiplier===1?cents:Math.round(cents*Math.round(multiplier*10000)/1000000)*100;
