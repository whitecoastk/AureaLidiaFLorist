import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {createApp,createLimiter,HttpError} from '../src/http.mjs';
import {createRefreshAuth,createDrive} from '../src/drive.mjs';
import {createQuotes,parseQuote} from '../src/quotes.mjs';
import {cotizacionesRoutes} from '../src/routes/cotizaciones.mjs';
import {compressImage,TARGET_BYTES} from '../src/image.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';
import {COTIZACIONES_HEADERS} from '../src/defaults.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const tabs={catalogo:'Catalogo',envio:'Envio',pedidos:'Pedidos',cotizaciones:'Cotizaciones'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const photo=()=>sharp({create:{width:1200,height:900,channels:3,noise:{type:'gaussian',mean:128,sigma:50}}}).jpeg({quality:92}).toBuffer();
const START=Date.UTC(2026,10,16,18,0,0);

function setup({dailyLimit=40,mailFails=false,driveFails=false}={}){
  const state={now:START,mails:[],files:[]};
  const sheets=createFixtureSheets({root,tabs});
  const drive={upload:async file=>{if(driveFails)throw Error('Drive respondió 403');state.files.push(file);return {id:'file-'+state.files.length,link:'https://drive.google.com/file/d/file-'+state.files.length+'/view'};}};
  const mailer={send:async mail=>{if(mailFails)throw Error('SMTP caído');state.mails.push(mail);}};
  const quotes=createQuotes({sheets,tab:'Cotizaciones',drive,mailer,compress:buffer=>compressImage(buffer,{sharp}),sheetLink:async row=>'https://hoja.example/#fila='+row,now:()=>state.now,dailyLimit,log:()=>{}});
  const app=createApp({allowedOrigins:['https://aurealidiaflorist.com'],routes:cotizacionesRoutes({quotes,now:()=>state.now})});
  const send=async(fields,{ip='1.1.1.1',file,type='image/jpeg',filename='foto.jpg'}={})=>{
    const form=new FormData();for(const [key,value] of Object.entries(fields))form.set(key,value);
    if(file)form.set('image',new Blob([file],{type}),filename);
    const response=await app(new Request('http://api.test/api/cotizaciones',{method:'POST',headers:{Origin:'https://aurealidiaflorist.com'},body:form}),{ip});
    return {status:response.status,data:await response.json().catch(()=>null)};
  };
  return {state,sheets,quotes,send};
}
const fields=(extra={})=>({name:'Ana López',contact:'55 1234 5678',message:'Quiero algo parecido para un aniversario.',website:'',...extra});

