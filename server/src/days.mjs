// Fechas de la hoja como texto AAAA-MM-DD, sin horas ni zonas horarias.

// Fecha como se escribe en México (día/mes/año) o AAAA-MM-DD. Cualquier otra cosa es null: nunca se adivina.
export function parseDay(value){
  if(typeof value!=='string')return null;
  const text=value.trim(),iso=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/),local=text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const [year,month,day]=iso?iso.slice(1):local?[local[3],local[2],local[1]]:[];
  if(!year)return null;
  const result=year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0'),parsed=new Date(result+'T12:00:00Z');
  return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===result?result:null;
}
export const addDays=(day,count)=>new Date(Date.parse(day+'T12:00:00Z')+count*86400000).toISOString().slice(0,10);
export const blank=value=>value===undefined||value===null||String(value).trim()==='';
