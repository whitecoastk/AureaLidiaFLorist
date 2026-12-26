import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createGoogleSignin} from '../src/google-signin.mjs';

const clientId='123-abc.apps.googleusercontent.com',NOW=Date.UTC(2026,11,25,18);
const pair=()=>crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const good=pair(),other=pair();
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const claims=(extra={})=>({iss:'https://accounts.google.com',aud:clientId,sub:'1',email:'Ana@Gmail.com',email_verified:true,name:'Ana',iat:NOW/1000-5,exp:NOW/1000+3600,...extra});
function token(payload,{key=good.privateKey,header={}}={}){
  const unsigned=encode({alg:'RS256',kid:'k1',typ:'JWT',...header})+'.'+encode(payload);
  return unsigned+'.'+crypto.createSign('RSA-SHA256').update(unsigned).sign(key,'base64url');
}
function setup(){
  const state={calls:0,down:false,now:NOW,keys:[{...good.publicKey.export({format:'jwk'}),kid:'k1',alg:'RS256',use:'sig'}]};
  const google=createGoogleSignin({clientId,now:()=>state.now,fetcher:async url=>{
    state.calls++;assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');
    if(state.down)throw Error('sin red');
    return {ok:true,headers:new Headers({'cache-control':'public, max-age=3600'}),json:async()=>({keys:state.keys})};
  }});
  return {state,google};
}
const refused=error=>error.status===401&&error.code==='google';

test('acepta un token firmado por Google para esta página y devuelve el correo en minúsculas',async()=>{
  const {google,state}=setup();
  assert.deepEqual(await google.verify(token(claims())),{email:'ana@gmail.com'});
  assert.deepEqual(await google.verify(token(claims({iss:'accounts.google.com',email:'ana@empresa.mx',hd:'empresa.mx'}))),{email:'ana@empresa.mx'});
  assert.equal(state.calls,1,'las llaves de Google se reutilizan');
});
test('rechaza firma ajena, otro destinatario, otro emisor, vencido o sin firma',async()=>{
  const {google}=setup();
  const bad=[token(claims(),{key:other.privateKey}),token(claims({aud:'otra.apps.googleusercontent.com'})),token(claims({iss:'https://malo.example'})),token(claims({exp:NOW/1000-120})),token(claims({iat:NOW/1000+600})),
    encode({alg:'none',kid:'k1'})+'.'+encode(claims())+'.',token(claims(),{header:{alg:'HS256'}}),token(claims()).slice(0,-4)+'AAAA','a.b.c','',null,{},'x'.repeat(9000)];
  for(const value of bad)await assert.rejects(()=>google.verify(value),refused,String(value).slice(0,40));
});
test('rechaza correos que Google no garantiza: sin verificar o de un dominio ajeno a Google',async()=>{
  const {google}=setup();
  for(const extra of [{email_verified:false},{email_verified:'true'},{email:'ana@hotmail.com'},{email:'no-es-correo',hd:'x.mx'},{email:'ana@gmail.com.malo.mx'}])await assert.rejects(()=>google.verify(token(claims(extra))),error=>error.status===401&&['google','google_email'].includes(error.code),JSON.stringify(extra));
});
test('si Google cambia sus llaves se consultan de nuevo, sin repetir la consulta por cada token falso',async()=>{
  const {google,state}=setup();
  await google.verify(token(claims()));
  state.keys=[{...other.publicKey.export({format:'jwk'}),kid:'k2',alg:'RS256'}];state.now+=120000;
  await google.verify(token(claims(),{key:other.privateKey,header:{kid:'k2'}}));assert.equal(state.calls,2);
  for(let i=0;i<5;i++)await assert.rejects(()=>google.verify(token(claims(),{header:{kid:'inventada'}})),refused);
  assert.equal(state.calls,2);
});
test('si no se pueden consultar las llaves se dice que no está disponible',async()=>{
  const {google,state}=setup();state.down=true;
  await assert.rejects(()=>google.verify(token(claims())),error=>error.status===503);
});
