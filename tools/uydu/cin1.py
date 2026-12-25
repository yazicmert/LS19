# lookstar19 uydu tasarımları, grup: cin1. tools/uydu_tipleri.py tarafından çalıştırılır (S, tip, math, Matrix … oradan gelir).
# Çin'in alçak ve orta yörünge uyduları. Resme bakılarak çizilenlerin kaynağı site/lib/uydu/cin1.js'te (img); öbürlerinde ölçü ve biçim GCAT'tan, ayrıntı temsili.
MATS['cin1_sari'] = ((0.85, 0.60, 0.10), 0.40, 0.33, 'foil'); MATS['cin1_kirmizi'] = ((0.55, 0.07, 0.04), 0.0, 0.5, None); MATS['cin1_mavi'] = ((0.78, 0.50, 0.13), 0.4, 0.36, 'foil')
rad_, rz, ry, rx, tr = math.radians, (lambda a: Matrix.Rotation(math.radians(a), 4, 'Z')), (lambda a: Matrix.Rotation(math.radians(a), 4, 'Y')), (lambda a: Matrix.Rotation(math.radians(a), 4, 'X')), (lambda *p: Matrix.Translation(p))

class U(S):
    """S + bu gruptaki uydularda yinelenen parçalar"""
    def kanat(s, w, l, x0, z=0, y=0, rot=0, **k): [s.array(w, l, (d * x0, y, z), d, rot=rot * d, **k) for d in (1, -1)]      # iki kanat aynı yöne bakar
    def at(s, M, f): T = s.M; s.M = T @ M; f(); s.M = T
    def plaka(s, sz, yuz, w, h, m='beyaz', du=0, dv=0, t=None, loc=(0, 0, 0)):                                              # gövde yüzüne ince levha (radyatör, kapak); w,h yüz oranı
        a = 'xyz'.index(yuz[1]); g = 1 if yuz[0] == '+' else -1; i, j = [q for q in range(3) if q != a]; t = t or .02 * s.u; d = [0] * 3; p = list(loc)
        d[a] = t; d[i] = sz[i] * w; d[j] = sz[j] * h; p[a] += g * (sz[a] / 2 + t * .4); p[i] += du * sz[i]; p[j] += dv * sz[j]; s.box(m, d, p, bev=0)
    def mercek(s, r, h, x=0, y=0, z=0, m='siyahmli', rot=(0, 0, 0), seg=22, dis=None, kapak=0):                             # kovan: (x,y,z)'den yerel -Z yönüne h; ağzı açık, dibinde cam
        def f():
            s.tube(m, r, h, (0, 0, -h / 2), seg=seg); s.cyl('cam', r * .93, h * .04, (0, 0, -h * .55), seg=seg)
            if dis: s.tube(dis, r * 1.05, h * .08, (0, 0, -h * .96), seg=seg); s.tube(dis, r * 1.05, h * .08, (0, 0, -h * .3), seg=seg)
            if kapak: s.box('metal', (r * .5, r * .16, r * .16), (0, r * 1.02, -h * .98)); s.at(tr(0, r * 1.02, -h) @ rx(-kapak), lambda: s.cyl('siyahmli', r, r * .05, (0, r * .98, 0), seg=seg))      # açık kapak, menteşeli
        s.at(tr(x, y, z) @ Euler([rad_(a) for a in rot]).to_matrix().to_4x4(), f)
    def xant(s, x, y, z, L, r, m='beyaz'):                                                                                   # yönlendirilebilir X bandı anteni: kol, mafsal, çanak (nadir)
        s.rod('gri', (x, y, z), (x, y, z - L), r * .16, 8); s.box('metal', (r * .5, r * .5, r * .5), (x, y, z - L)); s.dish(r, (x, y, z - L - r * .3), (180, 0, 0), m, fd=.42, seg=12)
    def cubuk(s, x, y, z, h, r, m='beyaz'): s.cyl(m, r, abs(h), (x, y, z + h / 2), seg=10); s.cyl('gri', r * 1.8, r * 1.2, (x, y, z), seg=10)     # TT&C / GPS çubuk anteni
    def izler(s, L, r):                                                                                                     # yıldızizler dizisi: (x, y, z, rx, ry)
        for x, y, z, a, b in L: s.tracker((x, y, z), r, (a, b, 0))
    def halka(s, r, h, z, m='metal'): s.tube(m, r, h, (0, 0, z), seg=32, th=.08)
    def itici4(s, a, b, z, r): [s.thruster((x, y, z), r) for x in (-a, a) for y in (-b, b)]
    def kafes(s, L, W, H, sag, n, k, m='gri', mm='ag', r=.02):                                                              # HJ-1C / HJ-2E parabol silindir kafes yansıtıcı: X boyunca L, ağız -Z
        f = lambda x, y: sag * (1 - (2 * x / L) ** 2) + .25 * sag * (1 - (2 * y / W) ** 2); X = [(i / n - .5) * L for i in range(n + 1)]; Y = [(j / k - .5) * W for j in range(k + 1)]
        t = bmesh.new(); v = [[t.verts.new((x, y, f(x, y))) for y in Y] for x in X]
        for i in range(n):
            for j in range(k): t.faces.new((v[i][j], v[i + 1][j], v[i + 1][j + 1], v[i][j + 1]))
        s.put(mm, bmesh_kalin(t, .012)); up = lambda x, y: (x * .97, y * .92, f(x, y) + H)
        for i, x in enumerate(X):
            for j, y in enumerate(Y):
                p = (x, y, f(x, y)); s.rod(m, p, up(x, y), r, 4)
                if i < n: s.rod(m, p, (X[i + 1], y, f(X[i + 1], y)), r, 4); s.rod(m, up(x, y), up(X[i + 1], y), r, 4); s.rod(m, p, up(X[i + 1], y), r * .8, 4)
                if j < k: s.rod(m, p, (x, Y[j + 1], f(x, Y[j + 1])), r, 4); s.rod(m, up(x, y), up(x, Y[j + 1]), r, 4)
def bmesh_kalin(t, h):                                                                                                      # tek yüzlü yamayı kalınlaştır (arka yüz de görünsün)
    g = bmesh.ops.solidify(t, geom=t.faces[:], thickness=h); return t

# ==== resme bakılarak çizilenler ====
@tip
def vrss1():                                                        # gövde 1,53 × 1,51 × 2,16 m; kanat başına üç 1110 × 850 mm panel; fırlatma halkası arka yüzde, kameralar nadir yüzüne gömülü
    s = U(1.4); b = (1.53, 1.7, 1.53); s.box('altin', b); s.at(tr(0, .85, 0) @ rx(-90), lambda: (s.lathe('bakir', [(.62, 0), (.62, .3), (.55, .34), (.55, .1), (0, .1)], seg=32), [s.sphere('gumus', .2, (x, x * .6, .16), 16) for x in (-.24, .24)]))
    s.box('bakir', (1.45, 1.1, .03), (0, -.1, -.77)); [s.at(tr(x, -.1, -.76), lambda: (s.halka(.2, .1, -.05, 'koyu'), s.cyl('cam', .18, .02, (0, 0, -.03), seg=22))) for x in (-.33, .33)]                         # iki yüksek çözünürlüklü kamera
    [s.box('koyu', (.34, .14, .05), (x, -.62, -.79)) for x in (-.3, .3)]; [s.cubuk(x, y, -.76, -.24, .022, 'metal') for x in (-.62, .62) for y in (-.7, .55)]; [s.cubuk(x, .3, .76, .3, .025, 'metal') for x in (-.3, .05)]
    s.plaka(b, '-y', .55, .5, 'siyahmli'); s.izler([(.25, -.4, .76, 35, 20), (-.05, -.4, .76, 35, -20)], .07); s.kanat(1.11, 2.6, .78, 0, rot=20, segs=3, yoke=.58, cs=.09); s.export('vrss1')
@tip
def sj9a():                                                         # gövde 1300 × 1310 × 1988 mm; kanat başına üç 1110 × 850 mm panel; bağlantı halkası arkada, iticiler önde
    s = U(1.3); b = (1.3, 1.7, 1.31); s.box('siyahmli', b); s.at(tr(0, .85, 0) @ rx(-90), lambda: s.lathe('cin1_sari', [(.5, 0), (.62, .05), (.62, .2), (.5, .29), (.5, .2), (0, .12)], seg=32)); s.plaka(b, '+z', .5, .5, dv=.1); s.plaka(b, '-y', .4, .35, du=-.2, dv=-.2)
    s.box('altin', (.8, .9, .04), (.05, 0, -.66)); s.mercek(.24, .42, .22, -.1, -.64, 'altin', dis='gri', kapak=25); s.box('gumus', (.35, .5, .22), (-.35, .1, -.74)); s.xant(-.45, -.65, -.65, .22, .11)
    for x in (0, .32): s.at(tr(x, -.85, .2) @ rx(90), lambda: s.lathe('koyu', [(.09, 0), (.09, .08), (.06, .12), (0, .1)], seg=16))      # Hall ve iyon iticileri
    s.izler([(-.4, -.55, .66, 25, -25), (.35, -.55, .66, 25, 25)], .055); s.cubuk(.5, .7, .65, .28, .018); s.cubuk(-.3, -.6, .65, .28, .018); s.kanat(1.11, 2.67, .66, .1, segs=3, yoke=.9, cs=.09); s.export('sj9a')
@tip
def sj9b():                                                         # 1081 × 1072 × 1030 mm; tek kanat, bir köşesi oyuk gövde
    s = U(1.0); s.box('gumus', (1.08, 1.07, .55), (0, 0, .24)); s.box('gumus', (.45, 1.07, .5), (-.315, 0, -.27)); s.lathe('altin', [(.42, .5), (.42, .58), (.3, .62), (.3, .56), (0, .54)], seg=28); s.sphere('cin1_sari', .13, (0, 0, .62), 14)
    s.plaka((1.08, 1.07, .55), '-y', .5, .6, loc=(0, 0, .24)); s.mercek(.13, .42, .2, .25, -.04, 'gri', dis='metal'); s.box('bakir', (.16, .42, .34), (.38, .25, -.22)); s.box('koyu', (.3, .3, .06), (.2, .25, -.05))
    s.box('altin', (.22, .2, .16), (.25, -.3, -.1)); s.izler([(.45, -.45, .1, 80, 40), (.5, .1, .1, 0, 90)], .06); s.mercek(.09, .3, .5, -.2, .35, 'gri', (0, -75, 0), 18); s.cubuk(-.45, .45, .5, .3, .015); s.cubuk(-.4, -.4, -.52, -.2, .015)
    s.array(1.05, 2.6, (-.54, 0, .3), -1, segs=3, yoke=.35, cs=.09); s.export('sj9b')
@tip
def gaofen1():                                                      # GF-1 / GF-6: iki yüksek çözünürlüklü kovan, geniş açılı kameralar
    s = U(1.4); b = (1.5, 1.45, 1.6); s.box('cin1_sari', b); s.halka(.55, .22, .9, 'beyaz'); s.plaka(b, '+y', .6, .7); s.plaka(b, '+x', .7, .28, dv=-.25); s.plaka(b, '-x', .7, .28, dv=-.25)
    for x in (-.33, .33): s.mercek(.29, .52, x, -.2, -.8, 'cin1_sari', dis='gri', seg=32)
    for x, a in ((-.5, 20), (-.17, 7), (.17, -7), (.5, -20)): s.mercek(.11, .32, x, .45, -.79, 'gumus', (0, a, 0), 18)                              # 4 WFI, açılı
    s.box('cin1_sari', (.7, .2, .25), (0, -.8, -.25)); s.box('koyu', (.58, .02, .14), (0, -.91, -.25)); s.cyl('koyu', .17, .06, (-.45, -.76, -.05), (90, 0, 0), seg=20)
    for x in (-.62, .62): s.xant(x, -.62, -.8, .42, .12); s.cubuk(x, .62, -.8, -.35, .02)
    s.izler([(-.45, -.5, .8, 25, -25), (.45, -.5, .8, 25, 25), (.5, .5, .8, -25, 25)], .065); s.cubuk(-.6, .6, .8, .4, .018); s.kanat(1.3, 2.7, .75, .15, rot=25, segs=3, yoke=.6, cs=.1); s.export('gaofen1')
@tip
def dampe():                                                        # Wukong: silikon izleyici ve BGO kalorimetre bloğu, altta silindir servis modülü
    s = U(1.2); s.box('cin1_sari', (1.45, 1.45, 1.0), (0, 0, .28)); s.box('siyahmli', (1.36, 1.36, .12), (0, 0, .84)); s.box('gumus', (1.5, 1.5, .1), (0, 0, -.26)); s.cyl('beyaz', .72, .5, (0, 0, -.55), seg=36); s.halka(.5, .14, -.86)
    s.plaka((1.45, 1.45, 1.0), '-x', .8, .8, loc=(0, 0, .28)); s.plaka((1.45, 1.45, 1.0), '+x', .8, .8, loc=(0, 0, .28)); s.box('cin1_sari', (1.45, .04, 1.1), (0, .98, .62), (-22, 0, 0)); [s.rod('gri', (x, .72, .3), (x, .82, .35), .02) for x in (-.5, .5)]
    s.izler([(-.45, -.73, .55, 60, -20), (.45, -.73, .55, 60, 20)], .06); s.xant(.4, -.4, -.8, .2, .1); s.cubuk(-.4, .4, -.8, -.25, .018); s.itici4(.6, .6, -.3, .001); s.kanat(1.15, 2.2, .75, 0, segs=2, yoke=.55, cs=.1); s.export('dampe')
@tip
def zhangheng():                                                    # CSES: tek kanat, altı uzun sonda kolu
    s = U(1.2); b = (1.4, 1.4, 1.45); s.box('gumus', b); [s.plaka(b, y, .8, .75) for y in ('-y', '+x')]; s.plaka(b, '+y', .45, .5, 'siyahmli'); s.cyl('cin1_sari', .55, .16, (0, 0, .78), seg=32); s.halka(.55, .12, .9)
    [s.cyl('gri', .075, .05, (-.5 + .2 * i, -.72, .45), (90, 0, 0), seg=14) for i in range(6)]; [s.cyl('beyaz', .06, .2, (x, .2, -.8), seg=12) for x in (-.4, .1, .4)]; s.box('koyu', (.4, .3, .22), (-.3, -.35, -.82)); s.box('altin', (.3, .35, .25), (.3, -.35, -.83))
    for p, q in (((-.65, -.65, -.65), (-1.9, -2.6, -2.2)), ((.65, -.65, -.65), (1.2, -3.0, -2.4)), ((.65, .65, -.65), (2.0, 2.4, -2.3)), ((-.65, .65, .65), (-1.6, 2.7, 2.1))): s.rod('metal', p, q, .018, 6); s.sphere('koyu', .06, q, 12)     # EFD küre sondaları
    s.rod('gri', (.68, 0, -.6), (2.9, -.3, -2.1), .028); s.box('altin', (.14, .14, .2), (2.9, -.3, -2.1)); s.rod('gri', (.6, -.2, .7), (1.7, -.9, 2.9), .028); s.cyl('beyaz', .05, .3, (1.7, -.9, 2.9), seg=12)        # manyetometre ve arama bobini
    [s.cubuk(x, -.55, .72, .35, .018) for x in (-.5, .1)]; s.izler([(.45, .4, .72, -30, 20), (.2, .5, .72, -30, 0)], .06); s.array(1.15, 2.6, (-.7, 0, .2), -1, segs=3, yoke=.5, cs=.1, rot=-25); s.export('zhangheng')
