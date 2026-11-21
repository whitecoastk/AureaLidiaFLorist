---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: ["scripts/build.cjs","assets/styles.css","assets/site.js"]
---

# Inicio y mundo visual del sitio

## Alcance y modo

Portada (`index.html`, generada por `scripts/build.cjs`) en modo Persuade. El mundo visual que se fija aquí se aplica a todo el sitio a través de `assets/styles.css`; las demás páginas lo heredan sin cambiar su estructura.

## Visitante, tarea y prueba

- Quien regala flores en CDMX, casi siempre desde el celular. Tarea: elegir un arreglo del catálogo o empezar un ramo personalizado.
- Acciones principales: "Explorar arreglos" y "Crear mi ramo personalizado".
- Prueba: fotos reales de ramos de la florería (`resources/fotos/`).
- Restricciones: tipografía, textos, navegación, catálogo, carrito y pagos sin cambios; rápido en celular; `prefers-reduced-motion`.

## Direction contract

THESIS: Un estuche de florería abierto. Un campo frambuesa envuelve las fotos reales del trabajo en marcos de arco, óvalo y medallón con filete dorado, como el papel de regalo con filo de oro del ramo principal. Rechaza el arreglo por defecto de la categoría: héroe crema con foto rectangular, verde botánico y filas de tarjetas iguales sobre blanco.

OWN-WORLD: Campos frambuesa #B8325E con profundidad #97264B; vino #4A1027 en anuncio y pie. Para leer, marfil #FFF8F1 y rubor claro #FCE9ED. Pétalos en rubor #F7CDD7 como capas orgánicas detrás del contenido. El oro #C9A15A va solo en filetes, marcos, destellos ✦ y anillos de foco; el eucalipto #4E6B5A es el único verde (botón de WhatsApp). Los marcos llevan paspartú marfil y doble filete dorado. Botones píldora con anillo dorado interior; tarjetas marfil que muestran su filete dorado al pasar el cursor; grano fino de papel satinado en los campos de color.

STORY: En un vistazo la visitante entiende que es una florería boutique de CDMX que hace arreglos bajo pedido. Cree en ella porque ve su trabajo real enmarcado como una joya, y elige entre explorar arreglos o crear su ramo personalizado desde $250.

FIRST VIEWPORT: Escritorio: campo frambuesa a todo lo ancho bajo la cabecera marfil. A la izquierda (≈45 %): eyebrow, H1 en Georgia marfil a la escala actual, los dos párrafos, botón marfil "Explorar arreglos", botón de contorno "Crear mi ramo personalizado" y la nota micro. A la derecha: arco vertical grande con el ramo principal (≈75 % del alto del campo), óvalo con el ramo Ferrero superpuesto abajo a la izquierda y medallón con las rosas rojas arriba a la derecha; pétalos rubor y destellos dorados detrás; la leyenda bajo el arco. Móvil: primero el texto y las acciones; debajo, un collage compacto con el arco al centro y el óvalo y el medallón a los lados.

FORM: Collage enmarcado sobre campo de color (marcos de arco, óvalo y medallón). seed: none (pinned) — «boutique de flores de lujo», «estilo maximalista, vivo y bonito», «rosa intenso y saturado», «NO fucsia», «crema/marfil y detalles dorados elegantes», «collage de 3 fotos reales», «arcos, óvalos o marcos detallados». Interacción firma: el campo frambuesa viaja entre páginas (view transition del héroe al encabezado de cada página) mientras la cabecera se queda quieta. Gramática de movimiento: el collage flota en capas (ciclos de 8 s, ±6 px) con paralaje suave al desplazar; las secciones entran una sola vez (600 ms, subida de 18 px); botones y tarjetas responden en 180–320 ms con elevación y filete dorado. Con `prefers-reduced-motion` no hay desplazamientos ni flotación.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Momento memorable

El ramo grande enmarcado en un arco dorado sobre el campo frambuesa, con los otros dos ramos flotando a su alrededor.

## Decisiones abiertas

Ninguna. La 4ª foto (el ramo grande en horizontal) ilustra la tarjeta "Crear mi ramo personalizado" del inicio y sirve de imagen para compartir en redes.
