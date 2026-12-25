"""Modela y anima el Saturn V y el satélite del fondo, desde cero (fase 1: boceto con formas simples).

Lee: nada (sin modelos ni texturas descargados).
Escribe: vuelo/modelo/vuelo.glb
Uso: blender --background --factory-startup --python vuelo/blender/saturn_v.py
Unidades: metros. En Blender arriba es +Z; en glTF pasa a +Y.
Animación: un segundo del clip es una fase de la secuencia (T = 0 a 9). La página lo recorre con el scroll.
Medidas y fuentes: vuelo/blender/MEDIDAS.md
"""
import math
from pathlib import Path

import bpy

SALIDA = Path(__file__).resolve().parent.parent / "modelo" / "vuelo.glb"
FPS = 20

# --- Medidas en metros. H: alturas de abajo a arriba, sin solapes entre piezas
R1 = 10.06 / 2            # S-IC y S-II
R3 = 6.60 / 2             # S-IVB, Instrument Unit y base del adaptador
RS = 3.91 / 2             # módulo de servicio y de mando
H = dict(s1=42.65, anillo=4.98, s2=19.27, cono=5.78, s3=12.08, iu=0.91, sla_baja=2.08, sla_alta=6.46,
         sm=4.52, cm=2.85)
ALETAS = 19.2 / 2         # semienvergadura con aletas
BASE1 = 3.0               # donde empieza el cuerpo de la S-IC: z = 0 es la salida de las toberas F-1

z = 0
Z = {}
for k, h in H.items():
    Z[k] = z
    z += h
Z["les"], H["les"] = 100.46, 110.62 - 100.46  # la base de la torre abraza la punta del módulo de mando
print("ALTURA TOTAL", round(Z["les"] + H["les"], 2), "BASE DEL ADAPTADOR", round(Z["sla_baja"], 2), "BASE DEL MÓDULO", round(Z["sm"], 2))

bpy.ops.wm.read_factory_settings(use_empty=True)
esc = bpy.context.scene
esc.render.fps = FPS
esc.frame_start, esc.frame_end = 0, 9 * FPS


def lineal(c):
    return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4


