"""Dibuja la Tierra ilustrada del fondo: una lámina del mundo y otra, más fina, del Mediterráneo.

Lee: world_map.gpkg, el mapa que trae QGIS (Natural Earth, dominio público). Capa countries.
Escribe: vuelo/img/tierra.webp y vuelo/img/mediterraneo.webp.
Uso: python vuelo/blender/tierra.py "<ruta de world_map.gpkg>"
Los colores de la tierra son una ilustración, no datos de satélite.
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


def color(h):
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lamina(paises, oeste, este, sur, norte, ancho, archivo):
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
    tierra = tierra.resize((ancho, alto), Image.LANCZOS)
    m = np.asarray(tierra, float)[..., None] / 255
    grado = ancho / (este - oeste)
    halo = np.asarray(tierra.filter(ImageFilter.GaussianBlur(1.1 * grado)), float)[..., None] / 255

    lon = np.linspace(oeste, este, ancho)[None, :]
    lat = np.linspace(norte, sur, alto)[:, None]
    onda = 2.2 * np.sin(np.radians(lon * 7)) + 1.4 * np.sin(np.radians(lon * 17 + lat * 9))
    a = lat + onda
    capa = lambda x: (np.broadcast_to(x, (alto, ancho)))[..., None]
    # franjas de color por latitud; el Sáhara y Arabia, en ocre
    seco = suave(12, 18, a) * (1 - suave(31, 36, a)) * suave(-22, -16, lon) * (1 - suave(58, 72, lon))
    seco = np.maximum(seco, .75 * suave(-34, -29, a) * (1 - suave(-22, -17, a)) * suave(112, 118, lon) * (1 - suave(143, 150, lon)))
    templado = suave(33, 47, np.abs(a))
    frio = suave(56, 68, np.abs(a))
    hielo = np.maximum(suave(-62, -66, a), suave(60, 64, a) * suave(-58, -52, lon) * (1 - suave(-31, -25, lon)))
    t = color("8FA35A") * np.ones((alto, ancho, 1))
    for peso, tono in ((templado, "5F9468"), (frio, "8FAF9C"), (seco, "DDB877"), (hielo, "EEF5F5")):
        t += (color(tono) - t) * capa(peso)
    mar = color("0D5262") + (color("3A9DA8") - color("0D5262")) * np.clip(halo * 1.5, 0, 1)
    img = Image.fromarray(np.uint8(np.clip(mar * (1 - m) + t * m, 0, 255)))
    img.save(SALIDA / archivo, quality=82, method=6)
    print(archivo, img.size, (SALIDA / archivo).stat().st_size // 1024, "KB")


if __name__ == "__main__":
    mundo = list(leer(sys.argv[1]))
    lamina(mundo, -180, 180, -90, 90, 2048, "tierra.webp")
    lamina(mundo, -25, 50, 20, 60, 2048, "mediterraneo.webp")
