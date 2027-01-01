const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
// Solo las páginas que se publican (el panel de gestión es aparte).
const pages=()=>JSON.parse(read('deploy-manifest.json')).filter(f=>f.endsWith('.html'));

// Chrome y Edge cancelan la transición entre páginas («ViewTransition opt-in disabled») si el permiso vive en una
// hoja de estilos que todavía está cargando en la página nueva: debe ir en línea, antes de la hoja.
test('Cada página declara el permiso de transición en línea, antes de la hoja de estilos',()=>{
  assert.ok(!/@view-transition\s*\{/.test(read('assets/styles.css')),'El permiso no debe vivir en assets/styles.css');
  // El taller tiene su propia hoja de estilos y no participa en las transiciones del sitio.
  for(const f of pages().filter(file=>file!=='taller.html')){
    const html=read(f),optIn=html.indexOf('<style>@view-transition{navigation:auto}</style>'),sheet=html.indexOf('<link rel="stylesheet" href="/assets/styles.css">');
    assert.ok(optIn>0&&optIn<sheet,f);
  }
});

// live-catalog vuelve a dibujar tarjetas y fichas al llegar los datos; si esos elementos tuvieran nombre de transición,
// reemplazarlos durante la animación la cancelaría. Las tarjetas reciben su nombre solo al abrir un arreglo (main.js).
test('Las tarjetas no llevan nombre de transición fijo y cada ficha nombra solo su foto',()=>{
  for(const f of ['index.html','catalogo.html'])assert.ok(!read(f).includes('view-transition-name:foto-'),f);
  for(const f of fs.readdirSync(path.join(root,'arreglos')).map(f=>'arreglos/'+f)){
    const html=read(f);if(html.includes('noindex'))continue;
    assert.equal((html.match(/view-transition-name:foto-/g)||[]).length,1,f);
  }
});
