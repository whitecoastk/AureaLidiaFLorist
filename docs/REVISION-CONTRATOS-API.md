# Revisión de contratos de API y propuesta para solicitudes web

Estado: diagnóstico y propuesta. No implementa endpoints, migraciones, cambios del formulario ni despliegues.

Método: criterios de `api-and-interface-design`, instalada desde `addyosmani/agent-skills`, revisión `aeac41d4d005999432bb7312f7ff06383a91d59d`. Se revisaron el formulario público, las operaciones del panel, las migraciones de operaciones/bandeja y el receptor opcional. No es una auditoría completa de seguridad ni una prueba de producción.

## Resultado principal

Conservar HTML/JavaScript, el generador estático, Google Sheets y WhatsApp. Añadir una entrada específica para solicitudes web en Supabase; no exponer la RPC administrativa ni reutilizar el receptor firmado de Meta o el token privado de n8n como credenciales del navegador.

## Hallazgos en los contratos existentes

| Prioridad | Evidencia | Implicación y acción propuesta |
| --- | --- | --- |
| Alta antes de conectar la web | `assets/order.js` crea una referencia `AL-…` local y abre WhatsApp; no guarda la solicitud. | Definir qué significa «guardada», «pendiente» y «confirmada». Un clic de WhatsApp o una referencia local no prueban recepción ni venta. |
| Alta para nuevos endpoints; corregir también el contrato administrativo | `create_manual_order` usa clave única y creación transaccional, pero devuelve el ID previo si se repite la clave, sin comparar cliente, partidas, marca, origen o envío. | Protege contra duplicados, pero no detecta reutilizar una clave con contenido distinto. Diseñar comparación del contenido original normalizado, conservado de forma inmutable; nunca comparar contra el pedido mutable actual. Añadir corrección mediante migración nueva, no editar las ya aplicadas. |
| Alta | En el formulario, `requestId` se conserva al volver atrás y modificar campos. | Una nueva API con comparación de contenido no puede reutilizar silenciosamente esa referencia con contenido distinto. Congelar la solicitud enviada; si se edita después, crear una nueva intención/referencia o definir una operación explícita de modificación. |
| Media | El webhook usa mensajes de error en texto y las operaciones administrativas usan errores de PostgREST. | Definir códigos estables para el nuevo límite público. Mantener los contratos existentes mientras tengan consumidores; no renombrar todos los errores ni estados de la base por uniformidad. |
| Media | Los intentos de creación y pago del panel se guardan en memoria durante la sesión. | El mismo intento se conserva al reintentar en esa sesión, pero no tras una recarga. Antes de uso diario, definir recuperación segura del resultado incierto; no guardar datos personales o claves de sesión sin una decisión específica. |

## Contrato propuesto para la siguiente fase

### Entrada

`POST /functions/v1/web-requests`, función independiente del receptor de WhatsApp. Es una propuesta de nombre, no una URL desplegada.

- `Idempotency-Key`: UUID creado una sola vez para la intención enviada y conservado en sus reintentos. No es una contraseña ni una protección contra spam.
- JSON con lista explícita de campos permitidos. Rechazar campos desconocidos que puedan cambiar permisos/estados o totales.
- Referencia de solicitud; tipo catálogo/personalizado; ID de producto y variante cuando corresponda; presupuesto en centavos MXN; fecha; franja; región, colonia, municipio/alcaldía y CP; dedicatoria; preferencias e instrucciones opcionales; indicador de foto por adjuntar.
- No exigir nombre, correo, teléfono ni dirección completa para guardar la solicitud inicial si el flujo comercial todavía no los requiere. Es una solicitud sin identidad verificada; asociar un cliente posteriormente desde el panel.
- Aceptación explícita y versión de las condiciones aplicables al nuevo guardado. La aceptación actual del flujo WhatsApp no demuestra por sí sola que el aviso cubra la nueva persistencia.
- No aceptar archivos, URL de blobs locales ni nombres/rutas del archivo como prueba de carga. La fotografía sigue adjuntándose manualmente en WhatsApp.
- Los precios, nombres de producto, publicación, disponibilidad y variantes enviados por el navegador no son una fuente autoritativa. Resolver/verificar con el catálogo de Sheets en el servidor; si no puede consultarse o el arreglo no está disponible, devolver un error explícito o pedir revisión según la política que se documente. Nunca confirmar precio ni stock basándose solo en el navegador.

