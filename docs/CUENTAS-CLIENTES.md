# Cuentas de clientes: cómo encenderlas, cuidarlas y apagarlas

Estado al 31 de diciembre de 2026: **encendidas en el servidor y en el sitio**, solo con código por correo; el botón de Google no está configurado. Para quitarlas, sigue «Apagarlas». Nadie necesita una cuenta para comprar, ni antes ni después de encenderlas.

## Qué puede hacer el cliente

- Entrar sin contraseña: con un código de 6 números que llega a su correo o, si lo configuras, con el botón de Google.
- Ver los pedidos pagados en línea con ese mismo correo y volver a pedirlos. El carrito usa siempre los precios de hoy y avisa si algo ya no se vende.
- Guardar hasta 10 direcciones y elegirlas al pagar. Quien no ha entrado ve en su pedido «¿Ya tienes cuenta?» con el botón «Iniciar sesión», que lo regresa a su pedido. Puede ignorarlo y comprar sin entrar, aunque su correo tenga cuenta: el pedido aparecerá en ella de todos modos.
- Guardar hasta 20 fechas importantes y decir si quiere un recordatorio.
- Cerrar sesión, también en todos sus dispositivos, y eliminar su cuenta.

**Los recordatorios todavía no se envían.** Solo se guarda la preferencia, y la página lo dice.

## Verlas en tu computadora, sin configurar nada

En dos terminales, desde la carpeta del proyecto:

```powershell
node server/dev/demo.mjs --cuentas
```

```powershell
node scripts/preview-store.cjs --cuentas
```

Abre http://127.0.0.1:4173 y entra en «Mi cuenta». Los códigos no se envían: aparecen en http://127.0.0.1:8787/dev/correos. El botón de Google es simulado y todo se borra al cerrar. Al terminar, cierra ambas con Ctrl+C.

La demostración usa su propia copia del sitio, así que puedes correr las demás órdenes de esta guía con ella abierta. Si una de las dos dice que ya está abierta o que el puerto está en uso, es que sigue corriendo en otra terminal: úsala ahí o ciérrala antes de abrir otra.

## Probarlas con un correo de verdad, antes de publicarlas

Cuando ya hiciste el paso 1 (base de datos) y tu `.env` tiene el correo de la tienda, puedes probarlas tú sin que las vea nadie más:

```powershell
node server/dev/cuentas-reales.mjs "<ruta del .env>"
```

Cuando diga «Vista local», abre http://127.0.0.1:4174/cuenta.html y entra con tu correo. Aquí todo es real: el código llega por correo y la cuenta se guarda en la base de datos de la tienda. Los pedidos y los pagos están apagados, así que la prueba no puede crear un pedido ni un cobro: al final del formulario verás «Por ahora no podemos recibir tu pedido en línea». Para probar una compra completa, con tarjetas simuladas, usa la demostración de arriba (4173). El botón de Google no aparece. Solo funciona en esta computadora y puede estar abierta junto con la demostración. Al terminar, elimina la cuenta de prueba desde «Eliminar mi cuenta» y cierra con Ctrl+C.

## Lo que tienes que decidir antes

1. **Desde qué correo salen los códigos.** El cliente ve esa dirección. Con tu Gmail funciona, pero uno de tu dominio, como `pedidos@aurealidiaflorist.com`, da más confianza y es menos probable que acabe en spam.
2. **Si quieres el botón de Google.** Es opcional. Sin él, todos entran con código.
3. **Si estás de acuerdo con el aviso de privacidad.** Al encender las cuentas se agrega la sección «Cuentas de clientes». Léela antes en la demostración, en http://127.0.0.1:4173/privacidad.html. El texto está en `scripts/privacy.cjs`. No es una revisión legal.

## Encenderlas

El orden importa: primero el servidor y al final el sitio. Así nadie ve «Mi cuenta» antes de que funcione.

**No dejes pasar tiempo entre el paso 4 y publicar el sitio.** Desde que publicas el servidor, quien compra recibe un correo con un botón a `mi-pedido.html`. Si esa página todavía no está publicada en aurealidiaflorist.com, el botón lleva a «Página no encontrada».

En las órdenes, cambia `<ruta del .env>` por la ruta completa de tu archivo, sin los signos `<` y `>`.

### 1. Base de datos

