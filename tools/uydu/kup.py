# lookstar19 uydu tasarımları, grup: kup. tools/uydu_tipleri.py tarafından çalıştırılır (S, tip, math, Matrix … oradan gelir).
# Küpsatlar uzun ekseni Z olarak kurulur; gerekirse s.M ile uçuş duruşuna döndürülür. Hücreler tek tek küçük geometri (doku yok, dosya küçük).
from contextlib import contextmanager
MATS['kup_h'] = ((0.028, 0.036, 0.085), 0.15, 0.22, None); MATS['kup_hm'] = ((0.03, 0.05, 0.20), 0.15, 0.22, None)
MATS['kup_siyah'] = ((0.075, 0.075, 0.08), 0.1, 0.5, None); MATS['kup_yesil'] = ((0.03, 0.13, 0.045), 0.0, 0.5, None); MATS['kup_turuncu'] = ((0.52, 0.17, 0.03), 0.05, 0.45, None)
MATS['kup_kirmizi'] = ((0.42, 0.05, 0.02), 0.0, 0.5, None); MATS['kup_alu'] = ((0.68, 0.69, 0.71), 0.35, 0.4, None); MATS['kup_serit'] = ((0.60, 0.46, 0.10), 0.2, 0.5, None); MATS['kup_kahve'] = ((0.16, 0.075, 0.03), 0.0, 0.5, None)
U1, U2, U3, U4 = .1, .226, .34, .45

def _yon(s, o, u, n):                                                # yerel çerçeve: x=u, z=n, y=n×u
    u = Vector(u).normalized(); n = Vector(n); n = (n - u * n.dot(u)).normalized(); v = n.cross(u); o = Vector(o)
    return s.M @ Matrix(((u.x, v.x, n.x, o.x), (u.y, v.y, n.y, o.y), (u.z, v.z, n.z, o.z), (0, 0, 0, 1)))
_YUZ = {'+x': ((0, 1, 0), (1, 0, 0)), '-x': ((0, -1, 0), (-1, 0, 0)), '+y': ((-1, 0, 0), (0, 1, 0)), '-y': ((1, 0, 0), (0, -1, 0)), '+z': ((1, 0, 0), (0, 0, 1)), '-z': ((1, 0, 0), (0, 0, -1))}
def _en(sz, f): return {'x': (sz[1], sz[2]), 'y': (sz[0], sz[2]), 'z': (sz[0], sz[1])}[f[1]]
@contextmanager
def yuz(s, sz, f, u=0, v=0, h=0):                                    # gövde yüzü üzerinde çerçeve; u, v: -1..1; yerel z dışa
    T = s.M; a, n = _YUZ[f]; w, hh = _en(sz, f); d = sz['xyz'.index(f[1])] / 2 + h
    s.M = _yon(s, Vector(n) * d, a, n) @ Matrix.Translation((u * w / 2, v * hh / 2, 0)); yield; s.M = T
@contextmanager
def cer(s, o, u, n): T = s.M; s.M = _yon(s, o, u, n); yield; s.M = T

def hucre(s, w, h, x, y, z=0, m='kup_h', t=.0008):                   # iki köşesi kesik üçlü eklem hücresi
    c = min(w, h) * .2; p = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2 - c), (w / 2 - c, h / 2), (-w / 2 + c, h / 2), (-w / 2, h / 2 - c)] if w >= h else [(-w / 2, -h / 2), (w / 2 - c, -h / 2), (w / 2, -h / 2 + c), (w / 2, h / 2 - c), (w / 2 - c, h / 2), (-w / 2, h / 2)]
    d = s.b(m); L = d.loops.layers.uv.active; f = d.faces.new([d.verts.new(s.M @ Vector((x + q[0], y + q[1], z + t))) for q in p])     # yalnız üst yüz (yan yüz görünmeyecek kadar ince)
    for l in f.loops: l[L].uv = (0, 0)
def izgara(s, w, h, nx, ny, m='kup_h', x=0, y=0, z=0, dolu=.9):       # w×h alana nx×ny hücre
    for i in range(nx):
        for j in range(ny): hucre(s, w / nx * dolu, h / ny * dolu, x + ((i + .5) / nx - .5) * w, y + ((j + .5) / ny - .5) * h, z, m)
def govde(s, sz, m='kup_siyah', ray='kup_alu', r=.0085, uc=.004):      # gövde + dört köşe rayı (Z boyunca)
    A, B, C = sz; s.box(m, (A - .003, B - .003, C - 2 * uc), bev=0)
    if ray: [s.box(ray, (r, r, C), (x * (A - r) / 2, y * (B - r) / 2, 0), bev=.0008) for x in (-1, 1) for y in (-1, 1)]
def kap(s, sz, f, nx, ny, r=(-1, 1, -1, 1), pcb='kup_siyah', m='kup_h', kenar=.011):   # yüzün r bölgesine kart ve hücreler
    w, h = _en(sz, f); w2 = (r[1] - r[0]) / 2 * w; h2 = (r[3] - r[2]) / 2 * h; k = kenar * 2 if f[1] != 'z' else kenar
    with yuz(s, sz, f, (r[0] + r[1]) / 2, (r[2] + r[3]) / 2):
        s.box(pcb, (w2 - k, h2 - .004, .0024), (0, 0, 0), bev=0); izgara(s, w2 - k - .002, h2 - .006, nx, ny, m, z=.0012)
def pan(s, o, u, n, L, W, seg=1, nu=2, nv=7, pcb='kup_siyah', m='kup_h', t=.002, ara=.004, arka=None, iki=False):   # panel: o menteşe ortası, u dışa, n hücre yönü
    with cer(s, o, u, n):
        l = L / seg
        for i in range(seg):
            x = l * (i + .5); s.box(pcb, (l - ara, W, t), (x, 0, 0), bev=0); izgara(s, l - ara - .004, W - .004, nu, nv, m, x, 0, t / 2)
            if arka: s.box(arka, (l - ara - .002, W - .002, .0006), (x, 0, -t / 2 - .0003), bev=0)
            if iki: s.M = s.M @ Matrix.Rotation(math.pi, 4, 'X'); izgara(s, l - ara - .004, W - .004, nu, nv, m, x, 0, t / 2); s.M = s.M @ Matrix.Rotation(math.pi, 4, 'X')
            [s.box('metal', (ara * 1.8, .012, t * 2), (l * i, y * W, 0), bev=0) for y in (-.33, .33)]
def cift(s, x0, y, z, L, W, n, egim=0, **k):                          # ±X iki kanat; egim: normalden geriye derece
    e = math.radians(egim)
    for d in (1, -1): N = Vector(n); u = Vector((d, 0, 0)) * math.cos(e) - N * math.sin(e); pan(s, (d * x0, y, z), u, N * math.cos(e) + Vector((d, 0, 0)) * math.sin(e), L, W, **k)
def mercek(s, r, h=.012, cam='cam', m='kup_siyah', x=0, y=0): s.tube(m, r, h, (x, y, h / 2), seg=28, th=.1); s.cyl(cam, r * .9, .002, (x, y, .001), seg=28)
def yama(s, w, x=0, y=0, m='beyaz', b='kup_siyah', t=.004): s.box(b, (w, w, t), (x, y, t / 2), bev=0); s.box(m, (w * .8, w * .8, .0016), (x, y, t + .0006), bev=0); s.cyl('metal', w * .05, .002, (x + w * .1, y, t + .002), seg=8)
def cubuk(s, p, q, r=.0014, m='metal'): s.rod(m, p, q, r, 5)
def dortlu(s, z, L, a=.05, e=0, m='metal', r=.0014):                  # gövde ucunda dört şerit anten
    for i in range(4): c, d = math.cos(i * math.pi / 2), math.sin(i * math.pi / 2); cubuk(s, (c * a, d * a, z), (c * (a + L * math.cos(e)), d * (a + L * math.cos(e)), z + L * math.sin(e)), r, m)
def sarmal(s, r, h, tur, tel=.0015, m='metal', n=14, z0=0):             # sarmal anten, yerel +Z
    P = [(r * math.cos(6.283 * i / n), r * math.sin(6.283 * i / n), z0 + h * i / (n * tur)) for i in range(int(n * tur) + 1)]; [s.rod(m, a, b, tel, 4) for a, b in zip(P, P[1:])]
def ileri(s, ax='X', a=90): s.M = Matrix.Rotation(math.radians(a), 4, ax)

# ==== çok üyeli seriler ====
@tip
def flock4():                                                       # Planet SuperDove: 3U, açıklıkta kapak-anten, üçer bölmeli iki kanat
    s = S(.12); sz = (U1, U1, .32); govde(s, sz, 'gri'); kap(s, sz, '+y', 2, 8); [kap(s, sz, f, 1, 1, m='beyaz', pcb='kup_siyah') for f in ('+x', '-x')]
    with yuz(s, sz, '-z'): s.tube('kup_siyah', .049, .02, (0, 0, .008), seg=32, th=.06); s.cyl('cam', .044, .003, (0, 0, -.001), seg=32); s.cyl('koyu', .016, .012, (0, 0, .004), seg=20)
    pan(s, (0, .052, -.165), (0, 1, -.12), (0, 0, -1), .1, .094, nu=1, nv=1, m='beyaz', pcb='gri')
    with cer(s, (0, .11, -.172), (1, 0, 0), (0, 0, -1)): yama(s, .036, 0, 0); yama(s, .022, 0, .035, 'anten')
    s.box('kup_yesil', (.07, .012, .002), (.045, .156, -.172), bev=0); s.cyl('beyaz', .036, .03, (0, 0, .172), seg=24); s.cyl('cam', .028, .002, (0, 0, .188), seg=20)
    cift(s, .05, -.05, 0, .33, .30, (0, -1, 0), 0, seg=3, nu=1, nv=4, pcb='beyaz', ara=.006); s.export('flock4')
def _bro(s, sz, disk):                                               # Unseenlabs: uçta büyük disk (sarmal anten tablası), dört çubuk anten
    with yuz(s, sz, '-z'):
        s.cyl('kup_siyah', disk, .004, (0, 0, .006), seg=40); s.cyl('koyu', disk * .62, .002, (0, 0, .0095), seg=36); s.tube('gri', disk * .28, .022, (0, 0, .018), seg=24, th=.15); s.cyl('cam', disk * .22, .004, (0, 0, .012), seg=20)
@tip
def bro6u():
    s = S(.12); sz = (U2, U1, U3); govde(s, sz); [kap(s, sz, f, 2, 7) for f in ('+y', '-y')]; [kap(s, sz, f, 1, 7) for f in ('+x', '-x')]; _bro(s, sz, .15)
    [cubuk(s, (x * .11, y * .045, .165), (x * .34, y * .19, .33), .002) for x in (-1, 1) for y in (-1, 1)]
    with yuz(s, sz, '+z'): yama(s, .06, -.05); s.cyl('metal', .02, .008, (.055, 0, .004), seg=16)
    s.export('bro6u')
@tip
def bro8u():                                                        # şema: ikişer bölmeli kanatlar, nadirde disk, alttan açılan iki uzun çubuk
    s = S(.12); sz = (U2, U1, U4); govde(s, sz); kap(s, sz, '-y', 2, 9); [kap(s, sz, f, 1, 9) for f in ('+x', '-x')]
    with yuz(s, sz, '+y'): s.cyl('kup_siyah', .1, .006, (0, 0, .004), seg=40); s.cyl('gri', .065, .003, (0, 0, .0085), seg=36); s.tube('kup_siyah', .03, .018, (0, 0, .014), seg=20); [yama(s, .036, x, y) for x in (-.07, .07) for y in (-.16, .16)]
    with yuz(s, sz, '-z'): [mercek(s, .022, .02, x=x) for x in (-.04, .04)]
    [cubuk(s, (x * .105, .04, -.2), (x * .36, .1, -.48), .0025) for x in (-1, 1)]; [cubuk(s, (x * .03, .03, .22), (x * .03, .03, .4), .002) for x in (-1, 1)]
    cift(s, .125, -.03, .06, .6, .2, (0, -1, 0), seg=2, nu=4, nv=4); [s.rod('gri', (x * .113, -.03, .06), (x * .13, -.03, .06), .008) for x in (-1, 1)]; s.export('bro8u')
def _spire(s, sz, L, W, z, whip=.35, seg=2, nu=5, nv=2):               # Spire yapımı gövde: zenitte iki kanat, uçlarda AIS / UHF şeritleri
    cift(s, sz[0] / 2 + .004, 0, z, L, W, (0, 0, 1), seg=seg, nu=nu, nv=nv, pcb='beyaz'); C = sz[2] / 2
    [cubuk(s, (0, y * sz[1] / 2, -C + .03), (0, y * (sz[1] / 2 + whip), -C + .03), .0016) for y in (-1, 1)]
@tip
def lemur2():
    s = S(.12); sz = (U1, U1, U3); govde(s, sz, 'gri'); [kap(s, sz, f, 1, 7) for f in ('+x', '-x')]; kap(s, sz, '+y', 1, 3, (-1, 1, -1, -.1))
    with yuz(s, sz, '-y'): [yama(s, .06, 0, y) for y in (-.1, 0, .1)]
    with yuz(s, sz, '+y', 0, .5): yama(s, .07)
    _spire(s, sz, .32, .1, .166, .4, 1, 7, 2); pan(s, (.054, .104, .166), (1, 0, 0), (0, 0, 1), .32, .1, nu=7, nv=2, pcb='beyaz'); pan(s, (-.054, -.104, .166), (-1, 0, 0), (0, 0, 1), .32, .1, nu=7, nv=2, pcb='beyaz')
    with yuz(s, sz, '-z'): s.cyl('gri', .03, .006, (0, 0, .003), seg=20); yama(s, .034)
    s.export('lemur2')
@tip
def lemur2_4u():
    s = S(.12); sz = (U1, U1, U4); govde(s, sz, 'gri'); [kap(s, sz, f, 1, 9) for f in ('+x', '-x', '+y')]
    with yuz(s, sz, '-y'): [yama(s, .07, 0, y) for y in (-.16, -.05, .06, .17)]
    [cubuk(s, (x * .05, 0, z), (x * .4, 0, z), .0016) for x, z in ((1, .2), (-1, .2))]; [cubuk(s, (0, y * .05, -.2), (0, y * .3, -.2), .0016) for y in (-1, 1)]
    with yuz(s, sz, '-z'): mercek(s, .03)
    s.export('lemur2_4u')
