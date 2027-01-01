// Días de entrega: tope de pedidos por día, cupo de ramos por horario, días cerrados y hora límite para hoy, leídos de la pestaña Entregas.
import {HttpError} from './http.mjs';
import {zoneKey} from './shipping.mjs';
import {stamp} from './orders-store.mjs';
import {TIME_SLOTS,HORIZON_DAYS} from './order-input.mjs';
import {parseDay,addDays,blank} from './days.mjs';
import {seasonOn} from './seasons.mjs';
import {SLOTS,occupancy,capacity,overflow} from './slots.mjs';

export {parseDay};

const MAX_ORDERS=1000,MAX_BOUQUETS=1000;
const WEEKDAYS=['domingo','lunes','martes','miercoles','jueves','viernes','sabado'];

// Minutos desde medianoche. undefined si no se entiende.
function parseHour(value){
  const match=zoneKey(value).replace(/[\s.]/g,'').match(/^(\d{1,2})(?::(\d{2})(?::\d{2})?)?(am|pm)?$/);
  if(!match)return undefined;
  let hour=Number(match[1]);const minute=Number(match[2]||0);
  if(match[3]){if(hour<1||hour>12)return undefined;hour=hour%12+(match[3]==='pm'?12:0);}
  return hour<24&&minute<60?hour*60+minute:undefined;
}
function parseMax(value,limit){
  const number=typeof value==='string'&&/^\d{1,4}$/.test(value.trim())?Number(value):value;
  return Number.isInteger(number)&&number>=0&&number<=limit?number:undefined;
}
// «Ramos 9–13», con cualquier guion o con «a». -1 si falta: ese horario no tiene límite.
const slotColumn=(labels,slot)=>labels.findIndex(label=>{
  const match=label.match(/^ramos (\d{1,2})\s*(?:[-‐-―]|a)\s*(\d{1,2})$/);
  return match&&match[1].padStart(2,'0')+'-'+match[2]===slot;
});

// Cada fila es «General», un día de la semana o una fecha. La más específica manda y sus celdas vacías se heredan.
export function parseDeliveries(rows){
  const [header,...rest]=Array.isArray(rows)?rows:[];
  const entries=new Map();
  if(header){
    const labels=header.map(zoneKey),columns=['fecha','maximo de pedidos','hora limite'].map(label=>labels.indexOf(label));
    if(columns.includes(-1))throw Error('La pestaña de entregas necesita las columnas Fecha, Máximo de pedidos y Hora límite.');
    const slotColumns=SLOTS.map(slot=>slotColumn(labels,slot));
    rest.forEach((row,index)=>{
      const [when,rawMax,rawHour]=columns.map(column=>Array.isArray(row)?row[column]:undefined);
      const rawSlots=slotColumns.map(column=>Array.isArray(row)&&column>=0?row[column]:undefined);
      if([when,rawMax,rawHour,...rawSlots].every(blank))return;
      const name=String(when??'').trim(),where='Entregas, fila '+(index+2)+' («'+name+'»): ',word=zoneKey(name).replace(/s$/,'');
      const weekday=WEEKDAYS.findIndex(day=>day.replace(/s$/,'')===word);
      const key=word==='general'?'general':weekday>=0?'dia:'+weekday:parseDay(name);
      if(!key)throw Error(where+'escribe General, un día de la semana o una fecha como 14/02/2027.');
      if(entries.has(key))throw Error(where+'la fecha está repetida.');
      const max=blank(rawMax)?null:parseMax(rawMax,MAX_ORDERS),cutoff=blank(rawHour)?null:parseHour(rawHour);
      if(max===undefined)throw Error(where+'el máximo de pedidos debe ser un número entero entre 0 y '+MAX_ORDERS+'.');
      if(cutoff===undefined)throw Error(where+'la hora límite debe ser como 14:00.');
      const slots=rawSlots.map((value,position)=>{
        const limit=blank(value)?null:parseMax(value,MAX_BOUQUETS);
        if(limit===undefined)throw Error(where+'los ramos de '+SLOTS[position].replace('-','–').replace(/^0/,'')+' deben ser un número entero entre 0 y '+MAX_BOUQUETS+'.');
        return limit;
      });
      entries.set(key,{max,cutoff,...Object.fromEntries(SLOTS.map((slot,position)=>[slot,slots[position]]))});
    });
  }
  const rule=day=>{
    const levels=[entries.get(day),entries.get('dia:'+new Date(day+'T12:00:00Z').getUTCDay()),entries.get('general')];
    const pick=field=>levels.find(level=>level&&level[field]!==null)?.[field]??null;
    return {max:pick('max'),cutoff:pick('cutoff'),slots:Object.fromEntries(SLOTS.map(slot=>[slot,pick(slot)]))};
  };
  // limited: hay algún tope que obligue a contar pedidos.
  return {rule,limited:[...entries.values()].some(entry=>entry.max>0||SLOTS.some(slot=>entry[slot]>0))};
}

const SLOT_STARTS=SLOTS.map(slot=>Number(slot.slice(0,2))*60);
// «Flexible» sirve mientras quede algún horario por empezar.
const slotStart=slot=>slot==='flexible'?Math.max(...SLOT_STARTS):Number(slot.slice(0,2))*60;
const MESSAGES={cerrado:'Ese día no hacemos entregas.',lleno:'Ese día ya no recibe más pedidos.',hora:'Ya no recibimos pedidos para hoy.',horario:'Ese horario ya empezó.',horario_lleno:'Ese horario ya no tiene lugar para tu pedido.',temporada:'Para esa fecha todavía no vendemos en línea.'};

