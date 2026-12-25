# lookstar19 uydu tasarımları, grup: kucuk2. tools/uydu_tipleri.py tarafından çalıştırılır (S, tip, math, Matrix … oradan gelir).
from contextlib import contextmanager
MATS['kucuk2_turuncu'] = ((0.62, 0.27, 0.06), 0.1, 0.5, None); MATS['kucuk2_mavicam'] = ((0.02, 0.07, 0.35), 0.3, 0.1, None); MATS['kucuk2_ahsap'] = ((0.52, 0.42, 0.22), 0.1, 0.6, None); MATS['kucuk2_sari'] = ((0.72, 0.60, 0.22), 0.1, 0.55, None); MATS['kucuk2_yesil'] = ((0.70, 0.71, 0.73), 0.4, 0.34, 'foil'); MATS['kucuk2_mor'] = ((0.06, 0.06, 0.07), 0.2, 0.45, None); MATS['kucuk2_kirmizi'] = ((0.5, 0.05, 0.03), 0.1, 0.5, None); MATS['kucuk2_agaltin'] = ((0.60, 0.42, 0.12), 0.4, 0.45, None); MATS['kucuk2_altinkoyu'] = ((0.42, 0.29, 0.08), 0.35, 0.45, None)

# ---- yardımcılar ----
@contextmanager
def at(s, loc=(0, 0, 0), rot=(0, 0, 0)):                              # geçici yerel çerçeve
    T = s.M; s.M = T @ Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    try: yield s
    finally: s.M = T
# yüz çerçeveleri: yerel +Z o yüzün dış normali
YUZ = {'+z': (0, 0, 0), '-z': (180, 0, 0), '+x': (0, 90, 0), '-x': (0, -90, 0), '+y': (-90, 0, 0), '-y': (90, 0, 0)}
def kam(s, r, h, cam='cam', kovan='koyu', seg=20):                    # yerel z=0'a oturan kovan + mercek (ağız +Z)
    s.tube(kovan, r, h, (0, 0, h / 2), seg=seg, th=.12); s.cyl(cam, r * .9, h * .12, (0, 0, h * .55), seg=seg)
def cubuk(s, m, L, r=.004, taban=.012): s.cyl(m, taban, taban * 2.5, (0, 0, taban), r2=taban * .5, seg=8); s.cyl(m, r, L, (0, 0, L / 2), seg=6)
def sarmal(s, r, h, seg=12): s.cyl('gri', r, h * .5, (0, 0, h * .25), r2=r * .3, seg=seg); s.cyl('anten', r * .28, h * .6, (0, 0, h * .7), seg=8)   # QFH: koni taban + ince sarmal çubuk
def huc(s, w, h, loc=(0, 0, 0), cs=.05, cell='hucre', t=.004): s.box(cell, (w, h, t), loc, bev=0, uv=1 / (cs * 2))
def kose(s, sx, sy, sz, m='metal', t=.02): [s.box(m, (t, t, sz), (a * (sx - t * .6) / 2, b * (sy - t * .6) / 2, 0), bev=0) for a in (-1, 1) for b in (-1, 1)]
def cokgen(n, r, a0=0): return [(r * math.cos(math.radians(a0 + 360 * i / n)), r * math.sin(math.radians(a0 + 360 * i / n))) for i in range(n)]

def kanat(s, w, l, x0, y=0, z=0, yuz='+z', **k):                      # simetrik iki kanat; hücre yüzü +z, +y ya da -y (iki tarafta aynı yöne)
    for d in (1, -1): s.array(w, l, (d * x0, y, z), d, rot={'+z': 0, '-y': 90 * d, '+y': -90 * d, '-z': 180}[yuz], **k)
def radyal(s, w, l, r, acilar, z, **k):                               # gövde çevresinde ışınsal, hücresi başucuna bakan paneller
    for a in acilar:
        with at(s, (0, 0, 0), (0, 0, a)): s.array(w, l, (r, 0, z), 1, **k)

# ==== Japonya ====
@tip
def sds_4():                                                        # 0,5 × 0,5 × 0,45 m; başucu kenarına menteşeli iki kare panel
    s = S(.5); s.box('altin', (.5, .5, .45)); [s.box('arka', (.02, .46, .02), (d * .26, 0, .22), bev=0) for d in (1, -1)]; s.wings(.46, .43, .27, .225, segs=1, cs=.045, cell='hucre_koyu', t=.012)
    [huc(s, .19, .15, (x, y, .228), .045, 'hucre_koyu') for x in (-.12, .12) for y in (-.16, .16)]; s.box('beyaz', (.12, .09, .012), (.03, 0, .228)); s.box('bakir', (.09, .1, .01), (-.13, 0, .228))
    with at(s, (0, -.25, 0), YUZ['-y']): s.box('ayna', (.2, .26, .012), (-.1, -.05, 0)); s.box('beyaz', (.07, .07, .03), (-.12, .05, .01)); s.box('beyaz', (.07, .07, .03), (-.02, .05, .01)); s.rod('gri', (.05, .08, .01), (.18, -.02, .03), .012); s.rod('gri', (.18, -.02, .03), (.23, -.3, .1), .01)
    with at(s, (.1, .1, -.225), YUZ['-z']): kam(s, .05, .05); s.box('beyaz', (.1, .1, .015), (-.2, .15, 0)); s.cyl('metal', .12, .02, (-.1, .02, .01))
    s.export('sds_4')
@tip
def wnisat_1():                                                     # 27 cm küp, dört köşede eğik çubuk anten, açılır kol
    s = S(.27); a = .27; s.box('kucuk2_ahsap', (a * .96, a * .96, a * .96)); kose(s, a, a, a, 'metal', .016); [s.box('metal', (a, .016, .016), (0, y * .127, z * .127), bev=0) for y in (-1, 1) for z in (-1, 1)]; [s.box('metal', (.016, a, .016), (x * .127, 0, z * .127), bev=0) for x in (-1, 1) for z in (-1, 1)]
    for f in ('+x', '-x', '+y', '-y', '+z'):
        with at(s, tuple(v * .131 for v in {'+x': (1, 0, 0), '-x': (-1, 0, 0), '+y': (0, 1, 0), '-y': (0, -1, 0), '+z': (0, 0, 1)}[f]), YUZ[f]): [huc(s, .2, .085, (0, d * .05 , 0), .035, 'hucre_koyu', .006) if f != '+z' else huc(s, .085, .2, (d * .05, 0, 0), .035, 'hucre_koyu', .006) for d in (-1, 1)]
    for x in (-1, 1):
        for y in (-1, 1):
            with at(s, (x * .128, y * .128, .125), (-y * 38, x * 38, 0)): s.cyl('gri', .009, .03, (0, 0, .012), seg=8); cubuk(s, 'anten', .17, .0022, .006)
    with at(s, (0, 0, .135)): cubuk(s, 'anten', .13, .0022, .008)
    with at(s, (0, 0, -.13), YUZ['-z']): [s.cyl('cam', .022, .012, (x, y, 0), seg=16) for x, y in ((-.06, .05), (.06, .05), (0, -.06))]
    s.box('karbon', (.03, .2, .004), (.09, -.23, -.12), bev=0); s.box('metal', (.035, .02, .015), (.09, -.135, -.12)); s.cyl('cam', .018, .006, (-.03, -.134, -.09), (90, 0, 0), seg=14); s.export('wnisat_1')
@tip
def socrates():                                                     # 496 × 495 × 485 mm, altın folyo; aynı yüze menteşeli iki kare panel
    s = S(.5); s.box('altin', (.496, .485, .495)); s.wings(.48, .43, .262, .2475, segs=1, cs=.05, cell='hucre_koyu', t=.012); [s.box('metal', (.05, .04, .02), (d * .265, y, .235), bev=0) for d in (1, -1) for y in (-.18, .18)]
    huc(s, .17, .44, (.14, 0, .25), .045, 'hucre_koyu'); s.cyl('ayna', .05, .012, (-.05, .03, .25)); s.cyl('yama', .03, .02, (-.05, .03, .25)); [s.box('beyaz', (.05, .05, .012), (-.18, y, .25)) for y in (-.05, .1)]
    with at(s, (0, 0, -.2475), YUZ['-z']): kam(s, .07, .07); s.cyl('gri', .06, .05, (.15, .12, .02)); s.sphere('koyu', .045, (.15, .12, .06), 14); s.box('beyaz', (.11, .11, .015), (-.15, -.13, 0))
    with at(s, (0, .2425, 0), YUZ['+y']): s.cyl('koyu', .035, .05, (0, 0, .025), seg=16); s.cyl('metal', .045, .02, (0, 0, .01), seg=16)
    with at(s, (-.248, 0, .02), YUZ['-x']): s.cyl('koyu', .06, .01, (0, 0, .002), seg=20)
    with at(s, (.1, -.2425, 0), YUZ['-y']): s.box('ayna', (.2, .3, .01)); s.tracker((-.2, .1, 0), .022, (0, 0, 0))
    s.export('socrates')

# ==== Kore ====
@tip
def stsat_3():                                                      # gövde 0,665 × 0,551 × 0,830 m; yeşil yük yüzü nadirde (MIRIS, X bandı, COMIS, yardımcı panel), kanatlar karşı yüzün kenarlarında
    s = S(.8); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); s.box('kucuk2_sari', (.64, .55, .8)); s.box('kucuk2_yesil', (.655, .02, .82), (0, -.28, 0)); kanat(s, .78, .58, .36, .25, 0, '+y', segs=1, cs=.07, t=.015); [s.box('metal', (.06, .05, .05), (d * .34, .23, z), bev=0) for d in (1, -1) for z in (-.28, .28)]
    with at(s, (0, -.29, 0), YUZ['-y']):
        s.box('beyaz', (.2, .72, .012), (-.17, 0, .004)); huc(s, .16, .67, (-.17, 0, .012), .05); kam(s, .075, .1, 'kucuk2_mavicam', 'metal'); s.box('kucuk2_sari', (.15, .15, .03), (.21, .24, .015)); s.box('beyaz', (.12, .12, .02), (.21, .24, .04))
        with at(s, (.17, -.24, 0)): kam(s, .04, .11, kovan='kucuk2_turuncu')
    for d in (1, -1):
        with at(s, (d * .32, 0, 0), YUZ['+x' if d > 0 else '-x']): s.box('ayna', (.24, .16, .01), (.2 * d, -.05, 0)); s.cyl('kucuk2_turuncu', .045, .06, (-.12 * d, .1, .03), seg=16)
    with at(s, (0, 0, .4)): s.box('bakir', (.22, .2, .012), (.17, .05, 0)); s.cyl('kucuk2_mavicam', .06, .02, (.17, .05, .008), seg=20); s.cyl('kucuk2_turuncu', .045, .05, (-.24, .1, .025), seg=16); [s.box('kucuk2_yesil', (.08, .08, .07), (x, y, .035)) for x, y in ((-.22, .2), (-.02, -.2))]
    s.tube('metal', .2, .06, (0, 0, -.42), seg=28); s.export('stsat_3')

# ==== UTIAS/SFL ====
@tip
def nemo():                                                         # NorSat-3: gövde 0,44 × 0,27 × 0,2 m, altında 0,62 × 0,56 m panel/radar dizisi
    s = S(.4); s.box('metal', (.42, .19, .22), (0, 0, 0)); s.box('gri', (.44, .2, .012), (0, 0, .1)); s.box('beyaz', (.62, .56, .012), (0, 0, -.2)); [s.box('metal', (.6, .02, .025), (0, y, -.18), bev=0) for y in (-.1, .1)]; [s.box('metal', (.02, .02, .08), (x, y, -.14), bev=0) for x in (-.18, .18) for y in (-.085, .085)]
    [s.box('yesil', (.2, .2, .006), (x - .05, y, -.209), bev=0) for x in (-.115, .115) for y in (-.13, .13)]; huc(s, .09, .3, (.24, 0, -.209), .035, 'hucre_koyu')
    [huc(s, .15, .24, (x, y, -.192), .035, 'hucre_koyu') for x in (-.22, .22) for y in (-.14, .14)]; [huc(s, .1, .1, (0, y, -.192), .035, 'hucre_koyu') for y in (-.2, .2)]
    s.bodycells((.42, .19, .22), faces='+x-x+y-y', cs=.035, cell='hucre_koyu', inset=.1); s.box('kucuk2_ahsap', (.41, .18, .006), (0, 0, .11), bev=0); huc(s, .15, .15, (-.02, 0, .115), .035, 'hucre_koyu'); s.cyl('beyaz', .035, .015, (.17, 0, .12), seg=16); s.box('beyaz', (.05, .05, .01), (.1, .05, .116)); s.box('beyaz', (.05, .05, .01), (.1, -.05, .116)); s.tracker((-.17, -.05, .115), .02, (35, -35, 0))
    with at(s, (-.19, .06, .11)): cubuk(s, 'anten', .4, .003, .012)
    with at(s, (-.2, .08, .1), (0, -90, 25)): cubuk(s, 'anten', .3, .003, .012)
    s.export('nemo')
@tip
def nemo_hd():                                                      # sekizgen gövde 600 × 600 × 300 mm, güneş yüzü tam hücre
    s = S(.5); s.M = Matrix.Rotation(math.pi, 4, 'Z'); s.prism('metal', cokgen(8, .325, 22.5), .3); s.prism('gri', cokgen(8, .335, 22.5), .015, (0, 0, .155)); s.prism('hucre_koyu', cokgen(8, .322, 22.5), .008, (0, 0, .166))
    for i in range(8):
        with at(s, (0, 0, 0), (0, 0, 45 * i)):
            with at(s, (.302, 0, 0), (90, 0, 90)):
                if i % 2 == 0: huc(s, .15, .2, (0, -.02, 0), .04, 'hucre_koyu'); s.box('gri', (.17, .22, .004), (0, -.02, -.002), bev=0)
                elif i == 1: kam(s, .088, .06, 'kucuk2_mavicam', seg=28); s.box('beyaz', (.08, .06, .05), (0, .12, .025))
                elif i == 3: s.box('beyaz', (.1, .1, .04), (0, -.06, .02), (15, 0, 0)); s.cyl('koyu', .02, .03, (.05, .08, .01), seg=12)
                elif i == 5: s.box('kucuk2_ahsap', (.12, .12, .01)); s.cyl('metal', .03, .03, (0, 0, .015), seg=12)
                else: s.box('gri', (.12, .18, .008))
    s.cyl('beyaz', .17, .05, (0, 0, -.17), seg=32); s.tube('metal', .18, .03, (0, 0, -.18), seg=32); [s.tracker((x, 0, -.19), .028, (180 , x * 500, 0)) for x in (-.05, .05)]
    for i in range(3): 
        with at(s, (0, 0, -.152), (0, 0, 60 + 120 * i)): huc(s, .13, .06, (0, .24, 0), .035, 'hucre_koyu')
    for a in (20, 110, 200, 290):
        with at(s, (.29 * math.cos(math.radians(a)), .29 * math.sin(math.radians(a)), .14), (0, 65, a)): cubuk(s, 'anten', .17, .002, .007)
    s.export('nemo_hd')

# ==== Diwata, Kent Ridge, VELOX ====
@tip
def diwata_2():                                                     # 0,5 m küp; başucu kenarlarında köşeleri kesik iki kanat, katlanır çubuk antenler
    s = S(.5); s.box('gumus', (.5, .5, .48)); s.box('kucuk2_ahsap', (.51, .03, .5), (0, -.245, 0)); s.box('kucuk2_ahsap', (.51, .51, .015), (0, 0, .245)); W = [(-.0, -.25), (.42, -.25), (.5, -.17), (.5, .17), (.42, .25), (0, .25)]
    for d in (1, -1):
        with at(s, (d * .26, 0, .25), (0, 0, 0 if d > 0 else 180)): s.prism('arka', W, .012); [huc(s, .1 , (.46 if i < 3 else .3), (.06 + i * .113, 0, .009), .05) for i in range(4)]
    [huc(s, .15, .13, (x, y, .256), .05) for x in (-.14, .14) for y in (-.15, .15)]; [s.cyl('metal', .035, .03, (x, y, .265), seg=16) for x, y in ((-.02, 0), (.02, -.2))]; [huc(s, .1, .13, (x, 0, .256), .05) for x in (-.17, .17)]
    with at(s, (0, -.262, 0), YUZ['-y']): [huc(s, .44, .085, (0, y, 0), .05) for y in (-.19, -.08, .03)]; [s.cyl('gri', .05, .02, (x, .17, 0), seg=20) for x in (-.17, .17)]; [s.cyl('ayna', .038, .025, (x, .17, 0), seg=20) for x in (-.17, .17)]
    with at(s, (.05, 0, -.24), YUZ['-z']): kam(s, .08, .06); [s.cyl('koyu', .025, .06, (x, y, .03), seg=14) for x, y in ((-.18, .12), (-.18, .02), (-.12, -.12))]; s.cyl('beyaz', .05, .02, (-.05, .17, .01), seg=20)
    [s.box('kucuk2_ahsap', (.08, .05, .02), (x, -.15, -.25), bev=0) for x in (-.18, .1)]
    [s.rod('gri', (d * .25, .2, .0), (d * .62, .24, .05), .004) for d in (1, -1)]; [s.cyl('gri', .012, .05, (d * .26, .2, 0), (0, 90, 0), seg=8) for d in (1, -1)]; s.export('diwata_2')
