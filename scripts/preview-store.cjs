// Vista local de la tienda: genera el sitio apuntando al servidor local, lo sirve y, al cerrar,
// lo vuelve a generar con la dirección de site.config.json para no dejar una copia de desarrollo.
// Con --cuentas también muestra las cuentas de clientes (usa node server/dev/demo.mjs --cuentas).
const {spawnSync,spawn}=require('node:child_process'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const build=env=>{const result=spawnSync(process.execPath,['scripts/build.cjs'],{cwd:root,env,stdio:'inherit'});if(result.status!==0)process.exit(result.status||1);};
build({...process.env,SITE_API_BASE_URL:process.env.SITE_API_BASE_URL||'http://127.0.0.1:8787',...(process.argv.includes('--cuentas')?{SITE_ACCOUNTS:'demo'}:{})});
const server=spawn(process.execPath,['scripts/serve.cjs'],{cwd:root,stdio:'inherit'});
let restored=false;
const restore=()=>{if(restored)return;restored=true;server.kill();const env={...process.env};delete env.SITE_API_BASE_URL;delete env.SITE_ACCOUNTS;build(env);};
for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>{restore();process.exit(0);});
server.on('exit',restore);
