# Cambios y verificación — versión comercial local

## Ensayo del 14 de febrero en la computadora (1 de enero de 2027)

- `server/dev/ensayo.mjs` simula el día completo con varias personas a la vez, contra el mismo servidor, y revisa las cuentas al cerrar. Una versión corta corre con las demás pruebas.
- **Falla encontrada y corregida:** en la hora pico el servidor pedía hasta 130 lecturas por minuto a la hoja, y Google permite 60. Con el tope aplicado se rechazaban compras, no respondían botones del taller y a un cliente que ya había pagado no se le confirmaba en pantalla. Ahora los cambios seguidos comparten la lectura durante 2 segundos y el mismo día usa 23 por minuto. Se sigue leyendo antes de escribir en una fila.
- Si Google pide esperar, el servidor espera y repite. Una escritura solo se repite cuando Google la rechazó sin hacerla, para no duplicar pedidos.
- Cada cambio de un pedido de la página se escribe en una sola llamada, no en dos.
- Corregido: **Flor** recordaba la fecha del día anterior en un teléfono que se quedó abierto.
- `scripts/ensayo.mjs` pone y quita 12 pedidos de prueba en la hoja real para el ensayo con celulares. Guía: `docs/ENSAYO.md`.
- Publicado el 1 de enero de 2027 con permiso del propietario: primero el servidor y luego la página. La hoja no cambió y no se pusieron pedidos de prueba.
- Falta: el ensayo con celulares y personas, en la primera semana de febrero.

## Armar, repartir, flor por comprar y accesos (1 de enero de 2027)

- El taller suma cuatro partes: **Armar**, **Repartir**, **Flor** y **Accesos**. El propietario ve todas. Quien ayuda entra con un enlace propio, con fecha límite, y solo ve la suya.
- El servidor recorta los datos de cada función. Hay pruebas que buscan en la respuesta completa nombres, direcciones, teléfonos, dedicatorias y montos que no tocan.
- Cada botón manda la etapa que se veía. Si otra persona ya la cambió, no se toca y se muestra la actual. Cobrar al entregar se guarda junto con la entrega: repetirlo no cobra dos veces.
- `Catalogo` recibe la columna `Tallos` con siete recetas, las que ya decía la descripción del arreglo. No se publica en el sitio. Comprobado el 1 de enero de 2027: la hoja no se puede leer sin permiso.
- Corregido en el día: tocar un horario regresaba al inicio de la pantalla en lugar de bajar a sus pedidos.
- Revisión de seguridad propia, sin auditoría externa. En la base solo queda la huella de cada enlace; la llave va después de `#`, así que no llega a los registros del sitio. Se corrigió un error interno de la lista de flor con una fecha vacía, y un pedido sin anticipo que desaparecía al deshacer «Listo». Riesgos que quedan: quien tenga el enlace entra hasta que venza o se quite, y se guarda en el navegador, igual que la sesión del propietario.
- Publicado el 1 de enero de 2027 con permiso del propietario, en este orden: columna de la hoja, servidor y página. El servidor nuevo funciona con la página anterior; la página nueva necesita el servidor nuevo.
- El aviso de privacidad aclara qué ve quien prepara y quien entrega, y que la dirección puede abrirse en Google Maps; el propietario debe leerlo.

## Cupo por horario y taller para anotar pedidos (1 de enero de 2027)

- `Entregas` admite cuántos **ramos** caben en cada horario. La página marca «sin lugar» el horario lleno, lo vuelve a comprobar antes de cobrar y, si se llenó mientras el cliente pagaba, no cobra y lo explica. Sin números en la hoja, todo sigue como hoy.
- Página nueva `taller.html`, solo para el propietario y con código por correo: ver el día, anotar pedidos de WhatsApp y mostrador con anticipo, registrar abonos, corregir, cambiar estado y cancelar. Los pedidos anotados y los de la página comparten el mismo cupo y el mismo candado: dos a la vez no toman el último lugar.
- Apagado por defecto (`TALLER_ENABLED`). Publicado el 1 de enero de 2027 con permiso del propietario, en este orden: columnas de la hoja, servidor con el taller encendido y página. Los cupos siguen vacíos hasta que el propietario los escriba.
- Revisión de seguridad propia, sin auditoría externa. Se corrigió un error interno con un estado mal formado, y `setup-sheet.mjs`, que no arrancaba. Prueba nueva con valores hostiles en cada campo de cada ruta. Riesgos que quedan: la sesión del taller se guarda en el navegador, en el mismo dominio que carga los programas de Clip en `pedido.html`; y quien tenga acceso al correo del negocio puede entrar.
- El aviso de privacidad agrega un párrafo sobre los pedidos acordados por WhatsApp o en persona; el propietario debe leerlo.

