# kucuk1: çeşitli ülkelerin küçük uydu tasarımları (GCAT gövde adına göre). Resim ve ölçü kaynakları: site/lib/uydu/kucuk1.js
from contextlib import contextmanager
MATS['kucuk1_kahve'] = ((0.20, 0.10, 0.055), 0.2, 0.55, None); MATS['kucuk1_sari'] = ((0.80, 0.62, 0.12), 0.1, 0.5, None); MATS['kucuk1_turuncu'] = ((0.62, 0.27, 0.10), 0.3, 0.4, None)
MATS['kucuk1_ten'] = ((0.66, 0.53, 0.34), 0.1, 0.6, None); MATS['kucuk1_haki'] = ((0.42, 0.28, 0.08), 0.35, 0.45, None); MATS['kucuk1_ag'] = ((0.60, 0.44, 0.16), 0.4, 0.5, None)
R = lambda a, x: Matrix.Rotation(math.radians(a), 4, x)
Tr = lambda x=0, y=0, z=0: Matrix.Translation((x, y, z))
@contextmanager
def cer(s, m):                                                       # yerel çerçeve
    T = s.M; s.M = T @ m
    try: yield
    finally: s.M = T
def yz(s, sz, f, c=(0, 0, 0)):                                        # sz kutusunun f yüzü: yerel +Z dışarı, y yukarı (±z yüzlerinde y = Y)
    i = 'xyz'.index(f[1]); n = Vector((0, 0, 0)); n[i] = 1 if f[0] == '+' else -1; y = Vector((0, 0, 1)) if i < 2 else Vector((0, 1, 0)); x = y.cross(n)
    return cer(s, Matrix.Translation(Vector(c) + n * sz[i] / 2) @ Matrix((x, y, n)).transposed().to_4x4())
def lev(s, m, w, h, x=0, y=0, t=.004, z=0, uv=None): s.box(m, (w, h, t), (x, y, z + t / 2), bev=0, uv=uv)              # yüze yapışık levha
def hz(s, w, h, x=0, y=0, cs=.04, cell='hucre', fr=None, t=.004, k=.008, z=0):                                      # hücre alanı (fr: çerçeve malzemesi)
    if fr: lev(s, fr, w + 2 * k, h + 2 * k, x, y, t * .7, z)
    lev(s, cell, w, h, x, y, t, z, 1 / (cs * 2))
def goz(s, r, h, x=0, y=0, m='koyu', z=0):                            # teleskop / mercek kovanı
    with cer(s, Tr(x, y, z)): s.tube(m, r, h, (0, 0, h / 2), th=.1, seg=20); s.cyl('cam', r * .92, h * .1, (0, 0, h * .25), seg=20)
def tel(s, r, h, x=0, y=0, m='koyu', z=0, dis=None):                  # ikincil aynalı teleskop
    with cer(s, Tr(x, y, z)):
        s.tube(dis or m, r, h, (0, 0, h / 2), th=.06, seg=28); s.cyl('ayna', r * .9, h * .06, (0, 0, h * .1), seg=24); s.cyl('koyu', r * .28, h * .12, (0, 0, h * .8), seg=12)
        for k in range(3): a = k * 2.0944; s.rod('koyu', (0, 0, h * .8), (r * .94 * math.cos(a), r * .94 * math.sin(a), h * .8), r * .025, 4)
def kpk(s, m, r, h, x=0, y=0, r2=None, seg=16, z=0): s.cyl(m, r, h, (x, y, z + h / 2), r2=r2, seg=seg)
def halka(s, r, h=.03, x=0, y=0, m='metal', seg=28): s.tube(m, r, h, (x, y, h / 2), th=.14, seg=seg)
def cerceve(s, m, sz, t, c=(0, 0, 0)):                                 # on iki ayrıt
    for i in range(3):
        j, k = [q for q in range(3) if q != i]
        for a in (-1, 1):
            for b in (-1, 1): d = [t] * 3; d[i] = sz[i]; p = list(c); p[j] += a * (sz[j] - t * .8) / 2; p[k] += b * (sz[k] - t * .8) / 2; s.box(m, d, p, bev=0)
def pan(s, w, l, T, cs=.05, segs=1, cell='hucre', back='karbon', t=.01, gap=.01, yoke=0): # T çerçevesinde +X boyunca panel, hücre +Z
    with cer(s, T): s.array(w, l, (0, 0, 0), 1, segs=segs, t=t, cell=cell, cs=cs, gap=gap, back=back, yoke=yoke)

# ---- Kanada ----
@tip
def hawk_pathfinder():
    s = S(.25); B = (.2, .44, .2); s.box('metal', B)
    with yz(s, B, '+z'): lev(s, 'beyaz', .2, .44, t=.003); [hz(s, .078, .31, x, .03) for x in (-.045, .045)]; [lev(s, 'metal', .06, .05, x, -.17, .006) for x in (-.045, .045)]
    for f in ('+x', '-x'):
        with yz(s, B, f):
            lev(s, 'koyu', .43, .19, t=.003); g = 1 if f == '+x' else -1; [hz(s, .075, .15, g * x, .0) for x in (.03, .12)]; lev(s, 'beyaz', .05, .07, -g * .1, .045, .008); [lev(s, 'beyaz', .035, .035, -g * x, -.05, .008) for x in (.07, .115)]; [lev(s, 'gri', .012, .012, -g * x, -.05, .01) for x in (.07, .115)]; lev(s, 'altin', .035, .03, -g * .175, .07, .006)
    with yz(s, B, '-z'): lev(s, 'koyu', .19, .43, t=.003); kpk(s, 'beyaz', .025, .055, .0, .13); hz(s, .15, .15, 0, -.1); lev(s, 'beyaz', .06, .06, 0, .03, .007)
    with yz(s, B, '-y'): lev(s, 'beyaz', .2, .2, t=.003); [lev(s, 'kucuk1_ten', .085, .085, x, y, .009) for x, y in ((-.047, .047), (.047, .047), (-.047, -.047))]
    with yz(s, B, '+y'): hz(s, .16, .16)
    for x in (-1, 1):
        for z in (-1, 1): s.rod('metal', (x * .095, .2, z * .095), (x * .2, .29, z * .2), .0022, 5)
    s.box('metal', (.25, .014, .0015), (.225, .17, -.06), (0, 0, 8), bev=0); s.box('altin', (.02, .03, .03), (.106, .165, -.06)); s.export('hawk_pathfinder')
@tip
def hawk_nemo():
    s = S(.35); B = (.34, .34, .4); s.box('siyahmli', B); cerceve(s, 'gri', B, .016)
    for f in ('+y', '-y'):
        with yz(s, B, f): [hz(s, .13, .15, x, y, cell='hucre_koyu') for x in (-.075, .075) for y in (-.09, .09)]; lev(s, 'beyaz', .05, .05, 0, 0, .01)
    with yz(s, B, '+z'): [hz(s, .13, .13, x, y, cell='hucre_koyu') for x in (-.075, .075) for y in (-.075, .075)]; kpk(s, 'beyaz', .025, .03, .13, .13)
    with yz(s, B, '-z'): halka(s, .1, .035); kpk(s, 'anten', .085, .025); kpk(s, 'beyaz', .035, .06, .125, -.125); [lev(s, 'kucuk1_ten', .06, .06, x, y, .01) for x, y in ((-.12, .12), (-.12, -.12))]; s.rod('metal', (.14, .14, 0), (.25, .28, .33), .004); goz(s, .02, .03, .13, .02)
    for d in (1, -1):
        with cer(s, Tr(d * .17, 0, .12) @ (R(180, 'Z') if d < 0 else Matrix.Identity(4))): s.box('koyu', (.07, .06, .05), (.03, 0, 0)); s.box('beyaz', (.34, .34, .01), (.235, 0, 0), bev=0); s.box('hucre_koyu', (.31, .31, .004), (.235, 0, .006), bev=0, uv=1 / .1)
    s.export('hawk_nemo')
def _gnb(s, m, B=(.2, .2, .2)): s.box(m, B, bev=.002); cerceve(s, 'metal', B, .008)
def _direk(s, p, q, m='metal', u=(.022, .032, .035)): s.rod('gri', p, q, .005, 8); s.box(m, u, q)
@tip
def brite():                                                        # GNB, tek teleskoplu BRITE
    s = S(.2); B = (.2, .2, .2); _gnb(s, 'kucuk1_kahve')
    with yz(s, B, '+z'): [hz(s, .045, .11, x, y, cs=.022, cell='hucre_koyu') for x, y in ((-.068, .02), (.068, .02))]; hz(s, .11, .035, -.02, -.075, cs=.022, cell='hucre_koyu'); goz(s, .025, .012, .012, -.02); goz(s, .013, .01, -.005, .05)
    for f in ('+y', '-y', '+x', '-x', '-z'):
        with yz(s, B, f): lev(s, 'metal', .19, .19, t=.002); [hz(s, .08, .15, x, .012, cs=.022, cell='hucre_koyu') for x in (-.046, .046)]; lev(s, 'altin', .055, .05, .0 if f[1] != 'x' else .06, -.062, .007)
    for y in (-1, 1):
        for z in (-1, 1): s.rod('kucuk1_ten', (-.098, y * .092, z * .092), (-.24, y * .15, z * .15), .0018, 5); s.sphere('beyaz', .004, (-.24, y * .15, z * .15), 8)
    _direk(s, (.1, .05, -.05), (.19, .05, -.05)); s.export('brite')
@tip
def canx45():
    s = S(.2); B = (.2, .2, .2); _gnb(s, 'beyaz'); [s.box('kucuk1_ten', (.212, .212, .012), (0, 0, z)) for z in (-.1, .1)]
    for f in ('+x', '-x', '+y', '-y'):
        with yz(s, B, f): [hz(s, .06, .07, x, y, cs=.02, cell='hucre_koyu') for x in (-.062, .062) for y in (-.045, .045)]; lev(s, 'altin' if f[1] == 'y' else 'gri', .036, .036, 0, .01, .007); lev(s, 'beyaz', .022, .022, 0, .01, .009)
    for f in ('+z', '-z'):
        with yz(s, B, f, (0, 0, 0)): lev(s, 'beyaz', .19, .19, t=.008); [hz(s, .055, .075, x, y, cs=.02, cell='hucre_koyu', t=.011) for x in (-.06, .06) for y in (-.045, .045)]; lev(s, 'gri', .045, .045, 0, 0, .013)
    with yz(s, B, '+x'): [kpk(s, 'koyu', .004, .01, x, y, seg=8) for x in (-.014, .014) for y in (-.05, -.075)]
    for y in (-1, 1):
        for z in (-1, 1): s.rod('metal', (-.1, y * .095, z * .095), (-.21, y * .16, z * .16), .0016, 5)
    _direk(s, (.03, .03, .1), (.03, .03, .2), 'kucuk1_ten'); s.rod('metal', (-.04, .04, .1), (-.04, .04, .22), .0016, 5); s.export('canx45')
def _norsat(s):                                                     # gövde 440 × 200 × 267 mm; iki kanat gövdenin uzun kenarları boyunca
    B = (.2, .44, .267); s.box('beyaz', B); cerceve(s, 'metal', B, .01)
    for f in ('+x', '-x'):
        with yz(s, B, f): [lev(s, 'hucre_koyu', .034, .13, -.16 + i * .046, .0, .004, 0, 12) for i in range(8)]
    with yz(s, B, '-y'): [hz(s, .07, .1, x, .06, cs=.02, cell='hucre_koyu') for x in (-.045, .045)]; kpk(s, 'kucuk1_ten', .032, .008, 0, -.07); kpk(s, 'beyaz', .018, .012, 0, -.07)
    with yz(s, B, '+y'): [hz(s, .07, .16, x, 0, cs=.02, cell='hucre_koyu') for x in (-.045, .045)]
    for d in (1, -1):
        for y in (-.17, .17): s.rod('metal', (d * .09, y, .13), (d * .3, y, .165), .007)
        s.box('kucuk1_sari', (.205, .62, .009), (d * .205, 0, .172), bev=0); s.box('hucre_koyu', (.19, .6, .003), (d * .205, 0, .178), bev=0, uv=1 / .08)
@tip
def norsat1():
    s = S(.3); _norsat(s); s.box('beyaz', (.11, .15, .12), (0, -.06, .19)); s.box('altin', (.1, .05, .1), (0, .05, .18)); [s.cyl('koyu', .009, .006, (x, -.06 + y, .252), seg=10) for x in (-.03, 0, .03) for y in (-.03, .03)]
    for x in (-1, 1):
        for y in (-1, 1): s.rod('beyaz', (x * .06, y * .2, -.13), (x * .14, y * .42, -.24), .0035, 6)
    s.rod('kucuk1_sari', (.09, -.1, -.13), (.2, -.12, -.42), .004); s.rod('kucuk1_sari', (-.09, .1, -.13), (-.2, .12, -.42), .004); s.box('gri', (.08, .12, .03), (0, 0, -.145)); s.export('norsat1')
@tip
def norsat2():
    s = S(.3); _norsat(s)
    with yz(s, (.2, .44, .267), '-z'): lev(s, 'altin', .19, .43, t=.006); [s.box('koyu', (.05, .06, .05), (x, -.12, .03)) for x in (-.05, .05)]; goz(s, .012, .03, 0, -.02)
    a = Vector((0, .12, -.15)); b = Vector((0, .42, -.62)); s.rod('gri', a, b, .009, 8)                                     # VDES: çapraz Yagi
    for i, l in ((.25, .2), (.5, .17), (.72, .15), (.95, .13)): p = a.lerp(b, i); [s.rod('kucuk1_sari', p - Vector(v) * l, p + Vector(v) * l, .004, 5) for v in ((.707, .6, .37), (.707, -.6, -.37))]
    s.rod('kucuk1_sari', (0, -.22, .05), (-.05, -.5, .2), .005); s.box('kucuk1_ten', (.03, .02, .03), (0, -.225, .05)); s.export('norsat2')
@tip
def neossat():                                                      # bavul biçimli gövde; yanda ayırma halkası, altta güneş siperli teleskop
    s = S(.8); B = (.82, .38, .78); s.box('metal', B)
    with yz(s, B, '-y'): halka(s, .2, .05, -.1, .05, seg=36); kpk(s, 'gri', .17, .015, -.1, .05, seg=32); hz(s, .13, .3, .24, .2, cs=.045); hz(s, .13, .12, .24, -.17, cs=.045); hz(s, .16, .13, -.1, -.28, cs=.045); lev(s, 'beyaz', .1, .22, -.33, -.2, .006)
    with yz(s, B, '+y'): hz(s, .5, .6, -.1, 0, cs=.045); lev(s, 'beyaz', .12, .5, .3, 0, .006)
    with yz(s, B, '-x'): hz(s, .3, .66, cs=.045)
    with yz(s, B, '+x'): hz(s, .26, .3, 0, .2, cs=.045); s.lathe('altin', [(.15, 0), (.165, .28)], (0, -.2, 0), seg=28); s.lathe('koyu', [(.165, .26), (.185, .55), (.17, .55), (.14, .02), (0, .02)], (0, -.2, 0), seg=28); s.cyl('cam', .075, .01, (0, -.2, .05)); s.tracker((.12, .02, 0), .025)
    with yz(s, B, '+z'): hz(s, .5, .2, .1, .04, cs=.045); [s.cyl('metal', .015, .09, (x, -.12, .045), seg=8) for x in (-.25, .25)]; s.box('gri', (.16, .08, .02), (-.05, -.12, .01))
    with yz(s, B, '-z'): hz(s, .55, .26, cs=.045); [s.cyl('metal', .015, .06, (x, .15, .03), seg=8) for x in (-.3, .3)]
    s.export('neossat')
