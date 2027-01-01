// Publica el servidor de la tienda en Google Cloud Run (proyecto faurea-lidia). Lo corre el dueño:
//   node scripts/cloud-run.mjs preparar "<ruta del .env>"
//       Crea la cuenta con la que corre el servidor, le da permiso de leer secretos y guarda en Secret Manager
//       las llaves del .env (Google, APP_SECRET, Clip y la contraseña del correo). Solo guarda las que cambiaron
//       y nunca muestra los valores.
//   node scripts/cloud-run.mjs publicar "<ruta del .env>"
//       Construye y publica el servidor (Cloud Build + Cloud Run), le pone su dirección pública y el correo
//       de avisos (SMTP_USER y NOTIFY_EMAIL del .env), y prueba que responda.
//   node scripts/cloud-run.mjs probar-correo "<ruta del .env>"
//       Manda un correo de prueba a NOTIFY_EMAIL con la cuenta de SMTP_USER, igual que los avisos de pedidos.
//   node scripts/cloud-run.mjs cuentas "<ruta del .env>"
//       Solo si vas a encender las cuentas de clientes: crea su base de datos (Firestore) y le da permiso al servidor.
//       No las enciende; los pasos completos están en docs/CUENTAS-CLIENTES.md.
// Si cambias algo en el .env, vuelve a correr «preparar» y luego «publicar».
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { accountSteps, accountVars, tallerVars } from './cloud-run-accounts.mjs';

const PROJECT = 'faurea-lidia', REGION = 'us-central1', SERVICE = 'aurea-lidia-tienda';
const RUNTIME = `tienda-servidor@${PROJECT}.iam.gserviceaccount.com`;
const ORIGINS = 'https://aurealidiaflorist.com,https://www.aurealidiaflorist.com';
const SECRETS = [
  ['GOOGLE_SERVICE_ACCOUNT_JSON', 'google-service-account'],
  ['APP_SECRET', 'app-secret'],
  ['CLIP_API_KEY', 'clip-api-key'],
  ['CLIP_API_SECRET', 'clip-api-secret'],
  ['SMTP_PASS', 'smtp-pass'],
];
const MAIL_VARS = ['SMTP_USER', 'NOTIFY_EMAIL'];
const ACCOUNT_VARS = ['ACCOUNTS_ENABLED', 'GOOGLE_SIGNIN_CLIENT_ID'];
const root = path.resolve(import.meta.dirname, '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const isEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// gcloud en Windows es un .cmd y se llama a través de la consola. Los argumentos salen de este archivo o del .env
// (solo correos y direcciones, sin espacios); los valores secretos viajan solo por la entrada estándar.
function gcloud(args, { input, show = false } = {}) {
  const command = ['gcloud', ...args, '--project', PROJECT, '--quiet'].join(' ');
  const result = spawnSync(command, { cwd: root, shell: true, input, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: [input === undefined ? 'ignore' : 'pipe', show ? 'inherit' : 'pipe', show ? 'inherit' : 'pipe'] });
  return { ok: result.status === 0, out: String(result.stdout || '').trim(), err: String(result.stderr || '').trim() };
}
const firstLine = text => (String(text).split('\n').map(line => line.trim()).find(line => line && !line.startsWith('WARNING')) || 'sin detalle');
function report(label, result) {
  console.log((result.ok ? '✔ ' : '✖ ') + label + (result.ok ? '' : ' — ' + firstLine(result.err)));
  if (!result.ok) process.exitCode = 1;
  return result.ok;
}

// Lee el .env sin mostrar nada. Devuelve los valores ya limpios y validados.
function readEnv(envFile) {
  if (!envFile || !fs.existsSync(envFile)) throw Error('Indica la ruta del .env, por ejemplo: node scripts/cloud-run.mjs preparar "D:\\...\\.env"');
  process.loadEnvFile(envFile);
  const read = name => String(process.env[name] ?? '').trim();
  const keyPath = read('GOOGLE_SERVICE_ACCOUNT_PATH');
  const values = {
    GOOGLE_SERVICE_ACCOUNT_JSON: read('GOOGLE_SERVICE_ACCOUNT_JSON') || (keyPath && fs.existsSync(keyPath) ? fs.readFileSync(keyPath, 'utf8').trim() : ''),
    APP_SECRET: read('APP_SECRET'), CLIP_API_KEY: read('CLIP_API_KEY'), CLIP_API_SECRET: read('CLIP_API_SECRET'),
    // Google muestra la contraseña de aplicación en grupos de 4 letras: los espacios no forman parte de ella.
    SMTP_PASS: read('SMTP_PASS').replace(/\s+/g, ''), SMTP_USER: read('SMTP_USER'), NOTIFY_EMAIL: read('NOTIFY_EMAIL'),
    ...Object.fromEntries(ACCOUNT_VARS.map(name => [name, read(name)])),
  };
  const mail = [values.SMTP_USER, values.SMTP_PASS, values.NOTIFY_EMAIL];
  if (mail.some(Boolean) && !mail.every(Boolean)) throw Error('Para los correos de aviso hacen falta las tres en el .env: SMTP_USER, SMTP_PASS y NOTIFY_EMAIL.');
  if (values.SMTP_USER && (!isEmail(values.SMTP_USER) || !isEmail(values.NOTIFY_EMAIL))) throw Error('SMTP_USER o NOTIFY_EMAIL no es un correo válido.');
  if (values.SMTP_PASS && values.SMTP_PASS.length !== 16) console.log('Aviso: la contraseña de aplicación de Google suele tener 16 letras; revisa SMTP_PASS si el correo de prueba falla.');
  return values;
}

async function preparar(envFile) {
  const values = readEnv(envFile);
  let parsed = null;
  try { parsed = JSON.parse(values.GOOGLE_SERVICE_ACCOUNT_JSON); } catch {}
  if (parsed?.type !== 'service_account') throw Error('La llave de Google del .env no se pudo leer o no es de una cuenta de servicio.');
  if (values.APP_SECRET.length < 32) throw Error('APP_SECRET falta en el .env o tiene menos de 32 caracteres.');
  if (!values.CLIP_API_KEY) throw Error('CLIP_API_KEY falta en el .env.');
  console.log('Llave de Clip: ' + (values.CLIP_API_KEY.startsWith('test_') ? 'de PRUEBA (no cobra de verdad)' : 'de PRODUCCIÓN (cobra de verdad)'));
  console.log('Correos de aviso: ' + (values.SMTP_USER ? 'de ' + values.SMTP_USER + ' a ' + values.NOTIFY_EMAIL : 'sin configurar'));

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
    // Cada versión guardada cuenta para el límite gratuito: si el valor no cambió, no se guarda otra.
    // En Windows la consola devuelve los saltos de línea como \r\n: se comparan sin ellos.
    const lines = text => String(text).replace(/\r\n/g, '\n').trim();
    if (exists && lines(gcloud(['secrets', 'versions', 'access', 'latest', `--secret=${secret}`]).out) === lines(values[name])) { console.log(`✔ ${secret}: sin cambios`); continue; }
    const args = exists ? ['secrets', 'versions', 'add', secret, '--data-file=-'] : ['secrets', 'create', secret, '--replication-policy=automatic', '--data-file=-'];
    report(`${secret}: ${exists ? 'versión nueva guardada' : 'creado'}`, gcloud(args, { input: values[name] }));
  }
  if (!process.exitCode) console.log('\nListo. Sigue: node scripts/cloud-run.mjs publicar "' + envFile + '"');
}