@tip
def kent_ridge_1():                                                 # 575 × 572 × 384 mm siyah kutu, gövdeye yapışık üç panel
    s = S(.5); s.box('koyu', (.575, .572, .384)); huc(s, .24, .54, (-.15, 0, .194), .045); s.cyl('beyaz', .045, .02, (.05, .0, .2), seg=24); s.cyl('koyu', .055, .02, (.18, .12, .195), seg=24); s.cyl('ayna', .04, .02, (.08, .17, .195), seg=20)
    s.bodycells((.575, .572, .384), faces='+x-x', cs=.045, inset=.09)
    with at(s, (0, -.286, 0), YUZ['-y']):
        s.box('metal', (.14, .13, .015), (-.1, .06, 0)); [s.cyl('kucuk2_sari', .022, .07, (-.1 + x, .06 + y, .035), seg=16) for x in (-.033, .033) for y in (-.033, .033)]
        with at(s, (-.21, 0, 0)): kam(s, .055, .06)
        for x in (.08, .2): s.cyl('metal', .042, .012, (x, -.05, 0), seg=20); s.cyl('kucuk2_mavicam', .034, .016, (x, -.05, 0), seg=20)
    with at(s, (0, 0, -.192), YUZ['-z']): s.box('ayna', (.3, .3, .01), (.08, .08, 0)); s.box('beyaz', (.1, .1, .015), (-.2, -.2, 0)); s.cyl('metal', .13, .02, (0, 0, 0))
    with at(s, (-.26, -.26, .19), (15, -15, 0)): s.box('metal', (.04, .04, .02)); cubuk(s, 'anten', .22, .003, .012)
    with at(s, (.18, -.05, .2), (0, 60, 90)): cubuk(s, 'anten', .1, .003, .012)
    s.export('kent_ridge_1')
@tip
def velox_c1():                                                     # 61,5 × 60,8 × 84,8 cm; gövdeye yapışık bir, menteşeli iki panel; GPS örtülme antenleri
    s = S(.7); s.box('gumus', (.6, .55, .8)); [s.box('kucuk2_sari', (.03, .03, .83), (x, y, 0)) for x in (-.3, .3) for y in (-.275, .275)]; kanat(s, .8, .57, .34, .275, 0, '+y', segs=1, cs=.07, cell='hucre_koyu', back='karbon', t=.015); [s.box('metal', (.07, .04, .05), (d * .33, .27, z), bev=0) for d in (1, -1) for z in (-.25, .25)]
    with at(s, (0, .282, 0), YUZ['+y']): huc(s, .54, .76, (0, 0, 0), .07, 'hucre_koyu')
    with at(s, (0, -.276, 0), YUZ['-y']): s.box('ayna', (.5, .36, .01), (0, .2, 0)); s.box('gri', (.24, .14, .03), (-.13, -.12, .01)); s.box('gri', (.24, .14, .03), (.13, -.12, .01)); s.box('kucuk2_ahsap', (.5, .1, .04), (0, -.29, .02))
    with at(s, (-.301, 0, 0), YUZ['-x']): s.box('kucuk2_ahsap', (.36, .48, .01), (.2, 0, 0)); s.cyl('beyaz', .06, .04, (-.15, 0, .02), seg=20); s.box('koyu', (.1, .08, .05), (-.28, .15, .02))
    with at(s, (0, 0, .4)): s.box('metal', (.58, .53, .02)); s.tube('kucuk2_sari', .08, .16, (.17, .1, .08), (0, 25, 0)); s.tube('kucuk2_sari', .075, .16, (-.12, .15, .08), (0, -15, 0)); [s.cyl('kucuk2_mavicam', .035, .04, (x, y, .03), seg=14) for x, y in ((-.05, 0), (.05, -.12))]; [s.box('kucuk2_turuncu', (.08, .06, .04), (x, y, .03)) for x, y in ((-.16, 0), (.03, .03))]; s.cyl('kucuk2_sari', .05, .07, (-.1, -.2, .04), r2=.025, seg=16); s.box('koyu', (.12, .1, .04), (-.2, -.13, .03))
    with at(s, (0, 0, -.4), YUZ['-z']): s.cyl('metal', .2, .04, (0, 0, .02), seg=28); s.box('beyaz', (.12, .12, .02), (.2, .17, 0)); s.sphere('beyaz', .04, (-.2, .15, .03), 12)
    s.export('velox_c1')

# ==== SSTL ====
def _sstl100(s, yuzler, a=(.63, .66, .62), kubbe=True):               # SSTL-100: nadirde altı mercekli SLIM6, köşelerde X ve S bandı antenleri
    X, Y, Z = a; s.box('gumus', (X * .97, Y * .97, Z * .98)); s.box('metal', (X, Y, .025), (0, 0, -Z / 2)); s.box('metal', (X, Y, .02), (0, 0, Z / 2))
    for f in yuzler:
        w = (Y if f[1] == 'x' else X); e = X / 2 if f[1] == 'x' else Y / 2; sg = 1 if f[0] == '+' else -1; v = (sg * e, 0, 0) if f[1] == 'x' else (0, sg * e, 0)
        with at(s, v, YUZ[f]):
            L = (Z, w) if f[1] == 'x' else (w, Z); s.box('kucuk2_turuncu', (L[0] * .97, L[1] * .97, .012)); huc(s, L[0] * (.95 if f[1] == 'x' else .88), L[1] * (.88 if f[1] == 'x' else .95), (0, 0, .008), .035)
            [s.box('kucuk2_turuncu', (.035, .035, .004), (x * L[0], y * L[1], .012), bev=0) for x, y in ((-.18, -.3), (.2, -.32), (-.2, .3), (.16, .28))]
    with at(s, (0, 0, -Z / 2), YUZ['-z']):
        s.box('koyu', (.34, .27, .03), (0, 0, .0)); [s.tube('beyaz', .045, .13, (x, y, .05), (0, x * 60, 0), seg=16) for x in (-.1, 0, .1) for y in (-.06, .06)]; [s.cyl('kucuk2_mavicam', .038, .01, (x, y, .08), (0, x * 60, 0), seg=14) for x in (-.1, 0, .1) for y in (-.06, .06)]
        [s.cyl('yama', .04, .02, (d * .25, d * .26, .02), seg=16) for d in (1, -1)]
        with at(s, (.24, -.26, .012)): sarmal(s, .05, .24)
        with at(s, (-.24, .26, .012)): s.cyl('koyu', .035, .03, (0, 0, .015), seg=12); s.cyl('koyu', .032, .12, (0, 0, .08), r2=.014, seg=12)
    with at(s, (0, 0, Z / 2)): s.tube('kucuk2_sari', .15, .05, (0, 0, .03), seg=28, th=.25); [s.box('kucuk2_turuncu', (.06, .05, .05), (.08 * x, .08 * y, .05), (y * 30, -x * 30, 0)) for x in (-1, 1) for y in (-1, 1)]; s.thruster((.22, 0, .01), .015)
@tip
def deimos_1(): s = S(.6); _sstl100(s, ('+x', '-x', '+y', '-y')); s.export('deimos_1')
@tip
def uk_dmc_2():                                                     # Deimos-1'in eşi; dördüncü yüzde alt kenara menteşeli açılır panel
    s = S(.6); _sstl100(s, ('+x', '-x', '+y')); s.box('gumus', (.56, .012, .5), (0, -.325, 0))
    with at(s, (0, -.335, .29)): s.box('arka', (.62, .6, .015), (0, -.31, 0), bev=0); huc(s, .58, .56, (0, -.31, .01), .035); [s.box('metal', (.05, .05, .03), (x, -.01, 0)) for x in (-.2, .2)]
    s.tracker((.2, -.33, -.2), .03, (90, 0, 0)); s.export('uk_dmc_2')
@tip
def nigeriasat_x():                                                 # iki yüzde panel, iki yüz çıplak; yıldızizler yan yüzde
    s = S(.6); _sstl100(s, ('-x', '+y'), (.6, .6, .6)); s.box('gri', (.56, .01, .54), (0, -.298, 0)); s.box('gri', (.01, .56, .54), (.298, 0, 0)); s.tracker((.12, -.3, .1), .03, (90, 0, 0)); s.export('nigeriasat_x')
def _ais_kol(s, z0, L, uc=True): s.rod('metal', (0, 0, z0), (0, 0, z0 + L), .012, 8); (s.cyl('gri', .06, .12, (0, 0, z0 + L), seg=14) if uc else None)
@tip
def exactview_1():                                                  # SSTL-100 gövdesi, yana açılan tek panel, nadirde AIS sarmal anteni
    s = S(.6); s.box('gumus', (.6, .6, .6)); s.box('metal', (.63, .63, .02), (0, 0, -.3)); s.box('metal', (.63, .63, .02), (0, 0, .3)); s.bodycells((.61, .61, .56), faces='-x+y-y', cs=.035); s.array(.58, .3, (.31, 0, .29), 1, segs=1, cs=.035, t=.014)
    with at(s, (0, 0, -.31), YUZ['-z']):
        s.cyl('beyaz', .11, .03, (0, 0, .015), seg=20); s.rod('anten', (0, 0, 0), (0, 0, .5), .012, 8); n = 40; P = [(.07 * math.cos(i * .785), .07 * math.sin(i * .785), .05 + .45 * i / n) for i in range(n + 1)]; [s.rod('metal', P[i], P[i + 1], .004, 4) for i in range(n)]
        [s.cyl('yama', .04, .02, (d * .22, d * .22, .01), seg=14) for d in (1, -1)]
        with at(s, (.2, -.2, 0)): sarmal(s, .05, .22)
    s.tube('kucuk2_sari', .15, .04, (0, 0, .33), seg=28, th=.25); s.tracker((.1, .305, .15), .03, (-90, 0, 0)); s.export('exactview_1')
@tip
def alsat_1b():                                                     # SSTL-100 görüntüleyici, 6 m çekim gradyanı kolu
    s = S(.6); _sstl100(s, ('+x', '-x', '+y', '-y'), (.6, .6, .6)); s.cyl('gri', .06, .1, (0, 0, .36), seg=16); _ais_kol(s, .36, 5.6); s.export('alsat_1b')
@tip
def nigeriasat_2():                                                 # SSTL-300: basık altıgen gövde, bitişik üç yüzde panel, nadirde teleskop ağzı ve dört mercekli orta çözünürlük kamerası
    s = S(1); s.M = Matrix.Rotation(math.pi, 4, 'Z'); H = [(-.62, .05), (-.36, .5), (.36, .5), (.62, .05), (.36, -.42), (-.36, -.42)]; H = [(1.08 * x, 1.08 * y) for x, y in H]; s.prism('gumus', H, 1.62); s.prism('gri', [(x * 1.02, y * 1.02) for x, y in H], .03, (0, 0, -.82)); s.prism('gri', [(x * 1.02, y * 1.02) for x, y in H], .03, (0, 0, .82))
    for (x0, y0), (x1, y1) in ((H[0], H[1]), (H[1], H[2]), (H[2], H[3])):
        w = math.hypot(x1 - x0, y1 - y0); n = math.degrees(math.atan2(x1 - x0, -(y1 - y0)))
        with at(s, ((x0 + x1) / 2, (y0 + y1) / 2, 0), (0, 0, math.degrees(math.atan2(y1 - y0, x1 - x0)))):
            s.box('koyu', (w * .97, .02, 1.7), (0, .025, 0)); s.box('hucre', (w * .9, .008, 1.62), (0, .038, 0), bev=0, uv=9); [s.box('koyu', (.05, .006, .05), (a * w, .043, b), bev=0) for a, b in ((0, 0), (-.3, .5), (.3, -.5), (.3, .55), (-.3, -.55))]
    with at(s, (0, 0, -.83), YUZ['-z']):
        s.tube('koyu', .225, .16, (0, 0, .07), seg=36, th=.1); s.cyl('cam', .2, .02, (0, 0, .03), seg=32); s.cyl('gri', .065, .03, (0, 0, .1), seg=16)
        s.box('koyu', (.5, .11, .05), (0, .35, .02)); [s.cyl('koyu', .045, .09, (x, .35, .05), seg=16) for x in (-.17, -.06, .06, .17)]; [s.cyl('kucuk2_turuncu', .035, .01, (x, .35, .097), seg=14) for x in (-.17, -.06, .06, .17)]
        for x in (-.42, .42): s.cyl('metal', .06, .05, (x, 0, .025), seg=16); s.rod('gri', (x, 0, .03), (x * 1.05, .06, .12), .015); s.cyl('beyaz', .03, .08, (x * 1.05, .07, .14), (-20, 0, 0), r2=.05, seg=14)
        [s.box('kucuk2_ahsap', (.08, .07, .02), (x, y, .01)) for x, y in ((-.3, -.3), (.3, .3), (-.45, .15), (.3, -.35))]
    with at(s, (0, 0, .83)): s.tube('kucuk2_sari', .25, .08, (0, .02, .04), seg=32, th=.2); [s.thruster((x, 0, .02), .02) for x in (-.1, .1)]; [s.tracker((x, -.25, 0), .04, (35, 0, 0)) for x in (-.15, .15)]
    s.box('ayna', (.6, .01, 1.3), (0, -.458, 0)); s.export('nigeriasat_2')
@tip
def formosat_7():                                                   # COSMIC-2: 1,0 × 1,25 × 1,25 m; tek yönlendirilir kanat, ön ve arkada 12'şer sarmal RO anteni
    s = S(1); s.box('siyahmli', (1.0, .95, 1.1)); [s.box('beyaz', (.98, .012, 1.05), (0, d * .48, 0)) for d in (1, -1)]
    for d in (1, -1):
        with at(s, (0, d * .49, 0), YUZ['+y' if d > 0 else '-y']):
            s.box('gri', (.36, .52, .03), (.46, d * .3, .03)); [s.cyl('beyaz', .045, .15, (.46 + (i - 1) * .115, d * .3 + (j - 1.5) * .125, .11), r2=.035, seg=12) for i in range(3) for j in range(4)]
            with at(s, (.42, -d * .42, .02), (-d * 35, 0, 0)): s.cyl('gri', .12, .1, (0, 0, .05), seg=24); s.tube('beyaz', .13, .06, (0, 0, .12), seg=24); s.cyl('gri', .06, .1, (0, 0, .12), seg=16)
    with at(s, (.08, -.5, .12), YUZ['-y']): s.cyl('altin', .17, .04, (0, 0, .02), seg=28); [s.cyl('metal', .045, .03, (x, 0, .05), seg=16) for x in (-.07, .07)]
    s.tube('kucuk2_ahsap', .33, .06, (0, 0, .57), seg=36); s.tube('metal', .28, .04, (0, 0, .57), seg=36); [s.thruster((x, 0, .55), .03) for x in (-.08, .08)]; [s.box('beyaz', (.12, .12, .04), (x, .38, .57)) for x in (.2, .38)]; s.box('gri', (.08, .08, .06), (-.42, -.38, .57), (0, -30, 0))
    with at(s, (.1, 0, -.55), YUZ['-z']): s.box('beyaz', (.24, .24, .02), (0, 0, .01)); s.cyl('beyaz', .07, .23, (0, 0, .13), seg=16); s.cyl('beyaz', .03, .06, (-.35, .3, .03), seg=12); [s.cyl('metal', .03, .05, (x, y, .02), seg=10) for x in (-.4, .3) for y in (-.4, .4)]
    s.array(.95, 1.75, (-.5, 0, 0), -1, segs=2, yoke=.4, cs=.07, rot=-60, gap=.09); s.box('gri', (.16, .5, .02), (-.78, 0, 0), (-60, 0, 0)); s.export('formosat_7')