@tip
def cfosat():                                                       # SWIM çanağı kuyruk kolunda, dönen RFSCAT anteni altta
    s = U(1.3); b = (1.4, 1.2, 1.4); s.box('altin', b); s.plaka(b, '+x', .88, .88, 'beyaz'); s.plaka(b, '-x', .88, .88, 'beyaz'); s.plaka(b, '+y', .8, .8, 'gumus'); s.cyl('cin1_sari', .48, .1, (0, .66, 0), (90, 0, 0), seg=32); s.cyl('gri', .4, .12, (0, .67, 0), (90, 0, 0), seg=32)
    s.box('altin', (.55, .95, .4), (0, -.75, .62), (-22, 0, 0)); s.box('altin', (.42, .75, .28), (0, -1.45, .92)); s.cyl('gri', .47, .06, (0, -1.6, .72), seg=32); s.cyl('beyaz', .45, .02, (0, -1.6, .68), seg=32); s.box('altin', (.3, .32, .55), (0, -.78, -.2), (-28, 0, 0)); s.cyl('koyu', .12, .14, (0, -.95, .05), (-28, 0, 0), seg=16); s.rod('gri', (0, -.95, .1), (0, -1.45, .68), .025)
    s.cyl('metal', .12, .22, (0, .2, -.8), seg=16); s.box('gumus', (.35, .3, .12), (0, .2, -.95)); s.box('cin1_kirmizi', (1.2, .3, .1), (0, .33, -1.05), (35, 0, 0)); s.box('beyaz', (1.2, .3, .05), (0, .07, -1.05), (-35, 0, 0)); s.xant(.55, -.45, -.7, .2, .1)
    s.izler([(-.4, .3, .7, -20, -20), (.1, .35, .7, -20, 10), (.4, .3, .7, -20, 30)], .065); s.box('siyahmli', (1.0, .6, .03), (0, .1, .71)); s.kanat(1.05, 3.4, .7, 0, segs=4, yoke=.35, cs=.09); s.export('cfosat')
@tip
def hj1():                                                          # HJ-1A / 1B
    s = U(1.1); b = (1.1, 1.43, 1.03); s.box('altin', b); s.plaka(b, '-y', .92, .55, 'beyaz', dv=.2); s.plaka(b, '+y', .8, .8, 'siyahmli'); s.plaka(b, '-y', .2, .16, 'beyaz', dv=-.22, du=-.1); s.halka(.38, .1, .56); s.box('koyu', (.75, .9, .03), (0, -.1, -.53))
    for x, a in ((-.24, 14), (.24, -14)): s.mercek(.16, .3, x, -.35, -.5, 'gumus', (0, a, 0), 20, 'koyu')
    s.box('siyahmli', (.4, .34, .24), (0, .3, -.6)); s.box('cam', (.28, .2, .02), (0, .3, -.725)); s.rod('altin', (-.45, .58, -.5), (-.5, .72, -.78), .03); s.dish(.17, (-.5, .72, -.84), (180, 0, 0), seg=20); [s.cubuk(x, -.55, .5, .26, .016) for x in (-.4, .4)]
    s.izler([(-.3, .3, .51, -25, -20), (.3, .3, .51, -25, 20)], .055); s.kanat(1.0, 2.5, .55, .15, segs=3, yoke=.42, cs=.08); s.export('hj1')
@tip
def hj2a():                                                         # HJ-2A / 2B
    s = U(1.4); b = (1.5, 1.4, 1.25); s.box('cin1_sari', b, (0, 0, .1)); s.box('cin1_sari', (.9, .8, .42), (0, .1, .92)); s.box('koyu', (.6, .02, .2), (0, -.31, .92)); s.cyl('koyu', .1, .12, (-.2, .1, 1.18), seg=16); s.box('beyaz', (.42, .05, .35), (.4, -.72, .3)); s.box('gumus', (.6, .12, .14), (-.25, -.74, .42)); s.box('siyahmli', (1.3, .04, .4), (0, -.71, -.28))
    s.plaka(b, '+y', .7, .7, loc=(0, 0, .1)); s.box('koyu', (1.2, 1.1, .1), (0, 0, -.56)); [s.mercek(.13, .3, x, -.4, -.58, 'cin1_sari', (0, a, 0), 18, 'koyu') for x, a in ((-.5, 21), (-.18, 7), (.18, -7), (.5, -21))]; s.box('gumus', (.5, .4, .3), (-.3, .3, -.7)); s.box('cin1_sari', (.4, .4, .35), (.3, .3, -.72)); s.box('cam', (.3, .3, .02), (.3, .3, -.9))
    for x in (-.72, .72): s.rod('cin1_sari', (x, -.55, -.5), (x, -.6, -.85), .035); s.dish(.13, (x, -.6, -.92), (180, 0, 0), seg=18)
    s.izler([(-.6, .4, .72, -30, -20), (.6, .4, .72, -30, 20)], .06); s.kanat(1.1, 2.55, .75, .15, segs=3, yoke=.6, cs=.09); s.export('hj2a')
@tip
def hj2e():                                                         # HJ-2E / 2F (S-SAR): yatık gövde (önde silindir, arkada kutu), açılır kafes yansıtıcı kola bağlı; besleme arkada
    s = U(1.6); b = (1.3, 1.5, 1.25); s.box('cin1_sari', b, (0, .75, 0)); s.cyl('cin1_sari', .68, .75, (0, -.35, 0), (90, 0, 0), seg=36); s.at(tr(0, -.74, 0) @ rx(90), lambda: (s.cyl('altin', .66, .05, (0, 0, 0), seg=36), s.halka(.5, .1, .05))); s.plaka(b, '+x', .5, .5, loc=(0, .75, 0)); s.plaka(b, '-x', .5, .5, loc=(0, .75, 0))
    [s.xant(x, .25, -.6, .55, .13) for x in (-.45, .45)]; s.izler([(-.4, .3, .62, 30, -25), (.05, .25, .62, 35, 0), (.4, .3, .62, 30, 25)], .085)
    [s.rod('cin1_sari', (x, 1.45, 0), (x * .5, 2.0, -.15), .04) for x in (-.4, .4)]; s.box('cin1_sari', (.8, .42, .2), (0, 2.1, -.15), (25, 0, 0)); s.box('beyaz', (.74, .36, .05), (0, 2.05, -.04), (25, 0, 0))
    [s.rod('cin1_sari', (x, 1.45, .55), (0, 2.6, 1.5), .035) for x in (-.55, .55)]; s.rod('cin1_sari', (0, 1.45, -.5), (0, 2.6, 1.5), .035); s.sphere('altin', .08, (0, 2.6, 1.5), 10); s.rod('cin1_sari', (0, 2.6, 1.5), (0, 3.2, 3.2), .05); s.rod('cin1_sari', (.3, .9, .6), (.55, .6, 2.4), .03)
    s.at(tr(0, 3.35, 2.95) @ rx(18), lambda: s.kafes(6.2, 2.8, .45, .75, 10, 3, r=.018)); s.kanat(1.15, 3.9, .66, 0, .1, rot=50, segs=4, yoke=.45, cs=.1); s.export('hj2e')
@tip
def hy1():                                                          # HY-1B: gövde 1,4 × 1,1 × 0,95 m; açık durumda 7,5 m
    s = U(1.1); b = (1.1, 1.4, .95); s.box('beyaz', b); s.plaka(b, '+y', .9, .9, 'gumus'); s.plaka(b, '-y', .8, .8, 'gumus'); s.halka(.4, .1, .52); s.box('koyu', (.42, .5, .2), (.2, -.35, -.55)); s.at(tr(.2, -.35, -.68) @ rx(0), lambda: s.box('ayna', (.3, .3, .03), (0, 0, 0), (40, 0, 0)))
    [s.mercek(.075, .16, -.28 + dx, -.1 + dy, -.47, 'koyu', seg=16) for dx in (-.1, .1) for dy in (-.1, .1)]; s.box('gumus', (.42, .42, .06), (-.28, -.1, -.49)); s.box('altin', (.25, .1, .1), (-.3, -.55, -.52)); s.box('cin1_mavi', (.18, .18, .06), (.3, .45, -.5)); s.cubuk(-.35, .5, -.47, -.25, .018); s.cubuk(.42, .6, .47, .22, .015)
    s.izler([(-.3, .4, .48, -25, -20), (.3, -.4, .48, 25, 20)], .055); s.kanat(1.1, 2.55, .55, 0, rot=20, segs=3, yoke=.6, cs=.09); s.export('hy1')
@tip
def hy2():                                                          # HY-2: altimetre çanağı nadirde, dönen radyometre ve skaterometre çanakları
    s = U(1.7); s.box('cin1_sari', (3.2, 1.5, 1.4)); s.box('cin1_sari', (1.0, 1.35, .7), (.1, 0, 1.0)); s.box('gumus', (.95, 1.55, .6), (-1.1, 0, -.35)); [s.box('beyaz', (.55, .03, .4), (x, -.77, z)) for x, z in ((-.05, .1), (.2, .95), (-1.15, .3))]; s.plaka((3.2, 1.5, 1.4), '+y', .6, .6, 'beyaz')
    s.dish(.68, (.2, 0, -.98), (180, 0, 0), fd=.4); s.cyl('gri', .2, .3, (.2, 0, -.8), seg=16)
    s.cyl('cin1_sari', .3, .6, (-1.1, 0, .95), seg=20); s.box('cin1_sari', (.7, .5, .35), (-1.1, 0, 1.4)); [s.rod('cin1_sari', (-1.1 + d, .25, 1.4), (-1.1 + d * .8, .35, 2.45), .06) for d in (-.35, .35)]; s.dish(.52, (-1.1, .25, 2.55), (150, 0, 0), 'metal', feed=False); s.cyl('koyu', .08, .2, (-1.1, -.3, 1.65), (30, 0, 0), seg=12)
    s.cyl('cin1_sari', .12, .35, (-1.25, 0, -.85), seg=12); s.dish(.5, (-1.25, 0, -1.1), (160, 0, 0), 'metal', fd=.4); s.xant(1.2, -.5, -.7, .35, .13); s.izler([(.7, .3, .7, -25, 20), (.95, -.3, .7, 25, 30)], .08); [s.cubuk(.35 + i * .2, .4, 1.35, .22, .02) for i in range(3)]; [s.thruster((1.4, y, .7), .07) for y in (-.5, .5)]
    s.array(2.0, 4.2, (1.6, 0, .1), 1, segs=3, yoke=1.0, cs=.15, rot=25); s.export('hy2')
@tip
def fengyun3():                                                     # gövde 4,4 × 2 × 2 m, açık durumda 10 × 3,8 m; tek kanat; ön üstte MWRI
    s = U(2); s.box('gumus', (2, 2.5, 2), (0, .95, 0)); s.box('altin', (1.9, 1.9, 1.5), (0, -1.25, -.2)); s.halka(.75, .2, 0); s.at(tr(0, 2.2, 0) @ rx(90), lambda: s.halka(.8, .25, 0)); s.plaka((2, 2.5, 2), '-x', .8, .7, loc=(0, .95, 0)); [s.box('metal', (.05, 2.4, .05), (1.02, .95, z), (a, 0, 0), bev=0) for z, a in ((0, 35), (0, -35))]
    s.cyl('altin', .42, 1.1, (0, -1.4, 1.05), seg=24); s.cyl('gumus', .3, .35, (0, -1.4, 1.75), seg=20); [s.rod('metal', (x, -1.2, 1.75), (x * 1.6, -.95, 2.65), .04) for x in (-.2, .2)]; s.dish(.5, (0, -1.0, 2.75), (155, 0, 0), 'metal', feed=False); s.dish(.36, (-.1, -2.0, 1.75), (60, 0, 0), 'metal', feed=False); s.rod('metal', (0, -1.6, 1.6), (-.05, -1.9, 1.7), .05)
    for x, y, a, b, h, m in ((-.55, -1.8, .6, .5, .4, 'koyu'), (.4, -1.8, .7, .5, .35, 'altin'), (-.5, -1.0, .7, .7, .3, 'gri'), (.45, -.95, .6, .7, .45, 'koyu'), (-.5, .1, .7, .8, .35, 'altin'), (.5, .1, .6, .7, .28, 'gumus'), (-.4, 1.2, .8, .7, .4, 'koyu'), (.5, 1.2, .5, .8, .3, 'altin')): z = -1 if y > -.3 else -.95; s.box(m, (a, b, h), (x, y, z - h / 2)); s.box('cam', (a * .55, b * .4, .02), (x, y, z - h - .01), bev=0)
    [s.cyl('beyaz', .16, .3, (x, -2.28, -.3), (90, 0, 0), seg=18) for x in (-.5, .1)]; [s.cubuk(x, y, -1, -.45, .03) for x, y in ((-.85, 1.9), (0, 1.9), (.85, 1.9), (.85, .7))]; s.izler([(-.6, .8, 1, 20, -30), (-.6, 1.4, 1, -20, -30), (.5, 1.5, 1, -30, 20)], .09)
    s.array(2.6, 7.3, (1.0, .9, .3), 1, segs=4, yoke=.65, cs=.2, rot=30); s.export('fengyun3')
@tip
def gaofen2():                                                      # iki 1 m sınıfı kamera; açıklık 11 m
    s = U(1.9); b = (1.9, 1.9, 2.5); s.box('cin1_sari', b); s.plaka(b, '-y', .9, .33, 'siyahmli', dv=.32); s.plaka(b, '+y', .85, .3, 'beyaz', dv=.3); s.plaka(b, '+x', .4, .2, 'siyahmli', dv=.15); s.halka(.65, .2, 1.33); [s.box('koyu', (.18, .05, .25), (x, -.96, .1), bev=0) for x in (-.6, .6)]
    for x in (-.45, .45): s.mercek(.4, .55, x, -.1, -1.25, 'cin1_sari', dis='bakir', seg=36)
    s.box('altin', (.28, .22, .2), (-.3, -1.05, .1), (0, 0, 20)); s.mercek(.1, .35, -.3, -1.1, .1, 'altin', (-65, 0, 0), 16); s.box('altin', (.2, .22, .2), (.25, -1.05, -.1))
    for x in (-.65, .65): s.rod('cin1_sari', (x, -.8, -1.2), (x, -.8, -1.7), .06, 8); s.box('altin', (.16, .16, .2), (x, -.8, -1.75)); s.rod('gri', (x, -.8, -1.8), (x, -.8, -2.05), .05, 8); s.dish(.22, (x, -.8, -2.12), (180, 0, 0), 'metal', seg=22)
    s.izler([(-.6, .5, 1.25, -25, -25), (.6, .5, 1.25, -25, 25), (.7, -.6, 1.25, 25, 25)], .09); s.itici4(.8, .8, 1.25, .07); s.cubuk(-.75, .75, -1.25, -.4, .025); s.kanat(2.2, 3.6, .95, .4, rot=20, segs=2, yoke=.95, cs=.14); s.export('gaofen2')
