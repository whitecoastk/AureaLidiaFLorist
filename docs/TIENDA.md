# Tienda en línea: cómo funciona, qué configurar y cómo publicarla

Estado al 28 de noviembre de 2026: **servidor publicado en Cloud Run con la llave de producción de Clip** (`https://aurea-lidia-tienda-yzcvrnb7la-uc.a.run.app`, lee la hoja real y tiene el pago activo). Esa dirección está en `api.baseUrl` de `site.config.json`, así que la página publicada usa el carrito y el pago en línea. El 17 de noviembre se aprobó un cobro de prueba de Clip. El diseño está en `docs/superpowers/specs/2026-11-15-tienda-sheets-clip-design.md`.

## Qué hay

| Pieza | Dónde vive | Qué hace |
| --- | --- | --- |
| Sitio | GitHub Pages, generado con `node scripts/build.cjs` | Catálogo, carrito (`carrito.html`), pedido y pago (`pedido.html`), estado del pedido (`mi-pedido.html`), cotización con foto (`cotizar.html`) y el taller, solo para el negocio (`taller.html`) |
| Servidor | `server/`, pensado para Google Cloud Run | Lee la hoja, calcula totales, cobra con Clip, guarda pedidos y cotizaciones, avisa por correo a ti y al cliente |
| Hoja de Google | Tu archivo de siempre | `Catalogo`, `Envio`, `Entregas` y `Temporadas` las editas tú; `Pedidos` y `Cotizaciones` las escribe el servidor |

Mientras `api.baseUrl` esté vacío en `site.config.json`, el sitio se comporta como antes: catálogo de respaldo y WhatsApp.

## Verlo en tu computadora, sin credenciales

En dos terminales (PowerShell bloquea `npm` en este equipo; usa `node` directo):

```
node server/dev/demo.mjs
node scripts/preview-store.cjs
```

Abre http://127.0.0.1:4173. Los datos son de ejemplo y el pago es simulado: en el paso de pago eliges el resultado (aprobada, rechazada, verificación del banco, sin respuesta). Los correos no se envían: se ven en http://127.0.0.1:8787/dev/correos. Con `--cuentas` al final de las dos órdenes también se ven las cuentas de clientes. Al terminar, cierra ambas con Ctrl+C. La vista usa su propia copia (`artifacts/vista-4173`), así que no cambia los archivos del proyecto; si editas el sitio, ciérrala y ábrela de nuevo para ver el cambio.

## Variables de entorno

Todas se explican en `.env.example`. En tu computadora van en `.env` (nunca se sube); en Cloud Run, las que son secretos van en Secret Manager.

| Variable | Obligatoria | Secreto | Para qué |
| --- | --- | --- | --- |
| `GOOGLE_SERVICE_ACCOUNT_JSON` o `GOOGLE_SERVICE_ACCOUNT_PATH` | Sí | Sí | Leer y escribir la hoja |
| `SHEET_ID` | Sí | No | Identificador de la hoja |
| `ALLOWED_ORIGINS` | Sí en producción | No | `https://aurealidiaflorist.com`. La primera dirección de la lista es la que lleva el enlace del pedido en el correo al cliente |
| `IVA_RATE` | No (0) | No | IVA que se suma al precio de la hoja. En 0, el precio de la hoja ya lo incluye |
| `SHEET_TAB_CATALOGO`, `SHEET_TAB_ENVIO`, `SHEET_TAB_PEDIDOS`, `SHEET_TAB_ENTREGAS`, `SHEET_TAB_TEMPORADAS`, `SHEET_TAB_COTIZACIONES` | No | No | Nombres de pestañas si los cambias |
| `CLIP_API_KEY` | Para cobrar | Trátala como secreto | Llave de Clip (también la usa el formulario de tarjeta) |
| `CLIP_API_SECRET` | Recomendada | Sí | Clave secreta de Clip, para consultar pagos |
| `APP_SECRET` | Para cobrar | Sí | Firma de llaves de pedido y avisos (32+ caracteres) |
| `PUBLIC_API_URL` | Recomendada | No | Dirección del servidor; Clip envía ahí los avisos |
| `TASKS_SECRET` | No | Sí | Para una tarea programada opcional de limpieza |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `DRIVE_FOLDER_ID` | Para cotizaciones | Sí (las tres primeras) | Guardar fotos en tu Drive |
| `QUOTES_DAILY_LIMIT` | No (40) | No | Tope de cotizaciones por día |
| `SMTP_USER`, `SMTP_PASS`, `NOTIFY_EMAIL` | Para avisos | `SMTP_PASS` | Correo de aviso por Gmail |
| `ACCOUNTS_ENABLED`, `GOOGLE_SIGNIN_CLIENT_ID` | No (apagadas) | No | Cuentas de clientes; ver `docs/CUENTAS-CLIENTES.md` |
| `TALLER_ENABLED` | No (apagado) | No | `si` enciende el taller. Solo entra el correo de `NOTIFY_EMAIL`, que debe ser una sola dirección |

