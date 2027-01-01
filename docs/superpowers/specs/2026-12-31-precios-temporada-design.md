# Precios de temporada por fecha de entrega: diseño

Fecha: 31 de diciembre de 2026 · Estado: **aprobado por el propietario el 31 de diciembre de 2026**

**(D)** lo decidió el propietario. **(C)** lo propuso Claude y se puede corregir.

## Para qué

En la semana del 14 de febrero la flor cuesta más y los ramos también. Hoy la tienda acepta entregas hasta 90 días adelante al precio normal: el 31 de diciembre ya se puede comprar el 14 de febrero y el 21 de marzo como cualquier otro día.

La hoja tiene una fórmula que sube los precios en `FechasEspeciales`, pero mira el día de la compra (`HOY()`), no el de la entrega. Quien compre el 5 de febrero para el 14 pagaría el precio normal, y quien compre el 10 para el 20 pagaría de más.

## Qué se pidió

1. Precio distinto para entregas del lunes 8 al martes 16 de febrero de 2027. El 17 vuelve el precio normal: los dos días siguientes al 14 hay desabasto y la flor sigue cara. **(D)**
2. Lo mismo para el 21 de marzo, el 21 de septiembre y del 10 al 12 de mayo; el 13 de mayo vuelve el precio normal, por la misma razón. **(D)**
3. Que nadie pueda apartar esas fechas al precio normal. **(D)**
4. Automático, según el día de entrega. **(D)**

**Sería un fracaso** cobrar un precio distinto del que se mostró, vender una fecha de temporada al precio normal, o que un error al llenar la tabla detenga las ventas de los demás días sin que se note.

## Formas de hacerlo

| Opción | A favor | En contra |
| --- | --- | --- |
| **A. Automático por fecha de entrega (elegida, D)** | Una tabla corta para todo el año; cubre a quien aparta con semanas | Todos los ramos suben en la misma proporción |
| B. Precio de temporada escrito ramo por ramo | Cada flor sube lo que le toca | 22 precios por temporada |
| C. Vender esas fechas solo por WhatsApp | Casi nada que construir | Todo a mano en la semana más pesada |

Con A, una fecha sin precio todavía se atiende como C.

## La tabla

Una pestaña nueva en la hoja, `Temporadas`:

| Temporada | Desde | Hasta | Multiplicador |
| --- | --- | --- | --- |
| San Valentín | 08/02/2027 | 16/02/2027 | |
| Primavera | 21/03/2027 | 21/03/2027 | |
| Día de las Madres | 10/05/2027 | 12/05/2027 | |
| Flores amarillas | 21/09/2027 | 21/09/2027 | |

- Se crea con esas cuatro filas y **sin multiplicador**, para que ninguna fecha se venda al precio normal mientras se decide. **(C)**
- `1.9` significa precio × 1.9. Se acepta de 1 a 5, con punto o coma. El nombre es el que ya usa `FechasEspeciales`.
- **Multiplicador vacío o que no se entiende: esas fechas no se venden en línea** y la página lleva a WhatsApp.
- Los dos días cuentan. Para un solo día se repite la fecha.
- Si dos filas se enciman, gana la de menos días: se puede tener toda la semana en 1.5 y el 14 en 1.9. Si duran lo mismo, gana la más alta. **(C)**
- Las fechas llevan año. Cada temporada nueva es una fila nueva; las pasadas se pueden dejar.

`FechasEspeciales` deja de usarse y no se le ponen fechas de 2027: la fórmula subiría el precio y el servidor lo volvería a subir. Las fórmulas de `Catalogo` no se tocan; con esa pestaña vencida dan el precio normal.

## Cómo lo ve el cliente

1. **Ficha del arreglo.** Debajo del precio, una línea por cada temporada con precio dentro de los próximos 90 días: «Entregas del 8 al 16 de febrero (San Valentín): $1,138 MXN». En el catálogo, un aviso general con las fechas.
2. **Carrito.** Antes de la zona aparece «¿Para qué día?». Al elegir una fecha de temporada cambian el precio de cada arreglo y el total, con la frase «Precio de San Valentín, del 8 al 16 de febrero». Sin fecha se ve el mismo precio que en el catálogo y no se puede continuar. **(C)**
3. **Fecha sin precio todavía.** «Para esa fecha todavía no vendemos en línea. Escríbenos por WhatsApp y te damos el precio», con un botón que lleva los arreglos y la fecha en el mensaje.
4. **Pedido.** La fecha llega elegida. Si la cambia, el resumen se recalcula y se avisa antes de pagar.

**Durante la temporada**, el catálogo muestra el precio para entregar hoy. Ver $599 el 10 de febrero y pagar $1,138 al llegar al carrito sería engañoso. **(C)**

## Reglas

- Precio de temporada = precio de la hoja × multiplicador, **redondeado al peso**, como hace hoy la fórmula. El envío no cambia. **(C)**
- Lo calcula el servidor con la fecha de entrega en tres momentos: al cotizar el carrito, al mostrar el catálogo y al crear el pedido. Si el total recibido no coincide, no crea el pedido y devuelve el vigente. Esa regla ya existe y también protege de páginas viejas abiertas.
- El precio queda guardado en el pedido. Quien ya lo creó paga lo que vio, aunque la tabla cambie dentro de la hora que tiene para pagar.
- Los pedidos ya pagados no cambian.
- **Mover una entrega a una fecha de temporada cobra la diferencia.** Si no, se podría comprar para el 7 de febrero y pedir el cambio al 14. Se agrega a las condiciones del sitio; la diferencia la cobra el propietario, no la página. **(C)**
- El cupo, los días cerrados y la hora límite funcionan igual, sin relación con el precio.
- Al anotar pedidos a mano (entrega 2 del sistema de pedidos), el total sugerido usará la misma regla.

## Cuando algo falla

| Situación | Qué pasa |
| --- | --- |
| No existe la pestaña `Temporadas` | Precio normal todo el año, como hoy |
| Un multiplicador mal escrito | Solo esas fechas dejan de venderse en línea |
| Una fecha mal escrita, o «Hasta» antes que «Desde» | Sigue la última tabla buena. Si el servidor acaba de arrancar y no tiene una, no cobra en línea y la página ofrece WhatsApp |
| Google no responde | Igual que hoy: se ve el total, pero no se cobra |

En los casos segundo y tercero llega un correo al propietario con la fila por corregir, uno al día como máximo. **(C)**

## Publicar

1. **Servidor.** Con la página actual ya impide comprar a precio normal: al enviar el pedido muestra el total correcto.
2. **Hoja.** Se crea `Temporadas`. El mismo comando crea `Entregas`, que todavía no existe en la hoja, sin límites puestos.
3. **Página.** Incluye la corrección de la copia de precios, que hoy muestra $695 un instante en el Ramo Mediano.

Los pasos se hacen seguidos. Va **antes** del cupo por horario, porque hoy esas fechas se pueden comprar a precio normal.

## Cómo se comprueba

- Pruebas de la tabla: bordes (7, 8, 16 y 17 de febrero), filas encimadas, vacíos, comas, fechas imposibles y cambio de año.
- Pruebas de compra: fecha de temporada con total normal (se rechaza), cambio de fecha en el pedido, fecha sin precio, pedido creado antes de cambiar la tabla.
- La compra completa en la demostración a 375 px, con una temporada con precio y otra sin él.
- La página actual contra el servidor nuevo.

## Pendiente del propietario, no detiene la construcción

- El multiplicador de cada temporada. El de febrero de 2026 era 1.9.
- Si el Día de las Madres empieza antes del 10 de mayo. Se cambia en la tabla.
