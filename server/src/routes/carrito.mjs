// POST /api/carrito: devuelve líneas, IVA, envío y total calculados con el catálogo vigente.
import {json,readJson} from '../http.mjs';
import {parseCart,quote} from '../pricing.mjs';

export function carritoRoute({catalog,ivaRate,core}){
  return async request=>{
    const cart=parseCart(await readJson(request));
    let data;
    try{data=await catalog.get();}catch{return json(503,{error:'Catálogo no disponible.'});}
    const result=quote(cart,{products:data.products,zones:data.zones,ivaRate,core});
    // Con una copia vencida de la hoja se informa el importe, pero no se permite pagar.
    return json(200,{...result,payable:result.payable&&!data.stale,stale:data.stale});
  };
}