@tip
def triton():                                                       # FORMOSAT-7R: aynı gövdenin Tayvan yapımı uyarlaması; nadirde GNSS-R yansıma anteni
    s = S(1); s.box('altin', (1.0, 1.0, 1.15)); s.box('ayna', (.9, .012, .9), (0, .505, 0)); s.box('beyaz', (.5, .012, .5), (.1, -.505, .1)); s.box('gri', (.8, .8, .03), (.05, 0, -.6)); s.box('beyaz', (.72, .72, .03), (.05, 0, -.625)); s.patches(4, 4, .68, .68, (.05, 0, -.645), .065, 'yama', 12, .015)
    s.tube('metal', .3, .06, (0, 0, .6), seg=36); s.thruster((0, 0, .57), .04); [s.cyl('beyaz', .08, .05, (x, .35, .6), seg=20) for x in (.15, .36)]; [s.tracker((x, -.35, .57), .05, (30, 0, 0)) for x in (.1, .3)]; s.cyl('anten', .04, .16, (-.4, -.4, -.66), r2=.025, seg=10)
    s.array(.95, 1.9, (-.5, 0, 0), -1, segs=2, yoke=.5, cs=.07, gap=.05); s.export('triton')

# ==== Satrec Initiative ====
@tip
def dubaisat_1():                                                   # SI-200: 1,2 m altıgen gövde, 1,35 m boy; zenit güvertesinde ışınsal üç panel
    s = S(1.1); s.prism('gumus', cokgen(6, .6), .95, (0, 0, .1)); s.prism('metal', cokgen(6, .61), .03, (0, 0, .57)); s.prism('metal', cokgen(6, .61), .03, (0, 0, -.38)); s.prism('altin', cokgen(12, .57, 15), .02, (0, 0, .59))
    for i in range(6):
        with at(s, (0, 0, .1), (0, 0, 30 + 60 * i)): s.box('gri', (.012, .5, .8), (.523, 0, 0)); [s.box('kucuk2_mavicam', (.05, .05, .05), (.54, y, .42)) for y in (-.2, .2)]
    radyal(s, .72, .98, .55, (90, 210, 330), .57, segs=1, cs=.06, t=.02)
    for a in (90, 210, 330):
        with at(s, (0, 0, .57), (0, 0, a)): s.box('kucuk2_turuncu', (.08, .12, .05), (1.57, 0, 0)); [s.box('metal', (.08, .05, .04), (.55, y, 0)) for y in (-.25, .25)]
    with at(s, (0, 0, -.39), YUZ['-z']): kam(s, .19, .38, seg=32, kovan='gri'); [s.tracker((x, y, 0), .05, (y * 60, -x * 60, 0)) for x, y in ((-.33, .1), (.33, .12))]; s.cyl('beyaz', .09, .05, (-.1, -.36, .1), seg=20); s.rod('gri', (-.1, -.36, 0), (-.1, -.36, .1), .02); s.cyl('kucuk2_turuncu', .04, .14, (.2, -.33, .07), seg=12); [s.cyl('kucuk2_turuncu', .03, .1, (x, .38, .05), seg=10) for x in (-.12, .12)]
    s.cyl('metal', .09, .02, (.05, -.3, .61), seg=16); s.export('dubaisat_1')
def _si300(s, kap, tel, khalifa=False):                                                       # DubaiSat-2 / KhalifaSat: 1,5 m çap, 1,95 m boy; dört yan panel, öne çıkan teleskop, payandalar ve güneş siperi
    s.prism(kap, cokgen(6, .72), .95, (0, 0, .42)); s.prism('metal', cokgen(6, .74), .04, (0, 0, -.06)); s.prism('metal', cokgen(6, .74), .04, (0, 0, .9)); s.cyl('gumus', .5, .06, (0, 0, -.1), seg=32)
    for i in range(6):
        with at(s, (0, 0, .42), (0, 0, 30 + 60 * i)): s.box('ayna', (.012, .4, .3), (.627, 0, .2)); s.box('metal', (.012, .3, .2), (.627, 0, -.25)) if i % 2 else s.cyl('koyu', .07, .12, (.67, .05, -.22), (0, 90, 0), seg=16)
    s.cyl(tel, .31, .8, (0, 0, -.45), seg=36); [s.tube(tel, .318, .02, (0, 0, z), seg=36) for z in (-.2, -.35, -.5, -.65)]; s.tube('koyu', .33, .2, (0, 0, -.9), seg=36, th=.08); s.cyl('cam', .29, .02, (0, 0, -.86), seg=32)
    s.lathe('gri', [(.33, -.98), (.5, -.98), (.5, -.96), (.33, -.96), (.33, -.98)], seg=36); s.box('gri', (.3, .3, .02), (0, .42, -.97)); s.cyl('beyaz', .05, .06, (0, .5, -1.0), seg=14)
    for i in range(3): a = math.radians(30 + 120 * i); [s.rod('kucuk2_turuncu', (.62 * math.cos(a + q), .62 * math.sin(a + q), -.08), (.4 * math.cos(a), .4 * math.sin(a), -.95), .018, 8) for q in (-.45, .45)]
    radyal(s, .68, 1.0, .68, (30, 90, 210, 270), .85, segs=1, cs=.065, t=.02, cell='hucre_koyu', back='karbon')
    for a in (30, 90, 210, 270):
        with at(s, (0, 0, .86), (0, 0, a)): [s.box('metal', (.1, .05, .04), (.67, y, 0)) for y in (-.22, .22)]
    s.tube('metal', .3, .08, (0, 0, .95), seg=32); s.thruster((0, 0, .92), .05)
    [s.lathe('kucuk2_mor' if khalifa else 'metal', [(.05, 0), (.06, .1), (.07, .2), (.1, .36), (.09, .36), (.05, .1)], (.3 * d if khalifa else .12 * d, -.6, .5), (75, 0, d * 20), 18) for d in (1, -1)]
    if khalifa: s.sphere('kucuk2_kirmizi', .05, (-.38, .2, -1.0), 12); s.cyl('beyaz', .04, .1, (.4, .1, -1.02), r2=.06, seg=12)
@tip
def si_300():
    s = S(1.2); _si300(s, 'altin', 'bakir'); s.export('si_300')
@tip
def khalifasat():                                                   # DubaiSat-2 düzeni; beyaz gövde, sarı teleskop gövdesi, iki uzun yıldızizler siperi
    s = S(1.2); _si300(s, 'beyaz', 'kucuk2_sari', True); s.export('khalifasat')
@tip
def rasat():                                                        # 700 × 700 × 554 mm; turuncu çerçeveli hücre yüzleri, çubuk antenler (GCAT'taki 6 m kol resimde yok, çizilmedi)
    s = S(.6); s.box('gumus', (.68, .68, .52)); s.box('beyaz', (.7, .7, .02), (0, 0, .265)); s.box('beyaz', (.7, .7, .02), (0, 0, -.265))
    for f, v in (('+x', (.345, 0, 0)), ('-x', (-.345, 0, 0)), ('+y', (0, .345, 0)), ('-y', (0, -.345, 0))):
        with at(s, v, YUZ[f]):
            L = (.5, .68) if f[1] == 'x' else (.68, .5); s.box('kucuk2_turuncu', (*L, .012)); kisa = f == '-y'; huc(s, (L[0] * .6 if kisa else L[0] * .82), L[1] * .84, (-.1 if kisa else 0, 0, .008), .035, 'hucre_koyu')
            if kisa: s.cyl('metal', .075, .012, (.23, -.02, .005), seg=24); s.cyl('cam', .062, .016, (.23, -.02, .006), seg=24)
    with at(s, (0, 0, .275)):                                         # uzay yüzü: ayırma halkası, sarmal ve çubuk antenler
        s.tube('metal', .17, .05, (0, 0, .02), seg=28, th=.2); [s.box('metal', (.34, .05, .02), (0, 0, .05), (0, 0, 72 * i), bev=0) for i in range(3)]; s.cyl('gri', .05, .1, (0, 0, .07), seg=14);
        for x, y in ((-.26, -.26), (.26, .26)):
            with at(s, (x, y, 0)): sarmal(s, .05, .28)
        for x, y in ((-.24, .2), (.24, -.2), (-.05, .28), (.05, -.28)):
            with at(s, (x, y, 0)): cubuk(s, 'metal', .3, .004, .014)
        [s.cyl('yama', .035, .02, (d * .28, -d * .28, .01), seg=14) for d in (1, -1)]
    with at(s, (0, 0, -.275), YUZ['-z']):
        kam(s, .085, .06, seg=24); s.box('koyu', (.2, .2, .012), (0, 0, 0)); [s.box('kucuk2_turuncu', (.06, .06, .05), (x, -.25, .02), (30, 0, 0)) for x in (-.2, .2)]
        for x in (-.2, .2):
            with at(s, (x, .2, 0)): cubuk(s, 'metal', .5, .005, .014)
    s.export('rasat')

def _x50(s, a, yuzler, tel=None, bakir=True):                          # SSTL-X50 / Carbonite: kutu gövde, bakır kenarlı koyu hücre yüzleri
    X, Y, Z = a; s.box('metal', (X, Y, Z))
    for f in yuzler:
        k = f[1] == 'x'; sg = 1 if f[0] == '+' else -1
        with at(s, (sg * (X / 2 + .012), 0, 0) if k else (0, sg * (Y / 2 + .012), 0), YUZ[f]):
            L = (Z, Y) if k else (X, Z); s.box('bakir' if bakir else 'kucuk2_turuncu', (L[0] * 1.02, L[1] * .98, .012), bev=0); huc(s, L[0] * .92, L[1] * .88, (0, 0, .008), .04, 'hucre_koyu'); s.box('bakir', (.06, .06, .005), (0, 0, .012), bev=0)
def _huni(s, m, r1, r2, h, loc, rot=(0, 0, 0), seg=4): s.cyl(m, r1, h, loc, rot, r2=r2, seg=seg)
@tip
def kazstsat():                                                     # SSTL-X50: iki katlı gövde, nadirde SLIM6 ve üç koni anten, yan yüzde yıldızizlerler
    s = S(.5); s.box('metal', (.46, .46, .66)); [s.box('gri', (.475, .475, .02), (0, 0, z)) for z in (-.33, .07, .33)]
    for f, v in (('-y', (0, -.235, 0)), ('-x', (-.235, 0, 0))):
        with at(s, v, (90, 0, 0) if f == '-y' else (90, 0, -90)): [(s.box('kucuk2_turuncu', (.46, h, .01), (0, z, 0), bev=0), huc(s, .42, h * .84, (0, z, .008), .035)) for z, h in ((.2, .24), (-.13, .37))]
    s.box('ayna', (.01, .4, .3), (.232, 0, -.15)); s.box('ayna', (.4, .01, .3), (0, .232, -.15)); [s.tracker((.23, y, .2), .035, (0, 65, y * 200)) for y in (-.06, .06)]
    with at(s, (0, 0, -.34), YUZ['-z']):
        s.box('koyu', (.27, .22, .02)); [s.tube('koyu', .036, .1, (x, y, .03), (0, x * 60, 0), seg=14) for x in (-.08, 0, .08) for y in (-.05, .05)]; [s.cyl('kucuk2_mavicam', .03, .01, (x, y, .05), seg=12) for x in (-.08, 0, .08) for y in (-.05, .05)]
        for x, y in ((-.18, .18), (.18, -.18), (-.18, -.18)): s.cyl('koyu', .03, .04, (x, y, .02), seg=12); s.cyl('koyu', .028, .09, (x, y, .08), r2=.012, seg=12)
        [s.cyl('bakir', .028, .012, (x, y, .005), seg=14) for x, y in ((.18, .18), (0, -.18), (-.18, 0))]
    [s.box('metal', (.06, .06, .05), (x, y, .355)) for x in (-.13, .13) for y in (-.13, .13)]; s.tube('metal', .15, .03, (0, 0, .345), seg=24); s.export('kazstsat')
@tip
def aprizesat():                                                    # 25 cm küp: 4 × 4 siyah hücre, ortada sarı bölme, tepede çapraz çubuk antenler
    s = S(.22); a = .24; s.box('koyu', (a * .95, a * .95, a * .95)); kose(s, a, a, a, 'metal', .012); [s.box('metal', (a * 1.02, .012, .008), (0, d * a / 2, z * a / 2), bev=0) for d in (-1, 1) for z in (-1, 1)]; [s.box('metal', (.012, a * 1.02, .008), (d * a / 2, 0, z * a / 2), bev=0) for d in (-1, 1) for z in (-1, 1)]
    for i in range(4):
        with at(s, (0, 0, 0), (0, 0, 90 * i)):
            with at(s, (0, -a / 2 + .002, 0), YUZ['-y']): s.box('ayna', (.208, .208, .002), bev=0); [s.box('kucuk2_altinpul' if (x, y) == (1, 1) else 'hucre_koyu', (.05, .05, .003), ((x - 1.5) * .052, (y - 1.5) * .052, .002), bev=0, uv=5) for x in range(4) for y in range(4)]
    with at(s, (0, 0, a / 2)):
        s.box('hucre_koyu', (.2, .2, .004), (0, 0, 0), bev=0, uv=10); s.cyl('beyaz', .02, .012, (.06, .05, .006), seg=20); s.box('metal', (.04, .04, .01), (0, 0, .005))
        for i in range(4):
            with at(s, (0, 0, .008), (0, 62, 45 + 90 * i)): cubuk(s, 'metal', .15, .0013, .004)
        with at(s, (0, 0, .008)): cubuk(s, 'metal', .17, .0013, .004)
        [s.cyl('metal', .003, .02, (x, y, .01), seg=6) for x in (-.115, .115) for y in (-.115, .115)]
    s.box('hucre_koyu', (.2, .2, .004), (0, 0, -a / 2), bev=0, uv=10)
    with at(s, (0, 0, -a / 2), YUZ['-z']): cubuk(s, 'metal', .2, .0013, .004)
    s.export('aprizesat')
@tip
def carbonite_1():                                                  # Carbonite-1: kutu gövde, altın çerçeveli çıplak yüz, nadirde folyo sarılı teleskop
    s = S(.6); _x50(s, (.6, .6, .6), ('+x', '-x', '+y'))
    with at(s, (0, -.305, 0), YUZ['-y']): s.box('altin', (.52, .56, .03)); s.box('ayna', (.42, .46, .02), (0, 0, .01)); s.sphere('bakir', .03, (0, .08, .02), 10)
    with at(s, (0, 0, -.3), YUZ['-z']): s.cyl('gumus', .16, .32, (0, 0, .16), seg=24); s.tube('siyahmli', .165, .08, (0, 0, .34), seg=24); s.cyl('cam', .145, .01, (0, 0, .32), seg=24); [s.rod('metal', (x, y, 0), (x * .55, y * .55, .3), .012) for x in (-.2, .2) for y in (-.2, .2)]; s.cyl('bakir', .04, .02, (.24, .24, .01), seg=14)
    s.tube('metal', .16, .06, (0, 0, .33), seg=28); s.export('carbonite_1')
@tip
def tyche():                                                        # Carbonite+ : Carbonite-2 düzeni; dört hücre yüzü, altın folyolu açık teleskop
    s = S(.6); _x50(s, (.6, .6, .68), ('+x', '-x', '+y', '-y')); s.box('beyaz', (.62, .62, .02), (0, 0, -.345))
    with at(s, (0, 0, -.35), YUZ['-z']):
        s.cyl('koyu', .19, .01, seg=28); s.tube('altin', .15, .34, (0, 0, .17), seg=28, th=.08); s.cyl('cam', .13, .02, (0, 0, .06), seg=24); s.box('ayna', (.09, .01, .3), (0, -.152, .17)); s.tube('metal', .165, .03, (0, 0, .33), seg=28); [s.box('koyu', (.3, .008, .02), (0, 0, .32), (0, 0, 60 * i), bev=0) for i in range(3)]; s.cyl('koyu', .04, .05, (0, 0, .32), seg=14)
        [s.box('ayna', (.07, .05, .05), (.18 * math.cos(q), .18 * math.sin(q), .31), (0, 0, math.degrees(q))) for q in (.5, 2.6, 4.7)]; [s.cyl('bakir', .04, .012, (x, y, .005), seg=16) for x, y in ((-.23, .23), (.23, -.23))]; _huni(s, 'bakir', .03, .06, .06, (.22, .22, .03), (0, 0, 45))
    s.tube('metal', .18, .05, (0, 0, .36), seg=28); [s.box('metal', (.07, .07, .05), (x, y, .36)) for x in (-.22, .22) for y in (-.22, .22)]; s.export('tyche')
