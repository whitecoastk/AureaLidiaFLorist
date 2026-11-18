# Pedidos y pago con Clip (fase 3) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un cliente convierta su carrito en un pedido, lo pague con tarjeta dentro de la página y el pedido quede en `Pedidos` con un estado verificado por el servidor.

**Architecture:** El servidor escribe la fila `pendiente`, cobra con la API de Clip usando el token de tarjeta que entrega el SDK de Clip en el navegador, y solo marca `pagado` tras consultar el pago en Clip y cotejar importe, moneda y referencia. Un aviso de Clip o una consulta del navegador solo disparan esa verificación.

**Tech Stack:** Lo de las fases 0–2, más `nodemailer` en `server/` para el correo.

**Spec:** `docs/superpowers/specs/2026-11-15-tienda-sheets-clip-design.md`

Contrato de Clip leído de su documentación el 16 de noviembre de 2026 (pendiente de comprobar con credenciales de prueba):

- Navegador: `<script src="https://sdk.clip.mx/js/clip-sdk.js">`, `new ClipSDK(apiKey)`, `clip.element.create('Card',{locale:'es'})`, `card.mount(id)`, `await card.cardToken()` → `{id}` (15 min, un uso). Errores `CL2200`, `CL2290`, `AI1300`.
- Servidor: `POST https://api.payclip.com/payments`, `Authorization: Bearer {api_key}`, cuerpo `{amount, currency:'MXN', description, payment_method:{token}, customer:{email, phone}, external_reference, webhook_url}`. Respuesta `{id, status, status_detail:{code}, amount, currency, receipt_no, external_reference, pending_action:{url}}`.
- Estados: `approved`, `rejected`, `cancelled`, `pending` (3D Secure = código `PE-3DS01` con `pending_action.url`), `authorized`, `refunded`.
- 3D Secure: la URL se abre en un marco; al terminar envía `postMessage` con `{paymentId}` desde el origen de esa URL.
- Aviso: `POST` a `webhook_url` con `{id, status}`, sin firma; hasta 3 intentos; exige 2xx en menos de 5 s.
- Consulta: `GET https://api.payclip.com/payments/{id}`.

## Global Constraints

- Las de `2026-11-16-servidor-catalogo-carrito.md`, completas.
- Estados de pedido: `pendiente`, `verificando`, `pagado`, `cancelado`, `vencido`. Vence a los 60 minutos.
- `pagado` exige, en una consulta del servidor a Clip: `status === 'approved'`, `currency === 'MXN'`, importe igual al total de la fila en centavos y `external_reference` igual al número de pedido.
- Mientras un pedido está `verificando` no se acepta otro cobro.
- El navegador nunca envía importes que el servidor use para cobrar.
- Columnas de `Pedidos` en el orden de `PEDIDOS_HEADERS` (`server/src/defaults.mjs`). Todo se escribe como texto literal.
- Número de pedido `AL-AAMMDD-XXXX` (4 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). Llave del pedido: HMAC-SHA256 de ese número con `APP_SECRET`, en hexadecimal.
- Los registros no contienen datos personales, tokens ni URLs de aviso.
- Sin commits hasta que el propietario lo pida.

## Review Focus

1. **Doble clic o doble pestaña en «Pagar»:** un solo cobro; la segunda petición recibe el estado actual. → Task 3.
2. **Clip cobra pero la respuesta se pierde** (tiempo agotado): el pedido queda `verificando`, no admite otro cobro y el aviso de Clip lo resuelve. → Task 3.
3. **Aviso falso o repetido:** sin prueba HMAC válida se rechaza; con un pago de otro importe o de otra referencia no cambia nada; repetido no duplica correo. → Task 3.
4. **El propietario ordena, borra o edita filas de `Pedidos`:** el servidor localiza cada pedido por su número en cada operación, nunca por un número de fila guardado. → Task 1.
5. **Cliente que recarga o vuelve más tarde:** la página retoma el pedido desde `sessionStorage` y muestra su estado real; un pedido vencido ofrece empezar de nuevo. → Task 5.

---

### Task 1: Configuración, validación de pedido y almacén en `Pedidos`

**Files:** Create `server/src/order-input.mjs`, `server/src/orders-store.mjs`. Modify `server/src/env.mjs`, `server/dev/fixture-sheets.mjs`. Test `server/tests/order-input.test.mjs`, `server/tests/orders-store.test.mjs`, `server/tests/env.test.mjs`.

