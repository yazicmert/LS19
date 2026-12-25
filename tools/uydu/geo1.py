# lookstar19 uydu tasarımları, grup: geo1 (yer eşzamanlı). tools/uydu_tipleri.py tarafından çalıştırılır (S, tip, math, Matrix … oradan gelir).
# Düzen: ±X kuzey/güney yüzleri (ışıtıcı ve güneş kanadı), ±Y doğu/batı yüzleri (açılır yansıtıcı), -Z nadir yüzü (anten, kamera), +Z apoje motoru.
MATS['geo1_ref'] = ((0.66, 0.67, 0.69), 0.15, 0.45, None)            # yansıtıcı ön yüzü
MATS['geo1_osr'] = ((0.52, 0.58, 0.66), 0.45, 0.16, None)            # ışıtıcı (optik güneş yansıtıcısı)
MATS['geo1_mli'] = ((0.86, 0.62, 0.10), 0.40, 0.36, 'foil')          # Hint uydularının parlak sarı folyosu
MATS['geo1_grafit'] = ((0.16, 0.16, 0.18), 0.2, 0.5, None)           # yansıtıcı arkası, grafit bileşik

def _cer(s, c, n):                                                   # c'de, +Z ekseni n'ye bakan yerel çerçeve; öncekini döndürür
    T = s.M; s.M = T @ Matrix.Translation(c) @ Vector(n).to_track_quat('Z', 'Y').to_matrix().to_4x4(); return T
def _koni(s, m, p, n, r1, r2, h, seg=12):                            # p'den n yönüne açılan boynuz
    T = _cer(s, p, n); s.cyl(m, r1, h, (0, 0, h / 2), r2=r2, seg=seg); s.M = T
def _yan(s, r, c, n, on='geo1_ref', ark='geo1_grafit', seg=24, fd=.9):   # sığ açılır yansıtıcı: ön ve arka yüz ayrı renk
    T = _cer(s, c, n); f = 2 * r * fd; z = lambda x: x * x / (4 * f); t = .035 * r; k = [i / 4 for i in range(5)]
    s.lathe(on, [(r * i, z(r * i)) for i in k] + [(r, z(r) - t)], seg=seg); s.lathe(ark, [(r * i, z(r * i) - t) for i in k], seg=seg)
    s.cyl(ark, r * .3, r * .06, (0, 0, -t - r * .02), seg=12); s.M = T
def _ag(s, R, c, n, rib=18, fd=.5, m='ag'):                          # açılır ağ yansıtıcı: ağ, kaburga, kenar halkası
    T = _cer(s, c, n); f = 2 * R * fd; z = lambda x: x * x / (4 * f)
    s.lathe(m, [(R * i / 6, z(R * i / 6)) for i in range(7)], seg=36); P = [(R * math.cos(2 * math.pi * i / rib), R * math.sin(2 * math.pi * i / rib)) for i in range(rib)]
    for i in range(rib): a, b = P[i], P[(i + 1) % rib]; s.rod('karbon', (0, 0, -.06 * R), (*a, z(R) - .02 * R), .008 * R, 4); s.rod('metal', (*a, z(R)), (*b, z(R)), .006 * R, 4); s.rod('metal', (*a, z(R) - .07 * R), (*b, z(R) - .07 * R), .005 * R, 4); s.rod('metal', (*a, z(R)), (*a, z(R) - .07 * R), .005 * R, 4)
    s.cyl('gri', .06 * R, .1 * R, (0, 0, -.05 * R), seg=12); s.M = T
def _acilir(s, W, D, H, L, kol='karbon'):                            # L: (yan ±1, x, yarıçap, z) → doğu/batı yansıtıcısı, kolu ve besleme boynuzu
    for d, x, r, zc in L:
        c = Vector((x, d * (D / 2 + r * .95 + .3), zc)); fx = max(-W * .32, min(W * .32, x)); f = Vector((fx, d * D / 2, -H / 2 + .28)); u = (f - c).normalized(); n = (u + Vector((0, 0, -1))).normalized()
        _yan(s, r, c, n); h = Vector((fx, d * D / 2, min(H * .45, zc + .35 * r))); b = c - n * (.06 * r); s.rod(kol, h, b, .045); s.box('gri', (.25, .16, .25), h); a = -u
        s.box('gumus', (.62, .2, .34), (fx, d * (D / 2 + .06), -H / 2 + .2)); [_koni(s, 'metal', (fx + q, d * (D / 2 + .14), -H / 2 + .24), a, .05, .1, .34, 10) for q in (-.2, 0, .2)]
def _govde(s, W, D, H, foil='altin', rad='geo1_osr', ov=.0, kap=True):   # kutu gövde, N/S ışıtıcı levhaları, arka yüz donanımı
    s.box(foil, (W, D, H))
    for d in (1, -1):
        s.box(rad, (.05, D + ov, H * .97 + ov), (d * (W / 2 + .025), 0, 0)); [s.box('gri', (.012, .025, H * .95), (d * (W / 2 + .054), y * D, 0), bev=0) for y in (-.25, .25)]; [s.box('gri', (.012, D * .98, .025), (d * (W / 2 + .054), 0, z * H), bev=0) for z in (-.17, .17)]
        if kap: s.box('koyu', (W * .3, .04, H * .16), (-W * .22 * d, d * (D / 2 + .015), H * .3)); s.box('beyaz', (W * .2, .04, H * .1), (W * .25, d * (D / 2 + .015), -H * .05))
    s.tube('metal', min(W, D) * .3, .12, (0, 0, H / 2 + .05), seg=20, th=.08); s.thruster((0, 0, H / 2), .17); [_koni(s, 'koyu', (x * W * .43, y * D * .43, H / 2), (x * .4, y * .4, 1), .03, .055, .12, 8) for x in (-1, 1) for y in (-1, 1)]; [s.tracker((x * W * .28, D * .36, H / 2), .075, (-30, x * 20, 0)) for x in (-1, 1)]
def _kanat(s, w, span, W, segs, z=0, yoke=1.4, rot=55, cell='hucre', y=0, cs=None, **k):   # iki kanat aynı yöne bakar; span: uçtan uca
    l = span / 2 - W / 2 - .05 - yoke
    for d in (1, -1): s.array(w, l, (d * (W / 2 + .05), y, z), d, segs=segs, yoke=yoke, rot=rot * d, cell=cell, cs=cs or w / 16, **k)
def _kule(s, H, h=1.1, m='altin', w=.7, x=0, y=0):                   # nadir yüzünde besleme kulesi
    s.cyl(m, w * .7, h, (x, y, -H / 2 - h / 2), (180, 0, 45), r2=w * .42, seg=4); [s.cyl('metal', .05, .3, (x + a * w * .22, y + b * w * .22, -H / 2 - h - .14), (180, 0, 0), r2=.09, seg=10) for a in (-1, 1) for b in (-1, 1)]
def _gre(s, r, x, y, H, d=1, boy=1.0):                               # nadir yüzünde sabit çift yansıtıcılı anten: ana çanak kenarda, küçük yansıtıcı direkte
    z = -H / 2 - r * .75 - .1; n = Vector((0, -d * .75, -.66)).normalized(); _yan(s, r, (x, y + d * r * .35, z), n, fd=.7); s.rod('gri', (x, y + d * r * .5, -H / 2), (x, y + d * r * .45, z), .05); q = Vector((x, y - d * r * .9, -H / 2 - r * 1.35 * boy)); s.rod('gri', (x, y - d * r * .9, -H / 2), q, .04)
    _yan(s, r * .28, q, (0, d * .8, .3), seg=14); _koni(s, 'metal', (x, y - d * r * .15, -H / 2), (0, -d * .4, -.9), .06, .13, .4)
def _aciklik(s, m, w, h, loc, t=.05):                                # yuvarlak köşeli açıklık, -Y yüzünde
    q = w / 2; k = h / 2 - q; P = [(q * math.cos(a), k + q * math.sin(a)) for a in np.linspace(0, math.pi, 9)] + [(q * math.cos(a), -k + q * math.sin(a)) for a in np.linspace(math.pi, 2 * math.pi, 9)]; s.prism(m, P, t, loc, (90, 0, 0))
def _omni(s, x, y, H, h=.7): s.rod('gri', (x, y, -H / 2), (x, y, -H / 2 - h), .025); s.cyl('beyaz', .07, .14, (x, y, -H / 2 - h), r2=.03, seg=10)
def _kamera(s, r, h, loc, m='gumus', kes=True):                      # aşağı bakan teleskop kovanı ve eğik güneşlik
    x, y, z = loc; s.tube(m, r, h, (x, y, z - h / 2), th=.07); s.cyl('cam', r * .92, .03, (x, y, z - h * .25)); s.cyl('ayna', r * .28, .03, (x, y, z - h * .7), seg=12)
    if kes: s.box('koyu', (r * 1.5, .03, r * 1.1), (x, y + r * 1.05, z - h - r * .45), (12, 0, 0))

def _iletisim(ad, W, D, H, span, segs, w, ref, foil='altin', rad='geo1_osr', cell='hucre', yoke=1.5, rot=55, zk=0, ust=None, ov=0, u=1.6, **k):
    s = S(u); _govde(s, W, D, H, foil, rad, ov); _acilir(s, W, D, H, ref); _kanat(s, w, span, W, segs, zk, yoke, rot, cell, **k); _omni(s, W * .4, D * .38, H); _omni(s, -W * .4, -D * .38, H, .45)
    if ust: ust(s)
    s.export(ad)

# ==== Airbus Eurostar ====
@tip
def eurostar3000():                                                  # Eutelsat 9B (EDRS-A) düzeni: ikişer yan yansıtıcı, nadirde kule ve iki küçük anten
    def ust(s):
        s.box('altin', (2.0, 1.7, .5), (0, 0, -2.45)); _kule(s, 5.4, 1.3, w=.85, y=.35); [s.dish(.42, (x, -.55, -2.85), (180, 0, 0), m='geo1_ref', fd=.5) for x in (-.55, .55)]
        for x in (-1.24, 1.24): s.box('siyahmli', (.05, 1.6, .9), (x, 0, -2.75))
    _iletisim('eurostar3000', 2.4, 2.3, 4.5, 39.0, 5, 2.28, [(1, .75, 1.15, .6), (1, -1.3, 1.05, 1.9), (-1, -.75, 1.15, .6), (-1, 1.3, 1.05, 1.9)], yoke=1.9, ust=ust)