@tip
def gaofen3():                                                      # 15 m × 1,23 m C bandı düz anten uçuş yönünde; kanatlar da aynı yönde
    s = U(2); P = [(-.8, -.95), (.8, -.95), (1.05, -.5), (1.05, .5), (.8, .95), (-.8, .95), (-1.05, .5), (-1.05, -.5)]; R = ry(28); T = s.M; s.M = R; s.prism('cin1_mavi', P, 3.0, (0, 0, .75)); s.cyl('beyaz', .55, .04, (0, 0, 2.27), seg=32); s.halka(.6, .1, 2.3)
    [s.box('gumus', (.03, .8, .9), (g * 1.06, 0, z)) for g in (-1, 1) for z in (.2, 1.4)]; [s.box('metal', (.1, .1, .1), (x, y, z)) for x in (-.8, .8) for y in (-.96, .96) for z in (-.4, .8, 1.9)]; s.izler([(-.6, .3, 2.25, 0, -30), (-.6, -.3, 2.25, 20, -30), (.7, 0, 2.25, 0, 30)], .1)
    s.box('cin1_sari', (1.35, 15, .1), (0, 0, -.92)); [s.box('beyaz', (1.26, 3.55, .03), (0, (i - 1.5) * 3.74, -.985), bev=0) for i in range(4)]; [s.box('bakir', (1.2, 6.2, .03), (0, g * 4.3, -.86), bev=0) for g in (-1, 1)]; [s.box('gri', (1.4, .06, .13), (0, y, -.92), bev=0) for y in (-3.74, 0, 3.74)]
    for g in (-1, 1):
        for x in (-.55, .55): s.rod('metal', (x, g * .95, .5), (x, g * 4.6, -.84), .035); s.rod('metal', (x, g * 1.2, -.84), (x, g * 2.6, -.12), .03); s.rod('metal', (x, g * 4.6, -.84), (x, g * 7.2, -.84), .03)
        s.rod('metal', (-.55, g * 4.6, -.8), (.55, g * 4.6, -.8), .035); s.rod('metal', (-.55, g * 2.6, -.12), (.55, g * 2.6, -.12), .03)
    s.xant(0, 0, -.9, .5, .16); s.M = T @ rz(90); [s.array(1.9, 5.3, (d * .98, .35, 1.5), d, segs=4, yoke=.65, cs=.15, rot=-58 * d) for d in (1, -1)]; s.M = T; s.export('gaofen3')
@tip
def gaojing():                                                      # SuperView-1: siyah kovan altta, üstte bağlantı halkası ve kubbe
    s = U(1.2); b = (1.4, 1.4, 1.0); s.box('cin1_sari', b); s.box('gumus', (1.38, 1.38, .05), (0, 0, .52)); s.halka(.5, .14, .6); s.sphere('beyaz', .3, (0, 0, .55), 20); s.box('beyaz', (.55, .02, .42), (0, -.71, -.1), bev=0); s.box('beyaz', (.2, .02, .3), (0, -.71, .25), bev=0); s.plaka(b, '+x', .45, .35); s.plaka(b, '-x', .45, .35); s.plaka(b, '+y', .5, .6)
    [s.box('koyu', (.26, .16, .26), (x, -.74, -.22)) for x in (-.5, .5)]; [s.cyl('cam', .09, .02, (x, -.83, -.22), (90, 0, 0), seg=14) for x in (-.5, .5)]; s.cyl('siyahmli', .43, .25, (0, 0, -.6), seg=32); s.mercek(.38, .8, 0, 0, -.7, 'siyahmli', dis='koyu', seg=32); s.xant(-.52, -.5, -.5, .16, .09); s.xant(.52, .5, -.5, .16, .09)
    s.izler([(.5, .5, .52, -25, 20), (.5, -.5, .52, 25, 20), (-.5, .5, .52, -25, -20)], .06); s.kanat(1.1, 2.1, .72, .45, segs=2, yoke=.12, cs=.09); [s.rod('koyu', (d * .71, .3, -.2), (d * 1.75, .3, .43), .012) for d in (-1, 1)]; s.export('gaojing')
@tip
def smile():                                                        # yakıt küreleri ve altta itki modülü, üstte yük modülü (SXI başlığı), manyetometre kolu; kanat başına üç panel
    s = U(2); s.lathe('siyahmli', [(.6, -1.75), (1.45, -1.55), (1.7, -1.2), (1.7, -1.05), (0, -1.05)], seg=12); s.cyl('gumus', .75, 1.6, (0, 0, -.6), seg=24); [s.sphere('cin1_sari', .6, (1.0 * math.cos(a), 1.0 * math.sin(a), -.6), 22) for a in (.785, 2.356, 3.927, 5.498)]
    s.thruster((0, 0, -1.7), .25, (180, 0, 0)); [s.thruster((1.5 * math.cos(a), 1.5 * math.sin(a), -1.45), .06, (180, 0, 0)) for a in (0, 1.571, 3.1416, 4.712)]; s.cyl('gumus', 1.15, .08, (0, 0, .15), seg=8)
    b = (1.35, 1.35, 1.1); s.box('gumus', b, (0, 0, .75)); s.plaka(b, '-y', .85, .8, 'siyahmli', loc=(0, 0, .75)); s.plaka(b, '+y', .8, .8, loc=(0, 0, .75))
    s.lathe('cin1_sari', [(.2, 1.3), (.5, 2.05), (.47, 2.05), (.17, 1.35)], (-.25, -.25, 0), (0, 0, 45), 4); s.cyl('cam', .16, .05, (-.25, -.25, 1.4), seg=12); s.box('altin', (.3, .3, .35), (.4, -.3, 1.45)); s.cyl('cin1_kirmizi', .11, .3, (.4, .25, 1.45), seg=14); s.box('gumus', (.25, .25, .3), (-.35, .4, 1.45)); s.cubuk(.1, .5, 1.3, .35, .03)
    s.rod('bakir', (0, .6, 1.2), (0, 3.4, 2.0), .03); [s.box('koyu', (.12, .12, .12), (0, y, z)) for y, z in ((2.6, 1.77), (3.4, 2.0))]; s.izler([(.55, -.6, 1.3, 30, 30), (.2, -.6, 1.3, 30, 0)], .07); s.kanat(1.4, 3.6, .68, .8, segs=3, yoke=.6, cs=.13); s.export('smile')

# ==== CAST gövdeleri: ölçü ve biçim GCAT'tan, ayrıntı aynı ailenin resimli üyelerinden (temsili) ====
class V(U):
    def uclu(s, w, l, r, z, rot=0, a0=90, **k):                                                                            # 120° aralıkla üç kanat
        T = s.M
        for i in range(3): s.M = T @ rz(a0 + 120 * i); s.array(w, l, (r, 0, z), rot=rot, **k)
        s.M = T
    def sar(s, L, W, z, n=4, m='beyaz', kol=0, zk=0, x=0, arka='gri', t=.08):                                                # uçuş yönünde (Y) düz radar anteni; kol: gövdeden destek çubukları
        s.box(arka, (W, L, t), (x, 0, z)); q = L / n; [s.box(m, (W * .95, q * .965, t * .3), (x, (i + .5) * q - L / 2, z - t * .6), bev=0) for i in range(n)]
        [s.box('metal', (W * 1.02, .04 * s.u, t * 1.4), (x, i * q - L / 2, z), bev=0) for i in range(1, n)]
        if kol: [s.rod('metal', (x + d * W * .4, g * kol, zk), (x + d * W * .4, g * L * .36, z), .022 * s.u) for d in (-1, 1) for g in (-1, 1)]
@tip
def vrss2():                                                        # VRSS-2 / PRSS-1: tek büyük kovan ve kızılötesi kamera
    s = V(1.4); b = (1.55, 1.6, 1.9); s.box('cin1_sari', b); s.halka(.55, .18, 1.02); s.plaka(b, '-y', .6, .35, dv=.25); s.plaka(b, '+y', .75, .7); s.plaka(b, '+x', .3, .3, 'siyahmli', dv=-.25); s.plaka(b, '-x', .3, .3, 'siyahmli', dv=-.25)
    s.mercek(.42, .75, -.22, -.15, -.95, 'siyahmli', dis='gri', seg=30); s.box('altin', (.5, .55, .4), (.45, .4, -1.12)); s.box('cam', (.3, .3, .02), (.45, .4, -1.325), bev=0); s.xant(.6, -.62, -.95, .35, .13); s.xant(-.6, .62, -.95, .35, .13)
    s.izler([(-.5, .4, .95, -25, -20), (-.5, 0, .95, 0, -30), (.5, .4, .95, -25, 20)], .07); s.cubuk(.6, -.6, .95, .3, .02); s.kanat(1.15, 2.55, .78, .2, rot=15, segs=3, yoke=.6, cs=.09); s.export('vrss2')
@tip
def yaogan2():                                                      # Yaogan 2, 4, 7, 11, 24, 30: optik keşif
    s = V(1.3); b = (1.45, 1.5, 1.7); s.box('altin', b, (0, 0, .1)); s.halka(.5, .16, 1.03); s.plaka(b, '-y', .7, .3, dv=-.2, loc=(0, 0, .1)); s.plaka(b, '+y', .7, .6, loc=(0, 0, .1)); s.mercek(.45, .7, 0, .1, -.75, 'altin', dis='bakir', seg=30); s.box('altin', (.3, .25, .25), (-.5, -.55, -.85)); s.xant(.55, -.55, -.75, .25, .12)
    s.izler([(-.45, .45, .95, -25, -20), (.45, .45, .95, -25, 20)], .065); s.itici4(.6, .62, .95, .045); s.kanat(1.3, 1.0, .73, .3, segs=1, yoke=.27, cs=.09); s.export('yaogan2')
@tip
def sj11():                                                         # Shi Jian 11: küçük gövde, bakan kızılötesi algılayıcı
    s = V(.95); b = (.95, 1.0, 1.0); s.box('siyahmli', b); s.halka(.36, .1, .55); s.plaka(b, '-y', .7, .5); s.plaka(b, '+y', .8, .8, 'gumus'); s.box('altin', (.6, .6, .15), (0, 0, -.57)); s.mercek(.2, .35, 0, 0, -.62, 'altin', dis='koyu', kapak=25); s.xant(.36, -.38, -.5, .16, .08); s.cubuk(-.36, .38, -.5, -.25, .014); s.cubuk(-.36, .38, .5, .2, .014)
    s.izler([(.3, .3, .5, -30, 20), (-.3, -.3, .5, 30, -20)], .05); s.kanat(.85, .8, .48, .1, segs=1, yoke=.22, cs=.07); s.export('sj11')
@tip
def tianhui2():                                                     # Tianhui-2: çift halinde uçan X bandı radar haritacısı
    s = V(1.0); s.prism('altin', [(-.5, .5), (.5, .5), (.5, -.1), (.2, -.5), (-.2, -.5), (-.5, -.1)], 1.7, (0, 0, .1), (90, 0, 0)); s.sar(2.7, .62, -.55, 6, 'beyaz', .8, -.1); s.plaka((1, 1.7, 1), '+z', .8, .5, loc=(0, 0, .1)); s.xant(.32, -.6, -.45, .4, .08); s.at(tr(0, .85, .15) @ rx(-90), lambda: s.halka(.3, .12, .05))
    s.izler([(-.3, -.6, .6, 25, -20), (.3, -.6, .6, 25, 20)], .05); [s.cyl('beyaz', .07, .04, (x, .65, .62), seg=14) for x in (-.25, .25)]; s.kanat(.95, .8, .5, .3, segs=1, yoke=.2, cs=.07); s.export('tianhui2')
@tip
def tianhui1():                                                     # Tianhui-1 04 / Tianhui-4 / Tianhui-7: öne, aşağı ve arkaya bakan üç hat kamerası
    s = V(1.1); b = (1.0, 1.3, 1.0); s.box('cin1_sari', b); s.halka(.38, .12, .56); s.plaka(b, '+x', .3, .5, 'siyahmli', du=.2); s.plaka(b, '-x', .3, .5, 'siyahmli', du=.2); s.plaka(b, '+y', .8, .5); s.plaka(b, '-y', .8, .4)
    for y, a in ((-.42, -25), (0, 0), (.42, 25)): s.mercek(.17, .42, -.22, y, -.46, 'altin', (a, 0, 0), dis='koyu')
    s.mercek(.21, .4, .26, .1, -.5, 'siyahmli', dis='gri'); s.xant(.38, -.5, -.5, .2, .09); s.izler([(-.3, .4, .5, -25, -20), (.3, .4, .5, -25, 20), (0, -.4, .5, 30, 0)], .05); s.kanat(.95, .78, .5, .2, segs=1, yoke=.22, cs=.07); s.export('tianhui1')
@tip
def tianhui5():                                                     # Tianhui-5: dörtlü radar takımı; 14 m açıklık
    s = V(2); s.prism('altin', [(-1, .9), (1, .9), (1, -.2), (.5, -1), (-.5, -1), (-1, -.2)], 2.3, (0, 0, .2), (90, 0, 0)); s.sar(5.2, 1.3, -.98, 5, 'beyaz', 1.1, 0); s.plaka((2, 2.3, 1.8), '+z', .8, .6, loc=(0, 0, .2)); s.at(tr(0, 1.15, .3) @ rx(-90), lambda: s.halka(.6, .2, .08)); s.box('siyahmli', (1.2, .06, .8), (0, -1.17, .3))
    s.xant(.6, -.95, -.6, .75, .15); s.izler([(-.6, -.7, 1.1, 25, -20), (.6, -.7, 1.1, 25, 20)], .09); [s.cubuk(x, .8, 1.1, .35, .03) for x in (-.6, .6)]; s.kanat(1.9, 5.1, 1.0, .5, segs=4, yoke=.88, cs=.15); s.export('tianhui5')
@tip
def tianhui6():                                                     # Tianhui-6: 6 m açıklık
    s = V(1.8); b = (1.8, 1.9, 1.9); s.box('cin1_sari', b); s.halka(.65, .18, 1.02); s.plaka(b, '-y', .75, .4, dv=.2); s.plaka(b, '+y', .75, .75); s.box('siyahmli', (1.5, 1.5, .16), (0, 0, -1.0))
    for y, a in ((-.5, -14), (.5, 14)): s.mercek(.32, .6, -.3, y, -.95, 'siyahmli', (a, 0, 0), dis='gri')
    s.box('gumus', (.5, .8, .4), (.5, 0, -1.2)); [s.cyl('cam', .13, .02, (.5, y, -1.41), seg=16) for y in (-.2, .2)]; s.xant(.7, -.8, -.95, .4, .15); s.xant(-.75, .8, -.95, .4, .15); s.izler([(-.5, .5, .95, -25, -20), (.5, .5, .95, -25, 20)], .08); s.kanat(1.6, 1.55, .9, .3, segs=2, yoke=.5, cs=.12); s.export('tianhui6')
@tip
def horus():                                                        # Horus-1 / 2: 330 kg, tek kovan
    s = V(1.0); b = (1.05, 1.05, .9); s.box('gumus', b, (0, 0, .15)); s.halka(.4, .12, .66); s.plaka(b, '-y', .5, .5, 'siyahmli', loc=(0, 0, .15)); s.plaka(b, '+y', .7, .7, loc=(0, 0, .15)); s.mercek(.32, .7, 0, 0, -.3, 'siyahmli', dis='gri'); s.xant(.4, -.4, -.3, .18, .08); s.cubuk(-.4, .4, -.3, -.22, .014)
    s.izler([(.35, .35, .6, -30, 25), (-.35, .35, .6, -30, -25)], .055); s.kanat(.95, 1.2, .53, .35, segs=2, yoke=.27, cs=.08); s.export('horus')
