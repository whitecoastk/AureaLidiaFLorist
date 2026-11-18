# Tienda en línea: cómo funciona, qué configurar y cómo publicarla

Estado al 16 de noviembre de 2026: **construida y probada en la computadora; no desplegada.** El diseño está en `docs/superpowers/specs/2026-11-15-tienda-sheets-clip-design.md`.

## Qué hay

| Pieza | Dónde vive | Qué hace |
| --- | --- | --- |
| Sitio | GitHub Pages, generado con `node scripts/build.cjs` | Catálogo, carrito (`carrito.html`), pedido y pago (`pedido.html`), cotización con foto (`cotizar.html`) |
| Servidor | `server/`, pensado para Google Cloud Run | Lee la hoja, calcula totales, cobra con Clip, guarda pedidos y cotizaciones, avisa por correo |
| Hoja de Google | Tu archivo de siempre | `Catalogo` y `Envio` las editas tú; `Pedidos` y `Cotizaciones` las escribe el servidor |

Mientras `api.baseUrl` esté vacío en `site.config.json`, el sitio se comporta como antes: catálogo de respaldo y WhatsApp.

## Verlo en tu computadora, sin credenciales

En dos terminales (PowerShell bloquea `npm` en este equipo; usa `node` directo):

```
node server/dev/demo.mjs
node scripts/preview-store.cjs
```

Abre http://127.0.0.1:4173. Los datos son de ejemplo y el pago es simulado: en el paso de pago eliges el resultado (aprobada, rechazada, verificación del banco, sin respuesta). Al terminar, cierra ambas y ejecuta `node scripts/build.cjs` para dejar el sitio con la configuración real; las pruebas fallan si se te olvida.

## Variables de entorno

Todas se explican en `.env.example`. En tu computadora van en `.env` (nunca se sube); en Cloud Run, las que son secretos van en Secret Manager.

| Variable | Obligatoria | Secreto | Para qué |
| --- | --- | --- | --- |
| `GOOGLE_SERVICE_ACCOUNT_JSON` o `GOOGLE_SERVICE_ACCOUNT_PATH` | Sí | Sí | Leer y escribir la hoja |
| `SHEET_ID` | Sí | No | Identificador de la hoja |
| `ALLOWED_ORIGINS` | Sí en producción | No | `https://aurealidiaflorist.com` |
| `IVA_RATE` | No (0.16) | No | Tasa de IVA |
| `SHEET_TAB_CATALOGO`, `SHEET_TAB_ENVIO`, `SHEET_TAB_PEDIDOS`, `SHEET_TAB_COTIZACIONES` | No | No | Nombres de pestañas si los cambias |
| `CLIP_API_KEY` | Para cobrar | Trátala como secreto | Llave de Clip (también la usa el formulario de tarjeta) |
| `CLIP_API_SECRET` | Recomendada | Sí | Clave secreta de Clip, para consultar pagos |
| `APP_SECRET` | Para cobrar | Sí | Firma de llaves de pedido y avisos (32+ caracteres) |
| `PUBLIC_API_URL` | Recomendada | No | Dirección del servidor; Clip envía ahí los avisos |
| `TASKS_SECRET` | No | Sí | Para una tarea programada opcional de limpieza |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `DRIVE_FOLDER_ID` | Para cotizaciones | Sí (las tres primeras) | Guardar fotos en tu Drive |
| `QUOTES_DAILY_LIMIT` | No (40) | No | Tope de cotizaciones por día |
| `SMTP_USER`, `SMTP_PASS`, `NOTIFY_EMAIL` | Para avisos | `SMTP_PASS` | Correo de aviso por Gmail |