Qué se activa con qué: el **pago** con `CLIP_API_KEY` + `APP_SECRET`; las **cotizaciones** con `DRIVE_FOLDER_ID`; los **correos** con las tres de SMTP. Sin ellas, cada función responde que no está disponible y el sitio ofrece WhatsApp.

## Días de entrega: tope de pedidos, días cerrados y hora límite

Se controlan en la pestaña `Entregas` de la hoja. Los cambios se aplican en un minuto, aproximadamente.

| Fecha | Máximo de pedidos | Hora límite | Nota | Ramos 9–13 | Ramos 13–17 | Ramos 17–20 |
| --- | --- | --- | --- | --- | --- | --- |
| General | 15 | 13:00 | Vale para todos los días | | | |
| Domingo | 0 | | Los domingos no hay entregas | | | |
| 14/02/2027 | | 10:00 | San Valentín, aunque caiga en domingo | 25 | 20 | 10 |

Los números son un ejemplo.

- **Qué fila manda:** una fecha le gana al día de la semana, y el día de la semana le gana a General. Una celda vacía toma el valor de la fila más general.
- **Ramos por horario:** cuántos ramos puedes entregar en cada horario. Cuenta ramos, no pedidos: uno de tres ramos ocupa tres. Floreros, orquídeas y centros de mesa cuentan como un ramo. `0` cierra ese horario; vacío significa sin límite. La página marca «sin lugar» el horario donde ya no cabe el pedido y nunca dice cuántos quedan.
- **Horario flexible:** no ocupa un horario, pero sí el total del día, que es la suma de los tres. Si un horario no tiene límite, el día tampoco: llena los tres.
- **Máximo de pedidos:** cuenta pedidos, sin importar cuántos ramos lleve cada uno. `0` cierra el día; vacío significa sin límite. Con ramos por horario casi nunca hace falta.
- **Los pedidos de WhatsApp y mostrador cuentan si los anotas en el taller.** Los que no anotes no se descuentan.
- **Hora límite:** solo afecta los pedidos para el mismo día. Escríbela en formato de 24 horas. Quien hizo su pedido antes de esa hora todavía puede terminar de pagarlo, hasta una hora después.
- **Horarios de hoy:** la página ya no ofrece un horario que ya empezó, y después de las 17:00 no vende para hoy. Esto funciona aunque la pestaña esté vacía.
- **Quién ocupa un lugar:** los pedidos pagados, en verificación o con anticipo. Uno sin pagar ni abonar no aparta nada; si el día se llena antes de que pague, se le pide otra fecha y no se le cobra.
- **Liberar un lugar:** escribe `cancelado` o `reembolsado` en la columna Estado de `Pedidos`. Eso no devuelve el dinero; el reembolso se hace en Clip.
- **Si escribes algo que no se entiende** (por ejemplo «14 feb»), el servidor sigue con las reglas anteriores. Si se reinicia antes de que lo corrijas, el carrito manda a WhatsApp en lugar de cobrar.

La pestaña y sus columnas las crea `node scripts/setup-sheet.mjs --apply "<ruta del .env>"`. Sin `--apply` solo muestra lo que haría. Agrega lo que falte al final, sin tocar lo escrito. Mientras no existan, o si están vacías, no hay topes.

