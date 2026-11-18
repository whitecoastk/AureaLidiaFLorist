# Tienda con Google Sheets, carrito, Clip y cotizaciones con imagen — diseño

Fecha: 15 de noviembre de 2026 · Estado: **aprobado por el propietario el 16 de noviembre de 2026**, con envío por zonas e IVA agregados ese día

## Intención

Que un cliente vea qué arreglos hay hoy, arme un carrito, pague con tarjeta sin salir del sitio y pueda mandar una foto para cotizar. Que el propietario administre todo desde una sola hoja de Google, sin panel y sin una segunda base de datos.

## Objetivos

- Disponibilidad real visible en catálogo, inicio y ficha, leída de la pestaña `Catalogo`.
- Carrito de uno o varios productos con cantidades. El total lo calcula el servidor.
- Pago con Clip dentro de la página, verificado por el servidor. Una fila por pedido en `Pedidos` y un correo de aviso.
- Cotización con imagen: compresión en servidor (~300 KB), archivo en Drive, fila en `Cotizaciones`, correo de aviso.
- Transiciones suaves entre páginas, accesibles y rápidas, sin perder la sencillez actual.

## No objetivos

- Panel para editar el catálogo. Cuentas de cliente. Cupones, inventario por unidades, facturación, reembolsos desde el sitio, pago en OXXO o meses sin intereses.
- Correo de confirmación al cliente (la página de resultado muestra el número de pedido; se puede agregar después).
- Retirar el backend de Supabase, el panel `gestion.html`, n8n o el receptor de WhatsApp: se quedan en el repositorio, sin uso y sin cambios.

## Anti-objetivos

- Un pedido cobrado que no quede registrado, o registrado como pagado sin que Clip lo confirme.
- Cobrar dos veces el mismo pedido.
- Datos de clientes legibles por terceros, o una credencial en el repositorio o en el navegador.
- Un sitio que deje de mostrar el catálogo cuando el servidor o Google fallen.

## Restricciones encontradas

1. GitHub Pages solo sirve archivos. No puede guardar llaves, calcular totales, recibir avisos ni comprimir imágenes.
2. El archivo de Google es legible por cualquiera con el enlace y ese permiso es por archivo, no por pestaña. Con `Pedidos` y `Cotizaciones` dentro, el archivo debe ser privado.
3. La hoja tiene hoy las pestañas `Hoja 1`, `PreciosBase` y `FechasEspeciales`. No existen `Catalogo`, `Pedidos`, `Cotizaciones` ni la columna `Disponible`.
4. Los 20 arreglos están como precio de referencia "por confirmar". Un cobro en línea necesita precio final.
5. Una cuenta de servicio no tiene espacio propio en Drive y no puede subir archivos a una carpeta de un Gmail personal. Sí puede leer y escribir la hoja.
6. El entorno de pruebas de Clip solo admite el Checkout Transparente (formulario dentro de la página), no el enlace redireccionado.
7. Clip no documenta una firma en sus avisos. Un aviso solo puede servir para disparar una consulta a Clip, nunca como prueba de pago.

## Enfoques considerados

**Dónde corre el servidor**

| Opción | A favor | En contra |
| --- | --- | --- |
| **Google Cloud Run** (elegida por el propietario) | Mismo proyecto de Google que la cuenta de servicio. Despierta con cada petición, incluidos los avisos de Clip. Costo cercano a cero a este volumen. Node con `sharp` para imágenes. | Requiere facturación activa en Google Cloud y desplegar con `gcloud`. |
| Supabase Edge Functions | Ya hay funciones y pruebas en el repositorio. | El plan gratuito se pausa por inactividad (hoy está pausado) y se perdería un aviso de pago. Comprimir imágenes ahí es frágil. Deja una base de datos sin uso. |
| Render o similar | Configuración muy simple. | 5 a 7 USD al mes para que no se duerma. |

**Cómo se cobra**

| Opción | A favor | En contra |
| --- | --- | --- |
| **Checkout Transparente** (propuesta) | El cliente no sale del sitio, que es lo pedido. Se puede probar completo en el entorno de pruebas con tarjetas de prueba. Los datos de tarjeta viven en un marco de Clip, no tocan nuestro servidor. | Hay que manejar la verificación 3D Secure dentro de la página. |
| Checkout Redireccionado | Menos código; ya hay una función previa. | El cliente sale a una página de Clip. No se puede probar en el entorno de pruebas. |

