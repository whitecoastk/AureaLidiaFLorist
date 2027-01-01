// Taller: página privada para ver el día y anotar pedidos con anticipo desde el teléfono.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {open}=require('./fixtures/mini-dom.cjs'),core=require('../assets/core.js');
const root=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8'),json=value=>JSON.parse(JSON.stringify(value));
const TODAY='2027-02-08',DAY='2027-02-14',SESSION='aurea-taller-sesion',STATE='aurea-taller-v1';
const order=(extra={})=>({order:'AL-270208-ABCD',page:false,origin:'WhatsApp',stage:'armar',status:'apartado',label:'Apartado',items:[{quantity:2,name:'Ramo Mediano'}],bouquets:2,stems:'',date:DAY,dateText:DAY,time:'13-17',
  name:'Lucía Ramos',phone:'+525512345678',email:'',recipient:'Julia',pickup:false,zone:'Coyoacán',address:'Calle 5',dedication:'',notes:'',totalCents:139800,shippingCents:20000,paidCents:50000,balanceCents:89800,payments:[{when:'2027-02-08 14:05:33',cents:50000,method:'efectivo',by:'Propietario'}],receipt:'',missing:[],...extra});
const slot=(time,used,limit,orders=[],more={})=>({time,label:core.timeLabels[time],used,limit,toMake:used,toDeliver:orders.length,orders,...more});
const dayOf=(date,orders=[],extra={})=>({date,label:date===DAY?'domingo 14 de febrero de 2027':'lunes 8 de febrero de 2027',today:TODAY,slots:[slot('09-13',0,25),slot('13-17',18,25,orders),slot('17-20',15,15),slot('flexible',0,null)],
  usage:{orders:orders.length,max:null,total:33,limit:65},pendingCents:89800,cancelled:[],loose:[],products:['Orquídea Blanca','Ramo Mediano'],zones:[{name:'Coyoacán',feeCents:20000},{name:'Cuauhtémoc',feeCents:0}],trouble:[],...extra});
const ok=body=>({status:200,body}),API='/api/taller/';
async function page({answers={},local={[SESSION]:'s'.repeat(43)},session={},orders=[order()],visit=null,day={}}={}){
  const responses={[API+'dia']:body=>ok(dayOf(body.date||DAY,(body.date||DAY)===DAY?orders:[],day)),[API+'total']:()=>ok({totalCents:119800,productsCents:119800,shippingCents:0,unpriced:[],season:null})};
  // Como el servidor: lo que devuelve un cambio es lo que después trae el día.
  const keep=answer=>{const saved=answer?.body?.order;if(saved&&orders.some(entry=>entry.order===saved.order))orders=orders.map(entry=>entry.order===saved.order?saved:entry);return answer;};
  for(const [name,answer] of Object.entries(answers))responses[API+name]=async body=>keep(typeof answer==='function'?await answer(body):answer);
  const p=open({html:'taller.html',scripts:['assets/taller-listas.js','assets/taller.js'],url:'https://aurealidiaflorist.com/taller.html',responses,local,session,visit});
  await p.ready();
  const settle=async()=>{for(let turn=0;turn<6;turn++)await new Promise(resolve=>setImmediate(resolve));};
  const click=async target=>{const node=typeof target==='string'?p.ids[target]:target;assert.ok(node,'existe lo que se toca');await node.fire('click');await settle();};
  const view=()=>['entrar','dia','pedido','anotar'].filter(id=>!p.ids[id].hidden).join();
  const type=async(id,value)=>{p.ids[id].value=value;await p.ids['order-form'].fire('input',{target:p.ids[id]});await p.ids['order-form'].fire('change',{target:p.ids[id]});await settle();};
  const choose=async(name,value)=>{for(const [id,node] of Object.entries(p.ids))if(node.attributes.type==='radio'&&node.attributes.name===name)node.checked=id===name+'-'+value;const target=p.ids[name+'-'+value];await (name==='pay-method'?p.ids['pay-form']:p.ids['order-form']).fire('change',{target});await settle();};
  const item=async(index,name,quantity,custom)=>{const line=()=>p.ids.items.children[index],[select]=line().all().filter(node=>node.tagName==='SELECT');select.value=custom?'__otra':name;await select.fire('change');await settle();
    const [count,text]=['number','text'].map(type=>line().all().find(node=>node.attributes.type===type));if(custom){text.value=name;await text.fire('input');await text.fire('change');}if(quantity){count.value=String(quantity);await count.fire('input');await count.fire('change');}await settle();};
  const sent=name=>p.calls.filter(call=>call.path===API+name).map(call=>json(call.body));
  const submit=async id=>{const wait=p.ids[id].fire('submit');await settle();return {wait};};
  const openOrder=async(index=0)=>click(p.ids['day-orders'].all().filter(node=>node.attributes.class==='order')[index]);
  await settle();return Object.assign(p,{settle,click,view,type,choose,item,sent,submit,openOrder,text:id=>p.ids[id].textContent,bad:()=>p.ids.problem.textContent,good:()=>p.ids.done.textContent});
}
async function fillNew(p){
  await p.click('new-order');await p.item(0,'Ramo Mediano',2);await p.choose('time','13-17');await p.choose('pickup','recoge');await p.type('name','Lucía Ramos');
}

