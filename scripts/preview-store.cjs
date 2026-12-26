// Vista local de la tienda: copia el sitio a artifacts/vista-<puerto> (carpeta ignorada por Git), lo genera ahí
// apuntando al servidor local y lo sirve. Los archivos del proyecto no cambian: se puede generar el sitio o
// correr las pruebas con la vista abierta. Los cambios al sitio se ven al volver a abrirla.
// Con --cuentas también muestra las cuentas de clientes (usa node server/dev/demo.mjs --cuentas).
// --cuentas-reales la usa server/dev/cuentas-reales.mjs: solo código por correo, sin el botón de Google simulado.
const fs=require('node:fs'),net=require('node:net'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),port=Number(process.env.SITE_PORT)||4173,dir=path.join(root,'artifacts','vista-'+port);
const stop=message=>{console.error(message);process.exit(1);};

function open(){
  // Una vista que se cerró de golpe pudo dejar su copia: se reemplaza.
  fs.rmSync(dir,{recursive:true,force:true});
  process.on('exit',()=>{try{fs.rmSync(dir,{recursive:true,force:true});}catch{}});
  for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>process.exit(0));
  for(const name of ['assets','data','scripts','resources','site.config.json'])fs.cpSync(path.join(root,name),path.join(dir,name),{recursive:true});
  const env={...process.env,SITE_API_BASE_URL:process.env.SITE_API_BASE_URL||'http://127.0.0.1:8787',...(process.argv.includes('--cuentas-reales')?{SITE_ACCOUNTS:'codigo'}:process.argv.includes('--cuentas')?{SITE_ACCOUNTS:'demo'}:{})};
  const result=spawnSync(process.execPath,['scripts/build.cjs'],{cwd:dir,env,stdio:'inherit'});
  if(result.status!==0)process.exit(result.status||1);
  require(path.join(dir,'scripts/serve.cjs'));
}

// El puerto se revisa antes de tocar la copia: si está ocupado, otra vista la está usando.
const probe=net.createServer();
probe.once('error',error=>stop(error.code==='EADDRINUSE'?`La vista local ya está abierta: entra en http://127.0.0.1:${port}. Para abrir otra, ciérrala primero en su ventana con Ctrl+C.`:error.message));
probe.listen(port,'127.0.0.1',()=>probe.close(open));