Las cuentas se guardan en Firestore, dentro del mismo proyecto de Google Cloud que ya usa la tienda (`faurea-lidia`). No hay que abrir otra cuenta ni guardar otra llave. Una sola vez:

```powershell
node scripts/cloud-run.mjs cuentas "<ruta del .env>"
```

Activa Firestore, crea la base protegida contra borrado y le da permiso a la tienda. **La ubicación de la base no se puede cambiar después**; queda en `us-central1`, igual que el servidor.

### 2. Correo de tu dominio (recomendado)

1. Contrata Google Workspace Business Starter para `aurealidiaflorist.com` y crea un usuario, por ejemplo `pedidos@`.
2. Sigue el asistente de Google para comprobar el dominio y activar el correo. Pide agregar registros donde administras el dominio: **agrégalos sin borrar los que ya existen**, porque de ellos depende la página.
3. En la consola de administración de Workspace activa la autenticación del correo (DKIM).
4. En ese usuario activa la verificación en dos pasos y crea una contraseña de aplicación.
5. En tu `.env` cambia `SMTP_USER` y `SMTP_PASS` por los nuevos. `NOTIFY_EMAIL` puede seguir igual.
6. Comprueba que sale bien:

```powershell
node scripts/cloud-run.mjs probar-correo "<ruta del .env>"
```

Con este cambio, también tus avisos y las confirmaciones de pedido saldrán de la nueva dirección.

### 3. Botón de Google (opcional)

En Google Cloud Console, con el proyecto `faurea-lidia` elegido, abre «Google Auth Platform» (antes «Pantalla de consentimiento»). Los nombres de los menús pueden variar.

1. **Marca:** nombre «Áurea Lidia», un correo de contacto, página principal `https://aurealidiaflorist.com` y aviso de privacidad `https://aurealidiaflorist.com/privacidad.html`.
2. **Público:** externo y publicado («En producción»). Si ya lo hiciste para guardar las fotos en Drive, es la misma pantalla: no la cambies.
3. **Clientes → Crear cliente → Aplicación web.** En «Orígenes autorizados de JavaScript» agrega `https://aurealidiaflorist.com` y `https://www.aurealidiaflorist.com`. Deja vacías las direcciones de redireccionamiento.
4. Copia el **ID de cliente**, que termina en `.apps.googleusercontent.com`. No es secreto. La tienda no usa el «secreto de cliente»: no lo copies a ningún lado.

La tienda solo pide el correo. Para que Google muestre tu nombre y tu logotipo al entrar, puede pedirte que verifiques la marca.

### 4. Servidor

En tu `.env`:

```
ACCOUNTS_ENABLED=si
GOOGLE_SIGNIN_CLIENT_ID=<el ID del paso 3, o vacío>
```

Después:

```powershell
node scripts/cloud-run.mjs preparar "<ruta del .env>"
```

```powershell
node scripts/cloud-run.mjs publicar "<ruta del .env>"
```

Debe decir «Cuentas de clientes: ENCENDIDAS». Si falta algo, se detiene y explica qué, sin publicar.

### 5. Sitio

En `site.config.json`, con el mismo ID que pusiste en el servidor o vacío (`""`):

```
"accounts": {"enabled": true, "googleClientId": "<el mismo ID>"}
```

Después genera el sitio, corre las pruebas y publícalo como siempre:

```powershell
node scripts/build.cjs
```

```powershell
node --test tests/*.test.cjs
```

### 6. Pruébalo tú primero

Con tu propio correo: pide un código, entra, guarda una dirección, revisa que aparezca al hacer un pedido, cierra sesión y vuelve a entrar con Google. Después elimina la cuenta. Prueba también con un correo que no sea de Gmail, por ejemplo Outlook, y mira si el código cayó en spam.

## Cuánto cuesta

