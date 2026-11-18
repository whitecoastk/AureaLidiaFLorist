// Cotización de un carrito. Función pura: el navegador solo aporta ids, cantidades y zona; los precios salen del catálogo.
import {HttpError} from './http.mjs';
import {zoneKey} from './shipping.mjs';

export const MAX_LINES=20,MAX_QUANTITY=10;
const invalid=()=>new HttpError(400,'Carrito inválido.');
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const onlyKeys=(value,allowed)=>Object.keys(value).every(key=>allowed.includes(key));

export function parseCart(input){
  if(!plain(input)||!onlyKeys(input,['items','zone'])||!Array.isArray(input.items)||input.items.length<1||input.items.length>MAX_LINES)throw invalid();
  const seen=new Set(),items=[];
  for(const item of input.items){
    if(!plain(item)||!onlyKeys(item,['id','quantity'])||typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(item.id)||seen.has(item.id))throw invalid();
    if(typeof item.quantity!=='number'||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>MAX_QUANTITY)throw invalid();
    seen.add(item.id);items.push({id:item.id,quantity:item.quantity});
  }
  let zone=null;
  if(input.zone!==undefined&&input.zone!==null){
    if(typeof input.zone!=='string'||input.zone.length>100)throw invalid();
    zone=input.zone.replace(/\s+/g,' ').trim()||null;
  }
  return {items,zone};
}

export function quote({items,zone},{products,zones,ivaRate,core}){
  const byId=new Map(products.map(product=>[product.id,product]));
  const lines=[],removed=[];
  let subtotalCents=0,productsCents=0;
  for(const {id,quantity} of items){
    const product=byId.get(id);
    if(!product||product.status!=='published'){removed.push({id,name:null,reason:'not_found'});continue;}
    if(product.availability==='unavailable'){removed.push({id,name:product.name,reason:'unavailable'});continue;}
    if(!core.canBuy(product)){removed.push({id,name:product.name,reason:'not_buyable'});continue;}
    const baseCents=core.toCents(product.price),unitCents=core.taxedCents(baseCents,ivaRate),lineCents=unitCents*quantity;
    subtotalCents+=baseCents*quantity;productsCents+=lineCents;
    lines.push({id,name:product.name,image:product.images[0]||null,quantity,unitCents,lineCents});
  }
  const match=zone&&lines.length?zones.find(candidate=>candidate.key===zoneKey(zone)):null;
  const shippingCents=match?match.feeCents:null;
  return {
    lines,removed,subtotalCents,ivaCents:productsCents-subtotalCents,shippingCents,
    zone:match?match.name:null,zoneKnown:Boolean(match),
    totalCents:productsCents+(shippingCents??0),
    payable:lines.length>0&&removed.length===0&&Boolean(match),
  };
}
