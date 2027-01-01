import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorkshopAccess} from '../src/workshop-access.mjs';
import {createAccounts} from '../src/accounts.mjs';
import {createMemoryDocuments} from '../src/documents.mjs';

const OWNER='duena@example.com',secret='secreto-de-prueba-con-mas-de-32-caracteres',DAY=86400000;
function setup({owner=OWNER,docs=createMemoryDocuments(),send}={}){
  const state={now:Date.UTC(2027,0,10,18)},mails=[],errors=[];
  const mailer={send:send||(async mail=>{mails.push(mail);})},options={docs,mailer,appSecret:secret,now:()=>state.now,log:error=>errors.push(error)};
  const access=createWorkshopAccess({...options,owner,settleMs:0});
  const code=()=>mails.at(-1).text.match(/\b\d{6}\b/)[0];
  const enter=async()=>{const {request}=await access.requestCode({email:owner});return (await access.enter({request,code:code()})).session;};
  return {state,mails,errors,docs,access,code,enter,accounts:createAccounts({...options,orders:{},catalog:{},core:{}})};
}
const wrong=error=>error.status===400&&error.code==='wrong_code',ended=error=>error.status===401&&error.code==='session';

test('el código llega solo al correo del propietario y abre una sesión de 30 días',async()=>{
  const {state,access,mails,code}=setup();
  const {request}=await access.requestCode({email:'  Duena@Example.com '});
  assert.equal(mails.length,1);assert.equal(mails[0].to,OWNER);assert.match(mails[0].subject,/taller/i);
  const {session}=await access.enter({request,code:code()});
  assert.deepEqual(await access.authenticate(session),{role:'propietario',name:'Propietario'});
  state.now+=30*DAY-1000;await access.authenticate(session);
  state.now+=2000;await assert.rejects(access.authenticate(session),ended);
});
test('con cualquier otro correo la respuesta es la misma y no se envía ni se guarda nada',async()=>{
  const {access,mails,docs}=setup(),before=Object.keys(await access.requestCode({email:OWNER}));
  const count=mails.length,writes=[];const set=docs.set;docs.set=async(...args)=>{writes.push(args);return set(...args);};
  const other=await access.requestCode({email:'otra@example.com'});
  assert.deepEqual(Object.keys(other),before);assert.match(other.request,/^[A-Za-z0-9_-]{43}$/);assert.equal(mails.length,count);assert.equal(writes.length,0);
  await assert.rejects(access.enter({request:other.request,code:'123456'}),wrong);
});
test('la respuesta tarda lo mismo con o sin envío, y una falla del correo tampoco se delata',async()=>{
  const docs=createMemoryDocuments(),slow=createWorkshopAccess({docs,mailer:{send:async()=>{throw Error('535');}},owner:OWNER,appSecret:secret,settleMs:60,log:()=>{}});
  for(const email of [OWNER,'otra@example.com']){const started=Date.now();assert.ok((await slow.requestCode({email})).request);assert.ok(Date.now()-started>=55,email);}
});
test('un correo mal escrito sí se dice, porque no revela nada',async()=>{
  const {access}=setup();
  for(const email of ['','hola',null,7])await assert.rejects(access.requestCode({email}),error=>error.status===400&&error.code==='email',String(email));
});
test('cinco intentos por código; acertar lo gasta; a los diez minutos vence. Siempre con el mismo aviso',async()=>{
  const {state,access,code}=setup();
  const first=await access.requestCode({email:OWNER}),right=code(),bad=right==='000000'?'000001':'000000';
  for(let attempt=0;attempt<5;attempt++)await assert.rejects(access.enter({request:first.request,code:bad}),wrong);
  await assert.rejects(access.enter({request:first.request,code:right}),wrong);
  const second=await access.requestCode({email:OWNER}),again=code();await access.enter({request:second.request,code:again});
  await assert.rejects(access.enter({request:second.request,code:again}),wrong);
  const third=await access.requestCode({email:OWNER}),late=code();state.now+=10*60000;await assert.rejects(access.enter({request:third.request,code:late}),wrong);
});
test('hay un tope de códigos por cuarto de hora, sin decirlo',async()=>{
  const {state,access,mails}=setup();
  for(let index=0;index<6;index++)assert.ok((await access.requestCode({email:OWNER})).request);
  assert.equal(mails.length,4);state.now+=15*60000;await access.requestCode({email:OWNER});assert.equal(mails.length,5);
});
test('un código del taller no abre una cuenta de cliente, ni uno de cliente abre el taller',async()=>{
  const {access,accounts,code}=setup();
  const shop=await access.requestCode({email:OWNER});await assert.rejects(accounts.enter({request:shop.request,code:code()}),error=>error.status===400);
  const customer=await accounts.requestCode({email:OWNER});await assert.rejects(access.enter({request:customer.request,code:code()}),wrong);
  const {session}=await accounts.enter({request:customer.request,code:code()});await assert.rejects(access.authenticate(session),ended);
});
test('si cambia el correo del propietario, las sesiones anteriores dejan de servir',async()=>{
  const first=setup(),session=await first.enter();
  const next=setup({docs:first.docs,owner:'nueva@example.com'});
  await assert.rejects(next.access.authenticate(session),ended);
});
test('en la base solo queda la huella de la sesión; cerrar en todos los aparatos borra todas',async()=>{
  const {access,docs,enter}=setup(),writes=[];const set=docs.set;docs.set=async(...args)=>{writes.push(JSON.stringify(args));return set(...args);};
  const one=await enter(),two=await enter(),three=await enter();
  for(const session of [one,two,three])assert.ok(!writes.some(text=>text.includes(session)));
  await access.leave({session:one});await assert.rejects(access.authenticate(one),ended);await access.authenticate(two);
  await access.leave({session:two,everywhere:true});for(const session of [two,three])await assert.rejects(access.authenticate(session),ended);
  assert.deepEqual(await access.leave({session:one}),{ok:true});
});
test('una sesión inventada o con otra forma no entra',async()=>{
  const {access}=setup();for(const session of ['x'.repeat(43),'',null,{},'../sesiones/x'])await assert.rejects(access.authenticate(session),ended);
});