**Dónde vive un pedido antes de pagarse**

| Opción | A favor | En contra |
| --- | --- | --- |
| **Fila `pendiente` en `Pedidos`** (propuesta) | Una sola fuente. La dirección queda guardada antes del cobro. Cada pedido termina en un estado claro. | En la pestaña se ven también intentos no pagados (se distinguen por la columna Estado y se pueden filtrar). |
| Solo filas pagadas | La pestaña queda más limpia. | Exige guardar el pedido en otro lado mientras se paga, que es justo la segunda fuente de datos que no se quiere. |

**Dónde se guardan las fotos de cotización**

| Opción | A favor | En contra |
| --- | --- | --- |
| **Drive con autorización del propietario** (propuesta) | Cumple "carpeta de Drive". Los archivos son del propietario y usan su espacio. Permiso mínimo: solo archivos creados por la aplicación. | Un paso de configuración único: autorizar una vez y guardar un token en el servidor. |
| Drive con cuenta de servicio | Sin paso extra. | No funciona con Gmail personal (restricción 5). Se prueba primero por si la cuenta fuera de Workspace. |
| Almacén privado de Google Cloud | Sin credencial adicional. | No es Drive; ver una foto exige entrar con la cuenta de Google al enlace del almacén. |

## Diseño

### Arquitectura

```
Navegador ── archivos estáticos ──> GitHub Pages (aurealidiaflorist.com)
    │
    └── /api/* ──> Servidor en Cloud Run ──┬─> Google Sheets (Catalogo, Pedidos, Cotizaciones)
                        ▲                  ├─> Google Drive (fotos de cotización)
     aviso de pago ─────┘                  ├─> Clip (cobro y consulta)
     (Clip)                                └─> Correo (aviso al propietario)
```

El sitio sigue siendo estático y se sigue generando con `scripts/build.cjs`. El servidor es nuevo y vive en `server/`, con su propio `package.json`, para que la raíz siga sin dependencias.

### Servidor

- Node 20 o superior, sin framework. Cada ruta es una función `Request → Response` creada con dependencias inyectadas, igual que los `handler.mjs` existentes, para probarla con `node --test` sin red.
- Dependencias: `sharp` (imágenes) y `nodemailer` (correo). Google y Clip se consumen con `fetch`; el acceso a Google se firma con `node:crypto`.
- Una sola instancia en Cloud Run (`max-instances=1`): los límites de uso y el candado por pedido viven en memoria.
- Fechas y horas en la zona `America/Mexico_City`. Número de pedido con formato `AL-AAMMDD-XXXX` y folio de cotización `CT-AAMMDD-XXXX`, con la parte final aleatoria.
- El sitio conoce la dirección del servidor por `site.config.json` (`api.baseUrl`), que `scripts/build.cjs` pasa a `assets/config.js`. Si está vacía, el sitio se comporta como hoy: catálogo estático y WhatsApp.

| Ruta | Qué hace |
| --- | --- |
| `GET /api/catalogo` | Productos publicados con disponibilidad. Caché en memoria de 60 s; si Google falla sirve la última copia buena. |
| `POST /api/carrito` | Recibe `{items:[{id,cantidad}]}`. Devuelve líneas con precio vigente, envío, total y avisos (no disponible, precio cambiado). |
| `POST /api/pedidos` | Valida carrito, contacto y entrega; recalcula el total; escribe la fila `pendiente`; devuelve número de pedido, total y una llave del pedido. |
| `POST /api/pedidos/:id/pago` | Recibe el token de tarjeta de Clip y la llave del pedido. Cobra el total guardado en la fila. Responde aprobado, rechazado o "requiere verificación" con la URL de 3D Secure. |
| `GET /api/pedidos/:id/estado` | Con la llave del pedido. Consulta a Clip, actualiza la fila y devuelve el estado. |
| `POST /api/clip/aviso` | Aviso de Clip. Comprueba la prueba HMAC de la URL, consulta a Clip y actualiza. No confía en el cuerpo. |
| `POST /api/cotizaciones` | Formulario con imagen. Valida, comprime, sube, escribe la fila y avisa. |
| `POST /api/tareas/vencer` | Para Cloud Scheduler, con secreto. Cierra pedidos pendientes viejos. |
| `GET /healthz` | Comprobación de vida. |

