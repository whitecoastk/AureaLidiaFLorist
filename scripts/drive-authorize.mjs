// Autoriza UNA VEZ a la tienda a guardar fotos de cotización en tu Google Drive.
// Una cuenta de servicio no tiene espacio en un Drive personal, así que las fotos se suben a tu nombre.
// Permiso solicitado: drive.file (la aplicación solo ve los archivos y carpetas que ella misma crea).
//
// Antes: en Google Cloud Console crea un "ID de cliente de OAuth" de tipo "App de escritorio" y pon en tu .env
//   GOOGLE_OAUTH_CLIENT_ID=…   GOOGLE_OAUTH_CLIENT_SECRET=…
// y publica la pantalla de consentimiento ("En producción"); en modo de prueba el permiso caduca a los 7 días.
//
// Uso:  node scripts/drive-authorize.mjs
// Abre el enlace que imprime, acepta con tu cuenta y copia a tu .env las dos líneas que muestra al final.
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
try{process.loadEnvFile(path.join(root,'.env'));}catch{}
const clientId=process.env.GOOGLE_OAUTH_CLIENT_ID,clientSecret=process.env.GOOGLE_OAUTH_CLIENT_SECRET;
if(!clientId||!clientSecret){console.error('Faltan GOOGLE_OAUTH_CLIENT_ID y GOOGLE_OAUTH_CLIENT_SECRET en tu .env. Lee las instrucciones al inicio de este archivo.');process.exit(1);}

const PORT=53682,redirect='http://127.0.0.1:'+PORT+'/',state=crypto.randomBytes(16).toString('hex');
const verifier=crypto.randomBytes(48).toString('base64url'),challenge=crypto.createHash('sha256').update(verifier).digest('base64url');
const consent=new URL('https://accounts.google.com/o/oauth2/v2/auth');
consent.search=new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:'code',scope:'https://www.googleapis.com/auth/drive.file',access_type:'offline',prompt:'consent',state,code_challenge:challenge,code_challenge_method:'S256'}).toString();

async function finish(code){
  const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',code,client_id:clientId,client_secret:clientSecret,redirect_uri:redirect,code_verifier:verifier})});
  const tokens=await tokenResponse.json();
  if(!tokenResponse.ok||!tokens.refresh_token)throw Error('Google no entregó el permiso permanente. Revoca el acceso anterior en myaccount.google.com/permissions y vuelve a intentar.');
  // La carpeta la crea la propia aplicación: con el permiso drive.file solo puede escribir en lo que ella creó.
  let folderId=process.env.DRIVE_FOLDER_ID||'';
  if(!folderId){
    const created=await fetch('https://www.googleapis.com/drive/v3/files?fields=id',{method:'POST',headers:{Authorization:'Bearer '+tokens.access_token,'Content-Type':'application/json'},body:JSON.stringify({name:'Cotizaciones Áurea Lidia (fotos)',mimeType:'application/vnd.google-apps.folder'})});
    const folder=await created.json();
    if(!created.ok||!folder.id)throw Error('No se pudo crear la carpeta en Drive. ¿Está activada la API de Google Drive en tu proyecto?');
    folderId=folder.id;
  }
  console.log('\nListo. Copia estas dos líneas a tu .env (y a los secretos de Cloud Run). No las compartas:\n');
  console.log('GOOGLE_OAUTH_REFRESH_TOKEN='+tokens.refresh_token);
  console.log('DRIVE_FOLDER_ID='+folderId);
  console.log('\nLa carpeta "Cotizaciones Áurea Lidia (fotos)" ya está en tu Drive, privada.');
}

const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,redirect);
  if(url.pathname!=='/'){res.writeHead(404).end();return;}
  const reply=text=>res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><meta charset="utf-8"><title>Áurea Lidia</title><p style="font:18px system-ui;margin:48px">'+text+'</p>');
  if(url.searchParams.get('state')!==state||!url.searchParams.get('code')){reply('No se completó la autorización. Cierra esta pestaña y vuelve a ejecutar el comando.');server.close();process.exitCode=1;return;}
  try{await finish(url.searchParams.get('code'));reply('Autorización completa. Ya puedes cerrar esta pestaña y volver a la terminal.');}
  catch(error){console.error(error.message);reply('Hubo un problema. Revisa la terminal.');process.exitCode=1;}
  server.close();
});
server.listen(PORT,'127.0.0.1',()=>{console.log('Abre este enlace en tu navegador y acepta con la cuenta de Google donde quieres guardar las fotos:\n\n'+consent.href+'\n\nEsperando tu autorización… (Ctrl+C para cancelar)');});
