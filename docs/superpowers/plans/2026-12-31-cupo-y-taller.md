# Cupo por horario y pedidos anotados — plan de la entrega 2

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La página deja de vender un horario lleno, y el propietario anota en `taller.html` los pedidos de WhatsApp y mostrador con anticipo y saldo, contra el mismo cupo.

**Architecture:** El cupo vive en `deliveries.mjs` y cuenta ramos de la pestaña `Pedidos`; lo usan la compra en línea y el taller con el mismo candado por día (`locks.mjs`). El taller son tres piezas: acceso por código (`workshop-access.mjs`), operaciones (`workshop.mjs`) y rutas (`routes/taller.mjs`). `Pedidos` sigue siendo la única lista; Firestore solo guarda sesiones y los guardados recientes.

**Tech Stack:** Node ESM sin dependencias nuevas, `node:test`, sitio estático generado con `scripts/build.cjs`.

**Spec:** `docs/superpowers/specs/2026-12-31-pedidos-san-valentin-design.md` (entrega 2 del apartado «Orden de trabajo»).

## Global Constraints

- Nada se publica ni se escribe en la hoja real sin un permiso nuevo del propietario.
- Importes en centavos enteros; el navegador nunca calcula totales. Textos en español llano.
- `Pedidos` no mueve columnas: `Origen`, `Abonado MXN`, `Abonos` y `Tallos` van al final y se buscan por su encabezado. Si faltan, la página vende igual y el taller dice cuáles faltan.
- Columnas de cupo en `Entregas`: `Ramos 9–13`, `Ramos 13–17`, `Ramos 17–20`. Vacío = sin límite; `0` = cerrado; fecha > día de la semana > `General`, celda por celda.
- El cupo cuenta **ramos**; `Máximo de pedidos` cuenta **pedidos**. Flexible: cuenta en el total del día, no en un horario; con un horario sin límite, el total tampoco tiene.
- A la clientela nunca se le dice cuántos lugares quedan; al propietario sí.
- `TALLER_ENABLED` apagado: sus rutas no existen y el resto del servidor es idéntico.
- Saldo = total − abonado; no se guarda. Estados que escribe el taller: `sin anticipo`, `apartado`, `pagado`, `listo`, `en camino`, `entregado`, `cancelado`.
- Sesión del taller: 30 días, solo su huella en la base, viaja en el cuerpo.
- El build se corre sin `SITE_API_BASE_URL` antes de cada commit, y también `node scripts/build-web-function.cjs`.

## Decisiones que el diseño dejó abiertas

- **Horario escrito a mano** en la hoja («13 a 17»): se reconoce por su primera hora; si no se entiende cuenta como flexible, así nunca desaparece del total.
- **Hoy, un horario que ya empezó** deja de aportar lugares al total del día: si no, los flexibles venderían lugares que ya pasaron.
- **Reintentos:** cada guardado o pago lleva un identificador creado en el teléfono. Su número de pedido (o su renglón de pago) se aparta en la base antes de escribir en la hoja.
- **Acceso:** la respuesta es la misma con cualquier correo y tarda lo mismo; los códigos del taller y los de clientes no sirven unos por otros.
- **Aviso de horario lleno** al anotar también un pedido sin anticipo, aunque no aparte lugar: el propietario lo está prometiendo.
- **`Tallos`** de un pedido: el total de los ramos escritos a mano, con el formato del diseño (`24 rosa roja; 5 follaje`).
- **`Zona`** dice `Recoge en tienda` cuando no hay envío.

## Review Focus

1. Dos personas por el último lugar, una en la página y otra en el taller → solo una lo toma sin aviso (tarea 4).
2. Se va la señal al guardar y se reintenta, incluso corrigiendo algo antes → un solo pedido y un solo abono (tarea 4).
3. El propietario edita la hoja a mano: estado inventado, `Abonado` cambiado, fecha `14/02/2027` → el pedido sigue a la vista y el saldo usa lo que dice la celda (tareas 2 y 4).
4. Se baja el total por debajo de lo abonado, o se abona de más → se rechaza con una explicación (tarea 4).
5. El navegador del teléfono cierra la pestaña al ir a WhatsApp → lo escrito sigue ahí al volver (tarea 7).

---

### Task 1: Cupo por horario en el servidor

**Files:** Create `server/src/locks.mjs`. Modify `server/src/deliveries.mjs`, `server/src/orders.mjs`, `server/src/order-view.mjs`, `server/src/defaults.mjs` (`ENTREGAS_ROWS`), `server/src/catalog.mjs`. Test `server/tests/slots.test.mjs`, `server/tests/deliveries.test.mjs`.