**Interfaces — Produces:**
- `loadEnv` agrega `appSecret`, `clip: {apiKey, apiSecret}|null`, `publicApiUrl`, `tasksSecret`, `mail: {user, pass, to}|null`, `checkout: boolean` (`clip` y `appSecret` presentes). `APP_SECRET` de menos de 32 caracteres lanza. `PUBLIC_API_URL` debe ser `https://…` sin ruta (o `http://127.0.0.1`/`localhost`).
- `parseOrder(input, {today}) → {items, zone, expectedTotalCents, contact:{name, phone, email}, delivery:{recipient, street, neighborhood, postalCode, date, time}, dedication, notes}`; lanza `HttpError(400,'Revisa los datos del pedido.', campo)` con el nombre del primer campo inválido en `code`. Reglas: nombre y destinatario 2–100; teléfono 10 dígitos (acepta `+52`, espacios y guiones; se guarda `+52XXXXXXXXXX`); correo ≤ 254 con forma `a@b.c`; calle 5–150; colonia 2–100; código postal 5 dígitos; fecha `AAAA-MM-DD` válida entre hoy y 90 días; horario de `09-13`, `13-17`, `17-20`, `flexible`; dedicatoria ≤ 500; notas ≤ 500; `accepted === true`; `expectedTotalCents` entero positivo; sin llaves desconocidas; ningún texto con caracteres de control.
- `createOrdersStore({sheets, tab}) → {create(order): Promise<void>, find(id): Promise<order|null>, patch(id, changes): Promise<order>, list(): Promise<order[]>}`. `order` = `{id, createdAt, status, products, subtotalCents, ivaCents, shippingCents, totalCents, name, phone, email, recipient, zone, address, deliveryDate, time, dedication, notes, paymentId, receipt, updatedAt, row}`. `patch` admite solo `status`, `notes`, `paymentId`, `receipt`, `updatedAt`; relee la pestaña, localiza la fila por número de pedido y escribe solo esas celdas. Importes en la hoja en pesos con dos decimales.
- La fuente de ejemplo guarda pestañas en memoria y admite `append`, `readRows`, `writeRange`, `meta`.

- [ ] Pruebas que fallan → implementar → `node --test server/tests/` en verde.
- Casos obligatorios: cada regla de `parseOrder`; una fórmula (`=HYPERLINK(...)`) en dedicatoria se guarda tal cual como texto; `find` tras reordenar filas devuelve la fila nueva; `patch` de un pedido borrado lanza `HttpError(404)`; dos pedidos con el mismo número no pueden crearse (`create` verifica).

### Task 2: Cliente de Clip

**Files:** Create `server/src/clip.mjs`, `server/dev/fake-clip.mjs`. Test `server/tests/clip.test.mjs`.

**Interfaces — Produces:**
- `createClip({apiKey, apiSecret, fetcher = fetch}) → {charge({amountCents, token, description, email, phone, reference, webhookUrl}), get(id)}`; ambas devuelven `{id, status, code, amountCents, currency, receipt, reference, actionUrl}`.
- `charge` envía `amount` en pesos (`amountCents/100`), tiempo límite 20 s. `get` usa Bearer y, ante 401 con `apiSecret`, reintenta con Basic.
- `ClipError` con `kind`: `'rejected'` (4xx con cuerpo de pago rechazado), `'invalid'` (400/422 por token o datos), `'unknown'` (red, tiempo agotado, 5xx, respuesta sin forma esperada). Solo `'unknown'` significa "no se sabe si se cobró".
- `actionUrl` solo si es `https:` y el host termina en `.payclip.com`, `.payclip.io` o `.clip.mx`; si no, `null`.
- `createFakeClip()` con la misma interfaz: token `tok_aprobada` → `approved`; `tok_rechazada` → `rejected` (`RE-ISS01`); `tok_3ds` → `pending` y, al consultarlo después de `confirm(id)`, `approved`; `tok_perdida` → lanza `unknown` pero deja el pago aprobado.

### Task 3: Servicio de pedidos

**Files:** Create `server/src/orders.mjs`, `server/src/mailer.mjs`. Test `server/tests/orders.test.mjs`.

