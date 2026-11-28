# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Personas en la Ciudad de México y algunas zonas del Estado de México que quieren regalar flores para un momento concreto: cumpleaños, aniversario, amor, agradecimiento o condolencias. Llegan casi siempre desde el celular, a menudo con la fecha encima, y deciden entre un diseño del catálogo o un ramo a su medida con su propio presupuesto.

## Product Purpose

Áurea Lidia es una florería que trabaja bajo pedido. La web muestra el catálogo vigente, ayuda a preparar una solicitud (de catálogo o personalizada desde $250 MXN), cobra con tarjeta los arreglos marcados como disponibles y recibe fotos de referencia para cotizar. Éxito: el visitante encuentra o describe su arreglo y envía la solicitud por WhatsApp o completa el pago, sabiendo que flores, precio final y entrega se confirman con una persona.

## Positioning

Arreglos hechos bajo pedido y confirmados en conversación: antes de aceptar un pedido, la florería revisa con el cliente flores disponibles, sustituciones, precio final y entrega. La personalización parte del presupuesto del cliente (desde $250 MXN) y, si la tiene, de una foto de referencia. Las fotos principales del sitio son de ramos reales de la florería.

## Operating Context

- WhatsApp es el canal principal para cerrar solicitudes, cotizar envíos y coordinar entregas.
- El catálogo vive en una hoja de Google (se lee en vivo, con respaldo estático en `data/products.json`); fotos, nombres, precios y descripciones de los arreglos vienen de ahí.
- Compra en línea: carrito y pago con tarjeta procesado por Clip a través de la API propia (`server/`). Cotización con foto en `cotizar.html`.
- Entregas en CDMX y algunas zonas del Estado de México, con costo según la alcaldía. Áurea Lidia y Jardín Eterno CDMX comparten operación; en la web la marca principal es Áurea Lidia.
- Sitio estático publicado en GitHub Pages (aurealidiaflorist.com).

## Capabilities and Constraints

- `scripts/build.cjs` genera todas las páginas, sin framework ni dependencias de npm para el sitio. Estilos en `assets/styles.css`, comportamiento común en `assets/site.js`. No se editan a mano los HTML generados, `main.js`, `catalogo.js`, `assets/config.js`, `data/catalog.json` ni el sitemap.
- Pruebas con `node --test tests/` y verificación de publicación con `node scripts/check-release.cjs`.
- El trabajo visual no toca el contenido ni las fotos del catálogo, los textos del sitio, la estructura de navegación, el carrito ni los pagos (estos se trabajan por separado).
- El sitio debe seguir siendo rápido en celular: movimiento con CSS (transform y opacity), sin librerías pesadas.
- Pendiente de definir por el negocio: políticas comerciales de cambios y cancelaciones.

## Brand Commitments

- Logo del dueño (26 nov 2026): un lisianthus con botón y el nombre «ÁUREA LIDIA · FLORERÍA», en `resources/logo/`. Va en la cabecera, en el pie y en la pestaña del navegador, y su dibujo no se modifica.
- Voz cálida, cercana y honesta; trata de tú; todo precio, flor y entrega se presenta sujeto a confirmación.
- Decisiones del dueño: se conserva la tipografía actual (Georgia en títulos, fuente del sistema en texto); lujo accesible, nunca informal ni infantil; nada de fucsia.

## Evidence on Hand

- Cuatro fotos reales de ramos de la florería, tomadas con celular y proporcionadas por el dueño: ramo grande de rosas rosas, lilas y blancas en papel rosa con filo dorado (dos ángulos), ramo rosa con chocolates Ferrero y eucalipto, y rosas rojas y rosas en papel blanco. Recortes en `resources/fotos/`.
- Fotos de producto del catálogo (hoja de Google y `resources/`).
- `resources/hero-flores.jpg` es una imagen generada por IA y ya no representa a la florería en la portada.
- No existen testimonios, reseñas, calificaciones, prensa ni garantías de entrega el mismo día; no se inventan (las pruebas lo vigilan).

## Product Principles

1. Honestidad antes que promesa: nada se presenta como confirmado hasta que la florería lo confirma.
2. El celular es la tienda: decidir y pedir en pocos toques.
3. El catálogo manda: la hoja de Google es la fuente de verdad de los productos.
4. Lo real sobre lo genérico: el trabajo propio de la florería es la mejor prueba.
5. Rápido y sencillo: cada mejora visual se gana su peso.

## Accessibility & Inclusion

Contraste WCAG 2.1 AA en todo texto, también sobre fondos de color; foco visible; `prefers-reduced-motion` respetado; sitio en español de México (`es-MX`); enlace para saltar al contenido; errores de formulario anunciados.
