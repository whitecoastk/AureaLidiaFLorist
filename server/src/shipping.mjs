// Zonas de entrega con tarifa fija, leídas de la pestaña de envío.
export const zoneKey=text=>String(text??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();

const MAX_FEE=10000; // pesos

export function parseShipping(rows){
  const [header=[],...rest]=Array.isArray(rows)?rows:[];
  const labels=header.map(zoneKey),zoneIndex=labels.indexOf('zona'),feeIndex=labels.findIndex(label=>label==='tarifa mxn'||label==='tarifa');
  if(zoneIndex<0||feeIndex<0)throw Error('La pestaña de envío necesita las columnas Zona y Tarifa MXN.');
  const seen=new Set(),zones=[];
  for(const row of rest){
    if(!Array.isArray(row)||!row.some(value=>value!==''&&value!==null&&value!==undefined))continue;
    const name=String(row[zoneIndex]??'').replace(/\s+/g,' ').trim(),key=zoneKey(name);
    if(!key||name.length>100)throw Error('Zona vacía o demasiado larga en la pestaña de envío.');
    if(seen.has(key))throw Error('Zona repetida en la pestaña de envío: '+name);
    const raw=row[feeIndex];
    const valid=(typeof raw==='number'&&Number.isFinite(raw))||(typeof raw==='string'&&/^\d{1,5}(?:\.\d{1,2})?$/.test(raw.trim()));
    const cents=valid?Math.round(Number(raw)*100):NaN;
    if(!valid||cents<0||cents>MAX_FEE*100||Math.abs(Number(raw)*100-cents)>1e-6)throw Error('Tarifa inválida para la zona '+name+': usa un número entre 0 y '+MAX_FEE+'.');
    seen.add(key);zones.push({name,key,feeCents:cents});
  }
  return zones;
}