## Precios de temporada según el día de entrega (31 de diciembre de 2026)

- El precio depende del día de **entrega**, no del día de compra. Se controla en la pestaña nueva `Temporadas`: San Valentín del 8 al 16 de febrero, 21 de marzo, Día de las Madres del 10 al 12 de mayo y 21 de septiembre. Sin multiplicador, esas fechas no se venden en línea y la página ofrece WhatsApp.
- El carrito pide el día de entrega y muestra el precio de ese día; en el pedido se recalcula si el cliente cambia la fecha. El servidor decide el precio y no acepta un total de otra fecha.
- El botón de tarjeta del carrito sigue a la vista y dice qué falta elegir: el día, la zona o ambos.
- Orden para publicar: servidor, pestañas de la hoja y página. La página nueva no funciona con el servidor anterior; la anterior sí funciona con el servidor nuevo (comprobado en la demostración).

## El pago con tarjeta se ve antes de elegir zona, y cuentas encendidas (31 de diciembre de 2026)

- Sin zona de entrega elegida, el carrito mostraba solo «Enviar pedido por WhatsApp» y parecía que ya no se podía pagar con tarjeta. Ahora también muestra «Elige tu zona para pagar con tarjeta», que lleva a elegirla. WhatsApp queda como única opción solo si el servidor no puede cobrar o la zona no tiene tarifa.
- Cuentas de clientes encendidas en el sitio, a petición del propietario, solo con código por correo. El aviso de privacidad ya incluye su sección; el propietario debe leerla.

## Precios con IVA incluido (31 de diciembre de 2026)

- El precio de la hoja pasa a ser el final. El carrito, el pago, el correo y el estado del pedido dicen «Arreglos (IVA incluido)» en lugar de sumar el IVA aparte. Los pedidos anteriores conservan su desglose.
- El propietario decidió dejar los precios de la hoja como estaban: esos mismos números son ahora el total con IVA. La copia del sitio (`data/products.json`) y `admin/catalogo.xlsx` dicen lo mismo que la hoja.
- La página nueva también funciona con el servidor anterior: si todavía suma IVA, lo muestra.
- Página y servidor publicados el 31 de diciembre de 2026.

## Avisos claros en el pedido e inicio de sesión opcional (26 de diciembre de 2026)

- Si el servidor no puede recibir pedidos, la página lo dice. Antes pedía «Revisa tu conexión» ante cualquier falla, también en la prueba de cuentas, donde los pedidos están apagados a propósito. La página del pedido tenía el mismo problema.
- El correo vacío y el mal escrito tienen avisos distintos, y el aviso de un campo se quita al corregirlo; antes se quedaba hasta volver a presionar el botón.
- Con las cuentas encendidas, el pedido ofrece «Iniciar sesión» a quien no ha entrado y, al entrar, lo regresa a su pedido. Es opcional. No se avisa «ese correo ya tiene cuenta»: cualquiera podría escribir el correo de otra persona y saber que es cliente.
- El sitio se publicó el 26 de diciembre de 2026 con el correo de confirmación y `mi-pedido.html`, y las cuentas ocultas. Los cambios de esta sección son posteriores y siguen sin publicar.

## La demostración ya no se cierra al generar el sitio (26 de diciembre de 2026)

- La vista local servía los archivos del proyecto. Generar el sitio, o intentar abrir una segunda vista, borraba `cuenta.html` y dejaba la vista abierta apuntando al servidor real. Ahora usa su propia copia en `artifacts/`, que Git ignora.
- Si el puerto ya está en uso, la vista y el servidor lo dicen en una frase en lugar de mostrar un error técnico.
- La prueba «Copia para Function Editor…» fallaba en Windows por los saltos de línea, con el mismo contenido. Ahora compara el contenido.
- Nuevo `node server/dev/cuentas-reales.mjs "<ruta del .env>"`: prueba las cuentas en esta computadora con Gmail y Firestore reales, con pedidos y pagos apagados. Falta que el propietario la use por primera vez.
- El propietario publicó el servidor con las cuentas encendidas, creó la base de datos y envió el correo de prueba. El sitio se publicó después, el mismo día.

