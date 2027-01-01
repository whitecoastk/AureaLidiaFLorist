// Ensayo del 14 de febrero en la computadora: un día completo con reloj simulado, contra el mismo servidor que se publica.
// No toca Google, la hoja real ni dinero. Uso: node server/dev/ensayo.mjs [--pedidos=80] [--arman=3] [--reparten=3]
// Cada persona es una rutina que mira su pantalla, trabaja y toca botones como lo hace la página: se actualiza cada 45 segundos
// y después de cada cambio. La hoja de ejemplo tarda lo que tarda Google y cuenta cuántas veces se le pide algo por minuto.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createFixtureSheets} from './fixture-sheets.mjs';
import {createApp} from '../src/http.mjs';
import {loadEnv} from '../src/env.mjs';
import {buildRoutes} from '../src/main.mjs';
import {createOrdersStore} from '../src/orders-store.mjs';
import {patiently} from '../src/sheets.mjs';
import {parsePayments,stage,paidOf} from '../src/payments.mjs';
import {ENTREGAS_ROWS,TEMPORADAS_ROWS,PICKUP} from '../src/defaults.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const DAY='2027-02-14',NEXT='2027-02-15',ORIGIN='http://127.0.0.1:4173',OWNER='propietario@example.com',SECOND=1000,MINUTE=60*SECOND;
const at=(hour,minute=0)=>Date.UTC(2027,1,14,hour+6,minute); // Hora de Ciudad de México.
export const LIMIT=60; // Lecturas y escrituras por minuto que Google permite a cada cuenta en la API de Sheets.

// Azar repetible: el mismo ensayo da siempre el mismo resultado.
function dice(seed){return ()=>{seed=seed*1664525+1013904223>>>0;return seed/4294967296;};}

// Reloj que salta al siguiente momento en que alguien tiene algo que hacer.
function createClock(start){
  let time=start,turn=0;const queue=[];
  const sleep=ms=>new Promise(wake=>queue.push({at:time+Math.max(0,ms),turn:turn++,wake}));
  async function run(tasks){
    let alive=tasks.length,failure=null;
    for(const task of tasks)task.catch(error=>{failure||=error;}).finally(()=>{alive--;});
    for(let idle=0;;){
      for(let index=0;index<6;index++)await new Promise(setImmediate);
      if(failure)throw failure;
      if(!alive)return;
      if(!queue.length){if(++idle>200)throw Error('El ensayo se quedó esperando algo que nunca llegó.');await new Promise(wake=>setTimeout(wake,2));continue;}
      idle=0;queue.sort((a,b)=>a.at-b.at||a.turn-b.turn);
      const next=queue.shift();time=next.at;next.wake();
    }
  }
  return {now:()=>time,sleep,run};
}

// La hoja de ejemplo con la demora de Google, su tope por minuto y una bitácora de lo que se le pidió.
function slowSheets(sheets,{clock,strict,log}){
  const delay=300,used=new Map();
  const through=(kind,name)=>(...args)=>patiently(()=>once(kind,name,args),{method:kind==='lecturas'?'GET':'POST',wait:clock.sleep,random:()=>.5});
  const once=async(kind,name,args)=>{
    const minute=kind+Math.floor(clock.now()/MINUTE),count=(used.get(minute)||0)+1;
    log.push({at:clock.now(),kind});
    if(strict&&count>LIMIT){await clock.sleep(40);throw Object.assign(Error('Google Sheets respondió 429'),{status:429});}
    used.set(minute,count);
    await clock.sleep(delay/2);const answer=await sheets[name](...args);await clock.sleep(delay/2);return answer;
  };
  return {...sheets,...Object.fromEntries(['readRows','readTable'].map(name=>[name,through('lecturas',name)])),...Object.fromEntries(['append','writeRange','writeRanges','updateRow'].map(name=>[name,through('escrituras',name)]))};
}

