# lookstar19 uydu tasarımları, grup: kucuk3. tools/uydu_tipleri.py tarafından çalıştırılır (S, tip, math, Matrix … oradan gelir).
MATS['kucuk3_ten'] = ((0.66, 0.53, 0.36), 0.15, 0.55, None)              # iridit kaplı alüminyum (PUNCH gövdesi)
MATS['kucuk3_kizil'] = ((0.62, 0.30, 0.08), 0.2, 0.55, None)             # bakır-turuncu levha
MATS['kucuk3_ak'] = ((0.90, 0.90, 0.88), 0.0, 0.7, None)                 # düz beyaz boya
MATS['kucuk3_kahve'] = ((0.20, 0.10, 0.07), 0.3, 0.45, 'foil')           # koyu bakır folyo

def _yer(s, loc, rot=(0, 0, 0)):                                         # yerel çerçeve; eski çerçeveyi döndürür
    T = s.M; s.M = T @ Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4(); return T
def _cok(n, r, a0=0): return [(r * math.cos(math.radians(a0) + 2 * math.pi * i / n), r * math.sin(math.radians(a0) + 2 * math.pi * i / n)) for i in range(n)]
def _yuz(s, m, n, ap, w, h, z=0, a0=0, only=None, t=.006, cs=.05):         # çokgen gövdenin yan yüzlerine levha (ap: merkez-yüz uzaklığı)
    for i in range(n):
        if only is None or i in only: a = math.radians(a0) + 2 * math.pi * i / n; s.box(m, (t, w, h), ((ap + t / 2) * math.cos(a), (ap + t / 2) * math.sin(a), z), (0, 0, math.degrees(a)), bev=0, uv=1 / (cs * 2))
def _tel(s, r, L, loc, rot=(180, 0, 0), m='koyu', ic=True):                 # teleskop: ağzı yerel +Z, tabanı loc'ta
    T = _yer(s, loc, rot); s.tube(m, r, L, (0, 0, L / 2), th=.07, seg=28); s.cyl('cam', r * .93, L * .06, (0, 0, L * .1), seg=28)
    if ic:
        s.cyl('koyu', r * .32, L * .12, (0, 0, L * .8), seg=14)
        for k in range(3): a = k * 2.0944; s.rod('koyu', (r * .3 * math.cos(a), r * .3 * math.sin(a), L * .8), (r * .95 * math.cos(a), r * .95 * math.sin(a), L * .8), r * .03, 4)
    s.M = T
def _boru(s, m, r, L, loc, rot=(0, 0, 0), dolgu='koyu'):                     # ağzı koyu kısa silindir (algılayıcı, mercek)
    T = _yer(s, loc, rot); s.cyl(m, r, L, (0, 0, L / 2), seg=16); s.cyl(dolgu, r * .8, L * .04, (0, 0, L * 1.01), seg=16); s.M = T
def _izgara(s, m, nx, ny, w, h, boy, loc, rot=(0, 0, 0)):                      # düzlemde kare anten elemanları
    T = _yer(s, loc, rot)
    for i in range(nx):
        for j in range(ny): s.box(m, (boy, boy, boy * .12), (((i + .5) / nx - .5) * w, ((j + .5) / ny - .5) * h, 0), bev=0)
    s.M = T

# ==== 1. resme bakılarak çizilenler ====
@tip
def xona_pulsar():                                                   # altın folyolu gövde, nadir levhada L bandı dizisi, başucu kenarından açılan iki panel
    s = S(.4); s.box('altin', (.6, 1.0, .62)); s.box('metal', (.62, 1.02, .02), (0, 0, -.32)); s.box('koyu', (.46, .46, .03), (0, .2, -.345))
    for i in range(-1, 2):
        for j in range(-1, 2):
            if i or j: s.box('anten', (.075, .075, .012), (i * .14, .2 + j * .14, -.366), bev=0)
    s.patches(3, 3, .1, .1, (0, .2, -.366), .013, 'anten', 8, .012)
    [s.box('koyu', (.06, .09, .035), (x, -.42, -.345)) for x in (-.24, .24)]; s.cyl('beyaz', .04, .04, (0, -.25, -.345), seg=16)
    [_boru(s, 'gri', .04, .05, (x * .3, -.02, -.02), (0, x * 90, 0)) for x in (-1, 1)]; s.box('gri', (.12, .05, .12), (0, -.52, 0)); _boru(s, 'gri', .035, .06, (0, -.54, 0), (90, 0, 0)); [s.box('koyu', (.03, .09, .05), (x, .1, .24)) for x in (-.31, .31)]
    [s.tracker((x, .3, .31), .03, (20, x * 90, 0)) for x in (-.15, .15)]; s.thruster((0, -.2, .31), .035)
    s.wings(.96, .6, .3, .31, segs=1, cs=.06, back='gri', cell='hucre_koyu'); s.export('xona_pulsar')
@tip
def gnomes():                                                        # PlanetiQ: ön ve arkada dik radyo örtülme anteni, geride tek büyük panel
    s = S(.2); s.box('beyaz', (.3, .3, .26)); s.box('kucuk3_kizil', (.28, .28, .012), (0, 0, .135)); s.tube('metal', .085, .03, (0, 0, .155), th=.18, seg=28); s.box('kucuk3_kizil', (.2, .01, .18), (0, -.15, 0))
    for y in (-.16, .16):
        s.box('kucuk3_kizil', (.17, .014, .56), (-.05, y, .13)); T = _yer(s, (-.05, y * 1.05, .13), (90 if y < 0 else -90, 0, 0)); s.grid('kucuk3_ten', 2, 7, .16, .55, (0, 0, .004), .006); _izgara(s, 'yama', 2, 7, .16, .55, .055, (0, 0, .002)); s.M = T
    [s.box('koyu', (.012, .05, .05), (-.155, y, z)) for y in (-.08, .08) for z in (-.07, .05)]; s.box('koyu', (.08, .08, .02), (0, 0, -.135)); s.cyl('anten', .03, .05, (.09, .08, -.15), seg=12)
    s.tracker((-.1, -.09, .13), .018, (30, 0, 0)); s.box('gri', (.03, .1, .04), (.16, 0, .13)); T = _yer(s, (.16, 0, .15), (0, -62, 0)); s.array(.5, .5, (0, 0, 0), segs=1, cs=.045, back='gri', yoke=.05); s.M = T; s.export('gnomes')
def _punch(name, nfi):                                               # +X Güneş yönü; panel Güneş'e dik, iki bölme aşağı sarkar
    s = S(.35); s.box('kucuk3_ten', (.62, .5, .12), (-.12, 0, 0)); s.prism('kucuk3_ten', [(-.16, -.3), (.1, -.3), (.16, -.18), (.16, .18), (.1, .3), (-.16, .3), (-.23, .15), (-.23, -.15)], .15, (-.6, 0, 0)); s.box('gri', (.3, .4, .02), (-.2, 0, -.07))
    s.tube('koyu', .15, .03, (-.2, 0, -.09), th=.14); [s.box('beyaz', (.07, .07, .012), (-.52, y, -.085)) for y in (-.1, .1)]
    s.prism('koyu', [(-.17, -.2), (-.09, -.3), (.09, -.3), (.17, -.2), (.17, .2), (.09, .3), (-.09, .3), (-.17, .2)], .014, (.21, 0, .03), (0, 90, 0))
    s.prism('hucre', [(-.16, -.19), (-.085, -.285), (.085, -.285), (.16, -.19), (.16, .19), (.085, .285), (-.085, .285), (-.16, .19)], .012, (.218, 0, .03), (0, 90, 0))
    for z in (-.4, -.9 if not nfi else -.92): s.box('karbon', (.012, .52, .48), (.21, 0, z), bev=0); s.box('hucre', (.006, .5, .46), (.219, 0, z), bev=0, uv=10); [s.box('metal', (.02, .05, .05), (.205, y, z + .25), bev=0) for y in (-.18, .18)]
    [s.tracker((-.66, y, .07), .028, (0, -35, y * 200)) for y in (-.2, .2)]; s.rod('gri', (-.5, .27, .07), (-.5, .27, .17), .008); s.box('beyaz', (.11, .11, .012), (-.5, .27, .18))
    if nfi:
        T = _yer(s, (-.36, -.03, .17), (0, 90, 0)); s.cyl('koyu', .07, .2, (0, 0, .1)); s.cyl('koyu', .055, .22, (0, 0, .3)); s.tube('koyu', .078, .2, (0, 0, .5)); [s.tube('gri', .08, .012, (0, 0, z)) for z in (.02, .2, .42)]; s.tube('metal', .085, .02, (0, 0, .6), th=.25); s.cyl('cam', .03, .01, (0, 0, .59)); s.M = T
        [s.box('gri', (.03, .12, .06), (x, -.03, .08)) for x in (-.3, -.02)]; s.box('gri', (.14, .16, .12), (-.52, -.08, .13))
    else:                                                            # geniş alan kamerası: derin, basamaklı parasoleyler
        s.box('kucuk3_ten', (.56, .56, .02), (-.14, 0, .15)); s.box('koyu', (.5, .5, .1), (-.14, 0, .1))
        for i in range(6): s.box('gri' if i % 2 else 'koyu', (.012, .54 - i * .05, .07 - i * .008), (.12 - i * .055, 0, .19 - i * .002), bev=0)
        s.box('koyu', (.2, .24, .02), (-.33, 0, .17)); s.cyl('cam', .035, .02, (-.3, 0, .185)); s.box('gri', (.12, .2, .1), (-.55, 0, .12))
    s.export(name)
@tip
def punch_wfi(): _punch('punch_wfi', False)
@tip
def punch_nfi(): _punch('punch_nfi', True)
@tip
def popacs():                                                        # beyaz boyalı içi boş alüminyum küre, 10 cm
    s = S(.1); s.sphere('kucuk3_ak', .05, seg=40); s.tube('beyaz', .0503, .0006, seg=48, th=.01); s.export('popacs')
@tip
def eos_sat1():                                                      # beşgen kesit; iki geniş yüz hücre kaplı, nadirde yan yana iki kamera (320 × 930 mm)
    s = S(.5); s.M = Matrix.Rotation(math.pi, 4, 'Z'); P = [(0, .47), (.52, -.02), (.34, -.4), (-.34, -.4), (-.52, -.02)]; s.prism('altin', P, .96)
    for g in (1, -1):
        a = math.atan2(.52, .49) if g > 0 else math.pi - math.atan2(.52, .49); T = _yer(s, (g * .26, .225, 0), (0, 0, math.degrees(a))); s.box('kucuk3_ten', (.016, .72, 1.0), (.008, 0, 0)); [s.box('hucre_koyu', (.006, .66, .165), (.019, 0, (i - 2) * .19), bev=0, uv=9) for i in range(5)]; s.M = T
    [_tel(s, .16, .5, (x, -.14, -.06)) for x in (-.18, .18)]; [s.tube('altin', .175, .04, (x, -.14, -.5), th=.09) for x in (-.18, .18)]
    [s.cyl('beyaz', .025, .05, (x, y, -.5), seg=10) for x, y in ((.5, -.02), (-.5, -.02), (0, .42), (.3, -.38))]; [_boru(s, 'kucuk3_kizil', .03, .06, (x, -.35, -.48), (180, 0, 0)) for x in (-.06, .04)]
    s.cyl('gumus', .2, .03, (0, -.05, .49), seg=28); s.thruster((0, -.05, .5), .05); s.tracker((.2, -.25, .48), .04, (30, 0, 0)); s.box('koyu', (.22, .02, .3), (0, -.405, .1)); s.export('eos_sat1')