## Cuentas de clientes opcionales, apagadas (25 de diciembre de 2026)

- Nueva página «Mi cuenta»: entrar con código por correo o con Google, ver y repetir pedidos, guardar direcciones y fechas, cerrar sesión en uno o en todos los dispositivos y eliminar la cuenta. En el pedido, quien entró puede elegir una dirección guardada. Comprar sin cuenta sigue igual.
- Dos interruptores apagados por defecto: `accounts.enabled` en `site.config.json` y `ACCOUNTS_ENABLED` en el servidor. Una prueba genera el sitio con las cuentas apagadas y comprueba que es idéntico, archivo por archivo, al de una configuración que no las conoce.
- Las cuentas se guardan en Firestore, en el proyecto de Google Cloud de la tienda. Los pedidos siguen solo en la hoja y se buscan por el correo ya comprobado.
- El aviso de privacidad agrega su sección solo con las cuentas encendidas. **El propietario debe revisar ese texto antes de encenderlas.**
- La preferencia de recordatorio se guarda, pero no se envía ningún recordatorio.
- Guía: `docs/CUENTAS-CLIENTES.md`. Cambio local, sin publicar. No se han probado Firestore, el acceso con Google ni los códigos por Gmail con servicios reales; el nuevo comando `cloud-run.mjs cuentas` no se ha ejecutado.

## Correo de confirmación al cliente y enlace del pedido (25 de diciembre de 2026)

- Al quedar `pagado`, el cliente recibe un correo con el resumen y un enlace a `mi-pedido.html`. Sale una sola vez, también si el pago lo confirma después un aviso de Clip o la limpieza. Si falla, se anota en el pedido y no afecta el cobro ni el aviso al propietario.
- El enlace usa la llave privada que ya tenía cada pedido, después de `#`: no llega a ningún servidor ni a los registros, y la página la quita de la barra al cargar. Se recuerda solo en esa pestaña.
- Los estados que escribe el propietario en la hoja se traducen a textos fijos. Se corrigió que un aviso repetido de Clip pudiera regresar a `pagado` un pedido ya entregado o cancelado, y que la página de pedido dijera «no se hizo ningún cobro» en esos casos.
- Demostración: los correos simulados se ven en `/dev/correos`; `SITE_PORT` cambia el puerto del sitio.
- Cambio local, sin publicar. No se ha enviado ningún correo real.

## Orden inicial aleatorio del catálogo

El selector inicia en Aleatorio. Se mezcla el catálogo una vez por apertura, conservando ese orden al filtrar, cargar más o volver desde orden por precio. Se mantienen Nombre, Precio: menor a mayor y Precio: mayor a menor. Si sessionStorage está disponible, se recuerda solo el primer ID por ocasión en esa pestaña para evitar que vuelva a encabezar la siguiente apertura cuando haya alternativas; sin almacenamiento, la mezcla funciona igualmente. No se guardan datos del cliente ni se cambia el catálogo fuente.

Fuentes: `assets/catalog.js`, `assets/core.js` y selector de `scripts/build.cjs`; archivos públicos regenerados. Dos pruebas nuevas verifican mezcla sin pérdida/mutación y orden estable con filtros y precios. Se comprobó en navegador dos aperturas distintas y ambas direcciones de precio. Cambio local, sin publicación.

## Frontend editorial y experiencia de pedido (16 de octubre de 2026)

Se aplicó el plan documentado en `FRONTEND-EDITORIAL.md`: base visual refinada, tarjetas y fotografías más amplias, ficha estática/dinámica compartida, variantes reales, dedicatoria y campos de preferencias. Se corrigió la sustitución incorrecta del personalizador por el cargador de productos. Se conservaron datos, imágenes, rutas, Sheets, WhatsApp, analítica y consentimiento. Punto de recuperación local: `d1d76d9`; rama `codex/frontend-editorial-20261016`. No se publicó.