@tip
def lemur2_6u():
    s = S(.12); sz = (U2, U1, U3); govde(s, sz, 'gri'); kap(s, sz, '+y', 2, 7); [kap(s, sz, f, 1, 7) for f in ('+x', '-x')]
    with yuz(s, sz, '-y'): [yama(s, .08, x, y) for x in (-.05, .05) for y in (-.105, 0, .105)]
    _spire(s, sz, .42, .2, .166, .38, 2, 5, 2); [s.tracker((x, .02, .168), .012) for x in (-.07, .07)]; s.export('lemur2_6u')
@tip
def lemur2_16u():
    s = S(.14); sz = (U2, U2, U4); govde(s, sz, 'gri'); [kap(s, sz, f, 2, 9) for f in ('+y', '+x')]; kap(s, sz, '-x', 2, 5, (-1, 1, -.1, 1))
    with yuz(s, sz, '-y'): [yama(s, .085, x, y) for x in (-.05, .05) for y in (-.15, -.05, .05, .15)]
    with yuz(s, sz, '-z'): mercek(s, .06, .03, x=-.03); s.tube('gri', .025, .05, (.07, .06, .025), seg=16)
    for y in (-.115, .115): cift(s, .117, y, .22, .86, .22, (0, 0, 1), seg=4, nu=5, nv=2, pcb='beyaz')
    [cubuk(s, (x * .1, y * .1, -.2), (x * .3, y * .3, -.36), .002) for x in (-1, 1) for y in (-1, 1)]; s.export('lemur2_16u')
@tip
def northstar():                                                    # Spire yapımı NorthStar 16U: uzay cismi gözleyen kameralar, birer bölmeli iki kanat; toplam 1 m (temsili)
    s = S(.14); sz = (U2, U2, U4); govde(s, sz, 'kup_alu'); [kap(s, sz, f, 2, 9) for f in ('+x', '-x', '+y')]; s.box('beyaz', (.2, .003, .2), (0, -.113, -.1), bev=0)
    with yuz(s, sz, '-y', 0, .5): [(s.tube('koyu', .04, .05, (x, 0, .025), seg=28, th=.08), s.cyl('cam', .035, .003, (x, 0, .012), seg=24)) for x in (-.055, .055)]
    with yuz(s, sz, '+z'): mercek(s, .035, .03, x=.05, y=.04); yama(s, .07, -.05, -.04)
    with yuz(s, sz, '-z'): yama(s, .08, -.05); yama(s, .08, .05)
    cift(s, .117, -.1, 0, .38, .42, (0, -1, 0), seg=2, nu=2, nv=8, pcb='beyaz'); [cubuk(s, (x * .1, y * .1, -.22), (x * .2, y * .2, -.34), .002) for x in (-1, 1) for y in (-1, 1)]; s.export('northstar')
@tip
def otc_p1():                                                       # OroraTech OTC-P1: Spire yapımı 8U; ince uçtan ikişer bölmeli kanat, yanda kızılötesi mercekler
    s = S(.12); s.M = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'X'); sz = (U1, U2, U4); govde(s, sz, 'gri'); kap(s, sz, '+y', 1, 9); kap(s, sz, '+x', 2, 5, (-1, 1, -.1, 1)); kap(s, sz, '-x', 2, 5, (-1, 1, -.1, 1))
    with yuz(s, sz, '-y'): [mercek(s, .034, .03, x=0, y=y) for y in (-.13, -.05, .03)]; s.cyl('bakir', .02, .024, (0, .11, .012), seg=18); s.box('beyaz', (.08, .05, .004), (0, .185, .002), bev=0)
    with yuz(s, sz, '-z'): s.box('ayna', (.075, .09, .003), (0, 0, .001), bev=0); [s.box('kup_siyah', (.045, .045, .03), (0, y, .015)) for y in (-.08, .08)]; s.box('kup_yesil', (.016, .19, .012), (.042, 0, .006), bev=0)
    cift(s, .054, .02, .19, .45, .19, (0, 0, -1), seg=2, nu=5, nv=2, pcb='beyaz', ara=.012); s.export('otc_p1')
@tip
def kineis():                                                       # 16U: üçer panelli iki kanat; nadirde açılır UHF/S anteni, yanda VHF
    s = S(.14); ileri(s, 'Z', 180); sz = (U2, U2, U4); govde(s, sz, 'gumus'); kap(s, sz, '+y', 2, 8); s.box('beyaz', (.004, .17, .36), (.114, 0, 0), bev=0); s.box('beyaz', (.004, .17, .36), (-.114, 0, 0), bev=0); s.box('siyahmli', (.18, .004, .4), (0, -.114, 0), bev=0)
    with yuz(s, sz, '-z'):
        s.cyl('karbon', .05, .03, (0, 0, .015), seg=20); s.cyl('beyaz', .018, .34, (0, 0, .2), seg=12)
        for k in range(4):
            a = k * math.pi / 2; P = [(.06 * math.cos(a + i * .39), .06 * math.sin(a + i * .39), .03 + .3 * i / 8) for i in range(9)]; [s.rod('bakir', p, q, .003, 5) for p, q in zip(P, P[1:])]; s.rod('bakir', P[-1], (0, 0, .33), .003, 5)
        s.cyl('beyaz', .04, .02, (0, 0, .38), seg=20)
    [cubuk(s, (0, y * .112, .18), (0, y * .55, .3), .003) for y in (-1, 1)]; s.thruster((0, 0, .222), .03); [s.tracker((x, .07, .222), .014, (20, 0, 0)) for x in (-.07, .07)]
    cift(s, .12, 0, .1, .66, .36, (0, 1, 0), seg=3, nu=2, nv=8, pcb='karbon', ara=.01); s.export('kineis')
@tip
def tomorrow_s():                                                   # 6U BCT gövdesi: uçta mikrodalga sondaj başlığı, iki katlanır kanat
    s = S(.12); ileri(s, 'Z', 180); sz = (U2, U1, U3); govde(s, sz, 'kup_alu'); kap(s, sz, '+y', 2, 4, (-1, 1, -.1, 1)); s.box('beyaz', (.2, .003, .3), (0, -.051, 0), bev=0)
    with yuz(s, sz, '-z'): s.cyl('gri', .044, .012, (-.055, 0, .006), seg=24); s.cyl('beyaz', .046, .07, (-.055, 0, .047), seg=28); s.box('kup_siyah', (.03, .02, .055), (-.055, -.042, .048)); s.box('koyu', (.07, .07, .012), (.055, 0, .006))
    [s.tracker((x, 0, .168), .014) for x in (.03, .08)]; [cubuk(s, (x * .1, 0, .165), (x * .1, 0, .32), .0014) for x in (-1,)]
    cift(s, .117, .05, .06, .49, .2, (0, 1, 0), seg=3, nu=2, nv=5, pcb='kup_kahve', arka='gri'); s.export('tomorrow_s')
@tip
def connecta():                                                     # Plan-S Connecta: 6U, iki yana açılan kanat, nadirde IoT yama dizisi
    s = S(.12); sz = (U2, U1, U3); govde(s, sz); kap(s, sz, '+y', 2, 7); [kap(s, sz, f, 1, 7) for f in ('+x', '-x')]
    with yuz(s, sz, '-y'): s.box('kup_yesil', (.2, .3, .004), (0, 0, .001), bev=0); [s.box('yama', (.06, .06, .003), (x, y, .004), bev=0) for x in (-.05, .05) for y in (-.1, 0, .1)]
    [cubuk(s, (x * .11, y * .045, -.165), (x * .24, y * .16, -.27), .0014) for x in (-1, 1) for y in (-1, 1)]
    with yuz(s, sz, '+z'): yama(s, .05, -.06); s.cyl('cam', .014, .01, (.05, 0, .005), seg=14)
    s.export('connecta')
@tip
def sateliot():
    s = S(.12); sz = (U2, U1, U3); govde(s, sz); kap(s, sz, '-y', 2, 7, pcb='kup_kirmizi'); [kap(s, sz, f, 1, 7, pcb='kup_kirmizi') for f in ('+x', '-x')]
    with yuz(s, sz, '+y'): s.box('beyaz', (.19, .3, .006), (0, 0, .003), bev=0); [s.box('yama', (.07, .07, .002), (x, y, .007), bev=0) for x in (-.046, .046) for y in (-.095, 0, .095)]
    cift(s, .113, -.05, 0, .2, .32, (0, -1, 0), seg=2, nu=1, nv=7, pcb='kup_kirmizi'); dortlu(s, -.165, .16, .05, -.3)
    with yuz(s, sz, '+z'): yama(s, .07, -.055, m='ayna'); s.cyl('beyaz', .02, .01, (.06, 0, .005), seg=16)
    s.export('sateliot')
@tip
def sitro_ais():                                                    # OrbiCraft-Pro 3U: gövdeye yapışık hücreler, AIS için uzun şerit antenler
    s = S(.12); sz = (U1, U1, U3); govde(s, sz, 'gri'); [kap(s, sz, f, 2, 5, (-1, 1, -.45, 1), pcb='kup_yesil', m='kup_hm') for f in ('+x', '-x', '+y', '-y')]
    [s.box('kup_alu', (.0995, .0995, .004), (0, 0, z), bev=0) for z in (-.095, .165, -.165)]; dortlu(s, -.13, .42, .05, m='kup_serit', r=.0018); dortlu(s, .16, .17, .05, .5, r=.0013)
    with yuz(s, sz, '-z'): yama(s, .05)
    with yuz(s, sz, '+z'): s.box('kup_yesil', (.08, .08, .003), bev=0); s.cyl('koyu', .01, .008, (.02, .02, .005), seg=12)
    s.export('sitro_ais')
@tip
def geoscan3u():                                                    # Geoskan 3U: yan yüzler hücreli, uçta küçük kamera, dört şerit anten
    s = S(.12); sz = (U1, U1, U3); govde(s, sz, 'kup_alu'); [kap(s, sz, f, 1, 7, pcb='kup_yesil') for f in ('+x', '-x', '+y')]; kap(s, sz, '-y', 1, 4, (-1, 1, -.1, 1), pcb='kup_yesil')
    with yuz(s, sz, '-y', 0, -.6): s.box('kup_siyah', (.076, .1, .003), bev=0); s.cyl('cam', .012, .01, (0, .02, .005), seg=14)
    with yuz(s, sz, '-z'): mercek(s, .03, .02)
    dortlu(s, .155, .17, .05, .35); s.export('geoscan3u')
@tip
def zorkiy2m():                                                     # 12U: uzun ekseni boyunca teleskop, yanlarda hücreler ve açılan iki panel
    s = S(.13); sz = (U2, U2, U3); govde(s, sz, 'gumus'); kap(s, sz, '+y', 2, 7); [kap(s, sz, f, 2, 7) for f in ('+x', '-x')]
    with yuz(s, sz, '-z'): s.tube('kup_siyah', .07, .05, (-.03, .03, .025), seg=32); s.cyl('cam', .062, .002, (-.03, .03, .004), seg=28); s.cyl('koyu', .02, .03, (-.03, .03, .02), seg=16); mercek(s, .02, .02, x=.075, y=-.07); yama(s, .05, .07, .05)
    s.box('beyaz', (.19, .003, .3), (0, -.114, 0), bev=0); [s.tracker((x, -.05, .168), .016, (20, 0, 0)) for x in (-.05, .05)]; dortlu(s, .15, .18, .113, .4)
    s.export('zorkiy2m')
@tip
def centauri12u():                                                  # Fleet Space Centauri: 12U, büyük S bandı yama dizisi, uzun iki kanat
    s = S(.13); ileri(s, 'Z', 180); sz = (U2, U2, U3); govde(s, sz, 'kup_alu'); kap(s, sz, '+y', 2, 7); s.box('siyahmli', (.004, .18, .3), (.114, 0, 0), bev=0); s.box('siyahmli', (.004, .18, .3), (-.114, 0, 0), bev=0)
    with yuz(s, sz, '-y'): s.box('kup_siyah', (.215, .33, .008), (0, 0, .004), bev=0); [s.cyl('yama', .028, .006, (x, y, .011), seg=16) for x in (-.07, 0, .07) for y in (-.12, -.04, .04, .12)]
    with yuz(s, sz, '-z'): yama(s, .07, -.05); yama(s, .07, .05); s.cyl('gri', .02, .02, (0, .07, .01), seg=16)
    s.thruster((0, 0, .168), .025); cift(s, .118, .08, .02, .87, .3, (0, 1, 0), seg=4, nu=3, nv=4, arka='gri'); s.export('centauri12u')
@tip
def fossasat():                                                     # FOSSA / WISeSat 3U: iki yan kanat ve IoT antenleri
    s = S(.12); ileri(s, 'Z', 180); sz = (U1, U1, U3); govde(s, sz); [kap(s, sz, f, 1, 7) for f in ('+y', '-y')]; cift(s, .052, .05, 0, .1, .32, (0, 1, 0), nu=1, nv=7)
    dortlu(s, -.16, .17, .05, -.5, m='kup_serit'); 
    with yuz(s, sz, '-z'): yama(s, .07)
    with yuz(s, sz, '+z'): s.box('kup_yesil', (.08, .08, .003), bev=0); s.cyl('cam', .008, .008, (.02, 0, .004), seg=12)
    s.export('fossasat')
@tip
def astrocast3u():
    s = S(.12); sz = (U1, U1, U3); govde(s, sz, 'kup_alu'); [kap(s, sz, f, 1, 7) for f in ('+x', '-x', '+y')]
    with yuz(s, sz, '-y'): [yama(s, .082, 0, y, m='anten') for y in (-.115, -.028, .06)]; s.cyl('gri', .014, .02, (0, .13, .01), seg=14)
    with yuz(s, sz, '-z'): yama(s, .05); [cubuk(s, (x * .04, 0, .004), (x * .2, 0, .07), .0014) for x in (-1, 1)]
    s.export('astrocast3u')