### Salida y reintentos

- `201`: solicitud persistida, con ID, referencia y estado `received`. No significa pedido aceptado ni pago verificado.
- `200`: repetición válida de la misma intención; devuelve la misma solicitud, sin registros adicionales.
- `409`: misma clave con contenido distinto, o intento simultáneo pendiente si se elige una respuesta inmediata. Usar códigos distintos para ambas causas.
- `400` / `422`: JSON inválido / campos inválidos, con códigos de error y campos afectados, sin reflejar valores personales.
- `413`: cuerpo demasiado grande; `429`: límite de solicitudes, con orientación de reintento.
- `503`: servicio no disponible. Un timeout no demuestra que no se guardó: conservar la intención y permitir reintentar con la misma clave.

Formato de error propuesto: `{ "error": { "code": "VALIDATION_ERROR", "message": "Revisa los campos señalados.", "fields": [] } }`. Los códigos y estados de esta propuesta se fijarán en el contrato definitivo antes de implementarlo.

La operación debe reclamar la clave y persistir la solicitud de forma atómica con una restricción única. Comparar el contenido normalizado por el servidor y conservar esa huella original. Definir retención de claves acorde con los reintentos permitidos y retención de datos; no borrar registros ni claves automáticamente en esta fase.

## Separación y protección

- Nueva tabla privada de solicitudes web; no forzar mensajes web a `whatsapp_inquiries`, que exige identificadores propios de WhatsApp.
- Anónimos no pueden listar solicitudes ni acceder a clientes, pedidos o pagos. La recepción pública debe validar/proteger cada inserción. CORS por sí solo no autentica ni impide abuso desde otros clientes.
- Límites de cuerpo/campos, control de frecuencia compartido entre instancias y mecanismo contra abuso apropiado antes de publicar. No introducir un servicio de pago sin autorización.
- El navegador nunca recibe una clave de servidor ni el token de bandeja n8n. n8n tiene acceso limitado a operaciones concretas; no acceso general a pagos o roles.
- Guardar en Supabase antes de depender del n8n local. Una computadora apagada no debe impedir que la web reciba solicitudes. La automatización procesa lotes limitados y repite sin duplicar acciones.
- No registrar dedicatorias, teléfonos o contenido de formularios en analítica o logs de diagnóstico. Un error operativo no debe exponer secretos.
- Mantener WhatsApp como cierre. Si falla el guardado, permitir continuar por WhatsApp con un aviso honesto de que no se confirmó el registro web. Definir y probar la apertura móvil para evitar bloqueos de ventanas tras operaciones asíncronas.

## Orden de implementación y aceptación

1. Revisar y acordar este contrato, campos mínimos, política ante fallos de Sheets y estados visibles.
2. Revisar el código del PR existente con atención a los hallazgos anteriores, antes de promover el backend a producción.
3. Crear migración nueva y pruebas: clave repetida igual/distinta, rollback, concurrencia y permisos anónimo/personal.
4. Implementar función pública protegida y probar validación, límites, catálogo no disponible, timeout y reintentos. Sin activar la página todavía.
5. Conectar el formulario preservando campos, referencia, accesibilidad, foto manual y enlace WhatsApp. Probar móvil y errores.
6. Añadir bandeja web al panel y operaciones acotadas para n8n. Los estados de automatización/revisión no son estados comerciales de pago o entrega.
7. Validar en Supabase real con roles y datos sintéticos; revisar privacidad y respaldo. Publicar únicamente tras autorización para esa fase.

Esta revisión se basa en lectura de código y diseño de interfaces; no modifica el código de producción ni vuelve a certificar las pruebas informadas de etapas anteriores.
