// Copia autocontenida para el editor de Supabase; fuentes originales arriba.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function bundle(){
  const read=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n').trim();
  const handler=read('supabase/functions/web-requests/handler.mjs').replace('export function createHandler','function createHandler');
  const entry=read('supabase/functions/web-requests/index.ts').replace(/^import .+;\r?\n/gm,'').replace(/^const shared = .*;$/m,'const shared = globalThis;');
  return '// @ts-nocheck\n// GENERADO: node scripts/build-web-function.cjs. No editar esta copia.\nconst catalogMetadata = '+JSON.stringify(JSON.parse(read('data/products.json')))+';\n'+[read('assets/core.js'),read('assets/sheet.js'),handler,entry].join('\n\n')+'\n';
}
if(require.main===module){fs.writeFileSync(path.join(root,'supabase/web-requests-dashboard.ts'),bundle());console.log('Función web autocontenida generada, sin configuración ni secretos.');}
module.exports={bundle};