@tip
def skynet5():                                                       # askeri: nadirde yönlendirilebilir çanaklar ve UHF sarmalları, kısa gövde
    def ust(s):
        [s.dish(.42, (x, y, -2.6), (180 + y * 14, 0, 0), m='geo1_ref', fd=.4) for x, y in ((-.7, .6), (.7, .6), (-.7, -.6), (.7, -.6))]; [s.cyl('gri', .08, .4, (x, y, -2.4), seg=8) for x, y in ((-.7, .6), (.7, .6), (-.7, -.6), (.7, -.6))]
        for x, y in ((0, 1.5), (0, -1.5)):
            s.box('gri', (.9, .5, .12), (x, y * .95, -2.05)); s.cyl('beyaz', .13, 2.3, (x, y, -3.2), seg=12); [s.tube('bakir', .15, .03, (x, y, -2.2 - i * .28), seg=12) for i in range(8)]
        s.box('beyaz', (.55, .55, .12), (0, 0, -2.35)); s.patches(5, 5, .5, .5, (0, 0, -2.42), .04)
    _iletisim('skynet5', 2.6, 2.4, 4.3, 34.0, 4, 2.28, [], yoke=1.9, ust=ust)
@tip
def ka_sat():                                                        # dört büyük Ka bandı yansıtıcı, nadirde boynuz demetleri
    def ust(s):
        for y in (-.7, .7): s.box('gumus', (2.0, .5, .4), (0, y, -2.45)); s.patches(8, 3, 1.8, .4, (0, y, -2.7), .05, 'metal', 8, .12)
    _iletisim('ka_sat', 2.4, 2.4, 4.5, 39.4, 5, 2.28, [(1, 1.42, 1.3, .1), (1, -1.42, 1.3, .1), (-1, 1.42, 1.3, .1), (-1, -1.42, 1.3, .1)], yoke=1.9, ust=ust)
@tip
def eurostar3000ls():                                                # kısa gövdeli sürüm (Badr 7)
    _iletisim('eurostar3000ls', 2.4, 2.3, 3.7, 30.8, 4, 2.28, [(1, 0, 1.2, .3), (-1, 0, 1.2, .3)], yoke=1.7, ust=lambda s: _gre(s, .65, 0, .4, 3.7))
def _neo(ad, ref, ust, H=5.2, cell='hucre_koyu', span=40.0):
    def ek(s):
        for d in (1, -1): s.box('geo1_osr', (.05, 1.5, 2.6), (d * 1.75, 1.95, 1.0), (0, 0, d * -30)); [s.rod('gri', (d * 1.35, 1.1, z), (d * 1.42, 1.4, z), .03) for z in (.2, 1.8)]       # açılır ışıtıcılar
        ust(s)
    _iletisim(ad, 2.6, 2.5, H, span, 5, 2.4, ref, cell=cell, yoke=2.0, ust=ek, ov=.12)
@tip
def eurostar_neo():
    _neo('eurostar_neo', [(1, .85, 1.3, .9), (-1, 1.35, 1.25, .2), (-1, -1.35, 1.25, .2)], lambda s: (_kule(s, 5.2, 1.5, w=.9), _gre(s, .55, -.75, .3, 5.2), _gre(s, .55, .75, .3, 5.2)))
@tip
def spainsat_ng():                                                   # X bandı etkin dizi antenleri ve UHF
    def ust(s):
        for x, y in ((-.62, -.5), (.62, -.5), (-.62, .6)): s.box('gri', (1.0, .9, .3), (x, y, -2.72)); s.box('beyaz', (.92, .82, .06), (x, y, -2.89)); s.patches(6, 5, .86, .76, (x, y, -2.93), .045, 'yama', 6, .02)
        s.cyl('beyaz', .13, 2.4, (.7, .75, -3.8), seg=12); [s.tube('bakir', .15, .03, (.7, .75, -2.9 - i * .28), seg=12) for i in range(8)]; s.box('gri', (.6, .5, .15), (.7, .75, -2.65))
    _neo('spainsat_ng', [(1, 0, 1.2, .8), (-1, 0, 1.0, .8)], ust, span=42.8)
@tip
def thuraya4():                                                      # 12 m açılır ağ yansıtıcı, L bandı besleme dizisi
    def ust(s):
        c = Vector((0, -8.6, -4.6)); _ag(s, 6.0, c, Vector((0, .5, -.05)).normalized() + Vector((0, 0, -1)) * .75); s.rod('karbon', (0, -1.2, 1.6), (0, -7.4, 1.2), .1); s.rod('karbon', (0, -7.4, 1.2), (0, -8.8, -3.9), .1)
        s.box('gri', (2.1, 1.7, .35), (0, -.35, -3.1), (-22, 0, 0)); s.patches(9, 7, 2.0, 1.6, (0, -.42, -3.35), .085, 'yama', 6, .08); s.box('altin', (1.4, 1.2, .5), (0, -.1, -2.75))
    _neo('thuraya4', [(1, 0, 1.0, .8)], ust)
@tip
def quantum():                                                       # GMP-T (Surrey) gövde: orta tüp, ELSA+ etkin dizi, tek yan yansıtıcı
    s = S(1.4); W, D, H = 2.0, 1.9, 2.6; _govde(s, W, D, H, 'altin', 'geo1_osr', .3); s.box('altin', (1.5, 1.3, .45), (0, 0, -1.5)); s.box('beyaz', (1.05, 1.05, .1), (0, -.1, -1.76)); s.grid('gri', 8, 8, 1.0, 1.0, (0, -.1, -1.82), .015)
    _acilir(s, W, D, H, [(1, 0, 1.1, .3)]); [s.tracker((x, -.8, -1.3), .09, (200, x * 20, 0)) for x in (-.8, .8)]; _omni(s, 1.0, .8, H); _kanat(s, 1.95, 17.0, W, 3, 0, 1.0, 55, 'hucre_koyu'); s.export('quantum')

# ==== Thales Alenia Space Spacebus ====
def _sb4000(ad, H, span, segs, ref, ust, w=2.35):
    _iletisim(ad, 2.2, 2.0, H, span, segs, w, ref, yoke=1.6, ust=ust, ov=.16)
@tip
def spacebus4000c():
    _sb4000('spacebus4000c', 5.0, 37.0, 5, [(1, .55, 1.25, 1.0), (-1, -.55, 1.25, 1.0)], lambda s: (_gre(s, .7, 0, .45, 5.0), _kule(s, 5.0, .7, w=.5, x=.75, y=-.6)))
@tip
def spacebus4000c_4():                                               # dört yan yansıtıcılı uzun sürümler (Eutelsat W7/3D, SGDC, Hellas Sat 3)
    _sb4000('spacebus4000c_4', 5.5, 36.0, 5, [(1, .9, 1.2, .1), (1, -1.35, 1.05, 1.9), (-1, -.9, 1.2, .1), (-1, 1.35, 1.05, 1.9)], lambda s: (_gre(s, .6, -.5, .45, 5.5), _gre(s, .6, .6, -.4, 5.5, -1)))
@tip
def spacebus4000c1():                                                # Apstar 6 sınıfı: orta boy gövde, dörder bölmeli kanat
    _sb4000('spacebus4000c1', 4.0, 33.0, 4, [(1, 0, 1.2, .5), (-1, 0, 1.2, .5)], lambda s: (_gre(s, .75, 0, .4, 4.0),), 2.35)
@tip
def spacebus4000b2():
    _sb4000('spacebus4000b2', 2.9, 29.7, 4, [(1, 0, 1.1, .2), (-1, 0, 1.1, .2)], lambda s: (_gre(s, .55, 0, .3, 2.9),), 2.2)
@tip
def rascom():                                                        # Spacebus 4000B3: daha yüksek gövde, C ve Ku yansıtıcıları
    _sb4000('rascom', 3.7, 31.8, 4, [(1, 0, 1.25, .4), (-1, 0, 1.0, .4)], lambda s: (_kule(s, 3.7, .9, w=.6), s.cyl('metal', .12, .6, (-.7, .5, -2.1), (180, 0, 0), r2=.25, seg=14)), 2.2)
@tip
def spacebus3000b2():                                                # COMSATBw: kısa kanat, SHF çanakları ve UHF sarmalı
    def ust(s):
        [s.dish(.36, (x, y, -1.75), (180, 0, 0), m='geo1_ref', fd=.4) for x, y in ((-.5, .45), (.5, .45), (-.5, -.45))]; s.cyl('beyaz', .11, 1.5, (.5, -.45, -2.2), seg=12); [s.tube('bakir', .13, .03, (.5, -.45, -1.6 - i * .25), seg=12) for i in range(6)]
    _iletisim('spacebus3000b2', 1.8, 2.0, 2.8, 17.2, 3, 2.0, [(1, 0, .95, .2), (-1, 0, .95, .2)], yoke=1.3, ust=ust, ov=.1)
@tip
def spacebus_neo():                                                  # Konnect: elektrikli itki, Ka bandı yansıtıcılar
    _iletisim('spacebus_neo', 2.3, 2.2, 3.6, 30.0, 4, 2.4, [(1, .75, 1.3, .2), (-1, -.75, 1.3, .2)], cell='hucre_koyu', yoke=1.6, ov=.2, ust=lambda s: (s.box('gumus', (1.9, 1.5, .35), (0, 0, -1.95)), s.patches(9, 6, 1.7, 1.3, (0, 0, -2.18), .06, 'metal', 8, .14), [s.cyl('koyu', .12, .16, (x, 0, 1.88), (0, x * 25, 0), seg=14) for x in (-.9, .9)]))
@tip
def syracuse4():                                                     # etkin X bandı anteni, yönlendirilebilir X/Ka çanakları
    def ust(s):
        s.box('gri', (1.1, 1.0, .3), (-.45, -.4, -1.93)); s.box('beyaz', (1.0, .9, .06), (-.45, -.4, -2.11)); s.patches(6, 6, .95, .85, (-.45, -.4, -2.15), .05, 'yama', 6, .02); [s.dish(.4, (x, y, -2.15), (180, 0, 0), m='geo1_ref', fd=.4) for x, y in ((-.6, .65), (.7, .5), (.7, -.55))]; [s.cyl('gri', .07, .3, (x, y, -1.95), seg=8) for x, y in ((-.6, .65), (.7, .5), (.7, -.55))]
    _iletisim('syracuse4', 2.3, 2.2, 3.6, 30.0, 4, 2.4, [(1, 0, 1.1, .3), (-1, 0, 1.1, .3)], cell='hucre_koyu', yoke=1.6, ov=.2, ust=ust)