@tip
def skysat_ab():                                                     # 60 × 60 × 80 cm; yan yüzlerde üçer sıra hücre, nadirde teleskop, kenardan açılan levhada X bandı çanağı
    s = S(.35); s.box('metal', (.58, .58, .78)); [s.rod('metal', (x, y, -.4), (x, y, .4), .012) for x in (-.29, .29) for y in (-.29, .29)]
    for k in range(4): [s.box('hucre', (.008, .5, .23), (.293 * math.cos(k * math.pi / 2), .293 * math.sin(k * math.pi / 2), (i - 1) * .255), (0, 0, k * 90), bev=0, uv=9) for i in range(3)]
    s.box('gri', (.6, .6, .02), (0, 0, -.4)); s.lathe('metal', [(.24, -.405), (.25, -.45), (.22, -.45), (.19, -.41), (.19, -.3), (0, -.3)], seg=36); s.cyl('cam', .185, .01, (0, 0, -.31), seg=32); s.cyl('beyaz', .045, .03, (0, 0, -.37), seg=16); [s.rod('koyu', (.04 * math.cos(a), .04 * math.sin(a), -.38), (.19 * math.cos(a), .19 * math.sin(a), -.42), .006) for a in (0, 2.09, 4.19)]
    [s.box('koyu', (.07, .05, .02), (x, y, -.42)) for x, y in ((-.27, .27), (-.27, -.27))]; s.box('gri', (.36, .3, .015), (.47, 0, -.4)); s.dish(.2, (.5, 0, -.43), (180, 0, 0), m='gri', fd=.5)
    [s.rod('metal', (.36, y, -.42), (.5, 0, -.68), .008) for y in (-.09, .09)]; [s.box('kucuk3_kizil', (.06, .06, .03), (x, .2, .41)) for x in (-.18, .18)]; s.tracker((-.15, -.1, .39), .035, (25, 0, 0)); s.cyl('beyaz', .025, .08, (.2, -.2, .43), seg=12); s.export('skysat_ab')
@tip
def forte():                                                         # sekizgen, ucu daralan gövde; nadire uzanan 10 m sınıfı çapraz log-periyodik anten
    s = S(1); s.M = Matrix.Translation((0, 0, 4.2)); s.cyl('gri', .52, 1.15, (0, 0, .0), seg=8); s.lathe('gri', [(.52, .57), (.27, 1.5), (0, 1.5)], seg=8); s.cyl('beyaz', .28, .03, (0, 0, 1.51), seg=8)
    _yuz(s, 'hucre', 8, .481, .36, .52, -.3, 22.5, cs=.06); _yuz(s, 'hucre', 8, .481, .36, .52, .28, 22.5, cs=.06)
    for i in range(8): a = math.radians(22.5 + 45 * i); T = _yer(s, (.366 * math.cos(a), .366 * math.sin(a), 1.035), (0, 0, math.degrees(a))); s.box('hucre', (.012, .27, .88), (.008, 0, 0), (0, -13.8, 0), bev=0, uv=8); s.M = T
    _boru(s, 'beyaz', .1, .05, (.485 * math.cos(.393), .485 * math.sin(.393), -.02), (0, 90, 22.5)); s.tube('metal', .3, .1, (0, 0, -.62)); z0, L = -.65, 8.9; R = .13
    for k in range(3): a = k * 2.0944; s.rod('kucuk3_kizil', (R * math.cos(a), R * math.sin(a), z0), (R * math.cos(a), R * math.sin(a), z0 - L), .012, 5)
    for i in range(26): a, b, z = i * 2.0944, (i + 1) * 2.0944, z0 - L * i / 26; s.rod('kucuk3_kizil', (R * math.cos(a), R * math.sin(a), z), (R * math.cos(b), R * math.sin(b), z - L / 26), .007, 4)
    z, h = z0 - .5, 2.35
    for i in range(10): s.tube('gri', .19, .09, (0, 0, z), th=.12, seg=20); [s.rod('kucuk3_kizil', (-h * c, -h * d, z), (h * c, h * d, z), .013, 5) for c, d in ((1, 0), (0, 1))]; z -= 1.42 * .86 ** i; h *= .84
    s.tube('beyaz', .2, .1, (0, 0, z0 - L), th=.12); s.M = Matrix.Identity(4); s.export('forte')
@tip
def fastsat():                                                       # altın folyolu kutu, yüzlerde 2 × 3 hücre levhası; nadirde bilim aletleri
    s = S(.35); s.box('altin', (.6, .7, .96))
    for k, (w, ap) in enumerate(((.7, .3), (.6, .35), (.7, .3), (.6, .35))):
        for i in range(2):
            for j in range(3):
                if k == 3 and i == 0 and j == 2: continue
                a = k * math.pi / 2; T = _yer(s, (0, 0, 0), (0, 0, k * 90)); s.box('hucre_koyu', (.014, w * .41, .26), (ap + .01, (i - .5) * w * .46, (j - 1) * .3), bev=0, uv=9); s.M = T
    s.box('altin', (.66, .76, .03), (0, 0, -.48)); s.cyl('gumus', .1, .2, (.18, -.2, -.59)); s.tube('koyu', .115, .03, (.18, -.2, -.62)); s.cyl('metal', .1, .01, (.18, -.2, -.695)); [s.cyl('gumus', .04, .14, (x, y, -.56), seg=14) for x, y in ((-.05, -.24), (.02, .02))]
    s.box('kucuk3_kizil', (.12, .16, .08), (-.08, -.1, -.6), (20, 0, 15)); s.box('beyaz', (.12, .1, .01), (-.22, -.16, -.7)); s.rod('altin', (-.22, -.16, -.49), (-.22, -.16, -.7), .012); s.rod('metal', (-.25, .2, -.55), (-.25, .9, -.55), .004); s.rod('gri', (-.25, .28, -.49), (-.25, .28, -.55), .012)
    s.cyl('altin', .05, .14, (-.14, -.38, .36), seg=14); s.box('koyu', (.13, .07, .26), (-.02, -.385, .34))
    s.tracker((.1, .1, .48), .03, (20, 0, 0)); [s.rod('metal', (x, .3, .48), (x * 1.5, .5, .8), .004) for x in (-.25, .25)]; s.export('fastsat')
@tip
def iris_smex():                                                     # +Z Güneş: kısa silindir gövdeden çıkan 20 cm mor ötesi teleskop, iki 0,6 × 1,3 m panel
    s = S(.6); s.cyl('kucuk3_ten', .5, .42, (0, 0, -.85), seg=12); s.tube('metal', .52, .05, (0, 0, -1.07), seg=36); s.cyl('gri', .5, .02, (0, 0, -.63), seg=12); _yuz(s, 'koyu', 12, .485, .2, .3, -.85, 15, cs=.05)
    s.box('gumus', (.36, .34, .3), (0, 0, -.48)); s.lathe('metal', [(.17, -.35), (.15, -.12), (.15, -.05)], seg=24); s.cyl('koyu', .125, 1.0, (0, 0, .42), seg=28); [s.tube('kucuk3_ten' if z == .3 else 'gri', .14, .04, (0, 0, z)) for z in (.0, .3, .62)]; s.lathe('gri', [(.14, .85), (.2, .92), (.2, .97), (0, .97)], seg=24)
    s.cyl('kucuk3_ten', .19, .03, (0, 0, 1.0), seg=24); s.cyl('cam', .1, .012, (0, 0, 1.02)); s.box('gri', (.06, .05, .04), (.17, .17, .95)); s.cyl('koyu', .035, .75, (0, .2, .3), seg=14); s.cyl('cam', .03, .01, (0, .2, .68), seg=14); [s.box('gri', (.05, .12, .04), (0, .15, z)) for z in (.02, .5)]
    s.box('gumus', (.3, .24, .26), (0, .36, -.5)); [s.rod('koyu', (x, y, -.62), (x * .4, y * .4, .3), .015) for x, y in ((.33, -.25), (-.33, -.25), (.3, .3), (-.3, .3))]; s.box('kucuk3_ten', (.1, .1, .1), (.3, .28, -.57)); s.box('kucuk3_ten', (.12, .07, .06), (.0, -.14, .32)); [s.tracker((x, -.3, -.63), .045, (25, 0, 0)) for x in (-.1, .12)]; _boru(s, 'beyaz', .05, .1, (0, .5, -.9), (-90, 0, 0), 'beyaz')
    s.wings(.6, 1.3, .3, -.42, segs=1, yoke=.25, cs=.045, cell='hucre_koyu', back='gri'); s.export('iris_smex')
@tip
def ors5():                                                          # SensorSat: siyah folyolu uzun kutu; başucu ucunda büyük açıklık ve yana devrilmiş kapağı
    s = S(.45); s.box('siyahmli', (.62, .66, 1.3), (0, 0, -.1)); s.box('gri', (.64, .68, .02), (0, 0, .555)); s.tube('kucuk3_ten', .27, .1, (0, 0, .6), th=.1, seg=36); s.cyl('koyu', .24, .03, (0, 0, .57), seg=36); s.cyl('cam', .12, .01, (0, 0, .59))
    T = _yer(s, (0, .37, .6), (14, 0, 0)); s.lathe('koyu', [(0, 0), (.25, 0), (.285, .02), (.285, .06), (.25, .06), (.25, .03), (0, .03)], (0, .3, 0), seg=36); s.box('kucuk3_ten', (.1, .28, .03), (0, .12, -.01)); s.M = T; s.cyl('gumus', .035, .4, (0, .36, .56), (0, 90, 0), seg=14)
    s.box('altin', (.16, .05, .22), (.12, -.35, .25)); s.box('beyaz', (.2, .05, .2), (-.14, -.35, .05)); s.box('beyaz', (.4, .01, .5), (0, -.335, -.4)); s.tracker((.2, -.3, .53), .035, (30, 0, 0)); s.tube('metal', .2, .05, (0, 0, -.77)); s.thruster((.22, .22, -.75), .03, (180, 0, 0)); s.cyl('beyaz', .03, .08, (-.22, .2, -.78), seg=12)
    s.wings(.85, .4, .31, -.35, segs=1, yoke=.05, cs=.06, rot=0); s.export('ors5')