export function createDeliveries({catalog,store,now=Date.now,cacheMs=30000}){
  let cached=null,cachedAt=-Infinity,pending=null;

  // paying: el precio ya quedó en el pedido, así que no hace falta saber las temporadas.
  async function rules({paying=false}={}){
    const {deliveries,seasons}=await catalog.get();
    if(!deliveries||!seasons&&!paying)throw new HttpError(503,'Las fechas de entrega no están disponibles.');
    return {...deliveries,seasons};
  }
  async function count({limited},except){
    return occupancy(limited?await store.list():[],{except});
  }
  function clock(){
    const text=stamp(now()),today=text.slice(0,10),minutes=Number(text.slice(11,13))*60+Number(text.slice(14,16));
    return {today,last:addDays(today,HORIZON_DAYS),todayTimes:TIME_SLOTS.filter(slot=>slotStart(slot)>minutes),minutes};
  }
  // Horarios de ese día donde caben tantos ramos. paying: el pedido se hizo a tiempo, aunque su horario acabe de empezar.
  function roomFor(day,{rule},taken,{today,todayTimes},{bouquets=1,paying=false}={}){
    const available=day===today&&!paying?todayTimes:TIME_SLOTS,limit=capacity(rule(day).slots,taken.on(day),SLOTS.filter(slot=>!available.includes(slot)));
    return available.filter(time=>!overflow({time,bouquets},taken.on(day),limit));
  }
  const shut=({max,slots})=>max===0||SLOTS.every(slot=>slots[slot]===0);
  function reasonFor(day,current,taken,moment,wanted={}){
    const {rule,seasons}=current,{today,todayTimes,minutes}=moment,{max,cutoff}=rule(day);
    if(shut(rule(day)))return 'cerrado';
    if(!wanted.paying&&day===today&&(!todayTimes.length||cutoff!==null&&minutes>=cutoff))return 'hora';
    if(max!==null&&taken.on(day).orders>=max||!roomFor(day,current,taken,moment,wanted).length)return 'lleno';
    // Temporada sin multiplicador: todavía no tiene precio.
    return !wanted.paying&&seasons&&seasonOn(seasons,day)?.multiplier===null?'temporada':null;
  }

  // null si se puede entregar; si no, el motivo y el siguiente día donde cabe, o los horarios de ese día donde cabe. Nunca dice
  // cuántos lugares quedan. paying: el pedido ya se hizo a tiempo y con su precio, así que solo importa que siga abierto y con lugar.
  async function refusal({date,time,bouquets=1,paying=false}){
    if(!date)return null;
    const current=await rules({paying}),taken=await count(current),moment=clock();
    const wanted={bouquets,paying},reason=reasonFor(date,current,taken,moment,wanted);
    if(reason){
      let next=addDays(date>moment.today?date:moment.today,1);
      while(next<=moment.last&&reasonFor(next,current,taken,moment,{bouquets}))next=addDays(next,1);
      return {field:'date',message:MESSAGES[reason],delivery:{reason,next:next<=moment.last?next:null}};
    }
    if(!paying&&date===moment.today&&!moment.todayTimes.includes(time))return {field:'time',message:MESSAGES.horario,delivery:{reason:'horario',next:null}};
    const times=roomFor(date,current,taken,moment,wanted);
    if(!times.includes(time))return {field:'time',message:MESSAGES.horario_lleno,delivery:{reason:'horario_lleno',next:null,times}};
    return null;
  }

  // Para el taller: el propietario sí ve los números, y puede aceptar de todos modos. except: el pedido que se está moviendo.
  async function room({date,time,bouquets=1,except=''}){
    const current=await rules({paying:true}),taken=(await count(current,except)).on(date),{max,slots}=current.rule(date);
    if(shut({max,slots}))return {reason:'cerrado',used:taken.total,limit:0};
    if(max!==null&&taken.orders>=max)return {reason:'pedidos',used:taken.orders,limit:max};
    return overflow({time,bouquets},taken,capacity(slots,taken));
  }
  async function usage(day,orders){
    const {rule}=await rules({paying:true}),taken=occupancy(orders).on(day),{max,slots}=rule(day);
    return {orders:taken.orders,max,total:taken.total,limit:capacity(slots,taken).total,flexible:taken.flexible,slots:SLOTS.map(time=>({time,used:taken[time],limit:slots[time]}))};
  }

  // Para la página de pedido: qué días y horarios ofrecer. No dice cuántos pedidos hay.
  async function overview(){
    const current=await rules();
    if(!cached||now()-cachedAt>=cacheMs){
      pending||=count(current).then(taken=>{cached=taken;cachedAt=now();}).finally(()=>{pending=null;});
      await pending;
    }
    const moment=clock(),closed={},times={};
    for(let day=moment.today;day<=moment.last;day=addDays(day,1)){
      const reason=reasonFor(day,current,cached,moment);
      if(reason){closed[day]=reason;continue;}
      const open=roomFor(day,current,cached,moment),full=(day===moment.today?moment.todayTimes:TIME_SLOTS).filter(time=>!open.includes(time));
      if(full.length)times[day]=full;
    }
    return {today:moment.today,last:moment.last,todayTimes:closed[moment.today]?[]:moment.todayTimes,closed,times};
  }
  return {refusal,room,usage,overview};
}
