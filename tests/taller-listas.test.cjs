// Taller: armar, repartir, flor y accesos en el teléfono, y la entrada con enlace.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {open}=require('./fixtures/mini-dom.cjs'),core=require('../assets/core.js');
const json=value=>JSON.parse(JSON.stringify(value)),TODAY='2027-02-13',DAY='2027-02-14',SESSION='aurea-taller-sesion',ROLE='aurea-taller-funcion',API='/api/taller/',KEY='a.'+'k'.repeat(43),OWNER='s'.repeat(43);
const ok=body=>({status:200,body}),label=date=>core.dayName(date)+' de 2027',head=(date,extra={})=>({date,label:label(date),today:TODAY,first:TODAY,last:'2027-02-15',loose:0,...extra});
const items=[{quantity:2,name:'Bouquet de Rosas Rojas',image:'resources/bouquet-roses.jpg'}];
const maker=(extra={})=>({order:'AL-270201-AAAA',stage:'armar',items,stems:'',dedication:'Feliz día\nmamá',notes:'Moño rojo',...extra});
const carrier=(extra={})=>({order:'AL-270201-AAAA',stage:'listo',items,notes:'Tocar arriba',name:'Nora',phone:'+525500000006',recipient:'Elena',zone:'Coyoacán',address:'Calle 8 & 9, C.P. 04100',balanceCents:89800,missing:[],...extra});
const totals=orders=>orders.filter(({stage})=>stage==='armar').flatMap(order=>order.items).reduce((sum,{quantity})=>sum+quantity,0);
const makeView=(date,orders)=>head(date,{slots:[{time:'09-13',label:'9:00–13:00',toMake:totals(orders),bouquets:[{name:'Bouquet de Rosas Rojas',quantity:totals(orders)}],orders},{time:'13-17',label:'13:00–17:00',toMake:0,bouquets:[],orders:[]}]});
const carryView=(date,orders)=>head(date,{slots:[{time:'09-13',label:'9:00–13:00',toDeliver:orders.filter(({stage})=>stage!=='entregado').length,zones:orders.length?[...new Set(orders.map(({zone})=>zone))].map(zone=>({zone,orders:orders.filter(order=>order.zone===zone)})):[]}]});
const flowers=(from,to,extra={})=>({from,to,today:TODAY,first:TODAY,last:'2027-02-15',loose:0,checking:0,total:3,bouquets:[{name:'Bouquet de Rosas Rojas',quantity:3}],stems:[{flower:'rosa roja',count:72}],unknown:[],...extra});

async function page({role='armar',session=OWNER,orders=[],answers={},local,tab={},url='https://aurealidiaflorist.com/taller.html',window={}}={}){
  const shelf={orders},step=body=>{const order=shelf.orders.find(entry=>entry.order===body.order);Object.assign(order,{stage:body.to,...(body.payment?{balanceCents:0}:{})});return ok({order:body.order,stage:body.to});};
  const responses={armar:body=>ok(makeView(body.date||TODAY,shelf.orders)),repartir:body=>ok(carryView(body.date||TODAY,shelf.orders)),flor:({from,to})=>ok(flowers(from,to)),accesos:()=>ok({helpers:[]}),avance:step,salir:()=>ok({ok:true}),
    dia:body=>ok({date:body.date||TODAY,label:label(body.date||TODAY),today:TODAY,slots:[],usage:{orders:0,max:null,total:0,limit:null},pendingCents:0,cancelled:[],loose:[],products:[],zones:[],trouble:[]}),...answers};
  const p=open({html:'taller.html',scripts:['assets/taller-listas.js','assets/taller.js'],url,session:tab,catalog:window,local:local||(role==='propietario'?{[SESSION]:session}:{[SESSION]:KEY,[ROLE]:role}),
    responses:Object.fromEntries(Object.entries(responses).map(([name,answer])=>[API+name,typeof answer==='function'?body=>json2(answer(body)):answer]))});
  const settle=async()=>{for(let turn=0;turn<8;turn++)await new Promise(resolve=>setImmediate(resolve));};
  const starting=p.ready();await settle();
  const buttons=id=>p.ids[id].all().filter(node=>['BUTTON','A'].includes(node.tagName));
  const tap=async(target,text,index=0)=>{const node=text===undefined?(typeof target==='string'?p.ids[target]:target):buttons(target).filter(entry=>entry.textContent===text)[index];assert.ok(node,'existe '+(text||target));const wait=node.fire('click');await settle();return {wait,node};};
  const view=()=>['entrar','fuera','dia','pedido','anotar','armar','repartir','flor','accesos'].filter(id=>!p.ids[id].hidden).join();
  const sent=name=>p.calls.filter(call=>call.path===API+name).map(({body})=>json(body));
  return Object.assign(p,{starting,settle,shelf,tap,view,sent,buttons,tabs:()=>p.ids.tabs.children.map(node=>node.textContent),text:id=>p.ids[id].textContent,bad:()=>p.ids.problem.textContent,good:()=>p.ids.done.textContent});
}
const json2=async answer=>{const value=await answer;return value?json(value):value;};
const pick=(p,name,value)=>{for(const node of Object.values(p.ids))if(node.attributes.name===name)node.checked=node.id===name+'-'+value;};