@tip
def darkcarb():                                                     # HotSat: Carbonite gövdesi, yana açılan panel, altın folyolu konik MWIR teleskobu
    s = S(.6); _x50(s, (.6, .6, .62), ('+x', '-x', '-y')); s.box('beyaz', (.62, .62, .02), (0, 0, -.315)); s.box('beyaz', (.58, .015, .58), (0, .302, 0))
    with at(s, (0, .32, .31), (28, 0, 0)): s.box('bakir', (.6, .62, .012), (0, .32, 0), bev=0); huc(s, .55, .57, (0, .32, .009), .04, 'hucre_koyu'); [s.box('metal', (.05, .05, .02), (x, 0, 0)) for x in (-.2, .2)]
    with at(s, (0, 0, -.325), YUZ['-z']): s.cyl('altin', .24, .2, (0, 0, .1), r2=.17, seg=10); s.tube('altin', .165, .12, (0, 0, .24), seg=24, th=.1); s.cyl('cam', .14, .02, (0, 0, .25), seg=24); [_huni(s, 'koyu', .015, .055, .07, (x, y, .05), (0, 0, 45)) for x, y in ((.24, .24), (-.24, -.24))]
    s.tube('metal', .19, .06, (0, 0, .33), seg=32); s.tube('gri', .15, .05, (0, 0, .33), seg=28); [s.tracker((x, -.2, .3), .035, (35, 0, 0)) for x in (-.08, .08)]; s.export('darkcarb')

# ==== ABD ====
MATS['kucuk2_altinpul'] = ((0.75, 0.55, 0.05), 0.2, 0.45, None)
@tip
def reimei():                                                       # INDEX: 62 × 62 × 72 cm; iki panel ve uçlarında eğik ince film yansıtıcılar
    s = S(.6); s.box('gumus', (.62, .62, .7)); s.box('altin', (.63, .4, .4), (0, 0, -.1)); s.box('beyaz', (.62, .62, .02), (0, 0, .355)); kanat(s, .6, .7, .33, 0, .355, segs=1, cs=.045)
    for d in (1, -1):
        with at(s, (d * 1.045, 0, .36), (0, -58 * d, 0)): s.box('ayna', (.62, .58, .006), (d * .31, 0, 0), bev=0); [s.box('gri', (.62, .015, .014), (d * .31, y, 0), bev=0) for y in (-.29, .29)]
    with at(s, (0, 0, .366)): [(s.tube('metal', .05, .03, (0, y, .01), seg=20), s.cyl('gri', .03, .03, (0, y, .01), seg=16)) for y in (-.2, .12)]; s.box('koyu', (.12, .07, .05), (.18, .1, .02)); [s.box('beyaz', (.06, .06, .01), (x, y, 0)) for x, y in ((-.15, -.15), (-.1, .24))]
    with at(s, (0, -.312, 0), YUZ['-y']): s.box('gri', (.44, .3, .03), (0, .08, 0)); [(s.tube('koyu', .055, .05, (x, .08, .03), seg=18), s.cyl('cam', .048, .01, (x, .08, .025), seg=18)) for x in (-.13, 0, .13)]; [s.box('metal', (.05, .5, .03), (x, 0, .01)) for x in (-.27, .27)]
    with at(s, (.312, .12, .0), YUZ['+x']): s.cyl('metal', .1, .04, (0, 0, .02), seg=22); s.cyl('koyu', .06, .05, (0, 0, .025), seg=18)
    with at(s, (0, 0, -.35), YUZ['-z']): s.tube('metal', .18, .05, (0, 0, .02), seg=30); s.cyl('beyaz', .045, .02, (.22, .22, .01), seg=16)
    s.tracker((-.31, -.05, -.05), .04, (0, -70, 0)); s.export('reimei')
def _hawk(s, X, Y, Z, w, l, koyu, ant):
    s.box('siyahmli' if koyu else 'metal', (X, Y, Z)); kose(s, X * 1.01, Y * 1.01, Z * 1.01, 'gri' if koyu else 'metal', .014)
    s.bodycells((X, Y, Z * .55), (0, 0, Z * .18), '+x-x+y-y', .035, 'hucre_koyu', .1); huc(s, X * .8, Y * .8, (0, 0, Z / 2 + .003), .035, 'hucre_koyu')
    kanat(s, w, l, X / 2 + .02, 0, Z * .2, segs=1, yoke=.07, cs=.035, cell='hucre_koyu', back='beyaz', t=.01)
@tip
def hawk2g():                                                       # HawkEye 360 ikinci kuşak: koyu gövde, köşesinden tutulan iki panel, yanda büyük dairesel anten
    s = S(.4); _hawk(s, .3, .32, .44, .3, .27, True, 1); s.box('beyaz', (.3, .02, .06), (0, -.165, .18))
    with at(s, (0, -.162, -.05), YUZ['-y']): s.tube('metal', .13, .03, (0, 0, .01), seg=30, th=.12); s.cyl('koyu', .11, .01, (0, 0, .008), seg=28); s.lathe('metal', [(.07, 0), (.07, .02), (.05, .02), (.05, 0)], seg=24); s.cyl('gri', .02, .04, (0, 0, .02), seg=12)
    with at(s, (0, 0, -.22), YUZ['-z']): s.box('beyaz', (.12, .12, .01), (.05, .05, 0)); [s.cyl('yama', .025, .015, (x, -.1, 0), seg=12) for x in (-.09, .09)]
    with at(s, (.13, .13, -.2), (-140, 0, 20)): cubuk(s, 'metal', .34, .003, .012)
    s.sphere('beyaz', .03, (-.12, -.12, .24), 12); s.tracker((.1, .1, .22), .022, (-30, 20, 0)); s.export('hawk2g')
@tip
def defiant():                                                      # SFL DEFIANT: HawkEye 360 küme 2–5 düzeni; nadirde yuvarlak boynuz, uzun çubuk anten
    s = S(.4); _hawk(s, .3, .3, .42, .28, .27, False, 1)
    with at(s, (0, 0, -.21), YUZ['-z']): s.cyl('kucuk2_ahsap', .07, .07, (0, 0, .035), seg=22); s.tube('gri', .08, .03, (0, 0, .07), seg=22); s.box('beyaz', (.08, .08, .01), (.1, -.09, 0)); [s.box('beyaz', (.05, .05, .01), (-.11, y, 0)) for y in (-.1, .1)]
    with at(s, (.12, .12, -.2), (-150, 0, 25)): cubuk(s, 'metal', .42, .003, .012)
    with at(s, (0, -.153, -.12), YUZ['-y']): s.box('beyaz', (.24, .12, .01)); s.cyl('koyu', .025, .03, (.06, 0, .01), seg=14); s.box('kucuk2_ahsap', (.06, .06, .012), (-.06, 0, .004))
    s.tracker((-.1, .08, .21), .022, (-30, -20, 0)); s.box('gri', (.08, .05, .03), (.09, 0, .22)); s.export('defiant')
@tip
def telesat_leo3():                                                 # DEFIANT gövdesi, Ka ve V bandı huni antenler
    s = S(.4); _hawk(s, .3, .3, .5, .3, .38, False, 1)
    with at(s, (0, 0, -.25), YUZ['-z']): s.lathe('metal', [(.02, 0), (.03, .04), (.075, .12), (.068, .12), (.02, .04)], (-.06, .05, 0), seg=20); s.lathe('metal', [(.015, 0), (.02, .04), (.045, .09), (.04, .09), (.015, .04)], (.08, -.05, 0), seg=18); s.box('beyaz', (.07, .07, .01), (.09, .09, 0)); s.box('beyaz', (.07, .07, .01), (-.09, -.09, 0))
    s.box('ayna', (.24, .008, .16), (0, -.152, -.14)); s.tracker((.1, .08, .25), .022, (-30, 20, 0)); s.export('telesat_leo3')
@tip
def defiant_govde():                                                # NorSat-4 / Jay: aynı gövde, açılır paneli yok (GCAT)
    s = S(.4); s.box('metal', (.3, .3, .4)); kose(s, .305, .305, .405, 'metal', .014); s.bodycells((.3, .3, .4), faces='+x-x+y-y', cs=.035, cell='hucre_koyu', inset=.07); huc(s, .25, .25, (0, 0, .203), .035, 'hucre_koyu')
    with at(s, (0, 0, -.2), YUZ['-z']): s.box('gri', (.28, .28, .008)); kam(s, .05, .05); s.box('beyaz', (.07, .07, .012), (.09, .09, .004)); s.box('beyaz', (.07, .07, .012), (-.09, -.09, .004)); s.cyl('kucuk2_ahsap', .025, .03, (.09, -.09, .015), seg=14)
    with at(s, (.12, -.12, -.2), (140, 0, 40)): cubuk(s, 'metal', .2, .0025, .01)
    s.tracker((-.09, .08, .2), .022, (-30, -20, 0)); s.export('defiant_govde')
@tip
def blacksky():                                                     # Global (Gen-2) ve Pathfinder: 0,4 × 0,46 × 0,84 m; gövdeden taşan tek panel yüzü, gümüş folyolu teleskop ağzı
    s = S(.6); s.box('metal', (.4, .44, .44), (0, 0, .2)); s.box('metal', (.42, .46, .02), (0, 0, -.02)); s.box('gumus', (.38, .42, .14), (0, 0, .02)); s.cyl('gumus', .19, .44, (0, 0, -.22), seg=28); s.tube('gumus', .2, .06, (0, 0, -.42), seg=28); s.cyl('cam', .165, .02, (0, 0, -.435), seg=26); s.cyl('koyu', .05, .02, (0, 0, -.445), seg=14)
    [s.rod('kucuk2_sari', (x * .19, y * .2, -.03), (x * .14, y * .14, -.4), .012, 8) for x in (-1, 1) for y in (-1, 1)]; s.box('koyu', (.48, .015, 1.07), (0, -.24, -.115), bev=0); [s.box('hucre_koyu', (.45, .006, .245), (0, -.25, -.115 + (i - 1.5) * .264), bev=0, uv=8) for i in range(4)]; [s.box('metal', (.03, .05, .03), (x, -.222, z), bev=0) for x in (-.15, .15) for z in (.05, .35)]
    s.box('ayna', (.01, .3, .28), (.203, 0, .24)); s.box('ayna', (.01, .3, .28), (-.203, 0, .24)); [_huni(s, 'altin', .02, .06, .07, (x, .25, -.02), (-90, 0, 0)) for x in (-.1, .1)]; s.tracker((.1, .1, .42), .035, (-35, 0, 0)); s.thruster((-.08, 0, .42), .03); s.tube('metal', .13, .03, (0, 0, .43), seg=26); s.export('blacksky')
@tip
def blacksky_gen3():                                                # Global-31 ve sonrası: daha büyük teleskop, iki açılır kanat (GCAT)
    s = S(.8); s.box('siyahmli', (.72, .7, .6), (0, 0, .4)); s.box('metal', (.75, .73, .03), (0, 0, .09)); s.cyl('altin', .29, .75, (0, 0, -.28), seg=32); s.tube('siyahmli', .31, .16, (0, 0, -.66), seg=32); s.cyl('cam', .27, .02, (0, 0, -.63), seg=30); s.cyl('koyu', .07, .03, (0, 0, -.65), seg=16)
    [s.rod('karbon', (x * .33, y * .32, .08), (x * .21, y * .21, -.6), .016, 8) for x in (-1, 1) for y in (-1, 1)]; kanat(s, .85, 1.0, .37, 0, .55, segs=2, yoke=.12, cs=.06, cell='hucre_koyu'); [s.box('ayna', (.5, .01, .4), (0, y, .4)) for y in (-.355, .355)]
    s.dish(.12, (.24, -.45, .05), (180, 0, 0)); s.rod('gri', (.24, -.34, .15), (.24, -.45, .07), .015); [s.tracker((x, .2, .7), .045, (-35, 0, 0)) for x in (-.12, .12)]; s.thruster((0, -.1, .7), .04); s.export('blacksky_gen3')
@tip
def pelican():                                                      # Planet Pelican: 0,56 × 0,56 × 0,40 m gövde modülü, yanında nadire bakan teleskop, kanatlar iki bölmeli
    s = S(.8); s.M = Matrix.Identity(4); s.prism('metal', [(-.62, .1), (.42, .1), (.62, -.12), (.62, -.5), (-.42, -.5), (-.62, -.3)], .6, rot=(90, 0, 90)); s.box('gri', (.62, 1.1, .02), (0, -.05, .11))
    with at(s, (0, .3, -.5), YUZ['-z']): s.box('beyaz', (.58, .58, .03)); s.tube('koyu', .26, .1, (0, 0, .02), seg=36, th=.08); s.cyl('cam', .235, .012, (0, 0, .022), seg=32); [s.tube('koyu', q, .02, (0, 0, .035), seg=28) for q in (.19, .14)]; s.cyl('metal', .06, .05, (0, 0, .05), seg=18)
    with at(s, (0, -.25, -.5), YUZ['-z']): s.box('gri', (.5, .3, .012)); s.box('beyaz', (.16, .16, .02), (.12, .02, .005)); [s.cyl('metal', .03, .03, (x, .1, .01), seg=12) for x in (-.18, -.08)]
    with at(s, (0, -.62, -.1), YUZ['-y']): s.tube('gri', .2, .03, (0, -.02, .01), seg=32); [s.cyl('koyu', .025, .02, (.15 * math.cos(q * .785), -.02 + .15 * math.sin(q * .785), .01), seg=10) for q in range(8)]; s.cyl('metal', .06, .04, (0, -.02, .02), seg=16)
    [s.cyl('kucuk2_ahsap', .05, .06, (x, -.45, -.52), seg=16) for x in (-.2, .2)]
    for d in (1, -1): s.array(1.12, 1.18, (d * .31, 0, .12), d, segs=2, cs=.07, rot=0, back='metal', t=.014, gap=.012); [s.box('metal', (.06, .07, .03), (d * .33, y, .11), bev=0) for y in (-.35, .35)]
    s.export('pelican')

@tip
def umbra():                                                        # Umbra SAR: 32 kaburgalı altın ağ çanak, arkasında kutu gövde ve iki küçük kanat, önünde besleme kolonu
    s = S(.8); R = 1.95; f = 1.7; s.dish(R, (0, 0, -.25), (180, 0, 0), m='kucuk2_agaltin', fd=f / (2 * R), feed=False, back='gri', seg=48)
    with at(s, (0, 0, -.25), (180, 0, 0)):
        for i in range(32): a = i * math.pi / 16; q = lambda r: (r * math.cos(a), r * math.sin(a), r * r / (4 * f) - .02); [s.rod('kucuk2_sari', q(x), q(x + .57), .011, 4) for x in (.22, .79, 1.36)]
        s.cyl('siyahmli', .19, 1.0, (0, 0, .5), seg=12); s.cyl('altin', .21, .06, (0, 0, .06), seg=20); s.cyl('beyaz', .17, .05, (0, 0, 1.02), seg=20)
    s.box('siyahmli', (.56, .56, .32), (0, 0, -.02)); s.box('metal', (.58, .58, .02), (0, 0, .15)); s.tube('metal', .2, .05, (0, 0, .18), seg=30); s.thruster((0, 0, .16), .04); s.cyl('beyaz', .04, .03, (.22, .22, .17), seg=14); [s.tracker((x, -.27, .05), .035, (70, x * 200, 0)) for x in (-.05, .05)]
    kanat(s, .95, .3, .3, 0, .14, segs=1, yoke=.05, cs=.055); s.export('umbra')
@tip
def x_sat():                                                        # 600 × 600 × 800 mm; nadir yüzde sarı X bandı yansıtıcı, köşelerde S bandı antenler, iki yan panel
    s = S(.6); s.box('gri', (.6, .8, .6)); s.box('ayna', (.61, .5, .4)); s.box('kucuk2_ahsap', (.62, .81, .015), (0, 0, .3)); huc(s, .56, .74, (0, 0, .31), .045, 'hucre_koyu')
    kanat(s, .8, .43, .32, 0, .3, segs=1, cs=.045, cell='hucre_koyu', back='kucuk2_ahsap'); [s.box('kucuk2_turuncu', (.03, .05, .03), (d * .315, y, .285)) for d in (1, -1) for y in (-.25, .25)]
    with at(s, (0, 0, -.3), YUZ['-z']):
        s.lathe('altin', [(.0, .1), (.05, .1), (.12, .05), (.13, .0)], (0, .08, 0), seg=8); [(s.cyl('yesil', .055, .012, (x, y, .005), seg=8), s.lathe('beyaz', [(0, .07), (.02, .05), (.03, .01)], (x, y, 0), seg=8)) for x in (-.22, .22) for y in (-.31, .31)]
        with at(s, (0, -.2, 0)): s.tube('kucuk2_sari', .075, .06, (0, 0, .02), seg=24); s.cyl('cam', .068, .01, (0, 0, .01), seg=22)
        [s.box('kucuk2_turuncu', (.05, .08, .02), (x, 0, .01)) for x in (-.27, .27)]
    with at(s, (0, -.4, 0), YUZ['-y']): s.box('beyaz', (.56, .56, .012)); [s.box('kucuk2_turuncu', (.08, .05, .04), (x, y, .02)) for x, y in ((-.18, .2), (.2, .2))]; s.cyl('gri', .06, .015, (-.1, -.1, .005), seg=20)
    s.tube('metal', .17, .05, (0, .42, 0), (90, 0, 0), seg=28); s.export('x_sat')
