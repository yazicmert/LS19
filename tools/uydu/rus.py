# Rus / Sovyet tasarımları. Eksenler: +Z başucu, -Z nadir, -Y uçuş, X panel ekseni. Resme bakılanlar site/lib/uydu/rus.js'te `img` ile yazılı.
MATS['rus_turuncu'] = ((0.80, 0.30, 0.05), 0.15, 0.5, 'foil')          # RKTs Progress / Lavoçkin turuncu ısı örtüsü
MATS['rus_ag'] = ((0.42, 0.45, 0.40), 0.35, 0.5, None)                  # metal ağ reflektör
PI = math.pi
def _cs(a): return math.cos(a), math.sin(a)
def _T(x=0, y=0, z=0): return Matrix.Translation((x, y, z))
def _R(d, ax): return Matrix.Rotation(math.radians(d), 4, ax)

def _pan(s, lx, ly, p, cell='hucre', cs=.12, back='arka', t=.03):       # tek düz levha, XY düzleminde
    s.box(back, (lx, ly, t), p, bev=0); s.box(cell, (lx * .97, ly * .97, t * .3), (p[0], p[1], p[2] + t * .6), bev=0, uv=1 / (cs * 2))
def _rows(s, x0, l, n, w, z=0, y=0, segs=1, boom=.4, gap=.05, cell='hucre', cs=.12, back='arka', rot=0, stag=0):   # n sıralı kanat çifti: X boyunca kiriş, sıralar Y'de yan yana
    H = n * w + (n - 1) * gap; T0 = s.M
    for d in (1, -1):
        s.M = T0 @ _T(d * x0, y, z) @ _R(0 if d > 0 else 180, 'Z') @ _R(rot, 'X')
        s.rod('metal', (0, 0, 0), (boom + l * .85, 0, -.03), .03); s.rod('gri', (boom, -H / 2 + w * .4, -.02), (boom, H / 2 - w * .4, -.02), .025); s.rod('gri', (boom + l * .7, -H / 2 + w * .4, -.02), (boom + l * .7, H / 2 - w * .4, -.02), .025)
        for j in range(n):
            o = stag * (1 - abs(j - (n - 1) / 2) / ((n - 1) / 2 or 1))
            for i in range(segs): _pan(s, l / segs - gap, w, (boom + o + l * (i + .5) / segs, (j - (n - 1) / 2) * (w + gap), 0), cell, cs, back)
    s.M = T0
def _split(s, x0, l, w, boom, segs, z=0, cs=.13, cell='hucre', gap=.25, back='arka'):  # ortasından bölünmüş kanat (Meridian, Raduga-1M, Ekspress-A)
    for d in (1, -1):
        s.rod('metal', (d * x0, 0, z), (d * (x0 + boom + l), 0, z), .045, 8)
        for i in range(segs):
            for y in (-1, 1): _pan(s, l / segs - .1, w, (d * (x0 + boom + l * (i + .5) / segs), y * (w + gap) / 2, z), cell, cs, back)
            s.rod('gri', (d * (x0 + boom + l * (i + .5) / segs), -w * .7, z - .03), (d * (x0 + boom + l * (i + .5) / segs), w * .7, z - .03), .025)
def _cruci(s, x0, a, b, yoke, z=0, cs=.17, cell='hucre', back='arka'):     # haç kanat: üç levha sırayla, ortadakinin iki yanında birer levha
    for d in (1, -1):
        for y in (-1, 1): s.rod('metal', (d * x0, 0, z), (d * (x0 + yoke * .45), y * b * .3, z), .04); s.rod('metal', (d * (x0 + yoke * .45), y * b * .3, z), (d * (x0 + yoke), y * b * .36, z), .04)
        for i in range(3): _pan(s, a - .06, b, (d * (x0 + yoke + a * (i + .5)), 0, z), cell, cs, back, .04)
        for y in (-1, 1): _pan(s, a - .06, b, (d * (x0 + yoke + a * 1.5), y * (b + .06), z), cell, cs, back, .04)
def _helix(s, p, r, h, n, m='bakir', core='anten', d=-1):                  # sarmal anten: çubuk ve halkalar, d yönünde Z
    s.cyl(core, r * .55, h, (p[0], p[1], p[2] + d * h / 2), seg=12); s.cyl('gri', r * 2.2, .03, p, seg=20)
    for i in range(n): s.cyl(m, r, h / n * .35, (p[0], p[1], p[2] + d * h * (i + .7) / n), (14, 0, 0), seg=12)
def _shell(s, m, r, r2, a0, a1, z0, z1, n=8, th=.04):                     # silindir yüzünü saran eğri radyatör: r alt, r2 üst yarıçap, açılar derece
    t = bmesh.new(); V = [[t.verts.new((q * _cs(math.radians(a0 + (a1 - a0) * i / n))[0], q * _cs(math.radians(a0 + (a1 - a0) * i / n))[1], z)) for q, z in ((r, z0), (r + th, z0), (r2 + th, z1), (r2, z1))] for i in range(n + 1)]
    for A, B in zip(V, V[1:]): [t.faces.new((A[k], B[k], B[(k + 1) % 4], A[(k + 1) % 4])) for k in range(4)]
    t.faces.new(V[0]); t.faces.new(V[-1][::-1]); s.put(m, t)
def _reflect(s, r, p, tilt, frm, m='beyaz', az=0, fd=.55, seg=20):         # yanal katlanır reflektör; frm: gövdedeki bağlantı noktası
    s.dish(r, p, (tilt, 0, az), m=m, fd=fd, feed=False, seg=seg); s.rod('karbon', frm, p, max(.03, r * .035))
def _finish(s, w, d, h, n=4):                                             # yıldızizler ve itki memeleri (üst yüz)
    for x in (-1, 1): s.tracker((x * w * .28, d * .22, h / 2), .06 * s.u, (20, x * 30, 0)); s.thruster((x * w * .42, -d * .4, h / 2), .045 * s.u)
def _comsat(s, w, d, h, mli='altin', rad='beyaz', horns=6, deck='gumus'):   # yer eşzamanlı kutu gövde: ±Y radyatör... ±X panel tarafı
    s.box(mli, (w, d, h))
    for x in (-1, 1): s.box(rad, (.04, d * .9, h * .85), (x * (w / 2 + .02), 0, 0)); s.cyl('metal', .12, .18, (x * (w / 2 + .1), 0, 0), (0, 90, 0), seg=12)
    s.box(deck, (w * .92, d * .92, .12), (0, 0, -h / 2 - .05)); s.thruster((0, 0, h / 2), .17); _finish(s, w, d, h)
    for i in range(horns): a = i * 2 * PI / horns; s.cyl('metal', .11, .42, (w * .28 * math.cos(a), d * .28 * math.sin(a), -h / 2 - .3), (math.degrees(math.sin(a)) * .3, -math.degrees(math.cos(a)) * .3, 0), r2=.05, seg=10)

# ==== elektronik istihbarat ====
@tip
def lotos():                                                             # Lotos-S1: kademeli silindir, nadirde haç biçimli dört anten kolu, beş şeritli iki kanat
    s = S(1.3); s.lathe('beyaz', [(0, 3.0), (.8, 3.0), (1.15, 2.7), (1.15, .9), (1.3, .7), (1.3, -.2), (1.05, -.5), (1.05, -1.4), (.7, -1.8), (.7, -2.6), (0, -2.6)], seg=36)
    for z, r in ((2.6, 1.18), (1.9, 1.18), (1.2, 1.18), (.55, 1.33), (-.1, 1.33), (-.7, 1.08), (-1.3, 1.08)): s.tube('koyu', r, .1, (0, 0, z), seg=36, th=.04)
    for k in range(8): c, q = _cs(k * PI / 4 + .39); s.box('gri', (.5, .08, .55), (1.2 * c, 1.2 * q, 1.55), (0, 0, math.degrees(k * PI / 4 + .39) + 90))
    s.thruster((0, 0, 2.95), .3); [s.sphere('gumus', .24, (.75 * _cs(a)[0], .75 * _cs(a)[1], 3.0), 12) for a in (.8, 2.35, 3.93, 5.5)]
    s.cyl('beyaz', .48, .5, (0, 0, -2.85), seg=16); s.sphere('beyaz', .36, (0, 0, -3.05), 16)
    for k in range(4):
        s.M = _R(k * 90, 'Z'); s.rod('gri', (.5, 0, -2.0), (1.3, 0, -2.75), .04); s.box('gri', (1.95, .55, .22), (1.45, 0, -2.88))
        for x, y, a, b in ((.75, .1, .16, .22), (.95, -.12, .2, .16), (1.25, .08, .28, .24), (1.5, -.15, .14, .14), (1.62, .12, .16, .2), (1.95, -.05, .26, .3), (2.25, .13, .16, .18)): s.box('yama', (a, b, .03), (x, y, -3.0), bev=0)
        for y in (-.32, .32): s.rod('beyaz', (2.35, y * .5, -2.88), (2.5, y, -2.95), .07, 8); s.sphere('beyaz', .1, (2.52, y, -3.0), 8)
    s.M = Matrix.Identity(4); _rows(s, 1.25, 2.45, 5, .5, z=.9, boom=.4, cs=.09); s.export('lotos')
