# Ramos y flor, armar, repartir y accesos — plan de la entrega 3

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quien arma y quien reparte abren `taller.html` con un enlace propio y ven solo su lista; el propietario ve además los ramos y la flor que faltan y reparte o quita accesos.

**Architecture:** Un acceso es una llave en Firestore (`accesos`) con nombre, función y último día. `authenticate` dice quién es, cada ruta dice a qué funciones sirve y `workshop-lists.mjs` arma cada respuesta con una lista cerrada de campos. Las recetas salen de una columna `Tallos` de `Catalogo` y viajan aparte de los arreglos, para que no lleguen a la página. En el navegador, `taller-listas.js` dibuja las pantallas nuevas con las herramientas de `taller.js`.

**Tech Stack:** Node ESM sin dependencias nuevas, `node:test`, sitio estático generado con `scripts/build.cjs`.

**Spec:** `docs/superpowers/specs/2026-12-31-pedidos-san-valentin-design.md` (entrega 3).

## Global Constraints

- Nada se publica ni se escribe en la hoja real sin un permiso nuevo del propietario.
- Lo que ve cada quien es la tabla «Lo que ve cada quien» del diseño. El servidor recorta; ocultar en pantalla no basta.
- Un ayudante solo ve entregas desde hoy hasta el último día de su acceso. Quitarlo surte efecto en la siguiente solicitud.
- Un ramo sin receta, o con una que no se entiende, aparece en «Sin receta». Una receta mal escrita nunca detiene el catálogo.
- `sin anticipo`, `verificando` y `cancelado` no entran a armar, flor ni repartir. Lo que se recoge en tienda no entra a repartir.
- Importes en centavos; el navegador no calcula dinero. Textos en español llano. Todo sigue detrás de `TALLER_ENABLED`; no hay variable nueva.
- El build se corre sin `SITE_API_BASE_URL` antes de cada commit, y también `node scripts/build-web-function.cjs`.

## Decisiones que el diseño dejó abiertas

- **Enlace:** `taller.html#armar=a.<43 letras>` o `#repartir=…`. La llave se muestra una sola vez; si se pierde, se crea otra. Sirve en más de un teléfono mientras no se quite. El prefijo `a.` evita buscarla entre las sesiones del propietario.
- **El enlace no pisa al propietario:** si en ese aparato ya hay una sesión, pregunta antes de cambiarla.
- **Cada botón manda lo que la pantalla mostraba (`from`).** Si el pedido ya va en otra etapa, el servidor no lo toca y responde la actual. Si ya está donde se pide, responde bien sin repetir.
- **Repartir algo no marcado como listo** se permite con una confirmación: quien arma pudo olvidar el botón.
- **Deshacer** regresa un paso: entregado → en camino → listo → por armar. Cada función deshace solo lo suyo.
- **Cobro al entregar:** completo o nada. El navegador manda el saldo que mostró; si cambió, el servidor lo dice y no anota. Como el cobro deja el saldo en cero, reintentar no cobra dos veces.
- **Notas:** los ayudantes no reciben las que escribe el sistema (`[sistema] …`), que hablan de pagos.
- **Estado:** los ayudantes reciben la etapa, nunca el texto de la celda `Estado`, que el propietario escribe a mano.
- **Flor:** se suman singular y plural. Los `Tallos` de un pedido solo cuentan si lleva un ramo sin receta.
- **Las pantallas abiertas se actualizan solas** cada 45 segundos mientras se ven.

## Review Focus

1. Quien arma pide la lista de repartir o el día del propietario con su propia llave → 403, sin datos (tarea 1).
2. Dos teléfonos marcan el mismo pedido, o uno con la pantalla vieja → no se deshace una entrega por accidente (tarea 3).
3. Se pierde la respuesta al entregar y cobrar → un solo cobro (tarea 3).
4. El propietario cambió el nombre de un arreglo o escribió mal la receta → «Sin receta», con cantidad, y la tienda sigue vendiendo (tarea 2).
5. Un ayudante abre su enlace vencido, o lo abre el propietario en su propio teléfono → explica qué pasa y no borra la sesión del propietario (tarea 5).

---

### Task 1: Accesos y permisos por ruta

**Files:** Modify `server/src/documents.mjs` (tipo `accesos`), `server/src/workshop-access.mjs`, `server/src/routes/taller.mjs`. Test `server/tests/workshop-access.test.mjs`, `server/tests/taller-routes.test.mjs`.

**Interfaces — Produces:**
- `authenticate(session) → {role:'propietario'|'armar'|'repartir', name, until}`; `until` es `null` para el propietario.
- `helpers(who) → {helpers:[{id,name,role,until}]}`; `invite(who,{name,role,until}) → {helper,key}`; `revoke(who,{id}) → {ok:true}`.
- Rutas `accesos {session}`, `acceso {session,name,role,until}`, `quitar {session,id}`. Función sin permiso: `403`, código `role`.

