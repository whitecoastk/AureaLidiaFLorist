# Servidor, catálogo y carrito (fases 0 a 2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un servidor Node que lee la hoja privada y un sitio que muestra disponibilidad real y un carrito cuyo total (IVA y envío por zona) calcula el servidor.

**Architecture:** El sitio estático generado por `scripts/build.cjs` sigue en GitHub Pages. Un servidor nuevo en `server/` (Node sin framework, rutas `Request → Response` con dependencias inyectadas) lee Google Sheets con la cuenta de servicio y expone `/api/catalogo` y `/api/carrito`. El navegador guarda solo ids y cantidades.

**Tech Stack:** Node ≥ 20 (ESM `.mjs` en `server/`, CJS/UMD en `assets/` y `scripts/`), `node:test`, `fetch`, `node:crypto`. Sin dependencias npm en estas fases.

**Spec:** `docs/superpowers/specs/2026-11-15-tienda-sheets-clip-design.md`

Este plan cubre las fases 0, 1 y 2 del diseño. Clip (fase 3), cotizaciones (fase 4) y UI con impeccable (fase 5) tienen su propio plan cuando llegue su turno: el contrato real de Clip debe confirmarse antes con credenciales de prueba.

## Global Constraints

- Ninguna credencial en el repositorio ni en el navegador. `.env` ignorado; `.env.example` sin valores reales.
- Raíz del proyecto sin dependencias npm. `server/` tiene su propio `package.json`.
- No editar a mano archivos generados (`*.html` de la raíz y `arreglos/`, `main.js`, `catalogo.js`, `assets/config.js`, `data/catalog.json`, `sitemap.xml`, `deploy-manifest.json`, `data/build-state.json`, `_config.yml`): se regeneran con `node scripts/build.cjs`.
- Importes en centavos enteros dentro del servidor y en la API (`...Cents`). IVA 16 % por defecto (`IVA_RATE`, `pricing.ivaRate`).
- Precio unitario con IVA = `Math.round(centavosBase × (1 + tasa))`. Línea = unitario × cantidad. El envío no lleva IVA adicional.
- Cantidad 1 a 10 por arreglo; máximo 20 arreglos distintos.
- Solo se puede comprar en línea un arreglo `published`, `availability === 'available'`, `priceType === 'fixed'` y sin variaciones.
- Zona horaria `America/Mexico_City`.
- Textos de interfaz en español de México.
- Las 99 pruebas existentes (`node --test tests/*.test.cjs`) siguen pasando.
- Sin commits hasta que el propietario lo pida; los pasos "Commit" quedan como punto de control.

## Review Focus

1. **La hoja cambia mientras el cliente compra** (un arreglo pasa a No disponible o cambia de precio): el carrito lo retira o actualiza con un aviso y recalcula el total. → Task 6.
2. **Error de captura en la hoja** (precio "599 pesos", ID repetido, "Disponible = tal vez", tarifa vacía): el servidor sigue sirviendo la última copia buena marcada `stale`, sin revelar detalles internos. → Task 4.
3. **Carrito manipulado** (cantidad negativa, decimal o enorme; campos de precio inyectados; miles de líneas; cuerpo gigante): respuesta 400, nunca un total calculado con esos datos. → Task 6.
4. **`localStorage` roto, lleno de datos viejos o bloqueado** (modo privado): carrito vacío y funcional, sin excepción. → Task 7.
5. **Zona escrita distinto** ("coyoacan", "Coyoacán ", mayúsculas): coincide con la fila de `Envio` sin importar acentos, mayúsculas ni espacios. → Task 4 y Task 6.

---

## File Structure