@tip
def misrsat2():                                                     # MisrSat-2: 350 kg, 2 m sınıfı kamera
    s = V(1.0); b = (1.0, 1.1, 1.1); s.box('altin', b); s.halka(.38, .12, .61); s.plaka(b, '-y', .65, .3, dv=.25); s.plaka(b, '+y', .7, .7); s.box('siyahmli', (.8, .85, .1), (0, 0, -.58)); s.mercek(.24, .45, .12, -.05, -.6, 'altin', dis='koyu'); s.mercek(.1, .25, -.3, .25, -.6, 'gumus', seg=18); s.xant(-.36, -.42, -.55, .2, .08)
    s.izler([(.3, .35, .55, -30, 25), (-.1, .35, .55, -30, 0)], .055); s.cubuk(.4, -.45, .55, .25, .014); s.kanat(1.0, 1.25, .5, .2, segs=2, yoke=.25, cs=.08); s.export('misrsat2')
@tip
def alsat3():                                                       # ALSAT-3A / 3B ve aynı ölçülü SEO
    s = V(1.1); b = (1.1, 1.15, 1.25); s.box('cin1_sari', b, (0, 0, .3)); s.halka(.42, .12, .98); s.plaka(b, '-y', .4, .5, du=-.2, loc=(0, 0, .3)); s.plaka(b, '+y', .75, .7, loc=(0, 0, .3)); s.cyl('gumus', .46, .12, (0, 0, -.38), seg=28); s.mercek(.36, .75, 0, 0, -.42, 'siyahmli', dis='koyu'); s.xant(.42, -.45, -.32, .2, .09); s.xant(-.42, .45, -.32, .2, .09)
    s.izler([(.35, .4, .92, -30, 25), (-.35, .4, .92, -30, -25)], .055); s.kanat(1.05, 1.2, .55, .5, segs=2, yoke=.25, cs=.08); s.export('alsat3')
@tip
def shiyan5():                                                      # tek kanat
    s = V(1.1); b = (1.0, 1.0, 1.2); s.box('gumus', b); s.halka(.38, .12, .66); s.plaka(b, '+x', .8, .5); s.plaka(b, '-y', .6, .5, 'siyahmli', dv=.15); s.box('altin', (.7, .7, .3), (0, 0, -.72)); s.mercek(.2, .3, .12, 0, -.85, 'siyahmli', dis='gri'); s.box('koyu', (.2, .3, .2), (-.22, 0, -.95)); s.xant(.38, -.4, -.6, .25, .09)
    s.izler([(.3, .3, .6, -30, 25), (-.2, .3, .6, -30, 0)], .055); s.array(1.0, 2.55, (-.5, 0, .2), -1, segs=3, yoke=.45, cs=.08, rot=-20); s.export('shiyan5')
@tip
def gaofen9():                                                      # çevik yarım metre sınıfı optik uydu
    s = V(1.4); s.prism('cin1_sari', [(-.75, -.45), (-.45, -.75), (.45, -.75), (.75, -.45), (.75, .45), (.45, .75), (-.45, .75), (-.75, .45)], .95, (0, 0, .5)); s.halka(.5, .16, 1.05); s.box('beyaz', (.7, .03, .6), (0, -.76, .5)); s.box('beyaz', (.7, .03, .6), (0, .76, .5)); s.cyl('gumus', .62, .14, (0, 0, -.03), seg=32); s.mercek(.55, .95, 0, 0, -.08, 'siyahmli', dis='gri', seg=36)
    [s.xant(x, y, .05, .4, .1) for x, y in ((-.68, -.62), (.68, .62))]; s.izler([(.4, .3, .97, -30, 25), (-.4, .3, .97, -30, -25), (0, -.5, .97, 35, 0)], .07); s.itici4(.5, .5, .95, .04); s.kanat(1.35, 1.15, .75, .8, segs=1, yoke=.1, cs=.1); s.export('gaofen9')
@tip
def beijing3():                                                     # Beijing-3 (CAST-3000E): açılır kanadı olmayan çevik gövde
    s = V(1.7); P = [(-1, -.55), (-.6, -.95), (.6, -.95), (1, -.55), (1, .55), (.6, .95), (-.6, .95), (-1, .55)]; s.prism('siyahmli', P, 1.1, (0, 0, .35)); s.prism('gri', P, .06, (0, 0, .93)); [s.box('hucre_koyu', (.03, 1.0, 1.0), (g * 1.02, 0, .35), bev=0, uv=5) for g in (-1, 1)]; [s.box('hucre_koyu', (.52, .03, 1.0), (gx * .81, gy * .77, .35), (0, 0, -45 * gx * gy + (0 if gx * gy > 0 else 0)), bev=0, uv=5) for gx in (-1, 1) for gy in (-1, 1)]
    s.box('beyaz', (1.0, .03, .8), (0, -.97, .35)); s.box('beyaz', (1.0, .03, .8), (0, .97, .35)); s.halka(.6, .15, 1.0); s.cyl('gumus', .75, .12, (0, 0, -.25), seg=36); s.mercek(.62, .75, 0, 0, -.28, 'siyahmli', dis='gri', seg=36); s.xant(.75, -.55, -.18, .3, .12); s.xant(-.75, .55, -.18, .3, .12); s.izler([(.5, .4, .95, -30, 25), (-.5, .4, .95, -30, -25)], .08); s.export('beijing3')
@tip
def sj6a():                                                         # Shi Jian 6 / 1A–4A
    s = V(1.0); b = (1.0, 1.05, .95); s.box('gumus', b); s.halka(.4, .1, .52); s.plaka(b, '-y', .8, .4, dv=.2); s.plaka(b, '+y', .8, .8, 'siyahmli'); [s.cyl('koyu', .09, .12, (x, -.3, -.52), seg=16) for x in (-.3, 0, .3)]; s.box('altin', (.35, .3, .2), (-.25, .25, -.56)); s.cubuk(.35, .35, -.47, -.4, .016); s.cubuk(.4, -.4, .47, .35, .016)
    s.rod('gri', (-.45, .5, .4), (-.6, 1.15, .9), .014); s.cyl('beyaz', .035, .2, (-.6, 1.15, .9), seg=10); s.izler([(-.3, .1, .47, 0, -30)], .05); s.kanat(.95, 1.2, .5, .1, segs=2, yoke=.28, cs=.08); s.export('sj6a')
@tip
def goumang():                                                      # Goumang (karasal karbon): çok ışınlı lidar ve dört eğik kamera
    s = V(1.2); b = (1.15, 1.6, 1.35); s.box('cin1_sari', b); s.halka(.45, .14, .74); s.plaka(b, '-y', .7, .5, dv=.15); s.plaka(b, '+y', .8, .7); s.mercek(.38, .5, 0, .3, -.66, 'siyahmli', dis='gri', seg=30); s.box('gumus', (.35, .3, .3), (-.3, -.25, -.8)); [s.cyl('cam', .05, .02, (-.38 + .16 * i, -.25, -.955), seg=12) for i in range(2)]
    [s.mercek(.09, .24, x, y, -.68, 'altin', (a, b_, 0), 16) for x, y, a, b_ in ((.35, -.6, -30, 0), (.1, -.6, -18, 0), (.35, -.3, 0, -25), (.42, -.05, 15, -10))]; s.xant(-.45, -.65, -.67, .3, .1); s.izler([(.35, .5, .67, -30, 25), (-.35, .5, .67, -30, -25)], .06); s.kanat(1.05, 1.05, .57, .2, segs=2, yoke=.35, cs=.08); s.export('goumang')
@tip
def haiyang3():                                                     # Haiyang-3 01: okyanus rengi, geniş taramalı aletler
    s = V(1.2); b = (1.1, 1.8, 1.2); s.box('altin', b); s.plaka(b, '-y', .8, .35, dv=.25); s.plaka(b, '+x', .5, .3, du=.2, dv=-.2); s.plaka(b, '-x', .5, .3, du=.2, dv=-.2); s.at(tr(0, .9, 0) @ rx(-90), lambda: s.halka(.42, .14, .06)); s.box('siyahmli', (.55, .5, .35), (-.2, -.55, -.75)); s.at(tr(-.2, -.55, -.95), lambda: s.box('ayna', (.42, .28, .03), (0, 0, 0), (40, 0, 0)))
    s.box('cin1_sari', (.6, .5, .3), (.15, .1, -.73)); [s.cyl('cam', .09, .02, (x, .1, -.885), seg=16) for x in (0, .3)]; [s.mercek(.1, .25, x, .6, -.58, 'gumus', (0, a, 0), 16) for x, a in ((-.3, 18), (0, 0), (.3, -18))]; s.xant(.42, -.75, -.6, .35, .1); s.cubuk(-.45, .8, -.6, -.3, .016)
    s.izler([(.3, .2, .6, -30, 25), (-.3, .2, .6, -30, -25)], .06); s.kanat(1.2, 1.1, .55, .2, segs=2, yoke=.35, cs=.09); s.export('haiyang3')
@tip
def haiyang4():                                                     # Haiyang-4 01: L bandı tuzluluk radyometresi, ağ yansıtıcı
    s = V(1.3); b = (1.1, 1.4, 1.2); s.box('altin', b); s.halka(.42, .12, .66); s.plaka(b, '-y', .7, .5, dv=.1); s.plaka(b, '+y', .8, .7); s.box('beyaz', (.9, .5, .12), (0, -.3, -.68)); s.patches(4, 2, .84, .44, (0, -.3, -.77), .085, 'yama', 10, .04); s.rod('metal', (0, -.6, .55), (0, -.95, 1.05), .035); s.rod('metal', (0, -.95, 1.05), (0, -1.9, .42), .035); s.dish(1.0, (0, -1.85, .3), (210, 0, 0), 'ag', fd=.45, feed=False, seg=28)
    s.at(tr(0, -1.85, .3) @ rx(210), lambda: [s.rod('gri', (q * math.cos(a), q * math.sin(a), q * q / 3.6 - .05), (w * math.cos(a), w * math.sin(a), w * w / 3.6 - .05), .016, 4) for a in [i * math.pi / 4 for i in range(8)] for q, w in ((.1, .5), (.5, .98))]); s.xant(.42, .5, -.6, .25, .1); s.izler([(.3, .3, .6, -30, 25), (-.3, .3, .6, -30, -25)], .06); s.kanat(1.1, 1.1, .55, .25, segs=2, yoke=.35, cs=.09); s.export('haiyang4')
@tip
def sj26():                                                         # Shi Jian 26: 12 m açıklık
    s = V(1.9); b = (1.9, 2.0, 2.4); s.box('siyahmli', b, (0, 0, .2)); s.halka(.7, .2, 1.5); s.plaka(b, '-y', .6, .6, loc=(0, 0, .2)); s.plaka(b, '+y', .7, .7, loc=(0, 0, .2)); s.cyl('altin', .85, .15, (0, 0, -1.05), seg=36); s.mercek(.7, .7, 0, 0, -1.1, 'siyahmli', dis='gri', seg=36); [s.xant(x, y, -1.0, .45, .15) for x, y in ((.8, -.85), (-.8, .85))]
    s.izler([(.6, .6, 1.4, -30, 25), (-.6, .6, 1.4, -30, -25), (.6, -.6, 1.4, 30, 25)], .09); s.itici4(.75, .3, 1.4, .06); s.kanat(1.9, 4.2, .95, .5, segs=4, yoke=.85, cs=.15); s.export('sj26')
@tip
def gaofen12():                                                     # Gaofen 10 / 12: yayımlanmış ayrıntılı görünümü yok; GF-3 gövdesinden düz radar antenli taslak
    s = V(1.9); P = [(-.75, -.9), (.75, -.9), (1, -.45), (1, .45), (.75, .9), (-.75, .9), (-1, .45), (-1, -.45)]; s.M = ry(20); s.prism('altin', P, 2.3, (0, 0, .5)); s.box('beyaz', (.03, .75, 1.6), (1.01, 0, .5)); s.box('beyaz', (.03, .75, 1.6), (-1.01, 0, .5)); s.halka(.6, .15, 1.72); s.sar(7.4, 1.4, -.8, 6, 'anten', .92, .4, t=.12); s.izler([(-.5, .3, 1.65, 0, -30), (-.5, -.3, 1.65, 20, -30)], .09)
    s.xant(.55, -.75, -.5, .75, .15); s.M = Matrix.Identity(4); s.kanat(1.5, 2.2, .95, 1.0, segs=2, yoke=.8, cs=.13); s.export('gaofen12')
@tip
def gaofen7():                                                      # Gaofen 7: öne ve arkaya bakan iki hat kamerası, lazer altimetre
    s = V(1.9); b = (1.9, 2.0, 2.3); s.box('cin1_sari', b, (0, 0, .25)); s.halka(.65, .2, 1.48); s.plaka(b, '-y', .8, .35, dv=.25, loc=(0, 0, .25)); s.plaka(b, '+y', .8, .35, dv=.25, loc=(0, 0, .25)); s.plaka(b, '+x', .4, .4, 'siyahmli', dv=-.2, loc=(0, 0, .25)); s.box('gumus', (1.6, 1.8, .2), (0, 0, -.98))
    s.mercek(.42, .95, -.35, -.45, -.85, 'siyahmli', (-26, 0, 0), dis='gri', seg=30); s.mercek(.36, .8, -.35, .5, -.9, 'siyahmli', (5, 0, 0), dis='gri', seg=30); s.mercek(.3, .5, .5, .1, -1.0, 'altin', dis='koyu'); s.box('altin', (.35, .3, .3), (.55, -.5, -1.2)); [s.cyl('cam', .06, .02, (.47 + .16 * i, -.5, -1.36), seg=12) for i in range(2)]
    s.xant(.8, -.85, -.9, .5, .16); s.xant(-.8, .9, -.9, .5, .16); s.izler([(-.5, .5, 1.4, -25, -25), (.5, .5, 1.4, -25, 25), (.5, -.5, 1.4, 25, 25)], .09); s.kanat(1.9, 2.4, .95, .5, segs=2, yoke=.65, cs=.14); s.export('gaofen7')
@tip
def gaofen14():                                                     # Gaofen 14: iki kameralı stereo haritacı, 6 m boy, 15 m açıklık
    s = V(2.6); b = (2.3, 2.4, 3.2); s.box('cin1_sari', b, (0, 0, .8)); s.cyl('gumus', 1.0, .7, (0, 0, 2.75), seg=40); s.halka(.85, .25, 3.2); s.plaka(b, '-y', .7, .4, dv=.2, loc=(0, 0, .8)); s.plaka(b, '+y', .8, .7, loc=(0, 0, .8)); s.plaka(b, '+x', .4, .3, 'siyahmli', dv=-.25, loc=(0, 0, .8)); s.plaka(b, '-x', .4, .3, 'siyahmli', dv=-.25, loc=(0, 0, .8)); s.box('siyahmli', (2.0, 2.2, .3), (0, 0, -.9))
    s.mercek(.55, 1.5, -.4, -.5, -.75, 'siyahmli', (-24, 0, 0), dis='gri', seg=32); s.mercek(.55, 1.5, -.4, .55, -.75, 'siyahmli', (6, 0, 0), dis='gri', seg=32); s.mercek(.36, .7, .7, 0, -1.0, 'altin', dis='koyu'); s.box('altin', (.5, .4, .5), (.75, .7, -1.25)); s.xant(.95, -1.0, -.8, .7, .2); s.xant(-.95, 1.0, -.8, .7, .2)
    s.izler([(-.8, .8, 2.4, -25, -25), (.8, .8, 2.4, -25, 25), (.8, -.8, 2.4, 25, 25)], .11); s.itici4(.9, .9, 2.4, .08); s.kanat(2.5, 5.3, 1.15, 1.2, segs=4, yoke=1.05, cs=.18); s.export('gaofen14')