## Taller: ver el día y anotar pedidos con anticipo

`https://aurealidiaflorist.com/taller.html`, pensado para el celular. No está enlazada desde el sitio ni aparece en buscadores; guárdala en la pantalla de inicio.

- **Entrar:** escribe el correo del negocio (`NOTIFY_EMAIL`) y te llega un código de 6 números que vence en 10 minutos. Con cualquier otro correo la página responde lo mismo, pero no envía nada. Si pierdes el celular, entra desde otro aparato y elige «Salir en todos mis aparatos».
- **El día:** ramos apartados por horario contra su cupo, cuántos faltan por armar y entregar, saldos pendientes y los pedidos. Incluye los pagados en la página.
- **Anotar pedido:** ramos, fecha, horario, nombre y total bastan; dirección y teléfono pueden esperar y el taller avisa que faltan. El total sugerido usa los precios de la hoja y de la temporada, y puedes cambiarlo. «Otro» sirve para un ramo que no está en el catálogo.
- **Anticipo:** con cualquier abono, el pedido queda `apartado` y ocupa su lugar. Sin anticipo queda `sin anticipo` y no aparta. Al completar el total pasa a `pagado`.
- **Si ya no cabe:** avisa cuántos hay y pregunta si lo guardas de todos modos. La página, en cambio, nunca vende de más.
- **Otro pago:** en el pedido, «Registrar un pago». Si se va la señal, vuelve a intentar: no se registra dos veces. El taller solo anota el dinero; no cobra ni manda nada a la caja.
- **Pedidos pagados en la página:** solo se cambian la fecha, el horario y el estado. El monto lo fija Clip.
- **Cancelar** libera el lugar. No devuelve dinero.

### Quien arma y quien reparte

En **Accesos** creas un enlace para cada persona: su nombre, si va a armar o a repartir y el último día que puede entrar. Mándaselo solo a ella; se muestra una vez, y si se pierde creas otro. **Quitar** lo apaga enseguida.

| | Quien arma | Quien reparte | Tú |
|---|---|---|---|
| Ramos, foto, horario y notas | Sí | Sí | Sí |
| Dedicatoria y flor por comprar | Sí | No | Sí |
| Quién recibe, dirección, nombre y teléfono del cliente | No | Sí | Sí |
| Saldo por cobrar de cada entrega | No | Sí | Sí |
| Totales, anticipos y sumas | No | No | Sí |

El ensayo con celulares, paso a paso, está en [ENSAYO.md](ENSAYO.md).

Solo ven entregas desde hoy hasta su último día. **Las notas del pedido las ven los dos:** no escribas ahí nada que no deban leer.

- **Armar:** los ramos del día por horario. «Listo» los pasa abajo y los descuenta de la flor. Escribe el número de pedido en la tarjeta de cada ramo: así quien reparte sabe cuál llevar.
- **Repartir:** por horario, zona (en el orden de la pestaña `Envio`) y código postal, con mapa y llamada. «Entregado» pregunta si se cobró el saldo y cómo; el cobro queda en `Abonos` con el nombre de quien lo recibió. «No me pagó» lo deja entregado y debiendo. Lo que recogen en la tienda no aparece: lo marcas tú en Día.
- **Deshacer** regresa un paso y no borra un cobro. Un cobro equivocado se corrige en la hoja, en `Abonado MXN` y `Abonos`.
- **Flor:** los tallos que faltan para los ramos que todavía no están listos, de uno o varios días. Salen de la columna `Tallos` de `Catalogo`: `24 rosa roja; 5 follaje`. Lo que no tiene receta, o no se entiende, aparece en «Sin receta» con su cantidad.
- **Si se va la señal,** la lista se queda en pantalla y dice de qué hora es. Un botón que no respondió se puede volver a tocar: no repite ni cobra dos veces. Recargar la página sin señal sí la deja en blanco.
- Si dos personas cambian el mismo pedido, la segunda ve cómo quedó. Las pantallas abiertas se actualizan solas cada 45 segundos.