@tip
def skysat_g2():                                                    # 60 × 60 × 95 cm; üç yüzde hücre, teleskop ağzının yanında X bandı çanağı taşıyan kapak
    s = S(.6); s.box('metal', (.6, .6, .95)); s.box('gri', (.62, .62, .02), (0, 0, -.47))
    for f, v in (('+x', (.305, 0, 0)), ('-x', (-.305, 0, 0)), ('+y', (0, .305, 0))):
        with at(s, v, (90, 0, {'+x': 90, '-x': -90, '+y': 180}[f])): [(s.box('kucuk2_ahsap', (.58, .3, .008), (0, z, 0), bev=0), huc(s, .55, .28, (0, z, .006), .045)) for z in (-.31, 0, .31)]
    with at(s, (0, -.302, 0), YUZ['-y']): s.box('koyu', (.5, .26, .012), (0, -.3, 0)); s.box('beyaz', (.52, .22, .012), (0, .0, 0)); [s.cyl('koyu', .04, .08, (x, 0, .03), (0, x * 200, 0), seg=16) for x in (-.1, .1)]; s.box('kucuk2_ahsap', (.52, .14, .02), (0, .22, 0)); [s.lathe('ayna', [(.012, 0), (.012, .03), (.03, .08), (.026, .08), (.01, .03)], (x, .22, .01), seg=12) for x in (-.18, -.07, .07, .18)]
    with at(s, (0, 0, -.48), YUZ['-z']): s.tube('koyu', .23, .06, (0, 0, .02), seg=36, th=.1); s.cyl('ayna', .2, .01, (0, 0, .005), seg=32); s.cyl('koyu', .08, .05, (0, 0, .02), seg=20); [s.tube('koyu', .15, .01, (0, 0, .02), seg=28)]
    s.box('metal', (.56, .5, .015), (0, .57, -.47)); s.dish(.23, (0, .57, -.48), (180, 0, 0), m='gri', fd=.42, feed=False); s.rod('metal', (.1, .8, -.48), (0, .6, -.7), .012); s.rod('metal', (-.1, .8, -.48), (0, .6, -.7), .012); s.cyl('koyu', .025, .04, (0, .59, -.7), seg=12); s.box('metal', (.3, .04, .03), (0, .31, -.48))
    s.tube('metal', .16, .04, (0, 0, .49), seg=28); s.export('skysat_g2')
def _corvus(s, X, Y, Z, L, cs=.06):
    s.box('kucuk2_altinkoyu', (X, Y, Z)); [s.box('kucuk2_altinkoyu', (X * 1.02, .012, Z), (0, y * Y, 0), bev=0) for y in (-.4, -.2, 0, .2, .4)]; [s.box('kucuk2_altinkoyu', (X * 1.02, Y * 1.02, .012), (0, 0, z * Z), bev=0) for z in (-.45, -.15, .15, .45)]
    s.box('kucuk2_altinkoyu', (X * 1.04, L, .018), (0, -(L - Y) / 2, Z / 2 + .012), bev=0); n = 3; [huc(s, X * .97, L / n * .94, (0, Y / 2 - L * (i + .5) / n, Z / 2 + .024), cs, 'hucre_koyu') for i in range(n)]
@tip
def corvus_xl():                                                    # Astro Digital Corvus-XL: 0,524 × 0,524 × 0,62 m kabarık çerçeveli gövde, 1,2 m sabit panel; GHOSt'ta hiperspektral kamera ve çanak
    s = S(.5); _corvus(s, .524, .62, .5, 1.25)
    for x in (-.24, .24): s.rod('kucuk2_altinkoyu', (x, -.32, -.1), (x, -.85, .25), .014); s.rod('kucuk2_altinkoyu', (x, -.32, .1), (x, -.62, .1), .01); s.rod('kucuk2_altinkoyu', (x, -.55, .25), (x, -.62, .1), .01)
    for d in (1, -1):
        with at(s, (d * .268, -.05, 0), YUZ['+x' if d > 0 else '-x']): s.box('metal', (.46, .2, .008), bev=0); huc(s, .43, .18, (0, 0, .006), .05, 'hucre_koyu')
    s.tube('metal', .22, .07, (0, .35, 0), (90, 0, 0), seg=36); s.tube('gri', .2, .1, (0, .36, 0), (90, 0, 0), seg=36)
    with at(s, (0, 0, -.25), YUZ['-z']): s.box('metal', (.4, .5, .012)); s.dish(.13, (.1, -.14, .06), fd=.4); s.cyl('gri', .02, .06, (.1, -.14, .03), seg=10); kam(s, .085, .16, kovan='siyahmli'); s.sphere('beyaz', .07, (-.15, .17, .05), 16); s.cyl('koyu', .035, .03, (-.15, .17, .12), seg=14); s.box('beyaz', (.08, .08, .02), (.17, .18, .01))
    s.sphere('beyaz', .05, (.15, .2, .28), 14); s.rod('kucuk2_ahsap', (.2, .3, .2), (.33, .48, .3), .004); s.export('corvus_xl')
@tip
def corvus_xs():                                                    # Mandrake 2 ve Tenzing: aynı ailenin küçük gövdesi, sabit taşan panel (GCAT)
    s = S(.4); _corvus(s, .36, .36, .34, .5, .05); s.box('metal', (.28, .01, .24), (0, -.186, -.02)); s.tube('metal', .13, .04, (0, .2, 0), (90, 0, 0), seg=28)
    with at(s, (0, 0, -.17), YUZ['-z']): s.sphere('beyaz', .055, (.08, 0, .04), 14); s.cyl('koyu', .028, .03, (.08, 0, .095), seg=14); s.box('beyaz', (.09, .09, .015), (-.08, .08, .005)); s.cyl('metal', .035, .03, (-.08, -.08, .015), seg=14)
    with at(s, (-.05, -.19, .0), YUZ['-y']): s.cyl('koyu', .03, .05, (0, 0, .02), seg=16); s.tracker((.12, 0, 0), .022, (0, 20, 0))
    s.export('corvus_xs')
def _cokyuz(s, n, halka, cell):                                    # her yüze ayrı hücre levhası yapışık çokyüzlü gövde
    P = halka; t = bmesh.new(); V = [[t.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)] for r, z in P]
    for A, B in zip(V, V[1:]): [t.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i])) for i in range(n)]
    t.faces.new(V[0][::-1]); t.faces.new(V[-1]); s.put('metal', t)
    for (r0, z0), (r1, z1) in zip(P, P[1:]):
        c = math.cos(math.pi / n); a0, a1 = r0 * c, r1 * c; h = math.hypot(z1 - z0, a1 - a0); e = math.degrees(math.atan2(a0 - a1, z1 - z0)); w0, w1 = 2 * r0 * math.sin(math.pi / n), 2 * r1 * math.sin(math.pi / n)
        for i in range(n):
            with at(s, (0, 0, 0), (0, 0, 360 * (i + .5) / n)):
                with at(s, ((a0 + a1) / 2, 0, (z0 + z1) / 2), (0, 90 - e, 0)):
                    b = bmesh.new(); q = [b.verts.new(v) for v in ((h * .44, -w0 * .44, .003), (h * .44, w0 * .44, .003), (-h * .44, w1 * .44, .003), (-h * .44, -w1 * .44, .003))]; b.faces.new(q); s.put(cell, b, uv=8)
@tip
def fuji_oscar_29():                                                # JAS-2: 26 yüzlü, hücre kaplı çokyüzlü; tepede ve altta çapraz çubuk antenler
    s = S(.4); _cokyuz(s, 8, [(.12, -.235), (.238, -.1), (.238, .1), (.12, .235)], 'hucre'); s.cyl('metal', .1, .012, (0, 0, .238), seg=16); s.cyl('metal', .1, .012, (0, 0, -.238), seg=16)
    for i in range(4):
        with at(s, (0, 0, -.24), (0, 105, 45 + 90 * i)): cubuk(s, 'metal', .2, .003, .008)
    for i in range(2):
        with at(s, (0, 0, .24), (0, 90, 180 * i)): cubuk(s, 'metal', .17, .003, .008)
    s.export('fuji_oscar_29')
@tip
def ten_koh():                                                      # Ten-Koh: yaklaşık 0,5 m küremsi çokyüzlü, karbon elyaf gövde ve hücreler
    s = S(.4); _cokyuz(s, 10, [(.09, -.235), (.2, -.16), (.25, -.06), (.25, .06), (.2, .16), (.09, .235)], 'hucre_koyu'); s.cyl('karbon', .085, .02, (0, 0, .24), seg=20); s.cyl('karbon', .085, .02, (0, 0, -.24), seg=20); s.cyl('cam', .03, .02, (0, 0, -.248), seg=16); [s.cyl('kucuk2_sari', .012, .02, (.055 * math.cos(q), .055 * math.sin(q), .25), seg=8) for q in (0, 2.1, 4.2)]; s.export('ten_koh')

# ==== resmi bulunamayanlar: GCAT biçimi ve ölçüsü + yayımlanmış genel bilgi ====
@tip
def hisaki():                                                       # SPRINT-A: 1 × 1 × 3,9 m, açıklık 7,3 m; altta NEXTAR gövdesi, üstte EXCEED teleskobu, kanat başına tek uzun panel
    s = S(1); s.box('altin', (1.0, 1.0, 1.05), (0, 0, -1.3)); [s.box('beyaz', (.7, .012, .7), (0, d * .505, -1.3)) for d in (1, -1)]; s.box('metal', (1.04, 1.04, .04), (0, 0, -.76)); s.box('siyahmli', (.86, .9, 1.7), (0, 0, .12)); s.box('beyaz', (.7, .012, 1.4), (0, .455, .1)); s.box('siyahmli', (.72, .6, .75), (0, .08, 1.33)); s.box('gri', (.76, .64, .03), (0, .08, 1.72))
    s.tube('koyu', .15, .3, (0, .05, 1.8), seg=28); s.cyl('cam', .13, .02, (0, .05, 1.72), seg=24); s.tracker((-.25, -.3, .98), .07, (20, 0, 0)); s.tracker((.25, -.3, .98), .07, (20, 0, 0)); s.tube('metal', .46, .1, (0, 0, -1.87), seg=36); s.thruster((0, 0, -1.85), .06, (180, 0, 0)); [s.cyl('beyaz', .05, .12, (x, -.42, -1.88), r2=.03, seg=12) for x in (-.4, .4)]
    kanat(s, .95, 2.55, .5, 0, -1.3, '-y', segs=3, yoke=.58, cs=.08); s.export('hisaki')
@tip
def adras_j():                                                      # 0,83 × 0,81 × 1,2 m; iki bölmeli iki kanat (3,7 m), önde yaklaşma kameraları ve lidar
    s = S(.8); s.box('altin', (.81, 1.15, .8)); s.box('metal', (.83, .03, .83), (0, -.58, 0)); s.box('metal', (.83, .03, .83), (0, .58, 0)); [s.box('beyaz', (.012, .7, .5), (d * .41, 0, -.1)) for d in (1, -1)]; huc(s, .6, .5, (0, .2, .405), .06, 'hucre_koyu')
    with at(s, (0, -.6, 0), YUZ['-y']): s.box('siyahmli', (.7, .7, .02)); s.box('koyu', (.2, .16, .1), (-.18, .18, .05)); s.cyl('cam', .05, .02, (-.18, .18, .1), seg=18); [kam(s, .045, .09) for _ in (0,)]; [s.tracker((x, y, .01), .035) for x, y in ((.2, .2), (.2, -.05))]; s.tube('metal', .16, .05, (0, -.12, .02), seg=28); [s.cyl('ayna', .035, .03, (x, -.28, .02), seg=12) for x in (-.25, .25)]
    [s.thruster((x, .6, z), .035, (-90, 0, 0)) for x in (-.28, .28) for z in (-.28, .28)]; [s.box('gri', (.07, .07, .07), (x, y, z)) for x in (-.4, .4) for y in (-.5, .5) for z in (-.41, .41)]; s.cyl('beyaz', .06, .05, (.2, .3, -.42), seg=18); s.box('beyaz', (.14, .14, .03), (-.2, .3, -.41))
    kanat(s, .78, 1.2, .41, 0, .1, segs=2, yoke=.24, cs=.065, cell='hucre_koyu'); s.export('adras_j')
@tip
def kukai():                                                        # STARS-I: iple bağlı ana ve yavru küçük kutu, her birinde açılır kanatçıklar
    s = S(.18)
    for x, h in ((-.38, .25), (.38, .16)):
        with at(s, (x, 0, 0)): s.box('metal', (.16, .16, h)); s.bodycells((.16, .16, h), faces='+y-y', cs=.035); [s.box('arka', (.012, .15, h * .9), (d * .085, 0, 0), bev=0) for d in (1, -1)]; huc(s, .13, .13, (0, 0, h / 2 + .003), .035)
        with at(s, (x, 0, h / 2)): [(s.box('arka', (.1, .15, .004), (0, d * .16, 0), bev=0), huc(s, .09, .14, (0, d * .16, .004), .035)) for d in (1, -1)]
    s.cyl('metal', .03, .04, (-.28, 0, 0), (0, 90, 0), seg=16); s.rod('gri', (-.27, 0, 0), (.3, 0, 0), .0025, 6); s.rod('gri', (.27, 0, 0), (.2, 0, .1), .006); s.box('gri', (.03, .03, .03), (.2, 0, .11))
    with at(s, (-.38, 0, -.13), YUZ['-z']): cubuk(s, 'metal', .16, .0015, .006)
    s.export('kukai')
@tip
def kks_1():                                                        # Kiseki: 15–20 cm küp, gövdeye yapışık hücreler, şerit antenler
    s = S(.18); a = .17; s.box('koyu', (a * .96, a * .96, a * .96)); kose(s, a, a, a, 'metal', .012); s.bodycells((a, a, a), faces='+x-x+y-y+z', cs=.035, inset=.1)
    with at(s, (0, 0, -a / 2), YUZ['-z']): s.box('metal', (.15, .15, .004)); s.cyl('cam', .016, .01, (.03, .03, .004), seg=14); [s.cyl('koyu', .006, .008, (x, -.04, .005), seg=8) for x in (-.04, -.02, 0, .02)]
    [s.box('metal', (.006, .14, .001), (d * .06, d * .15, .08), (d * 12, 0, 0), bev=0) for d in (1, -1)]; s.export('kks_1')
def _kutu50(s, a, kap, yuz='+x-x+y-y', cell='hucre_koyu', cs=.045, ust=True, inset=.07):
    s.box(kap, a); kose(s, *[v * 1.01 for v in a], 'metal', .018); s.bodycells(a, faces=yuz, cs=cs, cell=cell, inset=inset); s.tube('metal', .12, .035, (0, 0, a[2] / 2 + .012), seg=26)
    if ust: [huc(s, a[0] * .3, a[1] * .3, (x * a[0] * .32, y * a[1] * .32, a[2] / 2 + .003), cs, cell) for x in (-1, 1) for y in (-1, 1)]
@tip
def teikyosat_4():                                                  # Oruri: 55 cm küp, deney bölmesi kapağı
    s = S(.5); _kutu50(s, (.52, .52, .52), 'metal', '+x-x+y', 'hucre')
    with at(s, (0, -.262, 0), YUZ['-y']): s.box('ayna', (.44, .44, .012)); s.cyl('gri', .13, .02, (0, .03, .01), seg=28); s.cyl('kucuk2_mavicam', .06, .025, (0, .03, .01), seg=22); [s.cyl('metal', .01, .03, (.11 * math.cos(q), .03 + .11 * math.sin(q), .012), seg=6) for q in np.arange(0, 6.2, 1.047)]
    with at(s, (0, 0, -.26), YUZ['-z']): s.box('gri', (.48, .48, .01)); s.box('beyaz', (.09, .09, .015), (.14, .14, .005)); kam(s, .035, .05)
    for x in (-.2, .2):
        with at(s, (x, .2, -.26), (160, 0, 0)): cubuk(s, 'metal', .17, .0025, .01)
    s.export('teikyosat_4')
