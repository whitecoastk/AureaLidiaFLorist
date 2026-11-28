// Publica el servidor de la tienda en Google Cloud Run (proyecto faurea-lidia). Lo corre el dueño, en dos pasos:
//   node scripts/cloud-run.mjs preparar "<ruta del .env>"
//       Crea la cuenta con la que corre el servidor, le da permiso de leer secretos y guarda en Secret Manager
//       las llaves del .env (Google, APP_SECRET y Clip). Nunca muestra los valores.
//   node scripts/cloud-run.mjs publicar
//       Construye y publica el servidor (Cloud Build + Cloud Run), le pone su dirección pública y prueba que responda.
// Si cambias una llave en el .env, vuelve a correr «preparar» (guarda una versión nueva) y luego «publicar».
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT = 'faurea-lidia', REGION = 'us-central1', SERVICE = 'aurea-lidia-tienda';
const RUNTIME = `tienda-servidor@${PROJECT}.iam.gserviceaccount.com`;
const ORIGINS = 'https://aurealidiaflorist.com,https://www.aurealidiaflorist.com';
const SECRETS = [
  ['GOOGLE_SERVICE_ACCOUNT_JSON', 'google-service-account'],
  ['APP_SECRET', 'app-secret'],
  ['CLIP_API_KEY', 'clip-api-key'],
  ['CLIP_API_SECRET', 'clip-api-secret'],
];
const root = path.resolve(import.meta.dirname, '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// gcloud en Windows es un .cmd y se llama a través de la consola. Los argumentos salen de este archivo;
// los valores secretos viajan solo por la entrada estándar.
function gcloud(args, { input, show = false } = {}) {
  const command = ['gcloud', ...args, '--project', PROJECT, '--quiet'].join(' ');
  const result = spawnSync(command, { cwd: root, shell: true, input, encoding: 'utf8', stdio: [input === undefined ? 'ignore' : 'pipe', show ? 'inherit' : 'pipe', show ? 'inherit' : 'pipe'] });
  return { ok: result.status === 0, out: String(result.stdout || '').trim(), err: String(result.stderr || '').trim() };
}
const firstLine = text => (String(text).split('\n').map(line => line.trim()).find(line => line && !line.startsWith('WARNING')) || 'sin detalle');
function report(label, result) {
  console.log((result.ok ? '✔ ' : '✖ ') + label + (result.ok ? '' : ' — ' + firstLine(result.err)));
  if (!result.ok) process.exitCode = 1;
  return result.ok;
}

async function preparar(envFile) {
  if (!envFile || !fs.existsSync(envFile)) throw Error('Indica la ruta del .env, por ejemplo: node scripts/cloud-run.mjs preparar "D:\\...\\.env"');
  process.loadEnvFile(envFile);
  const read = name => String(process.env[name] ?? '').trim();
  const values = {};
  const keyPath = read('GOOGLE_SERVICE_ACCOUNT_PATH');
  values.GOOGLE_SERVICE_ACCOUNT_JSON = read('GOOGLE_SERVICE_ACCOUNT_JSON') || (keyPath && fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : '');
  for (const name of ['APP_SECRET', 'CLIP_API_KEY', 'CLIP_API_SECRET']) values[name] = read(name);
  let parsed = null;
  try { parsed = JSON.parse(values.GOOGLE_SERVICE_ACCOUNT_JSON); } catch {}
  if (parsed?.type !== 'service_account') throw Error('La llave de Google del .env no se pudo leer o no es de una cuenta de servicio.');
  if (values.APP_SECRET.length < 32) throw Error('APP_SECRET falta en el .env o tiene menos de 32 caracteres.');
  if (!values.CLIP_API_KEY) throw Error('CLIP_API_KEY falta en el .env.');
  console.log('Llave de Clip: ' + (values.CLIP_API_KEY.startsWith('test_') ? 'de PRUEBA (no cobra de verdad)' : 'de PRODUCCIÓN (cobra de verdad)'));

  if (!gcloud(['iam', 'service-accounts', 'describe', RUNTIME]).ok) {
    report('Cuenta del servidor creada (tienda-servidor)', gcloud(['iam', 'service-accounts', 'create', 'tienda-servidor', '--display-name="Servidor de la tienda (Cloud Run)"']));
  } else console.log('✔ La cuenta del servidor ya existía (tienda-servidor)');
  // Recién creada, la cuenta tarda unos segundos en poder recibir permisos.
  let granted = { ok: false, err: '' };
  for (let attempt = 0; attempt < 5 && !granted.ok; attempt++) {
    if (attempt) await sleep(6000);
    granted = gcloud(['projects', 'add-iam-policy-binding', PROJECT, `--member=serviceAccount:${RUNTIME}`, '--role=roles/secretmanager.secretAccessor', '--condition=None', '--format=none']);
  }
  report('Permiso para leer los secretos', granted);

  for (const [name, secret] of SECRETS) {
    if (!values[name]) { console.log(`– ${name} no está en el .env: no se guardó ${secret}`); continue; }
    const exists = gcloud(['secrets', 'describe', secret]).ok;
    const args = exists ? ['secrets', 'versions', 'add', secret, '--data-file=-'] : ['secrets', 'create', secret, '--replication-policy=automatic', '--data-file=-'];
    report(`${secret}: ${exists ? 'versión nueva guardada' : 'creado'}`, gcloud(args, { input: values[name] }));
  }
  if (!process.exitCode) console.log('\nListo. Sigue: node scripts/cloud-run.mjs publicar');
}

async function publicar() {
  const sheetId = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8')).sheet.id;
  const present = SECRETS.filter(([, secret]) => gcloud(['secrets', 'describe', secret]).ok);
  if (!present.some(([name]) => name === 'GOOGLE_SERVICE_ACCOUNT_JSON')) throw Error('Faltan los secretos. Corre primero: node scripts/cloud-run.mjs preparar "<ruta del .env>"');
  const describe = () => gcloud(['run', 'services', 'describe', SERVICE, `--region=${REGION}`, '"--format=value(status.url)"']);
  const previous = describe();
  const url = previous.ok ? previous.out : '';
  const env = [`SHEET_ID=${sheetId}`, `ALLOWED_ORIGINS=${ORIGINS}`, 'IVA_RATE=0.16', ...(url ? [`PUBLIC_API_URL=${url}`] : [])];
  console.log('Construyendo y publicando el servidor (tarda unos minutos)…\n');
  const deployed = gcloud(['run', 'deploy', SERVICE, '--source=.', `--region=${REGION}`, `--service-account=${RUNTIME}`,
    '--allow-unauthenticated', '--max-instances=1', '--memory=512Mi',
    `"--set-env-vars=^@^${env.join('@')}"`,
    '--set-secrets=' + present.map(([name, secret]) => `${name}=${secret}:latest`).join(',')], { show: true });
  if (!report('Servidor publicado', deployed)) return;
  const current = describe().out;
  if (current && current !== url) report('Dirección pública guardada en el servidor', gcloud(['run', 'services', 'update', SERVICE, `--region=${REGION}`, `--update-env-vars=PUBLIC_API_URL=${current}`, '--format=none']));
  try {
    const response = await fetch(current + '/api/catalogo', { signal: AbortSignal.timeout(30000) });
    const data = response.ok ? await response.json() : null;
    console.log(response.ok ? `✔ El servidor responde: ${Array.isArray(data?.products) ? data.products.length + ' arreglos' : 'catálogo recibido'}, ${data?.checkout ? 'pago en línea activo' : 'SIN pago en línea (revisa APP_SECRET y CLIP_API_KEY)'}` : `✖ El servidor respondió ${response.status} al pedir el catálogo`);
  } catch (error) { console.log('✖ No se pudo consultar el servidor: ' + error.message); }
  console.log('\nDirección del servidor: ' + current);
}

const [command, arg] = process.argv.slice(2);
try {
  if (command === 'preparar') await preparar(arg && path.resolve(arg));
  else if (command === 'publicar') await publicar();
  else { console.log('Uso:\n  node scripts/cloud-run.mjs preparar "<ruta del .env>"\n  node scripts/cloud-run.mjs publicar'); process.exitCode = 2; }
} catch (error) { console.error('✖ ' + error.message); process.exitCode = 1; }