Build y 57 pruebas correctos. Se probó dedicatoria de ficha a resumen, preferencias en mensaje, errores y fotografía local con recordatorio de adjunto manual; no se enviaron pedidos. Seis páginas revisadas a 320/390/768/1440 px sin desbordamiento horizontal. Los casos con variantes y varias fotos se verificaron con fixtures aislados, pues los 20 productos actuales no contienen esas opciones.

## Conexión directa a Google Sheets (15 de octubre de 2026)

- Se verificó por HTTPS la pestaña `gid=0` de la hoja proporcionada: 20 productos reales y columnas id/name/price/image/description/category/popular/badge. No se modificó la hoja ni sus permisos.
- `assets/sheet.js` comparte entre navegador e importador la lectura y validación: encabezados actuales/españoles, disponibilidad de tres estados, publicación, modalidades, fotos, variaciones e IDs/URLs estables. La respuesta se procesa con JSON.parse, sin eval ni scripts remotos. La consulta no envía credenciales ni referrer.
- `assets/live-catalog.js` y `assets/catalog-view.js` cargan la hoja y actualizan inicio, catálogo, fichas y datos de la solicitud. Nuevas filas tienen ficha dinámica en `arreglo.html`; las URLs individuales existentes siguen funcionando. Se conservaron optimización de fotos existentes, filtros, paginación y eventos deduplicados.
- En caso de fallo se muestra un aviso y el respaldo publicado, sin afirmar disponibilidad actual. Disponible=No sigue bloqueado. El flujo revalida los datos al abrir una solicitud. La columna Disponible aún no existe en la hoja, por lo que se mantiene consulta de disponibilidad.
- Se actualizó el importador local para compartir la conversión y guardar respaldo. Se importó la hoja actual al respaldo y se regeneraron páginas/manifiesto. No se publicaron cambios ni se configuró una automatización de despliegue.
- Las altas aparecen en el navegador sin regenerar. Para su URL estática, sitemap y vistas previas de redes se mantiene el proceso importación/build/publicación. La vista genérica tiene noindex; sin JavaScript se ve la copia estática.
- Se documentó el procedimiento en `CATALOGO-GOOGLE-SHEETS.md`, README, administración y despliegue. El aviso describe la conexión funcional a Google y lleva fecha del 15 de octubre.
- Compilación correcta y 50 pruebas aprobadas. Cobertura adicional de datos reales, nuevos registros, encabezados, disponibilidad/estados, errores y HTML escapado, lectura sin credenciales y fallback. Navegador: origen Google Sheets confirmado, filtro por nombre, ficha y flujo completo hasta resumen con precio $1,299 de Amor Eterno, sin abrir ni enviar el WhatsApp. Catálogo sin desbordamiento a 320/390/768/1440 px y sin errores JS observados. Captura local `artifacts/catalogo-google-sheets-movil.png`.

## Sistema de diseño y nuevo selector de disponibilidad

- Se actualizó `design.md` con referencia observada, propuestas, tokens con contraste calculado, tipografía y CSS de ejemplo, componentes, arquitectura, criterios de aceptación y fases de implementación. El rediseño completo queda documentado para una fase posterior.
- La columna de trabajo del Excel se llama Disponible y admite Sí/No/Disponibilidad. Se conservaron nombres, precios, fotografías, descripciones, IDs y URLs reales. No se confirmó disponibilidad inexistente: los 20 arreglos parten de Disponibilidad.
- El importador acepta también Si sin acento y formatos anteriores. Se importó el XLSX al catálogo normalizado con respaldo y se regeneraron las páginas. El navegador consume el JSON generado, no el archivo administrativo.
- No muestra «No Disponible» en gris y bloquea solicitud; Sí permite solicitud; Disponibilidad cambia los CTA de catálogo, ficha y envío final a «Preguntar por disponibilidad», y el mensaje preparado consulta disponibilidad. Se conserva el flujo en tres pasos y se muestra disponibilidad en el resumen.
- Se aprobaron 43 pruebas. Se verificó catálogo móvil a 390 px y flujo completo de consulta hasta el resumen, sin enviar mensajes. El resumen no presenta desbordamiento a 320/390/768/1440 px y no mostró errores JavaScript. Evidencia local en `artifacts/consulta-disponibilidad-movil.png`.
- Las dos hojas del Excel se renderizaron y revisaron. Se actualizaron las instrucciones de administración. No se cambiaron credenciales ni se publicó en GitHub Pages.

