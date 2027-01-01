// Pone o quita los pedidos de prueba del ensayo en la hoja real. Sin --apply solo dice lo que haría.
//   node scripts/ensayo.mjs poner --dia=2027-02-03 [--apply] "ruta al .env"
//   node scripts/ensayo.mjs quitar [--apply] "ruta al .env"
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadEnv} from '../server/src/env.mjs';
import {createGoogleAuth} from '../server/src/google-auth.mjs';
import {createSheets} from '../server/src/sheets.mjs';
import {createOrdersStore,stamp} from '../server/src/orders-store.mjs';
import {parseDay,addDays} from '../server/src/days.mjs';
import {holds} from '../server/src/slots.mjs';
import {practiceOrders,isPractice,addPractice,removePractice} from '../server/dev/ensayo-pedidos.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),args=process.argv.slice(2),stop=message=>{console.error(message);process.exit(1);};
const [task,...rest]=args.filter(arg=>!arg.startsWith('--')),envFile=rest[0],apply=args.includes('--apply'),day=args.find(arg=>arg.startsWith('--dia='))?.slice(6),today=stamp(Date.now()).slice(0,10);
if(!['poner','quitar'].includes(task))stop('Di qué hacer: node scripts/ensayo.mjs poner --dia=2027-02-03, o node scripts/ensayo.mjs quitar');
if(task==='poner'&&(!day||parseDay(day)!==day||day<today||day>addDays(today,60)))stop('Di el día del ensayo, desde hoy y a no más de 60 días: --dia=2027-02-03');
if(envFile&&!fs.existsSync(envFile))stop('No encuentro el archivo '+envFile);
try{process.loadEnvFile(envFile||path.join(root,'.env'));}catch{}
try{
  const site=JSON.parse(fs.readFileSync(path.join(root,'site.config.json'),'utf8')),env=loadEnv({...process.env,SHEET_ID:process.env.SHEET_ID||site.sheet?.id,CATALOG_SOURCE:''}),tab=env.tabs.pedidos;
  const sheets=createSheets({auth:createGoogleAuth({credentials:env.credentials,scopes:['https://www.googleapis.com/auth/spreadsheets']}),spreadsheetId:env.sheetId});
  if(task==='poner'){
    const orders=await createOrdersStore({sheets,tab}).list(),already=orders.filter(isPractice).length,real=orders.filter(order=>parseDay(order.deliveryDate)===day&&holds(order.status)&&!isPractice(order)).length;
    if(already)stop('Ya hay '+already+' pedidos de prueba en la hoja. Quítalos antes de poner otros.');
    console.log('Pedidos de prueba para el '+day+': '+practiceOrders(day,0).length+'. Ese día hay '+real+' pedidos de verdad. Mientras estén puestos, los de prueba ocupan lugar en la página.');
    console.log(apply?'Listo: quedaron '+await addPractice({sheets,tab,day})+' pedidos en «'+tab+'», con nombre ENSAYO.':'Simulación: no se cambió nada. Agrega --apply para ponerlos.');
  }else{
    const {found,removed}=await removePractice({sheets,tab,apply});
    console.log(found.length?'Pedidos de prueba en la hoja: '+found.map(({id,name})=>id+' ('+name+')').join(', '):'No hay pedidos de prueba en la hoja.');
    if(found.length)console.log(apply?'Listo: se quitaron '+removed+'. Los demás pedidos siguen igual.':'Simulación: no se borró nada. Agrega --apply para quitarlos.');
  }
}catch(error){stop(error.status===403?'Google rechazó el cambio (403). La hoja debe estar compartida con la cuenta de servicio como Editor.':error.message);}