@tip
def netsat():                                                       # NetSat 3U: UWE ailesinin çubuksuz, hücreli gövdesi; elektrik itki köşe raylarında
    s = S(.12); sz = (U1, U1, U3); govde(s, sz); [kap(s, sz, f, 2, 3, pcb='kup_kahve') for f in ('+x', '-x', '+y', '-y')]; [s.cyl('gri', .005, .006, (x * .045, y * .045, -.172), seg=10) for x in (-1, 1) for y in (-1, 1)]
    [s.box('metal', (.099, .099, .006), (0, 0, z), bev=0) for z in (-.055, .055)]; dortlu(s, .165, .17, .045, .2); s.export('netsat')
@tip
def tevel2():
    s = S(.1); sz = (U1, U1, .1135); govde(s, sz, 'kup_yesil'); [kap(s, sz, f, 1, 2, pcb='kup_yesil', m='kup_hm') for f in ('+x', '-x', '+y', '-y', '+z')]; [cubuk(s, (x * .05, y * .05, -.05), (x * .16, y * .16, -.05), .0013, 'kup_serit') for x, y in ((1, 0), (-1, 0), (0, 1), (0, -1))]; s.export('tevel2')
@tip
def pocketqube1p():
    s = S(.05); a = .05; s.box('kup_yesil', (.044, .044, .046), bev=0); sz = (a, a, a)
    for f in ('+x', '-x', '+y', '-y', '+z'):
        with yuz(s, sz, f, h=-.001): s.box('kup_siyah', (.049, .049, .0016), bev=0); izgara(s, .044, .046, 1, 2, z=.0008)
    s.box('kup_yesil', (.058, .064, .0016), (0, 0, -.026), bev=0); [cubuk(s, (x * .02, .025, -.025), (x * .09, .1, -.04), .0008, 'kup_serit') for x in (-1, 1)]; s.export('pocketqube1p')
@tip
def pocketqube15p():
    s = S(.05); s.box('kup_yesil', (.044, .044, .07), bev=0); sz = (.05, .05, .075)
    for f in ('+x', '-x', '+y', '-y'):
        with yuz(s, sz, f, h=-.001): s.box('kup_siyah', (.049, .073, .0016), bev=0); izgara(s, .044, .07, 1, 3, z=.0008)
    with yuz(s, sz, '+z', h=-.001): s.box('kup_alu', (.049, .049, .0016), bev=0); s.cyl('cam', .007, .006, (.008, .006, .003), seg=12)
    s.box('kup_yesil', (.058, .064, .0016), (0, 0, -.038), bev=0); [cubuk(s, (x * .02, y * .025, -.037), (x * .02 + x * .06, y * .09, -.05), .0008) for x, y in ((1, 1), (-1, -1))]; s.export('pocketqube15p')
@tip
def pq_sidloc():                                                    # SIDLOC PocketQube: hücresiz yayın kutusu, iki şerit anten
    s = S(.05); s.box('kup_alu', (.046, .046, .046), bev=.001); [s.box('metal', (.005, .005, .05), (x * .0225, y * .0225, 0), bev=0) for x in (-1, 1) for y in (-1, 1)]; s.box('kup_yesil', (.058, .064, .0016), (0, 0, -.0255), bev=0)
    sz = (.048, .048, .05)
    for f in ('+x', '-x', '+y', '-y'):
        with yuz(s, sz, f, h=-.001): s.box('kup_yesil', (.036, .042, .0018), bev=0); hucre(s, .03, .02, 0, .009, .0009)
    [cubuk(s, (x * .022, 0, .022), (x * .1, 0, .03), .0008) for x in (-1, 1)]; s.export('pq_sidloc')
@tip
def unicorn2():                                                     # Alba Orbital Unicorn-2: 3P; dört yana açılan güneş kanatları
    s = S(.06); sz = (.05, .05, .178); s.box('kup_siyah', (.046, .046, .174), bev=0); [s.box('kup_alu', (.005, .005, .178), (x * .0225, y * .0225, 0), bev=0) for x in (-1, 1) for y in (-1, 1)]; [kap(s, sz, f, 1, 6, kenar=.004) for f in ('+y', '-y')]
    cift(s, .026, 0, .086, .19, .05, (0, 0, 1), seg=1, nu=7, nv=1); [pan(s, (0, y * .026, .086), (0, y, 0), (0, 0, 1), .17, .05, nu=6, nv=1) for y in (-1, 1)]
    with yuz(s, sz, '-z'): s.box('beyaz', (.04, .04, .003), bev=0); mercek(s, .014, .01)
    [cubuk(s, (x * .02, y * .02, -.086), (x * .07, y * .07, -.13), .0008) for x in (-1, 1) for y in (-1, 1)]; s.export('unicorn2')
@tip
def hunity():                                                       # 3P PocketQube, üç panel
    s = S(.06); ileri(s, 'Z', 180); sz = (.05, .05, .178); s.box('kup_yesil', (.046, .046, .174), bev=0); [s.box('kup_alu', (.005, .005, .178), (x * .0225, y * .0225, 0), bev=0) for x in (-1, 1) for y in (-1, 1)]; [kap(s, sz, f, 1, 6, kenar=.004, pcb='kup_yesil') for f in ('+y', '-y', '+x')]
    cift(s, .026, .024, 0, .165, .17, (0, 1, 0), seg=3, nu=1, nv=6, pcb='kup_yesil'); pan(s, (0, .026, .088), (0, .3, 1), (0, 1, -.3), .12, .05, nu=4, nv=1, pcb='kup_yesil')
    with yuz(s, sz, '-z'): mercek(s, .015, .01)
    [cubuk(s, (x * .024, 0, -.085), (x * .1, 0, -.12), .0008) for x in (-1, 1)]; s.export('hunity')
@tip
def thinsat():                                                      # Virginia/TSL ThinSat: ince kart gövde, açılan iki yaprak panel
    s = S(.06); s.box('kup_yesil', (.111, .012, .114), bev=0); s.box('kup_alu', (.113, .017, .006), (0, 0, .055), bev=0); s.box('kup_alu', (.113, .017, .006), (0, 0, -.055), bev=0)
    [s.box('kup_alu', (.005, .017, .114), (x * .054, 0, 0), bev=0) for x in (-1, 1)]; 
    with cer(s, (0, -.0062, 0), (1, 0, 0), (0, -1, 0)): izgara(s, .1, .1, 2, 3, z=.0005)
    with cer(s, (0, .0062, 0), (-1, 0, 0), (0, 1, 0)): [s.box(m, (a, b, .004), (x, y, .002), bev=0) for m, a, b, x, y in (('koyu', .03, .03, -.02, .02), ('metal', .02, .012, .025, .02), ('koyu', .022, .014, .02, -.02), ('beyaz', .026, .026, -.02, -.025))]
    cift(s, .058, 0, 0, .095, .11, (0, -1, 0), nu=2, nv=3, pcb='kup_yesil'); s.export('thinsat')
@tip
def disksat():                                                      # Aerospace Corp.: 1 m çap, 2,5 cm kalınlık; bir yüz hücre, öbür yüz cihaz kapakları
    s = S(.2); s.cyl('karbon', .5, .023, seg=72); s.tube('kup_alu', .502, .025, seg=72, th=.014)
    for i in range(-5, 6):
        for j in range(-10, 11):
            x, y = i * .084, j * .044
            if math.hypot(abs(x) + .04, abs(y) + .02) < .47: hucre(s, .078, .039, x, y, .0116)
    s.M = Matrix.Rotation(math.pi, 4, 'X'); [s.box(m, (a, b, .003), (x, y, .0125), bev=0) for m, a, b, x, y in (('kup_alu', .2, .3, 0, 0), ('kup_alu', .12, .12, -.24, .16), ('beyaz', .09, .09, .25, .15), ('kup_siyah', .1, .16, .25, -.12), ('beyaz', .06, .06, -.25, -.12), ('gri', .08, .05, 0, -.33))]; [s.cyl('metal', .006, .004, (.44 * math.cos(a), .44 * math.sin(a), .0135), seg=8) for a in np.arange(0, 6.2, .524)]
    s.M = Matrix.Identity(4); s.cyl('gri', .02, .03, (0, .505, 0), (90, 0, 0), seg=14); [s.box('beyaz', (.05, .004, .02), (.503 * math.cos(a), .503 * math.sin(a), 0), (0, 0, math.degrees(a) + 90), bev=0) for a in (.6, 2.5, 3.9, 5.5)]; s.export('disksat')
@tip
def pico03u():                                                      # Apogeo PICO: 0,3U kart uydu
    s = S(.06); s.box('kup_siyah', (.094, .094, .018), bev=0); [s.box('kup_alu', (.007, .007, .03), (x * .0465, y * .0465, 0), bev=0) for x in (-1, 1) for y in (-1, 1)]; s.box('kup_yesil', (.098, .098, .0016), (0, 0, .0125), bev=0); s.box('kup_yesil', (.098, .098, .0016), (0, 0, -.0125), bev=0)
    with cer(s, (0, 0, .0133), (1, 0, 0), (0, 0, 1)): izgara(s, .086, .084, 1, 2)
    with cer(s, (0, 0, -.0133), (1, 0, 0), (0, 0, -1)): yama(s, .04); [s.box('koyu', (.012, .012, .003), (x, .032, .0015), bev=0) for x in (-.03, .03)]
    [cubuk(s, (x * .048, 0, -.012), (x * .13, 0, -.012), .001, 'kup_serit') for x in (-1, 1)]; s.export('pico03u')

# ==== tek tek küpsatlar: eoPortal resmine göre ====
@tip
def corvus_bc():                                                    # dört mercek bir sırada; iki kanat aynı zamanda güneş siperi
    s = S(.12); sz = (U3, U1, U2); govde(s, sz); kap(s, sz, '+z', 7, 1); [kap(s, sz, f, 3, 5) for f in ('+y', '-y')]
    with yuz(s, sz, '-z'): [(s.tube('kup_alu', .04, .012, (x, 0, .004), seg=28, th=.08), s.cyl('cam', .036, .003, (x, 0, 0), seg=28), s.cyl('koyu', .013, .008, (x, 0, .003), seg=16)) for x in (-.125, -.042, .042, .125)]
    for y in (-1, 1): pan(s, (0, y * .051, -.112), (0, y * .75, -.66), (0, y * .66, .75), .2, .33, nu=3, nv=4, arka='gri')
    s.export('corvus_bc')
@tip
def epic_hyper():
    s = S(.12); sz = (U1, U2, U3); govde(s, sz); [kap(s, sz, f, 2, 5, (-1, 1, -.2, 1)) for f in ('+y',)]; kap(s, sz, '+x', 2, 6); s.box('beyaz', (.003, .2, .22), (-.05, 0, .04), bev=0); [s.box('kup_alu', (.075, .003, .008), (0, -.113, z), bev=0) for z in np.linspace(-.05, .13, 12)]
    with yuz(s, sz, '-z'): s.tube('kup_alu', .046, .01, (0, .045, .004), seg=32, th=.08); s.cyl('cam', .042, .004, (0, .045, 0), seg=32); s.cyl('koyu', .015, .01, (0, .045, .004), seg=18); yama(s, .06, 0, -.06)
    cift(s, .054, 0, .168, .34, .2, (0, 0, 1), seg=2, nu=4, nv=2); s.export('epic_hyper')
@tip
def cesium1():                                                      # tepede haç biçimli üç kanat, dar yüzde faz dizili anten
    s = S(.12); sz = (U2, U1, U3); govde(s, sz); [s.box('kup_siyah', (.2, .003, .31), (0, y, 0), bev=0) for y in (-.05, .05)]; s.box('beyaz', (.12, .001, .02), (0, -.0522, -.06), bev=0)
    with yuz(s, sz, '-x'): s.box('beyaz', (.08, .32, .004), bev=0); [s.box('altin', (.06, .07, .002), (0, y, .003), bev=0) for y in (-.1, 0, .1)]
    with yuz(s, sz, '+z'): s.box('kup_kahve', (.15, .09, .004), bev=0)
    cift(s, .115, 0, .17, .4, .2, (0, 0, 1), seg=2, nu=3, nv=5, pcb='kup_kahve'); pan(s, (0, .054, .17), (0, 1, 0), (0, 0, 1), .4, .2, seg=2, nu=3, nv=5, pcb='kup_kahve'); s.export('cesium1')
@tip
def xcube1():
    s = S(.12); sz = (.236, .125, .365); govde(s, sz); s.box('kup_kahve', (.24, .003, .365), (0, -.0645, 0), bev=0)
    with cer(s, (0, -.066, 0), (1, 0, 0), (0, -1, 0)): izgara(s, .232, .357, 4, 5); s.box('altin', (.04, .05, .003), (0, 0, .001), bev=0); s.cyl('koyu', .006, .003, (0, 0, .003), seg=12)
    with yuz(s, sz, '-z'): s.tube('kup_alu', .052, .01, (-.05, 0, .004), seg=32, th=.08); s.cyl('ayna', .046, .003, (-.05, 0, 0), seg=32); s.box('koyu', (.05, .04, .004), (.06, 0, .001), bev=0)
    with yuz(s, sz, '-x'): s.box('beyaz', (.1, .16, .004), (0, -.08, .001), bev=0); s.cyl('koyu', .02, .004, (0, .1, .001), seg=20)
    with yuz(s, sz, '+x'): s.box('metal', (.012, .1, .004), (0, 0, .002), bev=0); s.cyl('cam', .01, .004, (.02, .12, .002), seg=14)
    s.export('xcube1')
def _opensat(s, m, pcb):                                             # Open Cosmos 6U: bir uçta tek, öbür uçta çift açılır panel; toplam ~1,3 m
    sz = (U2, U1, U3); govde(s, sz, m); [kap(s, sz, '-y', 2, 7, pcb=pcb)]; pan(s, (0, -.05, .172), (0, 0, 1), (0, -1, 0), .31, .215, nu=7, nv=2, pcb=pcb); pan(s, (0, -.05, -.172), (0, 0, -1), (0, -1, 0), .62, .215, seg=2, nu=7, nv=2, pcb=pcb); return sz
