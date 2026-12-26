// Cuenta opcional del cliente. En cuenta.html: entrar, pedidos, direcciones y fechas. En pedido.html: llenar con lo guardado.
// La sesión vive en la pestaña; solo pasa al dispositivo si la persona marca «Mantener mi sesión».
(function(){
  'use strict';
  const core=window.FloristCore,config=window.FLORIST_CONFIG,SAVED='aurea-account-v1',GOOGLE='https://accounts.google.com/gsi/client';
  const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/,MONTHS=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const OFFLINE='No pudimos conectarnos. Revisa tu conexión e intenta de nuevo.',ENDED='Tu sesión terminó. Entra de nuevo.';
  const stores=()=>['sessionStorage','localStorage'].map(name=>{try{return name==='sessionStorage'?sessionStorage:localStorage;}catch{return null;}}).filter(Boolean);
  const session={
    read(){for(const store of stores())try{const saved=JSON.parse(store.getItem(SAVED));if(saved&&/^[A-Za-z0-9_-]{43}$/.test(saved.session)&&typeof saved.email==='string')return saved;}catch{}return null;},
    write(value,remember){this.clear();try{(remember?localStorage:sessionStorage).setItem(SAVED,JSON.stringify(value));}catch{}},
    clear(){for(const store of stores())try{store.removeItem(SAVED);}catch{}},
  };
  let api='';try{api=core.apiBaseUrl(config.api?.baseUrl);}catch{}
  // status 0: sin respuesta. La sesión va en el cuerpo, nunca en la dirección ni en una cookie.
  async function call(path,body,extra={}){
    try{
      const response=await fetch(api+'/api/cuenta'+path,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000),...extra});
      let data=null;try{data=await response.json();}catch{}
      return {status:response.status,data:data||{}};
    }catch{return {status:0,data:{}};}
  }
  const $=id=>document.getElementById(id);
  const el=(tag,props={},children=[])=>{const node=document.createElement(tag);for(const [key,value] of Object.entries(props)){if(key==='text')node.textContent=value;else if(key==='click')node.addEventListener('click',value);else node.setAttribute(key,value);}node.append(...children);return node;};
  const place=address=>(address.label?address.label+' · ':'')+address.recipient+' · '+address.street;

  // ---- cuenta.html ----
  function accountPage(){
    const signin=$('account-signin'),panel=$('account-panel'),noticeBox=$('account-notice'),emailForm=$('account-email-form'),codeForm=$('account-code-form');
    let current=session.read(),data=null,pending=null,busy=false,googleReady=false;
    const fromOrder=new URLSearchParams(location.search).get('volver')==='pedido'; // Solo ese valor: nunca una dirección escrita por otro sitio.

    function notice(text,actions=[]){noticeBox.replaceChildren(el('p',{text}),...(actions.length?[el('div',{class:'actions'},actions)]:[]));noticeBox.hidden=false;}
    const quiet=()=>{noticeBox.hidden=true;noticeBox.replaceChildren();};
    // Una acción a la vez; el botón se desactiva mientras responde el servidor.
    async function once(button,task){if(busy)return;busy=true;button.disabled=true;try{return await task();}finally{busy=false;button.disabled=false;}}
    const problem=answer=>answer.status===0?OFFLINE:answer.status===429?'Hiciste varios intentos seguidos. Espera unos minutos.':'No pudimos completar la acción. Intenta de nuevo.';

    function empty(){data=null;for(const id of ['account-who','account-orders','account-addresses','account-dates','account-erase-error'])$(id).replaceChildren();$('account-erase-confirm').checked=false;$('address-form').hidden=true;$('date-form').hidden=true;}
    function signedOut(text){
      current=null;session.clear();empty();panel.hidden=true;signin.hidden=false;showEmail();
      if(text)notice(text);else quiet();
      loadGoogle();
    }
    // true si la sesión ya no sirve: se limpia todo y se pide entrar de nuevo.
    const ended=answer=>{if(answer.status!==401)return false;signedOut(ENDED);return true;};

    // Entrar
    function showEmail(){pending=null;emailForm.hidden=false;codeForm.hidden=true;$('account-code').value='';for(const id of ['account-email-error','account-code-error'])$(id).textContent='';}
    async function enter(answer,remember){
      session.write({session:answer.data.session,email:answer.data.email},remember);current=session.read()||{session:answer.data.session,email:answer.data.email};
      if(fromOrder&&session.read()){location.href='/pedido.html';return;}
      await show({focus:true});
    }
    const remember=()=>$('account-remember').checked;
    async function sendCode(button,error){
      const email=$('account-email').value.trim();error.textContent='';
      if(!EMAIL.test(email)){error.textContent='Escribe un correo electrónico válido.';$('account-email').focus();return;}
      await once(button,async()=>{
        const answer=await call('/codigo',{email});
        if(answer.status!==200||!answer.data.request){
          error.textContent=answer.data.code==='wait'?'Ya enviamos varios códigos a ese correo. Revisa tu bandeja y la carpeta de spam, o espera 15 minutos.':answer.data.code==='closed'?'Por hoy ya no podemos enviar más códigos. Puedes comprar sin cuenta como siempre.':answer.data.code==='email'?'Escribe un correo electrónico válido.':answer.status===503?'No pudimos enviar el correo. Intenta en unos minutos.':problem(answer);
          return;
        }
        quiet();pending=answer.data.request;emailForm.hidden=true;codeForm.hidden=false;$('account-code').value='';$('account-code-error').textContent='';
        $('account-code-text').textContent='Enviamos un código de 6 números a '+email+'. Vence en 10 minutos. Si no lo ves, revisa la carpeta de spam.';$('account-code').focus();
      });
    }
    emailForm.addEventListener('submit',event=>{event.preventDefault();return sendCode($('account-email-submit'),$('account-email-error'));});
    $('account-code-again').addEventListener('click',()=>sendCode($('account-code-again'),$('account-code-error')));
    $('account-code-change').addEventListener('click',()=>{showEmail();$('account-email').focus();});
    codeForm.addEventListener('submit',async event=>{
      event.preventDefault();const code=$('account-code').value.replace(/\s/g,''),error=$('account-code-error');error.textContent='';
      if(!/^\d{6}$/.test(code)){error.textContent='Escribe los 6 números del código.';$('account-code').focus();return;}
      await once($('account-code-submit'),async()=>{
        const keep=remember(),answer=await call('/entrar',{request:pending,code,remember:keep});
        if(answer.status===200&&answer.data.session){await enter(answer,keep);return;}
        error.textContent=answer.data.code==='wrong_code'?'El código no coincide. Revísalo e intenta de nuevo.':answer.data.code==='expired'?'El código venció o se agotaron los intentos. Pide otro.':problem(answer);$('account-code').focus();
      });
    });
    // El botón de Google se carga solo aquí y solo mientras no hay sesión.
    async function withGoogle(credential){
      const keep=remember(),answer=await call('/google',{credential,remember:keep});
      if(answer.status===200&&answer.data.session){await enter(answer,keep);return;}
      notice(answer.data.code==='google_email'?'Google no puede confirmar ese correo. Entra con un código por correo.':answer.status===401?'No pudimos comprobar tu cuenta de Google. Intenta de nuevo o entra con un código por correo.':problem(answer));
    }
    function loadGoogle(){
      const client=config.accounts?.googleClientId,holder=$('account-google');if(!client||googleReady)return;googleReady=true;
      $('account-google-box').hidden=false;
      if(client==='demo'){holder.append(el('button',{type:'button',class:'btn secondary',text:'Continuar con Google (demostración)',click:()=>withGoogle('demo:'+($('account-email').value.trim()||'cliente.demo@gmail.com'))}));return;}
      const script=el('script',{src:GOOGLE,async:''});
      script.addEventListener('load',()=>{
        const google=window.google?.accounts?.id;if(!google){$('account-google-box').hidden=true;return;}
        google.initialize({client_id:client,auto_select:false,callback:answer=>withGoogle(answer.credential)});
        google.renderButton(holder,{type:'standard',theme:'outline',size:'large',shape:'pill',text:'continue_with',locale:'es-419'});
      });
      // Si Google no carga (bloqueadores, red), queda el código por correo.
      script.addEventListener('error',()=>{$('account-google-box').hidden=true;});
      document.head.append(script);
    }

    // Pedidos
    async function repeat(order,button){
      quiet();
      await once(button,async()=>{
        const answer=await call('/repetir',{session:current.session,order});if(ended(answer))return;
        if(answer.status!==200){notice(answer.status===503?'No pudimos revisar el catálogo en este momento. Intenta en unos minutos.':problem(answer));return;}
        const {items,missing}=answer.data,browse=el('a',{href:'/catalogo.html',class:'btn'+(items.length?' secondary':''),text:'Explorar arreglos'});
        if(!items.length){notice('Los arreglos de ese pedido ya no se pueden comprar en línea. Tu carrito no cambió.',[browse]);noticeBox.scrollIntoView({block:'center'});return;}
        // Se fija la cantidad en lugar de sumarla: repetir el clic no duplica el pedido.
        const next=new Map(window.FloristCart.items().map(item=>[item.id,item.quantity]));for(const item of items)next.set(item.id,item.quantity);
        window.FloristCart.update([...next].map(([id,quantity])=>({id,quantity})));
        if(!missing.length){location.href='/carrito.html';return;}
        notice('Agregamos lo disponible a tu carrito. Ya no se puede comprar en línea: '+missing.join(', ')+'.',[el('a',{href:'/carrito.html',class:'btn',text:'Ver carrito'}),browse]);noticeBox.scrollIntoView({block:'center'});
      });
    }
    function drawOrders(){
      const box=$('account-orders');
      if(!data.orders){box.replaceChildren(el('p',{text:'No pudimos consultar tus pedidos en este momento. Recarga la página en unos minutos.'}));return;}
      if(!data.orders.length){box.replaceChildren(el('p',{text:'Todavía no hay pedidos pagados en línea con este correo.'}));return;}
      box.replaceChildren(el('ul',{class:'account-list'},data.orders.map(order=>{
        const again=el('button',{type:'button',class:'btn secondary',text:'Pedir de nuevo','aria-label':'Pedir de nuevo el pedido '+order.order});again.addEventListener('click',()=>repeat(order.order,again));
        return el('li',{},[el('p',{class:'account-item-title'},[el('strong',{text:order.label}),el('span',{class:'micro',text:' · '+order.order})]),
          el('p',{text:order.items.map(item=>(item.quantity?item.quantity+' × ':'')+item.name).join(', ')}),
          el('p',{class:'micro',text:'Entrega: '+order.delivery+' · Recibe: '+order.recipient+' · Total: '+core.money(order.totalCents/100)+' MXN'}),
          el('div',{class:'actions'},[el('a',{href:'/mi-pedido.html#'+order.order+'.'+order.key,class:'btn secondary',text:'Ver pedido','aria-label':'Ver pedido '+order.order}),again])]);
      })));
    }

    // Direcciones y fechas: una lista y un formulario cada una.
    function book({kind,list,box,form,prefix,none,title,detail,read,fill,messages,first}){
      let editing=null;const error=name=>$(prefix+'-'+name+'-error');
      const clear=()=>{for(const name of [...Object.keys(messages),'form'])if(error(name))error(name).textContent='';};
      const close=()=>{form.hidden=true;editing=null;clear();};
      function edit(item){editing=item?.id||null;clear();fill(item);$(prefix+'-legend').textContent=item?'Editar':title.add;form.hidden=false;$(prefix+'-'+first).focus();}
      function draw(){
        const items=data[list];
        box.replaceChildren(items.length?el('ul',{class:'account-list'},items.map(item=>{
          const remove=el('button',{type:'button',class:'inline-link',text:'Borrar','aria-label':'Borrar '+title.of(item)});
          remove.addEventListener('click',()=>once(remove,async()=>{const answer=await call('/borrar',{session:current.session,kind,id:item.id});if(ended(answer))return;if(answer.status!==200){notice(problem(answer));return;}quiet();data[list]=answer.data[list];close();draw();$(prefix+'-add').focus();}));
          return el('li',{},[el('p',{class:'account-item-title'},[el('strong',{text:title.of(item)})]),el('p',{class:'micro',text:detail(item)}),el('div',{class:'account-item-actions'},[el('button',{type:'button',class:'inline-link',text:'Editar','aria-label':'Editar '+title.of(item),click:()=>edit(item)}),remove])]);
        })):el('p',{text:none}));
      }
      $(prefix+'-add').addEventListener('click',()=>edit(null));$(prefix+'-cancel').addEventListener('click',()=>{close();$(prefix+'-add').focus();});
      form.addEventListener('submit',async event=>{
        event.preventDefault();clear();
        await once($(prefix+'-submit'),async()=>{
          const answer=await call('/guardar',{session:current.session,kind,item:{...(editing?{id:editing}:{}),...read()}});if(ended(answer))return;
          if(answer.status===200){data[list]=answer.data[list];close();draw();$(prefix+'-add').focus();return;}
          const field=answer.data.code;
          if(answer.status===400&&messages[field]){error(field).textContent=messages[field];$(prefix+'-'+field).focus();return;}
          error('form').textContent=field==='full'?'Llegaste al máximo. Borra alguna para agregar otra.':problem(answer);
        });
      });
      return {draw,close};
    }
    const ADDRESS=['label','recipient','street','neighborhood','postalCode','zone'];
    const addresses=book({kind:'address',list:'addresses',box:$('account-addresses'),form:$('address-form'),prefix:'address',first:'label',none:'Todavía no guardas direcciones.',
      title:{add:'Nueva dirección',of:item=>item.label||item.recipient},detail:item=>item.recipient+' · '+item.street+', '+item.neighborhood+', C.P. '+item.postalCode+(item.zone?' · '+item.zone:''),
      messages:{label:'Usa hasta 40 caracteres.',recipient:'Escribe el nombre de quien recibe.',street:'Escribe la calle y el número.',neighborhood:'Escribe la colonia.',postalCode:'Escribe un código postal de cinco dígitos.',zone:'Elige una zona de la lista.'},
      fill(item){$('address-zone').replaceChildren(el('option',{value:'',text:'Elegir después'}),...data.zones.map(zone=>el('option',{value:zone,text:zone})));for(const name of ADDRESS)$('address-'+name).value=item?.[name]||'';},
      read:()=>Object.fromEntries(ADDRESS.map(name=>[name,$('address-'+name).value.trim()]))});
    const dates=book({kind:'date',list:'dates',box:$('account-dates'),form:$('date-form'),prefix:'date',first:'title',none:'Todavía no guardas fechas.',
      title:{add:'Nueva fecha',of:item=>item.title},detail:item=>item.day+' de '+MONTHS[item.month-1]+(item.remind?' · Quiero recordatorio':' · Sin recordatorio'),
      messages:{title:'Escribe qué se celebra, hasta 60 caracteres.',day:'Elige un día que exista en ese mes.'},
      fill(item){$('date-title').value=item?.title||'';$('date-day').value=item?String(item.day):'';$('date-month').value=String(item?.month||1);$('date-remind').checked=Boolean(item?.remind);},
      read:()=>({title:$('date-title').value.trim(),day:Number($('date-day').value),month:Number($('date-month').value),remind:$('date-remind').checked})});

    // Salir
    // Primero se limpia este dispositivo y después se avisa al servidor: en un equipo compartido no hay que esperar la red.
    async function leave(everywhere){
      const {session:token}=current;
      try{sessionStorage.removeItem('aurea-my-order-v1');}catch{}
      signedOut(everywhere?'Cerrando la sesión en tus otros dispositivos…':'Cerraste la sesión en este dispositivo.');
      const answer=await call('/salir',{session:token,everywhere},{keepalive:true});
      if(everywhere&&!current)notice(answer.status===200?'Cerraste la sesión en todos tus dispositivos.':'Cerraste la sesión aquí, pero no pudimos cerrarla en tus otros dispositivos. Entra e intenta de nuevo.');
    }
    $('account-leave').addEventListener('click',()=>leave(false));
    $('account-leave-all').addEventListener('click',()=>leave(true));
    $('account-erase').addEventListener('click',()=>{
      const error=$('account-erase-error');error.textContent='';
      if(!$('account-erase-confirm').checked){error.textContent='Marca la casilla para confirmar.';$('account-erase-confirm').focus();return;}
      return once($('account-erase'),async()=>{
        const answer=await call('/eliminar',{session:current.session,confirm:true});if(ended(answer))return;
        if(answer.status!==200){error.textContent='No pudimos eliminar tu cuenta. Intenta de nuevo.';return;}
        signedOut('Eliminamos tu cuenta con sus direcciones y fechas.');
      });
    });

    async function show({focus=false}={}){
      quiet();
      const asked=current,answer=await call('',{session:asked.session});
      $('account-loading').hidden=true;
      if(asked!==current||ended(answer))return;
      if(answer.status!==200){notice(problem(answer),[el('button',{type:'button',class:'btn',text:'Reintentar',click:()=>show()})]);return;}
      data=answer.data;signin.hidden=true;panel.hidden=false;$('account-who').textContent=data.email;
      drawOrders();addresses.draw();dates.draw();
      if(focus)$('account-title').focus();
    }
    if(!api){$('account-loading').hidden=true;notice('Las cuentas no están disponibles en este momento. Puedes comprar sin cuenta.');return;}
    if(current)return show();
    $('account-loading').hidden=true;signin.hidden=false;loadGoogle();
    if(fromOrder)notice('Entra para usar tus direcciones guardadas en tu pedido. Es opcional.',[el('a',{href:'/pedido.html',class:'btn secondary',text:'Seguir sin iniciar sesión'})]);
  }

  // ---- pedido.html ----
  // Solo ayuda a llenar el formulario. Si algo falla aquí, la compra sigue exactamente igual.
  async function checkoutHelp(){
    // A todos se les ofrece igual: decir que un correo ya tiene cuenta revelaría a cualquiera quién es cliente.
    const invite=()=>{$('account-invite').hidden=false;};
    const saved=session.read();if(!api)return;
    if(!saved){invite();return;}
    const answer=await call('',{session:saved.session});
    if(answer.status===401){session.clear();invite();return;}
    if(answer.status!==200)return;
    const {addresses,contact,email}=answer.data,put=(id,value)=>{if(value&&!$(id).value)$(id).value=value;};
    put('name',contact?.name);put('email',email);
    const zone=()=>{try{const value=sessionStorage.getItem('aurea-cart-zone')||'';return value==='__otra'?'':value;}catch{return '';}};
    $('account-keep').hidden=false;
    if(addresses.length){
      const select=$('account-address'),hint=$('account-address-hint');
      select.replaceChildren(el('option',{value:'',text:'Escribir otra dirección'}),...addresses.map(address=>el('option',{value:address.id,text:place(address)})));
      select.addEventListener('change',()=>{
        const address=addresses.find(item=>item.id===select.value);hint.textContent='';if(!address)return;
        for(const id of ['recipient','street','neighborhood','postalCode'])$(id).value=address[id];
        const chosen=zone();if(address.zone&&chosen&&address.zone!==chosen)hint.textContent='Esta dirección está en '+address.zone+', pero en tu carrito elegiste '+chosen+'. Cambia la zona en el carrito para que el envío sea correcto.';
      });
      $('account-saved').hidden=false;
    }
    // El servidor valida la dirección y no la duplica si ya estaba guardada.
    $('checkout-form').addEventListener('submit',()=>{
      if(!$('account-keep-address').checked)return;
      return call('/guardar',{session:saved.session,kind:'address',item:{label:'',...Object.fromEntries(['recipient','street','neighborhood','postalCode'].map(id=>[id,$(id).value.trim()])),zone:zone()}},{keepalive:true});
    });
  }

  document.addEventListener('DOMContentLoaded',()=>{
    if($('account-signin'))return accountPage();
    if($('checkout-form')&&$('account-saved'))return checkoutHelp();
  });
})();
