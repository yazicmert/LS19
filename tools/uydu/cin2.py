# lookstar19 uydu tasarımları, grup: cin2 (Çin alçak/orta yörünge). tools/uydu_tipleri.py tarafından çalıştırılır (S, tip, math, Matrix … oradan gelir).
MATS['cin2_kahve'] = ((0.30, 0.26, 0.23), 0.3, 0.5, None); MATS['cin2_mavi'] = ((0.60, 0.67, 0.75), 0.4, 0.2, None); MATS['cin2_kirmizi'] = ((0.45, 0.10, 0.07), 0.0, 0.6, None)
YON = {'+z': (0, 0, 0), '-z': (180, 0, 0), '+y': (-90, 0, 0), '-y': (90, 0, 0), '+x': (0, 90, 0), '-x': (0, -90, 0)}
def yon(r): return YON[r] if isinstance(r, str) else r
def cer(s, loc, r):                                                 # yerel çerçeve: +Z = bakış yönü; eskisini döndürür
    T = s.M; s.M = T @ Matrix.Translation(loc) @ Euler([math.radians(a) for a in yon(r)]).to_matrix().to_4x4(); return T
def kanat(s, w, l, x0, y=0, z=0, rot=0, yan=(1, -1), **k):          # iki kanat aynı yöne bakar (rot > 0: uçuş yönüne yatar)
    [s.array(w, l, (d * x0, y, z), d, rot=d * rot, **k) for d in yan]
def yuz(s, m, faces, size, c=(0, 0, 0), a=.75, b=.75, t=None, da=0, db=0):   # yüzeye oturan ince levha (a, b: yüz oranı)
    t = t or .02 * s.u
    for f in faces.split():
        ax = 'xyz'.index(f[1]); g = 1 if f[0] == '+' else -1; o = [i for i in range(3) if i != ax]; d = [0] * 3; p = list(c)
        d[ax] = t; d[o[0]] = size[o[0]] * a; d[o[1]] = size[o[1]] * b; p[ax] += g * (size[ax] / 2 + t * .4); p[o[0]] += da * size[o[0]]; p[o[1]] += db * size[o[1]]; s.box(m, d, p, bev=0)
def kose(s, size, c=(0, 0, 0), m='metal', w=None):                  # dört dikey köşe profili
    w = w or .035 * s.u; [s.box(m, (w, w, size[2] * 1.005), (c[0] + i * (size[0] - w * .8) / 2, c[1] + j * (size[1] - w * .8) / 2, c[2]), bev=0) for i in (-1, 1) for j in (-1, 1)]
def kam(s, r, h, loc, to='-z', m='siyahmli', seg=24):               # mercekli kamera/teleskop kovanı; loc: dip
    T = cer(s, loc, to); s.lathe(m, [(0, -h * .05), (r, -h * .05), (r, h), (r * .9, h), (r * .88, h * .4), (0, h * .4)], seg=seg); s.cyl('cam', r * .86, h * .03, (0, 0, h * .43), seg=seg); s.M = T
def kkam(s, w, d, h, loc, to='-z', m='siyahmli'):                   # dikdörtgen ağızlı kamera
    T = cer(s, loc, to); s.box(m, (w, d, h), (0, 0, h * .5)); s.box('cam', (w * .78, d * .7, h * .03), (0, 0, h * 1.01), bev=0); s.M = T
def sk(s, loc, to='-z', l=.15, m='beyaz'):                          # küçük TT&C anteni: çubuk + koni
    T = cer(s, loc, to); s.cyl('metal', l * .08, l, (0, 0, l * .5), seg=6); s.cyl(m, l * .2, l * .35, (0, 0, l * 1.1), r2=l * .1, seg=10); s.M = T
def veri(s, loc, r, to='-z', m='beyaz', kol=None):                  # gimballi veri çanağı; loc: gövde yüzeyi
    k = kol or r * .9; T = cer(s, loc, to); s.cyl('gri', r * .13, k, (0, 0, k * .5), seg=8); s.box('koyu', (r * .5, r * .4, r * .4), (0, 0, k)); s.dish(r, (0, 0, k + r * .35), (0, 0, 0), m=m, fd=.38, seg=18); s.M = T
def halka(s, r, h, loc, to='-z', m='metal'): T = cer(s, loc, to); s.tube(m, r, h, (0, 0, h * .5), th=.1); s.M = T
def itki(s, loc, r, to='+y'): s.thruster(loc, r, yon(to))
def duz(s, w, l, loc, nx, ny, r, m='beyaz', el='yama', to='-z', t=None):   # düz dizi anten; loc: gövde yüzeyi
    t = t or .04 * s.u; T = cer(s, loc, to); s.box(m, (w, l, t), (0, 0, t / 2)); s.patches(nx, ny, w * .94, l * .94, (0, 0, t * 1.05), r, el, 6, t * .4); s.M = T
def heliks(s, loc, r, h, to='-z', n=4, m='metal'):
    T = cer(s, loc, to); s.cyl('beyaz', r * 1.5, h * .05, (0, 0, 0), seg=14); s.cyl('beyaz', r * .25, h, (0, 0, h / 2), seg=6); P = [(r * math.cos(i * .7854), r * math.sin(i * .7854), h * i / (n * 8)) for i in range(n * 8 + 1)]
    [s.rod(m, a, b, r * .1, 4) for a, b in zip(P, P[1:])]; s.M = T
def yil(s, loc, r, *acilar): [s.tracker((loc[0] + i * r * 2.6, loc[1], loc[2]), r, a) for i, a in enumerate(acilar)]


# ==== resme bakılarak çizilenler ====
def _piesat(ad, n):                                                 # küp gövde, altında uzun düz SAR anteni, dikey duran kanatlar
    s = S(.6); B = (1.0, .85, .95); s.box('gumus', B, (0, 0, .1)); yuz(s, 'cin2_mavi', '+x -x', B, (0, 0, .1), .9, .9); yuz(s, 'gumus', '+z', B, (0, 0, .1), .9, .9)
    s.box('gri', (2.0, .72, .05), (0, 0, -.5)); s.box('anten', (1.94, .68, .02), (0, 0, -.53)); s.grid('gri', 8, 2, 1.94, .68, (0, 0, -.545), .008)
    for x in (-.75, -.35, .35, .75): s.box('koyu', (.14, .1, .06), (x, -.15, -.45)); s.box('koyu', (.14, .1, .06), (x, .2, -.45))
    [s.rod('gri', (d * .48, y, -.2), (d * .9, y, -.48), .012) for d in (1, -1) for y in (-.25, .25)]
    [s.tracker((x, .2, .55), .04, (a, 0, 0)) for x, a in ((-.3, 20), (.3, -20))]; sk(s, (-.38, -.3, .57), '+z', .1); sk(s, (.38, -.3, .57), '+z', .1); itki(s, (0, .43, .2), .05)
    kanat(s, .68, .5 * n, .52, .15, .12, 78, segs=n, yoke=.02, cs=.06, back='gri'); s.export(ad)
@tip
def piesat_ana(): _piesat('piesat_ana', 3)
@tip
def piesat_yardimci(): _piesat('piesat_yardimci', 2)
@tip
def tansat():
    s = S(1); B = (1.5, 1.5, 1.35); s.box('altin', B, (0, 0, .1)); halka(s, .55, .14, (0, 0, .77), '+z'); s.box('beyaz', (.9, .02, .7), (0, .76, .15)); s.box('siyahmli', (1.3, 1.3, .05), (0, 0, -.6))
    kam(s, .2, .75, (-.42, .35, -.78), (90, 0, 0), 'siyahmli'); kam(s, .15, .7, (0, .35, -.78), (100, 0, 0), 'siyahmli'); s.box('siyahmli', (.62, .5, .3), (-.25, .1, -.78)); s.box('gri', (.4, .62, .3), (.42, -.12, -.78)); kam(s, .11, .22, (.42, -.2, -.92), '-z', 'gri'); kam(s, .09, .3, (.45, .4, -.8), (150, 0, 0), 'gumus')
    s.box('cin2_kirmizi', (.22, .05, .22), (.2, -.77, .3)); s.cyl('bakir', .08, .22, (.2, -.88, .3), (90, 0, 0)); sk(s, (-.5, -.6, -.62), '-z', .22); sk(s, (.6, -.6, .78), '+z', .16); [itki(s, (x, .2, .78), .05, '+z') for x in (-.65, .65)]
    kanat(s, 1.45, 3.65, .76, 0, .15, 25, segs=3, yoke=.6, cs=.1); s.export('tansat')
@tip
def sdgsat():                                                       # tek kanat (4 bölme), açık yükler ve güneşlik
    s = S(.7); s.box('altin', (.85, .85, 1.0)); s.box('altin', (.06, .95, 1.12), (-.44, 0, .02)); s.box('gri', (.7, .75, .05), (0, 0, -.52))
    [kkam(s, .3, .34, .32, (x, -.18, -.52), (180 - 8, 0, 0), 'beyaz') for x in (-.18, .18)]; kkam(s, .42, .3, .3, (.05, .22, -.52), '-z', 'gumus'); [s.box('beyaz', (.3, .012, .2), (x, -.44, -.72), (-25, 0, 0), bev=0) for x in (-.18, .18)]
    [s.tracker((-.3 + i * .16, -.43, .2), .05, (70, 0, 0)) for i in range(3)]; s.box('gri', (.5, .06, .1), (-.14, -.44, .2)); s.box('siyahmli', (.75, .5, .012), (0, .66, -.42), (-25, 0, 0), bev=0); s.box('siyahmli', (.4, .75, .012), (-.62, 0, -.42), (0, -25, 0), bev=0)
    sk(s, (-.32, .3, -.54), '-z', .28); s.cyl('metal', .06, .1, (-.32, .3, -.86), r2=.03, seg=12); halka(s, .3, .08, (0, 0, .5), '+z'); itki(s, (.2, .43, .2), .04)
    kanat(s, .85, 2.0, .43, 0, .3, 20, (1,), segs=4, yoke=.12, cs=.07, cell='hucre_koyu', back='karbon'); s.export('sdgsat')
@tip
def daqi():                                                         # DQ-1/2: gümüş kaplı uzun gövde, lidar teleskobu, tek siyah kanat
    s = S(1.3); B = (1.5, 2.2, 2.3); s.box('gumus', B, (0, 0, .5)); yuz(s, 'beyaz', '-x', B, (0, 0, .5), .8, .8); halka(s, .6, .15, (0, 0, 1.65), '+z'); s.box('siyahmli', (1.45, 2.1, .3), (0, 0, -.75))
    kam(s, .52, .95, (-.15, -.45, -.9), '-z', 'siyahmli'); s.box('gumus', (.7, .7, .6), (-.2, .6, -1.15)); kam(s, .13, .25, (-.35, .5, -1.45)); kkam(s, .3, .35, .5, (.5, .55, -.9), '-z', 'gumus'); kkam(s, .25, .3, .35, (.52, -.75, -.9), '-z', 'koyu')
    veri(s, (.6, -.1, -.9), .16); sk(s, (-.6, 1, -.9), '-z', .3); [s.tracker((x, 1.12, 1.2), .08, (-60, x * 40, 0)) for x in (-.4, 0, .4)]; itki(s, (0, 1.1, .3), .09); [s.box('altin', (.05, .4, .4), (-.77, y, -.3)) for y in (-.6, .6)]
    kanat(s, 2.3, 6.7, .76, 0, .8, 30, (1,), segs=3, yoke=.75, cs=.13, cell='hucre_koyu', back='karbon'); s.export('daqi')
