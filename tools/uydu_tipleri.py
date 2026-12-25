# lookstar19 uydu tipleri: NASA modeli olmayan uydular için Blender'da betikle üretilen temsili 3B modeller (web/models/tip/*.glb; git'te değil, 'tip' paketi: docs/varliklar.md).
# Uydu → model eşlemesi site/lib/sattype.js'te. Ölçüler GCAT'tan (boy, çap, açıklık; metre), biçim tasarımın genel
# düzeninden (fotoğrafla karşılaştırılan tipler: docs/modeller.md §6); ayrıntılar temsilidir, üretici CAD'i değildir. web/models/fam (canlı gökyüzü, çok düşük poligon) bundan ayrıdır.
#
# Kullanım (Blender uygulamasıyla ya da `pip install bpy`):
#   blender --background --python tools/uydu_tipleri.py -- <çıktı> [anahtar …]
#   python3 tools/uydu_tipleri.py -- <çıktı> [anahtar …]
# Ardından: node tools/model/tip_sikistir.mjs <çıktı> web/models/tip   (meshopt + WebP)
#
# Eksenler: +Z başucu, -Z nadir (Dünya), -Y uçuş yönü, X güneş paneli ekseni. glTF'te Y yukarı.
import bpy, bmesh, sys, os, math, random
import numpy as np
from mathutils import Matrix, Vector, Euler

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ARGS[0] if ARGS else '/tmp/tip'
ONLY = set(ARGS[1:])
os.makedirs(OUT, exist_ok=True)
TIPS = {}
def tip(f):
    assert f.__name__ not in TIPS, 'aynı anahtar iki kez: ' + f.__name__
    TIPS[f.__name__] = f; return f


# ---- dokular (numpy ile, karo olarak tekrar eder) ----
def image(name, a, noncolor=False):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    if noncolor: im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([a, np.ones((h, w))]).astype(np.float32).ravel()); im.pack()
    return im

def cell_tex(name, base, line, n=256):                               # 2 × 4 hücre: hücre arası boşluk, ince ızgara, iki toplama çubuğu
    a = np.zeros((n, n, 3)); rng = np.random.default_rng(3)
    for r in range(4):
        for c in range(2):
            y0, y1, x0, x1 = r * n // 4, (r + 1) * n // 4, c * n // 2, (c + 1) * n // 2
            a[y0:y1, x0:x1] = np.array(base) * (0.9 + 0.22 * rng.random())
            a[y0:y1, x0 + 40:x0 + 42] = a[y0:y1, x0 + 86:x0 + 88] = line
            a[y0:y0 + 2, x0:x1] = a[y1 - 1:y1, x0:x1] = np.array(line) * 0.75
            a[y0:y1, x0:x0 + 2] = a[y0:y1, x1 - 1:x1] = np.array(line) * 0.75
    a[::8] = a[::8] * 0.94 + 0.02
    return image(name, a)

def foil_normal(n=256):                                              # buruşuk folyo: periyodik Voronoi yüzeyleri (her hücre ayrı eğim)
    rng = np.random.default_rng(7); k = 130; p = rng.random((k, 2)); g = rng.normal(0, 0.11, (k, 2))
    y, x = np.mgrid[0:n, 0:n] / n; d = np.full((n, n), 9.0); idx = np.zeros((n, n), int)
    for i in range(k):
        dx = np.abs(x - p[i, 0]); dy = np.abs(y - p[i, 1]); dx = np.minimum(dx, 1 - dx); dy = np.minimum(dy, 1 - dy)
        q = dx * dx + dy * dy; m = q < d; d[m] = q[m]; idx[m] = i
    v = np.dstack([g[idx], np.ones((n, n))]); v /= np.linalg.norm(v, axis=2, keepdims=True)
    return image('folyo_n', v * 0.5 + 0.5, True)


# ---- malzemeler: ad → (renk, metalik, pürüz, doku) ----
MATS = {
    'altin': ((0.78, 0.50, 0.13), 0.40, 0.36, 'foil'), 'bakir': ((0.55, 0.29, 0.10), 0.40, 0.42, 'foil'), 'gumus': ((0.70, 0.71, 0.73), 0.40, 0.34, 'foil'),
    'siyahmli': ((0.035, 0.035, 0.04), 0.1, 0.5, 'foil'), 'beyaz': ((0.82, 0.82, 0.80), 0.0, 0.55, None), 'gri': ((0.36, 0.37, 0.39), 0.3, 0.5, None),
    'metal': ((0.60, 0.61, 0.63), 0.40, 0.32, None), 'koyu': ((0.07, 0.07, 0.08), 0.1, 0.5, None), 'cam': ((0.01, 0.015, 0.03), 0.2, 0.08, None),
    'ayna': ((0.80, 0.83, 0.86), 0.4, 0.12, None), 'anten': ((0.70, 0.68, 0.62), 0.0, 0.7, None), 'yama': ((0.62, 0.42, 0.18), 0.3, 0.45, None),
    'yesil': ((0.22, 0.30, 0.20), 0.0, 0.7, None), 'karbon': ((0.045, 0.045, 0.05), 0.05, 0.6, None), 'yansitici': ((0.62, 0.44, 0.34), 0.40, 0.35, None), 'ag': ((0.62, 0.50, 0.26), 0.4, 0.5, None),
    'hucre': ((1, 1, 1), 0.2, 0.25, 'cell'), 'hucre_koyu': ((1, 1, 1), 0.2, 0.25, 'cell2'), 'hucre_bakir': ((1, 1, 1), 0.2, 0.35, 'cell3'), 'arka': ((0.50, 0.42, 0.28), 0.0, 0.7, None),
}
_mats, _img = {}, {}
def mat(name):
    if name in _mats: return _mats[name]
    c, me, ro, tx = MATS[name]
    if not _img:
        _img['cell'] = cell_tex('hucre', (0.13, 0.20, 0.44), (0.62, 0.66, 0.74)); _img['cell2'] = cell_tex('hucre_koyu', (0.09, 0.10, 0.17), (0.40, 0.42, 0.48)); _img['cell3'] = cell_tex('hucre_bakir', (0.24, 0.13, 0.08), (0.85, 0.45, 0.22)); _img['foil'] = foil_normal()
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = me; b.inputs['Roughness'].default_value = ro
    if tx:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = _img[tx]
        if tx == 'foil':
            nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
        else: nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    _mats[name] = m; return m


