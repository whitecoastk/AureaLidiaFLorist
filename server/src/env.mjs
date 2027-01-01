// Lectura y validación de variables de entorno. Los mensajes de error nombran variables, nunca valores.
import fs from 'node:fs';
import {EMAIL} from './order-input.mjs';

const text=(source,name,fallback)=>{const value=String(source[name]??'').trim();return value||fallback;};

function credentialsFrom(source,readFile){
  let raw=text(source,'GOOGLE_SERVICE_ACCOUNT_JSON','');
  const path=text(source,'GOOGLE_SERVICE_ACCOUNT_PATH','');
  if(!raw&&path){
    try{raw=readFile(path);}catch{throw Error('No se pudo leer el archivo indicado en GOOGLE_SERVICE_ACCOUNT_PATH.');}
  }
  if(!raw)return null;
  let parsed;
  try{parsed=JSON.parse(raw);}catch{throw Error('La llave de Google no es JSON válido (GOOGLE_SERVICE_ACCOUNT_JSON o GOOGLE_SERVICE_ACCOUNT_PATH).');}
  if(parsed?.type!=='service_account'||typeof parsed.client_email!=='string'||typeof parsed.private_key!=='string')throw Error('La llave de Google no corresponde a una cuenta de servicio.');
  return parsed;
}