- [ ] Pruebas que fallan: el acceso vence al terminar su último día en Ciudad de México; quitarlo corta la siguiente solicitud; en la base solo queda la huella; cada función recibe 403 en todas las rutas que no son suyas; «salir en todos mis aparatos» no quita a los ayudantes y «salir» de un ayudante no invalida su enlace; nombre, función y fecha inválidos; tope de 20 accesos.
- [ ] Implementar, verde, commit.

### Task 2: Recetas y flor por comprar

**Files:** Create `server/src/recipes.mjs`. Modify `server/src/catalog.mjs`, `server/src/defaults.mjs` (`STARTING_RECIPES`), `server/src/sheet-setup.mjs`, `scripts/setup-sheet.mjs`, `server/dev/fixture-sheets.mjs`. Test `server/tests/recipes.test.mjs`, `server/tests/catalog.test.mjs`, `server/tests/setup-sheet.test.mjs`.

**Interfaces — Produces:**
- `parseRecipe(text) → [{count,flower}] | null`; `recipesFrom(table) → Map(zoneKey(nombre) → {name, stems:[…]|null})`.
- `flowerList(orders, recipes) → {bouquets:[{name,quantity}], stems:[{flower,count}], unknown:[{name,quantity,wrong}]}`.
- `catalog.get()` agrega `recipes`. `planSetup` agrega la acción `addRecipes` con las siete recetas del diseño.

- [ ] Pruebas que fallan: «24 Rosa roja» y «3 rosas rojas» suman; receta ilegible o ausente va a `unknown`; los tallos de un ramo escrito a mano se cuentan una vez; `GET /api/catalogo` no contiene recetas; una columna `Tallos` rara no detiene el catálogo; la preparación solo escribe en una columna vacía y repetirla no cambia nada.
- [ ] Implementar, verde, commit.

### Task 3: Listas de armar, repartir y flor en el servidor

**Files:** Create `server/src/workshop-lists.mjs`. Modify `server/src/workshop.mjs`, `server/src/routes/taller.mjs`, `server/dev/fixture-sheets.mjs`. Test `server/tests/workshop-lists.test.mjs`.

**Interfaces — Produces:**
- `armar {session,date?}` y `repartir {session,date?}` → `{date,label,today,first,last,loose,slots}`. En armar, cada horario: `{time,label,toMake,bouquets:[{name,quantity}],orders:[makerView]}`. En repartir: `{time,label,toDeliver,zones:[{zone,orders:[carrierView]}]}`.
- `makerView`: `order, stage, items:[{quantity,name,image}], stems, dedication, notes`. `carrierView`: `order, stage, items, notes, name, phone, recipient, zone, address, balanceCents, missing`.
- `flor {session,from,to}` → `{from,to,today,first,last,loose,checking,total,…flowerList}`; hasta 31 días.
- `avance {session,order,from,to,payment?}` → `{order,stage,balanceCents?,repeated?}`. `409 moved {stage}`; `409 balance {balanceCents}` si falta decir si se cobró. `payment`: `{cents,method}` o `null`.

- [ ] Pruebas que fallan: las claves exactas de cada vista; ningún monto, teléfono ni dirección en armar, ni dedicatoria en repartir, buscando los valores en la respuesta completa; zonas en el orden de `Envio` y luego código postal; los cinco puntos de «Review Focus» que tocan aquí; fechas fuera del acceso; deshacer no borra el cobro; el abono lleva el nombre de quien cobró.
- [ ] Implementar, verde, commit.

### Task 4: Pantallas de armar, repartir y flor

**Files:** Create `assets/taller-listas.js`. Modify `assets/taller.js`, `assets/taller.css`, `scripts/taller-page.cjs`, `scripts/build.cjs`. Test `tests/taller-listas.test.cjs`, `tests/taller.test.cjs`.

- [ ] Pruebas que fallan: pestañas según la función; listo, deshacer y pedido que ya cambió; cobro al entregar con las tres formas de pago o «no me pagó»; enlace a mapas y a llamar; flor de varios días y «Sin receta»; sin señal conserva la pantalla; la actualización automática no mueve nada si no hay cambios.
- [ ] Implementar, verde, commit.

### Task 5: Accesos en la página y entrada con enlace

**Files:** Modify `assets/taller.js`, `assets/taller-listas.js`, `scripts/taller-page.cjs`. Test `tests/taller-listas.test.cjs`.

- [ ] Pruebas que fallan: el enlace entra, se borra de la barra y abre la lista que toca; vencido explica a quién pedir otro; sobre una sesión del propietario pregunta; crear muestra el enlace una vez, se copia o comparte; quitar pide confirmación.
- [ ] Implementar, verde, commit.

### Task 6: Revisión de seguridad, demostración y guías

- [ ] Ampliar `taller-entradas.test.mjs` a las rutas y funciones nuevas; revisar accesos, datos que salen y límites; corregir con prueba.
- [ ] Demostración a 375 px con las tres funciones a la vez, sin señal y con acceso quitado.
- [ ] `docs/TIENDA.md`, `docs/CAMBIOS.md`, aviso de privacidad; baterías completas; commit. Pedir permiso para publicar y detenerse.