def _cbers(ad, B, yuk, w, l, yoke, rot=20, zk=0, koyu=False):        # Phoenix Eye: folyo kaplı prizma, tek kanat, üçgen boyunduruk
    s = S(1.2); s.box('altin', B); s.box('gri', (B[0] * 1.01, B[1] * 1.01, .04), (0, 0, B[2] * .12)); halka(s, .55, .15, (0, 0, B[2] / 2), '+z')
    s.tracker((-.3, -B[1] / 2, B[2] * .33), .11, (70, 0, 0)); s.tracker((.2, B[1] / 2, B[2] * .33), .11, (-70, 0, 0)); itki(s, (0, B[1] / 2, -.2), .07); [itki(s, (x, 0, B[2] / 2), .05, '+z') for x in (-.75, .75)]
    yuk(s, -B[2] / 2); x0 = B[0] / 2; kanat(s, w, l, x0, 0, zk, rot, (1,), segs=3, yoke=yoke, cs=.13, cell='hucre_koyu' if koyu else 'hucre'); s.export(ad)
@tip
def cbers4():
    def yuk(s, z):
        s.box('bakir', (1.95, 1.7, .35), (0, 0, z + .02)); z -= .15; kkam(s, .55, .6, .32, (-.45, -.2, z), '-z', 'gri'); kkam(s, .5, .75, .3, (.5, -.3, z), '-z', 'siyahmli'); s.box('koyu', (.55, .8, .03), (.5, -.3, z - .42), (0, 18, 0)); kam(s, .22, .42, (.05, .35, z), '-z', 'koyu')
        s.box('koyu', (.4, .5, .03), (-1.0, .1, z - .1), (0, 35, 0)); veri(s, (-.65, .65, z), .27, kol=.35); veri(s, (.7, .62, z), .27, kol=.12); s.cyl('yansitici', .06, .62, (.85, .2, z - .3)); sk(s, (-.2, -.7, z), '-z', .5); kkam(s, .3, .3, .22, (0, -.6, z), '-z', 'gri')
    _cbers('cbers4', (2.0, 1.8, 2.6), yuk, 2.6, 6.2, .75, 28, -.2)
@tip
def zy1_02c():                                                      # iki kamera bir uçta, siyah kanat (fotoğraf)
    def yuk(s, z):
        s.box('siyahmli', (1.6, 1.4, .1), (0, 0, z)); [(kam(s, .2, .55, (x, -.35, z - .05), (180 + a, 0, 0), 'gumus'), s.cyl('cin2_kirmizi', .21, .04, (x, -.35 + .6 * math.sin(math.radians(a)), z - .05 - .6 * math.cos(math.radians(a))), (a, 0, 0))) for x, a in ((-.4, -12), (.1, -4))]
        s.box('gumus', (.9, .6, .4), (-.15, .35, z - .22)); kkam(s, .4, .5, .35, (.55, .2, z), '-z', 'gumus'); veri(s, (.6, -.65, z), .2); sk(s, (-.75, .75, z), '-z', .3); s.box('beyaz', (.9, .03, .8), (-.2, -.9, .1)); s.box('siyahmli', (.3, .2, .3), (.65, -.95, .6)); s.cyl('koyu', .15, .2, (-.55, -.98, .75), (90, 0, 0))
    _cbers('zy1_02c', (2.0, 1.8, 2.5), yuk, 2.0, 6.2, .75, 35, .1, True)
@tip
def zy1_02d():                                                      # 02D/02E: tayfölçer + çok bantlı kamera, kanat koyu
    def yuk(s, z):
        kkam(s, .75, .65, .6, (-.45, 0, z), '-z', 'gumus'); kkam(s, .55, .8, .5, (.4, -.1, z), '-z', 'siyahmli'); s.box('beyaz', (.6, .02, .5), (.4, -.53, z - .3)); s.box('gumus', (.5, .35, .3), (.4, .62, z - .15)); veri(s, (-.75, -.65, z), .2); veri(s, (.8, .62, z), .16, kol=.35); sk(s, (-.75, .7, z), '-z', .4); yuz(s, 'beyaz', '-x -y', (2, 1.8, 2.1), (0, 0, 0), .7, .45, db=.2)
    _cbers('zy1_02d', (2.0, 1.8, 2.1), yuk, 2.0, 6.2, .75, 35, .1)
@tip
def zy2():                                                          # keşif: tek büyük eğik aynalı kamera
    def yuk(s, z):
        s.box('siyahmli', (1.4, 1.5, .12), (0, 0, z)); s.box('altin', (1.1, 1.0, .75), (-.1, .1, z - .4)); kam(s, .42, .45, (-.1, -.05, z - .75), '-z', 'siyahmli'); veri(s, (.75, -.65, z), .22); sk(s, (-.8, .7, z), '-z', .35); yuz(s, 'beyaz', '-x', (2, 1.8, 2.0), (0, 0, 0), .6, .6)
    _cbers('zy2', (2.0, 1.8, 2.0), yuk, 2.0, 6.95, .8, 20, .2)
@tip
def zy3():                                                          # üç hatlı kamera (ileri, nadir, geri) + çok bantlı kamera; iki kanat 3'er bölme
    s = S(1.2); B = (2.0, 1.9, 2.0); s.box('altin', B, (0, 0, .25)); yuz(s, 'beyaz', '-y', B, (0, 0, .25), .45, .4, db=-.2, da=.15); yuz(s, 'siyahmli', '+y', B, (0, 0, .25), .7, .6); halka(s, .55, .15, (0, 0, 1.25), '+z'); s.box('gumus', (1.5, 1.4, .12), (0, 0, -.8))
    for a, x in ((22, -.42), (0, -.05), (-22, .3)): kam(s, .17, .85, (x, .35 * (a < 0) - .35 * (a > 0), -.75), (180 - a, 0, 0), 'gumus'); s.box('gumus', (.36, .5, .3), (x, 0, -.95))
    kkam(s, .32, .6, .55, (.72, 0, -.8), '-z', 'siyahmli'); s.cyl('koyu', .24, .1, (-.55, -1.0, .85), (90, 0, 0)); s.cyl('koyu', .15, .25, (.1, -1.05, .9), (90, 0, 0)); [s.tracker((x, -.75, -.8), .07, (120, 0, 0)) for x in (.25, .5)]
    [veri(s, (x, .75, -.75), .17, kol=.3, m='bakir') for x in (-.7, .7)]; itki(s, (0, .95, .3), .08); kanat(s, 1.75, 3.25, 1.0, 0, .3, 30, segs=3, yoke=.72, cs=.12); s.export('zy3')


@tip
def otb():                                                          # dört kanat üst yüzde artı biçiminde, hücreler başucuna bakar
    s = S(.5); B = (.6, .6, .92); s.box('gri', B); s.bodycells((.6, .6, .55), (0, 0, .16), '+x-x-y', .05); s.box('beyaz', (.5, .02, .5), (0, .3, .16)); s.box('cin2_kahve', (.63, .63, .3), (0, 0, -.32)); s.box('gri', (.6, .6, .02), (0, 0, -.48))
    for y in ('+x', '-x', '+y', '-y'): T = cer(s, {'+x': (.315, .1, -.32), '-x': (-.315, .1, -.32), '+y': (.1, .315, -.32), '-y': (.1, -.315, -.32)}[y], y); s.cyl('altin', .06, .02, seg=16); s.cyl('metal', .02, .05, seg=8); s.M = T
    s.lathe('koyu', [(.24, 0), (.24, .05), (.18, .06), (.16, .03), (.1, .05), (.07, .09), (0, .09)], (0, 0, .47)); [s.cyl('cin2_kahve', .05, .04, (x, y, .49), seg=14) for x, y in ((-.22, -.22), (.22, .22))]; s.cyl('koyu', .035, .13, (.1, 0, -.55), (180, 0, 0), r2=.012, seg=12); [s.cyl('cin2_kahve', .05, .06, (x, .2, -.52), seg=14) for x in (-.2, .2)]
    for k in range(4): T = s.M; s.M = T @ Matrix.Rotation(math.pi / 2 * k, 4, 'Z'); s.array(.62, 1.12, (.31, 0, .46), segs=1, yoke=.07, cs=.05, back='gri'); s.cyl('altin', .045, .025, (.94, 0, .44), seg=12); s.cyl('beyaz', .05, .012, (.94, 0, .475), seg=12); s.M = T
    s.export('otb')
def _sstl(s, w, d, h, m='gri'):                                     # RapidEye/SSTL-150 yapısı: iki yan panel hücreli, arka panel hücreli, ön-üst açık
    s.box(m, (.03, d, h), (-w / 2, 0, 0)); s.box(m, (.03, d, h), (w / 2, 0, 0)); s.box(m, (w, .03, h), (0, d / 2, 0)); s.box(m, (w, d, .03), (0, 0, h / 2)); s.box(m, (w, d * .55, .03), (0, d * .22, -h / 2)); s.box(m, (w, d * .55, h * .96), (0, d * .2, 0), bev=0)
    s.bodycells((w + .03, d, h), (0, 0, 0), '+x-x', .06, inset=.08); s.bodycells((w, d + .03, h), (0, 0, 0), '+y', .06, inset=.08)
@tip
def kazeosat2():                                                    # hücreler gövdede; mavi kamera kutusu, siyah güneşlik nadire bakar
    s = S(.6); w, d, h = .8, .85, 1.05; _sstl(s, w, d, h); s.box('gumus', (.5, .3, .5), (0, -.2, .2)); s.prism('gumus', [(-.25, 0), (.25, 0), (.12, .16), (-.12, .16)], .42, (0, -.34, .2), (0, 0, 180)); kam(s, .17, .42, (-.05, -.22, -.05), '-z', 'karbon'); s.box('altin', (.16, .16, .2), (.24, -.26, -.18)); s.box('beyaz', (.2, .16, .02), (.24, -.27, -.3))
    [s.tracker((x, -.34, .5), .06, (35, a, 0)) for x, a in ((-.12, -18), (.12, 18))]; [(s.cyl('gri', .06, .07, (x, .1, -h / 2 - .04)), s.box('koyu', (.09, .09, .08), (x, .1, -h / 2 - .1)), s.box('karbon', (.07, .14, .07), (x, .02, -h / 2 - .1))) for x in (-.27, .27)]; [s.cyl('cin2_kahve', .04, .02, (x, .32, h / 2 + .02), seg=12) for x in (-.3, .3)]; halka(s, .25, .05, (0, .1, h / 2), '+z')
    s.export('kazeosat2')
@tip
def sapphire():                                                     # uzay gözetleme teleskobu: açık yüzden çıkan beyaz kovan, üç siyah yıldızizler
    s = S(.6); w, d, h = .8, .85, 1.0; _sstl(s, w, d, h, 'gri'); s.bodycells((w, d * .8, h + .04), (0, d * .08, 0), '+z', .06, inset=.05); s.box('beyaz', (.6, .3, .75), (0, -.22, 0)); s.box('altin', (.38, .22, .34), (-.05, -.3, .22)); kam(s, .13, .5, (-.05, -.38, .2), (100, 0, 0), 'gumus')
    for x, z, a in ((.24, .3, 20), (.24, -.05, 0), (-.28, -.12, -20)): T = cer(s, (x, -.36, z), (100, a, 0)); s.box('gri', (.09, .09, .1), (0, 0, .04)); s.lathe('karbon', [(.05, .06), (.12, .3), (.11, .3), (.045, .08), (0, .08)], seg=4); s.M = T
    s.box('koyu', (.3, .05, .22), (-.05, -.38, -.28)); s.grid('gri', 4, 1, .3, .22, (-.05, -.41, -.28), .008); [s.cyl('cin2_kahve', .045, .025, (x, -.36, h / 2 + .025), seg=14) for x in (-.3, 0, .3)]; [s.cyl('cin2_kahve', .045, .025, (x, .2, -h / 2 - .02), seg=14) for x in (-.3, .3)]; sk(s, (.15, -.36, h / 2), '+z', .1); sk(s, (-.3, .35, -h / 2), '-z', .1); s.export('sapphire')
