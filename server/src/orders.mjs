// Pedidos: de carrito a fila en la hoja, cobro con Clip y estado verificado.
// Regla central: un pedido solo pasa a "pagado" cuando el servidor consulta el pago en Clip y coinciden
// estado aprobado, moneda, importe y referencia. Ni el navegador ni un aviso cambian un estado por sí mismos.
import crypto from 'node:crypto';
import net from 'node:net';
import {HttpError} from './http.mjs';
import {ClipError} from './clip.mjs';
import {quote} from './pricing.mjs';
import {stamp} from './orders-store.mjs';
import {parseDay} from './days.mjs';
import {createLocks,dayLock} from './locks.mjs';
import {slotOf,bouquets} from './slots.mjs';
import {publicOrder,publicStatus} from './order-view.mjs';
import {customerMail} from './customer-mail.mjs';

const EXPIRY_MS=60*60000,SWEEP_EVERY_MS=5*60000;
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ORDER_ID=/^AL-\d{6}-[A-HJ-NP-Z2-9]{4}$/,PAYMENT_ID=/^[A-Za-z0-9-]{8,64}$/,TOKEN=/^[A-Za-z0-9_-]{6,200}$/;
const REVIEW_NOTE='[sistema] Revisar en el panel de Clip: hubo un intento de cobro sin respuesta.';
const unconfirmedNote=paymentId=>'[sistema] Revisar en el panel de Clip: el pago '+paymentId+' sigue sin confirmarse.';
const mismatchNote=paymentId=>'[sistema] El pago '+paymentId+' no coincide con el pedido; revisar en Clip.';
const CONFIRMED_NOTE='[sistema] Confirmación enviada al cliente.',UNCONFIRMED_NOTE='[sistema] No se pudo enviar la confirmación al cliente.';
const SESSION=/^[A-Za-z0-9._:-]{1,200}$/,CONTROL=/[\u0000-\u001F\u007F]/;

// Datos opcionales para el análisis de fraude de Clip. Si no tienen la forma esperada se omiten, sin impedir el pago.
function preventionFrom(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const keys=Object.keys(value);
  if(keys.length!==2||!keys.includes('sessionId')||!keys.includes('userAgent'))return null;
  const {sessionId,userAgent}=value;
  if(typeof sessionId!=='string'||!SESSION.test(sessionId)||typeof userAgent!=='string'||!userAgent||userAgent.length>500||CONTROL.test(userAgent))return null;
  return {sessionId,userAgent};
}
const ipFrom=value=>typeof value==='string'&&net.isIP(value)?value:'';

const hmac=(purpose,id,secret)=>crypto.createHmac('sha256',secret).update(purpose+':'+id).digest('hex');
export const orderKey=(id,secret)=>hmac('pedido',id,secret);
export const noticeProof=(id,secret)=>hmac('aviso',id,secret);
export function verifyHmac(expected,given){
  if(typeof given!=='string'||given.length!==expected.length)return false;
  return crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(given));
}

function rejection(code){
  if(code==='RE-ISS01'||code==='RE-ISS08')return 'Tu banco rechazó el pago por fondos o límite insuficiente. Intenta con otra tarjeta.';
  if(code==='RE-ISS07')return 'La tarjeta está vencida. Intenta con otra tarjeta.';
  if(code==='RE-3DS01')return 'No se completó la verificación con tu banco. Intenta de nuevo o usa otra tarjeta.';
  return 'Tu banco rechazó el pago. Intenta con otra tarjeta o comunícate con tu banco.';
}

