import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {parseSeasons,seasonOn,upcomingSeasons,seasonCents} from '../src/seasons.mjs';
import {createDailyAlert} from '../src/alerts.mjs';
import {createMemoryDocuments} from '../src/documents.mjs';
import {createCatalog} from '../src/catalog.mjs';
import {createFixtureSheets} from '../dev/fixture-sheets.mjs';

const require=createRequire(import.meta.url);
const {convert}=require('../../assets/sheet.js'),previous=require('../../data/products.json');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const HEADER=['Temporada','Desde','Hasta','Multiplicador'];
const valentine=['San Valentín','08/02/2027','16/02/2027',1.9];
const table=(...rows)=>parseSeasons([HEADER,...rows]);
const multiplier=(seasons,day)=>seasonOn(seasons,day)?.multiplier;

test('la temporada vale del primer al último día, los dos incluidos',()=>{
  const seasons=table(valentine,['Día de las Madres','10/05/2027','12/05/2027','1,5']);
  for(const day of ['2027-02-07','2027-02-17','2027-05-09','2027-05-13','2026-02-14','2028-02-14'])assert.equal(seasonOn(seasons,day),null,day);
  for(const day of ['2027-02-08','2027-02-14','2027-02-16'])assert.equal(multiplier(seasons,day),1.9,day);
  assert.equal(multiplier(seasons,'2027-05-12'),1.5);
  assert.deepEqual(seasonOn(seasons,'2027-02-08'),{name:'San Valentín',from:'2027-02-08',to:'2027-02-16',multiplier:1.9});
  assert.equal(multiplier(table(['Fin de año','30/12/2026','02/01/2027',2]),'2027-01-01'),2,'cruza el año');
});
test('si dos temporadas se enciman gana la más corta; si duran lo mismo, la más alta; sin precio gana a todas',()=>{
  const week=['Semana','08/02/2027','16/02/2027',1.5],day=['San Valentín','14/02/2027','14/02/2027',1.9];
  for(const rows of [[week,day],[day,week]]){assert.equal(multiplier(table(...rows),'2027-02-14'),1.9);assert.equal(multiplier(table(...rows),'2027-02-13'),1.5);}
  assert.equal(multiplier(table(day,['Otra','14/02/2027','14/02/2027',2.1]),'2027-02-14'),2.1);
  assert.equal(multiplier(table(['Otra','14/02/2027','14/02/2027',''],day),'2027-02-14'),null);
  assert.equal(multiplier(table(week,['Domingo','14/02/2027','14/02/2027','']),'2027-02-14'),null);
});
test('multiplicador vacío: sin precio. Uno que no se entiende: también, y se avisa qué fila corregir',()=>{
  assert.deepEqual(table(['San Valentín','08/02/2027','16/02/2027','']).problems,[]);
  for(const bad of ['doble',0,0.9,5.1,-2,'1.9x','190%',true,45000]){
    const seasons=table(['San Valentín','08/02/2027','16/02/2027',bad]);
    assert.equal(multiplier(seasons,'2027-02-14'),null,String(bad));assert.equal(seasons.problems.length,1,String(bad));
    assert.match(seasons.problems[0].text,/fila 2 \(«San Valentín»\)/);assert.equal(seasons.problems[0].to,'2027-02-16');
  }
  for(const good of [1,5,'1.9','1,9',' 2 '])assert.equal(table(['X','08/02/2027','16/02/2027',good]).problems.length,0,String(good));
});
test('una fecha que no se entiende descarta la tabla y nombra la fila; las filas vacías no estorban',()=>{
  for(const row of [['X','14 feb','16/02/2027',2],['X','08/02/2027','',2],['X','','16/02/2027',2],['X','16/02/2027','08/02/2027',2],['X','30/02/2027','30/02/2027',2],['','','',2]])
    assert.throws(()=>table(valentine,['','','',''],row),/Temporadas, fila 4/,JSON.stringify(row));
  assert.throws(()=>parseSeasons([['Nombre','Inicio'],valentine]),/columnas/);
  for(const rows of [undefined,[],[HEADER],[HEADER,['','','',''],[]]])assert.deepEqual(parseSeasons(rows),{entries:[],problems:[]});
  assert.equal(seasonOn(table(['','14/02/2027','14/02/2027',2]),'2027-02-14').name,'temporada');
});
test('el precio de temporada se redondea al peso, como la fórmula de la hoja; sin temporada queda igual',()=>{
  assert.equal(seasonCents(59900,1.9),113800);assert.equal(seasonCents(129900,1.9),246800);
  assert.equal(seasonCents(59900,1.5),89900,'medio peso sube');assert.equal(seasonCents(100000,1.005),100500);
  assert.equal(seasonCents(59950,1),59950);
});
test('solo se anuncian las temporadas que aplican algún día del periodo',()=>{
  const seasons=table(valentine,['Domingo','14/02/2027','14/02/2027',2.2],['Tapada','14/02/2027','14/02/2027',2],['Madres','10/05/2027','12/05/2027','']);
  const names=(from,to)=>upcomingSeasons(seasons,from,to).map(season=>season.name);
  assert.deepEqual(names('2026-12-31','2027-03-31'),['San Valentín','Domingo']);
  assert.deepEqual(names('2027-02-15','2027-05-16'),['San Valentín','Madres']);assert.deepEqual(names('2027-02-17','2027-05-09'),[]);
});

