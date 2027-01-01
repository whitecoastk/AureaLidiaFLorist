// Fuente de datos de ejemplo para desarrollo y pruebas: no toca Google ni necesita credenciales.
// El catálogo sale del respaldo de las 20 filas originales con la columna Disponible; las demás pestañas viven en memoria.
import fs from 'node:fs';
import path from 'node:path';
import {SHIPPING_HEADERS,DEFAULT_ZONES,PEDIDOS_HEADERS,PEDIDOS_EXTRA,COTIZACIONES_HEADERS,ENTREGAS_ROWS,TEMPORADAS_ROWS,STARTING_RECIPES} from '../src/defaults.mjs';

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

// Pedidos inventados para ver el taller con trabajo: el día con cupo por horario (dentro de 5 días), hoy y mañana, con varias zonas para repartir.
export function demoOrders(now=Date.now()){
  const day=from(now),stampOf=days=>day(days)+' 10:15:00',code=day(0).slice(2).replaceAll('-','');
  const order=(id,{status,products,total,shipping=0,name,phone='',recipient='',zone,address='',date,time,dedication='',notes='',origin='WhatsApp',paid='',payments='',stems='',email='',payment='',receipt=''})=>
    ['AL-'+code+'-'+id,stampOf(-1),status,products,total-shipping,'',shipping,total,name,phone,email,recipient,zone,address,day(date),time,dedication,notes,payment,receipt,stampOf(-1),origin,paid,payments,stems];
  const paid=(cents,method)=>stampOf(-1)+' · $'+cents+' · '+method+' · Propietario';
  return [
    order('DEMA',{status:'apartado',products:'2 × Ramo Mediano',total:1398,shipping:200,name:'Lucía Ejemplo',phone:'+525500000001',recipient:'Julia Ejemplo',zone:'Coyoacán',address:'Calle de Ejemplo 12, Del Carmen',date:5,time:'9:00–13:00',dedication:'Con todo mi cariño',paid:500,payments:paid(500,'transferencia')}),
    order('DEMB',{status:'pagado',products:'1 × Ramo Mediano',total:599,name:'Marta Ejemplo',phone:'+525500000002',email:'marta@example.com',recipient:'Rosa Ejemplo',zone:'Cuauhtémoc',address:'Avenida Inventada 45, Centro, C.P. 06000',date:5,time:'13:00–17:00',origin:'Página',payment:'pago-demo',receipt:'DEMO1'}),
    order('DEMC',{status:'listo',products:'1 × Ramo de 50 rosas rojas',total:1800,name:'Óscar Ejemplo',phone:'+525500000003',zone:'Recoge en tienda',date:5,time:'13:00–17:00',origin:'Mostrador',paid:1800,payments:paid(1800,'efectivo'),stems:'50 rosa roja; 5 follaje'}),
    order('DEMD',{status:'sin anticipo',products:'1 × Ramo Mediano',total:799,shipping:200,name:'Irene Ejemplo',zone:'Iztapalapa',date:5,time:'13:00–17:00',notes:'Pregunta el viernes si confirma'}),
    order('DEME',{status:'apartado',products:'1 × Ramo Mediano',total:599,name:'Teo Ejemplo',zone:'Benito Juárez',date:0,time:'Horario flexible',paid:200,payments:paid(200,'efectivo')}),
    order('DEMF',{status:'apartado',products:'2 × Bouquet de Rosas Rojas',total:1198,shipping:200,name:'Nora Ejemplo',phone:'+525500000006',recipient:'Elena Ejemplo',zone:'Coyoacán',address:'Calle de Prueba 8, Del Carmen, C.P. 04100',date:1,time:'9:00–13:00',dedication:'Feliz cumpleaños, mamá',notes:'Tocar el timbre de arriba',paid:300,payments:paid(300,'transferencia')}),
    order('DEMG',{status:'pagado',products:'1 × Rosa Inglesa',total:499,name:'Iván Ejemplo',phone:'+525500000007',email:'ivan@example.com',recipient:'Sara Ejemplo',zone:'Cuauhtémoc',address:'Avenida Inventada 90, Roma Norte, C.P. 06700',date:1,time:'9:00–13:00',dedication:'Para siempre',origin:'Página',payment:'pago-demo-2',receipt:'DEMO2',notes:'[sistema] Confirmación enviada al cliente.'}),
    order('DEMH',{status:'listo',products:'1 × El Amor de mi Vida',total:799,name:'Paula Ejemplo',phone:'+525500000008',recipient:'Hugo Ejemplo',zone:'Cuauhtémoc',address:'Calle Ficticia 3, Centro, C.P. 06000',date:1,time:'9:00–13:00',paid:799,payments:paid(799,'tarjeta')}),
    order('DEMJ',{status:'apartado',products:'1 × Ramo de girasoles; 1 × Bouquet de Rosas Rojas',total:1100,shipping:200,name:'Raúl Ejemplo',phone:'+525500000009',recipient:'Gloria Ejemplo',zone:'Iztapalapa',address:'Andador de Muestra 21, C.P. 09000',date:1,time:'13:00–17:00',dedication:'Gracias por todo',paid:500,payments:paid(500,'efectivo'),stems:'12 girasol; 4 follaje'}),
    order('DEMK',{status:'apartado',products:'1 × Florero Grande',total:1799,name:'Alma Ejemplo',phone:'+525500000010',zone:'Recoge en tienda',date:1,time:'17:00–20:00',notes:'Pasa a las 6',paid:900,payments:paid(900,'efectivo'),origin:'Mostrador'}),
  ];
}

// prices: precios vigentes por id. Sin ellos quedan los de las filas originales, anteriores al IVA incluido.
export function createFixtureSheets({root,tabs,entregas=[ENTREGAS_ROWS[0]],temporadas=[TEMPORADAS_ROWS[0]],pedidos=[],prices=new Map(),recipes=STARTING_RECIPES}){
  const availability=index=>index<14?'Sí':index<17?'No':'Disponibilidad';
  function catalogTable(){
    const source=JSON.parse(fs.readFileSync(path.join(root,'catalog-source.json'),'utf8'));
    const stems=new Map(recipes),nameAt=source.cols.findIndex(col=>col.label==='name'),priceAt=source.cols.findIndex(col=>col.label==='price'),cells=row=>row.c.map((cell,index)=>index===priceAt&&prices.has(String(row.c[0].v))?{v:prices.get(String(row.c[0].v))}:cell);
    return {cols:[...source.cols.map(col=>({label:col.label})),{label:'Disponible'},{label:'Tallos'}],rows:source.rows.map((row,index)=>({c:[...cells(row),{v:availability(index)},{v:stems.get(row.c[nameAt].v)??''}]}))};
  }
  // Copias propias: escribir en una pestaña de ejemplo no debe alterar las constantes compartidas.
  const memory=new Map([[tabs.envio,[SHIPPING_HEADERS,...DEFAULT_ZONES].map(row=>[...row])]]);
  if(tabs.entregas)memory.set(tabs.entregas,entregas.map(row=>[...row]));
  if(tabs.temporadas)memory.set(tabs.temporadas,temporadas.map(row=>[...row]));
  if(tabs.pedidos)memory.set(tabs.pedidos,[[...PEDIDOS_HEADERS,...PEDIDOS_EXTRA],...pedidos.map(row=>[...row])]);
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