async function cuentas(envFile) {
  const values = readEnv(envFile);
  let key = null;
  try { key = JSON.parse(values.GOOGLE_SERVICE_ACCOUNT_JSON); } catch {}
  if (!report('Servicio Firestore activado', gcloud(['services', 'enable', 'firestore.googleapis.com']))) return;
  const list = gcloud(['firestore', 'databases', 'list', '--format=json']);
  if (!list.ok) { report('Consultar las bases de datos', list); return; }
  const steps = accountSteps({ databases: JSON.parse(list.out || '[]'), email: key?.client_email, project: PROJECT, region: REGION });
  for (const { label, args } of steps) if (!report(label, gcloud(args))) return;
  console.log('\nListo. Las cuentas siguen apagadas; continúa con docs/CUENTAS-CLIENTES.md.');
}

function currentEnv() {
  const result = gcloud(['run', 'services', 'describe', SERVICE, `--region=${REGION}`, '--format=json']);
  if (!result.ok) return { url: '', env: {} };
  const service = JSON.parse(result.out);
  const env = Object.fromEntries((service.spec?.template?.spec?.containers?.[0]?.env || []).filter(item => 'value' in item).map(item => [item.name, item.value]));
  return { url: service.status?.url || '', env };
}

async function publicar(envFile) {
  const fromFile = envFile ? readEnv(envFile) : {};
  const sheetId = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8')).sheet.id;
  const present = SECRETS.filter(([, secret]) => gcloud(['secrets', 'describe', secret]).ok);
  if (!present.some(([name]) => name === 'GOOGLE_SERVICE_ACCOUNT_JSON')) throw Error('Faltan los secretos. Corre primero: node scripts/cloud-run.mjs preparar "<ruta del .env>"');
  const previous = currentEnv();
  // El correo de avisos sale del .env; si no se indicó, se conserva el que ya tenía el servidor.
  const mail = Object.fromEntries(MAIL_VARS.map(name => [name, fromFile[name] || previous.env[name] || '']));
  const env = [`SHEET_ID=${sheetId}`, `ALLOWED_ORIGINS=${ORIGINS}`, 'IVA_RATE=0',
    ...(previous.url ? [`PUBLIC_API_URL=${previous.url}`] : []),
    ...MAIL_VARS.filter(name => mail[name]).map(name => `${name}=${mail[name]}`)];
  const secrets = present.filter(([name]) => name !== 'SMTP_PASS' || mail.SMTP_USER);
  // Las cuentas de clientes y el taller salen del .env (apagados si no se mencionan); sin .env se conserva lo que ya tenía el servidor.
  const has = name => secrets.some(([secret]) => secret === name);
  const ready = { mail: Boolean(mail.SMTP_USER && mail.NOTIFY_EMAIL && has('SMTP_PASS')), payments: has('APP_SECRET') && has('CLIP_API_KEY') };
  const accounts = accountVars(envFile ? fromFile : previous.env, ready), taller = tallerVars(envFile ? fromFile : previous.env, ready);
  env.push(...accounts, ...taller);
  console.log('Taller: ' + (taller.length ? 'ENCENDIDO' : 'apagado'));
  console.log('Cuentas de clientes: ' + (accounts.length ? 'ENCENDIDAS' + (accounts.length > 1 ? ', con botón de Google' : ', solo con código por correo') : 'apagadas'));
  console.log('Correos de aviso: ' + (mail.SMTP_USER && secrets.some(([name]) => name === 'SMTP_PASS') ? 'de ' + mail.SMTP_USER + ' a ' + mail.NOTIFY_EMAIL : 'sin configurar'));
  console.log('Construyendo y publicando el servidor (tarda unos minutos)…\n');
  const deployed = gcloud(['run', 'deploy', SERVICE, '--source=.', `--region=${REGION}`, `--service-account=${RUNTIME}`,
    '--allow-unauthenticated', '--max-instances=1', '--memory=512Mi',
    `"--set-env-vars=^;^${env.join(';')}"`,
    '--set-secrets=' + secrets.map(([name, secret]) => `${name}=${secret}:latest`).join(',')], { show: true });
  if (!report('Servidor publicado', deployed)) return;
  const current = currentEnv().url;
  if (current && current !== previous.url) report('Dirección pública guardada en el servidor', gcloud(['run', 'services', 'update', SERVICE, `--region=${REGION}`, `--update-env-vars=PUBLIC_API_URL=${current}`, '--format=none']));
  try {
    const response = await fetch(current + '/api/catalogo', { signal: AbortSignal.timeout(30000) });
    const data = response.ok ? await response.json() : null;
    console.log(response.ok ? `✔ El servidor responde: ${Array.isArray(data?.products) ? data.products.length + ' arreglos' : 'catálogo recibido'}, ${data?.checkout ? 'pago en línea activo' : 'SIN pago en línea (revisa APP_SECRET y CLIP_API_KEY)'}` : `✖ El servidor respondió ${response.status} al pedir el catálogo`);
  } catch (error) { console.log('✖ No se pudo consultar el servidor: ' + error.message); }
  console.log('\nDirección del servidor: ' + current);
}