class S:
    """Uydu kurucu: her parça kendi malzemesiyle bir bmesh'e eklenir. M: geçerli yerel çerçeve."""
    def __init__(s, u=1.0): s.bm = {}; s.u = u; s.M = Matrix.Identity(4)       # u: ayrıntı ölçeği (m): pah ve folyo karosu buna göre
    def b(s, m):
        if m not in s.bm: s.bm[m] = bmesh.new(); s.bm[m].loops.layers.uv.new('UVMap')
        return s.bm[m]
    def put(s, m, tmp, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False, uv=None):
        T = s.M @ Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces); dst = s.b(m); L = dst.loops.layers.uv.active; vs = [dst.verts.new(T @ v.co) for v in tmp.verts]; tmp.verts.index_update()
        k = uv or 1.0 / (0.7 * s.u)
        for f in tmp.faces:
            try: nf = dst.faces.new([vs[v.index] for v in f.verts])
            except ValueError: continue
            nf.smooth = smooth and len(f.verts) < 5; n = f.normal; ax = max(range(3), key=lambda i: abs(n[i])); i, j = [(1, 2), (0, 2), (0, 1)][ax]
            for l, v in zip(nf.loops, f.verts): l[L].uv = (v.co[i] * k, v.co[j] * k)
        tmp.free()
    def box(s, m, size, loc=(0, 0, 0), rot=(0, 0, 0), bev=None, uv=None):
        t = bmesh.new(); bmesh.ops.create_cube(t, size=1); bmesh.ops.scale(t, vec=size, verts=t.verts)
        w = min(min(size) * 0.25, 0.018 * s.u) if bev is None else bev
        if w > 0: bmesh.ops.bevel(t, geom=t.edges[:], offset=w, segments=1, affect='EDGES')
        s.put(m, t, loc, rot, uv=uv)
    def cyl(s, m, r, h, loc=(0, 0, 0), rot=(0, 0, 0), r2=None, seg=24, uv=None):
        t = bmesh.new(); bmesh.ops.create_cone(t, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h); s.put(m, t, loc, rot, smooth=seg > 8, uv=uv)
    def tube(s, m, r, h, loc=(0, 0, 0), rot=(0, 0, 0), seg=24, th=0.06):          # içi boş boru (teleskop kovanı, sığınak)
        s.lathe(m, [(r, -h / 2), (r, h / 2), (r * (1 - th), h / 2), (r * (1 - th), -h / 2)], loc, rot, seg)
    def lathe(s, m, prof, loc=(0, 0, 0), rot=(0, 0, 0), seg=24):                 # (r, z) profili Z çevresinde
        t = bmesh.new(); R = [[t.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)] if r > 1e-6 else [t.verts.new((0, 0, z))] for r, z in prof]
        for A, B in zip(R, R[1:]):
            for i in range(seg):
                q = [A[i % len(A)], A[(i + 1) % len(A)], B[(i + 1) % len(B)], B[i % len(B)]]; q = list(dict.fromkeys(q))
                if len(q) > 2: t.faces.new(q)
        s.put(m, t, loc, rot, smooth=True)
    def prism(s, m, pts, h, loc=(0, 0, 0), rot=(0, 0, 0)):                       # XY çokgeni, Z boyunca h
        t = bmesh.new(); a = [t.verts.new((x, y, -h / 2)) for x, y in pts]; b = [t.verts.new((x, y, h / 2)) for x, y in pts]; n = len(pts)
        t.faces.new(a[::-1]); t.faces.new(b); [t.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])) for i in range(n)]
        bmesh.ops.bevel(t, geom=t.edges[:], offset=0.015 * s.u, segments=1, affect='EDGES'); s.put(m, t, loc, rot)
    def rod(s, m, p, q, r, seg=6):
        p, q = Vector(p), Vector(q); d = q - p; e = d.to_track_quat('Z', 'Y').to_euler(); s.cyl(m, r, d.length, (p + q) / 2, [math.degrees(a) for a in e], seg=seg)
    def sphere(s, m, r, loc=(0, 0, 0), seg=24):
        t = bmesh.new(); bmesh.ops.create_uvsphere(t, u_segments=seg, v_segments=seg // 2, radius=r); s.put(m, t, loc, smooth=True)
    def dish(s, r, loc=(0, 0, 0), rot=(0, 0, 0), m='beyaz', fd=0.4, feed=True, back=None, seg=32):   # parabol; ağız +Z
        f = 2 * r * fd; z = lambda x: x * x / (4 * f); N = 7; th = 0.03 * r
        s.lathe(m, [(r * i / N, z(r * i / N)) for i in range(N + 1)] + [(r, z(r) - th)] + [(r * i / N, z(r * i / N) - th) for i in range(N - 1, -1, -1)], loc, rot, seg)
        T = s.M; s.M = T @ Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
        if feed:
            for k in range(3): a = k * 2.0944; s.rod('gri', (r * .8 * math.cos(a), r * .8 * math.sin(a), z(r * .8)), (0, 0, f * .92), r * .012, 4)
            s.cyl('gri', r * .11, r * .06, (0, 0, f * .93), seg=12); s.cyl('metal', r * .07, r * .25, (0, 0, r * .12), r2=r * .045, seg=12)
        s.cyl(back or 'gri', r * .16, r * .14, (0, 0, -r * .08), seg=12); s.M = T
    def array(s, w, l, origin, direc=1, segs=4, t=None, cell='hucre', cs=None, yoke=0.0, rot=0, gap=None, axis='X', back='arka'):
        """Kanat: origin'den ±X (ya da +Z) boyunca l uzunluk, w genişlik; segs menteşeli bölme; rot: kendi ekseni çevresinde açı."""
        t = t or 0.012 * max(w, 0.1); gap = 0.012 * l / segs * 2 if gap is None else gap; cs = cs or max(w / 8, 0.02)
        T = s.M; s.M = T @ Matrix.Translation(origin) @ (Matrix.Rotation(math.radians(-90 * 1), 4, 'Y') if axis == 'Z' else Matrix.Rotation(math.pi if direc < 0 else 0, 4, 'Z')) @ Matrix.Rotation(math.radians(rot), 4, 'X')
        if yoke:
            rr = max(0.012 * w, 0.003 * s.u); s.cyl('metal', rr * 2, yoke * .3, (yoke * .12, 0, 0), (0, 90, 0), seg=10)
            s.rod('gri', (yoke * .2, 0, 0), (yoke, w * .36, 0), rr); s.rod('gri', (yoke * .2, 0, 0), (yoke, -w * .36, 0), rr); s.rod('gri', (yoke, w * .4, 0), (yoke, -w * .4, 0), rr)
        L = l / segs
        for i in range(segs):
            x = yoke + L * (i + .5); s.box(back, (L - gap, w, t), (x, 0, 0), bev=0)
            s.box(cell, (L - gap - w * .03, w * .965, t * .3), (x, 0, t * .6), bev=0, uv=1 / (cs * 2))
            if i: [s.box('metal', (gap * 1.6, w * .05, t * 1.5), (yoke + L * i, y * w, 0), bev=0) for y in (-.32, .32)]
        s.M = T
    def wings(s, w, l, x0, z=0, y=0, **k): [s.array(w, l, (d * x0, y, z), d, **k) for d in (1, -1)]
    def bodycells(s, size, loc=(0, 0, 0), faces='+x-x+y-y', cs=0.08, cell='hucre', inset=.06):       # gövdeye yapıştırılmış hücreler
        for f in [faces[i:i + 2] for i in range(0, len(faces), 2)]:
            ax = 'xyz'.index(f[1]); sg = 1 if f[0] == '+' else -1; d = [x * (1 - inset * 2) for x in size]; d[ax] = 0.006 * s.u; p = list(loc); p[ax] += sg * (size[ax] / 2 + 0.002 * s.u); s.box(cell, d, p, bev=0, uv=1 / (cs * 2))
    def thruster(s, loc, r, rot=(0, 0, 0)):                                        # çan, ağız +Z
        s.lathe('koyu', [(r * .3, 0), (r * .5, r * .5), (r * .8, r * 1.3), (r, r * 2.1), (r * .94, r * 2.1), (r * .72, r * 1.3), (r * .4, r * .5), (0, r * .2)], loc, rot, 16)
    def tracker(s, loc, r, rot=(0, 0, 0)): s.lathe('koyu', [(0, 0), (r * .7, 0), (r * .7, r), (r, r * 3), (r * .9, r * 3), (r * .55, r), (0, r * .9)], loc, rot, 14)   # yıldızizler
    def patches(s, nx, ny, w, h, loc, r, m='yama', seg=8, t=None):                   # nadir yüzde anten elemanları
        for i in range(nx):
            for j in range(ny): s.cyl(m, r, t or r * .5, (loc[0] + ((i + .5) / nx - .5) * w, loc[1] + ((j + .5) / ny - .5) * h, loc[2]), seg=seg)
    def grid(s, m, nx, ny, w, h, loc, t):                                             # kaburga çizgileri
        for i in range(nx + 1): s.box(m, (t, h, t), (loc[0] + (i / nx - .5) * w, loc[1], loc[2]), bev=0)
        for j in range(ny + 1): s.box(m, (w, t, t), (loc[0], loc[1] + (j / ny - .5) * h, loc[2]), bev=0)
    def export(s, name):
        obs = []
        for m, bm in s.bm.items():
            me = bpy.data.meshes.new(m); bm.to_mesh(me); bm.free(); me.materials.append(mat(m)); o = bpy.data.objects.new(m, me); bpy.context.scene.collection.objects.link(o); obs.append(o)
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]
        p = os.path.join(OUT, name + '.glb'); n = sum(len(f.vertices) - 2 for o in obs for f in o.data.polygons)
        bpy.context.view_layer.update(); c = [o.matrix_world @ Vector(b) for o in obs for b in o.bound_box]; d = [max(v[i] for v in c) - min(v[i] for v in c) for i in range(3)]
        bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_yup=True, export_cameras=False, export_lights=False, export_animations=False)
        for o in obs: me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        print('TIP %-14s %6d üçgen %6.0f kB  %s m' % (name, n, os.path.getsize(p) / 1024, ' x '.join('%.2f' % x for x in d)))