@tip
def phisat2():
    s = S(.12)
    s.M = Matrix(((0, 0, 1, 0), (-1, 0, 0, 0), (0, -1, 0, 0), (0, 0, 0, 1))); sz = _opensat(s, 'kup_turuncu', 'kup_siyah')
    [kap(s, sz, f, 1, 5, (-1, 1, -.9, .5), pcb='kup_turuncu') for f in ('+x', '-x')]
    with yuz(s, sz, '+y'): s.box('kup_alu', (.2, .3, .003), bev=0); s.tube('kup_siyah', .046, .012, (.045, .05, .005), seg=32); s.cyl('ayna', .04, .003, (.045, .05, .002), seg=28); s.cyl('koyu', .014, .008, (.045, .05, .004), seg=16); s.box('kup_yesil', (.06, .08, .004), (-.06, .08, .002), bev=0); yama(s, .06, -.05, -.07); yama(s, .04, .05, -.1)
    s.export('phisat2')
@tip
def alisio1():
    s = S(.12); s.M = Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 0, 1))); sz = _opensat(s, 'altin', 'kup_kahve'); s.box('altin', (.2, .004, .31), (0, .05, 0), bev=0)
    with yuz(s, sz, '+x'): s.box('altin', (.083, .32, .003), bev=0); mercek(s, .036, .012, y=.1); s.box('beyaz', (.05, .04, .004), (0, -.02, .002), bev=0); yama(s, .05, 0, -.1)
    with yuz(s, sz, '-x'): s.box('altin', (.083, .32, .003), bev=0); [s.cyl('metal', .006, .01, (x, y, .005), seg=8) for x in (-.025, .025) for y in (-.12, 0, .12)]
    s.export('alisio1')
@tip
def platero():
    s = S(.12); s.M = Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 0, 1))); sz = _opensat(s, 'altin', 'kup_siyah')
    with yuz(s, sz, '+y'): s.box('altin', (.2, .31, .003), bev=0); [s.box(m, (a, b, .004), (x, y, .002), bev=0) for m, a, b, x, y in (('kup_siyah', .09, .1, -.045, .08), ('gri', .06, .05, .05, .1), ('beyaz', .07, .07, .045, -.02), ('kup_siyah', .05, .12, -.06, -.08))]
    with yuz(s, sz, '+x'): s.box('altin', (.083, .32, .003), bev=0); s.box('kup_siyah', (.07, .12, .006), (0, .06, .003), bev=0); mercek(s, .03, .02, y=.06); yama(s, .06, 0, -.08)
    s.export('platero')
@tip
def uvsq_ng():                                                      # LATMOS UVSQ-Sat NG: kısa, geriye yatık iki kanat; gövdede radyasyon algılayıcı yamaları
    s = S(.12); sz = (U2, U1, U3); govde(s, sz); s.box('kup_kahve', (.21, .003, .325), (0, -.05, 0), bev=0)
    with cer(s, (0, -.0516, 0), (1, 0, 0), (0, -1, 0)): izgara(s, .2, .1, 2, 3, y=.1); izgara(s, .2, .1, 2, 3, y=-.1); s.box('ayna', (.03, .03, .004), (0, .02, .002), bev=0); s.box('metal', (.02, .06, .004), (0, -.03, .002), bev=0); [s.box('ayna', (.02, .02, .004), (x, y, .002), bev=0) for x in (-.08, .08) for y in (-.03, .035)]
    cift(s, .113, -.05, 0, .19, .33, (0, -1, 0), 42, nu=2, nv=7); [kap(s, sz, f, 1, 7) for f in ('+x', '-x')]
    with yuz(s, sz, '-z'): mercek(s, .03, .02, x=.05); mercek(s, .018, .015, x=-.05)
    s.export('uvsq_ng')
@tip
def hypso2():                                                       # NanoAvionics M6P gövdesinde yan yana iki teleskop: hiperspektral görüntüleyici ve RGB kamera
    s = S(.12); sz = (U2, U1, U3); govde(s, sz, 'kup_alu'); [kap(s, sz, f, 2, 7) for f in ('-y', '+y')]; [kap(s, sz, f, 1, 7) for f in ('+x', '-x')]
    with yuz(s, sz, '-z'): s.box('kup_siyah', (.2, .085, .003), bev=0); s.tube('kup_alu', .03, .05, (.01, 0, .025), seg=28, th=.12); s.cyl('cam', .027, .003, (.01, 0, .03), seg=24); s.tube('kup_alu', .022, .035, (-.06, 0, .018), seg=24, th=.12); s.cyl('cam', .019, .003, (-.06, 0, .02), seg=20); s.cyl('cam', .014, .012, (.075, 0, .006), seg=16)
    with yuz(s, sz, '+z'): s.cyl('gri', .042, .03, (.05, 0, .015), seg=28); yama(s, .06, -.05)
    [cubuk(s, (x * .1, y * .045, .165), (x * .2, y * .12, .27), .0013, 'kup_serit') for x in (-1, 1) for y in (-1, 1)]; s.export('hypso2')
@tip
def itasat1():
    s = S(.12); sz = (U2, U1, U3); govde(s, sz, 'kup_alu'); [kap(s, sz, f, 3, 4) for f in ('+y', '-y')]; [kap(s, sz, f, 1, 4) for f in ('+x', '-x')]
    [s.box('metal', (.006, .101, .34), (0, 0, 0), bev=0), s.box('kup_siyah', (.222, .094, .01), (0, 0, .165), bev=0)]
    with yuz(s, sz, '+z'): s.box('yama', (.09, .085, .006), (-.056, 0, .003), bev=0); s.box('yama', (.09, .085, .006), (.056, 0, .003), bev=0)
    for z in (.15, -.15): [cubuk(s, (x * .11, y * .045, z), (x * .27, y * .29, z), .0014, 'kup_serit') for x, y in (((1, 1), (-1, -1)) if z > 0 else ((1, -1), (-1, 1)))]
    s.export('itasat1')
@tip
def cupid():                                                        # X ışını teleskobu bir yarıda, üstte dozimetre ve GPS
    s = S(.12); s.M = Matrix.Rotation(0, 4, 'X'); sz = (U2, U1, U3); govde(s, sz, 'kup_alu'); [kap(s, sz, f, 2, 7) for f in ('+y', '-y')]; kap(s, sz, '-x', 1, 7)
    with yuz(s, sz, '+z'): s.box('altin', (.1, .088, .003), (-.053, 0, 0), bev=0); s.box('kup_siyah', (.1, .088, .004), (.053, 0, 0), bev=0); s.tube('kup_siyah', .042, .01, (.053, 0, .006), seg=28); s.cyl('ayna', .036, .002, (.053, 0, .002), seg=24); [s.box('beyaz', (.024, .024, .008), (x, .02, .004), bev=0) for x in (-.075, -.035)]; [s.cyl('metal', .008, .004, (x, -.022, .003), seg=12) for x in (-.08, -.055, -.03)]
    [cubuk(s, (-.113, y * .04, -.13), (-.29, y * .1, -.13), .0014, 'kup_serit') for y in (-1, 1)]; s.export('cupid')
@tip
def andesite():                                                     # Boston Üniversitesi: üstte yana açılan paneller; yanda algılayıcı düğüm yuvaları
    s = S(.12); sz = (U3, U2, U1); s.box('altin', (.337, .223, .098), bev=0); [s.box('kup_alu', (.34, .008, .008), (0, y * .109, z * .046), bev=0) for y in (-1, 1) for z in (-1, 1)]
    with yuz(s, sz, '-y'): s.box('kup_siyah', (.17, .084, .003), (.07, 0, 0), bev=0); [s.box('kup_alu', (.165, .014, .006), (.07, y, .001), bev=0) for y in (-.032, -.011, .011, .032)]; s.box('koyu', (.03, .02, .004), (-.1, -.02, 0), bev=0); s.cyl('koyu', .008, .004, (-.08, .02, 0), seg=12)
    s.box('kup_yesil', (.335, .22, .003), (0, 0, .05), bev=0); s.box('kup_alu', (.15, .1, .008), (0, 0, .052), bev=0); [s.cyl('beyaz', .02, .005, (x, 0, .058), seg=16) for x in (-.03, .03)]
    with cer(s, (0, 0, .0515), (1, 0, 0), (0, 0, 1)): [izgara(s, .08, .2, 1, 5, x=x) for x in (-.122, .122)]
    [pan(s, (0, y * .113, .05), (0, y, 0), (0, 0, 1), .11, .335, nu=2, nv=4, pcb='kup_yesil') for y in (-1, 1)]; [pan(s, (x * .17, 0, .05), (x, 0, 0), (0, 0, 1), .1, .22, nu=1, nv=5, pcb='kup_yesil') for x in (-1, 1)]
    s.box('kup_serit', (.006, .0008, .17), (-.05, .06, .13), bev=0); s.export('andesite')
@tip
def buccaneer_mm():                                                 # 3,2 m HF çift kutup anteni
    s = S(.13); sz = (U2, U1, U3); govde(s, sz, 'altin'); [kap(s, sz, f, 2, 8, r, pcb='kup_turuncu') for f in ('-y', '+y') for r in ((-1, -.05, -1, 1), (.05, 1, -1, 1))]; [kap(s, sz, f, 1, 5, (-1, 1, -1, .3), pcb='kup_turuncu') for f in ('+x', '-x')]
    [s.box('koyu', (.02, .003, .035), (0, -.0515, z), bev=0) for z in (.03, -.04)]
    with yuz(s, sz, '+x', 0, .65): s.cyl('ayna', .03, .004, seg=24)
    with yuz(s, sz, '+z'): s.box('altin', (.2, .085, .004), bev=0); mercek(s, .03, .02, x=.05); yama(s, .06, -.05)
    [s.box('kup_serit', (1.55, .002, .014), (x * .89, 0, -.1), bev=0) for x in (-1, 1)]; [s.box('kup_alu', (.02, .05, .03), (x * .12, 0, -.1)) for x in (-1, 1)]
    [cubuk(s, (x * .11, y * .045, -.168), (x * .2, y * .17, -.3), .002, 'beyaz') for x in (-1, 1) for y in (-1, 1)]; s.export('buccaneer_mm')
@tip
def bluebon():                                                      # açık yanlı gövdede parlak teleskop; arkada haç biçimli dört kanat
    s = S(.13); sz = (U2, U1, .38); [s.box('kup_alu', (.003, .098, .37), (x * .111, 0, 0), bev=0) for x in (-1, 1)]; [s.box('kup_alu', (.01, .01, .38), (x * .108, y * .045, 0), bev=0) for x in (-1, 1) for y in (-1, 1)]; s.box('kup_alu', (.222, .098, .13), (0, 0, .12), bev=0); s.box('kup_alu', (.222, .003, .24), (0, .048, -.065), bev=0)
    s.cyl('ayna', .046, .2, (.05, 0, -.05), seg=36); s.cyl('ayna', .044, .2, (-.052, 0, -.05), seg=8); s.box('kup_alu', (.222, .098, .008), (0, 0, -.18), bev=0)
    with yuz(s, sz, '-z'): s.tube('kup_siyah', .047, .02, (.05, 0, .006), seg=36, th=.08); s.cyl('cam', .043, .003, (.05, 0, 0), seg=32); [s.cyl('ayna', .012, .004, (.05 + .02 * math.cos(a), .02 * math.sin(a), .002), seg=12) for a in (0, 2.09, 4.19)]; yama(s, .05, -.055)
    [s.cyl('metal', .003, .004, (x * .1135, y, z), (0, 90, 0), seg=6) for x in (-1, 1) for y in (-.03, .03) for z in (-.15, -.05, .05, .15)]
    cift(s, .115, 0, .185, .36, .2, (0, 0, -1), seg=2, nu=2, nv=4, pcb='beyaz', ara=.01); [pan(s, (0, y * .054, .185), (0, y, 0), (0, 0, -1), .36, .2, seg=2, nu=2, nv=4, pcb='beyaz', ara=.01) for y in (-1, 1)]; s.export('bluebon')
@tip
def minxss2():
    s = S(.12); sz = (U1, U1, U3); govde(s, sz, 'kup_alu'); kap(s, sz, '-y', 1, 5, (-1, 1, -.4, 1), pcb='kup_yesil')
    with yuz(s, sz, '-y', 0, -.7): s.box('kup_alu', (.09, .09, .004), bev=0); s.box('koyu', (.022, .022, .006), (.0, .01, .002), bev=0); s.cyl('koyu', .009, .006, (-.028, -.02, .002), seg=14); s.cyl('koyu', .006, .006, (.028, -.02, .002), seg=12)
    cift(s, .052, -.05, 0, .098, .33, (0, -1, 0), nu=1, nv=7, pcb='kup_yesil'); s.box('kup_serit', (.008, .0008, .48), (0, 0, -.41), bev=0); s.box('kup_yesil', (.0988, .0988, .004), (0, 0, .168), bev=0)
    with yuz(s, sz, '+x', 0, .5): s.box('gri', (.07, .06, .004), bev=0); s.cyl('koyu', .012, .008, seg=14)
    s.export('minxss2')
@tip
def ravan():                                                        # yanlarda ikişer panel; nadir uçta dört radyometre ve açık kapakları
    s = S(.12); sz = (U1, U1, U3); govde(s, sz, 'beyaz'); kap(s, sz, '-y', 1, 2, (-1, 1, .1, .55)); s.box('kup_alu', (.085, .003, .11), (0, -.05, -.05), bev=0); s.box('altin', (.04, .003, .06), (-.02, -.05, .13), bev=0)
    cift(s, .054, -.03, 0, .19, .31, (0, -1, 0), seg=2, nu=1, nv=7, pcb='kup_turuncu', ara=.008)
    with yuz(s, sz, '-z'): s.box('altin', (.085, .085, .012), (0, 0, .006), bev=0); [(s.cyl('metal', .017, .02, (x, y, .02), seg=20), s.cyl('koyu', .008, .022, (x, y, .021), seg=14)) for x in (-.022, .022) for y in (-.022, .022)]; [s.cyl('altin', .018, .005, (x * .062, y * .026, .024), (0, x * 25, 0), seg=18) for x in (-1, 1) for y in (-1, 1)]
    with yuz(s, sz, '+x', 0, .45): s.cyl('koyu', .03, .006, seg=24); s.tube('gri', .034, .012, seg=24)
    s.box('metal', (.006, .001, .19), (.06, -.055, .25), (0, 12, 0), bev=0); s.export('ravan')