@tip
def tds1():                                                         # nadirde dört sarmallı GNSS-R anteni, ön yüzde altimetre levhası, siyah X-bant boynuzu
    s = S(.5); w, d, h = .5, .77, .9; _sstl(s, w, d, h, 'gri'); s.box('gumus', (.32, .2, .3), (.02, -.18, -.15)); s.box('siyahmli', (.18, .16, .2), (-.12, -.2, .2)); s.box('yama', (.42, .03, .42), (0, -.44, .16)); s.box('altin', (.44, .015, .44), (0, -.425, .16)); [s.rod('koyu', (x, -.42, z), (x, -.1, z), .015) for x in (-.15, .15) for z in (0, .32)]; kam(s, .05, .15, (0, -.36, .42), (60, 0, 0), 'karbon')
    s.box('altin', (.3, .3, .05), (0, .02, -.49)); [(s.cyl('beyaz', .055, .012, (x, y + .02, -.52), seg=16), s.cyl('yama', .035, .016, (x, y + .02, -.522), seg=12)) for x in (-.07, .07) for y in (-.07, .07)]
    s.cyl('gri', .06, .1, (.17, .25, -.5)); s.lathe('karbon', [(.03, 0), (.09, .22), (.08, .22), (.02, .02), (0, .02)], (.17, .25, -.58), (155, 0, 0), 4); s.cyl('gumus', .06, .12, (-.16, .27, -.52), (180, 0, 0), r2=.015, seg=14); s.cyl('metal', .012, .22, (-.16, .27, -.68), seg=8); [s.cyl('cin2_kahve', .04, .02, (x, -.3, -.46), seg=14) for x in (-.19, .19)]; s.export('tds1')
@tip
def beijing1():                                                     # DMC tipi kutu: hücreler ±X ve başucunda, 4 m'lik CMT teleskobu ve geniş alan kamerası nadirde
    s = S(.5); B = (.8, .8, .75); s.box('gri', B); s.bodycells(B, (0, 0, 0), '+x-x+z', .05); s.box('gumus', (.7, .02, .6), (0, -.41, 0)); kam(s, .16, .14, (-.15, 0, -.37), '-z', 'koyu'); [kam(s, .055, .1, (.22, y, -.37), (180, 0, 0), 'gumus', 14) for y in (-.25, -.1, .05)]; [kam(s, .055, .1, (.34, y, -.37), (180, 0, 0), 'gumus', 14) for y in (-.25, -.1, .05)]
    [s.rod('metal', (x, y, .37), (x * 1.05, y * 1.05, .47), .008) for x in (-.36, .36) for y in (-.36, .36)]; s.cyl('beyaz', .05, .04, (.25, .28, -.4)); s.cyl('beyaz', .05, .04, (-.3, .3, -.4)); s.tracker((-.2, .4, .15), .05, (-70, 0, 0)); itki(s, (.2, .41, -.1), .03); s.export('beijing1')
def _gaojing(ad, B, kr, kh, w, l, n, geri=False, dome=True):         # CAST3000B: folyo kutu, nadirde siyah kovan, gerdirme çubuklu iki kanat
    s = S(1); s.box('altin', B); z = B[2] / 2; yuz(s, 'beyaz', '-y', B, (0, 0, 0), .55, .45, da=.12); yuz(s, 'beyaz', '-y', B, (0, 0, 0), .25, .75, da=.05); yuz(s, 'beyaz', '-x +x', B, (0, 0, 0), .5, .4, db=-.1); s.box('gri', (B[0] * 1.01, B[1] * 1.01, .05), (0, 0, z))
    halka(s, kr * .95, .1, (0, 0, z), '+z'); dome and s.sphere('gumus', kr * .55, (0, 0, z), 18); kam(s, kr, kh, (0, 0, -z), '-z', 'siyahmli', 28); [s.cyl('koyu', kr * 1.02, .03, (0, 0, -z - kh * a), seg=28) for a in (.3, .6)]
    [s.box('koyu', (.2, .16, .2), (x * B[0] * .36, -B[1] / 2 - .08, -z * .4)) for x in (-1, 1)]; [s.cyl('koyu', .08, .12, (x * B[0] * .36, -B[1] / 2 - .2, -z * .45), (110, 0, 0)) for x in (-1, 1)]; veri(s, (-B[0] * .38, -B[1] * .36, -z), .11); sk(s, (B[0] * .4, B[1] * .38, -z), '-z', .2)
    x0 = B[0] / 2; kanat(s, w, l, x0, 0, z * .85, 0, segs=n, yoke=.08, cs=.09); [s.rod('koyu', (d * x0, y, -z * .55), (d * (x0 + l * .52), y, z * .8), .012, 4) for d in (1, -1) for y in (-w * .4, w * .4)]; s.export(ad)
@tip
def gaojing_neo1(): _gaojing('gaojing_neo1', (1.4, 1.4, .95), .42, .8, 1.3, 2.1, 2)
@tip
def gaojing_neo3():                                                 # geniş tarama: yan yana iki yatık kamera
    s = S(1); B = (1.5, 1.4, 1.1); s.box('altin', B); yuz(s, 'beyaz', '-y -x', B, (0, 0, 0), .6, .5); s.box('siyahmli', (1.4, 1.2, .1), (0, 0, -.58)); [(kkam(s, .55, .95, .55, (x, 0, -.6), (180, a, 0), 'siyahmli')) for x, a in ((-.34, -8), (.34, 8))]; halka(s, .45, .1, (0, 0, .55), '+z'); yil(s, (-.4, .68, .45), .07, (-60, -25, 0), (-60, 25, 0)); veri(s, (.55, -.62, -.6), .13); sk(s, (-.6, -.62, -.6), '-z', .2)
    itki(s, (.3, .7, 0), .05); kanat(s, 1.35, 2.3, .75, 0, .4, 15, segs=2, yoke=.25, cs=.09); s.export('gaojing_neo3')
@tip
def gaojing_neo2():                                                 # X-bant SAR: uzun düz anten uçuş yönünde, gövde üstünde
    s = S(1); B = (1.1, 1.3, 1.1); s.box('gumus', B, (0, 0, .25)); yuz(s, 'beyaz', '-y +y', B, (0, 0, .25), .7, .5); duz(s, .75, 3.6, (0, 0, -.38), 1, 1, .001, 'gri', 'anten', '-z', .08); [s.box('anten', (.68, .42, .02), (0, -1.8 + .225 + i * .45, -.468), bev=0) for i in range(8)]; [s.box('koyu', (.76, .02, .1), (0, y, -.42), bev=0) for y in (-.62, .62)]; [s.rod('gri', (x, g * .6, .1), (x, g * 1.5, -.36), .02) for x in (-.25, .25) for g in (1, -1)]
    s.box('gri', (.9, 1.1, .1), (0, 0, -.33)); halka(s, .4, .1, (0, 0, .8), '+z'); veri(s, (.48, -.45, -.3), .12, kol=.22); yil(s, (-.2, .65, .7), .06, (-60, -25, 0), (-60, 25, 0)); kanat(s, 1.1, 2.2, .55, 0, .5, 40, segs=2, yoke=.25, cs=.09); s.export('gaojing_neo2')


# ==== genel düzeni bilinenler (resim açılamadı) ====
@tip
def svom():                                                         # ECLAIRs kodlu maskesi, MXT, VT kovanı, üç GRM kutusu hedefe (+Z) bakar
    s = S(1); B = (1.3, 1.3, .95); s.box('altin', B, (0, 0, -.5)); halka(s, .5, .12, (0, 0, -.98), '-z'); yuz(s, 'beyaz', '-y +y', B, (0, 0, -.5), .7, .55); s.box('gri', (1.35, 1.35, .06), (0, 0, 0))
    s.box('gumus', (.72, .6, .55), (-.28, -.28, .3)); s.box('koyu', (.6, .5, .02), (-.28, -.28, .58)); [s.box('metal', (.08, .07, .02), (-.52 + i * .12, -.47 + j * .125, .595), bev=0) for i in range(5) for j in range(4) if (i * 3 + j * 2) % 5 < 3]
    kam(s, .3, 1.1, (.32, .28, .05), '+z', 'gumus'); s.cyl('gumus', .1, .75, (-.42, .4, .4)); s.cyl('koyu', .14, .1, (-.42, .4, .8)); [(s.box('gri', (.26, .26, .16), (x, y, .16), (a, b, 0)), s.box('metal', (.2, .2, .02), (x + .09 * math.sin(math.radians(b)), y - .09 * math.sin(math.radians(a)), .25), (a, b, 0))) for x, y, a, b in ((.5, -.5, 25, 25), (.28, -.55, 30, 0), (-.05, .52, -30, 0))]
    [s.tracker((.62, .05 + i * .16, .05), .05, (0, 35, 0)) for i in range(2)]; [s.rod('metal', (x, .66, -.8), (x * 1.5, .95, -1.3), .012) for x in (-.4, .4)]; kanat(s, 1.3, 3.65, .65, 0, -.45, 0, segs=3, yoke=.65, cs=.1); s.export('svom')
@tip
def huiyan():                                                       # HXMT: 18 silindirik yüksek enerji dedektörü ortada, yanlarda orta/düşük enerji kutuları
    s = S(1.2); B = (1.9, 1.9, 1.7); s.box('altin', B, (0, 0, -.6)); halka(s, .6, .15, (0, 0, -1.45), '-z'); yuz(s, 'beyaz', '-y', B, (0, 0, -.6), .7, .6); s.box('gumus', (1.95, 1.95, .1), (0, 0, .28)); s.cyl('gumus', .68, .3, (0, 0, .45), seg=28)
    P = [(.13 * math.cos(a * 2.0944), .13 * math.sin(a * 2.0944)) for a in range(3)] + [(r * math.cos(a * 6.2832 / n + o), r * math.sin(a * 6.2832 / n + o)) for r, n, o in ((.36, 6, .3), (.56, 9, 0)) for a in range(n)]
    for x, y in P: s.cyl('metal', .1, .5, (x, y, .72), seg=12); s.cyl('koyu', .085, .02, (x, y, .975), seg=12)
    [(s.box('gri', (.3, .6, .4), (x, .5, .5)), s.box('koyu', (.24, .5, .02), (x, .5, .71))) for x in (-.8, .8)]; [(s.box('gumus', (.28, .55, .35), (x, -.45, .48)), s.box('koyu', (.2, .45, .02), (x, -.45, .665))) for x in (-.8, .8)]; s.box('siyahmli', (1.9, .03, 1.1), (0, .97, .75)); s.box('siyahmli', (.03, .5, .8), (-.96, .7, .7)); s.box('siyahmli', (.03, .5, .8), (.96, .7, .7))
    s.tracker((0, -.9, .25), .08, (40, 0, 0)); veri(s, (.7, .7, -1.45), .18); sk(s, (-.7, .7, -1.45), '-z', .3); kanat(s, 1.8, 3.35, .95, 0, -.5, 0, segs=3, yoke=.7, cs=.13); s.export('huiyan')
@tip
def fy3g():                                                         # yağış radarı: nadirde büyük Ku ve küçük Ka levhası, uçta dönen mikrodalga çanağı
    s = S(1.8); B = (2.0, 4.2, 1.7); s.box('altin', B, (0, .3, .15)); [s.box('gri', (2.03, .05, 1.72), (0, y, .15)) for y in (-1.1, .6)]; yuz(s, 'beyaz', '+x -x', B, (0, .3, .15), .3, .5, da=.25); duz(s, 2.1, 2.1, (0, .95, -.72), 1, 1, .001, 'gri', 'anten', '-z', .35); s.grid('anten', 16, 1, 2.0, 2.0, (0, .95, -1.08), .03); duz(s, .9, .9, (0, -1.0, -.72), 1, 1, .001, 'gri', 'anten', '-z', .3); s.grid('anten', 8, 1, .85, .85, (0, -1.0, -1.03), .02)
    s.cyl('gri', .35, .5, (0, -1.35, -.95 + 2.1)); s.cyl('gumus', .42, .35, (0, -1.35, 1.55)); s.rod('gri', (-.2, -1.5, 1.6), (-.2, -2.0, 2.3), .03); s.rod('gri', (.2, -1.5, 1.6), (.2, -2.0, 2.3), .03); s.dish(.5, (0, -2.0, 2.35), (150, 0, 0), m='ayna', feed=False); [s.cyl('koyu', .06, .12, (x, -1.45, 1.78), (-20, 0, 0)) for x in (-.15, 0, .15)]
    kkam(s, .5, .6, .4, (.6, -1.35, -.7), '-z', 'siyahmli'); kkam(s, .35, .35, .3, (-.7, -1.4, -.7), '-z', 'gumus'); veri(s, (-.75, 2.2, -.7), .2); [s.tracker((x, 1.9, 1.0), .09, (-40, x * 60, 0)) for x in (-.5, 0, .5)]; itki(s, (0, 2.4, .3), .12)
    kanat(s, 2.2, 4.95, 1.0, .5, .5, 30, segs=4, yoke=.9, cs=.15); s.export('fy3g')