**Interfaces — Produces:**
- `orderKey(id, secret) → string`; `verifyKey(id, key, secret) → boolean` (comparación en tiempo constante).
- `createOrders({store, catalog, clip, mailer, core, ivaRate, appSecret, publicApiUrl, sheetLink, now, random}) → {create(input, ctx), pay({order, key, token}), status({order, key}), cancel({order, key}), notify({order, proof, paymentId}), sweep()}`.
  - `create`: cotiza; si no es pagable → `HttpError(409,'Tu carrito cambió.')` con la cotización; si `totalCents !== expectedTotalCents` → `HttpError(409,'El total cambió.')` con la cotización; escribe la fila `pendiente`; devuelve `{order: id, key, totalCents, lines, shippingCents, zone}`.
  - `pay`: candado por pedido; exige `pendiente` y menos de 60 min; pasa a `verificando`; cobra. `approved` → verifica con `get` → `pagado`. `rejected`/`invalid` → `pendiente`. `pending` con `actionUrl` → guarda `paymentId`, responde `{status:'requiere_3ds', url, paymentId}`. `unknown` → queda `verificando`.
  - `status`: si está `verificando` con `paymentId`, consulta a Clip y resuelve. Devuelve `{status, totalCents, order}`.
  - `notify`: valida la prueba HMAC; guarda `paymentId` si el pedido no tenía; resuelve igual que `status`.
  - `sweep`: `pendiente` de más de 60 min → `vencido`; `verificando` de más de 60 min con pago → resuelve; sin pago → nota `[sistema] Revisar en el panel de Clip` y un correo de alerta, una sola vez.
  - Al pasar a `pagado`: un correo al propietario con resumen y enlace a la fila; si falla, nota `[sistema] No se pudo enviar el correo de aviso` y el pedido sigue `pagado`.
- `createMailer({user, pass, to, transport?}) → {send({subject, text})}`; sin configuración, `send` lanza `Error('Correo no configurado.')`.

- [ ] Pruebas con `createFakeClip`, un almacén en memoria y un reloj controlado: los cinco puntos de Review Focus que tocan al servidor, cada transición, y que un pago de otro importe o referencia no marca `pagado`.

### Task 4: Rutas y armado

**Files:** Create `server/src/routes/pedidos.mjs`. Modify `server/src/main.mjs`, `server/src/routes/catalogo.mjs`, `server/package.json`, `.env.example`. Test `server/tests/pedidos-routes.test.mjs`.

- `POST /api/pedidos` (10/h por IP) · `POST /api/pedidos/pago` (20/h) · `POST /api/pedidos/estado` (120/h) · `POST /api/pedidos/cancelar` (20/h) · `POST /api/clip/aviso?pedido=&prueba=` (sin origen de navegador; 300/h por pedido) · `POST /api/tareas/vencer` (cabecera `X-Tasks-Secret`).
- `GET /api/catalogo` agrega `checkout: boolean`. La respuesta de `POST /api/pedidos` agrega `clipKey` (llave pública de Clip, o `'demo'` con la fuente de ejemplo).
- Sin `checkout`, las rutas de pedidos responden 503 `{error:'El pago en línea no está disponible.'}`.
- El aviso responde 200 `{ok:true}` siempre que la prueba sea válida, aunque la verificación falle por dentro (Clip reintenta; `sweep` es el respaldo).

### Task 5: Página de pedido

**Files:** Create `assets/order-page.js`. Modify `scripts/build.cjs`, `assets/cart-page.js`, `assets/live-catalog.js`, `assets/styles.css`, `scripts/privacy.cjs`. Test `tests/checkout.test.cjs`.

- `pedido.html` (`noindex`): paso 1 datos de contacto y entrega (campos con `label`, `autocomplete`, errores asociados con `aria-describedby`); paso 2 pago (formulario de tarjeta de Clip montado en la página, total visible, botón «Pagar $X»); paso 3 resultado.
- El carrito muestra «Continuar con mi pedido» solo si el servidor informa `checkout: true` y la cotización es pagable.
- 3D Secure en un `<dialog>` con el marco de Clip; se valida `event.origin`; al recibir `paymentId` o al cerrar, se consulta `/api/pedidos/estado`.
- Pedido en curso en `sessionStorage` (`aurea-order-v1`: número y llave, nada más). Al cargar con un pedido guardado se consulta su estado.
- Pagado: número de pedido, resumen, vaciar carrito, evento de analítica `purchase` una sola vez. Rechazado: mensaje y reintento. Verificando: mensaje de espera con consulta periódica (cada 4 s, hasta 2 min) y después instrucciones.
- Aviso de privacidad y condiciones actualizados: datos de entrega, pago procesado por Clip, el sitio no ve ni guarda datos de tarjeta.

### Task 6: Verificación

- [ ] `node --test server/tests/` y `node --test tests/*.test.cjs` en verde.
- [ ] En navegador con la fuente de ejemplo: pago aprobado, rechazado, 3D Secure, respuesta perdida, recarga a mitad del pago, doble clic.
- [ ] Con credenciales de prueba de Clip (cuando el propietario las ponga en `.env`): cobro aprobado, rechazado y con 3D Secure con las tarjetas de prueba; anotar cualquier diferencia con el contrato de arriba.
