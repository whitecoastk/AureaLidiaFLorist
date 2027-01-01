// Los programas que se corren a mano no los carga ninguna otra prueba: aquí se comprueba al menos que Node los entiende.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
test('cada programa de scripts/ y server/dev/ se puede leer sin errores de sintaxis',()=>{
  const files=['scripts','server/dev'].flatMap(folder=>fs.readdirSync(path.join(root,folder)).filter(name=>/\.(mjs|cjs)$/.test(name)).map(name=>folder+'/'+name));
  assert.ok(files.includes('scripts/setup-sheet.mjs'));
  const broken=files.map(file=>{const {status,stderr}=spawnSync(process.execPath,['--check',path.join(root,file)],{encoding:'utf8'});return status?file+': '+(stderr.match(/SyntaxError.*/)?.[0]||'error'):'';}).filter(Boolean);
  assert.deepEqual(broken,[]);
});
