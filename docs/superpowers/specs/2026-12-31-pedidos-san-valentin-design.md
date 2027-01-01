# Pedidos del 14 de febrero e IVA incluido: diseño

Fecha: 31 de diciembre de 2026 · Estado: **aprobado por el propietario el 31 de diciembre de 2026**

Las decisiones marcadas con **(D)** las tomó el propietario. Las marcadas con **(C)** las propuso Claude y se pueden corregir.

## Para qué

El 14 de febrero de 2027 cae en domingo y será de los días con más trabajo del año. El sistema debe evitar que se acepten más ramos de los que se pueden armar, y decir en cada momento qué armar, qué flor comprar, qué entregar y quién debe dinero.

Hoy el cupo solo cuenta pedidos pagados en la página. Los de WhatsApp y mostrador no se ven, así que no protege de vender de más.

## Qué se pidió

1. Apartados con anticipo y saldo pendiente. **(D)**
2. Cupo máximo por horario. **(D)**
3. Lista de ramos por armar y de flor por comprar. **(D)**
4. Entregas ordenadas por zona, con estado de cada una. **(D)**
5. Vistas aparte para quien arma y quien reparte; solo el propietario ve todos los montos. **(D)**
6. Que el precio ya incluya el IVA, sin sumarlo aparte. **(D)**
7. Partir del cambio de cuentas que falta subir (`7adf02d`, rama `claude/cuentas-clientes-ef2b97`). **(D)**

## Qué no incluye

- Cobrar anticipos en la página: sigue cobrando el total con tarjeta.
- Inventario de flor, merma, proveedores o costos.
- Rutas con mapa, asignar entregas a una persona o avisos automáticos por WhatsApp.
- Conexión con la caja: los anticipos y saldos en efectivo o transferencia se anotan también ahí.
- Encender las cuentas de clientes en la página.

**Sería un fracaso** que una falla de esto detuviera las ventas de la página, que un ayudante viera montos que no le tocan, o que un pedido se perdiera sin que nadie lo note.

## Formas de hacerlo

| Opción | A favor | En contra |
| --- | --- | --- |
| **A. Página privada sobre el servidor y la hoja actuales (elegida, C)** | Todos los pedidos quedan en la pestaña `Pedidos`; el cupo de la página los cuenta; cada quien ve solo lo suyo | Es la que más hay que programar |
| B. Solo la hoja de Google, con pestañas y fórmulas | Rápida | Quien ayuda vería teléfonos y montos; un dedazo rompe el cupo; incómoda en el teléfono |
| C. Dentro de la caja | El dinero se anota una sola vez | La página no podría contar esos pedidos, y quien ayuda necesitaría entrar a la cuenta de Claude del propietario |

El propietario dejó en manos de Claude cómo construirlo. Se elige A porque es la única que cumple a la vez el cupo compartido y las vistas separadas.

## Cómo se usa

Una página nueva, `taller.html`, pensada para el teléfono. No aparece en menús ni en buscadores y no muestra nada sin acceso.

### Entrar

- **Propietario:** escribe su correo, recibe un código de 6 números y queda dentro 30 días en ese aparato. Solo sirve el correo de avisos del negocio (`NOTIFY_EMAIL`); con otro, la página responde igual y no envía nada.
- **Ayudantes:** el propietario crea un acceso con nombre y función (armar o repartir) y manda el enlace. El enlace vence al final del día que él elija, 15 de febrero de 2027 de entrada, y se puede quitar en cualquier momento. Solo muestra entregas desde hoy hasta ese día. **(C)**

### Lo que ve cada quien

| Dato | Propietario | Armar | Repartir |
| --- | --- | --- | --- |
| Ramos, cantidad, foto, horario, notas | Sí | Sí | Sí |
| Dedicatoria | Sí | Sí | No |
| Quién recibe, dirección, zona | Sí | No | Sí |
| Nombre y teléfono del cliente | Sí | No | Sí |
| Saldo por cobrar de esa entrega | Sí | No | Sí **(C)** |
| Totales, anticipos, precios, sumas | Sí | No | No |
| Flor por comprar | Sí | Sí | No |

