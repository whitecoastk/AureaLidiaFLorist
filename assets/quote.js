// Cotización con foto: reduce la imagen en el navegador para que suba rápido y la envía al servidor,
// que vuelve a validarla y comprimirla. Aquí no se decide nada sobre qué se acepta.
(function(){
  'use strict';
  const core=window.FloristCore,config=window.FLORIST_CONFIG;
  const MAX_BYTES=8*1024*1024,TYPES=['image/jpeg','image/png','image/webp'];
  const MESSAGES={name:'Escribe tu nombre.',contact:'Escribe un teléfono de 10 dígitos o un correo electrónico.',message:'El mensaje admite hasta 1,000 caracteres.',image:'Elige una foto JPG, PNG o WebP de hasta 8 MB.'};
  document.addEventListener('DOMContentLoaded',()=>{
    const form=document.getElementById('quote-form');if(!form)return;
    const $=id=>document.getElementById(id);
    const input=$('quote-image'),preview=$('quote-preview'),noticeBox=$('quote-notice'),button=$('quote-submit');
    const whatsapp=text=>core.whatsappUrl(config.whatsapp,text);
    let api='';try{api=core.apiBaseUrl(config.api?.baseUrl);}catch{}
    let previewUrl='',busy=false;
    const float=document.querySelector('.contact-float');if(float)float.hidden=true;

    function notice(text,withWhatsapp){
      noticeBox.replaceChildren(document.createTextNode(text+' '));
      if(withWhatsapp){const link=document.createElement('a');link.className='btn secondary';link.href=whatsapp('Hola, quiero cotizar un arreglo con una foto de referencia.');link.target='_blank';link.rel='noopener noreferrer';link.textContent='Enviar por WhatsApp ↗';noticeBox.append(link);}
      noticeBox.hidden=false;
    }
    if(!api){form.hidden=true;notice('Por ahora no podemos recibir fotos en la página. Envíanos tu foto por WhatsApp y te cotizamos.',true);return;}

    const fields={name:$('quote-name'),contact:$('quote-contact'),message:$('quote-message'),image:input};
    function error(field,text){
      const target=$(fields[field].id+'-error');if(target)target.textContent=text||'';
      fields[field].setAttribute('aria-invalid',String(Boolean(text)));
    }
    function validate(){
      const errors={},contact=fields.contact.value.trim(),digits=contact.replace(/[\s().+-]/g,''),file=input.files?.[0];
      if(!file||!TYPES.includes(file.type)||file.size>MAX_BYTES||!file.size)errors.image=MESSAGES.image;
      if(fields.name.value.trim().length<2)errors.name=MESSAGES.name;
      if(!(contact.includes('@')?/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(contact):/^(?:521?)?\d{10}$/.test(digits)))errors.contact=MESSAGES.contact;
      if(fields.message.value.length>1000)errors.message=MESSAGES.message;
      return errors;
    }
    function show(errors){
      for(const field of ['image','name','contact','message'])error(field,errors[field]);
      const first=['image','name','contact','message'].find(field=>errors[field]);
      if(first)fields[first].focus();
      return !first;
    }
    input.addEventListener('change',()=>{
      if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl='';preview.hidden=true;preview.removeAttribute('src');
      const file=input.files?.[0];if(!file)return;
      if(!TYPES.includes(file.type)||file.size>MAX_BYTES){error('image',MESSAGES.image);input.value='';return;}
      error('image','');previewUrl=URL.createObjectURL(file);preview.src=previewUrl;preview.hidden=false;
    });
    preview.addEventListener('error',()=>{preview.hidden=true;error('image','No pudimos leer la imagen. Elige otra foto.');input.value='';});
    window.addEventListener('pagehide',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);});

    // Reduce a 2000 px de lado mayor. Si el navegador no puede, se envía el archivo original.
    async function shrink(file){
      try{
        const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
        const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height));
        if(scale===1&&file.size<=1024*1024)return file;
        const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
        const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
        bitmap.close?.();
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.86));
        return blob&&blob.size&&blob.size<file.size?blob:file;
      }catch{return file;}
    }

    form.addEventListener('submit',async event=>{
      event.preventDefault();if(busy)return;
      if(!show(validate()))return;
      busy=true;button.disabled=true;button.setAttribute('aria-busy','true');button.textContent='Enviando tu foto…';noticeBox.hidden=true;
      const body=new FormData();
      body.set('name',fields.name.value.trim());body.set('contact',fields.contact.value.trim());body.set('message',fields.message.value.trim());body.set('website',$('quote-website').value);
      body.set('image',await shrink(input.files[0]),'foto.jpg');
      let status=0,data={};
      try{
        const response=await fetch(api+'/api/cotizaciones',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',body,signal:AbortSignal.timeout(60000)});
        status=response.status;try{data=await response.json();}catch{}
      }catch{}
      busy=false;button.disabled=false;button.setAttribute('aria-busy','false');button.textContent='Enviar para cotizar';
      if(status===201&&typeof data.folio==='string'){
        form.hidden=true;if(previewUrl)URL.revokeObjectURL(previewUrl);
        $('quote-done-text').textContent='Tu folio es '+data.folio+'. Revisaremos tu foto y te responderemos al contacto que dejaste con opciones y precio.';
        const actions=$('quote-done-actions');actions.replaceChildren();
        const link=document.createElement('a');link.className='btn';link.href=whatsapp('Hola, envié una foto para cotizar. Mi folio es '+data.folio+'.');link.target='_blank';link.rel='noopener noreferrer';link.textContent='Avisar por WhatsApp ↗';
        const back=document.createElement('a');back.className='btn secondary';back.href='/catalogo.html';back.textContent='Ver el catálogo';
        actions.append(link,back);$('quote-done').hidden=false;$('quote-done-title').focus();
        return;
      }
      if(status===400&&MESSAGES[data.code]){show({[data.code]:MESSAGES[data.code]});return;}
      if(status===413){show({image:MESSAGES.image});return;}
      if(status===429){notice(typeof data.error==='string'?data.error:'Recibimos muchas cotizaciones. Intenta más tarde.',true);return;}
      notice('No pudimos recibir tu foto. Revisa tu conexión e intenta de nuevo, o envíala por WhatsApp.',true);
    });
  });
})();