# ==== OHB SmallGEO ====
def _sgeo(ad, ref, ust, span=20.8, segs=3, H=2.5):
    s = S(1.3); W, D = 1.9, 2.1; _govde(s, W, D, H, 'altin', 'geo1_osr', .15); _acilir(s, W, D, H, ref); _kanat(s, 2.22, span, W, segs, .2, 1.2); [s.box('koyu', (.3, .3, .22), (x * .7, y * .9, 1.2), (y * 30, 0, 0)) for x in (-1, 1) for y in (-1, 1)]; ust(s); s.export(ad)
@tip
def smallgeo():                                                      # Hispasat 36W-1: iki yan yansıtıcı, nadirde iki çanak ve küçük yansıtıcı kulesi
    _sgeo('smallgeo', [(1, 0, 1.0, .1), (-1, 0, 1.0, .1)], lambda s: ([_yan(s, .52, (x, .15, -1.75), (0, -.5, -.85), fd=.7) for x in (-.55, .55)], [s.rod('gri', (x, .2, -1.2), (x, .25, -1.72), .05) for x in (-.55, .55)], s.box('siyahmli', (.4, .4, 1.5), (0, -.7, -1.85), (12, 0, 0)), [_yan(s, .16, (x, -.72, -2.45), (0, .8, .4), seg=12) for x in (-.3, .3)]))
@tip
def edrs_c():                                                        # iki büyük, bir küçük yan yansıtıcı; nadirde lazer terminali
    _sgeo('edrs_c', [(1, 0, 1.1, .1), (-1, .55, 1.0, .3), (-1, -.85, .55, -.3)], lambda s: (s.box('altin', (1.6, 1.7, .5), (0, 0, -1.45)), s.box('gumus', (.6, .6, .3), (.35, .3, -1.8)), s.sphere('gri', .26, (.35, .3, -2.1), 18), s.cyl('cam', .12, .05, (.35, .07, -2.15), (70, 0, 0), seg=14), s.dish(.33, (-.45, -.35, -1.9), (180, 0, 0), m='geo1_ref'), s.box('beyaz', (.5, .45, .08), (-.4, .5, -1.74))), segs=2)
@tip
def h2sat():                                                         # Heinrich Hertz: katlanır H2KAR anteni, iki yan yansıtıcı
    _sgeo('h2sat', [(1, .3, .95, .1), (-1, 0, .95, .1)], lambda s: (_kule(s, 2.55, .8, w=.5, x=-.5, y=-.5), _gre(s, .5, .4, .25, 2.55), s.box('beyaz', (.45, .45, .1), (-.5, .55, -1.33)), s.patches(5, 5, .4, .4, (-.5, .55, -1.4), .03)), 19.3, 3, 2.55)

# ==== ARSAT (INVAP) ====
@tip
def arsat():
    _iletisim('arsat', 1.8, 2.0, 3.1, 16.3, 3, 2.05, [(1, 0, 1.0, .3), (-1, 0, 1.0, .3)], yoke=1.3, ust=lambda s: _gre(s, .55, 0, .35, 3.1), ov=.1)

# ==== Kuzey Amerika gövdeleri ====
@tip
def star24e():                                                       # Orbital Star 2.4E (Azerspace)
    _iletisim('star24e', 1.9, 2.1, 4.4, 23.6, 4, 2.2, [(1, 0, 1.15, .7), (-1, 0, 1.15, .7)], foil='siyahmli', yoke=1.4, ust=lambda s: _gre(s, .6, 0, .4, 4.4))
@tip
def star2_orbital():
    _iletisim('star2_orbital', 1.8, 1.9, 3.6, 21.8, 4, 2.0, [(1, 0, 1.1, .4), (-1, 0, 1.1, .4)], foil='siyahmli', yoke=1.3, ust=lambda s: _kule(s, 3.6, .8, 'siyahmli', .55))
@tip
def star1():                                                         # BSAT-2a: küçük gövde, tek büyük yayın yansıtıcısı
    _iletisim('star1', 1.5, 1.6, 2.4, 16.1, 3, 1.6, [(1, 0, 1.05, .1)], foil='siyahmli', yoke=1.1, u=1.2, ust=lambda s: s.cyl('metal', .1, .5, (-.35, -.4, -1.4), (180, 0, 0), r2=.2, seg=14))
@tip
def hs601hp():                                                       # Hughes 601HP: alt itki, üst yük bölümü; ikişer yansıtıcı, dört bölmeli kanat
    def ust(s):
        s.box('gri', (2.62, 2.42, .07), (0, 0, .35)); [s.cyl('koyu', .13, .18, (x * 1.15, y * 1.05, 1.75), (y * 30, x * -30, 0), seg=14) for x in (-1, 1) for y in (-1, 1)]; _gre(s, .6, 0, .35, 3.4); [s.box('geo1_osr', (.05, 2.2, 1.2), (d * 1.33, 0, -1.0)) for d in (1, -1)]
    _iletisim('hs601hp', 2.5, 2.3, 3.4, 26.2, 4, 2.3, [(1, 0, 1.2, .2), (-1, 0, 1.2, .2)], foil='siyahmli', rad='beyaz', yoke=1.6, ust=ust)
@tip
def ls1300ll():                                                      # SSL 1300: dar uzun gövde, eğik yan yansıtıcılar, nadirde kule
    _iletisim('ls1300ll', 2.2, 2.3, 4.5, 25.6, 4, 2.4, [(1, .5, 1.2, .7), (-1, -.5, 1.2, .7)], foil='siyahmli', yoke=1.6, ust=lambda s: (_kule(s, 4.5, 1.4, 'siyahmli', .9), [_yan(s, .45, (x, .1, -2.9), (x * .3, -.5, -.8)) for x in (-.8, .8)], [s.rod('gri', (x, .1, -2.2), (x, .13, -2.86), .04) for x in (-.8, .8)]))
@tip
def ls1300_140():                                                    # BSAT-4b: yayın uydusu, küçük SSL 1300
    _iletisim('ls1300_140', 2.1, 2.2, 3.7, 24.7, 3, 2.4, [(1, 0, 1.25, .5)], foil='siyahmli', yoke=1.6, ust=lambda s: (_kule(s, 3.7, .9, 'siyahmli', .7, .3, -.5), _gre(s, .55, -.55, .3, 3.7)))
@tip
def a2100axs():
    _iletisim('a2100axs', 2.0, 2.1, 4.6, 26.6, 5, 2.2, [(1, 0, 1.2, .8), (-1, 0, 1.2, .8)], foil='gumus', rad='beyaz', yoke=1.5, ust=lambda s: (_gre(s, .65, 0, .4, 4.6), [s.cyl('koyu', .1, .16, (x * .9, .95, 2.35), (-30, 0, 0), seg=12) for x in (-1, 1)]))
@tip
def a2100a():                                                        # kısa A2100: BSAT-3, Vinasat-2
    _iletisim('a2100a', 1.9, 1.9, 3.4, 18.9, 3, 2.1, [(1, 0, 1.05, .3), (-1, 0, .9, .3)], foil='gumus', rad='beyaz', yoke=1.4, ust=lambda s: _kule(s, 3.4, .7, 'gumus', .5))
@tip
def lm2100():                                                        # SGS-1: yenilenmiş A2100, esnek (katlanır) güneş kanadı
    s = S(1.8); W, D, H = 2.4, 2.4, 4.8; _govde(s, W, D, H, 'gumus', 'beyaz', .1); _acilir(s, W, D, H, [(1, .9, 1.25, .3), (1, -1.35, 1.1, 2.0), (-1, -.9, 1.25, .3), (-1, 1.35, 1.1, 2.0)]); _kule(s, H, 1.2, 'gumus', .9); _omni(s, 1.0, 1.0, H); _omni(s, -1.0, -1.0, H, .5)
    _kanat(s, 4.0, 30.0, W, 16, 0, 1.7, 55, 'hucre_bakir', back='bakir', t=.03, cs=.25)
    for d in (1, -1): T = s.M; s.M = T @ Matrix.Translation((d * 1.25, 0, 0)) @ Matrix.Rotation(math.radians(55), 4, 'X'); s.rod('metal', (0, 0, -.12), (d * 13.7, 0, -.12), .07); s.box('metal', (.12, 4.1, .1), (d * 13.72, 0, 0)); s.M = T
    s.export('lm2100')
@tip
def inmarsat3():                                                     # AS4000: gönderme ve alma için ayrı iki L bandı yansıtıcı, nadirde besleme dizileri
    s = S(1.4); W, D, H = 2.1, 1.8, 2.5; _govde(s, W, D, H, 'siyahmli', 'geo1_osr')
    for d in (1, -1):
        c = Vector((0, d * 2.35, .55)); f = Vector((0, d * .5, -1.5)); n = ((f - c).normalized() + Vector((0, 0, -1))).normalized(); _yan(s, 1.45, c, n, 'beyaz', 'anten'); s.rod('karbon', (0, d * .9, .7), c - n * .1, .06); T = _cer(s, (0, d * .5, -1.42), c - f); s.box('gri', (1.3, .8, .12)); [s.cyl('metal', .1, .16, (x * .24, y * .24, .12), r2=.13, seg=12) for x in (-2, -1, 0, 1, 2) for y in (-1, 0, 1)]; s.M = T
    s.box('siyahmli', (1.6, .9, .4), (0, 0, -1.35)); s.cyl('metal', .1, .5, (.7, 0, -1.75), (180, 0, 0), r2=.2, seg=14); s.box('beyaz', (.5, .35, .08), (-.4, 0, -1.6)); _kanat(s, 2.1, 20.7, W, 4, 0, 1.3); s.export('inmarsat3')

# ==== IAI ====
@tip
def amos3():
    _iletisim('amos3', 1.5, 1.6, 2.3, 11.0, 2, 1.8, [(1, 0, .95, .1), (-1, 0, .75, .1)], yoke=.9, u=1.2, ust=lambda s: _gre(s, .4, 0, .25, 2.3))
