// Lo que scripts/cloud-run.mjs hace con las cuentas de clientes, sin llamar a gcloud.
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {SWITCHES,accountVars,tallerVars,accountSteps} from '../../scripts/cloud-run-accounts.mjs';

const CLIENT='123456789012-abc123def456.apps.googleusercontent.com',ready={mail:true,payments:true};
const MEMBER='tienda@faurea-lidia.iam.gserviceaccount.com',DEFAULT={name:'projects/faurea-lidia/databases/(default)',type:'FIRESTORE_NATIVE'};
const steps=databases=>accountSteps({databases,email:MEMBER,project:'faurea-lidia',region:'us-central1'});

test('sin pedirlo, el servidor se publica con las cuentas apagadas',()=>{
  for(const source of [{},{ACCOUNTS_ENABLED:''},{ACCOUNTS_ENABLED:'no',GOOGLE_SIGNIN_CLIENT_ID:CLIENT}])assert.deepEqual(accountVars(source,ready),[]);
});
test('encendidas, con y sin botón de Google',()=>{
  assert.deepEqual(accountVars({ACCOUNTS_ENABLED:'si'},ready),['ACCOUNTS_ENABLED=si']);
  assert.deepEqual(accountVars({ACCOUNTS_ENABLED:' Sí ',GOOGLE_SIGNIN_CLIENT_ID:CLIENT},ready),['ACCOUNTS_ENABLED=si','GOOGLE_SIGNIN_CLIENT_ID='+CLIENT]);
});
test('una configuración a medias se detiene antes de publicar, no después',()=>{
  assert.throws(()=>accountVars({ACCOUNTS_ENABLED:'true'},ready),/«si» o «no»/);
  assert.throws(()=>accountVars({ACCOUNTS_ENABLED:'si'},{mail:false,payments:true}),/correo/);
  assert.throws(()=>accountVars({ACCOUNTS_ENABLED:'si'},{mail:true,payments:false}),/pago/);
  for(const id of ['demo','x;rm','GOCSPX-secreto',CLIENT+' & calc'])assert.throws(()=>accountVars({ACCOUNTS_ENABLED:'si',GOOGLE_SIGNIN_CLIENT_ID:id},ready),error=>/ID de cliente web/.test(error.message)&&!error.message.includes(id));
});
test('el taller se publica solo si se pide, y a medias se detiene antes',()=>{
  for(const source of [{},{TALLER_ENABLED:'no'},{ACCOUNTS_ENABLED:'si'}])assert.deepEqual(tallerVars(source,ready),[]);
  assert.deepEqual(tallerVars({TALLER_ENABLED:' Sí '},ready),['TALLER_ENABLED=si']);
  assert.throws(()=>tallerVars({TALLER_ENABLED:'on'},ready),/TALLER_ENABLED admite/);assert.throws(()=>tallerVars({TALLER_ENABLED:'si'},{mail:false,payments:true}),/correo/);
  assert.match(fs.readFileSync(new URL('../../scripts/cloud-run.mjs',import.meta.url),'utf8'),/env\.push\(\.\.\.accounts, \.\.\.taller\)/);
});
test('la base se crea una sola vez, protegida contra borrado, y solo se da el permiso de datos',()=>{
  const first=steps([]);assert.equal(first.length,2);
  assert.deepEqual(first[0].args,['firestore','databases','create','--location=us-central1','--type=firestore-native','--delete-protection','--format=none']);
  assert.deepEqual(first[1].args,['projects','add-iam-policy-binding','faurea-lidia','--member=serviceAccount:'+MEMBER,'--role=roles/datastore.user','--condition=None','--format=none']);
  assert.deepEqual(steps([DEFAULT]).map(step=>step.args[0]),['projects']);
  assert.equal(steps([{name:'projects/faurea-lidia/databases/otra',type:'FIRESTORE_NATIVE'}]).length,2);
});
test('no sigue con una base incompatible ni con una cuenta ajena al proyecto',()=>{
  assert.throws(()=>steps([{...DEFAULT,type:'DATASTORE_MODE'}]),/Datastore/);
  for(const email of ['tienda@otro.iam.gserviceaccount.com','x & calc','',undefined])assert.throws(()=>accountSteps({databases:[],email,project:'faurea-lidia',region:'us-central1'}),/cuenta de servicio/);
});
test('al publicar, el servidor no suma IVA al precio de la hoja',()=>{
  const source=fs.readFileSync(new URL('../../scripts/cloud-run.mjs',import.meta.url),'utf8');
  assert.match(source,/'IVA_RATE=0'/);assert.doesNotMatch(source,/IVA_RATE=0\.\d/);
});

// Pasó al publicar el taller: el .env decía «si», pero cloud-run.mjs no copiaba ese nombre y el servidor salió apagado.
test('cloud-run.mjs copia del .env cada ajuste que estas funciones consultan',()=>{
  const asked=new Set(),source=new Proxy({ACCOUNTS_ENABLED:'si',TALLER_ENABLED:'si'},{get:(target,name)=>{asked.add(name);return target[name];}});
  accountVars(source,ready);tallerVars(source,ready);
  assert.deepEqual([...asked].sort(),[...SWITCHES].sort());
  const script=fs.readFileSync(new URL('../../scripts/cloud-run.mjs',import.meta.url),'utf8');
  assert.match(script,/SWITCHES\.map\(name => \[name, read\(name\)\]\)/);
});
