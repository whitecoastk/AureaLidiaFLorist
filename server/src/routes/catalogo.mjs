// GET /api/catalogo: arreglos publicados con precio final (IVA incluido), disponibilidad, temporadas y zonas de entrega.
import {json} from '../http.mjs';
import {addDays} from '../days.mjs';
import {HORIZON_DAYS} from '../order-input.mjs';
import {NO_SEASONS,seasonOn,seasonCents,upcomingSeasons,publicSeason} from '../seasons.mjs';

export function catalogRoute({catalog,ivaRate,core,checkout=false,now=Date.now}){
  const atSeason=(item,season)=>item.priceType==='quote'||!Number.isFinite(item.price)?item:{...item,price:seasonCents(core.toCents(item.price),season.multiplier)/100};
  const reprice=(product,season)=>({...atSeason(product,season),variations:(product.variations||[]).map(variation=>atSeason(variation,season))});
  return async()=>{
    let data;
    try{data=await catalog.get();}catch{return json(503,{error:'Catálogo no disponible.'});}
    const published=data.products.filter(product=>product.status==='published');
    // Con una copia vencida se muestra el catálogo pero no se vende: el precio o la disponibilidad pudieron cambiar.
    // El precio principal es el de entregar hoy. seasonal: cuánto costará en cada temporada próxima que ya tiene precio.
    const day=core.localDate(new Date(now())),seasons=data.seasons||NO_SEASONS,current=seasonOn(seasons,day),active=current?.multiplier?current:null;
    const upcoming=upcomingSeasons(seasons,day,addDays(day,HORIZON_DAYS));
    const taxed=season=>core.applyTax(season?published.map(product=>reprice(product,season)):published,ivaRate);
    const offers=upcoming.filter(season=>season.multiplier!==null).map(({name,from,to,multiplier})=>({name,from,to,prices:taxed({multiplier})}));
    const products=taxed(active).map((product,index)=>({...product,buyable:!data.stale&&core.canBuy(published[index]),season:active?.name??null,
      seasonal:product.priceType==='quote'?[]:offers.map(({name,from,to,prices})=>({name,from,to,price:prices[index].price}))}));
    // checkout: el servidor puede cobrar en línea (Clip configurado). Sin él, o sin saber qué días hay lugar y a qué precio, el carrito termina en WhatsApp.
    return json(200,{products,zones:data.zones.map(zone=>({name:zone.name,feeCents:zone.feeCents})),seasons:upcoming.map(publicSeason),ivaRate,stale:data.stale,checkout:checkout&&Boolean(data.deliveries&&data.seasons)},{'Cache-Control':'public, max-age=30'});
  };
}