@tip
def most():                                                         # bavul boyu gökbilim uydusu: hücre kaplı ince kutu, geniş yüzde teleskop açıklığı
    s = S(.5); B = (.65, .3, .65); s.box('altin', B); cerceve(s, 'metal', B, .02)
    for f in ('-y', '+y'):
        with yz(s, B, f): [hz(s, .185, .185, x, y, cs=.045) for x in (-.2, 0, .2) for y in (-.2, 0, .2) if f == '+y' or (x, y) not in ((-.2, 0), (0, 0), (-.2, .2))]
    with yz(s, B, '-y'): lev(s, 'beyaz', .28, .17, -.12, .0, .006); goz(s, .075, .03, -.1, .0, 'gri'); s.box('gri', (.17, .01, .15), (-.1, .09, .06), (50, 0, 0)); goz(s, .025, .03, -.23, .2)
    for f in ('+x', '-x', '+z', '-z'):
        with yz(s, B, f): [hz(s, .24, .27, 0, y, cs=.045) for y in (-.15, .15)] if f[1] == 'x' else [hz(s, .27, .22, x, 0, cs=.045) for x in (-.15, .15)]
    [s.rod('metal', (x, 0, .33), (x * 1.3, 0, .42), .004) for x in (-.28, .28)]; s.export('most')
@tip
def scisat1():                                                      # Güneş'e bakan 1,12 m disk, arkasında aletler
    s = S(.8); s.cyl('beyaz', .56, .05, (0, 0, .4), seg=48); s.cyl('hucre', .5, .012, (0, 0, .43), seg=16, uv=1 / .1); [lev(s, 'beyaz', .09, .13, x, y, .012, .43) for x, y in ((-.18, .36), (.33, .26))]; [lev(s, 'beyaz', .11, .11, x, y, .014, .43) for x, y in ((.04, -.05), (.18, -.05))]; goz(s, .045, .02, .04, -.05, z=.44); lev(s, 'koyu', .07, .07, .18, -.05, .016, .43)
    s.prism('kucuk1_kahve', [(-.42, -.32), (.42, -.32), (.46, .05), (.25, .4), (-.25, .4), (-.46, .05)], .5, (0, 0, .12)); s.box('siyahmli', (.62, .3, .42), (0, .18, -.33)); s.cyl('kucuk1_ten', .24, .3, (-.1, -.12, -.27), seg=28); s.box('bakir', (.3, .24, .3), (.24, -.14, -.28)); s.box('beyaz', (.02, .22, .5), (.46, -.1, -.1)); s.tube('metal', .19, .06, (0, .1, -.57)); s.tracker((.3, .34, -.1), .035, (-70, 0, 0)); [s.rod('beyaz', (x, -.3, .3), (x * .6, -.36, -.05), .03, 8) for x in (-.3, .3)]; s.export('scisat1')
def _x50(s, cam=True):                                              # SSTL Carbonite / X50 gövdesi: 65 × 65 × 72 cm, bakır kenarlı hücre yüzleri
    B = (.65, .65, .72); s.box('koyu', B); cerceve(s, 'gri', B, .02)
    for f in ('-y', '+y'):
        with yz(s, B, f): lev(s, 'kucuk1_turuncu', .63, .71, t=.006); hz(s, .6, .55, 0, 0, cs=.05, t=.009)
    for f in ('-x', '+x'):
        with yz(s, B, f): [lev(s, 'gri', .24, .28, x, y, .008) for x in (-.15, .15) for y in (-.17, .17)]
    with yz(s, B, '+z'): halka(s, .19, .06, seg=32); [s.box('gri', (.12, .12, .06), (x, y, .03)) for x in (-.24, .24) for y in (-.24, .24)]; s.tracker((.24, 0, 0), .03, (0, 25, 0)); s.thruster((-.25, .0, 0), .03)
@tip
def leo_vantage1():
    s = S(.7); _x50(s)
    with yz(s, (.65, .65, .72), '-z'): lev(s, 'gumus', .62, .62, t=.02); [(s.cyl('gri', .05, .1, (x, 0, .06)), s.dish(.15, (x, 0, .14), (0, x * 60, 0), fd=.4)) for x in (-.16, .16)]; s.cyl('beyaz', .03, .1, (.22, .24, .06), r2=.045, seg=14); [s.cyl('anten', .035, .04, (-.22, y, .03), seg=12) for y in (-.24, .24)]
    s.export('leo_vantage1')
@tip
def carbsar():                                                      # aynı gövde, açılır sarmal kaburgalı ağ reflektör ve iki kanat
    s = S(.8); _x50(s); [pan(s, .58, .62, (R(180, 'Z') if d < 0 else Matrix.Identity(4)) @ Tr(.33, 0, .33), cs=.05, cell='hucre_koyu', yoke=.04) for d in (1, -1)]
    R0 = 1.0; Z = -.62; s.cyl('karbon', .13, .3, (0, 0, -.5)); s.dish(R0, (0, 0, Z), (180, 0, 0), m='kucuk1_ag', fd=.4, feed=False, back='karbon', seg=32); f = 2 * R0 * .4
    for i in range(16): a = i * math.pi / 8; [s.rod('karbon', (q * R0 * math.cos(a), q * R0 * math.sin(a), Z - q * q * R0 * R0 / 4 / f + .03), (p * R0 * math.cos(a), p * R0 * math.sin(a), Z - p * p * R0 * R0 / 4 / f + .03), .011, 4) for q, p in ((.1, .55), (.55, 1))]
    s.rod('karbon', (0, 0, Z), (0, 0, Z - .72), .025, 8); s.cyl('metal', .11, .05, (0, 0, Z - .72), r2=.07); s.export('carbsar')
def _aether(name, B, w, l, n, terms):                                # Kepler optik aktarma uyduları: gövde köşelerinde lazer uçbirimleri
    s = S(max(B)); s.box('beyaz', B); cerceve(s, 'gri', B, .02 * s.u); r = .1 * s.u ** .5 * (.8 if s.u < 1 else 1)
    with yz(s, B, '-z'): lev(s, 'siyahmli', B[0] * .94, B[1] * .94, t=.02); [lev(s, 'beyaz', B[0] * .3, B[0] * .3, x * B[0], -B[1] * .15, .05) for x in (-.2, .2)]; kpk(s, 'anten', r * .6, .08, 0, B[1] * .3)
    with yz(s, B, '+z'): lev(s, 'gumus', B[0] * .8, B[1] * .8, t=.015); s.thruster((0, 0, 0), .05 * s.u); s.tracker((B[0] * .3, B[1] * .3, 0), .03 * s.u, (20, 20, 0))
    for x, y in terms:
        with cer(s, Tr(x * B[0] * .3, y * (B[1] / 2 + r * 1.1), -B[2] * .22)): s.box('gri', (r * 1.5, r * .5, r * 1.6), (0, -y * r * .85, 0)); s.sphere('koyu', r, seg=16); s.tube('koyu', r * .62, r * 1.1, (0, y * r * .7, -r * .3), (-90 * y, 0, 0), seg=16); s.cyl('cam', r * .55, .01, (0, y * r * .95, -r * .3), (90, 0, 0), seg=16)
    s.wings(w, l, B[0] / 2, B[2] * .2, segs=n, yoke=.12 * s.u + .08, cs=.08, back='karbon'); s.export(name)
@tip
def kepler_gen2b(): _aether('kepler_gen2b', (1.0, 1.5, .85), 1.25, 2.3, 3, [(1, -1), (-1, -1), (1, 1), (-1, 1)])
@tip
def aether2(): _aether('aether2', (.5, .5, .55), .48, .62, 2, [(0, -1), (0, 1)])

# ---- Almanya, Danimarka ----
@tip
def tubix10():                                                      # S-NET / SALSAT: hücre kaplı 24 cm küp, yüzlerde S bandı yama antenleri
    s = S(.24); B = (.24, .24, .24); s.box('koyu', B, bev=.002); cerceve(s, 'metal', B, .01)
    for f in ('+x', '-x', '+y', '-y'):
        with yz(s, B, f): [hz(s, .1, .062, x, y, cs=.03, cell='hucre_koyu') for x in (-.055, .055) for y in (-.072, .072)]; [lev(s, 'beyaz', .042, .042, x, 0, .008) for x in (-.03, .03)]; lev(s, 'yesil', .02, .03, .085, 0, .006)
    with yz(s, B, '+z'): [hz(s, .1, .1, x, y, cs=.03, cell='hucre_koyu') for x in (-.055, .055) for y in (-.055, .055)]
    with yz(s, B, '-z'): lev(s, 'metal', .21, .21, t=.004); [lev(s, 'beyaz', .06, .06, x, y, .01) for x, y in ((-.05, -.05), (.05, .05))]; goz(s, .014, .02, .06, -.05); s.cyl('ayna', .012, .01, (-.06, .06, .005), seg=10)
    [s.rod('metal', (x * .11, x * .11, -.12), (x * .2, x * .11, -.2), .0014, 5) for x in (-1, 1)]; [s.rod('metal', (x * .11, -x * .11, -.12), (x * .11, -x * .2, -.2), .0014, 5) for x in (-1, 1)]; s.export('tubix10')
@tip
def tubix20():                                                      # TechnoSat: sekizgen gövde, 0,465 × 0,305 m
    s = S(.35); r = .465 / 2 / math.cos(math.pi / 8); s.cyl('koyu', r, .29, rot=(0, 0, 22.5), seg=8); [s.cyl('metal', r * 1.01, .012, (0, 0, z), (0, 0, 22.5), seg=8) for z in (-.146, .146)]
    for k in range(8):
        with cer(s, R(k * 45, 'Z') @ Tr(.2325) @ R(90, 'Y') @ R(90, 'Z')): hz(s, .165, .25, cs=.03, cell='hucre_koyu')
    with cer(s, Tr(0, 0, .152)): [hz(s, .1, .12, x, y, cs=.03, cell='hucre_koyu') for x in (-.055, .055) for y in (-.09, .09)]; kpk(s, 'beyaz', .025, .012, .16, 0); s.tracker((-.16, 0, 0), .014)
    with cer(s, Tr(0, 0, -.152) @ R(180, 'X')): halka(s, .11, .02); goz(s, .02, .025, .05, .03); [s.cyl('ayna', .01, .012, (.15 * math.cos(a), .15 * math.sin(a), .006), seg=8) for a in np.arange(.2, 6.2, .9)]; lev(s, 'beyaz', .05, .05, -.05, -.02, .01)
    [s.rod('metal', (.2 * math.cos(a), .2 * math.sin(a), -.15), (.3 * math.cos(a), .3 * math.sin(a), -.25), .0018, 5) for a in (.785, 2.356, 3.927, 5.498)]; s.export('tubix20')
@tip
def oov_cube():
    s = S(.25); B = (.25, .25, .25); s.box('metal', B, bev=.002); cerceve(s, 'gri', B, .012)
    for f in ('+x', '-x', '+y', '+z'):
        with yz(s, B, f): [hz(s, .1, .2, x, 0, cs=.035) for x in (-.056, .056)]
    with yz(s, B, '-y'): lev(s, 'beyaz', .21, .21, t=.005); goz(s, .03, .03, -.04, .04); lev(s, 'altin', .06, .06, .05, -.05, .01)
    with yz(s, B, '-z'): lev(s, 'altin', .21, .21, t=.004); [lev(s, 'beyaz', .05, .05, x, x, .01) for x in (-.05, .05)]; [s.rod('metal', (x * .1, -x * .1, 0), (x * .2, -x * .1, .08), .0014, 5) for x in (-1, 1)]
    s.export('oov_cube')
@tip
def kl_alpha():                                                     # kutu gövde, nadirde faz dizili Ka antenleri, iki kanat
    s = S(.8); B = (.5, .5, .95); s.box('altin', B)
    with yz(s, B, '-y'): lev(s, 'ayna', .4, .7, t=.01)
    with yz(s, B, '+y'): lev(s, 'beyaz', .4, .7, t=.01)
    with yz(s, B, '-z'): lev(s, 'gri', .48, .48, t=.03); [lev(s, 'beyaz', .2, .2, x, .1, .05) for x in (-.115, .115)]; [kpk(s, 'yama', .01, .056, x + i * .04, .1 + j * .04, seg=6) for x in (-.115, .115) for i in (-1.5, -.5, .5, 1.5) for j in (-1.5, -.5, .5, 1.5)]; s.dish(.09, (-.1, -.13, .08)); kpk(s, 'anten', .025, .12, .13, -.13, r2=.045)
    with yz(s, B, '+z'): halka(s, .15, .03); s.tracker((.18, .15, 0), .025, (0, 25, 0)); s.thruster((0, 0, 0), .04)
    s.wings(.55, 1.05, .25, .15, segs=2, yoke=.18, cs=.06); s.export('kl_alpha')
@tip
def amsat_p3():                                                     # üç kollu yıldız gövde; kol yanları hücre, uçlarda dipol antenler
    s = S(.8)
    for k in range(3):
        with cer(s, R(90 + k * 120, 'Z')):
            s.box('gri', (.62, .42, .4), (.33, 0, 0)); [lev(s, 'altin', .5, .4, .4, 0, .006, z) for z in (.2, -.206)]
            for y in (-1, 1): s.box('hucre', (.43, .008, .37), (.42, y * .212, 0), bev=0, uv=12)
            s.box('beyaz', (.008, .4, .38), (.642, 0, 0)); [s.rod('metal', (.55, y, .2), (.55, y, .34), .006) for y in (-.12, .12)]; s.rod('metal', (.55, -.25, .34), (.55, .25, .34), .005)
    [s.cyl('gri', .012, .3, (.1 * math.cos(a), .1 * math.sin(a), .35), seg=6) for a in (0, 1.571, 3.142, 4.712)]; s.cyl('beyaz', .16, .05, (0, 0, .22)); s.cyl('metal', .1, .02, (0, 0, .5), seg=16); s.thruster((0, 0, -.2), .1, (180, 0, 0)); s.export('amsat_p3')
@tip
def flying_laptop():
    s = S(.7); B = (.6, .7, .87); s.box('altin', B)
    with yz(s, B, '-z'): [goz(s, .055, .1, x, y) for x, y in ((.05, .2), (.17, .2), (.11, .09))]; lev(s, 'gri', .28, .28, .1, .15, .01); s.dish(.1, (-.17, .12, .04), m='bakir'); kpk(s, 'beyaz', .06, .03, .1, -.17); kpk(s, 'gri', .02, .05, .1, -.17); goz(s, .03, .06, -.17, -.15); lev(s, 'beyaz', .1, .08, -.05, -.25, .02)
    with yz(s, B, '+z'): halka(s, .19, .05); lev(s, 'hucre', .56, .2, 0, -.24, .006, 0, 10); lev(s, 'hucre', .56, .1, 0, .28, .006, 0, 10)
    with yz(s, B, '-y'): lev(s, 'beyaz', .35, .5, t=.01); s.tracker((.2, .3, 0), .035, (0, 25, 0)); s.tracker((-.2, .3, 0), .035, (0, -25, 0))
    kpk(s, 'beyaz', .05, .05, -.24, .28, z=.435); [pan(s, .82, .68, (R(180, 'Z') if d < 0 else Matrix.Identity(4)) @ Tr(.31, 0, .4), cs=.05, back='koyu', yoke=.05) for d in (1, -1)]; s.export('flying_laptop')
@tip
def eu_cropis():                                                    # dönen silindir (1,0 × 1,13 m) ve üst tabladan açılan dört panel
    s = S(.9); s.cyl('gumus', .5, .95, (0, 0, -.06), seg=36); [s.tube('gri', .51, .03, (0, 0, z), seg=36) for z in (-.53, -.2)]; s.cyl('siyahmli', .48, .12, (0, 0, .42), seg=32); s.cyl('metal', .52, .035, (0, 0, .5), (0, 0, 22.5), seg=8); kpk(s, 'beyaz', .05, .05, 0, 0, z=.515); kpk(s, 'anten', .025, .09, .0, 0, z=.515); [kpk(s, 'koyu', .03, .02, x, y, z=.515, seg=10) for x, y in ((.2, .15), (-.25, .1), (.1, -.27))]; s.tube('metal', .3, .06, (0, 0, -.57)); s.cyl('koyu', .28, .02, (0, 0, -.54))
    for k in range(4):
        with cer(s, R(45 + 90 * k, 'Z')): [s.box('metal', (.16, .03, .02), (.53, y, .5)) for y in (-.16, -.1, .1, .16)]; pan(s, .74, .86, Tr(.585, 0, .5), cs=.05, back='koyu', t=.014)
    s.export('eu_cropis')