@tip
def npsat1():                                                        # 12 yüzlü silindir, 50 cm × 93 cm; üç sıra hücre, turuncu ara kuşak, nadirde iki bom
    s = S(.3); s.cyl('gri', .245, .86, (0, 0, .02), (0, 0, 15), seg=12); ap = .2366
    for z in (.31, -.09, -.31): _yuz(s, 'hucre', 12, ap, .11, .2, z, 0, cs=.05)
    _yuz(s, 'kucuk3_ten', 12, ap, .125, .09, .13, 0); s.tube('altin', .21, .06, (0, 0, -.44), seg=32); s.cyl('koyu', .19, .01, (0, 0, -.42)); s.cyl('metal', .235, .015, (0, 0, .455), (0, 0, 15), seg=12)
    s.cyl('yama', .03, .02, (.08, .08, .47), seg=14); s.cyl('beyaz', .02, .02, (-.08, -.06, .47), seg=14); [s.box('gri', (.03, .04, .04), (.23 * math.cos(a), .23 * math.sin(a), .46)) for a in (.8, 2.4, 3.9, 5.5)]; [s.box('beyaz', (.03, .04, .04), (x, 0, .13)) for x in (-.255, .255)]
    for g in (-1, 1): s.box('beyaz', (.03, .04, .04), (g * .25, 0, -.4)); s.rod('metal' if g < 0 else 'metal', (g * .26, 0, -.4), (g * .82, 0, -.4), .006)
    s.box('koyu', (.05, .05, .02), (0, .08, -.44)); _boru(s, 'gri', .03, .05, (0, 0, -.42), (180, 0, 0), 'cam'); s.export('npsat1')
@tip
def newsat():                                                        # Satellogic: üstte hücre kaplı kutu, altta bakır folyolu kamera bölümü, nadirde geniş açıklık
    s = S(.3); s.box('koyu', (.5, .5, .4), (0, 0, .2)); s.bodycells((.5, .5, .4), (0, 0, .2), '+x-x+y-y+z', .045, 'hucre_koyu', .03); [s.box('altin', (.07, .012, .07), (x, -.256, .32)) for x in (.17,)]; s.box('gri', (.2, .012, .16), (-.12, .256, .29)); s.box('koyu', (.012, .13, .12), (.256, -.15, .3)); s.box('gri', (.014, .2, .13), (-.256, .12, .3)); s.box('koyu', (.02, .1, .08), (-.258, .12, .3))
    s.cyl('kucuk3_kahve', .235, .36, (0, 0, -.17), seg=28); s.box('kucuk3_kahve', (.34, .46, .3), (0, 0, -.15)); s.box('koyu', (.2, .02, .24), (0, -.24, -.14)); _izgara(s, 'yama', 5, 6, .18, .21, .02, (0, -.252, -.14), (90, 0, 0)); s.box('koyu', (.012, .13, .1), (.245, .02, -.27)); s.box('gri', (.03, .16, .24), (-.235, 0, -.15))
    s.box('altin', (.012, .08, .08), (-.255, 0, -.2)); s.tube('metal', .245, .05, (0, 0, -.375), th=.08, seg=40); s.cyl('koyu', .222, .01, (0, 0, -.34), seg=36); s.cyl('cam', .2, .012, (0, 0, -.347), seg=36); s.cyl('koyu', .08, .04, (0, 0, -.36), seg=20); [s.rod('metal', (.24 * c, .3 * d, -.02), (.3 * c, .28 * d, -.18), .004) for c, d in ((.8, .8),)]
    s.export('newsat')
@tip
def vnredsat():                                                      # AstroSat-100: altın folyolu, 60 × 60 × 100 cm; tepeden tek yana açılan iki bölmeli panel
    s = S(.4); s.prism('altin', [(-.3, -.18), (-.18, -.3), (.18, -.3), (.3, -.18), (.3, .18), (.18, .3), (-.18, .3), (-.3, .18)], 1.0); s.box('ayna', (.3, .01, .24), (0, -.305, .05)); [s.box('beyaz', (.012, .16, .24), (x, .02, .3)) for x in (-.303, .303)]; s.box('beyaz', (.24, .012, .2), (0, .303, .25)); s.box('koyu', (.07, .07, .02), (.12, 0, .505))
    s.tube('metal', .13, .1, (0, -.06, -.54), th=.1); s.cyl('cam', .115, .02, (0, -.06, -.52)); s.cyl('koyu', .04, .03, (0, -.06, -.56), seg=14); s.tube('beyaz', .075, .04, (0, .16, -.52)); s.cyl('koyu', .06, .02, (0, .16, -.51)); s.cyl('altin', .02, .16, (-.22, -.14, -.57), seg=12); s.cyl('altin', .035, .05, (-.22, -.14, -.62), seg=12)
    s.box('altin', (.16, .1, .22), (.36, 0, -.1), (0, 35, 0)); s.cyl('koyu', .05, .02, (.43, 0, .0), (0, 35, 0), seg=16); s.cyl('metal', .02, .12, (.1, .1, .54), seg=10); s.box('gri', (.1, .12, .05), (-.32, 0, .47)); s.array(.62, 1.25, (-.3, 0, .49), -1, segs=2, yoke=.1, cs=.06); s.export('vnredsat')
@tip
def tracers():                                                       # sekizgen, dönen gövde; uçları küreli dört elektrik alan bomu, iki manyetometre kolu
    s = S(.5); s.cyl('gri', .66, .92, (0, 0, 0), (0, 0, 22.5), seg=8); ap = .61; _yuz(s, 'hucre_koyu', 8, ap, .47, .86, 0, 0, cs=.055); s.tube('beyaz', .665, .03, (0, 0, .47), (0, 0, 22.5), seg=8); s.tube('beyaz', .665, .03, (0, 0, -.47), (0, 0, 22.5), seg=8); s.cyl('hucre_koyu', .4, .012, (0, 0, .468), (0, 0, 22.5), seg=8, uv=9)
    s.cyl('siyahmli', .57, .01, (0, 0, .463), (0, 0, 22.5), seg=8); s.cyl('siyahmli', .6, .02, (0, 0, -.465), (0, 0, 22.5), seg=8); s.tube('metal', .25, .06, (0, 0, -.5)); s.cyl('beyaz', .05, .1, (0, 0, .52), seg=14)
    for k in range(4): a = math.radians(45 + 90 * k); c, d = math.cos(a), math.sin(a); s.box('koyu', (.12, .12, .1), (.63 * c, .63 * d, -.25), (0, 0, 45)); s.rod('metal', (.63 * c, .63 * d, -.25), (6.78 * c, 6.78 * d, -.25), .012, 6); s.sphere('koyu', .06, (6.78 * c, 6.78 * d, -.25), 14)
    for g in (-1, 1): s.rod('karbon', (g * .6, 0, .3), (g * 1.7, 0, .3), .022); s.box('kucuk3_ten', (.1, .1, .1), (g * 1.75, 0, .3)); s.rod('kucuk3_kizil', (g * 1.75, -.14, .3), (g * 1.75, .14, .3), .012); s.box('gri', (.05, .1, .1), (g * .63, 0, .3))
    s.cyl('gumus', .1, .12, (0, -.66, .1), (90, 0, 0)); s.box('altin', (.18, .1, .16), (0, .65, .1)); s.export('tracers')

# ==== 2. GCAT biçimi, ölçüsü ve genel bilgiyle çizilenler ====
def _gz(s, x=.1, y=.1, z=0, r=.03, n=2): [s.tracker((x * (1 - 2 * i), y, z), r, (25, (1 - 2 * i) * 25, 0)) for i in range(n)]          # yıldızizler çifti
def _sb(s, loc, r=.03, m='beyaz'): s.cyl(m, r, r * .8, loc, seg=16)                                                                   # küçük yama anten
@tip
def yam3():                                                          # LeoStella gövdesi: küp biçimli, iki kısa panel, nadirde yük levhası
    s = S(.3); s.box('gumus', (.46, .46, .5)); s.box('beyaz', (.012, .34, .38), (0, 0, 0)); s.box('koyu', (.44, .44, .03), (0, 0, -.265)); _tel(s, .07, .1, (-.1, .08, -.27)); s.box('beyaz', (.14, .14, .02), (.11, -.1, -.29)); s.cyl('altin', .03, .1, (.13, .13, -.32), r2=.05, seg=14); _sb(s, (-.1, -.13, -.29))
    s.box('beyaz', (.34, .012, .36), (0, -.235, 0)); s.box('altin', (.3, .012, .3), (0, .235, 0)); _gz(s, .12, .1, .25, .025); s.thruster((0, -.08, .25), .03); s.wings(.5, .24, .23, .2, segs=1, yoke=.03, cs=.06); s.export('yam3')
@tip
def yam56():                                                         # Loft Orbital, daha geniş kutu; yan yüzlerde hücre, nadirde müşteri yükleri
    s = S(.4); s.box('siyahmli', (.8, .8, .75)); s.bodycells((.8, .8, .75), faces='+x-x+y+z', cs=.07, cell='hucre_koyu'); s.box('metal', (.84, .84, .05), (0, 0, -.4)); s.box('beyaz', (.6, .012, .5), (0, -.405, .02))
    _tel(s, .13, .17, (-.18, .15, -.42)); s.box('altin', (.24, .2, .12), (.2, .2, -.48)); s.box('beyaz', (.24, .24, .025), (.2, -.2, -.44)); s.patches(3, 3, .2, .2, (.2, -.2, -.455), .025, t=.008); s.cyl('gumus', .06, .14, (-.2, -.22, -.49), seg=16); _gz(s, .25, -.3, .38, .035); s.tube('metal', .19, .05, (0, .05, .4)); s.export('yam56')
@tip
def yam7():
    s = S(.4); s.box('gumus', (.68, .7, .8), (0, 0, .03)); s.bodycells((.68, .7, .8), (0, 0, .03), '+x-x', .06); s.box('koyu', (.6, .62, .03), (0, 0, -.385)); s.box('beyaz', (.5, .012, .6), (0, .355, .05)); s.box('altin', (.45, .012, .3), (0, -.355, .2)); _tel(s, .1, .12, (.14, .12, -.4)); _tel(s, .055, .1, (-.12, .16, -.4)); s.dish(.12, (-.1, -.14, -.42), (180, 0, 0)); _sb(s, (.2, -.2, -.41), .04)
    _gz(s, .2, .2, .43, .03); s.tube('metal', .17, .04, (0, -.03, .45)); s.export('yam7')
