const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const pages=()=>fs.readdirSync(root).filter(f=>f.endsWith('.html')).concat(fs.readdirSync(path.join(root,'arreglos')).map(f=>'arreglos/'+f));

test('La portada muestra las fotos reales del negocio en AVIF y WebP, no la imagen generada por IA',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.ok(!html.includes('hero-flores'),'La portada no debe usar resources/hero-flores.jpg');
  for(const name of ['ramo-grande','ramo-ferrero','ramo-rosas-rojas','ramo-grande-lateral']){
    assert.match(html,new RegExp('<source type="image/avif" srcset="/resources/optimized/'+name+'-\\d+\\.avif'),name);
    assert.match(html,new RegExp('<img src="/resources/optimized/'+name+'-\\d+\\.webp"'),name);
  }
  assert.match(html,/<meta property="og:image" content="https:\/\/aurealidiaflorist\.com\/resources\/optimized\/compartir\.jpg">/);
  assert.ok(fs.existsSync(path.join(root,'resources/optimized/compartir.jpg')));
});

test('Cada archivo local de srcset existe en todas las páginas',()=>{
  for(const f of pages()){
    const html=fs.readFileSync(path.join(root,f),'utf8');
    for(const [,set] of html.matchAll(/srcset="([^"]+)"/g))for(const item of set.split(', ')){
      const url=item.trim().split(' ')[0];
      if(url.startsWith('/'))assert.ok(fs.existsSync(path.join(root,decodeURIComponent(url))),f+' → '+url);
    }
  }
});