Todo queda en la pestaña `Pedidos`, con cuatro columnas más: `Origen`, `Abonado MXN`, `Abonos` y `Tallos`. El saldo no se guarda: es Total menos Abonado. Puedes corregir ahí a mano; no renombres los encabezados.

**Encenderlo**, en este orden: columnas de la hoja (`setup-sheet.mjs --apply`), `TALLER_ENABLED=si` en el `.env`, `cloud-run.mjs publicar` y el sitio. Para apagarlo, `TALLER_ENABLED=no` y publicar el servidor: los pedidos anotados siguen en la hoja y siguen contando.

## Precios de temporada

El precio de los arreglos puede depender **del día de entrega**, no del día en que se compra. Se controla en la pestaña `Temporadas`. Los cambios se aplican en un minuto, aproximadamente.

| Temporada | Desde | Hasta | Multiplicador |
| --- | --- | --- | --- |
| San Valentín | 08/02/2027 | 16/02/2027 | 1.9 |
| Primavera | 21/03/2027 | 21/03/2027 | |
| Día de las Madres | 10/05/2027 | 12/05/2027 | |

- **Multiplicador:** de 1 a 5. Con `1.9`, un arreglo de $599 cuesta $1,138 (se redondea al peso). El envío no cambia.
- **Vacío: esas fechas no se venden en línea.** La página lleva al cliente a WhatsApp para que tú le des el precio. En cuanto escribes el número, se abren.
- **Desde y Hasta** cuentan los dos días. Para un solo día, repite la fecha. Llevan año: cada temporada nueva es una fila nueva.
- **Si dos filas se enciman**, gana la de menos días: puedes poner toda la semana en 1.5 y solo el 14 en 1.9.
- **Lo ya comprado no cambia.** Un pedido hecho conserva el precio que vio el cliente, aunque después cambies el número.
- **Si te piden mover una entrega a una fecha de temporada**, cobra la diferencia; está en las condiciones del sitio. La página no lo hace sola.
- **Si escribes algo que no se entiende** te llega un correo, uno al día como máximo. Un multiplicador mal escrito cierra solo sus fechas. Con una fecha mal escrita sigue la tabla anterior, y si el servidor se reinicia antes de que la corrijas, el carrito manda a WhatsApp.
- **No cambies el nombre de la pestaña ni la borres:** sin ella, todas las fechas se venden al precio normal.
- **No pongas fechas nuevas en `FechasEspeciales`.** Esa tabla sube el precio según el día de la compra y el aumento se aplicaría dos veces. `Temporadas` la reemplaza.

La crea el mismo comando que `Entregas`, con las cuatro fechas del año y sin multiplicador.

## Precios con IVA incluido

El precio que muestra `Catalogo` es el que paga el cliente por el arreglo. **Casi todos se calculan con una fórmula: cámbialos en `PreciosBase`.** Si escribes encima en `Catalogo`, se borra la fórmula y ese arreglo deja de seguir a `PreciosBase`. La página, el pago y el correo dicen «Arreglos (IVA incluido)». Los pedidos hechos cuando el IVA se sumaba aparte conservan su desglose, también en el enlace del cliente.

## Correo al cliente y enlace del pedido

Cuando un pedido queda `pagado`, el cliente recibe **un solo correo** con su número de pedido, arreglos, total con envío, fecha, horario, quién recibe, tu WhatsApp y un botón «Ver mi pedido». También llega si el pago se confirma más tarde. Usa la misma cuenta de Gmail que tus avisos (`SMTP_USER`), así que **el cliente verá esa dirección como remitente** y sus respuestas llegarán ahí. Si no hay correo configurado, no se envía nada y el pago funciona igual.

El botón abre `mi-pedido.html`, que muestra el estado sin pedir contraseña. El enlace es personal: quien lo tenga puede ver el pedido, por eso la página no enseña teléfono, correo, dirección ni dedicatoria, y de quien recibe solo muestra el primer nombre.

**Tú controlas lo que ve el cliente desde la columna Estado de `Pedidos`:**

