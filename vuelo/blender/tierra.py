"""Prepara la Tierra del fondo: una lámina del mundo y otra, más fina, del Mediterráneo.

Lee: world_map.gpkg, el mapa que trae QGIS (Natural Earth, dominio público). Capa countries.
Escribe: vuelo/img/tierra.webp y vuelo/img/mediterraneo.webp.
Uso: python vuelo/blender/tierra.py "<ruta de world_map.gpkg>"
Tierra en blanco y mar en negro, con el borde suavizado: la página traza la costa donde vale la mitad.
"""
import sqlite3
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SALIDA = Path(__file__).resolve().parent.parent / "img"


def anillos(wkb, p=0):
    """Anillos (exterior, huecos) de un polígono o multipolígono WKB. Devuelve la lista y dónde acaba."""
    e = ">" if wkb[p] == 0 else "<"  # SpatiaLite pone aquí su propia marca, no un 1
    tipo, n = struct.unpack_from(e + "II", wkb, p + 1)
    p += 9
    dim = 2 + (tipo // 1000 in (1, 2)) + 2 * (tipo // 1000 == 3)
    salida = []
    for i in range(n):
        if tipo % 1000 == 6:
            r, p = anillos(wkb, p)
            salida += r
        else:
            m = struct.unpack_from(e + "I", wkb, p)[0]
            xy = np.frombuffer(wkb, e + "f8", m * dim, p + 4).reshape(m, dim)[:, :2]
            salida.append((i > 0, xy))
            p += 4 + m * dim * 8
    return salida, p


def leer(ruta):
    c = sqlite3.connect(Path(ruta).as_uri() + "?mode=ro&immutable=1", uri=True)
    for iso, g in c.execute("select iso_a2, geom from countries"):
        if g[:2] != b"GP":  # Rusia y Ucrania vienen en formato SpatiaLite: cabecera de 38 bytes
            yield iso, anillos(g, 38)[0]
            continue
        borde = (0, 32, 48, 48, 64)[(g[3] >> 1) & 7]
        yield iso, anillos(g, 8 + borde)[0]


def lamina(paises, oeste, este, sur, norte, ancho, borde, archivo):
    alto = round(ancho * (norte - sur) / (este - oeste))
    k = 2  # se dibuja al doble y se reduce, para que la costa no tenga dientes
    tierra = Image.new("L", (ancho * k, alto * k))
    d = ImageDraw.Draw(tierra)
    for _, partes in paises:
        for hueco, xy in partes:
            q = np.column_stack([(xy[:, 0] - oeste) / (este - oeste) * ancho * k,
                                 (norte - xy[:, 1]) / (norte - sur) * alto * k])
            if len(q) > 2:
                d.polygon([tuple(v) for v in q], fill=0 if hueco else 255)
    tierra = tierra.resize((ancho, alto), Image.LANCZOS).filter(ImageFilter.GaussianBlur(borde))
    tierra.convert("RGB").save(SALIDA / archivo, quality=90, method=6)
    print(archivo, tierra.size, (SALIDA / archivo).stat().st_size // 1024, "KB")


if __name__ == "__main__":
    mundo = list(leer(sys.argv[1]))
    lamina(mundo, -180, 180, -90, 90, 4096, 1.6, "tierra.webp")
    lamina(mundo, -25, 50, 20, 60, 3000, 2.2, "mediterraneo.webp")