### La hoja

El archivo queda privado: compartido como editor solo con la cuenta de servicio. Los nombres de pestaña son configurables por variable de entorno.

- **`Catalogo`**: la `Hoja 1` actual renombrada, con sus columnas (`id`, `name`, `price`, `image`, `description`, `category`, `popular`, `badge`) más **`Disponible`** (Sí / No / Disponibilidad). Se conserva la validación de `assets/sheet.js`, incluidas las columnas opcionales ya documentadas. `PreciosBase` y `FechasEspeciales` no se tocan: el servidor lee el precio ya calculado en `Catalogo`.
- **`Envio`**: `Zona · Tarifa MXN`. Una fila por alcaldía o municipio donde se entrega. El propietario la edita cuando quiera. Valores iniciales decididos por el propietario:

  | Tarifa | Zonas |
  | --- | --- |
  | 0 (gratis) | Cuauhtémoc, Benito Juárez, Azcapotzalco |
  | 100 | Miguel Hidalgo, Gustavo A. Madero, Iztacalco |
  | 200 | Coyoacán, Iztapalapa, Cuajimalpa de Morelos |
  | 300 | Álvaro Obregón, La Magdalena Contreras, Milpa Alta, Tláhuac, Tlalpan, Venustiano Carranza, Xochimilco |

  El propietario dijo "las alcaldías más alejadas en 300"; las siete del último renglón son las que no nombró. Una zona que no está en la pestaña (todo el Estado de México, por ahora) no se cobra en línea: se envía a WhatsApp.
- **`Pedidos`**: `Pedido · Fecha · Estado · Productos · Subtotal · IVA · Envío · Total MXN · Nombre · Teléfono · Correo · Destinatario · Zona · Dirección · Fecha de entrega · Horario · Dedicatoria · Notas · Pago Clip · Recibo · Actualizado`.
- **`Cotizaciones`**: `Folio · Fecha · Nombre · Contacto · Mensaje · Foto · Estado`. La columna Estado es para uso del propietario.

Todo lo que escribe el servidor entra como texto literal, nunca como fórmula.

### Catálogo y disponibilidad

El navegador pide `/api/catalogo` en lugar de leer Google directamente. Si el servidor no responde, se muestra la copia estática con el aviso que ya existe, y en ese caso los arreglos no se pueden agregar al carrito (solo consultar por WhatsApp). La importación para SEO (`scripts/import-sheet.cjs`) pasa a leer con la cuenta de servicio.

### Precios, IVA y envío

- El precio de la hoja **no incluye IVA** (decisión del propietario: se agrega al vender en línea). El sitio muestra siempre el precio con IVA incluido, que es lo que paga el cliente, en catálogo, ficha, carrito y copia estática.
- Cálculo en centavos: precio unitario con IVA = precio de la hoja × 1.16, redondeado al centavo. Línea = unitario × cantidad. El pedido guarda subtotal sin IVA, IVA y total por separado.
- La tasa (16 %) es configurable: `IVA_RATE` en el servidor y `pricing.ivaRate` en `site.config.json` para la copia estática.
- El envío se cobra tal como está escrito en la pestaña `Envio`; no se le suma IVA encima.
- Total = productos con IVA + envío de la zona elegida.
- Un precio de la hoja se toma como precio final de venta, salvo que la columna opcional `Modalidad` diga Referencia, Desde o Cotizar; esos no se pueden pagar en línea.

### Carrito

- El navegador guarda solo `id` y `cantidad` en `localStorage`. Nunca guarda precios como dato de confianza.
- Solo se pueden agregar arreglos con `Disponible = Sí` y precio final. Los de "Disponibilidad" conservan el botón de WhatsApp; los de "No" siguen bloqueados.
- El cliente elige su zona de entrega en una lista que viene de la pestaña `Envio` y ve el envío antes de pagar. "Mi zona no aparece" lleva a WhatsApp.
- Cantidad de 1 a 10 por arreglo; hasta 20 arreglos distintos.
- Página `carrito.html`: líneas, total calculado por el servidor, datos de contacto y entrega (reutiliza los campos y validaciones de `assets/core.js`), y el pago.
- Si al pagar cambió un precio o una disponibilidad, se muestra el cambio y se pide confirmar de nuevo.

