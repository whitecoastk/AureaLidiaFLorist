---
name: Áurea Lidia
description: Florería boutique bajo pedido en CDMX; campos frambuesa, marfil para leer y oro solo en filetes.
colors:
  frambuesa: "#b8325e"
  frambuesa-honda: "#97264b"
  vino: "#4a1027"
  rubor: "#f7cdd7"
  rubor-claro: "#fce9ed"
  rubor-texto: "#fce3ea"
  marfil: "#fff8f1"
  crema: "#f6eadb"
  oro: "#c9a15a"
  oro-claro: "#e8cb8c"
  oro-tinta: "#87601f"
  eucalipto: "#4e6b5a"
  tinta: "#2c1620"
  tinta-suave: "#6b4a57"
  linea: "#ecd5cf"
  borde-campo: "#9a7482"
typography:
  display:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "clamp(2.8rem, 4.7vw, 4.7rem)"
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "clamp(2rem, 3.4vw, 3.15rem)"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "1.6rem"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.035em"
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.7
rounded:
  campo: "12px"
  tarjeta: "22px"
  panel: "24px"
  eleccion: "28px"
  pildora: "999px"
spacing:
  gutter: "clamp(16px, 4vw, 56px)"
  seccion: "clamp(48px, 7vw, 96px)"
  contenido: "1240px"
components:
  button-primary:
    backgroundColor: "{colors.frambuesa-honda}"
    textColor: "{colors.marfil}"
    rounded: "{rounded.pildora}"
    padding: "14px 26px"
    height: "52px"
  button-primary-hover:
    backgroundColor: "#a82b55"
    textColor: "{colors.marfil}"
  button-on-field:
    backgroundColor: "{colors.marfil}"
    textColor: "{colors.frambuesa-honda}"
    rounded: "{rounded.pildora}"
    padding: "14px 26px"
    height: "52px"
  button-secondary:
    textColor: "{colors.frambuesa-honda}"
    rounded: "{rounded.pildora}"
    padding: "14px 26px"
    height: "52px"
  chip-ocasion:
    backgroundColor: "{colors.marfil}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.pildora}"
    padding: "8px 20px"
    height: "46px"
  chip-ocasion-hover:
    backgroundColor: "{colors.frambuesa}"
    textColor: "{colors.marfil}"
  card-arreglo:
    backgroundColor: "{colors.marfil}"
    textColor: "{colors.tinta}"
    rounded: "{rounded.tarjeta}"
    padding: "22px"
  input:
    backgroundColor: "#ffffff"
    textColor: "{colors.tinta}"
    rounded: "{rounded.campo}"
    padding: "11px 12px"
    height: "48px"
  campo-color:
    backgroundColor: "{colors.frambuesa}"
    textColor: "{colors.marfil}"
  pie:
    backgroundColor: "{colors.vino}"
    textColor: "{colors.marfil}"
---

# Design System: Áurea Lidia

## Overview

**Creative North Star: "El estuche de florería abierto"**

El sitio se abre como el estuche de una florería de lujo. Campos de rosa frambuesa envuelven las fotos reales de los ramos de la casa, y cada foto va enmarcada como una joya: paspartú marfil y doble filete dorado, en arco, óvalo o medallón, igual que el papel con filo de oro del ramo grande. Es un mundo maximalista y vivo por capas (pétalos rubor, grano de papel satinado, destellos dorados, degradados suaves), pero se lee con calma, porque el marfil sostiene todo el texto largo.

El color trabaja en regiones completas, no en manchas. La portada y el encabezado de cada página son campos frambuesa; el anuncio y el pie, vino; el contenido, marfil y rubor claro. El movimiento tiene un solo momento propio: la portada, donde el collage entra, flota en capas y se desplaza con el scroll. En el resto del sitio las secciones aparecen una vez al bajar. Al cambiar de página, el campo frambuesa viaja de un encabezado al otro mientras la cabecera se queda.

Lujo accesible, nunca informal ni infantil. El dueño descartó el fucsia y fijó la tipografía actual.

**Key Characteristics:**
- Campos frambuesa a todo lo ancho con texto marfil y grano satinado.
- Fotos reales del trabajo de la florería enmarcadas en arco, óvalo y medallón con paspartú marfil y doble filete dorado.
- Oro solo en líneas, marcos, destellos dibujados y el anillo interior de los botones.
- Georgia en titulares y fuente del sistema en texto, sin cambios.
- Movimiento con transform y opacity, sin librerías; todo se apaga con `prefers-reduced-motion`.

## Colors

Rosa frambuesa intenso sobre marfil, con vino para enmarcar la página y oro como hilo fino.

