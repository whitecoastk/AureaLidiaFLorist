// Clip de ejemplo para desarrollo y pruebas: misma interfaz que server/src/clip.mjs, sin red ni dinero.
// Tokens: tok_aprobada · tok_rechazada · tok_3ds (queda pendiente hasta confirm) · tok_perdida (cobra pero la respuesta se pierde).
import crypto from 'node:crypto';
import {ClipError} from '../src/clip.mjs';

// Página que imita la verificación 3D Secure del banco dentro del marco, para probar el recorrido completo.
export function fakeClipRoutes(fake){
  const page=`<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Verificación de ejemplo</title>
<style>body{font:16px/1.5 system-ui;margin:0;padding:32px;background:#fffdf9;color:#283b31}button{font:inherit;min-height:48px;padding:10px 20px;margin:8px 8px 0 0;border-radius:5px;border:1px solid #284f3d;background:#284f3d;color:#fff;cursor:pointer}button.no{background:transparent;color:#284f3d}</style>
<h1>Verificación de ejemplo</h1><p>Esta pantalla simula la verificación de tu banco. No es un cobro real.</p>
<button id="si" type="button">Aprobar</button><button id="no" class="no" type="button">Rechazar</button>
<script>
const pago=new URLSearchParams(location.search).get('pago');
async function resolver(aprobado){await fetch('/dev/3ds/confirmar?pago='+encodeURIComponent(pago)+'&aprobado='+(aprobado?'1':'0'));parent.postMessage({paymentId:pago},'*');document.body.textContent='Listo. Puedes cerrar esta ventana.';}
document.getElementById('si').addEventListener('click',()=>resolver(true));document.getElementById('no').addEventListener('click',()=>resolver(false));
</script></html>`;
  return [
    {method:'GET',path:'/dev/3ds',handler:()=>new Response(page,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})},
    // GET a propósito: la página de ejemplo vive en el mismo origen del servidor y así no envía cabecera Origin. Solo existe con datos de ejemplo.
    {method:'GET',path:'/dev/3ds/confirmar',handler:request=>{
      const params=new URL(request.url).searchParams;
      return new Response(JSON.stringify({ok:fake.confirm(params.get('pago')||'',params.get('aprobado')!=='0')}),{status:200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
    }},
  ];
}

export function createFakeClip({actionBase='http://127.0.0.1:8787/dev/3ds'}={}){
  const payments=new Map();
  const make=(input,status,code)=>{
    const payment={id:crypto.randomUUID(),status,code,amountCents:input.amountCents,currency:'MXN',receipt:status==='approved'?'DEMO'+String(payments.size+1).padStart(3,'0'):'',reference:input.reference,actionUrl:null};
    payments.set(payment.id,payment);return payment;
  };
  return {
    async charge(input){
      if(input.token==='tok_aprobada')return {...make(input,'approved','AP-PAI01')};
      if(input.token==='tok_rechazada')return {...make(input,'rejected','RE-ISS01')};
      if(input.token==='tok_3ds'){const payment=make(input,'pending','PE-3DS01');payment.actionUrl=actionBase+'?pago='+payment.id;return {...payment};}
      if(input.token==='tok_perdida'){make(input,'approved','AP-PAI01');throw new ClipError('unknown','Clip no respondió.');}
      throw new ClipError('invalid','Clip no aceptó los datos de la tarjeta.');
    },
    async get(id){
      const payment=payments.get(id);
      if(!payment)throw new ClipError('not_found','Clip no encontró ese pago.');
      return {...payment};
    },
    // Simula que el cliente terminó la verificación 3D Secure.
    confirm(id,approved=true){
      const payment=payments.get(id);if(!payment||payment.status!=='pending')return false;
      Object.assign(payment,approved?{status:'approved',code:'AP-PAI01',receipt:'DEMO3DS',actionUrl:null}:{status:'rejected',code:'RE-3DS01',actionUrl:null});
      return true;
    },
    payments:()=>[...payments.values()].map(payment=>({...payment})),
  };
}
