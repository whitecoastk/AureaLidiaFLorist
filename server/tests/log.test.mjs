import test from 'node:test';
import assert from 'node:assert/strict';
import {errorLine} from '../src/main.mjs';

test('el registro de errores no guarda correos de clientes',()=>{
  const line=errorLine(Error("Can't send mail - all recipients were rejected: 550 <ana.lopez+flores@example.com> no existe"));
  assert.ok(!line.includes('ana.lopez')&&!line.includes('example.com'));assert.match(line,/550 <\[correo\]> no existe/);
  assert.equal(errorLine(undefined),'{"error":"error"}');
});
