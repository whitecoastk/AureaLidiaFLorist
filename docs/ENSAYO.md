# Ensayo del 14 de febrero

Una hora, en la primera semana de febrero, con los celulares de quienes van a ayudar. Sugerencia: **miércoles 3 de febrero** por la mañana. Así quedan días para corregir antes del lunes 8, cuando empieza la temporada.

Se hace en el taller de verdad con 12 pedidos de prueba que se llaman **ENSAYO**. No se cobra nada ni se le escribe a ningún cliente. Mientras están puestos ocupan lugar ese día en la página, por eso se quitan al terminar.

## Antes de empezar (tú, 10 minutos)

1. Pon los pedidos de prueba (abajo está el comando) o pídeselo a Claude.
2. Entra al taller con tu correo y abre ese día. Deben verse 12 pedidos.
3. En **Accesos**, crea un enlace para cada persona con su nombre, su función y **ese mismo día como último**. Mándaselo por WhatsApp.

## El ensayo

Marca cada renglón. Si algo no sale como dice, anota qué celular era y qué se veía.

**Quien arma**

- [ ] Abre el enlace y ve sus ramos por horario, con foto y dedicatoria. No ve clientes, direcciones ni dinero.
- [ ] Marca un ramo como «Listo» y pasa a la lista de abajo. «Deshacer» lo regresa.
- [ ] En **Flor** ve los tallos por comprar. Lo que salga en «Sin receta» es un arreglo al que le falta la columna `Tallos`.
- [ ] El ramo de rosas blancas dice «24 rosa blanca; 5 follaje».
- [ ] No aparece el pedido ENSAYO 12, que no dejó anticipo.

**Quien reparte**

- [ ] Ve las entregas por zona. No ve dedicatorias ni lo que se recoge en la tienda.
- [ ] «Abrir mapa» lleva al lugar correcto. «Llamar» marca a la florería.
- [ ] ENSAYO 07 avisa que falta la dirección.
- [ ] Marca «En camino» y luego «Entregado» en uno con saldo: pregunta cuánto cobró y cómo.
- [ ] Pone el celular en **modo avión** y toca un botón: la lista sigue ahí y avisa. Quita el modo avión, vuelve a tocar y queda guardado una sola vez.

**Los dos a la vez**

- [ ] Quien arma y tú marcan «Listo» en el mismo ramo casi al mismo tiempo: a quien llega después le dice que ya estaba.
- [ ] Quien arma marca un ramo y, sin tocar nada, quien reparte lo ve listo en menos de un minuto.

**Tú**

- [ ] Anota un pedido de mostrador a nombre de «Ensayo de (tu nombre)», con anticipo.
- [ ] En **Día** ves los cobros con el nombre de quien cobró, y el saldo del día baja.
- [ ] Entrega ENSAYO 04, que se recoge en la tienda.
- [ ] En **Accesos**, quita a una persona: su celular deja de mostrar la lista al actualizarse.

**Para platicar al final:** ¿Las letras y los botones se ven bien en cada celular? ¿Alguien tuvo que preguntar qué hacer? ¿Cómo van a marcar cada ramo para que quien reparte sepa cuál llevar? El número de pedido sale en las dos pantallas.

## Al terminar

1. Cierren el taller en todos los celulares.
2. Quita los pedidos de prueba (abajo está el comando) o pídeselo a Claude. Se borran los que empiezan con ENSAYO, también los anotados a mano. Nunca toca una compra de la página.
3. En **Accesos**, crea los enlaces de verdad, con **16 de febrero** como último día.

## Antes del lunes 8 de febrero

- [ ] Multiplicador de San Valentín en `Temporadas`. Sin él, del 8 al 16 no se vende en línea y la página manda a WhatsApp.
- [ ] Ramos por horario del 14 en `Entregas`, y de los días de alrededor si también se llenan.
- [ ] Columna `Tallos` en los arreglos que salieron en «Sin receta».
- [ ] Notas de los pedidos revisadas: las leen quien arma y quien reparte.
- [ ] Qué pasa con el anticipo si alguien cancela, decidido y dicho a quien anota pedidos.

## Comandos

Desde la carpeta del proyecto. Sin `--apply` solo dicen lo que harían.

```powershell
node scripts/ensayo.mjs poner --dia=2027-02-03 --apply "ruta al .env"
```

```powershell
node scripts/ensayo.mjs quitar --apply "ruta al .env"
```

## El mismo día, en la computadora

`node server/dev/ensayo.mjs` simula el 14 de febrero completo en unos segundos, sin tocar la hoja: 80 pedidos apartados, 3 personas que arman, 3 que reparten, 24 pedidos que entran durante el día y 18 compras en la página. Al final revisa que todo se entregó una vez, que las cuentas cuadran, que no se vendió de más y cuántas veces por minuto se le pidió algo a Google. Con `--pedidos=150 --arman=5 --reparten=5` se prueba un día más pesado.

Para ver ese día en pantalla, `node server/dev/demo.mjs --ensayo` en lugar de la demostración normal.
