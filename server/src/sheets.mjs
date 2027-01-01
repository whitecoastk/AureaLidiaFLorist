// Cliente mínimo de la API de Google Sheets. Todo lo que se escribe entra como texto literal (RAW), nunca como fórmula.
const API='https://sheets.googleapis.com/v4/spreadsheets/';

// Google rechaza con 429 lo que pasa de su tope por minuto (60 lecturas y 60 escrituras): se espera cada vez más y se repite.
// Una escritura solo se repite con 429, que no llegó a hacerse: con cualquier otra falla pudo quedar escrita.
const BUSY={GET:{statuses:[429,500,502,503,504],waits:[1000,2000,4000]},other:{statuses:[429],waits:[1000,2000,4000,8000]}};
export async function patiently(task,{method='GET',wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),random=Math.random}={}){
  const {statuses,waits}=BUSY[method]||BUSY.other;
  for(let attempt=0;;attempt++){
    try{return await task();}
    catch(error){if(attempt>=waits.length||!statuses.includes(error.status))throw error;await wait(waits[attempt]*(.75+random()/2));}
  }
}

export function createSheets({auth,spreadsheetId,fetcher=fetch,wait,random}){
  const base=API+encodeURIComponent(spreadsheetId);
  const range=(tab,cell)=>encodeURIComponent("'"+String(tab).replace(/'/g,"''")+"'"+(cell?'!'+cell:''));

  const call=(url,options={})=>patiently(()=>once(url,options),{method:options.method,wait,random});
  async function once(url,{method='GET',body}={}){
    const response=await fetcher(url,{method,headers:{Authorization:'Bearer '+await auth.token(),Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
    // El cuerpo del error de Google puede incluir datos de la hoja: no se propaga.
    if(!response.ok)throw Object.assign(Error('Google Sheets respondió '+response.status),{status:response.status});
    return response.json();
  }

  async function readRows(tab){
    const data=await call(base+'/values/'+range(tab)+'?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING&majorDimension=ROWS');
    return Array.isArray(data.values)?data.values:[];
  }

  // Misma forma que la respuesta que ya consume assets/sheet.js (cols con label, rows con c[].v).
  async function readTable(tab){
    const [header=[],...rest]=await readRows(tab);
    const cols=header.map(label=>({label:String(label??'')}));
    const rows=rest.filter(row=>Array.isArray(row)&&row.some(value=>value!==''&&value!==null&&value!==undefined))
      .map(row=>({c:cols.map((_,index)=>row[index]===undefined||row[index]===''?null:{v:row[index]})}));
    return {cols,rows};
  }

  async function append(tab,row){
    const data=await call(base+'/values/'+range(tab,'A1')+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',{method:'POST',body:{values:[row]}});
    const match=String(data.updates?.updatedRange||'').match(/![A-Z]+(\d+)(?::[A-Z]+\d+)?$/);
    if(!match)throw Error('Google Sheets no confirmó la fila escrita.');
    return Number(match[1]);
  }

  async function updateRow(tab,rowNumber,row){
    if(!Number.isInteger(rowNumber)||rowNumber<2)throw Error('Número de fila inválido.');
    await call(base+'/values/'+range(tab,'A'+rowNumber)+'?valueInputOption=RAW',{method:'PUT',body:{values:[row]}});
  }

  async function meta(){
    const data=await call(base+'?fields=sheets.properties(title,sheetId,gridProperties.columnCount)');
    return (data.sheets||[]).map(({properties})=>({title:properties.title,sheetId:properties.sheetId,...(Number.isInteger(properties.gridProperties?.columnCount)?{columns:properties.gridProperties.columnCount}:{})}));
  }

  const batchUpdate=requests=>call(base+':batchUpdate',{method:'POST',body:{requests}});
  const writeRange=(tab,cell,values)=>call(base+'/values/'+range(tab,cell)+'?valueInputOption=RAW',{method:'PUT',body:{values}});

  // Varias celdas en una sola llamada: se escriben todas o ninguna.
  const writeRanges=(tab,ranges)=>call(base+'/values:batchUpdate',{method:'POST',body:{valueInputOption:'RAW',data:ranges.map(({cell,values})=>({range:"'"+String(tab).replace(/'/g,"''")+"'!"+cell,values}))}});

  return {readRows,readTable,append,updateRow,meta,batchUpdate,writeRange,writeRanges};
}