| Archivo | Responsabilidad |
| --- | --- |
| `server/package.json` | `"type":"module"`, scripts `start` y `test`, `engines.node >= 20` |
| `server/src/http.mjs` | App: enrutado, CORS, límite de cuerpo, respuestas JSON, limitador por IP |
| `server/src/env.mjs` | Leer y validar variables de entorno |
| `server/src/google-auth.mjs` | Token de acceso de Google firmado con la cuenta de servicio |
| `server/src/sheets.mjs` | Leer y escribir pestañas con la API de Sheets |
| `server/src/shipping.mjs` | Convertir la pestaña `Envio` en zonas con tarifa |
| `server/src/catalog.mjs` | Catálogo en memoria con caché y última copia buena |
| `server/src/pricing.mjs` | Cotización pura de un carrito |
| `server/src/routes/catalogo.mjs`, `server/src/routes/carrito.mjs` | Rutas |
| `server/src/main.mjs` | Adaptador `node:http`, armado de dependencias reales |
| `server/dev/fixture-sheets.mjs` | Fuente de datos local para desarrollo sin credenciales |
| `server/tests/*.test.mjs` | Pruebas del servidor |
| `server/Dockerfile`, `.dockerignore` | Imagen para Cloud Run |
| `assets/cart.js` | Carrito en el navegador: almacenamiento y distintivo |
| `assets/cart-page.js` | Comportamiento de `carrito.html` |
| `scripts/setup-sheet.mjs` | Preparar pestañas y encabezados en la hoja real (simulación por defecto) |

Se modifican: `.gitignore`, `package.json`, `site.config.json`, `assets/core.js`, `assets/sheet.js`, `assets/live-catalog.js`, `assets/catalog-view.js`, `assets/styles.css`, `scripts/build.cjs`, `scripts/github-pages.cjs`, `scripts/import-sheet.cjs` y las pruebas afectadas.

---

### Task 1: Base del servidor

**Files:**
- Create: `server/package.json`, `server/src/http.mjs`, `server/src/env.mjs`, `server/src/main.mjs`, `server/Dockerfile`, `.dockerignore`, `.env.example`
- Modify: `.gitignore`, `package.json`, `scripts/github-pages.cjs`
- Test: `server/tests/http.test.mjs`, `server/tests/env.test.mjs`

**Interfaces:**
- Produces:
  - `createApp({routes, allowedOrigins, limiter?}) → async (request: Request, ctx: {ip: string}) => Response`. `routes` es `[{method, path, handler}]`; `path` exacto. `handler(request, ctx) → Response | {status, body}`.
  - `json(status, body, headers?) → Response` con `Content-Type: application/json; charset=utf-8` y `Cache-Control: no-store` por defecto.
  - `readJson(request, maxBytes = 8192) → Promise<any>`; lanza `HttpError(400)` si no es JSON, `HttpError(413)` si excede.
  - `class HttpError extends Error { status; code }`.
  - `createLimiter({limit, windowMs, now = Date.now}) → {take(key: string): boolean}`.
  - `loadEnv(source = process.env, {readFile}) → {port, allowedOrigins: string[], ivaRate, sheetId, tabs: {catalogo, envio, pedidos, cotizaciones}, credentials: object|null, fixture: boolean}`.

- [ ] **Step 1: Pruebas que fallan** en `server/tests/http.test.mjs`:
  - `GET /healthz` → 200 `{ok:true}`.
  - Ruta desconocida → 404 `{error:'No encontrado.'}`; método no admitido en ruta existente → 405.
  - `Origin` permitido → `Access-Control-Allow-Origin` igual al origen y `Vary: Origin`; origen no permitido → 403 `{error:'Origen no autorizado.'}`; sin `Origin` → se atiende.
  - `OPTIONS` con origen permitido → 204 con `Access-Control-Allow-Methods` y `Access-Control-Allow-Headers: content-type`.
  - `readJson` con cuerpo de 9000 bytes → 413; con `{` → 400.
  - Un handler que lanza `Error('secreto interno')` → 500 `{error:'Error interno.'}` sin la palabra "secreto".
  - `createLimiter({limit:2, windowMs:1000, now})`: tercera llamada en la ventana → `false`; tras avanzar `now` 1001 ms → `true`.
  - Toda respuesta lleva `X-Content-Type-Options: nosniff`.
- [ ] **Step 2:** `node --test server/tests/` → FAIL (módulo inexistente).
- [ ] **Step 3: Implementar `server/src/http.mjs`** con las firmas de arriba.
- [ ] **Step 4: Pruebas de `loadEnv`** en `server/tests/env.test.mjs`:
  - `GOOGLE_SERVICE_ACCOUNT_JSON` con JSON válido → `credentials.client_email` presente.
  - Solo `GOOGLE_SERVICE_ACCOUNT_PATH` → usa `readFile(path)`.
  - Ninguna de las dos y `CATALOG_SOURCE=fixture` → `credentials === null`, `fixture === true`.
  - Ninguna de las dos sin fixture → lanza `Error` cuyo mensaje nombra las variables y no incluye valores.
  - Valores por defecto: `port 8787`, `ivaRate 0.16`, pestañas `Catalogo`, `Envio`, `Pedidos`, `Cotizaciones`, `allowedOrigins ['http://127.0.0.1:4173','http://localhost:4173']`.
  - `IVA_RATE=2` → lanza (rango válido 0 a 0.5). `SHEET_ID` con caracteres fuera de `[A-Za-z0-9_-]` → lanza.