@tip
def sj7():                                                          # FY-1 gövdesi: küp, kanat başına üç bölme (Shi Jian 6B, 7, 12)
    s = V(1.3); b = (1.4, 1.4, 1.2); s.box('gumus', b); s.box('altin', (1.42, 1.42, .3), (0, 0, -.3)); s.halka(.5, .14, .66); s.plaka(b, '-y', .75, .3, dv=.2); s.plaka(b, '+y', .75, .45, 'siyahmli', dv=.15); [s.box('koyu', (.3, .3, .22), (x, y, -.7)) for x, y in ((-.35, -.35), (.3, .3))]; [s.cyl('beyaz', .1, .16, (x, y, -.68), seg=16) for x, y in ((.35, -.35), (-.35, .35))]; s.box('cam', (.18, .18, .02), (-.35, -.35, -.82), bev=0)
    [s.cubuk(x, y, -.6, -.4, .018) for x, y in ((-.6, .6), (.6, -.6))]; s.cubuk(.55, .55, .6, .35, .018); s.izler([(-.4, .4, .6, -25, -25), (-.4, -.4, .6, 25, -25)], .06); s.itici4(.3, .62, .6, .04); s.kanat(1.35, 2.85, .7, 0, rot=20, segs=3, yoke=.75, cs=.1); s.export('sj7')

# ==== küçük ve özel uydular ====
@tip
def macau1a():                                                      # Macau Science Satellite-1A: uzun manyetometre kolu
    s = V(1.0); b = (1.0, 1.5, .7); s.box('altin', b); s.plaka(b, '-z', .7, .6); s.plaka(b, '+x', .6, .5, 'siyahmli'); s.plaka(b, '-x', .6, .5, 'siyahmli'); s.at(tr(0, -.75, 0) @ rx(90), lambda: s.halka(.3, .1, .05)); s.rod('karbon', (0, .75, .1), (0, 3.7, .1), .035, 8); s.box('gumus', (.3, .4, .2), (0, 2.9, .1)); [s.tracker((x, 2.9, .2), .045, (0, a, 0)) for x, a in ((-.1, -30), (.1, 30))]
    s.cyl('beyaz', .06, .22, (0, 3.75, .1), (90, 0, 0), seg=12); s.box('gri', (.3, .12, .2), (0, .78, .1)); [s.cubuk(x, -.5, -.35, -.22, .015) for x in (-.35, .35)]; s.kanat(1.1, 1.2, .5, .25, segs=2, yoke=.28, cs=.08); s.export('macau1a')
@tip
def macau1b():                                                      # Macau Science Satellite-1B: yüksek enerjili parçacık ve güneş X ışını algılayıcıları, kolsuz
    s = V(1.0); b = (1.0, 1.2, .9); s.box('gumus', b); s.plaka(b, '-y', .7, .5); s.plaka(b, '-z', .7, .6); s.box('altin', (.55, .5, .28), (0, .2, .58)); s.mercek(.1, .22, -.15, .2, .7, 'koyu', (180, 0, 0), 16); s.mercek(.1, .22, .15, .2, .7, 'koyu', (180, 0, 0), 16); [s.at(tr(x, -.6, -.2) @ rx(90), lambda: s.lathe('koyu', [(.06, 0), (.12, .14), (.1, .14), (0, .02)], seg=14)) for x in (-.3, 0, .3)]
    s.izler([(.35, -.4, .45, 30, 25)], .05); [s.cubuk(x, .45, -.45, -.22, .015) for x in (-.35, .35)]; s.kanat(1.05, 1.2, .5, .2, segs=2, yoke=.28, cs=.08); s.export('macau1b')
@tip
def hongkou():                                                      # Hongkou Fuxing: 100 kg, 0,4 m gövde
    s = V(.4); b = (.4, .4, .5); s.box('altin', b); s.plaka(b, '-y', .7, .6); s.plaka(b, '+y', .7, .6, 'gumus'); s.mercek(.12, .16, .02, 0, -.25, 'siyahmli', dis='gri'); s.box('beyaz', (.1, .28, .03), (-.13, 0, -.26)); s.xant(.15, -.15, -.25, .06, .03); s.izler([(.1, .1, .25, -25, 25)], .025); s.halka(.13, .04, .27)
    s.kanat(.4, .47, .2, .12, segs=2, yoke=.08, cs=.05); s.export('hongkou')
@tip
def aso_s():                                                        # Kuafu-1 (ASO-S): aletler +Z'de Güneş'e bakar; kanat hücreleri de o yöne
    s = V(1.3); b = (1.35, 1.5, 1.1); s.box('gumus', b, (0, 0, -.35)); s.plaka(b, '-y', .75, .6, loc=(0, 0, -.35)); s.plaka(b, '+y', .75, .6, 'siyahmli', loc=(0, 0, -.35)); s.halka(.5, .14, -.96); s.box('altin', (1.3, 1.45, .08), (0, 0, .24))
    s.box('altin', (.42, .5, 1.0), (-.42, -.35, .75)); s.cyl('koyu', .15, .03, (-.42, -.35, 1.26), seg=22)                      # FMG
    s.box('beyaz', (.36, .36, .95), (.38, -.42, .72)); [s.cyl('koyu', .035, .02, (.38 + (i - 1) * .1, -.42 + (j - 1) * .1, 1.2), seg=8) for i in range(3) for j in range(3)]     # HXI ızgaraları
    s.box('altin', (.75, .32, .85), (.15, .42, .67)); [s.mercek(.09, .12, x, .42, 1.08, 'gumus', (180, 0, 0), 18) for x in (-.08, .18, .4)]                                          # LST
    s.izler([(-.5, .5, .26, -20, -20)], .06); s.xant(.5, -.55, -.9, .2, .1); s.kanat(1.2, .8, .68, 0, segs=1, yoke=.26, cs=.09); s.export('aso_s')
@tip
def bufeng1():                                                      # BuFeng-1 A/B: GNSS yansıması ile rüzgâr ölçümü
    s = V(.25); b = (.26, .2, .26); s.box('gri', b); s.bodycells(b, cs=.035); s.box('beyaz', (.24, .18, .02), (0, 0, .14)); [s.box('beyaz', (.105, .105, .02), (x, 0, -.14)) for x in (-.06, .06)]; [s.box('yama', (.075, .075, .006), (x, 0, -.153), bev=0) for x in (-.06, .06)]; s.cyl('beyaz', .025, .015, (.05, .03, .155), seg=16); s.tracker((-.07, .03, .148), .016, (20, 0, 0)); [s.rod('metal', (x, -.08, .14), (x * 1.4, -.08, .2), .002) for x in (-.1, .1)]; s.export('bufeng1')
def _bj3(name, R, H, tr_, th, w, l, y, seg, m='siyahmli', yk=1, u=1.5, a0=90):                                                 # altıgen gövde, 120° aralıkla üç kanat, tek kovan
    s = V(u); P = [(R * math.cos(math.pi * i / 3), R * math.sin(math.pi * i / 3)) for i in range(6)]; s.prism(m, P, H); k = R * .866
    [s.at(rz(30 + 120 * i), lambda: s.box('beyaz', (.03 * u, R * .7, H * .7), (k, 0, 0), bev=0)) for i in range(3)]; s.halka(R * .5, .1 * u, H / 2 + .05 * u); s.cyl('gumus', tr_ * 1.18, .08 * u, (0, 0, -H / 2 - .03 * u), seg=32); s.mercek(tr_, th, 0, 0, -H / 2 - .05 * u, 'siyahmli', dis='gri', seg=32)
    s.at(rz(a0), lambda: [s.xant(R * .72 * math.cos(a), R * .72 * math.sin(a), -H / 2, .2 * u, .07 * u) for a in (1.05, 4.19)]); s.izler([(R * .6 * math.cos(a), R * .6 * math.sin(a), H / 2, 25 * math.sin(a), 25) for a in (.5, 2.6, 4.7)], .05 * u); s.uclu(w, l, k, y, a0=a0, segs=seg, yoke=yk, cs=w / 12); return s
@tip
def beijing3b():
    s = _bj3('', 1.05, 1.35, .72, 1.45, 1.7, 2.9, .45, 2, yk=.65, u=1.8); s.export('beijing3b')
@tip
def beijing3c():
    s = _bj3('', .62, .95, .36, .62, .9, 1.85, .3, 2, 'cin1_sari', .4, 1.0); s.export('beijing3c')
@tip
def ludikancha():                                                   # LKW-1…4
    s = _bj3('', .95, 1.7, .6, .65, 1.65, 4.0, .55, 3, 'cin1_sari', .85, 1.7); s.box('altin', (.4, .35, .4), (.0, -.75, -1.0)); s.cyl('gumus', .75, .25, (0, 0, .92), seg=32); s.export('ludikancha')
@tip
def jingshi1():                                                     # BNU-1 (Ice Pathfinder): 16 kg, tek kanat
    s = V(.28); b = (.28, .28, .3); s.box('gri', b); s.bodycells(b, faces='-x-y+y', cs=.04); s.mercek(.055, .07, .05, 0, -.15, 'koyu', seg=18); s.mercek(.03, .05, -.07, .06, -.15, 'koyu', seg=14); s.cyl('beyaz', .03, .015, (-.05, .05, .155), seg=16); s.tracker((.07, -.06, .15), .018, (25, 0, 0)); [s.rod('metal', (-.12, y, -.15), (-.16, y * 1.6, -.28), .002) for y in (-.12, .12)]
    s.array(.28, .62, (.14, 0, .1), 1, segs=2, yoke=.06, cs=.04); s.export('jingshi1')
@tip
def bayi04():
    s = V(.25); b = (.24, .32, .2); s.box('koyu', b); s.plaka(b, '-y', .8, .8, 'gumus'); s.mercek(.05, .05, .03, -.05, -.1, 'gri', seg=18); s.box('beyaz', (.08, .1, .012), (-.06, .08, -.105)); s.tracker((.05, .08, .1), .016, (25, 0, 0)); s.cyl('beyaz', .03, .012, (-.05, -.07, .106), seg=16); s.kanat(.3, .35, .12, .09, segs=2, yoke=.03, cs=.04, t=.005); s.export('bayi04')
@tip
def cas3h():                                                        # Zidingxiang-2 (LilacSat-2): 20 cm küp, öğrenci ve amatör telsiz uydusu
    s = V(.2); b = (.2, .2, .2); s.box('metal', b); s.bodycells(b, faces='+x-x+y-y+z', cs=.03, inset=.05); s.box('koyu', (.19, .19, .008), (0, 0, -.102)); s.mercek(.018, .03, .05, .05, -.1, 'gri', seg=14); s.box('beyaz', (.05, .05, .008), (-.05, -.04, -.107)); s.tube('metal', .06, .01, (0, 0, -.11), seg=20); [s.rod('metal', (x, y, -.1), (x * 1.0, y * 1.0, -.27), .0015) for x, y in ((-.09, .09), (.09, -.09), (.09, .09))]; s.export('cas3h')
@tip
def chase():                                                        # Xihe (CHASE): manyetik askılı ayrık platform; yük Güneş'e (+Z) bakar
    s = V(1.1); b = (1.0, 1.05, .8); s.box('siyahmli', b, (0, 0, -.45)); s.plaka(b, '-y', .7, .7, loc=(0, 0, -.45)); s.halka(.38, .1, -.89); [s.cyl('metal', .06, .14, (x, y, .01), seg=12) for x in (-.36, .36) for y in (-.36, .36)]; b2 = (.95, 1.0, .75); s.box('altin', b2, (0, 0, .45)); s.plaka(b2, '-y', .6, .55, loc=(0, 0, .45))
    s.box('gumus', (.5, .75, .35), (-.12, 0, .98)); s.mercek(.13, .16, -.12, -.12, 1.14, 'siyahmli', (180, 0, 0), dis='gri'); s.izler([(.34, .3, .82, -20, 25), (.34, -.3, .82, 20, 25)], .055); s.xant(.36, -.38, -.85, .18, .08); s.kanat(1.05, 1.65, .5, -.35, segs=2, yoke=.35, cs=.08); s.export('chase')
@tip
def chutian():                                                      # Chutian: çok alçak yörünge; ince uzun gövde, kanatlar akışa yatay
    s = V(.8); s.at(rx(90), lambda: s.lathe('gumus', [(0, 1.08), (.12, 1.0), (.25, .75), (.25, -.6), (.22, -.7), (0, -.7)], seg=8)); s.mercek(.17, .1, 0, -.3, -.2, 'siyahmli', dis='gri'); s.box('siyahmli', (.4, .5, .06), (0, .25, -.22)); s.at(tr(0, .7, 0) @ rx(-90), lambda: s.thruster((0, 0, 0), .08)); s.box('beyaz', (.3, .6, .02), (0, .1, .24)); s.izler([(.1, -.35, .22, 0, 30), (-.1, -.35, .22, 0, -30)], .035)
    [s.box('gri', (.02, .35, .3), (0, .55, g * .34), bev=0) for g in (1,)]; s.kanat(.62, 1.42, .24, .05, .15, segs=2, yoke=.08, cs=.07); s.export('chutian')
@tip
def csshq():                                                        # yeniden kullanılabilir deneme aracı: resmî görünümü yayımlanmadı; kanatlı gövde taslağı
    s = V(2.4); n = 13; Y = [-5, -4.85, -4.3, -3.3, -2, 0, 3.6, 4.7]; Rr = [.08, .4, .8, 1.15, 1.35, 1.42, 1.42, 1.25]; t = bmesh.new(); V_ = []
    for y, r in zip(Y, Rr): V_.append([t.verts.new((r * math.cos(a), y, max(r * math.sin(a), -.62 * r) + (.0 if y > -3 else -.15 * (-3 - y) / 2))) for a in [i * math.pi / 14 for i in range(28)]])
    for A, B in zip(V_, V_[1:]): [t.faces.new((A[i], A[(i + 1) % 28], B[(i + 1) % 28], B[i])) for i in range(28)]
    t.faces.new(V_[0]); t.faces.new(V_[-1]); s.put('beyaz', t, smooth=True); s.box('siyahmli', (2.3, 8.0, .12), (0, .5, -.85)); [s.box('gri', (.5, 3.2, .05), (g * .28, 1.6, 1.37), (0, g * 11, 0)) for g in (1, -1)]
    [s.prism('siyahmli', [(g * 1.1, -1.2), (g * 1.1, 4.4), (g * 3.4, 4.4), (g * 3.4, 3.5), (g * 1.9, 1.5)], .16, (0, 0, -.78)) for g in (1, -1)]
    [s.at(tr(g * .95, 4.2, .85) @ ry(g * 38), lambda: s.at(ry(-90) , lambda: s.prism('beyaz', [(0, -.9), (0, .6), (1.75, .75), (1.75, .1)], .12))) for g in (1, -1)]; [s.at(tr(x, 4.65, .2) @ rx(-90), lambda: s.thruster((0, 0, 0), .24)) for x in (-.5, .5)]; [s.box('cam', (.28, .3, .03), (g * .35, -4.0, .62), (28, g * 20, 0), bev=0) for g in (1, -1)]; s.export('csshq')
