# Mejoras de la auditoría · 21 de octubre de 2026

Implementación local aprobada. No se ha publicado el sitio ni aplicado estas migraciones en el proyecto remoto. Se conservan HTML/JavaScript, Sheets, rutas, fotografías, consentimiento y WhatsApp. No hay dependencias nuevas, carrito ni pagos en línea.

## Qué cambió

| Bloque | Archivos fuente principales | Resultado |
| --- | --- | --- |
| Catálogo y conversión | `assets/core.js`, `assets/catalog-view.js`, `assets/live-catalog.js`, `assets/product.js` | Búsqueda sin distinción de acentos; campañas y marca conservadas tras cargar Sheets y cambiar variantes; consulta con timeout y botón para recargar si falla. |
| Rendimiento y consistencia | Los anteriores, `scripts/build.cjs`, `assets/styles.css` | Una sola tarjeta para HTML estático y catálogo dinámico; fotografías Cloudinary sin firma con entrega responsive 400/800/1200 y miniaturas 200; originales intactos. Títulos h2 en catálogo, h3 en inicio; controles de cookies de 44 px. |
| Integridad administrativa | `supabase/migrations/20261021000100_operation_hardening.sql` | Segundo factor para verificar o anular movimientos; intención original inmutable para detectar reintentos distintos. No se reescriben migraciones aplicadas. |
| Recepción web opcional | `supabase/migrations/20261021000200_web_requests.sql`, `supabase/functions/web-requests/`, `assets/order.js` | Guardado consentido de una solicitud para revisión, independiente de enviar WhatsApp. Desactivado por defecto. |
| Panel privado | `gestion.html`, `assets/gestion.js` | Configuración TOTP, bandeja web paginada y revisión humana. Permanecen fuera del paquete público. |
| Automatización | `automations/n8n/workflows/03-web-solicitudes-manual.json` | Prepara solicitudes web sin WhatsApp Cloud API ni Meta. Manual, inactivo, sin credenciales ni envíos automáticos. |
| Privacidad y documentación | `scripts/privacy.cjs`, este documento, guía del panel | El aviso describe la persistencia únicamente si se activa. No se guardan fotografías, nombres de archivo ni datos del formulario en analítica. |

Los HTML y `assets/config.js`, `main.js`, `catalogo.js` y `data/build-state.json` se regeneran desde plantillas y fuentes. No mantenerlos manualmente. La copia del editor de funciones se genera aparte con `node scripts/build-web-function.cjs`.

Se mantiene la identidad editorial actual. Se reduce el espacio del encabezado y del inicio de la sección del catálogo para mostrar antes los productos, sin cambiar las otras páginas. La simplificación se concentra en componentes y reglas compartidas: no se hace una limpieza masiva de CSS que arriesgue las vistas existentes. Las ocasiones sin productos siguen ofreciendo personalización, sin inventar etiquetas ni disponibilidad.

## Activación segura, por orden

### 1. Respaldo y segundo factor

Conserva un respaldo de la base antes de migrar. Actualiza primero el panel **privado** y entra con tu cuenta habitual. Abre «Segundo factor», pulsa «Configurar autenticador», escanea el QR en tu aplicación de autenticación y confirma sus seis dígitos. La clave de configuración se muestra solo durante este paso, no se guarda por el panel ni se registra en logs. Si cancelas, se retira únicamente el factor no verificado que acabas de crear. Una configuración sin terminar se reemplaza al reanudar; nunca se elimina automáticamente un factor verificado.

Cierra sesión y comprueba que puedes volver a entrar con contraseña y código. No compartas QR, clave TOTP ni códigos. La recuperación de un factor perdido se gestiona desde una cuenta propietaria de Supabase; el panel no ofrece un bypass.

Aplica después **solo la migración nueva** `20261021000100_operation_hardening.sql` en SQL Editor. No repitas las primeras tres migraciones. AAL1 conserva lectura y operación diaria; verificar/anular pagos exige administrador activo y JWT AAL2, tanto en UI como en base. Este refuerzo no obliga a todos los operadores a usar MFA ni certifica la configuración actual de Auth.

Los pedidos históricos siguen accesibles. Si se reintenta una clave anterior a esta migración, no se conoce su intención original y la operación se rechaza: revisar el listado antes de crear otra. Para claves nuevas, el contenido original se compara independientemente de modificaciones posteriores al pedido. Un error no autoriza crear inmediatamente una clave distinta.

### 2. Tabla y función de solicitudes web

