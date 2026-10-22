// Comparte las mismas reglas y conversor que el sitio. Desplegar con CLI desde
// la raíz del repositorio para incluir estos módulos (no pegar solo este archivo).
import '../../../assets/core.js';
import '../../../assets/sheet.js';
import catalogMetadata from '../../../data/products.json' with {type:'json'};
import {createHandler} from './handler.mjs';
const shared = globalThis as typeof globalThis & {FloristCore: any; FloristSheet: any};
const injected=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}');
Deno.serve(createHandler({
  core:shared.FloristCore,
  loadCatalog:()=>shared.FloristSheet.load({id:Deno.env.get('CATALOG_SHEET_ID')||'',gid:Number(Deno.env.get('CATALOG_SHEET_GID')||0)},catalogMetadata),
  dbUrl:Deno.env.get('SUPABASE_URL')||'',
  dbSecret:Deno.env.get('WEB_REQUESTS_DB_SECRET')||injected.default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',
  allowedOrigin:Deno.env.get('WEB_ALLOWED_ORIGIN')||'',
  ipSalt:Deno.env.get('WEB_IP_HASH_SALT')||'',
  n8nToken:Deno.env.get('N8N_WEB_INBOX_TOKEN')||''
}));