@tip
def chuangxin1():                                                   # Chuangxin-1 / 3: her yüzü hücre kaplı küçük küp, sakla-ilet haberleşme
    s = V(.5); b = (.5, .5, .5); s.box('altin', b); s.bodycells(b, faces='+x-x+y-y', cs=.05, inset=.05); s.box('gri', (.46, .46, .02), (0, 0, .255)); s.halka(.15, .04, .28); s.box('gumus', (.46, .46, .02), (0, 0, -.255)); s.cyl('beyaz', .05, .1, (0, 0, -.31), r2=.03, seg=16); [s.rod('metal', (x, y, -.25), (x * 1.6, y * 1.6, -.45), .004) for x in (-.2, .2) for y in (-.2, .2)]; s.cubuk(.16, .16, .26, .12, .009); s.export('chuangxin1')
@tip
def chuangxin6():                                                   # CX-6 (Chao fenbianlu duoguangpu): mikro kamera
    s = V(.5); b = (.42, .5, .42); s.box('altin', b); s.plaka(b, '-y', .7, .7, 'gumus'); s.plaka(b, '+y', .7, .7); s.mercek(.13, .2, .04, 0, -.21, 'siyahmli', dis='gri'); s.xant(-.14, -.17, -.21, .07, .03); s.izler([(.1, .12, .21, -25, 25), (-.1, .12, .21, -25, -25)], .025); s.halka(.13, .04, .23); s.kanat(.45, .25, .21, .14, segs=1, yoke=.04, cs=.05); s.export('chuangxin6')
@tip
def chuangxin16():                                                  # CX-16A/B: tek kanat
    s = V(.7); b = (.55, .9, .55); s.box('gumus', b); s.plaka(b, '-y', .7, .6, 'siyahmli'); s.plaka(b, '+x', .7, .6); s.box('altin', (.45, .4, .1), (0, -.15, -.32)); s.mercek(.13, .16, 0, -.15, -.35, 'siyahmli', dis='gri'); s.box('beyaz', (.3, .25, .03), (0, .27, -.29)); s.izler([(.12, .3, .27, -25, 25), (-.12, .3, .27, -25, -25)], .03); s.cubuk(.2, -.35, .27, .14, .01); s.array(.85, 1.25, (-.27, 0, .1), -1, segs=2, yoke=.17, cs=.07); s.export('chuangxin16')
@tip
def cz2_kademe2():                                                  # CZ-2C ikinci kademesi (üzerindeki deney yüküyle kataloglanmış)
    s = V(2.2); s.cyl('beyaz', 1.675, 5.6, seg=48); [s.tube('gri', 1.69, .12, (0, 0, z), seg=48) for z in (-2.7, -.3, .15, 2.7)]; s.lathe('metal', [(1.6, 2.8), (1.25, 3.2), (0, 3.45)], seg=36); s.tube('gri', .95, .5, (0, 0, 3.3), seg=36); s.box('altin', (.7, .7, .35), (0, 0, 3.6)); s.lathe('gri', [(1.6, -2.8), (1.2, -3.1), (0, -3.25)], seg=36)
    s.lathe('koyu', [(.22, -3.1), (.3, -3.4), (.55, -4.0), (.72, -4.65), (.68, -4.65), (.5, -4.0), (.2, -3.4), (0, -3.2)], seg=28); [s.lathe('koyu', [(.06, 0), (.1, -.25), (.17, -.6), (.15, -.6), (.05, -.2), (0, -.05)], (1.15 * math.cos(a), 1.15 * math.sin(a), -3.0), seg=14) for a in (0, 1.571, 3.1416, 4.712)]; s.box('gri', (.2, .25, 5.2), (0, -1.72, 0)); s.export('cz2_kademe2')
@tip
def dear5():                                                        # Dier-5 (DEAR, AZSPACE): yük taşıyan deney gemisi
    s = V(.7); s.cyl('altin', .34, .5, (0, 0, -.18), seg=8); s.lathe('beyaz', [(.34, .08), (.33, .16), (.2, .48), (.1, .55), (0, .56)], seg=28); s.halka(.3, .06, -.46); [s.at(rz(22.5 + 90 * i), lambda: s.box('beyaz', (.02, .2, .3), (.32, 0, -.18), bev=0)) for i in range(4)]; s.thruster((0, 0, -.43), .06, (180, 0, 0)); s.izler([(.2, .2, .05, -50, 50)], .025); s.kanat(.42, .14, .33, -.25, segs=1, yoke=.03, cs=.05); s.export('dear5')
@tip
def einstein():                                                     # Einstein Probe: 12 WXT modülü çevrede, ortada iki FXT; +Z gökyüzü
    s = V(1.8); s.cyl('cin1_sari', 1.05, .9, (0, 0, -.85), seg=8); s.halka(.65, .2, -1.4); [s.at(rz(22.5 + 45 * i), lambda: s.box('beyaz', (.03, .5, .6), (.98, 0, -.85), bev=0)) for i in (0, 2, 4, 6)]; s.cyl('gumus', 1.15, .1, (0, 0, -.35), seg=32)
    for i in range(12): s.at(rz(30 * i + 15) @ tr(1.02, 0, .15) @ ry(18), lambda: (s.lathe('siyahmli', [(.17, -.45), (.33, .5), (.31, .5), (.15, -.4), (0, -.4)], rot=(0, 0, 45), seg=4), s.box('ayna', (.4, .4, .02), (0, 0, .42), bev=0)))
    for x in (-.32, .32): s.mercek(.27, 1.35, x, 0, -.2, 'cin1_sari', (180, 0, 0), dis='gri', seg=26, kapak=0)
    s.izler([(0, .45, .55, -20, 0), (0, -.45, .55, 20, 0)], .08); s.kanat(1.7, 4.9, 1.0, -.85, segs=4, yoke=1.1, cs=.14); s.export('einstein')
@tip
def geesat():                                                       # GeeSat-1: 130 kg, istiflenen ince gövde, iki kanat
    s = V(.7); b = (.6, 1.0, .32); s.box('gumus', b); s.plaka(b, '+z', .85, .85, 'beyaz'); s.box('siyahmli', (.62, .35, .2), (0, .3, .05)); [s.box('beyaz', (.24, .24, .03), (x, -.28, -.175)) for x in (-.14, .14)]; [s.patches(3, 3, .2, .2, (x, -.28, -.195), .022, 'yama', 8, .01) for x in (-.14, .14)]; [s.cyl('anten', .05, .16, (x, .1, -.23), r2=.03, seg=14) for x in (-.18, .18)]; s.dish(.1, (0, .34, -.24), (180, 0, 0), seg=16); s.cyl('gri', .03, .08, (0, .34, -.18), seg=8)
    s.cyl('beyaz', .07, .03, (0, -.3, .18), seg=18); s.izler([(.2, .1, .17, 0, 35), (-.2, .1, .17, 0, -35)], .03); s.at(tr(0, .5, 0) @ rx(-90), lambda: s.thruster((0, 0, 0), .045)); s.kanat(.8, .6, .3, .08, segs=2, yoke=.1, cs=.07); s.export('geesat')
@tip
def shikong01():                                                    # Shikongxing 01
    s = V(.45); b = (.45, .45, .45); s.box('siyahmli', b); s.bodycells(b, faces='+x-x+y+z', cs=.05); s.plaka(b, '-y', .6, .6); s.box('gumus', (.4, .4, .02), (0, 0, -.23)); s.mercek(.08, .08, .06, .04, -.23, 'gri', seg=18); s.box('yama', (.1, .1, .02), (-.1, -.08, -.245)); s.cyl('beyaz', .03, .02, (.12, -.13, -.245), seg=14); s.tracker((.12, -.22, .1), .025, (75, 0, 0)); s.export('shikong01')
@tip
def shutian():                                                      # Shutianyuxing 01 / 02 (GSP50): tek kanat
    s = V(.45); b = (.4, .45, .45); s.box('altin', b); s.plaka(b, '-y', .7, .6); s.plaka(b, '-x', .7, .7, 'gumus'); s.box('beyaz', (.26, .3, .03), (0, 0, -.24)); s.patches(4, 4, .24, .27, (0, 0, -.258), .02, 'yama', 8, .008); s.cyl('beyaz', .035, .02, (.08, .1, .235), seg=16); s.izler([(-.1, -.1, .225, 25, -25)], .025); s.array(.45, .55, (.2, 0, .14), 1, segs=2, yoke=.06, cs=.05); s.export('shutian')
@tip
def guangchuan():                                                   # Guangchuan: düz geniş gövde, faz dizili anten
    s = V(1.0); s.box('gumus', (.95, 1.8, .42)); s.box('siyahmli', (.8, .6, .12), (0, .5, .25)); s.plaka((.95, 1.8, .42), '+z', .8, .5, dv=0, du=0, loc=(0, -.4, 0)); s.box('gri', (.9, .95, .05), (0, -.35, -.23)); s.patches(8, 8, .82, .88, (0, -.35, -.265), .035, 'yama', 6, .015); [s.dish(.16, (x, .5, -.34), (180, 0, 0), seg=18) for x in (-.24, .24)]; [s.cyl('gri', .05, .12, (x, .5, -.26), seg=8) for x in (-.24, .24)]
    s.izler([(.35, .8, .2, -20, 30), (-.35, .8, .2, -20, -30)], .04); s.at(tr(0, .9, 0) @ rx(-90), lambda: s.thruster((0, 0, 0), .06)); s.kanat(1.5, 2.2, .47, .1, segs=4, yoke=.32, cs=.1); s.export('guangchuan')
@tip
def gaosu_lazer():                                                  # Gaosu Jiguang Zuanzhi: düz gövdeli lazer bağlantı uyduları
    s = V(.8); b = (.85, 1.1, .22); s.box('koyu', b); s.plaka(b, '+z', .9, .9, 'gumus'); [s.at(tr(x, y, -.11), lambda: (s.cyl('gri', .09, .1, (0, 0, -.05), seg=18), s.sphere('gumus', .09, (0, 0, -.13), 16), s.cyl('cam', .05, .03, (0, -.075, -.14), (90, 0, 0), seg=14))) for x, y in ((-.25, -.4), (.25, -.4), (-.25, .4), (.25, .4))]; s.box('beyaz', (.4, .4, .03), (0, 0, -.12)); s.patches(5, 5, .36, .36, (0, 0, -.14), .025, 'yama', 6, .01)
    s.izler([(.3, 0, .12, 0, 30), (-.3, 0, .12, 0, -30)], .03); s.kanat(1.05, .95, .43, .05, segs=2, yoke=.12, cs=.08); s.export('gaosu_lazer')
@tip
def head1():                                                        # HEAD-1: AIS alıcısı
    s = V(.5); b = (.38, .5, .3); s.box('altin', b); s.plaka(b, '-y', .7, .7, 'gumus'); s.plaka(b, '+y', .7, .7); [s.cubuk(x, y, -.15, -.38, .006, 'metal') for x, y in ((-.14, -.2), (.14, -.2), (.14, .2), (-.14, .2))]; s.box('beyaz', (.12, .12, .03), (0, 0, -.16)); s.cyl('beyaz', .03, .02, (.08, .1, .16), seg=14); s.izler([(-.08, .1, .15, -25, -20)], .025); s.kanat(.45, .7, .19, .1, segs=2, yoke=.11, cs=.05); s.export('head1')
@tip
def hongyan1():                                                     # Hongyan (Chongqing): L bandı deneme uydusu
    s = V(1.1); b = (1.0, 1.0, 1.35); s.box('altin', b); s.halka(.4, .12, .73); s.plaka(b, '-y', .75, .6); s.plaka(b, '+y', .75, .6); s.box('gri', (1.05, 1.05, .06), (0, 0, -.7)); s.cyl('beyaz', .4, .06, (0, 0, -.76), seg=6); s.patches(5, 5, .56, .5, (0, 0, -.81), .04, 'yama', 8, .03); [s.dish(.13, (x, y, -.86), (180, 0, 0), seg=18) for x, y in ((-.38, -.38), (.38, .38))]; [s.cyl('gri', .04, .12, (x, y, -.78), seg=8) for x, y in ((-.38, -.38), (.38, .38))]
    s.izler([(.3, .3, .67, -25, 25), (-.3, .3, .67, -25, -25)], .055); s.kanat(1.15, 1.6, .5, .2, segs=3, yoke=.4, cs=.09); s.export('hongyan1')
@tip
def hongyun1():                                                     # Hongyun (Wuhan): Ka bandı geniş bant deneme uydusu
    s = V(1.0); b = (.75, 1.45, .5); s.box('gumus', b); s.plaka(b, '+z', .8, .8); s.plaka(b, '-y', .7, .6, 'siyahmli'); [s.box('beyaz', (.28, .28, .05), (x, y, -.27)) for x in (-.18, .18) for y in (-.5, -.15)]; [s.patches(4, 4, .25, .25, (x, y, -.3), .02, 'yama', 6, .01) for x in (-.18, .18) for y in (-.5, -.15)]; [s.dish(.17, (x, .42, -.4), (180, 0, 0), seg=20) for x in (-.19, .19)]; [s.cyl('gri', .05, .13, (x, .42, -.3), seg=8) for x in (-.19, .19)]
    s.izler([(.25, .55, .25, -25, 25), (-.25, .55, .25, -25, -25)], .045); s.at(tr(0, .72, 0) @ rx(-90), lambda: s.thruster((0, 0, 0), .05)); s.kanat(1.1, 1.3, .37, .15, segs=2, yoke=.33, cs=.08); s.export('hongyun1')
@tip
def honghu2():                                                      # Honghu-2
    s = V(.45); b = (.34, .5, .32); s.box('siyahmli', b); s.plaka(b, '-y', .7, .7, 'gumus'); s.box('altin', (.28, .4, .03), (0, 0, -.17)); s.at(tr(0, .25, 0) @ rx(-90), lambda: (s.cyl('metal', .07, .03, (0, 0, .01), seg=20), s.lathe('koyu', [(.05, .02), (.05, .05), (.035, .05), (0, .03)], seg=16))); s.box('beyaz', (.1, .1, .02), (0, -.1, -.19)); s.izler([(.08, -.1, .16, 25, 25)], .022); s.kanat(.46, .27, .17, .08, segs=1, yoke=.05, cs=.05); s.export('honghu2')
