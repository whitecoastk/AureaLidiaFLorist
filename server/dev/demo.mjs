// Servidor con datos de ejemplo, sin credenciales ni Google. Para ver la tienda en la computadora:
//   npm run server:demo      (este servidor, puerto 8787)
//   npm run preview:store    (el sitio en http://127.0.0.1:4173 apuntando a este servidor)
// Con --cuentas también enciende las cuentas de clientes: Google simulado, códigos visibles en /dev/correos y datos en memoria.
process.env.CATALOG_SOURCE='fixture';
if(process.argv.includes('--cuentas'))Object.assign(process.env,{ACCOUNTS_ENABLED:'si',GOOGLE_SIGNIN_CLIENT_ID:'demo'});
const {start}=await import('../src/main.mjs');
await start();
