// Servidor con datos de ejemplo, sin credenciales ni Google. Para ver la tienda en la computadora:
//   npm run server:demo      (este servidor, puerto 8787)
//   npm run preview:store    (el sitio en http://127.0.0.1:4173 apuntando a este servidor)
process.env.CATALOG_SOURCE='fixture';
const {start}=await import('../src/main.mjs');
await start();