@tip
def amos4():                                                         # Ku ve Ka: iki yan, iki nadir çanağı
    _iletisim('amos4', 2.2, 2.3, 4.4, 17.3, 3, 2.3, [(1, .4, 1.15, .7), (-1, -.4, 1.15, .7)], yoke=1.3, ust=lambda s: ([s.dish(.5, (x, 0, -2.6), (180, 0, 0), m='geo1_ref', fd=.45) for x in (-.55, .55)], [s.cyl('gri', .08, .4, (x, 0, -2.4), seg=8) for x in (-.55, .55)]))
@tip
def dror1():                                                         # iki büyük (2,8 m) yansıtıcı, sayısal yük
    _iletisim('dror1', 2.3, 2.4, 4.4, 17.8, 3, 2.4, [(1, 0, 1.4, .5), (-1, 0, 1.4, .5)], cell='hucre_koyu', yoke=1.3, ust=lambda s: (s.box('gumus', (1.7, 1.4, .3), (0, 0, -2.3)), s.patches(7, 5, 1.5, 1.2, (0, 0, -2.5), .07, 'metal', 8, .14)))

# ==== meteoroloji ====
def _spin(s): s.M = Matrix.Rotation(math.radians(-90), 4, 'Y')       # dönü ekseni kuzey-güney doğrultusunda (X); yerel +Z → anten ucu
@tip
def fy2():                                                           # Ø2,1 m davul, radyometre açıklığı, karşı dönen anten kulesi
    s = S(1.1); _spin(s); s.cyl('hucre', 1.05, .78, (0, 0, -.42), seg=40, uv=3.2); s.cyl('hucre', 1.05, .66, (0, 0, .47), seg=40, uv=3.2); s.cyl('beyaz', 1.04, .14, (0, 0, .06), seg=40); [s.tube('metal', 1.06, .03, (0, 0, z), seg=40) for z in (-.81, -.02, .13, .8)]; s.cyl('altin', 1.0, .06, (0, 0, .81), seg=36); s.cyl('ayna', .95, .05, (0, 0, -.82), seg=32); s.thruster((0, 0, -.8), .22, (180, 0, 0))
    _aciklik(s, 'beyaz', .76, 1.02, (0, -1.02, .22), .1); _aciklik(s, 'cam', .6, .86, (0, -1.05, .22), .1); [s.box('bakir', (.16, .04, .1), (1.04 * math.sin(a), -1.04 * math.cos(a), .06), (0, 0, math.degrees(a))) for a in (1.0, -1.0, 2.4)]
    s.cyl('altin', .34, .5, (0, 0, 1.08), r2=.16, seg=20); s.rod('beyaz', (0, 0, 1.2), (0, 0, 2.05), .07, 10); s.rod('metal', (-.42, 0, 1.62), (.42, 0, 1.62), .06, 8); [s.dish(.3, (x, -.08, 1.62), (90, 0, 0), m='geo1_ref', fd=.4, seg=24) for x in (-.42, .42)]; [s.cyl('gri', .09 - .015 * i, .03, (0, 0, 2.1 + i * .06), seg=14) for i in range(4)]; s.export('fy2')
@tip
def msg():                                                           # Ø3,2 m, gövde 2,4 m, toplam 3,7 m: basamaklı silindir
    s = S(1.4); _spin(s); s.cyl('altin', 1.56, 2.36, (0, 0, -.65), seg=40)
    for k in range(8):                                               # sekiz gövde paneli; dördünde altın kapak, birinde SEVIRI açıklığı
        a = k * math.pi / 4; T = s.M; s.M = T @ Matrix.Rotation(a, 4, 'Z'); pts = [(1.6 * math.sin(q), -1.6 * math.cos(q)) for q in np.linspace(-.38, .38, 7)] + [(1.52 * math.sin(q), -1.52 * math.cos(q)) for q in np.linspace(.38, -.38, 7)]; s.prism('hucre', pts, 2.34, (0, 0, -.65))
        if k == 0: s.box('altin', (.92, .1, 1.5), (0, -1.57, -.5), bev=.02); _aciklik(s, 'cam', .62, 1.2, (0, -1.61, -.5), .08)
        elif k % 2: s.box('altin', (.55, .05, .85), (0, -1.6, -.4)); s.box('koyu', (.3, .05, .3), (0, -1.615, -.4))
        s.M = T
    s.cyl('altin', 1.5, .05, (0, 0, .56), seg=40); s.cyl('beyaz', .72, .55, (0, 0, .85), seg=32); [s.box('altin', (.14, .03, .42), (.73 * math.sin(a), -.73 * math.cos(a), .85), (0, 0, math.degrees(a)), bev=0) for a in np.linspace(0, 6.283, 17)[:16]]; s.tube('altin', .74, .06, (0, 0, 1.13), seg=32); s.lathe('koyu', [(.2, 1.1), (.2, 1.5), (.12, 1.78), (.1, 1.98), (0, 2.02)], seg=18)
    [s.rod('metal', (1.3 * math.cos(a), 1.3 * math.sin(a), .56), (1.42 * math.cos(a), 1.42 * math.sin(a), .95), .012, 4) for a in np.linspace(0, 6.283, 17)[:16]]; s.cyl('ayna', 1.45, .05, (0, 0, -1.85), seg=36); [s.thruster((x, 0, -1.83), .15, (180, 0, 0)) for x in (-.5, .5)]; s.export('msg')
def _mtg(s, foil):
    W, D, H = 2.3, 2.3, 3.0; s.box(foil, (W, D, H), (0, 0, 1.1)); [s.box('geo1_osr', (.04, 1.6, 2.0), (d * 1.16, 0, 1.2)) for d in (1, -1)]; s.thruster((0, 0, 2.6), .2); [s.thruster((x, y, 2.6), .06) for x in (-.95, .95) for y in (-.95, .95)]; [s.tracker((x, .9, 2.6), .08, (-35, 0, 0)) for x in (-.5, .5)]
    for d in (1, -1): s.array(1.75, 2.3, (d * 1.18, 0, 1.0), d, segs=1, yoke=1.55, rot=55 * d, cs=.13)
@tip
def mtg_i():                                                         # MTG-I: FCI kamerası, yıldırım görüntüleyici, DCS/GEOSAR levhası, yanda Ka çanağı
    s = S(1.2); _mtg(s, 'altin'); s.box('gumus', (1.5, 1.4, 1.1), (.25, .25, -.95)); s.cyl('gumus', .56, 1.0, (.35, .35, -1.7), (180, 0, 0), r2=.72, seg=8); s.cyl('cam', .5, .03, (.35, .35, -2.21), seg=8); s.box('gumus', (.7, .6, .8), (-.6, -.55, -.8)); [s.tube('koyu', .15, .3, (-.6 + x * .17, -.55 + y * .15, -1.3), seg=14) for x in (-1, 1) for y in (-1, 1)]
    s.box('gri', (1.5, .08, 1.0), (.1, 1.35, -1.0), (15, 0, 0)); s.patches(1, 1, .1, .1, (-.9, .8, -.45), .12, 'beyaz', 14, .15); s.dish(.55, (0, -1.6, 1.5), (120, 0, 0), m='geo1_ref'); s.rod('gri', (0, -1.1, 1.6), (0, -1.55, 1.52), .07); s.box('beyaz', (1.4, .04, .9), (0, -1.17, .3)); s.export('mtg_i')
@tip
def mtg_s():                                                         # MTG-S: kızılötesi sondaj aygıtı (IRS) ve Sentinel-4
    s = S(1.2); _mtg(s, 'siyahmli'); s.box('siyahmli', (1.7, 1.2, 1.3), (0, .3, -1.05)); s.box('koyu', (1.0, .9, .7), (.3, .3, -1.95)); s.tube('gumus', .42, .7, (.3, .3, -2.3), seg=20); s.cyl('cam', .38, .04, (.3, .3, -2.15), seg=20); s.box('gumus', (.8, .6, .7), (-.6, -.65, -.75)); s.tube('koyu', .18, .3, (-.6, -.65, -1.2), seg=14); s.box('geo1_osr', (1.5, .05, 1.1), (0, .93, -1.0))
    s.dish(.55, (0, -.2, 3.0), (30, 0, 0), m='geo1_ref'); s.rod('gri', (0, 0, 2.6), (0, -.15, 2.95), .07); s.box('beyaz', (1.4, .04, 1.2), (0, -1.17, 1.2)); s.export('mtg_s')
@tip
def fy4():                                                           # tek kanat (üç bölme), karşı yanda manyetometre kolu; tarayıcı kamera ve sondaj aygıtı
    s = S(1.3); s.cyl('altin', 1.55, 2.5, (0, 0, .4), (0, 0, 30), seg=6); [s.box('geo1_osr', (1.4, .04, 2.1), (1.36 * math.cos(a), 1.36 * math.sin(a), .45), (0, 0, math.degrees(a) + 90)) for a in (0, math.pi)]; s.box('beyaz', (1.2, .04, .9), (1.36 * math.cos(-2.094), 1.36 * math.sin(-2.094), .9), (0, 0, -30)); s.thruster((0, 0, 1.65), .2); [s.tracker((x, .7, 1.65), .08, (-30, 0, 0)) for x in (-.5, .5)]
    for x, y in ((-.55, -.35), (.6, .3)): s.box('gumus', (.95, .95, .8), (x, y, -1.2)); s.tube('koyu', .33, .5, (x, y, -1.8), seg=20); s.cyl('cam', .3, .03, (x, y, -1.65), seg=20); s.box('gumus', (.9, .04, .75), (x, y + .5, -1.85), (12, 0, 0))
    s.dish(.42, (.55, -.85, -1.35), (165, 0, 0), m='geo1_ref'); s.dish(.28, (-.1, .95, -1.25), (180, 0, 0), m='geo1_ref'); s.rod('gri', (.55, -.75, -.8), (.55, -.85, -1.3), .05); s.rod('gri', (-.1, .95, -.8), (-.1, .95, -1.2), .05); s.box('altin', (.3, .3, .5), (.1, -.95, -1.05))
    s.array(2.3, 5.4, (1.4, 0, .5), 1, segs=3, yoke=.9, rot=55, cs=.14); s.rod('beyaz', (-1.3, 0, 1.2), (-4.3, 0, 1.8), .045); s.box('gri', (.18, .14, .14), (-4.35, 0, 1.81)); s.export('fy4')
