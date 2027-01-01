// Estructura inicial de la hoja: tarifas decididas por el propietario el 16 de noviembre de 2026 y encabezados de las pestañas nuevas.
export const SHIPPING_HEADERS=['Zona','Tarifa MXN'];
export const DEFAULT_ZONES=[
  ['Cuauhtémoc',0],['Benito Juárez',0],['Azcapotzalco',0],
  ['Miguel Hidalgo',100],['Gustavo A. Madero',100],['Iztacalco',100],
  ['Coyoacán',200],['Iztapalapa',200],['Cuajimalpa de Morelos',200],
  ['Álvaro Obregón',300],['La Magdalena Contreras',300],['Milpa Alta',300],['Tláhuac',300],['Tlalpan',300],['Venustiano Carranza',300],['Xochimilco',300],
];
// Sin números: hasta que el propietario los escriba no hay límites. Los ramos van al final para que una hoja ya creada quede igual que una nueva.
export const ENTREGAS_SLOTS=['Ramos 9–13','Ramos 13–17','Ramos 17–20'];
export const ENTREGAS_ROWS=[
  ['Fecha','Máximo de pedidos','Hora límite','Nota',...ENTREGAS_SLOTS],
  ['General','','','Vale para todos los días'],
  ['14/02/2027','','','San Valentín'],
  ['10/05/2027','','','Día de las Madres'],
];
// Sin multiplicador: esas fechas no se venden en línea hasta que el propietario lo escriba.
// San Valentín y Día de las Madres terminan después de la fecha porque el desabasto de flor sigue unos días.
export const TEMPORADAS_ROWS=[
  ['Temporada','Desde','Hasta','Multiplicador'],
  ['San Valentín','08/02/2027','16/02/2027',''],
  ['Primavera','21/03/2027','21/03/2027',''],
  ['Día de las Madres','10/05/2027','12/05/2027',''],
  ['Flores amarillas','21/09/2027','21/09/2027',''],
];
// WhatsApp de la florería para los correos a clientes. Es el mismo de site.config.json; una prueba lo comprueba.
export const WHATSAPP='525618689260';
export const PEDIDOS_HEADERS=['Pedido','Fecha','Estado','Productos','Subtotal','IVA','Envío','Total MXN','Nombre','Teléfono','Correo','Destinatario','Zona','Dirección','Fecha de entrega','Horario','Dedicatoria','Notas','Pago Clip','Recibo','Actualizado'];
// Para los pedidos anotados en el taller. Van al final y se buscan por su nombre: sin ellas la página vende igual.
export const PEDIDOS_EXTRA=['Origen','Abonado MXN','Abonos','Tallos'];
// Lo que dice la columna Zona cuando no hay envío.
export const PICKUP='Recoge en tienda';
export const COTIZACIONES_HEADERS=['Folio','Fecha','Nombre','Contacto','Mensaje','Foto','Estado'];
// Columna Tallos de Catalogo. Solo lo que ya decía la descripción de cada arreglo; los demás los tiene que dar el propietario.
export const STARTING_RECIPES=[
  ['Bouquet de Rosas Rojas','24 rosa roja'],['Ramo de rosas grande','50 rosa'],['Ramo de 50 gerberas','50 gerbera'],['El Amor de mi Vida','25 rosa; 4 girasol'],
  ['Rosa Inglesa','10 rosa inglesa'],['Gerberas divinas','24 gerbera'],['Tulipanes que alegran el corazón','10 tulipán'],
];
