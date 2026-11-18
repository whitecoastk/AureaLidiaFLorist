const {test}=require('node:test'),assert=require('node:assert/strict');
const order='12000000-0000-4000-8000-000000000001',id='12000000-0000-4000-8000-000000000002';
const db='https://fixture.supabase.co',origin='http://127.0.0.1:4173',endpoint=db+'/functions/v1/clip-checkout';
async function fixture(){
  const {createHandler}=await import('../supabase/functions/clip-checkout/handler.mjs');
  let row,posts=0,callback,allowed=true,timeout=false;
  const provider={payment_request_id:id,payment_request_url:'https://pago.payclip.com/'+id,amount:325.50,currency:'MXN',status:'CHECKOUT_CREATED'};
  const handler=createHandler({dbUrl:db,publicKey:'fixture',dbSecret:'sb_secret_fixture',clipAuth:'Basic Zml4dHVyZQ==',callbackSecret:'synthetic-callback-secret-not-a-real-key',adminOrigin:origin,fetcher:async(url,opt)=>{
    const body=opt.body?JSON.parse(opt.body):{};
    if(url.endsWith('/clip_can_manage')){assert.equal(opt.headers.Authorization,'Bearer fixture-user');return Response.json(allowed);}
    if(url.endsWith('/clip_reserve')){assert.deepEqual(body,{p_order:order});const reserved=!row;row??={order_id:order,status:'creating',amount_cents:32550};return Response.json({...row,reserved});}
    if(url.endsWith('/clip_save')){row={...row,status:'open',request_id:body.p_request,checkout_url:body.p_url};return Response.json(row);}
    if(url.endsWith('/clip_reconcile')){assert.equal(body.p_request,id);assert.equal(body.p_amount,32550);assert.equal(body.p_currency,'MXN');row={...row,status:body.p_status,receipt:body.p_receipt};return Response.json(row);}
    if(url.startsWith(db+'/rest/v1/clip_checkouts?'))return Response.json(row?[row]:[]);
    assert.equal(opt.headers.Authorization,'Basic Zml4dHVyZQ==');
    if(url==='https://api.payclip.com/v2/checkout'){
      posts++;assert.equal(body.amount,325.5);assert.equal(body.metadata.external_reference,order);assert.equal(body.override_settings.tip_enabled,false);callback=body.webhook_url;
      if(timeout)throw Error('synthetic timeout');
      return Response.json({...provider,status:'CHECKOUT_CREATED'});
    }
    assert.equal(url,'https://api.payclip.com/v2/checkout/'+id);return Response.json(provider);
  }});
  const admin=(action='create',extras={},auth='Bearer fixture-user')=>handler(new Request(endpoint,{method:'POST',headers:{origin,authorization:auth},body:JSON.stringify({order_id:order,action,...extras})}));
  const notify=(url=callback)=>handler(new Request(url,{method:'POST',body:JSON.stringify({status:'CHECKOUT_COMPLETED',amount:1})}));
  return {admin,notify,provider,posts:()=>posts,deny:()=>allowed=false,timeout:()=>timeout=true,callback:()=>callback};
}
test('Clip crea el importe reservado por el servidor y reutiliza el enlace',async()=>{
  const f=await fixture(),first=await f.admin();assert.equal(first.status,200);assert.equal((await first.json()).amount_cents,32550);
  assert.equal((await f.admin()).status,200);assert.equal(f.posts(),1);
});
test('Clip exige sesión, AAL2 y no acepta un importe del navegador',async()=>{
  const f=await fixture();assert.equal((await f.admin('create',{},'')).status,401);assert.equal((await f.admin('create',{amount:1})).status,400);
  f.deny();assert.equal((await f.admin()).status,403);assert.equal(f.posts(),0);
});
test('Un aviso no prueba el pago: consulta Clip y valida identidad, monto y moneda',async()=>{
  const f=await fixture();await f.admin();assert.equal((await f.notify(f.callback().replace(/proof=.*/,'proof='+'0'.repeat(64)))).status,403);
  assert.equal((await f.notify()).status,200);assert.equal((await (await f.admin('check')).json()).status,'open');
  f.provider.status='CHECKOUT_COMPLETED';f.provider.receipt_no='SYNTHETIC-CLIP';f.provider.amount=325;assert.equal((await f.notify()).status,503);
  f.provider.amount=325.50;f.provider.currency='USD';assert.equal((await f.notify()).status,503);
  f.provider.currency='MXN';assert.equal((await f.notify()).status,200);assert.equal((await f.notify()).status,200);
  const paid=await (await f.admin('check')).json();assert.equal(paid.status,'paid');assert.equal(paid.checkout_url,null);
});
test('Una respuesta incierta no dispara otro POST de creación',async()=>{
  const f=await fixture();f.timeout();assert.equal((await f.admin()).status,503);assert.equal((await f.admin()).status,409);assert.equal(f.posts(),1);
});
test('Un enlace con un dominio no autorizado no se guarda ni se muestra',async()=>{
  const f=await fixture();f.provider.payment_request_url='https://pago.payclip.com.example.invalid/';assert.equal((await f.admin()).status,503);assert.equal((await f.admin('check')).status,409);
});