@tip
def himawari():                                                      # açılmış boyut 5,2 × 8,0 × 5,3 m: tek kanat (iki bölme), Ka çanağı, nadirde AHI
    s = S(1.3); W, D, H = 2.3, 2.3, 2.9; s.box('siyahmli', (W, D, H), (0, 0, .9)); [s.box('beyaz', (.62, .04, .8), (x, d * 1.16, z)) for d in (1, -1) for x in (-.5, .5) for z in (.3, 1.4)]; [s.box('geo1_osr', (.04, 1.8, 2.3), (d * 1.16, 0, .9)) for d in (1, -1)]; s.tube('metal', .7, .12, (0, 0, 2.38)); s.thruster((0, 0, 2.35), .2)
    s.box('gri', (2.0, 2.0, .15), (0, 0, -.65)); s.box('gumus', (1.3, 1.25, 1.2), (-.25, .25, -1.35)); s.box('altin', (1.2, .5, .8), (-.25, -.6, -1.15)); s.tube('gumus', .36, .65, (-.2, .3, -2.2), seg=20); s.cyl('cam', .33, .03, (-.2, .3, -2.0), seg=20); s.tube('gumus', .2, .4, (.35, -.55, -1.7), seg=16); s.box('beyaz', (.9, .05, .8), (-.25, .95, -1.6), (20, 0, 0))
    [s.cyl('beyaz', .16 - .02 * i, .1, (.8, .6 - .0 * i, -.8 - i * .14), seg=14) for i in range(6)]; s.dish(.3, (.75, -.75, -1.1), (180, 0, 0), m='geo1_ref'); [s.tracker((x, -1.0, -.6), .08, (130, 0, 0)) for x in (-.3, .1)]
    _yan(s, 1.1, (0, 2.35, 1.0), (0, -.45, -.9), 'geo1_grafit', 'geo1_grafit'); s.rod('karbon', (0, 1.15, 1.6), (0, 2.3, 1.1), .06); _koni(s, 'metal', (0, 1.15, -.2), (0, .7, .7), .06, .12, .35)
    s.array(2.5, 4.4, (1.18, 0, 1.4), 1, segs=2, yoke=1.1, rot=55, cs=.15); s.export('himawari')
def _gk2(s, ust):                                                    # tek kanat (iki bölme); geniş kuzey/güney levhası; altın folyo
    W, D, H = 2.0, 2.4, 3.0; s.box('altin', (W, D, H), (0, 0, .6)); [s.box('bakir', (.06, 2.7, 3.2), (d * 1.03, 0, .55)) for d in (1, -1)]; [s.box('geo1_osr', (.8, .04, 1.6), (x, d * 1.21, .8)) for d in (1, -1) for x in (-.45, .45)]; s.thruster((0, 0, 2.1), .2); [s.tracker((x, .8, 2.1), .08, (-30, 0, 0)) for x in (-.4, .4)]
    s.array(2.2, 5.1, (1.06, 0, .9), 1, segs=2, yoke=1.4, rot=55, cs=.14, back='altin'); s.box('gri', (.5, .5, .1), (1.08, 0, .9)); ust(s); [s.rod('gri', (x, 1.0, -.9), (x, 1.15, -1.7), .025) for x in (-.8,)]
@tip
def gk2a():                                                          # Cheollian 2A: AMI görüntüleyici ve boynuz antenler (yükseklik 4,56 m)
    s = S(1.2); _gk2(s, lambda s: (s.box('altin', (1.1, 1.2, 1.5), (.35, .45, -1.65)), s.box('siyahmli', (.9, .7, .8), (.35, .4, -2.1)), s.tube('gumus', .28, .45, (.35, .45, -2.55), seg=18), s.cyl('cam', .25, .03, (.35, .45, -2.45), seg=18), s.cyl('altin', .14, .7, (-.5, -.5, -1.25), (180, 0, 0), r2=.38, seg=20), s.cyl('koyu', .34, .02, (-.5, -.5, -1.61), seg=20), s.rod('beyaz', (-1.0, -1.1, 1.5), (-1.0, -2.1, 1.7), .03), s.box('gri', (.12, .15, .12), (-1.0, -2.12, 1.7)))); s.export('gk2a')
@tip
def gk2b():                                                          # Cheollian 2B: GEMS ve GOCI-II yan yana (yükseklik 3,80 m)
    s = S(1.2); _gk2(s, lambda s: (s.cyl('altin', .45, .7, (-.4, -.5, -1.3), seg=24), s.tube('koyu', .32, .3, (-.4, -.5, -1.8), seg=20), s.cyl('cam', .3, .03, (-.4, -.5, -1.7), seg=20), s.box('gri', (.9, .06, .7), (-.4, -.98, -1.4)), s.box('beyaz', (1.2, 1.1, .1), (.3, .5, -1.75)), [s.rod('metal', (.3 + x * .5, .5 + y * .45, -.9), (.3 + x * .35, .5 + y * .35, -1.72), .04) for x in (-1, 1) for y in (-1, 1)], s.box('gumus', (.7, .65, .6), (.3, .5, -1.4)), s.tube('koyu', .22, .3, (.3, .5, -1.92), seg=18), s.cyl('cam', .2, .03, (.3, .5, -1.85), seg=18), s.cyl('gri', .1, .5, (.8, -.7, -1.15), (180, 0, 0), r2=.2, seg=14))); s.export('gk2b')

# ==== Mitsubishi DS-2000 ====
@tip
def ds2000():                                                        # siyah folyo gövde, ışıtıcı kenarları, iki yan yansıtıcı
    _iletisim('ds2000', 2.3, 2.4, 4.6, 29.5, 4, 2.45, [(1, .4, 1.25, .7), (-1, -.4, 1.25, .7)], foil='siyahmli', yoke=1.6, ov=.1, ust=lambda s: (_gre(s, .6, -.4, .4, 4.6), _kule(s, 4.6, .6, 'siyahmli', .5, .6, -.6)))
@tip
def qzss():                                                          # Michibiki (yarı eşzamanlı): nadirde kubbeli L bandı sarmal dizisi; açıklık 25,3 m
    s = S(1.6); W, D, H = 2.4, 2.5, 4.6; _govde(s, W, D, H, 'siyahmli', 'geo1_osr'); [s.box('beyaz', (.5, .04, .7), (x, d * 1.26, z)) for d in (1, -1) for x in (-.6, .6) for z in (-1.2, .9)]; s.cyl('gri', 1.0, .3, (0, 0, -2.4), seg=32); s.lathe('beyaz', [(1.0, -2.5), (1.0, -2.85), (.9, -3.05), (.6, -3.2), (0, -3.28)], seg=32)
    s.cyl('beyaz', .2, .6, (.95, 1.0, -2.6), seg=16); [_koni(s, 'gri', (x, y, -2.3), (0, 0, -1), .08, .2, .5) for x, y in ((-.95, 1.0), (-.95, -1.0))]; s.box('cam', (.3, .3, .1), (.95, -1.0, -2.36)); s.box('siyahmli', (1.0, .5, .3), (0, 1.0, -2.45)); _kanat(s, 2.4, 25.3, W, 3, .3, 1.7); s.export('qzss')
@tip
def qzs3():                                                          # Michibiki-3 (durağan): yanda sekizgen S bandı açılır anteni; açıklık 19 m
    s = S(1.6); W, D, H = 2.4, 2.4, 4.4; _govde(s, W, D, H, 'siyahmli', 'geo1_osr'); s.cyl('siyahmli', .95, .3, (0, .1, -2.3), seg=32); s.lathe('beyaz', [(.9, -2.4), (.9, -2.75), (.7, -2.95), (0, -3.05)], seg=32); c = Vector((0, -2.9, .2)); f = Vector((0, -1.2, -1.95)); n = ((f - c).normalized() + Vector((0, 0, -1))).normalized(); _yan(s, 1.6, c, n, 'geo1_grafit', 'karbon', seg=8); s.rod('karbon', (0, -1.2, .8), c - n * .1, .06)
    s.box('beyaz', (.9, .2, .5), (0, -1.25, -1.95)); s.patches(1, 1, .1, .1, (-.95, .95, -2.4), .17, 'beyaz', 16, .5); _koni(s, 'gri', (.95, .95, -2.2), (0, 0, -1), .08, .2, .5); s.box('beyaz', (.6, .04, .6), (.6, 1.22, -1.5)); _kanat(s, 2.4, 19.0, W, 2, .3, 1.7); s.export('qzs3')
@tip
def kirameki():                                                      # X bandı savunma haberleşmesi: çok sayıda yönlendirilebilir çanak
    _iletisim('kirameki', 2.5, 2.5, 5.2, 30.0, 4, 2.45, [(1, 0, 1.25, .9), (-1, 0, 1.25, .9)], foil='siyahmli', yoke=1.6, ov=.1, ust=lambda s: ([s.dish(.4, (x, y, -3.0), (180, 0, 0), m='geo1_ref', fd=.4) for x, y in ((-.7, .7), (.7, .7), (.7, -.6))], [s.cyl('gri', .08, .4, (x, y, -2.78), seg=8) for x, y in ((-.7, .7), (.7, .7), (.7, -.6))], s.box('beyaz', (1.0, .9, .2), (-.55, -.6, -2.7)), s.patches(7, 6, .9, .8, (-.55, -.6, -2.83), .04)))
@tip
def jdrs1():                                                         # veri aktarma: lazer terminali (LUCAS) ve Ka yansıtıcısı
    s = S(1.5); W, D, H = 2.2, 2.4, 3.2; _govde(s, W, D, H, 'siyahmli', 'geo1_osr'); _acilir(s, W, D, H, [(1, 0, 1.1, .2)]); s.box('gumus', (.8, .8, .4), (-.45, -.5, -1.8)); s.sphere('gri', .3, (-.45, -.5, -2.15), 18); s.cyl('cam', .15, .05, (-.45, -.8, -2.15), (90, 0, 0), seg=14); s.dish(.45, (.55, .3, -1.9), (170, 0, 0), m='geo1_ref'); s.cyl('gri', .08, .3, (.55, .3, -1.72), seg=8); _omni(s, .9, -.9, H); _kanat(s, 2.3, 17.0, W, 2, .2, 1.4); s.export('jdrs1')

# ==== ISRO ====
def _isro(ad, W, D, H, span, segs, w, ref, ust, y=1.1, u=1.3, rad='geo1_osr', cell='hucre'):
    _iletisim(ad, W, D, H, span, segs, w, ref, foil='geo1_mli', rad=rad, yoke=y, u=u, ust=ust, cell=cell)
