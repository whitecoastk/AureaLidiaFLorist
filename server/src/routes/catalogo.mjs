// GET /api/catalogo: arreglos publicados con precio final (IVA incluido), disponibilidad y zonas de entrega.
import {json} from '../http.mjs';

export function catalogRoute({catalog,ivaRate,core,checkout=false}){
  return async()=>{
    let data;
    try{data=await catalog.get();}catch{return json(503,{error:'Catálogo no disponible.'});}
    const published=data.products.filter(product=>product.status==='published');
    // Con una copia vencida se muestra el catálogo pero no se vende: el precio o la disponibilidad pudieron cambiar.
    const products=core.applyTax(published,ivaRate).map((product,index)=>({...product,buyable:!data.stale&&core.canBuy(published[index])}));
    // checkout: el servidor puede cobrar en línea (Clip configurado). Sin él, o sin saber qué días hay lugar, el carrito termina en WhatsApp.
    return json(200,{products,zones:data.zones.map(zone=>({name:zone.name,feeCents:zone.feeCents})),ivaRate,stale:data.stale,checkout:checkout&&Boolean(data.deliveries)},{'Cache-Control':'public, max-age=30'});
  };
}