const PRODUCTS=['Ramo Mediano','Bouquet de Rosas Rojas','Ramo de rosas grande','El Amor de mi Vida','Amor Eterno','Dulce Encanto','Ramo de 50 gerberas'];
const PLACES=[['Cuauhtémoc','06000'],['Cuauhtémoc','06700'],['Benito Juárez','03100'],['Coyoacán','04100'],['Iztapalapa','09000'],['Miguel Hidalgo','11560'],['Azcapotzalco','02000'],['Gustavo A. Madero','07000']];
const CODES='ABCDEFGHJKLMNPQRSTUVWXYZ';
// Pedidos del día ya apartados: cuatro de cada diez de la página, el resto por WhatsApp o mostrador, la mitad con saldo. Nombres inventados.
export function dayOrders(count=80,day=DAY){
  const roll=dice(14),pick=list=>list[Math.floor(roll()*list.length)];
  return Array.from({length:count},(_,index)=>{
    const page=index%5<2,pickup=index%7===3,byHand=!page&&index%9===2,[zone,code]=pick(PLACES),time=['9:00–13:00','9:00–13:00','13:00–17:00','13:00–17:00','17:00–20:00','Horario flexible'][index%6];
    const quantity=index%11===0?2:1,products=quantity+' × '+(byHand?'Ramo de 50 rosas':pick(PRODUCTS))+(index%13===0?'; 1 × Dulce Encanto':''),total=900+Math.floor(roll()*12)*100,paid=page?0:index%2?total:Math.round(total/2);
    const stamp='2027-02-0'+(1+index%9)+' 1'+index%10+':20:00',number=String(index+1).padStart(3,'0');
    return ['AL-2702'+String(1+index%9).padStart(2,'0')+'-'+CODES[index%24]+CODES[Math.floor(index/24)]+(index%90+10),stamp,page||paid===total?'pagado':'apartado',products,total,'',0,total,'Cliente Ejemplo '+number,'+525500001'+number,page?'cliente'+number+'@example.com':'',
      'Persona Ejemplo '+number,pickup&&!page?PICKUP:zone,pickup&&!page?'':'Calle de Ejemplo '+(index+1)+', Centro, C.P. '+code,day,time,index%3?'Con cariño, número '+number:'',index%8===0?'Tocar el timbre de arriba':'',page?'pago-'+number:'',page?'R'+number:'',stamp,
      page?'Página':index%3?'WhatsApp':'Mostrador',paid||'',paid?stamp+' · $'+paid+' · transferencia · Propietario':'',byHand?'50 rosa roja; 5 follaje':''];
  });
}

// La hoja de ejemplo de ese día: con precio de temporada y cupo para lo apartado y un poco más. Al día siguiente, una mañana con solo 3 lugares.
export function createDaySheets({tabs,orders=dayOrders()}){
  const some=share=>Math.ceil(orders.length*share);
  return createFixtureSheets({root,tabs,pedidos:orders,entregas:[ENTREGAS_ROWS[0],['14/02/2027','','','San Valentín',some(.75),some(.75),some(.5)],['15/02/2027','','','',3,40,40]],temporadas:[TEMPORADAS_ROWS[0],['San Valentín','08/02/2027','16/02/2027',1.9]]});
}

