// Pedidos de prueba para el ensayo con celulares, en la hoja real. Se reconocen porque el nombre del cliente empieza con «ENSAYO».
// También quita los que se anoten a mano durante el ensayo con ese nombre. Lo usa scripts/ensayo.mjs.
import {createOrdersStore,newOrderId} from '../src/orders-store.mjs';
import {entry,moneyStatus,isPage} from '../src/payments.mjs';
import {zoneKey} from '../src/shipping.mjs';
import {PICKUP,WHATSAPP} from '../src/defaults.mjs';

// Lugares públicos: sirven para probar el mapa sin la dirección de nadie. El teléfono es el de la florería.
const PLACES={
  bellas:['Cuauhtémoc','Palacio de Bellas Artes, Av. Juárez, Centro, C.P. 06050'],angel:['Cuauhtémoc','Ángel de la Independencia, Paseo de la Reforma, Juárez, C.P. 06600'],
  hundido:['Benito Juárez','Parque Hundido, Av. Insurgentes Sur, Extremadura Insurgentes, C.P. 03740'],centenario:['Coyoacán','Jardín Centenario, Villa Coyoacán, C.P. 04000'],
  soumaya:['Miguel Hidalgo','Museo Soumaya, Blvd. Cervantes Saavedra 303, Granada, C.P. 11529'],tienda:[PICKUP,''],nada:['Benito Juárez',''],
};
const MORNING='9:00–13:00',AFTERNOON='13:00–17:00',EVENING='17:00–20:00',ANY='Horario flexible';
// Horario, lugar, ramos, total, lo que ya dejó y lo demás.
const LIST=[
  [MORNING,'bellas','1 × Bouquet de Rosas Rojas',600,600,{dedication:'Feliz día. Te quiero mucho.'}],
  [MORNING,'angel','2 × Ramo Mediano',1200,500,{notes:'Moño blanco'}],
  [MORNING,'hundido','1 × El Amor de mi Vida',800,300,{dedication:'Para mi persona favorita'}],
  [MORNING,'tienda','1 × Ramo de 50 gerberas',1200,1200,{}],
  [AFTERNOON,'centenario','1 × Ramo de rosas blancas',900,400,{stems:'24 rosa blanca; 5 follaje',dedication:'Gracias por todo'}],
  [AFTERNOON,'hundido','1 × Bouquet de Rosas Rojas',600,600,{notes:'Tocar el timbre de arriba'}],
  [AFTERNOON,'nada','1 × Ramo de rosas grande',1200,600,{notes:'Falta la dirección a propósito'}],
  [AFTERNOON,'tienda','1 × Ramo Mediano',600,200,{}],
  [EVENING,'bellas','1 × Ramo Mediano; 1 × Bouquet de Rosas Rojas',1200,1200,{dedication:'Con cariño'}],
  [EVENING,'soumaya','1 × El Amor de mi Vida',900,450,{}],
  [ANY,'centenario','1 × Bouquet de Rosas Rojas',800,800,{}],
  [AFTERNOON,'angel','1 × Ramo Mediano',600,0,{notes:'Sin anticipo: no debe salir en Armar'}],
];

export const practiceOrders=(day,now)=>LIST.map(([time,place,products,total,paid,extra],index)=>{
  const [zone,address]=PLACES[place],number=String(index+1).padStart(2,'0'),totalCents=total*100,paidCents=paid*100;
  return {createdAt:now,updatedAt:now,status:moneyStatus(totalCents,paidCents),products,subtotalCents:totalCents,ivaCents:0,shippingCents:0,totalCents,name:'ENSAYO '+number,phone:'+'+WHATSAPP,email:'',recipient:'Persona de ensayo '+number,
    zone,address,deliveryDate:day,time,dedication:'',notes:'',paymentId:'',receipt:'',origin:'WhatsApp',paidCents,payments:paidCents?entry({at:now,cents:paidCents,method:'transferencia',by:'Propietario'}):'',stems:'',...extra};
});
// Nunca una compra de la página: esa se pagó de verdad.
export const isPractice=order=>/^ensayo(?: |$)/.test(zoneKey(order.name))&&!isPage(order);

export async function addPractice({sheets,tab,day,now=Date.now}){
  const store=createOrdersStore({sheets,tab,reuseMs:2000,now}),{missing}=await store.table();
  if(missing.length)throw Error('Faltan columnas en la pestaña de pedidos: '+missing.join(', ')+'.');
  const orders=practiceOrders(day,now());
  for(const order of orders)for(let attempt=0;;attempt++){
    try{await store.create({...order,id:newOrderId(now())});break;}catch(error){if(attempt>=5||!/ya existe/.test(error.message))throw error;}
  }
  return orders.length;
}

// Lee justo antes de borrar y borra todo en una sola llamada, de abajo hacia arriba para que las filas no se recorran a medias.
export async function removePractice({sheets,tab,apply=false}){
  const {sheetId}=(await sheets.meta()).find(({title})=>title===tab)||{};
  if(sheetId===undefined)throw Error('No encuentro la pestaña de pedidos.');
  const store=createOrdersStore({sheets,tab}),all=await store.list(),found=all.filter(isPractice);
  if(!apply||!found.length)return {found,removed:0};
  await sheets.batchUpdate(found.map(({row})=>row).sort((a,b)=>b-a).map(row=>({deleteDimension:{range:{sheetId,dimension:'ROWS',startIndex:row-1,endIndex:row}}})));
  const left=new Set((await store.list()).map(({id})=>id)),lost=all.filter(order=>!isPractice(order)&&!left.has(order.id));
  if(lost.length||found.some(({id})=>left.has(id)))throw Error('Revisa la hoja: '+(lost.length?'faltan pedidos de verdad ('+lost.map(({id})=>id).join(', ')+'). Recupéralos en Archivo → Historial de versiones.':'quedaron pedidos de prueba.'));
  return {found,removed:found.length};
}
