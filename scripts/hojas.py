"""Genera hojas A4 en español e inglés sin remuestrear el símbolo."""
from pathlib import Path

from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFont

registerFont(TTFont("Vera", "Vera.ttf"))
registerFont(TTFont("Vera-Bold", "VeraBd.ttf"))

ROOT = Path(__file__).resolve().parents[1]
DOT = 72 / 600
W, H = A4
LEFT, RIGHT = 19 * mm, W - 19 * mm
BRAND = "PhotoQr"
SHEETS = (
    ("7KiB", 320, 7, "versión recomprimida", "recompressed"),
    ("original", 432, 14, "original exacto", "original file"),
)


def marks(c, edge, en):
    """Línea de control independiente del margen blanco del símbolo."""
    x, y = RIGHT - 50 * mm, 76
    c.setStrokeGray(0)
    c.setLineWidth(0.85)
    c.line(x, y, RIGHT, y)
    for i in range(6):
        h = 5 if i in (0, 5) else 2.5
        c.line(x + i * 10 * mm, y - h, x + i * 10 * mm, y + h)
    c.setFont("Vera-Bold", 10)
    c.drawCentredString(x + 25 * mm, y + 12, "50 mm")
    c.setFont("Vera", 9)
    c.drawCentredString(x + 25 * mm, y - 19, "Scale check" if en else "Control de escala")
    c.setFont("Vera", 10)
    side = f"{edge/mm:.2f}"
    legend = "Side length including white border" if en else "Lado con margen blanco incluido"
    if not en:
        side = side.replace(".", ",")
    c.drawCentredString(W / 2, 193, f"{legend} · {side} mm")


def load_symbol(stem, modules, kib, source):
    size = (source / f"{stem}.jxl").stat().st_size
    if not 0 < size <= kib * 1024:
        raise ValueError(f"{stem} excede el perfil de {kib} KiB.")
    pixels = modules * 8
    with Image.open(source / f"{stem}.png") as png:
        if png.size != (pixels, pixels):
            raise ValueError(f"{stem} debe medir {pixels} × {pixels} píxeles.")
        colors = png.convert("RGBA").getcolors(2)
        if not colors or {rgba for _, rgba in colors} != {
            (255, 255, 255, 255), (0, 0, 0, 255)
        }:
            raise ValueError(f"{stem} requiere negro y blanco puros, sin transparencia.")
        return png.convert("1", dither=Image.Dither.NONE), size


def make_sheet(target, key, kib, label, mono, size, en):
    name = "Sunset" if en else "Atardecer"
    path = target / f"{name}-{key}.pdf"
    c = Canvas(str(path), pagesize=A4, pageCompression=1, lang="en" if en else "es-PY")
    c.setTitle(f"{BRAND} · {name} · {kib} KiB · {label}")
    c.setAuthor(BRAND)
    c.setCreator(BRAND)
    c.setSubject("Black and white code containing a JPEG XL image for 600 dpi laser printing"
                 if en else "Símbolo monocromo de una imagen JPEG XL para impresión láser a 600 ppp")
    c.setFillGray(0)
    c.setFont("Vera-Bold", 19)
    c.drawString(LEFT, 784, BRAND)
    c.setFont("Vera-Bold", 9)
    c.drawRightString(RIGHT, 786, "LASER PRINTING    /    A4    /    600 dpi"
                      if en else "IMPRESIÓN LÁSER    /    A4    /    600 ppp")
    c.setLineWidth(0.65)
    c.line(LEFT, 767, RIGHT, 767)
    c.setFont("Vera-Bold", 31)
    c.drawString(LEFT, 714, name)
    c.setFont("Vera-Bold", 13)
    c.drawRightString(RIGHT, 731, f"{kib} KiB · {label}")
    c.setFont("Vera", 11)
    length = f"{size:,}" if en else f"{size:,}".replace(",", ".")
    image_label = "JPEG XL image" if en else "Imagen JPEG XL"
    c.drawRightString(RIGHT, 713, f"{image_label} · {length} bytes")

    # En el PDF el origen es la esquina inferior izquierda, en puntos de 1/72".
    # Un píxel del original corresponde a un punto físico de una láser de 600 ppp.
    pixels = mono.width
    edge = pixels * DOT
    x = round((W - edge) / (2 * DOT)) * DOT
    y = round((450 - edge / 2) / DOT) * DOT
    c.drawInlineImage(mono, x, y, width=edge, height=edge)
    marks(c, edge, en)

    c.setLineWidth(0.65)
    c.line(LEFT, 171, RIGHT, 171)
    c.setFont("Vera-Bold", 11)
    c.drawString(LEFT, 146, "Print at 100% scale on white paper"
                 if en else "Imprimí al 100 % en papel blanco")
    c.setFont("Vera", 10)
    c.drawString(LEFT, 130, "Turn off “Fit to page”. Measure the scale line with a ruler."
                 if en else "Desactivá el ajuste a página. Medí la línea de control con una regla.")
    c.setFont("Vera-Bold", 11)
    c.drawString(LEFT, 101, f"Recover the image with {BRAND}"
                 if en else f"Recuperá la imagen con {BRAND}")
    c.setFont("Vera", 9.5)
    c.drawString(LEFT, 85, "Take a clear photo straight on with all four corners visible."
                 if en else "Sacá una foto nítida de frente con las cuatro esquinas visibles.")
    c.drawString(LEFT, 70, "Open Develop, choose Load code and select the photo."
                 if en else "Abrí Revelado, elegí Cargar código y seleccioná la foto.")
    c.drawString(LEFT, 55, f"This code uses a custom {BRAND} format."
                 if en else f"Este símbolo usa un formato propio de {BRAND}.")
    c.showPage()
    c.save()
    print(f"{path} · {size} bytes de JXL · {edge/mm:.3f} mm · {pixels} px a 600 ppp")


def generate(source=ROOT / "output/laser", target=ROOT / "output/pdf"):
    target.mkdir(parents=True, exist_ok=True)
    for key, modules, kib, es_label, en_label in SHEETS:
        mono, size = load_symbol(f"Atardecer-{key}", modules, kib, source)
        make_sheet(target, key, kib, es_label, mono, size, en=False)
        make_sheet(target, key, kib, en_label, mono, size, en=True)


if __name__ == "__main__":
    generate()