### Pago con Clip

1. `POST /api/pedidos` escribe la fila `pendiente` con el total del servidor.
2. El formulario de tarjeta de Clip (su SDK, en un marco seguro) entrega un token de un solo uso.
3. `POST /api/pedidos/:id/pago` toma el candado del pedido, comprueba que sigue `pendiente` y sin cobro en curso, y llama a Clip con el importe de la fila, la referencia del pedido y la URL de aviso con prueba HMAC.
4. Resultado:
   - **Aprobado**: el servidor consulta el pago en Clip y compara importe, moneda y estado. Solo entonces la fila pasa a `pagado`, con identificador y recibo, y se envía el correo.
   - **Rechazado**: la fila sigue `pendiente` y el cliente puede intentar con otra tarjeta.
   - **Requiere 3D Secure**: la página abre la verificación de Clip en un marco; al terminar, pide `/estado` y el servidor consulta a Clip.
   - **Sin respuesta o error de red**: la fila pasa a `verificando` y no se permite otro cobro. El aviso de Clip o la consulta posterior la resuelven.
5. Estados finales: `pagado`, `cancelado` (el cliente abandona de forma explícita) o `vencido` (60 minutos sin pago). Antes de cerrar un pedido que tuvo un intento de cobro, el servidor consulta a Clip.
6. El correo se envía una sola vez por pedido, al pasar a `pagado`. Si el correo falla, el pedido sigue `pagado` y el error queda en la columna Notas.

La redirección o lo que diga el navegador nunca cambia un estado: solo lo hace una consulta del servidor a Clip.

### Cotizaciones con imagen

- Formulario con nombre, contacto (teléfono o correo), mensaje y una imagen. Etiquetas, errores y estado anunciados para lectores de pantalla.
- El navegador reduce la foto antes de subirla para que la subida sea rápida en celular. El servidor no confía en eso.
- Servidor: máximo 8 MB; solo JPEG, PNG o WebP comprobados por el contenido real del archivo, no por la extensión; límite de dimensiones. `sharp` rota según la orientación, quita metadatos (incluida la ubicación), limita el lado mayor a 1600 px y baja la calidad hasta quedar en ~300 KB como JPEG.
- El archivo se guarda en la carpeta privada de Drive con el folio como nombre. La fila lleva el enlace, que solo abre el propietario.
- Límites: 3 cotizaciones por visitante por hora, tope global diario configurable y un campo trampa contra bots.
- Correo al propietario con el resumen y el enlace directo a la fila.

### Correo

Gmail por SMTP con contraseña de aplicación, mediante `nodemailer`. Sin servicio nuevo. El destinatario se configura por variable de entorno.

### Frontend y experiencia

Se trabaja con la skill **impeccable** sobre la identidad actual (rosa y salvia, `assets/styles.css`, `design.md`).

- Indicador de carrito en la navegación; botón "Agregar al carrito" en tarjetas y fichas; páginas `carrito.html` y de resultado del pedido; página o sección de cotización con foto.
- Transiciones entre páginas con la API de View Transitions del navegador, como mejora progresiva: donde no existe, la navegación es la normal. Entradas sutiles al hacer scroll. Todo movimiento dentro de `prefers-reduced-motion: no-preference`.
- Accesibilidad: contraste de los tokens de `design.md`, orden de teclado, foco visible, etiquetas y mensajes de error asociados a cada campo.
- Rendimiento: sin framework ni bibliotecas de interfaz. El SDK de Clip se carga solo en la página de pago.
- Las páginas nuevas se generan desde `scripts/build.cjs` y entran a `deploy-manifest.json`. `server/` queda excluido de Pages.
- El aviso de privacidad se actualiza: ahora se guardan dirección, contacto e imágenes, y el pago lo procesa Clip.
- La analítica registra una compra solo después de la verificación del servidor.

### Seguridad

