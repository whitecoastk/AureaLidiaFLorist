// Listas de trabajo del taller: armar, repartir y flor por comprar. Cada vista es una lista cerrada de campos:
// lo que no le toca a una función no sale del servidor.
import {HttpError} from './http.mjs';
import {parseDay,addDays} from './days.mjs';
import {zoneKey} from './shipping.mjs';
import {SLOTS,slotOf} from './slots.mjs';
import {itemsOf,longDate} from './order-view.mjs';
import {entry,addEntry,moneyStatus,isPage,stage,balanceOf} from './payments.mjs';
import {parsePayment} from './workshop-input.mjs';
import {countItems,flowerList} from './recipes.mjs';
import {PICKUP} from './defaults.mjs';

const WORK=['armar','listo','en_camino','entregado'],MAX_DAYS=31;
const WORDS={listo:'listo',en_camino:'en camino',entregado:'entregado'};
// De qué etapa a cuál puede pasar cada función. Regresar un paso es «Deshacer».
const STEPS={
  armar:{armar:['listo'],listo:['armar']},
  repartir:{armar:['en_camino','entregado'],listo:['en_camino','entregado'],en_camino:['entregado','listo'],entregado:['en_camino']},
};
const refuse=(status,message,code,body)=>{throw Object.assign(new HttpError(status,message,code),body?{body}:{});};
const gone=()=>refuse(404,'No encontramos ese pedido.','missing');

export function missingOf(order){
  if(isPage(order)||order.zone===PICKUP)return [];
  return [['address','dirección'],['phone','teléfono'],['zone','zona']].filter(([key])=>!order[key].trim()).map(([,label])=>label);
}
// Las notas del sistema hablan de cobros y correos: son para el propietario.
const plainNotes=notes=>notes.split(' | ').filter(part=>!part.trim().startsWith('[sistema]')).join(' | ');
const postalCode=address=>address.match(/C\.?\s?P\.?\s*(\d{5})\b/i)?.[1]||address.match(/\b\d{5}\b(?!.*\b\d{5}\b)/s)?.[0]||'';
const itemsWith=photos=>order=>itemsOf(order.products).map(({quantity,name})=>({quantity:quantity||1,name,image:photos.get(zoneKey(name))||''}));
const makerView=(order,items)=>({order:order.id,stage:stage(order),items,stems:order.stems,dedication:order.dedication,notes:plainNotes(order.notes)});
const carrierView=(order,items)=>({order:order.id,stage:stage(order),items,notes:plainNotes(order.notes),name:order.name,phone:order.phone,recipient:order.recipient,zone:order.zone,address:order.address,balanceCents:balanceOf(order),missing:missingOf(order)});