test('cada quien ve solo sus partes, y el propietario todas',async()=>{
  const seen={armar:['Armar','Flor'],repartir:['Repartir'],propietario:['Día','Armar','Repartir','Flor','Accesos']};
  for(const [role,tabs] of Object.entries(seen)){
    const p=await page({role});assert.deepEqual(p.tabs(),tabs,role);assert.equal(p.view(),role==='propietario'?'dia':role);assert.equal(p.ids.tabs.hidden,role==='repartir','una sola parte no necesita pestañas');
    assert.equal(p.ids['leave-all'].hidden,role!=='propietario');assert.equal(p.sent('dia').length,role==='propietario'?1:0,'un ayudante nunca pide el día');
  }
  const p=await page({role:'propietario'});for(const [name,view] of [['Armar','armar'],['Repartir','repartir'],['Flor','flor'],['Accesos','accesos'],['Día','dia']]){await p.tap('tabs',name);assert.equal(p.view(),view);assert.equal(p.ids.when.hidden,['flor','accesos'].includes(view));}
  assert.equal(p.history.length,1,'cambiar de parte no llena el botón Atrás');
});
test('armar muestra ramo, foto, dedicatoria y notas; marcar listo lo pasa abajo y se puede deshacer',async()=>{
  const p=await page({orders:[maker(),maker({order:'AL-270201-BBBB',stage:'listo'})]}),text=()=>p.text('armar-list');
  assert.match(text(),/9:00–13:00 2 ramos por armar/);assert.doesNotMatch(text(),/13:00–17:00/);assert.match(text(),/2 × Bouquet de Rosas Rojas.*AL-270201-AAAA.*Feliz día\nmamá.*Moño rojo/s);assert.match(text(),/Listos \(1\)/);
  assert.ok(p.ids['armar-list'].find(node=>node.tagName==='IMG').attributes.src.includes('bouquet-roses'));
  await p.tap('armar-list','Listo');assert.deepEqual(p.sent('avance'),[{session:KEY,order:'AL-270201-AAAA',from:'armar',to:'listo'}]);assert.match(text(),/Todo listo.*Listos \(2\)/);assert.match(p.good(),/^Listo: 2 × Bouquet/);
  await p.tap('done','Deshacer');assert.deepEqual(p.sent('avance').at(-1),{session:KEY,order:'AL-270201-AAAA',from:'listo',to:'armar'});assert.match(text(),/2 ramos por armar/);assert.match(p.good(),/Regresó a «por armar»/);
  await p.tap('armar-list','Deshacer');assert.equal(p.sent('avance').at(-1).order,'AL-270201-BBBB','también desde la lista de listos');
});
test('se pueden marcar varios seguidos sin esperar, y tocar dos veces el mismo manda uno',async()=>{
  const waiting=[];const p=await page({orders:[maker(),maker({order:'AL-270201-BBBB'})],answers:{avance:body=>new Promise(resolve=>waiting.push(()=>resolve(ok({order:body.order,stage:body.to}))))}});
  await p.tap('armar-list','Listo',0);const first=p.buttons('armar-list').filter(node=>node.textContent==='Listo')[0];assert.equal(first.disabled,true);await p.tap(first);await p.tap('armar-list','Listo',1);
  assert.deepEqual(p.sent('avance').map(({order})=>order.slice(-4)),['AAAA','BBBB']);for(const go of waiting)go();await p.settle();
});
test('si otra persona ya lo cambió, o se fue la señal, se dice qué pasó y cómo está',async()=>{
  const moved=await page({orders:[maker()],answers:{avance:{status:409,body:{error:'x',code:'moved',stage:'en_camino'}}}});moved.shelf.orders[0].stage='en_camino';await moved.tap('armar-list','Listo');
  assert.match(moved.bad(),/Alguien más ya lo había cambiado: ahora está en camino/);assert.match(moved.text('armar-list'),/Listos \(1\).*En camino/s);
  const offline=await page({orders:[maker()],answers:{avance:null}});await offline.tap('armar-list','Listo');assert.match(offline.bad(),/no sé si quedó guardado.*no se repite/);assert.equal(offline.buttons('armar-list').find(node=>node.textContent==='Listo').disabled,false);assert.match(offline.text('armar-list'),/Moño rojo/);
  const gone=await page({orders:[maker()],answers:{avance:{status:404,body:{error:'x',code:'missing'}}}});await gone.tap('armar-list','Listo');assert.match(gone.bad(),/ya no está en tu lista/);
});
test('repartir muestra por zona a quién, dónde y cuánto cobrar, con mapa y llamada',async()=>{
  const p=await page({role:'repartir',orders:[carrier(),carrier({order:'AL-270201-BBBB',zone:'Tlalpan',balanceCents:0,phone:'55',recipient:'',address:' ',missing:['dirección']})]}),text=p.text('repartir-list');
  assert.match(text,/2 entregas.*Coyoacán.*Elena.*Calle 8 & 9.*Cobrar \$898.*Bouquet.*Tocar arriba.*Nora.*Tlalpan.*Nora.*Falta: dirección.*Pagado/s);assert.doesNotMatch(text,/edicatoria/);
  const links=p.buttons('repartir-list').filter(node=>node.tagName==='A');assert.deepEqual(links.map(node=>node.attributes.href),['https://www.google.com/maps/search/?api=1&query=Calle%208%20%26%209%2C%20C.P.%2004100%2C%20Coyoac%C3%A1n%2C%20M%C3%A9xico','tel:+525500000006']);assert.match(links[0].attributes.rel,/noreferrer/);
  assert.match(text,/Nora · 55/,'un teléfono que no se puede marcar se ve escrito');
});
test('al entregar con saldo pregunta si se cobró y cómo; «No me pagó» lo deja debiendo y se cobra después',async()=>{
  const p=await page({role:'repartir',orders:[carrier()]});await p.tap('repartir-list','Entregado');assert.equal(p.ids.cobro.open,true);assert.match(p.text('cobro-text'),/\$898.*Elena/);assert.equal(p.sent('avance').length,0);
  await p.tap('cobro-yes');assert.match(p.text('cobro-method-error'),/Elige cómo/);await p.tap('cobro-back');assert.equal(p.sent('avance').length,0);
  await p.tap('repartir-list','Entregado');await p.tap('cobro-no');assert.deepEqual(p.sent('avance'),[{session:KEY,order:'AL-270201-AAAA',from:'listo',to:'entregado',payment:null}]);assert.match(p.text('repartir-list'),/Todo entregado.*Entregados \(1\).*Quedó a deber \$898/s);
  await p.tap('repartir-list','Ya me pagó');pick(p,'cobro-method','transferencia');await p.tap('cobro-yes');assert.deepEqual(p.sent('avance').at(-1),{session:KEY,order:'AL-270201-AAAA',from:'en_camino',to:'entregado',payment:{cents:89800,method:'transferencia'}});assert.match(p.good(),/Cobro anotado: \$898/);assert.doesNotMatch(p.text('repartir-list'),/a deber/);
  await p.tap('repartir-list','Deshacer');assert.equal(p.sent('avance').at(-1).to,'en_camino');
});
test('en camino y entregado avanzan; llevarse uno que no está listo pide confirmar',async()=>{
  const p=await page({role:'repartir',orders:[carrier({balanceCents:0}),carrier({order:'AL-270201-BBBB',stage:'armar',balanceCents:0})]});
  await p.tap('repartir-list','En camino',0);assert.equal(p.sent('avance').at(-1).to,'en_camino');await p.tap('repartir-list','Entregado',0);assert.deepEqual([p.sent('avance').at(-1).from,p.sent('avance').at(-1).to],['en_camino','entregado']);assert.equal(p.ids.cobro.open,undefined,'sin saldo no pregunta');
  const before=p.sent('avance').length;await p.tap('repartir-list','En camino',0);assert.match(p.text('confirm-text'),/no está marcado como listo/);await p.tap('confirm-no');assert.equal(p.sent('avance').length,before);
  await p.tap('repartir-list','En camino',0);await p.tap('confirm-yes');assert.deepEqual([p.sent('avance').at(-1).order,p.sent('avance').at(-1).from],['AL-270201-BBBB','armar']);
});
test('si el saldo cambió mientras tanto, no se cobra la cantidad vieja',async()=>{
  const p=await page({role:'repartir',orders:[carrier()],answers:{avance:body=>({status:409,body:{error:'x',code:'balance',balanceCents:39800}})}});p.shelf.orders[0]=carrier({balanceCents:39800});
  await p.tap('repartir-list','Entregado');pick(p,'cobro-method','efectivo');await p.tap('cobro-yes');assert.match(p.bad(),/ahora son \$398/);assert.match(p.text('repartir-list'),/Cobrar \$398/);
});
test('la flor suma por días y pone aparte lo que no tiene receta',async()=>{
  const p=await page({answers:{flor:({from,to})=>ok(flowers(from,to,{checking:1,loose:2,unknown:[{name:'Ramo Mediano',quantity:4,wrong:true}]}))}});await p.tap('tabs','Flor');
  assert.match(p.text('flor-list'),/Rosa roja 72.*Sin receta.*Ramo Mediano la receta no se entiende4.*3 ramos por armar/s);assert.match(p.text('flor-notes'),/2 pedidos con una fecha.*banco confirme/s);assert.equal(p.ids['flor-to'].max,'2027-02-15');
  p.ids['flor-to'].value='2027-02-15';await p.ids['flor-to'].fire('change');await p.settle();assert.equal(p.sent('flor').at(-1).to,'2027-02-15');
  p.ids['flor-from'].value='2027-02-14';await p.ids['flor-from'].fire('change');await p.settle();
  p.ids['flor-to'].value='2027-02-12';await p.ids['flor-to'].fire('change');await p.settle();assert.deepEqual([p.sent('flor').at(-1).from,p.sent('flor').at(-1).to],['2027-02-12','2027-02-12'],'al revés, se queda con ese día');
  const none=await page({answers:{flor:({from,to})=>ok(flowers(from,to,{total:0,stems:[],bouquets:[]}))}});await none.tap('tabs','Flor');assert.match(none.text('flor-list'),/No hay ramos por armar/);
});
test('las fechas de un ayudante se quedan dentro de su acceso',async()=>{
  const p=await page();assert.equal(p.text('dia-title'),'Sábado 13 de febrero');assert.equal(p.ids['day-before'].disabled,true);await p.tap('day-after');await p.tap('day-after');assert.equal(p.ids['day-date'].value,'2027-02-15');assert.equal(p.ids['day-after'].disabled,true);assert.equal(p.ids['day-date'].max,'2027-02-15');
});
test('la pantalla se actualiza sola cada 45 segundos y no se redibuja si nada cambió',async t=>{
  t.mock.timers.enable({apis:['setInterval']});const p=await page({orders:[maker()]}),card=()=>p.ids['armar-list'].children[0],before=card();assert.match(p.text('fresh'),/^Actualizado a las /);
  t.mock.timers.tick(45000);await p.settle();assert.equal(p.sent('armar').length,2);assert.equal(card(),before,'igual: no se mueve nada');
  p.shelf.orders.push(maker({order:'AL-270201-CCCC'}));t.mock.timers.tick(45000);await p.settle();assert.match(card().textContent,/CCCC/);
  p.document.visibilityState='hidden';t.mock.timers.tick(45000);await p.settle();assert.equal(p.sent('armar').length,3,'con la pantalla apagada no pregunta');
});
test('sin señal la lista se queda y se dice de qué hora es; otra fecha que no abrió no engaña',async()=>{
  let signal=true;const p=await page({orders:[maker()],answers:{armar:body=>signal?ok(makeView(body.date||TODAY,[maker()])):null}});signal=false;
  await p.emit('document:visibilitychange');await p.settle();assert.match(p.text('fresh'),/Sin conexión.*Esto es de las/);assert.equal(p.bad(),'');assert.match(p.text('armar-list'),/Moño rojo/);
  await p.tap('day-after');assert.match(p.bad(),/No hay señal/);assert.equal(p.ids['day-date'].value,TODAY,'la fecha vuelve a la que está en pantalla');
});

