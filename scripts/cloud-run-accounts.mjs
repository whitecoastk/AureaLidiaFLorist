// Decisiones de scripts/cloud-run.mjs sobre las cuentas de clientes y el taller. No llama a nada: así se puede probar sin tocar Google Cloud.
const read=(source,name)=>String(source[name]??'').trim();
// Lo que cloud-run.mjs copia del .env para estas funciones. Un nombre que falte aquí se publicaría apagado sin avisar.
export const SWITCHES=['ACCOUNTS_ENABLED','GOOGLE_SIGNIN_CLIENT_ID','TALLER_ENABLED'];

// Variables con las que se publica el servidor. Si algo falta se detiene aquí, porque un servidor a medias no arrancaría.
function enabled(source,name,{mail,payments}){
  const wanted=read(source,name).toLowerCase()||'no';
  if(!['si','sí','no'].includes(wanted))throw Error(name+' admite «si» o «no».');
  if(wanted==='no')return false;
  if(!mail)throw Error('Con '+name+'=si hace falta el correo de la tienda: SMTP_USER, SMTP_PASS y NOTIFY_EMAIL.');
  if(!payments)throw Error('Con '+name+'=si hace falta el pago en línea: APP_SECRET y CLIP_API_KEY.');
  return true;
}
export const tallerVars=(source,ready)=>enabled(source,'TALLER_ENABLED',ready)?['TALLER_ENABLED=si']:[];
export function accountVars(source,ready){
  if(!enabled(source,'ACCOUNTS_ENABLED',ready))return [];
  const client=read(source,'GOOGLE_SIGNIN_CLIENT_ID');
  if(client&&!/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(client))throw Error('GOOGLE_SIGNIN_CLIENT_ID no es un ID de cliente web de Google (termina en .apps.googleusercontent.com).');
  return ['ACCOUNTS_ENABLED=si',...(client?['GOOGLE_SIGNIN_CLIENT_ID='+client]:[])];
}

// Pasos para preparar la base de datos: crearla si no existe y dejar que la cuenta de servicio de la tienda lea y escriba.
export function accountSteps({databases,email,project,region}){
  if(!new RegExp('^[a-z0-9-]+@'+project+'\\.iam\\.gserviceaccount\\.com$').test(email||''))throw Error('La llave de Google del .env no es de una cuenta de servicio del proyecto '+project+'.');
  const current=databases.find(database=>String(database.name).endsWith('/databases/(default)'));
  if(current&&current.type!=='FIRESTORE_NATIVE')throw Error('El proyecto ya tiene una base en modo Datastore, que no sirve para las cuentas. No se cambió nada.');
  return [
    ...(current?[]:[{label:'Base de datos creada (Firestore)',args:['firestore','databases','create','--location='+region,'--type=firestore-native','--delete-protection','--format=none']}]),
    {label:'Permiso para guardar las cuentas',args:['projects','add-iam-policy-binding',project,'--member=serviceAccount:'+email,'--role=roles/datastore.user','--condition=None','--format=none']},
  ];
}