| Concepto | Costo |
| --- | --- |
| Base de datos (Firestore) | $0 dentro del límite gratuito: 50,000 lecturas, 20,000 escrituras y 20,000 borrados al día, y 1 GB guardado. Una tienda de este tamaño queda muy por debajo |
| Botón de Google | $0 |
| Correo con tu Gmail | $0 |
| Correo de tu dominio (Workspace) | Entre $140 y $170 MXN al mes por usuario, más impuestos, según el plan. Revisa el [precio vigente](https://workspace.google.com/pricing?hl=es-MX) |

El proyecto necesita facturación activa, igual que el servidor de la tienda.

## Día a día

No hay contraseñas que recuperar ni usuarios que dar de alta. La base se limpia sola de códigos y sesiones vencidas.

| Situación | Qué hacer |
| --- | --- |
| «No me llega el código» | Pídele revisar spam y que el correo esté bien escrito. Son 3 códigos cada 15 minutos por correo. Mientras tanto puede comprar sin cuenta |
| «No veo mi pedido» | Solo aparecen los pagados en línea con ese mismo correo, no los de WhatsApp. Si lo escribió mal al comprar y compruebas que el pedido es suyo, corrígelo en la columna del correo en `Pedidos` |
| «Quiero que borren mis datos» | La cuenta la elimina la persona en «Mi cuenta» → «Eliminar mi cuenta». Los pedidos siguen en la hoja; atiende esa parte como indica `docs/PRIVACIDAD.md` |
| «Ya no podemos enviar más códigos» | Se llegó a 150 códigos en un día. Las compras siguen funcionando. Si no hubo tantos clientes, alguien está abusando: apaga las cuentas y pide revisarlo |
| «No pudimos consultar tus pedidos» | La hoja no respondió. Revisa la última celda que cambiaste en `Pedidos` |

Gmail permite unos 500 correos al día en una cuenta personal y unos 2,000 en Workspace. Códigos, confirmaciones y avisos cuentan juntos; el tope de 150 códigos deja espacio para los pedidos.

## Apagarlas

Al revés: primero el sitio y después el servidor.

1. En `site.config.json` pon `"enabled": false`, ejecuta `node scripts/build.cjs` y publica el sitio. Desaparecen el enlace, la página y la sección del aviso de privacidad.
2. En tu `.env` pon `ACCOUNTS_ENABLED=no` y corre `node scripts/cloud-run.mjs publicar "<ruta del .env>"`.

Las compras y los pedidos no cambian. **Apagarlas no borra lo guardado:** si las vuelves a encender, cada quien encuentra su cuenta. Si las apagas para siempre, borra también esos datos: en Google Cloud Console → Firestore, elimina las colecciones que empiezan con `tienda_`. Eso no se puede deshacer.

## Cómo está protegido

- En la base no hay contraseñas. De los códigos y las sesiones solo se guarda una huella, que no sirve para entrar.
- El código vence en 10 minutos, permite 5 intentos y sirve una vez.
- La sesión dura 12 horas y se cierra con la pestaña, o 30 días si la persona marca «Mantener mi sesión».
- El navegador nunca habla con la base ni con la hoja: solo con el servidor, que entrega a cada quien lo suyo.
- El pedido no avisa si un correo ya tiene cuenta. Ese aviso dejaría que cualquiera escribiera el correo de otra persona para saber si es cliente.
- La cuenta no muestra teléfono, dirección ni dedicatoria de los pedidos, por si alguien escribió mal su correo al comprar.

**Por qué Firestore y no Supabase.** El plan gratuito de Supabase pausa la base tras una semana sin uso y el de pago empieza en US$25 al mes. Firestore no se pausa, usa el proyecto y la llave que ya tienes y es gratis a esta escala. El código que guarda los datos está en un solo archivo, `server/src/documents.mjs`, por si un día conviene cambiar.

## Lo que falta comprobar con servicios reales

El 26 de diciembre de 2026 el propietario creó la base de datos, entró con un código que llegó por correo y guardó una dirección, todo con servicios reales. El 31 de diciembre comprobó que un pedido real se ve en `mi-pedido.html`. Falta confirmar:

1. que se puede entrar desde la página publicada;
2. que «Eliminar mi cuenta» funciona con la base real;
3. que el botón de Google aparece en la página publicada y deja entrar, si decides usarlo;
4. que los códigos llegan a Gmail y a Outlook sin caer en spam.

Fuentes: [límites gratuitos de Firestore](https://firebase.google.com/docs/firestore/quotas), [crear la base con gcloud](https://docs.cloud.google.com/sdk/gcloud/reference/firestore/databases/create), [configurar el botón de Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), [límites de envío de Gmail](https://support.google.com/mail/answer/22839?hl=es), [precios de Supabase](https://supabase.com/pricing).
