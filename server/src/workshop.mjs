// Taller: el día de trabajo y los pedidos anotados por WhatsApp o en mostrador. Viven en la misma pestaña que los de la página
// y ocupan el mismo cupo. Aquí solo llega quien ya entró; las rutas lo comprueban antes de llamar.
import crypto from 'node:crypto';
import {HttpError} from './http.mjs';
import {parseDay} from './days.mjs';
import {zoneKey} from './shipping.mjs';
import {stamp,newOrderId} from './orders-store.mjs';
import {SLOTS,slotOf,bouquets,occupancy} from './slots.mjs';
import {dayLock} from './locks.mjs';
import {itemsOf,publicStatus,longDate} from './order-view.mjs';
import {NO_SEASONS,seasonOn,seasonCents,publicSeason} from './seasons.mjs';
import {entry,addEntry,parsePayments,moneyStatus,isPage,stage,paidOf,balanceOf} from './payments.mjs';
import {parseFields,parseItems,parseDelivery,parsePayment,plain} from './workshop-input.mjs';
import {PICKUP} from './defaults.mjs';

const REMEMBER=2*86400000,REREAD_MS=10000;
const REQUEST=/^[A-Za-z0-9_-]{20,64}$/;
const WORDS={listo:'listo',en_camino:'en camino',entregado:'entregado',cancelado:'cancelado'};
const MONEY=['sin_anticipo','apartado','pagado','pendiente','vencido'];
const LABELS={sin_anticipo:'Sin anticipo',verificando:'Verificando pago',listo:'Listo',en_camino:'En camino',entregado:'Entregado',cancelado:'Cancelado'};
const FULL='Ya no hay lugar: confirma si quieres guardarlo de todos modos.';
const refuse=(status,message,code,body)=>{throw Object.assign(new HttpError(status,message,code),body?{body}:{});};
const capital=text=>text.charAt(0).toUpperCase()+text.slice(1);

export function missingOf(order){
  if(isPage(order)||order.zone===PICKUP)return [];
  return [['address','dirección'],['phone','teléfono'],['zone','zona']].filter(([key])=>!order[key].trim()).map(([,label])=>label);
}
// Todo lo del pedido, tal como lo ve el propietario.
export function ownerView(order){
  const step=stage(order),page=isPage(order);
  return {order:order.id,page,origin:page?'Página':order.origin,stage:step,status:order.status,label:LABELS[step]||capital(order.status)||'Por armar',
    items:itemsOf(order.products).map(({quantity,name})=>({quantity:quantity||1,name})),bouquets:bouquets(order.products),stems:order.stems,
    date:parseDay(order.deliveryDate)||'',dateText:order.deliveryDate,time:slotOf(order.time),
    name:order.name,phone:order.phone,email:order.email,recipient:order.recipient,pickup:order.zone===PICKUP,zone:order.zone,address:order.address,dedication:order.dedication,notes:order.notes,
    totalCents:order.totalCents,shippingCents:order.shippingCents,paidCents:paidOf(order),balanceCents:balanceOf(order),payments:parsePayments(order.payments),receipt:order.receipt,missing:missingOf(order)};
}