@tip
def z_sat():                                                        # 0,5 m kutu, nadirde çok bantlı kızılötesi kamera çifti
    s = S(.5); _kutu50(s, (.48, .48, .48), 'siyahmli', '+x-x-y')
    with at(s, (0, 0, -.24), YUZ['-z']): s.box('metal', (.46, .46, .012)); [(s.tube('koyu', r, h, (x, y, h / 2), seg=22), s.cyl('cam', r * .85, .01, (x, y, h * .4), seg=20)) for r, h, x, y in ((.075, .06, -.1, .05), (.05, .05, .1, .08), (.03, .03, .1, -.05))]; s.box('beyaz', (.09, .09, .015), (-.14, -.15, .005)); s.box('kucuk2_ahsap', (.07, .07, .012), (.15, -.15, .005))
    s.box('ayna', (.36, .01, .36), (0, .244, 0)); s.tracker((.12, .12, .24), .03, (-30, 0, 0)); s.export('z_sat')
@tip
def hibari():                                                       # değişken şekilli uydu: dört yan yüzün başucu kenarından açılan, motorla dönen dört panel
    s = S(.5); s.box('siyahmli', (.46, .46, .5)); kose(s, .47, .47, .5, 'metal', .018); s.box('metal', (.47, .47, .015), (0, 0, .25)); s.bodycells((.46, .46, .5), faces='+x-x+y-y', cs=.045, cell='hucre_koyu', inset=.12)
    for i, e in enumerate((-32, -52, -32, -52)):                      # karşılıklı paneller aynı, komşular farklı açıda (şekil değiştirme)
        with at(s, (0, 0, .24), (0, 0, 90 * i)):
            s.cyl('metal', .02, .3, (.25, 0, 0), (90, 0, 0), seg=12); s.cyl('gri', .03, .06, (.25, .17, 0), (90, 0, 0), seg=14)
            with at(s, (.255, 0, 0), (0, -e, 0)): s.array(.42, .42, (.01, 0, 0), 1, segs=1, cs=.045, cell='hucre_koyu', t=.01)
    with at(s, (0, 0, -.25), YUZ['-z']): kam(s, .06, .1); s.tube('metal', .13, .03, (0, 0, .01), seg=26); s.box('beyaz', (.08, .08, .015), (.15, .15, .004)); s.cyl('koyu', .025, .06, (-.15, .13, .03), seg=14)
    s.tracker((.1, -.1, .25), .03, (30, 0, 0)); s.tracker((-.1, -.1, .25), .03, (30, 0, 0)); s.export('hibari')
@tip
def drums():                                                        # Kawasaki DRUMS: 0,85 m boy; önde sanal hedefler ve uzatma kolu, yaklaşma kameraları
    s = S(.6); s.box('altin', (.58, .8, .55)); s.box('metal', (.6, .02, .57), (0, -.4, 0)); s.box('metal', (.6, .02, .57), (0, .4, 0)); huc(s, .52, .7, (0, 0, .28), .05, 'hucre_koyu'); s.bodycells((.58, .8, .55), faces='+x-x', cs=.05, cell='hucre_koyu', inset=.1)
    with at(s, (0, -.41, 0), YUZ['-y']): [(s.box('gri', (.16, .16, .03), (x, .1, .01)), s.box('kucuk2_turuncu', (.12, .12, .04), (x, .1, .03))) for x in (-.16, .16)]; s.cyl('metal', .04, .05, (0, -.12, .02), seg=18); s.cyl('metal', .02, .05, (0, -.12, .05), seg=14); [s.tracker((x, -.15, 0), .026) for x in (-.14, .14)]
    with at(s, (0, 0, -.275), YUZ['-z']): s.box('ayna', (.4, .4, .012), (0, .1, 0)); s.box('beyaz', (.09, .09, .015), (.18, -.25, .005)); s.cyl('beyaz', .03, .06, (-.18, -.25, .03), r2=.02, seg=12)
    [s.thruster((x, .41, 0), .025, (-90, 0, 0)) for x in (-.1, .1)]; s.export('drums')
@tip
def koyoh():                                                        # Kanazawa Üniversitesi X ışını gözlem uydusu: ıstakoz gözü optiği başucuna bakar
    s = S(.5); s.box('gumus', (.46, .46, .44)); kose(s, .48, .48, .46, 'metal', .018); s.bodycells((.47, .47, .45), faces='+x-x-y', cs=.045, inset=.08)
    with at(s, (0, 0, .23)): s.box('siyahmli', (.3, .3, .03), (.05, 0, .01)); s.lathe('koyu', [(.14, 0), (.12, .06), (.11, .06), (.12, 0)], (.05, 0, .02), (0, 0, 45), 4); s.grid('metal', 4, 4, .15, .15, (.05, 0, .06), .006); s.box('cam', (.15, .15, .006), (.05, 0, .05), bev=0); s.cyl('koyu', .03, .05, (-.16, .14, .025), seg=14); s.tracker((-.16, -.12, 0), .028, (0, -20, 0))
    s.box('ayna', (.36, .01, .34), (0, .237, 0)); s.tube('metal', .12, .035, (0, 0, -.24), seg=26); [s.box('beyaz', (.07, .07, .015), (x, x, -.235)) for x in (-.17, .17)]
    with at(s, (.18, -.18, -.23), (150, 0, 0)): cubuk(s, 'metal', .15, .0025, .01)
    s.export('koyoh')
@tip
def ce_sat():                                                       # Canon CE-SAT-I sınıfı: 0,5 × 0,5 × 0,8 m, 40 cm aynalı teleskop
    s = S(.5); s.box('siyahmli', (.48, .48, .78)); kose(s, .5, .5, .8, 'metal', .02); [s.box('metal', (.5, .5, .015), (0, 0, z)) for z in (-.39, .39)]; s.bodycells((.49, .49, .78), faces='+x-x+y', cs=.05, cell='hucre_koyu', inset=.07); s.box('beyaz', (.4, .01, .6), (0, -.244, .04))
    with at(s, (0, 0, -.4), YUZ['-z']): s.tube('koyu', .215, .05, (0, 0, .015), seg=36, th=.07); s.cyl('cam', .2, .01, (0, 0, .002), seg=32); s.cyl('koyu', .07, .03, (0, 0, .02), seg=20); [s.box('koyu', (.4, .008, .012), (0, 0, .025), (0, 0, 60 * i), bev=0) for i in range(3)]; s.cyl('koyu', .025, .04, (.2, .2, .02), seg=12)
    with at(s, (0, -.25, 0), YUZ['-y']): [s.tracker((x, .22, 0), .03, (-20, x * 150, 0)) for x in (-.1, .1)]; s.box('kucuk2_ahsap', (.08, .08, .012), (0, -.2, .004))
    s.tube('metal', .13, .04, (0, 0, .4), seg=26); s.export('ce_sat')
@tip
def stars_x():                                                      # iki kutu ve ince ip: gerçek ip 1 km'ye kadar açılır, burada kısaltılmış
    s = S(.4); L = 1.3
    with at(s, (0, 0, L)): s.box('metal', (.58, .3, .3)); s.bodycells((.58, .3, .3), faces='+x-x+y-y', cs=.045); huc(s, .5, .24, (0, 0, .153), .045); s.cyl('koyu', .07, .06, (0, 0, -.17), seg=22); s.cyl('metal', .045, .05, (0, 0, -.21), seg=18)
    with at(s, (0, 0, -L)): s.box('metal', (.3, .3, .3)); s.bodycells((.3, .3, .3), faces='+x-x+y-y', cs=.045); s.cyl('koyu', .06, .05, (0, 0, .17), seg=20); s.box('gri', (.24, .24, .01), (0, 0, -.152)); s.cyl('cam', .035, .02, (0, 0, -.16), seg=16)
    s.rod('gri', (0, 0, -L + .18), (0, 0, L - .2), .004, 6)
    with at(s, (0, 0, .1)): s.box('kucuk2_turuncu', (.1, .1, .12)); [s.cyl('koyu', .02, .06, (x, 0, .0), (90, 0, 0), seg=12) for x in (-.06, .06)]
    s.export('stars_x')
@tip
def petrel():                                                       # Umitsubame: 65 kg; ultraviyole gökbilim teleskobu ve tayfsal kamera
    s = S(.5); s.box('altin', (.55, .55, .65)); s.box('metal', (.57, .57, .015), (0, 0, .33)); s.box('metal', (.57, .57, .015), (0, 0, -.33)); kanat(s, .6, .56, .29, 0, .33, segs=1, yoke=.04, cs=.05, cell='hucre_koyu'); s.box('ayna', (.4, .012, .4), (0, .277, 0)); huc(s, .5, .5, (0, 0, .342), .05, 'hucre_koyu')
    with at(s, (0, -.28, .1), YUZ['-y']): s.tube('koyu', .11, .16, (0, .02, .07), seg=28); s.cyl('cam', .1, .01, (0, .02, .04), seg=26); s.tracker((.2, -.02, 0), .028)
    with at(s, (0, 0, -.34), YUZ['-z']): [(s.tube('koyu', .04, .06, (x, y, .03), seg=18), s.cyl('cam', .034, .01, (x, y, .03), seg=16)) for x, y in ((-.1, .08), (.1, .08))]; s.box('beyaz', (.09, .09, .015), (.17, -.17, .004)); s.box('kucuk2_ahsap', (.08, .08, .012), (-.17, -.17, .004))
    s.export('petrel')
@tip
def manligyong():                                                   # yalnız kaba biçimi biliniyor: altın folyolu kutu gövde, nadirde kamera, yanlarda katlı paneller
    s = S(.8); s.box('altin', (.8, .8, 1.1)); s.prism('metal', cokgen(8, .42, 22.5), .06, (0, 0, .57)); [s.box('koyu', (.02, .72, 1.0), (d * .415, 0, 0)) for d in (1, -1)]; [s.box('hucre', (.008, .68, .96), (d * .43, 0, 0), bev=0, uv=7) for d in (1, -1)]; [(s.box('koyu', (.72, .02, 1.0), (0, d * .415, 0)), s.box('hucre', (.68, .008, .96), (0, d * .43, 0), bev=0, uv=7)) for d in (1, -1)]
    with at(s, (0, 0, -.55), YUZ['-z']): s.tube('koyu', .2, .12, (0, 0, .05), seg=30); s.cyl('cam', .18, .01, (0, 0, .03), seg=28); [s.lathe('gri', [(.02, 0), (.03, .05), (.06, .1), (.05, .1), (.02, .05)], (x, x, 0), seg=14) for x in (-.27, .27)]
    s.tracker((.2, 0, .6), .05, (25, 0, 0)); s.export('manligyong')

# ==== Kore (devam) ====
@tip
def neonsat():                                                      # 1 × 0,5 m: gövde ortasında 30 cm sınıfı teleskop kovanı, başucunda dört açılır panel
    s = S(.5); s.M = Matrix.Diagonal((.86, .86, 1.05, 1)); s.box('siyahmli', (.5, .5, .42), (0, 0, .22)); s.box('metal', (.52, .52, .02), (0, 0, .0)); s.box('metal', (.52, .52, .02), (0, 0, .44)); s.cyl('siyahmli', .19, .46, (0, 0, -.24), seg=28); s.tube('koyu', .2, .1, (0, 0, -.45), seg=28); s.cyl('cam', .17, .01, (0, 0, -.44), seg=26); [s.rod('karbon', (x * .22, y * .22, 0), (x * .14, y * .14, -.4), .01) for x in (-1, 1) for y in (-1, 1)]
    for i in range(4):
        with at(s, (0, 0, .44), (0, 0, 90 * i)): s.array(.46, .33, (.27, 0, 0), 1, segs=1, cs=.045, cell='hucre_koyu', t=.012); [s.box('metal', (.04, .04, .02), (.265, y, 0), bev=0) for y in (-.15, .15)]
    huc(s, .46, .46, (0, 0, .455), .045, 'hucre_koyu'); s.box('ayna', (.36, .012, .26), (0, -.253, .22)); s.cyl('metal', .03, .05, (.2, -.26, .1), (90, 0, 0), seg=14); [s.box('beyaz', (.07, .07, .02), (x, .2, -.015)) for x in (-.18, .18)]; s.tracker((.1, .25, .3), .032, (-70, 0, 0)); s.tracker((-.1, .25, .3), .032, (-70, 0, 0)); s.export('neonsat')
@tip
def nextsat_1():                                                    # kutu gövde, üstte silindir bilim yükü, açılır panel çifti
    s = S(.6); s.box('gumus', (.6, .55, .7)); s.box('metal', (.62, .57, .02), (0, 0, .35)); s.box('metal', (.62, .57, .02), (0, 0, -.35)); kanat(s, .72, .62, .32, .24, 0, '-y', segs=1, yoke=.06, cs=.06); s.bodycells((.6, .55, .7), faces='-y', cs=.06, inset=.05)
    s.cyl('altin', .14, .2, (.1, 0, .46), seg=26); s.tube('koyu', .145, .05, (.1, 0, .57), seg=26); s.box('beyaz', (.16, .2, .1), (-.17, .1, .41)); s.tracker((-.17, -.12, .36), .035, (20, 0, 0)); s.box('ayna', (.4, .01, .5), (0, .28, 0))
    with at(s, (0, 0, -.36), YUZ['-z']): s.tube('metal', .17, .05, (0, 0, .02), seg=28); s.box('beyaz', (.09, .09, .015), (.2, .18, .004)); s.cyl('beyaz', .03, .07, (-.2, -.18, .03), r2=.02, seg=12)
    s.export('nextsat_1')
@tip
def nextsat_2():                                                    # X bandı SAR: beş panelli 5,2 × 0,55 m düz anten uçuş boyunca, tek panelli gövde
    s = S(.7); s.box('siyahmli', (.75, .95, .8)); s.box('metal', (.77, .97, .02), (0, 0, .41)); s.box('ayna', (.01, .7, .5), (.38, 0, 0))
    for i in range(5): y = (i - 2) * 1.045; s.box('karbon', (.57, 1.02, .04), (0, y, -.46)); s.box('anten', (.55, 1.0, .012), (0, y, -.486), bev=0); s.patches(3, 5, .52, .97, (0, y, -.494), .06, 'yama', 4, .006)
    [s.rod('metal', (x, d * .47, -.1), (x, d * 1.5, -.44), .012) for x in (-.2, .2) for d in (1, -1)]; [s.box('metal', (.08, .06, .05), (x, y, -.44), bev=0) for x in (-.2, .2) for y in (-1.57, -.52, .52, 1.57)]
    s.box('koyu', (.8, 1.25, .02), (0, 0, .5), bev=0); huc(s, .76, 1.2, (0, 0, .514), .06, 'hucre_koyu'); [s.box('metal', (.04, .04, .08), (x, y, .45), bev=0) for x in (-.3, .3) for y in (-.35, .35)]; s.tracker((.38, .3, .2), .04, (0, 70, 0)); s.tracker((.38, -.3, .2), .04, (0, 70, 0)); s.thruster((-.38, 0, .1), .04, (0, -90, 0)); s.export('nextsat_2')
@tip
def s_step():                                                       # Doory-Sat: gövde, 2,0 × 1,0 m SAR anteni ve güneş paneli tek düz levhada
    s = S(.6); s.box('karbon', (1.02, 2.0, .1)); s.box('gri', (1.04, 2.02, .02), (0, 0, .05)); [huc(s, .47, .47, (x, y, .063), .055, 'hucre_koyu') for x in (-.245, .245) for y in (-.73, -.245, .245, .73)]
    [s.box('anten', (.48, .31, .012), (x, (j - 2.5) * .328, -.054), bev=0) for x in (-.25, .25) for j in range(6)]; [s.patches(3, 2, .46, .3, (x, (j - 2.5) * .328, -.062), .05, 'yama', 4, .006) for x in (-.25, .25) for j in range(6)]
    s.box('metal', (.7, .12, .16), (0, 1.0, .02)); s.thruster((0, 1.06, .02), .04, (-90, 0, 0)); [s.tracker((d * .5, -.6, .0), .035, (0, 90 * d, 0)) for d in (1, -1)]; s.export('s_step')

# ==== NanoAvionics MP42 ve diğer Avrupa ====
def _mp42(s, L, seg, h=.32):                                           # basık kare gövde, delikli duvarlar, 15 inç halka
    s.box('koyu', (.52, .5, h)); [s.box('metal', (.54, .52, .018), (0, 0, z)) for z in (-h / 2, h / 2)]; [s.box('gri', (.012, .42, h * .7), (d * .262, 0, 0)) for d in (1, -1)]; [s.box('ayna', (.4, .012, h * .65), (0, d * .252, 0)) for d in (1, -1)]
    huc(s, .46, .44, (0, 0, h / 2 + .012), .045, 'hucre_koyu'); kanat(s, .5, L, .28, 0, h / 2, segs=seg, yoke=.03, cs=.045, cell='hucre_koyu', back='yesil', t=.008)