## Catálogo con Excel y disponibilidad (octubre de 2026)

- Se agregó `admin/catalogo.xlsx` con los 20 productos reales, desplegables y guía. No se añadieron productos inventados. La disponibilidad inicial es Por confirmar hasta que el negocio la revise.
- `scripts/read-xlsx.py` y `scripts/import-excel.cjs` validan el archivo antes de importar, conservan los IDs y variaciones, rechazan fórmulas y datos inválidos y generan respaldo al aplicar. `Actualizar catalogo.cmd` permite actualizar las páginas localmente sin editar código.
- No disponible mantiene tarjeta y ficha en gris, con etiqueta visible; elimina su botón de solicitud y bloquea el formulario incluso con enlace directo. Disponible permite solicitar, sujeto a confirmación comercial.
- Las carpetas administrativas y de entregables quedan excluidas de GitHub Pages. Esta fase no se ha publicado.
- `docs/PROMPT-DESIGN.md` contiene el prompt solicitado basado en la referencia botánica editorial; no copia sus promesas comerciales.
- Verificación: build y control de configuración correctos; 41 pruebas aprobadas, incluyendo importación real del Excel, validaciones, altas/retiros, formulario con enlace directo y generación de la ficha no disponible. Las dos hojas del Excel se revisaron mediante imágenes renderizadas.

## Respaldo y decisiones

- Commit inicial `af9c631` conserva los 28 archivos originales. Se inició Git y se realizó la excepción de propiedad solo por comando. No se cambiaron credenciales ni configuración global.
- Se mantuvo arquitectura estática, identidad rosa/salvia, tipografía serif y fotografías existentes. Se sustituyeron plantillas duplicadas por generación común para evitar discrepancias. No se adoptó framework ni CMS nuevo.
- Se retiraron de presentación pública provisional testimonios, trayectoria, estadísticas, badges de popularidad/promoción, dirección, horarios y redes inconsistentes porque no hay confirmación. El contenido no se perdió: está en Git. El mapa sin dirección verificada y newsletter sin servicio real no se publican.
- Se conservan descripciones y precios de las 20 filas originales. Se muestran como referencias, sin prometer disponibilidad. El centro de mesa usa $999 desde Sheets y no el $799 del botón contradictorio.

## Funcionalidades

- Inicio y navegación móvil con dos rutas comerciales claras; CTA persistente de consulta.
- Catálogo estático indexable, filtros combinados, presupuesto, búsqueda y ordenamiento. Ocasiones sin datos muestran estado vacío con alternativa personalizada. Se estructuraron las flores y colores mencionados explícitamente en los nombres/descripciones originales, sin deducir características desde fotografías. No hay variaciones inventadas.
- 20 fichas individuales con precio, descripción, aviso de variación de flores y solicitud. Infraestructura para variaciones explícitas.
- Formulario común en tres pasos: arreglo/presupuesto/foto local; entrega/dedicatoria/notas; resumen editable y WhatsApp. No exige datos personales innecesarios ni solicita pago.
- Mensaje codificado de manera íntegra y referencia AL para conciliación manual. Foto no adjuntada automáticamente. No hay bots ni confirmaciones ficticias.
- GA4/Meta configurables, consentimiento, atribución UTM y marca, deduplicación y eventos de contacto/lead. Sin IDs configurados, no hay medición externa. No hay evento de compra.
- HTML semántico, nombres accesibles, errores por campo, enfoque de pasos, teclado, reducción de movimiento y contraste reforzado.
- WebP en tres tamaños, lazy loading, dimensiones, srcset y recursos locales. Se eliminó carga de Tailwind CDN, Anime, Splide, Typed y fuentes de terceros del runtime nuevo. Los originales se conservan.
- SEO estático: canonical, OG, Product/BreadcrumbList, sitemap, robots y 404.

## Archivos

Modificados: las cinco páginas originales, `main.js`, `catalogo.js`.