El servidor recorta los datos antes de enviarlos; no basta con ocultarlos en la pantalla. Quien reparte necesita el saldo para poder cobrarlo.

### Pantallas del propietario

1. **Día.** Se elige la fecha. Por horario: ramos apartados contra cupo («18 de 25»), cuántos faltan por armar y cuántos por entregar. Después, los pedidos con su estado y saldo, y la suma de saldos pendientes.
2. **Anotar pedido.**
   - Obligatorio: ramo y cantidad, total, fecha, horario, nombre del cliente y si se entrega o recoge.
   - Se puede completar después: teléfono, quién recibe, dirección, dedicatoria y notas. Un pedido a domicilio sin dirección o teléfono se marca «Faltan datos».
   - El total se sugiere con los precios de la hoja más el envío de la zona, y se puede cambiar.
   - Un ramo que no está en el catálogo se escribe a mano y puede llevar sus tallos.
   - La zona sale de `Envio`; también se puede escribir otra, con su costo.
   - Anticipo y forma de pago: efectivo, transferencia o tarjeta.
   - La fecha puede ser hoy o cualquier día posterior.
3. **Pedido.** Ver y corregir. Registrar otro pago, cambiar fecha u horario, cambiar estado, cancelar. En un pedido pagado en la página solo se cambian fecha, horario y estado: el monto lo fija Clip.
4. **Ramos y flor.** Ver abajo.
5. **Entregas.** La misma lista que ve quien reparte.
6. **Accesos.** Crear y quitar.

### Armar

Lista por horario y, dentro de cada uno, por ramo: foto, cantidad, dedicatoria y notas. Un botón: **Listo**. Los de horario flexible van en su propio grupo; el propietario puede asignarles horario.

### Repartir

Lista por horario, luego por zona en el orden de la pestaña `Envio`, luego por código postal. Cada entrega tiene dirección con enlace a mapas, teléfono y saldo. Botones: **En camino** y **Entregado**. Si hay saldo, al entregar pregunta si se cobró y cómo; si no se cobró, el pedido queda entregado con saldo pendiente y el propietario lo ve. Los pedidos que se recogen en tienda no aparecen aquí: los entrega y cobra el propietario.

Cada botón de armar y repartir se puede deshacer en la misma pantalla. Deshacer no borra un cobro ya registrado; eso solo lo corrige el propietario.

## Reglas

### Pagos y estados

- Saldo = total − abonado. Nunca se guarda por separado.
- Un pedido anotado **sin** anticipo queda `sin anticipo`: se ve, pero no aparta lugar ni entra a las listas de armado, flor o entregas.
- Con cualquier anticipo mayor que cero queda `apartado`. Con saldo cero y sin armar queda `pagado`.
- Después sigue `listo`, `en camino`, `entregado`. Son las palabras que la página ya entiende; `apartado` se agrega a lo que ve el cliente.
- No se aceptan abonos que superen el saldo.
- Cada abono guarda fecha, monto, forma de pago y quién lo registró.
- Un pedido pagado en la página nunca tiene saldo. Mientras está `verificando` ocupa lugar, pero no se arma.
- Cancelar libera el lugar. Devolver el anticipo es decisión del propietario, fuera del sistema.
- Un estado escrito a mano en la hoja que no se reconozca cuenta como por armar, nunca desaparece.

### Cupo

- Se escribe en `Entregas`, en tres columnas nuevas: `Ramos 9–13`, `Ramos 13–17` y `Ramos 17–20`. Vacío es sin límite; `0` cierra ese horario. Igual que hoy, una fecha le gana al día de la semana y este a `General`.
- **Cuenta ramos, no pedidos.** Un pedido de 3 ocupa 3. Floreros, orquídeas y centros de mesa cuentan como un ramo cada uno, y también los que se recogen en tienda. **(C)**
- El `Máximo de pedidos` por día sigue funcionando y ahora cuenta también los anotados a mano.
- **Horario flexible:** no ocupa un horario, pero sí el total del día. Se acepta un pedido si cabe en su horario y si todo lo apartado ese día no rebasa la suma de los tres. Si un horario no tiene límite, los flexibles tampoco.
- En la página, un horario lleno aparece deshabilitado. Si el carrito lleva más ramos de los que quedan, el servidor lo rechaza antes de cobrar y pide otro horario, sin decir cuántos quedan.
- Al propietario se le avisa en la pantalla y puede aceptar el pedido de todos modos, con una confirmación.
- Un solo candado por día protege los pedidos de la página y los anotados: dos personas no pueden tomar el último lugar.