@tip
def alice():                                                        # AFIT: arkada raket topu gibi açılan dört kanat, öbür uçta dört anten
    s = S(.12); s.M = Matrix.Rotation(math.radians(-90), 4, 'X'); sz = (U1, U1, U3); govde(s, sz, 'kup_alu'); [kap(s, sz, f, 1, 4, (-1, 1, -1, .1), pcb='kup_turuncu') for f in ('+x', '-x', '-y')]; s.box('kup_turuncu', (.085, .003, .2), (0, .05, .06), bev=0); kap(s, sz, '-z', 1, 1, pcb='kup_turuncu', m='kup_h')
    with yuz(s, sz, '+y', 0, -.6): s.box('koyu', (.05, .05, .006), bev=0)
    e = math.radians(25)
    for x, y in ((1, 0), (-1, 0), (0, 1), (0, -1)): pan(s, (x * .052, y * .052, .168), (x * math.sin(e), y * math.sin(e), math.cos(e)), (x * math.cos(e), y * math.cos(e), -math.sin(e)), .3, .082, nu=6, nv=1, pcb='kup_turuncu', arka='kup_turuncu')
    dortlu(s, -.15, .17, .05, -.1, m='bakir'); s.export('alice')
@tip
def anser():                                                        # INTA ANSER: güneş paneli değil, hava sürüklenmesiyle uçan metal kanatçıklar
    s = S(.12); sz = (U1, U1, U3); govde(s, sz, 'kup_siyah'); kap(s, sz, '+y', 1, 7); [s.box('kup_alu', (.003, .09, .32), (x * .049, 0, 0), bev=0) for x in (-1, 1)]; kap(s, sz, '-y', 1, 3, (-1, 1, -.1, .8)); s.box('gri', (.08, .003, .1), (0, -.05, -.09), bev=0)
    for d in (1, -1):
        for i in range(2): s.box('beyaz', (.094, .0018, .3 - .02 * i), (d * (.1 + .1 * i), .05, 0), bev=0); [s.box('metal', (.012, .005, .02), (d * (.052 + .1 * i), .05, z), bev=0) for z in (-.1, 0, .1)]; [s.box('koyu', (.012, .0022, .03), (d * (.1 + .1 * i), .05, z), bev=0) for z in (-.08, .08)]
    with yuz(s, sz, '-z'): mercek(s, .03, .012)
    s.box('beyaz', (.05, .003, .05), (0, .04, .195), (-25, 0, 0), bev=0); [cubuk(s, (x * .03, .03, .17), (x * .13, .05, .33), .0014, 'beyaz') for x in (-1, 1)]; s.export('anser')
@tip
def hermes_pf():                                                    # HERMES Pathfinder: tepede gama/X ışını algılayıcısı, bir yüzle aynı düzlemde ikişer bölmeli kanatlar
    s = S(.12); sz = (U1, U1, U3); govde(s, sz, 'kup_siyah'); kap(s, sz, '-y', 1, 4, (-1, 1, -1, .28), pcb='kup_turuncu'); kap(s, sz, '+y', 1, 4, (-1, 1, -1, .28), pcb='kup_turuncu'); s.box('gumus', (.096, .101, .115), (0, 0, .11), bev=.001); s.box('ayna', (.08, .08, .004), (0, 0, .17), bev=0)
    cift(s, .052, -.05, -.01, .19, .31, (0, -1, 0), 14, seg=2, nu=1, nv=5, pcb='kup_turuncu', ara=.006); dortlu(s, -.16, .28, .05, 0, m='kup_serit', r=.0012); s.export('hermes_pf')
@tip
def jugnu():
    s = S(.12); sz = (U1, U1, .32); govde(s, sz, 'kup_yesil'); [kap(s, sz, f, 2, 4, (-1, 1, -.62, 1), pcb='kup_yesil', m='kup_hm') for f in ('+x', '-x', '+y', '-y')]; s.box('kup_alu', (.0995, .0995, .06), (0, 0, -.128), bev=0); s.box('koyu', (.085, .085, .012), (0, 0, -.164), bev=0)
    [s.box('koyu', (.15, .001, .01), (x * .125, y * .05, .03), bev=0) for x, y in ((1, 1), (-1, -1))]; [s.box('koyu', (.001, .15, .01), (x * .05, y * .125, .04), bev=0) for x, y in ((1, -1), (-1, 1))]; s.box('kup_yesil', (.085, .085, .003), (0, 0, .16), bev=0); s.export('jugnu')
@tip
def lmrst():                                                        # NASA JPL LMRST-Sat: 2U, X bandı yaması, dört sarı şerit anten
    s = S(.12); sz = (U1, U1, .227); govde(s, sz, 'kup_kahve'); [kap(s, sz, f, 1, 4, pcb='kup_kahve', m='kup_hm') for f in ('+x', '-x', '+y')]; kap(s, sz, '-y', 1, 3, (-1, 1, -.4, 1), pcb='kup_kahve', m='kup_hm')
    with yuz(s, sz, '-y', 0, -.68): s.box('koyu', (.045, .04, .006), bev=0)
    with yuz(s, sz, '-z'): yama(s, .06, m='anten'); s.box('koyu', (.02, .05, .006), (.035, 0, .003), bev=0)
    s.box('kup_kahve', (.08, .08, .003), (0, 0, .112), bev=0); [s.box('kup_serit', (.17, .001, .009), (x * .13, 0, -.1), bev=0) for x in (-1, 1)]; [s.box('kup_serit', (.001, .17, .009), (0, y * .13, -.1), bev=0) for y in (-1, 1)]; s.export('lmrst')
@tip
def cinema1():                                                      # 1 m'lik manyetometre direği, uzun kenarda iki dönüş bobini
    s = S(.14); s.M = Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Rotation(math.radians(0), 4, 'Z'); sz = (U1, U1, U3); govde(s, sz, 'kup_alu'); [kap(s, sz, f, 1, 5, (-1, 1, -.5, 1)) for f in ('+x', '-x')]; kap(s, sz, '-y', 1, 7); kap(s, sz, '+y', 1, 2, (-1, 1, -.3, .3))
    with yuz(s, sz, '+y'): [yama(s, .07, 0, y, m='yama', b='kup_yesil') for y in (-.115, .115)]
    [s.box('bakir', (.004, .108, .006), (x * .053, 0, z), bev=0) for x in (-1, 1) for z in (-.168, .168)]; [s.box('bakir', (.004, .006, .34), (x * .053, y * .051, 0), bev=0) for x in (-1, 1) for y in (-1, 1)]
    s.cyl('koyu', .014, .02, (0, .058, .02), (90, 0, 0), seg=14); s.rod('bakir', (0, .06, .02), (0, .95, .38), .005, 6); s.box('gri', (.035, .035, .035), (0, .965, .386)); s.export('cinema1')
@tip
def strand1():                                                      # SSTL/Surrey STRaND-1: iki yan panel, sırtta küçük üçüncü panel ve telefon kapağı
    s = S(.12); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); sz = (U1, U1, U3); govde(s, sz, 'gri'); [kap(s, sz, f, 1, 7) for f in ('+x', '-x', '-y')]
    with yuz(s, sz, '+y'): s.box('kup_yesil', (.08, .2, .003), (0, .01, 0), bev=0); izgara(s, .06, .05, 1, 2, y=.07, z=.002); izgara(s, .05, .06, 1, 2, x=.01, y=-.06, z=.002); s.cyl('koyu', .012, .006, (0, .01, .002), seg=18); yama(s, .03, 0, .14); s.cyl('koyu', .004, .012, (.03, .15, .004), seg=8)
    pan(s, (.052, .05, 0), (1, 0, 0), (0, 1, 0), .1, .3, nu=1, nv=6); pan(s, (-.052, .05, 0), (-1, 0, 0), (0, 1, 0), .1, .3, nu=1, nv=6); [s.box('koyu', (.012, .012, .016), (x * .045, y * .045, -.178), bev=0) for x in (-1, 1) for y in (-1, 1)]; s.box('kup_alu', (.04, .025, .02), (.03, .02, -.18), bev=.002); [s.box('beyaz', (.012, .11, .002), (x * .03, y * .09, -.18), bev=0) for x, y in ((1, 1), (-1, -1))]; s.export('strand1')
@tip
def optos():                                                        # INTA OPTOS: dört yüzde hücre, üstte halka kapak içinde yük penceresi
    s = S(.12); sz = (U1, U1, .345); govde(s, sz, 'gri'); [kap(s, sz, f, 1, 8, (-1, 1, -.55, .8), pcb='kup_kahve') for f in ('+x', '-x', '+y', '-y')]
    with yuz(s, sz, '+z'): [s.box('kup_alu', a, b, bev=0) for a, b in (((.096, .016, .006), (0, .04, .003)), ((.096, .016, .006), (0, -.04, .003)), ((.016, .064, .006), (.04, 0, .003)), ((.016, .064, .006), (-.04, 0, .003)))]; s.box('kup_siyah', (.064, .064, .002), bev=0); s.cyl('cam', .013, .008, (.012, -.012, .003), seg=16); s.box('altin', (.018, .014, .004), (-.012, .014, .001), bev=0)
    for f in ('+x', '-y'):
        with yuz(s, sz, f, -.3, -.78): s.box('altin', (.028, .028, .004), bev=0); s.box('koyu', (.014, .014, .006), bev=0)
    [cubuk(s, p, q, .0016) for p, q in (((-.05, -.05, .15), (-.13, -.13, 0)), ((.05, .05, .15), (.13, .13, 0)), ((.05, -.05, .16), (.2, -.12, .16)), ((-.05, .05, .16), (-.2, .12, .16)))]; s.export('optos')
@tip
def ooreos():                                                       # NASA Ames O/OREOS: altın kaplı gövde, bir uçta yama anten kulesi, öbür uçta açılan sürükleme kutusu
    s = S(.12); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); sz = (U1, U1, U3); govde(s, sz, 'altin', 'altin'); kap(s, sz, '+y', 1, 8, pcb='altin'); [kap(s, sz, f, 1, 4, (-1, 1, -.85, .1), pcb='altin') for f in ('+x', '-x')]; kap(s, sz, '-y', 1, 8, pcb='altin')
    for f in ('+x', '-x'):
        with yuz(s, sz, f, 0, .72): s.box('beyaz', (.09, .09, .002), bev=0); s.cyl('koyu', .038, .003, (0, 0, .001), seg=28); [s.cyl('gri', .005, .003, (.027 * math.cos(a), .027 * math.sin(a), .0025), seg=8) for a in np.arange(0, 6.2, .628)]
    s.cyl('altin', .04, .03, (0, 0, -.185), seg=28); s.box('altin', (.062, .062, .025), (0, 0, -.208)); s.box('beyaz', (.056, .056, .004), (0, 0, -.222), bev=0); s.box('bakir', (.038, .038, .003), (0, 0, -.225), bev=0)
    [s.box('kup_alu', a, b, bev=0) for a, b in (((.1, .004, .06), (0, .046, .2)), ((.1, .004, .06), (0, -.046, .2)), ((.1, .096, .004), (0, 0, .23)))]; cubuk(s, (0, .05, -.16), (0, .13, -.29), .002, 'beyaz'); s.export('ooreos')
@tip
def ukube1():                                                       # Clyde Space UKube-1: arka uçta taç yaprağı gibi açılan paneller, önde dört anten
    s = S(.12); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); sz = (U1, U1, U3); govde(s, sz); [kap(s, sz, f, 1, 7) for f in ('+x', '-x', '-y')]; s.box('kup_alu', (.09, .003, .32), (0, .05, 0), bev=0); kap(s, sz, '-z', 1, 2)
    pan(s, (0, .054, .16), (0, .75, .66), (0, .66, -.75), .19, .095, nu=4, nv=1); [pan(s, (x * .052, -.05, .06), (x * .75, -.66, 0), (x * -.66, -.75, 0), .1, .2, nu=1, nv=4) for x in (-1, 1)]
    dortlu(s, -.13, .24, .05, 0, m='beyaz'); [s.box('kup_alu', (.016, .012, .012), (x * .055, 0, -.02), bev=0) for x in (-1, 1)]; s.export('ukube1')
@tip
def canx2():                                                        # UTIAS/SFL CanX-2: küçük hücre alanları, GPS kubbesi, manyetometre kolu
    s = S(.12); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); sz = (U1, U1, U3); govde(s, sz, 'kup_alu', 'altin'); [kap(s, sz, f, 2, 1, r) for f in ('+x', '-x') for r in ((-1, 1, -.35, .15), (-1, 1, .35, .85))]; [kap(s, sz, '+y', 2, 1, r) for r in ((-1, 1, -.1, .3), (-1, 1, .35, .75))]; kap(s, sz, '-y', 2, 4, (-1, 1, -.9, .5)); kap(s, sz, '-z', 1, 2)
    with yuz(s, sz, '+y', 0, -.45): s.lathe('beyaz', [(.032, 0), (.032, .008), (.026, .014), (0, .017)], seg=24)
    with yuz(s, sz, '-x', .3, -.75): s.cyl('koyu', .012, .006, seg=16)
    [cubuk(s, p, q, .0014) for p, q in (((.04, .05, .15), (.05, .24, .19)), ((.05, .03, .16), (.24, .06, .22)), ((.05, -.04, .15), (.23, -.12, .2)), ((-.03, -.05, .15), (-.05, -.23, .19)))]; s.rod('kup_alu', (-.04, .05, .13), (-.09, .19, .13), .003, 6); s.box('gri', (.025, .04, .025), (-.095, .2, .13)); s.export('canx2')