export function loadEnv(source=process.env,{readFile=path=>fs.readFileSync(path,'utf8')}={}){
  const fixture=text(source,'CATALOG_SOURCE','')==='fixture';
  const credentials=fixture?null:credentialsFrom(source,readFile);
  if(!fixture&&!credentials)throw Error('Falta la llave de Google: define GOOGLE_SERVICE_ACCOUNT_JSON o GOOGLE_SERVICE_ACCOUNT_PATH (o CATALOG_SOURCE=fixture para desarrollo).');

  const sheetId=text(source,'SHEET_ID','');
  if(!fixture&&!/^[A-Za-z0-9_-]{10,150}$/.test(sheetId))throw Error('SHEET_ID falta o no es un identificador de hoja válido.');

  const port=Number(text(source,'PORT','8787'));
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT debe ser un puerto entre 1 y 65535.');

  const ivaRate=Number(text(source,'IVA_RATE','0'));
  if(!Number.isFinite(ivaRate)||ivaRate<0||ivaRate>0.5)throw Error('IVA_RATE debe ser un número entre 0 y 0.5.');

  const allowedOrigins=text(source,'ALLOWED_ORIGINS','http://127.0.0.1:4173,http://localhost:4173').split(',').map(value=>value.trim()).filter(Boolean);
  for(const origin of allowedOrigins){
    let url;
    try{url=new URL(origin);}catch{throw Error('ALLOWED_ORIGINS contiene un origen inválido.');}
    if(!['http:','https:'].includes(url.protocol)||url.origin!==origin)throw Error('ALLOWED_ORIGINS admite solo orígenes como https://dominio, sin ruta ni barra final.');
  }

  const tab=(name,fallback)=>{
    const value=text(source,name,fallback);
    if(value.length>100||/['!:\[\]*?\/\\]/.test(value))throw Error(name+' contiene caracteres no admitidos en un nombre de pestaña.');
    return value;
  };
  // Pago en línea: llave para firmar pedidos y avisos, credenciales de Clip y dirección pública para los avisos.
  let appSecret=text(source,'APP_SECRET','');
  if(appSecret&&appSecret.length<32)throw Error('APP_SECRET debe tener al menos 32 caracteres.');
  if(!appSecret&&fixture)appSecret='solo-para-desarrollo-local-sin-valor-real';
  const clipKey=text(source,'CLIP_API_KEY','');
  const clip=clipKey?{apiKey:clipKey,apiSecret:text(source,'CLIP_API_SECRET','')}:null;
  if(clip&&!appSecret)throw Error('Con CLIP_API_KEY también hace falta APP_SECRET.');
  const publicApiUrl=text(source,'PUBLIC_API_URL','');
  if(publicApiUrl){
    let url;
    try{url=new URL(publicApiUrl);}catch{throw Error('PUBLIC_API_URL no es una dirección válida.');}
    const local=['127.0.0.1','localhost'].includes(url.hostname);
    if(url.origin!==publicApiUrl||(url.protocol!=='https:'&&!(local&&url.protocol==='http:')))throw Error('PUBLIC_API_URL debe ser https://dominio, sin ruta ni barra final.');
  }
  const tasksSecret=text(source,'TASKS_SECRET','');
  if(tasksSecret&&tasksSecret.length<16)throw Error('TASKS_SECRET debe tener al menos 16 caracteres.');
  const mailUser=text(source,'SMTP_USER',''),mailPass=text(source,'SMTP_PASS',''),mailTo=text(source,'NOTIFY_EMAIL','');
  const mail=mailUser&&mailPass&&mailTo?{user:mailUser,pass:mailPass,to:mailTo}:null;

  // Cotizaciones con foto: carpeta de Drive y, normalmente, autorización del propietario (ver scripts/drive-authorize.mjs).
  const folderId=text(source,'DRIVE_FOLDER_ID','');
  if(folderId&&!/^[A-Za-z0-9_-]{10,120}$/.test(folderId))throw Error('DRIVE_FOLDER_ID no es un identificador de carpeta válido.');
  const oauthId=text(source,'GOOGLE_OAUTH_CLIENT_ID',''),oauthSecret=text(source,'GOOGLE_OAUTH_CLIENT_SECRET',''),oauthRefresh=text(source,'GOOGLE_OAUTH_REFRESH_TOKEN','');
  const oauthGiven=[oauthId,oauthSecret,oauthRefresh].filter(Boolean).length;
  if(oauthGiven&&oauthGiven<3)throw Error('Para Drive hacen falta las tres: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET y GOOGLE_OAUTH_REFRESH_TOKEN.');
  const drive=folderId?{folderId,oauth:oauthGiven?{clientId:oauthId,clientSecret:oauthSecret,refreshToken:oauthRefresh}:null}:null;
  const quotesDailyLimit=Number(text(source,'QUOTES_DAILY_LIMIT','40'));
  if(!Number.isInteger(quotesDailyLimit)||quotesDailyLimit<1||quotesDailyLimit>500)throw Error('QUOTES_DAILY_LIMIT debe ser un entero entre 1 y 500.');

  // Cuentas de clientes: apagadas salvo que se pidan. Si falta algo, el servidor no arranca y Cloud Run conserva la versión anterior.
  const enabled=name=>{
    const wanted=text(source,name,'no').toLowerCase();
    if(!['si','sí','no'].includes(wanted))throw Error(name+' admite «si» o «no».');
    return wanted!=='no';
  };
  // Las cuentas y el taller guardan sus sesiones en la misma base y usan el mismo correo.
  const projectFor=name=>{
    if(!fixture&&!(appSecret&&clip))throw Error('Con '+name+' también hace falta el pago en línea: APP_SECRET y CLIP_API_KEY.');
    if(!fixture&&!mail)throw Error('Con '+name+' también hace falta el correo: SMTP_USER, SMTP_PASS y NOTIFY_EMAIL.');
    const projectId=fixture?'demo':String(credentials.project_id||'');
    if(!/^[a-z][a-z0-9-]{3,}$/.test(projectId))throw Error('La llave de Google no indica su proyecto (project_id), necesario para '+name+'.');
    return projectId;
  };
  let accounts=null,taller=null;
  if(enabled('ACCOUNTS_ENABLED')){
    const googleClientId=text(source,'GOOGLE_SIGNIN_CLIENT_ID','');
    if(googleClientId&&!(fixture&&googleClientId==='demo')&&!/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(googleClientId))throw Error('GOOGLE_SIGNIN_CLIENT_ID no es un ID de cliente web de Google.');
    accounts={projectId:projectFor('ACCOUNTS_ENABLED'),googleClientId};
  }
  // Taller: pedidos anotados por el propietario. Solo entra el correo de NOTIFY_EMAIL.
  if(enabled('TALLER_ENABLED')){
    const projectId=projectFor('TALLER_ENABLED'),owner=(mailTo||(fixture?'propietario@example.com':'')).toLowerCase();
    if(!EMAIL.test(owner))throw Error('Con TALLER_ENABLED, NOTIFY_EMAIL debe ser una sola dirección de correo.');
    taller={projectId,owner};
  }

  return {
    accounts,taller,
    // Dirección del sitio para los enlaces de los correos: el primer origen permitido.
    siteUrl:allowedOrigins[0]||'',
    port,ivaRate,allowedOrigins,sheetId,credentials,fixture,
    drive,quotesDailyLimit,quotes:fixture||Boolean(drive),
    appSecret,clip,publicApiUrl,tasksSecret,mail,checkout:Boolean(appSecret)&&(fixture||Boolean(clip)),
    tabs:{catalogo:tab('SHEET_TAB_CATALOGO','Catalogo'),envio:tab('SHEET_TAB_ENVIO','Envio'),pedidos:tab('SHEET_TAB_PEDIDOS','Pedidos'),entregas:tab('SHEET_TAB_ENTREGAS','Entregas'),temporadas:tab('SHEET_TAB_TEMPORADAS','Temporadas'),cotizaciones:tab('SHEET_TAB_COTIZACIONES','Cotizaciones')},
  };
}
