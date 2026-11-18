// Token de acceso de Google para una cuenta de servicio (flujo JWT), sin dependencias.
import crypto from 'node:crypto';

const TOKEN_URI='https://oauth2.googleapis.com/token';
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');

export function createGoogleAuth({credentials,scopes,fetcher=fetch,now=Date.now}){
  // Una llave alterada no debe poder enviar la firma a otro servidor.
  const tokenUri=credentials.token_uri||TOKEN_URI;
  if(tokenUri!==TOKEN_URI)throw Error('La llave de Google tiene un token_uri inesperado.');
  let cached=null,pending=null;

  async function request(){
    const issued=Math.floor(now()/1000);
    const unsigned=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:credentials.client_email,scope:scopes.join(' '),aud:tokenUri,iat:issued,exp:issued+3600});
    const signature=crypto.createSign('RSA-SHA256').update(unsigned).sign(credentials.private_key,'base64url');
    const response=await fetcher(tokenUri,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:unsigned+'.'+signature}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Google rechazó la autenticación.');
    const data=await response.json();
    if(typeof data.access_token!=='string'||!Number.isFinite(data.expires_in))throw Error('Google rechazó la autenticación.');
    cached={value:data.access_token,expires:now()+(data.expires_in-60)*1000};
  }

  return {async token(){
    if(cached&&now()<cached.expires)return cached.value;
    pending||=request().finally(()=>{pending=null;});
    await pending;
    return cached.value;
  }};
}
