// Copia temporal del sitio para generarlo con otra configuración sin tocar los archivos del proyecto.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');

function copy(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aurea-sitio-'));
  for(const name of ['assets','data','scripts','resources'])fs.cpSync(path.join(root,name),path.join(dir,name),{recursive:true});
  // edit cambia la configuración antes de generar; env agrega variables de entorno.
  const build=(edit=()=>{},env={})=>{
    const config=JSON.parse(fs.readFileSync(path.join(root,'site.config.json'),'utf8'));edit(config);
    fs.writeFileSync(path.join(dir,'site.config.json'),JSON.stringify(config));
    const clean={...process.env,...env};for(const name of ['SITE_API_BASE_URL','SITE_ACCOUNTS'])if(!(name in env))delete clean[name];
    const result=spawnSync(process.execPath,['scripts/build.cjs'],{cwd:dir,env:clean,encoding:'utf8'});
    return {ok:result.status===0,error:result.stderr};
  };
  const read=file=>fs.readFileSync(path.join(dir,file),'utf8');
  const published=()=>JSON.parse(read('deploy-manifest.json'));
  // Contenido de cada archivo de texto publicado.
  const snapshot=()=>Object.fromEntries(published().filter(file=>!file.startsWith('resources/')).map(file=>[file,read(file)]));
  return {dir,build,read,published,snapshot,exists:file=>fs.existsSync(path.join(dir,file)),remove:()=>fs.rmSync(dir,{recursive:true,force:true})};
}
module.exports={copy};