export function createWorkshopLists({recent,load,apply,withLock,catalog,core,today,now}){
  // El propietario ve cualquier día; quien ayuda, desde hoy hasta el último día de su acceso.
  const span=who=>who.role==='propietario'?{first:null,last:null}:{first:today(),last:who.until};
  function within(who,date){
    if(typeof date!=='string'||parseDay(date)!==date)refuse(400,'Elige una fecha.','date');
    const {first,last}=span(who);
    return first&&date<first?first:last&&date>last?last:date;
  }
  const byName=(a,b)=>a.localeCompare(b,'es'),age=(a,b)=>(a.createdAt??0)-(b.createdAt??0);
  // Con qué se dibuja un día: sus pedidos de trabajo, fotos y zonas. loose: los que tienen una fecha que no se entiende.
  async function agenda(who,date){
    const chosen=within(who,date??today()),{orders}=await recent(),data=await catalog.get().catch(()=>null);
    const work=orders.filter(order=>WORK.includes(stage(order))),photos=new Map((data?.products||[]).map(product=>[zoneKey(product.name),product.images[0]||'']));
    return {here:work.filter(order=>parseDay(order.deliveryDate)===chosen),items:itemsWith(photos),zones:data?.zones||[],
      head:{date:chosen,label:longDate(chosen),today:today(),...span(who),loose:work.filter(order=>!parseDay(order.deliveryDate)&&stage(order)!=='entregado').length}};
  }
  const slotsOf=(orders,build)=>[...SLOTS,'flexible'].map(time=>({time,label:core.timeLabels[time],...build(orders.filter(order=>slotOf(order.time)===time))}));

  async function make(who,{date}){
    const {here,items,head}=await agenda(who,date),first=order=>zoneKey(items(order)[0]?.name);
    return {...head,slots:slotsOf(here,orders=>{
      const bouquets=countItems(orders.filter(order=>stage(order)==='armar').flatMap(order=>items(order).map(({name,quantity})=>({name,quantity}))));
      return {toMake:bouquets.reduce((total,{quantity})=>total+quantity,0),bouquets,orders:orders.sort((a,b)=>byName(first(a),first(b))||age(a,b)).map(order=>makerView(order,items(order)))};
    })};
  }

  // Por zona en el orden de la pestaña Envio y luego por código postal. Lo que se recoge en tienda lo entrega el propietario.
  async function carry(who,{date}){
    const {here,items,zones,head}=await agenda(who,date),order=new Map(zones.map((zone,index)=>[zone.key,index])),place=key=>key===''?Infinity:order.get(key)??order.size;
    return {...head,slots:slotsOf(here.filter(({zone})=>zone!==PICKUP),orders=>{
      const keys=[...new Set(orders.map(({zone})=>zoneKey(zone)))].sort((a,b)=>place(a)===place(b)?byName(a,b):place(a)-place(b));
      return {toDeliver:orders.filter(order=>stage(order)!=='entregado').length,zones:keys.map(key=>{
        const list=orders.filter(({zone})=>zoneKey(zone)===key).sort((a,b)=>byName(postalCode(a.address)||'z',postalCode(b.address)||'z')||age(a,b));
        return {zone:list[0].zone.trim()||'Sin zona',orders:list.map(order=>carrierView(order,items(order)))};
      })};
    })};
  }

  async function flowers(who,{from,to}){
    const first=within(who,from),last=within(who,to);
    if(last<first)refuse(400,'El último día debe ser igual o posterior al primero.','to');
    if(last>addDays(first,MAX_DAYS-1))refuse(400,'Elige hasta '+MAX_DAYS+' días.','to');
    const {orders}=await recent(),data=await catalog.get().catch(()=>null);
    if(!data)refuse(503,'No pude leer las recetas de la hoja.');
    const during=order=>{const day=parseDay(order.deliveryDate);return day&&day>=first&&day<=last;},pending=orders.filter(order=>stage(order)==='armar'),list=flowerList(pending.filter(during),data.recipes);
    return {from:first,to:last,today:today(),...span(who),loose:pending.filter(order=>!parseDay(order.deliveryDate)).length,checking:orders.filter(order=>stage(order)==='verificando'&&during(order)).length,
      total:list.bouquets.reduce((total,{quantity})=>total+quantity,0),...list};
  }

  // from: la etapa que mostraba la pantalla. Si el pedido ya va en otra, no se toca: así un teléfono atrasado no deshace una entrega.
  const advance=(who,{order:id,from,to,payment})=>withLock(typeof id==='string'?id:'',async()=>{
    const roles=who.role==='propietario'?['armar','repartir']:[who.role];
    if(!WORK.includes(from)||!WORK.includes(to)||!roles.some(role=>STEPS[role][from]?.includes(to))||payment!==undefined&&to!=='entregado')refuse(400,'Ese cambio no se puede hacer desde aquí.','step');
    const order=await load(id),step=stage(order),day=parseDay(order.deliveryDate),{first,last}=span(who);
    if(!WORK.includes(step)||first&&!(day>=first&&day<=last)||who.role==='repartir'&&order.zone===PICKUP)gone();
    const done={order:order.id,stage:to},due=balanceOf(order),again=step===to;
    if(to==='entregado'){
      // Cobrar deja el saldo en cero: repetir un envío cuya respuesta se perdió no cobra dos veces.
      if(again&&(!due||!payment))return {...done,repeated:true};
      if(payment===undefined?due>0:payment!==null&&payment?.cents!==due)refuse(409,due?'Falta decir si se cobró el saldo.':'Ese pedido ya no tiene saldo.','balance',{balanceCents:due});
    }else if(again)return {...done,repeated:true};
    if(!again&&step!==from)refuse(409,'Ese pedido ya había cambiado.','moved',{stage:step});
    // Uno que ya se trabajaba sin anticipo sigue en las listas al deshacer: el propietario ya había decidido hacerlo.
    const money=moneyStatus(order.totalCents,order.paidCents),changes={status:WORDS[to]||(isPage(order)?'pagado':money==='sin anticipo'?'apartado':money)};
    if(payment){
      const paid=parsePayment(payment,due);
      Object.assign(changes,{paidCents:order.paidCents+paid.cents,payments:addEntry(order.payments,entry({at:now(),cents:paid.cents,method:paid.method,by:who.name}))});
    }
    await apply(order,changes,true);
    return done;
  });
  return {make,carry,flowers,advance};
}
