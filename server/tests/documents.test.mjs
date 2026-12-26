import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMemoryDocuments,createFirestore} from '../src/documents.mjs';

// Firestore simulado: solo las llamadas REST que usa el adaptador, con la forma documentada por Google.
function fakeFirestore(){
  const docs=new Map(),calls=[];
  const root='projects/proyecto-1/databases/(default)/documents';
  const fetcher=async(url,options={})=>{
    const {pathname,origin}=new URL(url),method=options.method||'GET',body=options.body?JSON.parse(options.body):null;
    calls.push({origin,path:decodeURIComponent(pathname),method,body,headers:options.headers});
    const name=decodeURIComponent(pathname).replace(/^\/v1\//,''),reply=(status,data)=>({ok:status<400,status,json:async()=>data});
    if(name===root+':commit'){for(const write of body.writes)docs.delete(write.delete);return reply(200,{});}
    if(name===root+':runQuery'){
      const {from,where,limit}=body.structuredQuery,{field,op,value}=where.fieldFilter,prefix=root+'/'+from[0].collectionId+'/';
      const found=[...docs].filter(([id,doc])=>id.startsWith(prefix)&&(op==='EQUAL'?doc.fields[field.fieldPath].stringValue===value.stringValue:op==='LESS_THAN'&&doc.fields[field.fieldPath].timestampValue<value.timestampValue)).slice(0,limit);
      return reply(200,found.length?found.map(([id])=>({document:{name:id}})):[{readTime:'2026-12-25T00:00:00Z'}]);
    }
    if(method==='PATCH'){docs.set(name,body);return reply(200,{name,...body});}
    return docs.has(name)?reply(200,{name,...docs.get(name)}):reply(404,{error:{message:'DATO PRIVADO'}});
  };
  return {docs,calls,fetcher};
}
const kinds={
  memoria:()=>createMemoryDocuments(),
  Firestore:()=>createFirestore({auth:{token:async()=>'t0k'},projectId:'proyecto-1',fetcher:fakeFirestore().fetcher}),
};
for(const [name,create] of Object.entries(kinds)){
  test(name+': guarda, lee, reemplaza y borra documentos',async()=>{
    const docs=create();
    assert.equal(await docs.get('cuentas','a1'),null);
    await docs.set('cuentas','a1',{email:'ana@example.com',addresses:[{street:'Ñ «1»'}]});
    assert.deepEqual(await docs.get('cuentas','a1'),{data:{email:'ana@example.com',addresses:[{street:'Ñ «1»'}]},owner:'',expiresAt:null});
    await docs.set('cuentas','a1',{email:'ana@example.com'});assert.deepEqual((await docs.get('cuentas','a1')).data,{email:'ana@example.com'});
    assert.equal(await docs.get('sesiones','a1'),null,'cada tipo es independiente');
    await docs.remove([['cuentas','a1'],['cuentas','no-existe']]);assert.equal(await docs.get('cuentas','a1'),null);
  });
  test(name+': encuentra lo de un dueño y lo vencido',async()=>{
    const docs=create(),time=Date.UTC(2026,11,25,12);
    await docs.set('sesiones','s1',{n:1},{owner:'ana',expiresAt:time-1000});await docs.set('sesiones','s2',{n:2},{owner:'ana',expiresAt:time+1000});await docs.set('sesiones','s3',{n:3},{owner:'luis',expiresAt:time+1000});
    await docs.set('cuentas','ana',{n:4});
    assert.deepEqual((await docs.owned('sesiones','ana')).sort(),['s1','s2']);
    assert.deepEqual(await docs.expired('sesiones',time),['s1']);assert.deepEqual(await docs.expired('cuentas',time),[],'sin vencimiento no caduca');
    assert.equal((await docs.get('sesiones','s2')).expiresAt,time+1000);
  });
}
test('Firestore: solo habla con Google, con autorización, en sus propias colecciones y sin propagar el error',async()=>{
  const fake=fakeFirestore(),docs=createFirestore({auth:{token:async()=>'t0k'},projectId:'proyecto-1',fetcher:fake.fetcher});
  await docs.set('codigos','abc',{x:1},{expiresAt:Date.UTC(2026,0,1)});
  const [call]=fake.calls;
  assert.equal(call.origin,'https://firestore.googleapis.com');assert.equal(call.path,'/v1/projects/proyecto-1/databases/(default)/documents/tienda_codigos/abc');assert.equal(call.headers.Authorization,'Bearer t0k');
  assert.deepEqual(call.body.fields,{json:{stringValue:'{"x":1}'},owner:{stringValue:''},expiresAt:{timestampValue:'2026-01-01T00:00:00.000Z'}});
  const down=createFirestore({auth:{token:async()=>'t0k'},projectId:'proyecto-1',fetcher:async()=>({ok:false,status:403,json:async()=>({error:{message:'DATO PRIVADO'}})})});
  for(const task of [()=>down.get('cuentas','a'),()=>down.set('cuentas','a',{}),()=>down.remove([['cuentas','a']]),()=>down.owned('sesiones','a')])await assert.rejects(task,error=>/Firestore respondió 403/.test(error.message)&&!/PRIVADO/.test(error.message));
});
test('un identificador con caracteres extraños no puede salirse de su colección',async()=>{
  const fake=fakeFirestore(),docs=createFirestore({auth:{token:async()=>'t'},projectId:'proyecto-1',fetcher:fake.fetcher});
  for(const id of ['../cuentas/x','a/b','','x'.repeat(200)])await assert.rejects(()=>docs.get('sesiones',id),/Identificador/);
  await assert.rejects(()=>docs.get('empleados','a'),/Tipo/);assert.equal(fake.calls.length,0);
});