@tip
def gf5():                                                          # SAST-5000B: altı yük nadirde, tek kanat üç bölme
    s = S(1.3); B = (1.5, 2.2, 1.9); s.box('altin', B, (0, 0, .35)); s.box('gumus', (1.6, 2.3, .12), (0, 0, -.65)); kkam(s, .7, .8, .75, (-.35, -.65, -.7), '-z', 'siyahmli'); kkam(s, .6, .7, .55, (.38, -.7, -.7), '-z', 'gumus'); s.cyl('gumus', .28, .5, (-.35, .3, -.9)); kam(s, .14, .2, (-.35, .3, -1.15)); kam(s, .13, .4, (.4, 0, -.7), '-z', 'koyu'); s.box('gri', (.5, .5, .4), (.4, .6, -.9)); kam(s, .1, .2, (.4, .6, -1.1)); s.box('beyaz', (.4, .4, .3), (-.4, .85, -.85))
    yuz(s, 'beyaz', '-x', B, (0, 0, .35), .75, .5); halka(s, .6, .15, (0, 0, 1.3), '+z'); yil(s, (-.4, 1.1, 1.1), .08, (-60, -25, 0), (-60, 0, 0), (-60, 25, 0)); veri(s, (.6, 1.0, -.7), .17); sk(s, (-.6, 1.05, -.7), '-z', .4); itki(s, (0, 1.1, .3), .09); kanat(s, 2.1, 5.7, .75, 0, .6, 25, (1,), segs=3, yoke=.8, cs=.13); s.export('gf5')
@tip
def gf5_01a():                                                      # SAST-1000: üç yük, tek kanat dört bölme
    s = S(1.2); B = (1.5, 1.7, 1.6); s.box('siyahmli', B, (0, 0, .25)); yuz(s, 'beyaz', '-y -x', B, (0, 0, .25), .7, .55); s.box('altin', (1.45, 1.65, .15), (0, 0, -.62)); kkam(s, .75, .75, .7, (-.3, -.35, -.68), '-z', 'gumus'); kkam(s, .5, .9, .5, (.42, -.2, -.68), '-z', 'altin'); kam(s, .15, .3, (-.3, .5, -.68), '-z', 'koyu'); halka(s, .5, .12, (0, 0, 1.05), '+z'); yil(s, (-.3, .85, .8), .07, (-60, -25, 0), (-60, 25, 0)); veri(s, (.5, .65, -.68), .16)
    itki(s, (0, .86, .2), .08); kanat(s, 1.7, 5.9, .75, 0, .5, 25, (1,), segs=4, yoke=.6, cs=.12); s.export('gf5_01a')
@tip
def gfdm():                                                         # GF-8 ve GFDM: kısa sert kanatlı çevik kamera uydusu
    s = S(1.2); B = (1.9, 1.9, 1.5); s.box('altin', B, (0, 0, .5)); s.prism('siyahmli', [(.8 * math.cos(math.radians(22.5 + 45 * i)), .8 * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)], .3, (0, 0, -.38)); kam(s, .68, 1.2, (0, 0, -.5), '-z', 'siyahmli', 32); s.cyl('koyu', .15, .1, (0, 0, -1.55)); [s.rod('koyu', (.12 * math.cos(a), .12 * math.sin(a), -1.55), (.62 * math.cos(a), .62 * math.sin(a), -1.55), .015, 4) for a in (0, 2.094, 4.189)]
    yuz(s, 'beyaz', '-y +y', B, (0, 0, .5), .6, .6); halka(s, .6, .15, (0, 0, 1.25), '+z'); [s.tracker((x, .7, 1.2), .08, (-25, x * 40, 0)) for x in (-.7, 0, .7)]; [veri(s, (x, -.75, -.22), .15) for x in (-.72, .72)]; itki(s, (.5, .95, .3), .08); kanat(s, 1.8, 2.75, .95, 0, 1.0, 0, segs=3, yoke=.3, cs=.12); s.export('gfdm')
@tip
def gf11():                                                         # 1,7 m sınıfı aynalı büyük kamera; gövde kovanın çevresinde
    s = S(1.4); s.prism('altin', [(1.0 * math.cos(math.radians(22.5 + 45 * i)), 1.0 * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)], 1.3, (0, 0, .75)); kam(s, .88, 2.0, (0, 0, .1), '-z', 'siyahmli', 36); [s.cyl('gumus', .9, .04, (0, 0, z), seg=36) for z in (-.3, -1.0, -1.7)]; s.cyl('koyu', .2, .12, (0, 0, -1.75)); [s.rod('koyu', (0, 0, -1.75), (.82 * math.cos(a), .82 * math.sin(a), -1.75), .02, 4) for a in (0, 2.094, 4.189)]
    halka(s, .65, .15, (0, 0, 1.4), '+z'); [s.box('beyaz', (.6, .03, .9), (0, y, .75)) for y in (-.94, .94)]; [s.tracker((.65 * math.cos(a), .65 * math.sin(a), 1.4), .09, (20, 0, math.degrees(a))) for a in (.8, 2.3, 4.0)]; [veri(s, (x, -.6, .1), .16, '-y' if x < 0 else '+x', kol=.25) for x in (-.6, .72)]
    itki(s, (0, .97, .3), .1); kanat(s, 2.1, 2.65, .95, 0, .9, 20, segs=2, yoke=.4, cs=.14); s.export('gf11')
@tip
def yunhai1():                                                      # hava ve deniz gözlem uydusu: tarayıcı, mikrodalga alıcı
    s = S(1); B = (1.3, 1.6, 1.3); s.box('altin', B, (0, 0, .2)); yuz(s, 'beyaz', '-y', B, (0, 0, .2), .5, .6, da=-.15); kkam(s, .5, .6, .4, (-.3, -.3, -.45), '-z', 'siyahmli'); s.cyl('gumus', .2, .4, (.35, -.35, -.65), (90, 0, 0)); s.cyl('koyu', .16, .02, (.35, -.56, -.65), (90, 0, 0)); s.box('gumus', (.45, .4, .35), (.3, .35, -.62)); [s.cyl('beyaz', .05, .3, (x, .6, -.6)) for x in (-.5, -.3)]; halka(s, .45, .12, (0, 0, .85), '+z')
    [s.rod('metal', (x, .8, .7), (x * 1.6, 1.0, 1.15), .015) for x in (-.4, .4)]; veri(s, (-.05, .5, -.45), .16); s.tracker((.3, .8, .4), .07, (-60, 20, 0)); itki(s, (-.2, .8, 0), .06); kanat(s, 1.0, 1.35, .65, 0, .3, 25, segs=2, yoke=.15, cs=.09); s.export('yunhai1')
@tip
def yunhai3():                                                      # daha büyük gövde, nadirde iki alıcı ve dönen tarayıcı
    s = S(1); B = (1.3, 1.9, 1.2); s.box('gumus', B, (0, 0, .2)); s.box('altin', (1.33, .5, 1.22), (0, -.6, .2)); s.cyl('gri', .22, .2, (0, -.6, -.5)); s.cyl('altin', .28, .25, (0, -.6, -.72)); s.dish(.26, (.05, -.6, -1.05), (130, 0, 0), m='ayna', feed=False, seg=20); [s.rod('gri', (x, -.6, -.8), (x, -.62, -1.05), .02) for x in (-.18, .18)]; kkam(s, .5, .5, .35, (-.3, .2, -.4), '-z', 'siyahmli'); kkam(s, .4, .6, .25, (.35, .2, -.4), '-z', 'beyaz'); veri(s, (.3, .78, -.4), .15); sk(s, (-.4, .8, -.4), '-z', .3)
    halka(s, .45, .12, (0, 0, .8), '+z'); yil(s, (-.2, .95, .5), .07, (-60, -25, 0), (-60, 25, 0)); kanat(s, 1.2, 1.3, .65, 0, .4, 20, segs=2, yoke=.12, cs=.1); s.export('yunhai3')
@tip
def yunhai2():                                                      # GNSS örtme uydusu: yassı kutu, önde ve arkada örtme anteni, iki küçük kanat
    s = S(.4); B = (.4, .5, .22); s.box('altin', B); duz(s, .3, .16, (0, -.25, 0), 4, 2, .025, 'beyaz', 'yama', '-y'); duz(s, .3, .16, (0, .25, 0), 4, 2, .025, 'beyaz', 'yama', '+y'); s.cyl('beyaz', .06, .03, (0, 0, .125)); s.cyl('beyaz', .06, .02, (0, 0, .15), r2=.03); heliks(s, (.1, .1, -.11), .03, .14); s.cyl('beyaz', .04, .05, (-.1, -.1, -.13)); s.tracker((-.13, .15, .11), .025, (0, -30, 0)); kanat(s, .42, .27, .2, 0, .06, 0, segs=1, yoke=.04, cs=.045); s.export('yunhai2')
@tip
def tianmu():                                                       # GNSS örtme mikro uydusu: gövde dik, ön/arka yamalı örtme antenleri
    s = S(.5); B = (.42, .42, .62); s.box('gumus', B); s.box('siyahmli', (.43, .43, .1), (0, 0, .15)); duz(s, .34, .4, (0, -.21, -.06), 3, 4, .035, 'beyaz', 'yama', '-y'); duz(s, .34, .4, (0, .21, -.06), 3, 4, .035, 'beyaz', 'yama', '+y'); duz(s, .3, .3, (0, 0, -.31), 2, 2, .06, 'beyaz', 'yama'); s.cyl('beyaz', .07, .03, (.08, 0, .33)); s.cyl('beyaz', .06, .03, (.08, 0, .355), r2=.03); s.tracker((-.12, .1, .31), .035, (-20, -20, 0)); sk(s, (-.15, -.15, .31), '+z', .08)
    kanat(s, .55, .45, .21, 0, .28, 0, segs=1, yoke=.06, cs=.05); s.export('tianmu')
@tip
def yunyao1():                                                      # Yunyao-1: L biçimli yerleşim, tek yana açılan üç bölmeli kanat
    s = S(.8); B = (.7, .9, 1.1); s.box('siyahmli', B); s.box('gumus', (.72, .92, .35), (0, 0, -.38)); [duz(s, .55, .55, (0, g * .45, .15), 4, 4, .045, 'beyaz', 'yama', '-y' if g < 0 else '+y') for g in (-1, 1)]; duz(s, .5, .6, (0, 0, -.55), 3, 3, .07, 'beyaz', 'yama'); s.cyl('beyaz', .1, .05, (0, -.2, .57)); s.cyl('beyaz', .09, .04, (0, -.2, .61), r2=.04); yil(s, (-.2, .3, .55), .05, (-20, -25, 0), (-20, 25, 0)); sk(s, (-.25, .35, -.55), '-z', .15); itki(s, (.2, .46, -.35), .04)
    s.box('gri', (.06, .5, .5), (-.38, 0, .1)); kanat(s, 1.0, 4.0, .35, 0, .3, 15, (1,), segs=4, yoke=.3, cs=.08); s.export('yunyao1')