@tip
def i3k():                                                           # gövde 2,0 × 1,77 × 3,1 m, 2 m'lik iki yan yansıtıcı, nadirde 1,4 m anten (GSAT-19)
    _isro('i3k', 2.0, 1.77, 3.1, 15.6, 3, 1.9, [(1, 0, 1.0, .2), (-1, 0, 1.0, .2)], lambda s: (_gre(s, .7, .1, .3, 3.1), s.box('geo1_mli', (.4, .4, .6), (-.7, -.5, -1.8))))
@tip
def gsat8():                                                         # tek yan yansıtıcı, L bandı GAGAN sarmalı, üç bölmeli kanat
    _isro('gsat8', 2.0, 1.77, 3.1, 15.6, 3, 1.9, [(1, 0, 1.1, .2)], lambda s: (_gre(s, .5, .5, .3, 3.1), s.box('gri', (.7, .7, .08), (-.55, -.35, -1.6)), [s.cyl('bakir', .09, .55, (-.55 + x * .18, -.35 + y * .18, -1.9), seg=10) for x in (-1, 1) for y in (-1, 1)]))
@tip
def gsat7a():                                                        # I-2K haberleşme: 2 bölmeli kanat, nadirde dört küçük Gregoryen anten, tek yan yansıtıcı
    def ust(s): [_yan(s, .32, (x, y, -1.95), (-x * .5, -y * .5, -.8), fd=.7) for x, y in ((-.55, .55), (.55, .55), (-.55, -.55), (.55, -.55))]; [s.rod('gri', (x, y, -1.4), (x, y, -1.92), .035) for x, y in ((-.55, .55), (.55, .55), (-.55, -.55), (.55, -.55))]; s.box('koyu', (.4, .4, .9), (0, .1, -1.85)); s.box('gri', (.55, .55, .12), (0, .1, -2.32))
    _isro('gsat7a', 1.65, 1.53, 2.8, 9.9, 2, 1.85, [(-1, 0, .9, .75)], ust, .75)
@tip
def gsat6():                                                         # 6 m açılır S bandı ağ anteni, 0,8 m sabit C bandı anteni
    def ust(s):
        c = Vector((0, -4.9, -2.2)); _ag(s, 3.0, c, (0, .55, -.83), 12, m='yansitici'); s.rod('karbon', (0, -.75, 1.0), (0, -4.3, .7), .07); s.rod('karbon', (0, -4.3, .7), (0, -5.0, -1.9), .07); s.box('gri', (.9, .75, .15), (0, -.35, -1.65), (-30, 0, 0)); [s.cyl('metal', .1, .16, (x * .26, -.35 + y * .2, -1.75 - y * .1), (150, 0, 0), r2=.13, seg=10) for x in (-1, 0, 1) for y in (-1, 1)]; s.dish(.4, (0, 1.05, -1.0), (160, 0, 0), m='geo1_ref'); s.rod('gri', (0, .75, -.6), (0, 1.02, -.95), .05)
    _isro('gsat6', 1.65, 1.53, 2.8, 9.9, 2, 1.85, [], ust, .75)
@tip
def insat3d():                                                       # tek kanat; nadirde görüntüleyici ve sondaj aygıtı açıklıkları, çanaklar; ışıtıcı kutuları
    s = S(1.1); W, D, H = 1.6, 1.7, 2.4; s.box('geo1_mli', (W, D, H)); s.thruster((0, 0, 1.2), .17); s.tube('metal', .5, .1, (0, 0, 1.24)); s.box('geo1_osr', (.04, 1.3, 2.0), (-.82, 0, 0)); [(s.box('gumus', (.35, .06, .62), (-1.0, y + q * .3, z)), s.box('gumus', (.35, .62, .06), (-1.0, y, z + q * .3)), s.box('ayna', (.06, .5, .5), (-.88, y, z))) for y, z in ((-.42, -.55), (.42, -.55)) for q in (-1, 1)]
    for x, y in ((-.38, -.42), (.38, -.42)): s.box('gumus', (.62, .55, .35), (x, y, -1.35)); s.box('cam', (.44, .4, .04), (x, y, -1.53), bev=.01); [s.box('gumus', (.62, .03, .3), (x, y + q * .27, -1.65), (q * 10, 0, 0)) for q in (-1, 1)]
    [s.dish(.42, (x, .42, -1.4), (180, 0, 0), m='geo1_ref', fd=.35, seg=24) for x in (-.4, .42)]; s.dish(.45, (0, 1.05, .1), (-90, 0, 0), m='altin', feed=False, seg=24); [_koni(s, 'gri', (x, .85, -1.0), (0, .4, -.9), .04, .1, .25) for x in (-.6, .6)]; [s.tracker((x, -.6, 1.2), .07, (30, 0, 0)) for x in (-.4, .4)]; s.rod('gri', (-.6, -.7, 1.2), (-.6, -.75, 1.75), .02); s.box('gri', (.18, .05, .18), (-.6, -.75, 1.78))
    s.array(2.3, 2.6, (.82, 0, 0), 1, segs=1, yoke=.9, rot=55, cs=.12); s.export('insat3d')
def _irnss(ad, foil, W, D, H, span):
    s = S(1.0); _govde(s, W, D, H, foil, 'geo1_osr', .05); s.cyl('gri', .52, .1, (0, -.05, -H / 2 - .06), seg=32); s.tube('metal', .54, .16, (0, -.05, -H / 2 - .06), seg=32)
    for R, n in ((.0, 1), (.2, 6), (.4, 12)): [s.cyl('bakir', .055, .2, (R * math.cos(6.283 * i / n), -.05 + R * math.sin(6.283 * i / n), -H / 2 - .2), seg=8) for i in range(n)]
    [_koni(s, 'altin', (x, y, -H / 2), (x * .2, y * .2, -1), .07, .17, .4, 16) for x, y in ((-.5, .55), (.55, -.55))]; T = _cer(s, (.55, .55, -H / 2 - .08), (0, 0, -1)); s.cyl('gri', .2, .08, seg=6); [s.cyl('ayna', .035, .03, (.12 * math.cos(a), .12 * math.sin(a), .05), seg=8) for a in np.arange(0, 6.2, 1.047)]; s.M = T; s.lathe(foil, [(.42, 0), (.38, .2), (.2, .36), (0, .4)], (0, D / 2, 0), (-90, 0, 0), 20); _omni(s, -.6, -.6, H, .4)
    _kanat(s, 1.5 if W < 1.6 else 1.85, span, W, 1 if W < 1.6 else 2, 0, 1.2 if W < 1.6 else .85, 55); s.export(ad)
@tip
def irnss(): _irnss('irnss', 'geo1_mli', 1.5, 1.5, 1.6, 8.6)        # I-1K: nadirde L5/S sarmal dizisi, C bandı boynuzları, lazer yansıtıcı; tek bölmeli kanatlar
@tip
def nvs(): _irnss('nvs', 'geo1_mli', 1.65, 1.6, 2.4, 9.6)           # I-2K gövdeli ikinci kuşak NavIC (L1, L5, S)
@tip
def cms01():                                                         # I-1K, genişletilmiş C bandı: tek yan yansıtıcı
    _isro('cms01', 1.5, 1.5, 1.7, 9.6, 2, 1.45, [(1, 0, .9, 0)], lambda s: (_koni(s, 'metal', (-.4, -.4, -.85), (0, 0, -1), .08, .2, .45), _omni(s, .5, -.5, 1.7, .4)), .7, 1.0)
@tip
def hylas1():                                                        # Astrium yükü, I-2K gövde: iki Ka/Ku yansıtıcı
    _isro('hylas1', 1.7, 1.6, 2.6, 9.4, 2, 1.8, [(1, 0, 1.0, .2), (-1, 0, .85, .2)], lambda s: (_kule(s, 2.6, .6, 'altin', .5), s.box('gumus', (.5, .4, .3), (.5, .4, -1.4))), .7)
@tip
def eos05():                                                         # GISAT: yer gözlem teleskopu, iki kanat
    s = S(1.1); W, D, H = 1.65, 1.6, 2.1; _govde(s, W, D, H, 'geo1_mli', 'geo1_osr'); s.cyl('geo1_mli', .55, .5, (0, .1, -1.25), seg=28); s.tube('siyahmli', .48, 1.0, (0, .1, -1.95), seg=28); s.cyl('cam', .44, .03, (0, .1, -1.7), seg=28); s.cyl('ayna', .13, .03, (0, .1, -2.2), seg=12); s.dish(.35, (.45, -.95, -.9), (170, 0, 0), m='geo1_ref'); s.rod('gri', (.45, -.75, -.6), (.45, -.93, -.86), .04); _omni(s, -.65, -.6, H, .4); _kanat(s, 1.8, 9.0, W, 2, .2, .7); s.export('eos05')
@tip
def i4k():                                                           # GSAT-7, CMS-03: çok bantlı askeri yük; S/UHF için büyük yan yansıtıcılar
    _isro('i4k', 2.2, 2.0, 3.4, 18.0, 3, 2.1, [(1, 0, 1.25, .2), (-1, 0, 1.1, .2)], lambda s: (s.box('gri', (.8, .8, .1), (-.55, -.45, -1.76)), [s.cyl('beyaz', .1, 1.3, (-.55 + x * .22, -.45 + y * .22, -2.4), seg=10) for x in (-1, 1) for y in (-1, 1)], s.dish(.45, (.6, .35, -2.0), (180, 0, 0), m='geo1_ref'), s.cyl('gri', .08, .3, (.6, .35, -1.82), seg=8)))
@tip
def gsat11():                                                        # dört büyük yan yansıtıcı, nadirde küçük çanaklar ve boynuzlar; dört bölmeli kanat
    _isro('gsat11', 2.1, 2.0, 4.2, 20.0, 4, 2.2, [(1, 1.32, 1.2, .1), (1, -1.32, 1.2, .1), (-1, 1.32, 1.2, .1), (-1, -1.32, 1.2, .1)], lambda s: (s.box('geo1_mli', (1.4, 1.3, .7), (0, 0, -2.4)), [_yan(s, .45, (x, 0, -3.05), (0, -.4, -.9)) for x in (-.5, .5)], [s.rod('gri', (x, .1, -2.7), (x, .03, -3.0), .05) for x in (-.5, .5)]))