def material(nombre, h, luz=0):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    b = [n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"][0]
    c = [lineal(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)] + [1]
    b.inputs["Base Color"].default_value = c
    b.inputs["Roughness"].default_value = .8
    b.inputs["Metallic"].default_value = 0
    if luz:
        b.inputs["Emission Color"].default_value = c
        b.inputs["Emission Strength"].default_value = luz
    return m


NOMBRES = ["blanco", "negro", "metal", "tobera", "fuego", "hidrogeno", "torre", "hormigon", "panel", "oro", "verde"]
MATS = [material("blanco", "F1F0EA"), material("negro", "20272E"), material("metal", "A9B4BA"),
        material("tobera", "5A5F63"), material("fuego", "FFB347", 1), material("hidrogeno", "A9D8F0", 1),
        material("torre", "B5482F"), material("hormigon", "B9BDB8"), material("panel", "24508A"),
        material("oro", "D9A441"), material("verde", "7E9A5C")]
B, N, M, T, F, J, TO, HO, P, O, V = range(11)


def tronco(perfil, color, n=32, c=(0, 0), tapas=True):
    """Superficie de revolución. perfil: [(z, radio)]; color: material o función (sector 0..n-1, tramo)."""
    v = [(c[0] + r * math.cos(2 * math.pi * (i + .5) / n), c[1] + r * math.sin(2 * math.pi * (i + .5) / n), zz)
         for zz, r in perfil for i in range(n)]
    f, m = [], []
    for k in range(len(perfil) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
            m.append(color(i, k) if callable(color) else color)
    if tapas:
        a = (len(perfil) - 1) * n
        f += [tuple(reversed(range(n))), tuple(range(a, a + n))]
        m += [color(0, 0) if callable(color) else color, color(0, len(perfil) - 2) if callable(color) else color]
    return v, f, m


def caja(x0, x1, y0, y1, z0, z1, color):
    v = [(x, y, zz) for zz in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return v, f, [color] * 6


def objeto(nombre, piezas, pos=(0, 0, 0), padre=None):
    """Une piezas en un objeto cuyo origen está en pos. Las piezas van en coordenadas relativas a ese origen."""
    vs, fs, ms = [], [], []
    for v, f, m in piezas:
        n = len(vs)
        vs += v
        fs += [tuple(i + n for i in c) for c in f]
        ms += m
    usados = sorted(set(ms))
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(vs, [], fs)
    for i in usados:
        me.materials.append(MATS[i])
    for p, m in zip(me.polygons, ms):
        p.material_index = usados.index(m)
        p.use_smooth = False
    me.update()
    o = bpy.data.objects.new(nombre, me)
    o.location = pos
    o.parent = padre
    esc.collection.objects.link(o)
    return o


def cuadrante(i, n=32):
    return i * 4 // n


def tobera(x, y, alto, r, z0=0):
    return tronco([(z0 - alto, r), (z0 - alto * .45, r * .72), (z0, r * .3)], T, 16, (x, y))


# --- S-IC: cinco F-1, cuatro carenados con aleta y paneles negros alternos
h = H["s1"]
c = h / 2


def pinta_s1(i, k):
    q = cuadrante(i)
    if k == 0:
        return N if q % 2 else B
    if k == 4:                                      # unión con el anillo: paños negros alternos
        return N if (i // 4) % 2 else B
    return M if k == 2 else B                       # entre los dos tanques, chapa corrugada gris


piezas = [tronco([(-c + BASE1, R1), (-c + 11, R1), (-c + 21, R1), (-c + 27.5, R1), (c - 3.6, R1), (c, R1)], pinta_s1)]
for k in range(4):
    a = math.pi / 4 + k * math.pi / 2
    x, y = math.cos(a), math.sin(a)
    piezas.append(tobera(x * 4.62, y * 4.62, 3.6, 1.85, -c + 3.6))
    piezas.append(tronco([(-c + 1.6, 1.95), (-c + 9.5, .25)], B, 12, (x * 4.75, y * 4.75)))
    dx, dy = -y * .12, x * .12
    r0, r1 = R1, ALETAS
    v = [(x * r + s * dx, y * r + s * dy, zz) for s in (-1, 1) for r, zz in
         ((r0, -c + 2.6), (r1, -c + 1.2), (r1, -c + 3.2), (r0, -c + 7.4))]
    piezas.append((v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], [M] * 6))
piezas.append(tobera(0, 0, 3.6, 1.85, -c + 3.6))
s1 = objeto("s1", piezas, (0, 0, Z["s1"] + c))
objeto("llama1", [tronco([(-52, .4), (-30, 3.4), (-9, 4.7), (0, 4.4)], F, 16)], (0, 0, -c + .4), s1)

# --- Anillo interetapas S-IC/S-II: se suelta aparte
c = H["anillo"] / 2
anillo = objeto("anillo", [tronco([(-c, R1), (c, R1)], lambda i, k: N if (i // 4) % 2 else B, tapas=False),
                           tronco([(c, R1 * .97), (-c, R1 * .97)], M, tapas=False)], (0, 0, Z["anillo"] + c))

# --- S-II: cinco J-2; el cono interetapas se queda con ella
h = H["s2"] + H["cono"]
c = h / 2
piezas = [tronco([(-c, R1), (-c + .7, R1), (-c + H["s2"] - .8, R1), (-c + H["s2"], R1), (c - .5, R3), (c, R3)],
                 lambda i, k: N if k == 0 or (k == 3 and cuadrante(i) % 2) else M if k == 2 else B)]
for x, y in [(0, 0)] + [(2.67 * math.cos(math.pi / 4 + k * math.pi / 2), 2.67 * math.sin(math.pi / 4 + k * math.pi / 2)) for k in range(4)]:
    piezas.append(tobera(x, y, 3.0, 1.0, -c))
s2 = objeto("s2", piezas, (0, 0, Z["s2"] + c))
objeto("llama2", [tronco([(-24, .3), (-9, 3.3), (0, 3.4)], J, 16)], (0, 0, -c - 3), s2)

# --- S-IVB con el Instrument Unit y la parte fija del adaptador: un J-2
h = H["s3"] + H["iu"] + H["sla_baja"]
c = h / 2
zi = -c + H["s3"]
za = zi + H["iu"]
R_SLA = lambda zz: R3 + (RS - R3) * zz / (H["sla_baja"] + H["sla_alta"])
s3 = objeto("s3", [tronco([(-c, R3), (-c + 2.4, R3), (zi, R3)], lambda i, k: M if k == 0 else B),
                   tronco([(zi, R3 * 1.004), (za, R3 * 1.004)], N),
                   tronco([(za, R3), (c, R_SLA(H["sla_baja"]))], B, tapas=False),
                   tronco([(c, R_SLA(H["sla_baja"]) * .97), (za, R3 * .97)], M, tapas=False),
                   tobera(0, 0, 3.0, 1.0, -c)], (0, 0, Z["s3"] + c))
objeto("llama3", [tronco([(-13, .2), (-5, 1.1), (0, .95)], J, 16)], (0, 0, -c - 3), s3)

# --- Cuatro paneles del adaptador, con la bisagra abajo
paneles = []
hp = H["sla_alta"]
ra, rb = R_SLA(H["sla_baja"]), RS
for k in range(4):
    a0 = k * math.pi / 2
    medio = a0 + math.pi / 4
    v, f, m = [], [], []
    n = 8
    for g, col in ((1, B), (.97, M)):
        b0 = len(v)
        for zz, r in ((0, ra * g), (hp, rb * g)):
            for i in range(n + 1):
                a = a0 + (i / n) * math.pi / 2 - medio
                v.append((r * math.cos(a) - ra, r * math.sin(a), zz))
        for i in range(n):
            q = (b0 + i, b0 + i + 1, b0 + n + 2 + i, b0 + n + 1 + i)
            f.append(q if g == 1 else tuple(reversed(q)))
            m.append(col)
    eje = bpy.data.objects.new(f"bisagra{k}", None)
    eje.location = (ra * math.cos(medio), ra * math.sin(medio), c)
    eje.rotation_euler = (0, 0, medio)
    eje.parent = s3
    esc.collection.objects.link(eje)
    paneles.append(objeto(f"panel{k}", [(v, f, m)], (0, 0, 0), eje))

# --- Módulo de servicio y de mando
c = (H["sm"] + H["cm"]) / 2
zc = -c + H["sm"]
csm = objeto("csm", [tronco([(-c, RS), (zc - .5, RS), (zc, RS)], lambda i, k: M if k == 0 else B),
                     tronco([(zc, RS), (c, .12)], M),
                     tobera(0, 0, 2.8, 1.2, -c)], (0, 0, Z["sm"] + c))

# --- Torre de escape
h = H["les"]
c = h / 2
piezas = [tronco([(-c + 3, .33), (c - 1, .33), (c, .05)], B, 12), tronco([(-c + 3, .6), (-c + 3.5, .33)], B, 12)]
for k in range(4):
    a = math.pi / 4 + k * math.pi / 2
    x, y = math.cos(a), math.sin(a)
    q = .07
    v = [(x * r + i * q, y * r + j * q, zz) for zz, r in ((-c, .86), (-c + 3.1, .42)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    piezas.append((v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], [M] * 6))
les = objeto("les", piezas, (0, 0, Z["les"] + c))
objeto("llama4", [tronco([(-7, .1), (-2, .8), (0, .5)], F, 12)], (0, 0, -c + 2.6), les)

# --- Satélite de diseño propio: cuerpo, telescopio con visera, antena y dos alas de tres paneles
SAT0 = Z["sla_baja"] + 2.9
sat = objeto("sat", [caja(-1, 1, -1, 1, -1.5, 1.5, O), caja(-1.04, 1.04, -1.04, 1.04, -.2, .25, B),
                     tronco([(1.5, .72), (2.7, .72), (3.1, .82)], N, 20),
                     tronco([(3.11, .6), (3.12, .6)], P, 20),
                     tronco([(-1.9, .1), (-1.5, .1)], M, 8), tronco([(-2.2, .55), (-1.9, .15)], M, 16)], (0, 0, SAT0))
alas = []
for s in (1, -1):
    padre = sat
    pos = (s * 1.1, -s * 1.0, 0)
    for k in range(3):
        piezas = [caja(*sorted((0, s * 1.96)), -.03, .03, -1.4, 1.4, P),
                  caja(*sorted((s * .04, s * 1.92)), -.04, .04, -.05, .05, M)]
        o = objeto(f"ala{'DI'[s < 0]}{k}", piezas, pos, padre)
        alas.append((o, k, s))
        padre, pos = o, (s * 2.0, 0, 0)

# --- Torre de lanzamiento y plataforma, muy simples
suelo = objeto("suelo", [caja(-20, 24, -20, 20, -14, -4, HO), tronco([(-30, 4500), (-14, 4500)], V, 48)])
torre = [caja(14, 22, -5, 5, z0, z0 + .8, TO) for z0 in range(-5, 112, 9)]
torre += [caja(x, x + 1, y, y + 1, -5.5, 112, TO) for x in (14, 21) for y in (-5, 4)]
torre += [caja(5.6, 14, -.8, .8, zz, zz + 1.4, TO) for zz in (38, 60, 82)] + [caja(17.2, 18.8, -1, 1, 112, 122, TO)]
objeto("torre", torre, padre=suelo)


# --- Animación
def clave(o, t, loc=None, rot=None):
    if loc is not None:
        o.location = loc
        o.keyframe_insert("location", frame=t * FPS)
    if rot is not None:
        o.rotation_euler = [math.radians(a) for a in rot]
        o.keyframe_insert("rotation_euler", frame=t * FPS)


def soltar(o, t0, t1, d, giro):
    """La pieza sigue unida hasta t0 y en t1 está a d metros y girada."""
    p = tuple(o.location)
    clave(o, t0, p, (0, 0, 0))
    clave(o, t1, tuple(a + b for a, b in zip(p, d)), giro)


soltar(s1, 1.0, 1.75, (-9, 0, -120), (0, -16, 25))
soltar(anillo, 1.6, 2.1, (4, 0, -75), (0, 14, 0))
soltar(les, 2.2, 2.75, (45, 0, 95), (0, 50, 0))
soltar(s2, 3.0, 3.75, (6, 0, -95), (0, 12, 20))
soltar(csm, 4.15, 4.8, (-9, -4, 34), (0, -20, 0))
for p in paneles:                                   # se abren unos 45 grados
    clave(p, 4.7, rot=(0, 0, 0))
    clave(p, 5.3, rot=(0, 45, 0))
sube = tuple(sat.location)
clave(sat, 5.4, sube, (0, 0, 0))
clave(sat, 6.1, (0, 0, SAT0 + 13), (0, 0, 0))
clave(sat, 6.5, (0, 0, SAT0 + 24), (0, 0, 0))
clave(sat, 7.2, (0, 0, SAT0 + 80), (-130, 0, 0))
for o, k, s in alas:                                # plegadas en acordeón sobre los costados
    plegada = (90 if k == 0 else 180 if k == 1 else -180) * s * (1 if s > 0 else -1)
    clave(o, 7.3 + .12 * k, rot=(0, 0, plegada))
    clave(o, 7.85 + .12 * k, rot=(0, 0, 0))

esc.frame_set(0)
tris = 0
for o in esc.objects:
    if o.type == "MESH":
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
bpy.ops.export_scene.gltf(filepath=str(SALIDA), export_format="GLB", export_yup=True, export_animations=True,
                          export_animation_mode="SCENE", export_force_sampling=True, export_cameras=False,
                          export_lights=False, export_texcoords=False, export_normals=False, export_extras=False)
print("TRIANGULOS", tris, "KB", SALIDA.stat().st_size // 1024)
