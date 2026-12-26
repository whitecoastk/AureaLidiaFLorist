// Catálogo y zonas en memoria. La hoja es la única fuente; aquí solo vive una copia de corta duración.
import {parseShipping} from './shipping.mjs';
import {parseDeliveries} from './deliveries.mjs';

export function createCatalog({sheets,tabs,previous,convert,ttlMs=60000,retryMs=15000,now=Date.now,log=()=>{}}){
  let good=null,checkedAt=-Infinity,failed=false,lastError=null,pending=null;

  async function refresh(){
    const [table,shippingRows,deliveryRows]=await Promise.allSettled([sheets.readTable(tabs.catalogo),sheets.readRows(tabs.envio),tabs.entregas?sheets.readRows(tabs.entregas):[]]);
    if(table.status==='rejected')throw table.reason;
    // convert valida la hoja completa: un error de captura descarta esta lectura, no la copia anterior.
    const products=convert(table.value,previous);
    let zones=good?.zones||[];
    try{
      if(shippingRows.status==='rejected')throw shippingRows.reason;
      zones=parseShipping(shippingRows.value);
    }catch(error){log(error);}
    // null: no se sabe qué días hay lugar, así que no se cobra en línea. Google responde 400 si la pestaña no existe: sin límites.
    let deliveries=good?.deliveries??null;
    try{
      if(deliveryRows.status==='rejected'&&deliveryRows.reason?.status!==400)throw deliveryRows.reason;
      deliveries=parseDeliveries(deliveryRows.value);
    }catch(error){log(error);}
    good={products,zones,deliveries};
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