### Primary
- **Frambuesa suave** (`frambuesa`): el campo principal. Portada, encabezados de página y tarjeta de ramo personalizado. Lleva texto marfil (5.46:1). Ningún texto pequeño va sobre una zona más clara que este tono.
- **Frambuesa honda** (`frambuesa-honda`): profundidad de los campos y color de acción sobre fondos claros (botones, enlaces activos, pasos del pedido, anillo de foco sobre claro). Con marfil da 7.4:1.

### Secondary
- **Vino** (`vino`): barra de anuncio, franja de confianza y pie de página. Allí el texto va en rubor (10.5:1) u oro claro (9.6:1).
- **Oro** (`oro`): filetes de marcos, bordes de tarjetas al pasar el cursor y anillo interior de botones. Es decorativo; sobre marfil solo da 2.29:1.
- **Oro claro** (`oro-claro`): destellos dibujados, filetes sobre los campos frambuesa y títulos del pie.
- **Oro tinta** (`oro-tinta`): la única versión del oro para texto pequeño sobre claro (5.36:1 sobre marfil).

### Tertiary
- **Eucalipto** (`eucalipto`): el único verde, reservado para el botón de WhatsApp, con texto marfil (5.58:1).

### Neutral
- **Marfil** (`marfil`): fondo de la página, tarjetas y texto sobre los campos de color.
- **Rubor claro** (`rubor-claro`): secciones suaves, avisos, disponibilidad y estados seleccionados.
- **Rubor** (`rubor`): pétalos en capas y fondo de las fotos mientras cargan.
- **Rubor texto** (`rubor-texto`): párrafos sobre los campos frambuesa (4.74:1).
- **Crema** (`crema`): resumen del carrito y superficies cálidas de apoyo.
- **Tinta** (`tinta`): texto principal (16:1 sobre marfil).
- **Tinta suave** (`tinta-suave`): texto secundario (7.27:1 sobre marfil).
- **Línea** (`linea`): divisores y bordes de tarjeta en reposo.
- **Borde de campo** (`borde-campo`): contorno de campos de formulario (3.84:1, visible como control).

### Named Rules
**La regla del campo.** La frambuesa ocupa regiones enteras (la portada, los encabezados y la tarjeta personalizada). Sobre marfil aparece solo en acciones y en el estado activo, nunca como manchas sueltas.

**La regla del filete dorado.** El oro es línea, nunca relleno. Va en marcos, filetes, destellos y el anillo de los botones. Para texto pequeño sobre claro se usa solo el oro tinta.

**La regla del verde único.** El eucalipto aparece solo en la acción de WhatsApp. El sitio no tiene otro verde.

## Typography

**Display Font:** Georgia (con 'Times New Roman', serif)
**Body Font:** system-ui (con -apple-system, 'Segoe UI', sans-serif)

**Character:** Una serifa clásica de peso 400 con interletra ligeramente cerrada, junto a la fuente del sistema para todo lo funcional. La elegancia viene del tamaño y del color, no del peso.

### Hierarchy
- **Display** (400, clamp(2.8rem, 4.7vw, 4.7rem), 1.06): titular de la portada, en marfil sobre el campo y con un ancho máximo de 12ch.
- **Headline** (400, clamp(2rem, 3.4vw, 3.15rem), 1.15): títulos de sección y de encabezado de página.
- **Title** (400, 1.6rem, 1.2): nombres de arreglos en tarjetas y títulos de pasos.
- **Body** (400, 16px, 1.7): texto corrido; los párrafos del héroe se limitan a 43ch y los encabezados a 65ch.
- Los números de los pasos del pedido usan Georgia itálica (2.4rem) en frambuesa.

### Named Rules
**La regla de la tipografía fija.** Georgia 400 para titulares y la fuente del sistema para texto, por decisión del dueño. No se agregan otras fuentes ni pesos de titular. La letra del logo (Jost) ya viene convertida a trazos: es parte del dibujo, no una fuente del sitio.

## Layout

Contenedor de 1240px con margen lateral fluido (clamp(16px, 4vw, 56px)) y secciones con ritmo vertical de clamp(48px, 7vw, 96px). En escritorio la portada es un campo a todo lo ancho, con texto a la izquierda y el collage a la derecha (columnas 1fr / 1.04fr). La altura del collage se ajusta a la del viewport para que el héroe completo quepa en una pantalla de 900px. Hasta 760px todo pasa a una columna: primero el texto y las acciones, debajo el collage al 88% del ancho. El catálogo usa un panel de filtros de 220px y tres columnas, que bajan a dos (≤1100px) y a una (≤520px). Los cortes de diseño son 1100, 1050, 900, 760, 520 y 360px.

## Elevation & Depth