@tip
def tianqi():                                                       # veri toplama uydusu: hücre kaplı küçük kutu, nadirde UHF sarmalı ve açılır şerit antenler
    s = S(.35); B = (.46, .32, .4); s.box('metal', B); kose(s, B, m='gri', w=.02); s.bodycells(B, (0, 0, 0), '+x-x-y+y+z', .045); s.box('gri', (.44, .3, .02), (0, 0, -.205)); [heliks(s, (x, 0, -.21), .045, .16, n=3) for x in (-.11, .11)]; [s.rod('ag', (x, y, -.2), (x * 1.9, y * 2.2, -.36), .004, 4) for x in (-.2, .2) for y in (-.13, .13)]; s.cyl('beyaz', .03, .02, (0, .08, -.22)); s.tracker((0, -.08, -.21), .02, (150, 0, 0)); s.export('tianqi')
@tip
def centispace():                                                   # Weili Kongjian: L-bant yayın dizisi nadirde, lazer uçbirimi
    s = S(.6); B = (.5, .5, .85); s.box('gumus', B); yuz(s, 'beyaz', '-y +y', B, (0, 0, 0), .7, .6); s.cyl('beyaz', .3, .05, (0, 0, -.45), seg=28); [heliks(s, (.17 * math.cos(a * 1.0472), .17 * math.sin(a * 1.0472), -.47), .035, .13, n=2) for a in range(6)]; heliks(s, (0, 0, -.47), .035, .13, n=2); s.cyl('gri', .07, .08, (0, -.29, .2), (90, 0, 0)); s.box('koyu', (.14, .12, .14), (0, -.38, .2)); kam(s, .05, .1, (0, -.42, .2), '-y', 'siyahmli', 14); s.cyl('beyaz', .06, .04, (.1, .1, .45)); s.tracker((-.12, .12, .42), .035, (-30, -20, 0)); itki(s, (0, .25, -.2), .035)
    kanat(s, .5, .62, .25, 0, .2, 0, segs=2, yoke=.13, cs=.06); s.export('centispace')
@tip
def centispace_h():                                                 # karma sürüm: ikinci lazer ucu, kare dizi anten
    s = S(.6); B = (.52, .5, .8); s.box('siyahmli', B); yuz(s, 'beyaz', '+y', B, (0, 0, 0), .7, .6); duz(s, .46, .44, (0, 0, -.4), 4, 4, .045, 'beyaz', 'yama', '-z', .06); [(s.box('gri', (.13, .1, .13), (0, g * .31, .2)), kam(s, .05, .1, (0, g * .35, .2), '-y' if g < 0 else '+y', 'gumus', 14)) for g in (-1, 1)]; s.cyl('beyaz', .06, .04, (.1, -.1, .42)); [s.tracker((x, .12, .4), .035, (-30, x * 200, 0)) for x in (-.14, .14)]; veri(s, (.17, -.3, -.3), .06, '-z', kol=.1); s.box('gri', (.1, .1, .06), (.17, -.28, -.31))
    kanat(s, .5, .62, .26, 0, .2, 0, segs=2, yoke=.12, cs=.06); s.export('centispace_h')
@tip
def wn100():                                                        # WN100: Xiangrikui-1 ve ilk Weili Kongjian uyduları
    s = S(.6); B = (.5, .5, .8); s.box('altin', B); yuz(s, 'gri', '-y', B, (0, 0, 0), .8, .8); s.cyl('beyaz', .2, .06, (0, 0, -.43), seg=24); s.cyl('yama', .15, .02, (0, 0, -.47), seg=24); s.cyl('beyaz', .04, .12, (.18, .18, -.45), r2=.02); s.cyl('beyaz', .06, .04, (0, 0, .42)); s.tracker((.12, .15, .4), .035, (-30, 20, 0)); halka(s, .16, .04, (0, 0, .4), '+z'); kanat(s, .45, .7, .25, 0, .25, 0, segs=2, yoke=.05, cs=.06); s.export('wn100')
@tip
def jiaotong():                                                     # AIS/VDES mikro uydusu: ince gövde, dört çubuk anten
    s = S(.4); B = (.36, .22, .5); s.box('metal', B); s.bodycells(B, (0, 0, 0), '-y+y', .045); s.box('altin', (.37, .23, .08), (0, 0, -.1)); s.box('gri', (.34, .2, .03), (0, 0, -.26)); [s.rod('ag', (x, y, -.26), (x * 2.2, y * 3, -.62), .005, 4) for x in (-.14, .14) for y in (-.08, .08)]; heliks(s, (0, 0, -.27), .04, .15, n=3); s.tracker((0, 0, .25), .03, (0, 20, 0)); kanat(s, .4, .75, .18, 0, .2, 0, segs=2, yoke=.04, cs=.045); s.export('jiaotong')


# ==== az bilgi yayımlananlar: kutu/panel düzeni ve ölçü GCAT'tan, yük yerleşimi görev türünden (temsili) ====
@tip
def pujiang2():
    s = S(1.8); B = (2.4, 2.4, 3.0); s.box('gumus', B, (0, 0, .4)); s.box('altin', (2.43, 2.43, .7), (0, 0, -.4)); yuz(s, 'beyaz', '-y +y', B, (0, 0, .4), .7, .45, db=.2); kam(s, .4, .7, (-.5, -.3, -1.1), '-z', 'siyahmli'); veri(s, (.6, .6, -1.1), .35); kkam(s, .6, .5, .4, (.6, -.6, -1.1), '-z', 'gumus'); halka(s, .7, .2, (0, 0, 1.9), '+z'); yil(s, (-.6, 1.2, 1.6), .1, (-60, -25, 0), (-60, 25, 0)); [itki(s, (x, y, 1.9), .07, '+z') for x in (-1, 1) for y in (-1, 1)]
    kanat(s, 1.9, 2.1, 1.2, 0, 1.0, 20, segs=2, yoke=.45, cs=.13); s.export('pujiang2')
@tip
def qingzhou():                                                     # yük gemisi: tek kabinli silindir, önde kenetlenme düzeni, gövdede hücreler
    s = S(2.2); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); s.lathe('beyaz', [(0, 1.75), (.9, 1.75), (1.6, 1.15), (1.72, 1.0), (1.72, -1.4), (1.5, -1.7), (0, -1.7)], seg=40); s.cyl('gri', 1.735, .08, (0, 0, .95), seg=40); s.cyl('gri', 1.735, .08, (0, 0, -1.35), seg=40); s.cyl('metal', .75, .3, (0, 0, 1.9), seg=28); s.tube('gri', .62, .3, (0, 0, 2.15), th=.12); [s.box('metal', (.28, .06, .3), (.5 * math.cos(a), .5 * math.sin(a), 2.25), (0, 20, math.degrees(a))) for a in (0, 2.094, 4.189)]
    for i in range(12):
        if i % 6 != 3: a = math.radians(30 * i); s.box('hucre', (.02, .8, 1.9), (1.73 * math.cos(a), 1.73 * math.sin(a), -.2), (0, 0, 30 * i), bev=0, uv=5)
    [s.box('metal', (.05, .6, .6), (0, g * 1.72, .1), (0, 0, 90)) for g in (1, -1)]; s.cyl('gri', 1.3, .35, (0, 0, -1.85), seg=32); [s.thruster((.65 * math.cos(a), .65 * math.sin(a), -2.0), .2, (180, 0, 0)) for a in (.785, 2.356, 3.927, 5.498)]
    [s.box('koyu', (.3, .2, .3), (1.72 * math.cos(a), 1.72 * math.sin(a), z), (0, 0, math.degrees(a))) for a in (.785, 2.356, 3.927, 5.498) for z in (1.0, -1.5)]; s.rod('gri', (0, 1.6, -.9), (0, 1.95, -.9), .04); s.dish(.28, (0, 1.95, -.9), (-90, 0, 0), seg=18); s.export('qingzhou')
@tip
def qiankun1():
    s = S(.6); B = (.5, 1.4, .5); s.box('siyahmli', B); s.bodycells(B, (0, 0, 0), '+z+x-x', .05); s.box('altin', (.52, .3, .52), (0, .35, 0)); duz(s, .44, .7, (0, -.25, -.25), 5, 8, .03, 'beyaz', 'yama'); kam(s, .09, .15, (0, .5, -.25)); s.tracker((.1, .65, .25), .04, (-30, 0, 0)); sk(s, (0, .3, -.25), '-z', .12); itki(s, (0, .7, 0), .05); s.export('qiankun1')
@tip
def longjiang3():                                                   # haberleşme denemesi: çanak + gövde hücreleri
    s = S(.6); B = (.8, .8, .9); s.box('gumus', B, (0, 0, .15)); s.bodycells(B, (0, 0, .15), '+x-x+y-y+z', .06); s.dish(.36, (0, 0, -.55), (180, 0, 0), seg=24); s.cyl('gri', .08, .2, (0, 0, -.38)); [heliks(s, (x, .28, -.3), .035, .14, n=2) for x in (-.28, .28)]; duz(s, .25, .2, (.24, -.27, -.3), 3, 3, .025, 'beyaz', 'yama'); s.tracker((0, .33, .6), .04, (-30, 0, 0)); s.export('longjiang3')
def _sy(ad, B, kap, w, l, segs, yoke, nadir, ust=None, rot=20, kz=.25, cell='hucre', u=None, ky=0, yan=(1, -1), cs=None):   # iki kanatlı küçük deneme uydusu; yükü 'nadir' işlevi çizer
    s = S(u or max(B) * .6); s.box(kap, B); z = B[2] / 2; nadir(s, -z); r = min(B[0], B[1]) * .33; halka(s, r, r * .25, (0, 0, z), '+z'); (ust or (lambda s, z: s.tracker((0, B[1] * .38, z), r * .18, (-30, 0, 0))))(s, z)
    kanat(s, w, l, B[0] / 2, ky, B[2] * kz, rot, yan, segs=segs, yoke=yoke, cs=cs or w / 9, cell=cell); s.export(ad)
@tip
def sj15():                                                         # uzay enkazı gözlemi: yana ve yukarı bakan iki kovan
    def n(s, z): kam(s, .16, .3, (-.2, -.1, z), '-z', 'siyahmli'); veri(s, (.25, .3, z), .1); s.box('beyaz', (.6, .02, .5), (0, -.51, .1)); sk(s, (.3, -.3, z), '-z', .15)
    def y(s, z): kam(s, .17, .35, (.15, .1, z), (-35, 0, 0), 'siyahmli'); kam(s, .08, .25, (-.25, .2, z), (-35, 0, 0), 'gumus'); s.tracker((-.3, -.3, z), .05, (20, 0, 0))
    _sy('sj15', (.9, 1.0, .9), 'altin', .85, .9, 2, .15, n, y)
@tip
def sj16():
    s = S(1.6); B = (1.8, 1.9, 2.8); s.box('altin', B, (0, 0, .4)); yuz(s, 'beyaz', '-y', B, (0, 0, .4), .7, .4, db=.2); s.box('gri', (1.95, 2.05, .12), (0, 0, -1.05)); [s.cyl('beyaz', .22, .35, (x, y, -1.25), r2=.12) for x in (-.6, .6) for y in (-.6, .6)]; veri(s, (0, 0, -1.1), .4); [s.rod('metal', (x, y, -1.0), (x * 1.9, y * 1.9, -1.9), .025) for x in (-.8, .8) for y in (-.85, .85)]; halka(s, .6, .15, (0, 0, 1.8), '+z'); yil(s, (-.4, .95, 1.5), .08, (-60, -25, 0), (-60, 25, 0)); itki(s, (0, .95, .4), .1)
    kanat(s, 1.8, 3.4, .9, 0, .8, 25, segs=3, yoke=.7, cs=.13); s.export('sj16')
@tip
def sy21():
    def n(s, z): kam(s, .1, .2, (0, -.08, z), '-z', 'siyahmli'); sk(s, (.15, .16, z), '-z', .1); s.box('gumus', (.35, .02, .5), (0, -.255, .05))
    _sy('sy21', (.5, .5, .85), 'siyahmli', .5, .66, 2, .08, n)
@tip
def sj24():
    def n(s, z): kkam(s, .55, .5, .4, (-.2, -.15, z), '-z', 'siyahmli'); veri(s, (.35, .4, z), .16); s.box('beyaz', (.8, .02, 1.0), (0, -.61, .2)); sk(s, (-.4, .45, z), '-z', .25)
    _sy('sj24', (1.1, 1.2, 1.7), 'gumus', 1.1, 1.65, 3, .3, n)
