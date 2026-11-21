"""Genera las fotos de la portada en AVIF y WebP, en varios anchos, y la imagen para compartir.

Lee los recortes de resources/fotos/ (fotos reales de ramos de la florería, sin metadatos de
ubicación) y nunca los modifica. Escribe en resources/optimized/ y data/home-photos.json.
Cada archivo generado lleva su origen: en el JPEG va dentro del archivo y en AVIF y WebP en un
.json al lado (el formato que lee `impeccable embed-prompt --read`).
Uso: python scripts/home-photos.py
"""
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageDraw
import json

ORIGEN = ('Origen: foto real de un ramo de Áurea Lidia, tomada con celular y proporcionada por el dueño '
          '(no generada por IA). Versión web de resources/fotos/{name}.jpg hecha con scripts/home-photos.py.')
ORIGEN_COMPARTIR = ('Origen: composición hecha con scripts/home-photos.py sobre la foto real '
                    'resources/fotos/ramo-grande-lateral.jpg; el campo, los filetes y los destellos están dibujados (sin IA).')


def provenance(path, text):
    """Deja el origen junto a un AVIF o WebP, como lo hace impeccable embed-prompt."""
    stamp = datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')
    Path(f'{path}.json').write_text(json.dumps({'prompt': text, 'createdAt': stamp}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')


root = Path(__file__).resolve().parent.parent
source = root / 'resources' / 'fotos'
target = root / 'resources' / 'optimized'
target.mkdir(parents=True, exist_ok=True)

# Anchos pensados para el tamaño en pantalla de cada marco (1x y 2x en celular y escritorio).
WIDTHS = {
    'ramo-grande': (480, 720, 960),
    'ramo-ferrero': (320, 520),
    'ramo-rosas-rojas': (240, 400),
    'ramo-grande-lateral': (400, 640, 880),
}
FORMATS = (('avif', {'quality': 60, 'speed': 4}), ('webp', {'quality': 80, 'method': 6}))

manifest = {}
for name, widths in WIDTHS.items():
    with Image.open(source / f'{name}.jpg') as image:
        image = image.convert('RGB')
        entry = {fmt: [] for fmt, _ in FORMATS}
        for width in widths:
            height = round(image.height * width / image.width)
            resized = image.resize((width, height), Image.LANCZOS)
            for fmt, options in FORMATS:
                file = f'{name}-{width}.{fmt}'
                resized.save(target / file, fmt.upper(), **options)
                provenance(target / file, ORIGEN.format(name=name))
                entry[fmt].append({'src': f'resources/optimized/{file}', 'width': width, 'height': height})
        manifest[name] = entry

# Imagen para compartir (1200 x 630): el ramo grande en un medallón dorado sobre el campo frambuesa.
# Se dibuja al doble de tamaño y se reduce para suavizar los bordes. El medallón queda al centro
# para que los recortes cuadrados de WhatsApp lo muestren completo.
S = 2
W, H = 1200 * S, 630 * S
card = Image.new('RGB', (W, H))
draw = ImageDraw.Draw(card)
top, bottom = (184, 50, 94), (151, 38, 75)
for y in range(H):
    t = y / (H - 1)
    draw.line([(0, y), (W, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
d = 500 * S
cx, cy = W // 2, H // 2
with Image.open(source / 'ramo-grande-lateral.jpg') as photo:
    photo = photo.convert('RGB')
    side = min(photo.size)
    left, upper = (photo.width - side) // 2, (photo.height - side) // 2
    photo = photo.crop((left, upper, left + side, upper + side)).resize((d, d), Image.LANCZOS)
mask = Image.new('L', (d, d), 0)
ImageDraw.Draw(mask).ellipse([0, 0, d - 1, d - 1], fill=255)
mat = 14 * S
draw.ellipse([cx - d // 2 - mat, cy - d // 2 - mat, cx + d // 2 + mat, cy + d // 2 + mat], fill=(255, 248, 241))
card.paste(photo, (cx - d // 2, cy - d // 2), mask)
for gap, width in ((26 * S, 2 * S), (36 * S, 1 * S)):
    r = d // 2 + gap
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(232, 203, 140), width=width)

def sparkle(x, y, r):
    k = r * 0.22
    draw.polygon([(x, y - r), (x + k, y - k), (x + r, y), (x + k, y + k), (x, y + r), (x - k, y + k), (x - r, y), (x - k, y - k)], fill=(232, 203, 140))

for x, y, r in ((300, 170, 22), (250, 440, 12), (905, 150, 14), (950, 455, 24), (1010, 300, 9)):
    sparkle(x * S, y * S, r * S)
card = card.resize((W // S, H // S), Image.LANCZOS)
card.save(target / 'compartir.jpg', 'JPEG', quality=86, optimize=True, progressive=True,
          comment=b'impeccable:prompt\x00' + ORIGEN_COMPARTIR.encode('utf-8'))
manifest['compartir'] = {'jpg': [{'src': 'resources/optimized/compartir.jpg', 'width': 1200, 'height': 630}]}

# Saltos de línea Unix: así el archivo es idéntico al que guarda git (*.json eol=lf) y data/build-state.json coincide en cualquier copia.
(root / 'data' / 'home-photos.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
print(f'{len(WIDTHS)} fotos de portada en AVIF y WebP, más la imagen para compartir.')