- Secretos solo en variables de entorno; en Cloud Run, desde Secret Manager. `.env` ignorado; `.env.example` sin valores. Se corrige el `*.json` de `.gitignore`, que es demasiado amplio.
- Validación estricta de cada entrada: tipos, longitudes, listas cerradas, tamaño máximo del cuerpo.
- CORS limitado al dominio del sitio y al entorno local.
- La llave del pedido (HMAC) impide consultar o pagar pedidos ajenos.
- Límites de uso por visitante en pedidos y cotizaciones.
- Los registros del servidor no incluyen datos personales, tokens ni URLs de aviso.

### Pruebas

- Unitarias con `node --test` para cada ruta, con Google, Clip, Drive y correo simulados: totales, validaciones, cada transición de estado, doble aviso, respuesta perdida, límites de uso, imágenes inválidas.
- Locales de extremo a extremo con el servidor en el equipo y el sitio en `localhost:4173`.
- Con la llave real del propietario: lectura de `Catalogo` y escritura en pestañas de prueba.
- Con credenciales de prueba de Clip: cobro aprobado, rechazado y con 3D Secure, usando las tarjetas de prueba.
- Las pruebas actuales siguen pasando.

### Despliegue

`server/Dockerfile` y una guía paso a paso en `docs/`. El cambio de permisos de la hoja se hace al publicar la versión nueva del sitio, no antes: el sitio publicado hoy depende de la lectura pública.

## Variables de entorno

| Variable | Para qué |
| --- | --- |
| `GOOGLE_SERVICE_ACCOUNT_JSON` o `GOOGLE_SERVICE_ACCOUNT_PATH` | Acceso a la hoja |
| `SHEET_ID`, `SHEET_TAB_CATALOGO`, `SHEET_TAB_ENVIO`, `SHEET_TAB_PEDIDOS`, `SHEET_TAB_COTIZACIONES` | Archivo y pestañas |
| `IVA_RATE` | Tasa de IVA, 0.16 por defecto |
| `DRIVE_FOLDER_ID` | Carpeta de fotos |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN` | Subida a Drive a nombre del propietario |
| `CLIP_API_KEY`, `CLIP_API_SECRET` | Cobro y consulta en Clip |
| `APP_SECRET` | Firma de llaves de pedido y URLs de aviso |
| `SMTP_USER`, `SMTP_PASS`, `NOTIFY_EMAIL` | Correo de aviso |
| `ALLOWED_ORIGINS`, `PUBLIC_API_URL`, `TASKS_SECRET`, `PORT` | Operación |

## Decisiones tomadas por Claude (revísalas)

- Checkout Transparente en lugar del enlace redireccionado.
- Fila `pendiente` antes del pago, con estados `pendiente`, `verificando`, `pagado`, `cancelado`, `vencido`.
- Solo `Disponible = Sí` se puede pagar en línea.
- Drive con autorización única del propietario, tras probar primero la cuenta de servicio.
- Correo por Gmail con contraseña de aplicación.
- Supabase, panel, n8n y WhatsApp se quedan como están.
- El navegador ya no lee Google directamente.

## Resuelto con el propietario el 16 de noviembre

- Envío por zonas con tarifa fija en la pestaña `Envio` (valores arriba).
- Precio de la hoja sin IVA; el sitio suma 16 %.
- Aprobadas las demás decisiones de la sección anterior, incluida la fila `pendiente` en `Pedidos`.

Decisiones de Claude derivadas de eso, para revisar: el envío no lleva IVA adicional; las siete alcaldías no nombradas van en 300; el Estado de México queda fuera del cobro en línea; un precio sin `Modalidad` se trata como final. La forma de facturar y desglosar el IVA debe confirmarla el contador del negocio.

## Por confirmar con credenciales de prueba de Clip

- Esquema de autorización exacto de `POST /payments` y `GET /payments/{id}` en el flujo con SDK.
- Forma real de las respuestas (estados, recibo, acción pendiente de 3D Secure) y del aviso.
- Si existe una referencia propia del comercio o una llave de idempotencia en el cobro.

## Lo que queda al constructor

Nombres internos de módulos, forma exacta de los mensajes de error, textos de la interfaz, detalle visual de las páginas nuevas (con impeccable) y el orden fino de las tareas dentro de cada fase.