@tip
def sigi():
    s = S(.7); B = (.7, .7, .7); s.box('koyu', B); cerceve(s, 'metal', B, .03)
    for f in ('-y', '+y'):
        with yz(s, B, f): [lev(s, 'gumus' if (x + y) else 'beyaz', .29, .29, x, y, .012) for x in (-.16, .16) for y in (-.16, .16)]
    with yz(s, B, '-z'): lev(s, 'beyaz', .62, .62, t=.012); s.dish(.14, (.12, .1, .06)); [lev(s, 'yama', .1, .1, -.18, y, .025) for y in (-.18, 0, .18)]; goz(s, .04, .08, .16, -.2)
    with yz(s, B, '+z'): halka(s, .19, .04); [s.tracker((x, .25, 0), .03, (20, x * 90, 0)) for x in (-.24, .24)]
    s.wings(.66, .95, .35, .2, segs=2, yoke=.2, cs=.07, cell='hucre_koyu'); s.export('sigi')
@tip
def bifrost():                                                      # üretici: 50 kg, kanat açıklığı beş metre
    s = S(.6); B = (.42, .42, .5); s.box('koyu', B); cerceve(s, 'metal', B, .02)
    with yz(s, B, '-z'): tel(s, .1, .1, -.07, .05); goz(s, .035, .06, .12, .12); lev(s, 'yama', .09, .09, .12, -.1, .012); lev(s, 'beyaz', .07, .07, -.1, -.14, .012)
    with yz(s, B, '+z'): hz(s, .36, .36, cs=.05); halka(s, .12, .03)
    with yz(s, B, '-y'): lev(s, 'beyaz', .34, .4, t=.008); s.tracker((.1, .1, 0), .025)
    with yz(s, B, '+y'): hz(s, .34, .4, cs=.05)
    s.wings(.42, 2.2, .21, .1, segs=5, yoke=.1, cs=.06, back='karbon'); s.export('bifrost')

def fr(x, z, o=(0, 0, 0)):                                           # X ve Z yönü verilen çerçeve
    x, z = Vector(x).normalized(), Vector(z).normalized(); y = z.cross(x); return Matrix.Translation(o) @ Matrix((x, y, z)).transposed().to_4x4()

# ---- Myriade ailesi ----
@tip
def alsat2():                                                       # AstroSat-100: altın folyo gövde, nadirde NAOMI, tek yanda iki bölmeli kanat
    s = S(.6); B = (.62, .62, .9); s.box('altin', B, bev=.03)
    with yz(s, B, '-z'): lev(s, 'siyahmli', .5, .5, t=.015); s.lathe('beyaz', [(.115, .01), (.16, .01), (.16, .05), (.115, .05)], (0, -.06, 0), seg=28); tel(s, .11, .05, 0, -.06, m='gri', z=.01); lev(s, 'gri', .16, .11, .05, .19, .03); kpk(s, 'beyaz', .05, .05, -.2, .2); s.dish(.045, (-.2, .2, .06), fd=.35); kpk(s, 'beyaz', .028, .12, .24, -.24); lev(s, 'gri', .06, .06, .24, .24, .04)
    with yz(s, B, '-x'): s.box('beyaz', (.16, .2, .1), (.1, .05, .05), (0, 20, 0)); s.tracker((-.12, .2, 0), .04, (30, 0, 0)); lev(s, 'beyaz', .4, .2, 0, -.28, .01)
    with yz(s, B, '-y'): lev(s, 'beyaz', .3, .36, .05, -.1, .01); s.box('gri', (.07, .07, .05), (-.2, .3, .02))
    with yz(s, B, '+z'): halka(s, .22, .05); kpk(s, 'beyaz', .028, .12, .24, .24); [s.thruster((x, 0, 0), .025) for x in (-.05, .05)]
    s.rod('metal', (.3, 0, .28), (.42, 0, .28), .02, 8); pan(s, .52, 1.12, Tr(.42, 0, .28), cs=.06, segs=2, cell='hucre_koyu'); s.export('alsat2')
@tip
def proba3_osc():                                                   # örtücü: 1,4 m disk (koronagrafa bakan yüz -Y), arkada kutu gövde
    s = S(.9)
    with cer(s, Tr(0, -.52, 0) @ R(90, 'X')):
        s.cyl('koyu', .69, .03, seg=56); s.tube('gri', .7, .05, seg=56, th=.02); [kpk(s, 'altin', .03, .03, .3 * math.cos(a), .3 * math.sin(a), z=.015, seg=10) for a in np.arange(.5, 6.2, .8)]; s.box('altin', (.2, .26, .1), (-.3, .05, .06), (0, 0, 30)); [s.tracker((x, .28, .01), .035) for x in (-.05, .1, .2)]; kpk(s, 'beyaz', .06, .04, .25, -.25, z=.015); lev(s, 'gumus', .2, .1, 0, -.35, .03, .015)
    B = (.95, .95, .95); s.box('siyahmli', B, (0, 0, 0)); 
    with yz(s, B, '+x'): lev(s, 'beyaz', .3, .5, -.2, .1, .012); s.box('gri', (.12, .12, .1), (.2, .2, .05))
    with yz(s, B, '-x'): lev(s, 'beyaz', .3, .5, .2, .1, .012)
    with yz(s, B, '+z'): [s.tracker((x, -.1, 0), .05, (15, x * 90, 0)) for x in (-.28, .28)]; s.box('koyu', (.16, .16, .14), (0, .1, .07)); s.rod('beyaz', (.3, .35, 0), (.3, .35, .12), .02)
    with yz(s, B, '-z'): halka(s, .3, .05); [s.thruster((x, y, 0), .025) for x in (-.4, .4) for y in (-.4, .4)]
    with yz(s, B, '+y'): lev(s, 'beyaz', .93, .9, t=.02); lev(s, 'hucre', .88, .86, 0, 0, .026, 0, 1 / .1); s.box('metal', (.1, .1, .05), (0, .42, .03))
    s.export('proba3_osc')
@tip
def proba3_csc():                                                   # koronagraf uydusu: siyah gövde, yandan açılan dar + geniş panel
    s = S(.9); B = (1.0, .985, 1.15); s.box('siyahmli', B)
    with yz(s, B, '-z'): halka(s, .47, .07, m='metal', seg=40); s.cyl('beyaz', .46, .02, (0, 0, .02), seg=36)
    with yz(s, B, '-y'): [kpk(s, 'altin', .02, .012, x, y, seg=8) for x in (-.4, .4) for y in (-.45, .0, .4)]; lev(s, 'gri', .16, .16, .15, .1, .03); goz(s, .03, .05, -.15, .1)
    s.cyl('beyaz', .085, 1.15, (-.25, -.05, .665), (90, 0, 0), seg=20); s.cyl('koyu', .1, .12, (-.25, -.66, .665), (90, 0, 0), seg=20); s.cyl('cam', .045, .01, (-.25, -.722, .665), (90, 0, 0)); s.box('altin', (.24, .3, .16), (-.25, .3, .64)); s.box('gri', (.2, .25, .14), (.22, .2, .62)); s.tracker((.3, -.25, .57), .05, (25, 20, 0))
    s.rod('beyaz', (-.4, .35, .57), (-.42, .4, .86), .02); s.cyl('beyaz', .035, .05, (-.42, .4, .88))
    with yz(s, B, '-x'): lev(s, 'beyaz', .5, .7, t=.012)
    [s.box('gri', (.09, .1, .06), (.53, y, .0)) for y in (-.3, .3)]; T = fr((1, 0, 0), (0, -1, 0), (.56, .3, 0))        # hücre yüzü, koronagraf gibi Güneş'e (-Y)
    for x, l in ((0, .34), (.42, .92)):
        for y in (-.455, .455): pan(s, .88, l, T @ Tr(x, y, 0), cs=.06, back='beyaz')
    [s.box('metal', (.1, .04, .03), (.94, .3, z)) for z in (-.6, .6)]; [s.rod('metal', (.53, .05, z), (.62, .3, z * 2), .015) for z in (-.3, .3)]; s.export('proba3_csc')
@tip
def microcarb():                                                    # Myriade + tayfölçer: üstte eğik geniş perde ve ikinci küçük kovan
    s = S(.8); B = (.8, .6, .55); s.box('altin', B, (0, 0, .3)); s.box('altin', (.78, .6, .42), (0, 0, -.18))                # alt modül (başucu), yük modülü (nadir)
    with yz(s, B, '-y', (0, 0, .3)): lev(s, 'gumus', .3, .36, -.18, -.02, .01); lev(s, 'gumus', .34, .24, .2, -.1, .01); [s.box('bakir', (.13, .13, .07), (x, .16, .03)) for x in (.1, .27)]
    with yz(s, B, '+z', (0, 0, .3)): halka(s, .28, .05, m='beyaz', seg=36); [s.thruster((x, 0, 0), .025) for x in (-.06, .06)]
    with cer(s, Tr(.06, -.3, -.3) @ R(118, 'X')): s.lathe('gri', [(.2, -.12), (.31, .2), (.3, .2), (.19, -.12)], seg=36); s.lathe('bakir', [(.295, .198), (.185, -.1)], seg=36); s.cyl('koyu', .185, .01, (0, 0, -.1), seg=28); s.cyl('gri', .12, .015, (.03, .02, -.09), seg=24)
    s.cyl('altin', .09, .26, (-.33, -.32, -.2), (105, 0, 0), seg=18); s.cyl('koyu', .075, .01, (-.33, -.455, -.235), (105, 0, 0)); s.box('beyaz', (.02, .5, .55), (.41, 0, -.12)); s.box('altin', (.2, .25, .12), (.2, .1, -.42)); s.box('altin', (.12, .22, .3), (-.42, .12, -.1))
    s.rod('metal', (-.4, .1, .35), (-.55, .1, .35), .025, 8); pan(s, .8, 2.05, R(180, 'Z') @ Tr(.55, -.1, .35), cs=.06, segs=2, cell='hucre_koyu', back='koyu'); s.export('microcarb')

# ---- InnoSat ----
@tip
def mats():                                                         # gri kutu platform, üstte gövdeyi aşan sabit panel, yanda aletler
    s = S(.7); s.box('gri', (.6, .4, .8), (0, -.12, 0)); s.box('beyaz', (.62, .05, .8), (0, .1, 0)); s.box('beyaz', (.05, .36, .72), (.31, -.12, 0)); s.box('koyu', (.06, .06, .05), (.34, -.12, 0))
    with cer(s, Tr(0, -.32, 0) @ R(90, 'X')): halka(s, .24, .05, m='altin', seg=36); s.cyl('koyu', .22, .01, (0, 0, .01), seg=30)
    s.box('beyaz', (.6, .78, .025), (0, .06, .415)); s.box('hucre', (.57, .75, .006), (0, .06, .43), bev=0, uv=1 / .09)
    s.box('gumus', (.36, .3, .4), (0, .28, -.02)); s.cyl('koyu', .1, .2, (0, .42, .12), (-90, 0, 0), r2=.13); s.cyl('beyaz', .07, .32, (.0, .32, -.3), (-70, 0, 0)); s.cyl('koyu', .06, .01, (0, .47, -.355), (-70, 0, 0)); s.prism('gri', [(0, 0), (.32, 0), (0, .5)], .03, (.2, .12, -.4), (0, -90, 0)); s.prism('gri', [(0, 0), (.32, 0), (0, .5)], .03, (-.2, .12, -.4), (0, -90, 0)); [s.rod('metal', (x, .13, .3), (x * .8, .4, -.1), .012) for x in (-.24, .24)]
    s.box('koyu', (.1, .1, .06), (-.2, -.2, -.42)); s.export('mats')
@tip
def garai():                                                        # iSIM ikiz kovanları gövdenin üstünde, nadire bakar; iki uzun kanat
    s = S(.8); B = (.7, .55, .6); s.box('altin', B)
    with yz(s, B, '-z'): lev(s, 'ayna', .3, .26, -.02, 0, .01); kpk(s, 'beyaz', .06, .02, .25, -.18); lev(s, 'beyaz', .09, .09, -.24, .18, .02)
    with yz(s, B, '-y'): lev(s, 'ayna', .5, .4, t=.01)
    s.box('gri', (.68, .06, .6), (0, .31, 0)); s.box('altin', (.55, .3, .3), (0, .45, .1))
    for x in (-.115, .115): s.tube('metal', .105, .5, (x, .5, -.14), th=.07, seg=26); s.cyl('koyu', .095, .02, (x, .5, -.2)); s.cyl('gri', .03, .03, (x, .5, -.35), seg=10)
    for x in (-.24, -.12): s.tube('metal', .052, .3, (x, .345, -.2), th=.1, seg=18); s.cyl('cam', .046, .01, (x, .345, -.3))
    [s.tracker((x, .55, .25), .05, (-30, x * 100, 0)) for x in (-.25, .25)]
    with yz(s, B, '+z'): halka(s, .19, .05); s.thruster((0, 0, 0), .05)
    s.wings(.85, 2.13, .35, .2, y=.08, segs=2, yoke=.17, cs=.08); s.export('garai')
@tip
def aws():                                                          # 1,0 × 0,7 × 0,9 m; nadirde mikrodalga ışınımölçer, açıklık 5,3 m
    s = S(.8); B = (.7, .9, .5); s.box('altin', B, (0, 0, .1)); s.box('kucuk1_ten', (.66, .5, .42), (0, -.15, -.33)); s.box('bakir', (.4, .3, .3), (0, .28, -.28))
    s.cyl('koyu', .16, .4, (-.02, -.18, -.52), (0, 90, 0), seg=24); s.box('ayna', (.3, .24, .02), (-.02, -.18, -.52), (45, 0, 0)); s.box('altin', (.05, .4, .3), (.25, -.18, -.5)); s.box('altin', (.05, .4, .3), (-.28, -.18, -.5)); s.box('altin', (.3, .14, .02), (0, -.46, -.42), (50, 0, 0)); s.cyl('koyu', .05, .1, (.2, .3, -.46)); [s.box('beyaz', (.12, .12, .1), (x, .42, -.12)) for x in (-.3, .3)]
    with yz(s, B, '-y', (0, 0, .1)): lev(s, 'beyaz', .5, .36, t=.012)
    with yz(s, B, '+z', (0, 0, .1)): [s.tracker((x, .3, 0), .05, (-25, x * 100, 0)) for x in (-.18, .18)]; halka(s, .19, .04, 0, -.15)
    s.wings(.95, 2.15, .35, .25, segs=2, yoke=.15, cs=.08, back='kucuk1_ten'); s.export('aws')

# ---- İspanya, Fransa ----
def _nano(s):                                                       # tabanda birleşen iki kesik altıgen piramit
    for sg in (1, -1):
        s.cyl('kucuk1_ten', .27 if sg > 0 else .16, .24, (0, 0, sg * .125), r2=.16 if sg > 0 else .27, seg=6)
        for k in range(6):
            a = math.radians(60 * k); r0, r1 = .27 * .866, .16 * .866; n = Vector((math.cos(a) * .24, math.sin(a) * .24, sg * (r0 - r1))).normalized(); up = Vector((-math.cos(a) * (r0 - r1), -math.sin(a) * (r0 - r1), sg * .24)).normalized(); c = Vector((math.cos(a) * (r0 + r1) / 2, math.sin(a) * (r0 + r1) / 2, sg * .125)); x = up.cross(n)
            with cer(s, Matrix.Translation(c) @ Matrix((x, up, n)).transposed().to_4x4()): hz(s, .1, .2, cs=.022, cell='hucre_koyu', fr='kucuk1_haki', k=.004); [hz(s, .032, .11, q * .072, -.035, cs=.022, cell='hucre_koyu') for q in (-1, 1)]
    s.cyl('beyaz', .285, .014, seg=6)
@tip
def nanosat1():
    s = S(.4); _nano(s); s.tube('altin', .19, .03, (0, 0, -.265), seg=32, th=.12); s.cyl('hucre_koyu', .13, .012, (0, 0, -.25), seg=6, uv=20); [s.box('gri', (.03, .03, .04), (.2 * math.cos(a), .2 * math.sin(a), -.26)) for a in (.5, 2.6, 4.7)]
    with cer(s, Tr(0, 0, .245)): hz(s, .16, .1, cs=.022, cell='hucre_koyu'); [s.rod('metal', (.1 * math.cos(a), .1 * math.sin(a), 0), (.26 * math.cos(a), .26 * math.sin(a), .09), .0025, 5) for a in (.6, 2.17, 3.74, 5.3)]
    s.export('nanosat1')