# ==== takımyıldızlar ====
def _starlink_body(s, w, d, h, ants):
    s.box('metal', (w, d, h)); s.box('gri', (w * .97, d * .97, h * .2), (0, 0, h * .52))
    for x, y, a, b in ants: s.box('beyaz', (a, b, h * .22), (x, y, -h * .58))
    s.box('koyu', (w * .22, d * .3, h * .7), (-w * .28, d * .12, h * .85)); s.box('gumus', (w * .16, d * .5, h * .5), (w * .02, 0, h * .75)); s.box('karbon', (w * .2, d * .2, h * .4), (w * .28, -d * .22, h * .7))
    s.thruster((-w * .38, -d * .3, h * .5), h * .28); s.tracker((w * .42, d * .36, h * .5), h * .16, (35, 0, 0)); s.tracker((w * .42, d * .22, h * .5), h * .16, (35, 25, 0))
@tip
def starlink_v1():                                                  # tek dizi, görev yöneliminde dik ("köpekbalığı yüzgeci")
    s = S(); _starlink_body(s, 2.8, 1.4, .2, [(-.95, .33, .6, .6), (-.95, -.33, .6, .6), (-.28, .33, .6, .6), (-.28, -.33, .6, .6)])
    for y in (-.36, .36): s.dish(.23, (.85, y, -.24), (180, 0, 0), fd=.35)
    s.cyl('metal', .06, .5, (1.25, 0, .2), (90, 0, 0)); s.M = Matrix.Translation((1.25, 0, .25)) @ Matrix.Rotation(math.radians(90), 4, 'Z')
    s.array(2.8, 8.1, (0, 0, 0), axis='Z', segs=12, yoke=.5, cell='hucre_koyu', cs=.16, back='karbon'); s.export('starlink_v1')
def _v2(name, dtc=False):
    s = S(1.3); _starlink_body(s, 4.1, 2.7, .26, [(-1.4, .65, 1.05, 1.05), (-1.4, -.65, 1.05, 1.05), (-.2, .65, 1.05, 1.05), (-.2, -.65, 1.05, 1.05)])
    for y in (-.75, .75): s.dish(.36, (1.35, y, -.32), (180, 0, 0), fd=.35)
    if dtc:
        s.box('gri', (2.7, 2.3, .06), (0, -2.65, -.12)); s.box('beyaz', (2.62, 2.22, .03), (0, -2.65, -.17)); s.patches(9, 8, 2.6, 2.2, (0, -2.65, -.19), .1, 'anten', 8, .03)
        [s.rod('metal', (x, -1.3, 0), (x, -1.7, -.1), .04) for x in (-.9, .9)]
    s.wings(4.1, 11.9, 2.0, .16, segs=14, yoke=.6, cell='hucre_koyu', cs=.2, back='karbon'); s.export(name)
@tip
def starlink_v2(): _v2('starlink_v2')
@tip
def starlink_dtc(): _v2('starlink_dtc', True)
@tip
def starlink_v3():
    s = S(2.2); _starlink_body(s, 8.1, 3.6, .36, [(x, y, 1.5, 1.5) for x in (-3, -1.4, .2) for y in (-.85, .85)])
    for y in (-1, 1): s.dish(.5, (2.7, y, -.45), (180, 0, 0), fd=.35)
    s.wings(5.6, 24.6, 3.9, .22, segs=20, yoke=1.2, cell='hucre_koyu', cs=.28, back='karbon'); s.export('starlink_v3')
@tip
def oneweb():                                                       # yamuk gövde, panjur biçimli Ku anteni, iki Ka anteni
    s = S(.6); s.prism('gumus', [(-.5, -.5), (.5, -.5), (.32, .5), (-.32, .5)], 1.15); s.box('beyaz', (.86, .03, .9), (0, -.52, 0)); s.box('altin', (.6, .5, .05), (0, 0, .6))
    for i in range(16): s.box('anten', (.95, .05, .015), (0, -.42 + i * .055, -.62 - i * .004), (25, 0, 0), bev=0)
    for x in (-.33, .33): s.rod('gri', (x, .35, -.5), (x, .5, -.72), .02); s.dish(.16, (x, .52, -.76), (180, 0, 0), fd=.4)
    s.thruster((0, .5, .2), .05, (-90, 0, 0)); s.tracker((.25, .1, .6), .05, (20, 0, 0)); s.tracker((-.25, .1, .6), .05, (-20, 0, 0))
    s.wings(.95, 1.55, .42, .1, segs=2, yoke=.42, cs=.08); s.export('oneweb')
@tip
def kuiper():                                                       # az görüntü yayımlandı: gövde GCAT ölçüsünde, ayrıntı temsili
    s = S(.8); s.box('gumus', (1.8, 1.2, .5)); s.box('ayna', (1.7, 1.1, .03), (0, 0, -.27)); s.box('koyu', (.7, .7, .05), (-.4, 0, -.3)); s.box('koyu', (.42, .42, .05), (.35, .3, -.3)); s.box('koyu', (.42, .42, .05), (.35, -.3, -.3))
    s.box('beyaz', (.6, .8, .12), (-.4, 0, .3)); s.box('siyahmli', (.45, .6, .18), (.35, 0, .32)); s.thruster((.7, 0, .25), .07); [s.tracker((-.75, y, .25), .05, (0, -30, 0)) for y in (-.4, .4)]
    s.wings(1.25, 1.35, .9, .08, segs=3, yoke=.3, cell='hucre_koyu', cs=.1); s.export('kuiper')