| Si escribes (mayúsculas o acentos no importan) | El cliente ve |
| --- | --- |
| `preparando` o `en preparación` | En preparación |
| `listo` | Listo para entregar |
| `en camino`, `en ruta`, `en reparto` o `enviado` | En camino |
| `entregado` | Entregado |
| `cancelado` | Pedido cancelado |
| `reembolsado` | Reembolsado |
| Cualquier otra cosa | En proceso (tu texto no se muestra) |

Cambiar el estado no envía otro correo. Si no lo cambias, el cliente sigue viendo «Pago confirmado».

## Cuentas de clientes (apagadas)

El sitio ya incluye cuentas opcionales sin contraseña: pedidos anteriores, volver a pedir, direcciones y fechas. Están apagadas en `site.config.json` (`accounts.enabled`) y en el servidor (`ACCOUNTS_ENABLED`), y se puede publicar todo lo demás sin ellas. Cómo encenderlas, cuánto cuestan, cómo cuidarlas y cómo apagarlas: `docs/CUENTAS-CLIENTES.md`.

## Preparativos, una sola vez

1. **Hoja.** Ya está preparada (`node scripts/setup-sheet.mjs` lo confirma). Llena `Disponible` con «Sí» en lo que quieras vender.
2. **Clip.** Sigue la sección «Clip: de la cuenta al primer cobro». Genera `APP_SECRET` con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
3. **Drive.** En Google Cloud Console activa la API de Google Drive, crea un ID de cliente de OAuth tipo «App de escritorio», publica la pantalla de consentimiento, pon sus dos valores en `.env` y ejecuta `node scripts/drive-authorize.mjs`. Copia a `.env` las dos líneas que imprime.
4. **Correo.** En tu cuenta de Google activa la verificación en dos pasos y crea una «contraseña de aplicación» para `SMTP_PASS`.
5. **Probar con datos reales en tu computadora:** `node server/src/main.mjs` y, en otra terminal, `node scripts/preview-store.cjs`. Usa las tarjetas de prueba de Clip (developer.clip.mx → Sandbox).

## Clip: de la cuenta al primer cobro

Pasos tomados de developer.clip.mx el 17 de noviembre de 2026.

1. **Verifica tu identidad** en la app de Clip: «Más» → «Información personal» → «Validación de identidad», con INE o pasaporte y una selfie. Sin esto Clip no deja usar su API ni el formulario de tarjeta. Ya verificada, cada cobro en línea puede ser de hasta $10,000 MXN; un pedido mayor será rechazado.
2. **Crea una credencial de prueba:** en tu cuenta de Clip, «Panel de Desarrollador» (última opción del menú izquierdo) → «Crear credencial» → ponle nombre → «Crear». Copia la API Key (empieza con `test_`) y la clave secreta. **La clave secreta solo se muestra esa vez.**
3. **Ponlas en `.env`** como `CLIP_API_KEY` y `CLIP_API_SECRET`, junto con `APP_SECRET` y `SHEET_ID`.
4. **Prueba en tu computadora:** `node server/src/main.mjs` y, en otra terminal, `node scripts/preview-store.cjs`; abre http://127.0.0.1:4173. Ahí funcionan catálogo, carrito y pedido, pero **el formulario de tarjeta de Clip no aparece: Clip solo lo muestra en páginas con HTTPS.** Para pagar con las tarjetas de prueba de developer.clip.mx → «Pruebas / Sandbox» (una aprobada y varias rechazadas por banco, con cualquier CVV y una fecha futura) hace falta una vista con HTTPS, como la de certificado temporal que se usó el 17 de noviembre, o hacerlo ya publicado. En tu computadora no llegan avisos de Clip.
5. **Publica** (sección «Publicar») todavía con la credencial de prueba y repite la prueba con `PUBLIC_API_URL` puesto.
6. **Pasa a producción:** crea una credencial de producción (sin `test_`) y guárdala en Secret Manager en lugar de la de prueba. **No hagas una compra con tu propia tarjeta:** según Xataka (noviembre de 2026), los términos de Clip prohíben el «autocobro», que puede terminar en bloqueo de la cuenta. Además, no encontramos si Clip devuelve la comisión al reembolsar. Pregunta antes a soporte de Clip (55 6393-2323, help@clip.mx) o deja que el primer pedido real sea la prueba y revísalo en la hoja y en el panel.