@tip
def et01():                                                          # 2,5 cm kalınlığında levha uydu: bir yüz hücre, öbür yüz anten
    s = S(.08); s.box('gri', (.3, .2, .025)); s.box('hucre_koyu', (.29, .19, .002), (0, 0, .0132), bev=0, uv=16); _izgara(s, 'yama', 6, 4, .27, .17, .028, (0, 0, -.0135)); [s.box('metal', (.01, .05, .03), (x, 0, 0)) for x in (-.15, .15)]; s.export('et01')
def _bilezik(s, m, r, ri, h, z=0, seg=48, a0=0):                          # iki ucu açık halka: kapalı kesit, düz gölgeli yüzler
    t = bmesh.new(); R = [[t.verts.new((q * math.cos(2 * math.pi * i / seg), q * math.sin(2 * math.pi * i / seg), y)) for i in range(seg)] for q, y in ((r, -h / 2), (r, h / 2), (ri, h / 2), (ri, -h / 2))]
    for k in range(4):
        for i in range(seg): j = (i + 1) % seg; t.faces.new((R[k][i], R[k][j], R[(k + 1) % 4][j], R[(k + 1) % 4][i]))
    s.put(m, t, (0, 0, z), (0, 0, a0))
def _halka(s, m, r, h, th=.12, port=6, pr=None, a0=30):                    # ESPA halkası ve kapakları (port)
    _bilezik(s, m, r, r * (1 - th), h); [_bilezik(s, 'metal', r * 1.06, r * .9, h * .09, z) for z in (-h * .46, h * .46)]; pr = pr or h * .38
    for i in range(port): a = math.radians(a0) + 2 * math.pi * i / port; s.cyl('gri', pr, .03, ((r + .008) * math.cos(a), (r + .008) * math.sin(a), 0), (0, 90, math.degrees(a)), seg=20)
def _fx(name, ac):                                                   # halka gövde, çevresinde küpsat fırlatıcıları ve küçük uydu yuvaları
    s = S(.35); _halka(s, 'metal', .29, .38, .05, port=5)
    for i, a in enumerate(range(30, 390, 72)):
        T = _yer(s, (0, 0, 0), (0, 0, a)); q = i % 3
        if q == 0: [s.box('karbon', (.11, .13, .27), (.365, y, 0)) for y in (-.07, .07)]; [s.box('gri', (.012, .11, .24), (.42, y, 0)) for y in (-.07, .07)]
        elif q == 1: s.box('gumus', (.1, .24, .24), (.36, 0, 0)); s.box('koyu', (.012, .2, .2), (.415, 0, 0))
        else: s.cyl('altin', .1, .1, (.36, 0, 0), (0, 90, 0), seg=20); s.tube('metal', .11, .03, (.41, 0, 0), (0, 90, 0))
        s.M = T
    [s.box(m, (.05, w, .12), (.245 * math.cos(a), .245 * math.sin(a), 0), (0, 0, math.degrees(a))) for m, w, a in (('gri', .14, 1.1), ('koyu', .1, 2.4), ('gri', .1, 4.6))]; s.rod('metal', (.2, .2, .18), (.27, .27, .34), .004) if not ac else 0
    if ac:                                                           # AC sürümü: yönelim denetimi ve kendi panelleri
        for g in (-1, 1): T = _yer(s, (0, g * .3, .24), (g * 8, 0, 0)); s.box('hucre', (.46, .36, .012), (0, g * .02, .0), bev=0, uv=9); s.box('arka', (.48, .38, .008), (0, g * .02, -.01), bev=0); s.rod('metal', (0, -g * .12, -.02), (0, -g * .04, -.1), .012); s.M = T
        _gz(s, .06, .25, .06, .03)
    s.export(name)
@tip
def sherpa_fx(): _fx('sherpa_fx', False)
@tip
def sherpa_ac(): _fx('sherpa_ac', True)
@tip
def sherpa_lte():                                                    # Sherpa-LTE / Varuna: altıgen halka gövde, elektrikli itki, iki yük kutusu
    s = S(.4); _bilezik(s, 'gumus', .42, .34, .5, seg=6); _bilezik(s, 'metal', .3, .28, .62); _yuz(s, 'hucre', 6, .366, .36, .42, 0, 30, only=(1, 2, 4, 5), cs=.06); [_bilezik(s, 'metal', .33, .27, .04, z) for z in (-.32, .32)]; s.box('metal', (.58, .08, .04), (0, 0, .26)); s.box('metal', (.08, .58, .04), (0, 0, .26))
    for g in (-1, 1): T = _yer(s, (0, 0, 0), (0, 0, 30 if g > 0 else 210)); s.box('altin', (.3, .34, .4), (.52, 0, 0)); s.box('beyaz', (.012, .28, .3), (.674, 0, 0)); s.M = T
    T = _yer(s, (.52 * .866, .26, -.2), (0, 0, 30)); s.box('koyu', (.2, .24, .03), (0, 0, -.01)); s.patches(4, 4, .17, .2, (0, 0, -.03), .018, t=.008); s.M = T; s.box('gri', (.26, .26, .05), (0, 0, .3)); s.cyl('koyu', .06, .05, (0, 0, .36)); s.tube('metal', .065, .02, (0, 0, .39)); _gz(s, .12, .335, .25, .03); s.export('sherpa_lte')
@tip
def blackjack_aces():                                                # X-SAT gövdesi: yassı kutu, iki yana hücreli levha, nadirde lazer ucu ve faz dizili anten
    s = S(.45); s.box('siyahmli', (.55, .8, .5)); s.box('beyaz', (.42, .012, .38), (0, -.405, 0)); s.box('beyaz', (.42, .012, .38), (0, .405, 0)); s.box('koyu', (.34, .34, .03), (0, -.18, -.265)); s.patches(5, 5, .3, .3, (0, -.18, -.285), .022, t=.008); s.cyl('gri', .08, .06, (.12, .2, -.28)); s.sphere('koyu', .07, (.12, .2, -.33), 18); s.cyl('cam', .035, .02, (.12, .13, -.35), (90, 0, 0), seg=14); s.dish(.09, (-.13, .22, -.28), (180, 0, 0))
    _gz(s, .16, -.25, .25, .035); s.thruster((0, .2, .25), .035); s.wings(.78, .45, .275, .24, segs=1, yoke=.03, cs=.08, cell='hucre_koyu'); s.export('blackjack_aces')
def _mira(name, kanat):                                              # Impulse Mira: alçak kutu şase, üstte delikli yük güvertesi, köşelerde sekiz Saiph itici
    s = S(.45); s.box('koyu', (.72, .72, .36), (0, 0, -.08)); s.box('metal', (.86, .86, .05), (0, 0, .13)); s.box('metal', (.78, .78, .04), (0, 0, -.27)); [s.sphere('gumus', .15, (x, y, -.3), 20) for x, y in ((.17, .17), (-.17, .17), (.17, -.17), (-.17, -.17))]
    for x in range(5):
        for y in range(5): s.box('koyu', (.018, .018, .004), ((x - 2) * .17, (y - 2) * .17, .157), bev=0)
    for x in (-1, 1):
        for y in (-1, 1): s.box('gri', (.1, .1, .12), (x * .37, y * .37, -.28)); s.thruster((x * .4, y * .33, -.32), .028, (180, x * -14, 0)); s.thruster((x * .33, y * .4, -.32), .028, (180, x * -14, 0))
    s.box('gumus', (.3, .3, .2), (.15, .1, .26)); s.box('altin', (.13, .26, .3), (-.24, .1, .3)); s.cyl('metal', .1, .1, (-.1, -.24, .2)); _gz(s, .25, -.33, .15, .03); _sb(s, (.3, -.3, .17), .03)
    if kanat: s.box('beyaz', (.5, .012, .24), (0, -.366, -.07)); s.box('beyaz', (.5, .012, .24), (0, .366, -.07)); s.wings(.5, .5, .37, -.02, segs=1, yoke=.12, cs=.06, cell='hucre_koyu')
    else: s.bodycells((.74, .74, .34), (0, 0, -.08), '+x-x+y-y', .055, 'hucre_koyu', .04)
    s.export(name)
@tip
def mira(): _mira('mira', False)
@tip
def mira_yeni(): _mira('mira_yeni', True)
@tip
def musat2():
    s = S(.25); s.box('gumus', (.3, .3, .48)); s.bodycells((.3, .3, .48), faces='+x-x+y', cs=.045); s.box('koyu', (.26, .26, .02), (0, 0, -.25)); s.box('beyaz', (.18, .18, .02), (.02, .03, -.265)); s.cyl('anten', .03, .06, (-.1, -.1, -.28), r2=.045, seg=14); s.box('beyaz', (.22, .012, .3), (0, -.155, 0)); _gz(s, .08, 0, .24, .022); s.tube('metal', .1, .03, (0, 0, .255)); s.export('musat2')
@tip
def firesat():                                                       # Muon Halo: kutu gövde, nadirde geniş alanlı kızılötesi alet, uzun iki kanat
    s = S(.45); s.box('gumus', (.75, .8, .8), (0, 0, .15)); s.box('siyahmli', (.6, .72, .36), (0, 0, -.42)); s.box('beyaz', (.62, .012, .6), (0, .406, .15)); s.box('ayna', (.5, .012, .24), (0, -.366, -.4)); [_tel(s, .085, .1, (x, y, -.58), ic=False) for x in (-.15, .15) for y in (-.18, .18)]; s.box('koyu', (.4, .1, .03), (0, 0, -.61))
    s.box('altin', (.2, .06, .3), (0, -.42, .25)); s.cyl('anten', .04, .1, (.3, -.3, -.3), r2=.06, seg=14); _gz(s, .2, -.2, .55, .035); s.tube('metal', .2, .04, (0, .1, .57)); s.wings(.72, 1.75, .375, .4, segs=3, yoke=.32, cs=.08, cell='hucre_koyu'); s.export('firesat')
@tip
def jackal():                                                        # True Anomaly: koyu, köşeli gövde; ön yüzde algılayıcılar, köşe iticileri, uzun ince kanatlar
    s = S(.35); s.prism('koyu', [(-.3, .3), (.3, .3), (.3, -.18), (.2, -.33), (-.2, -.33), (-.3, -.18)], .66); s.box('gri', (.5, .4, .03), (0, .06, .34)); s.box('gumus', (.44, .012, .5), (0, .306, 0)); s.box('metal', (.34, .02, .5), (0, -.335, 0)); _boru(s, 'koyu', .07, .14, (-.08, -.34, .12), (90, 0, 0), 'cam'); _boru(s, 'gri', .045, .1, (.09, -.34, .14), (90, 0, 0), 'cam'); s.box('beyaz', (.14, .03, .14), (.06, -.35, -.1)); _boru(s, 'koyu', .03, .06, (-.1, -.34, -.12), (90, 0, 0), 'cam')
    for x in (-1, 1):
        for z in (-1, 1): s.box('gri', (.07, .07, .07), (x * .3, .26, z * .3)); s.cyl('koyu', .008, .03, (x * .3, .31, z * .3), (-90, 0, 0), r2=.016, seg=10); s.cyl('koyu', .008, .03, (x * .35, .26, z * .3), (0, x * 90, 0), r2=.016, seg=10)
    s.thruster((0, .31, 0), .06, (-90, 0, 0)); s.dish(.08, (.12, .1, -.36), (180, 0, 0)); _sb(s, (-.12, .1, -.34), .04); s.wings(.52, 1.65, .3, .05, segs=3, yoke=.28, cs=.065, cell='hucre_koyu'); s.export('jackal')