@tip
def sj30():
    def n(s, z):
        s.box('gri', (.95, .95, .06), (0, 0, z)); duz(s, .5, .8, (-.2, 0, z - .03), 4, 6, .045, 'beyaz', 'yama'); kam(s, .12, .25, (.3, -.2, z), '-z', 'siyahmli'); veri(s, (.3, .3, z), .1); s.box('beyaz', (.02, .6, .8), (-.46, 0, .2))
    _sy('sj30', (.9, .9, 1.6), 'altin', .95, 1.8, 3, .25, n)
@tip
def sj6_5a():
    def n(s, z): [s.cyl('gumus', .07, .18, (x, -.25, z - .08)) for x in (-.25, 0, .25)]; s.box('koyu', (.4, .3, .15), (0, .2, z - .06)); [s.rod('metal', (x, .4, z), (x * 2, .85, z - .4), .012) for x in (-.3, .3)]; s.box('beyaz', (.7, .02, .4), (0, -.51, .15))
    _sy('sj6_5a', (.9, 1.0, .9), 'altin', .9, 1.35, 3, .2, n)
@tip
def spark():                                                        # geniş taramalı hiperspektral kamera
    def n(s, z): kkam(s, .2, .17, .14, (-.04, -.05, z), '-z', 'siyahmli'); s.cyl('beyaz', .025, .04, (.12, .12, z - .02)); s.box('altin', (.36, .02, .2), (0, -.2, -.1))
    _sy('spark', (.38, .38, .52), 'gumus', .36, .28, 1, .03, n, u=.35, rot=0, kz=.4)
def _yassi(ad, g, d, h, w, l, segs, dizi, kap='gumus', yan=(1,), yoke=.4, ust='altin'):   # üst üste istiflenen yassı uydu
    s = S(max(g, 1) * .45); s.box(kap, (g, d, h)); s.box(ust, (g * .94, d * .9, h * .25), (0, 0, h * .55)); dizi(s, -h / 2); [s.box('metal', (g * .03, d * .06, h * 1.3), (x * g * .46, y * d * .44, 0)) for x in (-1, 1) for y in (-1, 1)]; s.box('koyu', (g * .2, d * .3, h * .5), (-g * .2, 0, h * .8)); s.tracker((g * .25, d * .25, h * .6), h * .2, (25, 0, 0)); itki(s, (0, d / 2, 0), h * .22)
    kanat(s, w, l, g / 2, 0, h * .35, 0, yan, segs=segs, yoke=yoke, cs=w / 12); s.export(ad)
@tip
def sy27():
    def n(s, z): [duz(s, .6, .6, (x, y, z), 4, 4, .05, 'beyaz', 'yama') for x in (-1.05, -.3) for y in (-.38, .38)]; [veri(s, (.8, y, z), .2, kol=.12) for y in (-.4, .4)]
    _yassi('sy27', 3.0, 1.6, .3, 1.6, 6.5, 8, n, yoke=.5)
@tip
def cmcc02():                                                       # doğrudan cihaza yayın denemesi: tek büyük dizi
    def n(s, z): duz(s, 2.0, 1.5, (-.4, 0, z), 8, 6, .085, 'beyaz', 'yama'); [s.cyl('gri', .16, .1, (1.1, y, z - .05)) for y in (-.45, .45)]; [s.cyl('beyaz', .13, .03, (1.1, y, z - .11)) for y in (-.45, .45)]
    _yassi('cmcc02', 3.0, 1.7, .3, 1.7, 6.4, 6, n, 'siyahmli', yoke=.6, ust='gumus')
@tip
def xsd_l():
    def n(s, z): duz(s, .7, .55, (-.25, 0, z), 7, 6, .035, 'beyaz', 'yama'); kam(s, .13, .15, (.45, 0, z), '-z', 'siyahmli'); sk(s, (.6, .25, z), '-z', .1)
    _yassi('xsd_l', 1.5, .8, .28, .75, 1.35, 3, n, 'siyahmli', (1, -1), .15, 'gumus')
@tip
def xsd_m():
    def n(s, z): kam(s, .13, .16, (-.15, 0, z), '-z', 'siyahmli'); duz(s, .25, .35, (.22, 0, z), 3, 4, .03, 'beyaz', 'yama')
    _yassi('xsd_m', .8, .55, .2, .5, .54, 1, n, 'gumus', (1, -1), .06, 'gri')
@tip
def yuxing3():
    def n(s, z): kam(s, .15, .2, (-.4, 0, z), '-z', 'siyahmli'); duz(s, .5, .4, (.2, 0, z), 5, 4, .035, 'beyaz', 'yama'); sk(s, (.6, .15, z), '-z', .1)
    s = S(.6); B = (1.5, .6, .4); s.box('siyahmli', B); s.bodycells(B, (0, 0, 0), '+z+y', .06); s.box('gumus', (.06, .62, .42), (-.1, 0, 0)); n(s, -.2); s.tracker((.55, .1, .2), .04, (20, 0, 0)); s.export('yuxing3')
@tip
def sy6():
    def n(s, z): kam(s, .2, .35, (-.2, -.15, z), '-z', 'siyahmli'); s.box('gumus', (.35, .3, .25), (.25, .2, z - .1)); veri(s, (.35, -.35, z), .12); s.box('beyaz', (.7, .02, .7), (0, -.51, .2)); [s.rod('metal', (x, .5, z), (x, .8, z - .3), .012) for x in (-.3, .3)]
    _sy('sy6', (1.0, 1.0, 1.7), 'altin', 1.0, 1.3, 2, .2, n)
@tip
def sy6_03():                                                       # altıgen gövde
    s = S(1.1); P = [(.72 * math.cos(math.radians(60 * i)), .72 * math.sin(math.radians(60 * i))) for i in range(6)]; s.prism('altin', P, 1.8, (0, 0, .1)); s.prism('gumus', [(x * 1.03, y * 1.03) for x, y in P], .15, (0, 0, -.8)); [s.box('beyaz', (.55, .02, 1.0), (0, g * .635, .25)) for g in (1, -1)]; kam(s, .28, .5, (-.15, 0, -.87), '-z', 'siyahmli'); veri(s, (.4, .2, -.87), .14); sk(s, (.35, -.3, -.87), '-z', .25); halka(s, .4, .1, (0, 0, 1.0), '+z'); s.tracker((0, .5, 1.0), .07, (-30, 0, 0)); [s.rod('metal', (.7 * g, 0, .35), (.95 * g, 0, .35), .04) for g in (1, -1)]
    kanat(s, 1.1, 1.9, .7, 0, .35, 25, segs=3, yoke=.4, cs=.11); s.export('sy6_03')
@tip
def sy1():                                                          # Tansuo-1: stereo haritalama kameraları (ileri, nadir, geri)
    def n(s, z): [kam(s, .1, .3, (-.2 + i * .2, 0, z + .03), (180 + a, 0, 0), 'gumus') for i, a in enumerate((-22, 0, 22))]; sk(s, (.3, .35, z), '-z', .15); s.box('beyaz', (.6, .02, .4), (0, -.46, .1))
    _sy('sy1', (.85, .9, .85), 'altin', .85, .95, 2, .1, n)
@tip
def sy3():                                                          # atmosfer ve uzay ortamı deneyleri
    def n(s, z): s.box('gri', (.8, .8, .05), (0, 0, z)); kkam(s, .3, .35, .25, (-.2, -.15, z), '-z', 'siyahmli'); s.cyl('gumus', .09, .3, (.25, .1, z - .12)); [s.rod('metal', (x, .4, .3), (x, 1.0, .5), .01) for x in (-.3, .3)]
    _sy('sy3', (.9, .9, .85), 'gumus', .8, .95, 2, .08, n, rot=10)
@tip
def sy4():
    def n(s, z): kam(s, .2, .35, (0, 0, z), '-z', 'siyahmli'); [s.box('altin', (.18, .18, .15), (x, .3, z - .06)) for x in (-.3, .3)]; s.box('beyaz', (.02, .5, .5), (-.44, 0, 0)); sk(s, (.3, -.3, z), '-z', .15)
    _sy('sy4', (.85, .85, .95), 'siyahmli', .8, .97, 2, .08, n, rot=30)
@tip
def sy7():                                                          # robot kollu yörünge onarımı denemesi
    s = S(.7); B = (.95, 1.0, 1.0); s.box('altin', B); yuz(s, 'beyaz', '+y', B, (0, 0, 0), .6, .6); s.box('gri', (.6, .04, .6), (0, -.5, 0)); kam(s, .07, .12, (-.25, -.52, .3), '-y', 'koyu'); kam(s, .07, .12, (.25, -.52, .3), '-y', 'koyu'); A = [(.15, -.5, -.15), (.15, -.72, -.15), (.15, -1.0, .25), (.1, -1.45, .05), (.05, -1.65, -.02)]
    [s.rod('beyaz', a, b, .04, 10) for a, b in zip(A, A[1:])]; [s.sphere('gri', .055, a, 10) for a in A[1:-1]]; [s.rod('metal', A[-1], (.05 + g * .07, -1.78, -.05), .012) for g in (1, -1)]; halka(s, .3, .08, (0, 0, .5), '+z'); veri(s, (.25, .25, -.5), .1); sk(s, (-.3, .3, -.5), '-z', .15); [itki(s, (x, .5, z), .04) for x in (-.35, .35) for z in (-.38, .38)]
    kanat(s, .85, .92, .475, .1, .2, 20, segs=2, yoke=.1, cs=.09); s.export('sy7')
def _dfh(ad, B, kap, l, segs, w, yuk, yoke=1.4, rot=0, cell='hucre'):      # büyük platform: ısıl levhalar ±X, uzun kanatlar
    s = S(1.8); s.box(kap, B); yuz(s, 'ayna', '+x -x', B, (0, 0, 0), .85, .85); s.box('gri', (B[0] * 1.01, B[1] * 1.01, .06), (0, 0, -B[2] * .2)); yuk(s, -B[2] / 2, B); z = B[2] / 2; halka(s, .6, .15, (0, 0, z), '+z'); s.thruster((0, 0, z), .22); [itki(s, (x * B[0] * .4, y * B[1] * .4, z), .06, '+z') for x in (-1, 1) for y in (-1, 1)]; [s.tracker((x, B[1] / 2, z * .7), .1, (-60, x * 40, 0)) for x in (-.5, .5)]
    kanat(s, w, l, B[0] / 2, 0, 0, rot, segs=segs, yoke=yoke, cs=.17, cell=cell); s.export(ad)
@tip
def sy10():                                                         # yüksek eliptik yörünge: nadirde teleskop ve iki çanak
    def n(s, z, B): kam(s, .45, 1.3, (0, -.3, z), '-z', 'siyahmli'); veri(s, (-.7, .7, z), .35); veri(s, (.7, .7, z), .35); s.box('gumus', (.5, .5, .5), (.75, -.7, z - .2)); sk(s, (-.8, -.8, z), '-z', .5)
    _dfh('sy10', (2.2, 2.4, 3.2), 'altin', 12.4, 4, 2.3, n)
@tip
def tjs13():                                                        # iki yanda açılır yansıtıcı, nadirde besleme kulesi
    def n(s, z, B): [(s.dish(1.1, (0, g * 2.3, z + .7), (180 - g * 22, 0, 0), m='yansitici', feed=False), s.rod('gri', (0, g * 1.2, z + 1.0), (0, g * 1.95, z + 1.0), .06), s.box('altin', (.5, .35, .6), (0, g * .7, z - .3)), s.cyl('koyu', .14, .3, (0, g * .8, z - .7), (g * 25, 0, 0), r2=.08)) for g in (1, -1)]; s.dish(.45, (.6, 0, z - .35), (180, 0, 0), m='beyaz'); s.cyl('gri', .06, .3, (.6, 0, z - .1)); sk(s, (-.7, 0, z), '-z', .5)
    _dfh('tjs13', (2.2, 2.4, 3.4), 'siyahmli', 12.4, 4, 2.3, n)