- [ ] **Step 5: Implementar `server/src/env.mjs` y `server/src/main.mjs`.** `main.mjs` carga `../.env` con `process.loadEnvFile` si existe, convierte `IncomingMessage` en `Request` (IP = último valor de `X-Forwarded-For` o la del socket), responde y registra solo método, ruta, estado y milisegundos.
- [ ] **Step 6: Archivos de entorno.**
  - `.gitignore`: quitar la línea `*.json`; dejar `.env`, `.env.*`, `!.env.example`; agregar `server/node_modules/`.
  - `.env.example`: todas las variables de la tabla del diseño, con comentarios y sin valores reales.
  - `package.json` raíz: scripts `"server": "node server/src/main.mjs"` y `"test:server": "node --test server/tests/"`.
  - `scripts/github-pages.cjs`: agregar `'server'` al conjunto `excluded`.
  - `server/Dockerfile`: `node:22-slim`, contexto en la raíz del repositorio; copia `server/`, `assets/core.js`, `assets/sheet.js` y `data/products.json`; `CMD ["node","server/src/main.mjs"]`. `.dockerignore`: todo excepto esas rutas.
- [ ] **Step 7:** `node --test server/tests/` → PASS. `node --test tests/*.test.cjs` → 99 PASS. `git status --short` no muestra `.env`.
- [ ] **Step 8: Commit** `feat(server): base del servidor, entorno y Dockerfile`

---

### Task 2: Acceso a Google Sheets

**Files:**
- Create: `server/src/google-auth.mjs`, `server/src/sheets.mjs`
- Test: `server/tests/google.test.mjs`

**Interfaces:**
- Produces:
  - `createGoogleAuth({credentials, scopes: string[], fetcher = fetch, now = Date.now}) → {token(): Promise<string>}`. JWT RS256 hacia `credentials.token_uri`; guarda el token hasta 60 s antes de vencer.
  - `createSheets({auth, spreadsheetId, fetcher = fetch}) → {readRows(tab): Promise<any[][]>, readTable(tab): Promise<{cols:[{label}], rows:[{c:[{v}|null]}]}>, append(tab, row: any[]): Promise<number>, updateRow(tab, rowNumber, row: any[]): Promise<void>, meta(): Promise<[{title, sheetId}]>}`.
  - `readRows` usa `valueRenderOption=UNFORMATTED_VALUE`. `readTable` toma la primera fila como encabezados y devuelve la misma forma que consume `assets/sheet.js` `convert`. `append` y `updateRow` usan `valueInputOption=RAW` (texto literal, nunca fórmula); `append` devuelve el número de fila escrito.

- [ ] **Step 1: Pruebas que fallan** (con un par de llaves RSA generado en la prueba y `fetcher` simulado):
  - `token()` envía `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer` y un JWT cuya firma verifica con la llave pública y cuyo `scope` une los alcances con espacio.
  - Dos llamadas seguidas → una sola petición; tras avanzar `now` más allá del vencimiento → segunda petición.
  - Respuesta 400 del token → lanza `Error('Google rechazó la autenticación.')` sin incluir el cuerpo.
  - `readTable('Catalogo')` con valores `[['id','name'],[1,'Ramo'],[]]` → `cols` con dos etiquetas y una sola fila con `c[0].v === 1`.
  - `append('Pedidos',['=1+1','x'])` → URL con `valueInputOption=RAW`; con `updates.updatedRange = "Pedidos!A7:B7"` devuelve `7`.
  - Nombre de pestaña con espacio (`Hoja 1`) → rango codificado correctamente en la URL.
  - Respuesta 403 de Sheets → lanza `Error('Google Sheets respondió 403')`.
