// Verifica el token que entrega el botón «Continuar con Google», sin dependencias.
// Reglas: https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
import crypto from 'node:crypto';
import {HttpError} from './http.mjs';
import {EMAIL} from './order-input.mjs';

const CERTS='https://www.googleapis.com/oauth2/v3/certs',ISSUERS=['https://accounts.google.com','accounts.google.com'],SKEW=60;
const refuse=(code='google')=>{throw new HttpError(401,code==='google'?'No pudimos comprobar tu cuenta de Google.':'Google no garantiza ese correo.',code);};
const decode=part=>JSON.parse(Buffer.from(part,'base64url').toString('utf8'));

export function createGoogleSignin({clientId,fetcher=fetch,now=Date.now}){
  let keys=new Map(),expires=-Infinity,asked=-Infinity;
  async function load(){
    asked=now();
    const response=await fetcher(CERTS,{signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Google respondió '+response.status);
    const data=await response.json(),age=Number(String(response.headers.get('cache-control')||'').match(/max-age=(\d+)/)?.[1])||300;
    keys=new Map(data.keys.filter(key=>key.kty==='RSA'&&key.kid).map(key=>[key.kid,crypto.createPublicKey({key,format:'jwk'})]));
    expires=now()+Math.min(age,86400)*1000;
  }
  async function keyFor(kid){
    // Una llave desconocida obliga a consultar de nuevo, como mucho una vez por minuto.
    if(now()>=expires||(!keys.has(kid)&&now()-asked>60000)){
      try{await load();}catch{if(!keys.has(kid))throw new HttpError(503,'No pudimos consultar a Google.');}
    }
    return keys.get(kid);
  }
  return {async verify(token){
    if(typeof token!=='string'||token.length>8000)refuse();
    const parts=token.split('.');
    let header,claims;
    try{if(parts.length!==3)throw 0;header=decode(parts[0]);claims=decode(parts[1]);}catch{refuse();}
    if(header?.alg!=='RS256'||typeof header.kid!=='string'||!claims||typeof claims!=='object')refuse();
    const key=await keyFor(header.kid);
    if(!key||!crypto.verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),key,Buffer.from(parts[2],'base64url')))refuse();
    const time=now()/1000;
    if(!ISSUERS.includes(claims.iss)||claims.aud!==clientId||!(claims.exp>time-SKEW)||!(claims.iat<time+SKEW))refuse();
    // Google solo responde por el correo si es de Gmail o de un dominio administrado en Google (hd). Los demás entran con código.
    const email=typeof claims.email==='string'?claims.email.toLowerCase():'';
    if(claims.email_verified!==true||!EMAIL.test(email)||!(email.endsWith('@gmail.com')||(typeof claims.hd==='string'&&claims.hd)))refuse('google_email');
    return {email};
  }};
}
