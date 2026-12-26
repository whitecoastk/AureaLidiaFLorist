import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const demo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dev/demo.mjs');

test('si el puerto ya está en uso, la demostración lo explica sin mostrar un error técnico',async()=>{
  const busy=http.createServer().listen(0);await once(busy,'listening');
  try{
    const child=spawn(process.execPath,[demo,'--cuentas'],{env:{...process.env,PORT:String(busy.address().port)}});
    let text='';for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{text+=data;});
    const [code]=await once(child,'close');
    assert.equal(code,1);assert.match(text,/ya está en uso/);assert.doesNotMatch(text,/EADDRINUSE|node:net/);
  }finally{busy.close();}
});