def _1u(s, C=.1135, ray='kup_alu', r=.0085, m='kup_siyah'): sz = (U1, U1, C); govde(s, sz, m, ray, r); return sz
@tip
def mcubed2():                                                      # Michigan M-Cubed-2: her yüzde iki büyük hücre, ortada bakır şerit
    s = S(.1); sz = _1u(s)
    for f in ('+x', '-x', '+y', '-y'): [kap(s, sz, f, 1, 1, r, pcb='kup_kahve') for r in ((-1, 1, -1, -.1), (-1, 1, .1, 1))]
    for f in ('+x', '-x', '+y', '-y'):
        with yuz(s, sz, f): s.box('yama', (.08, .012, .0022), bev=0); s.cyl('koyu', .005, .004, (.024, 0, .001), seg=12)
    kap(s, sz, '+z', 2, 1, pcb='kup_kahve'); 
    with yuz(s, sz, '-z'): s.box('kup_kahve', (.09, .09, .002), bev=0); mercek(s, .016, .012); yama(s, .022, .032, .03)
    [cubuk(s, (x * .05, y * .05, .052), (x * .2, y * .2, .052), .0013, 'kup_serit') for x, y in ((.96, .3), (-.96, -.3), (.3, -.96), (-.3, .96))]; s.export('mcubed2')
@tip
def nanosatc_br1():                                                 # ISIS 1U: siyah iskelet, turuncu kartlarda ikişer hücre, üst köşelerden dört şerit anten
    s = S(.1); sz = _1u(s, ray='kup_siyah'); [kap(s, sz, f, 1, 2, pcb='kup_turuncu') for f in ('+x', '-x', '+y', '-y', '+z')]; [s.box('kup_siyah', (.1, .1, .006), (0, 0, z), bev=0) for z in (-.054, .05)]; s.box('kup_turuncu', (.085, .085, .002), (0, 0, -.057), bev=0)
    [s.box('koyu', (.012, .012, .008), (x * .046, y * .046, .049), bev=0) for x in (-1, 1) for y in (-1, 1)]; [cubuk(s, (x * .05, y * .05, .049), (x * a, y * b, .049), .0013, 'kup_serit') for x, y, a, b in ((1, 1, .2, .07), (-1, -1, .2, .07), (1, -1, .07, .2), (-1, 1, .07, .2))]; s.export('nanosatc_br1')
@tip
def beesat1():                                                      # TU Berlin BeeSat: yeşil kart, geniş hücreler, alttan yana inen iki şerit anten
    s = S(.1); sz = _1u(s, r=.01); [kap(s, sz, f, 1, 2, pcb='kup_yesil') for f in ('+x', '-x', '+y', '+z')]
    with yuz(s, sz, '-y'): s.box('kup_yesil', (.078, .1, .0024), bev=0); [hucre(s, .018, .026, x, y, .0012) for x in (-.026, .026) for y in (-.034, -.003)]; hucre(s, .024, .04, 0, -.02, .0012); s.cyl('cam', .007, .008, (0, .034, .002), seg=14); [s.cyl('altin', .003, .003, (x, .037, .002), seg=8) for x in (-.03, -.022)]; s.box('koyu', (.02, .012, .004), (.026, .034, .001), bev=0)
    with yuz(s, sz, '-z'): s.box('kup_yesil', (.085, .085, .002), bev=0)
    [s.box('metal', (.007, .0008, .17), (x * .1, 0, -.12), (0, -x * 40, 0), bev=0) for x in (-1, 1)]; s.export('beesat1')
@tip
def swisscube():                                                    # EPFL SwissCube: ortada bakır kart şeridi ve gece ışıması teleskobu; 61 ve 18 cm antenler
    s = S(.1); sz = _1u(s)
    for f in ('+x', '-x', '+y', '-y'):
        [kap(s, sz, f, 1, 1, r, pcb='kup_kahve') for r in ((-1, 1, -1, -.18), (-1, 1, .18, 1))]
        with yuz(s, sz, f): s.box('yama', (.08, .016, .0024), bev=0); s.box('kup_alu', (.018, .01, .004), (-.022, 0, .001), bev=0)
    with yuz(s, sz, '-y'): s.tube('kup_siyah', .0095, .008, (.006, 0, .004), seg=20, th=.2); s.cyl('cam', .007, .003, (.006, 0, .002), seg=16)
    kap(s, sz, '+z', 1, 2, pcb='kup_kahve'); [cubuk(s, p, q, .0012, 'bakir') for p, q in (((-.05, .05, .03), (-.4, .36, .42)), ((-.05, -.05, -.03), (-.07, -.07, -.21)))]; s.export('swisscube')
@tip
def uwe34():                                                        # Würzburg UWE-3 / UWE-4: çift hücreli kartlar, yuvarlatılmış raylar
    s = S(.1); sz = _1u(s, r=.011, C=.1); [kap(s, sz, f, 2, 1, pcb='kup_siyah') for f in ('+x', '-x', '+y', '-y')]; kap(s, sz, '+z', 2, 1, pcb='kup_siyah'); kap(s, sz, '-z', 2, 1, pcb='kup_siyah')
    for x in (-1, 1):
        for y in (-1, 1): [(s.cyl('kup_alu', .007, .008, (x * .0445, y * .0445, z * .053), seg=14), s.cyl('koyu', .0025, .009, (x * .0445, y * .0445, z * .0535), seg=8)) for z in (-1, 1)]
    [cubuk(s, (x * .05, 0, -.045), (x * .21, 0, -.045), .0012) for x in (-1, 1)]; [cubuk(s, (0, y * .05, -.045), (0, y * .21, -.045), .0012) for y in (-1, 1)]; s.export('uwe34')
@tip
def dtusat2():                                                      # DTU: nadire bakan 1,4 m çekim gradyanı direği, ucunda 40 g kütle
    s = S(.1); sz = _1u(s, r=.011); [kap(s, sz, f, 1, 2) for f in ('+x', '-x', '+y', '-y')]; kap(s, sz, '+z', 1, 2)
    with yuz(s, sz, '-z'): s.box('kup_alu', (.092, .092, .004), bev=0); s.tube('kup_alu', .026, .01, (-.012, 0, .006), seg=28, th=.25); s.tube('gri', .008, .004, (.032, -.02, .003), seg=16); s.cyl('cam', .0065, .003, (.032, -.02, .002), seg=14); s.cyl('bakir', .006, 1.38, (-.012, 0, .69), seg=10); s.cyl('gri', .012, .02, (-.012, 0, 1.39), seg=14); [cubuk(s, (-.012, y * .02, .01), (-.012, y * .19, .06), .001, 'bakir') for y in (-1, 1)]
    with yuz(s, sz, '-y'): s.box('kup_alu', (.02, .012, .003), bev=0); s.cyl('cam', .004, .004, seg=10)
    s.export('dtusat2')
@tip
def cute1():                                                        # Tokyo Tech CUTE-I: bir yüzünden yukarı açılan tek panel, çubuk antenler
    s = S(.1); sz = _1u(s, r=.01); [kap(s, sz, f, 3, 4, pcb='kup_turuncu', m='kup_hm') for f in ('+x', '-x', '+y')]; kap(s, sz, '-y', 3, 3, (-1, 1, -1, .5), pcb='kup_turuncu', m='kup_hm'); kap(s, sz, '+z', 4, 3, pcb='kup_turuncu', m='kup_hm')
    pan(s, (0, -.052, .046), (0, -.42, .9), (0, -.9, -.42), .098, .085, nu=4, nv=3, pcb='kup_alu', m='kup_hm', iki=True); [cubuk(s, (x * .05, .04, -.05), (x * .16, .04, -.13), .0014) for x in (-1, 1)]; cubuk(s, (0, .05, -.05), (0, .12, -.17), .0014); s.export('cute1')
@tip
def cute17():                                                       # Cute-1.7 + APD II: 22 × 18 × 11,5 cm kutu, bütün yüzler hücreli
    s = S(.12); s.box('altin', (.214, .109, .174), bev=0); [s.box('altin', (.22, .008, .008), (0, y * .053, z * .086), bev=0) for y in (-1, 1) for z in (-1, 1)]; [s.box('altin', (.008, .008, .18), (x * .106, y * .053, 0), bev=0) for x in (-1, 1) for y in (-1, 1)]; [s.box('altin', (.008, .115, .008), (x * .106, 0, z * .086), bev=0) for x in (-1, 1) for z in (-1, 1)]; sz = (.216, .111, .176)
    for f, a, b in (('-y', 3, 3), ('+y', 3, 3), ('+z', 3, 2)): kap(s, sz, f, a, b, pcb='gri', m='kup_hm')
    for f in ('+x', '-x'):
        with yuz(s, sz, f): [hucre(s, .036, .055, x, .045, .001, 'kup_hm') for x in (-.022, .022)]; hucre(s, .055, .036, -.01, -.055, .001, 'kup_hm'); s.box('kup_kahve', (.09, .036, .002), (0, -.008, 0), bev=0); [s.box('koyu', (.012, .014, .004), (x, -.008, .001), bev=0) for x in (-.02, .005, .03)]
    [s.box('koyu', (.012, .012, .03), (x * .1, y * .047, -.105), bev=0) for x in (-1, 1) for y in (-1, 1)]; [cubuk(s, (x * .1, y * .05, -.08), (x * .2, y * .15, -.13), .0014) for x, y in ((1, 1), (-1, -1), (1, -1))]; s.export('cute17')
@tip
def xi_cubesat():                                                   # Tokyo Üniversitesi XI-IV / XI-V: turuncu Kapton kartlar, bir yüzde kamera ve sarılı antenin yuvası
    s = S(.1); sz = _1u(s, r=.01); [kap(s, sz, f, 1, 2, pcb='kup_turuncu') for f in ('+x', '-x', '+y')]; kap(s, sz, '+z', 2, 4, pcb='gri', m='kup_h')
    with yuz(s, sz, '-y'): s.box('kup_alu', (.08, .1, .0024), bev=0); izgara(s, .06, .045, 3, 2, y=-.005, z=.0013); s.tube('kup_siyah', .008, .008, (0, .036, .003), seg=16); s.cyl('cam', .006, .004, (0, .036, .002), seg=14); [s.box('beyaz', (.012, .012, .01), (x, .038, .004), bev=0) for x in (-.03, .03)]; s.box('koyu', (.02, .01, .004), (.016, -.04, .001), bev=0)
    [s.box('bakir', (.004, .001, .17), (x * .095, -.052, .1), (0, x * 32, 0), bev=0) for x in (-1, 1)]; s.export('xi_cubesat')
@tip
def seeds2():                                                       # Nihon Üniversitesi SEEDS-2: siyah iskelet, koyu paneller, siyah çelik şerit anten
    s = S(.1); sz = _1u(s, ray='koyu', r=.012); [kap(s, sz, f, 2, 2, m='kup_h', pcb='koyu') for f in ('+x', '-x', '+y', '-y')]; s.box('koyu', (.09, .09, .004), (0, 0, .054), bev=0); kap(s, sz, '+z', 2, 2, pcb='koyu'); [s.box('koyu', (.02, .014, .014), (0, y * .05, .035), bev=0) for y in (-1, 1)]
    [s.box('karbon', (.007, .001, .17), (0, y * .12, .1), (-y * 50, 0, 0), bev=0) for y in (-1, 1)]; s.export('seeds2')
@tip
def amsat_fox1():                                                   # AMSAT Fox-1 ailesi (AO-85, AO-91, AO-95): 1U, uçlarda kırbaç antenler
    s = S(.1); sz = _1u(s); [kap(s, sz, f, 1, 2, pcb='kup_yesil') for f in ('+x', '-x', '+y', '-y', '+z', '-z')]; cubuk(s, (0, .05, .05), (0, .1, .22), .0012); cubuk(s, (0, -.05, -.05), (0, -.24, -.5), .0012); s.cyl('koyu', .007, .005, (.03, .03, -.058), seg=12); s.export('amsat_fox1')
@tip
def funcube1():                                                     # FUNcube-1 (AO-73) ve JY1SAT (JO-97): ISIS 1U, tepede dört şerit
    s = S(.1); sz = _1u(s, ray='kup_alu'); [kap(s, sz, f, 1, 2, pcb='kup_siyah') for f in ('+x', '-x', '+y', '-y', '-z')]; s.box('kup_siyah', (.098, .098, .007), (0, 0, .055), bev=0); s.box('kup_yesil', (.05, .05, .002), (0, 0, .0595), bev=0)
    [s.box('metal', a, b, bev=0) for a, b in (((.5, .006, .0008), (.29, .03, .055)), ((.5, .006, .0008), (-.29, -.03, .055)), ((.006, .17, .0008), (.03, -.13, .055)), ((.006, .17, .0008), (-.03, .13, .055)))]; s.export('funcube1')
@tip
def aerocube_ocsd():                                                # AeroCube-7 (OCSD): 1,5U, iki yan kanat; nadir yüzde lazer, köşe yansıtıcı ve kameralar
    s = S(.1); sz = (U1, U1, .15); govde(s, sz, 'koyu', 'koyu'); kap(s, sz, '+y', 1, 3); kap(s, sz, '-y', 1, 2, (-1, 1, -1, .2)); [kap(s, sz, f, 1, 3) for f in ('+x', '-x')]; cift(s, .053, -.05, 0, .1, .145, (0, -1, 0), 25, nu=1, nv=3)
    with yuz(s, sz, '-y', 0, .6): s.box('kup_alu', (.075, .04, .003), bev=0); s.box('koyu', (.022, .016, .004), (.02, 0, .001), bev=0); s.cyl('cam', .007, .006, (-.02, .006, .002), seg=14); s.cyl('koyu', .004, .005, (-.02, -.01, .001), seg=8)
    with yuz(s, sz, '-z'): s.box('beyaz', (.09, .09, .003), bev=0); s.box('yama', (.03, .03, .005), (-.024, .024, .002), bev=0); s.box('yama', (.03, .022, .005), (-.024, -.012, .002), bev=0); s.tube('koyu', .012, .012, (.022, .022, .006), seg=20); s.cyl('cam', .01, .003, (.022, .022, .003), seg=16); s.tube('koyu', .01, .008, (.022, -.012, .004), seg=18); [s.cyl('ayna', .004, .004, (x, -.036, .002), seg=10) for x in (-.02, 0, .02)]
    with yuz(s, sz, '+z'): [s.tracker((x, .02, 0), .008) for x in (-.02, .02)]; yama(s, .03, 0, -.02)
    s.export('aerocube_ocsd')