@tip
def gsat20():                                                        # GSAT-N2: karbon panelli I-4K, çok sayıda Ka bandı huzme
    _isro('gsat20', 2.2, 2.1, 3.6, 25.0, 4, 2.3, [(1, .9, 1.1, -.1), (1, -1.3, .9, 1.4), (-1, -.9, 1.1, -.1), (-1, 1.3, .9, 1.4)], lambda s: (s.box('gumus', (1.7, 1.3, .3), (0, 0, -1.95)), s.patches(8, 5, 1.5, 1.1, (0, 0, -2.15), .06, 'metal', 8, .14)), 1.4, 1.5, cell='hucre_koyu')

# ==== CAST / SAST ====
@tip
def dfh4():                                                          # gövde 2,36 × 2,1 × 3,6 m; iki yan yansıtıcı, nadirde bir anten; dört bölmeli kanat
    _iletisim('dfh4', 2.36, 2.1, 3.6, 29.6, 4, 2.3, [(1, 0, 1.15, .4), (-1, 0, 1.15, .4)], yoke=1.6, ust=lambda s: (_gre(s, .6, 0, .35, 3.6), s.box('altin', (.5, .4, .4), (.8, -.7, -2.0))))
@tip
def dfh4e():                                                         # Apstar 6D: çok huzmeli; dört yan yansıtıcı
    _iletisim('dfh4e', 2.36, 2.1, 4.2, 30.0, 4, 2.3, [(1, 1.28, 1.15, .1), (1, -1.28, 1.15, .1), (-1, 1.28, 1.15, .1), (-1, -1.28, 1.15, .1)], cell='hucre_koyu', yoke=1.6, ust=lambda s: (s.box('gumus', (1.6, 1.3, .35), (0, 0, -2.25)), s.patches(8, 6, 1.4, 1.1, (0, 0, -2.48), .06, 'metal', 8, .14)))
def _role(ad, W, D, H, span, segs, w, r, n, cell='hucre'):           # veri aktarma: nadir köşelerinde yönlendirilebilir büyük çanaklar
    s = S(1.5); _govde(s, W, D, H); _kanat(s, w, span, W, segs, .4, 1.4, 55, cell); _omni(s, W * .4, D * .38, H)
    for i, d in enumerate((1, -1)[:n]):
        c = Vector((0, d * (D / 2 + r * .75), -H / 2 - r * .55)); s.box('gri', (.35, .3, .35), (0, d * D * .45, -H / 2 - .1)); s.rod('karbon', (0, d * D * .48, -H / 2 - .1), c + Vector((0, 0, .1)), .07); s.box('gri', (.3, .3, .3), c + Vector((0, 0, .12))); s.dish(r, c, (180 + d * 12, 0, 0), m='geo1_ref', fd=.38)
    s.dish(.38, (W * .3, 0, -H / 2 - .4), (180, 0, 0), m='geo1_ref'); s.cyl('gri', .07, .35, (W * .3, 0, -H / 2 - .18), seg=8); s.box('altin', (.5, .5, .4), (-W * .28, 0, -H / 2 - .2)); s.export(ad)
@tip
def tianlian1(): _role('tianlian1', 2.2, 1.72, 2.2, 18.1, 3, 1.9, 1.45, 1)
@tip
def tianlian2(): _role('tianlian2', 2.36, 2.1, 3.6, 20.0, 3, 2.3, 1.5, 2)
@tip
def dfh3b_com():                                                     # LaoSat-1, Shi Jian 13
    _iletisim('dfh3b_com', 2.2, 1.9, 3.0, 22.0, 3, 2.1, [(1, 0, 1.1, .3), (-1, 0, 1.1, .3)], yoke=1.5, ust=lambda s: _kule(s, 3.0, .7, w=.55, x=.4))
@tip
def dfh3e():                                                         # Apstar 6E: elektrikli itkili küçük gövde, çok huzmeli Ka yükü
    _iletisim('dfh3e', 2.1, 1.9, 2.6, 28.0, 4, 2.2, [(1, .65, 1.1, 0), (-1, -.65, 1.1, 0)], cell='hucre_koyu', yoke=1.5, ust=lambda s: (s.box('gumus', (1.5, 1.1, .3), (0, 0, -1.45)), s.patches(7, 5, 1.3, .95, (0, 0, -1.67), .06, 'metal', 8, .14), [s.cyl('koyu', .11, .16, (x, 0, 1.38), (0, x * 25, 0), seg=14) for x in (-.8, .8)]))
def _bd(ad, D, H, geo):                                              # BeiDou: nadirde L bandı dizi; durağan olanda yanda büyük C/L çanağı
    s = S(1.3); W = 2.2; _govde(s, W, D, H); s.cyl('beyaz', .8, .16, (0, 0, -H / 2 - .08), seg=32); s.cyl('anten', .74, .06, (0, 0, -H / 2 - .18), seg=32)
    for R, n in ((.0, 1), (.27, 6), (.56, 12)): [s.cyl('yama', .08, .1, (R * math.cos(6.283 * i / n), R * math.sin(6.283 * i / n), -H / 2 - .25), seg=10) for i in range(n)]
    [_koni(s, 'gri', (x, y, -H / 2), (0, 0, -1), .06, .14, .4) for x, y in ((-.95, .7), (.95, -.7))]; s.box('koyu', (.3, .2, .1), (.95, .7, -H / 2 - .05)); [s.cyl('ayna', .04, .03, (.87 + .08 * i, .7, -H / 2 - .11), seg=8) for i in range(3)]
    if geo: _acilir(s, W, D, H, [(-1, 0, 1.0, .1)]); s.dish(.35, (0, D / 2 + .3, -H / 2 + .1), (175, 0, 0), m='geo1_ref'); s.rod('gri', (0, D / 2, -H / 2 + .5), (0, D / 2 + .3, -H / 2 + .15), .04)
    else: s.dish(.28, (.5, D / 2 + .28, -H / 2 + .1), (175, 0, 0), m='geo1_ref'); s.rod('gri', (.5, D / 2, -H / 2 + .5), (.5, D / 2 + .28, -H / 2 + .15), .04)
    _kanat(s, 1.9, 17.8, W, 3, .1, 1.3); s.export(ad)
@tip
def beidou_igso(): _bd('beidou_igso', 1.72, 2.2, False)
@tip
def beidou_geo(): _bd('beidou_geo', 1.8, 2.6, True)
@tip
def luditance4():                                                    # yer eşzamanlı radar uydusu: çok büyük açılır ağ anten (ölçü tahmini)
    s = S(1.8); W, D, H = 2.3, 2.1, 3.6; _govde(s, W, D, H); _ag(s, 7.5, (0, -10.2, -3.6), (0, .55, -.84), 24); s.rod('karbon', (0, -1.0, 1.2), (0, -8.8, 1.6), .1); s.rod('karbon', (0, -8.8, 1.6), (0, -10.4, -2.9), .1); s.box('gri', (1.9, 1.3, .3), (0, -.4, -2.1), (-25, 0, 0)); s.patches(8, 5, 1.7, 1.1, (0, -.5, -2.35), .08, 'yama', 8, .1); _omni(s, .9, .8, H); _kanat(s, 2.3, 28.0, W, 4, .4, 1.6); s.export('luditance4')
@tip
def tiantong():                                                      # Tiantong-1: S bandı açılır ağ yansıtıcı ve besleme dizisi
    s = S(1.8); W, D, H = 2.36, 2.1, 3.8; _govde(s, W, D, H); _ag(s, 5.0, (0, -7.2, -3.4), (0, .55, -.84), 20); s.rod('karbon', (0, -1.0, 1.4), (0, -6.2, 1.1), .09); s.rod('karbon', (0, -6.2, 1.1), (0, -7.4, -2.9), .09); s.box('gri', (1.9, 1.3, .3), (0, -.4, -2.2), (-25, 0, 0)); [s.cyl('metal', .1, .2, (x * .3, -.45 + y * .27, -2.4 - y * .12), (155, 0, 0), r2=.14, seg=10) for x in range(-2, 3) for y in (-1.5, -.5, .5, 1.5)]; _acilir(s, W, D, H, [(1, 0, .9, .3)]); _omni(s, -.9, .8, H); _kanat(s, 2.3, 29.6, W, 4, .4, 1.6); s.export('tiantong')
@tip
def tjs1():                                                          # GCAT: kutu, iki panel, büyük çanak (ölçü tahmini)
    s = S(1.7); W, D, H = 2.36, 2.1, 3.6; _govde(s, W, D, H); _ag(s, 4.0, (0, -6.0, -2.8), (0, .55, -.84), 18); s.rod('karbon', (0, -1.0, 1.2), (0, -5.0, 1.0), .08); s.rod('karbon', (0, -5.0, 1.0), (0, -6.1, -2.3), .08); s.box('gri', (1.2, 1.0, .3), (0, -.3, -2.05), (-25, 0, 0)); s.patches(5, 4, 1.0, .8, (0, -.4, -2.3), .08, 'yama', 8, .1); _omni(s, .9, .8, H); _kanat(s, 2.3, 31.5, W, 4, .4, 1.7); s.export('tjs1')
@tip
def tjs11():                                                         # GCAT: büyük gövde, iki panel, büyük çanak (tahmin)
    s = S(2.2); W, D, H = 3.2, 3.2, 5.8; _govde(s, W, D, H); _ag(s, 6.5, (0, -9.6, -4.8), (0, .55, -.84), 24); s.rod('karbon', (0, -1.6, 2.0), (0, -8.4, 1.7), .12); s.rod('karbon', (0, -8.4, 1.7), (0, -9.8, -4.1), .12); s.box('gri', (2.2, 1.6, .4), (0, -.6, -3.3), (-25, 0, 0)); s.patches(8, 6, 2.0, 1.4, (0, -.7, -3.6), .1, 'yama', 8, .1); _omni(s, 1.3, 1.2, H); _kanat(s, 3.0, 30.0, W, 4, .4, 1.8, 55, 'hucre_koyu'); s.export('tjs11')