Aplica `20261021000200_web_requests.sql`. No habilita acceso anónimo a tablas: la Edge Function valida y usa operaciones internas exclusivas del servidor. El panel solo puede leer y actualizar estado de revisión y vínculo al pedido; no puede reescribir contenido original. Las consultas web no crean clientes, pedidos, pagos o disponibilidad garantizada.

Para configurar sin instalar herramientas, genera la copia:

```powershell
node scripts/build-web-function.cjs
```

En Supabase crea una **función nueva** con slug `web-requests` y pega **todo** `supabase/web-requests-dashboard.ts`. No sustituyas `hyper-api` / `whatsapp-webhook`. Desactiva la verificación JWT heredada solo en esta función: el acceso público de recepción es intencional, con validación y cuotas; las operaciones de n8n requieren su token privado. No cambies la autenticación del resto del proyecto.

Alternativamente, con Supabase CLI ya instalado, desde la raíz: `supabase functions deploy web-requests --project-ref TU_PROJECT_REF --no-verify-jwt`. La entrada importa las reglas compartidas del repositorio; no copiar únicamente `index.ts` en el editor. La copia autocontenida evita esas importaciones y tiene prueba de equivalencia.

Configura **en Secrets del servidor**, nunca en Git ni en el navegador:

| Variable | Uso |
| --- | --- |
| `WEB_ALLOWED_ORIGIN` | Origen HTTPS exacto del sitio, sin barra final. Un origen a la vez. |
| `CATALOG_SHEET_ID`, `CATALOG_SHEET_GID` | La misma hoja pública del catálogo y su pestaña; no es una nueva fuente. |
| `WEB_IP_HASH_SALT` | Valor aleatorio privado de al menos 32 bytes para anonimizar el identificador técnico de cuota. |
| `N8N_WEB_INBOX_TOKEN` | Token aleatorio privado distinto del token de la bandeja WhatsApp. |
| `WEB_REQUESTS_DB_SECRET` | Opcional si Supabase ya inyecta `SUPABASE_SECRET_KEYS.default` o la clave de servidor heredada. Nunca usar publishable key para esta función. |

`SUPABASE_URL` lo inyecta Supabase. La clave de servidor tiene privilegios elevados: permanece exclusivamente en la función. `web-requests` no necesita permisos de Meta, billing de WhatsApp ni tokens de mensajes.

### 3. Probar antes de conectar el sitio

En un proyecto de pruebas, con datos sintéticos, comprobar:

- Sin personal activo no se leen solicitudes; anónimo no lee ni inserta directamente.
- AAL1 no verifica movimientos, AAL2 sí para administrador activo; operador sigue sin verificar.
- Guardado 201; reintento idéntico 200 con la misma referencia; contenido diferente 409.
- La referencia permanece si hubo timeout. Revisar bandeja antes de descartar un intento incierto.
- Producto retirado / «No» no se admite; variante inexistente no se admite; precio y nombre proceden de Sheets en servidor. Sheets caído devuelve 503, sin usar respaldo para autorizar nuevas solicitudes.
- Un recibo anterior válido se devuelve sin depender de que Sheets continúe disponible. Sigue sin confirmar venta ni disponibilidad actual.
- Guardado sin consentimiento bloqueado; foto permanece local; fallo del guardado deja WhatsApp utilizable.
- «Marcar como revisada» no crea pedido ni modifica pagos.

La función aplica límite de 16 KB y validación estricta. Cuotas compartidas en PostgreSQL: 10 intentos válidos por identificador de conexión / 10 minutos y 200 globales / 10 minutos, antes de Sheets; también limita inserciones. Las cabeceras de IP dependen del proxy de Supabase; el límite global sigue aplicando ante IP distribuidas o falsificadas. Un hash de IP sigue siendo un identificador técnico, no una garantía de anonimato. Contadores antiguos se purgan tras dos días durante una inserción válida.

CORS y el campo trampa no autentican clientes ni eliminan ataques automatizados. Esta fase no incorpora CAPTCHA ni WAF, y las cuotas de aplicación no evitan que el proveedor contabilice invocaciones rechazadas. Supervisar límites de Supabase Free y ajustar según tráfico real; ante abuso, mantener desactivado el guardado y atender WhatsApp. No habilitar facturación o servicios nuevos automáticamente.

La retención de solicitudes se revisa manualmente por el responsable; no hay borrado automático de datos personales, exportación ni política legal de plazos configurada en la base. Evita datos sensibles en dedicatorias. La guía y el aviso deben revisarse cuando se concrete región y tratamiento operativo.