@tip
def aerocube6():                                                    # AeroCube-6: 0,5U ikizler
    s = S(.08); sz = (U1, U1, .05); govde(s, sz, 'koyu', 'kup_alu', .007); kap(s, sz, '+z', 1, 2); [kap(s, sz, f, 1, 1) for f in ('+x', '-x', '+y')]
    with yuz(s, sz, '-y'): s.box('altin', (.075, .038, .003), bev=0); s.cyl('cam', .006, .005, (-.02, 0, .002), seg=14); s.cyl('koyu', .004, .005, (.02, .005, .002), seg=10); s.box('kup_yesil', (.012, .01, .004), (.022, -.01, .001), bev=0)
    with yuz(s, sz, '-z'): s.box('altin', (.09, .09, .002), bev=0); s.box('yama', (.035, .035, .004), (.018, .018, .002), bev=0); s.box('koyu', (.02, .03, .003), (-.02, -.015, .001), bev=0)
    s.export('aerocube6')
@tip
def sparcs():                                                       # SPARCS: 9 cm morötesi teleskop; iki arka köşede üç bölmeli büyük kanatlar
    s = S(.12); sz = (U2, U1, U3); govde(s, sz, 'kup_alu'); s.box('gumus', (.1, .101, .15), (-.055, 0, .08), bev=0); s.box('beyaz', (.21, .003, .3), (0, .05, 0), bev=0); s.box('kup_siyah', (.1, .003, .2), (.055, -.0505, -.05), bev=0)
    with yuz(s, sz, '-z'): s.tube('kup_siyah', .047, .018, (.056, 0, .006), seg=36, th=.06); s.cyl('ayna', .044, .003, (.056, 0, -.001), seg=32); s.cyl('koyu', .014, .01, (.056, 0, .004), seg=18); s.box('koyu', (.075, .075, .006), (-.055, 0, .002), bev=0); s.cyl('cam', .02, .008, (-.055, 0, .004), seg=18)
    cift(s, .116, 0, .165, .53, .3, (0, 0, 1), nu=7, nv=3, pcb='gri'); s.export('sparcs')
@tip
def hyperfield1():                                                  # Kuva Space: 6U XL, siyah gövde, altın çerçeveli hücreler
    s = S(.12); sz = (.226, .1, .336); govde(s, sz, 'kup_siyah', 'koyu'); kap(s, sz, '-y', 1, 5, (0, 1, -.9, .55), pcb='yama'); s.box('kup_siyah', (.1, .003, .3), (-.055, -.0505, 0), bev=0); s.box('beyaz', (.2, .001, .004), (0, -.0525, .115), bev=0)
    with yuz(s, sz, '-y', .5, .85): s.tube('koyu', .014, .008, (0, 0, .003), seg=18); s.cyl('cam', .012, .003, (0, 0, .002), seg=16)
    with yuz(s, sz, '-z'): mercek(s, .04, .015, x=.05); yama(s, .06, -.055)
    [cift(s, .117, -.05, 0, .1, .33, (0, -1, 0), nu=1, nv=6, pcb='yama')]; s.export('hyperfield1')
@tip
def gomx5():                                                        # GomSpace GOMX-5: eğik duran iki büyük kanat, yan yüzde X bandı yansıtmalı dizi
    s = S(.13); sz = (U2, U2, U3); govde(s, sz, 'beyaz'); s.box('beyaz', (.226, .226, .02), (0, 0, .162), bev=0); s.box('kup_alu', (.003, .19, .29), (.113, 0, -.02), bev=0)
    with yuz(s, sz, '-y'): s.box('kup_siyah', (.07, .3, .003), (.07, -.01, 0), bev=0); [(s.box('gri', (.1, .13, .004), (-.045, y, .001), bev=0), s.box('beyaz', (.092, .122, .003), (-.045, y, .004), bev=0), s.cyl('gri', .012, .002, (-.045, y, .006), seg=14)) for y in (.05, -.09)]
    kap(s, sz, '+y', 2, 7); [s.cyl('koyu', .01, .008, (x, -.07, .175), seg=12) for x in (-.08, .08)]; s.cyl('bakir', .012, .05, (.05, -.05, -.195), seg=12)
    for d in (1, -1): s.cyl('metal', .014, .03, (d * .125, 0, .13), (0, 90, 0), seg=14); pan(s, (d * .14, 0, .13), (d, 0, 0), (0, -.7, .7), .38, .3, seg=4, nu=1, nv=9, pcb='kup_kahve', ara=.005)
    s.export('gomx5')
@tip
def balkan():                                                       # EnduroSat 16U: büyük teleskop ağzı, sırtta gövdeden geniş hücre düzlemi
    s = S(.14); s.M = Matrix.Rotation(math.pi, 4, 'Z'); sz = (U2, U2, .454); govde(s, sz, 'kup_alu'); kap(s, sz, '+y', 2, 8, pcb='beyaz'); [kap(s, sz, f, 4, 5, (-1, 1, -1, .55), pcb='beyaz') for f in ('+x', '-x')]; kap(s, sz, '-y', 4, 5, (-1, 1, -1, .55), pcb='beyaz')
    with yuz(s, sz, '-z'): s.box('kup_alu', (.22, .22, .006), bev=0); s.tube('gri', .1, .02, (0, 0, .01), seg=44, th=.06); s.cyl('cam', .093, .003, (0, 0, .004), seg=40); s.tube('koyu', .05, .012, (0, 0, .01), seg=28, th=.3); s.cyl('gri', .018, .016, (0, 0, .012), seg=18); [s.rod('koyu', (.034 * math.cos(a), .034 * math.sin(a), .008), (.095 * math.cos(a), .095 * math.sin(a), .008), .002, 4) for a in (.5, 2.6, 4.7)]
    cift(s, .117, .113, 0, .2, .44, (0, 1, 0), nu=2, nv=8, pcb='beyaz'); [cubuk(s, (x * .11, -.1, .2), (x * .25, -.22, .26), .0016) for x in (-1, 1)]; s.export('balkan')
@tip
def gesat():                                                        # Kongsberg NanoAvionics MP42/16U: yanlarda ikişer kanat, tepede silindir düzenekler
    s = S(.14); sz = (U2, U2, .4); govde(s, sz, 'beyaz', 'koyu', .012); kap(s, sz, '-y', 2, 9, pcb='kup_siyah'); [s.box('bakir', (.003, .18, .37), (x * .113, 0, 0), bev=0) for x in (-1, 1)]; s.box('bakir', (.19, .003, .37), (0, .113, 0), bev=0)
    cift(s, .118, -.1, 0, .38, .36, (0, -1, 0), 12, seg=2, nu=2, nv=8, pcb='beyaz', ara=.012); [s.cyl('koyu', r, h, (x, y, .2 + h / 2), seg=26) for r, h, x, y in ((.05, .045, -.055, -.05), (.05, .045, .055, .05), (.025, .06, .07, -.06))]; s.cyl('bakir', .02, .015, (-.06, .06, .207), seg=16)
    [cubuk(s, (x * .1, y * .1, .2), (x * .2, y * .2, .33), .0016, 'kup_serit') for x in (-1, 1) for y in (-1, 1)]
    with yuz(s, sz, '-z'): mercek(s, .06, .03); s.tube('koyu', .02, .03, (.08, .08, .015), seg=16)
    s.export('gesat')
@tip
def satlantis16u():                                                 # SATLANTIS HORACIO / GEISAT Precursor: çift açıklıklı iSIM kamera
    s = S(.14); s.M = Matrix.Rotation(math.radians(0), 4, 'X'); sz = (U2, U2, .43); govde(s, sz, 'kup_alu', 'yama'); [kap(s, sz, f, 2, 8, pcb='beyaz') for f in ('-y', '+x', '-x')]; s.box('ayna', (.2, .003, .4), (0, .113, 0), bev=0)
    with yuz(s, sz, '-z'):
        s.box('kup_alu', (.222, .222, .006), bev=0)
        for y in (-.055, .055): s.tube('beyaz', .053, .008, (-.05, y, .006), seg=40, th=.1); s.tube('koyu', .048, .05, (-.05, y, -.02), seg=36, th=.06); s.cyl('cam', .046, .003, (-.05, y, .004), seg=32); s.cyl('koyu', .014, .01, (-.05, y, .008), seg=18)
        s.cyl('gri', .034, .004, (.062, .03, .005), seg=28); s.cyl('beyaz', .029, .003, (.062, .03, .0075), seg=26); s.cyl('metal', .005, .006, (.062, .03, .009), seg=10); s.box('koyu', (.04, .02, .012), (.07, -.085, .008)); [s.cyl('metal', .003, .003, (x, y, .004), seg=6) for x in np.linspace(.0, .1, 4) for y in (-.1, -.05, .1)]; [s.cyl('metal', .003, .003, (-.104, y, .004), seg=6) for y in np.linspace(-.1, .1, 6)]
    s.cyl('koyu', .03, .03, (0, 0, .225), seg=22); s.tracker((.07, .07, .213), .014, (20, 0, 0)); s.export('satlantis16u')
@tip
def el_camino_real():                                               # Momentus: dıştan görünen alüminyum çerçeve, siyah hücre yüzleri, uçta su plazma iticisi
    s = S(.14); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); sz = (U2, U2, U4); s.box('koyu', (.205, .205, .42), bev=0); [s.box('kup_alu', (.02, .02, .45), (x * .103, y * .103, 0), bev=.002) for x in (-1, 1) for y in (-1, 1)]; [s.box('kup_alu', (.226, .02, .02), (0, y * .103, z * .215), bev=.002) for y in (-1, 1) for z in (-1, 1)]; [s.box('kup_alu', (.02, .226, .02), (x * .103, 0, z * .215), bev=.002) for x in (-1, 1) for z in (-1, 1)]
    q = (.208, .208, .42); [kap(s, q, f, 4, 9, (-.9, .9, -.95, .95), pcb='koyu', kenar=.002) for f in ('+x', '-x', '+y', '-y')]; s.box('gri', (.18, .18, .006), (0, 0, -.212), bev=0); s.box('kup_siyah', (.07, .07, .014), (.02, 0, -.216), bev=0); s.thruster((0, 0, .205), .028); s.export('el_camino_real')
@tip
def mauve():                                                        # Blue Skies Space Mauve (C3S 16U): 13 cm morötesi teleskop, üç yüzeyli turuncu hücre düzlemi
    s = S(.14); sz = (.2263, .2263, .454); govde(s, sz, 'kup_alu'); kap(s, sz, '-y', 4, 5, pcb='kup_turuncu'); [s.box('gri', (.003, .2, .43), (x * .113, 0, 0), bev=0) for x in (-1, 1)]; kap(s, sz, '+y', 2, 8, pcb='kup_turuncu')
    with yuz(s, sz, '-z'): s.tube('kup_alu', .076, .012, (-.02, -.03, .005), seg=44, th=.08); s.cyl('cam', .069, .003, (-.02, -.03, .002), seg=40); s.tube('koyu', .024, .02, (-.02, -.03, .01), seg=20, th=.3); [(s.tube('koyu', .021, .035, (x, .085, .016), seg=22), s.cyl('cam', .018, .003, (x, .085, .008), seg=18)) for x in (-.08, .06)]
    cift(s, .117, -.11, 0, .2, .44, (0, -1, 0), 8, nu=4, nv=5, pcb='kup_turuncu'); s.export('mauve')
@tip
def gyeonggisat():                                                  # Nara Space 16U: tepeden dışa açılan dört eğik kanat
    s = S(.14); sz = (U2, U2, U4); govde(s, sz, 'kup_siyah', 'koyu'); [kap(s, sz, f, 4, 4, (-1, 1, -.75, .75), pcb='beyaz') for f in ('+x', '-x')]
    for f in ('-y', '+y'):
        with yuz(s, sz, f): s.box('beyaz', (.19, .16, .003), (0, .13, 0), bev=0); s.box('kup_siyah', (.19, .2, .003), (0, -.08, 0), bev=0); s.cyl('koyu', .02, .006, (.05, -.05, .002), seg=18); [s.box('beyaz', (.07, .07, .005), (x, -.13, .002), bev=0) for x in (-.05, .05)]
    e = math.radians(28)
    for x, y in ((1, 0), (-1, 0), (0, 1), (0, -1)): pan(s, (x * .117, y * .117, .222), (x * math.cos(e), y * math.cos(e), math.sin(e)), (-x * math.sin(e), -y * math.sin(e), math.cos(e)), .42, .2, seg=2, nu=4, nv=2, pcb='beyaz', ara=.01)
    with yuz(s, sz, '-z'): mercek(s, .05, .03, x=-.04); s.box('beyaz', (.06, .1, .006), (.07, 0, .003), bev=0)
    with yuz(s, sz, '+z'): s.box('beyaz', (.16, .16, .006), bev=0); s.box('koyu', (.06, .06, .01), (0, 0, .004), bev=0)
    s.export('gyeonggisat')
@tip
def qb50p():                                                        # ISIS QB50P1 / P2: siyah 2U; uçta bilim yükü kapağı, yanlarda anten yuvaları
    s = S(.12); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); sz = (U1, U1, .213); govde(s, sz, 'koyu', 'kup_siyah'); [kap(s, sz, f, 1, 2, (-1, 1, -1, .05), pcb='koyu') for f in ('+x', '-x', '+y', '-y')]
    for f in ('+x', '-y'):
        with yuz(s, sz, f, 0, .55): s.box('beyaz', (.018, .018, .008), (-.028, 0, .004), bev=0); s.box('altin', (.007, .06, .004), (.022, -.005, .002), bev=0); s.box('altin', (.02, .012, .004), (.022, .032, .002), bev=0)
    s.box('kup_alu', (.095, .095, .004), (0, 0, .106), bev=0); s.cyl('koyu', .042, .028, (0, 0, .122), seg=28); dortlu(s, .04, .17, .05, 0, r=.0012); s.export('qb50p')