@tip
def sj31():                                                         # GCAT "çanak?": gövde altında büyük açılır ağ yansıtıcı
    def n(s, z, B): s.box('altin', (1.6, 1.6, .5), (0, 0, z - .25)); [s.cyl('yama', .1, .25, (x, y, z - .6), r2=.14, seg=10) for x in (-.4, 0, .4) for y in (-.4, 0, .4)]; s.rod('karbon', (0, 1.1, z + 1.9), (0, 3.45, z + 1.35), .07, 8); s.dish(2.0, (0, 3.45, z + 1.2), (158, 0, 0), m='ag', feed=False, seg=28); s.dish(.4, (.6, -.95, z - .3), (180, 0, 0)); s.cyl('gri', .06, .3, (.6, -.95, z - .1))
    _dfh('sj31', (2.4, 2.4, 3.2), 'altin', 12.2, 5, 2.4, n, 1.4)
@tip
def yg46():                                                         # yer eşzamanlı keşif: nadirde büyük teleskop (yük yayımlanmadı, varsayım)
    def n(s, z, B): kam(s, .75, 1.8, (0, 0, z), '-z', 'siyahmli', 32); s.box('gumus', (1.5, .4, .9), (0, .95, z - .4)); [veri(s, (x, -.95, z), .22) for x in (-.85, .85)]; sk(s, (.85, .95, z), '-z', .5)
    _dfh('yg46', (2.3, 2.4, 2.6), 'altin', 12.35, 5, 2.4, n)
@tip
def tjs27a():
    def n(s, z, B): s.box('gumus', (1.4, 1.2, .5), (0, 0, z - .2)); kam(s, .35, .8, (-.3, 0, z - .4), '-z', 'siyahmli'); s.dish(.5, (.5, -.8, z - .5), (165, 0, 0)); s.rod('gri', (.5, -.7, z), (.5, -.8, z - .45), .05); sk(s, (.6, .7, z), '-z', .4)
    _dfh('tjs27a', (1.9, 1.9, 2.8), 'altin', 3.4, 3, 1.8, n, .65)
@tip
def tjs27b():
    def n(s, z, B): kam(s, .22, .5, (.2, .1, z), '-z', 'siyahmli'); s.dish(.35, (-.4, -.3, z - .3), (180, 0, 0), seg=20); s.cyl('gri', .05, .25, (-.4, -.3, z - .1)); s.box('koyu', (.3, .3, .2), (.4, -.5, z - .08))
    _dfh('tjs27b', (1.6, 1.6, 2.2), 'gumus', 3.55, 4, 1.4, n, .65)
@tip
def sy13():
    def n(s, z): kkam(s, .4, .5, .35, (0, -.1, z), '-z', 'siyahmli'); sk(s, (.3, .35, z), '-z', .2); s.box('beyaz', (.02, .6, .8), (-.46, 0, .2))
    _sy('sy13', (.9, .95, 1.5), 'altin', .95, 1.85, 3, .25, n, yan=(1,))
@tip
def sy19():
    def n(s, z): duz(s, .38, .38, (0, 0, z), 4, 4, .035, 'beyaz', 'yama'); s.box('beyaz', (.35, .02, .35), (0, -.255, .1)); [s.cyl('gri', .03, .1, (x, .2, z - .05)) for x in (-.2, .2)]
    _sy('sy19', (.5, .5, .8), 'gumus', .5, .68, 2, .07, n, rot=0)
@tip
def sy23():
    def n(s, z): kam(s, .3, .55, (-.15, -.15, z), '-z', 'siyahmli'); veri(s, (.45, .4, z), .16); s.box('altin', (.4, .4, .3), (.4, -.4, z - .13)); s.box('beyaz', (.9, .02, .7), (0, -.71, .15)); sk(s, (-.5, .5, z), '-z', .25)
    _sy('sy23', (1.4, 1.4, 1.4), 'altin', 1.35, 1.5, 2, .3, n)
@tip
def sy30():                                                         # düşük yörünge, çiftler hâlinde
    def n(s, z): kam(s, .27, .5, (0, -.05, z), '-z', 'siyahmli'); s.box('beyaz', (.6, .02, .5), (0, -.51, .1)); veri(s, (.35, .38, z), .1)
    _sy('sy30', (1.0, 1.0, 1.1), 'siyahmli', .95, 1.4, 2, .1, n, rot=0, kz=.4)
@tip
def sy31():
    def n(s, z): kam(s, .36, .7, (0, 0, z), '-z', 'siyahmli', 28); s.box('beyaz', (.7, .02, .5), (0, -.61, .15)); [veri(s, (x, .5, z), .11) for x in (-.42, .42)]; [s.box('koyu', (.12, .1, .12), (x, -.62, -.4)) for x in (-.4, .4)]
    _sy('sy31', (1.2, 1.2, 1.1), 'altin', 1.15, 1.75, 2, .15, n, rot=0, kz=.42)
@tip
def tanluzhe_a():
    def n(s, z): duz(s, .9, 1.6, (0, 0, z - .1), 6, 11, .045, 'gri', 'anten'); s.box('gri', (.7, .8, .12), (0, 0, z - .03)); veri(s, (.45, .55, z), .12, kol=.28); s.box('beyaz', (.7, .02, .9), (0, -.56, .15))
    _sy('tanluzhe_a', (1.1, 1.1, 1.6), 'gumus', 1.1, 1.65, 3, .3, n, rot=35)
@tip
def tanluzhe_b():                                                   # yassı eş uydu
    def n(s, z): duz(s, .36, .8, (0, 0, z), 4, 9, .03, 'gri', 'anten'); sk(s, (.15, .44, z), '-z', .08)
    _sy('tanluzhe_b', (.44, 1.0, .2), 'gumus', .85, .24, 1, .04, n, rot=0, u=.4)
@tip
def tqo108():                                                       # CAS-6: hücre kaplı küp, uçta rüzgâr ölçer ve bant antenler
    s = S(.2); B = (.28, .28, .24); s.box('metal', B); kose(s, B, m='gri', w=.012); s.bodycells(B, (0, 0, 0), '+x-x+y-y+z', .035); s.cyl('gri', .06, .02, (0, 0, -.13)); s.cyl('koyu', .035, .03, (0, 0, -.145)); [s.rod('ag', (x, y, -.12), (x * 1.35, y * 1.35, -.24), .003, 4) for x in (-.11, .11) for y in (-.11, .11)]; s.cyl('beyaz', .025, .015, (.07, -.05, -.13)); s.export('tqo108')
@tip
def tianshi():
    s = S(.6); B = (.95, .95, .5); s.box('gumus', B); s.bodycells(B, (0, 0, 0), '+z+x-x', .07); s.box('altin', (.97, .97, .08), (0, 0, -.12)); duz(s, .5, .5, (-.15, 0, -.25), 5, 5, .035, 'beyaz', 'yama'); kam(s, .1, .18, (.32, .15, -.25), '-z', 'siyahmli'); sk(s, (.32, -.3, -.25), '-z', .12); s.tracker((0, .48, .1), .04, (-60, 0, 0)); itki(s, (.3, .48, 0), .035); s.export('tianshi')
@tip
def tiankun2():                                                     # gövde + dört kanat (iki yanda ikişer)
    s = S(.6); B = (.65, .65, .95); s.box('gumus', B); s.box('siyahmli', (.67, .67, .25), (0, 0, -.2)); kam(s, .12, .22, (0, -.08, -.47), '-z', 'siyahmli'); veri(s, (.18, .2, -.47), .07); yuz(s, 'beyaz', '-y', B, (0, 0, 0), .6, .5); [s.array(.42, .9, (d * .325, y, .4), d, segs=2, yoke=.12, cs=.06) for d in (1, -1) for y in (-.24, .24)]; s.tracker((0, .2, .47), .04, (-30, 0, 0)); halka(s, .2, .05, (0, 0, .47), '+z'); s.export('tiankun2')
@tip
def tianping2a():                                                   # radar kalibrasyon uydusu
    def n(s, z): s.sphere('ayna', .07, (0, 0, z - .1), 14); s.rod('gri', (0, 0, z), (0, 0, z - .05), .015); [s.box('ayna', (.1, .1, .008), (x, .1, z - .03), (45, 0, 0), bev=0) for x in (-.12, .12)]
    _sy('tianping2a', (.38, .38, .4), 'gumus', .36, .37, 1, .04, n, u=.3, rot=0)
@tip
def tianping2b():
    def n(s, z): duz(s, .2, .2, (0, 0, z), 2, 2, .035, 'beyaz', 'yama'); s.rod('ag', (.08, .1, z), (.12, .16, z - .15), .003, 4)
    _sy('tianping2b', (.26, .26, .3), 'metal', .26, .14, 1, .025, n, u=.22, rot=0)
@tip
def tianping3():                                                    # ağır küçük prizma: kalibrasyon hedefi
    s = S(.25); B = (.3, .3, .55); s.box('metal', B); s.bodycells(B, (0, 0, .05), '+x-x+y-y', .035, inset=.12); s.box('altin', (.31, .31, .05), (0, 0, -.2)); s.cyl('ayna', .06, .03, (0, 0, -.285)); [s.cyl('cam', .02, .02, (x, y, -.285), seg=10) for x in (-.09, .09) for y in (-.09, .09)]; s.cyl('beyaz', .03, .03, (0, 0, .29)); s.export('tianping3')
@tip
def ty50():                                                         # Tianyi/Spacety 50 kg sınıfı
    def n(s, z): kam(s, .08, .14, (-.05, 0, z), '-z', 'siyahmli', 18); s.cyl('beyaz', .03, .03, (.1, .1, z - .01)); s.box('gri', (.28, .02, .3), (0, -.155, 0))
    _sy('ty50', (.34, .3, .48), 'siyahmli', .34, .29, 1, .04, n, u=.3, rot=0, kz=.42)
@tip
def nankeda1():                                                     # iki yana 6 m'ye uzayan dipol anteni
    s = S(.35); B = (.32, .5, .32); s.box('altin', B); kam(s, .06, .1, (0, -.12, -.16), '-z', 'siyahmli', 16); s.cyl('gri', .05, .06, (0, .1, -.19)); [s.rod('ag', (0, .1 + g * .03, -.2), (0, g * 6.0, -.2), .012, 6) for g in (1, -1)]; [s.cyl('gri', .02, .05, (0, g * 6.0, -.2), (90, 0, 0), seg=8) for g in (1, -1)]; s.tracker((0, .1, .16), .03, (-20, 0, 0)); kanat(s, .45, .3, .16, 0, .1, 0, segs=1, yoke=.04, cs=.05); s.export('nankeda1')
@tip
def nanchang2():
    def n(s, z): kkam(s, .16, .16, .12, (0, -.04, z), '-z', 'gumus'); sk(s, (.1, .1, z), '-z', .08)
    _sy('nanchang2', (.34, .34, .46), 'altin', .36, .29, 1, .04, n, u=.3, rot=0)
@tip
def tianyuan_sar():                                                 # yassı SAR uydusu: gövdenin nadir yüzü bütünüyle anten, yanda uzun kanat
    s = S(1); s.box('gumus', (1.0, 2.5, .28)); s.box('altin', (.9, 2.3, .06), (0, 0, .16)); s.box('gri', (1.02, 2.52, .05), (0, 0, -.16)); s.grid('anten', 6, 14, .95, 2.45, (0, 0, -.19), .02); s.box('koyu', (.4, .7, .15), (0, -.5, .23)); veri(s, (.35, 1.15, -.18), .1); s.tracker((-.2, .7, .18), .05, (25, 0, 0)); itki(s, (0, 1.25, 0), .05)
    kanat(s, 1.6, 8.2, .5, 0, .08, 30, (1,), segs=8, yoke=.8, cs=.13); s.export('tianyuan_sar')
