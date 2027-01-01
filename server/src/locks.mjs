// Una operación a la vez por clave. Vive en memoria: el servicio corre con una sola instancia.
// La compra en línea y el taller comparten los mismos candados: por pedido y por día de entrega.
// Quien necesita los dos toma siempre primero el del pedido; así nunca se esperan uno al otro.
export function createLocks(){
  const locks=new Map();
  return function withLock(id,task){
    const run=(locks.get(id)||Promise.resolve()).then(task,task),tail=run.catch(()=>{});
    locks.set(id,tail);
    tail.then(()=>{if(locks.get(id)===tail)locks.delete(id);});
    return run;
  };
}
export const dayLock=day=>'entrega '+day;