- [ ] **Step 2:** `node --test server/tests/google.test.mjs` → FAIL.
- [ ] **Step 3: Implementar** ambos módulos. Tiempo límite de 10 s por petición.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat(server): autenticación de Google y cliente de Sheets`

---

### Task 3: Precios con IVA y modalidad por defecto

**Files:**
- Modify: `assets/core.js`, `assets/sheet.js`
- Test: `tests/core.test.cjs`, `tests/sheet.test.cjs`

**Interfaces:**
- Produces (en `FloristCore`):
  - `toCents(price: number) → number` (`Math.round(price*100)`).
  - `taxedCents(baseCents: number, rate: number) → number` (`Math.round(baseCents * (1 + rate))`, con la tasa llevada a diezmilésimas enteras para evitar error de coma flotante).
  - `applyTax(products, rate) → products` copia con `price` (y `price` de cada variación) con IVA, a dos decimales; los `quote` quedan igual.
  - `canBuy(p) → boolean`: `published`, `availability === 'available'`, `priceType === 'fixed'`, sin variaciones.
- Cambia `convert` en `assets/sheet.js`: sin columna `Modalidad`, una fila con precio numérico es `fixed`, salvo que el registro previo sea `from` o `quote`.

- [ ] **Step 1: Pruebas que fallan** en `tests/core.test.cjs`:
  - `taxedCents(59900, 0.16) === 69484`; `taxedCents(99900, 0.16) === 115884`; `taxedCents(100, 0.16) === 116`; `taxedCents(33333, 0.16) === 38666`.
  - `applyTax([{price:599, priceType:'fixed', variations:[]}], 0.16)[0].price === 694.84` y no modifica el original.
  - `canBuy` es `false` para `availability:'confirm'`, para `priceType:'reference'`, para `status:'draft'` y para un producto con una variación.
- [ ] **Step 2: Pruebas en `tests/sheet.test.cjs`:** `convert(snapshot, products)` → los 20 quedan `priceType === 'fixed'`; una fila nueva sin `Modalidad` → `fixed`; con `Modalidad = Referencia` → `reference`. Ajustar las aserciones existentes que esperaban `reference` por defecto.
- [ ] **Step 3:** `node --test tests/*.test.cjs` → FAIL en las nuevas.
- [ ] **Step 4: Implementar** en `assets/core.js` y `assets/sheet.js`.
- [ ] **Step 5:** → PASS (todas).
- [ ] **Step 6: Commit** `feat: IVA en precios y precio final por defecto`

---

### Task 4: Catálogo y zonas de envío en el servidor

**Files:**
- Create: `server/src/shipping.mjs`, `server/src/catalog.mjs`, `server/src/routes/catalogo.mjs`, `server/dev/fixture-sheets.mjs`
- Modify: `server/src/main.mjs`
- Test: `server/tests/shipping.test.mjs`, `server/tests/catalog.test.mjs`

**Interfaces:**
- Consumes: `createSheets().readTable/readRows` (Task 2), `convert` de `assets/sheet.js`, `applyTax`/`canBuy` de `assets/core.js` (Task 3), `json`/`createLimiter` (Task 1).
- Produces:
  - `zoneKey(text) → string`: sin acentos, minúsculas, espacios colapsados.
  - `parseShipping(rows: any[][]) → [{name, key, feeCents}]`. Encabezados `Zona` y `Tarifa MXN` (sin importar acentos o mayúsculas). Lanza si falta un encabezado, si una zona se repite, o si una tarifa no es un número entre 0 y 10000. Ignora filas vacías. Nombre ≤ 100 caracteres.
  - `createCatalog({sheets, tabs, previous, ivaRate, ttlMs = 60000, now = Date.now, log = () => {}}) → {get(): Promise<{products, zones, stale: boolean}>}`. `products` es la lista completa convertida (precios **sin** IVA). Si la lectura o la validación fallan y hay copia previa, devuelve esa copia con `stale: true` y reintenta en la siguiente llamada pasados 15 s; si no hay copia, lanza. Peticiones simultáneas comparten una sola lectura. Si la pestaña `Envio` falla pero el catálogo no, `zones` conserva las últimas válidas (o `[]`).
  - `catalogRoute({catalog, ivaRate}) → handler`: `GET /api/catalogo` → 200 `{products, zones:[{name, feeCents}], ivaRate, stale}` donde `products` son los `published` con IVA aplicado y `buyable: boolean` agregado. `Cache-Control: public, max-age=30`. Sin catálogo → 503 `{error:'Catálogo no disponible.'}`.
  - `createFixtureSheets({root}) → {readTable, readRows}`: `Catalogo` sale de `catalog-source.json` con una columna `Disponible` agregada (los primeros 14 «Sí», 3 «No», 3 «Disponibilidad»); `Envio` son las 16 alcaldías del diseño con sus tarifas.

- [ ] **Step 1: Pruebas que fallan** en `server/tests/shipping.test.mjs`:
  - `zoneKey(' Coyoacán ') === zoneKey('COYOACAN')`.
  - `[['Zona','Tarifa MXN'],['Cuauhtémoc',0],['Miguel Hidalgo',100],[]]` → dos zonas con `feeCents` 0 y 10000.
  - Tarifa `''`, `-5`, `'cien'` o `20000` → lanza. Zona repetida con distinto acento → lanza. Falta `Tarifa MXN` → lanza.
- [ ] **Step 2: Pruebas en `server/tests/catalog.test.mjs`** (con `sheets` simulado y reloj controlado):
  - Primera llamada lee ambas pestañas; segunda dentro de 60 s no lee; pasada la ventana vuelve a leer.
  - Diez `get()` simultáneos → una sola lectura.
  - Tras una lectura buena, la hoja devuelve precio `'599 pesos'` → `get()` resuelve con la copia anterior y `stale: true`.
  - Primera lectura falla → `get()` rechaza; la ruta responde 503 sin el mensaje interno.
  - Ruta: producto con `Disponible = No` aparece con `availability:'unavailable'` y `buyable:false`; precio 599 en la hoja → `price: 694.84`; borradores no aparecen.
  - Ruta con el fixture: 20 productos, 16 zonas, `ivaRate: 0.16`.
- [ ] **Step 3:** `node --test server/tests/` → FAIL.
- [ ] **Step 4: Implementar** los cuatro archivos y registrar la ruta en `main.mjs` (limitador 120/min por IP; `CATALOG_SOURCE=fixture` usa `createFixtureSheets`). `previous` se lee de `data/products.json`.
- [ ] **Step 5:** → PASS.
- [ ] **Step 6: Verificación local:** `CATALOG_SOURCE=fixture node server/src/main.mjs` y `curl -s http://127.0.0.1:8787/api/catalogo` → 20 productos, 16 zonas.
- [ ] **Step 7: Commit** `feat(server): catálogo con caché y zonas de envío`

---

### Task 5: El sitio lee el catálogo del servidor

**Files:**
- Modify: `site.config.json`, `scripts/build.cjs`, `assets/live-catalog.js`, `assets/catalog-view.js`, `assets/core.js`
- Test: `tests/frontend.test.cjs`, `tests/pages.test.cjs`, `tests/sheet.test.cjs` (las que cubran estos archivos)

**Interfaces:**
- Consumes: `GET /api/catalogo` (Task 4), `applyTax`/`canBuy` (Task 3).
- Produces:
  - `site.config.json`: `"api": {"baseUrl": ""}` y `"pricing": {"ivaRate": 0.16}`. `build.cjs` valida que `api.baseUrl` sea vacío o `http(s)://host[:puerto]` sin barra final y los pasa a `assets/config.js` como `api` y `pricing`.
  - `window.FloristProducts()` resuelve la lista del servidor cuando `config.api.baseUrl` existe; `document.documentElement.dataset.catalogSource` vale `'api'`, `'google-sheets'` o `'backup'`.
  - `window.FloristZones() → Promise<[{name, feeCents}]>` (vacío sin servidor).
  - `core.availabilityLabel`, `core.requestLabel` sin cambios de firma.

- [ ] **Step 1: Pruebas que fallan:**
  - `build.cjs` con `pricing.ivaRate 0.16`: `catalogo.html` contiene `$694.84 MXN` para el arreglo de 599 y ya no `$599 MXN`; `data/catalog.json` lleva `price: 694.84`.
  - `assets/config.js` generado incluye `api` y `pricing`.
  - `api.baseUrl = 'https://x.example/'` (barra final) → `build.cjs` lanza.
  - `live-catalog.js` (con `vm` como las pruebas actuales): con `api.baseUrl`, llama a `…/api/catalogo` y no a `docs.google.com`; si responde 503 o `stale` sin productos, usa la copia estática, emite `florist:catalog-fallback` y ningún producto queda `buyable`.
  - Tarjeta de un producto comprable muestra "IVA incluido · envío según tu zona"; una no comprable conserva "Precio final y entrega sujetos a confirmación".
- [ ] **Step 2:** `node --test tests/*.test.cjs` → FAIL en las nuevas.
- [ ] **Step 3: Implementar.** En `build.cjs` aplicar `applyTax` a `published` antes de renderizar y de escribir `data/catalog.json`; el esquema `Offer` usa el precio con IVA. Actualizar el texto de las preguntas frecuentes de envío: sin la referencia de "$10 MXN por kilómetro"; el envío depende de la alcaldía y se muestra en el carrito.
- [ ] **Step 4:** `node scripts/build.cjs && node --test tests/*.test.cjs` → PASS.
- [ ] **Step 5: Verificación en navegador** con `api.baseUrl = "http://127.0.0.1:8787"` temporal, servidor en modo fixture y `node scripts/serve.cjs`: el catálogo muestra 3 arreglos en gris "No Disponible", precios con IVA y, al detener el servidor y recargar, el aviso de respaldo. Restaurar `api.baseUrl` a `""` y regenerar.
- [ ] **Step 6: Commit** `feat: catálogo y disponibilidad desde el servidor`

---

### Task 6: Cotizador del carrito en el servidor

**Files:**
- Create: `server/src/pricing.mjs`, `server/src/routes/carrito.mjs`
- Modify: `server/src/main.mjs`
- Test: `server/tests/pricing.test.mjs`, `server/tests/carrito.test.mjs`

**Interfaces:**
- Consumes: `createCatalog().get()` (Task 4), `zoneKey`, `toCents`/`taxedCents`/`canBuy` (Task 3), `readJson`/`HttpError` (Task 1).
- Produces:
  - `parseCart(input) → {items:[{id, quantity}], zone: string|null}`; lanza `HttpError(400, 'Carrito inválido.')` si: no es objeto; llaves distintas de `items` y `zone`; `items` no es arreglo de 1 a 20; un elemento tiene llaves distintas de `id` y `quantity`; `id` no cumple `/^[a-zA-Z0-9_-]{1,64}$/`; `quantity` no es entero de 1 a 10; ids repetidos; `zone` no es texto de 1 a 100 caracteres (o ausente).
  - `quote({items, zone}, {products, zones, ivaRate}) → {lines:[{id, name, image, quantity, unitCents, lineCents}], removed:[{id, name|null, reason:'not_found'|'unavailable'|'not_buyable'}], subtotalCents, ivaCents, shippingCents: number|null, zone: string|null, zoneKnown: boolean, totalCents, payable: boolean}`.
    - `subtotalCents` = Σ base × cantidad (sin IVA). `ivaCents` = Σ líneas − subtotal. `totalCents` = Σ líneas + (`shippingCents` o 0).
    - `payable` = hay al menos una línea, `removed` está vacío y la zona es conocida.
    - `zone` devuelto es el nombre tal como está en la hoja.
  - `carritoRoute({catalog, ivaRate}) → handler` para `POST /api/carrito`. Con catálogo `stale` responde la cotización con `payable:false` y `stale:true`.

- [ ] **Step 1: Pruebas que fallan** en `server/tests/pricing.test.mjs`:
  - Dos arreglos de 599 y uno de 899 a Miguel Hidalgo: `lines[0].unitCents 69484`, `lineCents 138968`; `subtotalCents 209700`; `ivaCents 33552`; `shippingCents 10000`; `totalCents 253252`; `payable true`.
  - Zona `'coyoacan'` → `zone: 'Coyoacán'`, `shippingCents 20000`.
  - Zona `'Ecatepec'` → `zoneKnown false`, `shippingCents null`, `payable false`, `totalCents` solo productos.
  - Sin zona → `payable false`, `zone null`.
  - Cuauhtémoc (tarifa 0) → `shippingCents 0`, `payable true`.
  - Id inexistente → en `removed` con `not_found`; arreglo con `Disponible = No` → `unavailable`; con `Disponibilidad` o `Modalidad = Referencia` → `not_buyable`; en los tres casos `payable false` y las demás líneas se cotizan.
  - Todos retirados → `lines []`, `totalCents 0`, `payable false`.
- [ ] **Step 2: Pruebas en `server/tests/carrito.test.mjs`:**
  - Cada caso inválido de `parseCart` → 400 `{error:'Carrito inválido.'}`: `quantity` -1, 0, 1.5, 11, `'2'`; 21 elementos; id repetido; llave extra `price` en un elemento; llave extra `total` en la raíz; `items` vacío; `zone` de 101 caracteres.
  - Cuerpo de 9000 bytes → 413. `Content-Type` distinto de JSON → 415.
  - Petición 61 de la misma IP en un minuto → 429 `{error:'Demasiadas solicitudes. Intenta en un minuto.'}`.
  - El precio cambia en la hoja entre dos cotizaciones (pasada la caché) → la segunda refleja el precio nuevo.
  - Catálogo caído sin copia → 503.
- [ ] **Step 3:** `node --test server/tests/` → FAIL.
- [ ] **Step 4: Implementar** y registrar la ruta (limitador 60/min por IP).
- [ ] **Step 5:** → PASS.
- [ ] **Step 6: Commit** `feat(server): cotización de carrito con IVA y envío por zona`

---

### Task 7: Carrito en el navegador

**Files:**
- Create: `assets/cart.js`, `assets/cart-page.js`
- Modify: `scripts/build.cjs`, `assets/catalog-view.js`, `assets/styles.css`
- Test: `tests/cart.test.cjs`, `tests/pages.test.cjs`

**Interfaces:**
- Consumes: `POST /api/carrito` (Task 6), `window.FloristProducts`, `window.FloristZones` (Task 5), `core.money`, `core.whatsappUrl`.
- Produces:
  - `FloristCart` (UMD, también `require` en pruebas): `parse(raw: string|null) → [{id, quantity}]` (nunca lanza; descarta entradas inválidas, limita a 20 y a cantidad 1–10); `add(items, id, quantity = 1) → items`; `setQuantity(items, id, quantity) → items` (0 elimina); `count(items) → number`; `load(storage) → items`; `save(storage, items) → boolean` (falso si el almacenamiento falla). Clave `aurea-cart-v2`. Emite `florist:cart-changed` en `document` al guardar.
  - Distintivo `<a class="cart-link" href="/carrito.html">Carrito <span id="cart-count">` en la navegación, con `aria-label` "Carrito, N arreglos".
  - Botón `<button class="btn" data-add-to-cart="ID">Agregar al carrito</button>` en tarjetas y fichas de productos `buyable`; los demás conservan su acción actual.
  - Página `carrito.html` (`noindex`), en `deploy-manifest.json`, con `assets/cart-page.js`.

- [ ] **Step 1: Pruebas que fallan** en `tests/cart.test.cjs`:
  - `parse(null)`, `parse('{')`, `parse('[{"id":"1","quantity":"2"}]')`, `parse('{"a":1}')` → `[]`.
  - `parse` de 30 entradas válidas → 20. Cantidad 99 → 10. Id con `<script>` → descartado.
  - `add([], '3')` → `[{id:'3', quantity:1}]`; agregar el mismo id suma hasta 10; el elemento 21 distinto no se agrega.
  - `setQuantity(items, '3', 0)` lo elimina.
  - `load` con un `storage` cuyo `getItem` lanza → `[]`; `save` con `setItem` que lanza → `false`.
- [ ] **Step 2: Pruebas en `tests/pages.test.cjs`:** `carrito.html` existe, tiene `noindex`, un `<h1>`, la región `aria-live` de totales y un `<select id="cart-zone">` con `<label>`; todas las páginas cargan `/assets/cart.js` y muestran el enlace al carrito; `deploy-manifest.json` incluye `carrito.html`, `assets/cart.js` y `assets/cart-page.js`.
- [ ] **Step 3:** `node --test tests/*.test.cjs` → FAIL.
- [ ] **Step 4: Implementar `assets/cart.js`** y el distintivo en `build.cjs`.
- [ ] **Step 5: Implementar `carrito.html` y `assets/cart-page.js`:**
  - Sin servidor configurado o con catálogo de respaldo: mensaje "Por ahora no podemos cobrar en línea" y el botón de WhatsApp.
  - Carrito vacío: mensaje y enlace al catálogo.
  - Lista de líneas con foto, nombre, precio unitario, selector de cantidad (botones − y + con `aria-label`, y cantidad anunciada) y "Quitar".
  - Selector de zona poblado desde `FloristZones()`, con la tarifa en cada opción ("Coyoacán — $200" / "Cuauhtémoc — sin costo") y la opción "Mi zona no aparece", que muestra el enlace de WhatsApp.
  - Totales (subtotal, IVA, envío, total) siempre tomados de la respuesta del servidor; mientras se recalcula, la región está `aria-busy`.
  - Elementos en `removed`: aviso con el motivo en palabras del cliente y se retiran del carrito guardado.
  - Error de red o 429: mensaje con botón "Reintentar"; no se muestra ningún total calculado en el navegador.
  - Todo texto del servidor o del cliente se inserta con `textContent`.
  - El botón de pago no se muestra en esta fase.
- [ ] **Step 6:** `node scripts/build.cjs && node --test tests/*.test.cjs` → PASS.
- [ ] **Step 7: Verificación en navegador** (servidor fixture, `api.baseUrl` temporal): agregar dos arreglos desde catálogo y ficha; el distintivo cuenta 2; en el carrito cambiar cantidad a 2 y zona a Miguel Hidalgo → total $2,532.52 para 2×599 + 899; elegir "Mi zona no aparece"; recorrer todo con teclado; ancho 375 px sin desplazamiento horizontal; con `localStorage` bloqueado la página no falla. Restaurar `api.baseUrl`.
- [ ] **Step 8: Commit** `feat: carrito con total calculado por el servidor`

---

### Task 8: Hoja real

**Files:**
- Create: `scripts/setup-sheet.mjs`
- Modify: `scripts/import-sheet.cjs`, `docs/CATALOGO-GOOGLE-SHEETS.md`
- Test: `server/tests/setup-sheet.test.mjs`

**Interfaces:**
- Consumes: `createGoogleAuth`, `createSheets` (Task 2), `loadEnv` (Task 1).
- Produces:
  - `planSetup({meta, catalogHeaders, tabs}) → [{action:'rename'|'addSheet'|'addColumn'|'writeRows', ...}]`, función pura. Acciones: renombrar `Hoja 1` → `Catalogo` si `Catalogo` no existe; agregar la columna `Disponible` si falta; crear `Envio` con encabezados y las 16 filas del diseño si no existe; crear `Pedidos` y `Cotizaciones` con sus encabezados si no existen. Nunca borra ni sobrescribe celdas con contenido.
  - CLI: `node scripts/setup-sheet.mjs` imprime el plan (simulación); `--apply` lo ejecuta.

- [ ] **Step 1: Pruebas que fallan:** hoja actual (`Hoja 1`, `PreciosBase`, `FechasEspeciales`; encabezados sin `Disponible`) → cinco acciones en el orden de arriba; hoja ya preparada → `[]`; `Envio` existente con otras tarifas → no se toca.
- [ ] **Step 2:** FAIL → **Step 3: Implementar** → **Step 4:** PASS.
- [ ] **Step 5: `import-sheet.cjs`:** si hay credenciales en el entorno, leer con la cuenta de servicio; si no, conservar la lectura pública actual.
- [ ] **Step 6: Verificación con la llave real (solo lectura):** `node server/src/main.mjs` con `SHEET_TAB_CATALOGO="Hoja 1"` → `/api/catalogo` devuelve los 20 arreglos reales. Si Google responde 403, anotar qué falta (API de Sheets sin activar o archivo sin compartir).
- [ ] **Step 7: Con autorización explícita del propietario:** `node scripts/setup-sheet.mjs` (simulación), mostrarle el plan y, con su visto bueno y la cuenta de servicio como editora, `--apply`. Verificar `/api/catalogo` con las pestañas reales.
- [ ] **Step 8:** Actualizar `docs/CATALOGO-GOOGLE-SHEETS.md` con las pestañas nuevas y el archivo privado.
- [ ] **Step 9: Commit** `feat: preparar la hoja real y leerla con la cuenta de servicio`
