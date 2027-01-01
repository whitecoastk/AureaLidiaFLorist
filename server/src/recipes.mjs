// Recetas de los arreglos (columna Tallos de Catalogo) y la flor que falta comprar. Funciones puras.
// Lo que no se entiende nunca se omite: sale en «Sin receta» con su cantidad.
import {zoneKey} from './shipping.mjs';
import {itemsOf} from './order-view.mjs';

// «24 rosa roja; 5 follaje». También con coma o en renglones aparte. null si alguna parte no se entiende.
export function parseRecipe(value){
  const parts=String(value??'').split(/[;\n]|,(?=\s*\d)/).map(part=>part.replace(/\s+/g,' ').trim()).filter(Boolean);
  const stems=parts.map(part=>part.match(/^(\d{1,4}) ([^\d;]{2,60})$/)).map(match=>match&&Number(match[1])>0?{count:Number(match[1]),flower:match[2]}:null);
  return stems.length&&stems.every(Boolean)?stems:null;
}
// Singular y plural son la misma flor: «24 rosa roja» y «3 rosas rojas» se suman.
const flowerKey=text=>zoneKey(text).split(' ').map(word=>word.replace(/s$/,'').replace(/e$/,'')).join(' ');

// Por nombre, que es lo que dice cada pedido. stems: null si la celda está vacía o no se entiende; wrong: tiene algo escrito que no se entiende.
export function recipesFrom(table){
  const labels=table.cols.map(({label})=>zoneKey(label)),nameAt=labels.findIndex(label=>['name','nombre','producto'].includes(label)),stemsAt=labels.indexOf('tallos'),recipes=new Map();
  for(const {c} of table.rows){
    const name=String(c?.[nameAt]?.v??'').trim(),text=stemsAt<0?'':String(c?.[stemsAt]?.v??'').trim();
    if(name)recipes.set(zoneKey(name),{name,stems:parseRecipe(text),wrong:Boolean(text)&&!parseRecipe(text)});
  }
  return recipes;
}

// Total de ramos por nombre, en orden alfabético.
export function countItems(items){
  const totals=new Map();
  for(const {name,quantity} of items){const key=zoneKey(name),seen=totals.get(key);if(seen)seen.quantity+=quantity;else totals.set(key,{name,quantity});}
  return [...totals.values()].sort((a,b)=>a.name.localeCompare(b.name,'es'));
}

// Ramos por armar y su flor. Los tallos anotados en un pedido valen para sus ramos escritos a mano; si todos tienen receta, sobran.
export function flowerList(orders,recipes){
  const all=[],stems=new Map(),unknown=new Map();
  const buy=(list,times)=>{for(const {count,flower} of list){const key=flowerKey(flower),seen=stems.get(key);if(seen)seen.count+=count*times;else stems.set(key,{flower,count:count*times});}};
  for(const order of orders){
    const items=itemsOf(order.products).map(({name,quantity})=>({name,quantity:quantity||1,recipe:recipes.get(zoneKey(name))})),lost=items.filter(({recipe})=>!recipe?.stems),byHand=lost.filter(({recipe})=>!recipe);
    all.push(...items);
    for(const {recipe,quantity} of items)if(recipe?.stems)buy(recipe.stems,quantity);
    const own=lost.length?parseRecipe(order.stems):null;
    if(own)buy(own,1);
    for(const {name,quantity,recipe} of own?byHand.length?lost.filter(({recipe})=>recipe):[]:lost){
      const key=zoneKey(name),seen=unknown.get(key),wrong=recipe?recipe.wrong:Boolean(order.stems.trim());
      if(seen){seen.quantity+=quantity;seen.wrong||=wrong;}else unknown.set(key,{name,quantity,wrong});
    }
  }
  return {bouquets:countItems(all),stems:[...stems.values()].sort((a,b)=>b.count-a.count||a.flower.localeCompare(b.flower,'es')),unknown:[...unknown.values()].sort((a,b)=>a.name.localeCompare(b.name,'es'))};
}
