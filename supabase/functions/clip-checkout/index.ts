import {createHandler} from './handler.mjs';
const env=(key:string)=>Deno.env.get(key)||'';
const secrets=JSON.parse(env('SUPABASE_SECRET_KEYS')||'{}');
const keys=JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS')||'{}');
Deno.serve(createHandler({
  dbUrl:env('SUPABASE_URL'),publicKey:keys.default||env('SUPABASE_ANON_KEY'),
  dbSecret:secrets.default||env('SUPABASE_SERVICE_ROLE_KEY'),
  clipAuth:env('CLIP_AUTHORIZATION'),callbackSecret:env('CLIP_CALLBACK_SECRET'),
  adminOrigin:env('CLIP_ADMIN_ORIGIN')||'http://127.0.0.1:4173'
}));