@tip
def nanosat1b():
    s = S(.4); _nano(s); s.tube('beyaz', .18, .03, (0, 0, -.265), seg=32, th=.15)
    for a in np.arange(0, 6.2, 1.571): c, q = .05 * math.cos(a), .05 * math.sin(a); s.rod('beyaz', (c, q, -.25), (c, q, -.52), .004, 6)
    [s.tube('beyaz', .054, .012, (0, 0, z), seg=18, th=.2) for z in (-.32, -.42, -.52)]; s.cyl('gri', .045, .01, (0, 0, -.27))
    [s.rod('metal', (.12 * math.cos(a), .12 * math.sin(a), .245), (.17 * math.cos(a), .17 * math.sin(a), .5), .0025, 5) for a in (.6, 2.17, 3.74, 5.3)]; s.export('nanosat1b')
@tip
def deimos2():                                                      # altıgen gövde, nadirde siperli teleskop, dört panel
    s = S(1); s.cyl('gumus', .52, .8, (0, 0, .42), seg=6); s.cyl('altin', .5, .03, (0, 0, .835), seg=6); s.box('gri', (.22, .22, .03), (0, 0, .855)); s.box('ayna', (.13, .13, .04), (0, 0, .86)); [s.cyl('gri', .54, .04, (0, 0, z), seg=6) for z in (.02, .8)]
    s.cyl('beyaz', .5, .3, (0, 0, -.15), r2=.52, seg=6); s.cyl('koyu', .3, .55, (0, 0, -.55), seg=28); s.tube('koyu', .28, .35, (0, 0, -.94), seg=28, th=.05); s.cyl('ayna', .24, .01, (0, 0, -.82)); [s.rod('koyu', (0, 0, -1.0), (.27 * math.cos(a), .27 * math.sin(a), -1.0), .01, 4) for a in (0, 2.094, 4.189)]; s.cyl('koyu', .06, .06, (0, 0, -1.0), seg=12)
    s.lathe('gri', [(.27, -.98), (.42, -1.02), (.42, -1.05), (.27, -1.01)], rot=(0, 0, 30), seg=3); [s.rod('koyu', (.45 * math.cos(a), .45 * math.sin(a), -.3), (.33 * math.cos(a), .33 * math.sin(a), -1.0), .016, 5) for a in (.52, 2.62, 4.71)]
    [s.tracker((.42 * math.cos(a), .42 * math.sin(a), -.32), .05, (180, 25, 0)) for a in (1.57, 3.67)]; s.dish(.09, (.34, -.3, -.36), (180, 0, 0))
    for a in (0, 60, 180, 240):                                       # altı yüzün dördünde
        with cer(s, R(a, 'Z')): s.box('gri', (.07, .3, .04), (.48, 0, .78)); pan(s, .55, .98, Tr(.52, 0, .8), cs=.06, cell='hucre_koyu', back='kucuk1_haki')
    s.export('deimos2')
@tip
def co3d():                                                         # beyaz gövde; Güneş yüzünün iki yanında aynı düzlemde paneller, nadirde kamera açıklığı
    s = S(.9); s.M = R(180, 'Z'); B = (.85, .8, 1.15); s.box('beyaz', B)
    with yz(s, B, '-z'): s.tube('gri', .27, .04, (0, -.05, .02), seg=36, th=.08); s.cyl('cam', .25, .012, (0, -.05, .01), seg=32); s.box('beyaz', (.3, .14, .08), (0, .3, .04)); [s.cyl('gri', .03, .06, (x, -.33, .03), seg=12) for x in (-.33, .33)]
    with yz(s, B, '+y'): lev(s, 'beyaz', .8, 1.1, t=.01); s.box('gri', (.12, .1, .06), (0, -.1, .03)); goz(s, .03, .06, .18, -.3); goz(s, .03, .06, -.18, -.3); [kpk(s, 'gri', .025, .03, x, y, seg=10) for x, y in ((-.2, .4), (.25, .42), (0, .25))]; kpk(s, 'beyaz', .05, .02, -.2, .1)
    with yz(s, B, '+z'): halka(s, .22, .05); s.thruster((0, 0, 0), .05)
    with yz(s, B, '-y'): lev(s, 'ayna', .5, .8, t=.01); s.tracker((.3, .4, 0), .04, (0, 20, 0))
    for d in (1, -1): pan(s, 1.1, .8, fr((d, 0, 0), (0, 1, 0), (d * .44, .4, 0)), cs=.055, back='beyaz', t=.02)
    s.export('co3d')
def _kure(n):
    for i in range(n): z = 1 - 2 * (i + .5) / n; a = i * 2.39996; r = math.sqrt(1 - z * z); yield Vector((r * math.cos(a), r * math.sin(a), z))
MATS['kucuk1_uranyum'] = ((0.50, 0.42, 0.36), 0.45, 0.35, None)
@tip
def starlette():                                                    # 24 cm küre, 60 gömülü köşe yansıtıcı
    s = S(.24); s.sphere('kucuk1_uranyum', .12, seg=28)
    for v in _kure(60):
        with cer(s, Matrix.Translation(v * .1185) @ v.to_track_quat('Z', 'Y').to_matrix().to_4x4()): s.cyl('metal', .0165, .002, (0, 0, .001), seg=10); s.cyl('cam', .0135, .001, (0, 0, .0023), seg=10)
    s.export('starlette')
@tip
def westpac():                                                      # 24,5 cm; pirinç küreden çıkan 60 konik yuva
    s = S(.24); s.sphere('beyaz', .101, seg=24)
    for v in _kure(60):
        with cer(s, Matrix.Translation(v * .098) @ v.to_track_quat('Z', 'Y').to_matrix().to_4x4()): s.lathe('beyaz', [(.0165, 0), (.0125, .0245), (.0095, .0245), (.009, .012)], seg=10); s.cyl('cam', .0092, .001, (0, 0, .0135), seg=8)
    s.export('westpac')

# ---- ESA ----
@tip
def hydrognss():                                                    # SSTL-21: nadirde dört çanak yama anten, köşelerde kafes direkler, dört eğik panel
    s = S(.5); B = (.42, .42, .4); s.box('gumus', B, (0, 0, .12)); s.box('gri', (.45, .45, .02), (0, 0, .33)); [s.box('koyu', (.012, .34, .28), (x * .215, 0, .1)) for x in (-1, 1)]; s.box('ayna', (.3, .012, .28), (0, -.216, .1))
    s.box('gri', (.36, .36, .015), (0, 0, -.27)); [(s.cyl('gri', .088, .035, (x, y, -.29), seg=22), s.cyl('beyaz', .076, .006, (x, y, -.309), seg=22)) for x in (-.09, .09) for y in (-.09, .09)]; [s.rod('metal', (x * .15, y * .15, -.07), (x * .15, y * .15, -.27), .01) for x in (-1, 1) for y in (-1, 1)]
    for x in (-1, 1):
        for y in (-1, 1):
            c = (x * .235, y * .235); [s.rod('metal', (c[0] + i * .018, c[1] + j * .018, .28), (c[0] + i * .018, c[1] + j * .018, -.33), .004, 4) for i in (-1, 1) for j in (-1, 1)]
            [s.rod('metal', (c[0] - .018 * (-1) ** k, c[1] + y * .018, .25 - k * .08), (c[0] + .018 * (-1) ** k, c[1] + y * .018, .17 - k * .08), .003, 4) for k in range(7)]; s.cyl('yansitici', .045, .012, (*c, -.34), seg=18)
    s.cyl('metal', .03, .06, (.0, -.2, -.15), r2=.015); [s.tracker((x, .2, -.08), .022, (150, x * 90, 0)) for x in (-.06, .06)]
    for k in range(4):
        with cer(s, R(90 * k, 'Z')): s.box('metal', (.05, .2, .02), (.235, 0, .34)); pan(s, .45, .7, Tr(.25, 0, .34) @ R(35 if k % 2 else -20, 'Y'), cs=.05, back='kucuk1_haki', cell='hucre_koyu')
    s.export('hydrognss')
@tip
def proba1():                                                       # 60 × 60 × 80 cm, gövdeye yapışık hücreler
    s = S(.6); B = (.6, .6, .8); s.box('kucuk1_turuncu', B, bev=.004); cerceve(s, 'kucuk1_haki', B, .015)
    for i, f in enumerate(('+x', '-x', '+y', '-y')):
        with yz(s, B, f): [hz(s, .27, .23, x, y, cs=.04, cell='hucre_koyu') for x in (-.142, .142) for y in (-.255, 0, .255)]; lev(s, ('beyaz', 'gumus')[i % 2], .1, .1, .22, .3, .01); lev(s, 'kucuk1_turuncu', .06, .07, -.2, .1 * i - .15, .008)
    with yz(s, B, '-y'): goz(s, .07, .02, -.17, .27); goz(s, .035, .02, .02, .3)
    with yz(s, B, '-z'): halka(s, .19, .04); lev(s, 'gumus', .5, .5, t=.004); goz(s, .1, .03, .17, .17); goz(s, .04, .03, -.18, .2); [s.cyl('beyaz', .025, .05, (x, -.24, .02), r2=.035, seg=12) for x in (-.24, .24)]
    with yz(s, B, '+z'): [hz(s, .27, .27, x, y, cs=.04, cell='hucre_koyu') for x in (-.142, .142) for y in (-.142, .142)]; [kpk(s, 'beyaz', .035, .03, x, x) for x in (-.24, .24)]; [kpk(s, 'gri', .03, .03, x, -x, seg=6) for x in (-.24, .24)]
    s.export('proba1')
@tip
def proba2():                                                       # Güneş yüzü +Z: beyaz levha ve aletler, iki yanında dar uzun paneller
    s = S(.65); B = (.62, .85, .6); s.box('siyahmli', B); s.box('beyaz', (.6, .9, .02), (0, .03, .31))
    with cer(s, Tr(0, 0, .32)):
        lev(s, 'koyu', .13, .22, 0, -.02, .02); [s.cyl('ayna', .025, .012, (x, y, .026), seg=12) for x in (-.03, .03) for y in (-.08, 0, .06)]; lev(s, 'altin', .07, .07, -.17, .27, .015); lev(s, 'gri', .1, .06, .12, .3, .02); [s.cyl('koyu', .018, .015, (.16, y, .008), seg=10) for y in (-.18, -.12, -.06, .02)]; lev(s, 'altin', .06, .05, -.02, -.24, .02); [s.box('altin', (.05, .11, .04), (x, y, 0)) for x in (-.31, .31) for y in (-.2, .2)]
    s.tube('koyu', .06, .1, (.1, .47, .05), (90, 0, 0)); [s.lathe('koyu', [(.05, 0), (.12, .16), (.11, .16), (.04, 0)], (x, .42, -.1), (-65, 0, x * 100), 4) for x in (-.14, .1)]; s.box('beyaz', (.4, .16, .012), (0, .5, .26), (20, 0, 0))
    with yz(s, B, '-z'): halka(s, .19, .04); lev(s, 'gumus', .4, .5, t=.006)
    for x in (-1, 1): [(s.rod('kucuk1_ten', (x * .3, y * .42, -.22), (x * .52, y * .6, -.38), .008), s.sphere('beyaz', .022, (x * .52, y * .6, -.38), 10)) for y in (-1, 1)]
    for d in (1, -1): s.rod('metal', (d * .3, 0, .27), (d * .37, 0, .3), .02, 8); pan(s, .88, .4, Tr(0, 0, 0) @ fr((d, 0, 0), (0, 0, 1), (d * .35, -.02, .3)), cs=.045, back='kucuk1_haki', t=.02); s.box('kucuk1_haki', (.03, .88, .006), (d * .55, -.02, .315), bev=0)
    s.export('proba2')
@tip
def probav():                                                       # 80 × 80 × 100 cm; iki yan yüz ve arka yüz hücre kaplı, aletler nadirde
    s = S(.8); B = (.78, .78, .92); s.box('siyahmli', B); cerceve(s, 'kucuk1_haki', B, .02)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): hz(s, .74, .88, cs=.055, cell='hucre_koyu', fr='kucuk1_haki', t=.012, k=.012); [lev(s, 'gri', .012, .012, x, y, .016) for x in (-.33, .33) for y in (-.4, .4)]
    with yz(s, B, '-y'): lev(s, 'ayna', .45, .5, .1, 0, .012); s.box('gri', (.2, .3, .08), (-.25, -.15, .03)); lev(s, 'beyaz', .15, .2, -.25, .25, .03)
    with yz(s, B, '+z'): lev(s, 'altin', .6, .6, t=.01); [s.lathe('koyu', [(.04, 0), (.1, .2), (.09, .2), (.03, 0)], (x, .15, 0), (-20, x * 60, 0), 4) for x in (-.18, .18)]; [kpk(s, 'beyaz', .035, .1, x, -.3, seg=12) for x in (-.3, .3)]
    with yz(s, B, '-z'): halka(s, .23, .05, 0, .1); s.box('altin', (.55, .2, .14), (0, -.22, .07)); [s.box('koyu', (.12, .05, .06), (x, -.22, .15), (0, x * 70, 0)) for x in (-.18, 0, .18)]; [kpk(s, 'beyaz', .03, .08, x, .32, seg=12) for x in (-.3, .3)]; s.cyl('anten', .03, .08, (.3, -.02, .04), r2=.05)
    s.export('probav')
@tip
def eseo():                                                         # 33 × 33 × 63 cm iki modüllü gövde
    s = S(.4); B = (.33, .33, .6); s.box('koyu', B, bev=.003); cerceve(s, 'gri', B, .01)
    for i, f in enumerate(('+x', '-x', '+y', '-y')):
        with yz(s, B, f): [hz(s, .145, .13, x, y, cs=.035, cell='hucre_koyu') for x in (-.077, .077) for y in (-.222, -.085, .11, .235) if y < .2] + [hz(s, .145, .09, x, .238, cs=.035, cell='hucre_koyu') for x in (-.077, .077)]; lev(s, 'kucuk1_turuncu', .32, .035, 0, .015, .006); lev(s, 'gumus', .09, .025, .0, .015, .012)
    with yz(s, B, '+z'): lev(s, 'kucuk1_haki', .34, .34, t=.012); kpk(s, 'beyaz', .05, .02, 0, -.05); kpk(s, 'gri', .02, .05, 0, -.05); [s.box('kucuk1_ten', a, b, c) for a, b, c in (((.07, .07, .06), (-.09, .09, .035), (20, 0, 0)), ((.06, .05, .05), (.1, .08, .03), (0, 20, 0)), ((.05, .05, .02), (.1, -.1, .02), (0, 0, 0)), ((.05, .08, .02), (-.11, -.09, .02), (0, 0, 0)))]; s.rod('metal', (.0, .12, 0), (.02, .16, .5), .0025, 5); [s.rod('metal', (x * .13, y * .13, 0), (x * .24, y * .24, .1), .0018, 5) for x in (-1, 1) for y in (-1, 1)]
    with yz(s, B, '-z'): lev(s, 'kucuk1_haki', .32, .32, t=.006); [goz(s, r, .02, x, .06) for r, x in ((.03, -.05), (.045, .06))]; s.thruster((0, -.08, 0), .025)
    s.export('eseo')