async function probarCorreo(envFile) {
  const values = readEnv(envFile);
  if (!values.SMTP_USER) throw Error('Faltan SMTP_USER, SMTP_PASS y NOTIFY_EMAIL en el .env.');
  const { createMailer } = await import('../server/src/mailer.mjs');
  const mailer = createMailer({ user: values.SMTP_USER, pass: values.SMTP_PASS, to: values.NOTIFY_EMAIL });
  try {
    await mailer.send({ subject: 'Prueba de avisos · Áurea Lidia', text: 'Este es un correo de prueba de la tienda en línea.\nAsí llegarán los avisos de pedidos pagados y de pedidos por revisar.' });
    console.log('✔ Correo de prueba enviado a ' + values.NOTIFY_EMAIL + '. Revisa la bandeja de entrada (y la de spam).');
  } catch (error) {
    console.error('✖ No se pudo enviar: ' + firstLine(error.message));
    if (/535|Username and Password not accepted|Invalid login/i.test(error.message)) console.error('  Google no aceptó SMTP_USER con SMTP_PASS: revisa que sea una contraseña de aplicación de esa misma cuenta.');
    process.exitCode = 1;
  }
}

const [command, arg] = process.argv.slice(2);
try {
  const envFile = arg && path.resolve(arg);
  if (command === 'preparar') await preparar(envFile);
  else if (command === 'publicar') await publicar(envFile);
  else if (command === 'probar-correo') await probarCorreo(envFile);
  else if (command === 'cuentas') await cuentas(envFile);
  else { console.log('Uso:\n  node scripts/cloud-run.mjs preparar "<ruta del .env>"\n  node scripts/cloud-run.mjs publicar "<ruta del .env>"\n  node scripts/cloud-run.mjs probar-correo "<ruta del .env>"\n  node scripts/cloud-run.mjs cuentas "<ruta del .env>"'); process.exitCode = 2; }
} catch (error) { console.error('✖ ' + error.message); process.exitCode = 1; }
