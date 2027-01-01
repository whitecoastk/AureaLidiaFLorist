# IVA incluido (entrega 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El precio de la hoja es el precio final; la tienda deja de sumar y desglosar el IVA sin alterar los pedidos anteriores.

**Architecture:** La tasa pasa a 0 en el servidor y en el sitio; el cálculo no cambia. Lo que se muestra lo decide cada importe recibido: con `ivaCents` mayor que cero se enseña el desglose (pedidos anteriores o servidor todavía sin publicar) y con cero, «Arreglos (IVA incluido)». Así la página nueva funciona con el servidor viejo y con el nuevo.

**Tech Stack:** Node 22+ (`node --test`), JavaScript sin dependencias en el sitio, generador `scripts/build.cjs`.

**Spec:** `docs/superpowers/specs/2026-12-31-pedidos-san-valentin-design.md`, sección «IVA incluido»

**Entregas siguientes, cada una con su plan:** 2, cupo por horario y pedidos anotados · 3, ramos y flor, armar, repartir y accesos.

## Global Constraints

- Importes en centavos enteros (`...Cents`). El navegador nunca calcula totales.
- Textos exactos: `Arreglos (IVA incluido)`, `Subtotal sin IVA`, `IVA (16 %)`.
- La columna `IVA` de `Pedidos` no se mueve; los pedidos nuevos la dejan vacía.
- Precios nuevos de los arreglos 1 a 20, en pesos: 695, 1100, 1505, 635, 1160, 580, 1565, 440, 345, 1390, 2085, 1390, 1045, 925, 580, 1390, 1505, 465, 695, 1045. El 21 es 640 y el 22 es 1100 (solo en la hoja).
- No agregar dependencias. No publicar ni tocar la hoja real.
- Antes de cada commit, `node scripts/build.cjs` sin variables de entorno.

## Review Focus

- Un cliente abre el enlace de un pedido anterior: sigue viendo su subtotal, su IVA y su total (Tarea 1).
- La página nueva habla con el servidor viejo, que todavía suma IVA: muestra el desglose y el total que se cobra (Tarea 1).
- El servidor no responde: la copia fija enseña el precio final, no el de antes sin IVA (Tarea 3).
- Un pedido nuevo en la hoja: `IVA` vacío se lee como cero y no impide encontrarlo ni cobrarlo (Tarea 2).
- Falta `IVA_RATE` en el servidor: no se suma 16 % por omisión (Tarea 2).

---

### Task 1: Mostrar los importes según lo recibido

**Files:**
- Modify: `assets/core.js`, `assets/cart-page.js`, `assets/checkout.js`, `assets/my-order.js`, `scripts/build.cjs` (carrito, pedido, mi-pedido), `server/src/customer-mail.mjs`, `server/src/orders.mjs` (llamada a `customerMail`)
- Test: `tests/core.test.cjs`, `tests/my-order.test.cjs`, `tests/checkout-form.test.cjs`, `server/tests/customer-mail.test.mjs`

**Interfaces:**
- Produces: `core.amountLabels({subtotalCents:number, ivaCents:number}) → {products:string, tax:string}`. `tax` es `''` cuando `ivaCents` es 0; si no, el porcentaje sale de `ivaCents/subtotalCents`, redondeado.
- Produces: en cada página, los id `cart-`, `checkout-` y `my-order-` seguidos de `subtotal-label` e `iva-row`. `iva-row` nace con `hidden`.
- Produces: `customerMail(order,{core,link})`, ya sin `ivaRate`.

- [ ] **Step 1: Pruebas que fallan**

```js
// tests/core.test.cjs
assert.deepEqual(core.amountLabels({subtotalCents:69500,ivaCents:0}),{products:'Arreglos (IVA incluido)',tax:''});
assert.deepEqual(core.amountLabels({subtotalCents:119800,ivaCents:19168}),{products:'Subtotal sin IVA',tax:'IVA (16 %)'});
// tests/my-order.test.cjs: pedido nuevo (ivaCents 0) y pedido anterior (ivaCents 19168)
assert.equal(nuevo.ids['my-order-iva-row'].hidden,true);assert.equal(nuevo.ids['my-order-subtotal-label'].textContent,'Arreglos (IVA incluido)');
assert.equal(anterior.ids['my-order-iva-row'].hidden,false);assert.equal(anterior.ids['my-order-iva'].textContent,'$191.68');
// tests/checkout-form.test.cjs: el mismo par de casos tras enviar el formulario
// server/tests/customer-mail.test.mjs: con ivaCents 0
assert.match(text,/Arreglos \(IVA incluido\): \$695 MXN/);assert.doesNotMatch(text,/Subtotal|IVA \(\d/);
```

