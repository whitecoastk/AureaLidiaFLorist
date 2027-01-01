import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createGoogleAuth} from '../src/google-auth.mjs';
import {createSheets} from '../src/sheets.mjs';

// Par de llaves generado para la prueba; no es una credencial real.
const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const credentials={type:'service_account',client_email:'robot@proyecto.iam.gserviceaccount.com',private_key:privateKey.export({type:'pkcs8',format:'pem'}),token_uri:'https://oauth2.googleapis.com/token'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});

test('token firma un JWT RS256 verificable con los alcances unidos por espacio',async()=>{
  const calls=[];
  const auth=createGoogleAuth({credentials,scopes:['https://www.googleapis.com/auth/spreadsheets','https://www.googleapis.com/auth/drive.file'],now:()=>1700000000000,
    fetcher:async(url,options)=>{calls.push({url,options});return reply(200,{access_token:'tok-1',expires_in:3600});}});
  assert.equal(await auth.token(),'tok-1');
  assert.equal(calls[0].url,'https://oauth2.googleapis.com/token');
  const params=new URLSearchParams(String(calls[0].options.body));
  assert.equal(params.get('grant_type'),'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const [header,payload,signature]=params.get('assertion').split('.');
  assert.equal(crypto.createVerify('RSA-SHA256').update(header+'.'+payload).verify(publicKey,signature,'base64url'),true);
  const claims=JSON.parse(Buffer.from(payload,'base64url'));
  assert.equal(claims.iss,credentials.client_email);assert.equal(claims.aud,credentials.token_uri);
  assert.equal(claims.scope,'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file');
  assert.equal(claims.iat,1700000000);assert.equal(claims.exp,1700003600);
});
test('token se reutiliza hasta 60 s antes de vencer y las llamadas simultáneas comparten petición',async()=>{
  let now=0,count=0;
  const auth=createGoogleAuth({credentials,scopes:['s'],now:()=>now,fetcher:async()=>reply(200,{access_token:'tok-'+(++count),expires_in:3600})});
  assert.deepEqual(await Promise.all([auth.token(),auth.token(),auth.token()]),['tok-1','tok-1','tok-1']);
  now=3539000;assert.equal(await auth.token(),'tok-1');
  now=3541000;assert.equal(await auth.token(),'tok-2');assert.equal(count,2);
});
test('rechazo de Google no filtra el cuerpo y una llave con otro destino no se usa',async()=>{
  const auth=createGoogleAuth({credentials,scopes:['s'],fetcher:async()=>reply(400,{error:'invalid_grant',error_description:'DETALLE PRIVADO'})});
  await assert.rejects(auth.token(),e=>e.message==='Google rechazó la autenticación.');
  assert.throws(()=>createGoogleAuth({credentials:{...credentials,token_uri:'https://malo.example/token'},scopes:['s']}),/token_uri/);
});

const fakeAuth={token:async()=>'tok'};
const sheetsWith=handler=>{const calls=[];return {calls,sheets:createSheets({auth:fakeAuth,spreadsheetId:'HOJA123456',fetcher:async(url,options={})=>{calls.push({url:String(url),options});return handler(String(url),options);}})};};

test('readTable devuelve encabezados y filas con la forma que consume convert',async()=>{
  const {sheets,calls}=sheetsWith(()=>reply(200,{values:[['id','name','price'],[1,'Ramo',599],[],[2,'Otro']]}));
  const table=await sheets.readTable('Catalogo');
  assert.deepEqual(table.cols,[{label:'id'},{label:'name'},{label:'price'}]);
  assert.equal(table.rows.length,2);assert.equal(table.rows[0].c[0].v,1);assert.equal(table.rows[0].c[2].v,599);assert.equal(table.rows[1].c[2],null);
  const url=new URL(calls[0].url);
  assert.equal(url.searchParams.get('valueRenderOption'),'UNFORMATTED_VALUE');
  assert.equal(calls[0].options.headers.Authorization,'Bearer tok');
});
test('pestaña con espacio o apóstrofo queda bien codificada en el rango',async()=>{
  const {sheets,calls}=sheetsWith(()=>reply(200,{values:[]}));
  assert.deepEqual(await sheets.readRows('Hoja 1'),[]);
  assert.match(calls[0].url,/\/values\/'Hoja%201'\?/);
  await sheets.readRows("Día d'hoy");
  assert.equal(decodeURIComponent(new URL(calls[1].url).pathname.split('/values/')[1]),"'Día d''hoy'");
});
test('append escribe texto literal y devuelve el número de fila',async()=>{
  const {sheets,calls}=sheetsWith(()=>reply(200,{updates:{updatedRange:"Pedidos!A7:B7"}}));
  assert.equal(await sheets.append('Pedidos',['=1+1','x']),7);
  const url=new URL(calls[0].url);
  assert.equal(url.searchParams.get('valueInputOption'),'RAW');assert.equal(url.searchParams.get('insertDataOption'),'INSERT_ROWS');
  assert.equal(calls[0].options.method,'POST');assert.deepEqual(JSON.parse(calls[0].options.body),{values:[['=1+1','x']]});
  const quoted=sheetsWith(()=>reply(200,{updates:{updatedRange:"'Hoja 1'!A12:C12"}}));
  assert.equal(await quoted.sheets.append('Hoja 1',['a']),12);
});
test('writeRanges escribe varias celdas como texto literal en una sola llamada',async()=>{
  const {sheets,calls}=sheetsWith(()=>reply(200,{}));
  await sheets.writeRanges("Día d'hoy",[{cell:'C7',values:[['=1+1']]},{cell:'V7',values:[[300,'x']]}]);
  assert.equal(calls.length,1);assert.match(calls[0].url,/\/values:batchUpdate$/);assert.equal(calls[0].options.method,'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body),{valueInputOption:'RAW',data:[{range:"'Día d''hoy'!C7",values:[['=1+1']]},{range:"'Día d''hoy'!V7",values:[[300,'x']]}]});
});
test('updateRow escribe en la fila indicada con RAW',async()=>{
  const {sheets,calls}=sheetsWith(()=>reply(200,{}));
  await sheets.updateRow('Pedidos',7,['a','b']);
  const url=new URL(calls[0].url);
  assert.equal(calls[0].options.method,'PUT');assert.equal(url.searchParams.get('valueInputOption'),'RAW');
  assert.equal(decodeURIComponent(url.pathname.split('/values/')[1]),"'Pedidos'!A7");
  await assert.rejects(sheets.updateRow('Pedidos',1,['a']),/fila/i);
  await assert.rejects(sheets.updateRow('Pedidos',2.5,['a']),/fila/i);
});
test('meta lista pestañas y los errores de Google no filtran el cuerpo',async()=>{
  const ok=sheetsWith(()=>reply(200,{sheets:[{properties:{title:'Hoja 1',sheetId:0}},{properties:{title:'PreciosBase',sheetId:19}}]}));
  assert.deepEqual(await ok.sheets.meta(),[{title:'Hoja 1',sheetId:0},{title:'PreciosBase',sheetId:19}]);
  const bad=sheetsWith(()=>reply(403,{error:{message:'The caller does not have permission DETALLE'}}));
  await assert.rejects(bad.sheets.readRows('Catalogo'),e=>e.message==='Google Sheets respondió 403'&&e.status===403);
});

// Responde con cada estado de la lista, en orden; el último se repite.
const inTurn=(...statuses)=>{const waits=[],calls=[];let turn=0;return {waits,calls,sheets:createSheets({auth:fakeAuth,spreadsheetId:'HOJA123456',wait:async ms=>{waits.push(ms);},random:()=>.5,fetcher:async(url,options={})=>{calls.push(options.method);const status=statuses[Math.min(turn++,statuses.length-1)];return reply(status,status===200?{values:[['id']],updates:{updatedRange:'Pedidos!A7:B7'}}:{error:{message:'DETALLE'}});}})};};
test('si Google pide esperar por exceso de lecturas, se espera cada vez más y se repite',async()=>{
  const busy=inTurn(429,503,200);assert.deepEqual(await busy.sheets.readRows('Pedidos'),[['id']]);assert.deepEqual(busy.waits,[1000,2000]);
  const never=inTurn(429);await assert.rejects(never.sheets.readRows('Pedidos'),error=>error.status===429);assert.deepEqual(never.waits,[1000,2000,4000]);
  for(const status of [400,401,403,404]){const wrong=inTurn(status);await assert.rejects(wrong.sheets.readRows('Pedidos'),error=>error.status===status);assert.equal(wrong.calls.length,1,String(status));}
});
test('una escritura solo se repite si Google la rechazó sin hacerla: repetir otra podría duplicar un pedido',async()=>{
  const busy=inTurn(429,429,200);assert.equal(await busy.sheets.append('Pedidos',['x']),7);assert.deepEqual(busy.waits,[1000,2000]);
  for(const status of [500,502,503,504])for(const write of [sheets=>sheets.append('Pedidos',['x']),sheets=>sheets.writeRanges('Pedidos',[{cell:'A2',values:[['x']]}]),sheets=>sheets.writeRange('Pedidos','A2',[['x']])]){
    const unsure=inTurn(status);await assert.rejects(write(unsure.sheets),error=>error.status===status);assert.equal(unsure.calls.length,1,String(status));
  }
  const never=inTurn(429);await assert.rejects(never.sheets.append('Pedidos',['x']),error=>error.status===429);assert.deepEqual(never.waits,[1000,2000,4000,8000]);
});
