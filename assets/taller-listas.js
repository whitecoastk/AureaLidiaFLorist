// Taller: lo que usan quienes ayudan (armar, repartir y flor) y los accesos que les da el propietario.
// Se apoya en las herramientas de taller.js: sesión, avisos y preguntas. Nadie ve aquí más de lo que el servidor le mandó.
(function(){
  'use strict';
  const core=window.FloristCore,METHODS=['efectivo','transferencia','tarjeta'],ROLES=['armar','repartir'];
  const NOW={armar:'por armar',listo:'listo',en_camino:'en camino',entregado:'entregado'},BACK={listo:'armar',en_camino:'listo',entregado:'en_camino'};
  window.TallerListas=function(tools){
    const {$,el,act,money,list,count,capital,ask,send,explain,confirmBox,done,problem,quiet,fieldError,chosen,choose,fresh,showDay,keepDay,here,owner,getState,persist}=tools;
    const data={},turns={},moving=new Set(),opened=new Set();
    const wanted={
      armar:()=>getState().date?{date:getState().date}:{},
      repartir:()=>getState().date?{date:getState().date}:{},
      flor:()=>{const day=getState().date||core.localDate();return getState().flor||{from:day,to:day};},
      accesos:()=>({}),
    };
    const dated=name=>ROLES.includes(name);

    // silent: actualización automática. Solo redibuja si algo cambió, para no mover lo que alguien está leyendo.
    async function load(name,{silent=false}={}){
      const turn=turns[name]=(turns[name]||0)+1;
      if(!silent)$(name).setAttribute('aria-busy','true');
      const answer=await ask(name,wanted[name]());
      if(turn!==turns[name])return false;
      $(name).setAttribute('aria-busy','false');
      if(!answer)return false;
      if(answer.status!==200){if(here()===name)fresh(false);if(!silent){problem(explain(answer));if(dated(name)&&data[name])keepDay(data[name]);}return false;}
      const same=JSON.stringify(data[name])===JSON.stringify(answer.data);
      data[name]=answer.data;
      if(dated(name)){getState().date=answer.data.date===answer.data.today?'':answer.data.date;persist();}
      // Solo se recuerda un rango elegido: «hoy» guardado como fecha sería ayer en un teléfono que se quedó abierto.
      if(name==='flor'){const {from,to,today}=answer.data;getState().flor=from===today&&to===today?null:{from,to};persist();}
      if(here()===name)fresh(true);
      if(!same||!silent)render(name);
      return true;
    }
    // Al entrar a una parte se ve lo último que se supo, si es del mismo día, y se pide lo de ahora.
    function open(name){
      if(name==='flor'&&getState().flor?.to<core.localDate())getState().flor=null;
      const kept=data[name],day=getState().date;
      if(kept&&(!dated(name)||kept.date===(day||kept.today)))render(name);
      else{blank(name);if(dated(name))showDay({date:day||core.localDate(),label:core.dayName(day||core.localDate()),today:core.localDate()});}
      return load(name);
    }
    function blank(name){for(const id of {armar:['armar-notes','armar-list'],repartir:['repartir-notes','repartir-list'],flor:['flor-notes','flor-list'],accesos:['access-list','access-new-text']}[name])$(id).replaceChildren();}
    function clear(){
      for(const name of Object.keys(wanted)){turns[name]=(turns[name]||0)+1;delete data[name];blank(name);}
      hideLink();moving.clear();opened.clear();for(const id of ['cobro-text','foto-name','foto-box'])$(id).replaceChildren();
    }
    function render(name){if(name==='flor')renderFlowers();else if(name==='accesos')renderHelpers();else renderJobs(name);}

    // ---- Armar y repartir ----
    const ordersOf=(name,slot)=>name==='armar'?slot.orders:slot.zones.flatMap(zone=>zone.orders);
    const finished={armar:order=>order.stage!=='armar',repartir:order=>order.stage==='entregado'};
    const itemsText=order=>order.items.map(({quantity,name})=>quantity+' × '+name).join(', ')||'Sin ramos anotados';
    function renderJobs(name){
      const view=data[name],slots=view.slots.filter(slot=>ordersOf(name,slot).length);
      if(here()===name)showDay(view);
      $(name+'-notes').replaceChildren(...lost(view.loose));
      $(name+'-list').replaceChildren(...(slots.length?slots.map(slot=>block(name,slot)):[el('p',{class:'nothing',text:name==='armar'?'No hay ramos que armar este día.':'No hay entregas a domicilio este día.'})]));
    }
    const lost=loose=>loose?[el('p',{class:'note warn',text:(loose===1?'Hay un pedido con una fecha que no se entiende y no está en ningún día. ':'Hay '+loose+' pedidos con una fecha que no se entiende y no están en ningún día. ')+(owner()?'Corrígelo en «Día».':'Avisa en la florería.')})]:[];
    function block(name,slot){
      const all=ordersOf(name,slot),open=all.filter(order=>!finished[name](order)),closed=all.filter(finished[name]),key=name+slot.time;
      const cards=name==='armar'?[el('ul',{class:'jobs-list'},open.map(makerCard))]:slot.zones.map(({zone,orders})=>({zone,orders:orders.filter(order=>!finished.repartir(order))})).filter(({orders})=>orders.length).map(({zone,orders})=>el('section',{class:'zone'},[el('h4',{text:zone}),el('ul',{class:'jobs-list'},orders.map(carrierCard))]));
      const fold=closed.length?el('details',{class:'closed',...(opened.has(key)?{open:''}:{})},[el('summary',{text:(name==='armar'?'Listos':'Entregados')+' ('+closed.length+')'}),el('ul',{class:'jobs-list'},closed.map(name==='armar'?makerCard:carrierCard))]):null;
      fold?.addEventListener('toggle',()=>{if(fold.open)opened.add(key);else opened.delete(key);});
      const totals=name==='armar'&&slot.bouquets.length>1?[el('p',{class:'quiet',text:list(slot.bouquets.map(({name:bouquet,quantity})=>quantity+' × '+bouquet))})]:[];
      return el('section',{class:'shift'},[
        el('h3',{},[el('span',{text:slot.label}),el('small',{text:' '+(!open.length?(name==='armar'?'Todo listo':'Todo entregado'):name==='armar'?count(slot.toMake,'ramo','ramos')+' por armar':count(slot.toDeliver,'entrega','entregas'))})]),
        ...totals,...(open.length?cards:[]),...(fold?[fold]:[])]);
    }
    const facts=pairs=>el('dl',{class:'details'},pairs.filter(([,value])=>value).map(([label,value])=>el('div',{},[el('dt',{text:label}),el('dd',{text:value})])));
    function photos(order){
      const shots=order.items.filter(({image})=>image&&core.safeImage(image)).map(({name,image})=>{
        const img=el('img',{src:core.deliveryImage(image,300),alt:'',width:'88',height:'88',loading:'lazy'}),button=act(el('button',{type:'button',class:'photo','aria-label':'Ver la foto de '+name},[img]),()=>{
          $('foto-box').replaceChildren(el('img',{src:core.deliveryImage(image,1000),alt:''}));$('foto-name').textContent=name;$('foto').showModal();
        });
        img.addEventListener('error',()=>button.remove());return button;
      });
      return shots.length?[el('div',{class:'photos'},shots)]:[];
    }
    function button(order,text,to,{main=false,more}={}){
      const node=el('button',{type:'button',class:main?'btn':'btn secondary',text});
      if(moving.has(order.order)){node.disabled=true;node.setAttribute('aria-busy','true');}
      return act(node,()=>move(order,to,more));
    }
    const undo=order=>act(el('button',{type:'button',class:'link',text:'Deshacer','aria-label':'Deshacer: '+itemsText(order)}),()=>move(order,BACK[order.stage],{undo:true}));
    const number=order=>el('p',{class:'job-number',text:order.order});
    function makerCard(order){
      const open=order.stage==='armar';
      return el('li',{class:'job'},[...photos(order),el('div',{class:'job-body'},[
        el('p',{class:'job-what',text:itemsText(order)}),number(order),
        facts([['Lleva',order.stems],['Dedicatoria',order.dedication],['Notas',order.notes]])]),
        el('div',{class:'row'},open?[button(order,'Listo','listo',{main:true})]:order.stage==='listo'?[undo(order)]:[el('span',{class:'tag '+order.stage,text:capital(NOW[order.stage])})])]);
    }
    function carrierCard(order){
      const digits=order.phone.replace(/\D/g,''),due=order.balanceCents>0,who=order.recipient||order.name||'Sin nombre',gone=order.stage==='entregado';
      const where=order.address.trim()?[el('p',{class:'job-where',text:order.address}),el('a',{class:'btn secondary small',href:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(order.address.trim()+(order.zone.trim()?', '+order.zone.trim():'')+', México'),target:'_blank',rel:'noopener noreferrer',text:'Abrir mapa','aria-label':'Abrir mapa: '+order.address.trim()})]:[];
      const call=/^52\d{10}$/.test(digits)?[el('a',{class:'btn secondary small',href:'tel:+'+digits,text:'Llamar','aria-label':'Llamar a '+(order.name||'quien lo pidió')})]:[];
      return el('li',{class:'job'},[el('div',{class:'job-body'},[
        el('p',{class:'job-what',text:who}),...where.slice(0,1),
        ...(order.missing.length?[el('p',{class:'tag missing',text:'Falta: '+list(order.missing)})]:[]),
        el('p',{class:due?'due':'paid',text:due?(gone?'Quedó a deber ':'Cobrar ')+money(order.balanceCents):'Pagado'}),
        facts([['Lleva',itemsText(order)],['Notas',order.notes],['Lo pidió',order.name+(call.length||!order.phone?'':' · '+order.phone)]]),number(order)]),
        ...photos(order),
        ...(where.length||call.length?[el('div',{class:'row'},[...where.slice(1),...call])]:[]),
        el('p',{class:'job-stage'},[el('span',{class:'tag '+order.stage,text:order.stage==='armar'?'Todavía no está listo':capital(NOW[order.stage])})]),
        el('div',{class:'row'},gone?[...(due?[button(order,'Ya me pagó','entregado',{more:{late:true}})]:[]),undo(order)]
          :order.stage==='en_camino'?[button(order,'Entregado','entregado',{main:true}),undo(order)]
          :[button(order,'En camino','en_camino',{main:order.stage==='listo'}),button(order,'Entregado','entregado')])]);
    }

    let answerCharge=null;
    function charge(order){
      $('cobro-text').textContent='¿Cobraste los '+money(order.balanceCents)+' de la entrega a '+(order.recipient||order.name||'este domicilio')+'?';$('cobro-yes').textContent='Sí, cobré '+money(order.balanceCents);
      choose('cobro-method',METHODS,'');fieldError('cobro-method');$('cobro').showModal();
      return new Promise(resolve=>{answerCharge=value=>{answerCharge=null;$('cobro').close();resolve({value,cents:order.balanceCents});};});
    }
    act($('cobro-yes'),()=>{const method=chosen('cobro-method',METHODS);if(method)answerCharge?.(method);else fieldError('cobro-method','Elige cómo te pagaron.');});
    act($('cobro-no'),()=>answerCharge?.(null));act($('cobro-back'),()=>answerCharge?.(undefined));$('cobro').addEventListener('close',()=>answerCharge?.(undefined));
    act($('foto-close'),()=>$('foto').close());

    // Cambia la etapa de un pedido. Se manda la que se veía: si otra persona ya la cambió, el servidor no toca nada y dice cuál es.
    // Cada pedido espera solo su propia respuesta, para poder marcar varios seguidos.
    async function move(order,to,{undo:undoing=false,late=false}={}){
      if(moving.has(order.order))return;
      const name=here(),from=late?'en_camino':order.stage;quiet();
      if(name==='repartir'&&from==='armar'&&!await confirmBox('Este pedido no está marcado como listo. ¿Seguro que es el correcto?','Sí, es este'))return;
      let payment;
      if(to==='entregado'&&order.balanceCents>0){
        const {value,cents}=await charge(order);if(value===undefined||late&&value===null)return;
        payment=value===null?null:{cents,method:value};
      }
      moving.add(order.order);turns[name]++;$(name).setAttribute('aria-busy','false');render(name);
      const answer=await ask('avance',{order:order.order,from,to,...(payment===undefined?{}:{payment})});
      moving.delete(order.order);
      if(!answer||!data[name])return;
      const {status,data:body}=answer,change=extra=>{const now=ordersNow(name).find(entry=>entry.order===order.order);if(now)Object.assign(now,extra);};
      if(status===200){
        change({stage:body.stage,...(payment?{balanceCents:0}:{})});render(name);
        const what=name==='armar'?itemsText(order):order.recipient||order.name||order.order,charged=payment?' Cobro anotado: '+money(payment.cents)+'.':'';
        done((undoing?'Regresó a «'+NOW[to]+'»: ':capital(NOW[to])+': ')+what+'.'+charged,undoing||late?null:{text:'Deshacer',task:()=>{const now=ordersNow(name).find(entry=>entry.order===order.order);return now?.stage===to?move(now,BACK[to],{undo:true}):null;}});
      }else{
        if(body.code==='moved')change({stage:body.stage});
        if(body.code==='balance')change({balanceCents:body.balanceCents});
        render(name);
        problem(status===0?'No hay señal y no sé si quedó guardado. Vuelve a tocar el botón: no se repite.'
          :body.code==='moved'?'Alguien más ya lo había cambiado: ahora está '+NOW[body.stage]+'.'
          :body.code==='balance'?(body.balanceCents?'Lo que falta cobrar cambió: ahora son '+money(body.balanceCents)+'. Vuelve a tocar el botón.':'Ese pedido ya quedó pagado. Vuelve a tocar el botón.')
          :body.code==='missing'?'Ese pedido ya no está en tu lista.':explain(answer));
      }
      if(status!==0)await load(name,{silent:true});
    }
    const ordersNow=name=>data[name]?data[name].slots.flatMap(slot=>ordersOf(name,slot)):[];

    // ---- Flor por comprar ----
    function renderFlowers(){
      const view=data.flor;
      for(const id of ['flor-from','flor-to']){$(id).min=view.first||'';$(id).max=view.last||'';}
      $('flor-from').value=view.from;$('flor-to').value=view.to;fieldError('flor-from');fieldError('flor-to');
      $('flor-notes').replaceChildren(...lost(view.loose),...(view.checking?[el('p',{class:'note',text:view.checking===1?'Un pedido espera que el banco confirme su pago; todavía no está contado.':view.checking+' pedidos esperan que el banco confirme su pago; todavía no están contados.'})]:[]));
      const rows=entries=>el('ul',{class:'tally'},entries.map(([label,value,note])=>el('li',{},[el('span',{text:label+' '},note?[el('small',{text:note})]:[]),el('strong',{text:value})])));
      const part=(title,children,extra)=>el('section',{class:extra||null},[el('h3',{text:title}),...children]);
      $('flor-list').replaceChildren(...(!view.total?[el('p',{class:'nothing',text:'No hay ramos por armar en esos días.'})]:[
        ...(view.stems.length?[part('Tallos',[rows(view.stems.map(({flower,count:stems})=>[capital(flower),String(stems)]))])]:[]),
        ...(view.unknown.length?[part('Sin receta',[el('p',{class:'quiet',text:'Su flor no está sumada arriba.'+(owner()?' Escribe sus tallos en la columna Tallos de la pestaña Catalogo, o en el pedido si es un ramo a mano.':' Pregunta en la florería qué llevan.')}),rows(view.unknown.map(({name,quantity,wrong})=>[name,String(quantity),wrong?'la receta no se entiende':'']))],'unknown')]:[]),
        part(count(view.total,'ramo','ramos')+' por armar',[rows(view.bouquets.map(({name,quantity})=>[name,String(quantity)]))])]));
    }
    for(const id of ['flor-from','flor-to'])$(id).addEventListener('change',()=>{
      const from=$('flor-from').value,to=$('flor-to').value;
      if(!core.isDay(from)||!core.isDay(to)){fieldError(id,'Elige una fecha.');return null;}
      getState().flor=to<from?(id==='flor-from'?{from,to:from}:{from:to,to}):{from,to};persist();quiet();return load('flor');
    });

    // ---- Accesos ----
    const SAYS={armar:'Arma',repartir:'Reparte'};
    let sharing=null;
    function hideLink(){sharing=null;$('access-new').hidden=true;$('access-link').value='';$('access-new-text').textContent='';}
    function renderHelpers(){
      const {helpers}=data.accesos,today=core.localDate(),last=core.addDays(today,92);
      $('access-until').min=today;$('access-until').max=last;
      if(!$('access-until').value)$('access-until').value=today<='2027-02-15'&&last>='2027-02-15'?'2027-02-15':core.addDays(today,7);
      $('access-list').replaceChildren(...(helpers.length?helpers.map(helper=>el('li',{},[el('div',{},[el('strong',{text:helper.name+' '}),el('span',{class:'quiet',text:SAYS[helper.role]+' · hasta el '+core.dayName(helper.until)})]),
        act(el('button',{type:'button',class:'btn secondary small',text:'Quitar','aria-label':'Quitar el acceso de '+helper.name}),event=>revoke(helper,event.currentTarget))])):[el('li',{class:'quiet',text:'Todavía no hay nadie con acceso.'})]));
    }
    async function revoke(helper,node){
      if(!await confirmBox('¿Quitar el acceso de '+helper.name+'? Su enlace deja de servir enseguida.','Quitar'))return;
      const answer=await send('quitar',{id:helper.id},node);if(!answer)return;
      if(answer.status!==200){problem(explain(answer));return;}
      if(sharing?.id===helper.id)hideLink();
      done('Se quitó el acceso de '+helper.name+'.');await load('accesos',{silent:true});
    }
    $('access-form').addEventListener('change',()=>{if(chosen('access-role',ROLES))fieldError('access-role');});
    $('access-form').addEventListener('submit',async event=>{
      event.preventDefault();
      const name=$('access-name').value.trim(),role=chosen('access-role',ROLES),until=$('access-until').value;
      fieldError('access-name',name.length<2?'Escribe su nombre.':'');fieldError('access-role',role?'':'Elige qué va a hacer.');fieldError('access-until',core.isDay(until)?'':'Elige el último día.');
      if(name.length<2){$('access-name').focus();return;}if(!role||!core.isDay(until))return;
      const answer=await send('acceso',{name,role,until},$('access-submit'));if(!answer)return;
      if(answer.status!==200){const id={name:'access-name',role:'access-role',until:'access-until'}[answer.data.code];if(answer.status===400&&id)fieldError(id,answer.data.error);else problem(explain(answer));return;}
      const {helper,key}=answer.data;
      sharing={id:helper.id,url:location.origin+location.pathname+'#'+helper.role+'='+key,text:helper.name+', con este enlace ves lo que hay que '+helper.role+' en Áurea Lidia. Es solo para ti:'};
      $('access-new-text').textContent='Listo. Mándale este enlace a '+helper.name+'.';$('access-link').value=sharing.url;$('access-share').hidden=!window.navigator?.share;$('access-new').hidden=false;
      $('access-name').value='';choose('access-role',ROLES,'');$('access-copy').focus();await load('accesos',{silent:true});
    });
    act($('access-copy'),async()=>{
      try{await window.navigator.clipboard.writeText(sharing.text+' '+sharing.url);done('Copiado. Pégalo en su chat.');}
      catch{$('access-link').focus();$('access-link').select?.();problem('No pude copiarlo. Mantén presionado el enlace y elige Copiar.');}
    });
    act($('access-share'),async()=>{try{await window.navigator.share({text:sharing.text,url:sharing.url});}catch{}});

    return {load,open,clear,close:hideLink,working:()=>moving.size>0};
  };
})();