@tip
def lizziesat():                                                     # Sidus Space: 3B basılı sekizgen gövde, tepe kenarından taç yaprağı gibi açılan sekiz panel
    s = S(.3); s.cyl('karbon', .43, .42, (0, 0, 0), (0, 0, 22.5), seg=8); _yuz(s, 'gri', 8, .398, .27, .34, 0); [s.box('koyu', (.012, .16, .2), (.402 * math.cos(a), .402 * math.sin(a), 0), (0, 0, math.degrees(a))) for a in np.arange(0, 6.2, 1.571)]; s.cyl('metal', .41, .015, (0, 0, .215), (0, 0, 22.5), seg=8); s.cyl('hucre', .3, .01, (0, 0, .226), (0, 0, 22.5), seg=8, uv=9)
    for k in range(8): T = _yer(s, (0, 0, 0), (0, 0, 45 * k)); s.array(.31, .27, (.4, 0, .21), segs=1, yoke=.02, cs=.05, back='karbon'); s.M = T
    s.cyl('metal', .41, .015, (0, 0, -.215), (0, 0, 22.5), seg=8); _tel(s, .07, .09, (-.12, .1, -.22)); s.box('beyaz', (.16, .16, .02), (.13, -.1, -.23)); s.box('altin', (.12, .1, .06), (.12, .13, -.25)); s.rod('metal', (-.2, -.2, -.22), (-.25, -.25, -.45), .004); _sb(s, (-.05, -.18, -.23), .03); s.export('lizziesat')
@tip
def lcs():                                                           # Lincoln Calibration Sphere: içi boş, parlatılmış alüminyum küre, 1,12 m
    s = S(.6); s.sphere('ayna', .558, seg=48); s.tube('metal', .561, .012, seg=48, th=.01); s.cyl('metal', .03, .01, (0, 0, .557), seg=16); s.export('lcs')
def _orion38(s, z=0):                                                 # katı yakıtlı küçük üst kademe: küremsi karbon kılıf, daldırılmış lüle
    s.lathe('karbon', [(.0, .56), (.18, .55), (.36, .44), (.47, .26), (.483, .1), (.483, -.18), (.45, -.34), (.3, -.47), (.14, -.52)], (0, 0, z), seg=40); s.tube('metal', .49, .07, (0, 0, z + .12), seg=40); s.tube('metal', .49, .05, (0, 0, z - .2), seg=40)
    s.lathe('koyu', [(.1, -.46), (.09, -.54), (.2, -.74), (.27, -.95), (.255, -.95), (.18, -.74), (.06, -.54), (0, -.52)], (0, 0, z), seg=28)
@tip
def orion38():
    s = S(.6); _orion38(s, .2); s.lathe('gri', [(.49, .34), (.49, .7), (.46, .7), (.46, .34)], seg=40); s.cyl('metal', .45, .03, (0, 0, .62), seg=40); [s.box('koyu', (.16, .12, .1), (.3 * math.cos(a), .3 * math.sin(a), .69), (0, 0, math.degrees(a))) for a in (0, 1.26, 2.51, 3.77, 5.03)]; [s.box('gri', (.08, .1, .12), (.53 * math.cos(a), .53 * math.sin(a), .5), (0, 0, math.degrees(a))) for a in (.6, 3.74)]; s.export('orion38')
@tip
def orion38_minotaur4():                                             # Minotaur IV sürümü: motor, aviyonik halkası ve geniş yük bağdaştırıcısı
    s = S(1); _orion38(s, -.35); s.lathe('gri', [(.49, -.2), (.55, .1), (1.17, .62), (1.17, .85), (1.13, .85), (1.13, .62), (.5, .1)], seg=48); s.cyl('metal', 1.12, .04, (0, 0, .72), seg=48); [s.box('koyu', (.3, .22, .16), (.62 * math.cos(a), .62 * math.sin(a), .82), (0, 0, math.degrees(a))) for a in np.arange(.3, 6.4, 1.047)]
    s.tube('metal', .5, .35, (0, 0, .92), seg=40); s.tube('metal', .52, .05, (0, 0, 1.1), seg=40); [s.sphere('gumus', .13, (.75 * math.cos(a), .75 * math.sin(a), .52), 16) for a in (0, 2.09, 4.19)]; [s.rod('metal', (.75 * math.cos(a), .75 * math.sin(a), .5), (.75 * math.cos(a), .75 * math.sin(a), .72), .03) for a in (0, 2.09, 4.19)]; s.export('orion38_minotaur4')
@tip
def falconsat6():                                                    # ESPA sınıfı kutu, yanlarda hücre, Hall iticisi; uzun iki plazma bomu
    s = S(.4); s.box('altin', (.55, .55, .72)); s.bodycells((.55, .55, .72), faces='+x-x+y-y', cs=.06, inset=.08); s.box('metal', (.6, .6, .03), (0, 0, -.375)); s.tube('metal', .19, .05, (0, 0, -.41)); s.box('gri', (.18, .18, .05), (0, 0, .38)); s.cyl('koyu', .07, .05, (0, 0, .42)); s.tube('metal', .075, .02, (0, 0, .45)); s.cyl('metal', .012, .07, (.1, 0, .42), seg=8)
    for g in (-1, 1): s.box('gri', (.05, .06, .06), (g * .3, .2, .3)); s.rod('kucuk3_ten', (g * .32, .2, .3), (g * 1.95, .2, .3), .009); s.cyl('koyu', .02, .1, (g * 1.97, .2, .3), (0, 90, 0), seg=10)
    s.box('gri', (.12, .1, .06), (-.18, -.18, .39)); _gz(s, .2, -.05, .36, .025); s.export('falconsat6')
@tip
def falconsat10():
    s = S(.4); s.box('beyaz', (.56, .6, .92)); s.bodycells((.56, .6, .92), faces='+x-x+y', cs=.06, cell='hucre_koyu'); s.box('metal', (.6, .64, .03), (0, 0, -.475)); s.tube('metal', .19, .05, (0, 0, .48)); s.box('altin', (.4, .02, .5), (0, -.305, .1)); s.box('koyu', (.2, .03, .18), (0, -.32, .2)); s.cyl('gri', .06, .06, (0, -.33, -.25), (90, 0, 0)); s.cyl('metal', .05, .05, (.15, .15, -.51)); s.box('koyu', (.2, .16, .04), (-.12, -.1, -.5)); _gz(s, .2, .2, .46, .03); s.export('falconsat10')
def _aries(s, foil='siyahmli'):                                        # Apex Aries: yassı levha gövde, altında yük hacmi
    s.box(foil, (.86, 1.1, .24), (0, 0, .16)); s.box('metal', (.88, 1.12, .025), (0, 0, .03)); s.box('metal', (.88, 1.12, .02), (0, 0, .285)); [s.box('beyaz', (.6, .012, .16), (0, y, .16)) for y in (-.556, .556)]; s.tube('metal', .2, .04, (0, 0, .31)); _gz(s, .3, .4, .29, .035); s.thruster((0, -.38, .29), .04)
@tip
def aries():
    s = S(.45); _aries(s); s.box('gumus', (.5, .6, .24), (-.08, .1, -.1)); _tel(s, .1, .12, (-.15, .2, -.21)); s.box('beyaz', (.2, .2, .03), (.05, 0, -.235)); s.box('koyu', (.14, .22, .16), (.3, -.35, -.06)); s.dish(.1, (-.28, -.38, -.02), (180, 0, 0)); s.wings(.95, 1.05, .43, .2, segs=2, yoke=.25, cs=.08, cell='hucre_koyu'); s.export('aries')
@tip
def reason1():                                                       # Aries gövdesi üzerinde daha uzun panel ve lazer haberleşme ucu
    s = S(.45); _aries(s, 'gumus'); s.box('beyaz', (.6, .8, .5), (0, 0, -.24)); s.box('koyu', (.5, .7, .02), (0, 0, -.5)); s.cyl('gri', .1, .1, (.12, -.2, -.55)); s.sphere('koyu', .1, (.12, -.2, -.64), 20); s.cyl('cam', .06, .03, (.12, -.3, -.66), (90, 0, 0), seg=16); s.box('beyaz', (.2, .2, .02), (-.1, .2, -.52)); s.wings(.95, 1.75, .43, .2, segs=3, yoke=.3, cs=.08, cell='hucre_koyu'); s.export('reason1')
@tip
def tanager():                                                       # Planet: uzun dikdörtgen gövde, nadir ucunda görüntüleyici spektrometre açıklığı, iki yan kanat
    s = S(.5); s.box('gumus', (.6, .6, 1.5), (0, 0, .25)); s.box('siyahmli', (.62, .62, .66), (0, 0, -.8)); s.box('koyu', (.5, .5, .04), (0, 0, -1.13)); _tel(s, .22, .06, (0, 0, -1.12), ic=False); s.box('ayna', (.5, .012, .9), (0, .306, .4)); s.box('beyaz', (.5, .012, .5), (0, -.316, -.78)); s.box('ayna', (.4, .012, .6), (0, -.306, .4))
    s.box('gri', (.5, .5, .04), (0, 0, 1.02)); s.thruster((0, 0, 1.03), .045); [s.cyl('metal', .02, .06, (x, y, 1.05), seg=10) for x in (-.2, .2) for y in (-.2, .2)]; s.dish(.1, (.18, -.4, -.4), (180, 0, 0)); s.rod('gri', (.18, -.3, -.34), (.18, -.4, -.38), .015); [s.tracker((x, .3, .8), .04, (-70, x * 60, 0)) for x in (-.15, .15)]
    s.wings(.95, 1.0, .3, .75, segs=2, yoke=.18, cs=.08, cell='hucre_koyu'); s.export('tanager')
@tip
def corvus_micro():                                                  # Astro Digital: 34 cm kare kesitli gövde, tek yana hücre, nadirde alet kovanı
    s = S(.22); s.box('kucuk3_ten', (.34, .34, .5), (0, 0, .13)); s.bodycells((.34, .34, .5), (0, 0, .13), '+x-x+y', .045); s.box('siyahmli', (.012, .28, .4), (0, 0, .13)); s.box('beyaz', (.24, .012, .3), (0, -.174, .13)); s.box('siyahmli', (.28, .28, .24), (0, 0, -.24)); s.box('koyu', (.24, .24, .02), (0, 0, -.365)); s.cyl('altin', .025, .07, (.14, .14, -.15), r2=.045, seg=14); _gz(s, .1, -.08, .38, .022); [s.rod('metal', (x, .14, .38), (x * 1.3, .19, .52), .0025) for x in (-.14, .14)]; s.export('corvus_micro')
