// Prepara la hoja de Google para la tienda.
//   node scripts/setup-sheet.mjs           → solo muestra qué cambiaría (no toca nada)
//   node scripts/setup-sheet.mjs --apply   → aplica los cambios (la cuenta de servicio debe ser editora)
// Si el .env está en otra carpeta, agrega su ruta al final: node scripts/setup-sheet.mjs --apply "D:\...\.env"
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadEnv} from '../server/src/env.mjs';
import {createGoogleAuth} from '../server/src/google-auth.mjs';
import {createSheets} from '../server/src/sheets.mjs';
import {planSetup,applySetup,describeSetup} from '../server/src/sheet-setup.mjs';
import {zoneKey} from '../server/src/shipping.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const envFile=process.argv.slice(2).find(arg=>!arg.startsWith('--'));
if(envFile&&!fs.existsSync(envFile)){console.error('No encuentro el archivo '+envFile);process.exit(1);}
try{process.loadEnvFile(envFile||path.join(root,'.env'));}catch{}
const site=JSON.parse(fs.readFileSync(path.join(root,'site.config.json'),'utf8'));
const env=loadEnv({...process.env,SHEET_ID:process.env.SHEET_ID||site.sheet?.id,CATALOG_SOURCE:''});
const sheets=createSheets({auth:createGoogleAuth({credentials:env.credentials,scopes:['https://www.googleapis.com/auth/spreadsheets']}),spreadsheetId:env.sheetId});

// Las pestañas definitivas llevan los nombres por defecto; SHEET_TAB_CATALOGO puede apuntar todavía a la pestaña actual.
const tabs={catalogo:'Catalogo',envio:env.tabs.envio,entregas:env.tabs.entregas,temporadas:env.tabs.temporadas,pedidos:env.tabs.pedidos,cotizaciones:env.tabs.cotizaciones};
const currentCatalog=site.sheet?.name||'Hoja 1';
try{
  const meta=await sheets.meta();
  const catalog=meta.find(sheet=>sheet.title===tabs.catalogo)||meta.find(sheet=>sheet.title===currentCatalog);
  const catalogRows=catalog?await sheets.readRows(catalog.title):[],catalogHeaders=catalogRows[0]||[];
  // Pestañas que ya están en uso: se mira hasta dónde llega lo escrito, para agregar columnas solo a la derecha.
  const widest=rows=>rows.reduce((width,row)=>Math.max(width,row.length),0),nameAt=catalogHeaders.findIndex(header=>['name','nombre','producto'].includes(zoneKey(header)));
  const existing=nameAt<0?{}:{catalogo:{headers:catalogHeaders,width:widest(catalogRows),names:catalogRows.slice(1).map(row=>String(row[nameAt]??''))}};
  for(const key of ['entregas','pedidos'])if(meta.some(sheet=>sheet.title===tabs[key])){
    const rows=await sheets.readRows(tabs[key]);
    existing[key]={headers:rows[0]||[],width:widest(rows)};
  }
  const plan=planSetup({meta,catalogHeaders,tabs,currentCatalog,existing});
  console.log('Cuenta de servicio: '+env.credentials.client_email);
  console.log('Pestañas actuales: '+meta.map(sheet=>sheet.title).join(' | ')+'\n');
  console.log(describeSetup(plan));
  if(!plan.length)process.exit(0);
  if(!process.argv.includes('--apply')){console.log('\nSimulación: no se cambió nada. Para aplicar, agrega --apply al mismo comando.');process.exit(0);}
  await applySetup(plan,sheets);
  console.log('\nListo. Cambios aplicados.');
}catch(error){
  console.error(error.status===403?'Google rechazó el cambio (403). Comparte la hoja con la cuenta de servicio como Editor y vuelve a intentar.':error.message);
  process.exit(1);
}