@tip
def honghu3():                                                      # Honghu-3: 10 m açıklık
    s = V(1.3); s.box('siyahmli', (1.4, 3.0, .9)); s.plaka((1.4, 3.0, .9), '+z', .8, .8); s.box('altin', (1.3, 1.2, .2), (0, -.7, -.52)); s.box('gri', (1.2, 1.1, .05), (0, -.7, -.64)); s.patches(6, 6, 1.1, 1.0, (0, -.7, -.68), .06, 'yama', 8, .03); [s.dish(.22, (x, .8, -.62), (180, 0, 0), seg=20) for x in (-.35, .35)]; [s.cyl('gri', .06, .14, (x, .8, -.5), seg=8) for x in (-.35, .35)]
    s.at(tr(0, 1.5, 0) @ rx(-90), lambda: [s.lathe('koyu', [(.14, 0), (.14, .1), (.1, .1), (0, .04)], (x, 0, 0), seg=18) for x in (-.3, .3)]); s.izler([(.5, 1.2, .45, -25, 25), (-.5, 1.2, .45, -25, -25)], .06); s.kanat(1.9, 3.6, .7, .1, segs=5, yoke=.7, cs=.12); s.export('honghu3')
@tip
def catch1():                                                       # CATCH-1: X ışını teleskobu; açılır kolun ucunda ayna, gövdede algılayıcı
    s = V(.2); b = (.2, .22, .2); s.box('metal', b, (0, 0, -.1)); s.plaka(b, '-y', .8, .8, 'siyahmli', loc=(0, 0, -.1)); [s.rod('karbon', (.06 * math.cos(a), .06 * math.sin(a), 0), (.06 * math.cos(a), .06 * math.sin(a), .24), .003) for a in (.5, 2.6, 4.7)]; [s.tube('metal', .062, .005, (0, 0, z), seg=14) for z in (.06, .12, .18)]; s.box('altin', (.17, .17, .05), (0, 0, .26)); s.cyl('ayna', .06, .055, (0, 0, .262), seg=20); s.tracker((.07, .08, 0), .012, (-20, 20, 0)); s.kanat(.2, .14, .1, -.05, segs=1, yoke=.012, cs=.035, t=.004); s.export('catch1')
@tip
def jingan():                                                       # Jingan Mengxiang
    s = V(.32); b = (.3, .3, .34); s.box('gumus', b); s.plaka(b, '-y', .75, .75); s.plaka(b, '+y', .75, .75, 'siyahmli'); s.mercek(.09, .1, 0, 0, -.17, 'siyahmli', dis='gri'); s.box('yama', (.06, .06, .01), (-.1, -.1, -.175)); s.izler([(.07, .07, .17, -25, 25)], .02); s.cyl('beyaz', .028, .014, (-.07, -.05, .177), seg=14); s.kanat(.32, .31, .15, .12, segs=1, yoke=.035, cs=.045); s.export('jingan')

# ---- Jianbing (askerî Yaogan / Gaofen 11): görünümleri yayımlanmadı; ölçü ve düzen GCAT'tan, ayrıntı tahmin ----
def _jb(name, b, m, R, H, w, l, yk, seg, rot=0, z=.3, w2='-y', u=1.8, iki=False, dm='siyahmli', halka=True):
    s = V(u); s.box(m, b, (0, 0, z)); zt, zb = z + b[2] / 2, z - b[2] / 2; s.halka(b[0] * .33, .1 * u, zt + .04 * u); s.plaka(b, w2, .7, .45, dv=.18, loc=(0, 0, z)); s.plaka(b, '+y', .78, .7, loc=(0, 0, z)); s.cyl('gumus', min(R * 1.15, b[0] * .5), .1 * u, (0, 0, zb - .04 * u), seg=36)
    if iki: [s.mercek(R, H, x, 0, zb - .05 * u, dm, dis='gri', seg=30) for x in (-R * 1.1, R * 1.1)]
    else: s.mercek(R, H, 0, 0, zb - .05 * u, dm, dis='gri', seg=36)
    [s.xant(g * b[0] * .42, -g * b[1] * .42, zb, .25 * u, .08 * u) for g in (1, -1)]; s.izler([(g * b[0] * .33, b[1] * .36, zt, -30, 25 * g) for g in (1, -1)], .05 * u); s.itici4(b[0] * .4, b[1] * .42, zt, .035 * u); s.kanat(w, l, b[0] / 2, z + b[2] * .15, rot=rot, segs=seg, yoke=yk, cs=w / 13); return s
@tip
def yaogan12(): _jb('', (1.9, 1.9, 1.7), 'altin', .7, 1.0, 1.9, 2.45, .6, 2, z=.4).export('yaogan12')                          # JB-10: Yaogan 12, 21
@tip
def yaogan14(): _jb('', (1.7, 1.8, 2.0), 'cin1_sari', .42, .8, 1.7, 2.55, .6, 3, 15, iki=True).export('yaogan14')                # JB-11: Yaogan 14, 28
@tip
def yaogan26():                                                     # JB-13
    s = V(1.8); s.cyl('cin1_sari', 1.0, 1.7, (0, 0, .5), seg=8); [s.at(rz(22.5 + 45 * i), lambda: s.box('beyaz', (.03, .6, 1.1), (.93, 0, .5), bev=0)) for i in (1, 2, 5, 6)]; s.cyl('altin', .85, .9, (0, 0, -.75), seg=36); s.mercek(.8, .6, 0, 0, -1.15, 'altin', dis='gri', seg=36); s.halka(.6, .18, 1.43); [s.xant(x, y, -.35, .5, .14) for x, y in ((.65, -.65), (-.65, .65))]; s.izler([(.5, .5, 1.35, -30, 25), (-.5, .5, 1.35, -30, -25)], .09); s.kanat(1.8, 2.4, .95, .7, segs=2, yoke=.65, cs=.14); s.export('yaogan26')
@tip
def gaofen11(): _jb('', (1.8, 1.8, 1.4), 'siyahmli', .85, 1.35, 1.8, 2.5, .6, 2, z=.6, dm='siyahmli').export('gaofen11')           # JB-16: büyük açıklıklı optik
@tip
def yaogan3():                                                      # JB-5: L bandı radar uydusu
    s = V(1.8); s.box('altin', (1.5, 1.9, 1.7), (0, 0, .35)); s.halka(.55, .16, 1.28); s.plaka((1.5, 1.9, 1.7), '-y', .7, .5, loc=(0, 0, .35)); s.plaka((1.5, 1.9, 1.7), '+z', .8, .25, dv=.3, loc=(0, 0, .35)); s.sar(6.4, 1.7, -.62, 4, 'anten', .95, .5, t=.1); s.xant(.9, -.6, -.5, .55, .14); s.izler([(.4, .6, 1.2, -30, 25), (-.4, .6, 1.2, -30, -25)], .08); s.kanat(1.5, 2.55, .75, .7, segs=3, yoke=.7, cs=.13); s.export('yaogan3')
@tip
def yaogan10():                                                     # JB-5 (Yaogan 10): GCAT'ta 5 m açıklık
    s = V(1.3); s.box('altin', (1.2, 1.4, 1.2), (0, 0, .25)); s.halka(.45, .14, .92); s.plaka((1.2, 1.4, 1.2), '-y', .7, .5, loc=(0, 0, .25)); s.sar(4.4, 1.15, -.45, 4, 'anten', .7, .35, t=.08); s.xant(.6, -.45, -.36, .4, .1); s.izler([(.3, .4, .85, -30, 25), (-.3, .4, .85, -30, -25)], .06); s.kanat(1.1, 1.5, .6, .5, segs=2, yoke=.38, cs=.1); s.export('yaogan10')
@tip
def yaogan8():                                                      # JB-9: 1200 km yörüngede geniş görüşlü optik keşif
    s = V(1.4); b = (1.3, 1.45, 1.35); s.box('gumus', b, (0, 0, .2)); s.halka(.48, .14, .94); s.plaka(b, '-y', .75, .45, dv=.15, loc=(0, 0, .2)); s.plaka(b, '+y', .75, .7, loc=(0, 0, .2)); s.box('altin', (1.1, 1.2, .2), (0, 0, -.55)); s.mercek(.36, .6, -.12, -.1, -.62, 'altin', dis='koyu', seg=28); [s.mercek(.12, .3, .42, y, -.62, 'siyahmli', (0, a, 0), 16) for y, a in ((-.35, -12), (0, -12), (.35, -12))]; s.xant(-.5, .58, -.5, .35, .11)
    s.izler([(.35, .4, .87, -30, 25), (-.35, .4, .87, -30, -25)], .065); s.kanat(1.25, 1.45, .65, .35, segs=2, yoke=.38, cs=.1); s.export('yaogan8')
def _uclutakim(name, m, ek):                                                                                               # JB-8: üçlü takım hâlinde uçan elektronik dinleme uyduları
    s = V(.55); b = (.5, .5, .55); s.box(m, b); s.plaka(b, '-y', .7, .55); s.plaka(b, '+y', .7, .7, 'gumus'); s.halka(.18, .05, .3); s.box('gri', (.48, .48, .03), (0, 0, -.285)); ek(s); s.izler([(.14, .15, .275, -30, 25)], .028); s.kanat(.5, .2, .25, .16, segs=1, yoke=.05, cs=.05); return s
@tip
def yaogan9(): _uclutakim('', 'altin', lambda s: ([s.lathe('beyaz', [(.05, 0), (.055, -.02), (.015, -.16), (0, -.17)], (x, y, -.3), seg=16) for x in (-.15, .15) for y in (-.15, .15)], s.cubuk(0, 0, -.3, -.2, .01))).export('yaogan9')
@tip
def yaogan31(): _uclutakim('', 'siyahmli', lambda s: ([s.cyl('yama', .065, .03, (.15 * math.cos(a), .15 * math.sin(a), -.31), seg=18) for a in (0, 1.257, 2.513, 3.77, 5.027)], [s.cubuk(x, -x, .275, .2, .008) for x in (-.17, .17)])).export('yaogan31')

# ---- Jilin-1 ailesi ----
@tip
def jilin_video():                                                  # Shipin / Deqing-1 …: 95 kg, gövdeye yapışık hücreler
    s = V(1.0); b = (.95, .75, .55); s.box('koyu', b, (0, 0, .3)); s.bodycells(b, (0, 0, .3), '+z', .07, 'hucre_koyu', .03); s.box('altin', (.55, .6, .35), (0, 0, -.12)); s.mercek(.24, .65, 0, 0, -.28, 'siyahmli', dis='gri', seg=28); s.plaka(b, '-y', .7, .7, 'gumus', loc=(0, 0, .3)); s.plaka(b, '+y', .7, .7, loc=(0, 0, .3)); [s.box('hucre_koyu', (.26, .75, .02), (g * .605, 0, .56), bev=0, uv=6) for g in (1, -1)]; s.xant(.38, -.28, .03, .16, .07); s.izler([(.4, .2, .3, 0, 80), (-.4, .2, .3, 0, -80)], .04); s.export('jilin_video')
@tip
def jilin_guangxue():                                               # Guangxue A: 420 kg, yük ile gövde bütünleşik uzun kovan
    s = V(1.3); s.cyl('siyahmli', .5, .75, (0, 0, .55), seg=8); [s.at(rz(22.5 + 45 * i), lambda: s.box('hucre_koyu', (.02, .33, .65), (.47, 0, .55), bev=0, uv=5)) for i in range(8)]; s.cyl('gumus', .56, .06, (0, 0, .95), seg=8); s.halka(.33, .1, 1.02); s.mercek(.42, 1.1, 0, 0, .18, 'siyahmli', dis='gri', seg=32); [s.box('altin', (.25, .3, .4), (g * .58, 0, -.1)) for g in (1, -1)]; [s.box('hucre_koyu', (.03, .5, .9), (g * .73, 0, .15), bev=0, uv=5) for g in (1, -1)]; [s.rod('metal', (g * .48, 0, .35), (g * .73, 0, .4), .025) for g in (1, -1)]
    s.xant(0, -.5, .2, .3, .1); s.box('gri', (.12, .2, .1), (0, -.5, .24)); s.izler([(.3, .25, .97, -30, 25), (-.3, .25, .97, -30, -25)], .05); s.export('jilin_guangxue')
@tip
def jilin_gf02():                                                   # Lingye (03) ve Gaofen 02: tek kanatlı 0,5 m sınıfı
    s = V(.9); b = (.75, .7, .5); s.box('siyahmli', b, (0, 0, .25)); s.plaka(b, '-y', .7, .7, loc=(0, 0, .25)); s.plaka(b, '+y', .7, .7, 'gumus', loc=(0, 0, .25)); s.cyl('gumus', .32, .06, (0, 0, -.02), seg=28); s.mercek(.28, .6, 0, 0, -.03, 'siyahmli', dis='gri', seg=30); s.halka(.24, .06, .54); s.xant(.28, -.26, 0, .16, .06); s.izler([(.25, .22, .5, -30, 25), (.25, -.22, .5, 30, 25)], .04)
    s.array(.85, 1.95, (-.37, 0, .4), -1, segs=3, yoke=.25, cs=.07, cell='hucre_koyu'); s.export('jilin_gf02')
@tip
def jilin_kuanfu01():                                               # Kuanfu-01 / Neimenggu 1: 1250 kg, geniş taramalı eksen dışı büyük teleskop
    s = V(1.4); b = (1.25, 1.75, .8); s.box('cin1_sari', b, (0, 0, .45)); s.bodycells(b, (0, 0, .45), '+x-x', .1, 'hucre_koyu', .05); s.box('hucre_koyu', (1.2, 1.7, .02), (0, 0, .865), bev=0, uv=3); s.box('siyahmli', (1.05, 1.5, .65), (0, 0, -.27)); s.box('cam', (.85, .5, .03), (0, -.35, -.6), bev=0); [s.box('siyahmli', (.95, .03, .28), (0, y, -.72)) for y in (-.62, -.08)]; [s.box('siyahmli', (.03, .55, .28), (g * .46, -.35, -.72)) for g in (1, -1)]
    s.plaka(b, '-y', .7, .7, loc=(0, 0, .45)); s.plaka(b, '+y', .7, .7, loc=(0, 0, .45)); s.xant(.52, .75, .05, .75, .12); s.xant(-.52, .75, .05, .75, .12); s.izler([(.5, -.8, .7, 60, 25), (-.5, -.8, .7, 60, -25)], .06); s.export('jilin_kuanfu01')
@tip
def jilin_gf03d():                                                  # Gaofen 03D: 42 kg; düz hücre levhası arkasında küçük teleskop
    s = V(.9); s.box('karbon', (1.0, 1.45, .035), (0, 0, .3)); [s.box('hucre_koyu', (.94, .45, .012), (0, (i - 1) * .475, .324), bev=0, uv=7) for i in range(3)]; s.box('gri', (.45, .5, .22), (0, 0, .17)); s.box('altin', (.38, .4, .1), (0, 0, .02)); s.mercek(.14, .42, 0, 0, -.02, 'siyahmli', dis='gri', seg=24); [s.box('koyu', (.16, .3, .1), (0, g * .42, .23)) for g in (1, -1)]; [s.rod('metal', (g * .2, h * .2, .2), (g * .45, h * .62, .28), .01) for g in (1, -1) for h in (1, -1)]; s.box('beyaz', (.1, .1, .02), (.13, .15, -.04)); s.tracker((.22, 0, .12), .03, (0, 100, 0)); s.export('jilin_gf03d')