const tabs={catalogo:'Catalogo',envio:'Envio',temporadas:'Temporadas'};
function shop(rows){
  const state={now:Date.UTC(2027,0,5,18),warned:[],rows:[HEADER,...rows],error:null};
  const sheets=createFixtureSheets({root,tabs}),readRows=sheets.readRows;
  sheets.readRows=async tab=>{if(tab!=='Temporadas')return readRows(tab);if(state.error)throw state.error;return state.rows;};
  const catalog=createCatalog({sheets,tabs,previous,convert,now:()=>state.now,warn:async lines=>{state.warned.push(lines);}});
  const at=async day=>{const {seasons}=await catalog.get();return seasons&&seasonOn(seasons,day)?.multiplier;};
  return {state,catalog,at};
}
test('un error en una fecha conserva la tabla anterior y avisa; sin tabla anterior no se sabe el precio',async()=>{
  const {state,at,catalog}=shop([valentine]);
  assert.equal(await at('2027-02-14'),1.9);assert.deepEqual(state.warned,[]);
  state.rows=[HEADER,['San Valentín','8 feb','16/02/2027',3]];state.now+=61000;
  assert.equal(await at('2027-02-14'),1.9);assert.equal((await catalog.get()).stale,false);assert.match(state.warned[0][0],/fila 2/);
  const fresh=shop([['San Valentín','8 feb','16/02/2027',3]]);
  assert.equal((await fresh.catalog.get()).seasons,null);assert.equal(fresh.state.warned.length,1);
});
test('sin la pestaña no hay temporadas; si desaparece con la tienda abierta sigue la última y se avisa',async()=>{
  const missing=Object.assign(Error('Google Sheets respondió 400'),{status:400});
  const never=shop([]);never.state.error=missing;
  assert.deepEqual((await never.catalog.get()).seasons.entries,[]);assert.deepEqual(never.state.warned,[]);
  const {state,at}=shop([valentine]);await at('2027-02-14');
  state.error=missing;state.now+=61000;
  assert.equal(await at('2027-02-14'),1.9);assert.match(state.warned[0][0],/No encuentro la pestaña/);
});
test('si Google no responde sigue la última tabla y no se molesta al propietario',async()=>{
  const {state,at}=shop([valentine]);await at('2027-02-14');
  state.error=Object.assign(Error('Google Sheets respondió 500'),{status:500});state.now+=61000;
  assert.equal(await at('2027-02-14'),1.9);assert.deepEqual(state.warned,[]);
});
test('se avisa de un multiplicador mal escrito, pero no si esa temporada ya pasó',async()=>{
  const {state,catalog}=shop([['San Valentín','08/02/2027','16/02/2027','doble'],['Vieja','09/02/2026','15/02/2026','doble']]);
  await catalog.get();
  assert.equal(state.warned.length,1);assert.equal(state.warned[0].length,1);assert.match(state.warned[0][0],/San Valentín/);
});

test('el aviso llega una vez al día, aunque el servidor se reinicie; si el correo falla se reintenta una hora después',async()=>{
  const state={now:Date.UTC(2027,0,5,18),sent:[],down:false},docs=createMemoryDocuments();
  const mailer={send:async mail=>{if(state.down)throw Error('SMTP caído');state.sent.push(mail);}};
  const start=()=>createDailyAlert({mailer,docs,now:()=>state.now});
  let alert=start();
  await alert('temporadas','Revisa','fila 2');await alert('temporadas','Revisa','fila 2');assert.deepEqual(state.sent,[{subject:'Revisa',text:'fila 2'}]);
  alert=start();await alert('temporadas','Revisa','fila 2');assert.equal(state.sent.length,1);
  state.now+=86400000;state.down=true;await alert('temporadas','Revisa','fila 2');
  state.down=false;await alert('temporadas','Revisa','fila 2');assert.equal(state.sent.length,1,'no insiste en cada visita');
  state.now+=3600001;await alert('temporadas','Revisa','fila 2');assert.equal(state.sent.length,2);
});