### Ramos y flor

- Cada arreglo lleva su receta en una columna nueva de `Catalogo`, `Tallos`: `24 rosa roja; 5 follaje`. No se publica en la página.
- Flor por comprar = tallos de los ramos del día que todavía no están listos. Se puede ver un día o varios seguidos.
- Un ramo sin receta, o con una que no se entiende, aparece en «Sin receta» con su cantidad. Nunca se omite en silencio ni detiene el catálogo.
- Punto de partida, para que el propietario lo corrija. Solo se llena lo que dice la descripción actual:

| Arreglo | Tallos |
| --- | --- |
| Bouquet de Rosas Rojas | 24 rosa roja |
| Ramo de rosas grande | 50 rosa |
| Ramo de 50 gerberas | 50 gerbera |
| El Amor de mi Vida | 25 rosa; 4 girasol |
| Rosa Inglesa | 10 rosa inglesa |
| Gerberas divinas | 24 gerbera |
| Tulipanes que alegran el corazón | 10 tulipán |

Los otros 15 no dicen cantidades y los tiene que dar el propietario.

## IVA incluido

- El precio de la hoja pasa a ser el final. La página y el servidor dejan de sumar 16 %.
- Carrito, pago, correo y estado del pedido muestran «Arreglos (IVA incluido)», envío y total. Los pedidos anteriores conservan su desglose.
- La columna `IVA` de `Pedidos` se queda y los pedidos nuevos la dejan vacía.
- **Cambio del 31 de diciembre de 2026:** el propietario decidió no subirlos. Los precios de la hoja quedan como estaban y son el total con IVA; la tabla que sigue ya no se aplica.
- **Los precios de la hoja suben para que el cliente pague casi lo mismo que hoy**, redondeados a múltiplos de $5 **(C)**:

| Arreglo | Hoja hoy | Cobra hoy | Precio nuevo |
| --- | ---: | ---: | ---: |
| 1 Ramo Mediano | 599 | 694.84 | 695 |
| 2 Ramo Elegante Rosas Inglesas | 949 | 1,100.84 | 1,100 |
| 3 Amor Eterno | 1,299 | 1,506.84 | 1,505 |
| 4 Dulce Encanto | 549 | 636.84 | 635 |
| 5 Centro de Mesa Elegante | 999 | 1,158.84 | 1,160 |
| 6 Bouquet de Rosas Rojas | 499 | 578.84 | 580 |
| 7 Ramo Elegante Blanco | 1,349 | 1,564.84 | 1,565 |
| 8 Rosas Románticas | 380 | 440.80 | 440 |
| 9 Para Mamá | 299 | 346.84 | 345 |
| 10 Ramo de rosas grande | 1,199 | 1,390.84 | 1,390 |
| 11 Florero Grande | 1,799 | 2,086.84 | 2,085 |
| 12 Ramo de 50 gerberas | 1,200 | 1,392.00 | 1,390 |
| 13 Ramo de Novia blanco | 899 | 1,042.84 | 1,045 |
| 14 El Amor de mi Vida | 799 | 926.84 | 925 |
| 15 Rosa Inglesa | 499 | 578.84 | 580 |
| 16 Orquidea Blanca | 1,199 | 1,390.84 | 1,390 |
| 17 Rosas con tulipanes | 1,299 | 1,506.84 | 1,505 |
| 18 Rosas con Margaritas | 399 | 462.84 | 465 |
| 19 Amor Naranja | 599 | 694.84 | 695 |
| 20 Amor que Sabe | 899 | 1,042.84 | 1,045 |
| 21 Gerberas divinas | 550 | 638.00 | 640 |
| 22 Tulipanes que alegran el corazón | 950 | 1,102.00 | 1,100 |