@tip
def qianfan():                                                      # yayımlanan iki resme göre (arXiv 2409.20432, Şekil 5); plaka boyu GCAT (3 m), öbür oranlar resimden; Dünya yüzünde 3 faz dizili anten
    s = S(1.2); s.box('beyaz', (1.5, 3, .16)); s.box('gri', (1.44, 2.94, .05), (0, 0, -.1))
    for y in (-1, 0, 1): s.box('koyu', (1.2, .86, .05), (0, y, -.14)); s.patches(10, 8, 1.1, .78, (0, y, -.17), .03, 'yama', seg=6)
    # üst yüz: menteşe yanında folyo kapak, küçük altın parçalar
    s.box('altin', (.34, .62, .03), (.52, -.55, .09), bev=0)
    for x, y in ((.35, .85), (.0, .8), (.25, .2), (-.12, -.45), (-.2, -.75), (.2, -1.0)): s.box('altin', (.09, .09, .03), (x, y, .09), bev=0); s.cyl('altin', .035, .1, (x, y, .14), seg=12)
    # yakın uzun kenar: kutu, dik altın kap, yatay altın depo, iki dikme
    s.box('gri', (.3, .8, .3), (-.9, .95, -.12)); s.box('koyu', (.2, .3, .2), (-.95, 1.0, .08)); s.tube('altin', .17, .46, (-.95, .15, -.02), th=.12); s.cyl('koyu', .14, .03, (-.95, .15, .06)); s.box('gri', (.12, .14, .14), (-.78, .15, -.03))
    s.cyl('altin', .2, .5, (-.97, -.6, -.06), (90, 0, 0)); [s.lathe('altin', [(.2, 0), (.17, .07), (.09, .11), (0, .12)], (-.97, -.6 + d * .25, -.06), (-90 * d, 0, 0)) for d in (1, -1)]; [s.rod('koyu', (-.72, y, -.04), (-.85, y, -.06), .025) for y in (-.45, -.75)]
    for y in (-1.1, -1.28): s.box('gri', (.12, .1, .06), (-.8, y, 0)); s.cyl('altin', .045, .2, (-.83, y, .1), seg=12)
    s.box('altin', (.3, .3, .26), (.62, -1.62, -.02)); s.box('koyu', (.2, .25, .12), (-.35, -1.6, -.04))
    # uç: folyo ayaklı kap ve iki çanak
    s.box('altin', (.36, .36, .04), (.6, 1.3, .1), bev=0); s.lathe('altin', [(.1, 0), (.1, .08), (.15, .12), (.17, .32), (.15, .32), (.12, .14), (0, .12)], (.6, 1.35, .11))
    for x, y, m, r in ((.32, 1.86, 'koyu', (0, -50, 0)), (-.32, 1.9, 'beyaz', (0, -65, 0))): s.dish(.27, (x, y, .02), r, m=m, fd=.4); s.rod('koyu', (x, 1.48, -.03), (x + .02, y - .04, 0), .035); s.cyl('koyu', .06, .14, (x, 1.62, -.02), (90, 0, 0), seg=12)
    # tek güneş paneli: hücreli yamuk ilk bölme, 4 dikdörtgen bölme
    s.cyl('metal', .07, .28, (.86, -.12, .05), (0, 90, 0), seg=14); X, W, T = 1.0, 2.1, 1.05
    s.prism('metal', [(X, -.32), (X + T, -.12 - W / 2), (X + T, -.12 + W / 2), (X, .08)], .03, (0, 0, .05)); t = bmesh.new(); q = [t.verts.new(v) for v in ((X + .04, -.29, 0), (X + T - .04, -.12 - W / 2 + .07, 0), (X + T - .04, -.12 + W / 2 - .07, 0), (X + .04, .05, 0))]; t.faces.new(q); r = bmesh.ops.extrude_face_region(t, geom=t.faces[:]); bmesh.ops.translate(t, vec=(0, 0, .006), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]); s.put('hucre_koyu', t, (0, 0, .066), uv=1 / .24)
    s.array(W, 4.4, (X + T + .03, -.12, .05), segs=4, t=.03, cell='hucre_koyu', cs=.12, back='karbon'); s.export('qianfan')
@tip
def guowang():
    s = S(); s.box('altin', (1.5, 1.2, 2.2)); s.box('beyaz', (1.3, .03, 1.8), (0, .62, 0)); s.box('gri', (1.6, 1.3, .08), (0, 0, -1.12)); s.box('beyaz', (.62, 1, .06), (-.38, 0, -1.19)); s.box('beyaz', (.62, 1, .06), (.38, 0, -1.19)); s.patches(5, 8, .56, .94, (-.38, 0, -1.23), .035, 'yama'); s.patches(5, 8, .56, .94, (.38, 0, -1.23), .035, 'yama')
    s.dish(.3, (0, -.85, -.8), (150, 0, 0)); s.rod('gri', (0, -.6, -.6), (0, -.85, -.75), .03); s.thruster((0, 0, 1.1), .12); [s.tracker((x, .3, 1.1), .06, (20, x * 40, 0)) for x in (-.5, .5)]
    s.wings(1.5, 3.7, .75, .3, segs=4, yoke=.55, cs=.13); s.export('guowang')
@tip
def iridium_next():                                                 # GCAT: "Half Hex Prism"; nadir yüzde L bandı ana görev anteni
    s = S(); s.prism('altin', [(-.75, .35), (.75, .35), (.45, -.55), (-.45, -.55)], 2.9, rot=(90, 0, 0)); s.box('gri', (1.6, 1.9, .08), (0, -.3, -.62)); s.box('beyaz', (1.5, 1.8, .05), (0, -.3, -.68)); s.patches(11, 13, 1.44, 1.74, (0, -.3, -.72), .045, 'yama')
    [s.dish(.17, (x, 1.1, -.72), (180, 0, 0), fd=.4) for x in (-.3, .3)]; [s.box('koyu', (.3, .05, .3), (0, y, 0)) for y in (-1.5, 1.5)]
    s.box('beyaz', (.9, 2.2, .04), (0, 0, .38)); s.thruster((0, 1.45, .1), .07, (-90, 0, 0)); [s.tracker((x, -1.1, .38), .055, (0, x * 60, 0)) for x in (-.3, .3)]
    s.wings(1.5, 3.4, .62, .15, segs=3, yoke=.6, cs=.12); s.export('iridium_next')
@tip
def globalstar2():                                                  # yamuk gövde, kademeli nadir anten tablası
    s = S(); s.prism('altin', [(-.95, .8), (.95, .8), (.6, -.8), (-.6, -.8)], 1.3, rot=(90, 0, 0)); s.box('beyaz', (1.7, 1.1, .04), (0, 0, .83)); s.cyl('beyaz', .62, .1, (0, 0, -.86), seg=6); s.cyl('anten', .5, .06, (0, 0, -.94), seg=6)
    [s.cyl('yama', .05, .05, (.32 * math.cos(a), .32 * math.sin(a), -.98), seg=8) for a in np.arange(0, 6.28, .524)]; [s.cyl('anten', .09, .3, (x, .5, -.95), r2=.05, seg=12) for x in (-.4, .4)]
    [s.tracker((x, .3, .85), .06, (20, 0, 0)) for x in (-.4, .4)]; s.wings(1.55, 4.2, .85, .3, segs=4, yoke=.9, cs=.13); s.export('globalstar2')
@tip
def bluebird():                                                     # AST SpaceMobile: BlueWalker 3 / Block 1 sınıfı 64 m² katlanır dizi
    s = S(); s.box('karbon', (8, 8, .1)); n = 10
    for i in range(n):
        for j in range(n): x, y = (i - 4.5) * .8, (j - 4.5) * .8; s.box('hucre_koyu', (.75, .75, .02), (x, y, .06), bev=0, uv=4); s.box('beyaz', (.74, .74, .02), (x, y, -.06), bev=0); s.patches(2, 2, .7, .7, (x, y, -.075), .13, 'anten', 8, .015)
    s.box('gumus', (1.3, 1.3, .8), (0, 0, .45)); s.box('beyaz', (1.1, 1.1, .05), (0, 0, .88)); s.thruster((0, 0, .9), .1); s.tracker((.5, .5, .85), .07, (20, 20, 0)); s.export('bluebird')

# ==== seyrüsefer ====
@tip
def gps():                                                          # gövde 2,46 × 1,78 × 3,40 m (97 × 70 × 134 inç, ABD Uzay Kuvvetleri)
    s = S(1.2); s.box('siyahmli', (2.46, 1.78, 3.4)); [s.box('beyaz', (2.3, .03, 3.2), (0, y, 0)) for y in (-.9, .9)]; [s.box('metal', (.12, .06, .12), (x, y, z)) for x in (-.6, .3) for z in (-.9, 0, .9) for y in (-.94, .94)]; s.box('siyahmli', (2.5, 1.82, .1), (0, 0, -1.72)); T0 = s.M; s.M = Matrix.Translation((0, 0, -.62))
    for R, n in ((.28, 4), (.72, 8)):
        for i in range(n): a = 2 * math.pi * (i + .5) / n; s.cyl('beyaz', .07, .75, (R * math.cos(a), R * math.sin(a), -1.5), seg=12); [s.cyl('bakir', .085, .035, (R * math.cos(a), R * math.sin(a), -1.24 - .12 * j), (18, 0, 0), seg=12) for j in range(6)]; s.cyl('koyu', .135, .03, (R * math.cos(a), R * math.sin(a), -1.14), seg=12)
    [s.cyl('gri', .03, .9, (x, y, -1.55), seg=6) for x, y in ((.9, .9), (-.9, -.9))]; s.M = T0; s.thruster((0, 0, 1.7), .2); [s.tracker((x, .6, 1.7), .08, (25, 0, 0)) for x in (-.5, .5)]
    s.wings(2.0, 4.77, 1.23, .4, segs=4, yoke=1.0, cs=.15); s.export('gps')
