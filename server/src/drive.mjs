// Subida de archivos a una carpeta de Google Drive.
// Una cuenta de servicio no tiene espacio propio en un Drive personal, así que lo habitual es subir a nombre
// del propietario con un token de actualización (se obtiene una sola vez con scripts/drive-authorize.mjs).
import crypto from 'node:crypto';

const TOKEN_URI='https://oauth2.googleapis.com/token';
const UPLOAD='https://www.googleapis.com/upload/drive/v3/files';

export function createRefreshAuth({clientId,clientSecret,refreshToken,fetcher=fetch,now=Date.now}){
  let cached=null,pending=null;
  async function request(){
    const response=await fetcher(TOKEN_URI,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',client_id:clientId,client_secret:clientSecret,refresh_token:refreshToken}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Google rechazó la autorización de Drive.');
    const data=await response.json();
    if(typeof data.access_token!=='string'||!Number.isFinite(data.expires_in))throw Error('Google rechazó la autorización de Drive.');
    cached={value:data.access_token,expires:now()+(data.expires_in-60)*1000};
  }
  return {async token(){
    if(cached&&now()<cached.expires)return cached.value;
    pending||=request().finally(()=>{pending=null;});
    await pending;
    return cached.value;
  }};
}

export function createDrive({auth,folderId,fetcher=fetch}){
  async function upload({name,buffer,mimeType}){
    const boundary='aurea-'+crypto.randomBytes(12).toString('hex');
    const body=Buffer.concat([
      Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify({name,parents:[folderId]})+'\r\n--'+boundary+'\r\nContent-Type: '+mimeType+'\r\n\r\n','utf8'),
      buffer,Buffer.from('\r\n--'+boundary+'--\r\n','utf8'),
    ]);
    const response=await fetcher(UPLOAD+'?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink',{method:'POST',headers:{Authorization:'Bearer '+await auth.token(),'Content-Type':'multipart/related; boundary='+boundary},body,signal:AbortSignal.timeout(30000)});
    // El cuerpo del error puede traer detalles de la cuenta: no se propaga.
    if(!response.ok)throw Object.assign(Error('Google Drive respondió '+response.status),{status:response.status});
    const data=await response.json();
    if(typeof data.id!=='string'||typeof data.webViewLink!=='string'||!/^https:\/\/(?:drive|docs)\.google\.com\//.test(data.webViewLink))throw Error('Google Drive devolvió un enlace inesperado.');
    return {id:data.id,link:data.webViewLink};
  }
  return {upload};
}