@tip
def mp42_spacevan():                                                # Exotrail SpaceVan: MP42 altında küpsat fırlatıcıları, elektrikli itki
    s = S(.5); _mp42(s, 1.42, 4); s.box('metal', (.46, .42, .3), (0, 0, -.32)); [(s.box('koyu', (.2, .36, .012), (x, 0, -.473)), s.box('kucuk2_ahsap', (.18, .015, .02), (x, .17, -.475))) for x in (-.11, .11)]; s.thruster((0, .25, 0), .035, (-90, 0, 0)); s.cyl('metal', .05, .03, (0, .26, 0), (90, 0, 0), seg=18); s.tracker((.15, -.25, .02), .028, (80, 0, 0)); s.tracker((-.15, -.25, .02), .028, (80, 0, 0)); s.export('mp42_spacevan')
@tip
def mp42():                                                         # ARVAKER: denizcilik radarı/AIS gözetimi; kısa kanatlar, nadirde yama dizisi
    s = S(.4); _mp42(s, .24, 1, .3); s.box('beyaz', (.44, .42, .02), (0, 0, -.17)); s.patches(4, 4, .4, .38, (0, 0, -.183), .035, 'yama', 4, .008); s.thruster((0, .25, 0), .03, (-90, 0, 0)); s.tracker((.12, -.25, 0), .026, (80, 0, 0))
    for d in (1, -1):
        with at(s, (d * .2, -.22, -.17), (150, 0, 0)): cubuk(s, 'metal', .3, .003, .01)
    s.export('mp42')
@tip
def eycore():                                                       # Eycore-1: MP42 gövdesinde X bandı SAR paneli
    s = S(.5); _mp42(s, 1.42, 4, .36); s.box('karbon', (.6, 1.6, .05), (0, 0, -.24)); [s.box('anten', (.56, .38, .012), (0, (j - 1.5) * .395, -.27), bev=0) for j in range(4)]; [s.patches(4, 3, .53, .35, (0, (j - 1.5) * .395, -.278), .045, 'yama', 4, .006) for j in range(4)]; [s.rod('metal', (x, d * .25, .05), (x, d * .7, -.22), .01) for x in (-.2, .2) for d in (1, -1)]; s.thruster((0, .25, 0), .035, (-90, 0, 0)); s.export('eycore')
@tip
def mimir_1():                                                      # kutu + 2 panel + anten (GCAT)
    s = S(.5); s.box('siyahmli', (.5, .9, .5)); s.box('metal', (.52, .92, .02), (0, 0, .25)); s.box('metal', (.52, .92, .02), (0, 0, -.25)); kanat(s, .8, .8, .27, 0, .2, segs=2, yoke=.08, cs=.06, cell='hucre_koyu'); s.box('ayna', (.01, .6, .3), (.255, 0, 0)); s.box('ayna', (.01, .6, .3), (-.255, 0, 0))
    with at(s, (0, 0, -.26), YUZ['-z']): s.box('beyaz', (.4, .4, .03), (0, .2, .01)); s.patches(4, 4, .36, .36, (0, .2, .03), .032, 'yama', 8, .01); s.lathe('gri', [(.02, 0), (.03, .06), (.09, .14), (.08, .14), (.02, .06)], (0, -.25, 0), seg=20)
    s.thruster((0, .46, 0), .035, (-90, 0, 0)); s.tracker((.12, -.45, .1), .03, (60, 0, 0)); s.export('mimir_1')
@tip
def hypersat():                                                     # Creotech HyperSat: modüler U yapılı kutu, iki panel, nadirde kamera
    s = S(.5); s.box('siyahmli', (.45, .5, .8)); [s.box('metal', (.47, .52, .015), (0, 0, z)) for z in (-.4, -.13, .13, .4)]; kanat(s, .62, .48, .25, 0, .4, segs=1, yoke=.03, cs=.05, cell='hucre_koyu'); s.bodycells((.45, .5, .25), (0, 0, .265), '-y+y', .045, 'hucre_koyu', .08); s.box('ayna', (.36, .01, .2), (0, -.255, 0))
    with at(s, (0, 0, -.41), YUZ['-z']): s.tube('koyu', .12, .1, (-.05, .05, .04), seg=26); s.cyl('cam', .105, .01, (-.05, .05, .02), seg=24); s.box('beyaz', (.1, .1, .02), (.14, -.16, .005)); s.cyl('beyaz', .025, .06, (.15, .15, .03), r2=.015, seg=12)
    [s.tracker((x, .25, .0), .03, (-80, 0, 0)) for x in (-.1, .1)]; s.tube('metal', .13, .03, (0, 0, .415), seg=26); s.export('hypersat')
@tip
def calistus():                                                     # E-Space gösteri uydusu: 0,6 × 0,4 m ince kutu, tek yana açılan panel (GCAT)
    s = S(.4); s.box('metal', (.4, .6, .14)); s.box('koyu', (.36, .56, .02), (0, 0, .07)); s.box('beyaz', (.34, .34, .02), (0, .1, -.075)); s.patches(4, 4, .3, .3, (0, .1, -.088), .025, 'yama', 8, .008); s.cyl('beyaz', .04, .03, (0, -.2, -.08), seg=18)
    s.array(.56, 1.55, (-.2, 0, .06), -1, segs=4, yoke=.06, cs=.05, cell='hucre_koyu', t=.008); s.thruster((.1, .3, 0), .025, (-90, 0, 0)); s.tracker((.12, -.2, .07), .025, (30, 20, 0)); s.tracker((.2, 0, 0), .022, (0, 90, 0)); s.export('calistus')

# ==== Güney Afrika / Pakistan, Suudi Arabistan ====
@tip
def paktes_1a():                                                    # kutu gövde, tek kanat (GCAT)
    s = S(1); s.box('altin', (1.15, 1.1, 1.3)); s.box('ayna', (.9, .012, .9), (0, .555, 0)); s.box('beyaz', (.012, .8, .9), (.58, 0, 0)); s.box('metal', (1.18, 1.13, .03), (0, 0, .65)); s.box('metal', (1.18, 1.13, .03), (0, 0, -.65)); s.array(1.1, 2.0, (-.58, 0, .1), -1, segs=2, yoke=.42, cs=.08, cell='hucre_koyu', gap=.04)
    with at(s, (0, 0, -.66), YUZ['-z']): s.tube('koyu', .27, .22, (.1, .05, .1), seg=32); s.cyl('cam', .24, .01, (.1, .05, .06), seg=30); s.cyl('koyu', .07, .04, (.1, .05, .12), seg=18); s.lathe('gri', [(.02, 0), (.03, .06), (.09, .14), (.08, .14), (.02, .06)], (-.4, -.38, 0), seg=18); s.box('beyaz', (.12, .12, .02), (-.4, .38, .005))
    s.tube('metal', .3, .06, (0, 0, .68), seg=32); [s.tracker((x, -.35, .65), .05, (30, 0, 0)) for x in (-.15, .15)]; s.thruster((0, 0, .66), .04); s.export('paktes_1a')
@tip
def saudisat_1():                                                   # Saudisat-1C ve SaudiComsat: 20 cm küp, köşelerden çubuk antenler
    s = S(.2); a = .21; s.box('koyu', (a * .95, a * .95, a * .95)); kose(s, a, a, a, 'metal', .012); s.bodycells((a, a, a), faces='+x-x+y-y+z-z', cs=.035, inset=.09)
    for i in range(4):
        with at(s, (0, 0, a / 2), (0, 60, 45 + 90 * i)):
            with at(s, (0, 0, .06)): cubuk(s, 'metal', .12, .0013, .005)
    with at(s, (.06, .06, -a / 2), YUZ['-z']): cubuk(s, 'metal', .1, .0013, .005)
    s.export('saudisat_1')
@tip
def saudisat_3():                                                   # SaudiSat-2, 3 ve 4 sınıfı: 0,5 m kutu, dört yan panel, nadirde kamera (GCAT)
    s = S(.5); s.box('gumus', (.46, .46, .5)); [s.box('metal', (.49, .49, .018), (0, 0, z)) for z in (-.25, .25)]; s.bodycells((.47, .47, .48), faces='+x-x+y-y', cs=.04, inset=.04)
    with at(s, (0, 0, -.26), YUZ['-z']): kam(s, .1, .08, seg=26); s.lathe('gri', [(.015, 0), (.02, .04), (.05, .09), (.045, .09), (.015, .04)], (.16, .16, 0), seg=16); s.cyl('beyaz', .03, .05, (-.16, -.16, .02), seg=14); [s.box('yama', (.06, .06, .01), (x, -x, .004)) for x in (-.16, .16)]
    s.tube('metal', .14, .04, (0, 0, .27), seg=26); s.tracker((.12, .15, .25), .03, (-25, 0, 0)); s.export('saudisat_3')
@tip
def saudisat_5():                                                   # 425 kg, 2 × 1 m: nadirde büyük teleskop, gövdeye yapışık paneller (GCAT kutu)
    s = S(1); s.box('siyahmli', (.95, .95, 1.2), (0, 0, .35)); s.box('metal', (1.0, 1.0, .03), (0, 0, -.25)); s.box('metal', (1.0, 1.0, .03), (0, 0, .95)); s.bodycells((.97, .97, 1.15), (0, 0, .35), '+x-x-y', .08, 'hucre_koyu', .04); s.box('ayna', (.8, .012, .9), (0, .48, .35)); s.cyl('gumus', .36, .65, (0, 0, -.58), seg=36); s.tube('koyu', .38, .14, (0, 0, -.95), seg=36); s.cyl('cam', .33, .02, (0, 0, -.92), seg=32); s.cyl('koyu', .08, .04, (0, 0, -.93), seg=18)
    [s.rod('karbon', (x * .45, y * .45, -.25), (x * .27, y * .27, -.88), .018, 8) for x in (-1, 1) for y in (-1, 1)]; s.dish(.13, (.42, -.42, -.38), (180, 0, 0)); [s.tracker((x, .2, .96), .055, (-30, 0, 0)) for x in (-.15, .15)]; s.tube('metal', .3, .06, (0, 0, .98), seg=32); s.export('saudisat_5')

# ==== Türkiye ====
@tip
def fgn_100():                                                      # Fergani FGN-100: 1 × 1 × 0,4 m sınıfı kutu (GCAT), seyrüsefer/haberleşme anten yüzü
    s = S(.6); s.box('siyahmli', (.9, .9, .36)); [s.box('metal', (.95, .95, .02), (0, 0, z)) for z in (-.18, .18)]; huc(s, .88, .88, (0, 0, .195), .07, 'hucre_koyu'); s.bodycells((.91, .91, .34), faces='+x-x-y', cs=.06, cell='hucre_koyu', inset=.08)
    with at(s, (0, 0, -.19), YUZ['-z']): s.cyl('beyaz', .2, .05, (0, 0, .02), seg=30); s.cyl('anten', .16, .02, (0, 0, .055), seg=28); [s.cyl('yama', .035, .03, (.32 * math.cos(q), .32 * math.sin(q), .02), seg=12) for q in np.arange(.5, 6.7, 1.571)]; s.cyl('beyaz', .03, .08, (.36, .36, .04), r2=.02, seg=12); s.cyl('beyaz', .03, .08, (-.36, -.36, .04), r2=.02, seg=12)
    with at(s, (0, .455, 0), YUZ['+y']): s.cyl('metal', .09, .04, (0, 0, .015), seg=24); s.thruster((0, 0, .02), .045); s.box('ayna', (.25, .24, .01), (-.28, 0, 0)); s.box('ayna', (.25, .24, .01), (.28, 0, 0))
    [s.tracker((x, -.46, .08), .03, (80, 0, 0)) for x in (-.4, .4)]; s.export('fgn_100')
@tip
def frg_100():                                                      # FRG-100: 0,5 m kutu, 150 kg (GCAT)
    s = S(.5); s.box('koyu', (.48, .48, .48)); kose(s, .5, .5, .5, 'metal', .02); s.bodycells((.49, .49, .49), faces='+x-x-y+z', cs=.05, cell='hucre_koyu', inset=.06)
    with at(s, (0, 0, -.25), YUZ['-z']): s.box('beyaz', (.36, .36, .02)); s.patches(3, 3, .32, .32, (0, 0, .015), .04, 'yama', 12, .01); [s.cyl('beyaz', .02, .05, (x, x, .02), seg=10) for x in (-.21, .21)]
    s.cyl('metal', .08, .03, (0, .25, 0), (90, 0, 0), seg=24); s.thruster((0, .25, 0), .035, (-90, 0, 0)); s.tracker((.15, .24, .15), .026, (-80, 0, 0)); s.export('frg_100')

# ==== Birleşik Krallık, BAE ====
@tip
def uosat():                                                        # UoSAT modüler gövdesi: 0,35 × 0,35 × 0,6 m, dört hücre yüzü, 6 m çekim gradyanı kolu, nadirde VHF/UHF antenler
    s = S(.45); s.box('gumus', (.35, .35, .56)); [s.box('metal', (.37, .37, .018), (0, 0, z)) for z in (-.29, .29)]; s.bodycells((.36, .36, .56), faces='+x-x+y-y', cs=.035, inset=.03); s.cyl('metal', .06, .1, (0, 0, .34), seg=18); s.rod('metal', (0, 0, .38), (0, 0, 5.85), .011, 8); s.cyl('gri', .055, .12, (0, 0, 5.9), seg=14); s.box('gri', (.08, .08, .05), (.11, .11, .32))
    for i in range(4):
        with at(s, (.15 * math.cos(math.radians(45 + 90 * i)), .15 * math.sin(math.radians(45 + 90 * i)), -.3), (0, 150, 45 + 90 * i)): cubuk(s, 'metal', .42, .003, .01)
    with at(s, (0, 0, -.3), YUZ['-z']): s.cyl('cam', .035, .04, (0, .05, .01), seg=16); s.cyl('beyaz', .03, .1, (0, -.07, .05), r2=.018, seg=12); s.cyl('yama', .03, .012, (.1, 0, .005), seg=12)
    s.export('uosat')
@tip
def p10():                                                          # AC1 / Titania: kesik piramit gövde, eğik yüzlerde hücreler (GCAT)
    s = S(.6); s.cyl('metal', .62, .85, (0, 0, 0), (0, 0, 45), r2=.36, seg=4); e = math.degrees(math.atan2((.62 - .36) * math.cos(math.pi / 4), .85))
    for i in range(4):
        with at(s, (0, 0, 0), (0, 0, 90 * i)):
            with at(s, (.3466 + .004, 0, 0), (0, 90 - e, 0)):
                if i == 3: s.box('ayna', (.5, .4, .008)); s.cyl('koyu', .06, .06, (.1, .08, .03), seg=20); s.cyl('koyu', .04, .05, (.1, -.09, .025), seg=16)
                else: b = bmesh.new(); q = [b.verts.new(v) for v in ((.39, -.36, .003), (.39, .36, .003), (-.39, .2, .003), (-.39, -.2, .003))]; b.faces.new(q); s.put('hucre_koyu', b, uv=8)
    s.box('metal', (.9, .9, .02), (0, 0, -.43)); s.box('siyahmli', (.52, .52, .03), (0, 0, .43)); s.tube('metal', .17, .05, (0, 0, .46), seg=28); [s.tracker((x, .18, .44), .03, (-25, 0, 0)) for x in (-.1, .1)]
    with at(s, (0, 0, -.44), YUZ['-z']): s.box('beyaz', (.6, .6, .02), (0, .08, .01)); s.patches(5, 5, .56, .56, (0, .08, .025), .04, 'yama', 8, .01); [s.cyl('beyaz', .04, .06, (x, -.35, .03), r2=.025, seg=14) for x in (-.3, .3)]
    s.export('p10')
@tip
def forgestar():                                                    # ForgeStar-1: 0,2 × 0,5 × 0,5 m kutu; katlı ısı siperi paketi
    s = S(.4); s.box('metal', (.46, .46, .2)); [s.box('gri', (.48, .48, .012), (0, 0, z)) for z in (-.1, .1)]; [huc(s, .2, .2, (x, y, .11), .045, 'hucre_koyu') for x in (-.11, .11) for y in (-.11, .11)]; s.bodycells((.465, .465, .19), faces='+x-x', cs=.045, cell='hucre_koyu', inset=.1)
    with at(s, (0, 0, -.106), YUZ['-z']): s.cyl('gumus', .17, .1, (0, 0, .05), seg=30); s.tube('metal', .175, .02, (0, 0, .09), seg=30); s.sphere('gumus', .04, (0, 0, .1), 14); [s.rod('kucuk2_ahsap', (.165 * math.cos(q), .165 * math.sin(q), 0), (.165 * math.cos(q), .165 * math.sin(q), .1), .006, 5) for q in np.arange(0, 6.2, .524)]
    with at(s, (0, -.232, 0), YUZ['-y']): s.box('ayna', (.3, .13, .008)); s.cyl('koyu', .02, .03, (.17, 0, .01), seg=12); s.box('beyaz', (.06, .06, .01), (-.18, 0, .003))
    s.thruster((0, .23, 0), .025, (-90, 0, 0)); s.export('forgestar')