@tip
def cheops():                                                       # altıgen alt gövde, Güneş kalkanı arkada üç yüz, teleskop kalkanın gölgesinde (+X)
    s = S(1); s.cyl('siyahmli', .68, .62, (0, 0, -.38), (0, 0, 0), seg=6); s.cyl('gri', .7, .03, (0, 0, -.06), seg=6); s.tube('metal', .45, .06, (0, 0, -.71), seg=36)
    for a in (120, 180, 240):
        with cer(s, R(a, 'Z') @ Tr(.62) @ R(90, 'Y') @ R(90, 'Z')): s.box('koyu', (.7, 1.44, .03), (0, .03, 0)); hz(s, .64, 1.36, 0, .03, cs=.06, cell='hucre_koyu', t=.02)
    s.box('siyahmli', (.4, .5, .34), (.05, 0, .13)); s.cyl('gumus', .2, .6, (-.05, 0, .42), (0, 90, 0), seg=28); s.lathe('siyahmli', [(.22, 0), (.24, .42), (.22, .42), (.2, 0)], (.25, 0, .42), (0, 90, 0), 32); s.cyl('koyu', .2, .02, (.35, 0, .42), (0, 90, 0), seg=24); s.box('gri', (.03, .56, .5), (.27, 0, .38)); s.cyl('beyaz', .31, .025, (.68, 0, .42), (0, 90, 0), seg=32); s.cyl('koyu', .2, .03, (.683, 0, .42), (0, 90, 0), seg=28)
    s.box('beyaz', (.35, .3, .02), (-.25, 0, .68), (0, -25, 0)); [s.tracker((.12, y, .5), .05, (0, 60, y * 100)) for y in (-.34, .34)]; [s.rod('gri', (-.1, y, -.06), (-.35, y, .7), .018) for y in (-.35, .35)]
    for a in (0, 60, -60):
        with cer(s, R(a + 0, 'Z') @ Tr(.592, 0, -.38) @ R(90, 'Y') @ R(90, 'Z')): lev(s, 'beyaz' if a else 'altin', .34, .38, t=.012)
    kpk(s, 'beyaz', .04, .06, .5, -.4, z=-.05); kpk(s, 'beyaz', .04, .06, .5, .4, z=-.77); s.export('cheops')

# ---- TUBSAT ailesi (Almanya, Fas, Endonezya) ----
def _kirbac(s, x, y, z, h, r=.012, sg=1): s.cyl('koyu', r, h * .3, (x, y, z + sg * h * .15), r2=r * .5, seg=10); s.rod('metal', (x, y, z + sg * h * .28), (x, y, z + sg * h), r * .16, 5)
def _helis(s, x=0, y=0, h=.1, r=.024): kpk(s, 'kucuk1_ten', r * 1.6, .012, x, y); kpk(s, 'beyaz', r, h, x, y, z=.01)
@tip
def dlr_tubsat():                                                   # 32 cm küp: ön yüzde üç pencere ve sarmal anten, yanlar kırmızı kenarlı hücre
    s = S(.32); B = (.32, .32, .32); s.box('koyu', B, bev=.004)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): lev(s, 'bakir', .31, .3, t=.004); [hz(s, .098, .28, x, 0, cs=.025, cell='hucre_koyu', t=.007) for x in (-.101, 0, .101)]; lev(s, 'bakir', .02, .04, 0, 0, .009)
    with yz(s, B, '+z'): lev(s, 'metal', .31, .31, t=.002); hz(s, .28, .28, cs=.025, cell='hucre_koyu')
    with yz(s, B, '-z'):                                             # kamera yüzü nadirde
        lev(s, 'gri', .05, .29, 0, 0, .006); [(s.tube('beyaz', r, .014, (x, y, .007), th=.2, seg=22), s.cyl('ayna' if r < .05 else 'cam', r * .85, .004, (x, y, .004), seg=20)) for x, y, r in ((-.09, -.04, .055), (-.12, .09, .03), (-.055, .105, .035))]; _helis(s, .09, -.04, .1, .032); s.rod('metal', (.02, -.02, 0), (-.06, -.05, .05), .002, 5)
    with yz(s, B, '-y'): s.tube('metal', .1, .05, (0, 0, .025), seg=28); lev(s, 'gri', .26, .26, t=.004)
    _kirbac(s, 0, 0, .165, .16); s.export('dlr_tubsat')
@tip
def maroc_tubsat():
    s = S(.34); B = (.32, .34, .36); s.box('koyu', B, bev=.004)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): lev(s, 'bakir', .315, .35, t=.004); [hz(s, .097, .33, x, 0, cs=.025, cell='hucre_koyu', t=.007) for x in (-.1, 0, .1)]
    with yz(s, B, '+z'): [hz(s, .14, .15, x, y, cs=.025, cell='hucre_koyu', fr='bakir', k=.004) for x in (-.076, .076) for y in (-.082, .082)]; lev(s, 'gumus', .04, .03, 0, 0, .008)
    with yz(s, B, '-z'): s.cyl('beyaz', .042, .008, (.07, .06, .004), seg=24); s.cyl('gri', .05, .008, (.07, -.06, .004), seg=24); s.tube('metal', .022, .016, (.07, -.06, .012), seg=18, th=.25); s.cyl('cam', .017, .01, (.07, -.06, .01)); [lev(s, 'gri', .012, .3, x, 0, .006) for x in (-.13, -.01)]; lev(s, 'bakir', .014, .12, -.06, .06, .008)
    with yz(s, B, '-y'): lev(s, 'metal', .28, .3, t=.008); s.tube('metal', .1, .03, (0, 0, .02), seg=28)
    s.rod('metal', (.16, 0, 0), (.36, 0, .02), .0025, 5); s.rod('metal', (-.16, 0, 0), (-.36, 0, .02), .0025, 5); s.export('maroc_tubsat')
@tip
def lapan_tubsat():                                                 # 45 × 45 × 27 cm siyah gövde, yan yüzlerde hücre, iki kamera ağzı, sarmal S bandı antenler
    s = S(.4); B = (.45, .45, .27); s.box('koyu', B, bev=.004)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): hz(s, .38, .17, -.01, .03, cs=.028, cell='hucre_koyu', fr='bakir', k=.012)
    with yz(s, B, '+z'): hz(s, .4, .4, cs=.028, cell='hucre_koyu', fr='bakir', k=.01)
    with yz(s, B, '-z'): goz(s, .052, .06, -.09, .08); goz(s, .04, .05, .1, .1); _helis(s, -.12, -.12, .09); _helis(s, .13, -.12, .09); s.tube('metal', .08, .03, (0, -.04, .015), seg=28); lev(s, 'gumus', .06, .05, .0, .19, .01)
    with yz(s, B, '-y'): goz(s, .03, .02, -.12, 0); lev(s, 'gri', .1, .05, .1, .05, .01)
    [_kirbac(s, x, y, .14, h) for x, y, h in ((-.18, -.2, .2), (.05, -.2, .16), (.2, .1, .24))]; s.box('koyu', (.08, .06, .04), (-.12, .19, .15)); s.export('lapan_tubsat')
@tip
def lapan_a3():                                                     # siyah kutu, yanında disk X bandı anteni, altta sarı ayırma halkası
    s = S(.5); B = (.574, .574, .424); s.box('koyu', B, bev=.005)
    for f in ('+x', '+y'):
        with yz(s, B, f): hz(s, .53, .26, 0, .06, cs=.035, cell='hucre_koyu', fr='kucuk1_haki', k=.01)
    with yz(s, B, '+z'): [hz(s, .53, .25, 0, y, cs=.035, cell='hucre_koyu', fr='kucuk1_haki', k=.01) for y in (-.138, .138)]
    with yz(s, B, '-z'): goz(s, .062, .04, -.12, .05); goz(s, .045, .03, .05, .12); lev(s, 'gri', .5, .5, t=.004)
    with yz(s, B, '-y'): s.tube('kucuk1_sari', .16, .035, (0, 0, .018), seg=32, th=.18); goz(s, .025, .02, 0, 0); goz(s, .025, .02, .2, .15)
    with yz(s, B, '-x'): s.cyl('gri', .15, .012, (.12, -.13, .03), seg=36); s.cyl('metal', .02, .03, (.12, -.13, .03), seg=12); goz(s, .03, .02, -.15, .1); _helis(s, -.18, -.13, .09)
    with yz(s, B, '+x'): _helis(s, .22, -.15, .1)
    _kirbac(s, -.26, -.26, .212, .24, .014); _kirbac(s, .26, .26, .212, .2, .014); [s.rod('gri', (x, y, -.212), (x, y, -.44), .005) for x, y in ((-.26, -.24), (.26, .24))]; s.export('lapan_a3')

# ---- İsrail, Hindistan, Tayvan dışı ----
@tip
def techsat():                                                      # 44,5 cm küp; yan yüzler hücre, nadir yüz metal ve antenli
    s = S(.45); B = (.445, .445, .445); s.box('metal', B, bev=.004); cerceve(s, 'gri', B, .012)
    for f in ('+x', '-x', '+y', '-y'):
        with yz(s, B, f): hz(s, .4, .4, cs=.03, cell='hucre_koyu')
    with yz(s, B, '+z'): lev(s, 'gri', .46, .46, t=.02); halka(s, .15, .04)
    with yz(s, B, '-z'): lev(s, 'gumus', .42, .42, t=.005); goz(s, .03, .05, .05, .05); lev(s, 'gri', .08, .08, -.08, -.02, .02); s.box('metal', (.06, .06, .03), (.1, -.1, .015), (0, 0, 45)); [s.cyl('koyu', .014, .03, (x, y, .015), seg=10) for x, y in ((-.14, .14), (.0, -.15))]; [s.rod('metal', (x, y, 0), (x * 1.25, y * 1.25, .1), .004, 5) for x in (-.18, .18) for y in (-.18, .18)]; s.rod('metal', (0, 0, 0), (0, 0, .28), .003, 5); s.sphere('gri', .02, (-.05, .1, .02), 10)
    s.export('techsat')
def _ims_kanat(s, w, l, x0, z, y=0):
    for d in (1, -1):
        with cer(s, fr((d, 0, 0), (0, 0, 1), (d * x0, y, z))): P0 = [(0, -w / 2), (l * .55, -w / 2), (l, -w * .22), (l, w * .22), (l * .55, w / 2), (0, w / 2)]; s.prism('kucuk1_ten', P0, .012); s.prism('hucre', [(x * .96 + l * .02, y * .95) for x, y in P0], .004, (0, 0, .009)); s.box('metal', (.05, w * .5, .02), (-.02, 0, 0))
@tip
def youthsat():                                                     # IMS-1 gövdesi: altın folyo kutu, köşeleri kesik iki panel
    s = S(.7); B = (.6, .72, .72); s.box('altin', B); s.box('bakir', (.62, .74, .04), (0, 0, -.35))
    with yz(s, B, '-z'): s.box('altin', (.2, .3, .16), (-.12, -.1, .08)); s.cyl('koyu', .06, .2, (-.12, -.33, .08), (90, 0, 0)); s.lathe('gri', [(.11, 0), (.06, .14), (.045, .3)], (.12, .05, 0), seg=20); s.cyl('metal', .03, .1, (.12, .05, .34)); [s.cyl('gri', .022, .14, (x, y, .07), seg=10) for x in (-.25, .25) for y in (-.3, .3)]; [s.rod('metal', (x, -.45, .2), (x, .45, .2), .005, 5) for x in (.02, .2)]; [s.rod('metal', (x, 0, 0), (x, 0, .2), .005, 5) for x in (.02, .2)]
    with yz(s, B, '-y'): s.box('altin', (.18, .14, .12), (-.12, -.1, .06)); s.box('gri', (.12, .12, .08), (.14, -.05, .04)); lev(s, 'gri', .5, .3, 0, .18, .01)
    with yz(s, B, '+y'): kpk(s, 'altin', .1, .1, .05, .1); s.cyl('metal', .11, .02, (.05, .1, .11), seg=20); s.rod('metal', (-.1, 0, 0), (-.1, 0, .35), .006, 5)
    with yz(s, B, '+z'): lev(s, 'beyaz', .5, .6, t=.012); halka(s, .19, .04)
    _ims_kanat(s, .72, .81, .33, .33); s.export('youthsat')
@tip
def eos08():                                                        # IMS-1 gövdesi, üstte EOIR teleskopu, iki esnek panel (toplam 3 m)
    s = S(.7); B = (.6, .62, .62); s.box('bakir', B); s.box('altin', (.62, .64, .05), (0, .3, 0), (90, 0, 0))
    s.tube('koyu', .19, .52, (0, .54, -.1), seg=30, th=.06); s.cyl('ayna', .17, .02, (0, .54, .0), seg=24); s.cyl('koyu', .05, .05, (0, .54, -.3), seg=12); [s.rod('koyu', (0, .54, -.3), (.18 * math.cos(a), .54 + .18 * math.sin(a), -.3), .008, 4) for a in (0, 2.094, 4.189)]; s.box('bakir', (.34, .3, .24), (0, .5, .22))
    s.box('kucuk1_sari', (.05, .42, .42), (.3, .56, -.08)); s.box('altin', (.05, .4, .34), (-.3, .54, .0), (0, 0, 15)); s.box('kucuk1_sari', (.14, .06, .2), (.24, .5, .3))
    with yz(s, B, '-z'): lev(s, 'gri', .3, .22, .0, .1, .03); s.box('kucuk1_sari', (.07, .16, .06), (-.24, 0, .1)); s.rod('gri', (-.24, 0, 0), (-.24, 0, .1), .02); s.box('altin', (.14, .1, .1), (.03, -.16, .05)); s.cyl('beyaz', .03, .06, (.15, -.2, .12), seg=12); s.rod('gri', (.05, -.16, .08), (.15, -.2, .12), .012)
    with yz(s, B, '+z'): halka(s, .19, .04); lev(s, 'beyaz', .45, .3, 0, -.1, .01)
    for d in (1, -1):
        with cer(s, fr((d, 0, 0), (0, 0, 1), (d * .32, -.06, .24))):
            s.box('kucuk1_haki', (.9, .52, .004), (.46, 0, 0), bev=0); s.box('hucre', (.86, .49, .003), (.46, 0, .003), bev=0, uv=1 / .09); s.box('beyaz', (.27, .54, .02), (1.05, 0, 0)); [s.rod('gri', (0, y, 0), (.95, y, 0), .01) for y in (-.27, .27)]; [s.box('kucuk1_kahve', (.02, .5, .006), (x, 0, .003), bev=0) for x in (.25, .55)]
    s.export('eos08')
@tip
def pisat():                                                        # 254 × 256 × 181 mm
    s = S(.25); B = (.254, .256, .181); s.box('koyu', B, bev=.002); cerceve(s, 'metal', B, .014)
    for f in ('+x', '-x', '+y', '-y'):
        with yz(s, B, f): [hz(s, .1, .034, x, y, cs=.02, fr='metal', k=.003) for x in (-.056, .056) for y in (-.057, -.019, .019, .057)]; lev(s, 'gumus', .03, .05, 0, -.04, .008)
    with yz(s, B, '+z'): [hz(s, .066, .05, x, y, cs=.025, fr='metal', k=.004) for x in (-.076, 0, .076) for y in (-.085, -.028, .028, .085)]; [s.cyl('koyu', .004, .02, (x, y, .01), seg=6) for x in (-.115, .115) for y in (-.115, .115)]
    with yz(s, B, '-z'): lev(s, 'metal', .23, .23, t=.004); goz(s, .018, .03, .05, .05); s.tube('metal', .07, .015, (-.02, -.02, .008), seg=24); lev(s, 'beyaz', .04, .04, .08, -.08, .008)
    s.export('pisat')
@tip
def srmsat():                                                       # 28,6 cm altın folyo küp, gümüş çerçeveli hücreler, küresel GPS anteni ve üç çubuk
    s = S(.28); B = (.28, .28, .28); s.box('altin', B, bev=.004)
    for f in ('+x', '-x', '+y', '-y'):
        with yz(s, B, f): lev(s, 'metal', .235, .27, t=.007); hz(s, .19, .21, 0, 0, cs=.035, t=.01); [s.cyl('koyu', .005, .006, (x, y, .009), seg=6) for x in (-.108, .108) for y in (-.12, -.04, .04, .12)]
    with yz(s, B, '-z'): lev(s, 'metal', .2, .2, t=.005); s.cyl('beyaz', .012, .19, (.09, .08, .1), seg=12); [s.cyl('gri', .005, .13, (x, .1, .065), seg=8) for x in (-.1, -.08)]; lev(s, 'metal', .075, .075, -.08, -.06, .012); s.sphere('beyaz', .034, (-.08, -.06, .025), 16); goz(s, .012, .02, .04, -.09)
    s.export('srmsat')
