const {test,after}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {copy}=require('./fixtures/site-copy.cjs');
// Las pruebas usan una copia del proyecto: la vista local que tengas abierta no se toca.
const site=copy(),opened=[];
after(async()=>{for(const child of opened)if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}site.remove();});

const freePort=async()=>{const server=http.createServer().listen(0,'127.0.0.1');await once(server,'listening');const {port}=server.address();server.close();await once(server,'close');return port;};
function preview(port){
  const env={...process.env,SITE_PORT:String(port)};delete env.SITE_API_BASE_URL;delete env.SITE_ACCOUNTS;
  const child=spawn(process.execPath,[path.join(site.dir,'scripts/preview-store.cjs'),'--cuentas'],{cwd:site.dir,env});opened.push(child);
  child.text='';for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{child.text+=data;});
  return child;
}
const ready=child=>new Promise((resolve,reject)=>{const look=()=>{if(child.text.includes('Vista local: '))resolve();};child.stdout.on('data',look);child.on('exit',()=>reject(new Error('La vista local se cerró: '+child.text)));});
// Solo los nombres de lo que cambió: el contenido completo haría ilegible el error.
const changed=(before,now)=>[...new Set([...Object.keys(before),...Object.keys(now)])].filter(file=>before[file]!==now[file]);
const get=async(port,file)=>{const response=await fetch('http://127.0.0.1:'+port+file);return {status:response.status,text:await response.text()};};

test('la vista local sigue abierta aunque se genere el sitio o se abra otra, y no toca los archivos del proyecto',async()=>{
  assert.ok(site.build(config=>{config.accounts={enabled:false,googleClientId:''};}).ok);
  const project=site.snapshot(),port=await freePort(),first=preview(port);await ready(first);
  const works=async when=>{
    assert.equal((await get(port,'/cuenta.html')).status,200,when);
    assert.match((await get(port,'/assets/config.js')).text,/"baseUrl":"http:\/\/127\.0\.0\.1:8787"/,when+': la demostración nunca debe apuntar al servidor real');
  };
  await works('recién abierta');
  assert.deepEqual(changed(project,site.snapshot()),[]);assert.ok(!site.exists('cuenta.html'));

  assert.ok(site.build(config=>{config.accounts={enabled:false,googleClientId:''};}).ok);
  await works('después de node scripts/build.cjs');

  const second=preview(port);const [code]=await once(second,'exit');
  assert.equal(code,1);assert.match(second.text,/ya está abierta/);assert.doesNotMatch(second.text,/EADDRINUSE|at .*node:/);
  await works('después de intentar abrir otra');
  assert.deepEqual(changed(project,site.snapshot()),[]);
});