- [ ] **Step 2:** `node --test tests/*.test.cjs` y `node --test server/tests/` → fallan por `amountLabels` y los id nuevos.
- [ ] **Step 3:** Implementar. La página del pedido ya no lee `config.pricing`.
- [ ] **Step 4:** `node scripts/build.cjs` y repetir las pruebas → pasan.
- [ ] **Step 5:** Commit `feat: mostrar el IVA incluido y conservar el desglose de pedidos anteriores`

### Task 2: El servidor deja de sumar IVA

**Files:**
- Modify: `server/src/env.mjs`, `server/src/orders-store.mjs` (`toRow`), `scripts/cloud-run.mjs`, `.env.example`
- Test: `server/tests/env.test.mjs`, `server/tests/pricing.test.mjs`, `server/tests/orders-store.test.mjs`, `server/tests/cloud-run-accounts.test.mjs`

**Interfaces:**
- Consumes: `quote(cart,{products,zones,ivaRate,core})`, sin cambios.
- Produces: `loadEnv({...}).ivaRate === 0` si no se define `IVA_RATE`.

- [ ] **Step 1: Pruebas que fallan**

```js
assert.equal(env.ivaRate,0);                                   // sin IVA_RATE
const q=quote({items:[{id:'1',quantity:2}],zone:'Coyoacán'},{products:[product('1','Ramo Mediano',695)],zones,ivaRate:0,core});
assert.equal(q.lines[0].unitCents,69500);assert.equal(q.ivaCents,0);assert.equal(q.subtotalCents,139000);
assert.equal(rows[1][5],'');assert.equal((await store.find(id)).ivaCents,0); // pedido sin IVA desglosado
assert.match(fuenteDeCloudRun,/'IVA_RATE=0'/);assert.doesNotMatch(fuenteDeCloudRun,/IVA_RATE=0\.16/);
```

- [ ] **Step 2:** `node --test server/tests/` → fallan las aserciones nuevas.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Repetir → pasan.
- [ ] **Step 5:** Commit `feat: el precio de la hoja es el final en el servidor`

### Task 3: Precios finales en el sitio y en la demostración

**Files:**
- Modify: `site.config.json` (`pricing.ivaRate` a 0), `data/products.json` (precios 1 a 20), `server/dev/fixture-sheets.mjs`, `server/src/main.mjs` (precios de la copia en la demostración), textos de `scripts/build.cjs` y comentarios de `assets/core.js` y `assets/live-catalog.js`
- Modify: `docs/TIENDA.md`, `docs/CATALOGO-GOOGLE-SHEETS.md`, `docs/CAMBIOS.md`
- Test: `tests/store.test.cjs`, `server/tests/demo.test.mjs`

**Interfaces:**
- Produces: `createFixtureSheets({root,tabs,entregas,prices})`, con `prices: Map<string,number>` opcional por id. Sin él se comporta como hoy.

- [ ] **Step 1: Pruebas que fallan**

```js
assert.equal(config.pricing.ivaRate,0);
assert.deepEqual(products.slice(0,20).map(p=>p.price),[695,1100,1505,635,1160,580,1565,440,345,1390,2085,1390,1045,925,580,1390,1505,465,695,1045]);
assert.ok(page.includes('$695 MXN'));assert.ok(!page.includes('$694.84 MXN'));
// demo: GET /api/catalogo devuelve 695 para el arreglo 1
```

- [ ] **Step 2:** Correr → fallan.
- [ ] **Step 3:** Implementar y `node scripts/build.cjs`.
- [ ] **Step 4:** Todas las pruebas y `node scripts/check-release.cjs` → pasan.
- [ ] **Step 5:** Compra completa en la demostración a 375 px: carrito, pago aprobado, correo y estado del pedido muestran $695 e «IVA incluido».
- [ ] **Step 6:** Commit `feat: precios finales con IVA incluido en la página`

## Publicar (lo hace el propietario, después de aprobar)

1. Publicar la página. Con el servidor todavía sin cambiar, los precios en vivo no se mueven.
2. A una hora sin ventas: publicar el servidor y, en cuanto termine, pegar los 22 precios nuevos en la hoja.
3. Comprobar `GET /api/catalogo`: `ivaRate` 0 y Ramo Mediano en 695.

Si la publicación del servidor falla, no se cambian los precios de la hoja.
