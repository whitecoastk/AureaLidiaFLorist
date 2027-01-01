import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rehearse} from '../dev/ensayo.mjs';

// El 14 de febrero completo, en pequeño: lo que se rompería aquí no se nota probando una función a la vez.
test('un 14 de febrero con varias personas a la vez: todo se entrega una vez, las cuentas cuadran y no se pasa el tope de Google',async()=>{
  const day=await rehearse({orders:36,makers:2,carriers:3,visitEvery:120});
  assert.deepEqual(day.mistakes,[]);assert.deepEqual(day.failures,[]);assert.equal(day.failed,0);
  assert.ok(day.orders>=36);assert.ok(day.reads.count<=40,'lecturas por minuto: '+day.reads.count);assert.ok(day.writes.count<=60,'escrituras por minuto: '+day.writes.count);
});
