const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('cotizar.html está generado con campos etiquetados, campo trampa oculto y sin indexar',()=>{
  const html=read('cotizar.html'),manifest=JSON.parse(read('deploy-manifest.json'));
  assert.match(html,/<meta name="robots" content="noindex, follow">/);assert.equal((html.match(/<h1\b/g)||[]).length,1);
  for(const id of ['quote-image','quote-name','quote-contact','quote-message']){assert.match(html,new RegExp('<label for="'+id+'">'),id);assert.match(html,new RegExp('id="'+id+'-error"'),id);}
  assert.match(html,/<input type="file" id="quote-image" name="image" accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(html,/<div class="hp-field" aria-hidden="true">.*?tabindex="-1" autocomplete="off"/);
  assert.match(html,/<script src="\/assets\/quote\.js" defer><\/script>/);assert.match(html,/<noscript>/);
  for(const file of ['cotizar.html','assets/quote.js'])assert.ok(manifest.includes(file),file);
  assert.ok(!read('sitemap.xml').includes('cotizar.html'));
  assert.match(read('assets/styles.css'),/\.hp-field\{position:absolute;left:-9999px/);
});
test('el enlace a cotizar con foto solo aparece cuando hay servidor de tienda',()=>{
  const html=read('personalizar.html');
  assert.match(html,/<a class="btn secondary" href="\/cotizar\.html" data-needs-api hidden>Cotizar con una foto<\/a>/);
  assert.match(read('assets/cart.js'),/\[data-needs-api\]/);
});
test('la página de cotización no inserta HTML del servidor ni del cliente y limita tipo y tamaño antes de enviar',()=>{
  const script=read('assets/quote.js');
  assert.doesNotMatch(script,/innerHTML/);assert.match(script,/MAX_BYTES=8\*1024\*1024/);assert.match(script,/'image\/jpeg','image\/png','image\/webp'/);
  assert.match(script,/credentials:'omit'/);
});
test('el aviso de privacidad explica qué pasa con la foto',()=>{
  const privacy=read('privacidad.html');
  assert.match(privacy,/Cotizaciones con foto/);assert.match(privacy,/se le quitan los metadatos, incluida la ubicación/);assert.match(privacy,/carpeta privada de Google Drive/);
});