@tip
def galileo():
    s = S(1.1); s.box('gumus', (2.5, 1.2, 1.1)); s.box('ayna', (2.2, .03, .9), (0, .61, 0)); s.box('ayna', (2.2, .03, .9), (0, -.61, 0)); s.box('siyahmli', (.9, 1.25, .5), (.75, 0, -.2)); s.cyl('beyaz', .68, .12, (-.35, 0, -.6), seg=6); s.cyl('anten', .6, .05, (-.35, 0, -.68), seg=6)
    for q in range(-3, 4):
        for r in range(-3, 4):
            if abs(q + r) <= 3: s.cyl('yama', .055, .03, (-.35 + .15 * (q + r / 2), .13 * r, -.71), seg=8)
    s.cyl('beyaz', .22, .16, (.6, 0, -.62), seg=20); [s.cyl('anten', .06, .3, (.95, y, -.68), r2=.04, seg=10) for y in (-.3, .3)]; s.cyl('gri', .13, .12, (.95, 0, -.6)); s.thruster((0, 0, .55), .1); [s.tracker((x, 0, .55), .07, (0, x * 40, 0)) for x in (-.8, .8)]
    s.wings(1.6, 5.085, 1.25, 0, segs=2, yoke=1.0, cs=.14); s.export('galileo')
@tip
def glonass():                                                      # Uragan-M: basınçlı silindir gövde, nadirde sarmal anten halkaları
    s = S(1.1); s.cyl('gumus', .68, 2.3, (0, 0, .2), seg=32); s.lathe('gumus', [(.68, 1.35), (.55, 1.6), (.25, 1.72), (0, 1.75)]); [s.tube('gri', .7, .05, (0, 0, z)) for z in (-.8, -.1, .6, 1.2)]
    [s.box('beyaz', (.5, .06, 1.5), (.72 * math.cos(a), .72 * math.sin(a), .25), (0, 0, math.degrees(a) + 90)) for a in (.8, 2.34, 3.94, 5.48)]
    s.cyl('altin', 1.2, .12, (0, 0, -1.05), seg=24)
    for R, n in ((.36, 4), (.95, 8)): [s.cyl('beyaz', .07, .7, (R * math.cos(6.283 * i / n), R * math.sin(6.283 * i / n), -1.45), seg=10) for i in range(n)]
    s.cyl('ayna', .24, .03, (0, 0, -1.13)); s.rod('gri', (0, 0, 1.7), (0, 0, 2.3), .03); s.box('gri', (.12, .12, .2), (0, 0, 2.35)); [s.thruster((x, 0, 1.45), .08) for x in (-.4, .4)]
    s.wings(1.7, 2.22, .68, .2, segs=2, yoke=.7, cs=.13); s.export('glonass')
@tip
def beidou():
    s = S(1.1); s.box('altin', (1.7, 1.3, 2.1)); s.box('beyaz', (.03, 1.1, 1.7), (.86, 0, 0)); s.box('beyaz', (1.4, .03, 1.7), (0, -.66, 0)); s.cyl('beyaz', .72, .12, (0, 0, -1.12), seg=32); s.cyl('anten', .66, .05, (0, 0, -1.2), seg=32)
    for R, n in ((.0, 1), (.24, 6), (.5, 12)): [s.cyl('yama', .07, .08, (R * math.cos(6.283 * i / n), R * math.sin(6.283 * i / n), -1.25), seg=8) for i in range(n)]
    s.dish(.24, (.55, -.85, -.95), (180, 0, 0)); s.rod('gri', (.5, -.6, -.8), (.55, -.85, -.95), .03); s.thruster((0, 0, 1.05), .14); s.tracker((.5, .3, 1.05), .07, (0, 25, 0))
    s.wings(1.55, 3.3, .85, .15, segs=3, yoke=.75, cs=.13); s.export('beidou')

# ==== haberleşme ====
@tip
def geo_comsat():
    s = S(1.8); s.box('altin', (2.5, 2.3, 4.0)); [s.box('beyaz', (.04, 2.1, 3.5), (x, 0, .1)) for x in (-1.27, 1.27)]; s.box('siyahmli', (2.3, 2.1, .25), (0, 0, -2.1)); s.thruster((0, 0, 2), .28)
    for d in (1, -1):
        for x in (-.02,): s.dish(1.25, (x, d * 2.75, -1.15), (180 + d * 22, 0, 0), fd=.55, feed=False); s.rod('karbon', (0, d * 1.15, .3), (0, d * 2.65, -.95), .05)
        for x in (-.6, -.2, .2, .6): s.cyl('metal', .1, .5, (x, d * .75, -2.4), (d * 18, 0, 0), r2=.05, seg=12)
    s.dish(.45, (0, 0, -2.45), (180, 0, 0)); [s.cyl('gri', .03, 1.0, (x, 0, -2.6), seg=6) for x in (-1, 1)]; [s.tracker((x, .8, 2), .1, (25, 0, 0)) for x in (-.7, .7)]; [s.thruster((x, y, 1.9), .07, (0, 0, 0)) for x in (-1.1, 1.1) for y in (-1, 1)]
    s.wings(2.6, 12.0, 1.25, 0, segs=5, yoke=1.9, cs=.17); s.export('geo_comsat')
@tip
def geo_mesh():                                                     # büyük açılır ağ reflektörlü yer eşzamanlı uydu
    s = S(1.8); s.box('altin', (2.6, 2.4, 4.2)); [s.box('beyaz', (.04, 2.2, 3.6), (x, 0, 0)) for x in (-1.32, 1.32)]; R = 5.2; c = (0, -7.4, -4.2); s.dish(R, c, (150, 0, 0), m='ag', fd=.6, feed=False, seg=36)
    T = s.M; s.M = T @ Matrix.Translation(c) @ Matrix.Rotation(math.radians(150), 4, 'X'); f = 2 * R * .6
    for i in range(18): a = i * math.pi / 9; s.rod('karbon', (0, 0, -.25), (R * math.cos(a), R * math.sin(a), R * R / 4 / f - .25), .045, 4)
    s.M = T; s.rod('karbon', (0, -1.2, 1.2), (0, -6, 1.0), .09); s.rod('karbon', (0, -6, 1.0), (0, -7.2, -3.9), .09); s.box('gri', (1.4, 1.2, .4), (0, -.6, -2.4), (25, 0, 0)); s.patches(8, 7, 1.3, 1.1, (0, -.6, -2.7), .06)
    s.dish(1.0, (0, 2.2, -1.3), (202, 0, 0), feed=False); s.rod('karbon', (0, 1.2, .2), (0, 2.1, -1.1), .05); s.thruster((0, 0, 2.1), .28); s.wings(2.7, 12.5, 1.3, .3, segs=5, yoke=1.9, cs=.18); s.export('geo_mesh')
@tip
def spinner():                                                      # dönüyle kararlı silindir: gövde hücreleri, karşı dönen anten
    s = S(1.2); s.cyl('hucre', 1.05, 1.9, seg=40, uv=3.2); [s.tube('metal', 1.07, .06, (0, 0, z)) for z in (-.95, 0, .95)]; s.cyl('ayna', .95, .06, (0, 0, .97), seg=32); s.cyl('gri', .55, .4, (0, 0, -1.15)); s.cyl('beyaz', .45, .5, (0, 0, -1.55)); s.cyl('anten', .2, .5, (0, 0, -2.0))
    s.box('koyu', (.5, .1, .6), (0, -1.04, .1)); s.thruster((0, 0, .95), .2); [s.rod('gri', (.4 * a, .4 * b, .95), (.55 * a, .55 * b, 1.6), .02) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]; s.export('spinner')
@tip
def strela():                                                       # Strela-3M / Gonets-M: hücre kaplı silindir, çekim gradyanı kolu
    s = S(.7); s.cyl('hucre', .4, 1.2, seg=16, uv=4); [s.tube('metal', .41, .05, (0, 0, z), seg=16) for z in (-.6, .6)]; s.cyl('gumus', .36, .2, (0, 0, .7), r2=.2); s.cyl('beyaz', .34, .12, (0, 0, -.68))
    s.rod('metal', (0, 0, .8), (0, 0, 5.2), .016); s.cyl('gri', .08, .2, (0, 0, 5.3)); [s.rod('metal', (.3 * math.cos(a), .3 * math.sin(a), -.7), (.85 * math.cos(a), .85 * math.sin(a), -1.4), .014) for a in np.arange(0, 6.2, 1.571)]; [s.cyl('anten', .05, .5, (x, 0, -.98), seg=10) for x in (-.14, .14)]
    s.export('strela')