export function createWorkshop({store,catalog,deliveries,core,docs,withLock,ivaRate,now=Date.now}){
  let cached=null,cachedAt=-Infinity,pending=null;
  const today=()=>stamp(now()).slice(0,10);
  const remembered=request=>{
    if(typeof request!=='string'||!REQUEST.test(request))throw new HttpError(400,'Solicitud inválida.');
    return crypto.createHash('sha256').update(request).digest('hex');
  };
  const zones=()=>catalog.get().then(data=>data.zones,()=>[]);

  // Google limita las lecturas por minuto: varias pantallas abiertas comparten la misma durante unos segundos.
  async function recent(){
    if(cached&&now()-cachedAt<REREAD_MS)return cached;
    if(!pending){
      const reading=pending=store.table().then(table=>{if(pending===reading){cached=table;cachedAt=now();}return table;}).finally(()=>{if(pending===reading)pending=null;});
    }
    return pending;
  }
  // Después de escribir se olvida lo leído, también una lectura que iba a medias.
  const forget=()=>{cached=pending=null;};
  const needColumns=missing=>{if(missing.length)refuse(409,'Faltan columnas en la pestaña Pedidos: '+missing.join(', ')+'.','sheet');};
  async function load(id){
    const {orders,missing}=await store.table(),order=typeof id==='string'?orders.find(entry=>entry.id===id):null;
    if(!order||!stage(order))refuse(404,'No encontramos ese pedido.','missing');
    if(stage(order)==='verificando')refuse(409,'El pago de este pedido todavía se está verificando.','checking');
    if(!isPage(order))needColumns(missing);
    return order;
  }

  // El propietario puede pasar por encima del cupo, pero confirmándolo.
  async function checkRoom(order,force,except=''){
    if(force===true)return;
    const room=await deliveries.room({date:parseDay(order.deliveryDate),time:slotOf(order.time),bouquets:bouquets(order.products),except})
      .catch(error=>{if(error.status===503)return {reason:'sin_reglas',used:null,limit:null};throw error;});
    if(room)refuse(409,FULL,'full',{full:room});
  }
  // Aplica un cambio dentro del candado del día. Revisa el cupo solo si el pedido ocupa un lugar que antes no ocupaba.
  async function apply(order,changes,force){
    const next={...order,...changes},day=parseDay(next.deliveryDate);
    const gone=step=>['cancelado','sin_anticipo'].includes(step);
    const moved=parseDay(order.deliveryDate)!==day||slotOf(next.time)!==slotOf(order.time)||bouquets(next.products)>bouquets(order.products)||gone(stage(order))&&!gone(stage(next));
    const write=async()=>{
      if(day&&moved&&stage(next)!=='cancelado')await checkRoom(next,force,order.id);
      try{return {order:ownerView(await store.update(order.id,{...changes,updatedAt:now()}))};}finally{forget();}
    };
    return day?withLock(dayLock(day),write):write();
  }
  // Mientras el estado hable de dinero, lo decide lo abonado; «listo» o lo que el propietario escribió se respeta.
  const settled=order=>MONEY.includes(publicStatus(order.status))||!order.status?moneyStatus(order.totalCents,order.paidCents):order.status;

  async function save(who,{request,item,payment=null,force=false}){
    const key=remembered(request),fields=parseFields(item,{zones:await zones(),today:today(),core});
    const paid=payment===null?null:parsePayment(payment,fields.totalCents);
    needColumns((await store.table()).missing);
    // El número se aparta en la base antes de escribir: si se pierde la respuesta, el reintento encuentra el mismo pedido.
    return withLock('guardado '+key,async()=>{
      const known=(await docs.get('guardados',key))?.data.order,existing=known?await store.find(known):null;
      if(existing)return {order:ownerView(existing),repeated:true};
      const created=now(),paidCents=paid?paid.cents:0;
      const order={subtotalCents:0,ivaCents:0,phone:'',email:'',recipient:'',address:'',dedication:'',notes:'',stems:'',origin:'WhatsApp',paymentId:'',receipt:'',...fields,
        createdAt:created,updatedAt:created,paidCents,status:moneyStatus(fields.totalCents,paidCents),payments:paid?entry({at:created,cents:paid.cents,method:paid.method,by:who.name}):''};
      return withLock(dayLock(order.deliveryDate),async()=>{
        await checkRoom(order,force);
        for(let attempt=0;;attempt++){
          order.id=known||newOrderId(created);
          await docs.set('guardados',key,{order:order.id},{expiresAt:created+REMEMBER});
          try{await store.create(order);break;}
          catch(error){if(known||attempt>=3||!/ya existe/.test(error.message))throw error;}
          finally{forget();}
        }
        return {order:ownerView(order)};
      });
    });
  }

  const edit=(who,{order:id,changes,force=false})=>withLock(id,async()=>{
    const order=await load(id);
    if(isPage(order)&&!plain(changes,['date','time']))refuse(409,'En un pedido de la página solo se cambian la fecha, el horario y el estado.','page');
    const fields=parseFields(changes,{current:order,zones:await zones(),today:today(),core});
    if(!isPage(order)){
      if((fields.totalCents??order.totalCents)<order.paidCents)refuse(400,'El total no puede ser menor que lo que ya pagó.','totalCents');
      fields.status=settled({...order,...fields});
    }
    return apply(order,fields,force);
  });

  const pay=(who,{request,order:id,cents,method,force=false})=>withLock(id,async()=>{
    const key=remembered(request),order=await load(id);
    if(isPage(order))refuse(409,'Este pedido ya se pagó en la página.','page');
    const known=(await docs.get('guardados',key))?.data;
    if(known?.entry&&known.order===order.id&&order.payments.includes(known.entry))return {order:ownerView(order),repeated:true};
    if(stage(order)==='cancelado')refuse(409,'Este pedido está cancelado. Reactívalo antes de registrar un pago.','cancelled');
    const paid=parsePayment({cents,method},balanceOf(order)),text=entry({at:now(),cents:paid.cents,method:paid.method,by:who.name});
    await docs.set('guardados',key,{order:order.id,entry:text},{expiresAt:now()+REMEMBER});
    const next={...order,paidCents:order.paidCents+paid.cents};
    return apply(order,{paidCents:next.paidCents,payments:addEntry(order.payments,text),status:settled(next)},force);
  });

  const mark=(who,{order:id,status,force=false})=>withLock(id,async()=>{
    if(typeof status!=='string'||status!=='armar'&&!Object.hasOwn(WORDS,status))refuse(400,'Elige un estado de la lista.','status');
    const order=await load(id);
    return apply(order,{status:WORDS[status]||(isPage(order)?'pagado':moneyStatus(order.totalCents,order.paidCents))},force);
  });

  // ---- El día ----
  async function day(who,{date}){
    const chosen=date??today();
    if(parseDay(chosen)!==chosen)refuse(400,'Elige una fecha.','date');
    const {orders,missing}=await recent(),data=await catalog.get().catch(()=>null);
    const all=orders.map(order=>({order,step:stage(order)})).filter(({step})=>step),here=all.filter(({order})=>parseDay(order.deliveryDate)===chosen);
    const usage=await deliveries.usage(chosen,orders).catch(()=>{
      const taken=occupancy(orders).on(chosen);
      return {orders:taken.orders,max:null,total:taken.total,limit:null,flexible:taken.flexible,slots:SLOTS.map(time=>({time,used:taken[time],limit:null}))};
    });
    const place={entregado:2,en_camino:1},active=here.filter(({step})=>step!=='cancelado').sort((a,b)=>(place[a.step]||0)-(place[b.step]||0)||(a.order.createdAt??0)-(b.order.createdAt??0));
    const slots=[...usage.slots,{time:'flexible',used:usage.flexible,limit:null}].map(slot=>{
      const list=active.filter(({order})=>slotOf(order.time)===slot.time);
      return {...slot,label:core.timeLabels[slot.time],toMake:list.filter(({step})=>step==='armar').reduce((total,{order})=>total+bouquets(order.products),0),
        toDeliver:list.filter(({step})=>['armar','listo','en_camino'].includes(step)).length,orders:list.map(({order})=>ownerView(order))};
    });
    return {date:chosen,label:longDate(chosen),today:today(),slots,usage:{orders:usage.orders,max:usage.max,total:usage.total,limit:usage.limit},
      pendingCents:active.filter(({step})=>step!=='sin_anticipo').reduce((total,{order})=>total+balanceOf(order),0),
      cancelled:here.filter(({step})=>step==='cancelado').map(({order})=>ownerView(order)),
      // Una fecha escrita a mano que no se entiende no cae en ningún día: se muestra siempre, para que nadie la pierda de vista.
      loose:all.filter(({order,step})=>!parseDay(order.deliveryDate)&&!['entregado','cancelado'].includes(step)).map(({order})=>ownerView(order)),
      products:data?data.products.filter(product=>product.status==='published').map(product=>product.name).sort((a,b)=>a.localeCompare(b,'es')):[],
      zones:data?data.zones.map(({name,feeCents})=>({name,feeCents})):[],
      trouble:[...(missing.length?['Faltan columnas en la pestaña Pedidos: '+missing.join(', ')+'. Mientras tanto no se pueden anotar pedidos.']:[]),...(data?.deliveriesError?[data.deliveriesError]:[]),...(data?[]:['No pude leer el catálogo de la hoja.'])]};
  }

  // Total sugerido con los precios de la hoja, la temporada del día de entrega y el envío. Solo sugiere: el propietario decide.
  async function total(who,{items,date,pickup,zone,shippingCents}){
    const list=parseItems(items),data=await catalog.get().catch(()=>null);
    if(!data)refuse(503,'No pude leer los precios de la hoja.');
    if(parseDay(date)!==date)refuse(400,'Elige una fecha.','date');
    const delivery=parseDelivery({pickup:pickup===true,zone:zone??'',shippingCents:shippingCents??null},{zones:data.zones,base:{zone:'',shippingCents:0}});
    const season=seasonOn(data.seasons||NO_SEASONS,date),unpriced=[];
    let productsCents=0;
    for(const {name,quantity} of list){
      const product=data.products.find(entry=>entry.status==='published'&&zoneKey(entry.name)===zoneKey(name));
      if(!(product?.price>0)){unpriced.push(name);continue;}
      productsCents+=core.taxedCents(seasonCents(core.toCents(product.price),season?.multiplier??1),ivaRate)*quantity;
    }
    const known=list.length>0&&!unpriced.length&&season?.multiplier!==null;
    return {totalCents:known?productsCents+delivery.shippingCents:null,productsCents:season?.multiplier===null?null:productsCents,shippingCents:delivery.shippingCents,unpriced,season:publicSeason(season)};
  }

  return {day,total,save,edit,pay,mark};
}