@tip
def leap1():                                                        # Dhruva P-30: 30 cm sınıfı gövde, iki kanat
    s = S(.3); B = (.3, .3, .3); s.box('metal', B, bev=.004); cerceve(s, 'gri', B, .014)
    for f in ('+y', '-y'):
        with yz(s, B, f): [hz(s, .12, .11, x, y, cs=.035) for x in (-.066, .066) for y in (-.066, .066)]
    with yz(s, B, '-z'): lev(s, 'koyu', .26, .26, t=.006); goz(s, .04, .05, -.05, .05); [lev(s, 'beyaz', .06, .06, .07, y, .012) for y in (-.06, .06)]; lev(s, 'altin', .05, .05, -.06, -.07, .01)
    with yz(s, B, '+z'): halka(s, .09, .02); s.tracker((.1, .1, 0), .014, (20, 20, 0))
    s.wings(.29, .55, .15, .1, segs=2, yoke=.05, cs=.04, back='karbon'); s.export('leap1')
@tip
def drishti():                                                      # altın gövde ve teleskop, altta 3,5 m'lik katlanır yarıklı dalga kılavuzu radar dizisi
    s = S(1); s.box('altin', (.72, .8, .8), (0, .1, .28)); s.box('altin', (.5, .5, .3), (0, .15, .72))
    s.tube('koyu', .2, .62, (0, -.5, .05), seg=28, th=.07); s.cyl('ayna', .18, .02, (0, -.5, .1)); s.cyl('koyu', .06, .05, (0, -.5, -.18), seg=12); s.box('gri', (.46, .12, .3), (0, -.32, .16))
    with yz(s, (.72, .8, .8), '+y', (0, .1, .28)): lev(s, 'beyaz', .5, .6, t=.012)
    [s.tracker((x, -.1, .87), .04, (-20, x * 90, 0)) for x in (-.2, .2)]; s.thruster((.25, .3, .68), .05)
    for i in range(5):
        x = (i - 2) * .7; s.box('gri', (.68, .72, .045), (x, .1, -.18)); s.box('metal', (.66, .7, .012), (x, .1, -.206), bev=0)
        for j in range(9): s.box('koyu', (.6, .008, .004), (x, .1 + (j - 4) * .074, -.213), bev=0)
        [s.box('gumus', (.12, .06, .05), (x + a, y, -.17)) for a in (-.2, .2) for y in (-.28, .48)]
        if i in (0, 1, 3, 4): s.box('hucre', (.62, .66, .005), (x, .1, -.154), bev=0, uv=1 / .1)
    [s.box('metal', (.05, .3, .05), (x, .1, -.16)) for x in (-1.05, -.35, .35, 1.05)]; [s.rod('gri', (d * .3, .1, .3), (d * 1.0, .1, -.15), .015) for d in (1, -1)]; s.export('drishti')
@tip
def firefly_pixxel():                                               # gövdenin üstünde yatay teleskop (nadire bakar), iki yanda geniş paneller
    s = S(.5); B = (.42, .56, .38); s.box('bakir', B)
    for i, y in enumerate((-.1, .09)): s.box('gri', (.425, .01, .385), (0, y, 0))
    with yz(s, B, '-z'): [lev(s, 'altin', .06, .06, x, y, .012) for x, y in ((-.12, .1), (-.07, .02), (.12, .05), (.12, -.05))]; lev(s, 'altin', .09, .1, .13, -.18, .014); lev(s, 'gumus', .16, .1, -.08, -.18, .012); [kpk(s, 'beyaz', .02, .03, .15, y, seg=12) for y in (.2, -.1)]
    with yz(s, B, '-x'): lev(s, 'gumus', .24, .4, t=.008)
    s.cyl('metal', .2, .04, (0, -.3, 0), (90, 0, 0), seg=32)
    s.box('kucuk1_haki', (.26, .28, .05), (0, .4, .0)); s.tube('beyaz', .115, .3, (0, .42, -.1), seg=28, th=.08); s.cyl('ayna', .1, .01, (0, .42, -.02)); s.cyl('koyu', .035, .03, (0, .42, -.2), seg=12); s.cyl('gri', .1, .1, (0, .42, .1), seg=24); [s.box('gri', (.05, .16, .02), (x, .4, .13)) for x in (-.14, .14)]; [s.box('altin', (.05, .06, .012), (x, .5, .115)) for x in (-.14, .14)]; s.tracker((.15, .29, -.08), .018, (150, 0, 0))
    for d in (1, -1): s.box('metal', (.05, .08, .03), (d * .23, 0, .16)); pan(s, .62, .7, fr((d, 0, 0), (0, 0, 1), (d * .25, 0, .17)), cs=.05, back='kucuk1_kahve', t=.012)
    s.export('firefly_pixxel')
@tip
def poem():                                                         # PSLV PS4 kademesi üstünde yörünge platformu (kademe çapı 2,8 m)
    s = S(1.6); s.tube('gri', 1.4, .22, (0, 0, -1.3), seg=48, th=.05); s.lathe('gri', [(1.02, -.62), (1.18, -.9), (1.0, -.92), (.9, -.62)], seg=36); [s.rod('metal', (1.3 * math.cos(a), 1.3 * math.sin(a), -1.2), (.95 * math.cos(a + d), .95 * math.sin(a + d), -.75), .03, 5) for a in np.arange(0, 6.2, .524) for d in (-.2, .2)]
    s.lathe('gumus', [(1.05, -.6), (1.12, -.3), (.8, -.1)], seg=36); s.cyl('metal', .78, .95, (0, 0, .3), seg=36); s.lathe('gri', [(.78, .72), (1.4, 1.4), (1.37, 1.4), (.76, .76)], seg=48); s.cyl('beyaz', .75, .06, (0, 0, 1.1), seg=32); s.lathe('koyu', [(.9, 1.0), (.0, 1.0)], seg=32)
    for k in range(6): s.box('hucre', (.55, .02, .7), (.79 * math.cos(k * 1.047), .79 * math.sin(k * 1.047), .32), (0, 0, k * 60 + 90), bev=0, uv=1 / .16)
    for k in range(12): a = k * .5236; s.box(('koyu', 'altin', 'gumus')[k % 3], (.22, .24, .2), (1.02 * math.cos(a), 1.02 * math.sin(a), -.05), (0, 0, k * 30))
    [s.sphere('koyu', .19, (1.12 * math.cos(a), 1.12 * math.sin(a), -.62), 16) for a in np.arange(.26, 6.2, 1.047)]; s.box('altin', (.25, .2, .2), (-.45, .1, 1.22)); s.cyl('bakir', .16, .1, (0, 0, 1.18)); s.box('gumus', (.15, .15, .22), (.35, -.25, 1.24)); s.rod('metal', (0, 0, 1.2), (0, 0, 1.45), .02)
    [s.thruster((x, 0, -.95), .3, (180, 0, 0)) for x in (-.45, .45)]; s.export('poem')
@tip
def corvus_lyra():                                                    # eş ızgaralı gövde 52 × 52 × 62 cm; gövdeyi aşan 1,2 m sabit panel, iki optik uçbirim
    s = S(.6); B = (.62, .524, .524); C = (.24, 0, 0); s.box('kucuk1_haki', B, C)
    for f in ('+y', '-y', '-z'):
        with yz(s, B, f, C): s.grid('kucuk1_ten', 7, 6, .6, .5, (0, 0, .004), .01) if f != '-z' else s.grid('kucuk1_ten', 7, 6, .6, .5, (0, 0, .004), .01)
    with yz(s, B, '+y', C): lev(s, 'gri', .23, .44, .06, 0, .012); hz(s, .2, .4, .06, 0, cs=.035, cell='hucre_koyu', t=.016)
    with yz(s, B, '-y', C): lev(s, 'gri', .23, .44, -.06, 0, .012); hz(s, .2, .4, -.06, 0, cs=.035, cell='hucre_koyu', t=.016)
    with yz(s, B, '+x', C): halka(s, .19, .06, seg=36); s.cyl('koyu', .17, .01, (0, 0, .03), seg=28); [s.rod('kucuk1_ten', (y, .2, 0), (y * 1.3, .3, .14), .004, 5) for y in (-.15, .15)]
    with yz(s, B, '-x', C): lev(s, 'koyu', .46, .46, t=.01); goz(s, .1, .08, .05, .02); [lev(s, 'beyaz', .08, .08, x, -.16, .02) for x in (-.15, .15)]
    s.box('kucuk1_haki', (1.2, .56, .03), (-.05, 0, .28)); s.box('beyaz', (.35, .1, .06), (.3, .3, .24)); [s.box('hucre_koyu', (l, .5, .008), (x, 0, .298), bev=0, uv=1 / .1) for x, l in ((-.43, .4), (-.02, .4), (.38, .36))]
    [s.rod('kucuk1_haki', p, q, .014) for y in (-.25, .25) for p, q in (((-.62, y, .26), (-.07, y, -.1)), ((-.35, y, .26), (-.07, y, .1)), ((-.35, y, .1), (-.35, y, .26)))]
    for y in (-1, 1): s.box('gri', (.12, .1, .12), (.42, y * .3, -.1)); s.sphere('beyaz', .075, (.42, y * .38, -.08), 18); s.cyl('yansitici', .05, .05, (.42, y * .42, -.15), (40 * y, 0, 0), seg=18)
    s.export('corvus_lyra')

# ---- Japonya ----
def _hodo(s, cam, q=0):                                                  # -Z yer yüzü; kamera bölmesi gövdenin +Y ucunda (pahlı, siyah)
    s.box('kucuk1_haki', (.5, .5 - q, .48), (0, -.12 - q / 2, 0)); s.box('altin', (.46, .46 - q, .012), (0, -.12 - q / 2, -.243)); s.prism('koyu', [(-.25, 0), (.25, 0), (.21, .27 - q), (-.21, .27 - q)], .48, (0, .135 - q, 0))
    with cer(s, Tr(0, -.12, -.25) @ fr((-1, 0, 0), (0, 0, -1))):
        lev(s, 'gri', .1, .1, .02, .05, .012); lev(s, 'altin', .05, .05, .02, .05, .02); lev(s, 'gri', .05, .05, -.1, -.08, .012); kpk(s, 'beyaz', .03, .03, .18, -.17); lev(s, 'altin', .05, .05, .12, -.08, .012); s.rod('metal', (-.2, .18, .02), (.15, .18, .02), .004, 5); s.rod('metal', (-.21, .15, .02), (-.21, -.15, .02), .004, 5); s.rod('metal', (.22, .1, .02), (.22, -.1, .02), .004, 5); lev(s, 'gri', .04, .04, .18, .17, .02)
    lev_ = Tr(0, .27 - q * 1.5, -.24) @ fr((-1, 0, 0), (0, 0, -1))
    with cer(s, lev_):
        lev(s, 'beyaz', .1, .08, .11, -.02, .012); lev(s, 'gri', .05, .07, .11, -.02, .018)
        if cam == 4: tel(s, .1, .07, -.09, .0, m='gri')
        else: [goz(s, .026, .04, x, 0) for x in (-.13, -.05)]
    s.box('hucre', (.4, .006, .44), (0, .408 - 2 * q, 0), bev=0, uv=1 / .08)
    for d in (1, -1): s.box('hucre', (.005, .4 - q, .4), (d * .252, -.12 - q / 2, 0), bev=0, uv=1 / .08); [s.box('koyu', (.05, .04, .04), (d * .27, y, .2)) for y in (-.24, .02)]; pan(s, .46, .47, fr((d, 0, 0), (0, 0, 1), (d * .29, -.11, .22)), cs=.05, back='beyaz', t=.01)
    s.box('hucre', (.46, .46 - q, .006), (0, -.12 - q / 2, .243), bev=0, uv=1 / .08); s.cyl('metal', .14, .05, (0, -.39, 0), (90, 0, 0), seg=28)
@tip
def hodoyoshi3(): s = S(.5); _hodo(s, 3, .06); s.export('hodoyoshi3')
@tip
def hodoyoshi4(): s = S(.5); _hodo(s, 4); s.export('hodoyoshi4')
@tip
def wnisat1r():
    s = S(.5); B = (.52, .52, .55); s.box('metal', B, bev=.005); cerceve(s, 'altin', B, .018)
    for f in ('+y', '-y'):
        with yz(s, B, f): [hz(s, .22, .2, x, y, cs=.04, cell='hucre_koyu', fr='kucuk1_turuncu') for x in (-.12, .12) for y in (-.03, .2) if y < .1]; lev(s, 'beyaz', .4, .08, 0, .18, .008)
    with yz(s, B, '-z'): lev(s, 'altin', .46, .46, t=.006); [goz(s, .032, .05, x, y) for x, y in ((-.14, .14), (-.05, .14), (.04, .14), (.13, .14))]; s.cyl('ayna', .07, .012, (-.1, -.08, .01), seg=8); lev(s, 'beyaz', .11, .11, .1, -.08, .014)
    with yz(s, B, '+z'): hz(s, .44, .44, cs=.04, cell='hucre_koyu'); [(s.cyl('gri', .014, .05, (x, y, .02), seg=8), s.rod('kucuk1_ten', (x, y, .04), (x * 1.5, y * 1.5, .22), .003, 5)) for x in (-.24, .24) for y in (-.24, .24)]
    s.wings(.48, .45, .26, .22, segs=1, yoke=.03, cs=.05, back='kucuk1_haki'); s.export('wnisat1r')
@tip
def rapis():                                                       # RAPIS: altın kenarlı kutu, dört yüzde büyük hücre panelleri
    s = S(.8); B = (.745, .98, .97); s.box('altin', B)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): w = B[1] if f[1] == 'x' else B[0]; [hz(s, w * .44, .9, x * w * .235, 0, cs=.05, fr='kucuk1_haki', k=.006) for x in (-1, 1)]; s.box('kucuk1_ten', (w * .9, .012, .008), (0, .0, .006), bev=0)
    with yz(s, B, '-y'): hz(s, .6, .4, 0, .24, cs=.05); lev(s, 'gumus', .5, .3, 0, -.2, .01)
    with yz(s, B, '+z'): lev(s, 'gumus', .5, .5, t=.01); halka(s, .19, .04); [s.tracker((x, .28, 0), .035, (-20, x * 90, 0)) for x in (-.24, .24)]
    with yz(s, B, '-z'): s.cyl('beyaz', .05, .04, (-.22, .28, .02), seg=20); [lev(s, 'beyaz', .1, .07, x, y, .02) for x, y in ((.2, .25), (.22, -.28))]; goz(s, .05, .06, -.05, -.1); lev(s, 'gri', .2, .16, .12, .02, .03); [s.rod('metal', (x, -.35, 0), (x, -.35, .12), .005, 5) for x in (-.3, .3)]
    s.export('rapis')

# ---- Brezilya ----
@tip
def scd():                                                          # sekizgen prizma: 1 m yükseklik, taban 1 m çaplı çembere sığar
    s = S(.8); s.cyl('altin', .49, .72, rot=(0, 0, 22.5), seg=8); w = .49 * math.sin(math.pi / 8) * 2
    for k in range(8):
        with cer(s, R(k * 45, 'Z') @ Tr(.49 * math.cos(math.pi / 8)) @ R(90, 'Y') @ R(90, 'Z')): lev(s, 'beyaz', w * .99, .72, t=.004); [hz(s, w * .9, .33, 0, y, cs=.03, cell='hucre_koyu', t=.007) for y in (-.172, .172)]; lev(s, 'altin', .05, .04, 0, 0, .01)
    for sg in (1, -1): s.cyl('gumus' if sg < 0 else 'beyaz', .47, .012, (0, 0, sg * .364), (0, 0, 22.5), seg=8)
    with cer(s, Tr(0, 0, .37)): s.cyl('hucre_koyu', .44, .008, (0, 0, .004), (0, 0, 22.5), seg=8, uv=1 / .06); lev(s, 'altin', .1, .1, 0, 0, .012); [s.rod('metal', (.3 * math.cos(a), .3 * math.sin(a), 0), (.36 * math.cos(a), .36 * math.sin(a), .16), .006, 6) for a in (.785, 2.356, 3.927, 5.498)]
    with cer(s, Tr(0, 0, -.37) @ R(180, 'X')): s.tube('metal', .22, .07, (0, 0, .035), seg=30); s.box('altin', (.14, .12, .06), (.3, .05, .03)); [s.rod('beyaz', (.33 * math.cos(a), .33 * math.sin(a), 0), (.4 * math.cos(a), .4 * math.sin(a), .16), .006, 6) for a in (.785, 2.356, 3.927, 5.498)]; s.box('beyaz', (.12, .05, .12), (-.28, -.1, .05))
    s.export('scd')