@tip
def corvus_micro_plus():                                             # daha geniş sürüm: siyah gövde, bir yanda tek açılır panel
    s = S(.22); s.box('siyahmli', (.3, .3, .5)); s.bodycells((.3, .3, .5), faces='-x+y', cs=.045, cell='hucre_koyu'); s.box('beyaz', (.24, .012, .36), (0, -.154, 0)); s.box('metal', (.32, .32, .015), (0, 0, .255)); s.box('metal', (.32, .32, .015), (0, 0, -.255)); T = _yer(s, (.16, 0, .25), (0, 12, 0)); s.array(.3, .28, (0, 0, 0), segs=1, cs=.045, cell='hucre_koyu', back='karbon'); s.M = T
    _tel(s, .055, .06, (-.06, .05, -.255)); s.cyl('altin', .022, .06, (.09, .08, -.29), r2=.04, seg=14); s.box('beyaz', (.08, .08, .012), (.06, -.08, -.268)); _gz(s, .08, .05, .26, .02); s.export('corvus_micro_plus')
def _uzun(name, w, d, h, kw, kl, foil, yoke, segs, yuk, cell='hucre_koyu', z=.25, back='karbon'):      # biçimi GCAT'tan bilinen kutu + iki uzun kanat
    s = S(.45); s.box(foil, (w, d, h)); s.box('beyaz', (w * .75, .012, h * .6), (0, d / 2 + .004, h * .05)); s.box('metal', (w * 1.03, d * 1.03, .03), (0, 0, -h / 2)); yuk(s, -h / 2 - .015); _gz(s, w * .3, d * .3, h / 2, .035); s.wings(kw, kl, w / 2, h * z, segs=segs, yoke=yoke, cs=.08, cell=cell, back=back); s.export(name)
@tip
def flashpoint():
    def yuk(s, z): s.box('koyu', (.6, .62, .05), (0, 0, z - .025)); s.box('kucuk3_ten', (.54, .56, .01), (0, 0, z - .055)); s.grid('gri', 6, 6, .54, .56, (0, 0, z - .062), .006); s.box('gri', (.3, .02, .5), (0, -.41, .1)); s.thruster((0, 0, .57), .04)
    _uzun('flashpoint', .78, .8, 1.1, .7, 1.75, 'siyahmli', .3, 3, yuk)
@tip
def nova1():
    def yuk(s, z): _tel(s, .17, .1, (-.1, .1, z)); s.dish(.12, (.24, -.24, z - .02), (180, 0, 0)); _sb(s, (-.25, -.28, z - .01), .04); s.box('altin', (.5, .012, .5), (0, -.405, .05)); s.tube('metal', .24, .05, (0, 0, .56)); s.thruster((0, 0, .53), .05); [s.box('gri', (.08, .08, .5), (x, -.37, .1)) for x in (-.33, .33)]
    _uzun('nova1', .8, .8, 1.05, .8, 1.7, 'gumus', .35, 3, yuk, 'hucre', .3, 'arka')
@tip
def argonaut():                                                      # Argo Space: yakıt tanklı yörünge taşıyıcı, 8 m açıklıkta kanatlar
    s = S(.5); [s.rod('metal', (x, y, -.55), (x, y, .55), .025) for x in (-.45, .45) for y in (-.45, .45)]; [s.box('metal', (.98, .98, .04), (0, 0, z)) for z in (-.56, 0, .56)]; [s.sphere('gumus', .21, (x, y, -.28), 20) for x in (-.21, .21) for y in (-.21, .21)]; s.box('siyahmli', (.9, .9, .5), (0, 0, .28)); s.box('beyaz', (.6, .012, .38), (0, -.456, .28)); s.box('beyaz', (.6, .012, .38), (0, .456, .28))
    [s.thruster((x, y, -.58), .05, (180, 0, 0)) for x in (-.15, .15) for y in (-.15, .15)]; s.tube('metal', .3, .06, (0, 0, .6)); _gz(s, .35, .35, .58, .035); s.wings(1.0, 3.1, .45, .4, segs=5, yoke=.45, cs=.09, cell='hucre_koyu'); s.export('argonaut')
@tip
def watchdog():                                                      # alçak altıgen gövde, iki panel, uçuş yönünde yaklaşma kameraları
    s = S(.18); s.cyl('koyu', .15, .34, seg=6); _yuz(s, 'gri', 6, .13, .13, .3, 0, 30); _boru(s, 'koyu', .035, .06, (-.03, -.13, .08), (90, 0, 0), 'cam'); _boru(s, 'koyu', .02, .04, (.035, -.13, .09), (90, 0, 0), 'cam'); s.box('altin', (.06, .012, .06), (0, -.138, -.07)); s.cyl('metal', .13, .012, (0, 0, .175), seg=6); s.cyl('metal', .13, .012, (0, 0, -.175), seg=6); [s.thruster((x, 0, -.18), .012, (180, 0, 0)) for x in (-.06, .06)]; s.tracker((0, .06, .17), .016, (20, 0, 0)); s.wings(.28, .33, .14, .08, segs=2, yoke=.03, cs=.04, cell='hucre_koyu'); s.export('watchdog')
@tip
def les5():                                                          # hücre kaplı silindir; ortada boş gözlem kuşağı, çevrede UHF çubuk ve yarık antenler
    s = S(.6); s.cyl('gri', .58, 1.62, seg=40); [s.cyl('hucre', .592, .62, (0, 0, z), seg=40, uv=7) for z in (-.47, .47)]; s.cyl('koyu', .592, .2, seg=40); [s.tube('metal', .6, .025, (0, 0, z), seg=40) for z in (-.8, -.13, .13, .8)]
    for k in range(8): a = k * math.pi / 4; c, d = math.cos(a), math.sin(a); s.rod('metal', (.615 * c, .615 * d, -.42), (.615 * c, .615 * d, .42), .012); [s.rod('metal', (.59 * c, .59 * d, z), (.615 * c, .615 * d, z), .008, 4) for z in (-.3, .3)]; s.box('kucuk3_ten', (.01, .05, .1), (.594 * math.cos(a + .39), .594 * math.sin(a + .39), 0), (0, 0, math.degrees(a + .39)), bev=0)
    s.cyl('beyaz', .52, .02, (0, 0, .82), seg=40); s.cyl('beyaz', .52, .02, (0, 0, -.82), seg=40); s.tube('metal', .3, .05, (0, 0, -.85)); s.export('les5')
@tip
def ao7():                                                           # AMSAT-OSCAR 7: sekizgen, 36 cm yüksek; köşelerde eğik şerit antenler, tabanda ince çubuk
    s = S(.2); s.cyl('metal', .215, .36, (0, 0, 0), (0, 0, 22.5), seg=8); _yuz(s, 'hucre', 8, .1987, .145, .33, 0); [s.cyl('gri', .2, .012, (0, 0, z), (0, 0, 22.5), seg=8) for z in (-.185, .185)]; s.tube('metal', .1, .03, (0, 0, .2)); s.cyl('beyaz', .02, .06, (0, 0, .22), seg=12)
    for k in range(4): a = math.radians(45 + 90 * k); c, d = math.cos(a), math.sin(a); s.rod('kucuk3_ten', (.2 * c, .2 * d, -.18), (.32 * c, .32 * d, -.36), .004); s.cyl('koyu', .01, .02, (.195 * c, .195 * d, -.18), seg=8)
    s.rod('metal', (-.05, 0, -.19), (-.05, 0, -.4), .003); [s.rod('metal', (0, 0, -.18), (g * .04, 0, -.24), .003) for g in (-1, 1)]; s.export('ao7')
@tip
def pcsat():                                                         # 25 cm küp, her yüzde hücre; üst ve alt köşelerde çelik şerit çubuk antenler
    s = S(.12); s.box('metal', (.24, .24, .24)); s.bodycells((.24, .24, .24), faces='+x-x+y-y+z-z', cs=.03, inset=.09)
    for x in (-1, 1):
        for y in (-1, 1): s.rod('kucuk3_ten', (x * .115, y * .115, .12), (x * .22, y * .22, .30), .003); s.rod('kucuk3_ten', (x * .115, y * .115, -.12), (x * .24, y * .24, -.36), .003)
    s.export('pcsat')
@tip
def podsat():                                                        # HISat hücrelerinden 30 cm'lik küçük yığın
    s = S(.12)
    for z in (-.095, 0, .095): s.box('gri', (.29, .29, .085), (0, 0, z)); s.box('koyu', (.3, .2, .05), (0, 0, z)); s.box('koyu', (.2, .3, .05), (0, 0, z))
    s.box('hucre_koyu', (.27, .27, .008), (0, 0, .143), bev=0, uv=12); s.box('altin', (.2, .2, .012), (0, 0, -.146)); s.cyl('beyaz', .03, .015, (.05, .05, -.155), seg=16); [s.cyl('metal', .02, .01, (x, y, -.15), seg=10) for x in (-.1, .1) for y in (-.1, .1)]; s.export('podsat')
@tip
def stpsat5():                                                       # SN-50: alçak sekizgen gövde, iki döner panel, tepede yük aletleri
    s = S(.35); s.cyl('altin', .42, .62, (0, 0, -.05), (0, 0, 22.5), seg=8); _yuz(s, 'beyaz', 8, .39, .24, .44, -.05, 0, only=(1, 3, 5, 7)); s.cyl('metal', .43, .025, (0, 0, .27), (0, 0, 22.5), seg=8); s.cyl('metal', .43, .025, (0, 0, -.37), (0, 0, 22.5), seg=8); s.tube('metal', .19, .06, (0, 0, -.41))
    s.box('gumus', (.2, .18, .2), (-.12, .1, .38)); _tel(s, .07, .2, (.14, .12, .28), (0, 0, 0)); s.box('koyu', (.16, .14, .1), (.1, -.14, .33)); s.cyl('beyaz', .03, .12, (-.16, -.16, .34), seg=12); _gz(s, .02, -.3, .28, .025); s.wings(.5, .48, .4, .0, segs=1, yoke=.12, cs=.06, rot=0); s.export('stpsat5')
