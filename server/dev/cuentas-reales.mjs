// Cuentas de clientes con servicios reales, solo en esta computadora: envía los códigos con tu correo y guarda en tu
// base de datos (Firestore). No atiende pedidos ni pagos, así que una prueba no puede crear un pedido ni un cobro.
//   node server/dev/cuentas-reales.mjs "<ruta del .env>"
// Usa sus propios puertos: puede estar abierta junto con la demostración.
import fs from 'node:fs';
import http from 'node:http';
import {createRequire} from 'node:module';
import {parseEnv} from 'node:util';
import {createApp} from '../src/http.mjs';
import {loadEnv} from '../src/env.mjs';
import {buildRoutes,errorLine,nodeHandler} from '../src/main.mjs';
import {pedidosDisabledRoutes} from '../src/routes/pedidos.mjs';

const stop=message=>{console.error('✖ '+message);process.exit(1);};
const file=process.argv[2],port=process.env.PORT||'8791',sitePort=process.env.SITE_PORT||'4174',site='http://127.0.0.1:'+sitePort;
if(!file||!fs.existsSync(file))stop('Indica la ruta de tu .env, por ejemplo: node server/dev/cuentas-reales.mjs "D:\\...\\.env"');

let env;
try{
  // Los secretos se leen aparte, sin ponerlos en process.env: así no llegan al generador del sitio.
  env=loadEnv({...parseEnv(fs.readFileSync(file,'utf8')),PORT:port,ALLOWED_ORIGINS:site,ACCOUNTS_ENABLED:'si',CATALOG_SOURCE:'',PUBLIC_API_URL:'',DRIVE_FOLDER_ID:'',GOOGLE_SIGNIN_CLIENT_ID:''});
}catch(error){stop(error.message);}

const ACCOUNTS=/^\/(?:healthz|api\/(?:catalogo|carrito|cuenta(?:\/[a-z]+)?))$/;
const routes=[...(await buildRoutes(env)).routes.filter(route=>ACCOUNTS.test(route.path)),...pedidosDisabledRoutes()];
const server=http.createServer(nodeHandler(createApp({routes,allowedOrigins:env.allowedOrigins,log:error=>console.error(errorLine(error))})));
server.on('error',error=>stop(error.code==='EADDRINUSE'?'La prueba con cuentas reales ya está abierta en otra ventana. Úsala ahí o ciérrala con Ctrl+C.':error.message));
// Solo esta computadora: ni siquiera otros equipos de la misma red pueden entrar.
server.listen(env.port,'127.0.0.1',()=>{
  console.log(`Cuentas REALES: los códigos llegan por correo de verdad y las cuentas se guardan en tu base de datos.\nLos pedidos y pagos están apagados aquí. Cuando diga «Vista local», abre ${site}/cuenta.html\nPara cerrar: Ctrl+C`);
  Object.assign(process.env,{SITE_PORT:sitePort,SITE_API_BASE_URL:'http://127.0.0.1:'+port});
  process.argv.push('--cuentas-reales');
  createRequire(import.meta.url)('../../scripts/preview-store.cjs');
});