test('parseQuote valida nombre, contacto (teléfono o correo) y mensaje',()=>{
  assert.deepEqual(parseQuote(fields()),{name:'Ana López',contact:'+525512345678',message:'Quiero algo parecido para un aniversario.'});
  assert.equal(parseQuote(fields({contact:' Ana@Example.com '})).contact,'ana@example.com');
  assert.equal(parseQuote(fields({message:''})).message,'');
  for(const [change,field] of [[{name:'A'},'name'],[{name:'x'.repeat(101)},'name'],[{contact:'12345'},'contact'],[{contact:'ana@'},'contact'],[{contact:''},'contact'],[{message:'x'.repeat(1001)},'message'],[{message:'hola\u0000'},'message']])
    assert.throws(()=>parseQuote(fields(change)),error=>error instanceof HttpError&&error.status===400&&error.code===field,field);
});
test('una cotización comprime la foto, la sube, escribe la fila y avisa con el enlace a la fila',async()=>{
  const {state,sheets,send}=setup();
  const original=await photo();assert.ok(original.length>TARGET_BYTES);
  const result=await send(fields(),{file:original});
  assert.equal(result.status,201);assert.match(result.data.folio,/^CT-261116-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(state.files.length,1);assert.ok(state.files[0].buffer.length<=TARGET_BYTES);assert.equal(state.files[0].mimeType,'image/jpeg');assert.equal(state.files[0].name,result.data.folio+'.jpg');
  const rows=await sheets.readRows('Cotizaciones');
  assert.deepEqual(rows[0],COTIZACIONES_HEADERS);
  assert.deepEqual(rows[1],[result.data.folio,'2026-11-16 12:00:00','Ana López','+525512345678','Quiero algo parecido para un aniversario.','https://drive.google.com/file/d/file-1/view','nueva']);
  assert.equal(state.mails.length,1);assert.match(state.mails[0].subject,new RegExp(result.data.folio));assert.match(state.mails[0].text,/https:\/\/hoja\.example\/#fila=2/);assert.match(state.mails[0].text,/Ana López/);
});
test('se rechaza lo que no es una foto válida, por contenido y no por nombre',async()=>{
  const {state,send}=setup();
  const bad=async(options,status=400)=>{const result=await send(fields(),options);assert.equal(result.status,status,JSON.stringify(result.data));assert.equal(result.data.code,'image');};
  await bad({});
  await bad({file:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),type:'image/jpeg',filename:'foto.jpg'});
  await bad({file:Buffer.from('MZ ejecutable disfrazado'),type:'image/png',filename:'foto.png'});
  await bad({file:Buffer.alloc(0),type:'image/jpeg'});
  assert.equal(state.files.length,0);
  // Un PNG real enviado con nombre y tipo equivocados sí se acepta: manda el contenido.
  const png=await sharp({create:{width:200,height:200,channels:3,background:'#aa3355'}}).png().toBuffer();
  assert.equal((await send(fields(),{file:png,type:'application/octet-stream',filename:'x.bin'})).status,201);
});
test('archivo demasiado grande 413 y cuerpo que no es formulario 415',async()=>{
  const {send,state}=setup();
  assert.equal((await send(fields(),{file:Buffer.alloc(9*1024*1024,1)})).status,413);
  assert.equal(state.files.length,0);
  const app=createApp({allowedOrigins:[],routes:cotizacionesRoutes({quotes:{submit:async()=>({folio:'x'})}})});
  const json=await app(new Request('http://api.test/api/cotizaciones',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}),{ip:'1'});
  assert.equal(json.status,415);
});
test('campo trampa: un bot recibe una respuesta normal y nada se guarda',async()=>{
  const {send,state,sheets}=setup();
  const result=await send(fields({website:'http://spam.example'}),{file:await photo()});
  assert.equal(result.status,201);assert.match(result.data.folio,/^CT-/);
  assert.equal(state.files.length,0);assert.equal(state.mails.length,0);assert.equal((await sheets.readRows('Cotizaciones')).length,1);
});
test('límites: tres por visitante por hora y tope diario global',async()=>{
  const {send,state}=setup({dailyLimit:5});
  const file=await sharp({create:{width:200,height:200,channels:3,background:'#336699'}}).jpeg().toBuffer();
  for(let i=0;i<3;i++)assert.equal((await send(fields(),{file,ip:'9.9.9.9'})).status,201);
  assert.equal((await send(fields(),{file,ip:'9.9.9.9'})).status,429);
  assert.equal((await send(fields(),{file,ip:'8.8.8.8'})).status,201);assert.equal((await send(fields(),{file,ip:'7.7.7.7'})).status,201);
  const capped=await send(fields(),{file,ip:'6.6.6.6'});
  assert.equal(capped.status,429);assert.match(capped.data.error,/WhatsApp/);
  // Al día siguiente (hora de Ciudad de México) el tope se reinicia.
  state.now=START+24*3600000;assert.equal((await send(fields(),{file,ip:'6.6.6.6'})).status,201);
});
test('si Drive falla no se escribe la fila; si el correo falla la cotización queda registrada',async()=>{
  const broken=setup({driveFails:true});
  const failed=await broken.send(fields(),{file:await photo()});
  assert.equal(failed.status,503);assert.equal((await broken.sheets.readRows('Cotizaciones')).length,1);
  const quiet=setup({mailFails:true});
  assert.equal((await quiet.send(fields(),{file:await photo()})).status,201);
  const row=(await quiet.sheets.readRows('Cotizaciones'))[1];assert.equal(row[6],'nueva (sin correo de aviso)');
});
test('una fórmula en el mensaje se guarda como texto',async()=>{
  const {send,sheets}=setup();
  await send(fields({message:'=IMPORTXML("http://malo.example","//a")'}),{file:await photo()});
  assert.equal((await sheets.readRows('Cotizaciones'))[1][4],'=IMPORTXML("http://malo.example","//a")');
});
test('Drive: autorización con token de actualización y subida multipart a la carpeta',async()=>{
  const calls=[];let now=0;
  const auth=createRefreshAuth({clientId:'cid',clientSecret:'csec',refreshToken:'rtok',now:()=>now,fetcher:async(url,options)=>{calls.push({url:String(url),options});return reply(200,{access_token:'acc-'+calls.length,expires_in:3600});}});
  assert.equal(await auth.token(),'acc-1');assert.equal(await auth.token(),'acc-1');
  const params=new URLSearchParams(String(calls[0].options.body));
  assert.equal(calls[0].url,'https://oauth2.googleapis.com/token');assert.equal(params.get('grant_type'),'refresh_token');assert.equal(params.get('refresh_token'),'rtok');assert.equal(params.get('client_id'),'cid');
  now=3600000;assert.equal(await auth.token(),'acc-2');
  const denied=createRefreshAuth({clientId:'c',clientSecret:'s',refreshToken:'r',fetcher:async()=>reply(400,{error:'invalid_grant',error_description:'DETALLE'})});
  await assert.rejects(denied.token(),error=>error.message==='Google rechazó la autorización de Drive.');

  const uploads=[];
  const drive=createDrive({auth:{token:async()=>'tok'},folderId:'CARPETA123',fetcher:async(url,options)=>{uploads.push({url:String(url),options});return reply(200,{id:'abc',webViewLink:'https://drive.google.com/file/d/abc/view'});}});
  const result=await drive.upload({name:'CT-261116-ABCD.jpg',buffer:Buffer.from([0xff,0xd8,0xff,1,2,3]),mimeType:'image/jpeg'});
  assert.deepEqual(result,{id:'abc',link:'https://drive.google.com/file/d/abc/view'});
  const url=new URL(uploads[0].url);
  assert.equal(url.origin+url.pathname,'https://www.googleapis.com/upload/drive/v3/files');assert.equal(url.searchParams.get('uploadType'),'multipart');assert.equal(url.searchParams.get('supportsAllDrives'),'true');
  assert.equal(uploads[0].options.headers.Authorization,'Bearer tok');assert.match(uploads[0].options.headers['Content-Type'],/^multipart\/related; boundary=/);
  const body=Buffer.from(uploads[0].options.body).toString('latin1');
  assert.match(body,/"name":"CT-261116-ABCD\.jpg"/);assert.match(body,/"parents":\["CARPETA123"\]/);assert.match(body,/Content-Type: image\/jpeg/);
  const failing=createDrive({auth:{token:async()=>'tok'},folderId:'C',fetcher:async()=>reply(403,{error:{message:'storageQuotaExceeded DETALLE'}})});
  await assert.rejects(failing.upload({name:'a.jpg',buffer:Buffer.from('x'),mimeType:'image/jpeg'}),error=>error.message==='Google Drive respondió 403'&&error.status===403);
  await assert.rejects(createDrive({auth:{token:async()=>'tok'},folderId:'C',fetcher:async()=>reply(200,{id:'abc',webViewLink:'javascript:alert(1)'})}).upload({name:'a.jpg',buffer:Buffer.from('x'),mimeType:'image/jpeg'}),/Drive/);
});