@tip
def excite():                                                        # NovaWurks: 20 × 20 × 10 cm'lik on dört eş hücrenin (HISat) birleşimi, araya sabitlenmiş paneller
    s = S(.3); n = 0
    for x, y, z in [(x, y, 0) for x in (-1, 0, 1) for y in (-1, 0, 1)] + [(-1, 0, 1), (0, 0, 1), (1, 0, 1), (0, 1, 1), (0, -1, 1)]: s.box('gri' if (x + y + z) % 2 else 'metal', (.195, .195, .1), (x * .205, y * .205, z * .112)); s.box('koyu', (.2, .1, .05), (x * .205, y * .205, z * .112), bev=0); s.box('koyu', (.1, .2, .05), (x * .205, y * .205, z * .112), bev=0)
    for g in (-1, 1): s.box('hucre', (.5, .18, .012), (g * .24, .4, .06), bev=0, uv=9); s.box('hucre', (.5, .18, .012), (g * .24, -.4, .06), bev=0, uv=9); [s.box('gri', (.03, .1, .02), (g * .2, y, .045)) for y in (-.33, .33)]
    s.box('altin', (.3, .3, .3), (0, 0, -.21)); s.box('beyaz', (.2, .2, .02), (0, 0, -.37)); s.box('siyahmli', (.18, .18, .42), (-.0, 0, .38)); s.bodycells((.18, .18, .42), (0, 0, .38), '+x-x+y-y', .04); s.export('excite')
@tip
def prox1():                                                         # Georgia Tech: 61 × 56 × 30 cm kutu, içinden LightSail 2'nin çıktığı fırlatıcı; 70 m şeridin yalnız ilk 1,5 m'si
    s = S(.3); s.box('metal', (.56, .3, .6)); s.bodycells((.56, .3, .6), faces='+x-x+y+z', cs=.05, inset=.07); s.box('kucuk3_ten', (.5, .012, .54), (0, -.152, 0)); s.box('koyu', (.13, .02, .13), (.15, -.16, .15)); s.box('gri', (.14, .015, .14), (.15, -.158, .15)); _boru(s, 'koyu', .03, .05, (-.1, -.155, .18), (90, 0, 0), 'cam'); _boru(s, 'koyu', .02, .04, (-.19, -.155, .18), (90, 0, 0), 'cam')
    s.tube('metal', .12, .03, (-.05, -.165, -.1), (90, 0, 0)); [s.thruster((x, -.155, -.24), .014, (90, 0, 0)) for x in (-.2, .2)]; s.box('gri', (.18, .08, .18), (0, 0, -.32)); s.box('gumus', (.15, .002, 1.5), (0, 0, -1.1), bev=0); s.export('prox1')
@tip
def athena_ssl100():                                                 # PointView Tech: 70–80 GHz deneme uydusu; kutu gövde, nadirde iki küçük çanak
    s = S(.4); s.box('siyahmli', (.55, .55, .95)); s.bodycells((.55, .55, .95), faces='+x-x+y', cs=.06); s.box('beyaz', (.42, .012, .7), (0, -.28, 0)); s.box('metal', (.57, .57, .03), (0, 0, -.48)); s.dish(.13, (-.12, .1, -.52), (180, 0, 0)); s.dish(.08, (.17, -.12, -.52), (180, 0, 0)); _sb(s, (-.15, -.18, -.5), .035); s.tube('metal', .19, .05, (0, 0, .49)); _gz(s, .2, .2, .475, .03); s.export('athena_ssl100')
@tip
def gazelle():                                                       # General Atomics: küp gövde, nadirde Argos-4 UHF anteni, iki tek bölmeli panel
    s = S(.35); s.box('gumus', (.56, .56, .56)); s.box('beyaz', (.4, .012, .4), (0, -.285, 0)); s.box('altin', (.44, .012, .44), (0, .285, 0)); s.box('metal', (.6, .6, .025), (0, 0, -.29)); s.box('beyaz', (.3, .3, .03), (.08, .1, -.33)); s.box('kucuk3_ten', (.24, .24, .01), (.08, .1, -.35)); s.cyl('beyaz', .02, .32, (-.2, -.18, -.46), seg=10)
    for i in range(18): a, b = i * .9, (i + 1) * .9; s.rod('kucuk3_ten', (-.2 + .035 * math.cos(a), -.18 + .035 * math.sin(a), -.31 - i * .017), (-.2 + .035 * math.cos(b), -.18 + .035 * math.sin(b), -.327 - i * .017), .004, 4)
    s.cyl('anten', .035, .06, (.2, -.2, -.33), r2=.05, seg=14); _gz(s, .18, .1, .28, .03); s.tube('metal', .17, .04, (0, 0, .3)); s.wings(.56, .56, .28, .2, segs=1, yoke=.16, cs=.065); s.export('gazelle')
@tip
def orbiter_launcher():                                              # Launcher Orbiter: alçak sekizgen halka; ortası açık, yanlarda fırlatıcılar, üstte sabit hücreler
    s = S(.4); s.lathe('metal', [(.52, -.14), (.52, .14), (.31, .14), (.31, -.14), (.52, -.14)], seg=8); s.tube('gri', .31, .3, seg=36); ap = .48; T = _yer(s, (0, 0, 0), (0, 0, 22.5)); _yuz(s, 'siyahmli', 8, ap, .36, .24, 0, 0)
    _yuz(s, 'karbon', 8, ap + .005, .14, .12, 0, 0, only=(1, 3, 5, 7), t=.03); _yuz(s, 'gumus', 8, ap + .005, .24, .2, 0, 0, only=(0, 4), t=.03)
    for k in range(8): a = k * math.pi / 4; s.box('hucre', (.13, .27, .01), (.4 * math.cos(a), .4 * math.sin(a), .146), (0, 0, 45 * k), bev=0, uv=9)
    s.M = T; [s.sphere('gumus', .085, (.2 * math.cos(a), .2 * math.sin(a), -.02), 16) for a in (0, 2.09, 4.19)]; s.cyl('metal', .3, .02, (0, 0, .05), seg=36); [s.thruster((.15 * math.cos(a), .15 * math.sin(a), -.08), .025, (180, 0, 0)) for a in (1, 3.1, 5.2)]; s.export('orbiter_launcher')
@tip
def meson1():                                                        # Atomos Quark-LITE: kısa kutu, uçuş yönünde kenetlenme düzeni, iki panel
    s = S(.35); s.box('siyahmli', (.52, .6, .46)); s.box('metal', (.54, .02, .48), (0, -.31, 0)); s.tube('metal', .14, .08, (0, -.36, 0), (90, 0, 0), th=.15); s.lathe('gri', [(.1, 0), (.04, .1), (0, .1)], (0, -.32, 0), (90, 0, 0), 20); [_boru(s, 'koyu', .025, .05, (x, -.32, .17), (90, 0, 0), 'cam') for x in (-.19, .19)]; s.box('beyaz', (.4, .4, .012), (0, .02, -.236)); _sb(s, (.1, -.1, -.25), .04)
    [s.thruster((x, .3, z), .02, (-90, 0, 0)) for x in (-.18, .18) for z in (-.15, .15)]; s.cyl('koyu', .06, .05, (0, .32, 0), (90, 0, 0)); _gz(s, .15, .1, .23, .028); s.wings(.56, .2, .26, .2, segs=1, yoke=.03, cs=.06); s.export('meson1')
@tip
def ray1():                                                          # kutu gövde ve nadire bakan koni
    s = S(.3); s.box('gumus', (.5, .5, .42), (0, 0, .22)); s.bodycells((.5, .5, .42), (0, 0, .22), '+x-x+y-y', .055); s.box('hucre', (.44, .44, .008), (0, 0, .435), bev=0, uv=9); s.lathe('beyaz', [(.1, .02), (.32, -.42), (.305, -.42), (.09, .0), (0, .0)], seg=36); s.tube('metal', .325, .02, (0, 0, -.42), seg=36); s.cyl('koyu', .07, .06, (0, 0, -.04)); _gz(s, .15, .15, .43, .022); s.export('ray1')
@tip
def droid2():                                                        # Turion: kutu gövde, uzay gözlem kamerası, iki panel
    s = S(.32); s.box('siyahmli', (.5, .56, .72)); s.box('metal', (.52, .58, .02), (0, 0, -.365)); s.box('metal', (.52, .58, .02), (0, 0, .365)); s.box('beyaz', (.36, .012, .5), (0, .286, 0)); _tel(s, .11, .14, (-.06, -.28, .12), (90, 0, 0)); _boru(s, 'gri', .035, .07, (.14, -.28, .18), (90, 0, 0), 'cam'); s.box('altin', (.3, .012, .24), (0, -.286, -.18)); _tel(s, .075, .07, (.08, .08, -.37)); _sb(s, (-.12, -.12, -.38), .035); s.cyl('koyu', .05, .04, (0, 0, .39)); s.tube('metal', .055, .02, (0, 0, .41)); _gz(s, .17, .15, .37, .025); s.wings(.56, .64, .25, .15, segs=2, yoke=.1, cs=.06, cell='hucre_koyu'); s.export('droid2')
@tip
def otter_pup2():                                                    # Starfish Space: küçük gövde, uçta elektrostatik yakalama başlığı (Nautilus), iki panel
    s = S(.25); s.box('gumus', (.36, .36, .56), (0, .0, .0)); s.box('beyaz', (.28, .012, .42), (0, .184, 0)); s.box('altin', (.012, .28, .42), (0, 0, 0)); s.rod('metal', (0, -.18, 0), (0, -.36, 0), .02); s.cyl('koyu', .1, .03, (0, -.38, 0), (90, 0, 0), seg=28); s.tube('metal', .105, .02, (0, -.375, 0), (90, 0, 0)); [_boru(s, 'koyu', .025, .05, (x, -.18, .18), (90, 0, 0), 'cam') for x in (-.1, .1)]; s.cyl('koyu', .04, .04, (0, .2, .0), (90, 0, 0))
    s.tube('metal', .12, .03, (0, 0, -.295)); _sb(s, (.12, .1, -.29), .025); _gz(s, .1, .08, .28, .02); [s.thruster((x, -.18, z), .01, (90, 0, 0)) for x in (-.15, .15) for z in (-.24,)]; s.wings(.4, .33, .18, .2, segs=1, yoke=.04, cs=.05); s.export('otter_pup2')
@tip
def york_t1des():                                                    # York Tranche 1 gösterim uydusu; yalnız kutu + iki panel biçimi biliniyor
    s = S(.22); s.box('altin', (.24, .4, .42)); s.box('beyaz', (.18, .012, .3), (0, -.204, 0)); s.box('koyu', (.2, .3, .02), (0, 0, -.22)); s.patches(3, 4, .18, .28, (0, 0, -.235), .02, t=.006); s.cyl('gri', .03, .04, (.06, -.15, -.24), seg=14); s.sphere('koyu', .028, (.06, -.15, -.27), 14); _gz(s, .07, .1, .21, .02); s.wings(.4, .12, .12, .19, segs=1, yoke=.01, cs=.05); s.export('york_t1des')