@tip
def pion_nks():                                                          # Pion-NKS: dikey sütun, iki kafes reflektör, altta menteşeli anten kolları
    s = S(1.3); s.lathe('beyaz', [(0, 3.9), (.85, 3.9), (.95, 3.7), (.95, 2.7), (.7, 2.4), (.7, 1.0), (.6, .8), (.6, -2.6), (0, -2.6)], seg=36); [s.tube('altin', r, .12, (0, 0, z), seg=36, th=.05) for r, z in ((.98, 3.75), (.98, 2.8), (.73, 1.9))]
    [s.tube('koyu', .73, .3, (0, 0, z), seg=36, th=.05) for z in (1.35,)]; [s.box('gri', (.22, .3, .22), (.55 * _cs(a)[0], .55 * _cs(a)[1], 4.0)) for a in (.5, 2, 3.4, 5)]; s.thruster((0, 0, 3.9), .2)
    for k in range(6): c, q = _cs(k * PI / 3); s.rod('gri', (.68 * c, .68 * q, .8), (.68 * c, .68 * q, -2.5), .03); s.box('altin', (.16, .16, .3), (.66 * c, .66 * q, -.3 - .3 * (k % 3)))
    for d in (1, -1):
        c = Vector((0, d * 2.85, 1.1)); T = s.M; s.M = _T(*c) @ _R(180 - d * 55, 'X'); R = 2.1; f = 8 * R * .63
        s.dish(R, (0, 0, 0), m='rus_ag', fd=.63, feed=False, seg=12)
        P = [Vector((R * r * _cs(a)[0], R * r * _cs(a)[1], (R * r) ** 2 / f - .22)) for r, n in ((.5, 6), (1, 12)) for a in [2 * PI * i / n for i in range(n)]]
        for i in range(12): s.rod('beyaz', P[6 + i], P[6 + (i + 1) % 12], .018, 4); s.rod('beyaz', P[6 + i], P[(i // 2) % 6], .018, 4); s.rod('beyaz', P[6 + i], (P[6 + i].x, P[6 + i].y, P[6 + i].z + .22), .018, 4)
        for i in range(6): s.rod('beyaz', P[i], P[(i + 1) % 6], .018, 4); s.rod('beyaz', P[i], (0, 0, -.22), .018, 4)
        s.M = T; s.rod('gri', (0, d * .6, 1.6), (0, d * 2.6, 1.1), .06); s.rod('gri', (0, d * .6, .3), (0, d * 2.5, .9), .05)
        s.box('gri', (.35, 2.6, .2), (0, d * 1.8, -2.55)); s.box('bakir', (.7, .5, .16), (.45, d * .5, -2.6)); s.rod('gri', (0, d * 3.1, -2.5), (0, d * 3.65, -1.95), .06); s.box('anten', (.3, .12, 1.5), (0, d * 4.2, -1.5), (-d * 50, 0, 0)); s.sphere('beyaz', .16, (.3 * d, d * 1.2, -2.8), 12)
    s.wings(1.9, 3.1, .95, 3.35, segs=4, yoke=.35, cs=.1); s.export('pion_nks')
def _tselina(name, W):                                                   # Tselina-2: silindir, altta altı anten kanadı, uzun çubuk antenler
    s = S(1.1); s.lathe('gumus', [(0, 2.4), (.3, 2.3), (.4, 1.9), (.62, 1.6), (.7, -1.4), (0, -1.4)], seg=28); [s.tube('gri', .7, .08, (0, 0, z), th=.05) for z in (1.4, .4, -.6)]; s.cyl('beyaz', .85, .22, (0, 0, -1.5), seg=28); s.dish(.7, (0, 0, -1.65), (180, 0, 0), feed=False)
    for k in range(6): s.M = _R(k * 60 + 30, 'Z'); s.box('beyaz', (1.9, .5, .07), (1.75, 0, -1.5)); s.box('gri', (1.8, .06, .1), (1.75, 0, -1.44)); s.rod('metal', (.65, 0, -.9), (2.2, 0, -1.45), .025)
    s.M = Matrix.Identity(4); s.wings(1.3, 1.9, .68, .9, segs=2, yoke=.4, cs=.1); s.rod('gri', (0, 0, 2.3), (0, 0, 3.6), .035); s.box('gri', (.2, .2, .25), (0, 0, 3.6))
    for d in (1, -1): s.rod('metal', (d * .4, -.4, -1.4), (d * W / 2, -1.2, -2.6), .022, 5); s.rod('metal', (d * .4, .5, -1.4), (d * 3.2, 3.6, -3.2), .018, 5); s.rod('metal', (d * .4, -.5, -1.4), (d * 2.6, -3.9, -3.2), .018, 5)
    s.export(name)
@tip
def tselina2(): _tselina('tselina2', 22.7)

# ==== görüntüleme ====
@tip
def bars_m():                                                            # 4,0 × 2,3 × 2,3 m: sarı örtülü gövde, hizmet modülünde dört oluklu radyatör
    s = S(1.3); oc = lambda a, c: [(a, -c), (a, c), (c, a), (-c, a), (-a, c), (-a, -c), (-c, -a), (c, -a)]
    s.prism('rus_turuncu', oc(1.08, .68), 2.3, (0, 0, -.85)); s.prism('rus_turuncu', oc(1.0, .75), 1.55, (0, 0, 1.05)); s.box('gri', (1.7, 1.7, .18), (0, 0, 1.9)); s.cyl('koyu', .55, .1, (0, 0, 2.02), seg=24); s.thruster((0, 0, 2.0), .17); s.sphere('beyaz', .16, (.45, .45, 2.0), 12)
    for k in range(4):
        s.M = _R(k * 90, 'Z'); [s.box('beyaz', (.1, .125, 1.45), (1.1 + .05 * math.cos(j * .32), j * .14, 1.05), bev=0) for j in range(-5, 6)]
    s.M = Matrix.Identity(4); s.tube('koyu', .3, .2, (.1, -.25, -2.1), th=.12); s.cyl('cam', .27, .03, (.1, -.25, -2.05)); s.box('beyaz', (.5, .32, .16), (-.5, -.5, -2.05)); s.box('beyaz', (.4, .4, .14), (.6, .45, -2.05)); [s.cyl('beyaz', .1, .2, (x, y, -2.1), seg=12) for x, y in ((-.2, .3), (-.55, .1), (.55, -.3))]
    for x, y, a in ((1.0, .95, 45), (-1.0, .95, 135), (1.0, -.95, -45), (-1.0, -.95, 225)): s.rod('gri', (x * .8, y * .8, -1.75), (x * 1.25, y * 1.2, -1.9), .04); s.dish(.27, (x * 1.28, y * 1.22, -1.95), (180, 0, 0), fd=.35)
    s.box('beyaz', (.04, .75, .7), (-1.3, 0, -1.95), (0, 20, 0)); [s.tracker((-1.0, y, -.3), .08, (0, -100, 0)) for y in (-.3, .3)]
    for d in (1, -1):
        s.rod('koyu', (d * 1.0, 0, 1.3), (d * 1.9, 0, 1.5), .06); [s.rod('koyu', (d * 1.1, 0, 1.3), (d * 2.4, y, 1.47), .03) for y in (-.5, .5)]
        for y in (-1, 1): _pan(s, 3.35, 1.12, (d * 3.4, y * .6, 1.55), cs=.09)
        s.box('koyu', (3.4, .08, .08), (d * 3.4, 0, 1.52))
    s.export('bars_m')
def _column(s, prof, body, belt, seg=36): s.lathe(body, prof, seg=seg); [s.tube(m, r, h, (0, 0, z), seg=seg, th=.04) for m, r, h, z in belt]
@tip
def resurs_dk():                                                         # Resurs-DK1: 7,9 m sütun, altta optik kovan, yanda PAMELA kabı, kademeli beş şeritli kanatlar
    s = S(1.3); _column(s, [(0, 3.3), (1.15, 3.3), (1.3, 3.1), (1.3, 2.5), (1.0, 2.35), (1.0, .7), (1.05, .6), (.9, -1.5), (.5, -1.6), (.5, -3.4), (.42, -3.6), (0, -3.6)], 'metal', [('gri', 1.33, .1, 2.55), ('gri', 1.33, .1, 3.05), ('koyu', 1.02, .12, 1.7), ('gri', 1.02, .08, 1.1), ('gri', .53, .12, -2.2), ('koyu', .53, .1, -2.9), ('gri', .53, .1, -3.4)])
    [_shell(s, 'beyaz', 1.0, 1.14, a, b, -1.45, .5) for a, b in ((-35, 60), (200, 295), (85, 150))]
    for a in (.8, 2.35, 3.93, 5.5): s.box('beyaz', (.28, .28, .5), (.95 * _cs(a)[0], .95 * _cs(a)[1], 3.5))
    s.thruster((0, 0, 3.3), .22); s.rod('gri', (0, 0, 3.3), (0, 0, 3.75), .04); s.cyl('beyaz', .13, .2, (0, 0, 3.85), r2=.04, seg=12)
    s.lathe('gri', [(0, 1.0), (.2, 1.0), (.45, .8), (.52, .5), (.5, -.6), (.25, -1.0), (0, -1.05)], (0, -1.75, 1.1), seg=24); [s.rod('metal', (x, -.8, z), (x * .8, -1.4, z), .05) for x in (-.3, .3) for z in (1.7, .5)]
    s.cyl('cam', .38, .04, (0, 0, -3.62)); s.dish(.36, (-.75, .25, -3.75), (180, 0, 0), fd=.25); s.rod('gri', (-.45, .1, -3.2), (-.75, .25, -3.72), .04); [s.tracker((x, -.5, -2.5), .1, (75, x * 40, 0)) for x in (-.3, .3)]; [s.box('gri', (.25, .2, .3), (.6 * _cs(a)[0], .6 * _cs(a)[1], -3.0), (0, 0, math.degrees(a))) for a in (.4, 1.6, 3.2)]
    _rows(s, 1.0, 3.2, 5, .62, z=2.15, boom=.15, cs=.1, stag=.45); s.export('resurs_dk')
@tip
def persona():                                                           # sitedeki çizim yorumdur (gerçek görünüş açıklanmadı): uzun teleskop, geniş halka, üç şeritli iki kanat
    s = S(1.3); s.lathe('rus_turuncu', [(0, -3.4), (.75, -3.4), (.85, -3.2), (.85, .6), (1.0, .9), (1.32, 1.3), (1.32, 1.9), (1.1, 2.0), (1.05, 2.9), (0, 2.9)], seg=36)
    [s.tube('beyaz', r, h, (0, 0, z), seg=36, th=.05) for r, h, z in ((.89, .35, -2.3), (1.36, .3, 1.6), (.89, .15, -.4))]; s.cyl('koyu', 1.0, .1, (0, 0, 2.93), seg=36); s.thruster((0, 0, 2.95), .28); [s.box('gri', (.2, .2, .35), (.85 * _cs(a)[0], .85 * _cs(a)[1], 3.1)) for a in (.6, 2.2, 3.7, 5.3)]
    [_shell(s, 'beyaz', 1.1, 1.06, k * 90 + 12, k * 90 + 78, 2.08, 2.82) for k in range(4)]
    for a in (100, 170, 260, 330): c, q = _cs(math.radians(a)); s.box('beyaz', (.05, .7, 1.2), (1.0 * c, 1.0 * q, -.2), (0, -6, a)); s.rod('gri', (.85 * c, .85 * q, -1.4), (1.2 * c, 1.2 * q, .9), .035)
    s.tube('koyu', .8, .1, (0, 0, -3.42), seg=36, th=.08); s.cyl('cam', .72, .03, (0, 0, -3.42), seg=36); s.cyl('gri', .8, .05, (-1.25, 0, -4.08), (0, -60, 0), seg=28); s.rod('gri', (-.8, 0, -3.25), (-.88, 0, -3.46), .06)
    s.dish(.3, (0, -1.3, -2.6), (180, 0, 0)); s.rod('gri', (0, -.8, -2.3), (0, -1.3, -2.55), .04); _rows(s, 1.3, 2.0, 3, .62, z=1.35, boom=.35, cs=.1); s.export('persona')
def _kanopus(name, ik=False, big=False):                                 # Kanopus-V: 0,9 × 1,4 × 1,75 m kutu, kafes kollarda üçer şeritli kanat
    s = S(.7); s.box('gri', (.95, 1.0, 1.05), (0, 0, .15)); s.box('rus_turuncu', (.85, .55, .95), (0, -.5, -.05)); s.box('rus_turuncu', (.7, .32, .5), (0, .55, -.05)); s.box('koyu', (.8, .8, .05), (0, 0, .7))
    for x in (-.49, .49): [s.box('beyaz', (.03, .38, .8), (x, y, .15)) for y in (-.18, .27)]; s.box('koyu', (.05, .2, .25), (x * 1.03, .1, .35))
    r = .24 if big else .17
    s.tube('rus_turuncu', r, .42, (-.2, -.45, -.72), th=.08); s.cyl('cam', r * .9, .02, (-.2, -.45, -.86)); s.tube('koyu', .14, .36, (.2, -.45, -.68), th=.1); s.cyl('cam', .12, .02, (.2, -.45, -.8)); [s.tracker((x, -.78, -.3), .055, (125, 0, x * 60)) for x in (-.15, .15)]
    if ik: s.tube('siyahmli', .2, .5, (.05, .15, -.65), th=.08); s.cyl('ayna', .18, .02, (.05, .15, -.85)); s.box('beyaz', (.5, .04, .4), (0, .73, .1))
    for x, y in ((-.42, .42), (.42, .42), (.42, -.7)): s.rod('beyaz', (x, y, -.35), (x, y, -.85), .015); s.cyl('yama', .09, .02, (x, y, -.86), seg=14)
    for i, (x, y, m) in enumerate(((-.3, -.3, 'koyu'), (.3, -.3, 'gri'), (0, .25, 'altin'), (.3, .3, 'koyu'))): s.box(m, (.2, .2, .14), (x, y, .78))
    s.thruster((0, 0, .7), .06)
    for d in (1, -1):
        for y in (-.3, .3): s.rod('metal', (d * .47, y, .6), (d * 1.6, y, .6), .016)
        [s.rod('metal', (d * x, -.3, .6), (d * x, .3, .6), .012) for x in (.75, 1.05, 1.35)]; s.rod('metal', (d * 1.6, -.95, .59), (d * 1.6, .95, .59), .018); s.rod('metal', (d * 2.6, -.95, .59), (d * 2.6, .95, .59), .018)
        for j in (-1, 0, 1): _pan(s, 1.45, .66, (d * 2.3, j * .68, .62), cs=.075, t=.022)
    s.export(name)
@tip
def kanopus_v(): _kanopus('kanopus_v')
@tip
def kanopus_v_ik(): _kanopus('kanopus_v_ik', ik=True)
@tip
def khayyam(): _kanopus('khayyam', big=True)                             # ayrıntısı bilinmiyor: Kanopus-V gövdesi, daha büyük kamera
@tip
def aist2t():                                                            # turuncu örtülü, kubbe kapaklı teleskop; siyah hücreli hizmet bölümü
    s = S(.8); s.box('rus_turuncu', (1.25, 1.55, 1.55), (0, 0, -.45)); s.box('koyu', (1.2, 1.35, .85), (0, 0, .85)); [s.box('hucre_koyu', (1.1, .02, .78), (0, y * .69, .85), bev=0, uv=6) for y in (-1, 1)]; s.box('beyaz', (.04, 1.0, .14), (.64, 0, -.15)); s.box('gri', (1.0, 1.0, .06), (0, 0, 1.3))
    s.cyl('rus_turuncu', .5, .12, (0, -.8, -.35), (90, 0, 0), seg=32); s.tube('siyahmli', .5, .05, (0, -.86, -.35), (90, 0, 0), seg=32, th=.06); s.tube('rus_turuncu', .42, .3, (0, -.15, -1.35), seg=28, th=.08); s.cyl('cam', .38, .02, (0, -.15, -1.36), seg=28); [s.cyl('koyu', .15, .06, (.64, y, .15), (0, 90, 0), seg=20) for y in (-.35, .1)]
    for x, y in ((-.45, .5), (.45, .5), (.45, -.55)): s.cyl('bakir', .05, .28, (x, y, -1.35), seg=10); s.cyl('bakir', .06, .12, (x, y, -1.52), r2=.03, seg=12)
    s.cyl('altin', .16, .4, (-.4, -.5, -1.4), r2=.03, seg=16); s.thruster((0, 0, 1.33), .09); [s.tracker((x, .4, 1.3), .06, (25, x * 40, 0)) for x in (-.4, .4)]; s.wings(1.35, 2.45, .62, 1.0, segs=2, yoke=.4, cs=.09, cell='hucre_koyu'); s.export('aist2t')
@tip
def emka():                                                              # EMKA: 0,9 × 0,7 × 1,4 m kutu; yüzleri güneş hücresi, açılır panel yok
    s = S(.6); s.box('altin', (.9, .7, 1.25)); s.bodycells((.9, .7, 1.25), faces='+x-x+y-y', cs=.045, inset=.05); [s.box('altin', (.13, .02, .13), (x * .375, y * .354, z * .55), bev=0) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]; s.box('altin', (.13, .03, .2), (.12, -.36, .1)); s.box('altin', (.03, .13, .2), (.46, .05, .1))
    for x in (-.2, .2): s.cyl('altin', .1, .1, (x, .1, .67), seg=16); s.tube('gri', .1, .08, (x, .1, .74), th=.2, seg=16); s.cyl('cam', .08, .02, (x, .1, .72), seg=16)
    s.tube('altin', .22, .12, (-.15, 0, -.67), th=.1); s.cyl('cam', .2, .02, (-.15, 0, -.68)); s.cyl('koyu', .13, .03, (.22, .05, -.65)); [(s.rod('koyu', (x, y, z), (x, y, z + d * .16), .008), s.cyl('koyu', .06, .012, (x, y, z + d * .1), seg=14)) for x, y, z, d in ((.38, -.2, .62, 1), (-.38, .25, .62, 1), (.35, .2, -.62, -1), (.2, -.22, -.62, -1), (-.38, -.22, -.62, -1))]
    s.export('emka')
@tip
def eo_mka():                                                            # MKA-V sınıfı (0,9 × 1,0 × 1,6 m): görünüşü açıklanmadı, EMKA'nın büyüğü varsayıldı
    s = S(.7); s.box('altin', (.95, .9, 1.3), (0, 0, .1)); s.bodycells((.95, .9, 1.3), (0, 0, .1), '+y-y', cs=.06); s.box('beyaz', (.03, .7, .9), (.49, 0, .15)); s.box('beyaz', (.03, .7, .9), (-.49, 0, .15)); s.tube('altin', .34, .28, (0, 0, -.68), th=.08, seg=28); s.cyl('cam', .31, .02, (0, 0, -.62), seg=28); s.cyl('ayna', .09, .03, (0, 0, -.76), seg=14)
    [s.tracker((x, .25, .75), .055, (20, x * 70, 0)) for x in (-.28, .28)]; s.thruster((0, -.2, .75), .06); s.cyl('yama', .08, .05, (.36, .34, -.6), seg=16); s.rod('koyu', (-.36, .34, -.55), (-.36, .34, -.8), .01); s.wings(.95, .82, .48, .55, segs=1, yoke=.2, cs=.06); s.export('eo_mka')
@tip
def karat200():                                                          # denetçi uydu: yalnız GCAT biçimi (silindir, iki panel?)
    s = S(.8); s.cyl('altin', .52, 1.5, (0, 0, .1), seg=8); s.cyl('gri', .56, .1, (0, 0, -.7), seg=8); s.lathe('gumus', [(.45, .85), (.3, 1.05), (0, 1.1)], seg=20); [s.sphere('gumus', .2, (.62 * _cs(a)[0], .62 * _cs(a)[1], .55), 14) for a in (.785, 2.356, 3.93, 5.5)]
    s.tube('koyu', .2, .4, (0, 0, -.95), th=.1); s.cyl('cam', .18, .02, (0, 0, -.85)); s.box('gri', (.28, .25, .28), (0, -.62, -.2)); s.cyl('cam', .1, .03, (0, -.76, -.2), (90, 0, 0), seg=16); s.thruster((0, 0, 1.08), .1); [s.thruster((x, .45, .85), .04, (-40, 0, 0)) for x in (-.25, .25)]; s.wings(.95, .95, .5, .25, segs=1, yoke=.22, cs=.07); s.export('karat200')
def _kosmos(name, L, r, wl, ww, segs):                                   # sınıflandırılmamış askerî uydu: yalnız GCAT biçim sınıfı
    s = S(1.2 if L > 4 else .8); s.lathe('gumus', [(0, L * .46), (r * .7, L * .45), (r, L * .38), (r, -L * .2), (r * .75, -L * .26), (r * .75, -L * .44), (0, -L * .44)], seg=32); [s.tube('gri', r * 1.02, L * .02, (0, 0, L * z), seg=32, th=.04) for z in (-.18, .1, .36)]
    for a in (45, 135, 225, 315): c, q = _cs(math.radians(a)); s.box('beyaz', (.04 * L / 3, r * .9, L * .36), (r * 1.03 * c, r * 1.03 * q, L * .1), (0, 0, a))
    s.tube('koyu', r * .5, L * .1, (0, 0, -L * .47), th=.1); s.cyl('cam', r * .45, .02, (0, 0, -L * .45)); s.thruster((0, 0, L * .45), r * .16); s.cyl('beyaz', r * .16, .05, (r * .55, r * .3, -L * .445), seg=14); s.wings(ww, wl, r, L * .15, segs=segs, yoke=r * .45, cs=ww / 11); s.export(name)
@tip
def kosmos_2601(): _kosmos('kosmos_2601', 2.7, .5, .8, 1.0, 1)
@tip
def kosmos_2609(): _kosmos('kosmos_2609', 6.0, 1.15, 1.6, 2.0, 2)

# ==== radar ====
@tip
def kondor_fka():                                                        # kutu gövde, döner kolun ucunda kafes reflektör, altında besleme direği
    s = S(.8); s.box('beyaz', (.9, 1.75, .9), (0, 1.3, 0)); s.box('altin', (.8, .35, .8), (0, .3, 0)); s.box('altin', (.94, .7, .94), (0, 1.9, 0)); s.cyl('koyu', .3, .14, (0, .1, 0), (90, 0, 0), seg=16); s.box('siyahmli', (.4, .5, .25), (0, 1.2, .55)); [s.tracker((x, 1.5, .45), .06, (20, x * 60, 0)) for x in (-.25, .25)]; [s.cyl('gri', .05, .18, (x, y, -.5), seg=10) for x in (-.3, .3) for y in (.8, 1.6)]
    s.thruster((0, 2.25, 0), .08, (-90, 0, 0)); s.rod('altin', (0, .1, 0), (0, -.7, .15), .09, 10); s.rod('altin', (0, -.7, .15), (0, -2.3, .25), .08, 10); s.sphere('gri', .14, (0, -.7, .15), 12); s.rod('koyu', (0, -2.3, .25), (0, -2.3, 1.15), .045, 8); s.rod('altin', (0, -2.3, .3), (0, -2.45, -1.75), .07, 8); s.box('altin', (.4, .4, .25), (0, -2.45, -1.8)); s.cyl('koyu', .14, .14, (0, -2.45, -1.62), seg=14)
    nx, ny, W, D, F = 14, 6, 6.0, 3.0, 11.0; top = lambda x, y: 1.75 - (x * x + (y + 2.3) ** 2) / F                                    # konkav yüz aşağı (beslemeye) bakar
    t = bmesh.new(); V = [[t.verts.new((x, y, top(x, y))) for y in [-2.3 + (j / ny - .5) * D for j in range(ny + 1)]] for x in [(i / nx - .5) * W for i in range(nx + 1)]]
    for i in range(nx + 1): c = math.sqrt(max(0, 1 - (abs(i / nx - .5) * 1.25) ** 2.2)); [setattr(v.co, 'y', -2.3 + (v.co.y + 2.3) * c) or setattr(v.co, 'z', top(v.co.x, v.co.y)) for v in V[i]]
    P = [[v.co.copy() for v in r] for r in V]; [t.faces.new((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1])) for i in range(nx) for j in range(ny)]; bmesh.ops.solidify(t, geom=t.faces[:], thickness=.012); s.put('rus_ag', t, smooth=True); up = Vector((0, 0, .5))
    for i in range(nx + 1):
        for j in range(0, ny + 1, 2):
            if i < nx: s.rod('koyu', P[i][j] + up, P[i + 1][j] + up, .014, 4); s.rod('koyu', P[i][j] + up, P[i + 1][j], .011, 4)
            if j < ny: s.rod('koyu', P[i][j] + up, P[i][j + 2] + up, .014, 4)
            s.rod('koyu', P[i][j], P[i][j] + up, .011, 4)
    s.wings(1.0, 1.85, .45, .1, y=1.3, segs=4, yoke=.35, cs=.08, cell='hucre_koyu'); s.export('kondor_fka')
@tip
def obzor_r():                                                           # Obzor-R: uzun gövde, altta düz radar anteni, üstte gövdeye bağlı paneller, arkada tek kanat
    s = S(1.3); s.box('rus_turuncu', (1.5, 5.0, 1.3)); s.box('gri', (1.8, 5.3, .12), (0, -.1, -.72)); s.box('beyaz', (1.7, 5.2, .06), (0, -.1, -.81)); s.grid('gri', 4, 10, 1.7, 5.2, (0, -.1, -.85), .025); s.box('ayna', (.05, 4.6, 1.0), (.77, 0, .02)); s.box('ayna', (.05, 4.6, 1.0), (-.77, 0, .02))
    s.box('rus_turuncu', (1.4, .7, .5), (0, -2.0, .85)); s.box('gri', (.5, .5, .4), (.3, 1.9, .8)); s.cyl('beyaz', .22, .35, (-.4, -.9, .8)); [s.tracker((x, -1.4, .65), .09, (25, x * 60, 0)) for x in (-.4, .4)]
    for y in (-.6, 1.05): s.box('arka', (1.9, 1.55, .04), (0, y, 1.35), (0, -14, 0), bev=0); s.box('hucre', (1.84, 1.5, .012), (-.006, y, 1.376), (0, -14, 0), bev=0, uv=4.5); [s.rod('gri', (x, y, .6), (x, y, 1.33 + x * .24), .03) for x in (-.6, .6)]
    s.box('rus_turuncu', (.9, .5, .9), (0, 2.7, .1)); s.thruster((0, 2.95, -.2), .14, (-90, 0, 0)); s.M = _T(0, 2.9, .35) @ _R(90, 'Z'); s.array(2.4, 3.6, (0, 0, 0), segs=2, yoke=1.1, cs=.12); s.M = Matrix.Identity(4); s.export('obzor_r')

# ==== hava, ortam, bilim ====
@tip
def meteor_m():                                                          # Meteor-M: silindir gövde, 13 m Severyanin radar çubuğu, geniş iki kanat, nadirde alet demeti
    s = S(1.4); s.lathe('gumus', [(0, 2.9), (.5, 2.85), (.72, 2.6), (.72, -.6), (.55, -.8), (0, -.8)], seg=32); [s.tube('koyu', .74, .06, (0, 0, z), th=.05, seg=32) for z in (2.5, 1.7, .9, .1, -.5)]
    s.box('gri', (.35, .12, .5), (0, -.8, 2.45)); s.box('beyaz', (12.8, .34, .1), (0, -.98, 2.45)); s.grid('gri', 8, 1, 12.8, .34, (0, -.98, 2.38), .035); [s.rod('gri', (x * .6, -.4, 1.9), (x * 2.6, -.95, 2.4), .03) for x in (-1, 1)]
    s.box('gri', (1.2, 1.2, 1.1), (0, 0, -1.35)); [s.box('metal', (.07, .07, 1.5), (x * .62, y * .62, -1.4)) for x in (-1, 1) for y in (-1, 1)]; s.box('altin', (.6, .5, .45), (-.8, -.5, -1.1)); s.box('beyaz', (.95, .4, .35), (.1, -.85, -1.0)); s.box('beyaz', (.45, .5, .5), (.75, .4, -1.4)); s.box('gri', (.3, .5, .7), (.78, -.35, -1.2)); s.cyl('koyu', .2, .5, (0, -.3, -2.1)); s.cyl('cam', .17, .02, (0, -.3, -2.36))
    s.dish(.36, (-.9, -1.0, -.3), (90, 0, 0), fd=.3); s.rod('gri', (-.5, -.5, -.4), (-.9, -.95, -.3), .05); s.cyl('bakir', .13, .3, (-.5, .3, -2.0), seg=12); s.cyl('yama', .22, .35, (.4, .4, -2.6), r2=.1, seg=16); s.rod('gri', (.4, .4, -1.9), (.4, .4, -2.5), .05); s.rod('gri', (.4, .4, -2.7), (.4, .4, -3.3), .02); [s.rod('beyaz', (.4 - .25 * c, .4 - .25 * q, -3.0 - .1 * i), (.4 + .25 * c, .4 + .25 * q, -3.0 - .1 * i), .012) for i, (c, q) in enumerate((_cs(.4), _cs(2), _cs(1.2)))]
    s.box('gumus', (.7, .06, 1.4), (0, .76, 1.0)); s.thruster((0, 0, 2.85), .14); s.wings(2.7, 5.55, .72, 0, segs=6, yoke=.75, cs=.14); s.export('meteor_m')
def _navigator(s, z0):                                                   # Lavoçkin Navigator gövdesi: sekizgen, dört yakıt küresi, beyaz radyatörler; yük tablası nadirde (z0)
    s.cyl('gumus', 1.05, .75, (0, 0, z0 + .45), seg=8); s.cyl('gri', .8, .06, (0, 0, z0 + .85), seg=8); s.cyl('altin', 1.1, .06, (0, 0, z0), seg=24)
    for k in range(4):
        c, q = _cs(k * PI / 2 + PI / 4); s.sphere('gumus', .34, (1.0 * c, 1.0 * q, z0 + .75), 16); s.rod('gri', (.7 * c, .7 * q, z0 + .1), (1.25 * c, 1.25 * q, z0 + .9), .03); s.box('gri', (.14, .14, .2), (1.3 * c, 1.3 * q, z0 + .95)); s.thruster((1.3 * c, 1.3 * q, z0 + 1.03), .04)
    for y in (-1, 1): s.box('beyaz', (1.5, .05, .75), (0, y * 1.12, z0 + .3), (-y * 8, 0, 0)); s.box('gri', (1.4, .02, .05), (0, y * 1.15, z0 + .3))
    s.thruster((0, 0, z0 + .85), .16)
def _msugs(s, x, y, z): s.box('koyu', (.6, .62, .55), (x, y, z - .3)); s.box('yama', (.05, .5, .38), (x - .32, y, z - .3)); s.tube('gri', .2, .14, (x, y, z - .64), th=.1, seg=20); s.cyl('cam', .17, .02, (x, y, z - .6), seg=20); s.box('siyahmli', (.55, .05, .5), (x, y + .36, z - .55), (14, 0, 0))
@tip
def elektro_l():                                                         # Elektro-L: tek kanat, iki MSU-GS tarayıcı, uzun sarmal anten, iki açılır çanak
    s = S(1.2); z = -.2; _navigator(s, z); _msugs(s, -.55, -.4, z); _msugs(s, -.55, .38, z); _helix(s, (.35, .1, z - .03), .1, 2.1, 16); _helix(s, (.75, .5, z - .03), .06, .9, 8); s.cyl('beyaz', .07, .3, (.1, -.7, z - .2), r2=.02, seg=12); s.cyl('beyaz', .07, .3, (.1, .75, z - .2), r2=.02, seg=12)
    for y in (-1, 1): s.rod('gri', (.5, y * .85, z), (.55, y * 1.35, z - .5), .035); s.dish(.62, (.55, y * 1.85, z - .55), (180 - y * 18, 0, 0), m='karbon' if y < 0 else 'beyaz', fd=.45, feed=False); s.rod('gri', (-1.0, y * .5, z), (-1.7, y * 1.1, z - .25), .02)
    s.array(2.0, 6.3, (1.0, 0, z + .45), segs=4, yoke=1.1, cs=.14); s.export('elektro_l')
@tip
def arktika_m():                                                         # Arktika-M: aynı gövde, iki kanat, uzun manyetometre çubuğu
    s = S(1.2); z = -.2; _navigator(s, z); _msugs(s, .5, -.4, z); _msugs(s, .5, .38, z); _helix(s, (-.4, .1, z - .03), .1, 1.9, 14, 'gri', 'koyu'); s.dish(.6, (-.4, -1.75, z - .6), (198, 0, 0), m='beyaz', fd=.45, feed=False); s.rod('gri', (-.3, -.9, z), (-.4, -1.7, z - .55), .035); s.rod('gri', (-.6, .9, z), (-.9, 1.7, z - .7), .025); s.rod('metal', (.2, 1.0, z + .5), (.6, 3.4, z + 1.2), .02); s.cyl('gri', .06, .16, (.6, 3.4, z + 1.2), (60, 0, 0), seg=10)
    s.wings(1.6, 3.5, .98, z + .45, segs=4, yoke=.55, cs=.12); s.export('arktika_m')
@tip
def ionosfera_m():                                                       # Ionosfera-M: yassı gövde, tek kanat, uçta T kollu direk, ışınsal çubuk antenler
    s = S(.8); s.box('altin', (1.2, 1.2, .55)); s.box('gri', (1.24, 1.24, .05), (0, 0, .3)); s.grid('koyu', 6, 6, 1.2, 1.2, (0, 0, .335), .012); s.box('altin', (.5, .7, .3), (.45, 0, -.4)); s.box('koyu', (.3, .03, .3), (-.2, -.62, 0)); s.box('gumus', (.6, .4, .02), (.5, -.8, -.42), (35, 0, 0)); s.cyl('koyu', .1, .3, (-.45, -.4, -.42), seg=14); s.cyl('yama', .16, .02, (-.45, .4, -.62), seg=16); s.rod('gri', (-.45, .4, -.28), (-.45, .4, -.6), .02); [s.tracker((.2, y, -.28), .05, (180, y * 60, 0)) for y in (-.35, .35)]
    s.rod('bakir', (-.55, -.55, .3), (-.85, -.55, 3.4), .022, 6); [s.cyl('koyu', .045, .06, (-.55 - .3 * k, -.55, .3 + 3.1 * k), seg=10) for k in (.3, .55, .8)]; s.box('gri', (.12, .12, .2), (-.66, -.55, 1.2)); [(s.rod('koyu', (-.85, -.55, 3.4), (-.85 + d * .5, -.55 + d * .5, 3.45 + (.15 if d < 0 else 0)), .018), s.sphere('gumus', .05, (-.85 + d * .5, -.55 + d * .5, 3.45 + (.15 if d < 0 else 0)), 10)) for d in (1, -1)]
    [s.rod('metal', (.5 * _cs(a)[0], .5 * _cs(a)[1], -.1), (5.1 * _cs(a)[0], 5.1 * _cs(a)[1], -.9), .009, 4) for a in (.7, 1.3, 2.3, 2.85, 3.5, 4.1, 5.5)]; s.array(.85, 3.0, (.6, .2, .25), segs=4, yoke=.3, cs=.07); s.export('ionosfera_m')
@tip
def geo_ik2():                                                           # Geo-IK-2: 1,3 m basınçlı silindir, açık kapaklar (kaplama fotoğraftan: altın örtü, gümüş çanak), nadirde altimetre çanağı
    s = S(1.0); s.cyl('altin', .65, 1.7, (0, 0, .45), seg=32); s.lathe('altin', [(.65, 1.3), (.45, 1.5), (0, 1.56)]); [s.tube('gri', .67, .1, (0, 0, z), th=.05, seg=32) for z in (.1, .8, 1.2)]
    for y in (-1, 1): s.box('beyaz', (.9, .04, 1.3), (0, y * .98, .55), (-y * 16, 0, 0)); [s.rod('gri', (x, y * .62, .1), (x, y * .82, .05), .025) for x in (-.3, .3)]
    s.cyl('gri', .17, .8, (0, -.76, .5), seg=16); s.box('altin', (.9, .9, .55), (0, 0, -.7)); s.cyl('beyaz', .7, .05, (0, 0, -1.02), seg=32); s.dish(.66, (0, 0, -1.12), (180, 0, 0), m='gumus', fd=.45); s.cyl('altin', .16, .06, (.75, -.45, -.95)); s.rod('gri', (.4, -.4, -.8), (.75, -.45, -.92), .03); s.cyl('ayna', .12, .05, (-.75, -.45, -.95)); s.rod('gri', (-.4, -.4, -.8), (-.75, -.45, -.92), .03)
    s.rod('gri', (.2, .2, 1.45), (.45, .4, 2.0), .03); s.cyl('beyaz', .1, .15, (.45, .4, 2.05), seg=12); [s.box('gri', (.15, .2, .2), (x, .1, 1.55)) for x in (-.3,)]; s.wings(1.35, 2.35, .65, .15, segs=3, yoke=.35, cs=.11); s.export('geo_ik2')
@tip
def etalon():                                                            # 1,294 m küre, yansıtıcılar; sekiz yuvarlak bölme çizgisi
    s = S(.5); R = .635; s.sphere('gri', R, seg=40); N = 760
    for i in range(N):
        z = 1 - 2 * (i + .5) / N; a = i * 2.39996; r = math.sqrt(1 - z * z); v = Vector((r * math.cos(a), r * math.sin(a), z)); e = v.to_track_quat('Z', 'Y').to_euler(); s.lathe('cam', [(.0215, 0), (0, .003)], v * R, [math.degrees(q) for q in e], 7)
    for v in [Vector(p) for p in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]: e = v.to_track_quat('Z', 'Y').to_euler(); s.tube('metal', .36, .02, v * .53, [math.degrees(q) for q in e], seg=32, th=.02)
    s.export('etalon')
@tip
def skrl():                                                              # SKRL-756: 0,8 m ayar küresi
    s = S(.4); s.sphere('ayna', .4, seg=48); s.tube('gri', .402, .012, seg=48, th=.02); s.export('skrl')
def _hexsat(name, dark=False):                                           # Yubileynıy: altıgen gövde, yüzlerde hücre, uçlarda sarı örtü, çubuk antenler
    s = S(.5); R = .35; h = .72; s.cyl('siyahmli' if dark else 'altin', R, h, seg=6)
    for k in range(6): a = k * 60 + 30; c, q = _cs(math.radians(a)); rr = R * math.cos(PI / 6) + .006; [s.box('hucre_koyu' if dark else 'hucre', (.012, .32, .32), (rr * c, rr * q, z), (0, 0, a), bev=0, uv=12) for z in (-.17, .17)]
    s.cyl('gri', .36, .02, (0, 0, h / 2), seg=6); s.cyl('beyaz', .17, .02, (0, 0, h / 2 + .03)); s.cyl('altin', .31, .06, (0, 0, -h / 2 - .03), seg=6); s.box('bakir', (.1, .1, .07), (.17, -.1, h / 2 + .05)); s.cyl('gri', .045, .1, (-.18, .08, h / 2 + .06), seg=12); s.cyl('cam', .035, .01, (-.18, .08, h / 2 + .115), seg=12)
    [s.cyl('gri', .03, .08, (x, y, -h / 2 - .09), seg=10) for x, y in ((-.12, .1), (.14, .05), (0, -.15))]
    if dark: s.tube('koyu', .09, .14, (0, -.35, .12), (90, 0, 0), th=.12, seg=16); s.cyl('cam', .08, .01, (0, -.38, .12), (90, 0, 0), seg=16); [s.thruster((.2 * x, .2 * y, h / 2 + .01), .02) for x in (-1, 1) for y in (-1, 1)]
    else: s.rod('gri', (0, .1, h / 2), (.02, .14, h / 2 + .26), .012); s.box('gri', (.12, .07, .02), (.02, .14, h / 2 + .27)); s.cyl('beyaz', .03, .08, (.04, .14, h / 2 + .32), seg=10)
    for k in range(4): c, q = _cs(k * PI / 2 + .5); s.rod('bakir', (.24 * c, .24 * q, h / 2), (.5 * c, .5 * q, h / 2 + .16), .006, 5); s.rod('bakir', (.24 * c, .24 * q, -h / 2), (.5 * c, .5 * q, -h / 2 - .16), .006, 5)
    s.export(name)
@tip
def yubileiny(): _hexsat('yubileiny')
@tip
def nivelir(): _hexsat('nivelir', True)                                  # görünüşü açıklanmadı; ölçü ve sınıfı Yubileynıy'a benzetiliyor
@tip
def strela1m():                                                          # Strela-1M gövdesi: hücre kaplı çokyüzlü, kısa çubuk antenler
    s = S(.4); Z = [(.18, .4), (.36, .24), (.41, 0), (.36, -.24), (.18, -.4)]
    for (a, z0), (b, z1) in zip(Z, Z[1:]): s.cyl('gri', b, z0 - z1, (0, 0, (z0 + z1) / 2), r2=a, seg=8)
    for (a, z0), (b, z1) in zip(Z, Z[1:]):
        for k in range(8): an = 45 * k + 22.5; c, q = _cs(math.radians(an)); m = (a + b) / 2 * math.cos(PI / 8) + .004; t = math.degrees(math.atan2(b - a, z0 - z1)); s.box('hucre', (.008, (a + b) / 2 * .66, math.hypot(b - a, z0 - z1) * .86), (m * c, m * q, (z0 + z1) / 2), (0, -t, an), bev=0, uv=12)
    s.cyl('metal', .17, .03, (0, 0, .41), seg=8); s.cyl('metal', .17, .03, (0, 0, -.41), seg=8); [s.rod('metal', (.1 * _cs(a)[0], .1 * _cs(a)[1], z * .4), (.22 * _cs(a)[0], .22 * _cs(a)[1], z * .56), .006, 5) for a in (.4, 1.97, 3.54, 5.1) for z in (1, -1)]; s.export('strela1m')
@tip
def mka_karat():                                                         # MKA-PN1 (Zond-PP): üçgen gövde, 120° arayla üç kare panel
    s = S(.5); tri = [(.42 * _cs(math.radians(a))[0], .42 * _cs(math.radians(a))[1]) for a in (30, 38, 142, 150, 262, 278)]; s.prism('altin', tri, .62); s.prism('siyahmli', [(x * .7, y * .7) for x, y in tri], .04, (0, 0, .33)); s.tube('beyaz', .16, .02, (0, 0, .36), seg=3, th=.15)
    s.box('beyaz', (.6, .5, .04), (0, 0, -.38)); s.box('anten', (.56, .46, .02), (0, 0, -.41)); s.cyl('gri', .06, .1, (.12, .1, .38), seg=12); s.tracker((-.12, .1, .33), .04, (0, -30, 0))
    for k in range(3):
        s.M = _R(k * 120 - 90, 'Z'); s.array(.62, .58, (.24, 0, .3), segs=1, yoke=.05, cs=.05); [s.cyl('rus_turuncu', .035, .12, (.86, y * .27, .33), r2=.004, seg=10) for y in (-1, 1)]
    s.M = Matrix.Identity(4); s.export('mka_karat')

# ==== seyrüsefer ve haberleşme, basınçlı / hafif gövdeler ====
@tip
def parus():                                                             # Parus (KAUR-1): hücre kaplı 2 m silindir, ısı kapakları, çekim gradyanı direği
    s = S(1.2); s.cyl('hucre', 1.0, 2.0, seg=28, uv=3); [s.tube('metal', 1.02, .08, (0, 0, z), seg=28, th=.05) for z in (-1, 0, 1)]; s.lathe('gumus', [(.95, 1.0), (.55, 1.25), (.42, 1.35), (.42, 2.0), (.55, 2.05), (.5, 2.25), (0, 2.3)], seg=24); s.cyl('beyaz', .85, .1, (0, 0, -1.05))
    for k in range(4): s.M = _R(k * 90 + 20, 'Z'); s.box('gumus', (.06, .8, .95), (1.05, 0, 1.5), (0, 24, 0)); s.rod('gri', (.5, 0, 1.4), (1.0, 0, 1.5), .03)
    s.M = Matrix.Identity(4); [s.rod('metal', (.7 * _cs(a)[0], .7 * _cs(a)[1], -1.05), (1.25 * _cs(a)[0], 1.25 * _cs(a)[1], -2.1), .03) for a in (.6, 2.17, 3.74, 5.31)]; s.cyl('gri', .5, .06, (0, 0, -1.35)); s.cyl('anten', .16, .6, (0, 0, -1.6), r2=.1, seg=16); s.rod('metal', (0, 0, 2.3), (0, 0, 13.9), .035, 8); s.cyl('gri', .15, .4, (0, 0, 14.1), seg=14); s.export('parus')
@tip
def meridian():                                                          # Meridian: Glonass-M benzeri basınçlı gövde, bölünmüş kanatlar, uzun sarmal antenler
    s = S(1.1); s.cyl('gumus', .68, 1.9, (0, 0, .6), seg=32); s.lathe('gumus', [(.68, 1.55), (.5, 1.8), (0, 1.9)]); [s.tube('gri', .7, .06, (0, 0, z), th=.05) for z in (-.3, .4, 1.1, 1.5)]; [s.box('beyaz', (.05, .55, 1.4), (.72 * _cs(math.radians(a))[0], .72 * _cs(math.radians(a))[1], .6), (0, 0, a)) for a in (45, 135, 225, 315)]
    s.box('altin', (1.5, 1.7, .3), (0, 0, -.5)); s.box('gri', (1.3, 1.5, .1), (0, 0, -.7)); _helix(s, (0, 0, -.75), .13, 1.55, 14); s.cyl('ag', .42, .03, (0, 0, -.78), seg=24); [_helix(s, (x, y, -.75), .06, .9, 9) for x, y in ((.5, .55), (-.5, -.55))]; s.dish(.3, (.55, -.8, -.95), (180, 0, 0)); s.rod('gri', (.5, -.6, -.7), (.55, -.8, -.92), .03); [s.thruster((x, 0, 1.75), .07) for x in (-.3, .3)]; s.rod('gri', (0, .3, 1.8), (0, .3, 2.25), .02)
    _split(s, .68, 3.4, .95, .85, 2, z=.55); s.export('meridian')
@tip
def raduga1m():                                                          # Raduga-1M: beyaz silindir hizmet gövdesi, altın örtülü yük bölümü, uzun kolda bölünmüş kanatlar
    s = S(1.6); s.cyl('beyaz', 1.0, 1.9, (0, 0, 1.0), seg=36); s.cyl('koyu', .85, .4, (0, 0, -.1), seg=28); s.cyl('altin', 1.25, .9, (0, 0, -.75), r2=1.1, seg=16); s.lathe('gumus', [(1.0, 1.95), (.7, 2.25), (0, 2.35)], seg=28); [s.tube('gri', 1.02, .07, (0, 0, z), th=.05, seg=36) for z in (.1, 1.0, 1.9)]
    s.dish(.7, (.55, .35, -1.6), (180, 0, 0)); s.dish(.45, (-.6, .5, -1.5), (180, 0, 0)); s.dish(.45, (-.45, -.65, -1.5), (180, 0, 0)); [s.cyl('gri', .06, .35, (x, y, -1.3), seg=8) for x, y in ((.55, .35), (-.6, .5), (-.45, -.65))]; [s.cyl('metal', .16, .55, (x, y, -1.45), r2=.07, seg=14) for x, y in ((.4, -.75), (.85, -.4))]; s.thruster((0, 0, 2.3), .16); [s.thruster((x, 0, 2.05), .07) for x in (-.8, .8)]
    _split(s, 1.0, 5.3, 1.25, 3.4, 3, z=.7, cs=.16); s.export('raduga1m')
@tip
def ekspress_am44():                                                     # Ekspress-AM: basınçlı gövde, yük bölümünde çanaklar, bölünmüş uzun kanatlar
    s = S(1.8); s.cyl('bakir', 1.05, 2.0, (0, 0, 1.2), seg=16); s.box('bakir', (2.0, 2.0, 1.8), (0, 0, -.7)); s.box('beyaz', (1.8, .05, 1.5), (0, 1.03, -.7)); s.box('beyaz', (1.8, .05, 1.5), (0, -1.03, -.7)); s.tube('gri', 1.1, .15, (0, 0, .25), th=.08); s.lathe('gumus', [(1.05, 2.2), (.75, 2.55), (0, 2.65)], seg=28); s.thruster((0, 0, 2.6), .18)
    for d in (1, -1): _reflect(s, .95, (.1, d * 2.0, -1.5), 180 - d * 20, (0, d * 1.0, -.6)); s.cyl('metal', .13, .5, (.3 * d, d * .55, -1.85), (d * -20, 0, 0), r2=.06, seg=12)
    s.dish(.5, (.6, 0, -1.95), (180, 0, 0)); s.dish(.35, (-.6, .3, -1.85), (180, 0, 0)); s.cyl('gri', .06, .35, (.6, 0, -1.75)); s.cyl('gri', .06, .35, (-.6, .3, -1.7)); _split(s, 1.05, 10.2, 1.5, 2.1, 5, z=.9, cs=.17, cell='hucre_koyu'); s.export('ekspress_am44')
@tip
def kazsat():                                                            # Khruniçev "Yakhta": beyaz altıgen gövde, altta bağlantı halkası, ikişer sıra üçer levhalı kanat
    s = S(1.1); s.prism('beyaz', [(1.0, .35), (.6, .8), (-.6, .8), (-1.0, .35), (-1.0, -.35), (-.6, -.8), (.6, -.8), (1.0, -.35)], 1.9); [s.box('gumus', (.8, .05, 1.5), (0, y * .81, 0)) for y in (-1, 1)]; s.tube('metal', .62, .4, (0, 0, 1.12), th=.1, seg=32); s.thruster((0, 0, .95), .16); s.box('gri', (1.1, 1.1, .1), (0, 0, -1.0)); s.dish(.4, (.4, 0, -1.25), (180, 0, 0)); s.cyl('gri', .06, .25, (.4, 0, -1.1)); [s.cyl('metal', .1, .35, (-.4, y, -1.2), r2=.05, seg=12) for y in (-.3, .3)]; [_reflect(s, .55, (-.1, d * 1.35, -.9), 180 - d * 20, (0, d * .78, -.4)) for d in (1, -1)]
    for d in (1, -1):
        [s.rod('beyaz', (d * 1.0, 0, 0), (d * 1.65, y, 0), .035) for y in (-.5, .5)]
        for i in range(3): [_pan(s, .55, .72, (d * (1.95 + .6 * i), y * .39, 0), 'hucre_bakir', .09, 'beyaz') for y in (-1, 1)]
    s.export('kazsat')
@tip
def yamal200():                                                          # Yamal-200: açık kafesli kutu, beyaz radyatör, turuncu açılır çanaklar, beşer levhalı kanat
    s = S(1.2); s.box('altin', (1.8, 1.9, 1.5)); s.box('beyaz', (1.85, .06, 1.6), (0, .98, .05)); s.box('beyaz', (1.85, .06, 1.6), (0, -.98, .05)); [s.box('metal', (.06, .06, 1.9), (x * .9, y * .95, .1)) for x in (-1, 1) for y in (-1, 1)]; s.box('siyahmli', (1.6, 1.7, .25), (0, 0, .85)); [s.box('beyaz', (.12, .1, .22), (-.7 + .28 * i, .98, .95)) for i in range(6)]; s.thruster((0, 0, .98), .11); [s.thruster((x, .6, .98), .05) for x in (-.6, .6)]
    for d in (1, -1): _reflect(s, .85, (0, d * 1.75, -1.0), 180 - d * 24, (0, d * .95, -.5), 'rus_turuncu')
    s.box('gri', (.9, .8, .25), (0, 0, -.85)); [s.cyl('metal', .11, .4, (x, y, -1.1), r2=.05, seg=12) for x in (-.25, .25) for y in (-.2, .2)]; s.wings(1.7, 4.4, .9, 0, segs=5, yoke=.65, cs=.13); s.export('yamal200')
def _luch(name, W, R, wl, segs, body):                                   # Luch-5: iki yanda şemsiye çanak, sekizgen hizmet gövdesi
    s = S(1.4); w, d, h = body; s.box('altin', (w, d, h * .55), (0, 0, h * .2)); s.box('beyaz', (w * 1.02, d * .8, h * .45), (0, 0, h * .2)); s.box('siyahmli', (w * .85, d * .85, h * .4), (0, 0, -h * .27)); s.thruster((0, 0, h * .47), .15); _finish(s, w, d, h * .95)
    for q in (1, -1):
        c = Vector((0, q * (d / 2 + R * 1.02), -h * .35)); s.rod('karbon', (0, q * d * .45, -h * .2), c, .08, 8); T = s.M; s.M = _T(*c) @ _R(180, 'X'); s.dish(R, m='rus_ag', fd=.42, feed=False, seg=24); f = 4 * 2 * R * .42
        for i in range(24):
            a = i * PI / 12; pr = None
            for t in (.06, .5, 1): p = Vector((R * t * _cs(a)[0], R * t * _cs(a)[1], (R * t) ** 2 / f + .015)); pr is not None and s.rod('beyaz', pr, p, .018, 4); pr = p
        [s.rod('gri', (R * .35 * _cs(a)[0], R * .35 * _cs(a)[1], R * .08), (.1 * _cs(a)[0], .1 * _cs(a)[1], R * .78), .025, 5) for a in (0, 2.09, 4.19)]; s.cyl('beyaz', .16, .5, (0, 0, R * .8), seg=16); s.cyl('gri', .28, .25, (0, 0, 0)); s.M = T
    [s.cyl('beyaz', .1, .5, (x, y, -h * .6), seg=12) for x in (-.4, 0, .4) for y in (-.35, .35)]; s.dish(.38, (-w * .3, 0, -h * .66), (180, 0, 0)); s.wings(1.9, wl, w / 2, h * .2, segs=segs, yoke=1.3, cs=.15); s.export(name)
@tip
def luch5(): _luch('luch5', 16, 2.1, 5.8, 3, (1.8, 2.0, 2.8))            # açık ölçü 8,5 × 11,0 × 16,0 m
@tip
def luch5kh(): _luch('luch5kh', 16, 2.05, 5.6, 4, (2.2, 2.2, 4.6))        # Olimp-K 2: görünüşü açıklanmadı, GCAT: silindir, iki panel, iki çanak

# ==== Reşetnev Ekspress-1000 / 2000 ve benzeri yer eşzamanlı gövdeler ====
@tip
def ekspress_2000():                                                     # Ekspress-2000: ayna yüzlü uzun gövde, dört altın çanak, haç kanatlar
    s = S(1.8); _comsat(s, 2.1, 2.4, 4.6, 'gumus', 'ayna', 0, 'beyaz'); [s.box('beyaz', (1.9, .05, 2.0), (0, y * 1.23, -1.1)) for y in (-1, 1)]; s.box('gri', (.7, .8, .5), (-.5, .5, -2.6)); s.patches(6, 6, .6, .7, (-.5, .5, -2.88), .04, 'yama', 6); [s.dish(r, (x, y, -2.65), (180, 0, 0)) for x, y, r in ((.55, .5, .35), (.45, -.5, .42), (-.45, -.55, .3))]; [s.cyl('gri', .05, .3, (x, y, -2.5)) for x, y in ((.55, .5), (.45, -.5), (-.45, -.55))]
    for d in (1, -1):
        for x, r in ((-.62, 1.15), (.0, .0)): r and _reflect(s, r, (-1.0, d * 2.7, -1.2), 180 - d * 22, (-.6, d * 1.2, -.3), 'altin'); _reflect(s, .9, (1.05, d * 2.4, .1), 180 - d * 22, (.7, d * 1.2, .6), 'altin')
    _cruci(s, 1.05, 3.5, 2.7, 1.9, cell='hucre_koyu', back='karbon', cs=.2); s.export('ekspress_2000')
@tip
def yamal401():                                                          # Ekspress-2000 gövdesi, 35 m açıklık
    s = S(1.8); _comsat(s, 2.2, 2.3, 4.2, 'altin', 'ayna', 8); [_reflect(s, 1.35, (0, d * 2.75, -1.3), 180 - d * 24, (0, d * 1.1, -.1), 'karbon' if d < 0 else 'beyaz', seg=28) for d in (1, -1)]; s.box('siyahmli', (1.9, .06, 1.6), (0, -1.17, 1.0)); s.dish(.45, (0, 0, -2.5), (180, 0, 0)); _cruci(s, 1.1, 4.6, 2.9, 2.6, cell='hucre_koyu', back='karbon', cs=.22); s.export('yamal401')
@tip
def blagovest():                                                         # Blagovest: sarı örtülü gövde, büyük beyaz radyatör levhaları, haç kanatlar
    s = S(1.8); s.box('altin', (2.0, 1.7, 4.4)); [s.prism('beyaz', [(-1.05, -2.0), (-.7, -2.35), (.7, -2.35), (1.05, -2.0), (1.05, 2.0), (.7, 2.35), (-.7, 2.35), (-1.05, 2.0)], .08, (0, y * .95, 0), (90, 0, 0)) for y in (-1, 1)]; [s.box('metal', (.18, .06, .18), (x, y * 1.01, z)) for x in (-.4, .4) for z in (-.6, .6) for y in (-1, 1)]
    s.thruster((0, 0, 2.2), .18); _finish(s, 2.0, 1.7, 4.4); s.box('siyahmli', (1.6, 1.3, .2), (0, 0, -2.25)); [s.dish(r, (x, y, -2.75), (180 + tx, ty, 0)) for x, y, r, tx, ty in ((.55, .35, .42, 8, 0), (-.5, .4, .42, 0, 10), (-.1, -.45, .42, -10, 0))]; [s.cyl('gri', .05, .45, (x, y, -2.5)) for x, y in ((.55, .35), (-.5, .4), (-.1, -.45))]; _reflect(s, .75, (0, 1.95, -1.1), 160, (0, .95, -.4))
    _cruci(s, 1.0, 3.3, 2.6, 2.4, z=.2, cs=.2); s.export('blagovest')
@tip
def garpun():                                                            # Garpun: yayımlanan doğrulanmamış çizime göre; uzun boyunduruk, dörder levhalı kanat
    s = S(1.8); _comsat(s, 2.1, 2.1, 3.0, 'altin', 'beyaz', 4); s.box('gri', (1.2, 1.5, .5), (0, 0, 1.6)); s.dish(.75, (0, -.2, -2.2), (180, 0, 0)); s.cyl('gri', .12, .5, (0, -.2, -1.85)); [_reflect(s, .8, (d * .0, d * 1.9, -1.2), 180 - d * 20, (0, d * 1.05, -.6)) for d in (1, -1)]; s.wings(2.3, 9.4, 1.05, .3, segs=4, yoke=2.9, cs=.19); s.export('garpun')
@tip
def yamal601():                                                          # Yamal-601: Thales yük bölümü, beyaz radyatör yüzü, beşer levhalı kanat, dört beyaz çanak
    s = S(1.8); _comsat(s, 2.2, 2.2, 4.4, 'altin', 'gumus', 8, 'altin'); [s.box('beyaz', (2.5, .08, 4.3), (0, y * 1.15, 0)) for y in (-1, 1)]; [s.box('koyu', (.3, .05, .06), (x, y * 1.21, z)) for x in (-.6, 0, .6) for z in (-1.4, -.5, .5, 1.4) for y in (-1, 1)]
    [_reflect(s, r, (x, d * (1.35 + r), z), 180 - d * 24, (x * .8, d * 1.1, z + .7)) for d in (1, -1) for x, r, z in ((-1.0, 1.15, -1.5), (1.05, .85, -.7))]; s.dish(.4, (0, 0, -2.6), (180, 0, 0)); s.wings(2.5, 10.4, 1.1, 0, segs=5, yoke=2.0, cs=.19, cell='hucre_koyu', back='karbon'); s.export('yamal601')
@tip
def ekspress_1000n():                                                    # Ekspress-AMU3/AMU7, 80, 103: açık renk yüzlü kutu, iki yanda 2,4 m koyu çanaklar, üçer levhalı kanat
    s = S(1.5); _comsat(s, 1.7, 1.8, 2.9, 'altin', 'gumus', 6); s.box('gri', (1.75, 1.85, .7), (0, 0, 1.1)); [s.box('koyu', (.5, .5, .1), (x, y, -1.7)) for x, y in ((-.45, .45), (.45, -.5))]; [_reflect(s, r, (x, d * (1.05 + r), z), 180 - d * 24, (x * .6, d * .9, z + .8), 'karbon') for d in (1, -1) for x, r, z in ((.35, 1.15, -.9), (-1.25, .6, -.3))]; [s.rod('gri', (x, y, -1.5), (x, y, -2.0), .03) for x, y in ((.6, .5), (-.6, -.5))]; s.wings(2.0, 5.2, .85, .1, segs=3, yoke=1.35, cs=.17, cell='hucre_koyu', back='karbon'); s.export('ekspress_1000n')
@tip
def angosat2():                                                          # Angosat-2: üstte bir büyük, altta üç küçük koyu çanak
    s = S(1.5); _comsat(s, 1.7, 1.7, 2.7, 'altin', 'altin', 4); _reflect(s, 1.15, (0, 2.3, -1.0), 156, (0, .85, -.2), 'karbon'); [(s.dish(.62, (x, y, z), (204, 0, 0), m='karbon', fd=.5, feed=False), s.rod('gri', (x * .6, -.85, -.4), (x, y, z), .035)) for x, y, z in ((-.66, -1.75, -1.0), (.66, -1.75, -1.0), (0, -2.85, -.75))]; [s.box(m, (.4, .4, .3), (x, y, -1.55)) for m, x, y in (('gri', -.45, .4), ('koyu', .4, .45), ('gri', .4, -.4))]; s.rod('gri', (0, -.85, .2), (0, -2.85, -.7), .04); s.wings(1.9, 5.2, .85, .2, segs=3, yoke=1.3, cs=.16, cell='hucre_koyu', back='karbon'); s.export('angosat2')
@tip
def ekspress_am8():                                                      # Ekspress-AM8: fotoğrafta beyaz radyatörlü gövde, siyah hücreler; açılır çanaklar çizimden
    s = S(1.5); _comsat(s, 1.8, 1.9, 2.8, 'altin', 'gri', 5); [s.box('beyaz', (1.6, .05, 2.6), (0, y * .98, 0)) for y in (-1, 1)]; [_reflect(s, r, (x, d * (1.05 + r), -1.2), 180 - d * 22, (x * .8, d * .95, -.4)) for d, x, r in ((1, -.75, .8), (1, .85, .8), (-1, 0, .85))]; s.dish(.42, (.35, .3, -1.95), (180, 12, 0)); s.dish(.3, (-.5, -.4, -1.85), (180, 0, 0)); [s.cyl('gri', .05, .4, (x, y, -1.65)) for x, y in ((.35, .3), (-.5, -.4))]
    s.wings(2.0, 4.9, .9, 0, segs=3, yoke=1.6, cs=.16, cell='hucre_koyu', back='karbon'); s.export('ekspress_am8')
@tip
def ekspress_at():                                                       # Ekspress-AT1/AT2: üst üste fırlatılan hafif kutular
    s = S(1.5); _comsat(s, 1.6, 1.6, 2.4, 'siyahmli', 'ayna', 6); [_reflect(s, 1.0, (0, d * 2.0, -1.0), 180 - d * 24, (0, d * .8, -.2), 'karbon') for d in (1, -1)]; s.dish(.35, (.4, 0, -1.6), (180, 0, 0)); s.wings(1.9, 4.9, .8, .1, segs=3, yoke=1.7, cs=.16, cell='hucre_koyu', back='karbon'); s.export('ekspress_at')
@tip
def ekspress_1000h():                                                    # Yamal-300K, KazSat-3: Ekspress-1000N gövdesinin erken kullanımı
    s = S(1.4); _comsat(s, 1.6, 1.7, 2.6, 'altin', 'beyaz', 5); [_reflect(s, .85, (x, d * 1.75, -1.1), 180 - d * 22, (x * .8, d * .85, -.3)) for d, x in ((1, -.5), (-1, .5))]; _reflect(s, .45, (.75, 1.3, -1.35), 160, (.6, .85, -.8)); s.dish(.4, (0, 0, -1.7), (180, 0, 0)); s.wings(1.9, 3.9, .8, .1, segs=3, yoke=1.2, cs=.15); s.export('ekspress_1000h')
def _navant(s, z, R):                                                    # seyrüsefer anteni: iki halka sarmal eleman
    for r, n in ((R * .32, 4), (R, 8)): [s.cyl('beyaz', .05, .42, (r * _cs(6.283 * i / n)[0], r * _cs(6.283 * i / n)[1], z - .21), seg=10) for i in range(n)]
@tip
def glonass_k():                                                         # Glonass-K: açık gövde, nadirde anten halkası, uçta kurtarma anteni kolu, ikişer levhalı kanat
    s = S(1.0); s.box('altin', (.95, 1.3, 1.5)); s.box('beyaz', (.9, .04, 1.3), (0, .67, 0)); s.box('beyaz', (.9, .04, 1.3), (0, -.67, 0)); s.box('gri', (1.1, 2.2, .12), (0, 0, -.8)); _navant(s, -.86, .48); s.cyl('ayna', .16, .03, (0, .95, -.88)); s.rod('altin', (0, -1.05, -.8), (0, -1.5, -.95), .06, 8); s.box('altin', (.9, .2, .15), (0, -1.5, -.95)); s.cyl('anten', .1, .35, (0, 1.0, -1.05), r2=.04, seg=12); s.thruster((0, 0, .75), .09); [s.tracker((x, .4, .75), .06, (20, x * 60, 0)) for x in (-.3, .3)]
    s.wings(1.7, 1.55, .48, .15, segs=2, yoke=.5, cs=.12); s.export('glonass_k')
@tip
def glonass_k2():                                                        # Glonass-K2: uzun yassı sarı gövde (Y boyunca), ortada anten dizisi, V kollarda üçer levha
    s = S(1.2); s.box('altin', (1.1, 4.6, .9)); [s.box('koyu', (.05, 4.3, .7), (x * .56, 0, 0)) for x in (-1, 1)]; s.box('altin', (1.15, 4.7, .08), (0, 0, -.47)); _navant(s, -.5, .46); [s.cyl('yama', .06, .12, (x, y, -.57), seg=10) for x in (-.4, 0, .4) for y in (-1.0, -.8, .8, 1.0)]; s.box('koyu', (.75, .6, .3), (0, -1.55, -.6)); [s.box('koyu', (.2, .25, .4), (x, y, -.65)) for x in (-.4, .4) for y in (-2.1, -1.95)]; s.cyl('koyu', .22, .5, (.1, 1.55, -.7), (30, 0, 0), seg=16); s.tube('beyaz', .22, .1, (-.2, 2.0, -.85), (70, 0, 0), seg=20, th=.2); s.rod('gri', (-.2, 1.9, -.5), (-.2, 2.0, -.75), .03); s.thruster((0, 0, .45), .1); [s.tracker((x, 1.6, .45), .07, (20, x * 60, 0)) for x in (-.3, .3)]
    for d in (1, -1): s.rod('metal', (d * .55, 0, 0), (d * 1.3, 0, 0), .04); [s.rod('metal', (d * 1.3, 0, 0), (d * 2.2, y, 0), .035) for y in (-.85, .85)]; [_pan(s, .82, 2.5, (d * (2.62 + .9 * i), 0, 0), cs=.13) for i in range(3)]
    s.export('glonass_k2')
@tip
def eks_tundra():                                                        # EKS (Tundra): sarı kızılötesi teleskop, beyaz radyatörlü gövde, eğik kapaklar, üçer levhalı kanat
    s = S(1.2); s.box('rus_turuncu', (1.35, 1.5, 1.5), (0, 0, .5)); s.box('beyaz', (1.4, 1.2, 1.1), (0, 0, .4)); s.cyl('rus_turuncu', .62, .5, (0, .05, -.5), seg=24); s.lathe('rus_turuncu', [(.62, -.7), (.72, -.85), (.72, -1.45), (.6, -1.5)], (0, .05, 0), seg=28); s.tube('rus_turuncu', .72, .5, (0, .05, -1.5), (0, 0, 0), seg=28, th=.06); s.cyl('cam', .62, .03, (0, .05, -1.45), seg=28); s.box('beyaz', (1.0, .05, .5), (0, -.75, -1.2), (-12, 0, 0))
    [s.box('beyaz', (1.2, .04, .95), (0, y * 1.0, 1.35), (y * 28, 0, 0)) for y in (-1, 1)]; [s.box('beyaz', (.04, .9, .5), (x * .85, 0, 1.45), (0, -x * 20, 0)) for x in (-1, 1)]; s.dish(.42, (.35, -1.45, -.55), (180, 0, 0)); s.rod('gri', (.3, -.7, .0), (.35, -1.4, -.45), .035); s.thruster((0, 0, 1.25), .16); [s.cyl('gri', .06, .2, (x, .6, -.35), seg=10) for x in (-.5, .5)]; s.wings(1.5, 3.1, .7, .55, segs=3, yoke=1.25, cs=.09); s.export('eks_tundra')

# ==== küçük haberleşme uyduları ====
@tip
def rassvet2():                                                          # Rassvet-2 (120 kg): görünüşü açıklanmadı, GCAT: kutu, iki panel
    s = S(.6); s.box('gumus', (.85, 1.2, .5)); s.box('beyaz', (.75, .5, .05), (0, -.3, -.27)); s.box('beyaz', (.5, .4, .05), (0, .32, -.27)); s.patches(6, 4, .68, .44, (0, -.3, -.3), .035, 'anten'); s.box('koyu', (.3, .35, .16), (.2, .3, .32)); s.cyl('koyu', .1, .16, (-.25, -.35, .33)); s.thruster((0, .6, 0), .05, (-90, 0, 0)); s.tracker((-.25, .3, .25), .04, (20, -20, 0)); s.wings(.95, 1.75, .43, .15, segs=3, yoke=.3, cs=.08); s.export('rassvet2')
@tip
def rassvet3():                                                          # Rassvet-3 (370 kg): ayrılma görüntülerinde yassı, üst üste dizilen gövde; tek kanat
    s = S(1.0); s.box('gumus', (3.2, 1.9, .3)); s.box('beyaz', (3.0, 1.75, .06), (0, 0, .17)); [s.box('beyaz', (.8, .8, .06), (x, y, -.18)) for x in (-1.0, -.1) for y in (-.43, .43)]; [s.patches(5, 5, .72, .72, (x, y, -.215), .055, "anten", 6, .01) for x in (-1.0, -.1) for y in (-.43, .43)]; [s.dish(.22, (1.1, y, -.28), (180, 0, 0), fd=.35) for y in (-.45, .45)]; [s.cyl('altin', .1, .1, (x, y, 0), (90, 0, 0), seg=12) for x in (-1.3, 0, 1.3) for y in (-.96, .96)]
    [s.box('altin', (.35, .3, .16), (x, .5, .26)) for x in (-1.1, .2)]; s.box('koyu', (.5, .6, .14), (.8, -.3, .26)); s.thruster((-1.55, 0, .1), .08, (0, -90, 0)); [s.tracker((-.5, y, .18), .06, (y * 60, 0, 0)) for y in (-.5, .5)]; s.array(1.9, 6.1, (1.6, 0, .12), segs=8, yoke=.5, cs=.12, cell='hucre_koyu', back='karbon'); s.export('rassvet3')
@tip
def skif_d():                                                            # Skif-D: sarı eğik gövde, siyah kafes yan yüzler, ikişer kare panel (3,2 m), nadirde küçük antenler
    s = S(.5); s.prism('altin', [(-.41, .42), (.41, .42), (.41, -.12), (.2, -.44), (-.2, -.44), (-.41, -.12)], .72, rot=(90, 0, 0)); [s.box('hucre_koyu', (.02, .64, .48), (x * .415, 0, .14), bev=0, uv=14) for x in (-1, 1)]; s.box('gumus', (.5, .02, .4), (0, .365, .1))
    [(s.cyl('beyaz', .022, .11, (x, y, z - .05), seg=10), s.rod('beyaz', (x, y, z - .1), (x, y, z - .2), .006, 5)) for x, y, z in ((-.12, .2, -.44), (.12, .2, -.44), (0, -.05, -.44), (.12, -.25, -.44), (-.12, -.25, -.44), (.33, 0, -.26), (-.33, 0, -.26))]; s.cyl('beyaz', .04, .08, (0, -.1, .46), seg=12); s.tracker((.2, .1, .42), .04, (0, 30, 0))
    for d in (1, -1):
        for i in range(2): x = d * (.44 + .3 + .59 * i); s.box('beyaz', (.56, .72, .02), (x, 0, .38)); s.box('hucre', (.49, .64, .008), (x, 0, .394), bev=0, uv=10); s.box('beyaz', (.03, .09, .01), (x, 0, .4), bev=0); [s.box('gri', (.05, .04, .03), (d * (.43 + .59 * i), y * .3, .375)) for y in (-1, 1)]
    s.export('skif_d')
@tip
def marafon():                                                           # Marafon IoT: yassı kutu; görünüşü yayımlanmadı
    s = S(.35); s.box('gumus', (.68, .68, .24)); s.box('hucre', (.62, .62, .008), (0, 0, .125), bev=0, uv=10); s.bodycells((.68, .68, .24), faces='+x-x+y-y', cs=.035, inset=.1); s.box('beyaz', (.4, .4, .02), (-.08, 0, -.13)); s.patches(3, 3, .34, .34, (-.08, 0, -.145), .04, 'yama', 8, .008); [s.rod('metal', (.27, y, -.12), (.27, y, -.24), .005, 5) for y in (-.25, .25)]; s.cyl('cam', .03, .02, (.24, 0, -.125), seg=12); s.export('marafon')

# ==== kalanlar ====
@tip
def dx1():                                                               # DX-1: küçük kutu, yüzlerde hücre
    s = S(.15); s.box('altin', (.2, .2, .2)); s.bodycells((.2, .2, .2), faces='+x-x+y-y', cs=.03); s.box('metal', (.21, .21, .012), (0, 0, .1)); s.box('metal', (.21, .21, .012), (0, 0, -.1)); s.cyl('beyaz', .04, .02, (0, 0, -.115), seg=14); [s.rod('metal', (x * .08, x * .08, -.1), (x * .1, x * .1, -.16), .002, 5) for x in (-1, 1)]; s.export('dx1')
@tip
def kosmos_2523():                                                       # Kosmos-2523: yalnız ölçüsü bilinen küçük denetçi alt uydusu
    s = S(.25); s.box('siyahmli', (.4, .22, .24)); s.bodycells((.4, .22, .24), faces='+y-y', cs=.03); s.box('hucre', (.34, .18, .006), (0, 0, .123), bev=0, uv=14); s.tube('koyu', .06, .06, (.2, 0, 0), (0, 90, 0), th=.12, seg=16); s.cyl('cam', .05, .01, (.215, 0, 0), (0, 90, 0), seg=16); [s.thruster((-.2, y, z), .015, (0, -90, 0)) for y in (-.07, .07) for z in (-.07, .07)]; s.cyl('yama', .035, .01, (0, 0, -.125), seg=12); s.export('kosmos_2523')
@tip
def kosmos_alt():                                                        # Lotos-S1 alt uyduları (Kosmos-2566, 2571): yaklaşık 10 kg kutu
    s = S(.2); s.box('koyu', (.3, .2, .2)); s.bodycells((.3, .2, .2), faces='+x-x+y-y', cs=.03); s.box('metal', (.31, .21, .01), (0, 0, .1)); s.box('metal', (.31, .21, .01), (0, 0, -.1)); s.cyl('cam', .035, .02, (.08, 0, -.107), seg=14); s.box('yama', (.06, .06, .008), (-.07, 0, -.108)); s.export('kosmos_alt')
@tip
def kosmos_2590():                                                       # 14F166 alt uydusu: yarım metrelik kutu
    s = S(.35); s.box('siyahmli', (.5, .5, .5)); s.bodycells((.5, .5, .5), faces='+x-x+y-y', cs=.045, inset=.08); s.box('beyaz', (.4, .4, .02), (0, 0, .255)); s.tube('koyu', .11, .08, (0, 0, -.28), th=.1, seg=18); s.cyl('cam', .1, .01, (0, 0, -.27), seg=18); [s.thruster((x * .18, y * .18, .26), .025) for x in (-1, 1) for y in (-1, 1)]; s.cyl('yama', .05, .02, (.17, .17, -.255), seg=12); s.export('kosmos_2590')
def _flared(s, body, skirt):                                             # yukarı doğru genişleyen gövde (GCAT "Flared cyl")
    s.lathe(body, [(0, 1.95), (.75, 1.95), (.8, 1.8), (.8, -.4), (1.0, -1.7), (0, -1.7)], seg=36); [s.tube(skirt, r, .1, (0, 0, z), seg=36, th=.06) for r, z in ((.82, 1.8), (.82, .7), (.82, -.4), (1.02, -1.68))]
@tip
def angara_gvm():                                                        # Angara-A5 deneme yükü: donuk kütle, alt etekli silindir
    s = S(1.1); _flared(s, 'metal', 'gri'); [s.rod('gri', (.82 * _cs(a)[0], .82 * _cs(a)[1], 1.8), (.82 * _cs(a)[0], .82 * _cs(a)[1], -.4), .03) for a in np.arange(0, 6.2, PI / 4)]; s.tube('gri', .6, .25, (0, 0, -1.85), seg=32, th=.1); [s.box('beyaz', (.4, .3, .3), (.5 * x, 0, 2.05)) for x in (-1, 1)]; s.rod('metal', (0, .3, 1.95), (0, .3, 2.2), .012); s.export('angara_gvm')
@tip
def kosmos_2589():                                                       # Kosmos-2589 (14F166): yalnız GCAT biçimi
    s = S(1.1); _flared(s, 'gumus', 'gri'); [s.box('hucre', (.02, .52, 1.7), (.83 * _cs(math.radians(a))[0], .83 * _cs(math.radians(a))[1], .15 + .55), (0, 0, a), bev=0, uv=5) for a in range(0, 360, 45)]; s.cyl('siyahmli', .9, .1, (0, 0, -1.72), seg=32); s.dish(.5, (0, 0, -1.8), (180, 0, 0)); s.thruster((0, 0, 1.95), .2); [s.thruster((.6 * _cs(a)[0], .6 * _cs(a)[1], 1.95), .06) for a in (.8, 2.35, 3.9, 5.5)]; s.export('kosmos_2589')
@tip
def fregat():                                                            # Fregat: çember üzerinde altı kaynaklı küre, ikisi aygıt kabı; ortada S5.92 motoru
    s = S(.9); R = 1.0
    for k in range(6): c, q = _cs(k * PI / 3); s.sphere('metal', .66, (R * c, R * q, 0), 28); s.cyl('gri', .13, .05, (R * c, R * q, .65), seg=14); s.tube('gri', .36, .03, (R * c, R * q, .55), seg=20, th=.08)
    for k in range(6): c, q = _cs(k * PI / 3 + PI / 6); s.rod('gri', (1.0 * c, 1.0 * q, -.75), (1.2 * c, 1.2 * q, .75), .035); s.sphere('gumus', .17, (1.42 * c, 1.42 * q, -.2), 12)
    s.tube('gri', 1.22, .07, (0, 0, .78), seg=36, th=.05); s.tube('gri', .95, .06, (0, 0, -.72), seg=36, th=.05)
    for k in range(4): c, q = _cs(k * PI / 2 + PI / 4 + .26); s.rod('gri', (1.45 * c, 1.45 * q, .3), (1.6 * c, 1.6 * q, .7), .03); s.box('gri', (.16, .16, .12), (1.6 * c, 1.6 * q, .72)); [s.thruster((1.6 * c + .06 * e * q, 1.6 * q - .06 * e * c, .76), .03) for e in (-1, 1)]
    s.box('altin', (.55, .55, .4), (0, 0, .45)); s.cyl('koyu', .25, .5, (0, 0, -.2)); s.lathe('koyu', [(.1, -.4), (.14, -.55), (.26, -.75), (.32, -.95), (.3, -.95), (.22, -.75), (.08, -.5)], seg=24); s.export('fregat')
@tip
def blok_i():                                                            # Soyuz-2.1b üçüncü kademesi (Blok-I): 2,66 m çap, dört yanma odalı RD-0124
    s = S(1.3); s.lathe('beyaz', [(0, 3.0), (.9, 2.95), (1.33, 2.7), (1.33, -1.6), (1.33, -2.5), (1.25, -2.5), (1.25, -1.9), (0, -1.9)], seg=44); [s.tube('gri', 1.345, .08, (0, 0, z), seg=44, th=.03) for z in (2.65, 1.0, .3, -1.0, -2.45)]; s.tube('rus_turuncu', 1.34, .6, (0, 0, .65), seg=44, th=.02); s.tube('gri', 1.1, .35, (0, 0, 3.0), seg=36, th=.05); s.box('gri', (.12, .2, 4.6), (0, -1.38, .2))
    for x in (-1, 1):
        for y in (-1, 1): s.lathe('koyu', [(.08, -1.95), (.12, -2.2), (.32, -2.75), (.42, -3.35), (.4, -3.35), (.28, -2.75), (.05, -2.2)], (x * .5, y * .5, 0), seg=20)
    s.cyl('metal', .3, .5, (0, 0, -2.15)); [s.sphere('gumus', .2, (.95 * _cs(a)[0], .95 * _cs(a)[1], -2.1), 12) for a in (0, PI / 2, PI, 4.71)]; s.export('blok_i')
@tip
def koen_stilsat():                                                      # Stilsat (KOEN): altıgen gövde, üç açılır kanat (GCAT)
    s = S(1.0); s.cyl('altin', .5, 2.0, (0, 0, .2), seg=6); s.cyl('beyaz', .46, .05, (0, 0, 1.23), seg=6); [s.box('beyaz', (.03, .4, 1.3), (.445 * _cs(math.radians(a))[0], .445 * _cs(math.radians(a))[1], 0), (0, 0, a)) for a in (90, 210, 330)]; s.tube('siyahmli', .4, .9, (0, 0, -1.2), th=.06, seg=28); s.cyl('cam', .36, .03, (0, 0, -.95), seg=28); s.cyl('ayna', .1, .03, (0, 0, -1.3), seg=14); s.thruster((0, 0, 1.25), .08); [s.tracker((.25 * _cs(a)[0], .25 * _cs(a)[1], 1.25), .06, (0, 30, math.degrees(a))) for a in (.5, 3.6)]; s.dish(.14, (.5, .3, -.95), (180, 0, 0))
    for k in range(3): s.M = _R(k * 120 + 30, 'Z'); s.array(.95, 3.9, (.43, 0, .95), segs=4, yoke=.35, cs=.09)
    s.M = Matrix.Identity(4); s.export('koen_stilsat')
@tip
def kinosputnik():                                                       # Kinosputnik (Pallada gövdesi): 2 m kutu; görünüşü bilinmiyor
    s = S(.8); s.box('gumus', (.9, .9, 1.7), (0, 0, .1)); s.bodycells((.9, .9, 1.7), (0, 0, .1), '+x-x+y', cs=.07); s.box('beyaz', (.7, .03, 1.2), (0, -.46, .2)); s.tube('koyu', .26, .22, (-.12, 0, -.85), th=.1); s.cyl('cam', .23, .02, (-.12, 0, -.82)); s.cyl('koyu', .09, .16, (.28, .2, -.82), seg=16); s.cyl('beyaz', .07, .06, (.28, -.22, -.78), seg=14); s.thruster((0, 0, .95), .07); [s.tracker((x, .25, .95), .05, (20, x * 90, 0)) for x in (-.25, .25)]; s.export('kinosputnik')
@tip
def jamejam1():                                                          # Jam-e Jam 1 (İran): yarım metrelik kutu, iki panel
    s = S(.5); s.box('altin', (.5, .5, .5)); s.box('beyaz', (.4, .02, .4), (0, .26, 0)); s.box('ayna', (.4, .02, .4), (0, -.26, 0)); s.dish(.2, (0, 0, -.36), (180, 0, 0)); s.cyl('gri', .04, .1, (0, 0, -.29)); s.thruster((0, 0, .25), .06); s.tracker((.15, .12, .25), .035, (0, 30, 0)); s.wings(.5, .62, .25, .05, segs=2, yoke=.13, cs=.06); s.export('jamejam1')
