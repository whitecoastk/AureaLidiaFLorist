// Estructura inicial de la hoja: tarifas decididas por el propietario el 16 de noviembre de 2026 y encabezados de las pestañas nuevas.
export const SHIPPING_HEADERS=['Zona','Tarifa MXN'];
export const DEFAULT_ZONES=[
  ['Cuauhtémoc',0],['Benito Juárez',0],['Azcapotzalco',0],
  ['Miguel Hidalgo',100],['Gustavo A. Madero',100],['Iztacalco',100],
  ['Coyoacán',200],['Iztapalapa',200],['Cuajimalpa de Morelos',200],
  ['Álvaro Obregón',300],['La Magdalena Contreras',300],['Milpa Alta',300],['Tláhuac',300],['Tlalpan',300],['Venustiano Carranza',300],['Xochimilco',300],
];
// Sin números: hasta que el propietario los escriba no hay límites.
export const ENTREGAS_ROWS=[
  ['Fecha','Máximo de pedidos','Hora límite','Nota'],
  ['General','','','Vale para todos los días'],
  ['14/02/2027','','','San Valentín'],
  ['10/05/2027','','','Día de las Madres'],
];
// WhatsApp de la florería para los correos a clientes. Es el mismo de site.config.json; una prueba lo comprueba.
export const WHATSAPP='525618689260';
export const PEDIDOS_HEADERS=['Pedido','Fecha','Estado','Productos','Subtotal','IVA','Envío','Total MXN','Nombre','Teléfono','Correo','Destinatario','Zona','Dirección','Fecha de entrega','Horario','Dedicatoria','Notas','Pago Clip','Recibo','Actualizado'];
export const COTIZACIONES_HEADERS=['Folio','Fecha','Nombre','Contacto','Mensaje','Foto','Estado'];