@tip
def sast5000():                                                      # SAST-5000 (FY-4 türevi) devlet uyduları: yükü açıklanmadı, sade gövde
    s = S(1.6); W, D, H = 2.4, 2.4, 3.8; _govde(s, W, D, H); s.box('altin', (1.6, 1.6, .6), (0, 0, -2.2)); s.box('koyu', (.9, .9, .1), (0, -.2, -2.52)); [_koni(s, 'gri', (x, .9, -1.9), (0, 0, -1), .07, .16, .45) for x in (-.9, .9)]; s.dish(.42, (0, -1.5, -1.7), (180, 0, 0), m='geo1_ref'); s.rod('gri', (0, -1.2, -1.3), (0, -1.5, -1.65), .05); _omni(s, .95, -.95, H); _kanat(s, 2.4, 29.6, W, 4, .2, 1.6); s.export('sast5000')
@tip
def tjs3():                                                          # Tongxin Jishu Shiyan 3, HG: orta boy, üç bölmeli kanat (tahmin)
    s = S(1.5); W, D, H = 2.2, 2.1, 3.2; _govde(s, W, D, H); _acilir(s, W, D, H, [(1, 0, .9, .2)]); s.box('gri', (.9, .9, .2), (0, -.2, -1.7)); s.patches(5, 5, .8, .8, (0, -.2, -1.83), .05); _omni(s, .9, -.85, H); _kanat(s, 2.2, 19.8, W, 3, .2, 1.4); s.export('tjs3')
@tip
def gaofen4():                                                       # yer eşzamanlı optik gözlem: nadirde büyük kovan ve güneşlik
    s = S(1.5); W, D, H = 2.4, 2.3, 3.0; _govde(s, W, D, H); s.box('altin', (1.7, 1.7, .5), (0, 0, -1.7)); s.cyl('gumus', .62, .6, (0, .1, -2.2), seg=30); _kamera(s, .55, 1.3, (0, .1, -2.45), 'siyahmli', False); s.lathe('siyahmli', [(.55, -3.7), (.72, -4.0), (.7, -4.0), (.53, -3.7)], (0, .1, 0), seg=30); s.dish(.4, (.8, -1.3, -1.4), (175, 0, 0), m='geo1_ref'); s.rod('gri', (.8, -1.1, -1.0), (.8, -1.3, -1.35), .05); _omni(s, -.9, -.9, H); _kanat(s, 2.3, 29.0, W, 4, .3, 1.6); s.export('gaofen4')
@tip
def yaogan41():                                                      # çok büyük optik gözlem uydusu (yalnız GCAT ölçüsü; tahmin)
    s = S(2.2); W, D, H = 3.4, 3.4, 4.2; _govde(s, W, D, H); s.cyl('gumus', 1.55, .5, (0, 0, -2.3), seg=36); _kamera(s, 1.45, 2.3, (0, 0, -2.5), 'siyahmli', False); s.dish(.5, (1.2, -2.0, -1.8), (175, 0, 0), m='geo1_ref'); s.rod('gri', (1.2, -1.7, -1.3), (1.2, -2.0, -1.75), .06); _kanat(s, 3.0, 40.0, W, 6, .5, 2.0, 55, 'hucre_koyu'); s.export('yaogan41')
@tip
def dfh5():                                                          # Shi Jian 20: büyük gövde, iki boyutlu açılan geniş kanat, açılır ışıtıcılar
    def ust(s):
        _kule(s, 5.0, 1.2, w=1.0)
        for d in (1, -1):
            T = s.M; s.M = T @ Matrix.Translation((d * 8.15, 0, .2)) @ Matrix.Rotation(math.radians(55), 4, 'X')
            for y in (-1, 1): s.box('arka', (3.0, 2.7, .03), (0, y * 2.85, 0), bev=0); s.box('hucre_koyu', (2.9, 2.6, .012), (0, y * 2.85, .02), bev=0, uv=3); [s.box('metal', (.12, .14, .07), (q, y * 1.45, 0), bev=0) for q in (-1, 1)]     # yan paneller: haç biçimi
            s.M = T; s.box('geo1_osr', (.05, 1.9, 3.0), (d * 2.0, 2.3, .6), (0, 0, d * -28)); [s.rod('gri', (d * 1.5, 1.3, z), (d * 1.6, 1.55, z), .035) for z in (-.3, 1.5)]
    _iletisim('dfh5', 2.8, 2.7, 5.0, 38.0, 5, 2.8, [(1, 1.45, 1.3, .3), (1, -1.45, 1.3, .3), (-1, 1.45, 1.3, .3), (-1, -1.45, 1.3, .3)], cell='hucre_koyu', yoke=2.0, zk=.2, ust=ust)
def _kol(s, p, L, m='beyaz'):                                        # robot kol: omuz, dirsek, bilek
    P = [Vector(p)] + [Vector(p) + Vector(q) * L for q in ((0, -.25, -.15), (0, -.75, .15), (0, -1.1, -.35))]
    for a, b in zip(P, P[1:]): s.rod(m, a, b, .06 * L ** .5, 10)
    [s.sphere('gri', .1 * L ** .5, q, 12) for q in P[:3]]; [s.rod('gri', P[3], P[3] + Vector((x, -.12, -.1)) * L, .03) for x in (-.08, .08)]
@tip
def sj21():                                                          # yörüngede hizmet: robot kol ve kenetlenme sondası (tahmin)
    s = S(1.6); W, D, H = 2.4, 2.2, 3.6; _govde(s, W, D, H); s.tube('metal', .55, .3, (0, 0, -1.95), seg=24); s.cyl('gri', .1, .8, (0, 0, -2.1), r2=.05, seg=12); [s.rod('gri', (.5 * math.cos(a), .5 * math.sin(a), -1.8), (.62 * math.cos(a), .62 * math.sin(a), -2.35), .035) for a in (.5, 2.6, 4.7)]; [s.tube('koyu', .13, .3, (x, .8, -1.9), seg=14) for x in (-.7, .7)]; _kol(s, (.7, -1.1, -1.4), 1.6); s.dish(.4, (-.7, -1.4, -.8), (170, 0, 0), m='geo1_ref'); s.rod('gri', (-.7, -1.1, -.4), (-.7, -1.4, -.76), .05); _kanat(s, 2.3, 29.6, W, 4, .4, 1.6); s.export('sj21')
@tip
def sj17():                                                          # küçük yakınlaşma uydusu, robot kollu (tahmin)
    s = S(1.3); W, D, H = 1.9, 1.8, 2.8; _govde(s, W, D, H); _kol(s, (.5, -.9, -1.0), 1.2); s.tube('koyu', .2, .4, (0, .3, -1.6), seg=16); s.cyl('cam', .18, .03, (0, .3, -1.55), seg=16); [s.tracker((x, .7, -1.4), .08, (200, 0, 0)) for x in (-.5, .5)]; s.dish(.35, (-.5, -1.15, -.6), (170, 0, 0), m='geo1_ref'); s.rod('gri', (-.5, -.9, -.3), (-.5, -1.12, -.56), .04); _kanat(s, 1.9, 10.0, W, 2, .2, .9); s.export('sj17')
@tip
def sj29a():
    s = S(1.6); W, D, H = 2.4, 2.4, 3.8; _govde(s, W, D, H); s.box('koyu', (1.5, .3, .1), (0, -.6, -1.95)); s.tube('gumus', .3, .7, (.5, .5, -2.2), seg=20); s.cyl('cam', .27, .03, (.5, .5, -2.1), seg=20); s.tube('metal', .5, .2, (-.4, -.2, -2.0), seg=20); s.dish(.4, (0, -1.5, -1.0), (170, 0, 0), m='geo1_ref'); s.rod('gri', (0, -1.2, -.6), (0, -1.48, -.96), .05); _kanat(s, 2.3, 25.0, W, 3, .2, 1.5); s.export('sj29a')
@tip
def sj29b():                                                         # Shi Jian 29A'nın küçük eşi, yaklaşık 1 t
    s = S(.9); W, D, H = 1.0, 1.0, 1.4; _govde(s, W, D, H, 'siyahmli'); s.tube('gumus', .18, .4, (0, .2, -.88), seg=16); s.cyl('cam', .16, .03, (0, .2, -.8), seg=16); s.cyl('metal', .14, .15, (.25, -.25, -.77), seg=14); s.tracker((-.3, -.3, -.7), .06, (200, 0, 0)); _kanat(s, 1.1, 5.0, W, 2, .1, .45); s.export('sj29b')
@tip
def shiyan9():                                                       # GCAT: 5 × 3 m gövde, 9 m açıklık (tahmin)
    s = S(1.6); W, D, H = 2.4, 2.6, 4.4; _govde(s, W, D, H); s.box('gumus', (1.4, 1.6, .4), (0, 0, -2.4)); _kamera(s, .4, .8, (0, .2, -2.55), 'siyahmli', False); s.dish(.4, (.7, -1.6, -1.8), (175, 0, 0), m='geo1_ref'); s.rod('gri', (.7, -1.3, -1.4), (.7, -1.58, -1.76), .05); _kanat(s, 2.6, 9.0, W, 2, .3, .7); s.export('shiyan9')
@tip
def shiyan29():                                                      # SECM3000: 1,2 t'luk küçük gövde
    s = S(1.1); W, D, H = 1.5, 1.6, 2.3; _govde(s, W, D, H, 'siyahmli'); _kamera(s, .32, .6, (-.25, .2, -1.15), 'gumus', False); s.dish(.32, (.45, -.95, -1.0), (175, 0, 0), m='geo1_ref'); s.rod('gri', (.45, -.8, -.7), (.45, -.94, -.96), .04); _omni(s, .6, .65, H, .4); _kanat(s, 1.6, 10.0, W, 3, .2, .8); s.export('shiyan29')

# ==== Hruniçev ====
@tip
def kazsat2():                                                       # Yahta gövdesi: küçük kutu, iki kısa kanat, nadirde Ku bandı çanağı
    s = S(1.2); W, D, H = 1.6, 1.7, 2.2; _govde(s, W, D, H, 'siyahmli', 'beyaz', .1); _yan(s, .85, (0, .25, -1.85), (0, -.35, -.94)); s.rod('gri', (-.4, .3, -1.1), (-.3, .3, -1.8), .05); s.rod('gri', (.4, .3, -1.1), (.3, .3, -1.8), .05); s.rod('gri', (0, -.8, -1.1), (0, -.95, -2.6), .05); _koni(s, 'metal', (0, -.95, -2.65), (0, .75, .65), .07, .15, .35); _yan(s, .5, (0, 1.25, -.6), (0, -.4, -.9)); s.rod('gri', (0, .85, -.4), (0, 1.22, -.56), .04); _kanat(s, 1.7, 7.4, W, 2, .1, .6); s.export('kazsat2')