test('taller.html no se anuncia, no lleva analítica ni código ajeno y solo habla con el servidor de la tienda',()=>{
  const html=read('taller.html'),manifest=JSON.parse(read('deploy-manifest.json')),api=core.apiBaseUrl(require('../site.config.json').api.baseUrl);
  for(const file of ['taller.html','assets/taller.js','assets/taller-listas.js','assets/taller.css'])assert.ok(manifest.includes(file),file);
  assert.ok(!read('sitemap.xml').includes('taller'));assert.ok(!read('robots.txt').includes('taller'),'mencionarla ahí la anunciaría');
  for(const file of manifest.filter(name=>name.endsWith('.html')&&name!=='taller.html'))assert.ok(!/taller\.html/.test(read(file)),file);
  assert.match(html,/<meta name="robots" content="noindex, nofollow">/);assert.match(html,/<meta name="referrer" content="no-referrer">/);
  const policy=html.match(/Content-Security-Policy" content="([^"]+)"/)[1];assert.ok(html.indexOf('Content-Security-Policy')<html.indexOf('<link'),'la política va antes de cargar algo');
  for(const rule of ["default-src 'none'","script-src 'self'","style-src 'self'","img-src 'self' https://res.cloudinary.com","form-action 'none'","base-uri 'none'",'connect-src '+api])assert.ok(policy.split('; ').includes(rule),rule);
  assert.deepEqual([...html.matchAll(/<script src="([^"]+)"/g)].map(match=>match[1]),['/assets/config.js','/assets/core.js','/assets/taller-listas.js','/assets/taller.js']);assert.doesNotMatch(html,/<script>|\son[a-z]+=|style="/);
  for(const file of ['assets/taller.js','assets/taller-listas.js'])assert.doesNotMatch(read(file),/innerHTML|insertAdjacentHTML|document\.write|eval\(/);
});
test('cada campo tiene etiqueta y su aviso de error, y nada se repite',()=>{
  const html=read('taller.html'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);assert.equal(new Set(ids).size,ids.length);
  for(const [tag] of html.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)){
    const id=tag.match(/\bid="([^"]+)"/)[1],described=tag.match(/aria-describedby="([^"]+)"/)?.[1];
    assert.ok(html.includes('for="'+id+'"')||html.includes('<label class="chip">'+tag),id);if(id!=='day-date')assert.ok(ids.includes(described),id);
  }
});

test('sin sesión solo se ve el acceso; con el código se abre el día y la sesión queda en el aparato',async()=>{
  const p=await page({local:{},answers:{codigo:ok({request:'r'.repeat(43)}),entrar:ok({session:'n'.repeat(43)})}});
  assert.equal(p.view(),'entrar');assert.equal(p.calls.length,0);assert.equal(p.ids.refresh.hidden,true);
  p.ids.email.value=' duena@example.com ';await p.submit('email-form');assert.deepEqual(p.sent('codigo'),[{email:'duena@example.com'}]);assert.equal(p.ids['code-form'].hidden,false);assert.doesNotMatch(p.text('code-form'),/duena/);
  p.ids.code.value='123 456';await p.submit('code-form');assert.deepEqual(p.sent('entrar'),[{request:'r'.repeat(43),code:'123456'}]);
  assert.equal(p.view(),'dia');assert.equal(p.local[SESSION],'n'.repeat(43));assert.equal(p.ids.code.value,'');
});
test('si el teléfono recarga la página al ir por el código, sigue esperando el código',async()=>{
  const answers={codigo:ok({request:'r'.repeat(43)}),entrar:{status:400,body:{error:'El código no coincide o ya venció.',code:'wrong_code'}}};
  const first=await page({local:{},answers});first.ids.email.value='duena@example.com';await first.submit('email-form');
  const again=await page({local:{},session:first.session,answers});assert.equal(again.ids['code-form'].hidden,false);assert.equal(again.ids['email-form'].hidden,true);
  again.ids.code.value='000000';await again.submit('code-form');assert.match(again.text('code-error'),/no coincide/);await again.click('code-again');assert.equal(again.ids['email-form'].hidden,false);
});
test('con el servidor apagado o sin señal se dice cuál de las dos es',async()=>{
  const off=await page({answers:{dia:{status:404,body:{error:'No encontrado.'}}}});assert.match(off.bad(),/taller no está encendido/);
  const offline=await page({answers:{dia:null}});assert.match(offline.bad(),/No hay señal/);
  const down=await page({answers:{dia:{status:500,body:{}}}});assert.match(down.bad(),/no responde/);
});
test('una sesión vencida limpia la pantalla y conserva lo que se estaba escribiendo',async()=>{
  let valid=true;const p=await page({answers:{dia:body=>valid?ok(dayOf(body.date||DAY,[order()])):{status:401,body:{error:'Tu sesión terminó.',code:'session'}}}});
  await fillNew(p);valid=false;await p.emit('document:visibilitychange');await p.ids.refresh.fire('click');await p.settle();
  assert.equal(p.view(),'entrar');assert.match(p.bad(),/sesión terminó/);assert.equal(p.local[SESSION],undefined);assert.equal(p.text('day-orders'),'');assert.equal(p.ids.name.value,'');assert.match(p.session[STATE],/Lucía Ramos/);
});
test('salir pide confirmación, borra lo guardado en el aparato y puede cerrar todos',async()=>{
  for(const [button,everywhere] of [['leave',undefined],['leave-all',true]]){
    const p=await page({answers:{salir:ok({ok:true})}});await p.click('new-order');await p.type('name','Lucía');p.history.back();await p.settle();
    const wait=p.ids[button].fire('click');await p.settle();assert.equal(p.sent('salir').length,0);await p.click('confirm-yes');await wait;
    assert.equal(p.view(),'entrar');assert.deepEqual(p.sent('salir'),[{session:'s'.repeat(43),...(everywhere?{everywhere}:{})}]);assert.equal(p.local[SESSION],undefined);assert.equal(p.session[STATE],undefined);
  }
});

test('el día muestra cupo, trabajo y saldos, y cada pedido con lo que debe y lo que le falta',async()=>{
  const p=await page({orders:[order(),order({order:'AL-270208-PAGE',page:true,origin:'Página',label:'Pagado',name:'Ana López',balanceCents:0,paidCents:59900,totalCents:59900}),order({order:'AL-270208-NOPE',stage:'sin_anticipo',label:'Sin anticipo',name:'Irene',paidCents:0,balanceCents:79900,totalCents:79900,missing:['dirección','teléfono']})]});
  assert.equal(p.text('dia-title'),'Domingo 14 de febrero');
  const [one,two,three]=p.ids['day-slots'].children.map(node=>node.textContent);assert.match(one,/9:00–13:00.*0 de 25/);assert.match(two,/13:00–17:00.*18 de 25/);assert.match(three,/17:00–20:00.*15 de 15.*Lleno/);assert.equal(p.ids['day-slots'].children.length,3,'sin flexibles no se muestra ese renglón');
  assert.match(p.text('day-sums'),/Por armar33 ramos/);assert.match(p.text('day-sums'),/Por entregar3 pedidos/);assert.match(p.text('day-sums'),/Saldos pendientes\$898/);
  const rows=p.ids['day-orders'].all().filter(node=>node.attributes.class==='order').map(node=>node.textContent);
  assert.match(rows[0],/2 × Ramo Mediano.*Lucía Ramos · Coyoacán.*Por armar.*Debe \$898/);assert.match(rows[1],/Ana López.*Por armar.*Pagado/);assert.doesNotMatch(rows[1],/Debe/);assert.match(rows[2],/Sin anticipo.*Falta: dirección y teléfono.*Total \$799/);
});
test('cupos raros: pasado, cerrado, sin límite y flexibles',async()=>{
  const p=await page({day:{slots:[slot('09-13',27,25),slot('13-17',0,0),slot('17-20',3,null),slot('flexible',4,null,[order({time:'flexible'})])]}});
  const texts=p.ids['day-slots'].children.map(node=>node.textContent);assert.match(texts[0],/27 de 25.*2 de más/);assert.match(texts[1],/Cerrado/);assert.match(texts[2],/3 ramos/);assert.match(texts[3],/flexible.*4 ramos/i);
});
test('avisos de la hoja, fechas que no se entienden y cancelados quedan a la vista',async()=>{
  const p=await page({orders:[],day:{trouble:['Faltan columnas en la pestaña Pedidos: Origen.'],loose:[order({name:'Sin Fecha',date:'',dateText:'el domingo'})],cancelled:[order({name:'Se Canceló',stage:'cancelado',label:'Cancelado',balanceCents:0})]}});
  assert.match(p.text('day-trouble'),/Faltan columnas/);assert.match(p.text('day-orders'),/no se entiende.*Sin Fecha.*«el domingo»/);assert.match(p.text('day-orders'),/Cancelados \(1\).*Se Canceló/);
});
test('cambiar de día pide ese día, y si dos respuestas se cruzan gana la última',async()=>{
  const waiting=[];let hold=false;const p=await page({answers:{dia:body=>hold?new Promise(resolve=>waiting.push(()=>resolve(ok(dayOf(body.date,[]))))):ok(dayOf(body.date||DAY,[order()]))}});
  await p.click('day-after');assert.equal(p.sent('dia').at(-1).date,'2027-02-15');
  hold=true;const one=p.ids['day-before'].fire('click'),two=p.ids['day-before'].fire('click');await p.settle();assert.equal(p.sent('dia').at(-1).date,'2027-02-13');
  waiting[1]();await two;waiting[0]();await one;await p.settle();assert.equal(p.ids['day-date'].value,'2027-02-13');
  hold=false;await p.click('day-today');assert.equal(p.ids['day-date'].value,TODAY);assert.equal(p.ids['day-today'].hidden,true);
});

test('anotar con anticipo envía lo obligatorio y abre el pedido; Atrás regresa al día',async()=>{
  const p=await page({answers:{guardar:body=>ok({order:order({name:body.item.name})})}});await fillNew(p);
  assert.equal(p.ids.date.value,DAY,'propone el día que se estaba viendo');assert.match(p.text('time-13-17-room'),/18 de 25/);assert.match(p.text('time-17-20-room'),/lleno/);
  assert.equal(p.ids.total.value,'1198','el total sugerido viene del servidor');await p.type('deposit','$500');await p.choose('method','efectivo');
  await p.submit('order-form');const [body]=p.sent('guardar');assert.match(body.request,/^[A-Za-z0-9_-]{20,64}$/);
  assert.deepEqual({...body,request:0},{session:'s'.repeat(43),request:0,item:{items:[{name:'Ramo Mediano',quantity:2}],totalCents:119800,date:DAY,time:'13-17',name:'Lucía Ramos',pickup:true,origin:'WhatsApp'},payment:{cents:50000,method:'efectivo'}});
  assert.equal(p.view(),'pedido');assert.match(p.good(),/guardado/);assert.equal(p.bad(),'');
  p.history.back();await p.settle();assert.equal(p.view(),'dia');assert.equal(p.text('new-order'),'Anotar pedido');
});
test('lo que falta se señala en su campo, sin enviar nada',async()=>{
  const p=await page();await p.click('new-order');await p.type('deposit','100');await p.submit('order-form');
  for(const id of ['items','time','pickup','name','total','method'])assert.ok(p.text(id+'-error'),id);assert.equal(p.text('date-error'),'');assert.equal(p.sent('guardar').length,0);
  await p.type('name','Lucía');assert.equal(p.text('name-error'),'');assert.ok(p.text('time-error'));
  for(const [typed,wrong] of [['1,398',false],['1398.50',false],['$ 1 398',false],['mil',true],['1,39',true],['12.345',true],['0',true],['-5',true]]){await p.type('total',typed);await p.submit('order-form');assert.equal(Boolean(p.text('total-error')),wrong,typed);}
});
test('sin señal conserva lo escrito y el reintento lleva el mismo identificador',async()=>{
  let up=false;const p=await page({answers:{guardar:()=>up?ok({order:order(),repeated:true}):null}});await fillNew(p);await p.submit('order-form');
  assert.equal(p.view(),'anotar');assert.match(p.bad(),/No hay señal/);assert.equal(p.ids.name.value,'Lucía Ramos');assert.equal(p.ids['form-submit'].disabled,false);
  up=true;await p.type('name','Lucía R.');await p.submit('order-form');const [one,two]=p.sent('guardar');assert.equal(one.request,two.request);assert.equal(two.item.name,'Lucía R.');
  assert.match(p.good(),/ya se había guardado/);await p.click('back');await p.click('new-order');assert.equal(p.ids.name.value,'');await fillNew(p);await p.submit('order-form');assert.notEqual(p.sent('guardar')[2].request,one.request,'un pedido nuevo lleva otro');
});
test('tocar dos veces Guardar envía una sola vez',async()=>{
  let finish;const p=await page({answers:{guardar:()=>new Promise(resolve=>{finish=()=>resolve(ok({order:order()}));})}});await fillNew(p);
  const one=p.ids['order-form'].fire('submit'),two=p.ids['order-form'].fire('submit');await p.settle();assert.equal(p.sent('guardar').length,1);finish();await one;await two;
});
test('si no hay lugar pregunta con números, y solo entonces guarda de todos modos',async()=>{
  const p=await page({answers:{guardar:body=>body.force?ok({order:order()}):{status:409,body:{error:'x',code:'full',full:{reason:'horario_lleno',used:24,limit:25}}}}});await fillNew(p);
  let {wait}=await p.submit('order-form');assert.equal(p.ids.confirm.open,true);assert.match(p.text('confirm-text'),/24 de 25 ramos/);await p.click('confirm-no');await wait;
  assert.equal(p.sent('guardar').length,1);assert.equal(p.view(),'anotar');({wait}=await p.submit('order-form'));await p.click('confirm-yes');await wait;
  const bodies=p.sent('guardar');assert.deepEqual(bodies.map(body=>body.force),[undefined,undefined,true]);assert.equal(new Set(bodies.map(body=>body.request)).size,1);assert.equal(p.view(),'pedido');
});
test('cada motivo de falta de lugar se explica',async()=>{
  for(const [full,expected] of [[{reason:'cerrado',used:null,limit:null},/sin entregas/],[{reason:'pedidos',used:30,limit:30},/30 de 30 pedidos/],[{reason:'lleno',used:64,limit:65},/64 de 65 ramos/],[{reason:'horario_lleno',used:0,limit:0},/cerrado/],[{reason:'sin_reglas',used:null,limit:null},/No pude leer el cupo/]]){
    const p=await page({answers:{guardar:{status:409,body:{code:'full',full}}}});await fillNew(p);await p.submit('order-form');assert.match(p.text('confirm-text'),expected);assert.doesNotMatch(p.text('confirm-text'),/null|undefined/);
  }
});
test('el total sugerido no pisa uno escrito a mano, se puede usar con un toque y se borra si deja de valer',async()=>{
  let answer={totalCents:119800,productsCents:119800,shippingCents:0,unpriced:[],season:null};const p=await page({answers:{total:()=>ok(answer)}});await fillNew(p);assert.equal(p.ids.total.value,'1198');
  answer={totalCents:null,productsCents:59900,shippingCents:0,unpriced:['Ramo de 50 rosas'],season:null};await p.click('items-add');await p.item(1,'Ramo de 50 rosas',1,true);
  assert.equal(p.ids.total.value,'','un total que ya no corresponde no se queda');assert.match(p.text('total-hint'),/Ramo de 50 rosas.*Escribe el total/);
  await p.type('total','2000');answer={totalCents:139800,productsCents:119800,shippingCents:20000,unpriced:[],season:{name:'San Valentín',from:'2027-02-08',to:'2027-02-16',priced:true}};await p.type('date','2027-02-15');
  assert.equal(p.ids.total.value,'2000');assert.match(p.text('total-hint'),/\$1,398.*ramos \$1,198.*envío \$200.*San Valentín/);assert.equal(p.ids['total-use'].hidden,false);await p.click('total-use');assert.equal(p.ids.total.value,'1398');
  answer={totalCents:null,productsCents:null,shippingCents:0,unpriced:[],season:{name:'Primavera',from:'2027-03-21',to:'2027-03-21',priced:false}};await p.type('date','2027-03-21');assert.equal(p.ids.total.value,'');assert.match(p.text('total-hint'),/Primavera.*sin precio/);
});
test('zonas: conocida, otra con su costo, o recoge; cada una muestra solo lo suyo',async()=>{
  const p=await page({answers:{guardar:ok({order:order()})}});await fillNew(p);assert.equal(p.ids['zone-group'].hidden,true);assert.equal(p.ids['address-group'].hidden,true);
  await p.choose('pickup','domicilio');assert.equal(p.ids['zone-group'].hidden,false);assert.equal(p.ids['other-zone-box'].hidden,true);
  await p.type('zone','Coyoacán');assert.deepEqual([p.sent('total').at(-1).zone,p.sent('total').at(-1).pickup],['Coyoacán',false]);
  await p.type('zone','__otra');assert.equal(p.ids['other-zone-box'].hidden,false);await p.type('other-zone','Toluca');await p.type('shipping','450');await p.submit('order-form');
  const {item}=p.sent('guardar')[0];assert.deepEqual([item.zone,item.shippingCents,item.pickup],['Toluca',45000,false]);
});
test('lo que rechaza el servidor se señala en su campo, aunque esté en «Más datos»',async()=>{
  const p=await page({answers:{guardar:{status:400,body:{error:'Escribe el teléfono con 10 números.',code:'phone'}}}});await fillNew(p);await p.type('phone','123');p.ids.more.open=false;await p.submit('order-form');
  assert.match(p.text('phone-error'),/10 números/);assert.equal(p.ids.more.open,true);assert.equal(p.focused(),p.ids.phone);
});
test('si el teléfono cierra la pestaña a medias, al volver sigue ahí lo escrito',async()=>{
  const answers={guardar:ok({order:order()})},first=await page({answers});await fillNew(first);await first.type('address','Calle 5');const kept=json(first.session);
  const again=await page({answers,session:first.session,visit:{view:'anotar',mode:'nuevo'}});assert.equal(again.view(),'anotar');assert.equal(again.ids.name.value,'Lucía Ramos');assert.equal(again.ids['time-13-17'].checked,true);assert.equal(again.ids.address.value,'Calle 5');
  await again.submit('order-form');assert.deepEqual(again.sent('guardar')[0].item.items,[{name:'Ramo Mediano',quantity:2}]);
  const fresh=await page({session:kept});assert.equal(fresh.view(),'dia');assert.equal(fresh.text('new-order'),'Seguir con el pedido a medias');
  await fresh.click('new-order');const wait=fresh.ids['form-discard'].fire('click');await fresh.settle();await fresh.click('confirm-yes');await wait;assert.equal(fresh.ids.name.value,'');
});

test('registrar un pago manda su propio identificador y lo repite si se perdió la respuesta',async()=>{
  let up=false;const p=await page({answers:{abono:()=>up?ok({order:order({balanceCents:0,paidCents:139800,label:'Pagado',status:'pagado'})}):null}});await p.openOrder();assert.equal(p.view(),'pedido');
  assert.match(p.text('pedido-money'),/Total\$1,398.*Abonado\$500.*Saldo\$898/);assert.match(p.text('pedido-payments'),/\$500.*efectivo/);
  await p.submit('pay-form');assert.ok(p.text('pay-amount-error'));await p.click('pay-all');assert.equal(p.ids['pay-amount'].value,'898');await p.submit('pay-form');assert.ok(p.text('pay-method-error'));
  await p.choose('pay-method','transferencia');await p.submit('pay-form');assert.match(p.bad(),/No hay señal/);assert.equal(p.ids['pay-amount'].value,'898');up=true;await p.submit('pay-form');
  const [one,two]=p.sent('abono');assert.deepEqual(one,two);assert.deepEqual([one.order,one.cents,one.method],['AL-270208-ABCD',89800,'transferencia']);
  assert.equal(p.ids['pay-box'].hidden,true,'sin saldo ya no se pide nada');assert.match(p.good(),/Pago guardado/);
});
test('si el pago se guardó pero el día no se pudo actualizar, no parece que falló',async()=>{
  let up=true;const p=await page({answers:{dia:body=>up?ok(dayOf(body.date||DAY,[order()])):null,abono:()=>{up=false;return ok({order:order({paidCents:60000,balanceCents:79800})});}}});await p.openOrder();
  p.ids['pay-amount'].value='100';await p.choose('pay-method','efectivo');await p.submit('pay-form');assert.match(p.good(),/Pago guardado/);assert.equal(p.bad(),'');assert.match(p.text('pedido-money'),/Saldo\$798/);
});
test('el estado cambia con un toque y cancelar pide confirmación',async()=>{
  const p=await page({answers:{estado:body=>ok({order:order({stage:body.status,label:body.status})})}});await p.openOrder();
  const step=text=>p.ids['pedido-steps'].button(text);assert.equal(step('Por armar').getAttribute('aria-pressed'),'true');await p.click(step('Listo'));assert.equal(step('Listo').getAttribute('aria-pressed'),'true');assert.deepEqual(p.sent('estado').map(body=>body.status),['listo']);
  let wait=p.ids['pedido-cancel'].fire('click');await p.settle();assert.match(p.text('confirm-text'),/Cancelar.*\$500/);await p.click('confirm-no');await wait;assert.equal(p.sent('estado').length,1);
  wait=p.ids['pedido-cancel'].fire('click');await p.settle();await p.click('confirm-yes');await wait;assert.equal(p.sent('estado')[1].status,'cancelado');assert.equal(p.ids['pedido-revive'].hidden,false);assert.equal(p.ids['pedido-cancel'].hidden,true);
  await p.click('pedido-revive');assert.equal(p.sent('estado')[2].status,'armar');
});
test('corregir manda solo lo que cambió, y sin cambios no manda nada',async()=>{
  const p=await page({answers:{corregir:body=>ok({order:order({address:body.changes.address||'Calle 5'})})}});await p.openOrder();await p.click('pedido-edit');
  assert.equal(p.view(),'anotar');assert.equal(p.ids.total.value,'1398');assert.equal(p.ids.zone.value,'Coyoacán');assert.equal(p.ids.phone.value,'5512345678');assert.equal(p.ids['deposit-group'].hidden,true);assert.equal(p.ids.more.open,true);
  await p.submit('order-form');assert.equal(p.sent('corregir').length,0);assert.equal(p.view(),'pedido');
  await p.click('pedido-edit');await p.type('address','Calle 6, Centro');await p.choose('time','09-13');await p.submit('order-form');
  assert.deepEqual(p.sent('corregir'),[{session:'s'.repeat(43),order:'AL-270208-ABCD',changes:{time:'09-13',address:'Calle 6, Centro'}}]);assert.equal(p.view(),'pedido');assert.match(p.text('pedido-details'),/Calle 6/);
  p.history.back();await p.settle();assert.equal(p.view(),'dia','Atrás no vuelve a pasar por el formulario');
});
test('al corregir, pasar a una zona de la lista o a recoger manda lo necesario para recalcular el envío',async()=>{
  const p=await page({orders:[order({zone:'Toluca',shippingCents:45000})],answers:{corregir:ok({order:order()})}});await p.openOrder();await p.click('pedido-edit');
  assert.deepEqual([p.ids.zone.value,p.ids['other-zone'].value,p.ids.shipping.value],['__otra','Toluca','450']);await p.type('shipping','');await p.submit('order-form');assert.deepEqual(p.sent('corregir')[0].changes,{shippingCents:0});
  await p.click('pedido-edit');await p.choose('pickup','recoge');await p.submit('order-form');const {changes}=p.sent('corregir')[1];assert.equal(changes.pickup,true);
});
test('un pedido de la página solo deja cambiar fecha, horario y estado; uno en verificación, nada',async()=>{
  const bought=order({page:true,origin:'Página',label:'Pagado',email:'ana@example.com',balanceCents:0,paidCents:139800,payments:[]}),p=await page({orders:[bought,order({order:'AL-270208-WAIT',page:true,stage:'verificando',label:'Verificando pago',balanceCents:0})],answers:{corregir:ok({order:bought})}});
  await p.openOrder();assert.equal(p.ids['pay-box'].hidden,true);assert.match(p.text('pedido-money'),/Pagado en la página/);await p.click('pedido-edit');
  for(const id of ['items-box','name-box','money-group','more','pickup-box','zone-group','stems-box'])assert.equal(p.ids[id].hidden,true,id);assert.equal(p.ids['date-box'].hidden,false);
  await p.choose('time','17-20');await p.submit('order-form');assert.deepEqual(p.sent('corregir')[0].changes,{time:'17-20'});
  p.history.back();await p.settle();await p.openOrder(1);assert.equal(p.ids['pedido-edit'].hidden,true);assert.equal(p.ids['pedido-cancel'].hidden,true);assert.equal(p.text('pedido-steps'),'');assert.match(p.text('pedido-step-note'),/verificando/i);
});
test('al volver a la pestaña el día se actualiza solo, sin tocar lo que se está escribiendo',async()=>{
  const p=await page(),before=p.sent('dia').length;await p.emit('document:visibilitychange');await p.settle();assert.equal(p.sent('dia').length,before+1);
  await fillNew(p);await p.emit('document:visibilitychange');await p.settle();assert.equal(p.view(),'anotar');assert.equal(p.ids.name.value,'Lucía Ramos');
});
test('en cada pago se ve quién lo cobró, si no fue el propietario',async()=>{
  const paid=by=>({when:'2027-02-14 14:05:33',cents:50000,method:'efectivo',by}),p=await page({orders:[order({payments:[paid('Propietario'),paid('Beto')]})]});await p.openOrder();
  assert.deepEqual(p.ids['pedido-payments'].children.map(node=>/cobró (.+)$/.exec(node.textContent)?.[1]),[undefined,'Beto']);
});
