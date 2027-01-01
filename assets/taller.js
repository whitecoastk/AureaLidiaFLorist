// Taller: el día de trabajo y los pedidos anotados por el propietario, pensado para el teléfono.
// Quien ayuda entra con un enlace y solo ve su parte; esas pantallas están en taller-listas.js.
// Todo sale del servidor de la tienda y aquí no se calcula dinero. Cada texto se escribe como texto, nunca como HTML.
// La sesión se guarda en este aparato; lo que está a medio escribir, solo en esta pestaña.
(function(){
  'use strict';
  if(window.top!==window.self)return; // Dentro de otra página no se abre: alguien podría encimar botones falsos.
  const core=window.FloristCore,config=window.FLORIST_CONFIG,SESSION='aurea-taller-sesion',ROLE='aurea-taller-funcion',STATE='aurea-taller-v1',OTHER='__otra';
  const PARTS={propietario:[['dia','Día'],['armar','Armar'],['repartir','Repartir'],['flor','Flor'],['accesos','Accesos']],armar:[['armar','Armar'],['flor','Flor']],repartir:[['repartir','Repartir']]};
  const VIEWS=['entrar','fuera','pedido','anotar','dia','armar','repartir','flor','accesos'],DATED=['dia','armar','repartir'],LINK=/^#(armar|repartir)=(a\.[A-Za-z0-9_-]{43})$/;
  const SLOTS=Object.keys(core.timeLabels),METHODS=['efectivo','transferencia','tarjeta'],ORIGINS=['WhatsApp','Mostrador'],PICKUPS=['domicilio','recoge'];
  const TEXTS=['date','name','phone','recipient','address','dedication','notes','stems','total','zone','other-zone','shipping','deposit'];
  const CHOICES={time:SLOTS,pickup:PICKUPS,method:METHODS,origin:ORIGINS};
  const STEPS=[['armar','Por armar'],['listo','Listo'],['en_camino','En camino'],['entregado','Entregado']];
  const box=store=>({read(key){try{return store().getItem(key);}catch{return null;}},write(key,value){try{if(value===null)store().removeItem(key);else store().setItem(key,value);}catch{}}});
  const device=box(()=>localStorage),tab=box(()=>sessionStorage);

  document.addEventListener('DOMContentLoaded',async()=>{
    const $=id=>document.getElementById(id);
    const money=cents=>core.money(cents/100),capital=text=>text.charAt(0).toUpperCase()+text.slice(1);
    const list=words=>words.length>1?words.slice(0,-1).join(', ')+' y '+words.at(-1):words[0]||'';
    const count=(number,one,many)=>number+' '+(number===1?one:many);
    const el=(tag,props={},children=[])=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(props)){if(value===null||value===undefined)continue;if(key==='text')node.textContent=value;else node.setAttribute(key,value);}node.append(...children);return node;};
    const act=(node,task)=>{node.addEventListener('click',task);return node;};
    const newId=()=>[...crypto.getRandomValues(new Uint8Array(20))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
    // Pesos escritos por una persona: «1,398», «$1398.50». Lo que no sea claramente un importe da null.
    const toCents=text=>{const clean=String(text).replace(/[\s$]/g,'');return /^(\d{1,7}|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(clean)?Math.round(Number(clean.replaceAll(',',''))*100):null;};
    const pesos=cents=>String(cents/100);
    let api='';try{api=core.apiBaseUrl(config.api?.baseUrl);}catch{}

    let session=device.read(SESSION),role=device.read(ROLE),part='dia',updated='',state=readState(),day=null,current=null,draft=null,busy=false,dayTurn=0,roomTurn=0,totalTurn=0,suggested=null;
    function readState(){let saved=null;try{saved=JSON.parse(tab.read(STATE));}catch{}return {date:'',open:null,nuevo:null,corregir:null,pagos:{},acceso:null,parte:'',flor:null,...saved};}
    const persist=()=>tab.write(STATE,JSON.stringify(state));
    const owner=()=>!['armar','repartir'].includes(role),parts=()=>PARTS[owner()?'propietario':role].map(([name])=>name);

    // ---- Avisos y preguntas ----
    function done(text,action=null){$('problem').replaceChildren();$('done').replaceChildren(el('p',{class:'message'+(action?' long':'')},[el('span',{text}),...(action?[act(el('button',{type:'button',class:'message-action',text:action.text}),()=>{quiet();return action.task();})]:[])]));}
    function problem(text){$('done').replaceChildren();$('problem').replaceChildren(el('p',{class:'message bad'},[el('span',{text}),act(el('button',{type:'button','aria-label':'Cerrar aviso',text:'×'}),quiet)]));}
    function quiet(){$('done').replaceChildren();$('problem').replaceChildren();}
    let answerConfirm=null;
    function confirmBox(text,yes){
      $('confirm-text').textContent=text;$('confirm-yes').textContent=yes;$('confirm').showModal();
      return new Promise(resolve=>{answerConfirm=value=>{answerConfirm=null;$('confirm').close();resolve(value);};});
    }
    act($('confirm-yes'),()=>answerConfirm?.(true));act($('confirm-no'),()=>answerConfirm?.(false));$('confirm').addEventListener('close',()=>answerConfirm?.(false));
    function fieldError(id,text=''){const error=$(id+'-error');if(error)error.textContent=text;$(id)?.setAttribute('aria-invalid',String(Boolean(text)));}

    // ---- Servidor ----
    async function call(path,body){
      try{
        const response=await fetch(api+'/api/taller/'+path,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
        let data=null;try{data=await response.json();}catch{}
        return {status:response.status,data:data||{}};
      }catch{return {status:0,data:{}};}
    }
    // Con sesión. null: la sesión terminó y la pantalla ya pide entrar de nuevo.
    async function ask(path,body={}){
      const used=session,answer=await call(path,{session:used,...body});
      if(used!==session)return null;
      if(answer.status===401){const mine=owner();signOut({forget:!mine,why:'ended'});if(mine)problem('Tu sesión terminó. Entra de nuevo; lo que estabas escribiendo sigue aquí.');return null;}
      return answer;
    }
    const explain=({status,data})=>status===0?'No hay señal. '+($('anotar').hidden?'Vuelve a intentar.':'Lo que escribiste sigue aquí: vuelve a intentar.'):status===404&&data.code!=='missing'?'El taller no está encendido en el servidor.':status===429?'Fueron muchos intentos seguidos. Espera unos minutos.':status>=500?'El servidor o la hoja no responde. Intenta de nuevo en un momento.':data.error||'No se pudo. Intenta de nuevo.';
    function noRoom({reason,used,limit}){
      const why={cerrado:'Ese día está marcado sin entregas.',pedidos:'Ese día ya tiene '+used+' de '+limit+' pedidos.',lleno:'Ese día ya tiene '+used+' de '+limit+' ramos y este pedido no cabe.',
        horario_lleno:limit===0?'Ese horario está cerrado.':'Ese horario ya tiene '+used+' de '+limit+' ramos y este pedido no cabe.'}[reason]||'No pude leer el cupo en la hoja, así que no sé si hay lugar.';
      return why+' ¿Quieres guardarlo de todos modos?';
    }
    // Un solo envío a la vez. Si no hay lugar, pregunta; solo con un sí se repite por encima del cupo.
    async function send(path,body,button){
      if(busy)return null;
      busy=true;quiet();if(button){button.disabled=true;button.setAttribute('aria-busy','true');}
      try{
        let answer=await ask(path,body);
        if(answer?.status===409&&answer.data.code==='full')answer=await confirmBox(noRoom(answer.data.full||{}),'Guardar de todos modos')?await ask(path,{...body,force:true}):null;
        return answer;
      }finally{busy=false;if(button){button.disabled=false;button.removeAttribute('aria-busy');}}
    }

    // ---- Pantallas ----
    // Cada pantalla es una visita del historial, para que el botón Atrás del teléfono haga lo que se espera.
    function show(view,{push=null}={}){
      if(push)history.pushState(push,'');
      const inside=view===part&&Boolean(session),dated=DATED.includes(view);
      for(const name of VIEWS)$(name).hidden=name!==view;
      $('loading').hidden=true;$('back').hidden=!['pedido','anotar'].includes(view);$('refresh').hidden=$('exit').hidden=!inside;
      $('tabs').hidden=!inside||parts().length<2;$('when').hidden=!dated;$('fresh').hidden=!inside||!$('fresh').textContent;$('leave-all').hidden=!owner();
      window.scrollTo?.(0,0);$((dated?'dia':view)+'-title').focus({preventScroll:true});
    }
    function restore(visit){
      if(!session){show(owner()?'entrar':'fuera');return null;}
      if(day&&visit?.view==='anotar'&&openDraft(visit.mode))return null;
      if(day&&current&&['pedido','anotar'].includes(visit?.view)){renderOrder();show('pedido');return null;}
      if(visit?.view!==part&&parts().includes(visit?.view))return openPart(visit.view);
      if(part==='dia'&&day)renderDay();
      show(part);return null;
    }
    // Un enlace a un horario de la misma página también avisa aquí, sin pantalla propia: se deja que el navegador baje hasta él.
    window.addEventListener('popstate',event=>{if(!event.state)return null;dropUntouched();return restore(event.state);});
    // Partes del taller: cambiar de una a otra no llena el historial. Cada quien ve solo las suyas.
    function renderTabs(){$('tabs').replaceChildren(...PARTS[owner()?'propietario':role].map(([name,text])=>act(el('button',{type:'button','aria-current':name===part?'page':null,text}),()=>name===part?null:openPart(name))));}
    function openPart(name){
      quiet();part=state.parte=name;persist();updated='';$('fresh').textContent='';if(name!=='accesos')lists.close();
      history.replaceState({view:name},'');renderTabs();
      if(name!=='dia'){const loading=lists.open(name);show(name);return loading;}
      if(day&&day.date===(state.date||day.today))renderDay();else{blankDay();const date=state.date||core.localDate();showDay({date,label:core.dayName(date),today:core.localDate()});}
      show('dia');return loadDay();
    }
    // A qué hora se supo lo que está en pantalla. Sin señal se conserva y se dice que puede haber cambiado.
    const clock=new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',hour:'numeric',minute:'2-digit'});
    function fresh(ok){
      if(ok)updated=clock.format(new Date());
      $('fresh').setAttribute('class',ok?'quiet':'note warn');$('fresh').textContent=ok?'Actualizado a las '+updated:updated?'Sin conexión con el taller. Esto es de las '+updated+' y puede haber cambiado.':'Sin conexión con el taller.';
      $('fresh').hidden=$(part).hidden;
    }
    let shownToday='';
    function showDay({date,label,today,first=null,last=null}){
      shownToday=today;
      $('dia-title').textContent=capital(label.replace(/ de \d{4}$/,''));$('day-date').value=date;$('day-date').min=first||'';$('day-date').max=last||'';$('day-today').hidden=date===today;
      $('day-before').disabled=Boolean(first&&date<=first);$('day-after').disabled=Boolean(last&&date>=last);
    }
    const blankDay=()=>{for(const id of ['dia-title','day-trouble','day-slots','day-sums','day-orders'])$(id).replaceChildren();};
    act($('back'),()=>{quiet();history.back();});

    // why: por qué se quedó fuera quien entra con enlace. El propietario vuelve a pedir su código.
    function signOut({forget=false,why='left'}={}){
      session=null;device.write(SESSION,null);updated='';lists.clear();blankDay();day=null;current=null;draft=null;dayTurn++;roomTurn++;totalTurn++;
      if(forget){state={...readState(),date:'',open:null,nuevo:null,corregir:null,pagos:{},acceso:null,parte:'',flor:null};tab.write(STATE,null);}
      for(const id of ['fresh','tabs','pedido-title','pedido-number','pedido-missing','pedido-items','pedido-steps','pedido-money','pedido-payments','pedido-details','pedido-contact','pay-all','items','total-hint','confirm-text'])$(id).replaceChildren();
      for(const id of [...TEXTS,'pay-amount','code'])$(id).value='';
      askCode();if(owner())show('entrar');else outside(why);
    }
    const OUTSIDE={ended:['Tu acceso terminó','Pide un enlace nuevo en la florería.'],left:['Abre tu enlace','En este aparato no hay un acceso abierto. Usa el enlace que te mandaron; si ya no funciona, pide otro en la florería.'],broken:['El enlace está incompleto','Pide que te lo manden otra vez y ábrelo completo.']};
    function outside(why){[$('fuera-title').textContent,$('fuera-text').textContent]=OUTSIDE[why];show('fuera');}
    act($('fuera-owner'),()=>{role=null;device.write(ROLE,null);askCode();show('entrar');});

    // ---- Entrar ----
    function askCode(){const waiting=Boolean(state.acceso&&Date.now()-state.acceso.at<600000);$('email-form').hidden=waiting;$('code-form').hidden=!waiting;}
    async function submitting(event,button,task){event.preventDefault();if(busy)return;busy=true;button.disabled=true;quiet();try{await task();}finally{busy=false;button.disabled=false;}}
    $('email-form').addEventListener('submit',event=>submitting(event,$('email-submit'),async()=>{
      fieldError('email');
      const answer=await call('codigo',{email:$('email').value.trim()});
      if(answer.status===200){state.acceso={request:answer.data.request,at:Date.now()};persist();$('email').value='';askCode();$('code').focus();}
      else if(answer.status===400)fieldError('email',answer.data.error);
      else problem(explain(answer));
    }));
    $('code-form').addEventListener('submit',event=>submitting(event,$('code-submit'),async()=>{
      fieldError('code');
      const code=$('code').value.replace(/\D/g,'');
      if(code.length!==6){fieldError('code','Son 6 números.');return;}
      const answer=await call('entrar',{request:state.acceso?.request||'',code});
      if(answer.status===200&&answer.data.session){session=answer.data.session;role=null;device.write(SESSION,session);device.write(ROLE,null);state.acceso=null;persist();$('code').value='';await begin();}
      else if(answer.status===400)fieldError('code',answer.data.error);
      else problem(explain(answer));
    }));
    act($('code-again'),()=>{state.acceso=null;persist();fieldError('code');$('code').value='';askCode();$('email').focus();});
    async function leave(everywhere){
      if(!await confirmBox(everywhere?'¿Salir en todos los aparatos donde entraste?':owner()?'¿Salir en este aparato? Se borra lo que tengas a medio escribir.':'¿Salir en este aparato? Para volver a entrar necesitas tu enlace.','Salir'))return;
      const answer=await call('salir',{session,...(everywhere?{everywhere:true}:{})});
      if(everywhere&&answer.status!==200){problem('No se pudo cerrar en los otros aparatos. '+explain(answer));return;}
      signOut({forget:true});
    }
    act($('leave'),()=>leave(false));act($('leave-all'),()=>leave(true));

    // ---- El día ----
    async function loadDay({silent=false}={}){
      const turn=++dayTurn;if(!silent)$('dia').setAttribute('aria-busy','true');
      const answer=await ask('dia',state.date?{date:state.date}:{});
      if(turn!==dayTurn)return false;
      $('dia').setAttribute('aria-busy','false');
      if(answer?.status!==200){if(answer){if(part==='dia')fresh(false);if(!silent){problem(explain(answer));if(day&&part==='dia')keepDay(day);}}return false;}
      const same=silent&&JSON.stringify(day)===JSON.stringify(answer.data);
      day=answer.data;state.date=day.date===day.today?'':day.date;persist();if(part==='dia')fresh(true);
      if(same)return true;
      renderDay();
      if(current&&!$('pedido').hidden&&!busy){const fresh=everyOrder().find(order=>order.order===current.order);if(fresh){current=fresh;renderOrder();}}
      return true;
    }
    const everyOrder=()=>[...day.slots.flatMap(slot=>slot.orders),...day.loose,...day.cancelled];
    const reload=options=>part==='dia'?loadDay(options):lists.load(part,options);
    // Si no se pudo abrir otra fecha, la elegida vuelve a ser la que está en pantalla.
    function keepDay({date,today}){state.date=date===today?'':date;$('day-date').value=date;persist();}
    function go(date){if(!core.isDay(date))return null;quiet();state.date=date;$('day-date').value=date;return reload();}
    act($('day-before'),()=>go(core.addDays($('day-date').value,-1)));act($('day-after'),()=>go(core.addDays($('day-date').value,1)));act($('day-today'),()=>go(shownToday||core.localDate()));
    $('day-date').addEventListener('change',()=>go($('day-date').value));
    act($('refresh'),()=>{quiet();return reload();});
    // Con varias personas trabajando a la vez, la pantalla se pone al día sola mientras nadie está respondiendo una pregunta ni escribiendo.
    const calm=()=>session&&document.visibilityState!=='hidden'&&!busy&&!lists.working()&&$('anotar').hidden&&!['confirm','cobro','foto'].some(id=>$(id).open);
    document.addEventListener('visibilitychange',()=>calm()?reload({silent:true}):null);
    setInterval(()=>calm()?reload({silent:true}):null,45000).unref?.();

    const itemsText=order=>order.items.map(({quantity,name})=>quantity+' × '+name).join(', ')||'Sin ramos anotados';
    const owes=order=>order.stage==='cancelado'?(order.paidCents?'Abonó '+money(order.paidCents):''):order.stage==='sin_anticipo'?'Total '+money(order.totalCents):order.stage==='verificando'?'':order.balanceCents>0?'Debe '+money(order.balanceCents):'Pagado';
    const place=order=>order.pickup?'Recoge en tienda':order.zone||'Sin zona';
    function orderRow(order){
      const debt=order.balanceCents>0&&order.stage!=='sin_anticipo';
      return el('li',{},[act(el('button',{type:'button',class:'order'},[
        el('span',{class:'order-what',text:itemsText(order)+' '}),
        el('span',{class:'order-who',text:(order.name||'Sin nombre')+' · '+(order.date?place(order):'«'+order.dateText+'»')+' '}),
        el('span',{class:'order-tags'},[el('span',{class:'tag '+order.stage,text:work(order)}),...(order.missing.length&&order.stage!=='cancelado'?[el('span',{class:'tag missing',text:' Falta: '+list(order.missing)})]:[])]),
        el('span',{class:'order-money'+(debt?' debt':''),text:' '+owes(order)}),
      ]),()=>{quiet();current=order;state.open={id:order.order,date:order.date};persist();$('pay-box').open=order.stage==='sin_anticipo';renderOrder();show('pedido',{push:{view:'pedido'}});})]);
    }
    // El dinero ya se ve a la derecha: mientras no esté armado, aquí importa que falta armarlo. Lo que se escribió a mano en la hoja se respeta.
    const work=order=>order.stage==='armar'&&['Apartado','Pagado'].includes(order.label)?'Por armar':order.label;
    const orderList=orders=>el('ul',{class:'orders'},orders.map(orderRow));
    function slotCard({time,label,used,limit}){
      const over=limit!==null&&used>limit,full=limit!==null&&limit>0&&used===limit;
      const text=limit===null?count(used,'ramo','ramos'):limit===0&&!used?'Cerrado':used+' de '+limit;
      return el('li',{class:'slot'+(time==='flexible'?' wide':over?' over':full?' full':'')},[el('a',{href:'#horario-'+time},[el('span',{class:'slot-time',text:label+' '}),el('strong',{text:text+' '}),
        ...(limit>0?[el('progress',{max:String(limit),value:String(Math.min(used,limit)),'aria-hidden':'true'})]:[]),el('span',{class:'slot-note',text:over?used-limit+' de más':full?'Lleno':limit===null&&time!=='flexible'?'Sin límite':''})])]);
    }
    function renderDay(){
      const sum=key=>day.slots.reduce((total,slot)=>total+slot[key],0),shown=day.slots.filter(slot=>slot.time!=='flexible'||slot.used||slot.orders.length);
      if(part==='dia')showDay(day);
      $('day-trouble').replaceChildren(...day.trouble.map(text=>el('p',{class:'note warn',text})));
      $('day-slots').replaceChildren(...shown.map(slotCard));
      $('day-sums').replaceChildren(...[['Por armar',count(sum('toMake'),'ramo','ramos')],['Por entregar',count(sum('toDeliver'),'pedido','pedidos')],['Saldos pendientes',money(day.pendingCents)]].map(([label,value])=>el('div',{},[el('dt',{text:label}),el('dd',{text:value})])));
      const groups=shown.filter(slot=>slot.orders.length).map(slot=>el('section',{id:'horario-'+slot.time},[el('h3',{},[el('span',{text:slot.label}),el('small',{text:' '+slot.toMake+' por armar · '+slot.toDeliver+' por entregar'})]),orderList(slot.orders)]));
      $('day-orders').replaceChildren(
        ...(day.loose.length?[el('section',{},[el('h3',{text:'La fecha no se entiende'}),el('p',{class:'quiet',text:'Ábrelos y elige su fecha para que entren en su día. '}),orderList(day.loose)])]:[]),
        ...(groups.length?groups:[el('p',{class:'nothing',text:'Todavía no hay pedidos para este día.'})]),
        ...(day.cancelled.length?[el('details',{class:'cancelled'},[el('summary',{text:'Cancelados ('+day.cancelled.length+') '}),orderList(day.cancelled)])]:[]));
      $('new-order').textContent=written(state.nuevo)?'Seguir con el pedido a medias':'Anotar pedido';
    }

    // ---- Un pedido ----
    function renderOrder(){
      const order=current,locked=order.stage==='verificando',gone=order.stage==='cancelado';
      $('pedido-title').textContent=order.name||'Sin nombre';$('pedido-number').textContent=order.order+' · '+(order.origin||'Sin origen')+' · '+order.label;
      $('pedido-missing').hidden=!order.missing.length||gone;$('pedido-missing').textContent='Faltan datos: '+list(order.missing)+'.';
      $('pedido-items').replaceChildren(...order.items.map(({quantity,name})=>el('li',{text:quantity+' × '+name})));
      $('pedido-steps').replaceChildren(...(locked||gone?[]:STEPS.filter(([step])=>!(step==='en_camino'&&order.pickup&&order.stage!=='en_camino')&&!(step==='armar'&&order.stage==='sin_anticipo')).map(([step,text])=>{
        const button=el('button',{type:'button',class:'chip-button','aria-pressed':String(order.stage===step),text});
        return act(button,()=>order.stage===step?null:mark(step,button,text));
      })));
      const note=locked?'El banco todavía está verificando este pago. No lo armes hasta que diga «Pagado».':order.stage==='sin_anticipo'?'Sin anticipo no aparta lugar. Registra un pago para apartarlo.':gone?'Cancelado: su lugar quedó libre.':'';
      $('pedido-step-note').hidden=!note;$('pedido-step-note').textContent=note;
      $('pedido-money').replaceChildren(...(order.page?[['Total',money(order.totalCents)],[locked?'Pago en verificación':'Pagado en la página','']]:[['Total',money(order.totalCents)],['Abonado',money(order.paidCents)],...(gone?[]:[['Saldo',money(order.balanceCents)]])]).map(([label,value])=>el('div',{class:label==='Saldo'&&order.balanceCents>0?'debt':null},[el('dt',{text:label}),el('dd',{text:value})])));
      $('pedido-payments').replaceChildren(...order.payments.map(paid=>el('li',{text:paid.text||money(paid.cents)+' · '+paid.method+' · '+core.dayName(paid.when.slice(0,10))+', '+paid.when.slice(11,16)})));
      $('pay-box').hidden=order.page||gone||order.balanceCents<=0;$('pay-all').textContent='Poner todo el saldo: '+money(order.balanceCents);
      const details=[['Fecha',order.date?capital(core.dayName(order.date)):'No se entiende: «'+order.dateText+'»'],['Horario',core.timeLabels[order.time]],['Entrega',place(order)],['Dirección',order.pickup?'':order.address],['Recibe',order.recipient],['Teléfono',order.phone],['Correo',order.email],['Envío',order.shippingCents?money(order.shippingCents):''],['Dedicatoria',order.dedication],['Notas',order.notes],['Tallos',order.stems]];
      $('pedido-details').replaceChildren(...details.filter(([,value])=>value).map(([label,value])=>el('div',{},[el('dt',{text:label}),el('dd',{text:value})])));
      const digits=order.phone.replace(/\D/g,'');
      $('pedido-contact').replaceChildren(...(/^52\d{10}$/.test(digits)?[el('a',{class:'btn secondary small',href:'tel:+'+digits,text:'Llamar'}),el('a',{class:'btn secondary small',href:core.whatsappUrl(digits,'Hola'+(order.name?' '+order.name.split(' ')[0]:'')+', te escribimos de Áurea Lidia por tu pedido '+order.order+'.'),target:'_blank',rel:'noopener noreferrer',text:'WhatsApp'})]:[]));
      $('pedido-edit').hidden=locked||gone;$('pedido-cancel').hidden=locked||gone;$('pedido-revive').hidden=!gone;
    }
    // Resultado de un cambio: el pedido queda como lo devolvió el servidor y el día se actualiza por detrás.
    function changed(order,text){current=order;state.open={id:order.order,date:order.date};persist();renderOrder();done(text);loadDay({silent:true});}
    async function mark(status,button,text){
      const answer=await send('estado',{order:current.order,status},button);
      if(!answer)return;
      if(answer.status===200)changed(answer.data.order,status==='cancelado'?'Pedido cancelado.':'Ahora está: '+answer.data.order.label+'.');else failed(answer);
    }
    // Si el pedido cambió mientras tanto, se dice por qué y se muestra cómo está ahora.
    function failed(answer){problem(explain(answer));if(answer.status===409||answer.status===404)loadDay({silent:true});}
    act($('pedido-cancel'),async()=>{
      const kept=current.page?' El dinero no se devuelve solo: eso se hace en Clip.':current.paidCents?' Ya abonó '+money(current.paidCents)+'; devolverlo lo decides tú, fuera del taller.':'';
      if(await confirmBox('¿Cancelar el pedido de '+(current.name||'este cliente')+'? Su lugar queda libre.'+kept,'Cancelar pedido'))await mark('cancelado',$('pedido-cancel'));
    });
    act($('pedido-revive'),()=>mark('armar',$('pedido-revive')));
    act($('pay-all'),()=>{$('pay-amount').value=pesos(current.balanceCents);fieldError('pay-amount');});
    const chosen=(name,options)=>options.find(option=>$(name+'-'+option).checked)||'';
    const choose=(name,options,value)=>{for(const option of options)$(name+'-'+option).checked=option===value;};
    $('pay-form').addEventListener('change',()=>{if(chosen('pay-method',METHODS))fieldError('pay-method');});
    $('pay-form').addEventListener('submit',async event=>{
      event.preventDefault();
      const cents=toCents($('pay-amount').value),method=chosen('pay-method',METHODS),id=current.order;
      fieldError('pay-amount',cents?'':'Escribe cuánto pagó.');fieldError('pay-method',method?'':'Elige cómo pagó.');
      if(!cents){$('pay-amount').focus();return;}if(!method)return;
      // El mismo identificador hasta que el servidor confirme: si se perdió la respuesta, reintentar no cobra dos veces.
      const request=state.pagos[id]||=newId();persist();
      const answer=await send('abono',{request,order:id,cents,method},$('pay-submit'));
      if(!answer)return;
      if(answer.status===200){delete state.pagos[id];$('pay-amount').value='';$('pay-box').open=false;choose('pay-method',METHODS,'');changed(answer.data.order,answer.data.repeated?'Ese pago ya estaba guardado; no se repitió.':'Pago guardado.');}
      else if(answer.status===400&&answer.data.code==='cents')fieldError('pay-amount',answer.data.error);
      else failed(answer);
    });
    act($('pedido-edit'),()=>{quiet();openDraft('corregir',true);});

    // ---- Anotar y corregir ----
    const blank=()=>({items:[{name:'',quantity:'1',custom:false}],...Object.fromEntries(TEXTS.map(id=>[id,''])),date:day.date<day.today?day.today:day.date,time:'',pickup:'',method:'',origin:'WhatsApp',touched:false});
    function valuesOf(order){
      const known=day.zones.some(zone=>zone.name===order.zone),away=!order.pickup,other=away&&order.zone&&!known;
      return {...blank(),items:order.items.map(({name,quantity})=>({name,quantity:String(quantity),custom:!day.products.includes(name)})),date:order.date,time:order.time,pickup:order.pickup?'recoge':'domicilio',zone:!away?'':other?OTHER:order.zone,'other-zone':other?order.zone:'',shipping:other?pesos(order.shippingCents):'',
        name:order.name,total:pesos(order.totalCents),phone:order.phone.replace(/^\+52/,''),recipient:order.recipient,address:order.address,dedication:order.dedication,notes:order.notes,stems:order.stems,origin:'',touched:true};
    }
    // Lo que entiende el servidor. Las claves coinciden con las de sus avisos de error.
    function payload(values){
      const away=values.pickup==='domicilio',other=away&&values.zone===OTHER,text=id=>values[id].trim();
      return {items:values.items.map(({name,quantity})=>({name:name.trim(),quantity:Number(quantity)})),totalCents:toCents(values.total),date:values.date,time:values.time,name:text('name'),pickup:values.pickup==='recoge',
        zone:!away?'':other?text('other-zone'):values.zone,shippingCents:!other?null:text('shipping')?toCents(values.shipping):0,phone:text('phone'),recipient:text('recipient'),address:text('address'),dedication:text('dedication'),notes:text('notes'),stems:text('stems'),origin:values.origin};
    }
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const written=saved=>Boolean(saved&&saved.touchedAny);
    const FIELD_OF={totalCents:'total',shippingCents:'shipping',cents:'deposit'};
    const fieldOf=code=>code==='zone'&&draft.values.zone===OTHER?'other-zone':FIELD_OF[code]||code;
    function wrong(values,keys){
      const data=payload(values),errors={},need=(key,bad,text)=>{if(keys.includes(key)&&bad)errors[fieldOf(key)]=text;};
      need('items',!data.items.length||data.items.some(({name,quantity})=>name.length<2||!Number.isInteger(quantity)||quantity<1||quantity>99),'Elige o escribe cada ramo y cuántos son.');
      need('date',!data.date,'Elige la fecha.');need('time',!data.time,'Elige el horario.');need('pickup',!values.pickup,'Elige si se entrega o lo recogen.');need('name',data.name.length<2,'Escribe el nombre del cliente.');
      need('totalCents',!data.totalCents,'Escribe el total con números, por ejemplo 1398.');
      if(values.pickup==='domicilio'&&values.zone===OTHER&&values.shipping.trim()&&toCents(values.shipping)===null)errors.shipping='Escribe el costo con números.';
      if(draft.mode==='nuevo'&&values.deposit.trim()&&toCents(values.deposit)!==0){if(toCents(values.deposit)===null)errors.deposit='Escribe el anticipo con números.';if(!values.method)errors.method='Elige cómo pagó.';}
      return errors;
    }
    const FORM_ORDER=['items','stems','date','time','pickup','zone','other-zone','shipping','name','total','deposit','method','phone','recipient','address','dedication','notes','origin'],LATER=['phone','recipient','address','dedication','notes','origin'];
    function showErrors(errors){
      for(const id of FORM_ORDER)fieldError(id,errors[id]);
      const first=FORM_ORDER.find(id=>errors[id]);if(!first)return true;
      if(LATER.includes(first))$('more').open=true;
      const target=CHOICES[first]?$(first+'-'+CHOICES[first][0]):first==='items'?$('items').querySelector('select'):$(first);
      target.focus();return false;
    }

    function openDraft(mode,push=false){
      if(mode==='corregir'){
        if(!current||current.stage==='verificando')return false;
        if(state.corregir?.order!==current.order)state.corregir={order:current.order,from:valuesOf(current),values:valuesOf(current)};
      }else if(mode==='nuevo')state.nuevo||={request:newId(),values:blank()};
      else return false;
      draft={mode,...state[mode],values:state[mode].values};persist();
      const edit=mode==='corregir',page=edit&&current.page;
      $('anotar-title').textContent=edit?'Corregir pedido':'Anotar pedido';$('form-submit').textContent=edit?'Guardar cambios':'Guardar pedido';
      for(const id of ['items-box','name-box','money-group','more','pickup-box'])$(id).hidden=page;
      $('deposit-group').hidden=edit;$('origin-box').hidden=edit;$('more').open=edit;$('date').min=edit&&draft.from.date&&draft.from.date<day.today?draft.from.date:day.today;
      $('zone').replaceChildren(...[['','Elige la zona'],...day.zones.map(({name,feeCents})=>[name,name+' · '+(feeCents?money(feeCents):'sin costo')]),[OTHER,'Otra zona']].map(([value,text])=>el('option',{value,text})));
      for(const id of TEXTS)$(id).value=draft.values[id];for(const [name,options] of Object.entries(CHOICES))choose(name,options,draft.values[name]);
      renderItems();arrange();showErrors({});$('total-hint').textContent='';$('total-use').hidden=true;
      show('anotar',{push:push?{view:'anotar',mode}:null});loadRoom();suggest();
      return true;
    }
    // Un formulario que se abrió y no se tocó no deja nada pendiente.
    function dropUntouched(){if(draft&&state[draft.mode]&&!state[draft.mode].touchedAny){state[draft.mode]=null;persist();}draft=null;}
    function remember(){state[draft.mode].values=draft.values;state[draft.mode].touchedAny=true;persist();$('form-discard').hidden=false;}
    // Qué campos hacen falta según lo elegido.
    function arrange(){
      const {values,mode}=draft,page=mode==='corregir'&&current.page,away=values.pickup==='domicilio';
      $('stems-box').hidden=page||!values.stems&&!values.items.some(item=>item.custom);
      $('zone-group').hidden=page||!away;$('other-zone-box').hidden=$('shipping-box').hidden=values.zone!==OTHER;$('address-group').hidden=!away;
      $('method-box').hidden=!values.deposit.trim();$('items-add').hidden=values.items.length>=20;
      $('form-discard').textContent=mode==='nuevo'?'Borrar lo escrito':'Descartar cambios';$('form-discard').hidden=!written(state[mode]);
    }
    // Al corregir un campo se quita su aviso. Los avisos nuevos esperan al botón Guardar.
    function recheck(){const errors=wrong(draft.values,Object.keys(payload(draft.values)));for(const id of FORM_ORDER)if($(id+'-error').textContent&&!errors[id])fieldError(id);}
    function renderItems(){
      $('items').replaceChildren(...draft.values.items.map((item,index)=>{
        const number=index+1,select=el('select',{'aria-label':'Ramo '+number,'aria-describedby':'items-error'},[['','Elige un ramo'],...day.products.map(name=>[name,name]),[OTHER,'Otro (escribirlo)']].map(([value,text])=>el('option',{value,text})));
        const name=el('input',{type:'text',maxlength:'120',autocomplete:'off','aria-label':'Qué lleva el ramo '+number,placeholder:'Ramo de 50 rosas rojas'}),quantity=el('input',{type:'number',min:'1',max:'99',step:'1',inputmode:'numeric','aria-label':'Cuántos del ramo '+number});
        select.value=item.custom?OTHER:item.name;name.value=item.custom?item.name:'';name.hidden=!item.custom;quantity.value=item.quantity;
        const update=()=>{remember();arrange();recheck();};
        select.addEventListener('change',()=>{item.custom=select.value===OTHER;item.name=item.custom?name.value:select.value;name.hidden=!item.custom;update();if(item.custom)name.focus();return suggest();});
        name.addEventListener('input',()=>{item.name=name.value;update();});name.addEventListener('change',()=>suggest());
        quantity.addEventListener('input',()=>{item.quantity=quantity.value;update();});quantity.addEventListener('change',()=>suggest());
        const remove=act(el('button',{type:'button',class:'square','aria-label':'Quitar el ramo '+number,text:'×'}),()=>{draft.values.items.splice(index,1);renderItems();update();return suggest();});
        remove.hidden=draft.values.items.length<2;
        return el('div',{class:'item'},[select,quantity,remove,name]);
      }));
    }
    act($('items-add'),()=>{draft.values.items.push({name:'',quantity:'1',custom:false});renderItems();remember();arrange();});
    $('order-form').addEventListener('input',event=>{
      const id=event.target?.id;if(!draft||!TEXTS.includes(id))return;
      draft.values[id]=$(id).value;if(id==='total')draft.values.touched=Boolean($(id).value.trim());
      remember();arrange();recheck();
    });
    $('order-form').addEventListener('change',event=>{
      const id=event.target?.id||'',name=event.target?.name||event.target?.getAttribute?.('name');if(!draft)return null;
      if(CHOICES[name]){draft.values[name]=chosen(name,CHOICES[name]);remember();arrange();recheck();}
      else if(TEXTS.includes(id)){draft.values[id]=$(id).value;remember();arrange();recheck();}
      if(id==='date')loadRoom();
      return ['date','zone','shipping'].includes(id)||name==='pickup'?suggest():null;
    });
    // Cuánto lugar queda en cada horario de la fecha elegida.
    async function loadRoom(){
      const turn=++roomTurn,date=draft.values.date,write=slots=>{for(const time of SLOTS){const slot=slots.find(entry=>entry.time===time);$('time-'+time+'-room').textContent=!slot||slot.limit===null?'':slot.limit===0?'cerrado':slot.used>=slot.limit?'lleno ('+slot.used+' de '+slot.limit+')':slot.used+' de '+slot.limit;}};
      write(day.date===date?day.slots:[]);
      if(!core.isDay(date)||day.date===date)return;
      const answer=await ask('dia',{date});if(turn===roomTurn&&answer?.status===200)write(answer.data.slots);
    }
    // El total lo propone el servidor. Mientras no se escriba uno a mano, sigue a los ramos, la fecha y la zona.
    async function suggest(){
      const turn=++totalTurn,{values,mode}=draft,hint=$('total-hint'),use=$('total-use');use.hidden=true;
      const auto=cents=>{if(mode==='nuevo'&&!values.touched){values.total=$('total').value=cents===null?'':pesos(cents);if(state.nuevo)state.nuevo.values=values;persist();}};
      if(mode==='corregir'&&current.page)return;
      if(!values.pickup||['items','date','shipping'].some(id=>wrong(values,['items','date'])[id])){hint.textContent='';auto(null);return;}
      const {items,date,pickup,zone,shippingCents}=payload(values);
      const answer=await ask('total',{items,date,pickup,...(pickup?{}:{zone,...(shippingCents===null?{}:{shippingCents})})});
      if(turn!==totalTurn||!answer||!draft)return;
      if(answer.status!==200){hint.textContent='No pude sugerir el total. Escríbelo.';auto(null);return;}
      const {totalCents,productsCents,shippingCents:delivery,unpriced,season}=answer.data;
      auto(totalCents);
      if(totalCents===null){hint.textContent=season&&!season.priced?capital(core.seasonRange(season.from,season.to))+' ('+season.name+') está sin precio en la hoja. Escribe el total.':unpriced.length?'Sin precio en la hoja: '+list(unpriced)+'. Escribe el total.':'Escribe el total.';return;}
      hint.textContent='Sugerido: '+money(totalCents)+(delivery?' (ramos '+money(productsCents)+' + envío '+money(delivery)+')':pickup?'':zone?' (envío sin costo)':' (falta la zona para sumar el envío)')+'.'+(season?' '+core.seasonText(season):'');
      use.hidden=toCents(values.total)===totalCents;use.textContent='Usar '+money(totalCents);suggested=totalCents;
    }
    act($('total-use'),()=>{draft.values.total=$('total').value=pesos(suggested);draft.values.touched=draft.mode==='corregir';$('total-use').hidden=true;remember();recheck();});
    act($('form-discard'),async()=>{
      const edit=draft.mode==='corregir';
      if(!await confirmBox(edit?'¿Descartar los cambios de este pedido?':'¿Borrar lo escrito y empezar de nuevo?',edit?'Descartar':'Borrar'))return;
      state[draft.mode]=null;draft=null;persist();
      if(edit)history.back();else openDraft('nuevo');
    });
    act($('new-order'),()=>{quiet();openDraft('nuevo',true);});

    $('order-form').addEventListener('submit',async event=>{
      event.preventDefault();if(busy||!draft)return;
      const {mode,values}=draft,data=payload(values),button=$('form-submit');
      if(mode==='nuevo'){
        if(!showErrors(wrong(values,Object.keys(data))))return;
        const cents=toCents(values.deposit),item=Object.fromEntries(Object.entries(data).filter(([key,value])=>key==='pickup'||value!==''&&value!==null));
        const answer=await send('guardar',{request:state.nuevo.request,item,payment:cents?{cents,method:values.method}:null},button);
        if(!answer)return;
        if(answer.status!==200){refused(answer);return;}
        const {order,repeated}=answer.data;state.nuevo=null;draft=null;
        history.replaceState({view:'pedido'},'');changed(order,repeated?'Este pedido ya se había guardado. Revisa que diga lo que querías.':'Pedido guardado.');show('pedido');
        return;
      }
      const before=payload(draft.from),keys=(current.page?['date','time']:Object.keys(data).filter(key=>key!=='origin')).filter(key=>!same(data[key],before[key]));
      if(!showErrors(wrong(values,keys)))return;
      let order=current;
      if(keys.length){
        const answer=await send('corregir',{order:current.order,changes:Object.fromEntries(keys.map(key=>[key,data[key]]))},button);
        if(!answer)return;
        if(answer.status!==200){refused(answer);return;}
        order=answer.data.order;
      }
      state.corregir=null;draft=null;changed(order,keys.length?'Cambios guardados.':'No había cambios que guardar.');show('pedido');history.back();
    });
    function refused(answer){
      const id=answer.status===400?fieldOf(answer.data.code):'';
      if(FORM_ORDER.includes(id))showErrors({[id]:answer.data.error});else problem(explain(answer));
    }

    // ---- Arranque ----
    const lists=window.TallerListas({$,el,act,money,list,count,capital,ask,send,explain,confirmBox,done,problem,quiet,fieldError,chosen,choose,fresh,showDay,keepDay,owner,persist,here:()=>part,getState:()=>state});
    async function begin(){
      const visit=history.state,deep=owner()&&['pedido','anotar'].includes(visit?.view);
      part=deep?'dia':[visit?.view,state.parte].find(name=>parts().includes(name))||parts()[0];
      if(part!=='dia'){await openPart(part);return;}
      if(!deep)history.replaceState({view:'dia'},'');
      renderTabs();show('dia');$('dia').hidden=$('when').hidden=true;$('loading').hidden=false;
      const loaded=await loadDay();
      if(!session)return;
      if(loaded&&state.open&&['pedido','anotar'].includes(visit?.view)){
        current=everyOrder().find(order=>order.order===state.open.id)||null;
        if(!current&&state.open.date&&state.open.date!==day.date){const answer=await ask('dia',{date:state.open.date});if(answer?.status===200)current=answer.data.slots.flatMap(slot=>slot.orders).find(order=>order.order===state.open.id)||null;}
      }
      restore(visit);
    }
    if(!api){$('loading').textContent='Falta configurar el servidor de la tienda.';return;}
    // Enlace de ayudante: la llave viene después de «#», así que nunca viaja al pedir la página. Se guarda en el aparato y se quita de la barra.
    async function takeLink(){
      if(!/^#(armar|repartir)=/.test(location.hash))return 'none';
      const [,given,key]=location.hash.match(LINK)||[];
      history.replaceState(history.state,'',location.pathname+location.search);
      if(!key)return 'broken';
      if(session&&session!==key){
        if(!await confirmBox(owner()?'En este aparato está abierta la sesión del negocio. Si abres este enlace de ayudante se cierra, y para volver tendrás que pedir un código. ¿Abrirlo aquí?':'En este aparato ya hay otro acceso abierto. ¿Cambiarlo por el de este enlace?','Abrir el enlace'))return 'none';
        call('salir',{session});signOut({forget:true});
      }
      session=key;role=given;device.write(SESSION,key);device.write(ROLE,given);state.parte='';persist();
      return 'taken';
    }
    window.addEventListener('hashchange',async()=>{
      const link=await takeLink();
      if(link==='taken'){history.replaceState(null,'');await begin();}
      else if(link==='broken'){if(session)problem('Ese enlace está incompleto. Pide que te lo manden otra vez.');else outside('broken');}
    });
    const link=await takeLink();
    if(session){await begin();if(link==='broken')problem('Ese enlace está incompleto. Pide que te lo manden otra vez.');}
    else if(link==='broken')outside('broken');
    else if(owner()){askCode();show('entrar');}
    else outside('left');
  });
})();