### 4. Habilitar el formulario y n8n

Solo tras probar y autorizar el despliegue, completar `site.config.json`:

```json
"webRequests": {
  "enabled": true,
  "endpoint": "https://TU_PROYECTO.supabase.co/functions/v1/web-requests"
}
```

La URL es pública, no necesita clave API en el navegador. Generar con `node scripts/build.cjs`, ejecutar pruebas y comprobación de release y publicar únicamente el paquete comercial. El aviso se regenera para explicar el guardado. El cliente puede guardar explícitamente con consentimiento o continuar solo por WhatsApp. Un fallo no marca la solicitud como recibida. Tras enviar un intento, los reintentos conservan cuerpo y clave; editar crea una nueva referencia y avisa que no modifica la anterior. Los intentos no persisten después de recargar: conservar referencia y revisar bandeja si el resultado fue incierto.

Importa `03-web-solicitudes-manual.json` en n8n. Cambia la URL del nodo «Configuración» y asigna a ambos nodos HTTP una credencial Header Auth llamada `x-inbox-token`, cuyo valor sea `N8N_WEB_INBOX_TOKEN`. No pegarlo en nodos Code ni exportaciones. Ejecutar manualmente; lote vacío detiene el flujo. Solo cambia `received` a `review_ready`; no confirma pedido ni pago. Una computadora con n8n apagado no impide guardar en Supabase. No se añadió un horario automático.

### 5. Publicación y reversión

El manifiesto público y Pages siguen excluyendo `gestion.html`, `assets/gestion*`, `supabase/`, `automations/`, pruebas y documentación. El panel se sirve localmente o en un alojamiento privado separado. El noindex no reemplaza autenticación ni el control de acceso del alojamiento.

Para desactivar la recepción, cambiar `enabled` a `false`, regenerar y desplegar el sitio; si existe abuso, retirar/desactivar también la función pública. No borrar solicitudes para revertir. La migración de MFA no se revierte quitando controles; mantener el panel actualizado y recuperar el autenticador mediante el propietario del proyecto.

## Validación local y límites de lo comprobado

```powershell
node scripts/build-web-function.cjs
node scripts/build.cjs
node --test tests/*.test.cjs
$env:FLORIST_PGLITE_PATH = Join-Path (Get-Location) 'artifacts/backend-test-runtime/package/dist/index.cjs'
node scripts/test-backend.cjs
node scripts/check-release.cjs
```

PGlite es el runtime de pruebas ya existente, no una dependencia del sitio. Las pruebas no aplican SQL al proyecto remoto. El SDK/HTTP se valida con API ficticia; SQL con PostgreSQL embebido. Faltan confirmar en Supabase real el despliegue Deno, secretos, MFA real, correo, región, respaldo y concurrencia con conexiones múltiples. No se han certificado Core Web Vitals con datos de campo.

Resultado de esta entrega: 94 pruebas JavaScript y 103 comprobaciones SQL aprobadas; generación y revisión de release correctas. Catálogo y resumen sin desbordamiento horizontal a viewports 320, 390, 768 y 1440; controles de preferencias de 44 px. En navegador se comprobó búsqueda «orquídea», precios ascendentes/descendentes, conservación de UTM y marca tras Sheets y resumen codificado para WhatsApp, sin enviar mensajes. Las variantes se prueban con fixtures sintéticas, porque el catálogo actual no define variantes reales. Revisión de 130 archivos de texto sin coincidencias de claves privadas, tokens o configuración privada según los patrones revisados; no constituye un análisis completo del historial de Git ni de datos personales por clasificación automática.

Medición puntual de una fotografía real: original 5,572,490 bytes; entrega Cloudinary `f_auto,q_auto,c_limit,w_800`, respuesta HEAD 200 con `image/jpeg`, 119,948 bytes (aproximadamente 97.8 % menos). No es una medición de LCP ni representa todas las fotos. Las transformaciones usan la cuenta Cloudinary existente y sus cuotas; no se añade servicio de pago. URLs firmadas u otros proveedores se conservan sin transformaciones.

## Pendiente operativo

Activar y validar en Supabase con las cuentas reales, revisar configuración de alojamiento privado y encabezados de seguridad compatibles con los proveedores, supervisar cuotas y acordar retención. La publicación sigue siendo una fase separada. `docs/REVISION-CONTRATOS-API.md` conserva el diagnóstico previo; este documento describe la implementación actual.
