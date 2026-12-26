// Días de entrega: tope de pedidos por día, días cerrados y hora límite para hoy, leídos de la pestaña Entregas.
import {HttpError} from './http.mjs';
import {zoneKey} from './shipping.mjs';
import {stamp} from './orders-store.mjs';
import {TIME_SLOTS,HORIZON_DAYS} from './order-input.mjs';

const MAX_ORDERS=1000;
const WEEKDAYS=['domingo','lunes','martes','miercoles','jueves','viernes','sabado'];
const blank=value=>value===undefined||value===null||String(value).trim()==='';
const addDays=(day,count)=>new Date(Date.parse(day+'T12:00:00Z')+count*86400000).toISOString().slice(0,10);

// Fecha como se escribe en México (día/mes/año) o AAAA-MM-DD. Cualquier otra cosa es null: nunca se adivina.
export function parseDay(value){
  if(typeof value!=='string')return null;
  const text=value.trim(),iso=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/),local=text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const [year,month,day]=iso?iso.slice(1):local?[local[3],local[2],local[1]]:[];
  if(!year)return null;
  const result=year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0'),parsed=new Date(result+'T12:00:00Z');
  return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===result?result:null;
}

// Minutos desde medianoche. undefined si no se entiende.
function parseHour(value){
  const match=zoneKey(value).replace(/[\s.]/g,'').match(/^(\d{1,2})(?::(\d{2})(?::\d{2})?)?(am|pm)?$/);
  if(!match)return undefined;
  let hour=Number(match[1]);const minute=Number(match[2]||0);
  if(match[3]){if(hour<1||hour>12)return undefined;hour=hour%12+(match[3]==='pm'?12:0);}
  return hour<24&&minute<60?hour*60+minute:undefined;
}
function parseMax(value){
  const number=typeof value==='string'&&/^\d{1,4}$/.test(value.trim())?Number(value):value;
  return Number.isInteger(number)&&number>=0&&number<=MAX_ORDERS?number:undefined;
}

// Cada fila es «General», un día de la semana o una fecha. La más específica manda y sus celdas vacías se heredan.
export function parseDeliveries(rows){
  const [header,...rest]=Array.isArray(rows)?rows:[];
  const entries=new Map();
  if(header){
    const labels=header.map(zoneKey),columns=['fecha','maximo de pedidos','hora limite'].map(label=>labels.indexOf(label));
    if(columns.includes(-1))throw Error('La pestaña de entregas necesita las columnas Fecha, Máximo de pedidos y Hora límite.');
    rest.forEach((row,index)=>{
      const [when,rawMax,rawHour]=columns.map(column=>Array.isArray(row)?row[column]:undefined);
      if([when,rawMax,rawHour].every(blank))return;
      const name=String(when??'').trim(),where='Entregas, fila '+(index+2)+' («'+name+'»): ',word=zoneKey(name).replace(/s$/,'');
      const weekday=WEEKDAYS.findIndex(day=>day.replace(/s$/,'')===word);
      const key=word==='general'?'general':weekday>=0?'dia:'+weekday:parseDay(name);
      if(!key)throw Error(where+'escribe General, un día de la semana o una fecha como 14/02/2027.');
      if(entries.has(key))throw Error(where+'la fecha está repetida.');
      const max=blank(rawMax)?null:parseMax(rawMax),cutoff=blank(rawHour)?null:parseHour(rawHour);
      if(max===undefined)throw Error(where+'el máximo de pedidos debe ser un número entero entre 0 y '+MAX_ORDERS+'.');
      if(cutoff===undefined)throw Error(where+'la hora límite debe ser como 14:00.');
      entries.set(key,{max,cutoff});
    });
  }
  const rule=day=>{
    const levels=[entries.get(day),entries.get('dia:'+new Date(day+'T12:00:00Z').getUTCDay()),entries.get('general')];
    const pick=field=>levels.find(level=>level&&level[field]!==null)?.[field]??null;
    return {max:pick('max'),cutoff:pick('cutoff')};
  };
  // limited: hay algún tope que obligue a contar pedidos.
  return {rule,limited:[...entries.values()].some(({max})=>max>0)};
}