**Interfaces — Produces:**
- `createLocks() → withLock(id, task)`; `createOrders({…, withLock})`.
- `parseDeliveries(rows).rule(day) → {max, cutoff, slots:{'09-13','13-17','17-20'}}` (número o `null`).
- `slotOf(text) → '09-13'|'13-17'|'17-20'|'flexible'`; `bouquets(products) → number`; `holds(status) → boolean`.
- `deliveries.refusal({date, time, bouquets=1, paying=false}) → null | {field, message, delivery:{reason, next}}`; motivo nuevo `horario_lleno` con `field:'time'`.
- `deliveries.room({date, time, bouquets, except}) → null | {reason, used, limit}` para el taller: solo `cerrado`, `lleno`, `horario_lleno`.
- `deliveries.usage(day, orders) → {orders, max, total, limit, flexible, slots:[{time, used, limit}]}`.
- `deliveries.overview()` agrega `times: {día: [horarios sin lugar]}`.
- `catalog.get()` agrega `deliveriesError` (texto o `''`).

- [ ] Pruebas que fallan: un pedido de 3 ocupa 3; fecha > día > General por celda; `0` cierra el horario y tres ceros cierran el día; flexible no ocupa horario pero sí el total, y con un horario sin límite no tiene tope; un carrito mayor que lo que queda recibe `horario_lleno` en `time`, sin números en la respuesta; si no cabe en ningún horario, `lleno` con el siguiente día donde sí cabe; dos pagos simultáneos por el último ramo → un solo cobro; `sin anticipo` no cuenta y `apartado` sí; sin las columnas nuevas todo sigue igual; cupo mal escrito conserva las reglas anteriores y llena `deliveriesError`; hoy, un horario empezado no presta lugares a flexible; pagar después de que empezó el horario sigue funcionando.
- [ ] Implementar, verde, commit.

### Task 2: Columnas nuevas de `Pedidos` y preparación de la hoja

**Files:** Create `server/src/payments.mjs`. Modify `server/src/orders-store.mjs`, `server/src/sheets.mjs`, `server/src/sheet-setup.mjs`, `scripts/setup-sheet.mjs`, `server/src/defaults.mjs`, `server/src/orders.mjs` (Origen `Página`), `server/src/order-view.mjs` (`apartado`, `sin_anticipo`), `server/dev/fixture-sheets.mjs`. Test `server/tests/payments.test.mjs`, `server/tests/orders-store.test.mjs`, `server/tests/setup-sheet.test.mjs`, `server/tests/order-view.test.mjs`.

**Interfaces — Produces:**
- `PEDIDOS_EXTRA=['Origen','Abonado MXN','Abonos','Tallos']`, `PICKUP='Recoge en tienda'`.
- Pedido leído: además `origin`, `paidCents`, `payments` (texto de la celda), `stems`.
- `store.table() → {orders, missing}`; `store.update(id, changes)` escribe solo lo que cambió, en una sola llamada (`sheets.writeRanges(tab, [{cell, values}])`).
- `payments.mjs`: `METHODS`, `entry({at, cents, method, by}) → texto`, `addEntry(cell, text)`, `parsePayments(cell)`, `moneyStatus(totalCents, paidCents)`, `isPage(order)`, `balanceOf(order)`.
- `planSetup({…, existing:{entregas:{headers,width}, pedidos:{headers,width}}})` con la acción `addColumns`.

- [ ] Pruebas que fallan: las columnas se encuentran aunque el propietario tenga una suya en medio; sin ellas `missing` las nombra y `create` escribe 21 celdas; `update` no toca celdas que no cambiaron; un abono escrito a mano se conserva; `setup` agrega solo lo que falta, a la derecha de cualquier celda con contenido, y repetirlo no cambia nada.
- [ ] Implementar, verde, commit.

### Task 3: Acceso al taller

**Files:** Create `server/src/workshop-access.mjs`. Modify `server/src/documents.mjs` (tipos `taller` y `guardados`), `server/src/customer-mail.mjs` (`codeMail(code, {place})`), `server/src/env.mjs`, `.env.example`, `scripts/cloud-run-accounts.mjs` (`tallerVars`), `scripts/cloud-run.mjs`. Test `server/tests/workshop-access.test.mjs`, `server/tests/env.test.mjs`, `server/tests/cloud-run-accounts.test.mjs`.

