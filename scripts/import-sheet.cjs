// La hoja pública solo debe contener información de catálogo; nunca pedidos o datos personales.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const config = require('../site.config.json');
const core = require('../assets/core.js');
const sheet=require('../assets/sheet.js');
const convert=sheet.convert;
// Con la hoja privada, la lectura usa la cuenta de servicio del .env. Sin credenciales se conserva la lectura pública.
async function readPrivate() {
  try { process.loadEnvFile(path.join(root,'.env')); } catch {}
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON && !process.env.GOOGLE_SERVICE_ACCOUNT_PATH) return null;
  const [{loadEnv},{createGoogleAuth},{createSheets}] = await Promise.all([import('../server/src/env.mjs'),import('../server/src/google-auth.mjs'),import('../server/src/sheets.mjs')]);
  const env = loadEnv({...process.env,SHEET_ID:process.env.SHEET_ID||config.sheet.id,CATALOG_SOURCE:''});
  const sheets = createSheets({auth:createGoogleAuth({credentials:env.credentials,scopes:['https://www.googleapis.com/auth/spreadsheets.readonly']}),spreadsheetId:env.sheetId});
  const titles = (await sheets.meta()).map(s=>s.title);
  const tab = [env.tabs.catalogo,config.sheet.name].find(name=>titles.includes(name));
  if (!tab) throw Error('No encuentro la pestaña del catálogo en la hoja.');
  return sheets.readTable(tab);
}
async function main() {
  const previousPath = path.join(root,'data/products.json');
  const previous = fs.existsSync(previousPath) ? JSON.parse(fs.readFileSync(previousPath,'utf8')) : [];
  let table;
  if (process.argv.includes('--snapshot')) table = require('../catalog-source.json');
  else if ((table = await readPrivate())) console.log('Hoja leída con la cuenta de servicio.');
  else {
    const u = sheet.url(config.sheet);
    const resp = await fetch(u, {signal:AbortSignal.timeout(15000)});
    if (!resp.ok) throw Error('Google Sheets respondió '+resp.status);
    const match = (await resp.text()).match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);?/);
    if (!match) throw Error('Respuesta de Google Sheets inesperada.');
    const data = JSON.parse(match[1]);
    if (data.status !== 'ok') throw Error('Google Sheets no devolvió datos válidos.');
    table=data.table;
  }
  const result=convert(table,previous);
  for (const p of result.filter(p=>p.status==='published')) for (const image of p.images) if (image.startsWith('resources/') && !fs.existsSync(path.join(root,image))) throw Error('Falta la imagen '+image+'. No se modificó el catálogo.');
  fs.mkdirSync(path.dirname(previousPath),{recursive:true});
  const backupDir=path.join(root,'artifacts/catalogo-respaldos');fs.mkdirSync(backupDir,{recursive:true});if(fs.existsSync(previousPath))fs.copyFileSync(previousPath,path.join(backupDir,'products-sheet-'+Date.now()+'.json'));
  fs.writeFileSync(previousPath,JSON.stringify(result,null,2)+'\n');
  console.log('Catálogo importado: '+result.filter(p=>p.status==='published').length+' publicados. Revisa los cambios y ejecuta npm run build.');
}
if (require.main === module) main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={convert};