@tip
def epic_athena():                                                   # HISat hücreleri taşıyan kısa silindir ve iki küçük panel; NASA'nın ışınım bütçesi teleskobu nadirde
    s = S(.22); s.cyl('metal', .17, .4, seg=28); [s.tube('gri', .175, .03, (0, 0, z)) for z in (-.18, .0, .18)]; [s.box('koyu', (.02, .1, .12), (.17 * math.cos(a), .17 * math.sin(a), z), (0, 0, math.degrees(a))) for a in np.arange(.52, 6.4, 1.047) for z in (-.09, .09)]; _tel(s, .06, .08, (.04, .03, -.2)); _boru(s, 'gumus', .03, .06, (-.08, -.04, -.2), (180, 0, 0), 'cam'); s.cyl('hucre', .15, .01, (0, 0, .206), seg=28, uv=10); _gz(s, .06, .08, .2, .018); s.wings(.36, .1, .17, .16, segs=1, yoke=.02, cs=.045); s.export('epic_athena')
@tip
def mercury_one():                                                   # Proteus Space: ESPA sınıfı küçük kutu
    s = S(.3); s.box('beyaz', (.4, .42, .72)); s.bodycells((.4, .42, .72), faces='+x-x+y', cs=.055, cell='hucre_koyu', inset=.07); s.box('metal', (.42, .44, .02), (0, 0, .365)); s.box('metal', (.42, .44, .02), (0, 0, -.365)); s.tube('metal', .15, .05, (0, 0, .4)); s.box('kucuk3_ten', (.3, .012, .3), (0, -.216, .1)); s.box('koyu', (.16, .02, .12), (0, -.222, .15)); _tel(s, .06, .05, (.08, .08, -.375)); s.box('altin', (.12, .1, .04), (-.09, -.08, -.395)); _sb(s, (.1, -.12, -.38), .025); _gz(s, .14, .16, .37, .02, 1); s.export('mercury_one')
@tip
def pandora():                                                       # NASA Pandora: Saturn gövdesi, 45 cm Cassegrain teleskop, üç bölmeli tek kanat
    s = S(.5); s.box('gumus', (.85, .85, .42), (0, 0, -.42)); s.box('beyaz', (.6, .012, .3), (0, .43, -.42)); s.box('beyaz', (.6, .012, .3), (0, -.43, -.42)); s.cyl('siyahmli', .3, .2, (0, 0, -.12), seg=32); s.lathe('gumus', [(.3, -.05), (.29, .1), (.29, .62), (.27, .62), (.27, .1), (0, .08)], seg=36); s.cyl('cam', .225, .02, (0, 0, .1), seg=32); s.cyl('koyu', .06, .06, (0, 0, .5), seg=16); [s.rod('koyu', (.05 * math.cos(a), .05 * math.sin(a), .5), (.27 * math.cos(a), .27 * math.sin(a), .5), .006, 4) for a in (0, 2.09, 4.19)]
    s.box('ayna', (.5, .02, .4), (0, .36, .1)); [s.rod('metal', (x, .3, .1), (x, .36, .1), .012) for x in (-.15, .15)]; _gz(s, .3, -.33, -.21, .035); _sb(s, (.3, .25, -.64), .035); s.tube('metal', .3, .04, (0, 0, -.64)); s.array(.95, 2.75, (.425, 0, -.3), 1, segs=3, yoke=.35, cs=.09, cell='hucre_koyu'); s.export('pandora')
@tip
def stpsat7():                                                       # kutu gövde, tepede ve yanda deney aletleri, iki kanat
    s = S(.6); s.box('altin', (.9, .95, 1.5), (0, 0, -.1)); s.box('beyaz', (.65, .012, .9), (0, -.48, 0)); s.box('beyaz', (.65, .012, .9), (0, .48, 0)); s.box('metal', (.95, 1.0, .04), (0, 0, .67)); s.box('gumus', (.3, .3, .26), (-.22, .2, .82)); _tel(s, .1, .28, (.2, .22, .69), (0, 0, 0)); s.box('koyu', (.22, .3, .14), (.2, -.25, .76)); s.cyl('beyaz', .06, .25, (-.25, -.28, .8), seg=16); s.tube('metal', .3, .08, (0, 0, -.89)); s.dish(.13, (.3, .3, -.88), (180, 0, 0)); [s.tracker((x, -.45, .5), .04, (70, x * 60, 0)) for x in (-.3, .3)]; s.wings(.9, 1.65, .45, .3, segs=3, yoke=.38, cs=.1); s.export('stpsat7')
@tip
def puma():                                                          # VICTUS HAZE yakınlaşma uydusu (Rocket Lab); yalnız küçük kutu biçimi biliniyor
    s = S(.18); s.box('koyu', (.36, .36, .36)); s.bodycells((.36, .36, .36), faces='+x-x+z', cs=.045, cell='hucre_koyu'); s.box('metal', (.38, .38, .012), (0, 0, -.185)); _tel(s, .055, .04, (-.06, -.18, .05), (90, 0, 0)); _boru(s, 'gri', .025, .035, (.09, -.18, .08), (90, 0, 0), 'cam'); s.box('altin', (.16, .012, .1), (0, -.184, -.1)); s.thruster((0, .18, 0), .025, (-90, 0, 0)); [s.thruster((x, .18, z), .008, (-90, 0, 0)) for x in (-.14, .14) for z in (-.14, .14)]; s.tracker((.1, .1, .18), .018, (25, 20, 0)); s.export('puma')
@tip
def meridian_fcl():                                                  # ince daire biçimli yansıtma dizisi anten (reflectarray), arkasında küçük gövde, iki panel
    s = S(.4); s.cyl('kucuk3_ten', 1.0, .025, (0, 0, -.06), seg=48); s.tube('gri', 1.0, .04, (0, 0, -.06), seg=48, th=.03); [s.tube('beyaz', r, .004, (0, 0, -.076), seg=48, th=.02) for r in (.2, .4, .6, .8)]; s.box('gumus', (.5, .5, .2), (0, 0, .06)); s.box('beyaz', (.4, .4, .012), (0, 0, .165)); s.box('koyu', (.14, .14, .04), (0, 0, -.09)); _gz(s, .18, .18, .16, .025); s.wings(.7, .85, .98, .0, segs=2, yoke=.15, cs=.07, cell='hucre_koyu'); s.export('meridian_fcl')
@tip
def starburst():                                                     # Portal Space Systems: tank çevresine kurulu şase, çok sayıda itici, iki kanat
    s = S(.5); s.cyl('metal', .55, .06, (0, 0, .36), seg=8); s.cyl('metal', .55, .06, (0, 0, -.36), seg=8); [s.rod('metal', (.5 * math.cos(a), .5 * math.sin(a), -.36), (.5 * math.cos(a), .5 * math.sin(a), .36), .022) for a in np.arange(0, 6.2, .785)]; s.sphere('gumus', .33, seg=28); _yuz(s, 'siyahmli', 8, .47, .36, .6, 0, 22.5, only=(0, 2, 4, 6)); _yuz(s, 'beyaz', 8, .475, .3, .3, .08, 22.5, only=(1, 5)); s.thruster((0, 0, -.38), .08, (180, 0, 0)); [s.thruster((.38 * math.cos(a), .38 * math.sin(a), -.38), .03, (180, 0, 0)) for a in np.arange(.785, 6.3, 1.571)]
    s.box('gri', (.4, .3, .16), (.05, .1, .46)); s.box('koyu', (.2, .012, .3), (0, -.53, .0)); _tel(s, .06, .1, (-.25, -.2, .38), (0, 0, 0)); _gz(s, .3, -.05, .38, .03); s.wings(.85, 1.55, .5, .2, segs=3, yoke=.4, cs=.09, cell='hucre_koyu'); s.export('starburst')
@tip
def varda_w7():                                                      # kendi gövdesiyle Varda: kesik koni; bir uçta 90 cm geri dönüş kapsülü, geniş uçta hücre kaplı servis bölümü
    s = S(.5); s.lathe('kucuk3_ak', [(.0, .5), (.12, .5), (.2, .46), (.45, .02), (.45, -.03), (.36, -.08)], seg=40); s.lathe('kucuk3_kizil', [(.455, .02), (.46, -.04), (.4, -.09), (0, -.12)], seg=40); s.cyl('koyu', .11, .02, (0, 0, .5)); s.lathe('gri', [(.4, -.08), (.68, -.22), (.68, -.48), (.6, -.5), (0, -.5)], seg=12); _yuz(s, 'hucre_koyu', 12, .657, .32, .23, -.35, 15, cs=.06)
    for k in range(12): a = k * math.pi / 6 + .262; T = _yer(s, (.53 * math.cos(a), .53 * math.sin(a), -.143), (0, 0, math.degrees(a))); s.box('gumus', (.24, .2, .01), (0, 0, 0), (0, 27, 0), bev=0); s.M = T
    [s.thruster((.3 * math.cos(a), .3 * math.sin(a), -.5), .035, (180, 0, 0)) for a in np.arange(.785, 6.3, 1.571)]; s.tube('metal', .4, .05, (0, 0, -.52)); s.box('beyaz', (.16, .16, .03), (0, 0, -.51)); s.export('varda_w7')
@tip
def maxwell():                                                       # Pioneer gövdesi; GCAT panel sayısından emin değil
    def yuk(s, z): s.box('gumus', (.5, .5, .16), (0, 0, z - .08)); s.cyl('beyaz', .2, .03, (0, 0, z - .17), seg=28); s.cyl('koyu', .06, .05, (0, 0, z - .2)); s.box('altin', (.6, .012, .3), (0, -.455, .05)); s.tube('metal', .2, .04, (0, 0, .38))
    _uzun('maxwell', .85, .9, .62, .8, 1.3, 'siyahmli', .25, 2, yuk)
@tip
def merlin1():
    s = S(.3); s.box('koyu', (.5, .5, .62), (0, 0, .12)); s.bodycells((.5, .5, .62), (0, 0, .12), '+x-x+y-y+z', .055, 'hucre_koyu', .05); s.cyl('kucuk3_kahve', .23, .2, (0, 0, -.28), seg=28); s.tube('metal', .235, .04, (0, 0, -.38), th=.09, seg=36); s.cyl('cam', .2, .012, (0, 0, -.382), seg=32); s.cyl('koyu', .07, .03, (0, 0, -.385), seg=16)
    s.box('gri', (.52, .52, .02), (0, 0, -.19)); [s.box('beyaz', (.1, .012, .1), (x, -.258, -.1)) for x in (-.15, .15)]; s.array(.46, .24, (.25, 0, .42), 1, segs=1, yoke=.01, cs=.055, cell='hucre_koyu'); s.array(.46, .24, (-.25, 0, .42), -1, segs=1, yoke=.01, cs=.055, cell='hucre_koyu'); _gz(s, .15, .1, .43, .022, 1); s.export('merlin1')