# ---- resmi bulunamayanlar: GCAT biçimi ve ölçüsü + genel bilgi ----
def _mikro(name, a, h, n):                                          # AMSAT Microsat sınıfı: tepsi yığını küp, beş yüzü hücre
    s = S(a); B = (a, a, h); s.box('metal', B, bev=.002); [s.box('gri', (a * 1.005, a * 1.005, .002), (0, 0, (i / 5 - .5) * h), bev=0) for i in range(1, 5)]
    for f in ('+x', '-x', '+y', '-y'):
        with yz(s, B, f): [hz(s, a * .43, h * .44, x * a * .23, y * h * .235, cs=.022, fr='koyu', k=.003) for x in (-1, 1) for y in (-1, 1)]
    with yz(s, B, '+z'): hz(s, a * .8, a * .8, cs=.022, fr='koyu', k=.004); s.rod('metal', (0, a * .46, 0), (0, a * .46, n), .0018, 5)
    with yz(s, B, '-z'): lev(s, 'metal', a * .9, a * .9, t=.004); halka(s, a * .2, .012); [s.rod('metal', (x * a * .44, y * a * .44, 0), (x * (a * .44 + n * .5), y * (a * .44 + n * .5), n * .7), .0018, 5) for x in (-1, 1) for y in (-1, 1)]
    s.export(name)
@tip
def microsat_lusat(): _mikro('microsat_lusat', .22, .22, .16)
@tip
def ao27(): _mikro('ao27', .28, .28, .17)
@tip
def bugsat():                                                       # 27,5 × 50 × 50 cm; yan yüzlerde hücre, nadirde kamera
    s = S(.4); B = (.5, .275, .5); s.box('metal', B, bev=.004); cerceve(s, 'gri', B, .016)
    for f in ('+y', '-y'):
        with yz(s, B, f): [hz(s, .21, .21, x, y, cs=.035, fr='yesil', k=.005) for x in (-.115, .115) for y in (-.115, .115)]
    for f in ('+x', '-x', '+z'):
        with yz(s, B, f): [hz(s, .21, .21, x, y, cs=.035, fr='yesil', k=.005) for x, y in (((0, -.115), (0, .115)) if f[1] == 'x' else ((-.115, 0), (.115, 0)))]
    with yz(s, B, '-z'): lev(s, 'koyu', .46, .24, t=.005); goz(s, .05, .07, -.12, 0); goz(s, .02, .04, -.03, .06); halka(s, .06, .02, .1, 0); lev(s, 'beyaz', .05, .05, -.02, -.06, .01); [s.rod('metal', (x, .1, 0), (x * 1.3, .1, .18), .002, 5) for x in (-.2, .2)]
    s.export('bugsat')
@tip
def skykraft():                                                     # üst üste dizilen yassı gövde: üstte hücre, altta anten plakası
    s = S(.5); B = (.6, .6, .1); s.box('metal', B, bev=.004)
    with yz(s, B, '+z'): lev(s, 'koyu', .57, .57, t=.004); [hz(s, .17, .17, x, y, cs=.04, cell='hucre_koyu', t=.007) for x in (-.185, 0, .185) for y in (-.185, 0, .185) if x or y]; lev(s, 'gumus', .12, .12, 0, 0, .012); kpk(s, 'beyaz', .025, .015, .0, .0, z=.012)
    with yz(s, B, '-z'): lev(s, 'beyaz', .55, .55, t=.006); [lev(s, 'yama', .11, .11, x, y, .012) for x in (-.16, 0, .16) for y in (-.16, 0, .16)]; goz(s, .012, .02, .25, .25)
    for f in ('+x', '-x', '+y', '-y'):
        with yz(s, B, f): lev(s, 'koyu', .5, .07, t=.004); [lev(s, 'gri', .06, .05, x, 0, .01) for x in (-.18, .0, .18)]
    [s.cyl('gri', .02, .115, (x * .275, y * .275, 0), seg=10) for x in (-1, 1) for y in (-1, 1)]; [s.rod('metal', (x * .3, -x * .2, -.03), (x * .3, x * .28, -.09), .004, 6) for x in (-1, 1)]; s.export('skykraft')
@tip
def skykraft_carrier():                                             # yığını taşıyan modül: aynı kare tabla, açık çerçeve, depo ve iticiler
    s = S(.5); [s.box('metal', (.6, .6, .015), (0, 0, z)) for z in (-.045, .045)]; [s.cyl('gri', .022, .13, (x * .275, y * .275, 0), seg=12) for x in (-1, 1) for y in (-1, 1)]; [s.box('gri', (.012, .5, .08), (x * .29, 0, 0)) for x in (-1, 1)]
    s.cyl('gumus', .19, .05, (0, 0, .07), seg=28); s.tube('metal', .19, .05, (0, 0, -.075), seg=30); [s.sphere('altin', .04, (x * .17, y * .17, 0), 14) for x in (-1, 1) for y in (-1, 1)]; s.box('koyu', (.2, .16, .07)); [s.thruster((x * .22, y * .22, -.052), .018, (180, 0, 0)) for x in (-1, 1) for y in (-1, 1)]
    [hz(s, .13, .4, x, 0, cs=.04, cell='hucre_koyu', z=.0525) for x in (-.22, .22)]; s.export('skykraft_carrier')
@tip
def elara1():
    s = S(.5); B = (.5, .5, .5); s.box('koyu', B); cerceve(s, 'metal', B, .022)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): [hz(s, .21, .43, x, 0, cs=.04, cell='hucre_koyu', fr='gri', k=.004) for x in (-.113, .113)]
    with yz(s, B, '-y'): lev(s, 'gumus', .4, .24, 0, -.09, .01); [s.tracker((x, .15, 0), .022, (0, x * 100, 0)) for x in (-.12, .12)]; lev(s, 'beyaz', .1, .1, 0, .14, .012)
    with yz(s, B, '-z'): lev(s, 'beyaz', .44, .44, t=.008); [lev(s, 'yama', .15, .15, x, y, .02) for x in (-.095, .095) for y in (-.095, .095)]; goz(s, .025, .04, 0, 0)
    with yz(s, B, '+z'): hz(s, .42, .42, cs=.04, cell='hucre_koyu'); halka(s, .12, .035)
    s.export('elara1')
def _vsp(name, wing, tele, segs=2):                                    # Aerospacelab VSP: uzun kutu gövde, nadirde yük
    s = S(.8); B = (.5, .55, 1.0); s.box('beyaz', B); cerceve(s, 'metal', B, .022)
    with yz(s, B, '-y'): [lev(s, 'gumus', .4, .27, 0, y, .012) for y in (-.33, 0, .33)]; s.tracker((.18, .17, 0), .025, (0, 25, 0))
    with yz(s, B, '+y'): [lev(s, 'siyahmli', .4, .27, 0, y, .012) for y in (-.33, 0, .33)]; lev(s, 'gri', .2, .1, 0, .1, .03)
    with yz(s, B, '-z'):
        lev(s, 'siyahmli', .46, .5, t=.015)
        if tele: tel(s, .15, .16, 0, .06); lev(s, 'beyaz', .1, .1, -.13, -.18, .03); kpk(s, 'anten', .03, .07, .13, -.18, r2=.045)
        else: s.box('gri', (.18, .18, .06), (-.08, .1, .03)); s.sphere('koyu', .07, (-.08, .1, .1), 16); s.cyl('cam', .045, .02, (-.08, .1, .17)); [lev(s, 'yama', .1, .1, x, -.14, .025) for x in (-.1, .06)]
    with yz(s, B, '+z'): halka(s, .19, .04); s.thruster((0, 0, 0), .05); [kpk(s, 'beyaz', .025, .03, x, .2, seg=12) for x in (-.18, .18)]
    if wing: s.wings(.75 if wing < .8 else .9, wing, .25, .25, segs=segs, yoke=.12, cs=.07, back='karbon')
    else:
        for f in ('+x', '-x'):
            with yz(s, B, f): [hz(s, .47, .3, 0, y, cs=.055, fr='gri', k=.006) for y in (-.32, 0, .32)]
    s.export(name)
@tip
def vsp150(): _vsp('vsp150', 1.13, True)
@tip
def vsp_gregoire(): _vsp('vsp_gregoire', 0, False)
@tip
def vsp_spip(): _vsp('vsp_spip', .38, True, 1)
@tip
def lur1():
    s = S(.45); B = (.5, .45, .32); s.box('siyahmli', B); cerceve(s, 'metal', B, .016)
    for f in ('+x', '-x'):
        with yz(s, B, f): hz(s, .4, .26, cs=.04, fr='gri', k=.005)
    with yz(s, B, '+z'): [hz(s, .2, .38, x, 0, cs=.04, fr='gri', k=.005) for x in (-.115, .115)]
    with yz(s, B, '-z'): tel(s, .085, .1, -.1, .05); lev(s, 'beyaz', .08, .08, .1, .1, .012); goz(s, .025, .05, .05, -.1); lev(s, 'altin', .07, .07, .17, -.1, .012)
    with yz(s, B, '-y'): s.box('gri', (.2, .14, .05), (-.08, 0, .025)); s.tube('metal', .06, .05, (-.08, 0, .07), seg=20); s.tracker((.14, .05, 0), .02, (0, 20, 0))
    with yz(s, B, '+y'): halka(s, .12, .03)
    s.export('lur1')
@tip
def opencosmos():                                                   # yassı uzun gövde, teleskop, yan yüzlerde katlanmayan hücreler
    s = S(.6); B = (.44, .4, .8); s.box('beyaz', B); cerceve(s, 'gri', B, .018)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): [hz(s, .32 if f[1] == 'x' else .36, .23, 0, y, cs=.045, cell='hucre_koyu', fr='karbon', k=.005) for y in (-.25, 0, .25)]
    with yz(s, B, '-y'): lev(s, 'gumus', .36, .45, 0, -.12, .01); [s.tracker((x, .28, 0), .022, (0, x * 120, 0)) for x in (-.1, .1)]
    with yz(s, B, '-z'): lev(s, 'siyahmli', .4, .36, t=.01); tel(s, .125, .07, .04, .02, z=.008); kpk(s, 'anten', .022, .06, -.15, .1, r2=.035); lev(s, 'beyaz', .07, .07, -.15, -.1, .02)
    with yz(s, B, '+z'): halka(s, .15, .03); s.thruster((0, 0, 0), .03)
    s.export('opencosmos')

# ---- İtalya ----
@tip
def eaglet2():                                                      # mikrodalga fırın boyunda, 25 kg; çok bantlı kamera ve AIS alıcısı
    s = S(.4); B = (.32, .56, .3); s.box('gumus', B, bev=.005); cerceve(s, 'metal', B, .012)
    with yz(s, B, '-z'): lev(s, 'koyu', .29, .53, t=.006); tel(s, .095, .1, 0, .12); lev(s, 'beyaz', .07, .07, -.07, -.08, .012); lev(s, 'yama', .05, .05, .08, -.08, .012); s.box('altin', (.05, .05, .02), (0, -.2, .01)); s.rod('metal', (-.12, -.22, 0), (-.18, -.32, .25), .002, 5); s.rod('metal', (.12, -.22, 0), (.18, -.32, .25), .002, 5)
    with yz(s, B, '+z'): hz(s, .28, .5, cs=.04, cell='hucre_koyu')
    with yz(s, B, '-y'): lev(s, 'beyaz', .26, .24, t=.008); s.tracker((.08, .08, 0), .018)
    with yz(s, B, '+y'): halka(s, .1, .02); s.thruster((0, 0, 0), .02)
    s.wings(.52, .78, .16, .12, segs=2, yoke=.05, cs=.045, cell='hucre_koyu', back='karbon'); s.export('eaglet2')
@tip
def ion_sc():                                                       # yörünge taşıma aracı: ön yüzde küpsat bölmeleri, yanlarda hücre, arkada iticiler
    s = S(.8); B = (.85, .75, .75); s.box('siyahmli', B); cerceve(s, 'metal', B, .035)
    with yz(s, B, '-y'):
        lev(s, 'gri', .78, .68, t=.012)
        for i in range(6):
            for j in range(5): lev(s, ('metal', 'gumus', 'koyu')[(i * 2 + j) % 3], .112, .118, (i - 2.5) * .124, (j - 2) * .132, .022); lev(s, 'altin', .02, .02, (i - 2.5) * .124 + .035, (j - 2) * .132, .027)
    with yz(s, B, '-z'): [lev(s, 'metal' if x else 'gri', .22, .3, x * .25, y * .33, .018) for x in (-1, 0, 1) for y in (-.5, .5)]; goz(s, .03, .05, .37, .32); lev(s, 'beyaz', .06, .06, -.37, .32, .02)
    with yz(s, B, '+y'): halka(s, .3, .05, seg=36); [s.thruster((x, y, 0), .03) for x in (-.09, .09) for y in (-.12, 0, .12)]
    with yz(s, B, '+z'): [hz(s, .37, .64, x, 0, cs=.05, cell='hucre_koyu', fr='karbon') for x in (-.2, .2)]; s.tracker((.38, .33, 0), .025, (20, 20, 0))
    for d in (1, -1): [s.box('metal', (.06, .04, .03), (d * .44, y, .34)) for y in (-.2, .2)]; pan(s, .7, .5, fr((d, 0, 0), (0, 0, 1), (d * .46, 0, .35)), cs=.05, cell='hucre_koyu')
    s.export('ion_sc')
@tip
def argotec_hawk():                                                 # IRIDE HEO: ~60 kg, kutu gövde, nadirde teleskop, iki kanat
    s = S(.6); B = (.5, .5, .66); s.box('altin', B); cerceve(s, 'gri', B, .018)
    with yz(s, B, '-y'): lev(s, 'beyaz', .4, .4, 0, -.06, .01); [s.tracker((x, .24, 0), .024, (0, x * 100, 0)) for x in (-.14, .14)]
    with yz(s, B, '+y'): lev(s, 'gumus', .4, .5, t=.01); lev(s, 'gri', .14, .1, 0, .1, .03)
    with yz(s, B, '-z'): lev(s, 'siyahmli', .46, .46, t=.012); tel(s, .15, .16, -.04, .03, z=.01); s.cyl('anten', .022, .07, (.17, .17, .04), r2=.035, seg=14); lev(s, 'beyaz', .08, .08, .16, -.17, .022)
    with yz(s, B, '+z'): halka(s, .15, .035); s.thruster((0, 0, 0), .035)
    s.wings(.6, .65, .25, .22, segs=2, yoke=.1, cs=.055, back='karbon'); s.export('argotec_hawk')
@tip
def unisat6():                                                      # UniSat-5 çizgisi: açılınca haç biçimi alan dört kare panel, içi boş üst göz
    s = S(.35); B = (.3, .3, .3); s.box('gumus', B, bev=.004); cerceve(s, 'kucuk1_sari', B, .01)
    with yz(s, B, '+z'): lev(s, 'metal', .27, .27, t=.004); halka(s, .035, .02); [kpk(s, 'gri', .012, .015, x, y, seg=8) for x in (-.09, .09) for y in (-.09, .09)]
    with yz(s, B, '-z'): lev(s, 'gri', .27, .27, t=.004); goz(s, .03, .04, .06, .06); [lev(s, 'koyu', .1, .1, x, -.06, .012) for x in (-.06, .06)]; s.rod('metal', (-.13, .13, 0), (-.18, .18, .25), .002, 5)
    for k in range(4):
        with cer(s, R(90 * k, 'Z')): s.box('gri', (.02, .2, .012), (.155, 0, .145)); s.box('kucuk1_sari', (.29, .29, .008), (.31, 0, .145), bev=0); [s.box('hucre_koyu', (.034, .27, .003), (.31 + (i - 3) * .039, 0, .15), bev=0, uv=1 / .05) for i in range(7)]
    s.export('unisat6')