const SLOT_STARTS=TIME_SLOTS.filter(slot=>slot!=='flexible').map(slot=>Number(slot.slice(0,2))*60);
// «Flexible» sirve mientras quede algún horario por empezar.
const slotStart=slot=>slot==='flexible'?Math.max(...SLOT_STARTS):Number(slot.slice(0,2))*60;
// Un pedido sin pagar no aparta lugar. Cualquier otro estado, incluso uno que escriba el propietario, sí cuenta.
const FREES=/^(?:pendiente|vencid|cancelad|rechazad|reembols)/;
const MESSAGES={cerrado:'Ese día no hacemos entregas.',lleno:'Ese día ya no recibe más pedidos.',hora:'Ya no recibimos pedidos para hoy.',horario:'Ese horario ya empezó.'};

export function createDeliveries({catalog,store,now=Date.now,cacheMs=30000}){
  let cached=null,cachedAt=-Infinity,pending=null;

  async function rules(){
    const {deliveries}=await catalog.get();
    if(!deliveries)throw new HttpError(503,'Las fechas de entrega no están disponibles.');
    return deliveries;
  }
  async function count({limited}){
    const taken=new Map();
    if(!limited)return taken;
    for(const order of await store.list()){
      const day=FREES.test(order.status)?null:parseDay(order.deliveryDate);
      if(day)taken.set(day,(taken.get(day)||0)+1);
    }
    return taken;
  }
  function clock(){
    const text=stamp(now()),today=text.slice(0,10),minutes=Number(text.slice(11,13))*60+Number(text.slice(14,16));
    return {today,last:addDays(today,HORIZON_DAYS),todayTimes:TIME_SLOTS.filter(slot=>slotStart(slot)>minutes),minutes};
  }
  function reasonFor(day,{rule},taken,{today,todayTimes,minutes}){
    const {max,cutoff}=rule(day);
    if(max===0)return 'cerrado';
    if(day===today&&(!todayTimes.length||cutoff!==null&&minutes>=cutoff))return 'hora';
    return max!==null&&(taken.get(day)||0)>=max?'lleno':null;
  }

  // null si se puede entregar; si no, el motivo y el siguiente día libre. paying: el pedido ya se hizo a tiempo,
  // así que solo importa que el día siga abierto y con lugar.
  async function refusal({date,time,paying=false}){
    if(!date)return null;
    const current=await rules(),taken=await count(current),moment=clock();
    const reason=reasonFor(date,current,taken,moment);
    if(reason&&!(paying&&reason==='hora')){
      let next=addDays(date>moment.today?date:moment.today,1);
      while(next<=moment.last&&reasonFor(next,current,taken,moment))next=addDays(next,1);
      return {field:'date',message:MESSAGES[reason],delivery:{reason,next:next<=moment.last?next:null}};
    }
    if(!paying&&date===moment.today&&!moment.todayTimes.includes(time))return {field:'time',message:MESSAGES.horario,delivery:{reason:'horario',next:null}};
    return null;
  }

  // Para la página de pedido: qué días y horarios ofrecer. No dice cuántos pedidos hay.
  async function overview(){
    const current=await rules();
    if(!cached||now()-cachedAt>=cacheMs){
      pending||=count(current).then(taken=>{cached=taken;cachedAt=now();}).finally(()=>{pending=null;});
      await pending;
    }
    const moment=clock(),closed={};
    for(let day=moment.today;day<=moment.last;day=addDays(day,1)){
      const reason=reasonFor(day,current,cached,moment);
      if(reason)closed[day]=reason;
    }
    return {today:moment.today,last:moment.last,todayTimes:closed[moment.today]?[]:moment.todayTimes,closed};
  }
  return {refusal,overview};
}