@tip
def etihad_sat():                                                   # SAR uydusu: kutu gövde, iki kanat, nadirde uçuş boyunca düz anten (GCAT + SAR görevi)
    s = S(.8); s.box('siyahmli', (.85, .95, .8)); s.box('metal', (.87, .97, .02), (0, 0, .41)); [s.box('ayna', (.6, .01, .5), (0, d * .48, 0)) for d in (1, -1)]; kanat(s, .85, 1.8, .43, 0, .2, segs=3, yoke=.25, cs=.07, cell='hucre_koyu')
    s.box('karbon', (.8, 2.2, .06), (0, 0, -.46)); [s.box('anten', (.76, .52, .012), (0, (j - 1.5) * .545, -.497), bev=0) for j in range(4)]; [s.patches(5, 3, .73, .49, (0, (j - 1.5) * .545, -.505), .05, 'yama', 4, .006) for j in range(4)]; [s.rod('metal', (x, d * .47, 0), (x, d * 1.0, -.43), .014) for x in (-.3, .3) for d in (1, -1)]
    s.dish(.12, (.3, .3, .5), (0, 0, 0)); [s.tracker((x, -.3, .41), .045, (25, 0, 0)) for x in (-.25, -.05)]; s.thruster((0, 0, .41), .045); s.export('etihad_sat')
def _yamuk(s, ust, alt, d, h, kap): s.prism(kap, [(-alt / 2, -h / 2), (alt / 2, -h / 2), (ust / 2, h / 2), (-ust / 2, h / 2)], d, rot=(90, 0, 0))
@tip
def longbow():                                                      # Loft Longbow (Airbus Arrow türevi): prizma gövde, iki kanat, yük güvertesinde kameralar
    s = S(.8); _yamuk(s, .7, 1.05, 1.25, .8, 'gumus'); s.box('beyaz', (.012, 1.0, .6), (.46, 0, 0), (0, 12, 0)); s.box('beyaz', (.012, 1.0, .6), (-.46, 0, 0), (0, -12, 0)); s.box('metal', (1.1, 1.28, .03), (0, 0, -.41)); s.box('siyahmli', (.85, .9, .18), (0, .1, -.5))
    with at(s, (0, 0, -.59), YUZ['-z']): s.tube('koyu', .14, .16, (.15, .1, .06), seg=28); s.cyl('cam', .125, .01, (.15, .1, .05), seg=26); s.tube('koyu', .07, .1, (-.2, .15, .04), seg=20); s.cyl('cam', .06, .01, (-.2, .15, .04), seg=18); s.box('beyaz', (.16, .16, .03), (-.22, -.2, .01)); s.lathe('gri', [(.02, 0), (.03, .05), (.07, .11), (.06, .11), (.02, .05)], (.22, -.25, 0), seg=16)
    s.box('siyahmli', (.6, .9, .05), (0, 0, .42)); s.thruster((0, .64, 0), .05, (-90, 0, 0)); [s.tracker((x, -.35, .43), .045, (25, 0, 0)) for x in (-.15, .15)]; kanat(s, 1.0, 1.6, .44, 0, .15, segs=2, yoke=.45, cs=.08, cell='hucre_koyu'); s.export('longbow')
@tip
def arrow_loft():                                                   # Airbus Arrow: OneWeb gövdesi, haberleşme antenleri yerine çok yüklü nadir güvertesi (YAM, EDC)
    s = S(.6); s.prism('gumus', [(-.5, -.5), (.5, -.5), (.32, .5), (-.32, .5)], 1.0, (0, 0, .1)); s.box('beyaz', (.86, .03, .8), (0, -.52, .1)); s.box('altin', (.6, .5, .05), (0, 0, .62)); s.box('metal', (1.0, 1.02, .03), (0, 0, -.42)); s.box('siyahmli', (.42, .8, .26), (-.23, 0, -.55)); s.box('ayna', (.3, .3, .2), (.25, -.28, -.53)); s.box('gri', (.32, .35, .14), (.24, .2, -.5))
    with at(s, (0, 0, -.68), YUZ['-z']): s.tube('koyu', .11, .1, (-.23, .1, .02), seg=24); s.cyl('cam', .1, .01, (-.23, .1, .02), seg=22); s.box('beyaz', (.12, .12, .02), (-.23, -.22, .005))
    s.dish(.12, (.25, .2, -.64), (180, 0, 0)); s.cyl('koyu', .05, .08, (.25, -.28, -.66), seg=18); s.thruster((0, .5, .2), .05, (-90, 0, 0)); s.tracker((.2, .1, .63), .045, (20, 0, 0)); s.tracker((-.2, .1, .63), .045, (-20, 0, 0)); kanat(s, .95, 1.7, .42, 0, .2, segs=2, yoke=.4, cs=.08); s.export('arrow_loft')

# ==== ABD (devam) ====
def _opt(s, loc, rot=(0, 0, 0), r=.07):                                # optik bağlantı ucu: çatal üzerinde küçük teleskop başı
    with at(s, loc, rot): s.cyl('metal', r, r * .8, (0, 0, r * .4), seg=18); s.sphere('beyaz', r, (0, 0, r * 1.5), 16); s.cyl('koyu', r * .55, r * .7, (0, -r * .8, r * 1.5), (90, 0, 0), seg=16)
@tip
def s_class():                                                      # York S-CLASS (SDA taşıma katmanı): 1 × 0,6 m kutu, iki panel, nadirde Ka bandı diziler, yanlarda optik uçlar
    s = S(.6); s.box('siyahmli', (.6, .95, .55)); [s.box('metal', (.62, .97, .02), (0, 0, z)) for z in (-.28, .28)]; [s.box('beyaz', (.012, .6, .36), (d * .305, 0, 0)) for d in (1, -1)]; kanat(s, .92, .6, .31, 0, .28, segs=1, yoke=.09, cs=.065, cell='hucre_koyu')
    with at(s, (0, 0, -.29), YUZ['-z']): [(s.box('beyaz', (.24, .24, .035), (x, .27, .012)), s.box('koyu', (.21, .21, .01), (x, .27, .032))) for x in (-.145, .145)]; s.box('kucuk2_ahsap', (.5, .3, .03), (0, -.05, .01)); s.patches(5, 3, .46, .27, (0, -.05, .03), .03, 'yama', 10, .012); s.cyl('beyaz', .06, .05, (0, -.35, .02), seg=18)
    _opt(s, (.17, -.33, .28)); _opt(s, (-.17, .33, .28), (0, 0, 180)); s.thruster((0, .49, 0), .04, (-90, 0, 0)); [s.tracker((x, -.48, .1), .03, (75, 0, 0)) for x in (-.2, .2)]; s.export('s_class')
@tip
def s_class_bard():                                                 # Bard: S-CLASS gövdesi, dört panel (GCAT)
    s = S(.6); s.box('siyahmli', (.6, .6, .9)); [s.box('metal', (.62, .62, .02), (0, 0, z)) for z in (-.45, .45)]; [s.box('beyaz', (.4, .012, .5), (0, d * .305, 0)) for d in (1, -1)]
    for i in range(4):
        with at(s, (0, 0, .45), (0, 0, 90 * i)): s.array(.56, .64, (.31, 0, 0), 1, segs=1, yoke=.05, cs=.06, cell='hucre_koyu')
    with at(s, (0, 0, -.46), YUZ['-z']): s.box('beyaz', (.26, .26, .035), (.13, .13, .012)); s.dish(.12, (-.14, .14, .04), fd=.4); s.box('gri', (.45, .18, .03), (0, -.18, .01))
    _opt(s, (.1, -.12, .46)); s.thruster((-.15, .15, .45), .035); s.tracker((.2, .2, .45), .03, (-30, 20, 0)); s.export('s_class_bard')
@tip
def mavericks():                                                    # Wildfire: 1 × 0,4 m ince gövde, iki kanat, düz dizi antenler ve optik uçlar (GCAT + görev bilgisi)
    s = S(.6); s.box('metal', (.42, 1.0, .5)); s.box('siyahmli', (.43, .7, .51)); [s.box('metal', (.45, 1.02, .018), (0, 0, z)) for z in (-.255, .255)]; kanat(s, .7, .95, .23, 0, .1, segs=2, yoke=.1, cs=.06, cell='hucre_koyu')
    with at(s, (0, 0, -.265), YUZ['-z']): s.box('anten', (.38, .38, .03), (0, .27, .01)); s.grid('gri', 6, 6, .36, .36, (0, .27, .027), .006); s.box('beyaz', (.36, .3, .03), (0, -.12, .01)); s.cyl('beyaz', .07, .04, (0, -.38, .02), seg=20)
    _opt(s, (0, -.33, .26), r=.06); _opt(s, (0, .05, .26), (0, 0, 180), .06); _opt(s, (0, .38, .26), (0, 0, 180), .06); s.thruster((.1, .51, 0), .035, (-90, 0, 0)); s.box('ayna', (.3, .01, .3), (0, -.505, 0)); s.export('mavericks')
@tip
def orbcomm_g2():                                                   # SN-100A: 1 × 1 × 0,5 m gövde, bir yanda dört bölmeli panel, öbür yanda 8 m sarmal VHF anten kolu
    s = S(1); s.box('altin', (.95, .5, .95)); [s.box('metal', (1.0, .03, 1.0), (0, d * .25, 0)) for d in (1, -1)]; [s.box('ayna', (.7, .01, .7), (0, d * .27, 0)) for d in (1, -1)]; s.array(.95, 3.4, (.48, 0, 0), 1, segs=4, yoke=.35, cs=.08)
    with at(s, (-.48, 0, 0), YUZ['-x']):
        s.cyl('beyaz', .16, .25, (0, 0, .12), seg=24); s.rod('metal', (0, 0, .2), (0, 0, 8.0), .02, 8); n = 72
        for f in (0, math.pi):
            P = [(.125 * math.cos(f + i * .698), .125 * math.sin(f + i * .698), .4 + 7.5 * i / n) for i in range(n + 1)]; [s.rod('kucuk2_ahsap', P[i], P[i + 1], .009, 3) for i in range(n)]
        [s.cyl('beyaz', .13, .012, (0, 0, z), seg=14) for z in np.linspace(.4, 7.9, 6)]
    with at(s, (0, 0, -.5), YUZ['-z']): s.cyl('beyaz', .1, .12, (.2, 0, .06), r2=.06, seg=18); s.box('beyaz', (.15, .15, .02), (-.2, .1, .01))
    s.tracker((.2, -.1, .48), .045, (25, 0, 0)); s.thruster((-.2, .1, .5), .04); s.export('orbcomm_g2')
@tip
def microstar():                                                    # Orbcomm 1. kuşak: 1 m çaplı, 17 cm kalın disk; iki yana açılan yuvarlak paneller, nadire uzanan anten kolu
    s = S(.6); R = .52
    with at(s, (0, 0, 1.6), (90, 0, 0)):
        s.cyl('altin', R, .15, seg=40); [s.tube('metal', R * 1.01, .02, (0, 0, z), seg=40) for z in (-.075, .075)]; s.cyl('ayna', R * .7, .01, (0, 0, .08), seg=32)
        for d in (1, -1):
            with at(s, (d * 1.1, 0, 0), (-55, 0, 0)): s.cyl('arka', R, .02, seg=40); s.cyl('hucre', R * .97, .006, (0, 0, .012), seg=40, uv=9); s.cyl('beyaz', R * .9, .006, (0, 0, -.012), seg=36)
            s.rod('metal', (d * R, 0, 0), (d * .62, 0, 0), .025, 8)
    s.box('karbon', (.09, .1, 3.2), (0, 0, -.5)); [s.box('metal', (.12, .13, .04), (0, 0, z)) for z in (1.05, .3, -.45, -1.2, -2.1)]
    for z in (.65, -.1, -.85): [s.rod('metal', (0, 0, z), (d * .3, 0, z - .22), .008) for d in (1, -1)]; [s.rod('metal', (0, 0, z), (0, d * .3, z - .22), .008) for d in (1, -1)]
    [s.rod('metal', (0, 0, -1.6), (.45 * math.cos(q), .45 * math.sin(q), -1.9), .006) for q in np.arange(.785, 6.3, 1.571)]; s.export('microstar')
def _halo(s, firesat):
    s.box('siyahmli', (.75, 1.1, .6)); [s.box('metal', (.78, 1.13, .02), (0, 0, z)) for z in (-.3, .3)]; [s.box('ayna', (.012, .7, .4), (d * .38, 0, 0)) for d in (1, -1)]; kanat(s, .8, 1.75, .39, 0, .3, segs=3, yoke=.3, cs=.065, cell='hucre_koyu')
    _yildiz = [s.tracker((x, .56, .15), .04, (-70, 0, 0)) for x in (-.2, .2)]; s.thruster((0, .56, -.05), .05, (-90, 0, 0)); huc(s, .7, 1.05, (0, 0, .315), .065, 'hucre_koyu')
@tip
def muon_halo():                                                    # Vindler / SERT: Halo gövdesi, nadirde RF alıcı dizileri
    s = S(.7); _halo(s, False)
    with at(s, (0, 0, -.31), YUZ['-z']): s.box('beyaz', (.68, .55, .04), (0, .2, .015)); s.patches(6, 5, .64, .51, (0, .2, .042), .04, 'yama', 10, .012); s.box('kucuk2_ahsap', (.3, .3, .03), (-.18, -.3, .01)); [s.lathe('gri', [(.015, 0), (.02, .05), (.06, .1), (.05, .1), (.015, .05)], (.18, y, 0), seg=14) for y in (-.2, -.38)]
    s.export('muon_halo')
@tip
def muon_firesat():                                                 # FireSat: aynı gövde, nadirde altı bantlı kızılötesi tarayıcı kamera
    s = S(.7); _halo(s, True); s.box('siyahmli', (.6, .62, .35), (0, .1, -.48)); s.box('ayna', (.62, .3, .25), (0, .1, -.45))
    with at(s, (0, .1, -.655), YUZ['-z']): [(s.tube('koyu', .11, .1, (x, 0, .03), seg=24), s.cyl('cam', .1, .01, (x, 0, .02), seg=22)) for x in (-.15, .15)]; [s.cyl('cam', .03, .03, (x, .22, .0), seg=14) for x in (-.1, .1)]
    with at(s, (0, -.38, -.31), YUZ['-z']): s.box('beyaz', (.2, .2, .03), (-.15, 0, .01)); s.dish(.09, (.18, 0, .04))
    s.export('muon_firesat')
@tip
def calsphere():                                                    # NRL 14 inç küre (Dragsphere, Calsphere, Tempsat): edilgen metal küre, ekvator dikişi
    s = S(.35); s.sphere('ayna', .178, seg=40); s.tube('metal', .1795, .006, seg=40, th=.03); s.cyl('metal', .02, .004, (0, 0, .178), seg=16); s.cyl('metal', .02, .004, (0, 0, -.178), seg=16); s.export('calsphere')
@tip
def lynk_tower():                                                   # Lynk Tower: 1 × 1 × 0,15 m düz gövde; bir yüz dizi anten, öbür yüz güneş hücresi
    s = S(.6); s.box('metal', (1.0, 1.0, .11)); s.box('gri', (.96, .96, .03), (0, 0, .055)); [huc(s, .3, .3, ((i - 1) * .315, (j - 1) * .315, .073), .05, 'hucre_koyu') for i in range(3) for j in range(3)]
    [s.box('beyaz', (.46, .46, .025), (x, y, -.062)) for x in (-.24, .24) for y in (-.24, .24)]; [s.box('yama', (.14, .14, .008), (x + a, y + b, -.078), bev=0) for x in (-.24, .24) for y in (-.24, .24) for a in (-.11, .11) for b in (-.11, .11)]
    for d in (1, -1): s.box('ayna', (.3, .008, .07), (.2 * d, d * .502, 0)); s.cyl('koyu', .02, .03, (-.25 * d, d * .505, 0), (90, 0, 0), seg=12)
    s.thruster((0, .5, 0), .025, (-90, 0, 0)); s.cyl('beyaz', .025, .05, (.45, -.45, -.09), seg=12); s.export('lynk_tower')
