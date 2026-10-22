const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),core=require('../assets/core.js');
function fixture(responses){
 const nodes=new Map(),created=[],handlers={},calls=[];let sequence=0;
 function node(){const n={hidden:false,value:'',checked:false,textContent:'',dataset:{},listeners:{},children:[],addEventListener(name,fn){this.listeners[name]=fn;},setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},append(...values){this.children.push(...values);},replaceChildren(...values){this.children=values;},after(){},focus(){},scrollIntoView(){},click(){return this.listeners.click?.({currentTarget:this,preventDefault(){}});}};return n;}
 const get=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
 const fields=['budget','date','time','region','neighborhood','borough','postalCode','dedication','flowerPreference','colorPreference','presentation','customization','notes','accepted'];
 const form=get('order-form');form.elements=Object.fromEntries(fields.map(id=>[id,get(id)]));form.querySelector=()=>get('next');form.querySelectorAll=()=>[];
 Object.assign(form.elements.budget,{value:'500'});Object.assign(form.elements.date,{value:core.localDate(new Date(Date.now()+86400000))});form.elements.time.value='flexible';form.elements.region.value='cdmx';form.elements.neighborhood.value='Zona sintética';form.elements.borough.value='Cuauhtémoc';form.elements.postalCode.value='06500';form.elements.accepted.checked=true;
 const document={getElementById:get,addEventListener:(name,fn)=>handlers[name]=fn,querySelectorAll:()=>[],querySelector:()=>node(),createElement:()=>{const n=node();created.push(n);return n;},createTextNode:text=>text};
 const context={document,URL,URLSearchParams,AbortSignal,location:{search:''},crypto:{randomUUID:()=>`72000000-0000-4000-8000-${String(++sequence).padStart(12,'0')}`},matchMedia:()=>({matches:true}),navigator:{},fetch:async(url,opts)=>{calls.push({url,opts});const r=responses.shift();if(r==='timeout')throw Error('No se confirmó el guardado.');return Response.json(r?.error?{error:{code:r.error}}:{id:'receipt',reference:'AL-'+opts.headers['Idempotency-Key']},{status:r?.error?503:201});},window:{addEventListener(){},FloristCore:core,FloristAnalytics:{attribution:()=>({brand:'Áurea Lidia'}),track(){}},FLORIST_CONFIG:{minimumCustomBudget:250,whatsapp:'525618689260',webRequests:{enabled:true,endpoint:'https://fixture.supabase.co/functions/v1/web-requests'}}}};
 vm.runInNewContext(fs.readFileSync('assets/order.js','utf8'),context);
 return {nodes,get,created,calls,form,ready:()=>handlers.DOMContentLoaded(),review:()=>{get('next').click();form.listeners.submit({preventDefault(){}});},save:()=>created.find(n=>n.textContent==='Guardar solicitud para seguimiento').click(),consent:()=>created.find(n=>n.id==='web-save-consent')};
}
test('Guardado es opcional; un timeout conserva clave y cuerpo y WhatsApp sigue disponible',async()=>{
 const f=fixture(['timeout',{}]);await f.ready();f.review();
 await f.save();assert.equal(f.calls.length,0);f.consent().checked=true;
 const wa=f.get('send-whatsapp').href;await f.save();assert.equal(f.calls.length,1);assert.equal(f.get('send-whatsapp').href,wa);
 await f.save();assert.equal(f.calls.length,2);assert.equal(f.calls[0].opts.body,f.calls[1].opts.body);assert.equal(f.calls[0].opts.headers['Idempotency-Key'],f.calls[1].opts.headers['Idempotency-Key']);
 assert.match(f.get('request-reference').textContent,/guardada para revisión/);assert.equal(JSON.parse(f.calls[0].opts.body).hasReference,false);
});
test('Editar tras un intento de guardado crea otra referencia y exige consentimiento nuevamente',async()=>{
 const f=fixture([{},{}]);await f.ready();f.review();f.consent().checked=true;await f.save();
 const original=f.calls[0].opts.headers['Idempotency-Key'];f.form.elements.notes.value='Edición sintética';f.review();assert.equal(f.consent().checked,false);
 f.consent().checked=true;await f.save();assert.notEqual(f.calls[1].opts.headers['Idempotency-Key'],original);assert.equal(JSON.parse(f.calls[1].opts.body).notes,'Edición sintética');
});