export function createOrders({store,catalog,deliveries,clip,mailer,core,ivaRate,appSecret,publicApiUrl='',siteUrl='',sheetLink=async()=>'',withLock=createLocks(),now=Date.now,random=crypto.randomInt,log=()=>{}}){
  let lastSweep=-Infinity;
  const money=cents=>core.money(cents/100)+' MXN';

  // withLock: una operación a la vez por pedido evita dos cobros por doble clic o por aviso y consulta simultáneos.
  // mailed: el cliente ya tiene la confirmación en su correo.
  const result=(order,status,extra={})=>({status,order:order.id,totalCents:order.totalCents,...(status==='pagado'&&order.notes.includes(CONFIRMED_NOTE)?{mailed:true}:{}),...extra});
  const patch=(order,changes)=>store.patch(order.id,{...changes,updatedAt:now()});
  const withNote=(order,text)=>order.notes.includes(text)?order.notes:((order.notes?order.notes+' | ':'')+text).slice(0,1000);
  async function mail(order,subject,text,extra={}){
    try{await mailer.send({subject,text,...extra});return true;}
    catch(error){log(error);return false;}
  }
  function authorize(id,key){
    if(typeof id!=='string'||!ORDER_ID.test(id))throw new HttpError(400,'Pedido inválido.');
    if(!verifyHmac(orderKey(id,appSecret),key))throw new HttpError(403,'Pedido no autorizado.');
  }
  async function load(id){
    const order=await store.find(id);
    if(!order)throw new HttpError(404,'No encontramos ese pedido.');
    return order;
  }
  // Ya se registró como pagado, aunque después el propietario haya escrito otro estado en la hoja.
  const wasPaid=order=>order.status==='pagado'||(!['pendiente','verificando'].includes(order.status)&&Boolean(order.paymentId)&&(Boolean(order.receipt)||[CONFIRMED_NOTE,UNCONFIRMED_NOTE].some(note=>order.notes.includes(note))));
  // Enlace privado del pedido. La llave va después de «#»: el navegador no la envía a ningún servidor.
  const orderLink=id=>siteUrl?siteUrl+'/mi-pedido.html#'+id+'.'+orderKey(id,appSecret):'';
  const expired=order=>order.createdAt===null||now()-order.createdAt>EXPIRY_MS;

  async function markPaid(order,payment){
    const paidOrder=await patch(order,{status:'pagado',paymentId:payment.id,receipt:payment.receipt});
    const link=await sheetLink(paidOrder.row).catch(()=>'');
    const owner=mail(paidOrder,'Pedido pagado '+paidOrder.id+' · '+money(paidOrder.totalCents),[
      'Se pagó un pedido en la tienda.','',
      'Pedido: '+paidOrder.id,'Total: '+money(paidOrder.totalCents)+' (envío '+(paidOrder.shippingCents?money(paidOrder.shippingCents):'sin costo')+')',
      'Productos: '+paidOrder.products,'',
      'Entrega: '+paidOrder.deliveryDate+' · '+paidOrder.time,'Destinatario: '+paidOrder.recipient,'Zona: '+paidOrder.zone,'Dirección: '+paidOrder.address,
      ...(paidOrder.dedication?['Dedicatoria: '+paidOrder.dedication]:[]),...(paidOrder.notes?['Notas: '+paidOrder.notes]:[]),'',
      'Cliente: '+paidOrder.name+' · '+paidOrder.phone+' · '+paidOrder.email,'Recibo de Clip: '+(payment.receipt||'sin número'),
      ...(link?['','Fila en la hoja: '+link]:[]),
    ].join('\n'));
    // Los dos correos son independientes: si uno falla, el otro y el pago siguen igual. Al cliente se le escribe una sola vez.
    const told=[CONFIRMED_NOTE,UNCONFIRMED_NOTE].some(note=>paidOrder.notes.includes(note));
    const [sent,confirmed]=await Promise.all([owner,told?null:confirm(paidOrder)]);
    let notes=paidOrder.notes;
    if(!sent)notes=withNote({notes},'[sistema] No se pudo enviar el correo de aviso.');
    if(confirmed!==null)notes=withNote({notes},confirmed?CONFIRMED_NOTE:UNCONFIRMED_NOTE);
    // El pago ya quedó registrado: si la nota no se puede escribir, no se le muestra un error a quien acaba de pagar.
    if(notes!==paidOrder.notes)await patch(paidOrder,{notes}).catch(log);
    return result({...paidOrder,notes},'pagado');
  }
  async function confirm(order){
    try{
      const {subject,text,html}=customerMail(order,{core,link:orderLink(order.id)});
      return await mail(order,subject,text,{html,to:order.email});
    }catch(error){log(error);return false;}
  }

  // ¿Este pago de Clip corresponde al pedido? Moneda e importe siempre. La referencia liga un pago que llega por aviso;
  // en un pago propio (su identificador salió de nuestro cobro) se acepta vacía por si Clip no la devuelve.
  const confirms=(order,payment,own)=>(payment.reference===order.id||(own&&payment.reference===''))&&payment.currency==='MXN'&&payment.amountCents===order.totalCents;

  // Consulta un pago en Clip y aplica su resultado al pedido. own: el identificador salió de nuestro propio cobro.
  async function resolve(order,paymentId,{own}){
    let payment;
    try{payment=await clip.get(paymentId);}
    catch(error){
      if(!(error instanceof ClipError))throw error;
      if(error.kind!=='not_found'&&error.kind!=='unknown')log(error);
      return result(order,publicStatus(order.status));
    }
    if(!confirms(order,payment,own)){
      // Un pago que no corresponde a este pedido nunca lo modifica. Si era el nuestro, algo anda mal: se marca para revisión.
      if(own&&order.status==='verificando'){
        const text=mismatchNote(paymentId);
        if(!order.notes.includes(text)){const noted=await patch(order,{notes:withNote(order,text)});await mail(noted,'Revisar pedido '+order.id,'El pago '+paymentId+' no coincide en importe o referencia con el pedido '+order.id+'. Revísalo en el panel de Clip.');}
      }
      return result(order,publicStatus(order.status));
    }
    if(payment.status==='approved'){
      if(wasPaid(order)){
        if(order.paymentId&&order.paymentId!==payment.id){
          const text='[sistema] Segundo pago recibido '+payment.id+'; revisar reembolso en Clip.';
          if(!order.notes.includes(text)){const noted=await patch(order,{notes:withNote(order,text)});await mail(noted,'Segundo pago en pedido '+order.id,'El pedido '+order.id+' ya estaba pagado y llegó otro pago aprobado ('+payment.id+'). Revisa en el panel de Clip si corresponde un reembolso.');}
        }
        return result(order,publicStatus(order.status));
      }
      // Un pago aprobado que corresponde al pedido siempre gana, aunque el pedido ya figurara vencido o cancelado.
      return markPaid(order,payment);
    }
    if(order.status!=='verificando'||(order.paymentId&&order.paymentId!==payment.id))return result(order,publicStatus(order.status));
    if(payment.status==='rejected'||payment.status==='cancelled'){
      const pending=await patch(order,{status:'pendiente',paymentId:''});
      return result(pending,'rechazado',{message:rejection(payment.code)});
    }
    if(payment.status==='pending'&&payment.actionUrl)return result(order,'requiere_3ds',{url:payment.actionUrl,paymentId:payment.id});
    return result(order,'verificando');
  }

  async function create(input){
    let data;
    try{data=await catalog.get();}catch{throw new HttpError(503,'Catálogo no disponible.');}
    // La fecha va primero: una temporada sin precio no tiene total que comparar.
    const refusal=await deliveries.refusal({date:input.date,time:input.time,bouquets:input.items.reduce((total,{quantity})=>total+quantity,0)});
    if(refusal)throw Object.assign(new HttpError(400,refusal.message,refusal.field),{body:{delivery:refusal.delivery}});
    const priced=quote({items:input.items,zone:input.zone,date:input.date},{products:data.products,zones:data.zones,seasons:data.seasons,today:stamp(now()).slice(0,10),ivaRate,core});
    if(!priced.payable||data.stale)throw Object.assign(new HttpError(409,'Tu carrito cambió.','cart_changed'),{body:{quote:{...priced,payable:false,stale:data.stale}}});
    if(priced.totalCents!==input.expectedTotalCents)throw Object.assign(new HttpError(409,'El total cambió.','total_changed'),{body:{quote:{...priced,stale:false}}});
    const created=now();
    const order={createdAt:created,updatedAt:created,status:'pendiente',products:priced.lines.map(line=>line.quantity+' × '+line.name).join('; '),
      subtotalCents:priced.subtotalCents,ivaCents:priced.ivaCents,shippingCents:priced.shippingCents,totalCents:priced.totalCents,
      name:input.name,phone:input.phone,email:input.email,recipient:input.recipient,zone:priced.zone,
      address:input.street+', '+input.neighborhood+', C.P. '+input.postalCode,deliveryDate:input.date,time:core.timeLabels[input.time],dedication:input.dedication,notes:input.notes,paymentId:'',receipt:'',origin:'Página'};
    const day=stamp(created).slice(2,10).replaceAll('-','');
    for(let attempt=0;;attempt++){
      order.id='AL-'+day+'-'+Array.from({length:4},()=>ALPHABET[random(ALPHABET.length)]).join('');
      try{await store.create(order);break;}
      catch(error){if(attempt>=3||!/ya existe/.test(error.message))throw error;}
    }
    if(now()-lastSweep>SWEEP_EVERY_MS)sweep().catch(log);
    return {order:order.id,key:orderKey(order.id,appSecret),totalCents:order.totalCents,subtotalCents:order.subtotalCents,ivaCents:order.ivaCents,shippingCents:order.shippingCents,zone:order.zone,lines:priced.lines,season:priced.season};
  }

  async function pay({order:id,key,token,prevention,ip}){
    authorize(id,key);
    if(typeof token!=='string'||!TOKEN.test(token))throw new HttpError(400,'No recibimos los datos de la tarjeta.');
    return withLock(id,async()=>{
      let order=await load(id);
      if(order.status==='verificando')return order.paymentId?resolve(order,order.paymentId,{own:true}):result(order,'verificando');
      if(order.status!=='pendiente')return result(order,publicStatus(order.status));
      if(expired(order))return result(await patch(order,{status:'vencido'}),'vencido');
      // Se marca antes de cobrar: aparta el lugar de ese día y, si la respuesta de Clip se pierde, el pedido no admite un segundo cobro.
      // Un candado por día, el mismo que usa el taller, evita que dos pedidos simultáneos tomen el último lugar.
      const day=parseDay(order.deliveryDate);
      order=await withLock(dayLock(day),async()=>{
        const refusal=await deliveries.refusal({date:day,time:slotOf(order.time),bouquets:bouquets(order.products),paying:true});
        if(!refusal)return patch(order,{status:'verificando',paymentId:''});
        await patch(order,{status:'cancelado'});
        throw Object.assign(new HttpError(409,refusal.message,'date_unavailable'),{body:{delivery:refusal.delivery}});
      });
      const webhookUrl=publicApiUrl?publicApiUrl+'/api/clip/aviso?pedido='+encodeURIComponent(id)+'&prueba='+noticeProof(id,appSecret):'';
      let payment;
      try{payment=await clip.charge({amountCents:order.totalCents,token,description:'Pedido '+id+' · Áurea Lidia',email:order.email,phone:order.phone,reference:id,webhookUrl,prevention:preventionFrom(prevention),ip:ipFrom(ip)});}
      catch(error){
        if(!(error instanceof ClipError))throw error;
        if(error.kind==='unknown')return result(order,'verificando');
        const pending=await patch(order,{status:'pendiente'});
        if(error.kind==='config'){log(error);throw new HttpError(503,'El pago en línea no está disponible.');}
        return result(pending,'rechazado',{message:'No pudimos leer los datos de la tarjeta. Revísalos e intenta de nuevo.'});
      }
      if(payment.status==='rejected'||payment.status==='cancelled')return result(await patch(order,{status:'pendiente'}),'rechazado',{message:rejection(payment.code)});
      // La respuesta del cobro llega de Clip a este servidor: si ya dice aprobado y coincide, basta para marcar pagado.
      if(payment.status==='approved'&&confirms(order,payment,true))return markPaid(order,payment);
      order=await patch(order,{paymentId:payment.id});
      if(payment.status==='pending'&&payment.actionUrl)return result(order,'requiere_3ds',{url:payment.actionUrl,paymentId:payment.id});
      // Otro estado, o aprobado sin coincidir: decide la consulta del pago.
      return resolve(order,payment.id,{own:true});
    });
  }

  async function status({order:id,key}){
    authorize(id,key);
    return withLock(id,async()=>{
      const order=await load(id);
      if(order.status==='verificando'&&order.paymentId)return resolve(order,order.paymentId,{own:true});
      if(order.status==='pendiente'&&expired(order))return result(await patch(order,{status:'vencido'}),'vencido');
      return result(order,publicStatus(order.status));
    });
  }

  // Lo que muestra la página del enlace privado. Primero se resuelve lo pendiente, igual que al consultar el estado.
  async function view({order:id,key}){
    await status({order:id,key});
    return publicOrder(await load(id));
  }

  // Pedidos de un correo ya verificado, para la cuenta del cliente. Sin los intentos que nunca se pagaron.
  async function forEmail(email){
    const own=order=>Boolean(email)&&order.email.trim().toLowerCase()===email;
    const real=order=>{const status=publicStatus(order.status);return !['pendiente','vencido'].includes(status)&&(status!=='cancelado'||Boolean(order.paymentId));};
    const list=(await store.list()).filter(order=>own(order)&&real(order)).sort((a,b)=>(b.createdAt??0)-(a.createdAt??0)).slice(0,50);
    return {orders:list.map(order=>({...publicOrder(order),key:orderKey(order.id,appSecret)})),contact:list.length?{name:list[0].name}:null};
  }

  async function cancel({order:id,key}){
    authorize(id,key);
    return withLock(id,async()=>{
      const order=await load(id);
      if(order.status==='verificando')throw new HttpError(409,'Estamos verificando tu pago; no se puede cancelar ahora.');
      if(order.status!=='pendiente')return result(order,publicStatus(order.status));
      return result(await patch(order,{status:'cancelado'}),'cancelado');
    });
  }

  // Aviso de Clip. La URL lleva una prueba HMAC por pedido; el cuerpo solo aporta el identificador del pago a consultar.
  function checkNotice({order:id,proof}){
    if(typeof id!=='string'||!ORDER_ID.test(id)||!verifyHmac(noticeProof(id,appSecret),proof))throw new HttpError(403,'No autorizado.');
  }
  async function notify({order:id,proof,paymentId}){
    checkNotice({order:id,proof});
    if(typeof paymentId!=='string'||!PAYMENT_ID.test(paymentId))throw new HttpError(400,'Aviso inválido.');
    return withLock(id,async()=>{
      const order=await store.find(id);
      if(!order)return {ok:true};
      await resolve(order,paymentId,{own:order.paymentId===paymentId});
      return {ok:true};
    });
  }

  // Cierra lo abandonado. Se ejecuta sola al crear pedidos (como mucho cada 5 minutos) y también bajo demanda.
  async function sweep(){
    lastSweep=now();
    for(const listed of await store.list()){
      if(listed.status!=='pendiente'&&listed.status!=='verificando')continue;
      await withLock(listed.id,async()=>{
        const order=await store.find(listed.id);
        if(!order)return;
        if(order.status==='pendiente'&&expired(order)){await patch(order,{status:'vencido'});return;}
        if(order.status!=='verificando'||now()-(order.updatedAt??order.createdAt??0)<=EXPIRY_MS)return;
        if(order.paymentId){
          await resolve(order,order.paymentId,{own:true});
          // Si tras una hora sigue sin confirmarse (Clip no responde o no permite la consulta) y nadie ha sido avisado, se avisa una vez.
          const current=await store.find(order.id);
          if(!current||current.status!=='verificando'||!current.paymentId)return;
          if(current.notes.includes(unconfirmedNote(current.paymentId))||current.notes.includes(mismatchNote(current.paymentId)))return;
          const noted=await patch(current,{notes:withNote(current,unconfirmedNote(current.paymentId))});
          await mail(noted,'Revisar pedido '+current.id,'El pedido '+current.id+' ('+money(current.totalCents)+') tiene el pago '+current.paymentId+' de Clip sin confirmar después de una hora.\nRevisa ese pago en el panel de Clip antes de preparar o descartar el pedido.');
          return;
        }
        if(order.notes.includes(REVIEW_NOTE))return;
        const noted=await patch(order,{notes:withNote(order,REVIEW_NOTE)});
        await mail(noted,'Revisar pedido '+order.id,'El pedido '+order.id+' ('+money(order.totalCents)+') tuvo un intento de cobro del que no recibimos respuesta ni aviso de Clip.\nRevisa en el panel de Clip si existe un pago con la referencia '+order.id+' antes de preparar o descartar el pedido.');
      }).catch(log);
    }
  }

  return {create,pay,status,view,forEmail,cancel,notify,checkNotice,sweep};
}