La profundidad es híbrida: capas de color (pétalos, grano, degradados) dan fondo a los campos, y sombras teñidas de vino separan lo que se puede tocar o mirar de cerca. En reposo, las tarjetas son planas con línea fina. Al pasar el cursor ganan sombra y filete dorado. Las fotos enmarcadas siempre llevan sombra.

### Shadow Vocabulary
- **Sombra de acción** (`box-shadow: 0 18px 36px -22px rgba(74,16,39,.5)`): botones y tarjetas al pasar el cursor.
- **Sombra de marco** (`box-shadow: 0 28px 46px -22px rgba(40,6,20,.6)`): fotos enmarcadas del collage y de la tarjeta personalizada.
- **Sombra del botón de WhatsApp** (`box-shadow: 0 14px 28px -14px rgba(30,45,36,.6)`): el botón flotante.

### Named Rules
**La regla de la sombra con peso.** Toda sombra tiene desplazamiento vertical y difuminado suave, y está teñida de vino o del verde del botón. No se usan halos sin desplazamiento ni sombras duras.

## Shapes

Las acciones (botones, chips de ocasión, pastillas de disponibilidad) son píldoras. Las superficies tienen esquinas suaves: 12px en campos de formulario, 22px en tarjetas, 24px en paneles e imagen de ficha, y 28px en las tarjetas de elección. La forma propia del sitio es el marco de las fotos reales: arco (semicírculo arriba y esquinas de 22px abajo), óvalo o medallón, con paspartú marfil de 6–8px y dos filetes dorados a 7px y 14px por fuera. Los pétalos son gotas orgánicas dibujadas, nunca corazones ni flores de caricatura. Los destellos son estrellas de cuatro puntas con lados cóncavos.

## Components

### Buttons
- **Shape:** píldora (999px), 52px de alto.
- **Primary:** frambuesa honda con texto marfil y padding de 14px 26px. Un anillo dorado interior de 1px va a 4px del borde.
- **Hover / Focus:** sube 2px, toma la sombra de acción y el anillo se aviva y se acerca al borde (3px). Al presionar se reduce a 98%. El foco es un contorno de 3px a 4px de distancia, en frambuesa honda sobre claro y marfil sobre campos.
- **Sobre campos de color:** se invierte a marfil con texto frambuesa honda y anillo dorado. El secundario es un contorno marfil sobre el campo.
- **Secondary:** contorno de 1px en frambuesa honda sin anillo; al pasar el cursor toma fondo rubor claro.
- **No disponible:** gris neutro sin elevación ni anillo y con cursor de no permitido.

### Chips
- **Style:** píldoras marfil con línea fina y flecha; al pasar el cursor se llenan de frambuesa con texto marfil y la flecha avanza en diagonal.

### Cards / Containers
- **Corner Style:** 22px en tarjetas de arreglo y 28px en tarjetas de elección.
- **Background:** marfil. La tarjeta de ramo personalizado es un campo frambuesa con grano.
- **Shadow Strategy:** plana en reposo; sombra de acción y borde dorado al pasar el cursor.
- **Border:** línea fina. Las tarjetas de elección llevan además un filete dorado interior a 10px.
- **Internal Padding:** 22px en tarjetas de arreglo y clamp(30px, 4vw, 48px) en elecciones.
- **Fotos del catálogo:** se muestran tal como vienen de la hoja (rectángulo 4:5 con recorte por cobertura). Al pasar el cursor se acercan 4%. Las no disponibles van en escala de grises.

