import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),script=path.join(root,'server/dev/cuentas-reales.mjs');
const freePort=async()=>{const server=http.createServer().listen(0,'127.0.0.1');await once(server,'listening');const {port}=server.address();server.close();await once(server,'close');return port;};
const run=(args,env={})=>{const child=spawn(process.execPath,[script,...args],{cwd:root,env:{...process.env,...env}});child.text='';for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{child.text+=data;});return child;};
// Datos inventados con la forma de los reales. Ninguna comprobación sale a Google, Gmail ni Clip.
const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
const key=JSON.stringify({type:'service_account',project_id:'proyecto-inventado',client_email:'tienda@proyecto-inventado.iam.gserviceaccount.com',private_key:privateKey});
const VALUES={SHEET_ID:'hoja-inventada-123456',APP_SECRET:'secreto-inventado-de-mas-de-32-caracteres',CLIP_API_KEY:'clip-inventada',CLIP_API_SECRET:'clip-secreta-inventada',SMTP_USER:'tienda@example.com',SMTP_PASS:'clave-inventada',NOTIFY_EMAIL:'tienda@example.com',ALLOWED_ORIGINS:'https://tienda.example.com',PUBLIC_API_URL:'https://api.example.com',GOOGLE_SIGNIN_CLIENT_ID:'algo mal escrito'};

test('con el .env real: solo catálogo y cuentas, sin pedidos ni cobros, sin Google simulado y sin mostrar secretos',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aurea-cuentas-')),file=path.join(dir,'.env');
  fs.writeFileSync(file,Object.entries(VALUES).map(([name,value])=>name+'='+value).join('\n')+"\nGOOGLE_SERVICE_ACCOUNT_JSON='"+key+"'\n");
  const sitePort=await freePort(),port=await freePort(),child=run([file],{SITE_PORT:String(sitePort),PORT:String(port)});
  try{
    await new Promise((resolve,reject)=>{child.stdout.on('data',()=>{if(child.text.includes('Vista local: '))resolve();});child.on('exit',()=>reject(new Error('Se cerró: '+child.text)));});
    const site='http://127.0.0.1:'+sitePort,api='http://127.0.0.1:'+port;
    const page=await fetch(site+'/cuenta.html');assert.equal(page.status,200);
    const config=await (await fetch(site+'/assets/config.js')).text();
    assert.ok(config.includes('"baseUrl":"'+api+'"'));assert.match(config,/"accounts":\{[^}]*"googleClientId":""/);
    const post=(route,body={})=>fetch(api+route,{method:'POST',headers:{'Content-Type':'application/json',Origin:site},body:JSON.stringify(body)});
    // Un correo mal escrito se rechaza antes de tocar la base de datos o el correo: basta para saber que la ruta existe.
    const code=await post('/api/cuenta/codigo',{email:'sin-arroba'});assert.equal(code.status,400);assert.equal(code.headers.get('access-control-allow-origin'),site);
    for(const route of ['/api/pedidos','/api/pedidos/pago','/api/pedidos/estado','/api/pedidos/ver','/api/pedidos/cancelar'])assert.equal((await post(route)).status,503,route);
    for(const route of ['/api/clip/aviso','/api/tareas/vencer','/api/cuenta/google'])assert.equal((await post(route)).status,404,route);
    for(const secret of [VALUES.APP_SECRET,VALUES.CLIP_API_KEY,VALUES.CLIP_API_SECRET,VALUES.SMTP_PASS,'PRIVATE KEY'])assert.ok(!child.text.includes(secret));
  }finally{
    if(child.exitCode===null){child.kill();await once(child,'exit');}
    fs.rmSync(dir,{recursive:true,force:true});fs.rmSync(path.join(root,'artifacts','vista-'+sitePort),{recursive:true,force:true});
  }
});

test('sin la ruta del .env, o si le falta algo, lo dice en una frase',async()=>{
  const missing=run([]);assert.equal((await once(missing,'close'))[0],1);assert.match(missing.text,/Indica la ruta de tu \.env/);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aurea-cuentas-')),file=path.join(dir,'.env');
  try{
    fs.writeFileSync(file,'SHEET_ID=hoja-inventada-123456\n');
    const partial=run([file]);assert.equal((await once(partial,'close'))[0],1);assert.match(partial.text,/Falta la llave de Google/);assert.doesNotMatch(partial.text,/\n\s+at /);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
