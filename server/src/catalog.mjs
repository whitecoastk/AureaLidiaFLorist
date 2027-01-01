// Catálogo, zonas y temporadas en memoria. La hoja es la única fuente; aquí solo vive una copia de corta duración.
import {parseShipping} from './shipping.mjs';
import {parseDeliveries} from './deliveries.mjs';
import {parseSeasons} from './seasons.mjs';
import {stamp} from './orders-store.mjs';
import {recipesFrom} from './recipes.mjs';

const RENAMED='No encuentro la pestaña Temporadas: quizá cambió de nombre o se borró. Mientras tanto la tienda usa los últimos precios de temporada que leyó.';

// warn(líneas): errores de la pestaña Temporadas que solo el propietario puede corregir.
export function createCatalog({sheets,tabs,previous,convert,ttlMs=60000,retryMs=15000,now=Date.now,log=()=>{},warn=async()=>{}}){
  let good=null,checkedAt=-Infinity,failed=false,lastError=null,pending=null;

  async function refresh(){
    const [table,shippingRows,deliveryRows,seasonRows]=await Promise.allSettled([sheets.readTable(tabs.catalogo),sheets.readRows(tabs.envio),tabs.entregas?sheets.readRows(tabs.entregas):[],tabs.temporadas?sheets.readRows(tabs.temporadas):[]]);
    if(table.status==='rejected')throw table.reason;
    // convert valida la hoja completa: un error de captura descarta esta lectura, no la copia anterior.
    const products=convert(table.value,previous);
    let zones=good?.zones||[];
    try{
      if(shippingRows.status==='rejected')throw shippingRows.reason;
      zones=parseShipping(shippingRows.value);
    }catch(error){log(error);}
    // null: no se sabe qué días hay lugar, así que no se cobra en línea. Google responde 400 si la pestaña no existe: sin límites.
    let deliveries=good?.deliveries??null,deliveriesError='';
    try{
      if(deliveryRows.status==='rejected'&&deliveryRows.reason?.status!==400)throw deliveryRows.reason;
      try{deliveries=parseDeliveries(deliveryRows.value);}catch(error){deliveriesError=error.message;throw error;}
    }catch(error){log(error);}
    // null: no se sabe qué fechas cambian de precio, así que tampoco se cobra en línea.
    let seasons=good?.seasons??null,trouble=[];
    const missing=seasonRows.status==='rejected'&&seasonRows.reason?.status===400;
    if(seasonRows.status==='rejected'&&!missing)log(seasonRows.reason);
    else if(missing&&seasons?.entries.length)trouble=[RENAMED];
    else try{
      seasons=parseSeasons(seasonRows.value);
      const today=stamp(now()).slice(0,10);
      trouble=seasons.problems.filter(({to})=>to>=today).map(({text})=>text);
    }catch(error){trouble=[error.message];}
    // Las recetas van aparte de los arreglos: solo las usa el taller. Mal escritas no detienen el catálogo.
    let recipes=good?.recipes||new Map();
    try{recipes=recipesFrom(table.value);}catch(error){log(error);}
    good={products,zones,deliveries,deliveriesError,seasons,recipes};
    if(trouble.length)await warn(trouble);
  }

  async function get(){
    const age=now()-checkedAt;
    if(good&&age<(failed?retryMs:ttlMs))return {...good,stale:failed};
    if(!good&&failed&&age<retryMs)throw lastError;
    pending||=refresh().then(()=>{failed=false;lastError=null;},error=>{failed=true;lastError=error;log(error);}).finally(()=>{checkedAt=now();pending=null;});
    await pending;
    if(!good)throw lastError;
    return {...good,stale:failed};
  }
  return {get};
}