# ==== gövde adı GCAT'ta boş olanlar ====
@tip
def larets():                                                       # Larets: 60 lazer yansıtıcılı 21 cm'lik pirinç küre
    s = S(.15); s.sphere('yama', .1045, seg=32)
    for i in range(60):
        z = 1 - (2 * i + 1) / 60; a = i * 2.39996; r = math.sqrt(1 - z * z); n = Vector((r * math.cos(a), r * math.sin(a), z)); e = n.to_track_quat('Z', 'Y').to_euler(); s.cyl('ayna', .0105, .003, n * .1045, [math.degrees(q) for q in e], seg=12)
    s.export('larets')
@tip
def zdps1a():                                                       # Zhejiang Üniversitesi ZDPS-1A: 15 cm küp, bütün yüzler hücreli
    s = S(.12); sz = (.15, .15, .15); govde(s, sz, 'gumus', 'kup_alu', .01); [kap(s, sz, f, 3, 2, pcb='arka') for f in ('+x', '-x', '+y', '-y', '+z')]
    with yuz(s, sz, '-z'): s.box('kup_alu', (.13, .13, .003), bev=0); mercek(s, .014, .012, x=.03); yama(s, .04, -.03, .03); [s.cyl('metal', .004, .012, (x, y, .006), seg=8) for x in (-.05, .05) for y in (-.05, .05)]
    [cubuk(s, (x * .07, y * .07, -.075), (x * .14, y * .14, -.12), .0016) for x in (-1, 1) for y in (-1, 1)]; s.export('zdps1a')
@tip
def formosat5():                                                    # NSPO: sekizgen gövde, üstte yana bakan görüntüleyici, bir yüzde iki düz kanat
    s = S(.9); s.M = Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Translation((0, 0, -.1)); s.cyl('gumus', .62, 1.55, (0, 0, -.55), (0, 0, 22.5), seg=8); [s.box('beyaz', (.36, .02, 1.2), (.585 * math.cos(a), .585 * math.sin(a), -.55), (0, 0, math.degrees(a) + 90), bev=0) for a in (0, math.pi)]; s.cyl('gri', .5, .16, (0, 0, -1.4), seg=28); s.cyl('siyahmli', .6, .1, (0, 0, .26), seg=8)
    s.box('altin', (.86, .95, .85), (0, .05, .75)); s.cyl('altin', .42, .3, (0, -.5, .78), (90, 0, 0), seg=32); s.tube('koyu', .36, .16, (0, -.68, .78), (90, 0, 0), seg=36); s.cyl('cam', .33, .02, (0, -.62, .78), (90, 0, 0), seg=32); s.cyl('koyu', .12, .1, (0, -.66, .78), (90, 0, 0), seg=20)
    [s.tracker((x, .2, 1.17), .07, (30, x * 40, 0)) for x in (-.28, .28)]; [s.cyl('beyaz', .05, .14, (x, -.62, z), (90, 0, 0), seg=14) for x in (-.2, .2) for z in (-.1, -1.1)]; s.box('beyaz', (.3, .02, .4), (0, -.585, -.6), bev=0)
    for d in (1, -1): s.rod('gri', (d * .5, .4, -.2), (d * .72, .62, -.2), .025); s.rod('gri', (d * .5, .4, -.9), (d * .72, .62, -.9), .025)
    k = Matrix.Rotation(math.radians(-90), 4, 'X'); T = s.M; s.M = T @ Matrix.Translation((0, .62, -.55)) @ k; s.wings(1.55, 1.55, .7, 0, segs=2, yoke=0, cs=.1, back='karbon', cell='hucre_koyu'); s.M = T; s.export('formosat5')
@tip
def uniform1():                                                     # Wakayama UNIFORM-1: 50 cm küp, birer panelli kanatlar, nadirde kızılötesi ve görünür kamera
    s = S(.4); sz = (.5, .5, .5); s.box('kup_alu', sz); kap(s, sz, '+z', 6, 6, kenar=.02); kap(s, sz, '-y', 6, 3, (-1, 1, 0, 1), kenar=.02); kap(s, sz, '+y', 6, 6, kenar=.02)
    with yuz(s, sz, '-z'): mercek(s, .06, .06, x=-.15, y=.13); mercek(s, .04, .04, x=-.15, y=-.02); s.cyl('beyaz', .035, .05, (.08, -.05, .025), seg=20); s.tube('altin', .05, .03, (.08, -.05, .06), seg=20); s.box('gri', (.09, .07, .02), (.12, .14, .01)); yama(s, .07, -.13, -.16); yama(s, .07, .15, -.18); s.box('koyu', (.05, .04, .02), (0, .12, .01), bev=0)
    [s.cyl('metal', .008, .006, (x, -.251, z), (90, 0, 0), seg=8) for x in (-.2, -.07, .07, .2) for z in (-.2, -.1)]; s.thruster((0, 0, .25), .02); cift(s, .256, 0, .235, .5, .48, (0, 0, 1), nu=7, nv=6, t=.012, arka='gri', pcb='kup_hm'); s.export('uniform1')
@tip
def raijin2():                                                      # Tohoku / Kagawa RAIJIN-2: 50 cm kutu, gövdede hücreler, çubuk antenler
    s = S(.4); sz = (.5, .5, .5); s.box('kup_alu', sz); [kap(s, sz, f, 5, 6, (-1, 1, -.85, .85), kenar=.02) for f in ('+x', '-x', '+y', '-y')]; kap(s, sz, '+z', 5, 4, (-1, 1, -.5, .5), kenar=.02)
    with yuz(s, sz, '-z'): mercek(s, .05, .05, x=-.12, y=.1); mercek(s, .035, .035, x=.1, y=.12); yama(s, .09, .12, -.1); s.cyl('metal', .11, .02, (-.02, -.05, .01), seg=28)
    [cubuk(s, (x * .23, y * .23, -.25), (x * .27, y * .27, -.4), .004) for x in (-1, 1) for y in (-1, 1)]; s.export('raijin2')
@tip
def uae813():                                                       # Arap Uydusu 813: altın folyolu kare gövde, tepede görüntüleyiciler, üçer panelli kanatlar
    s = S(.6); s.box('altin', (1.0, .95, .75), (0, 0, .2)); s.box('siyahmli', (.95, .9, .06), (0, 0, .6)); s.box('gumus', (.72, .72, .4), (0, 0, -.38)); s.box('siyahmli', (.4, .42, .3), (-.14, -.1, -.68)); s.tube('koyu', .15, .22, (-.14, -.1, -.9), seg=30); s.cyl('cam', .135, .02, (-.14, -.1, -.86), seg=28); s.box('gri', (.22, .2, .2), (.22, .15, -.66)); s.tube('koyu', .05, .1, (.22, .15, -.8), seg=18)
    [s.tracker((x, .3, -.55), .045, (150, x * 60, 0)) for x in (-.3, .3)]; [s.box('beyaz', (.34, .02, .4), (x, -.48, .22), bev=0) for x in (-.24, .24)]; s.cyl('gri', .36, .08, (0, 0, .65), seg=30); s.thruster((.35, 0, .62), .04); s.cyl('beyaz', .05, .08, (.38, -.3, -.22), seg=14)
    s.wings(.78, 2.3, .52, .2, segs=3, yoke=.14, cs=.08, back='karbon', cell='hucre_koyu', rot=30); s.export('uae813')
@tip
def yaogan30():                                                     # Yaogan-30 üçlüleri: ayrıntısı yayımlanmadı; GCAT kutu + iki panel
    s = S(.35); s.box('altin', (.5, .5, .55)); s.box('gumus', (.44, .02, .46), (0, -.255, 0)); s.box('beyaz', (.52, .52, .02), (0, 0, -.29)); [s.cyl('beyaz', .035, .09, (x, y, -.33), r2=.02, seg=14) for x in (-.17, .17) for y in (-.17, .17)]; s.cyl('gri', .06, .05, (0, 0, -.32), seg=18); s.tracker((.12, .1, .27), .03, (20, 0, 0)); s.thruster((-.1, 0, .27), .03)
    s.wings(.46, .2, .27, .1, segs=1, yoke=.03, cs=.05); s.export('yaogan30')
@tip
def yaogan_uclu():                                                  # Yaogan 16/17/20/25/31 yakın düzen uçan yardımcı uydular
    s = S(.35); s.box('siyahmli', (.5, .55, .5)); s.box('beyaz', (.4, .4, .02), (0, 0, .255)); s.box('gri', (.53, .58, .02), (0, 0, -.26)); s.cyl('beyaz', .1, .05, (0, 0, -.29), seg=22); [s.rod('metal', (x * .2, y * .22, -.27), (x * .32, y * .35, -.42), .008) for x in (-1, 1) for y in (-1, 1)]; s.tracker((.12, .15, .26), .03, (25, 0, 0)); s.thruster((0, .28, 0), .035, (-90, 0, 0))
    s.wings(.5, .21, .26, 0, segs=1, yoke=.03, cs=.05); s.export('yaogan_uclu')
@tip
def yaogan35():                                                     # Yaogan 35/36/39/43/49: yalnız GCAT kutu + iki panel bilgisi
    s = S(.8); s.M = Matrix.Scale(1.25, 4); s.box('altin', (1.2, 1.2, 1.7)); s.box('beyaz', (1.05, .03, 1.3), (0, -.61, .1)); s.box('gumus', (1.25, 1.25, .08), (0, 0, -.88)); s.box('gri', (.9, .9, .06), (0, 0, -.95)); s.patches(5, 5, .84, .84, (0, 0, -.99), .05, 'yama', 8, .04); s.dish(.2, (.35, -.75, -.7), (180, 0, 0)); s.rod('gri', (.35, -.58, -.6), (.35, -.73, -.66), .02); s.thruster((0, 0, .85), .08); [s.tracker((x, .3, .85), .05, (25, 0, 0)) for x in (-.3, .3)]
    s.M = Matrix(); s.wings(1.5, 1.43, .77, .2, segs=2, yoke=.3, cs=.1); s.export('yaogan35')
@tip
def xingwang_deneme():                                              # Xingwang teknoloji denemesi: istiflenebilir yassı gövde (temsili)
    s = S(.8); s.box('gumus', (.8, 2.4, .28)); s.box('altin', (.74, 2.3, .04), (0, 0, .15)); [(s.box('beyaz', (.6, .6, .05), (0, y, -.16)), s.patches(4, 4, .56, .56, (0, y, -.19), .045, 'yama', 6, .012)) for y in (-.8, -.1)]; [s.dish(.17, (x, .75, -.24), (180, 0, 0), fd=.35) for x in (-.2, .2)]; s.box('siyahmli', (.4, .5, .16), (0, .5, .23)); s.thruster((0, 1.2, 0), .06, (-90, 0, 0)); [s.tracker((x, -.9, .15), .05, (25, 0, 0)) for x in (-.25, .25)]
    s.wings(1.0, .74, .42, .1, segs=2, yoke=.1, cs=.1); s.export('xingwang_deneme')
@tip
def yinhe8():                                                       # GalaxySpace (Yinhe) levha uydu: ince gövde, tek esnek güneş kanadı
    s = S(1); s.box('gumus', (.6, 3.4, .2)); s.box('altin', (.54, 3.2, .03), (0, 0, .11)); [(s.box('beyaz', (.5, .5, .04), (0, y, -.115)), s.patches(3, 3, .46, .46, (0, y, -.137), .05, 'yama', 6, .012)) for y in (-1.35, -.75, .1, .7)]; s.dish(.2, (0, 1.35, -.2), (180, 0, 0), fd=.35); s.box('siyahmli', (.4, .7, .14), (0, -.6, .19)); s.thruster((0, 1.7, 0), .06, (-90, 0, 0)); s.tracker((.1, 1.2, .1), .05, (25, 0, 0))
    s.cyl('gri', .09, 2.5, (.42, 0, .06), (90, 0, 0), seg=16); s.array(2.4, 9.0, (.5, 0, .06), segs=12, yoke=.05, cs=.12, cell='hucre_bakir', back='bakir', t=.015, gap=.015); [s.rod('karbon', (.5, y, .04), (9.55, y, .04), .018) for y in (-1.15, 1.15)]; s.rod('karbon', (9.55, -1.2, .05), (9.55, 1.2, .05), .03); s.export('yinhe8')
@tip
def nuri_kutle():                                                   # Nuri (KSLV-II) ikinci uçuşundaki 1,3 t kütle benzetimi: çalışmayan alüminyum blok
    s = S(.8); s.cyl('metal', .48, .1, (0, 0, -.95), seg=36); s.box('kup_alu', (.95, .95, .12), (0, 0, -.82)); [s.box('metal', (.88 - .02 * (i % 2), .88 - .02 * (i % 2), .19), (0, 0, -.65 + i * .2)) for i in range(8)]; s.box('kup_alu', (.95, .95, .08), (0, 0, .92)); [s.rod('gri', (x * .4, y * .4, -.8), (x * .4, y * .4, 1.0), .025, 8) for x in (-1, 1) for y in (-1, 1)]; [s.cyl('gri', .045, .04, (x * .4, y * .4, .98), seg=6) for x in (-1, 1) for y in (-1, 1)]; s.export('nuri_kutle')
@tip
def pvsat():                                                        # Nuri performans doğrulama uydusu: küpsat fırlatıcıları taşıyan kutu
    s = S(.5); s.box('siyahmli', (.5, .78, .5)); sz = (.52, .8, .52); [kap(s, sz, f, 6, 5, kenar=.03, pcb='arka') for f in ('-x', '+x')]; s.box('gri', (.53, .81, .025), (0, 0, .255)); s.box('gri', (.53, .81, .025), (0, 0, -.255)); s.cyl('metal', .2, .05, (0, 0, -.29), seg=30)
    [(s.box('kup_alu', (.13, .36, .13), (x, y, .33)), s.box('koyu', (.11, .01, .11), (x, y - .182, .33), bev=0)) for x in (-.1, .1) for y in (-.19, .2)]; s.box('beyaz', (.35, .015, .3), (0, -.395, 0), bev=0); [cubuk(s, (x * .23, .38, .26), (x * .3, .45, .4), .005) for x in (-1, 1)]; s.export('pvsat')