Precios leídos del servidor el 31 de diciembre de 2026. El propietario escribe los nuevos en la hoja.

- **Orden del cambio:** servidor, hoja y página, seguidos y a una hora sin ventas. Entre el primero y el segundo la tienda cobraría de menos durante unos minutos. Siempre se cobra lo mismo que se muestra.
- La copia fija de precios del sitio (`data/products.json`) se actualiza en el mismo cambio. Si no, mostraría precios sin IVA cuando el servidor no responda.
- Cómo declarar el IVA lo define su contador; el sistema solo deja de desglosarlo.

## Datos

- **`Pedidos`** sigue siendo la única lista. Se agregan al final `Origen` (Página, WhatsApp, Mostrador), `Abonado MXN`, `Abonos` y `Tallos`. No se mueve ninguna columna, así que el servidor publicado hoy sigue funcionando con la hoja ya preparada.
- El número de pedido conserva su forma (`AL-AAMMDD-XXXX`). Reintentar un guardado por mala señal no duplica el pedido.
- Los accesos y las sesiones del taller se guardan en Firestore, la base que ya usa el servidor para las cuentas; de cada uno solo se guarda su huella. El enlace del ayudante lleva su llave después de `#`, como el del pedido.
- `scripts/setup-sheet.mjs` agrega las columnas que falten, sin tocar celdas con contenido.
- El servidor relee la lista como mucho cada 10 segundos para el taller, para no pasar el límite de Google (60 lecturas por minuto).

## Cuando algo falla

| Situación | Qué pasa |
| --- | --- |
| Falta una columna nueva en la hoja | La página sigue vendiendo; el taller dice qué falta |
| El cupo está mal escrito | Siguen las reglas anteriores, como hoy |
| El taller o Firestore no responden | La página sigue vendiendo; los pedidos se leen en la hoja |
| Sin señal al guardar | Avisa, conserva lo escrito y deja reintentar |
| Dos personas cambian el mismo pedido | Se aplican en orden; un botón que ya no corresponde muestra el estado actual |
| Un ayudante pierde el teléfono | El propietario quita su acceso y deja de funcionar al instante |

El taller se enciende con su propia variable (`TALLER_ENABLED`). Apagado, sus rutas no existen.

## Entregas del trabajo

Cada una se publica y sirve por sí sola.

1. **IVA incluido** y los avisos pendientes del pedido.
   - **Precios de temporada por fecha de entrega**, antes del cupo. Diseño aparte: `2026-12-31-precios-temporada-design.md`.
2. **Cupo por horario y anotar pedidos**, con anticipo y saldo. En uso a más tardar el 15 de enero, para que los apartados entren desde el principio.
3. **Ramos y flor, armar, repartir y accesos.** En uso a más tardar el 31 de enero.
4. **Ensayo** en la primera semana de febrero, con pedidos de ejemplo y los teléfonos de quienes ayudan.

Lo que hace el propietario: escribir precios, tallos y cupos; correr los comandos que preparan la hoja y publican el servidor; aprobar cada publicación.

## Cómo se comprueba

- Pruebas automáticas de cupo (incluidos dos pedidos por el último lugar y los flexibles), saldos, estados, recetas y permisos de cada vista.
- Una prueba por función que revise que la respuesta a armar y repartir no contiene campos que no le tocan.
- La compra completa de la página, con IVA incluido y horario lleno.
- La demostración local incluye el taller con pedidos inventados, a 375 px de ancho.
- Revisión de seguridad antes de publicar la entrega 2: por primera vez hay una página que muestra datos de clientes y escribe pedidos.

## A criterio de quien construye

Nombres de archivos y rutas, cómo se comparte el código de acceso con las cuentas, el formato exacto de `Abonos`, los textos menores y el diseño visual dentro de `design.md`.

## Pendiente del propietario, no detiene la construcción

- Ramos que puede armar por horario.
- Tallos de los 15 arreglos sin cantidad.
- Qué pasa con el anticipo si el cliente cancela. Las condiciones del sitio aún no lo dicen y conviene avisarlo al apartar.