# ==== radar ====
@tip
def sar_panel():                                                    # düz faz dizili radar (ICEYE, StriX, Umbra dışı küçük SAR)
    s = S(.6); s.box('siyahmli', (.6, .8, .6)); s.box('ayna', (.03, .6, .45), (.31, 0, 0)); s.box('karbon', (.4, 3.2, .05), (0, 0, -.36))
    for i in range(8): y = -1.4 + i * .4; s.box('anten', (.38, .37, .02), (0, y, -.4), bev=0); s.patches(4, 4, .36, .35, (0, y, -.415), .03, 'yama', 6, .008)
    [s.rod('metal', (0, d * .4, .2), (0, d * 1.3, -.33), .012) for d in (1, -1)]; s.thruster((0, .4, .1), .05, (-90, 0, 0)); s.tracker((.2, 0, .3), .04, (0, 25, 0)); s.wings(.75, 1.0, .3, .12, segs=2, yoke=.2, cs=.07); s.export('sar_panel')
@tip
def sar_dish():                                                     # açılır parabol radar (Capella Acadia, QPS-SAR)
    s = S(.6); s.cyl('siyahmli', .42, .75, seg=6); s.box('beyaz', (.4, .03, .5), (0, -.38, 0)); s.dish(1.75, (0, 0, -1.0), (180, 0, 0), m='ag', fd=.35, back='karbon', seg=36); s.cyl('karbon', .16, .5, (0, 0, -.6))
    for i in range(18): a = i * math.pi / 9; s.rod('karbon', (0, 0, -.96), (1.75 * math.cos(a), 1.75 * math.sin(a), -1.56), .014, 4)
    s.thruster((0, 0, .38), .05); s.tracker((.2, .15, .38), .04, (0, 25, 0)); s.wings(.7, 1.2, .4, .1, segs=2, yoke=.25, cs=.07); s.export('sar_dish')

# ==== küpsatlar: birim 10 cm ====
def _cube(name, a, b, c, pan=0, w=None, l=None, segs=1, lens=True):       # a × b × c birim (c: Z)
    s = S(.12); A, B, C = a * .1, b * .1, c * .1135; s.box('koyu', (A * .97, B * .97, C * .98), bev=0)
    [s.box('metal', (.0085, .0085, C), (x * (A / 2 - .004), y * (B / 2 - .004), 0), bev=.001) for x in (-1, 1) for y in (-1, 1)]
    for z in ([-C / 2 + .004, C / 2 - .004] if c < 2 else np.linspace(-C / 2 + .004, C / 2 - .004, int(c) + 1)): [s.box('metal', (A, .004, .007), (0, y * (B / 2 - .002), z), bev=0) for y in (-1, 1)]; [s.box('metal', (.004, B, .007), (x * (A / 2 - .002), 0, z), bev=0) for x in (-1, 1)]
    n = max(1, int(c))
    for k in range(n):
        z = (k - (n - 1) / 2) * C / n
        for y in (-1, 1): [s.box('hucre', (.082, .003, C / n * .84), ((i - (a - 1) / 2) * .1, y * B / 2, z), bev=0, uv=12) for i in range(a)]
        if not pan or k % 2: [s.box('hucre', (.003, .082, C / n * .84), (x * A / 2, (j - (b - 1) / 2) * .1, z), bev=0, uv=12) for x in (-1, 1) for j in range(b)]
    if lens: r = min(A, B) * .36; s.tube('koyu', r, .02, (0, 0, -C / 2 - .008), th=.12); s.cyl('cam', r * .85, .006, (0, 0, -C / 2))
    s.box('yesil', (A * .8, B * .8, .003), (0, 0, C / 2 + .001), bev=0); s.box('yama', (.045, .045, .005), (0, 0, C / 2 + .004), bev=0)
    [s.box('metal', (.17, .006, .0008), (x * (A / 2 + .085), B * .3 * x, C / 2 - .012), (0, x * 8, 0), bev=0) for x in (-1, 1)]; [s.box('metal', (.006, .17, .0008), (A * .3 * y, y * (B / 2 + .085), C / 2 - .012), (-y * 8, 0, 0), bev=0) for y in (-1, 1)]
    if pan: s.wings(w, l, A / 2, C / 2 - (w / 2 if w > B * 1.3 else 0) - .004, segs=segs, yoke=.006, t=.0022, cs=.04, gap=.004, back='yesil', rot=0)
    s.export(name)
@tip
def cubesat_1u(): _cube('cubesat_1u', 1, 1, 1, lens=False)
@tip
def cubesat_2u(): _cube('cubesat_2u', 1, 1, 2)
@tip
def cubesat_3u(): _cube('cubesat_3u', 1, 1, 3)
@tip
def cubesat_3u_p(): _cube('cubesat_3u_p', 1, 1, 3, 1, .1, .33, 1)
@tip
def cubesat_6u(): _cube('cubesat_6u', 2, 1, 3)
@tip
def cubesat_6u_p(): _cube('cubesat_6u_p', 2, 1, 3, 1, .1, .66, 2)
@tip
def cubesat_12u(): _cube('cubesat_12u', 2, 2, 3)
@tip
def cubesat_12u_p(): _cube('cubesat_12u_p', 2, 2, 3, 1, .2, .68, 2)
@tip
def cubesat_16u(): _cube('cubesat_16u', 2, 2, 4)
@tip
def cubesat_16u_p(): _cube('cubesat_16u_p', 2, 2, 4, 1, .2, .7, 2)

# ==== genel gövdeler (GCAT biçim sınıfı) ====
def _eo(s, w, d, h, tel=.3, foil='altin'):                            # yer gözlem gövdesi: nadirde teleskop, X bandı anteni, radyatör
    s.box(foil, (w, d, h)); s.box('beyaz', (w * .8, .02 * s.u, h * .7), (0, d / 2 + .01 * s.u, 0)); s.box('ayna', (w * .55, .02 * s.u, h * .4), (0, -d / 2 - .01 * s.u, h * .15)); r = min(w, d) * tel
    s.tube('koyu', r, h * .3, (-w * .1, 0, -h / 2 - h * .14), th=.08); s.cyl('cam', r * .92, .02 * s.u, (-w * .1, 0, -h / 2 - h * .03)); s.cyl('ayna', r * .3, .02 * s.u, (-w * .1, 0, -h / 2 - h * .2), seg=12)
    s.cyl('anten', .05 * s.u, .16 * s.u, (w * .38, d * .3, -h / 2 - .08 * s.u), r2=.03 * s.u, seg=12); s.cyl('beyaz', .07 * s.u, .04 * s.u, (w * .38, -d * .3, -h / 2 - .02 * s.u), seg=16)
    s.thruster((0, 0, h / 2), .07 * s.u); [s.tracker((x * w * .3, d * .25, h / 2), .045 * s.u, (20, x * 25, 0)) for x in (-1, 1)]; s.box('koyu', (w * .25, d * .3, .06 * s.u), (w * .25, -d * .25, h / 2 + .03 * s.u))
@tip
def smallsat():                                                     # açılır paneli olmayan küçük uydu
    s = S(.6); _eo(s, .55, .55, .95, .36, 'siyahmli'); s.bodycells((.55, .55, .95), faces='+x-x', cs=.06); s.box('hucre', (.42, .012, .5), (0, -.29, .15), bev=0, uv=8); s.export('smallsat')
@tip
def smallsat_p1():
    s = S(.6); _eo(s, .6, .6, .9, .3, 'gumus'); s.array(.8, 1.7, (.3, 0, .2), segs=2, yoke=.25, cs=.08); s.export('smallsat_p1')