Agregados: `solicitud.html`, `privacidad.html`, `terminos.html`, `404.html`, `arreglos/*.html`, `robots.txt`, `sitemap.xml`; `site.config.json`, `data/products.json`, `data/catalog.json`, `data/images.json`, `catalog-source.json`; `assets/*`, `scripts/*`, `tests/*`, `domain/contracts.d.ts`, `deploy-manifest.json`, `package.json`, `.gitignore`, `README.md`, `docs/*`, `resources/optimized/*`.

Los archivos generados se mantienen para servirlos directamente en el hosting actual. Los originales de imágenes y documentos de diseño permanecen. No se publicó, no se modificó la hoja ni se creó suscripción.

## Pruebas automatizadas

Ejecutar `node scripts/build.cjs` y `node --test tests/*.test.cjs`.

Cobertura crítica: esquema de catálogo, filtros combinados, borradores/retirados, importación y errores, variaciones, fecha CDMX y fechas inválidas, presupuesto, código postal, alcaldía/municipio, campos extensos, codificación de WhatsApp, indicación honesta de fotografía, UTM, scripts sin consentimiento, inicialización por plataforma, deduplicación, exclusión de datos personales y ausencia de compras. Validación de títulos, un h1, enlaces/recursos, JSON-LD, sitemap, JavaScript y precios comunes.

Los IDs de analítica usados en tests están aislados en memoria con proveedores simulados y no se escriben en configuración real.

## Limitaciones de verificación

Los envíos a WhatsApp se prueban hasta el mensaje preparado, sin enviar pedidos reales. El propietario confirmó el número oficial; no se verifican atención operativa, disponibilidad, precios vigentes, costos reales de entrega ni los identificadores/cuentas de medición. No hay datos de campo de Core Web Vitals ni métricas de ventas para prometer mejoras.

El propietario confirmó WhatsApp y aportó los datos necesarios para el aviso; el control de configuración mínima ya pasa. El aviso y su procedimiento operativo se documentan en `docs/PRIVACIDAD.md`. El propietario informó que revisó el despliegue; no se publicó ni fusionó automáticamente.

## Resultado final de revisión local

- Build correcto y 36 pruebas automatizadas aprobadas, incluyendo bloqueo ante identidad o domicilio incompletos, protección frente a inyección HTML y exclusión de fuentes administrativas en GitHub Pages. Sin dependencias npm.
- Navegación móvil operativa y filtros combinados de tipo/presupuesto, así como ocasión/presupuesto/flor/color. Se corrigió también el servidor local que inicialmente no servía los JS de raíz; la revisión final sí ejecuta todos los scripts.
- Flujo de ficha → solicitud CDMX → errores de entrega → resumen válido → enlace codificado. No se abrió ni envió un pedido real a WhatsApp.
- Flujo personalizado con municipio de Edomex y horario flexible; marca Jardín Eterno y campaña conservadas en el mensaje. Referencia no publicada bloquea el formulario y ofrece volver a elegir.
- Foto existente elegida como referencia de prueba: vista previa blob local, aviso de adjunto manual, ninguna carga de archivo al servidor.
- Inicio comprobado a 320, 390, 768 y 1440 px; contacto, nosotros, personalizador y solicitud también a 320 px; catálogo/ficha/flujo a 390 px. Sin desbordamiento horizontal en esas vistas, sin imágenes rotas ni errores JavaScript en la inspección final.
- Medición externa ausente con IDs vacíos; consentimiento, rechazo, revocación y deduplicación verificados mediante proveedores simulados en pruebas. Cuentas reales pendientes de configuración.
- Hero original: 1,092,042 bytes. Derivados WebP: 15,636 bytes (400), 45,902 bytes (800), 70,472 bytes (1200). No se atribuye una puntuación de Core Web Vitals a esta reducción.
- Las imágenes remotas de Cloudinary existentes conservan sus URLs HTTPS. No se descargaron ni crearon transformaciones o servicios nuevos. Su disponibilidad y optimización requieren revisión al ampliar la galería; el importador admite tanto referencias remotas como archivos locales.
- Capturas locales en `artifacts/inicio-escritorio.jpg`, `artifacts/inicio-movil.jpg` y `artifacts/solicitud-movil.jpg`. No se incluyen en despliegue.