Lo que confirmó la prueba del 17 de noviembre, con la credencial de prueba:

- **Cobro completo.** Un pago con tarjeta de prueba pasó por la verificación del banco (3D Secure), Clip lo aprobó y el pedido quedó `pagado` en la hoja con su número de pago (pedido AL-261117-GJD8).
- **Autorización.** El cobro funciona con `Bearer` y la API Key. La consulta de pagos funciona con `Bearer` y con `Basic`.
- **IP del comprador.** Clip solo acepta IPv4 en los datos antifraude y rechaza el cobro con una IPv6; el servidor ya convierte u omite la IP.
- **HTTPS.** El formulario de tarjeta solo carga en páginas con HTTPS.

Falta confirmarlo con la credencial de producción: Clip menciona en una sección un permiso especial (certificación PCI) para consultar pagos. Un pago aprobado al momento no depende de esa consulta; uno con verificación del banco sí. Si la consulta fallara, ese pedido se queda en `verificando`, a la hora te llega un correo para revisarlo en el panel de Clip, y hay que pedir el permiso a soporte-checkout@clip.mx.

## Publicar

Orden recomendado. Al 28 de noviembre de 2026 el proyecto `faurea-lidia` ya tiene facturación (prueba gratuita de 90 días: hay que pasarla a cuenta pagada antes de que termine o Google apaga el servidor) y los servicios activados.

Los pasos 2 y 3 los hace `scripts/cloud-run.mjs`, que corre el dueño desde la carpeta del proyecto:

```
node scripts/cloud-run.mjs preparar "<ruta del .env>"
node scripts/cloud-run.mjs publicar "<ruta del .env>"
node scripts/cloud-run.mjs probar-correo "<ruta del .env>"
```

- **`preparar`** crea la cuenta `tienda-servidor` y le da permiso de leer secretos. Después guarda en Secret Manager la llave de Google, `APP_SECRET`, las dos de Clip y `SMTP_PASS`, sin mostrarlas. Solo guarda una versión nueva cuando el valor cambió, porque cada versión cuenta para el límite gratuito de 6.
- **`publicar`** construye y publica el servicio `aurea-lidia-tienda` en `us-central1` con `--max-instances 1`. Le pone `PUBLIC_API_URL` y el correo de avisos (`SMTP_USER` y `NOTIFY_EMAIL` del `.env`), y prueba `/api/catalogo`.
- **`probar-correo`** manda un correo de prueba a `NOTIFY_EMAIL` con la misma cuenta que usan los avisos de pedidos.

Después de cambiar algo en el `.env`, corre otra vez `preparar` y `publicar`.

1. Instala la herramienta `gcloud`, entra con tu cuenta y elige el proyecto de la cuenta de servicio. Activa facturación, Cloud Run, Cloud Build y Secret Manager.
2. Guarda cada secreto en Secret Manager (la llave JSON completa, `APP_SECRET`, `CLIP_API_SECRET`, `SMTP_PASS`, los tres de OAuth).
3. Desde la raíz del proyecto: `gcloud run deploy aurea-lidia-tienda --source . --region us-central1 --allow-unauthenticated --max-instances 1 --memory 512Mi` y agrega las variables y secretos con `--set-env-vars` y `--set-secrets`. **`--max-instances 1` es necesario:** los límites de uso y el candado de cada pedido viven en la memoria de una sola instancia.
4. Con la dirección que te dé Cloud Run: ponla en `PUBLIC_API_URL` (y vuelve a desplegar) y en `api.baseUrl` de `site.config.json`. Ejecuta `node scripts/build.cjs`, las pruebas y `node scripts/check-release.cjs`, y publica el sitio como siempre.
5. Comprueba en producción con credenciales de **prueba** de Clip: un pedido aprobado, uno rechazado y una cotización.
6. Cambia a credenciales de producción de Clip.
7. **Al final, quita el acceso «cualquiera con el enlace» de la hoja** y déjala compartida solo con la cuenta de servicio. Hazlo cuando el sitio nuevo ya esté publicado: el sitio anterior lee la hoja públicamente.

