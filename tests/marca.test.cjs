// Logo de la marca: ícono de la pestaña, logo en cabecera y pie, y archivos publicados sin contenido activo.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
const manifest=JSON.parse(read('deploy-manifest.json')),pages=manifest.filter(file=>file.endsWith('.html')&&file!=='taller.html'); // El taller es privado: no lleva la cabecera ni el pie del sitio.
const files=['resources/favicon.png','resources/logo/favicon.svg','resources/logo/apple-touch-icon.png','resources/logo/aurea-lidia-horizontal-frambuesa.svg','resources/logo/aurea-lidia-vertical-marfil.svg'];

test('Cada página pública lleva el ícono de la pestaña y el logo en la cabecera y el pie',()=>{
  assert.ok(pages.length>=20);
  for(const page of pages){
    const html=read(page);
    assert.ok(html.includes('<link rel="icon" href="/resources/favicon.png" sizes="32x32"><link rel="icon" href="/resources/logo/favicon.svg" type="image/svg+xml">'),page);
    assert.ok(html.includes('<link rel="apple-touch-icon" href="/resources/logo/apple-touch-icon.png">'),page);
    assert.match(html,/<header class="header">[\s\S]*?<a href="\/index\.html" class="logo logo-marca"><img src="\/resources\/logo\/aurea-lidia-horizontal-frambuesa\.svg" alt="Áurea Lidia Florería" width="190" height="64"><\/a>/,page);
    assert.match(html,/<footer class="footer">[\s\S]*?<img src="\/resources\/logo\/aurea-lidia-vertical-marfil\.svg" alt="Áurea Lidia Florería"/,page);
  }
});

test('Los archivos del logo se publican y los SVG no traen scripts ni recursos externos',()=>{
  for(const file of files){assert.ok(manifest.includes(file),file);assert.ok(fs.existsSync(path.join(root,file)),file);}
  for(const file of files.filter(file=>file.endsWith('.svg'))){
    const svg=read(file);
    assert.match(svg,/^<svg [^>]*viewBox="[^"]+"/,file);
    assert.doesNotMatch(svg,/<script|\son[a-z]+\s*=|<foreignObject|<image|@import/i,file);
    assert.doesNotMatch(svg,/(?:xlink:)?href\s*=\s*"(?!#)/,file);
  }
  assert.match(read('resources/logo/favicon.svg'),/prefers-color-scheme:dark/);
});
