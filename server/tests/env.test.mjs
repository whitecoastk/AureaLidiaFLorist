import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadEnv} from '../src/env.mjs';

// Llave sintética: no es una credencial real.
const key=JSON.stringify({type:'service_account',client_email:'a@b.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----\n',token_uri:'https://oauth2.googleapis.com/token'});
const base={SHEET_ID:'1AYMtAh_G8P3jXRv8aSu3-QT6foWwG8HfGVHRjaa15PU'};
test('credenciales desde JSON en variable',()=>{
  const env=loadEnv({...base,GOOGLE_SERVICE_ACCOUNT_JSON:key});
  assert.equal(env.credentials.client_email,'a@b.iam.gserviceaccount.com');assert.equal(env.fixture,false);
});
test('credenciales desde ruta de archivo',()=>{
  const env=loadEnv({...base,GOOGLE_SERVICE_ACCOUNT_PATH:'C:/fuera/llave.json'},{readFile:p=>{assert.equal(p,'C:/fuera/llave.json');return key;}});
  assert.equal(env.credentials.type,'service_account');
});
test('modo fixture no exige credenciales',()=>{
  const env=loadEnv({CATALOG_SOURCE:'fixture'});assert.equal(env.credentials,null);assert.equal(env.fixture,true);
});
test('sin credenciales ni fixture falla nombrando variables, sin valores',()=>{
  assert.throws(()=>loadEnv(base),e=>/GOOGLE_SERVICE_ACCOUNT_JSON/.test(e.message)&&/GOOGLE_SERVICE_ACCOUNT_PATH/.test(e.message));
  assert.throws(()=>loadEnv({...base,GOOGLE_SERVICE_ACCOUNT_JSON:'{"private_key":"ULTRASECRETO"'}),e=>!/ULTRASECRETO/.test(e.message));
  assert.throws(()=>loadEnv({...base,GOOGLE_SERVICE_ACCOUNT_JSON:'{"type":"otra"}'}),/cuenta de servicio/);
});
test('valores por defecto',()=>{
  const env=loadEnv({CATALOG_SOURCE:'fixture'});
  assert.equal(env.port,8787);assert.equal(env.ivaRate,0,'el precio de la hoja ya incluye IVA');
  assert.deepEqual(env.tabs,{catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',entregas:'Entregas',temporadas:'Temporadas',cotizaciones:'Cotizaciones'});
  assert.deepEqual(env.allowedOrigins,['http://127.0.0.1:4173','http://localhost:4173']);
});
test('valores configurados y validación',()=>{
  const env=loadEnv({CATALOG_SOURCE:'fixture',PORT:'8080',IVA_RATE:'0.08',SHEET_TAB_CATALOGO:'Hoja 1',ALLOWED_ORIGINS:'https://aurealidiaflorist.com, https://www.aurealidiaflorist.com'});
  assert.equal(env.port,8080);assert.equal(env.ivaRate,0.08);assert.equal(env.tabs.catalogo,'Hoja 1');
  assert.deepEqual(env.allowedOrigins,['https://aurealidiaflorist.com','https://www.aurealidiaflorist.com']);
  assert.throws(()=>loadEnv({CATALOG_SOURCE:'fixture',IVA_RATE:'2'}),/IVA_RATE/);
  assert.throws(()=>loadEnv({CATALOG_SOURCE:'fixture',IVA_RATE:'abc'}),/IVA_RATE/);
  assert.throws(()=>loadEnv({GOOGLE_SERVICE_ACCOUNT_JSON:key,SHEET_ID:'abc/../x'}),/SHEET_ID/);
  assert.throws(()=>loadEnv({GOOGLE_SERVICE_ACCOUNT_JSON:key}),/SHEET_ID/);
  assert.throws(()=>loadEnv({CATALOG_SOURCE:'fixture',ALLOWED_ORIGINS:'https://x.example/ruta'}),/ALLOWED_ORIGINS/);
  assert.throws(()=>loadEnv({CATALOG_SOURCE:'fixture',PORT:'99999'}),/PORT/);
});
