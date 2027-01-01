// Punto de entrada: arma dependencias reales y adapta node:http a las rutas Request → Response.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import {createApp,createLimiter,healthRoute} from './http.mjs';
import {loadEnv} from './env.mjs';
import {createGoogleAuth} from './google-auth.mjs';
import {createSheets} from './sheets.mjs';
import {createCatalog} from './catalog.mjs';
import {createClip} from './clip.mjs';
import {createMailer} from './mailer.mjs';
import {createOrders} from './orders.mjs';
import {createOrdersStore} from './orders-store.mjs';
import {createDeliveries} from './deliveries.mjs';
import {catalogRoute} from './routes/catalogo.mjs';
import {carritoRoute} from './routes/carrito.mjs';
import {pedidosRoutes,pedidosDisabledRoutes} from './routes/pedidos.mjs';
import {cotizacionesRoutes,cotizacionesDisabledRoutes} from './routes/cotizaciones.mjs';
import {createDrive,createRefreshAuth} from './drive.mjs';
import {createQuotes} from './quotes.mjs';
import {compressImage} from './image.mjs';
import {createAccounts} from './accounts.mjs';
import {createDailyAlert} from './alerts.mjs';
import {createFirestore,createMemoryDocuments} from './documents.mjs';
import {createGoogleSignin} from './google-signin.mjs';
import {cuentaRoutes} from './routes/cuenta.mjs';
import {createLocks} from './locks.mjs';
import {createWorkshop} from './workshop.mjs';
import {createWorkshopAccess} from './workshop-access.mjs';
import {tallerRoutes} from './routes/taller.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const require=createRequire(import.meta.url);
// El servidor de correo puede repetir la dirección del cliente en su error: se oculta antes de registrarlo.
export const errorLine=error=>JSON.stringify({error:String(error?.message||'error').replace(/[^\s@<>"']+@[^\s@<>"']+/g,'[correo]')});
const log=error=>console.error(errorLine(error));

// sheets: otra hoja de ejemplo, para el ensayo.
export async function buildRoutes(env,{sheets:given}={}){
  const core=require('../../assets/core.js'),{convert}=require('../../assets/sheet.js');
  const previous=JSON.parse(fs.readFileSync(path.join(root,'data/products.json'),'utf8'));
  let sheets;
  if(env.fixture&&given)sheets=given;
  else if(env.fixture){
    const {createFixtureSheets,demoDeliveries,demoSeasons,demoOrders}=await import('../dev/fixture-sheets.mjs');
    sheets=createFixtureSheets({root,tabs:env.tabs,entregas:demoDeliveries(),temporadas:demoSeasons(),pedidos:env.taller?demoOrders():[],prices:new Map(previous.map(product=>[product.id,product.price]))});
  }
  else sheets=createSheets({auth:createGoogleAuth({credentials:env.credentials,scopes:['https://www.googleapis.com/auth/spreadsheets']}),spreadsheetId:env.sheetId});
  // El catálogo se crea antes que el correo y la base de datos que usa el aviso.
  let alert=async()=>{};
  const warn=lines=>alert('temporadas','Revisa la pestaña Temporadas de tu hoja',['Hay algo por corregir en los precios de temporada:','',...lines,'','En cuanto lo corrijas, la tienda lo toma sola en un minuto.'].join('\n'));
  const catalog=createCatalog({sheets,tabs:env.tabs,previous,convert,log,warn});
  const minute=limit=>createLimiter({limit,windowMs:60000});
  const routes=[
    healthRoute,
    {method:'GET',path:'/api/catalogo',limiter:minute(120),handler:catalogRoute({catalog,ivaRate:env.ivaRate,core,checkout:env.checkout})},
    {method:'POST',path:'/api/carrito',limiter:minute(60),handler:carritoRoute({catalog,ivaRate:env.ivaRate,core})},
  ];
  // Enlace directo a una fila de la hoja para los correos de aviso.
  const gids=new Map();
  const rowLink=tab=>async row=>{
    if(env.fixture)return '';
    if(!gids.has(tab))gids.set(tab,(await sheets.meta()).find(sheet=>sheet.title===tab)?.sheetId??null);
    return gids.get(tab)===null?'':'https://docs.google.com/spreadsheets/d/'+env.sheetId+'/edit#gid='+gids.get(tab)+'&range=A'+row;
  };
  let mailer;
  if(env.fixture){
    mailer=(await import('../dev/demo-mailer.mjs')).createDemoMailer();
    routes.push(...mailer.routes);
  }else mailer=createMailer(env.mail||{});

  if(env.fixture||env.mail)alert=createDailyAlert({mailer,log});

  // Cotizaciones con foto.
  const files=[];
  if(env.quotes){
    const sharp=(await import('sharp')).default;
    let drive;
    if(env.fixture)drive={async upload(file){files.push(file);return {id:'ejemplo-'+files.length,link:'https://drive.google.com/file/d/ejemplo-'+files.length+'/view'};}};
    else drive=createDrive({folderId:env.drive.folderId,auth:env.drive.oauth?createRefreshAuth(env.drive.oauth):createGoogleAuth({credentials:env.credentials,scopes:['https://www.googleapis.com/auth/drive']})});
    const quotes=createQuotes({sheets,tab:env.tabs.cotizaciones,drive,mailer,compress:buffer=>compressImage(buffer,{sharp}),sheetLink:rowLink(env.tabs.cotizaciones),dailyLimit:env.quotesDailyLimit,log});
    routes.push(...cotizacionesRoutes({quotes}));
  }else routes.push(...cotizacionesDisabledRoutes());

  if(!env.checkout)return {routes:[...routes,...pedidosDisabledRoutes()],files,mails:mailer.mails};

  let clip,fakeClip=null;
  if(env.fixture){
    // Datos de ejemplo: Clip simulado, sin dinero ni red, y una página que imita la verificación del banco.
    const dev=await import('../dev/fake-clip.mjs');
    clip=fakeClip=dev.createFakeClip({actionBase:(env.publicApiUrl||'http://127.0.0.1:'+env.port)+'/dev/3ds'});
    routes.push(...dev.fakeClipRoutes(fakeClip));
  }else clip=createClip(env.clip);

  const store=createOrdersStore({sheets,tab:env.tabs.pedidos,reuseMs:2000}),deliveries=createDeliveries({catalog,store}),withLock=createLocks();
  const orders=createOrders({store,catalog,deliveries,clip,mailer,core,ivaRate:env.ivaRate,appSecret:env.appSecret,publicApiUrl:env.publicApiUrl,siteUrl:env.siteUrl,sheetLink:rowLink(env.tabs.pedidos),withLock,log});
  routes.push(...pedidosRoutes({orders,deliveries,core,clipKey:env.fixture?'demo':env.clip.apiKey,tasksSecret:env.tasksSecret}));

  // Cuentas de clientes y taller, opcionales. Apagados, ni sus rutas ni su base de datos existen.
  let docs=null;
  if(env.accounts||env.taller){
    const {projectId}=env.accounts||env.taller;
    docs=env.fixture?createMemoryDocuments():createFirestore({projectId,auth:createGoogleAuth({credentials:env.credentials,scopes:['https://www.googleapis.com/auth/datastore']})});
    alert=createDailyAlert({mailer,docs,log}); // Con base de datos, el aviso no se repite aunque el servidor se reinicie.
  }
  if(env.taller){
    const access=createWorkshopAccess({docs,mailer,owner:env.taller.owner,appSecret:env.appSecret,log,...(env.fixture?{settleMs:0}:{})});
    routes.push(...tallerRoutes({access,workshop:createWorkshop({store,catalog,deliveries,core,docs,withLock,ivaRate:env.ivaRate})}));
  }
  if(env.accounts){
    const {googleClientId}=env.accounts;
    let google=null;
    if(googleClientId)google=env.fixture&&googleClientId==='demo'?(await import('../dev/fake-google.mjs')).createFakeGoogle():createGoogleSignin({clientId:googleClientId});
    routes.push(...cuentaRoutes({accounts:createAccounts({docs,mailer,google,orders,catalog,core,appSecret:env.appSecret,log}),google:Boolean(google)}));
  }
  return {routes,fakeClip,orders,files,mails:mailer.mails};
}

// En Cloud Run el último valor de X-Forwarded-For lo agrega la infraestructura de Google; los anteriores los controla el cliente.
export function clientIp(req){
  const forwarded=String(req.headers['x-forwarded-for']||'').split(',').map(value=>value.trim()).filter(Boolean);
  return forwarded.at(-1)||req.socket.remoteAddress||'';
}

export function nodeHandler(app){
  return async(req,res)=>{
    const started=Date.now();
    let status=500;
    try{
      const hasBody=!['GET','HEAD'].includes(req.method);
      const request=new Request('http://'+(req.headers.host||'localhost')+req.url,{method:req.method,headers:req.headers,...(hasBody?{body:Readable.toWeb(req),duplex:'half'}:{})});
      const response=await app(request,{ip:clientIp(req)});
      status=response.status;
      res.writeHead(status,Object.fromEntries(response.headers));
      res.end(response.body?Buffer.from(await response.arrayBuffer()):undefined);
    }catch{
      if(!res.headersSent)res.writeHead(400,{'Content-Type':'application/json; charset=utf-8'});
      res.end('{"error":"Solicitud inválida."}');
      status=res.statusCode;
    }
    // Sin cuerpos, parámetros ni direcciones IP: el registro no guarda datos personales ni la prueba de los avisos.
    console.log(JSON.stringify({method:req.method,path:String(req.url).split('?')[0],status,ms:Date.now()-started}));
  };
}

export async function start({sheets}={}){
  try{process.loadEnvFile(path.join(root,'.env'));}catch{}
  const env=loadEnv();
  const {routes}=await buildRoutes(env,{sheets});
  const app=createApp({routes,allowedOrigins:env.allowedOrigins,log});
  const server=http.createServer(nodeHandler(app));
  server.requestTimeout=30000;server.headersTimeout=15000;
  server.on('error',error=>{console.error(error.code==='EADDRINUSE'?`El puerto ${env.port} ya está en uso: quizá el servidor ya está abierto en otra ventana. Úsalo ahí o ciérralo con Ctrl+C antes de abrir otro.`:error.message);process.exit(1);});
  server.listen(env.port,()=>console.log('Servidor Áurea Lidia en puerto '+env.port+(env.fixture?' (datos de ejemplo)':'')+(env.checkout?' · pago en línea activo':' · sin pago en línea')));
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))start().catch(error=>{console.error(error.message);process.exit(1);});

export {root};