// strict: aplica el tope de Google. visitEvery: cada cuántos segundos entra alguien a mirar la página.
export async function rehearse({orders=80,makers=3,carriers=3,strict=true,visitEvery=20}={}){
  const clock=createClock(at(7)),real=Date.now,log=[],answers=[],mistakes=[];
  Date.now=clock.now;
  try{
    const env=loadEnv({CATALOG_SOURCE:'fixture',TALLER_ENABLED:'si',NOTIFY_EMAIL:OWNER});
    const start=dayOrders(orders),memory=createDaySheets({tabs:env.tabs,orders:start});
    const failures=[],built=await buildRoutes(env,{sheets:slowSheets(memory,{clock,strict,log})}),app=createApp({routes:built.routes,allowedOrigins:env.allowedOrigins,log:error=>failures.push(error.message)});
    const call=async(route,body,ip='10.0.0.1')=>{
      const response=await app(new Request('http://api.test'+route,{method:body?'POST':'GET',headers:{Origin:ORIGIN,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),{ip}),data=await response.json().catch(()=>null);
      answers.push({at:clock.now(),route,status:response.status,code:data?.code});return {status:response.status,data};
    };
    const store=createOrdersStore({sheets:memory,tab:env.tabs.pedidos});

    // Lo que hace un teléfono: pide su lista al abrir, cada 45 segundos y después de cada cambio.
    function phone(session,view){
      const screen={data:null,ask:(name,body={})=>call('/api/taller/'+name,{session,...body})};
      screen.look=async()=>{const answer=await screen.ask(view,{date:DAY});if(answer.status===200)screen.data=answer.data;return answer;};
      screen.keep=async until=>{while(clock.now()<until){await clock.sleep(45*SECOND);await screen.look();}};
      // Si algo falla, la persona lee el aviso y vuelve a tocar. Más de tres veces ya es un tropiezo de verdad.
      screen.tap=async(name,body,ok=[200])=>{
        for(let attempt=1;;attempt++){
          const answer=await screen.ask(name,body);
          if(ok.includes(answer.status)||answer.data?.code==='moved'||attempt>=4){if(attempt>=4&&!ok.includes(answer.status))mistakes.push(name+' no se pudo después de cuatro intentos: '+answer.status);await screen.look();return answer;}
          await clock.sleep(6*SECOND);
        }
      };
      return screen;
    }
    const jobs=(screen,step)=>screen.data.slots.flatMap(slot=>slot.orders||slot.zones.flatMap(zone=>zone.orders)).filter(order=>step.includes(order.stage));
    const collected=[];

    async function maker(index,key){
      const screen=phone(key,'armar'),roll=dice(100+index);await clock.sleep(index*7*SECOND);await screen.look();
      const work=(async()=>{
        for(;;){
          const open=jobs(screen,['armar']);if(!open.length)return;
          const order=open[Math.min(index*2,open.length-1)];
          await clock.sleep((100+Math.floor(roll()*120))*SECOND);
          // Otra persona pudo terminarlo mientras tanto: entonces el servidor responde que ya había cambiado.
          await screen.tap('avance',{order:order.order,from:'armar',to:'listo'});
        }
      })();
      await Promise.all([work,screen.keep(at(17))]);
    }
    async function carrier(index,key){
      const screen=phone(key,'repartir'),roll=dice(200+index);await clock.sleep(index*3*SECOND);await screen.look();
      const mine=(time,steps)=>{const slot=screen.data.slots.find(entry=>entry.time===time);return slot.zones.filter((_,position)=>position%carriers===index).flatMap(zone=>zone.orders).filter(order=>steps.includes(order.stage));};
      const work=(async()=>{
        // Todos cargan la camioneta a la misma hora: es el minuto con más toques seguidos.
        for(const [time,hour,minute] of [['09-13',9,30],['flexible',11,30],['13-17',13,15],['17-20',17,0]]){
          await clock.sleep(at(hour,minute)-clock.now());await screen.look();
          const load=mine(time,['armar','listo']);
          for(const order of load){await screen.tap('avance',{order:order.order,from:order.stage,to:'en_camino'});await clock.sleep(4*SECOND);}
          for(const order of load){
            await clock.sleep((6+Math.floor(roll()*5))*MINUTE);
            const due=order.balanceCents,payment=due?{cents:due,method:roll()<.7?'efectivo':'transferencia'}:undefined,body={order:order.order,from:'en_camino',to:'entregado',...(payment?{payment}:{})};
            const answer=await screen.tap('avance',body);
            if(answer.status===200&&due)collected.push({order:order.order,cents:due});
            // Se perdió la señal al responder: la persona vuelve a tocar el mismo botón.
            if(roll()<.2){const again=await screen.tap('avance',body);if(!again.data?.repeated)mistakes.push('Repetir la entrega de '+order.order+' no se reconoció.');}
          }
        }
      })();
      await Promise.all([work,screen.keep(at(20))]);
    }
    async function owner(session){
      const screen=phone(session,'dia');await screen.look();
      const noted=(async()=>{
        // Sigue entrando gente por WhatsApp y mostrador, para hoy y para mañana.
        for(let index=0;index<24;index++){
          await clock.sleep(12*MINUTE);
          const pickup=index%2===0,day=index%3?DAY:NEXT,item={items:[{name:PRODUCTS[index%7],quantity:1}],totalCents:120000,date:day,time:index<12?'13-17':'17-20',name:'Mostrador Ejemplo '+index,pickup,...(pickup?{}:{zone:'Cuauhtémoc',address:'Calle de Ejemplo '+index+', C.P. 06000',phone:'5500000200'})};
          await screen.tap('guardar',{request:'ensayo-del-catorce-'+String(index).padStart(4,'0'),item,payment:{cents:120000,method:'efectivo'}});
        }
      })();
      const counter=(async()=>{
        // Entrega en tienda lo que ya está listo y cobra lo que falte.
        while(clock.now()<at(19,30)){
          await clock.sleep(5*MINUTE);
          const order=jobs(screen,['listo']).find(entry=>entry.pickup);if(!order)continue;
          if(order.balanceCents){const paid=await screen.tap('abono',{request:'abono-de-'+order.order+'-ensayo',order:order.order,cents:order.balanceCents,method:'tarjeta'});if(paid.status===200)collected.push({order:order.order,cents:order.balanceCents});}
          await screen.tap('estado',{order:order.order,status:'entregado'});
        }
        // Lo anotado durante el día que nadie más llevó.
        for(const order of jobs(screen,['armar','listo','en_camino']))await screen.tap('estado',{order:order.order,status:'entregado'});
      })();
      await Promise.all([noted,counter,screen.keep(at(20,30))]);
    }
    // Una compra en la página con la verificación del banco: mientras espera, pregunta cada 4 segundos.
    async function shopper(index,when,token){
      await clock.sleep(when-clock.now());const ip='10.1.0.'+index;
      await Promise.all([call('/api/catalogo',null,ip),call('/api/entregas',null,ip)]);await clock.sleep(20*SECOND);
      const body={items:[{id:'1',quantity:1}],zone:'Cuauhtémoc',expectedTotalCents:113800,name:'Compra Ejemplo '+index,phone:'5512345678',email:'compra'+index+'@example.com',recipient:'Persona',street:'Calle 12',neighborhood:'Centro',postalCode:'06000',date:NEXT,time:index%4?'13-17':'09-13',dedication:'',notes:'',accepted:true};
      const made=await call('/api/pedidos',body,ip);
      if(made.status!==201){if(!['time','date'].includes(made.data?.code))mistakes.push('Una compra no se pudo hacer: '+made.status+' '+(made.data?.code||''));return;}
      await clock.sleep(15*SECOND);const {order,key}=made.data;
      let state=(await call('/api/pedidos/pago',{order,key,token},ip)).data;
      if(state?.status==='requiere_3ds')clock.sleep((20+index%5*8)*SECOND).then(()=>built.fakeClip.confirm(state.paymentId));
      let tries=0;
      while(!['pagado','rechazado','cancelado'].includes(state?.status)&&tries++<30){await clock.sleep(4*SECOND);const answer=await call('/api/pedidos/estado',{order,key},ip);state=answer.status===200?answer.data:state;}
      if(!['pagado','cancelado'].includes(state?.status)&&state?.code!=='date_unavailable')mistakes.push('Una compra pagada no se confirmó en la pantalla del cliente.');
    }
    async function visitors(){for(let index=0;clock.now()<at(19);index++){await clock.sleep(visitEvery*SECOND);const ip='10.2.'+index%200+'.1';await Promise.all([call('/api/catalogo',null,ip),call('/api/entregas',null,ip)]);}}

    async function everyone(){
      const code=(await call('/api/taller/codigo',{email:OWNER})).data.request,session=(await call('/api/taller/entrar',{request:code,code:built.mails.at(-1).text.match(/\b\d{6}\b/)[0]})).data.session;
      const invite=async(name,role)=>(await call('/api/taller/acceso',{session,name,role,until:DAY})).data;
      const keys={armar:[],repartir:[]};
      for(let index=0;index<makers;index++)keys.armar.push((await invite('Arma '+(index+1),'armar')).key);
      for(let index=0;index<carriers;index++)keys.repartir.push((await invite('Reparte '+(index+1),'repartir')).key);
      const flower=(await call('/api/taller/flor',{session,from:DAY,to:DAY})).data;
      const buyers=Array.from({length:18},(_,index)=>shopper(index,index<6?at(9,30)+index*4*SECOND:index<12?at(13,15)+index*3*SECOND:at(15)+index*7*MINUTE,index%3?'tok_3ds':'tok_aprobada'));
      await Promise.all([...keys.armar.map((key,index)=>maker(index,key)),...keys.repartir.map((key,index)=>carrier(index,key)),owner(session),visitors(),...buyers]);
      return flower;
    }
    let flower;await clock.run([everyone().then(value=>{flower=value;})]);

    // ---- Cuentas al cerrar ----
    const after=await store.list(),today=after.filter(order=>order.deliveryDate===DAY),tomorrow=after.filter(order=>order.deliveryDate===NEXT&&stage(order)==='armar');
    for(const order of today)if(stage(order)!=='entregado')mistakes.push('El pedido '+order.id+' terminó el día en «'+order.status+'».');
    if(new Set(after.map(({id})=>id)).size!==after.length)mistakes.push('Hay pedidos repetidos.');
    for(const order of today){
      const sum=parsePayments(order.payments).reduce((total,{cents=0})=>total+cents,0);
      if(order.origin!=='Página'&&(sum!==order.totalCents||order.paidCents!==order.totalCents))mistakes.push('El pedido '+order.id+' suma '+sum/100+' en abonos y su total es '+order.totalCents/100+'.');
      if(paidOf(order)!==order.totalCents)mistakes.push('El pedido '+order.id+' quedó con saldo.');
    }
    const due=start.reduce((total,row)=>total+(row[21]==='Página'?0:Math.round((row[7]-row[22])*100)),0),got=collected.reduce((total,{cents})=>total+cents,0);
    if(got!==due)mistakes.push('Se cobraron $'+got/100+' y faltaban $'+due/100+'.');
    const morning=tomorrow.filter(order=>order.time.startsWith('9')).length;if(morning>3)mistakes.push('Mañana se vendieron '+morning+' ramos en un horario de 3.');

    const busiest=kind=>{let best={count:0,at:0},from=0;const times=log.filter(entry=>entry.kind===kind).map(entry=>entry.at);times.forEach((time,index)=>{while(time-times[from]>=MINUTE)from++;if(index-from+1>best.count)best={count:index-from+1,at:times[from]};});return {...best,at:new Date(best.at-6*3600000).toISOString().slice(11,16)};};
    const failed=answers.filter(({status})=>status>=500);
    return {orders:today.length,tomorrow:tomorrow.length,answers:answers.length,reads:busiest('lecturas'),writes:busiest('escrituras'),failed:failed.length,failedRoutes:Object.entries(failed.reduce((all,{route})=>({...all,[route]:(all[route]||0)+1}),{})),moved:answers.filter(({code})=>code==='moved').length,collectedCents:got,flower,failures:[...new Set(failures)],mistakes};
  }finally{Date.now=real;}
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const number=(name,usual)=>{const value=Number(process.argv.find(arg=>arg.startsWith('--'+name+'='))?.split('=')[1]??usual);if(!Number.isInteger(value)||value<1||value>300)throw Error('--'+name+' debe ser un número entre 1 y 300.');return value;};
  const orders=number('pedidos',80),makers=number('arman',3),carriers=number('reparten',3),result=await rehearse({orders,makers,carriers,strict:!process.argv.includes('--sin-tope')});
  console.log('Ensayo del 14 de febrero con '+orders+' pedidos apartados: '+makers+' personas arman, '+carriers+' reparten, entran 24 pedidos más y 18 compras en la página.\n');
  console.log('Pedidos del día entregados: '+result.orders+' · ramos por comprar al empezar: '+result.flower.total+' · cobrado en la puerta y en tienda: $'+result.collectedCents/100);
  console.log('Solicitudes atendidas: '+result.answers+' · con error: '+result.failed+(result.failed?' ('+result.failedRoutes.map(([route,count])=>route+' '+count).join(', ')+')':''));
  console.log('Minuto más cargado: '+result.reads.count+' lecturas de la hoja ('+result.reads.at+') y '+result.writes.count+' escrituras ('+result.writes.at+'). Google permite '+LIMIT+' de cada una.');
  console.log(result.mistakes.length?'\nTROPIEZOS ('+result.mistakes.length+'):\n- '+result.mistakes.slice(0,15).join('\n- '):'\nSin tropiezos: todo se entregó una vez, las cuentas cuadran y nadie vendió de más.');
  if(result.mistakes.length)process.exitCode=1;
}