### Inputs / Fields
- **Style:** fondo blanco, contorno de 1px en borde de campo, 12px de radio y 48px de alto.
- **Focus:** contorno de 3px en frambuesa honda.
- **Error / Disabled:** mensaje y borde en rojo vino (#9c2638); los botones deshabilitados bajan a 55% de opacidad.

### Navigation
- **Style:** cabecera marfil fija con el logo horizontal en frambuesa (ver «Logo e ícono»). Los enlaces van en la fuente del sistema a 13px.
- **States:** al pasar el cursor el enlace toma frambuesa; la página actual va en frambuesa con subrayado dorado de 2px separado 8px.
- **Mobile:** botón «Menú» en píldora que despliega los enlaces en columna; el carrito queda visible junto al menú.

### Logo e ícono
El logo lo entregó el dueño el 26 de noviembre de 2026: un lisianthus con botón dibujado a línea y el nombre «ÁUREA LIDIA · FLORERÍA» en Jost convertido a trazos, así que no carga ninguna fuente. Los archivos están en `resources/logo/` y el dibujo no se modifica.
- **Cabecera:** versión horizontal en frambuesa sobre marfil, de 64px de alto en escritorio, 56px hasta 900px y 52px en celular. Nunca por debajo de 40px.
- **Pie:** versión vertical en marfil sobre vino, de 112px de alto (96px en celular).
- **Pestaña:** `favicon.svg` es la flor sola, con el trazo engrosado de 9 a 13 para que se lea a 16px. Con el navegador en modo oscuro el trazo cambia a rubor. `resources/favicon.png` (32px, transparente) es el respaldo para Safari.
- **Pantalla de inicio del iPhone:** `apple-touch-icon.png` (180px), flor marfil sobre campo frambuesa; iOS redondea las esquinas.
- **Origen de los PNG:** ambos se generaron desde los SVG del paquete del dueño con Edge sin ventana.
- **Colores:** frambuesa sobre fondos claros, marfil sobre frambuesa o vino, y vino sobre rubor.

### Collage enmarcado
La firma del sitio. Tres fotos reales: arco grande (72% del ancho), óvalo abajo a la izquierda y medallón arriba a la derecha, superpuestos, con destellos dorados y pétalos detrás y la leyenda bajo el arco. Al cargar, el arco se asienta, el óvalo y el medallón aparecen y luego flotan en ciclos de 7.5–9s (±7px). Con el scroll, cada capa se desplaza a distinta velocidad (paralaje con `animation-timeline: scroll()`), y fuera de pantalla todo se pausa. Las fotos se sirven en AVIF y WebP en varios anchos desde `scripts/home-photos.py`.

### Campo frambuesa entre páginas
El fondo de la portada y de cada encabezado es un mismo campo (`view-transition-name: campo`). Al navegar cambia de tamaño en 0.55s mientras los textos salen y entran por encima y la cabecera se queda. Al abrir un arreglo, su foto viaja de la tarjeta a la ficha en 0.58s y la información del arreglo entra desde la derecha 0.14s después. Solo la tarjeta abierta recibe nombre de transición, y en el momento de salir: los elementos que los scripts vuelven a dibujar no llevan nombre fijo. El permiso `@view-transition` va en línea en el `<head>` de cada página. Las secciones de contenido aparecen una sola vez al desplazarse (0.7s, con subida de 22px o deslizamiento lateral en las elecciones); lo que ya está en pantalla al cargar no se oculta.

## Do's and Don'ts

### Do:
- **Do** usar la frambuesa como campo de regiones completas con texto marfil, y mantener el texto pequeño sobre zonas de frambuesa (#b8325e) o más oscuras.
- **Do** enmarcar las fotos propias de la florería con paspartú marfil y doble filete dorado, recortadas cerca de las flores.
- **Do** dejar visible el foco: 3px en frambuesa honda sobre claro y marfil sobre campos.
- **Do** mostrar las fotos del catálogo tal como vienen de la hoja de Google, en su rectángulo, con escala de grises solo para «No Disponible».
- **Do** servir las fotos nuevas en AVIF y WebP con `srcset` y `sizes`, con la principal en carga prioritaria y las de más abajo en carga diferida.
- **Do** animar solo con transform, translate, scale y opacity, y apagar flotación, paralaje, entradas y transiciones de página con `prefers-reduced-motion`.

### Don't:
- **Don't** usar fucsia ni magenta; el rosa vive entre la frambuesa y la frambuesa honda.
- **Don't** cambiar las fuentes ni agregar pesos de titular.
- **Don't** usar imágenes generadas por IA para representar el trabajo de la florería.
- **Don't** usar el oro como relleno ni como texto sobre claro, salvo el oro tinta.
- **Don't** poner franjas de color a un costado (border-left de más de 1px) en avisos o tarjetas; los avisos llevan borde completo de 1px.
- **Don't** agregar librerías de animación ni carruseles.
- **Don't** volverlo informal o infantil: nada de corazones, flores de caricatura, emojis ni rebotes.

## Contexto vigente del documento anterior

Este archivo reemplaza el sistema «editorial y botánico» del 9–16 de octubre de 2026. La versión anterior está en el historial de git. Lo no visual que sigue vigente vive en otros documentos:
- Producto, usuarios, restricciones y evidencia: `PRODUCT.md`.
- Arquitectura y generación del sitio: `docs/ARQUITECTURA.md` y `docs/FRONTEND-EDITORIAL.md`. Las páginas salen de `scripts/build.cjs` y nunca se editan los HTML generados.
- Catálogo, estados comerciales y disponibilidad: `docs/CATALOGO-GOOGLE-SHEETS.md`. «No» deja el arreglo visible en gris y sin solicitud; «Disponibilidad» pregunta antes de confirmar.
- Carrito y pagos: `docs/TIENDA.md` y `docs/PAGOS-CLIP.md`.