**Interfaces — Produces:** `createWorkshopAccess({docs, mailer, owner, appSecret, now, log, settleMs}) → {requestCode({email}), enter({request, code}), authenticate(session) → {role:'propietario', name:'Propietario'}, leave({session, everywhere})}`; `env.taller → null | {projectId, owner}`.

- [ ] Pruebas que fallan: con otro correo la respuesta tiene la misma forma y no se envía nada; código bueno → sesión de 30 días; 5 intentos; un código de cliente no abre el taller ni al revés; al cambiar `NOTIFY_EMAIL` las sesiones viejas dejan de servir; en la base no queda la sesión; `TALLER_ENABLED` a medias no arranca; `cloud-run` lo conserva.
- [ ] Implementar, verde, commit.

### Task 4: Operaciones del taller y rutas

**Files:** Create `server/src/workshop.mjs`, `server/src/workshop-input.mjs`, `server/src/routes/taller.mjs`. Modify `server/src/main.mjs`, `server/dev/demo.mjs`, `server/dev/fixture-sheets.mjs` (`demoOrders`). Test `server/tests/workshop.test.mjs`, `server/tests/taller-routes.test.mjs`.

**Interfaces — Produces:** rutas `POST /api/taller/{codigo,entrar,salir,dia,total,guardar,corregir,abono,estado}`.
- `dia {session, date?}` → `{date, label, today, slots:[{time,label,used,limit,toMake,toDeliver,orders}], usage, pendingCents, cancelled, products, zones, trouble}`.
- `guardar {session, request, item, payment?, force?}`, `corregir {session, order, changes, force?}`, `abono {session, request, order, cents, method, force?}`, `estado {session, order, status, force?}` → `{order}`. `409 full` lleva `{full:{reason, used, limit}}`; con `force:true` se acepta.
- `item`: `{items:[{name,quantity}], totalCents, date, time, name, pickup, zone?, shippingCents?, phone?, recipient?, address?, dedication?, notes?, stems?, origin?}`.

- [ ] Pruebas que fallan: las de «Review Focus» 1 a 4; estados y saldos del diseño; en un pedido de la página solo fecha, horario y estado; un pago en verificación no se toca; registrar el primer abono en un horario lleno pide confirmación; mover de horario libera el anterior; `Faltan datos`; total sugerido con temporada, envío y zona a mano; apagado, las rutas no existen y las demás son idénticas; sin sesión, 401.
- [ ] Implementar, verde, commit.

### Task 5: La página respeta el cupo

**Files:** Modify `assets/core.js`, `assets/checkout.js`. Test `tests/core.test.cjs`, `tests/checkout-form.test.cjs`.

- [ ] Pruebas que fallan: un horario en `times` sale deshabilitado y con «sin lugar»; `horario_lleno` se explica en el campo del horario, también al pagar, y dice que no hubo cobro; un servidor sin `times` funciona como antes.
- [ ] Implementar, verde, commit.

### Task 6: `taller.html`: entrar y ver el día

**Files:** Create `scripts/taller-page.cjs`, `assets/taller.js`, `assets/taller.css`. Modify `scripts/build.cjs`. Test `tests/taller.test.cjs`.

- [ ] Pruebas que fallan: fuera del menú, del mapa del sitio y de buscadores; sin analítica ni código de terceros y con política de contenido; sin sesión solo se ve el acceso; el día muestra «18 de 25», por armar, por entregar y saldos; con 404 dice que el taller está apagado; sesión vencida limpia la pantalla.
- [ ] Implementar, verde, commit.

### Task 7: Anotar, cobrar y corregir en el teléfono

**Files:** Modify `assets/taller.js`, `assets/taller.css`, `scripts/taller-page.cjs`. Test `tests/taller.test.cjs`.

- [ ] Pruebas que fallan: se envía lo obligatorio; sin señal conserva lo escrito y el reintento lleva el mismo identificador; horario lleno pregunta y solo entonces manda `force`; el total sugerido no pisa uno escrito a mano; `corregir` manda solo lo que cambió; el borrador vuelve al abrir de nuevo; cancelar pide confirmación.
- [ ] Implementar, verde, commit.

### Task 8: Revisión de seguridad, demostración y guía

- [ ] Revisar acceso, datos que salen, entradas, límites y fallas; corregir lo encontrado con prueba.
- [ ] Demostración a 375 px: horario lleno en la compra completa; anotar con anticipo, abonar, mover, cancelar; sin señal; servidor apagado.
- [ ] `docs/TIENDA.md`, `docs/CAMBIOS.md`, `docs/PRIVACIDAD.md` si cambia qué se guarda; baterías completas; commit. Pedir permiso para publicar y detenerse.
