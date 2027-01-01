const {test,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {copy}=require('./fixtures/site-copy.cjs');
const root=path.resolve(__dirname,'..'),site=copy();after(()=>site.remove());
const CLIENT='123-abc.apps.googleusercontent.com';
const TRACE=/cuenta\.html|account|Mi cuenta|accounts\.google|\/api\/cuenta/i;
const off=config=>{config.accounts={enabled:false,googleClientId:CLIENT};},on=config=>{config.accounts={enabled:true,googleClientId:CLIENT};};
const lf=text=>text.replace(/\r\n/g,'\n');

test('apagadas: el sitio es idéntico al que no conoce las cuentas, sin enlace, script ni solicitud',()=>{
  assert.ok(site.build(config=>{delete config.accounts;}).ok);const without=site.snapshot(),files=site.published();
  const built=site.build(off);assert.ok(built.ok,built.error);
  assert.deepEqual(site.published(),files);assert.deepEqual(site.snapshot(),without);
  for(const [file,text] of Object.entries(without))if(!file.endsWith('.css'))assert.doesNotMatch(text,TRACE,file);
  assert.ok(!site.exists('cuenta.html'));
});
test('encendidas: aparecen la página, el enlace y el script, y solo donde hacen falta',()=>{
  site.build(off);const before=site.snapshot();
  const built=site.build(on);assert.ok(built.ok,built.error);const now=site.snapshot();
  assert.deepEqual(Object.keys(now).filter(file=>!(file in before)).sort(),['assets/account.js','cuenta.html']);
  assert.match(now['cuenta.html'],/<meta name="robots" content="noindex, follow">/);assert.match(now['cuenta.html'],/<script src="\/assets\/account\.js" defer>/);assert.ok(!now['sitemap.xml'].includes('cuenta'));
  for(const [file,html] of Object.entries(now).filter(([file])=>file.endsWith('.html')&&file!=='cuenta.html'&&file!=='taller.html')){
    assert.match(html,/href="\/cuenta\.html"/,file);assert.equal(html.includes('/assets/account.js'),file==='pedido.html',file);
  }
  assert.ok(now['assets/config.js'].includes(CLIENT));
  // Google solo se carga desde la página de la cuenta, nunca desde el HTML de otras páginas.
  for(const [file,html] of Object.entries(now))if(file.endsWith('.html')&&file!=='privacidad.html')assert.ok(!html.includes('accounts.google.com'),file);
  assert.match(now['privacidad.html'],/Cuentas de clientes/);assert.doesNotMatch(before['privacidad.html'],/Cuentas de clientes/);
  for(const file of ['assets/cart.js','assets/checkout.js','assets/core.js','carrito.html'])assert.equal(now[file].replaceAll(/<a[^>]*\/cuenta\.html"[^>]*>.*?<\/a>/g,''),before[file],file);
});
test('volver a apagarlas retira todo',()=>{
  site.build(off);const before=site.snapshot();site.build(on);assert.ok(site.exists('cuenta.html'));
  site.build(off);assert.ok(!site.exists('cuenta.html'));assert.deepEqual(site.snapshot(),before);
});
test('una configuración a medias detiene la generación en lugar de publicar algo roto',()=>{
  const bad=[config=>{on(config);config.accounts.googleClientId='mi-cliente';},config=>{on(config);config.api.baseUrl='';},config=>{on(config);config.accounts.enabled='si';}];
  for(const edit of bad){const built=site.build(edit);assert.ok(!built.ok);assert.match(built.error,/accounts/);}
  assert.ok(site.build(config=>{on(config);config.accounts.googleClientId='';}).ok,'solo con código por correo');
});
test('la copia que está en el proyecto corresponde a su configuración',()=>{
  const config=JSON.parse(fs.readFileSync(path.join(root,'site.config.json'),'utf8')),manifest=JSON.parse(fs.readFileSync(path.join(root,'deploy-manifest.json'),'utf8'));
  assert.equal(typeof config.accounts.enabled,'boolean');assert.equal(manifest.includes('cuenta.html'),config.accounts.enabled);assert.equal(fs.existsSync(path.join(root,'cuenta.html')),config.accounts.enabled);
  assert.ok(site.build().ok);for(const [file,text] of Object.entries(site.snapshot()))assert.equal(lf(fs.readFileSync(path.join(root,file),'utf8')),lf(text),file);
});