@tip
def unisat7():                                                      # sekizgen prizma, yan yüzlerde hücre ve küpsat bölmeleri
    s = S(.4); r = .25; s.cyl('metal', r, .48, rot=(0, 0, 22.5), seg=8); [s.cyl('gri', r * 1.03, .014, (0, 0, z), (0, 0, 22.5), seg=8) for z in (-.24, .24)]
    for k in range(8):
        with cer(s, R(k * 45, 'Z') @ Tr(r * math.cos(math.pi / 8)) @ R(90, 'Y') @ R(90, 'Z')): hz(s, .165, .42, cs=.035, cell='hucre_koyu', fr='kucuk1_haki', k=.005)
    with cer(s, Tr(0, 0, .247)): [lev(s, 'koyu', .105, .105, x, y, .012) for x in (-.06, .06) for y in (-.06, .06)]; kpk(s, 'beyaz', .025, .02, .19, 0, seg=14)
    with cer(s, Tr(0, 0, -.247) @ R(180, 'X')): halka(s, .12, .03); goz(s, .03, .04, 0, 0); lev(s, 'beyaz', .06, .06, .16, 0, .012); [s.rod('metal', (.2 * math.cos(a), .2 * math.sin(a), 0), (.31 * math.cos(a), .31 * math.sin(a), .17), .0022, 5) for a in (.785, 2.356, 3.927, 5.498)]
    s.export('unisat7')
@tip
def uhetsat():                                                      # SITAEL S-50: uçta düşük güçlü Hall iticisi
    s = S(.55); B = (.4, .62, .42); s.box('siyahmli', B); cerceve(s, 'metal', B, .018)
    for f in ('+x', '-x'):
        with yz(s, B, f): [hz(s, .28, .36, x, 0, cs=.045, fr='gri', k=.005) for x in (-.15, .15)]
    with yz(s, B, '+z'): [hz(s, .34, .27, 0, y, cs=.045, fr='gri', k=.005) for y in (-.15, .15)]
    with yz(s, B, '+y'): lev(s, 'gri', .34, .36, t=.01); s.tube('metal', .055, .05, (0, 0, .03), seg=24, th=.2); s.cyl('beyaz', .043, .02, (0, 0, .03), seg=20); s.cyl('koyu', .022, .035, (0, 0, .035), seg=16); s.cyl('gri', .012, .06, (.075, .03, .04), (0, -20, 0), seg=8)
    with yz(s, B, '-y'): halka(s, .12, .035); s.tracker((.13, .13, 0), .02)
    with yz(s, B, '-z'): lev(s, 'gumus', .34, .55, t=.008); goz(s, .03, .05, .08, .15); [lev(s, 'beyaz', .07, .07, x, -.15, .014) for x in (-.08, .08)]
    s.export('uhetsat')
@tip
def hermes_it():                                                    # 15 kg sınıfı küçük kutu; iki kısa kanat değil, yan hücreler (GCAT "Box?")
    s = S(.3); B = (.3, .5, .2); s.box('koyu', B, bev=.004); cerceve(s, 'metal', B, .012)
    for f in ('+x', '-x'):
        with yz(s, B, f): [hz(s, .14, .16, x, 0, cs=.035, cell='hucre_koyu') for x in (-.155, 0, .155)]
    with yz(s, B, '+z'): [hz(s, .26, .14, 0, y, cs=.035, cell='hucre_koyu') for y in (-.155, 0, .155)]
    with yz(s, B, '-z'): lev(s, 'gumus', .26, .46, t=.005); goz(s, .045, .05, 0, .1); lev(s, 'beyaz', .06, .06, -.06, -.1, .01); lev(s, 'altin', .05, .05, .06, -.1, .01)
    s.export('hermes_it')

# ---- İsrail, Hindistan (resimsiz), İran, Japonya ----
@tip
def runner1():                                                      # metre altı çözünürlüklü gözlem: gövde boyunca teleskop, gövdeye bitişik hücreler
    s = S(.6); B = (.55, .55, .62); s.box('siyahmli', B, (0, 0, .1)); cerceve(s, 'metal', B, .02, (0, 0, .1))
    s.tube('koyu', .21, .24, (0, 0, -.32), seg=32); s.cyl('ayna', .185, .02, (0, 0, -.22)); s.cyl('koyu', .05, .04, (0, 0, -.4), seg=12); [s.rod('koyu', (0, 0, -.4), (.19 * math.cos(a), .19 * math.sin(a), -.4), .007, 4) for a in (0, 2.094, 4.189)]
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f, (0, 0, .1)): [hz(s, .24, .54, x, 0, cs=.05, fr='gri', k=.005) for x in (-.128, .128)]
    with yz(s, B, '-y', (0, 0, .1)): lev(s, 'beyaz', .42, .36, 0, -.08, .01); [s.tracker((x, .22, 0), .025, (0, x * 100, 0)) for x in (-.14, .14)]
    with yz(s, B, '+z', (0, 0, .1)): halka(s, .15, .04); s.thruster((.18, .18, 0), .025)
    s.dish(.07, (.2, -.2, -.25), (180, 0, 0)); s.export('runner1')
@tip
def azista_afr():                                                   # BST LEOS çizgisi: kutu gövde, tek yana açılan panel
    s = S(.6); B = (.5, .55, .6); s.box('siyahmli', B); cerceve(s, 'gri', B, .018)
    with yz(s, B, '-z'): lev(s, 'gri', .46, .5, t=.01); [tel(s, .085, .1, x, .08) for x in (-.11, .11)]; lev(s, 'beyaz', .09, .09, -.12, -.14, .02); s.cyl('anten', .025, .07, (.12, -.14, .04), r2=.04, seg=14)
    for f in ('-x', '+y'):
        with yz(s, B, f): hz(s, .44, .52, cs=.05, cell='hucre_koyu', fr='kucuk1_haki', k=.006)
    with yz(s, B, '-y'): lev(s, 'beyaz', .4, .36, 0, -.06, .01); [s.tracker((x, .22, 0), .024, (0, x * 100, 0)) for x in (-.14, .14)]
    with yz(s, B, '+z'): hz(s, .44, .3, 0, .1, cs=.05, cell='hucre_koyu'); s.tube('metal', .1, .04, (0, -.15, .02), seg=24)
    s.box('metal', (.05, .3, .03), (.27, 0, .29)); pan(s, .52, .48, Tr(.29, 0, .29), cs=.05, cell='hucre_koyu', back='kucuk1_haki'); s.export('azista_afr')
@tip
def vikram_oam():                                                   # Vikram-1 yörünge ayar modülü: 1 m çaplı halka, depolar, dört itici
    s = S(.7); s.tube('karbon', .5, .26, seg=44, th=.05); [s.tube('metal', .505, .025, (0, 0, z), seg=44) for z in (-.13, .13)]; s.cyl('metal', .47, .02, (0, 0, .08), seg=36); s.tube('metal', .2, .06, (0, 0, .13), seg=28)
    for k in range(4): a = k * math.pi / 2; s.sphere('gumus' if k % 2 else 'altin', .13, (.29 * math.cos(a), .29 * math.sin(a), -.05), 18); b = a + .785; s.thruster((.33 * math.cos(b), .33 * math.sin(b), -.06), .055, (180, 0, 0)); s.box('koyu', (.14, .1, .07), (.33 * math.cos(b), .33 * math.sin(b), .125), (0, 0, math.degrees(b)))
    s.cyl('gri', .07, .14, (0, 0, -.02)); [s.rod('gri', (.07 * math.cos(b), .07 * math.sin(b), -.02), (.33 * math.cos(b), .33 * math.sin(b), -.04), .012) for b in (.785, 2.356, 3.927, 5.498)]; s.export('vikram_oam')
@tip
def mehda():
    s = S(.45); B = (.46, .46, .46); s.box('altin', B); cerceve(s, 'metal', B, .02)
    for f in ('+x', '-x', '+y', '-y'):
        with yz(s, B, f): [hz(s, .185, .185, x, y, cs=.04, fr='yesil', k=.004) for x in (-.1, .1) for y in (-.1, .1)]
    with yz(s, B, '+z'): [hz(s, .185, .185, x, y, cs=.04, fr='yesil', k=.004) for x in (-.1, .1) for y in (-.1, .1)]
    with yz(s, B, '-z'): lev(s, 'metal', .4, .4, t=.006); halka(s, .13, .03); lev(s, 'beyaz', .07, .07, 0, 0, .014); [s.rod('metal', (x * .19, y * .19, 0), (x * .27, y * .27, .22), .003, 5) for x in (-1, 1) for y in (-1, 1)]
    s.export('mehda')
@tip
def pars1():                                                        # üç kameralı görüntüleme uydusu
    s = S(.5); B = (.5, .5, .5); s.box('altin', B); cerceve(s, 'gri', B, .018)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): hz(s, .42, .42, cs=.05, fr='beyaz', k=.01)
    with yz(s, B, '-y'): lev(s, 'beyaz', .4, .3, 0, -.05, .01); s.tracker((.12, .17, 0), .024, (0, 20, 0)); s.box('gri', (.1, .07, .04), (-.12, .17, .02))
    with yz(s, B, '+z'): hz(s, .42, .42, cs=.05); s.tube('metal', .12, .03, (0, 0, .02), seg=26)
    with yz(s, B, '-z'): lev(s, 'siyahmli', .45, .45, t=.01); tel(s, .08, .1, -.1, .08); goz(s, .05, .08, .1, .1); goz(s, .035, .06, .03, -.03); s.cyl('anten', .022, .07, (-.14, -.14, .04), r2=.035, seg=14); lev(s, 'beyaz', .08, .08, .12, -.13, .02)
    s.export('pars1')
@tip
def kowsar():
    s = S(.35); B = (.38, .22, .4); s.box('siyahmli', B); cerceve(s, 'metal', B, .014)
    for f in ('+y', '-y'):
        with yz(s, B, f): [hz(s, .16, .165, x, y, cs=.035) for x in (-.086, .086) for y in (-.09, .09)]
    for f in ('+x', '-x'):
        with yz(s, B, f): [hz(s, .17, .165, 0, y, cs=.035) for y in (-.09, .09)]
    with yz(s, B, '-z'): lev(s, 'gri', .35, .19, t=.006); goz(s, .06, .07, -.08, 0); lev(s, 'beyaz', .06, .06, .05, .03, .012); [s.rod('metal', (x, -.08, 0), (x * 1.3, -.12, .16), .002, 5) for x in (-.16, .16)]; kpk(s, 'beyaz', .015, .04, .14, .04, seg=12)
    with yz(s, B, '+z'): hz(s, .34, .18, cs=.035)
    s.export('kowsar')
@tip
def sinah1():                                                       # Polyot yapımı: kutu bölme + yarım silindir, yanlar hücre kaplı
    s = S(.9); s.box('gumus', (.8, .4, 1.4), (0, .2, 0)); n = 14; s.prism('beyaz', [(.4 * math.cos(math.pi + math.pi * i / n), .4 * math.sin(math.pi + math.pi * i / n)) for i in range(n + 1)], 1.4)
    for k in range(5): a = math.pi + (k + .5) * math.pi / 5; s.box('hucre', (.235, .014, 1.25), (.398 * math.cos(a), .398 * math.sin(a), 0), (0, 0, math.degrees(a) + 90), bev=0, uv=1 / .08)
    for f in ('+x', '-x', '+y'):
        with yz(s, (.8, .4, 1.4), f, (0, .2, 0)): [hz(s, .32 if f[1] == 'x' else .7, .6, 0, y, cs=.04) for y in (-.33, .33)]
    s.cyl('gri', .42, .03, (0, 0, .7), seg=28); s.cyl('gumus', .3, .12, (0, 0, .75), r2=.2); s.tube('koyu', .11, .16, (-.12, .12, -.76)); s.cyl('cam', .1, .02, (-.12, .12, -.72)); s.cyl('gri', .06, .12, (.16, .15, -.75)); s.cyl('anten', .05, .1, (.1, -.15, -.74), r2=.08, seg=14)
    [s.rod('metal', (x * .35, y, -.7), (x * .6, y * 1.4, -.88), .006, 5) for x in (-1, 1) for y in (-.18, .32)]; s.export('sinah1')
@tip
def paya():                                                         # Tolou-3: 150 kg, gövdeye bitişik panelli gözlem uydusu
    s = S(.8); B = (.7, .7, .82); s.box('altin', B); cerceve(s, 'gri', B, .024)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f): [hz(s, .3, .74, x, 0, cs=.055, fr='beyaz', k=.008) for x in (-.165, .165)]
    with yz(s, B, '-y'): lev(s, 'beyaz', .55, .5, 0, -.1, .012); [s.tracker((x, .28, 0), .03, (0, x * 100, 0)) for x in (-.18, .18)]
    with yz(s, B, '-z'): lev(s, 'siyahmli', .64, .64, t=.012); tel(s, .18, .18, -.05, .06); s.dish(.07, (.22, -.2, .06)); lev(s, 'yama', .1, .1, -.2, -.23, .022); lev(s, 'beyaz', .08, .08, .0, -.24, .02)
    with yz(s, B, '+z'): hz(s, .6, .6, cs=.055); halka(s, .2, .05); s.thruster((0, 0, 0), .04)
    s.export('paya')
@tip
def grus1():                                                        # 60 × 60 × 80 cm sınıfı; iki teleskop nadirde, yüzler hücre kaplı
    s = S(.6); B = (.58, .58, .68); s.box('metal', B, (0, 0, .04)); cerceve(s, 'kucuk1_haki', B, .014, (0, 0, .04))
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f, (0, 0, .04)): [hz(s, .165, .6, x, 0, cs=.04, cell='hucre_koyu', fr='kucuk1_haki', k=.006) for x in (-.185, 0, .185)]
    with yz(s, B, '-y', (0, 0, .04)): lev(s, 'beyaz', .5, .4, 0, -.1, .01); [s.tracker((x, .23, 0), .026, (0, x * 100, 0)) for x in (-.15, .15)]
    with yz(s, B, '-z', (0, 0, .04)): lev(s, 'gumus', .54, .54, t=.008); [tel(s, .115, .1, x, .06, z=.006) for x in (-.135, .135)]; kpk(s, 'beyaz', .035, .05, 0, -.18); [s.rod('metal', (x, -.25, 0), (x * 1.25, -.33, .1), .002, 5) for x in (-.25, .25)]; lev(s, 'altin', .06, .06, .17, -.18, .014)
    with yz(s, B, '+z', (0, 0, .04)): [hz(s, .165, .5, x, 0, cs=.04, cell='hucre_koyu') for x in (-.185, .185)]; halka(s, .09, .03)
    s.export('grus1')
@tip
def grus3():                                                        # 96 × 78 × 126 cm (Axelspace); nadirde tek büyük teleskop
    s = S(.9); B = (.92, .76, .95); C = (0, 0, .15); s.box('metal', B, C); cerceve(s, 'kucuk1_haki', B, .02, C)
    for f in ('+x', '-x', '+y'):
        with yz(s, B, f, C): n = 4 if f[1] == 'x' else 5; w = (B[1] if f[1] == 'x' else B[0]) * .96 / n; [hz(s, w * .93, .87, (i - (n - 1) / 2) * w, 0, cs=.045, cell='hucre_koyu', fr='kucuk1_haki', k=.004) for i in range(n)]
    with yz(s, B, '-y', C): lev(s, 'beyaz', .75, .5, 0, -.15, .012); [s.tracker((x, .3, 0), .035, (0, x * 80, 0)) for x in (-.25, .25)]; lev(s, 'gumus', .3, .15, 0, .3, .012)
    with yz(s, B, '-z', C): lev(s, 'gumus', .86, .7, t=.01); tel(s, .24, .27, -.12, 0, z=.008); s.cyl('beyaz', .05, .07, (.3, .2, .04), seg=18); s.cyl('anten', .035, .1, (.3, -.02, .05), r2=.055, seg=16); lev(s, 'altin', .1, .1, .3, -.22, .018)
    with yz(s, B, '+z', C): [hz(s, .3, .66, x, 0, cs=.045, cell='hucre_koyu') for x in (-.3, .3)]; halka(s, .15, .04); [s.thruster((0, y, 0), .025) for y in (-.27, .27)]
    s.export('grus3')