@tip
def smallsat_p2():
    s = S(.6); _eo(s, .6, .55, .85, .3); s.wings(.62, .95, .3, .15, segs=2, yoke=.18, cs=.07); s.export('smallsat_p2')
@tip
def smallsat_p4():                                                  # dört panel (haç)
    s = S(.6); _eo(s, .6, .6, .8, .3, 'siyahmli')
    for k in range(4): s.M = Matrix.Rotation(k * math.pi / 2, 4, 'Z'); s.array(.58, .95, (.3, 0, .38), segs=2, yoke=.05, cs=.07)
    s.M = Matrix.Identity(4); s.export('smallsat_p4')
@tip
def bus_p1():
    s = S(1.2); _eo(s, 1.5, 1.6, 2.6, .3); s.dish(.35, (-.5, -.95, -1.2), (180, 0, 0)); s.array(2.2, 6.0, (.75, 0, .5), segs=4, yoke=.9, cs=.15); s.export('bus_p1')
@tip
def bus_p2():
    s = S(1.1); _eo(s, 1.3, 1.3, 2.1, .32); s.dish(.28, (.45, -.8, -1.0), (180, 0, 0)); s.wings(1.4, 2.7, .65, .4, segs=3, yoke=.5, cs=.13); s.export('bus_p2')
@tip
def bus_dish():                                                     # kutu gövde, iki panel ve büyük anten
    s = S(1.1); s.box('altin', (1.3, 1.3, 1.9)); s.box('beyaz', (1.1, .03, 1.5), (0, .66, 0)); s.dish(1.0, (0, 0, -1.35), (180, 0, 0)); s.cyl('karbon', .2, .5, (0, 0, -1.1)); s.thruster((0, 0, .95), .1); [s.tracker((x, .3, .95), .06, (20, 0, 0)) for x in (-.4, .4)]
    s.wings(1.4, 2.9, .65, .3, segs=3, yoke=.55, cs=.13); s.export('bus_dish')
@tip
def hex_p3():                                                       # altıgen gövde, 120° arayla üç panel
    s = S(.8); s.cyl('altin', .5, 1.1, seg=6); s.cyl('beyaz', .42, .05, (0, 0, .57), seg=6); s.tube('koyu', .22, .4, (0, 0, -.72)); s.cyl('cam', .2, .03, (0, 0, -.58)); s.cyl('anten', .05, .2, (.32, 0, -.65), r2=.03, seg=12); s.tracker((.2, .2, .58), .05, (0, 25, 0)); s.thruster((-.1, 0, .58), .06)
    for k in range(3): s.M = Matrix.Rotation(k * 2.0944, 4, 'Z'); s.array(.6, 1.3, (.44, 0, .4), segs=2, yoke=.12, cs=.08)
    s.M = Matrix.Identity(4); s.export('hex_p3')
@tip
def cyl_p2():                                                       # basınçlı silindir gövde ve iki panel
    s = S(1.1); s.cyl('gumus', .65, 2.6, seg=32); s.lathe('gumus', [(.65, 1.3), (.5, 1.55), (0, 1.65)]); [s.tube('gri', .67, .06, (0, 0, z)) for z in (-1.25, -.4, .45, 1.25)]; [s.box('beyaz', (.55, .05, 1.4), (0, y * .68, 0)) for y in (-1, 1)]
    s.cyl('altin', .5, .4, (0, 0, -1.5)); s.tube('koyu', .32, .5, (0, 0, -1.9)); s.cyl('cam', .29, .03, (0, 0, -1.72)); s.dish(.28, (.55, -.5, -1.6), (180, 0, 0)); s.thruster((0, 0, 1.6), .1); s.wings(1.5, 2.8, .65, .2, segs=3, yoke=.6, cs=.13); s.export('cyl_p2')
@tip
def cyl_ant():                                                      # panelsiz silindir / çokgen gövde: hücre kaplı, çubuk antenli
    s = S(.6); s.cyl('hucre', .42, .8, seg=12, uv=5); [s.tube('metal', .43, .04, (0, 0, z), seg=12) for z in (-.4, .4)]; s.cyl('altin', .36, .06, (0, 0, .43), seg=12); s.cyl('gri', .36, .06, (0, 0, -.43), seg=12)
    [s.rod('metal', (.3 * math.cos(a), .3 * math.sin(a), -.44), (.6 * math.cos(a), .6 * math.sin(a), -.95), .009) for a in np.arange(.4, 6.2, 1.571)]; s.cyl('anten', .06, .25, (0, 0, -.56), seg=12); s.export('cyl_ant')
@tip
def kalibrasyon():                                                  # pasif lazer yansıtıcı küre (LAGEOS sınıfı)
    s = S(.4); s.sphere('yansitici', .3, seg=40); N = 426
    for i in range(N):
        z = 1 - 2 * (i + .5) / N; a = i * 2.39996; r = math.sqrt(1 - z * z); v = Vector((r * math.cos(a), r * math.sin(a), z)); e = v.to_track_quat('Z', 'Y').to_euler(); s.cyl('cam', .016, .005, v * .2985, [math.degrees(q) for q in e], seg=10)
    s.export('kalibrasyon')
@tip
def yelken():                                                       # küçük gövdeden açılan kare yelken
    s = S(.4); s.box('koyu', (.2, .2, .34)); s.bodycells((.2, .2, .34), cs=.04); R = 4.5
    for k in range(4):
        a = k * math.pi / 2; b = a + math.pi / 2; s.rod('karbon', (0, 0, .15), (R * math.cos(a), R * math.sin(a), .15), .012, 5); c = Vector((math.cos((a + b) / 2), math.sin((a + b) / 2)))
        s.prism('gumus', [(c.x * .15, c.y * .15), (.97 * R * math.cos(a) + c.x * .05, .97 * R * math.sin(a) + c.y * .05), (.97 * R * math.cos(b) + c.x * .05, .97 * R * math.sin(b) + c.y * .05)], .02, (0, 0, .16))
    s.export('yelken')

# ==== insanlı uçuş ve ikmal ==== (uzun eksen Y; burun -Y)
def _soyuz(name, cargo):
    s = S(1.1); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); f = 'yesil' if not cargo else 'gumus'                       # Z ekseni gövde boyunca; burun +Z
    s.lathe('beyaz', [(1.36, -3.6), (1.36, -3.3), (1.1, -2.8), (1.1, -1.2)], seg=36); s.cyl('gri', 1.3, .05, (0, 0, -3.6)); s.thruster((0, 0, -3.5), .3, (180, 0, 0)); [s.tube('gri', 1.12, .06, (0, 0, z)) for z in (-2.8, -2, -1.2)]
    if cargo: s.lathe(f, [(1.1, -1.2), (1.1, .6), (.95, .8)], seg=36)
    else: s.lathe('siyahmli', [(1.1, -1.2), (1.1, -1.0), (1.02, -.4), (.8, .3), (.5, .8)], seg=36)
    s.lathe(f, [(.45, .7), (.9, 1.0), (1.12, 1.5), (1.12, 1.9), (.9, 2.45), (.6, 2.75)], seg=36); s.cyl('gri', .62, .3, (0, 0, 2.85)); s.cyl('metal', .1, .6, (0, 0, 3.2), r2=.04, seg=12)
    s.cyl('cam', .16, .05, (0, 1.12, 1.7), (90, 0, 0), seg=16); s.dish(.3, (.5, .95, 2.8), (-20, 0, 0)); s.rod('gri', (.3, .7, 2.3), (.5, .95, 2.75), .03)
    s.M = Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Translation((0, 0, -2.3)) @ Matrix.Rotation(math.radians(-90), 4, 'X'); s.wings(1.35, 3.7, 1.1, 0, segs=4, yoke=.45, cs=.14); s.M = Matrix.Identity(4); s.export(name)