@tip
def wsx():                                                          # geniş açılı kamera / video uydusu
    def n(s, z): kam(s, .1, .2, (0, 0, z), '-z', 'siyahmli', 18); [s.cyl('beyaz', .025, .03, (x, .1, z - .01)) for x in (-.12, .12)]; s.box('gumus', (.3, .02, .32), (0, -.165, 0))
    _sy('wsx', (.32, .32, .46), 'altin', .36, .3, 1, .03, n, u=.3, rot=0, kz=.42)
@tip
def xingyun2():                                                     # nesnelerin interneti, uydular arası lazer
    s = S(.35); B = (.48, .48, .42); s.box('altin', B); s.bodycells(B, (0, 0, 0), '+x-x+z', .05); s.box('gri', (.44, .44, .03), (0, 0, -.22)); heliks(s, (.1, .08, -.23), .045, .15, n=3); heliks(s, (-.1, .08, -.23), .045, .15, n=3); s.box('koyu', (.12, .08, .12), (0, -.28, .05)); kam(s, .045, .07, (0, -.31, .05), '-y', 'siyahmli', 14); duz(s, .16, .12, (0, -.12, -.235), 3, 2, .02, 'beyaz', 'yama'); s.tracker((0, .24, .1), .03, (-60, 0, 0)); s.export('xingyun2')
@tip
def vdes():                                                         # Xingyun Jiaotong VDES: nadirde çapraz Yagi/sarmal antenler
    def n(s, z): s.box('gri', (.95, .95, .06), (0, 0, z)); heliks(s, (0, 0, z - .03), .14, .8, n=4); [s.rod('metal', (x, y, z), (x * 2.1, y * 2.1, z - .5), .014) for x in (-.4, .4) for y in (-.4, .4)]; s.box('beyaz', (.6, .02, .6), (0, -.51, .15)); veri(s, (.32, -.3, z), .1)
    _sy('vdes', (1.0, 1.0, 1.1), 'altin', .95, 1.35, 3, .15, n)
@tip
def xw1():                                                          # Xiwang-1 / HO-68: hücre kaplı kutu, çubuk antenler, kamera
    s = S(.4); B = (.48, .43, .68); s.box('gri', B); kose(s, B, w=.025); s.bodycells(B, (0, 0, 0), '+x-x+y-y', .045); s.cyl('metal', .16, .04, (0, 0, .35)); s.cyl('koyu', .05, .08, (0, 0, -.37)); [s.rod('ag', (x, y, -.33), (x * 1.5, y * 1.5, -.62), .004, 4) for x in (-.2, .2) for y in (-.18, .18)]; [s.cyl('beyaz', .025, .03, (x, 0, -.35)) for x in (-.14, .14)]; s.export('xw1')
@tip
def xinzhengcheng():                                                # yassı silindir
    s = S(.5); s.cyl('hucre', .48, .4, seg=20, uv=5); [s.cyl('metal', .5, .04, (0, 0, z), seg=20) for z in (-.21, .21)]; s.cyl('altin', .44, .05, (0, 0, .24), seg=20); s.cyl('gri', .44, .04, (0, 0, -.24), seg=20); duz(s, .4, .4, (0, 0, -.26), 4, 4, .035, 'beyaz', 'yama'); [s.cyl('koyu', .03, .06, (.33 * math.cos(a), .33 * math.sin(a), -.28), seg=10) for a in (0, 2.094, 4.189)]; s.tracker((.2, 0, .26), .04, (0, 20, 0)); halka(s, .2, .05, (0, 0, .26), '+z'); s.export('xinzhengcheng')
@tip
def yg40():                                                         # üçlü elektronik keşif: köşelerde anten kolları
    def n(s, z): s.box('gri', (1.25, 1.25, .06), (0, 0, z)); [s.cyl('beyaz', .13, .2, (x, y, z - .12), r2=.07) for x in (-.4, .4) for y in (-.4, .4)]; veri(s, (0, 0, z), .15); [s.rod('metal', (x, y, z), (x * 1.7, y * 1.7, z - .55), .014) for x in (-.6, .6) for y in (-.6, .6)]; s.box('beyaz', (.7, .02, .7), (0, -.61, .2))
    _sy('yg40', (1.2, 1.2, 1.5), 'altin', 1.1, 1.25, 2, .15, n)
@tip
def yg47():
    def n(s, z): kam(s, .5, 1.1, (0, -.1, z), '-z', 'siyahmli', 30); [veri(s, (x, .7, z), .17) for x in (-.65, .65)]; s.box('gumus', (.4, .4, .35), (.65, -.65, z - .15)); s.box('beyaz', (1.1, .02, .8), (0, -.91, .2)); sk(s, (-.7, -.7, z), '-z', .35)
    _sy('yg47', (1.8, 1.8, 1.8), 'altin', 1.75, 4.4, 3, .7, n, u=1.2)
@tip
def yg50():                                                         # SAR: uçuş yönünde uzun düz anten
    s = S(1.5); B = (1.5, 2.0, 1.6); s.box('gumus', B, (0, 0, .5)); yuz(s, 'beyaz', '-y +y', B, (0, 0, .5), .7, .5); s.box('gri', (1.1, 4.4, .12), (0, 0, -.42)); [s.box('anten', (1.02, 1.0, .03), (0, y, -.49), bev=0) for y in (-1.65, -.55, .55, 1.65)]; [s.rod('gri', (x, g * .95, .3), (x, g * 1.9, -.36), .03) for x in (-.4, .4) for g in (1, -1)]; veri(s, (.68, .6, -.3), .16, kol=.3); halka(s, .55, .15, (0, 0, 1.3), '+z'); yil(s, (-.3, 1.0, 1.05), .08, (-60, -25, 0), (-60, 25, 0))
    kanat(s, 1.7, 3.55, .75, 0, .9, 40, segs=3, yoke=.65, cs=.13); s.export('yg50')
@tip
def yg51():
    def n(s, z): duz(s, .8, .8, (0, 0, z), 7, 7, .04, 'beyaz', 'yama'); [s.cyl('gri', .05, .2, (x, y, z - .1)) for x in (-.42, .42) for y in (-.42, .42)]; s.box('siyahmli', (.7, .02, .7), (0, -.505, 0))
    _sy('yg51', (1.0, 1.0, 1.3), 'gumus', .95, 1.75, 3, .23, n)
@tip
def yg53():
    def n(s, z): s.cyl('gri', .4, .08, (0, 0, z - .03)); s.dish(.42, (0, 0, z - .1), (180, 0, 0), m='gumus', seg=24); [s.rod('metal', (x, .45, z), (x * 1.5, .75, z - .4), .012) for x in (-.4, .4)]; s.box('beyaz', (.6, .02, .7), (0, -.505, .1))
    _sy('yg53', (1.0, 1.0, 1.2), 'altin', .95, 1.72, 2, .26, n)
@tip
def yinhe1():                                                       # Galaxy Space: Ka/Q/V çanakları nadirde, tek kanat
    def n(s, z): s.box('gri', (.95, .95, .06), (0, 0, z)); [s.dish(.24, (x, -.2, z - .28), (180 + 8, 0, 0), seg=22) for x in (-.24, .24)]; [s.cyl('gri', .04, .2, (x, -.2, z - .12)) for x in (-.24, .24)]; s.dish(.16, (0, .28, z - .22), (180, 0, 0), seg=18); s.cyl('gri', .035, .15, (0, .28, z - .08)); s.box('beyaz', (.02, .6, .7), (-.46, 0, .1))
    _sy('yinhe1', (.9, .9, 1.3), 'gumus', 1.0, 3.7, 4, .4, n, yan=(1,))
@tip
def zhihui():                                                       # Zhihui Tianwang (Tsinghua) orta yörünge haberleşme uydusu: çok demetli çanaklar, lazer uçları
    s = S(1.5); B = (1.8, 2.0, 2.2); s.box('gumus', B, (0, 0, .2)); yuz(s, 'ayna', '+x -x', B, (0, 0, .2), .85, .8); s.box('gri', (1.9, 2.1, .1), (0, 0, -.95)); [(s.dish(.42, (x, y, -1.4), (180, 0, 0), seg=16), s.cyl('gri', .06, .35, (x, y, -1.15), seg=8)) for x in (-.48, .48) for y in (-.5, .5)]; duz(s, .3, .3, (0, 0, -1.0), 4, 4, .03, 'beyaz', 'yama'); [(s.box('gri', (.3, .2, .3), (0, g * 1.1, .7)), kam(s, .1, .2, (0, g * 1.2, .7), '-y' if g < 0 else '+y', 'siyahmli')) for g in (1, -1)]
    halka(s, .55, .15, (0, 0, 1.3), '+z'); s.thruster((0, 0, 1.3), .18); s.tracker((.5, .4, 1.3), .09, (-20, 20, 0)); kanat(s, 2.0, 8.0, .9, 0, .3, 0, segs=5, yoke=1.1, cs=.15); s.export('zhihui')
@tip
def haishao1():                                                     # deniz SAR'ı: nadirde düz anten, iki yanda ve arkada kanat (GCAT: 3 panel)
    s = S(.9); B = (.9, 1.0, .8); s.box('gumus', B, (0, 0, .2)); s.box('gri', (.95, 2.6, .07), (0, 0, -.28)); [s.box('anten', (.88, .82, .02), (0, y, -.325), bev=0) for y in (-.86, 0, .86)]; [s.rod('gri', (x, g * .5, .0), (x, g * 1.1, -.25), .018) for x in (-.3, .3) for g in (1, -1)]; veri(s, (.4, .35, -.25), .08, kol=.2); s.tracker((-.2, -.2, .6), .05, (20, 0, 0)); kanat(s, .95, 2.25, .45, 0, .55, 0, segs=3, yoke=.3, cs=.09)
    T = s.M; s.M = T @ Matrix.Rotation(math.pi / 2, 4, 'Z'); s.array(.85, 1.1, (.5, 0, .55), segs=1, yoke=.12, cs=.09); s.M = T; s.export('haishao1')
@tip
def zhuque2e():                                                     # ZQ-2E ikinci kademesi: çelik depo, tek vakum lülesi
    s = S(3); s.M = Matrix.Rotation(math.radians(90), 4, 'X'); s.lathe('gumus', [(0, 5.0), (.9, 4.85), (1.5, 4.5), (1.675, 4.0), (1.675, -3.4), (1.5, -3.6), (0, -3.6)], seg=40); s.cyl('beyaz', 1.69, 1.1, (0, 0, 4.0), seg=40); [s.cyl('gri', 1.7, .08, (0, 0, z), seg=40) for z in (3.4, 1.0, -1.2, -3.35)]; s.tube('metal', 1.0, .4, (0, 0, 5.0)); s.cyl('koyu', .45, .5, (0, 0, -3.8)); s.lathe('koyu', [(.25, -3.9), (.4, -4.2), (.85, -5.0), (1.2, -6.0), (1.35, -6.7), (1.3, -6.7), (1.15, -6.0), (.8, -5.0), (.35, -4.2), (0, -4.1)], seg=32)
    [s.box('beyaz', (.18, .12, 6.4), (1.7 * math.cos(a), 1.7 * math.sin(a), 0), (0, 0, math.degrees(a))) for a in (.6, 3.74)]; [s.sphere('siyahmli', .28, (.9 * math.cos(a), .9 * math.sin(a), -3.85), 14) for a in (0, 1.571, 3.142, 4.712)]; s.export('zhuque2e')
@tip
def jinan_kechuang():
    s = S(.3); B = (.38, .38, .38); s.box('altin', B); s.bodycells(B, (0, 0, 0), '+x-x+z', .045); s.box('gri', (.39, .39, .03), (0, 0, -.12)); kam(s, .1, .1, (-.05, 0, -.19), '-z', 'siyahmli', 18); s.cyl('beyaz', .03, .03, (.12, .12, -.2)); s.cyl('beyaz', .03, .03, (.12, -.12, -.2)); s.tracker((0, .19, .05), .025, (-60, 0, 0)); s.export('jinan_kechuang')