@tip
def jilin_kf02b():                                                  # Kuanfu-02B: 230 kg, iki kanat
    s = V(.55); b = (.48, .5, .4); s.box('siyahmli', b, (0, 0, .12)); s.box('gumus', (.44, .46, .3), (0, 0, -.2)); s.box('cam', (.34, .22, .02), (0, -.06, -.355), bev=0); [s.box('siyahmli', (.38, .015, .12), (0, y, -.4), bev=0) for y in (-.18, .06)]; [s.box('siyahmli', (.015, .24, .12), (g * .19, -.06, -.4), bev=0) for g in (1, -1)]; s.plaka(b, '-y', .7, .7, loc=(0, 0, .12)); s.halka(.16, .04, .34); s.xant(.17, .19, -.35, .08, .04); s.izler([(.14, .15, .32, -30, 25), (-.14, .15, .32, -30, -25)], .025); s.kanat(.55, .43, .24, .24, segs=2, yoke=.08, cs=.05, cell='hucre_koyu'); s.export('jilin_kf02b')
@tip
def jilin_gf04():                                                   # TEE-01B (Jilin-1 Gaofen 04 tasarımı)
    s = V(.8); s.box('karbon', (.98, .9, .04), (0, 0, .42)); s.box('hucre_koyu', (.94, .86, .012), (0, 0, .447), bev=0, uv=6); s.box('siyahmli', (.55, .55, .34), (0, 0, .23)); s.box('gumus', (.02, .4, .25), (.285, 0, .23), bev=0); s.box('beyaz', (.4, .02, .25), (0, -.285, .23), bev=0); s.cyl('gumus', .24, .05, (0, 0, .04), seg=26); s.mercek(.21, .52, 0, 0, .02, 'siyahmli', dis='gri', seg=28); s.xant(.2, -.2, .06, .14, .05); s.tracker((-.27, .1, .2), .035, (0, -100, 0)); s.export('jilin_gf04')
@tip
def jtsy():
    s = V(.7); b = (.6, .98, .45); s.box('altin', b); s.bodycells(b, faces='+z+x-x', cs=.06, cell='hucre'); s.plaka(b, '-y', .7, .7); s.box('gumus', (.55, .9, .03), (0, 0, -.235)); s.mercek(.13, .14, 0, -.22, -.24, 'siyahmli', dis='gri'); s.box('beyaz', (.28, .28, .03), (0, .2, -.26)); s.xant(.2, .4, -.24, .08, .04); s.cubuk(-.22, .4, -.24, -.14, .01); s.tracker((.1, .49, .1), .035, (-80, 0, 0)); s.export('jtsy')
@tip
def jiguang():                                                      # Jiguang Xingzuo 01 / 02: lazer bağlantı deneme çifti
    s = V(1.2); b = (1.3, 1.9, .55); s.box('gumus', b); s.plaka(b, '+z', .8, .8); s.box('siyahmli', (1.1, .7, .1), (0, .45, -.3)); [s.at(tr(x, -.6, -.27), lambda: (s.cyl('gri', .14, .12, (0, 0, -.05), seg=20), s.sphere('gumus', .15, (0, 0, -.2), 18), s.cyl('koyu', .1, .1, (0, -.09, -.29), (45, 0, 0), seg=18))) for x in (-.35, .35)]; s.xant(.4, .5, -.33, .1, .08); s.izler([(.4, .7, .27, -25, 25), (-.4, .7, .27, -25, -25)], .05); s.array(1.7, 3.3, (.65, 0, .15), 1, segs=4, yoke=.42, cs=.11); s.export('jiguang')
@tip
def ks1q():                                                         # KS-1Q: üst kademeye bağlı kalan küçük deney uydusu
    s = V(.9); s.cyl('gri', .72, .8, (0, 0, -.1), seg=36); [s.tube('metal', .74, .05, (0, 0, z), seg=36) for z in (-.48, .28)]; s.lathe('altin', [(.7, .3), (.5, .42), (0, .45)], seg=32); s.lathe('koyu', [(.15, -.5), (.35, -.85), (.32, -.85), (.1, -.52), (0, -.5)], seg=22); s.box('koyu', (.12, .12, .2), (0, 0, .52)); s.bodycells((.12, .12, .2), (0, 0, .52), cs=.03); [s.rod('metal', (0, 0, .62), (.12 * math.cos(a), .12 * math.sin(a), .64), .002) for a in (0, 1.57, 3.14, 4.71)]; s.export('ks1q')
@tip
def taiji1():                                                       # Taiji-1: kütleçekim dalgası teknoloji denemesi, mikronewton iticiler
    s = V(.8); b = (.65, .7, .62); s.box('altin', b); s.plaka(b, '-y', .75, .6); s.plaka(b, '+y', .75, .75, 'gumus'); s.box('gumus', (.4, .4, .16), (0, 0, .38)); s.halka(.22, .05, -.33); [s.at(tr(x, -.35, z) @ rx(90), lambda: s.lathe('koyu', [(.035, 0), (.035, .05), (.02, .05), (0, .03)], seg=12)) for x in (-.2, .2) for z in (-.2, .2)]; s.cubuk(.22, .25, .31, .16, .01); s.izler([(-.24, .24, .31, -25, -25)], .03); s.kanat(.7, .55, .32, .1, segs=1, yoke=.13, cs=.06); s.export('taiji1')
@tip
def lingqiao():                                                     # Lingqiao: 135 kg, haberleşme denemesi
    s = V(.9); b = (.85, .8, .85); s.box('altin', b); s.bodycells(b, faces='+x-x+y', cs=.07); s.plaka(b, '-y', .7, .7); s.halka(.3, .08, .46); s.box('gri', (.8, .75, .04), (0, 0, -.44)); s.dish(.28, (-.1, 0, -.52), (180, 0, 0), seg=26); s.cyl('beyaz', .05, .16, (.3, -.25, -.54), r2=.035, seg=14); s.cyl('beyaz', .05, .16, (.3, .25, -.54), r2=.035, seg=14); [s.rod('metal', (g * .4, .35, .42), (g * .95, .5, .75), .007) for g in (1, -1)]; s.export('lingqiao')
@tip
def lutan1():                                                       # LuTan-1 (LT-1A/B): L bandı InSAR; kutu gövde, dört kanat (GCAT)
    s = V(1.9); b = (1.7, 2.0, 1.7); s.box('altin', b, (0, 0, .4)); s.halka(.6, .16, 1.33); s.plaka(b, '-y', .7, .5, loc=(0, 0, .4)); s.plaka(b, '+y', .7, .5, loc=(0, 0, .4)); s.sar(9.6, 2.6, -.68, 7, 'beyaz', 1.0, .7, t=.12); s.xant(1.0, 0, -.7, .4, .14); s.izler([(.4, .5, 1.25, -30, 25), (-.4, .5, 1.25, -30, -25)], .09)
    for g in (1, -1): s.kanat(1.1, 3.4, .85, 1.0, g * .68, segs=3, yoke=.7, cs=.1)
    s.export('lutan1')
@tip
def xiguang4():                                                     # Xiguang 4-01 (MN100)
    s = V(1.1); b = (.8, 1.0, .75); s.box('gumus', b, (0, 0, .5)); s.plaka(b, '-y', .7, .6, loc=(0, 0, .5)); s.plaka(b, '+y', .7, .6, 'siyahmli', loc=(0, 0, .5)); s.box('altin', (.7, .85, .25), (0, 0, 0)); s.mercek(.3, 1.6, 0, 0, -.1, 'siyahmli', dis='gri', seg=28); s.halka(.28, .08, .92); s.xant(.32, -.4, .12, .3, .07); s.izler([(.25, .35, .87, -30, 25), (-.25, .35, .87, -30, -25)], .045); s.kanat(1.0, 2.75, .4, .65, segs=4, yoke=.35, cs=.08); s.export('xiguang4')
def _mn200(name, m, R, l, w, seg):                                  # MN200: kutu + silindir gövde
    s = V(1.0); s.box(m, (.9, .9, .55), (0, 0, .4)); s.cyl('gumus', .46, .3, (0, 0, 0), seg=32); s.mercek(R, .6, 0, 0, -.13, 'siyahmli', dis='gri', seg=30); s.plaka((.9, .9, .55), '-y', .7, .65, loc=(0, 0, .4)); s.plaka((.9, .9, .55), '+y', .7, .65, loc=(0, 0, .4)); s.halka(.32, .08, .71); s.xant(.38, -.38, .13, .3, .07); s.izler([(.3, .3, .67, -30, 25), (-.3, .3, .67, -30, -25)], .045); s.kanat(w, l, .45, .5, segs=seg, yoke=2.05 - l, cs=.08); return s
@tip
def taijing3(): _mn200('', 'altin', .36, 1.75, 1.0, 2).export('taijing3')
@tip
def taijing3b():                                                    # Taijing-3 04: 350 kg sürümü
    s = _mn200('', 'siyahmli', .42, 1.8, 1.15, 3); s.box('altin', (.25, .3, .3), (0, .55, 0)); s.mercek(.09, .2, 0, .55, -.12, 'gri', seg=16); s.export('taijing3b')
@tip
def taijing4():                                                     # Taijing-4 03: Ku bandı düz radar; anten 3,6 × 0,6 m, beş panel
    s = V(1.0); b = (.62, 2.1, .32); s.box('altin', b, (0, 0, .2)); s.plaka(b, '+z', .8, .5, dv=.2, loc=(0, 0, .2)); s.sar(3.6, .6, 0, 5, 'beyaz', 0, t=.06); [s.rod('metal', (x, g * 1.03, .3), (x, g * 1.55, .03), .012) for x in (-.22, .22) for g in (1, -1)]; s.box('siyahmli', (.45, .5, .2), (0, -.6, .45)); s.izler([(.15, .3, .37, 0, 30), (-.15, .3, .37, 0, -30)], .04); s.xant(.38, .5, .15, .3, .06); s.box('gri', (.12, .1, .08), (.35, .5, .17))
    s.kanat(.95, 2.2, .31, .28, segs=2, yoke=.45, cs=.08); s.at(tr(0, 1.05, .3) @ rz(90), lambda: s.array(.6, 1.0, (0, 0, .06), 1, segs=1, yoke=.15, cs=.06)); s.export('taijing4')
@tip
def xingchi1():                                                     # Xingchi-1 02 (MN35)
    s = V(.32); b = (.3, .32, .28); s.box('altin', b); s.plaka(b, '-y', .75, .7, 'gumus'); s.plaka(b, '+y', .75, .7); s.box('gri', (.27, .28, .02), (0, 0, -.15)); s.mercek(.06, .08, -.05, 0, -.155, 'siyahmli', seg=18); s.cyl('beyaz', .035, .05, (.08, .06, -.18), seg=14); s.tracker((.07, .07, .14), .018, (-25, 25, 0)); s.kanat(.32, .3, .15, .1, segs=1, yoke=.045, cs=.045); s.export('xingchi1')
@tip
def tianyan16():                                                    # Tianyan-16 (MN50)
    s = V(.9); b = (.75, .8, .6); s.box('gumus', b, (0, 0, .15)); s.plaka(b, '-y', .7, .65, loc=(0, 0, .15)); s.plaka(b, '+y', .7, .65, 'siyahmli', loc=(0, 0, .15)); s.mercek(.26, .55, 0, 0, -.14, 'siyahmli', dis='gri', seg=28); s.halka(.26, .06, .48); s.xant(.29, -.3, -.15, .2, .06); s.izler([(.22, .28, .45, -30, 25)], .04); s.kanat(.85, 2.3, .37, .3, segs=3, yoke=.32, cs=.07); s.export('tianyan16')
@tip
def taijing2():                                                     # Taijing-2 04 (MN50, üç kanat)
    s = V(.9); b = (.7, .7, .6); s.box('altin', b, (0, 0, .15)); s.plaka(b, '-y', .7, .65, loc=(0, 0, .15)); s.box('gumus', (.6, .6, .12), (0, 0, -.2)); [s.mercek(.14, .35, x, 0, -.24, 'siyahmli', dis='gri', seg=22) for x in (-.16, .16)]; s.xant(0, -.27, -.25, .2, .06); s.halka(.24, .06, .48); s.izler([(.22, -.24, .45, 30, 25)], .04); s.kanat(.75, 2.3, .35, .3, segs=3, yoke=.35, cs=.065); s.at(rz(90), lambda: s.array(.7, 1.5, (.35, 0, .3), 1, segs=2, yoke=.25, cs=.065)); s.export('taijing2')
@tip
def naxing3a():
    s = V(.36); b = (.36, .36, .36); s.box('metal', b); s.bodycells(b, faces='+x-x+y-y+z', cs=.045); s.box('altin', (.32, .32, .015), (0, 0, -.185)); s.box('beyaz', (.12, .12, .015), (.07, .05, -.197)); s.mercek(.035, .05, -.08, -.06, -.19, 'koyu', seg=16); [s.rod('metal', (g * .16, -.16, -.18), (g * .2, -.2, -.3), .002) for g in (1, -1)]; s.export('naxing3a')
@tip
def ningxia1():                                                     # Ningxia-1 / Zhongzi 02: radyo sinyali izleme beşlileri
    s = V(.5); b = (.42, .5, .3); s.box('altin', b); s.plaka(b, '-y', .75, .7); s.plaka(b, '+y', .75, .7, 'siyahmli'); s.box('gri', (.4, .48, .02), (0, 0, -.16)); [s.lathe('beyaz', [(.045, 0), (.05, -.015), (.012, -.12), (0, -.125)], (x, y, -.17), seg=14) for x in (-.13, .13) for y in (-.16, .16)]; s.box('yama', (.1, .1, .015), (0, 0, -.175)); s.cyl('beyaz', .03, .02, (.08, .1, .16), seg=14); s.izler([(-.1, .12, .15, -25, -25)], .025); s.kanat(.46, .23, .21, .1, segs=1, yoke=.05, cs=.05); s.export('ningxia1')
@tip
def ohs1():                                                         # Zhuhai-1 hiperspektral (OHS)
    s = V(.6); b = (.44, .5, .62); s.box('siyahmli', b, (0, 0, .14)); s.bodycells(b, (0, 0, .14), '+y-y', .06, 'hucre_koyu'); s.plaka(b, '+x', .7, .6, loc=(0, 0, .14)); s.plaka(b, '-x', .7, .6, loc=(0, 0, .14)); s.box('altin', (.4, .45, .08), (0, 0, -.2)); s.mercek(.16, .3, 0, 0, -.22, 'siyahmli', dis='gri', seg=26); s.box('hucre_koyu', (.42, .48, .012), (0, 0, .457), bev=0, uv=8); s.xant(.15, -.18, -.24, .06, .035); s.izler([(-.22, .1, .3, 0, -80)], .03); s.export('ohs1')
@tip
def ovs2():                                                         # Zhuhai-1 video (OVS)
    s = V(.6); b = (.5, .5, .5); s.box('altin', b, (0, 0, .2)); s.bodycells(b, (0, 0, .2), '+x-x+y+z', .06); s.plaka(b, '-y', .7, .7, loc=(0, 0, .2)); s.cyl('gumus', .21, .06, (0, 0, -.08), seg=26); s.mercek(.18, .45, 0, 0, -.1, 'siyahmli', dis='gri', seg=28, kapak=0); s.xant(.2, .2, -.05, .08, .035); s.tracker((.12, -.26, .3), .03, (80, 0, 0)); s.cubuk(-.18, .18, .46, .08, .008); s.export('ovs2')