Qué se activa con qué: el **pago** con `CLIP_API_KEY` + `APP_SECRET`; las **cotizaciones** con `DRIVE_FOLDER_ID`; los **correos** con las tres de SMTP. Sin ellas, cada función responde que no está disponible y el sitio ofrece WhatsApp.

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
3. **Ponlas en `.env`** como `CLIP_API_KEY` y `CLIP_API_SECRET`, junto con `APP_SECRET`.
4. **Prueba en tu computadora:** `node server/src/main.mjs` y, en otra terminal, `node scripts/preview-store.cjs`. Paga con las tarjetas de prueba de developer.clip.mx → «Pruebas / Sandbox» (hay una aprobada y varias rechazadas por banco), con cualquier CVV y una fecha futura. Comprueba que el pedido quede `pagado` en la hoja, que llegue el correo y que el pago aparezca en el panel de Clip. En tu computadora no llegan avisos de Clip; eso se prueba ya publicado.
5. **Publica** (sección «Publicar») todavía con la credencial de prueba y repite la prueba con `PUBLIC_API_URL` puesto.
6. **Pasa a producción:** crea una credencial de producción (sin `test_`), guárdala en Secret Manager en lugar de la de prueba y haz una compra real con tu propia tarjeta. Si la reembolsas, hazlo desde el panel de Clip.

Qué confirmar en esas pruebas, porque la documentación de Clip no lo deja claro:

- **La consulta de pagos.** En una sección, Clip dice que consultar un pago exige un permiso especial (certificación PCI). Un pago aprobado al momento ya no depende de esa consulta. Uno que pasó por la verificación del banco (3D Secure) sí: si la consulta falla, el pedido se queda en `verificando` y a la hora te llega un correo para revisarlo en el panel de Clip. Si pasa, pide el permiso a soporte-checkout@clip.mx.
- **El tipo de autorización.** Clip documenta `Bearer` con la API Key para este flujo y `Basic` (API Key + clave secreta) para su API directa. El servidor cobra con `Bearer` y consulta con `Bearer`; si Clip responde 401 a la consulta, reintenta con `Basic`. Si al cobrar responde 401, el sitio dirá que el pago no está disponible y habrá que ajustar el servidor para cobrar con `Basic`.

## Publicar

Orden recomendado. **Ninguno de estos pasos se ha ejecutado todavía.**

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
| Nota «Segundo pago recibido» | Llegaron dos pagos para un pedido | Revisa en Clip y reembolsa uno |
| El sitio muestra «No pudimos consultar el catálogo vigente» | El servidor no responde o la hoja tiene un dato inválido | Revisa la última celda que editaste; el sitio no vende hasta que se corrija |
| Estado `nueva (sin correo de aviso)` en una cotización | Se guardó pero falló el correo | Revisa `SMTP_USER`/`SMTP_PASS` |

## Pruebas

```
node --test tests/*.test.cjs
node --test server/tests/
```

## Lo que no se ha podido verificar

- **Clip real.** Todo el pago se probó contra un Clip simulado. El contrato se revisó de nuevo contra developer.clip.mx el 17 de noviembre (importe en pesos, teléfono de 10 dígitos, aviso `{id, status}`, datos de prevención de fraude), pero falta comprobar con credenciales de prueba: la autorización y el permiso para consultar pagos, las respuestas reales y el formulario de tarjeta real dentro de la página (ver «Qué confirmar en esas pruebas»).
- **Drive real.** La subida y `scripts/drive-authorize.mjs` no se han ejecutado contra una cuenta.
- **Correo real.** No se ha enviado ninguno.
- **Imagen de Docker y despliegue en Cloud Run.** No se han construido ni ejecutado. Al desplegar hay que confirmar que el servidor reconoce bien la dirección del visitante para los límites de uso.
- **Transiciones entre páginas.** Están implementadas con la API de View Transitions del navegador y se comprobó que no rompen la navegación; no se revisaron cuadro por cuadro.
- **Política de cambios, cancelaciones y reembolsos.** Las condiciones del sitio la dan por pendiente; hay que definirla antes de cobrar.
- **Tratamiento fiscal del IVA y del envío.** El sitio suma 16 % a los arreglos y cobra el envío tal como está en la hoja; confírmalo con tu contador.
