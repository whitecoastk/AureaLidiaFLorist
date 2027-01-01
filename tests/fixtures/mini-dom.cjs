// DOM mínimo para ejecutar los scripts de una página sin navegador: elementos por id tomados del HTML generado.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');

class Element{
  constructor(tag,attributes={}){this.tagName=tag.toUpperCase();this.attributes={...attributes};this.children=[];this.listeners={};this.hidden='hidden' in attributes;this.own='';this.value=attributes.value||'';this.checked='checked' in attributes;this.disabled=false;this.dataset={};this.parent=null;for(const [key,value] of Object.entries(attributes))if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-(\w)/g,(_,c)=>c.toUpperCase())]=value;}
  get textContent(){return this.own+this.children.map(child=>typeof child==='string'?child:child.textContent).join('');}
  set textContent(value){this.children=[];this.own=String(value);}
  setAttribute(key,value){this.attributes[key]=String(value);if(key==='value')this.value=String(value);if(key==='hidden')this.hidden=true;if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-(\w)/g,(_,c)=>c.toUpperCase())]=String(value);}
  getAttribute(key){return this.attributes[key]??null;}
  removeAttribute(key){delete this.attributes[key];}
  append(...nodes){for(const node of nodes){if(node instanceof Element)node.parent=this;this.children.push(node);}}
  replaceChildren(...nodes){this.own='';this.children=[];this.append(...nodes);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);}
  after(...nodes){(this.nextNodes||=[]).push(...nodes);}
  before(...nodes){(this.previousNodes||=[]).push(...nodes);}
  addEventListener(type,listener){(this.listeners[type]||=[]).push(listener);}
  async fire(type,extra={}){for(const listener of this.listeners[type]||[])await listener({preventDefault(){},target:this,currentTarget:this,...extra});}
  focus(){Element.focused=this;}
  querySelector(selector){return this.find(node=>node.tagName===selector.toUpperCase())||new Element(selector);}
  scrollIntoView(){}
  closest(){return this.parent||(this.parent=new Element('div'));}
  get classList(){
    const read=()=>new Set((this.attributes.class||'').split(/\s+/).filter(Boolean)),write=set=>{this.attributes.class=[...set].join(' ');};
    return {contains:name=>read().has(name),add:name=>write(read().add(name)),remove:name=>{const set=read();set.delete(name);write(set);},toggle(name,on=!read().has(name)){this[on?'add':'remove'](name);return on;}};
  }
  get options(){return this.all().filter(node=>node.tagName==='OPTION');}
  get selectedOptions(){return this.options.filter(option=>option.value===this.value);}
  showModal(){this.open=true;}
  close(){this.open=false;}
  get id(){return this.attributes.id||'';} get name(){return this.attributes.name||'';}
  get href(){return this.attributes.href||'';} set href(value){this.attributes.href=value;}
  all(){return this.children.flatMap(child=>child instanceof Element?[child,...child.all()]:[]);}
  find(test){return this.all().find(test);}
  button(text){return this.all().find(node=>['BUTTON','A'].includes(node.tagName)&&node.textContent===text);}
}

// html: archivo generado o texto. responses: ruta → respuesta o función(cuerpo). url: dirección con la que se abre la página.
function open({html,scripts,url,responses={},session={},local={},config,catalog={},dataset={},visit=null}){
  const source=/</.test(html)?html:fs.readFileSync(path.join(root,html),'utf8'),ids={};
  for(const [,tag,raw] of source.matchAll(/<([a-z0-9]+)\b([^>]*\bid="[^"]+"[^>]*)>/g)){
    const attributes=Object.fromEntries([...raw.matchAll(/([a-z-]+)(?:="([^"]*)")?/g)].map(([,key,value])=>[key,value??'']));
    ids[attributes.id]=new Element(tag,attributes);
  }
  for(const element of Object.values(ids))if(element.tagName==='FORM')element.elements=ids; // En estas páginas cada campo tiene el mismo id y nombre.
  const memory=data=>({data,getItem(key){return Object.hasOwn(data,key)?data[key]:null;},setItem(key,value){data[key]=String(value);},removeItem(key){delete data[key];}});
  const location=new URL(url),calls=[],listeners={},visited=[];
  const place={get hash(){return location.hash;},get pathname(){return location.pathname;},get search(){return location.search;},get origin(){return location.origin;},get href(){return location.href;},set href(value){visited.push(value);},assign(value){visited.push(value);},reload(){visited.push('recarga');}};
  const document={readyState:'loading',getElementById:id=>ids[id]||null,createElement:tag=>new Element(tag),createTextNode:text=>String(text),querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(type,listener)=>{(listeners[type]||=[]).push(listener);},head:new Element('head'),body:new Element('body'),documentElement:{dataset},dispatchEvent(){}};
  const fetch=async(target,options={})=>{
    const {pathname}=new URL(target,location),body=options.body?JSON.parse(options.body):null;
    calls.push({path:pathname,url:String(target),body,options});
    let answer=responses[pathname];if(typeof answer==='function')answer=await answer(body);
    if(!answer)throw Error('sin red');
    return {ok:answer.status<400,status:answer.status,json:async()=>answer.body??{}};
  };
  const window={FloristCore:require('../../assets/core.js'),FLORIST_CONFIG:config||{whatsapp:'525618689260',api:{baseUrl:'https://api.test'},pricing:{ivaRate:0.16}},addEventListener:(type,listener)=>{(listeners['window:'+type]||=[]).push(listener);},matchMedia:()=>({matches:true}),...catalog};
  // Historial: atrás y adelante avisan con popstate, como el navegador.
  const visits=[{state:visit,href:location.href}];let at=0;
  const move=step=>{if(!visits[at+step])return;at+=step;location.href=visits[at].href;for(const listener of listeners['window:popstate']||[])listener({state:visits[at].state});};
  const history={get state(){return visits[at].state;},get length(){return visits.length;},
    replaceState(state,_,next){if(next!==undefined)location.href=new URL(next,location.href).href;visits[at]={state,href:location.href};},
    pushState(state,_,next){if(next!==undefined)location.href=new URL(next,location.href).href;visits.splice(++at,visits.length,{state,href:location.href});},back(){move(-1);},forward(){move(1);}};
  const context={window,document,location:place,history,sessionStorage:memory(session),localStorage:memory(local),fetch,URL,URLSearchParams,AbortController,AbortSignal,JSON,Intl,Date,setTimeout,clearTimeout,setInterval,clearInterval,crypto:globalThis.crypto,matchMedia:()=>({matches:true}),console,CSS:{escape:String}};
  vm.createContext(context);
  for(const script of scripts)vm.runInContext(fs.readFileSync(path.join(root,script),'utf8'),context,{filename:script});
  const atLoad=location.href;
  return {ids,calls,session,local,visited,location,atLoad,window,document,history,focused:()=>Element.focused,
    ready:async()=>{for(const listener of listeners.DOMContentLoaded||[])await listener();await new Promise(resolve=>setImmediate(resolve));},
    emit:async(type,event={})=>{for(const listener of listeners[type.startsWith('document:')?type.slice(9):'window:'+type]||[])await listener(event);await new Promise(resolve=>setImmediate(resolve));}};
}
module.exports={open,Element};