## Qué hacer cuando…

| Situación | Qué significa | Qué hacer |
| --- | --- | --- |
| Un pedido está `pendiente` | El cliente no ha pagado | Nada: a la hora pasa a `vencido` |
| Un pedido está `verificando` | Hubo un intento de cobro y aún no se confirma | Suele resolverse solo. Si lleva más de una hora, recibirás un correo: busca el número de pedido en el panel de Clip |
| Nota «No se pudo enviar la confirmación al cliente» | El pago está bien, pero su correo no salió (dirección mal escrita o Gmail no respondió) | Escríbele por WhatsApp con su número de pedido. El servidor no lo intenta otra vez |
| Nota «Confirmación enviada al cliente» | Gmail aceptó el correo | Nada. No la borres: evita que se envíe dos veces |
| El carrito manda a WhatsApp y no deja pagar | El servidor no entiende `Entregas` o `Temporadas`, o Clip no está configurado | Revisa la última celda que cambiaste en esas pestañas |
| El taller dice «Faltan columnas en la pestaña Pedidos» | Alguien borró o renombró `Origen`, `Abonado MXN`, `Abonos` o `Tallos` | Corrige el encabezado, o corre `setup-sheet.mjs --apply`. La tienda sigue vendiendo |
| Alguien que ayuda ve «Tu acceso terminó» | Pasó su último día o se quitó su acceso | Crea otro en Accesos |
| Un ramo sale en «Sin receta» | La celda `Tallos` está vacía o no se entiende, o el arreglo cambió de nombre | Escríbela como `24 rosa roja; 5 follaje`. Se actualiza en un minuto |
| No llega el código del taller | Correo distinto de `NOTIFY_EMAIL`, o Gmail no respondió | Revisa spam y el correo que escribiste; pide otro código |
| Nota «Segundo pago recibido» | Llegaron dos pagos para un pedido | Revisa en Clip y reembolsa uno |
| El sitio muestra «No pudimos consultar el catálogo vigente» | El servidor no responde o la hoja tiene un dato inválido | Revisa la última celda que editaste; el sitio no vende hasta que se corrija |
| Estado `nueva (sin correo de aviso)` en una cotización | Se guardó pero falló el correo | Revisa `SMTP_USER`/`SMTP_PASS` |

## Pruebas

```
node --test tests/*.test.cjs
node --test server/tests/
```

## Lo que no se ha podido verificar

- **Clip en producción.** Con la credencial de prueba ya se verificó un cobro completo el 17 de noviembre (ver «Lo que confirmó la prueba»). Falta un rechazo real del banco con su mensaje, los avisos de Clip (necesitan el servidor publicado) y repetir todo con la credencial de producción.
- **Drive real.** La subida y `scripts/drive-authorize.mjs` no se han ejecutado contra una cuenta.
- **Correo real al cliente.** Se probó con correos simulados; ninguno ha salido por Gmail. Con el primer pedido real, revisa que haya llegado y que no esté en spam.
- **Imagen de Docker y despliegue en Cloud Run.** No se han construido ni ejecutado. Al desplegar hay que confirmar que el servidor reconoce bien la dirección del visitante para los límites de uso.
- **Transiciones entre páginas.** Están implementadas con la API de View Transitions del navegador y se comprobó que no rompen la navegación; no se revisaron cuadro por cuadro.
- **Política de cambios, cancelaciones y reembolsos.** Las condiciones del sitio la dan por pendiente; hay que definirla antes de cobrar.
- **Tratamiento fiscal del IVA y del envío.** El precio de la hoja ya incluye IVA y el sitio no lo desglosa: la columna `IVA` de los pedidos nuevos queda vacía. El envío se cobra tal como está en la hoja. Confirma con tu contador cómo declararlo.