@tip
def soyuz(): _soyuz('soyuz', False)
@tip
def progress(): _soyuz('progress', True)
@tip
def shenzhou():
    s = S(1.2); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); s.lathe('beyaz', [(1.4, -4.4), (1.4, -4.0), (1.25, -3.6), (1.25, -1.5)], seg=36); [s.thruster((x, y, -4.3), .22, (180, 0, 0)) for x in (-.5, .5) for y in (-.5, .5)]; [s.tube('gri', 1.27, .06, (0, 0, z)) for z in (-3.6, -2.5, -1.5)]
    s.lathe('gri', [(1.25, -1.5), (1.25, -1.2), (1.1, -.4), (.8, .5), (.5, .8)], seg=36); s.lathe('gumus', [(.5, .7), (1.0, .95), (1.12, 1.2), (1.12, 2.7), (.9, 3.0), (.6, 3.2)], seg=36); s.cyl('gri', .62, .3, (0, 0, 3.3)); s.tube('metal', .45, .2, (0, 0, 3.5)); s.cyl('cam', .16, .05, (0, 1.12, 1.9), (90, 0, 0), seg=16)
    s.M = Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Translation((0, 0, -2.7)) @ Matrix.Rotation(math.radians(-90), 4, 'X'); s.wings(2.0, 6.6, 1.25, 0, segs=4, yoke=.6, cs=.17); s.M = Matrix.Identity(4); s.export('shenzhou')
@tip
def dragon():                                                       # Crew/Cargo Dragon 2 ve gövdesi (trunk): yarısı hücre, yarısı radyatör
    s = S(1.3); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); s.lathe('beyaz', [(1.85, .1), (2.0, .35), (1.95, .8), (1.15, 3.2), (1.05, 3.4)], seg=48); s.lathe('koyu', [(1.85, .1), (1.95, .0), (1.85, -.05), (0, -.12)], seg=48); s.lathe('beyaz', [(1.05, 3.4), (1.0, 3.6), (.75, 4.05), (.4, 4.3), (0, 4.4)], seg=36)
    [s.cyl('cam', .2, .04, (1.68 * math.cos(a), 1.68 * math.sin(a), 1.75), (0, 71, math.degrees(a)), seg=20) for a in (1.1, 1.57, 2.04)]
    for k in range(4): a = k * math.pi / 2 + .785; s.box('beyaz', (.5, .9, 1.5), (1.72 * math.cos(a), 1.72 * math.sin(a), 1.2), (0, -18, math.degrees(a)), bev=.12); [s.cyl('koyu', .13, .06, (2.02 * math.cos(a + d), 2.02 * math.sin(a + d), .85), (0, 72, math.degrees(a)), seg=14) for d in (-.1, .1)]
    s.tube('beyaz', 1.85, 3.55, (0, 0, -1.92), seg=48, th=.03)
    for i in range(12): a = math.pi + (i + .5) * math.pi / 12; s.box('hucre_koyu', (.47, .02, 3.2), (1.87 * math.cos(a), 1.87 * math.sin(a), -1.85), (0, 0, math.degrees(a) + 90), bev=0, uv=3)
    [s.box('beyaz', (.6, .06, 2.0), (2.1 * math.cos(a), 2.1 * math.sin(a), -2.6), (0, 0, math.degrees(a))) for a in (0, 1.571, 3.1416, 4.712)]; s.M = Matrix.Identity(4); s.export('dragon')
def _module(s, parts, seg=36): s.lathe('beyaz', parts, seg=seg)
def _tianhe(s):
    _module(s, [(1.4, -8.3), (2.1, -7.9), (2.1, -2.6), (1.4, -2.1), (1.4, 4.4), (1.0, 4.8)]); [s.tube('gri', r, .08, (0, 0, z)) for r, z in ((2.12, -7.8), (2.12, -5.2), (2.12, -2.7), (1.42, 1), (1.42, 4.3))]; s.sphere('beyaz', 1.45, (0, 0, 6.0)); s.cyl('gri', .8, .7, (0, 0, 7.7)); s.cyl('gri', .8, .5, (0, 0, -8.6))
def _lab(s, z0=0, sgn=1):                                             # Wentian / Mengtian: X boyunca, uçta büyük esnek kanatlar
    T = s.M; s.M = T @ Matrix.Rotation(math.radians(90 * sgn), 4, 'Y'); s.lathe('beyaz', [(.8, 1.4), (1.4, 1.9), (2.1, 2.5), (2.1, 9.5), (1.4, 10.1), (1.4, 14.5), (.9, 15.0)], seg=36); [s.tube('gri', 2.12, .08, (0, 0, z)) for z in (2.6, 6, 9.4)]; [s.box('gri', (.25, .25, 4.5), (x, y, 12.5)) for x in (-1.5, 1.5) for y in (-1.5, 1.5)]
    s.cyl('metal', .5, 2.0, (0, 0, 16)); s.M = T @ Matrix.Translation((sgn * 16.6, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'); s.wings(4.4, 24, .5, 0, segs=24, yoke=1.4, cs=.5, cell='hucre_bakir', back='bakir', t=.04); s.M = T
@tip
def tiangong():                                                     # bileşik istasyon: Tianhe + Wentian + Mengtian (T biçimi)
    s = S(2); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); _tianhe(s); s.M = s.M @ Matrix.Translation((0, 0, 6)) @ Matrix.Rotation(math.radians(-90), 4, 'X'); _lab(s, 0, 1); _lab(s, 0, -1)
    s.M = Matrix.Translation((0, -.2, 0)); s.wings(3.0, 6.5, 1.5, 0, segs=8, yoke=1.0, cs=.3, cell='hucre_bakir', back='bakir', t=.03); s.M = Matrix.Identity(4); s.dish(.7, (0, 5, 2.9)); s.rod('gri', (0, 5, 2), (0, 5, 2.9), .06); s.export('tiangong')
@tip
def tianzhou():
    s = S(1.3); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); s.lathe('beyaz', [(1.4, -4.4), (1.4, -1.6), (1.67, -1.1), (1.67, 3.4), (1.0, 4.1)], seg=40); [s.tube('gri', r, .07, (0, 0, z)) for r, z in ((1.42, -4.3), (1.69, -1), (1.69, 1.2), (1.69, 3.3))]; s.cyl('gri', .7, .4, (0, 0, 4.3)); [s.thruster((x, y, -4.35), .2, (180, 0, 0)) for x in (-.5, .5) for y in (-.5, .5)]
    s.M = s.M @ Matrix.Translation((0, 0, -3)) @ Matrix.Rotation(math.radians(-90), 4, 'X'); s.wings(1.9, 5.4, 1.4, 0, segs=3, yoke=.7, cs=.17); s.M = Matrix.Identity(4); s.export('tianzhou')
@tip
def roket_kademesi():                                               # yörüngede kalan üst kademe
    s = S(1.2); s.cyl('beyaz', 1.35, 5, seg=40); [s.tube('gri', 1.37, .08, (0, 0, z)) for z in (-2.4, -.4, 2.4)]; s.lathe('altin', [(1.3, -2.5), (.9, -2.95), (0, -3.1)], seg=32); s.lathe('metal', [(1.3, 2.5), (.8, 2.8), (0, 2.9)], seg=32); s.thruster((0, 0, -2.9), .6, (180, 0, 0)); s.tube('gri', .75, .35, (0, 0, 2.95)); [s.sphere('gumus', .24, (1.05 * math.cos(a), 1.05 * math.sin(a), -2.75), 14) for a in (0, 1.57, 3.14, 4.71)]; s.export('roket_kademesi')


# tek tek çizilen tasarımlar: tools/uydu/<grup>.py bu dosyanın adlarıyla (S, tip, math, Matrix …) çalışır; GRUP=<ad> yalnız o grubu üretir
GRUP = os.environ.get('GRUP')
if GRUP: TIPS.clear()
_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uydu')
for _f in sorted(os.listdir(_dir)):
    if _f.endswith('.py') and (not GRUP or _f == GRUP + '.py'): exec(compile(open(os.path.join(_dir, _f), encoding='utf-8').read(), _f, 'exec'), dict(globals()))
bpy.ops.wm.read_factory_settings(use_empty=True)
for k, f in TIPS.items():
    if not ONLY or k in ONLY: f()
