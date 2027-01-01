# Precios de temporada por fecha de entrega: plan

> **Para quien lo ejecute:** se construye en esta sesión con superpowers:executing-plans, prueba antes que código. Cada casilla es un paso.

**Objetivo:** que el precio de los arreglos dependa del día de entrega y que nadie compre una fecha de temporada al precio normal.

**Arquitectura:** la pestaña `Temporadas` se lee junto con el catálogo y viaja en `catalog.get()`. `quote()` aplica el multiplicador de la fecha; `deliveries` cierra las fechas sin multiplicador con el motivo `temporada`. Las páginas solo envían la fecha y muestran lo que responde el servidor.

**Diseño:** `docs/superpowers/specs/2026-12-31-precios-temporada-design.md`

## Reglas para todas las tareas

- Importes en centavos enteros; el navegador nunca calcula un precio.
- Precio de temporada redondeado al peso; el envío no cambia.
- Multiplicador de 1 a 5, con punto o coma. Vacío: la fecha no se vende en línea.
- Textos en español llano. Sin datos personales ni ventas reales en el repositorio.
- No se publica nada ni se escribe en la hoja real.

## Casos que el diseño sugiere y es fácil pasar por alto

1. Página vieja abierta: no envía fecha al carrito y debe poder terminar la compra con el precio correcto. (Tarea 2)
2. Pedido creado y luego se vacía el multiplicador: se paga lo que ya se vio. (Tarea 2)
3. Precio con medio peso al multiplicar (`599 × 1.5 = 898.5`): sube a 899, igual que `REDONDEAR`. (Tarea 1)
4. Fecha guardada en la pestaña que ya pasó: se descarta y se vuelve a pedir. (Tarea 3)
5. El cliente cambia la fecha dos veces seguidas: gana la última, aunque la primera respuesta llegue después. (Tarea 3)
6. La pestaña se renombra con el servidor en marcha: sigue la última tabla buena y avisa. (Tarea 1)

## Tarea 1: la tabla y el aviso

**Archivos:** crear `server/src/days.mjs`, `server/src/seasons.mjs`, `server/src/alerts.mjs`, `server/tests/seasons.test.mjs`; cambiar `server/src/{catalog,deliveries,defaults,env,documents,main}.mjs`, `server/dev/fixture-sheets.mjs`, `.env.example`.

**Entrega:**
- `days.mjs`: `parseDay(value)`, `addDays(day,count)`; `deliveries.mjs` reexporta `parseDay`.
- `parseSeasons(rows)` → `{entries:[{name,from,to,multiplier|null}],problems:[{text,to}]}`; lanza error con la fila si una fecha no se entiende.
- `seasonOn(seasons,day)` → entrada o `null`; gana la de menos días; en empate la más alta, y una sin multiplicador gana a todas.
- `upcomingSeasons(seasons,today,last)` → entradas que aplican al menos un día del periodo.
- `seasonCents(cents,multiplier)` → centavos, redondeados al peso si el multiplicador no es 1.
- `catalog.get()` agrega `seasons` (`null` si no se sabe) y llama a `warn(lines)`.
- `createDailyAlert({mailer,docs,now,log})` → `alert(key,subject,text)`, un correo por día y clave.

- [x] Pruebas de tabla, empates, redondeo, copia anterior, pestaña ausente y aviso único; verlas fallar
- [x] Código; pruebas del servidor en verde; commit

## Tarea 2: el precio en el servidor

**Archivos:** `server/src/pricing.mjs`, `server/src/deliveries.mjs`, `server/src/orders.mjs`, `server/src/routes/{carrito,catalogo}.mjs` y sus pruebas.

**Entrega:**
- `parseCart` acepta `date` opcional (`AAAA-MM-DD`).
- `quote({items,zone,date},{…,seasons,today})` agrega `date` y `season:{name,from,to,priced}|null`. Fecha sin multiplicador: importes `null` y `payable:false`. `seasons:null`: `payable:false`.
- `GET /api/catalogo` agrega `seasons:[{name,from,to,priced}]` y en cada arreglo `season` (nombre de la de hoy) y `seasonal:[{name,from,to,price}]`; el precio es el de entregar hoy.
- `deliveries`: motivo `temporada`, también en `closed`; no aplica al pagar un pedido ya creado.
- `POST /api/pedidos`: revisa la fecha antes que el total y devuelve `season`.

- [x] Pruebas de bordes (7, 8, 16 y 17 de febrero), total normal rechazado, fecha sin precio, pedido anterior al cambio, catálogo en temporada; verlas fallar
- [x] Código; pruebas en verde; commit

## Tarea 3: carrito y pedido

**Archivos:** `assets/{core,cart,cart-page,checkout}.js`, `scripts/build.cjs`, `assets/styles.css`, `tests/cart-page.test.cjs` (nuevo), `tests/{core,cart,checkout-form}.test.cjs`.

**Entrega:**
- `core.seasonRange(from,to)`, `core.seasonText(season)`, `core.dayLabel(day)`, `core.deliveryView(data)`, `deliveryText('temporada',next)`.
- Carrito: campo `cart-date` antes de la zona, guardado en `sessionStorage` como `aurea-cart-date`; sin fecha no aparece «Continuar».
- Pedido: la fecha llega elegida; al cambiarla se vuelve a cotizar y se avisa si el total cambió.

- [x] Pruebas de página; verlas fallar
- [x] Código; `node scripts/build.cjs`; pruebas del sitio en verde; commit

## Tarea 4: avisos en catálogo, ficha y condiciones

**Archivos:** `assets/{live-catalog,catalog-view,core}.js`, `scripts/build.cjs`, pruebas.

- [x] Ficha: «Entregas del 8 al 16 de febrero (San Valentín): $1,138 MXN». Catálogo: aviso por temporada. Condiciones: precio por fecha y pago de la diferencia al cambiar una entrega
- [x] Pruebas en verde; commit

## Tarea 5: la pestaña

**Archivos:** `server/src/{sheet-setup,defaults}.mjs`, `scripts/setup-sheet.mjs`, `docs/TIENDA.md`, pruebas.

- [x] `Temporadas` con cuatro filas sin multiplicador, fechas como texto y multiplicador validado de 1 a 5
- [x] Guía: cómo llenarla y por qué no usar `FechasEspeciales`; commit

## Tarea 6: comprobación completa

- [x] Las dos baterías de pruebas y `check-release`
- [x] Demostración a 375 px: fecha normal, con temporada y sin precio, hasta el pago
- [x] Página publicada hoy contra el servidor nuevo
- [x] Revisión del cambio completo y dejar la demostración corriendo