test('el enlace entra, se quita de la barra y abre la parte que toca',async()=>{
  const p=await page({local:{},url:'https://aurealidiaflorist.com/taller.html#repartir='+KEY});assert.equal(p.view(),'repartir');assert.equal(p.location.hash,'');assert.deepEqual([p.local[SESSION],p.local[ROLE]],[KEY,'repartir']);assert.equal(p.sent('repartir')[0].session,KEY);
});
test('un enlace cortado, vencido o quitado explica qué hacer y no ofrece el correo como primera opción',async()=>{
  const cut=await page({local:{},url:'https://aurealidiaflorist.com/taller.html#armar=a.kkk'});assert.equal(cut.view(),'fuera');assert.match(cut.text('fuera-title'),/incompleto/);assert.equal(cut.calls.length,0);assert.equal(cut.location.hash,'');
  let valid=true;const p=await page({orders:[maker()],answers:{armar:body=>valid?ok(makeView(TODAY,[maker()])):{status:401,body:{error:'x',code:'session'}}}});valid=false;await p.tap('refresh');
  assert.equal(p.view(),'fuera');assert.match(p.text('fuera-title'),/Tu acceso terminó/);assert.equal(p.text('armar-list'),'');assert.equal(p.local[SESSION],undefined);
  const later=await page({local:p.local});assert.equal(later.view(),'fuera');assert.match(later.text('fuera-text'),/enlace que te mandaron/);await later.tap('fuera-owner');assert.equal(later.view(),'entrar');assert.equal(later.local[ROLE],undefined);
});
test('abrir un enlace de ayudante donde está el propietario pregunta antes de cerrar su sesión',async()=>{
  const url='https://aurealidiaflorist.com/taller.html#armar='+KEY,stay=await page({role:'propietario',url});assert.match(stay.text('confirm-text'),/sesión del negocio/);assert.equal(stay.calls.length,0);await stay.tap('confirm-no');await stay.starting;
  assert.equal(stay.view(),'dia');assert.equal(stay.local[SESSION],OWNER);assert.equal(stay.location.hash,'');
  const change=await page({role:'propietario',url});await change.tap('confirm-yes');await change.starting;assert.equal(change.view(),'armar');assert.equal(change.local[SESSION],KEY);assert.deepEqual(change.sent('salir'),[{session:OWNER}]);
  const again=await page({url});assert.equal(again.view(),'armar','abrir de nuevo su propio enlace no pregunta');
});
test('crear un acceso muestra el enlace una vez, se copia o comparte, y quitar pide confirmar',async()=>{
  const copied=[],shared=[],helpers=[];const p=await page({role:'propietario',window:{navigator:{clipboard:{writeText:async text=>{copied.push(text);}},share:async data=>{shared.push(data);}}},
    answers:{accesos:()=>ok({helpers}),acceso:({name,role,until})=>{const helper={id:'f'.repeat(64),name,role,until};helpers.push(helper);return ok({helper,key:KEY});},quitar:()=>{helpers.length=0;return ok({ok:true});}}});
  await p.tap('tabs','Accesos');assert.match(p.text('access-list'),/Todavía no hay nadie/);await p.ids['access-form'].fire('submit');assert.match(p.text('access-name-error'),/nombre/);assert.match(p.text('access-role-error'),/Elige/);assert.equal(p.sent('acceso').length,0);
  p.ids['access-name'].value=' Ana ';pick(p,'access-role','armar');p.ids['access-until'].value='2027-02-15';await p.ids['access-form'].fire('submit');await p.settle();
  assert.deepEqual(p.sent('acceso'),[{session:OWNER,name:'Ana',role:'armar',until:'2027-02-15'}]);assert.equal(p.ids['access-link'].value,'https://aurealidiaflorist.com/taller.html#armar='+KEY);assert.match(p.text('access-list'),/Ana Arma · hasta el lunes 15 de febrero/);
  await p.tap('access-copy');assert.match(copied[0],/^Ana, .*#armar=a\.k+$/);await p.tap('access-share');assert.match(shared[0].url,/#armar=/);
  await p.tap('tabs','Armar');await p.tap('tabs','Accesos');assert.equal(p.ids['access-new'].hidden,true);assert.equal(p.ids['access-link'].value,'');
  await p.tap('access-list','Quitar');assert.equal(p.sent('quitar').length,0);await p.tap('confirm-yes');assert.deepEqual(p.sent('quitar'),[{session:OWNER,id:'f'.repeat(64)}]);assert.match(p.text('access-list'),/Todavía no hay nadie/);assert.match(p.good(),/Se quitó el acceso de Ana/);
});
test('lo que mandó el servidor se escribe como texto y una foto que no abre se quita',async()=>{
  const p=await page({orders:[maker({items:[{quantity:1,name:'<img src=x onerror=alert(1)>',image:'https://otro.example/foto.jpg'}]})]});assert.match(p.text('armar-list'),/<img src=x/);const photo=()=>p.ids['armar-list'].find(node=>node.tagName==='IMG');await photo().fire('error');assert.equal(photo(),undefined,'la política de la página solo deja cargar fotos propias y de Cloudinary');
});
test('tocar un horario baja hasta él sin llenar el historial, y Atrás desde un pedido siempre regresa al día',async()=>{
  const row={order:'AL-270201-AAAA',page:false,origin:'WhatsApp',stage:'armar',status:'apartado',label:'Apartado',items:[{quantity:1,name:'Ramo'}],bouquets:1,stems:'',date:TODAY,dateText:TODAY,time:'13-17',name:'Nora',phone:'',email:'',recipient:'',pickup:true,zone:'',address:'',dedication:'',notes:'',totalCents:100,shippingCents:0,paidCents:100,balanceCents:0,payments:[],receipt:'',missing:[]};
  const p=await page({role:'propietario',answers:{dia:()=>ok({date:TODAY,label:label(TODAY),today:TODAY,slots:[{time:'13-17',label:'13:00–17:00',used:1,limit:null,toMake:1,toDeliver:1,orders:[row]}],usage:{orders:1,max:null,total:1,limit:null},pendingCents:0,cancelled:[],loose:[],products:[],zones:[],trouble:[]})}});
  let stopped=0;await p.ids['day-slots'].find(node=>node.tagName==='A').fire('click',{preventDefault(){stopped++;}});assert.equal(stopped,1);assert.equal(p.history.length,1);
  p.history.pushState(null,'');await p.ids['day-orders'].find(node=>node.attributes.class==='order').fire('click');assert.equal(p.view(),'pedido');p.history.back();await p.settle();assert.equal(p.view(),'dia');
});
test('tocar la pestaña en la que ya se está la actualiza',async()=>{
  const p=await page({orders:[maker()]}),before=p.sent('armar').length;await p.tap('tabs','Armar');assert.equal(p.sent('armar').length,before+1);assert.equal(p.view(),'armar');
});

test('la flor de hoy sigue siendo la de hoy aunque el teléfono se quede abierto de un día para otro',async()=>{
  const shelf={today:TODAY},flor=({from,to})=>ok({...flowers(from,to),today:shelf.today}),armar=body=>ok({...makeView(body.date||shelf.today,[]),today:shelf.today}),saved=p=>JSON.parse(p.session['aurea-taller-v1']);
  const p=await page({answers:{flor,armar}});
  await p.tap('tabs','Flor');p.ids['flor-from'].value=p.ids['flor-to'].value=TODAY;await p.ids['flor-to'].fire('change');await p.settle();assert.equal(p.sent('flor').at(-1).to,TODAY);
  assert.ok(!saved(p).flor,'el día de hoy no se guarda como fecha fija');
  p.ids['flor-to'].value=DAY;await p.ids['flor-to'].fire('change');await p.settle();assert.deepEqual(saved(p).flor,{from:TODAY,to:DAY},'un rango elegido sí');
  const old=await page({answers:{flor,armar},tab:{'aurea-taller-v1':JSON.stringify({flor:{from:'2026-02-13',to:'2026-02-14'}})}});await old.tap('tabs','Flor');
  assert.ok(old.sent('flor')[0].from>='2027-01-01','un rango que ya pasó no se vuelve a abrir');
});
