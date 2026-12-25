# Büyük bilim, yer gözlem, radar ve haberleşme uyduları (GCAT gövde adına göre tek tek). Eşleme: site/lib/uydu/buyuk.js
MATS['buyuk_koyualtin'] = ((0.42, 0.25, 0.08), 0.4, 0.4, 'foil')       # koyu, yanık kehribar folyo
MATS['buyuk_akmli'] = ((0.80, 0.80, 0.79), 0.05, 0.5, 'foil')          # beyaz / gümüşi kumaş görünümlü yalıtım
MATS['buyuk_tungsten'] = ((0.20, 0.19, 0.18), 0.45, 0.38, None)
MATS['buyuk_ag'] = ((0.30, 0.19, 0.07), 0.2, 0.6, None)
MATS['buyuk_ribag'] = ((0.62, 0.60, 0.42), 0.15, 0.6, None)
MATS['buyuk_krem'] = ((0.72, 0.66, 0.50), 0.05, 0.55, None)

class _at:                                                             # iç içe yerel çerçeve: with _at(s, konum, açı): …
    def __init__(k, s, loc=(0, 0, 0), rot=(0, 0, 0)): k.s = s; k.m = Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    def __enter__(k): k.T = k.s.M; k.s.M = k.T @ k.m; return k.s
    def __exit__(k, *a): k.s.M = k.T

def _ngon(n, r, a0=0, sx=1, sy=1): return [(r * sx * math.cos(math.radians(a0) + 2 * math.pi * i / n), r * sy * math.sin(math.radians(a0) + 2 * math.pi * i / n)) for i in range(n)]
def _frust(s, m, A, B, z0, z1, loc=(0, 0, 0), rot=(0, 0, 0)):           # iki çokgen arasında düz yüzlü geçiş (A altta z0, B üstte z1)
    t = bmesh.new(); a = [t.verts.new((x, y, z0)) for x, y in A]; b = [t.verts.new((x, y, z1)) for x, y in B]; n = len(A); t.faces.new(a[::-1]); t.faces.new(b); [t.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])) for i in range(n)]; s.put(m, t, loc, rot)
def _rect(w, d, x=0, y=0): return [(x - w / 2, y - d / 2), (x + w / 2, y - d / 2), (x + w / 2, y + d / 2), (x - w / 2, y + d / 2)]
def _scope(s, r, h, loc, rot=(0, 0, 0), m='koyu', seg=28, sec=True):     # teleskop kovanı: ağız yerel -Z, loc = kovanın dibi
    with _at(s, loc, rot):
        s.tube(m, r, h, (0, 0, -h / 2), seg=seg, th=.07); s.cyl('cam', r * .93, .02 * s.u, (0, 0, -h * .12), seg=seg)
        if sec: s.cyl('ayna', r * .28, .03 * s.u, (0, 0, -h * .5), seg=12); [s.box('koyu', (r * 1.8, r * .05, .02 * s.u), (0, 0, -h * .5), (0, 0, a), bev=0) for a in (0, 90)]
def _sar(s, L, W, loc, n=10, k=2, m='anten', fr='karbon', t=.1, gap=.03):  # uçuş (Y) boyunca düz radar anteni, yüzü nadirde; n × k karo
    x, y, z = loc; s.box(fr, (W, L, t), (x, y, z), bev=0)
    for i in range(n):
        for j in range(k): s.box(m, (W / k - gap, L / n - gap, t * .2), (x + ((j + .5) / k - .5) * W, y + ((i + .5) / n - .5) * L, z - t * .58), bev=0)
def _rad(s, n, r, z, w, l, segs=2, a0=0, tilt=0, brace=0, yoke=.05, **k):  # gövde çevresinde n ışınsal panel; tilt>0 uç nadire iner
    for i in range(n):
        with _at(s, rot=(0, 0, a0 + 360 * i / n)):
            with _at(s, (r, 0, z), (0, tilt, 0)): s.array(w, l, (0, 0, 0), segs=segs, yoke=yoke, **k)
            if brace: ti = math.radians(tilt); e = (r + l * .55 * math.cos(ti), z - l * .55 * math.sin(ti) - .02); [s.rod('metal', (e[0], y * w * .12, e[1]), (r * .97, y * w * .32, z - brace), .012 * s.u, 5) for y in (-1, 1)]
def _trk(s, loc, r, rot): s.tracker(loc, r, rot)
def _face(s, m, a, r, z, w, h, t=.03, off=0):                             # prizmanın a açısındaki yüzüne dikey levha
    a = math.radians(a); s.box(m, (t, w, h), (r * math.cos(a) - off * math.sin(a), r * math.sin(a) + off * math.cos(a), z), (0, 0, math.degrees(a)), bev=0)
def _horn(s, loc, r, h, rot=(180, 0, 0), m='anten'):
    with _at(s, loc, rot): s.cyl(m, r * .45, h, (0, 0, h / 2), r2=r, seg=14)
def _ccr(s, m, R, N, rr, glass='cam', seg=10):                            # yansıtıcı yuvalı küre
    s.sphere(m, R, seg=40)
    for i in range(N):
        z = 1 - 2 * (i + .5) / N; a = i * 2.39996; r = math.sqrt(1 - z * z); v = Vector((r * math.cos(a), r * math.sin(a), z)); e = v.to_track_quat('Z', 'Y').to_euler(); b = bmesh.new(); bmesh.ops.create_circle(b, cap_ends=True, segments=seg, radius=rr); s.put(glass, b, v * math.sqrt(R * R - rr * rr * .4) * 1.004, [math.degrees(q) for q in e])
def _tri(s, w, x0, x1, z, d, r=.03, m='beyaz'):                            # üçgen kanat boyunduruğu (X ekseninde d yönünde)
    s.rod(m, (d * x0, 0, z), (d * x1, w * .42, z), r); s.rod(m, (d * x0, 0, z), (d * x1, -w * .42, z), r); s.rod(m, (d * x1, w * .46, z), (d * x1, -w * .46, z), r)

# ==== radar uyduları ====
@tip
def saocom():                                                             # sekizgen uzun gövde (X), 10 × 3,5 m L bandı anteni, uçta üç panelli dizi
    s = S(1.3)
    with _at(s, (0, 0, .15), (0, 90, 0)): s.cyl('gumus', .75, 3.5, (0, 0, -.35), seg=8); s.cyl('buyuk_akmli', .8, 1.2, (0, 0, 1.75), seg=8); s.cyl('gri', .55, .12, (0, 0, 2.4)); s.cyl('metal', .5, .15, (0, 0, -2.15))
    _sar(s, 4.45, 3.5, (0, -2.85, -.8), 5, 4, 'anten'); _sar(s, 4.45, 3.5, (0, 2.85, -.8), 5, 4, 'anten'); _sar(s, 1.15, 3.5, (0, 0, -.8), 1, 4, 'anten')
    for d in (1, -1):
        for x in (-1.5, 1.4): s.rod('metal', (x, d * .6, .1), (x, d * 2.4, -.72), .035); s.rod('metal', (x, d * .6, -.2), (x * .7, d * 1.1, -.72), .035)
        for y in (.75, 1.9, 2.9, 3.9, 4.9): s.box('koyu', (3.45, .07, .12), (0, d * y, -.7), bev=0)
    [s.box('koyu', (.3, .04, .5), (x, -.74, .2), bev=0) for x in (-1.3, -.7, -.1, .5)]; [s.tracker((x, y, .85), .07, (y * 40, 0, 0)) for x in (1.5, 2.1) for y in (-.3, .3)]; s.rod('gri', (1.8, 0, .9), (1.8, 0, 1.4), .03); s.cyl('anten', .1, .08, (1.8, 0, 1.42))
    s.rod('metal', (-2.1, 0, .3), (-2.75, 0, .6), .06)
    with _at(s, (-2.75, 0, .6), (0, -22, 0)):
        for y in (-1.45, 0, 1.45): s.box('karbon', (.05, 1.38, 2.4), (0, y, 1.1), bev=0); s.box('hucre', (.012, 1.32, 2.33), (-.035, y, 1.1), bev=0, uv=3)
        s.box('metal', (.07, 4.2, .07), (0, 0, .05), bev=0)
    s.export('saocom')
@tip
def rcm():                                                                # MAC-200 / RCM: dik kutu gövde, 6,9 m C bandı anteni, eğik iki parçalı dizi
    s = S(1.1); s.box('siyahmli', (1.05, 1.2, 1.7), (0, 0, -.3)); s.box('siyahmli', (1.0, 1.1, 1.5), (0, 0, 1.35)); [s.box('altin', (1.1, 1.24, .1), (0, 0, z)) for z in (-1.1, .55, 2.08)]; s.tube('altin', .55, .28, (0, 0, 2.25), seg=32, th=.1); [s.rod('altin', (.5 * math.cos(a), .5 * math.sin(a), 2.05), (.55 * math.cos(a), .55 * math.sin(a), 2.35), .03) for a in np.arange(0, 6.2, .785)]
    [s.box('ayna', (.03, .45, .4), (.54, y, z), bev=0) for y, z in ((.25, 1.6), (-.25, .1), (.25, -.4))]; [s.box('ayna', (.4, .03, .4), (0, d * .61, z), bev=0) for d in (1, -1) for z in (-.2, 1.3)]
    _sar(s, 6.88, 1.37, (0, 0, -1.3), 16, 2, 'gri', 'buyuk_akmli', .12)
    for d in (1, -1):
        for x in (-.4, .4): s.rod('koyu', (x, d * .6, .1), (x * 1.3, d * 2.6, -1.22), .035)
        s.rod('koyu', (0, d * .6, -.7), (0, d * 1.8, -1.22), .03); [s.box('koyu', (.12, .12, .1), (x, d * y, -1.2)) for x in (-.6, .6) for y in (1.4, 2.4, 3.35)]
        s.rod('gri', (0, d * 3.44, -1.25), (0, d * 3.9, -1.0), .012)
    for y in (-.46, .46):                                                 # güneş dizisi -X yanında, dışa eğik
        with _at(s, (-.75, y, .55), (0, 14, 0)): s.box('karbon', (.04, .88, 2.1), bev=0); s.box('hucre', (.012, .83, 2.05), (-.028, 0, 0), bev=0, uv=5)
    [s.rod('gri', (-.5, y, .9), (-.7, y, .7), .03) for y in (-.4, .4)]; s.box('hucre', (.02, .5, .55), (.62, .2, 1.05), bev=0, uv=6); s.rod('gri', (.5, .2, 1.05), (.62, .2, 1.05), .03)
    s.dish(.2, (.45, .5, -1.5), (180, 0, 0)); [s.cyl('anten', .05, .2, (x, .4, 2.2), seg=10) for x in (-.4, .4)]; s.tracker((.5, -.4, 1.9), .07, (0, 60, 0)); s.export('rcm')
@tip
def terrasar_x():                                                         # TerraSAR-X / TanDEM-X / PAZ: 5 × 2,4 m altıgen gövde uçuş boyunca, gövdeye sabit dizi ve 4,8 × 0,8 m radar
    s = S(1.2)
    with _at(s, rot=(90, 0, 0)): s.prism('buyuk_koyualtin', _ngon(6, 1.12, 0), 4.7); s.prism('altin', _ngon(6, 1.0, 0), 4.86); s.cyl('gri', .5, .12, (0, 0, -2.46), seg=28); s.thruster((0, 0, -2.45), .12, (180, 0, 0))
    with _at(s, rot=(0, -30, 0)):                                         # -X üst yüz: güneş dizisi
        s.box('karbon', (1.55, 5.0, .04), (0, 0, 1.12), bev=0); [s.box('hucre', (1.48, 2.42, .012), (0, y, 1.147), bev=0, uv=5) for y in (-1.25, 1.25)]; [s.rod('gri', (x, y, .95), (x, y, 1.12), .03) for x in (-.4, .4) for y in (-2, 0, 2)]
    with _at(s, rot=(0, -32, 0)): _sar(s, 4.8, .8, (0, 0, -1.02), 12, 2, 'anten', 'karbon', .12); [s.box('koyu', (.03, .5, .4), (.62, y, -.72), (0, 60, 0), bev=0) for y in (-1.6, 0, 1.6)]
    [s.box('ayna', (.03, .7, .55), (-.97, y, -.46), (0, 30, 0), bev=0) for y in (-1.5, -.5, .5, 1.5)]; [s.box('koyu', (.5, .5, .03), (.42, y, .96), bev=0) for y in (-1.4, .8)]
    s.rod('gri', (-.5, -2.3, -.7), (-.9, -2.6, -2.9), .04); s.cyl('gri', .1, .3, (-.92, -2.62, -3.0)); s.cyl('anten', .16, .1, (-.92, -2.62, -3.18), r2=.1)
    [s.cyl('beyaz', .06, .06, (x, -2.1, .98), seg=12) for x in (.2, .5)]; [s.tracker((.95, y, .4), .07, (0, 70, 0)) for y in (-.3, .1)]; s.export('terrasar_x')
@tip
def sar_lupe():                                                           # sabit çanaklı X bandı radar; gövde çanağın arkasında, sabit panel
    s = S(1.1); s.box('altin', (1.5, 1.7, 1.5), (0, 0, .75)); s.box('siyahmli', (1.2, 1.4, .5), (0, 0, 1.7)); s.box('ayna', (.03, 1.3, 1.0), (.77, 0, .8), bev=0); s.box('ayna', (1.1, .03, 1.0), (0, .87, .8), bev=0)
    with _at(s, (0, 0, -.35)): s.dish(1.6, (0, 0, 0), (180, 0, 0), m='beyaz', fd=.42, feed=False, back='altin', seg=40)
    f = 2 * 1.6 * .42; [s.rod('karbon', (1.3 * math.cos(a), 1.3 * math.sin(a), -.65), (.08 * math.cos(a), .08 * math.sin(a), -.35 - f), .03) for a in (.5, 2.6, 4.71)]; s.box('gri', (.28, .5, .22), (0, 0, -.35 - f))
    [s.rod('karbon', (.7 * math.cos(a), .7 * math.sin(a), .1), (1.25 * math.cos(a), 1.25 * math.sin(a), -.7), .03) for a in np.arange(.4, 6.2, 1.047)]
    with _at(s, (0, -.95, 1.0), (0, 0, 0)): s.box('karbon', (4.0, .05, 1.5), bev=0); [s.box('hucre', (1.94, .012, 1.42), (x, -.035, 0), bev=0, uv=4) for x in (-.99, .99)]
    s.rod('gri', (.5, .5, 1.9), (.5, .5, 2.4), .03); s.cyl('anten', .12, .08, (.5, .5, 2.42)); s.tracker((-.4, .3, 1.95), .08, (20, 0, 0)); s.thruster((0, 0, 1.95), .1); s.export('sar_lupe')
def _prima(name, H, sarL, sarW, n, wl, ww, segs, yoke, foil, sarm, sarfr, tri=False, extra=None):   # PRIMA gövdesi: dik kare prizma, nadirde radar anteni
    s = S(1.2); s.box(foil, (1.34, 1.34, H)); s.box('gri', (1.38, 1.38, .06), (0, 0, H * .08), bev=0); s.tube('gri', .5, .14, (0, 0, H / 2 + .05), seg=28, th=.1); s.thruster((0, 0, H / 2 - .05), .12); zz = -H / 2 - .12
    [s.box('ayna', (.85, .03, H * .22), (0, d * .685, z), bev=0) for d in (1, -1) for z in (-H * .2, H * .27)]; [s.box('koyu', (.03, .35, .35), (d * .685, .3, -H * .3), bev=0) for d in (1, -1)]
    _sar(s, sarL, sarW, (0, 0, zz), n, 2, sarm, sarfr, .14); [s.tracker((x, -.68, H * .4), .07, (60, x * 40, 0)) for x in (-.4, .4)]
    x1 = .67 + yoke; [_tri(s, ww, .67, x1, H * .12, d, .03, 'beyaz' if tri else 'gri') for d in (1, -1)]
    if tri: [s.rod('beyaz', (d * .72, 0, H * .12), (d * x1, 0, H * .12), .03) for d in (1, -1)]
    s.wings(ww, wl, x1, H * .12, segs=segs, cs=.16, rot=0, back='karbon')
    if extra: extra(s, H, zz)
    s.export(name)
def _struts(L, m='koyu', x=.45, z=.2):
    def f(s, H, zz):
        for d in (1, -1):
            for a in (-x, x): s.rod(m, (a, d * .66, zz + z * H), (a, d * L * .28, zz + .08), .03); s.rod(m, (a, d * .66, zz + z * H * .5), (a, d * L * .16, zz + .08), .025)
            s.rod(m, (0, d * .66, zz + z * H * 1.6), (0, d * L * .4, zz + .08), .03)
    return f
@tip
def cosmo_skymed():
    def e(s, H, zz):
        _struts(5.7, 'gri', .5, .12)(s, H, zz); s.cyl('beyaz', .3, .05, (0, -.7, .1), (90, 0, 0), seg=24)
        for x, y in ((.95, .5), (-.95, -.5)): s.rod('gri', (x * .7, y, -1.3), (x, y, zz - .4), .03); s.dish(.17, (x, y, zz - .42), (180, 0, 0))
    _prima('cosmo_skymed', 2.9, 5.7, 1.4, 10, 3.9, 1.5, 4, 1.4, 'altin', 'anten', 'gri', extra=e)
@tip
def cosmo_sg():                                                           # ikinci kuşak: daha geniş gövde, gövde altında iki veri anteni
    def e(s, H, zz):
        _struts(5.8, 'karbon', .55, .16)(s, H, zz); s.box('siyahmli', (1.5, 1.5, .5), (0, 0, -H * .35))
        for y in (.5, -.5): s.rod('gri', (.68, y, -1.2), (1.0, y, zz - .35), .035); s.dish(.2, (1.0, y, zz - .4), (180, 0, 0))
    _prima('cosmo_sg', 3.2, 5.8, 1.5, 10, 4.1, 1.6, 4, 1.2, 'buyuk_koyualtin', 'buyuk_krem', 'karbon', True, e)
@tip
def radarsat2():                                                          # 15 × 1,37 m anten, kafes destekler, üçer panelli kanatlar
    def e(s, H, zz):
        for d in (1, -1):
            top = (0, d * 3.3, zz + 1.35)
            for x in (-.55, .55): s.rod('koyu', (x, d * .67, -.4), top, .03); s.rod('koyu', (x, d * .67, zz + .3), top, .03); s.rod('koyu', top, (x, d * 2.2, zz + .07), .03); s.rod('koyu', top, (x, d * 6.4, zz + .07), .03); s.rod('koyu', top, (x, d * 4.3, zz + .07), .03)
            [s.cyl('beyaz', .05, .25, (x, d * y, zz + .15), seg=8) for x in (-.6, .6) for y in (1.6, 3.4, 5.2, 7.2)]
        s.dish(.3, (.75, .4, zz - .3), (180, 0, 0)); s.rod('gri', (.66, .4, zz + .4), (.75, .4, zz - .25), .04)
    _prima('radarsat2', 3.6, 15, 1.37, 16, 3.73, 1.8, 3, 1.35, 'altin', 'gri', 'koyu', True, e)
@tip
def sentinel_1():                                                         # 12,3 × 0,84 m C bandı radar, beşer panelli kanatlar (açıklık 21 m)
    def e(s, H, zz):
        for d in (1, -1):
            for x in (-.35, .35): s.rod('gumus', (x, d * .67, zz + 1.0), (x, d * 2.4, zz + .08), .05); s.rod('gumus', (x, d * .67, zz + .5), (x, d * 1.5, zz + .08), .04)
            [s.box('altin', (.9, .1, .2), (0, d * y, zz + .1)) for y in (2.05, 4.1, 6.1)]
        s.rod('gri', (.6, .5, zz + .3), (1.0, .5, zz - .25), .04); s.dish(.2, (1.0, .5, zz - .3), (180, 0, 0)); [s.box('koyu', (.3, .3, .25), (x, .3, H / 2 + .12)) for x in (-.3, .3)]
    _prima('sentinel_1', 3.3, 12.3, .84, 14, 8.3, 1.9, 5, 1.55, 'altin', 'anten', 'gumus', extra=e)

# ==== çevik optik uydular ====
@tip
def pleiades():                                                           # Pleiades-HR: altıgen gövde, nadire daralan yalıtım konisi, 120° arayla üç sabit panel (2,3 × 1,0 m)
    s = S(1.0); A = _ngon(6, 1.0, 30); s.prism('altin', A, 1.7, (0, 0, .75)); _frust(s, 'altin', _ngon(6, .52, 30), A, -1.35, -.08); s.cyl('metal', .5, .12, (0, 0, 1.66), seg=28); s.cyl('gri', .32, .22, (0, 0, 1.8)); s.thruster((0, 0, 1.85), .08)
    _scope(s, .42, .55, (0, 0, -1.25)); s.cyl('beyaz', .16, .28, (.38, -.38, -1.45), seg=20); s.cyl('gri', .1, .2, (-.42, .4, -1.3))
    [_face(s, 'ayna', a, .875, .75, .6, 1.2, .03) for a in (60, 180, 300)]; [_face(s, 'gumus', a, .875, 1.0, .5, .6, .03) for a in (0, 120, 240)]
    [s.tracker((.62 * math.cos(a), .62 * math.sin(a), -.45), .08, (0, 100, math.degrees(a))) for a in (1.05, 3.14, 5.2)]
    _rad(s, 3, .9, 1.5, 1.0, 2.3, 1, 0, 12, .9, yoke=.12, cell='hucre_koyu', back='karbon', cs=.12); s.export('pleiades')
@tip
def spot6():                                                              # SPOT 6/7: 1,55 × 1,75 × 2,7 m; iki teleskoplu NAOMI, kollu üç panel
    s = S(.9); A = _ngon(6, .85, 30); s.prism('altin', A, 1.2, (0, 0, .7)); _frust(s, 'altin', _ngon(6, .62, 30), A, -.6, .12); s.box('altin', (1.0, .7, .5), (0, 0, -.8), (0, 0, 20)); s.cyl('metal', .42, .14, (0, 0, 1.36), seg=28); s.thruster((0, 0, 1.35), .09)
    for d in (1, -1): _scope(s, .17, .5, (d * .24, d * .09, -.98), m='buyuk_koyualtin', sec=False)
    s.cyl('beyaz', .13, .1, (.1, -.42, -.75), seg=20); s.cyl('beyaz', .11, .45, (-.6, -.2, -.55), (0, 30, 0), seg=16); s.cyl('beyaz', .11, .45, (.6, .25, -.55), (0, -30, 0), seg=16); s.cyl('altin', .14, .4, (-.1, .48, -.9), (-15, 0, 0), seg=16)
    s.rod('altin', (.45, -.4, -.5), (.75, -.65, -1.1), .05); s.cyl('beyaz', .05, .12, (.77, -.67, -1.16), seg=10); [_face(s, 'ayna', a, .745, .7, .55, .8, .03) for a in (60, 180, 300)]
    _rad(s, 3, .78, 1.15, 1.0, 1.8, 1, 0, 20, .85, yoke=.2, cell='hucre_koyu', back='buyuk_krem', cs=.12); s.export('spot6')
def _flex(s, R, L, z, cell='hucre_koyu', n=12):                              # yelpaze biçimli (UltraFlex) yuvarlak iki dizi
    for d in (1, -1):
        c = d * (L + R); s.rod('metal', (d * .5, 0, z), (c, 0, z), .045); s.cyl(cell, R, .025, (c, 0, z), seg=n, uv=4); s.cyl('karbon', R * 1.004, .02, (c, 0, z - .012), seg=n); s.cyl('metal', R * .16, .09, (c, 0, z), seg=16)
        for i in range(n): a = 2 * math.pi * i / n; s.rod('gri', (c + R * .15 * math.cos(a), R * .15 * math.sin(a), z + .015), (c + R * math.cos(a), R * math.sin(a), z + .015), .012, 4)
        s.box('beyaz', (R * .9, .05, .05), (c + d * R * .5, 0, z + .02), bev=0)
@tip
def pleiades_neo():                                                       # bakır renkli kutu gövde, 1,2 m açıklıklı teleskop, iki yelpaze dizi
    s = S(1.1); s.box('bakir', (1.7, 1.5, 2.2), (0, 0, .3)); s.box('bakir', (1.3, 1.7, .5), (0, 0, -.55)); s.box('altin', (.5, .1, 1.6), (-.3, -.78, .4)); [s.box('ayna', (.34, .03, .45), (x, .77, .9), bev=0) for x in (-.45, .45)]; s.box('koyu', (.3, .05, .3), (.4, -.77, -.3))
    s.tube('metal', .62, .5, (0, 0, -1.0), seg=36, th=.05); s.cyl('cam', .58, .03, (0, 0, -.82), seg=32); s.cyl('koyu', .17, .05, (0, 0, -1.1)); [s.box('koyu', (1.16, .03, .04), (0, 0, -1.08), (0, 0, a), bev=0) for a in (0, 60, 120)]
    s.cyl('gri', .5, .14, (0, 0, 1.46), seg=28); s.thruster((0, 0, 1.45), .1); [s.tracker((x, .6, 1.3), .08, (-40, x * 20, 0)) for x in (-.5, 0, .5)]; s.cyl('beyaz', .1, .2, (.7, .65, -.95), seg=14)
    _flex(s, 1.3, 1.45, .45); s.export('pleiades_neo')
@tip
def enmap():                                                              # gövde uçuş boyunca, sırtında gövdeden taşan sabit güneş levhası
    s = S(1.1); P = [(-.85, .7), (.85, .7), (.85, -.35), (.45, -.85), (-.45, -.85), (-.85, -.35)]
    with _at(s, rot=(90, 0, 0)): s.prism('altin', P, 1.5, (0, 0, .75)); s.prism('buyuk_koyualtin', P, 1.35, (0, 0, -.7))
    s.box('siyahmli', (1.72, .06, 1.5), (0, -.02, -.02), bev=0); s.box('beyaz', (1.4, .04, 1.1), (0, 1.4, .05), bev=0); s.box('koyu', (.7, .55, .3), (0, .75, -.92)); s.box('cam', (.5, .35, .02), (0, .75, -1.08), bev=0); s.box('beyaz', (.04, 1.0, .8), (.87, .7, .15), bev=0)
    with _at(s, (-.1, .1, .95), (0, 0, 0)):
        s.box('karbon', (2.05, 3.1, .05), bev=0); [s.box('hucre', (.92, .98, .012), (x, y, .032), bev=0, uv=6) for x in (-.5, .5) for y in (-1.02, 0, 1.02)]; s.box('metal', (.1, 1.4, .03), (0, .3, .035), bev=0); [s.tracker((0, y, .04), .07, (y * 20, 0, 0)) for y in (.1, .6)]
    [s.rod('koyu', (x, 1.2, .6), (x * 1.1, 1.55, .92), .025) for x in (-.7, .7)]; s.rod('gri', (.3, -.9, -.8), (.3, -.9, -1.1), .03); s.dish(.14, (.3, -.9, -1.12), (180, 0, 0)); [s.cyl('beyaz', .05, .08, (-.3, y, -.9), seg=10) for y in (-1.2, -.6)]
    s.tube('gri', .45, .08, (0, -1.52, 0), (90, 0, 0)); s.export('enmap')
@tip
def prisma_hsi():                                                         # PRISMA: gümüşi yalıtımlı 3,4 m gövde, arkasında kafes ayaklı geniş güneş levhası
    s = S(1.1)
    with _at(s, rot=(90, 0, 0)):                                          # yerel +Z = -Y (uçuş)
        s.prism('gumus', _ngon(6, .82, 0), 1.75, (0, 0, .7)); s.tube('metal', .78, .14, (0, 0, 1.62), seg=36, th=.1); s.cyl('gri', .7, .05, (0, 0, 1.6), seg=36); s.cyl('buyuk_akmli', .84, .18, (0, 0, -.25), seg=6); _frust(s, 'buyuk_akmli', _ngon(6, .52, 0), _ngon(6, .86, 0), -1.72, -.9); s.prism('buyuk_akmli', _ngon(6, .86, 0), .6, (0, 0, -.6))
    for x in (-.35, 0, .35): [s.box('metal', (.28, .22, .03), (x, y, -.72), bev=0) for y in (-.95, -.65, -.35, -.05)]
    _scope(s, .3, .35, (0, .62, -.7), sec=False, m='buyuk_akmli'); s.cyl('buyuk_akmli', .09, .55, (0, -.15, -.95), seg=14); s.cyl('beyaz', .28, .05, (0, -.15, -1.24), seg=24)
    s.box('karbon', (2.6, 3.4, .05), (0, 0, 1.15), bev=0); [s.box('hucre_koyu', (.84, 1.64, .012), (x, y, 1.18), bev=0, uv=5) for x in (-.86, 0, .86) for y in (-.84, .84)]
    for y in (-1.3, .9):
        for x in (-1, 1): s.rod('beyaz', (x * .5, y, .65), (x * 1.1, y - .25, 1.12), .035); s.rod('beyaz', (x * .5, y, .65), (x * .5, y + .35, 1.12), .035)
    s.tracker((.72, .1, .45), .08, (0, 60, 0)); s.tracker((-.72, .1, .45), .08, (0, -60, 0)); s.export('prisma_hsi')

# ==== ESA bilim ve Copernicus ====
@tip
def cryosat2():                                                           # çatı biçimli sabit güneş panelleri, burunda yan yana iki SIRAL çanağı
    s = S(1.1); P = [(-1.0, -.45), (1.0, -.45), (1.05, 0), (0, .62), (-1.05, 0)]
    with _at(s, rot=(90, 0, 0)): s.prism('altin', P, 2.9, (0, 0, -.8)); s.prism('buyuk_koyualtin', [(x * .72, y * .8 + .05) for x, y in P], 1.6, (0, 0, 1.4))
    for d in (1, -1):
        with _at(s, (d * .57, 0, .42), (0, d * 30, 0)): s.box('karbon', (1.3, 4.5, .04), (0, 0, 0), bev=0); [s.box('hucre', (1.24, 1.44, .012), (0, y, .026), bev=0, uv=5) for y in (-1.48, 0, 1.48)]
        s.dish(.6, (d * .6, -1.55, -.35), (180, 0, 0), m='gumus', fd=.35, feed=False, back='altin'); s.rod('gri', (d * .35, -1.0, -.45), (d * .5, -1.05, -1.0), .03); s.cyl('gri', .06, .14, (d * .52, -1.1, -1.03), seg=10)
    s.box('beyaz', (1.5, .5, .04), (0, -2.1, .5), bev=0); s.cyl('anten', .16, .12, (0, .2, -.55)); s.cyl('koyu', .06, .3, (0, .2, -.7), r2=.14); [s.cyl('beyaz', .035, .45, (x, y, -.65), r2=.015, seg=8) for x, y in ((-.6, .9), (.6, -.4))]; s.box('beyaz', (1.4, .04, .55), (0, 2.27, -.1), bev=0); [s.thruster((x, 2.25, -.2), .06, (-90, 0, 0)) for x in (-.4, .4)]; s.export('cryosat2')
@tip
def swarm():                                                              # 9,1 m: 5 m'lik yamuk gövde ve arkada 4 m ölçüm kolu
    s = S(.9); hw = [(-4.55, .55, .75, .85), (-1.6, .55, .75, .85), (.55, .2, .35, .5)]
    def sec(y, a, b, h): return [(-a, y, -h / 2), (a, y, -h / 2), (b, y, h * .12), (.12, y, h / 2), (-.12, y, h / 2), (-b, y, h * .12)]
    t = bmesh.new(); R = [[t.verts.new(p) for p in sec(*q)] for q in hw]; t.faces.new(R[0]); t.faces.new(R[-1][::-1]); [t.faces.new((A[i], A[(i + 1) % 6], B[(i + 1) % 6], B[i])) for A, B in zip(R, R[1:]) for i in range(6)]; s.put('altin', t)
    for d in (1, -1):
        ang = math.degrees(math.atan2(.85 * .38, .63))
        with _at(s, (d * .44, -3.05, .28), (0, d * ang, 0)): s.box('karbon', (.78, 2.95, .025), bev=0); [s.box('hucre_koyu', (.72, .94, .01), (0, y, .018), bev=0, uv=6) for y in (-.98, 0, .98)]
        with _at(s, (d * .32, -.55, .2), (0, d * 32, d * 9)): s.box('hucre_koyu', (.42, 1.9, .015), (0, 0, .02), bev=0, uv=6)
    s.box('beyaz', (.9, 2.6, .03), (0, -3.0, -.435), bev=0); s.box('gumus', (1.0, .04, .6), (0, -4.57, -.05), bev=0); s.cyl('koyu', .1, .06, (.2, -4.6, 0), (90, 0, 0)); s.cyl('koyu', .1, .06, (-.2, -4.6, 0), (90, 0, 0)); s.cyl('anten', .07, .12, (0, -1.8, -.48))
    s.rod('koyu', (0, .5, .2), (0, 4.45, .2), .05, 10); s.box('gumus', (.3, .4, .22), (0, 2.45, .22)); [s.cyl('koyu', .07, .28, (x, 2.45, .42), (0, x * 220, 0), r2=.1, seg=12) for x in (-.16, 0, .16)]; s.cyl('altin', .09, .22, (0, 4.45, .2), (90, 0, 0)); s.export('swarm')
@tip
def xmm():                                                                # 10 m uzunluk, 16 m açıklık: ayna modülleri, servis modülü, siyah teleskop tüpü, odak bölmesi
    s = S(1.8)
    with _at(s, rot=(90, 0, 0)):                                          # yerel +Z: teleskopun baktığı yön
        s.cyl('siyahmli', 1.05, 6.0, (0, 0, 0), seg=36); [s.tube('gri', 1.07, .06, (0, 0, z), seg=36) for z in (-2.9, -1, 1, 2.9)]; s.prism('siyahmli', _ngon(8, 1.75, 22.5), .95, (0, 0, 3.2)); s.box('altin', (3.0, 3.0, .08), (0, 0, 2.7), bev=0)
        for i in range(3): a = 2.0944 * i + .52; s.cyl('buyuk_koyualtin', .42, .9, (.72 * math.cos(a), .72 * math.sin(a), 4.0), seg=24); s.tube('metal', .46, .35, (.72 * math.cos(a), .72 * math.sin(a), 4.55), seg=24); s.cyl('cam', .4, .03, (.72 * math.cos(a), .72 * math.sin(a), 4.5))
        s.cyl('koyu', .14, .7, (0, 0, 4.1)); s.prism('siyahmli', _ngon(6, 1.35, 0), 1.9, (0, 0, -3.75)); _frust(s, 'altin', _ngon(6, .8, 0), _ngon(6, 1.3, 0), -5.1, -4.7); [s.cyl('buyuk_krem', .25, .5, (x, .9, -4.2), (-70, 0, 0), r2=.45, seg=20) for x in (-.5, .5)]
        s.box('beyaz', (1.0, .06, 1.2), (0, 1.2, -3.7), bev=0)
    with _at(s, (0, -3.2, 0), (90, 0, 0)):
        for d in (1, -1): [s.rod('gri', (d * 1.55, y * .3, 0), (d * 2.2, y * .75, 0), .04) for y in (-1, 1)]
        s.wings(1.81, 5.82, 2.18, 0, segs=3, cs=.16, back='siyahmli')
    [s.cyl('anten', .1, .3, (0, -3.2, z), seg=12) for z in (-1.8, 1.8)]; s.export('xmm')
@tip
def smos():                                                               # Proteus gövdesi, altıgen göbekten açılan üç radyometre kolu (8 m), dörder panelli kanatlar
    s = S(1.0); s.box('altin', (1.0, 1.0, 1.1), (0, 0, .85)); s.tube('gri', .5, .12, (0, 0, 1.45)); s.thruster((0, 0, 1.38), .08); s.box('ayna', (.8, .03, .7), (0, .52, .9), bev=0); s.box('ayna', (.8, .03, .7), (0, -.52, .9), bev=0)
    s.prism('buyuk_akmli', _ngon(6, .65, 0), .75, (0, 0, -.1)); [_face(s, 'koyu', 30 + 60 * i, .57, -.1, .35, .4, .02) for i in range(6)]
    with _at(s, (0, 0, -.55), (0, 0, 0)):
        s.cyl('beyaz', .7, .14, seg=6); [s.cyl('anten', .08, .05, (.4 * math.cos(a), .4 * math.sin(a), -.09), seg=10) for a in np.arange(0, 6.2, .6283)]
        for k in range(3):
            with _at(s, rot=(0, 0, 30 + 120 * k)):
                s.box('buyuk_akmli', (3.35, .28, .16), (2.3, 0, 0)); s.box('altin', (3.35, .3, .05), (2.3, 0, .1), bev=0); [s.cyl('anten', .085, .04, (.78 + .185 * i, 0, -.09), seg=8) for i in range(17)]; [s.box('metal', (.05, .34, .22), (x, 0, 0), bev=0) for x in (1.75, 2.85)]
    s.wings(1.45, 3.1, 1.1, .9, segs=4, cs=.13, rot=0, back='buyuk_krem'); [s.rod('metal', (d * .5, 0, .9), (d * 1.12, 0, .9), .04) for d in (1, -1)]; s.export('smos')
@tip
def earthcare():                                                          # uçuş boyunca gövde, önde 2,5 m bulut radarı çanağı, arkada çekilen beş panelli dizi
    s = S(1.4); s.box('buyuk_akmli', (1.9, 2.6, 1.7), (0, -.3, 0)); s.box('gumus', (1.7, 1.2, 1.9), (0, -2.0, .1)); [s.box('gri', (.03, .7, .7), (d * .96, y, .1), bev=0) for d in (1, -1) for y in (-1.0, .3)]
    s.box('buyuk_akmli', (1.2, 1.1, .8), (0, -2.4, 1.15), (20, 0, 0)); [s.rod('gri', (x, -2.6, .9), (x * .7, -3.6, 1.05), .045) for x in (-.8, .8)]; [s.rod('gri', (x, -2.6, 0), (x * .7, -3.4, .95), .045) for x in (-.8, .8)]
    s.dish(1.25, (0, -4.0, 1.2), (180, 0, 0), m='gumus', fd=.45, feed=False, back='gri', seg=40)
    _scope(s, .36, .5, (.3, -1.6, -.8), m='siyahmli', sec=True); [s.cyl('koyu', .1, .4, (-.45, y, -1.0)) for y in (-1.8, -1.4)]; s.box('koyu', (.5, .6, .4), (-.6, -.1, -1.0)); s.box('gri', (.45, .5, .45), (.6, .5, -1.0)); s.cyl('koyu', .12, .1, (.6, .5, -1.25)); s.box('beyaz', (.8, .6, .05), (.3, -.2, -.88), bev=0); s.rod('gri', (-.7, .9, -.8), (-.7, .9, -1.2), .03); s.dish(.16, (-.7, .9, -1.22), (180, 0, 0))
    with _at(s, (0, 1.0, .3), (0, 0, 90)): s.array(2.4, 8.6, (0, 0, 0), segs=5, yoke=2.6, rot=-20, cs=.18, cell='hucre_koyu', back='karbon')
    [s.tracker((x, .7, .85), .09, (-30, x * 30, 0)) for x in (-.6, .6)]; s.export('earthcare')
@tip
def biomass():                                                            # P bandı radar: 12 m ağ reflektör, kol, dik besleme gövdesi, üç panelli dizi
    s = S(1.6); _frust(s, 'siyahmli', _rect(1.5, 1.2), _rect(.9, .7, 0, .1), -1.6, 2.0); s.box('altin', (1.7, 1.4, .8), (0, 0, -1.8)); [s.box('altin', (.12, .3, 3.2), (x, -.75, -.2)) for x in (-.65, .65)]; [s.box('altin', (1.4, .25, .12), (0, -.75, z)) for z in (-1.6, -.5, .6, 1.4)]; [s.cyl('anten', .28, .1, (x, -.95, z), (90, 0, 0), seg=20) for x in (-.33, .33) for z in (-1.1, 0, 1.0)]
    R = 6.0; c = (0, -6.5, 3.5); rot = (-128, 0, 0); f = 2 * R * .55
    with _at(s, c, rot):
        s.dish(R, (0, 0, 0), (0, 0, 0), m='buyuk_ag', fd=.55, feed=False, seg=32, back='karbon'); s.rod('metal', (0, 0, -2.2), (0, 0, 0), .07)
        for i in range(8): a = i * math.pi / 4; p = (R * math.cos(a), R * math.sin(a), R * R / 4 / f + .05); s.rod('altin', (0, 0, .02), (.55 * R * math.cos(a), .55 * R * math.sin(a), .3 * R * R / 4 / f + .06), .09, 5); s.rod('altin', (.55 * R * math.cos(a), .55 * R * math.sin(a), .3 * R * R / 4 / f + .06), p, .08, 5); s.rod('metal', (0, 0, -2.2), p, .025, 4)
    T = Matrix.Translation(c) @ Matrix.Rotation(math.radians(-128), 4, 'X'); e = T @ Vector((0, -R, R * R / 4 / f)); s.rod('metal', (0, .1, 1.9), (0, .1, 3.2), .09); s.rod('metal', (0, .1, 3.2), e, .09)
    s.rod('metal', (.7, .2, -1.4), (1.2, .2, -1.4), .06); s.array(1.7, 3.3, (.8, .2, -1.4), segs=3, yoke=.45, rot=50, cs=.15); s.thruster((0, 0, -2.2), .1, (180, 0, 0)); s.export('biomass')
@tip
def flex():                                                               # Proteus-NG: altın yalıtımlı yamuk gövde, önde gri ışınımölçer, ikişer panelli kanatlar
    s = S(.8); _frust(s, 'altin', _rect(1.0, 1.2), _rect(1.15, 1.0), -.6, .75); s.box('gri', (.9, .45, 1.15), (0, -.8, .0)); s.prism('buyuk_akmli', _ngon(8, .6, 22.5, .75, 1), .1, (0, -1.07, 0), (90, 0, 0)); s.box('altin', (.5, .3, .35), (.1, -.75, -.6)); s.box('koyu', (.3, .25, .25), (.1, -.8, -.8)); _scope(s, .13, .3, (-.3, -.75, -.55), sec=False, m='beyaz')
    [s.cyl('beyaz', .11, .35, (x, -.55, .8), (-35, x * 40, 0), r2=.13, seg=16) for x in (-.25, .15)]; [s.box('ayna', (.03, .4, .4), (d * .56, -.05, -.1), bev=0) for d in (1, -1)]; [s.cyl('beyaz', .06, .1, (x, y, -.65), seg=12) for x in (-.35, .35) for y in (.1, .45)]; s.tube('metal', .38, .1, (0, 0, .8)); s.thruster((0, 0, .76), .07)
    s.wings(1.15, 1.75, .56, .2, y=.3, segs=2, yoke=.28, cs=.11, cell='hucre_koyu', back='karbon'); s.export('flex')
@tip
def galileo_foc():                                                        # OHB Galileo: siyah yalıtımlı 2,5 × 1,2 × 1,1 m gövde, nadirde altın renkli L bandı anteni
    s = S(1.0); s.box('siyahmli', (1.2, 2.5, 1.1)); s.box('beyaz', (.03, .9, .6), (-.61, .55, .1), bev=0); s.box('beyaz', (.03, .9, .6), (.61, .55, .1), bev=0); s.cyl('yama', .7, .08, (0, .05, -.6), seg=40)
    for q in range(-3, 4):
        for r in range(-3, 4):
            if abs(q + r) <= 3: s.box('yansitici', (.09, .09, .07), (.19 * (q + r / 2), .05 + .165 * r, -.67), bev=0)
    s.cyl('beyaz', .2, .05, (0, -.95, -.72), seg=24); s.rod('gri', (0, -.95, -.55), (0, -.95, -.72), .05)
    for i in range(6):
        a = i * 1.047 + .52; x, y = .42 * math.cos(a), -.95 + .27 * math.sin(a); s.rod('koyu', (x, y, -.55), (x, y, -.95), .012); [s.tube('yansitici', .055, .02, (x, y, -.62 - .07 * j), (14, 0, 0), seg=10, th=.3) for j in range(5)]
    for i in range(6): [s.cyl('ayna', .035, .03, (-.2 + .075 * i, .92 + .075 * j, -.57), seg=6) for j in range(4)]
    s.tube('beyaz', .08, .16, (.4, .95, -.63)); s.box('altin', (.16, .16, .16), (.42, 1.13, -.62)); s.box('altin', (.16, .16, .16), (-.42, .98, -.62)); s.thruster((0, 0, .55), .09); [s.tracker((x, -.8, .55), .07, (30, x * 40, 0)) for x in (-.3, .3)]
    s.wings(1.75, 5.1, .6, 0, segs=2, yoke=1.5, cs=.15); s.export('galileo_foc')
@tip
def sentinel_2():                                                         # altın yalıtımlı kutu, önde MSI bölmesi, tek yanlı üç panelli kanat
    s = S(1.1); s.box('altin', (1.75, 2.1, 1.9), (0, .65, 0)); s.box('altin', (1.45, 1.35, 1.45), (0, -1.05, .1)); s.box('buyuk_koyualtin', (1.6, .06, 1.7), (0, -.38, 0), bev=0); s.box('hucre_koyu', (.03, .35, 1.4), (-.89, -.15, 0), bev=0, uv=6); [s.box('ayna', (.03, .4, .3), (-.89, y, .45), bev=0) for y in (.5, 1.1)]
    s.prism('siyahmli', _rect(.8, .55), .45, (0, -1.0, -.8)); s.box('cam', (.6, .35, .03), (0, -1.0, -1.02), bev=0); s.cyl('altin', .3, .12, (-.3, 1.15, -1.0), seg=24); [s.cyl('gri', .13, .12, (.3, y, -1.0), seg=16) for y in (.75, 1.1)]; s.cyl('koyu', .04, .35, (.55, .3, -1.1), seg=8)
    [s.tracker((x, -.75, .85), .1, (35 * (1 if x else -1), x * 60, 0)) for x in (-.4, 0, .4)]; s.box('buyuk_koyualtin', (.9, .5, .25), (0, -.75, .9)); s.tube('gri', .55, .12, (0, 1.75, 0), (90, 0, 0)); s.thruster((0, 1.65, 0), .1, (-90, 0, 0))
    s.array(1.85, 3.9, (.88, .3, .35), segs=3, yoke=.9, rot=35, cs=.16, back='beyaz'); s.export('sentinel_2')
@tip
def sentinel_3():                                                         # siyah yalıtımlı 3,9 m gövde; nadirde altimetre çanağı, OLCI ve SLSTR; tek kanat
    s = S(1.2); s.box('siyahmli', (1.8, 2.2, 1.7), (0, .85, 0)); s.box('siyahmli', (1.6, 1.5, 1.5), (0, -.95, .15)); s.box('koyu', (1.3, .5, 1.1), (0, -1.75, .25)); s.dish(.6, (0, 1.2, -1.1), (180, 0, 0), m='beyaz', fd=.38); s.cyl('koyu', .35, .3, (0, 1.2, -.9), seg=20)
    s.cyl('siyahmli', .5, .6, (.15, -.7, -.75), seg=24); s.cyl('beyaz', .42, .04, (.15, -.7, -1.06), seg=24); s.box('gri', (.7, .5, .4), (-.35, -1.6, -.45)); [s.box('cam', (.1, .1, .02), (-.6 + .13 * i, -1.6, -.66), bev=0) for i in range(5)]
    s.dish(.3, (-.75, .1, -.98), (150, 0, 0)); s.box('koyu', (.4, .35, .35), (-.7, .1, -.8)); [s.box('buyuk_akmli', (.03, .6, .8), (-.92, y, .1), bev=0) for y in (.5, 1.4)]; [s.cyl('altin', .06, .3, (x, .4, -.98), seg=12) for x in (.5, .7)]; s.cyl('gri', .1, .18, (.7, 1.75, -.92), seg=12); s.cyl('beyaz', .16, .05, (.65, -1.4, -.72)); [s.cyl('koyu', .13, .35, (x, -.8, 1.0), (x * 40, 0, 0), r2=.17, seg=16) for x in (-.3, .3)]
    s.rod('beyaz', (.9, .9, .1), (1.9, .9, .75), .05); [s.rod('beyaz', (1.9, .9, .75), (2.5, .9 + y, .9), .04) for y in (-.7, .7)]; s.array(1.9, 5.3, (2.5, .9, .9), segs=3, rot=30, cs=.16, cell='hucre_koyu', back='karbon'); s.export('sentinel_3')
@tip
def sentinel_5p():                                                        # AstroBus-L 250 M: altıgen gövde, üç kollu panel, altta TROPOMI ve soğutucu radyatörü
    s = S(.95); A = _ngon(6, .95, 30); s.prism('buyuk_koyualtin', A, 1.55, (0, 0, .55))
    [_face(s, 'gumus', 60 * i, .83, z, .72, .62, .03) for i in range(6) for z in (.18, .92)]; s.cyl('metal', .47, .16, (0, 0, 1.4), seg=28); s.thruster((0, 0, 1.38), .09)
    s.box('siyahmli', (.95, 1.0, .75), (0, 0, -.6)); s.box('gri', (.6, .4, .35), (-.1, .5, -.95)); s.box('koyu', (.35, .3, .3), (.35, .4, -.95)); _frust(s, 'buyuk_akmli', _rect(1.35, .5, 0, -.95), _rect(.75, .35, 0, -.55), -1.35, -.35); s.box('beyaz', (1.15, .03, .8), (0, -.98, -.9), (-22, 0, 0), bev=0); s.tube('beyaz', .1, .3, (-.4, .1, -1.05))
    s.rod('gri', (.4, .55, -.3), (.75, .95, -1.1), .035); s.cyl('beyaz', .12, .16, (.77, .97, -1.18), seg=14); [s.tracker((.7 * math.cos(a), .7 * math.sin(a), -.3), .07, (0, 110, math.degrees(a))) for a in (.6, 2.6)]
    _rad(s, 3, .85, 1.3, 1.15, 2.3, 1, 90, 6, .95, yoke=.2, cell='hucre_koyu', back='karbon', cs=.12); s.export('sentinel_5p')
@tip
def metop():                                                              # MetOp: 6,2 × 3,4 × 3,4 m gövde, üç ASCAT anten çifti, sekiz panelli tek dizi (17,6 m)
    s = S(2.0); s.box('altin', (2.6, 2.0, 2.2), (0, 2.0, 0)); s.box('altin', (2.3, 3.9, 2.0), (0, -1.0, .1)); [s.box('koyu', (.03, .5, .5), (d * 1.16, y, .45), bev=0) for d in (1, -1) for y in (-1.8, -.3)]; s.box('siyahmli', (2.62, .1, 2.24), (0, .98, 0), bev=0)
    s.box('beyaz', (1.2, 1.3, 1.5), (.45, -2.6, -.6)); s.box('koyu', (.5, .5, .1), (.45, -2.6, -1.38)); s.box('gri', (.9, .8, .7), (-.7, -2.3, -1.15)); s.cyl('koyu', .28, .7, (-.7, -1.3, -1.1), (0, 90, 0)); s.cyl('beyaz', .32, .6, (.6, -.9, -1.1), (0, 90, 0)); s.box('altin', (.5, .5, .5), (-.5, -.4, -1.1)); s.box('gri', (.7, .6, .5), (.6, .1, -1.05)); [s.box('ayna', (.03, .8, 1.2), (-1.16, y, .2), bev=0) for y in (-2.2, -1.1, 0)]
    for a in (0, 1, 2):                                                   # ASCAT: orta ve ±45° yana açılan ikişer uzun anten
        with _at(s, [(0, .75, -1.35), (1.2, .6, -1.1), (-1.2, .6, -1.1)][a], [(0, 0, 90), (0, 0, 40), (0, 0, 140)][a]):
            x0 = -1.35 if a == 0 else 0; [s.box('buyuk_krem', (3.0 if a else 2.7, .32, .14), (x0 + (1.5 if a else 1.35), d * .22, 0), (d * 25, 0, 0)) for d in (1, -1)]
    s.dish(.3, (-.95, 1.7, -1.4), (180, 0, 0)); s.rod('gri', (-.95, 1.7, -1.0), (-.95, 1.7, -1.35), .05); s.cyl('anten', .1, .5, (.9, 2.3, -1.35)); s.cyl('altin', .14, .6, (.9, -3.0, .6), (90, 0, 0)); s.cyl('gri', .8, .15, (0, 3.05, 0), (90, 0, 0), seg=32); [s.thruster((x, 3.0, z), .1, (-90, 0, 0)) for x in (-1, 1) for z in (-.8, .8)]
    s.rod('gri', (1.2, 2.2, .6), (2.4, 2.2, 1.0), .08); s.array(2.9, 11.3, (2.4, 2.2, 1.0), segs=8, yoke=1.2, rot=25, cs=.24, back='buyuk_krem'); s.export('metop')

# ==== küreler ====
@tip
def lares(): s = S(.2); _ccr(s, 'buyuk_tungsten', .182, 92, .0215, 'ayna', 12); s.export('lares')           # 36,4 cm tungsten alaşımı, 92 köşe küp
@tip
def lares2(): s = S(.2); _ccr(s, 'metal', .212, 303, .0135, 'cam', 8); s.export('lares2')                   # 42,4 cm nikel alaşımı, 303 köşe küp
@tip
def lageos(): s = S(.3); _ccr(s, 'yansitici', .3, 426, .019, 'cam', 8); s.export('lageos')                  # 60 cm, 426 köşe küp
@tip
def ajisai():                                                             # EGS: 2,15 m küre; 318 ayna parçası ve aralarında köşe küp plakaları
    s = S(.9); s.sphere('koyu', 1.055, seg=40); R = 1.07; rows = 15
    for r in range(rows):
        t = math.pi * (r + .5) / rows; n = max(3, round(2 * math.pi * math.sin(t) * R / .235))
        for i in range(n):
            a = 2 * math.pi * (i + .5 * (r % 2)) / n; v = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t))); mir = i % 3
            z0, z1 = math.pi * r / rows + .008, math.pi * (r + 1) / rows - .008; da = math.pi / n - .008 / max(.15, math.sin(t))
            b = bmesh.new(); p = lambda th, ph: b.verts.new((R * math.sin(th) * math.cos(ph), R * math.sin(th) * math.sin(ph), R * math.cos(th))); b.faces.new((p(z0, a - da), p(z1, a - da), p(z1, a + da), p(z0, a + da)))
            dst = s.b(('ayna', 'gumus')[(i * 7 + r * 5) % 3 == 0] if mir else 'buyuk_koyualtin'); L = dst.loops.layers.uv.active; vs = [dst.verts.new(q.co) for q in b.verts]; f = dst.faces.new(vs); f.normal_update(); f.normal.dot(v) < 0 and f.normal_flip(); b.free()
    s.tube('gri', .28, .06, (0, 0, 1.05)); s.export('ajisai')

# ==== Brezilya, Kanada, Mısır, İsrail ====
@tip
def amazonia1():                                                          # PMM gövdesi: iki bölmeli altın kutu, üçer panelli kanatlar
    s = S(.9); s.box('altin', (.95, .95, 1.05), (0, 0, .55)); s.box('altin', (.95, .95, 1.05), (0, 0, -.53)); s.box('koyu', (.98, .98, .03), (0, 0, .01), bev=0); s.tube('beyaz', .46, .14, (0, 0, 1.13), seg=32, th=.1); [s.box('koyu', (.2, .02, .14), (x, y * .48, .92), bev=0) for x in (-.28, .28) for y in (-1, 1)]; s.thruster((0, 0, 1.06), .06)
    s.box('gumus', (.5, .18, .24), (.1, -.55, -.35)); s.rod('gri', (-.25, -.3, -1.0), (-.25, -.42, -1.22), .03); s.dish(.26, (-.25, -.45, -1.25), (165, 0, 0)); [s.cyl('koyu', .1, .25, (x, .2, -1.15), seg=16) for x in (.05, .3)]; s.cyl('beyaz', .06, .12, (0, -.5, .3), (90, 0, 0), seg=10)
    s.wings(1.0, 2.0, .47, .1, segs=3, yoke=.6, cs=.1, back='karbon'); s.export('amazonia1')
@tip
def cassiope():                                                           # altıgen gövde, üstte ve üç yanda hücre, dört uzun RRI anteni, alt kenarda kollar
    s = S(.7); s.prism('buyuk_krem', _ngon(6, .87, 0), 1.15); s.prism('altin', _ngon(6, .9, 0), .06, (0, 0, .58)); s.prism('karbon', _ngon(6, .97, 0), .04, (0, 0, .64)); s.cyl('hucre', .93, .012, (0, 0, .668), (0, 0, 30), seg=6, uv=7)
    [_face(s, 'hucre', a, .755, .05, .78, .95, .02) for a in (30, 150, 210)]; [_face(s, 'yansitici', a, .755, 0, .78, 1.0, .02) for a in (270, 330)]
    with _at(s, (0, -.78, -.05), (90, 0, 0)):
        s.box('gri', (.26, .26, .14), (0, 0, .05), (0, 0, 45)); [s.rod('karbon', (0, 0, .1), (3 * math.cos(a), 3 * math.sin(a), .12), .009, 5) for a in (.785, 2.356, 3.927, 5.498)]
    for d in (1, -1): s.rod('altin', (d * .72, -.42, -.35), (d * 1.45, -.75, -.42), .028); s.cyl('gri', .05, .16, (d * 1.5, -.77, -.42), (0, 90, 0), seg=10); s.box('altin', (.12, .2, .16), (d * .75, -.42, -.3), (0, 0, d * 30))
    s.rod('altin', (.4, -.55, -.55), (.42, -.6, -1.35), .022); s.box('gri', (.07, .07, .1), (.42, -.6, -1.4)); s.rod('altin', (-.4, -.55, -.55), (-.42, -.6, -1.3), .022); [s.rod('gri', (-.62, -.6, z), (-.22, -.6, z), .007, 4) for z in (-.95, -1.1, -1.25)]
    [s.cyl('gri', .05, .12, (.6 * math.cos(a), .6 * math.sin(a), -.63), seg=10) for a in np.arange(0, 6.2, 1.047)]; s.tube('gri', .45, .06, (0, 0, -.6)); s.export('cassiope')
@tip
def misrsat_a():                                                          # EgyptSat-2 düzeninde: silindirik gövde, üstte ışınımsal paneller, yanda radyatör, altta teleskop
    s = S(.9); s.cyl('buyuk_koyualtin', .58, 1.9, (0, 0, .1), seg=24); s.cyl('gri', .62, .22, (0, 0, 1.15), seg=32); s.cyl('metal', .3, .06, (0, 0, 1.29)); s.box('gri', (.3, .3, .06), (0, 0, 1.33)); s.tube('karbon', .5, .35, (0, 0, -1.0), seg=32); s.cyl('cam', .46, .02, (0, 0, -.88), seg=28)
    for a in (30, 150, 270): _face(s, 'ayna', a, .62, .1, .72, 1.5, .03)
    s.box('beyaz', (.4, .1, .25), (0, -.68, .3)); s.cyl('gri', .07, .08, (0, -.68, .65), (90, 0, 0), seg=14); [s.dish(.13, (x, .3, -1.1), (180, 0, 0)) for x in (-.6, .6)]; [s.rod('altin', (x * .8, .28, -.8), (x, .3, -1.05), .03) for x in (-.6, .6)]
    _rad(s, 3, .6, 1.1, .85, 1.45, 1, 30, 0, .5, yoke=.1, cs=.1, back='karbon'); s.export('misrsat_a')
@tip
def eros_c3():                                                            # OPSAT-3000: üstte altın altıgen gövde, altta kafes destekli konik teleskop, üçer panelli kanatlar
    s = S(.7); s.cyl('altin', .5, .8, (0, 0, .75), (0, 0, 30), seg=6); s.cyl('altin', .4, .12, (0, 0, 1.2), (0, 0, 30), seg=6); s.thruster((0, 0, 1.24), .05); [_face(s, 'buyuk_krem', a, .44, .5, .4, .3, .02) for a in (30, 90, 150, 210, 270, 330)]
    s.cyl('koyu', .4, .5, (0, 0, .1), seg=32); s.lathe('gri', [(.42, -.14), (.5, -.35), (.5, -.6), (.42, -.95), (.38, -.95), (.46, -.6), (.46, -.35)], seg=36); s.cyl('cam', .42, .02, (0, 0, -.35), seg=28); s.cyl('koyu', .1, .06, (0, 0, -.75)); [s.rod('gri', (.46 * math.cos(a), .46 * math.sin(a), .35), (.46 * math.cos(a + d), .46 * math.sin(a + d), -.2), .015) for a in np.arange(0, 6.2, 1.047) for d in (-.4, .4)]
    for d in (1, -1): s.rod('gri', (d * .42, -.2, .1), (d * .62, -.35, -.5), .025); s.box('karbon', (.22, .22, .04), (d * .66, -.38, -.55), (20, d * 20, 0))
    s.wings(.82, 1.3, .5, .75, segs=3, yoke=.08, cs=.09, back='karbon'); s.export('eros_c3')

# ==== Hindistan ====
def _hemi(s, r, loc):                                                      # çok ışınlı yarım küre X bandı anteni
    s.lathe('beyaz', [(r, 0), (r * .95, -r * .35), (r * .7, -r * .72), (r * .35, -r * .94), (0, -r)], loc, seg=20); s.cyl('altin', r * 1.15, r * .4, (loc[0], loc[1], loc[2] + r * .2), seg=16)
@tip
def cartosat2():                                                          # altın gövde, altta gümüş teleskop, yanında faz dizili yarım küre anten, ikişer panelli kanatlar
    s = S(.9); s.prism('altin', [(-.8, -.45), (-.45, -.8), (.45, -.8), (.8, -.45), (.8, .45), (.45, .8), (-.45, .8), (-.8, .45)], 1.15, (0, 0, .45)); s.cyl('ayna', .28, .03, (.1, 0, 1.03), seg=24); s.box('gri', (1.5, 1.5, .06), (0, 0, -.16)); s.lathe('buyuk_akmli', [(.5, -.18), (.5, -.7), (.56, -1.15), (.52, -1.15), (.46, -.7)], (0, .15, 0), seg=36); s.cyl('cam', .46, .02, (0, .15, -.6), seg=28); s.cyl('koyu', .13, .1, (0, .15, -1.0)); [s.box('koyu', (1.0, .02, .04), (0, .15, -1.05), (0, 0, a), bev=0) for a in (30, 90, 150)]
    [s.rod('koyu', (.6 * x, -.6, -.18), (.35 * x, -.62, -.75), .025) for x in (-1, 1)]; s.box('altin', (.62, .3, .12), (0, -.62, -.78)); _hemi(s, .19, (0, -.62, -.86)); [s.rod('koyu', (x, .55, -.18), (x, .62, -.95), .025) for x in (-.5, .5)]; s.cyl('koyu', .1, .3, (-.62, -.1, -.35), (0, 25, 0), r2=.14)
    [s.box('koyu', (.22, .16, .1), (x, -.6, 1.05)) for x in (-.4, .4)]; s.wings(1.35, 2.1, .8, .72, segs=2, yoke=.12, cs=.11); s.export('cartosat2')
@tip
def cartosat3():                                                          # daha büyük gövde, 1,2 m teleskop, uzun üçer panelli kanatlar
    s = S(1.0); s.prism('buyuk_koyualtin', _ngon(8, 1.0, 22.5), 1.5, (0, 0, .7)); s.box('buyuk_koyualtin', (1.3, 1.0, .5), (0, .2, 1.65)); [_face(s, 'beyaz', a, .935, .8, .6, 1.0, .03) for a in (45, 135, 225, 315)]; [_face(s, 'koyu', a, .935, .6, .5, .6, .03) for a in (90, 270)]; s.box('gri', (1.6, 1.6, .08), (0, 0, -.1))
    _scope(s, .66, 1.35, (0, .1, -.12), m='gumus'); s.tube('gri', .7, .12, (0, .1, -1.42), seg=36); [s.rod('koyu', (x, -.7, -.12), (x * .6, -.92, -.75), .03) for x in (-.5, .5)]; s.box('altin', (.6, .3, .12), (0, -.92, -.78)); _hemi(s, .2, (0, -.92, -.86)); s.box('gri', (.35, .35, .25), (.75, .7, -.5)); s.rod('gri', (.7, .6, -.1), (.75, .7, -.45), .03)
    [s.tracker((x, -.45, 1.45), .09, (40, x * 40, 0)) for x in (-.35, .35)]; [_tri(s, 1.3, .95, 1.55, .9, d, .025) for d in (1, -1)]; s.wings(1.35, 2.45, 1.55, .9, segs=3, cs=.12); s.export('cartosat3')
def _irs(s, foil='altin'):                                                # IRS gövdesi: alçak kutu, kollu üçer panelli kanatlar; yük tablası nadirde
    s.box(foil, (1.65, 1.55, 1.1), (0, 0, .55)); s.tube('metal', .5, .1, (0, 0, 1.15), seg=28); s.thruster((0, 0, 1.12), .07); [s.cyl('gri', .12, .06, (x, -.79, .5), (90, 0, 0), seg=16) for x in (-.4, .1)]; [s.box('beyaz', (.6, .03, .6), (x, .79, .55), bev=0) for x in (-.4, .4)]; [s.thruster((x, -.75, 1.05), .04, (-60, 0, 0)) for x in (-.7, .7)]; s.box('gri', (1.6, 1.5, .06), (0, 0, -.03), bev=0)
    for d in (1, -1): s.rod('ayna', (d * .8, 0, .5), (d * 1.45, 0, .5), .07); s.box('ayna', (.08, 1.35, .1), (d * 1.45, 0, .5), bev=0)
    s.wings(1.4, 4.35, 1.5, .5, segs=3, cs=.12, back='karbon')
@tip
def cartosat1():                                                          # öne ve arkaya eğik iki PAN kamerası
    s = S(1.1); _irs(s)
    for d in (1, -1):
        with _at(s, (d * .3, d * -.3, -.4), (d * 18, 0, 0)): s.box('altin', (.55, .7, .75)); s.box('koyu', (.42, .45, .35), (0, 0, -.5)); s.box('cam', (.34, .36, .02), (0, 0, -.68), bev=0)
    s.box('beyaz', (.03, .9, .7), (-.62, .1, -.42), bev=0); [s.rod('gri', (x, .6, -.05), (x, .68, -.6), .03) for x in (-.5, .5)]; [_hemi(s, .15, (x, .68, -.7)) for x in (-.5, .5)]; [s.tracker((x, -.65, -.1), .07, (140, 0, 0)) for x in (-.6, .6)]; s.export('cartosat1')
@tip
def oceansat2():                                                          # dönen 1 m OSCAT çanağı ve okyanus rengi kamerası
    s = S(1.1); _irs(s); s.box('altin', (.06, 1.0, .85), (-.05, 0, -.45), bev=0); s.cyl('gri', .16, .35, (-.45, -.1, -.25)); s.dish(.52, (-.62, -.3, -.75), (150, -20, 0)); s.box('gri', (.3, .3, .3), (-.4, .4, -.2)); s.box('siyahmli', (.55, .95, .55), (.45, .1, -.35)); [s.cyl('koyu', .06, .12, (.32 + .25 * i, -.25 + .23 * j, -.68), seg=12) for i in range(2) for j in range(4)]; s.box('altin', (.3, .3, .3), (.2, -.55, -.2)); s.cyl('beyaz', .06, .3, (.6, .7, -.15), seg=10); s.export('oceansat2')
@tip
def resourcesat2():                                                       # kule biçimli kamera yükü (LISS-3, LISS-4, AWiFS)
    s = S(1.1); _irs(s); s.cyl('altin', .5, .35, (0, 0, -.22), seg=8); s.box('buyuk_koyualtin', (1.0, .95, .75), (0, 0, -.75)); s.box('siyahmli', (.75, .8, .3), (0, 0, -1.25), (0, 0, 15)); [s.cyl('koyu', .1, .2, (x, y, -1.45), seg=16) for x, y in ((-.2, -.2), (.2, -.2), (.2, .2), (-.2, .2))]; s.cyl('beyaz', .16, .5, (.62, .2, -.6), (0, 90, 0), seg=16); s.box('ayna', (.03, .6, .5), (-.52, 0, -.75), bev=0); [s.cyl('koyu', .12, .15, (x, -.5, -.7), (90, 0, 0), seg=14) for x in (-.25, .25)]; s.rod('gri', (-.65, -.6, -.05), (-.65, -.65, -.55), .03); _hemi(s, .15, (-.65, -.65, -.65)); s.export('resourcesat2')
@tip
def eos04():                                                              # RISAT-1A: IRS gövdesi üstte, prizma yük bölmesi, 6 × 2 m C bandı anten
    s = S(1.2); s.box('altin', (1.3, 1.3, 1.1), (0, 0, 1.35)); _frust(s, 'altin', _rect(1.0, 2.6), _rect(1.2, 1.3), -.55, .8); s.cyl('altin', .38, .5, (-.62, 0, .1), (0, 90, 0), seg=24); s.box('gri', (1.0, 2.6, .1), (0, 0, -.6)); s.tube('gri', .5, .12, (0, 0, 1.95), seg=28); s.thruster((0, 0, 1.9), .08)
    for i in (-1, 0, 1): s.box('altin', (2.05, 1.94, .16), (0, i * 2.0, -.74)); [s.box('karbon', (.96, .94, .03), (x, i * 2.0 + y, -.835), bev=0) for x in (-.5, .5) for y in (-.48, .48)]
    [s.rod('altin', (x, d * 1.2, .0), (x, d * 2.6, -.66), .035) for x in (-.4, .4) for d in (1, -1)]; [s.rod('gri', (.5, y, 1.9), (.6, y, 2.4), .015) for y in (-.5, .5)]; s.rod('gri', (.6, .9, -.4), (1.2, .9, -1.0), .03); s.dish(.16, (1.2, .9, -1.05), (180, 0, 0))
    [_tri(s, 1.5, .65, 1.6, 1.4, d, .035) for d in (1, -1)]; s.wings(1.6, 4.2, 1.65, 1.4, segs=3, cs=.13, back='karbon'); s.export('eos04')
@tip
def eos06():                                                              # Oceansat-3: 1,4 m dönen saçılımölçer çanağı, iki kamera; üçer panelli kanatlar
    s = S(1.1); _irs(s); s.cyl('buyuk_koyualtin', .62, .8, (.25, .25, -.45), seg=6); s.cyl('koyu', .2, .3, (.1, .1, -.95), seg=18); s.cyl('koyu', .15, .25, (.5, .4, -.95), seg=18); s.cyl('gri', .18, .5, (-.35, -.45, -.3)); s.dish(.7, (-.45, -.8, -.95), (150, -10, 0)); s.box('siyahmli', (.4, .35, .5), (-.55, .5, -.3)); [s.cyl('beyaz', .05, .3, (x, .72, -.2), seg=10) for x in (-.1, .1)]; s.export('eos06')
def _ims2(s, wl=1.4, ww=1.0, z=.32):                                       # IMS-2 küçük gövdesi: yaklaşık 1 × 1 × 0,62 m
    s.box('altin', (1.0, 1.0, .62), (0, 0, z)); s.box('gri', (1.04, 1.04, .03), (0, 0, z - .32), bev=0); s.tube('metal', .4, .08, (0, 0, z + .35)); s.thruster((0, 0, z + .32), .05); [s.box('ayna', (.5, .02, .3), (0, d * .51, z), bev=0) for d in (1, -1)]; s.wings(ww, wl, .5, z, segs=2, yoke=.15, cs=.09, back='karbon')
@tip
def saral():                                                              # iki katlı kutu, nadire bakan eğik AltiKa çanağı
    s = S(.7); _ims2(s, 1.4)
    s.box('altin', (.98, .98, .6), (0, 0, -.33)); [s.box('gri', (.05, .4, .55), (x, -.25, -.85), (15, 0, 0)) for x in (-.32, .32)]; s.dish(.5, (0, -.25, -1.15), (155, 0, 0), feed=False); s.rod('gri', (0, .4, -.6), (0, .25, -1.35), .03); s.cyl('metal', .06, .14, (0, .25, -1.38), (-30, 0, 0)); s.cyl('beyaz', .08, .3, (.35, .42, -.75), seg=14); s.cyl('koyu', .07, .1, (-.3, .42, -.68), seg=12); s.cyl('anten', .055, .4, (-.42, .1, -.8), seg=10); [s.tracker((x, .5, .1), .06, (-90, x * 60, 0)) for x in (-.3, .3)]; s.export('saral')
@tip
def scatsat1():                                                           # yamuk yük bölmesi ve dönen 1 m saçılımölçer çanağı
    s = S(.7); _ims2(s, 1.4); _frust(s, 'gumus', _rect(.6, .55, 0, .15), _rect(.98, .98), -.85, 0); [s.box('koyu', (.02, .28, .25), (.44, .1 + y, -.3), (0, 12, 0), bev=0) for y in (-.16, .18)]; s.box('altin', (.7, .06, .75), (0, -.32, -.45), (-14, 0, 0), bev=0); s.cyl('gri', .18, .3, (0, -.45, -.55), (60, 0, 0)); s.dish(.55, (0, -.62, -.7), (140, 0, 0), m='gri'); [s.cyl('gri', .03, .12, (x, .3, -.92), seg=8) for x in (-.2, 0, .2)]; s.dish(.1, (.3, .55, .2), (-90, 0, 0)); s.export('scatsat1')
@tip
def hysis():                                                              # beyaz radyatörlü altın gövde, hiperspektral kameralar
    s = S(.7); s.box('altin', (1.05, 1.05, .7), (0, 0, .5)); s.box('buyuk_koyualtin', (1.0, 1.0, .8), (0, 0, -.27)); s.tube('metal', .45, .12, (0, 0, .9), seg=28); s.box('beyaz', (.6, .03, .45), (.1, -.52, -.15), bev=0); s.box('beyaz', (.35, .03, .3), (-.25, -.54, .5), bev=0); s.box('altin', (.45, .3, .35), (.2, -.55, .35)); [s.box('siyahmli', (.3, .45, .3), (x, .1, -.8)) for x in (-.25, .2)]; [s.box('cam', (.2, .3, .02), (x, .1, -.96), bev=0) for x in (-.25, .2)]; s.cyl('altin', .05, .3, (.4, -.4, -.8), seg=10); s.dish(.12, (.4, -.4, -.97), (180, 0, 0)); s.thruster((0, 0, .86), .05); [s.tracker((x, -.45, .85), .06, (40, 0, 0)) for x in (-.3, .3)]
    s.wings(1.05, 2.1, .53, .45, segs=2, yoke=.3, cs=.1, back='karbon'); s.export('hysis')
@tip
def emisat():                                                             # elektronik istihbarat: eğik yüzünde yuvarlak anten dizisi
    s = S(.7); s.box('altin', (1.1, 1.1, .75), (0, 0, .5)); _frust(s, 'buyuk_akmli', _rect(.8, .65, 0, .12), _rect(1.05, 1.0), -.95, .12); s.box('buyuk_koyualtin', (.95, .04, .95), (0, -.38, -.42), (-14, 0, 0), bev=0)
    with _at(s, (0, -.41, -.42), (-14, 0, 0)): [s.cyl('buyuk_krem', .085, .08, (x, -.03, z), (90, 0, 0), seg=16) for x, z in ((-.36, .33), (-.12, .33), (.12, .33), (.36, .33), (-.36, -.33), (-.12, -.33), (.36, .08), (.36, -.33), (-.36, 0))]
    s.box('gri', (.3, .2, .3), (-.2, -.62, .4)); s.cyl('ayna', .05, .45, (.25, -.7, .35), (90, 0, 0), seg=10); s.cyl('koyu', .06, .25, (.5, .4, .95), (0, 40, 0), seg=10); s.tube('metal', .4, .08, (0, 0, .9)); s.wings(1.1, 2.0, .55, .45, segs=2, yoke=.4, cs=.1, back='karbon'); s.export('emisat')
@tip
def xposat():                                                             # IMS-2 üzerinde POLIX ve XSPECT X ışını aletleri
    s = S(.7); s.box('altin', (1.1, 1.12, .62), (0, 0, -.2)); s.tube('metal', .45, .1, (0, 0, -.56), seg=28); s.thruster((0, 0, -.52), .05, (180, 0, 0)); s.box('altin', (.75, .7, .6), (.05, .05, .4)); s.box('altin', (.45, .4, .25), (.1, .05, .8)); s.box('koyu', (.26, .26, .05), (.1, .05, .94), bev=0); s.box('buyuk_koyualtin', (.3, .35, .35), (-.42, -.3, .28)); [s.cyl('koyu', .06, .1, (-.5 + .16 * i, -.3, .5), seg=12) for i in range(2)]; s.dish(.13, (.25, -.62, .15), (90, 0, 0)); s.box('beyaz', (.25, .03, .2), (-.2, -.575, -.1), bev=0); s.tracker((.45, .4, .15), .06, (0, 45, 0))
    s.wings(1.0, 1.35, .55, -.15, segs=2, yoke=.15, cs=.09, back='karbon'); s.export('xposat')
def _ribdish(s, R, c, rot, n=24, fd=.35, m='buyuk_ribag', rib='koyu'):       # kaburgalı açılır ağ çanak; ağız yerel +Z
    f = 2 * R * fd
    with _at(s, c, rot):
        s.dish(R, m=m, fd=fd, feed=False, seg=n, back='koyu')
        for i in range(n):
            a = 2 * math.pi * i / n; P_ = [(R * k * math.cos(a), R * k * math.sin(a), (R * k) ** 2 / 4 / f - .045 * R) for k in (.08, .55, 1.0)]; [s.rod(rib, p, q, R * .009, 4) for p, q in zip(P_, P_[1:])]
        [s.rod('koyu', (R * .2 * math.cos(a), R * .2 * math.sin(a), .03), (R * .05 * math.cos(a), R * .05 * math.sin(a), f), R * .012, 5) for a in (0, 2.09, 4.19)]; s.cyl('buyuk_krem', R * .1, R * .06, (0, 0, f), seg=12)
@tip
def risat2b():                                                            # TecSAR düzeni: altıgen altın gövde, kaburgalı 3,6 m çanak, üçer panelli kanatlar
    s = S(.9); s.cyl('altin', .62, 1.35, (0, 0, .75), (0, 0, 30), seg=6); s.cyl('buyuk_koyualtin', .5, .3, (0, 0, -.05), (0, 0, 30), seg=6); [_face(s, 'beyaz', a, .545, z, .42, h, .02) for a in (30, 90, 210, 270) for z, h in ((1.0, .7), (.35, .3))]; s.box('altin', (.15, .15, .2), (.3, .2, 1.5)); s.thruster((0, 0, 1.42), .05)
    _ribdish(s, 1.8, (0, 0, -.25), (180, 0, 0)); s.wings(1.05, 1.75, .6, .75, segs=3, yoke=.1, cs=.1, back='altin'); s.export('risat2b')
@tip
def astrosat():                                                           # zenitte teleskoplar: UVIT çifti, SXT, LAXPC kutuları, CZTI
    s = S(1.0); s.box('altin', (1.75, 1.65, 1.3)); s.box('gri', (1.8, 1.7, .05), (0, 0, .66), bev=0); s.tube('gri', .46, .12, (0, 0, -.7), seg=28)
    for x in (-.1, .32):
        s.cyl('altin', .21, .75, (x, .05, 1.05), seg=28); s.tube('koyu', .2, .12, (x, .05, 1.48), seg=28)
        with _at(s, (x, .27, 1.5), (-10, 0, 0)): s.box('koyu', (.34, .03, .5), (0, 0, .25), bev=.01); s.cyl('koyu', .17, .03, (0, 0, .5), (90, 0, 0), seg=20)
    s.cyl('gumus', .17, .8, (-.5, -.35, 1.08), seg=24); s.cyl('koyu', .19, .25, (-.5, -.35, 1.45), seg=24); [(s.box('altin', (.62, .42, .32), (x, y, .85)), s.box('koyu', (.6, .4, .28), (x, y, 1.15))) for x, y in ((.55, .6), (-.52, .55), (.55, -.45))]; s.box('beyaz', (.4, .35, .5), (.02, -.58, .92)); s.box('koyu', (.38, .33, .06), (.02, -.58, 1.2), bev=0)
    s.box('gri', (.5, .3, .35), (-.4, -.95, .25), (0, 0, 20)); s.cyl('koyu', .07, .3, (-.4, -1.05, .3), (0, 90, 0)); [s.thruster((x, -.6, -.68), .06, (160, 0, 0)) for x in (-.3, .3)]; s.dish(.13, (.5, -.5, -.8), (180, 0, 0))
    for d in (1, -1): s.rod('ayna', (d * .87, 0, .1), (d * 1.35, 0, .1), .06); s.box('ayna', (.07, 1.35, .08), (d * 1.35, 0, .1), bev=0)
    s.wings(1.4, 2.05, 1.42, .1, segs=2, cs=.12, back='karbon'); s.export('astrosat')

# ==== Japonya ====
def _jwing(s, w, l, x0, x1, z, segs, y=0, m='beyaz', **k):
    with _at(s, (0, y, 0)):
        [_tri(s, w, x0, x1, z, d, .035, m) for d in (1, -1)]; [s.rod(m, (d * x1, w * .1, z), (d * (x0 + x1) / 2, w * .2, z), .025) for d in (1, -1)]; s.wings(w, l, x1, z, segs=segs, cs=.17, back='karbon', **k)
@tip
def gosat():                                                              # 3,7 m gövde, önde TANSO-FTS, nadirde CAI; kafes kollu geniş kanatlar (13,7 m)
    s = S(1.3); s.box('siyahmli', (1.75, 2.1, 1.9), (0, .75, 0)); s.box('buyuk_koyualtin', (1.6, 1.5, 1.5), (0, -1.05, .25)); s.box('altin', (1.5, .7, .6), (0, -1.0, 1.15)); s.box('siyahmli', (.8, .7, .6), (.2, -1.1, -.75)); s.cyl('koyu', .25, .3, (.2, -1.1, -1.15), seg=20); s.box('gumus', (.5, .5, .4), (-.5, -.5, -.75)); s.box('beyaz', (1.4, 1.2, .04), (0, .9, -.98), bev=0); [s.box('gri', (.04, 1.6, 1.4), (d * .89, .8, 0), bev=0) for d in (1, -1)]; [s.cyl('anten', .06, .35, (x, y, -1.15), seg=10) for x, y in ((-.6, .3), (-.6, 1.4), (.6, 1.4))]; s.tube('gri', .6, .14, (0, 1.87, 0), (90, 0, 0), seg=28)
    _jwing(s, 2.1, 4.45, .88, 2.4, .2, 3, .5); s.export('gosat')
@tip
def gosat2():                                                             # daha uzun altın gövde (5,3 m), üç panelli kanatlar (16,5 m)
    s = S(1.4); s.box('buyuk_koyualtin', (2.0, 3.0, 1.9), (0, 1.0, 0)); s.box('altin', (1.8, 1.7, 1.4), (0, -1.35, .3)); s.box('altin', (1.4, .7, 1.0), (0, -2.35, .5)); s.box('siyahmli', (1.5, 1.6, .5), (0, .9, -1.15)); s.box('beyaz', (.5, .6, .7), (-.35, -2.5, -.35)); s.box('yansitici', (.4, .5, .5), (.45, -2.5, -.3)); [s.cyl('koyu', .14, .2, (x, -2.5, -.75), seg=16) for x in (-.35, .45)]; [s.box('gri', (.03, 1.8, 1.3), (d * 1.01, 1.2, 0), bev=0) for d in (1, -1)]; s.rod('gri', (.7, 1.9, -1.0), (.7, 1.9, -1.5), .04); s.dish(.2, (.7, 1.9, -1.52), (180, 0, 0)); s.tube('gri', .7, .14, (0, 2.55, 0), (90, 0, 0), seg=28)
    _jwing(s, 2.2, 5.5, 1.0, 2.75, .2, 3, .8); s.export('gosat2')
def _amsr(s, y, z, R=1.0, m='altin'):                                      # AMSR: dönen tambur, kafes ve 2 m eğik reflektör
    s.cyl(m, .55, .5, (0, y, z), seg=20); s.cyl('gri', .3, .2, (0, y, z + .33)); [s.rod('altin', (x, y - .3, z + .2), (x * 1.3, y - .95, z + 1.9), .035) for x in (-.4, .4)]; [s.rod('altin', (x, y + .35, z + .2), (x * 1.3, y - .85, z + 1.6), .035) for x in (-.4, .4)]; s.dish(R, (0, y - 1.05, z + 1.9), (-128, 0, 0), m='beyaz', fd=.45, feed=False, back='gri', seg=36); s.box('gri', (.5, .35, .4), (0, y - .55, z + .1)); [s.cyl('metal', .07, .2, (x, y - .7, z + .32), (35, 0, 0), r2=.11, seg=12) for x in (-.15, .15)]
@tip
def gosat_gw():                                                           # önde AMSR3 (2 m çanak), nadirde TANSO-3; üç panelli kanatlar
    s = S(1.4); s.box('altin', (2.0, 3.4, 2.0), (0, 1.0, 0)); s.box('altin', (1.7, 1.2, 1.6), (0, -1.2, -.1)); s.box('altin', (1.3, 1.2, .7), (0, .4, -1.3)); s.box('cam', (.5, .5, .04), (0, .4, -1.67), bev=0); [s.box('ayna', (.03, 1.0, 1.0), (d * 1.01, 1.6, .2), bev=0) for d in (1, -1)]; _amsr(s, -1.3, .95); s.tube('gri', .7, .14, (0, 2.75, 0), (90, 0, 0), seg=28); [s.box('siyahmli', (.4, .5, .3), (x, 2.0, -1.12)) for x in (-.5, .5)]
    _jwing(s, 1.9, 5.7, 1.0, 2.55, .2, 3, .9, m='altin'); s.export('gosat_gw')
@tip
def gcom_w():                                                             # Shizuku: sarı yalıtımlı gövde, önde 2 m AMSR2 çanağı, ikişer geniş panelli kanatlar (17,5 m)
    s = S(1.4); s.box('altin', (1.9, 2.4, 2.0), (0, 1.0, 0)); s.box('altin', (1.3, 1.4, 1.4), (0, -.85, .2)); [s.box('koyu', (.03, .7, 1.6), (d * .96, y, 0), bev=0) for d in (1, -1) for y in (.5, 1.5)]; s.box('koyu', (1.4, .7, .03), (0, 1.4, 1.02), bev=0); _amsr(s, -.95, 1.15); s.tube('gri', .7, .14, (0, 2.25, 0), (90, 0, 0), seg=28); s.dish(.2, (.6, .6, -1.25), (180, 0, 0)); s.rod('gri', (.6, .6, -1.0), (.6, .6, -1.2), .04)
    [s.rod('gri', (d * .95, .8, 0), (d * 3.0, .8, 0), .06) for d in (1, -1)]; _jwing(s, 2.4, 4.4, 3.0, 4.35, 0, 2, .8); s.export('gcom_w')
@tip
def gcom_c():                                                             # Shikisai: turuncu yalıtımlı gövde, önde SGLI alet kutuları
    s = S(1.4); s.box('bakir', (1.9, 2.4, 1.9), (0, 1.0, 0)); s.box('bakir', (1.5, 1.4, 1.5), (0, -.9, .1)); s.box('altin', (.75, .9, .85), (.45, -1.5, .2)); s.box('koyu', (.6, .6, .35), (-.4, -1.5, .75)); s.box('siyahmli', (.6, .5, .5), (-.35, -1.2, -.75)); s.cyl('koyu', .15, .25, (.45, -1.5, -.35), seg=16); [s.box('beyaz', (.03, .4, .3), (-.96, y, z), bev=0) for y in (.3, .9) for z in (-.4, .1, .55)]; s.box('gri', (.03, .5, 1.2), (.96, 1.0, 0), bev=0); s.lathe('gri', [(.85, 2.2), (.65, 2.55), (.6, 2.55), (.8, 2.2)], rot=(-90, 0, 0), seg=28); s.dish(.2, (.6, .8, -1.2), (180, 0, 0)); s.rod('gri', (.6, .8, -.9), (.6, .8, -1.15), .04)
    [s.rod('gri', (d * .95, .8, 0), (d * 2.7, .8, 0), .06) for d in (1, -1)]; _jwing(s, 2.4, 4.2, 2.7, 4.0, 0, 2, .8); s.export('gcom_c')
@tip
def alos2():                                                              # Daichi-2: 9,9 × 2,9 m L bandı anten, üstünde altın gövde
    s = S(1.5); s.box('buyuk_koyualtin', (1.9, 3.6, 1.7), (0, -.2, .75)); s.box('siyahmli', (2.0, .9, 2.0), (0, 1.9, .5)); s.box('buyuk_koyualtin', (1.4, 1.2, 1.2), (0, -2.4, .9)); _sar(s, 9.9, 2.9, (0, 0, -.75), 10, 4, 'anten', 'gri', .14); s.box('altin', (1.4, 3.6, .5), (0, 0, -.4))
    for d in (1, -1): [s.rod('gri', (x, d * 1.9, .3), (x, d * 3.7, -.66), .045) for x in (-.8, .8)]
    [s.cyl('koyu', .1, .35, (x, y, 1.75), seg=12) for x in (-.5, .5) for y in (-1.6, -.9, -.2)]; s.sphere('beyaz', .18, (-.7, 1.9, 1.65), 14); s.dish(.2, (1.2, 2.4, -1.2), (180, 0, 0)); s.rod('gri', (1.0, 2.2, -.3), (1.2, 2.4, -1.15), .04)
    _jwing(s, 2.6, 5.7, 1.0, 2.55, .6, 3, 1.7, m='altin'); s.export('alos2')
@tip
def alos4():                                                              # Daichi-4: dik uzun gövde (6,4 m), 10 × 3,6 m PALSAR-3 anteni, beşer panelli kanatlar (20 m), SPAISE3 anteni
    s = S(1.6); _frust(s, 'altin', _rect(1.5, 1.6), _rect(2.1, 2.2), -1.9, 1.1); s.box('altin', (2.1, 2.2, 1.7), (0, 0, 1.95)); s.box('siyahmli', (.04, 1.8, 1.4), (-1.06, 0, 1.95), bev=0); _sar(s, 10, 3.6, (0, 0, -2.1), 10, 4, 'buyuk_krem', 'altin', .16)
    for d in (1, -1): [s.rod('altin', (x, d * .85, -.4), (x, d * 3.4, -2.0), .05) for x in (-.5, .5)]
    s.cyl('gri', .5, .2, (0, 0, 2.9), seg=24); s.sphere('beyaz', .2, (.6, -.6, 2.95), 14); s.box('koyu', (.35, .35, .4), (-.6, .6, 3.0)); s.rod('koyu', (.75, .6, -1.4), (3.6, 1.6, -1.4), .04); [s.rod('koyu', (1.6 + .45 * i, .9 + .16 * i - .35, -1.4), (1.6 + .45 * i, .9 + .16 * i + .35, -1.4), .025, 4) for i in range(5)]; s.dish(.22, (-.9, -.8, -2.6), (180, 0, 0)); s.rod('gri', (-.6, -.7, -1.7), (-.9, -.8, -2.55), .04)
    _jwing(s, 2.4, 7.2, 1.05, 2.75, 1.6, 5, 0, m='altin'); s.export('alos4')
def _nextar_wings(s, z, x0=.75, ln=1.0, W=2.7, n=3):                         # NEXTAR: gövdenin iki yanında uçuş boyunca dizilmiş paneller
    for d in (1, -1):
        s.rod('gri', (d * .4, 0, z), (d * (x0 + .1), 0, z), .035); s.box('gri', (.05, W, .04), (d * (x0 + .02), 0, z - .02), bev=0)
        for i in range(n): y = ((i + .5) / n - .5) * W; s.box('karbon', (ln, W / n - .05, .025), (d * (x0 + ln / 2), y, z), bev=0); [s.box('hucre', (ln * .47, W / n - .09, .01), (d * (x0 + ln * (.26 + .48 * j)), y, z + .018), bev=0, uv=6) for j in range(2)]
@tip
def asnaro1():
    s = S(.8); s.box('altin', (.95, .95, .95), (0, 0, .85)); s.cyl('altin', .5, .25, (0, 0, 1.42), seg=28); s.cyl('ayna', .42, .03, (0, 0, 1.56), seg=28); s.cyl('altin', .55, 1.1, (0, 0, -.15), seg=28); s.tube('altin', .55, .5, (0, 0, -.9), seg=32); s.lathe('altin', [(.55, -1.1), (.66, -1.2), (.66, -1.28), (.5, -1.28), (.5, -1.1)], seg=32); s.cyl('cam', .5, .02, (0, 0, -.75), seg=28); s.cyl('koyu', .12, .08, (0, 0, -1.0)); s.box('altin', (.3, .25, .5), (.5, -.35, -.2)); s.cyl('koyu', .09, .1, (.2, -.56, 0), (90, 0, 0)); _nextar_wings(s, 1.15); s.export('asnaro1')
@tip
def asnaro2():                                                            # aynı gövde, nadirde 2,6 m eğik X bandı radar çanağı
    s = S(.8); s.box('siyahmli', (.95, .95, 1.05), (0, 0, .95)); s.box('altin', (.97, .97, .95), (0, 0, -.05)); s.tube('gri', .42, .1, (0, 0, 1.52)); _nextar_wings(s, 1.35); s.cyl('beyaz', .13, .06, (0, -.52, .85), (90, 0, 0)); s.cyl('koyu', .09, .25, (-.5, -.3, .5), (0, -60, 0), r2=.13, seg=14); [s.cyl('beyaz', .05, .08, (x, -.5, 1.2), (90, 0, 0), seg=10) for x in (-.3, .3)]
    s.dish(1.3, (0, 0, -.62), (168, 0, 0), m='beyaz', fd=.42, feed=False, back='gri', seg=36); [s.rod('beyaz', (.28 * math.cos(a), .28 * math.sin(a), -.65), (.07 * math.cos(a), .07 * math.sin(a), -1.6), .018) for a in (0, 1.57, 3.14, 4.71)]; s.cyl('gri', .06, .5, (0, 0, -.9)); s.cyl('beyaz', .12, .12, (0, 0, -1.62)); s.export('asnaro2')
@tip
def servis2():                                                            # deney uydusu: kutu gövde, uzun kanatlar
    s = S(1.0); s.box('altin', (1.5, 1.45, 1.3), (0, 0, .4)); s.box('siyahmli', (1.45, 1.4, .8), (0, 0, -.68)); [s.box('ayna', (1.1, .03, 1.4), (0, d * .74, 0), bev=0) for d in (1, -1)]; [s.box('gri', (.35, .35, .2), (x, y, -1.15)) for x in (-.4, .3) for y in (-.35, .35)]; s.cyl('anten', .08, .3, (0, 0, -1.2), seg=12); s.tube('gri', .5, .12, (0, 0, 1.1), seg=28); s.thruster((0, 0, 1.05), .08); s.tracker((.5, -.4, 1.05), .07, (30, 0, 0)); s.wings(1.3, 3.5, .75, .3, segs=3, yoke=.85, cs=.13); s.export('servis2')
@tip
def arase():                                                              # ERG: dönen gövde, dört yönde ikişer panel, iki ölçüm direği; tel antenler (4 × 15 m) kısaltılmış
    s = S(.9); s.prism('siyahmli', _ngon(8, .82, 22.5), 1.7, (0, 0, -.05)); s.cyl('buyuk_akmli', .72, .08, (0, 0, .85), seg=32); s.cyl('metal', .25, .1, (0, 0, .92)); [s.box('gri', (.18, .12, .06), (.52 * math.cos(a), .52 * math.sin(a), .91), (0, 0, math.degrees(a))) for a in np.arange(0, 6.2, .785)]; [s.cyl('koyu', .16, .3, (.8 * math.cos(a), .8 * math.sin(a), z), (0, 90, math.degrees(a)), seg=16) for a, z in ((.785, .3), (.785, -.4), (2.356, 0), (3.927, .2), (5.498, -.3))]; s.tube('gri', .5, .1, (0, 0, -.95), seg=28)
    _rad(s, 4, .76, .7, .8, 1.75, 2, 0, 0, yoke=.75, cs=.1, back='karbon'); [s.rod('gri', (d * .55, d * .55, -.6), (d * 3.9, d * 3.9, -.6), .03) for d in (1, -1)]; [s.box('gri', (.12, .12, .14), (d * 3.92, d * 3.92, -.6)) for d in (1, -1)]; [s.rod('metal', (.6 * math.cos(a), .6 * math.sin(a), -.2), (4.2 * math.cos(a), 4.2 * math.sin(a), -.2), .006, 4) for a in (2.0, 2.71, 5.14, 5.85)]; s.export('arase')
@tip
def xrism():                                                              # Astro-H düzeni, uzayan odak direği yok: sekizgen gövde, sabit optik tezgâh, üstte ayna kovanları
    s = S(1.4)
    with _at(s, rot=(90, 0, 0)):
        s.prism('altin', _ngon(8, 1.35, 22.5), 2.6, (0, 0, -2.0)); [_face(s, 'karbon', a, 1.26, -2.0, .95, 2.1, .06) for a in (0, 45, 135, 180, 225, 315)]; _frust(s, 'altin', _ngon(8, 1.35, 22.5), _ngon(8, 1.0, 22.5), -.7, .3); s.cyl('altin', .98, 2.6, (0, 0, 1.6), seg=32); s.box('altin', (2.1, 1.5, .25), (0, 0, 2.95)); s.cyl('gri', .8, .15, (0, 0, -3.4), seg=28)
        for x in (-.45, .45): s.cyl('gumus', .32, .75, (x, 0, 3.35), seg=24); s.tube('koyu', .34, .3, (x, 0, 3.8), seg=24); s.cyl('cam', .3, .02, (x, 0, 3.72)); s.cyl('koyu', .1, .6, (x, .55, 3.2), seg=14)
    with _at(s, (0, 1.2, 0), (90, 0, 0)): s.wings(2.1, 2.85, 1.25, 0, segs=3, yoke=.5, cs=.16, back='karbon')
    s.export('xrism')

# ==== Kore, Avrupa dışsatımı, Türkiye, Pakistan, Singapur ====
def _spider(s, r, z, n=3):                                                 # ikincil ayna ve kolları
    s.cyl('koyu', r * .26, .06, (0, 0, z), seg=14); [s.rod('koyu', (0, 0, z), (r * .97 * math.cos(a), r * .97 * math.sin(a), z), r * .03, 5) for a in np.arange(0, 6.28, 2 * math.pi / n)]
def _tel(s, m, prof, r, z, n=3, seg=36):                                    # dış profili verilen teleskop + mercek + ikincil ayna
    s.lathe(m, prof, seg=seg); s.cyl('cam', r, .02, (0, 0, z + .35), seg=28); _spider(s, r, z, n)
@tip
def cas500():                                                             # altın kutu gövde, altta destekli koyu teleskop, zenit halkasında çapraz dört panel
    s = S(.8); s.prism('altin', [(-.75, -.45), (-.45, -.75), (.45, -.75), (.75, -.45), (.75, .45), (.45, .75), (-.45, .75), (-.75, .45)], 1.25, (0, 0, .4)); s.tube('altin', .55, .25, (0, 0, 1.12), seg=32); s.cyl('koyu', .5, .03, (0, 0, 1.05)); s.thruster((0, 0, 1.05), .08)
    [s.box('buyuk_krem', (.45, .02, .4), (x, d * .76, .5), bev=0) for x in (-.22,) for d in (1, -1)]; [s.box('koyu', (.35, .02, .3), (.25, d * .76, .6), bev=0) for d in (1, -1)]; s.box('altin', (1.1, 1.1, .3), (0, 0, -.35)); _tel(s, 'koyu', [(.42, -.4), (.42, -1.35), (.46, -1.35), (.46, -1.42), (.38, -1.42), (.36, -.5)], .38, -1.15)
    [s.rod('altin', (.55 * math.cos(a), .55 * math.sin(a), -.45), (.44 * math.cos(a + .5), .44 * math.sin(a + .5), -1.3), .022) for a in np.arange(0, 6.2, 1.047)]; s.cyl('beyaz', .07, .15, (.62, -.5, -.35)); [s.tracker((x, .5, -.35), .06, (150, 0, 0)) for x in (-.5, .5)]
    _rad(s, 4, .62, .98, .72, 1.6, 1, 45, 0, .6, yoke=.08, cs=.1, back='beyaz'); s.export('cas500')
@tip
def korsat():                                                             # 425 radarı: altıgen gövde, 5 m sınıfı açılır çanak ve üç panel (resim bulunamadı)
    s = S(.9); s.prism('altin', _ngon(6, .85, 0), 1.7, (0, 0, .7)); s.tube('gri', .55, .15, (0, 0, 1.62), seg=32); s.thruster((0, 0, 1.56), .08); [_face(s, 'buyuk_krem', a, .745, .8, .55, .8, .02) for a in (30, 150, 270)]; _ribdish(s, 2.45, (0, 0, -.3), (180, 0, 0), 24, .38); s.cyl('gri', .5, .25, (0, 0, -.2)); s.dish(.16, (.75, -.5, -.05), (180, 0, 0)); s.rod('gri', (.6, -.4, .1), (.75, -.5, -.02), .03)
    _rad(s, 3, .74, 1.05, 1.35, 2.35, 2, 90, 0, .8, yoke=.1, cs=.11); s.export('korsat')
@tip
def kompsat2():                                                           # altıgen gövde, yüzlerinde hücre, iki yanda üçer panelli kanat
    s = S(.9); s.prism('altin', _ngon(6, .95, 0), 1.8, (0, 0, .25)); [_face(s, 'hucre', a, .83, z, .72, .78, .02) for a in (30, 90, 150) for z in (-.18, .68)]; [_face(s, 'buyuk_krem', a, .83, .3, .6, 1.0, .02) for a in (210, 330)]; s.cyl('gri', .75, .1, (0, 0, 1.2), seg=6, rot=(0, 0, 30)); s.tube('metal', .5, .1, (0, 0, 1.28), seg=28); s.box('altin', (.9, .8, .3), (0, 0, -.8)); s.tube('altin', .36, .35, (.1, 0, -1.1), seg=28); s.cyl('cam', .32, .02, (.1, 0, -1.02)); [s.box('beyaz', (.16, .16, .03), (d * .62, -.55, -.95), (30, 0, 0)) for d in (1, -1)]; s.dish(.13, (-.45, .4, -1.0), (180, 0, 0)); [s.rod('gri', (d * .9, 0, .35), (d * 1.15, 0, .35), .05) for d in (1, -1)]
    s.wings(1.5, 2.2, 1.12, .35, segs=3, yoke=.1, cs=.1); s.export('kompsat2')
@tip
def kompsat3():                                                           # altın yalıtımlı altıgen gövde + teleskop bölmesi, 120° aralıklı üç büyük panel
    s = S(1.0); s.prism('altin', _ngon(6, 1.0, 0), 1.2, (0, 0, .95)); _frust(s, 'altin', _ngon(12, .72, 0), _ngon(12, .92, 0), -.75, .35); s.tube('altin', .74, .2, (0, 0, -.85), seg=36); _tel(s, 'koyu', [(.55, -.75), (.55, -1.35), (.5, -1.35), (.5, -.75)], .5, -1.2); s.tube('altin', .62, .25, (0, 0, 1.65), seg=32); s.cyl('koyu', .57, .03, (0, 0, 1.6)); s.thruster((0, 0, 1.6), .09); [_face(s, 'buyuk_krem', a, .875, z, .4, .4, .02, o) for a in (90, 330) for z in (.7, 1.2) for o in (-.22, .22)]; [_face(s, 'koyu', a, .875, .95, .55, .6, .02) for a in (30, 210)]
    [s.tracker((.5 * math.cos(a), .5 * math.sin(a), 1.6), .08, (30, 0, math.degrees(a) + 90)) for a in (.5, 2.6)]; s.rod('gri', (.6, -.5, -.6), (.75, -.62, -1.2), .035); s.dish(.13, (.75, -.62, -1.25), (180, 0, 0)); s.cyl('beyaz', .07, .12, (-.62, -.4, -.95))
    _rad(s, 3, .85, 1.15, 1.45, 2.85, 1, 90, 0, .9, yoke=.12, cs=.11, back='beyaz'); s.export('kompsat3')
@tip
def kompsat5():                                                           # uzun altın gövde, altında düz X bandı radar anteni, dörder panelli iki kanat, dişli veri anteni
    s = S(1.0); s.prism('altin', _ngon(6, .85, 0), 2.7, (0, 0, .75)); [_face(s, 'buyuk_krem', 270, .745, z, .6, .5, .02) for z in (1.6, 1.05)]; [_face(s, 'koyu', a, .745, .1, .5, .5, .02) for a in (210, 330)]; s.tube('metal', .5, .1, (0, 0, 2.15), seg=28); [s.tracker((x, .3, 2.05), .08, (-30, 0, 0)) for x in (-.4, .4)]; s.box('koyu', (.8, .8, .25), (0, 0, -.7)); _sar(s, 3.9, 1.1, (0, 0, -.95), 8, 2, 'beyaz', 'gri', .16)
    s.rod('gri', (.5, -.7, -.45), (.75, -1.35, -.35), .04); s.cyl('koyu', .3, .05, (.78, -1.45, -.3), (70, 0, 0), seg=20)
    with _at(s, (.78, -1.45, -.3), (70, 0, 0)): [s.box('gri', (.09, .03, .05), (.34 * math.cos(a), .34 * math.sin(a), 0), (0, 0, math.degrees(a)), bev=0) for a in np.arange(0, 6.28, .3927)]
    [s.rod('gri', (d * .8, 0, 1.6), (d * .98, 0, 1.6), .06) for d in (1, -1)]; s.wings(1.25, 2.55, .95, 1.6, segs=4, yoke=.06, cs=.1); s.export('kompsat5')
@tip
def kompsat7():                                                           # açık renkli uzun altıgen gövde, altın halka ve zenit bölmesi, köşelere bakan üç panel
    s = S(1.0); s.prism('buyuk_krem', _ngon(6, 1.12, 0), 2.6, (0, 0, .1)); [_face(s, 'altin', a, .972, z, 1.0, .12, .03) for a in (30, 90, 150, 210, 270, 330) for z in (1.36, -1.15)]; [_face(s, 'altin', a, .972, .2, .35, .8, .03) for a in (30, 210)]; [_face(s, 'koyu', a, .972, .6, .3, .4, .03) for a in (90, 270)]; s.tube('altin', .8, .3, (0, 0, 1.5), seg=36, th=.05); s.cyl('altin', .74, .03, (0, 0, 1.44), seg=32); [s.box('metal', (.25, .2, .15), (.42 * math.cos(a), .42 * math.sin(a), 1.52), (0, 0, math.degrees(a))) for a in np.arange(0, 6.2, 1.047)]; s.thruster((0, 0, 1.45), .1)
    s.cyl('altin', .8, .5, (0, 0, -1.4), r2=.95, seg=36); _tel(s, 'altin', [(.72, -1.6), (.72, -2.5), (.78, -2.6), (.66, -2.6), (.66, -1.7)], .66, -2.35); s.dish(.15, (.95, -.6, -1.55), (180, 0, 0)); s.rod('gri', (.85, -.5, -1.2), (.95, -.6, -1.5), .035)
    _rad(s, 3, .97, 1.2, 1.35, 2.75, 1, 90, 0, .9, yoke=.12, cs=.12, cell='hucre_koyu', back='altin')
    for i in range(3):
        with _at(s, rot=(0, 0, 90 + 120 * i)): [s.box('altin', (.16, .16, .03), (1.35 + .8 * j, y, 1.36), bev=0) for j in range(4) for y in ((-.3, .35)[j % 2],)]
    s.export('kompsat7')
@tip
def spaceeye_t():                                                         # bakır yalıtımlı silindir teleskop, üstte ayna yüzlü bölme, X düzeninde dört gri panel
    s = S(.9); s.cyl('buyuk_bakirfolyo', .62, 1.5, (0, 0, -.35), seg=32); s.prism('buyuk_bakirfolyo', _ngon(8, .85, 22.5), .5, (0, 0, .55)); s.prism('ayna', _ngon(8, .62, 22.5), .6, (0, 0, 1.1)); s.tube('gri', .5, .1, (0, 0, 1.45), seg=28); _tel(s, 'buyuk_bakirfolyo', [(.62, -1.1), (.62, -1.75), (.7, -1.82), (.7, -1.9), (.56, -1.9), (.56, -1.1)], .56, -1.6); [s.tracker((x, -.6, .85), .1, (70, 0, 0)) for x in (-.3, .05)]; s.cyl('koyu', .1, .2, (.35, -.75, .6), (90, 0, 0)); s.box('buyuk_bakirfolyo', (.35, .3, .5), (-.5, -.55, .1))
    for a in (30, 150, 210, 330):
        with _at(s, rot=(0, 0, a)): s.array(.8, 3.1, (.62, 0, 1.2), segs=2, yoke=.15, cell='hucre_koyu', cs=.1, back='gumus'); [s.box('gri', (.03, .7, .02), (1.1 + .75 * j, 0, 1.225), bev=0) for j in range(4)]
    s.export('spaceeye_t')
MATS['buyuk_bakirfolyo'] = ((0.72, 0.30, 0.16), 0.85, 0.32, 'foil')
@tip
def perusat1():                                                           # AstroBus-S: siyah-altın folyolu gövde, gümüş teleskop ağzı, eğik iki panel
    s = S(.7); s.prism('buyuk_koyualtin', [(-.5, -.35), (-.3, -.5), (.3, -.5), (.5, -.35), (.5, .5), (-.5, .5)], 1.3, (0, 0, .15)); s.box('altin', (.35, .4, .25), (0, 0, .9)); s.box('koyu', (.25, .3, .05), (0, 0, 1.03)); s.cyl('buyuk_akmli', .34, .25, (0, 0, -.6), r2=.38, seg=32); s.tube('gumus', .32, .4, (0, 0, -.75), seg=36); s.cyl('cam', .29, .02, (0, 0, -.7), seg=28); s.cyl('koyu', .08, .05, (0, 0, -.88)); [s.box('koyu', (.58, .02, .03), (0, 0, -.88), (0, 0, a), bev=0) for a in (0, 90)]; [s.dish(.09, (x, -.42, -.62), (180, 0, 0)) for x in (-.38, .38)]; s.sphere('beyaz', .06, (.0, -.42, -.6), 12); s.box('ayna', (.5, .02, .7), (0, -.505, .2), bev=0); [s.rod('metal', (d * .5, -.1, .1), (d * 1.0, -.1, .55), .012) for d in (1, -1)]
    s.wings(1.0, 1.6, .5, .6, segs=1, yoke=.12, cs=.09); s.export('perusat1')
@tip
def theos2():                                                             # altın gövde, zenitte beyaz büyük halka, iki tek parça panel
    s = S(.7); s.box('altin', (.95, .95, 1.2), (0, 0, -.05)); [s.box('koyu', (.4, .02, .3), (x, -.485, z), bev=0) for x, z in ((-.2, .3), (.2, -.15))]; s.box('koyu', (.02, .5, .35), (.485, 0, .2), bev=0); s.tube('beyaz', .5, .16, (0, 0, .63), seg=40, th=.06); s.cyl('buyuk_krem', .47, .03, (0, 0, .6), seg=32); [s.rod('gri', (0, 0, .6), (.35 * math.cos(a), .35 * math.sin(a), .66), .012, 5) for a in (.4, 2.5, 4.6)]; s.tube('gumus', .33, .35, (0, 0, -.8), seg=32); s.cyl('cam', .3, .02, (0, 0, -.72)); s.cyl('koyu', .08, .05, (0, 0, -.92)); [s.rod('beyaz', (d * .45, y, .62), (d * .66, y, .7), .02) for d in (1, -1) for y in (-.3, .3)]; s.dish(.1, (.38, -.38, -.7), (180, 0, 0))
    s.wings(.95, 1.4, .48, .6, segs=1, yoke=.14, cs=.09); s.export('theos2')
@tip
def prsc_s1():                                                            # küçük gözlem uydusu; resim bulunamadı, GCAT kutu + iki panel
    s = S(.7); s.box('altin', (.95, .95, .95), (0, 0, .05)); s.box('ayna', (.6, .02, .6), (0, -.485, .1), bev=0); s.tube('koyu', .28, .35, (0, 0, -.55), seg=28); s.cyl('cam', .25, .02, (0, 0, -.48)); s.tube('metal', .35, .08, (0, 0, .57)); s.dish(.12, (.33, -.33, -.55), (180, 0, 0)); [s.tracker((x, .3, .52), .06, (-30, 0, 0)) for x in (-.25, .25)]; s.wings(.9, 1.4, .47, .1, segs=2, yoke=.13, cs=.09); s.export('prsc_s1')
@tip
def prsc_eo3():                                                           # kamera uydusu; resim bulunamadı, GCAT kutu + iki uzun panel
    s = S(.9); s.box('altin', (1.35, 1.35, 1.2), (0, 0, .35)); s.tube('metal', .45, .1, (0, 0, 1.0), seg=28); s.thruster((0, 0, .95), .07); s.box('buyuk_koyualtin', (1.0, 1.0, .3), (0, 0, -.4)); _scope(s, .4, .55, (0, 0, -.52)); [s.box('ayna', (.8, .02, .7), (0, d * .685, .35), bev=0) for d in (1, -1)]; s.dish(.15, (.55, -.5, -.45), (180, 0, 0)); [s.tracker((x, .4, .95), .07, (-30, 0, 0)) for x in (-.4, .4)]; s.wings(1.2, 2.9, .67, .45, segs=2, yoke=.4, cs=.11); s.export('prsc_eo3')
@tip
def ds_eo():                                                              # DS-EO: 2 m sınıfı gövde, kapalı teleskop; resim bulunamadı
    s = S(.7); s.prism('altin', _ngon(6, .55, 0), 1.0, (0, 0, .35)); [_face(s, 'buyuk_krem', a, .48, .35, .35, .6, .02) for a in (30, 90, 150, 210, 270, 330)]; s.cyl('buyuk_akmli', .42, .6, (0, 0, -.45), seg=28); _scope(s, .4, .4, (0, 0, -.7)); s.tube('metal', .32, .08, (0, 0, .9)); s.wings(.95, .55, .46, .8, segs=1, yoke=.05, cs=.08); s.export('ds_eo')
@tip
def ds_sar():                                                             # DS-SAR: TecSAR benzeri küçük radar uydusu; resim bulunamadı
    s = S(.7); s.prism('altin', _ngon(6, .5, 0), 1.0, (0, 0, .5)); [_face(s, 'beyaz', a, .435, .55, .32, .55, .02) for a in (90, 210, 330)]; s.cyl('koyu', .3, .15, (0, 0, -.05)); _ribdish(s, 1.0, (0, 0, -.15), (180, 0, 0), 20); s.tube('metal', .3, .08, (0, 0, 1.05)); s.wings(.85, .55, .43, .85, segs=1, yoke=.05, cs=.08); s.export('ds_sar')
@tip
def teleos2():                                                            # altın altıgen gövde, büyük siyah radar çanağı, iki yanda V düzeninde dört dar panel
    s = S(.8); s.prism('altin', _ngon(6, .62, 0), 1.35, (0, 0, .75)); [_face(s, 'koyu', a, .54, z, .3, .04, .02) for a in (30, 90, 150, 210, 270, 330) for z in (.45, 1.05)]; s.tube('metal', .4, .08, (0, 0, 1.46)); s.cyl('koyu', .4, .15, (0, 0, .02)); s.dish(1.5, (0, 0, -.1), (180, 0, 0), m='koyu', fd=.33, feed=False, back='karbon', seg=44); [s.rod('gri', (.75 * math.cos(a), .75 * math.sin(a), -.24), (.06 * math.cos(a), .06 * math.sin(a), -1.05), .016) for a in (.785, 2.356, 3.927, 5.498)]; s.box('gri', (.2, .2, .1), (0, 0, -1.08))
    for d in (0, 180):
        for a in (-24, 24):
            with _at(s, rot=(0, 0, d + a)): s.array(.55, 1.5, (.5, 0, 1.3), segs=1, yoke=.12, cs=.08, back='gri')
    s.export('teleos2')
@tip
def theos():                                                              # THEOS: sarı yalıtımlı altıgen gövde, iki kamera, zenitte tek sekizgen panel
    s = S(.9); s.prism('altin', _ngon(6, 1.0, 0), 1.5, (0, 0, -.1)); [_face(s, 'buyuk_krem', a, .87, -.2, .5, .5, .02) for a in (30, 150, 270)]; s.cyl('altin', .35, 1.5, (-.45, -.75, -.1), seg=20); s.box('altin', (.7, .5, .9), (.4, -.75, -.4)); s.tube('altin', .42, .35, (.25, .2, -1.0), seg=32); s.cyl('cam', .38, .02, (.25, .2, -.95), seg=28); s.tube('altin', .22, .3, (-.45, .1, -1.0), seg=24); s.cyl('cam', .2, .02, (-.45, .1, -.95)); s.box('koyu', (.3, .2, .02), (-.45, -.5, -.86), bev=0); s.dish(.14, (.65, -.4, -1.05), (180, 0, 0)); s.cyl('metal', .5, .1, (0, 0, .7), seg=28)
    pts = [(-1.5, -.45), (-.95, -1.1), (.95, -1.1), (1.5, -.45), (1.5, .45), (.95, 1.1), (-.95, 1.1), (-1.5, .45)]; s.prism('karbon', pts, .05, (0, 0, .95)); [s.box('hucre', (.92, w, .012), (x, 0, .985), bev=0, uv=6) for x, w in ((-.48, 2.1), (.48, 2.1))]; [s.box('hucre', (.42, 1.15, .012), (x, 0, .985), bev=0, uv=6) for x in (-1.2, 1.2)]; [s.rod('metal', (x, y, .65), (x * 1.6, y * 1.6, .93), .025) for x in (-.5, .5) for y in (-.45, .45)]; s.export('theos')
@tip
def kazeosat1():                                                          # altıgen gövde, zenit köşelerinde üç panel (SPOT 6 ailesi)
    s = S(1.0); s.prism('altin', _ngon(6, 1.05, 0), 2.1, (0, 0, .15)); [_face(s, 'buyuk_krem', a, .91, z, .8, .85, .02) for a in (30, 90, 210, 270) for z in (-.3, .68)]; [_face(s, 'koyu', a, .91, .2, .5, 1.1, .02) for a in (150, 330)]; s.cyl('altin', .95, .12, (0, 0, 1.25), (0, 0, 30), seg=6); s.tube('gri', .6, .12, (0, 0, 1.36), seg=32); s.thruster((0, 0, 1.3), .08); s.cyl('altin', .75, .35, (0, 0, -1.05), r2=.9, seg=32); _tel(s, 'koyu', [(.5, -1.2), (.5, -1.65), (.46, -1.65), (.46, -1.2)], .46, -1.5); s.tracker((.55, .4, 1.25), .08, (-35, 30, 0)); s.tracker((-.55, .4, 1.25), .08, (-35, -30, 0)); s.dish(.13, (.7, -.45, -1.15), (180, 0, 0))
    _rad(s, 3, .92, 1.3, 1.15, 3.1, 2, 90, 8, .8, yoke=.12, cs=.12); s.export('kazeosat1')

# ---- Türkiye ----
@tip
def gokturk2():                                                           # turuncu yalıtımlı altıgen gövde, zenitte ayırma halkası, üç kenarda birer panel, tel antenler
    s = S(.8); s.prism('bakir', _ngon(6, .82, 0), 1.1, (0, 0, .1)); s.prism('bakir', _ngon(6, .84, 0), .05, (0, 0, .68)); s.tube('metal', .42, .2, (0, 0, .8), seg=36, th=.08); s.cyl('gri', .38, .03, (0, 0, .73), seg=28); [s.box('koyu', (.14, .1, .1), (.62 * math.cos(a), .62 * math.sin(a), .74), (0, 0, math.degrees(a))) for a in np.arange(.52, 6.6, 1.047)]; [s.cyl('metal', .04, .07, (.6 * math.cos(a), .6 * math.sin(a), .74), seg=8) for a in np.arange(0, 6.2, 1.047)]
    [_face(s, 'hucre_koyu', a, .72, .1, .6, .8, .02) for a in (30, 150, 270)]; [s.rod('koyu', (.7 * math.cos(a), .7 * math.sin(a), .7), (.95 * math.cos(a), .95 * math.sin(a), 1.35), .008, 4) for a in (.0, 2.09, 4.19)]; [s.rod('koyu', (.65 * math.cos(a), .65 * math.sin(a), -.45), (.8 * math.cos(a), .8 * math.sin(a), -.95), .008, 4) for a in (1.05, 3.14, 5.24)]
    s.tube('bakir', .36, .35, (0, 0, -.6), seg=32); s.cyl('cam', .33, .02, (0, 0, -.55), seg=28); s.cyl('koyu', .09, .05, (0, 0, -.72)); s.box('koyu', (.25, .25, .15), (.45, .3, -.5)); s.dish(.11, (-.45, -.35, -.55), (180, 0, 0)); _face(s, 'beyaz', 330, .72, .0, .25, .3, .02)
    _rad(s, 3, .74, .95, .66, 1.7, 1, 30, 0, .5, yoke=.1, cs=.1, back='karbon'); s.export('gokturk2')
@tip
def gokturk1():                                                           # koyu altın gövde, aşağı uzanan teleskop, zenit halkasının yanında köşeleri kesik iki panel
    s = S(1.1); s.prism('buyuk_koyualtin', [(-.8, -.5), (-.5, -.8), (.5, -.8), (.8, -.5), (.8, .5), (.5, .8), (-.5, .8), (-.8, .5)], 1.7, (0, 0, .7)); [s.box('buyuk_krem', (.45, .02, .45), (x, d * .81, z), bev=0) for x in (-.24, .24) for z in (.4, 1.1) for d in (1, -1)]; s.cyl('buyuk_koyualtin', .62, .9, (0, 0, -.55), r2=.78, seg=28); s.box('buyuk_koyualtin', (.4, .9, 1.3), (-.55, 0, -.75), (0, -8, 0)); _tel(s, 'buyuk_koyualtin', [(.6, -.9), (.55, -2.05), (.6, -2.1), (.6, -2.2), (.48, -2.2), (.48, -1.0)], .47, -1.95); s.lathe('gri', [(.6, -2.1), (.62, -2.12), (.62, -2.22), (.6, -2.22)], seg=36)
    s.tube('beyaz', .75, .12, (0, 0, 1.62), seg=40, th=.05); s.cyl('altin', .7, .03, (0, 0, 1.6), seg=32); s.thruster((0, 0, 1.6), .1); s.rod('gri', (.2, .6, 1.65), (.3, .8, 2.0), .02); s.cyl('koyu', .1, .1, (.4, -.75, -.4), (90, 0, 0)); s.dish(.14, (.6, -.55, -.9), (180, 0, 0)); s.rod('gri', (.5, -.5, -.3), (.6, -.55, -.88), .03)
    for d in (1, -1):
        s.rod('metal', (d * .75, 0, 1.62), (d * 1.25, 0, 1.62), .05); p = [(1.2, -.95), (4.35, -.95), (4.9, -.4), (4.9, .95), (1.75, .95), (1.2, .4)]; q = [(d * x, y) for x, y in p]; q = q if d > 0 else q[::-1]; s.prism('karbon', q, .05, (0, 0, 1.62)); [s.box('hucre', (l, w, .012), (d * x, y, 1.655), bev=0, uv=6) for x, y, l, w in ((3.05, 0, 2.55, 1.8), (1.48, -.27, .5, 1.28), (4.62, .27, .5, 1.28))]; s.rod('gri', (d * 3.05, -.93, 1.665), (d * 3.05, .93, 1.665), .014, 4)
    s.export('gokturk1')
@tip
def imece():                                                              # altıgen gövde, metre altı kamera teleskobu, ikişer panelli iki kanat; resim bulunamadı
    s = S(.8); s.prism('altin', _ngon(6, .62, 0), 1.35, (0, 0, .6)); [_face(s, 'buyuk_krem', a, .54, .65, .42, .7, .02) for a in (90, 270)]; [_face(s, 'koyu', a, .54, .5, .35, .5, .02) for a in (30, 210)]; s.tube('metal', .42, .1, (0, 0, 1.33), seg=28); s.thruster((0, 0, 1.28), .07); s.cyl('altin', .45, .4, (0, 0, -.25), seg=28); _tel(s, 'buyuk_akmli', [(.42, -.4), (.42, -1.5), (.47, -1.55), (.47, -1.62), (.38, -1.62), (.38, -.5)], .38, -1.4); [s.rod('koyu', (.45 * math.cos(a), .45 * math.sin(a), -.1), (.43 * math.cos(a + .5), .43 * math.sin(a + .5), -1.0), .018) for a in np.arange(0, 6.2, 1.047)]; s.dish(.13, (.45, -.42, -.45), (180, 0, 0)); [s.tracker((x, .3, 1.25), .07, (-35, 0, 0)) for x in (-.25, .25)]; s.cyl('beyaz', .06, .12, (-.4, -.35, 1.35))
    s.wings(1.2, 3.0, .58, .95, segs=2, yoke=.4, cs=.11); s.export('imece')
@tip
def formosat8():                                                          # küçük kamera uydusu, iki panel; resim bulunamadı
    s = S(.7); s.prism('altin', _ngon(8, .62, 22.5), .8, (0, 0, .35)); s.tube('metal', .36, .08, (0, 0, .8), seg=28); [_face(s, 'ayna', a, .573, .35, .36, .5, .02) for a in (90, 270)]; s.cyl('buyuk_akmli', .4, .3, (0, 0, -.2), seg=28); _tel(s, 'buyuk_akmli', [(.34, -.3), (.34, -.85), (.31, -.85), (.31, -.3)], .3, -.72); s.dish(.1, (.42, -.3, -.2), (180, 0, 0)); [s.tracker((x, .25, .75), .06, (-35, 0, 0)) for x in (-.2, .2)]; s.wings(.95, 1.45, .58, .5, segs=2, yoke=.17, cs=.09); s.export('formosat8')
@tip
def mbzsat():                                                             # altıgen gövde, X düzeninde dört panel, altta kamera; KhalifaSat düzeninin büyüğü
    s = S(1.0); s.prism('altin', _ngon(6, 1.0, 0), 2.0, (0, 0, .7)); [_face(s, 'buyuk_krem', a, .87, .75, .6, 1.2, .02) for a in (30, 90, 150, 210, 270, 330)]; s.tube('metal', .55, .12, (0, 0, 1.75), seg=32); s.thruster((0, 0, 1.7), .09); [s.cyl('koyu', .1, .4, (x, -.3, 1.85), (d, 0, 0), r2=.17, seg=16) for x, d in ((-.35, 25), (.35, 25))]; s.cyl('altin', .7, 1.1, (0, 0, -.85), seg=32); s.lathe('gri', [(.7, -1.3), (.95, -1.38), (.95, -1.46), (.62, -1.46), (.62, -1.3)], seg=36); _tel(s, 'koyu', [(.62, -1.4), (.62, -2.6), (.56, -2.6), (.56, -1.4)], .56, -2.3); [s.rod('altin', (.8 * math.cos(a), .8 * math.sin(a), -.3), (.82 * math.cos(a + .4), .82 * math.sin(a + .4), -1.38), .03) for a in np.arange(0, 6.2, 1.047)]; s.dish(.15, (.85, -.4, -1.6), (180, 0, 0))
    for a in (40, 140, 220, 320):
        with _at(s, rot=(0, 0, a)): s.array(.9, 2.0, (.85, 0, 1.45), segs=1, yoke=.15, cs=.11, cell='hucre_koyu')
    s.export('mbzsat')

# ==== Birleşik Krallık / haberleşme ====
@tip
def o3b():                                                                # altın yamuk gövde (4 m), nadirde altışarlı iki sıra döner çanak, üçer panelli kanatlar
    s = S(1.1)
    with _at(s, rot=(0, 0, 90)): s.prism('altin', [(-.55, .75), (.55, .75), (.95, -.55), (-.95, -.55)], 3.6, (0, 0, 0), (90, 0, 90)); [s.box('beyaz', (3.62, .03, .55), (0, d * .98, -.45), (0, 0, 0), bev=0) for d in (1, -1)]
    s.box('beyaz', (1.95, 3.7, .06), (0, 0, -.6), bev=0); [s.box('altin', (.9, .06, .9), (0, d * 1.83, .1)) for d in (1, -1)]
    for i in range(6):
        for d in (1, -1): x, y = d * .47, (i - 2.5) * .6; s.cyl('koyu', .13, .22, (x, y, -.74), seg=12); s.dish(.24, (x, y, -.9), (180 + (i % 3 - 1) * 14, d * 10, 0), m='koyu', back='beyaz', seg=12, feed=False)
    s.cyl('koyu', .2, .12, (0, 0, .8)); s.thruster((0, 0, .82), .1); [s.rod('gri', (d * .7, 0, .2), (d * 1.25, 0, .2), .06) for d in (1, -1)]; s.wings(1.9, 4.75, 1.2, .2, segs=3, yoke=.35, cs=.15, cell='hucre_koyu', back='altin'); s.export('o3b')
@tip
def o3b_mpower():                                                         # 702X: yassı geniş gövde, nadirde çok ışınlı faz dizili antenler, uzun kanatlar; resim bulunamadı
    s = S(1.6); s.box('buyuk_akmli', (2.3, 3.0, .9)); s.box('beyaz', (2.4, 3.1, .05), (0, 0, -.47), bev=0); [s.box('ayna', (.03, 2.6, .7), (d * 1.17, 0, 0), bev=0) for d in (1, -1)]; [(s.box('karbon', (.95, .95, .1), (x, y, -.53)), s.grid('yama', 7, 7, .85, .85, (x, y, -.585), .02)) for x in (-.55, .55) for y in (-1.0, 0, 1.0)]; [s.dish(.22, (x, 1.35, .65), (0, 0, 0), seg=18) for x in (-.6, .6)]; [s.thruster((x, y, .5), .08) for x in (-.9, .9) for y in (-1.2, 1.2)]
    s.wings(2.6, 11.0, 1.15, 0, segs=6, yoke=1.4, cs=.2); s.export('o3b_mpower')
@tip
def sstl300s1():                                                          # yedigen prizma, yüzlerinde hücre; altta destekli teleskop ve altın ağız halkası
    s = S(.8); s.prism('gri', _ngon(7, .62, 0), 1.15, (0, 0, .5)); a0 = 180 / 7
    for i in range(7): a = a0 + 360 * i / 7; _face(s, 'karbon', a, .575, .52, .5, 1.12, .03); (i % 7 != 5) and _face(s, 'hucre', a, .595, .52, .46, 1.06, .012)
    s.tube('metal', .4, .06, (0, 0, 1.1)); s.cyl('gri', .6, .04, (0, 0, -.1), seg=7, rot=(0, 0, a0)); s.cyl('koyu', .36, .75, (0, 0, -.48), seg=32); [s.box('koyu', (.08, .1, .8), (.38 * math.cos(a), .38 * math.sin(a), -.48), (0, 0, math.degrees(a))) for a in np.arange(.4, 6.6, 1.257)]; _tel(s, 'koyu', [(.34, -.85), (.34, -1.2), (.3, -1.2), (.3, -.85)], .3, -1.12); s.lathe('altin', [(.34, -1.2), (.38, -1.22), (.38, -1.38), (.34, -1.38), (.32, -1.3)], seg=36); [s.box('koyu', (.03, .03, .2), (.33 * math.cos(a), .33 * math.sin(a), -1.28), bev=0) for a in np.arange(0, 6.2, .628)]; [s.cyl('metal', .07, .12, (.48 * math.cos(a), .48 * math.sin(a), -.18), seg=12) for a in (.2, 1.4, 2.7, 3.9, 5.2)]; s.box('altin', (.15, .12, .1), (.42, -.2, -.17)); s.export('sstl300s1')
@tip
def ico_f2():                                                             # HS-601M: kutu gövde, nadirde büyük S bandı faz dizileri, dörder panelli kanatlar; resim bulunamadı
    s = S(1.6); s.box('gumus', (2.2, 2.3, 2.6), (0, 0, .6)); [s.box('ayna', (2.0, .03, 2.3), (0, d * 1.17, .6), bev=0) for d in (1, -1)]; s.box('siyahmli', (2.0, 2.1, .5), (0, 0, -.9)); [(s.cyl('beyaz', .98, .12, (0, y, -1.45), seg=36), s.patches(5, 5, 1.3, 1.3, (0, y, -1.52), .1, 'yama', 6), s.rod('gri', (0, y, -1.1), (0, y, -1.4), .12)) for y in (-1.02, 1.02)]; [s.dish(.25, (d * .85, 0, -1.35), (180, 0, 0)) for d in (1, -1)]; s.thruster((0, 0, 2.0), .22); [s.rod('gri', (d * 1.1, 0, .7), (d * 2.2, 0, .7), .06) for d in (1, -1)]
    s.wings(2.4, 10.2, 2.15, .7, segs=4, yoke=.9, cs=.2); s.export('ico_f2')
@tip
def novasar():                                                            # yörüngede yatay, radar nadire bakar; dik yamuk gövde: bir yüzde 3 × 1 m S bandı radar, karşı yüzde üç panel hücre, altta kırmızımsı halka
    s = S(.8)
    with _at(s, rot=(-90, 0, 0)):
        _frust(s, 'gri', _rect(.95, .75), _rect(.75, .35), -1.4, 1.4); s.box('gri', (1.0, .08, 2.95), (0, .42, .02), (3, 0, 0)); s.box('bakir', (.7, .05, 2.6), (0, -.28, .1), (4, 0, 0)) 
        with _at(s, (0, .47, .02), (3, 0, 0)): [s.box('buyuk_akmli', (.47, .03, .145), (x, .015, -1.36 + .161 * i), bev=0) for x in (-.245, .245) for i in range(18)]
        with _at(s, (0, -.36, .1), (4, 0, 0)): s.box('karbon', (1.0, .04, 2.6)); [s.box('hucre', (.94, .012, .8), (0, -.026, (i - 1) * .86), bev=0, uv=6) for i in range(3)]
        [s.rod('gri', (x, -.25, z), (x, -.36, z), .02) for x in (-.35, .35) for z in (-.9, .1, 1.0)]; s.tube('buyuk_koyualtin', .52, .1, (0, 0, -1.45), seg=36, th=.1); s.tracker((.5, .05, -.5), .07, (0, 90, 0)); s.tracker((.48, -.1, -.2), .07, (0, 70, 0)); s.box('altin', (.03, .3, .5), (-.44, 0, -.6), bev=0); [s.box('gri', (.12, .12, .1), (x, 0, 1.45)) for x in (-.2, .2)]
    s.export('novasar')

# ==== EUMETSAT ikinci kuşak, ABD ====
@tip
def metop_sg():                                                           # 6,5 m altın gövde, üstte kapaklar, uçta aletler, kavisli boyunduruklu tek kanat
    s = S(1.7); s.box('altin', (2.3, 2.2, 2.6), (0, 2.0, 0)); s.box('altin', (2.0, 3.6, 2.3), (0, -.8, -.05)); s.box('beyaz', (1.5, 1.2, .5), (0, -.2, 1.3)); [s.box('siyahmli', (.05, 1.4, 1.6), (d * 1.02, -1.0, -.1), bev=0) for d in (1, -1)]; s.box('altin', (1.2, .8, 1.0), (.2, -2.9, .2)); s.box('siyahmli', (.8, .7, .9), (-.5, -2.85, -.4)); s.cyl('koyu', .35, .3, (.4, -3.35, .2), (90, 0, 0), seg=24); s.cyl('gri', .3, .4, (-.4, -1.9, 1.25), seg=20); [s.box('ayna', (.03, 1.6, 1.6), (d * 1.165, 2.0, 0), bev=0) for d in (1, -1)]
    for i, y in enumerate((-2.0, -1.1, -.2, .7)): s.box(('siyahmli', 'gumus', 'altin', 'siyahmli')[i], (1.3, .7, .55), (.1, y, -1.4)); s.box('koyu', (.5, .4, .06), (.1, y, -1.7), bev=0)
    [s.dish(.2, (x, 1.9, -1.55), (180, 0, 0)) for x in (-.6, .6)]; s.tube('gri', .85, .15, (0, 3.15, 0), (90, 0, 0), seg=36)
    with _at(s, (1.1, 1.6, .5), (0, -14, 0)): s.prism('karbon', [(0, -.2), (.5, -.3), (1.1, -.75), (1.5, -1.45), (1.7, -1.45), (1.7, 1.45), (1.5, 1.45), (.9, 1.0), (.3, .2), (0, .2)], .05); s.array(2.9, 5.7, (1.75, 0, 0), segs=3, yoke=.03, cs=.17)
    s.export('metop_sg')
@tip
def worldview1():                                                         # beyaz-gümüş gövde; her yanda dışa uzanan üç paralel panel, altta kameranın çevresinde çanaklı kollar
    s = S(1.2); s.prism('gumus', _ngon(8, 1.05, 22.5), 1.9, (0, 0, .55)); s.box('buyuk_akmli', (1.2, 1.2, .6), (0, 0, 1.75)); [s.box('koyu', (.3, .05, .25), (x, -.62, 1.75), bev=0) for x in (-.3, .3)]; [_face(s, 'beyaz', a, .98, .55, .6, 1.5, .03) for a in (45, 135, 225, 315)]; [_face(s, 'koyu', a, .98, .8, .4, .35, .04) for a in (90, 270)]; s.box('gri', (1.5, 1.5, .2), (0, 0, -.5)); s.cyl('buyuk_akmli', .62, .6, (0, 0, -.85), seg=32); _tel(s, 'buyuk_akmli', [(.5, -1.1), (.5, -1.6), (.44, -1.6), (.44, -1.1)], .44, -1.45)
    for d in (1, -1): s.rod('gri', (d * .6, -.5, -.5), (d * 1.0, -.7, -1.4), .05); s.dish(.2, (d * 1.02, -.72, -1.5), (180, 0, 0))
    _nextar_wings(s, 1.25, 1.25, 2.3, 3.0); s.export('worldview1')
@tip
def worldview2():                                                         # sekizgen gövde, altında 1,1 m teleskobun beyaz uzun kovanı
    s = S(1.2); s.prism('buyuk_akmli', _ngon(8, 1.15, 22.5), 1.3, (0, 0, .75)); [_face(s, 'koyu', a, 1.07, z, .55, .45, .05) for a in (45, 135, 225, 315, 270) for z in (.45, 1.05)]; [_face(s, 'beyaz', a, 1.07, .75, .5, 1.1, .05) for a in (90,)]; s.box('gri', (1.1, 1.1, .7), (0, 0, 1.75)); [s.box('koyu', (.3, .04, .4), (x, -.56, 1.75), bev=0) for x in (-.3, .3)]; s.cyl('beyaz', .75, 1.7, (0, 0, -.75), seg=40); [s.tube('gri', .765, .04, (0, 0, z), seg=40, th=.03) for z in (-.2, -.9, -1.55)]; _tel(s, 'beyaz', [(.75, -1.6), (.75, -2.1), (.68, -2.1), (.68, -1.6)], .67, -1.9)
    for x, a in ((-.35, 35), (.15, -35)):
        with _at(s, (x, -.95, -.1), (100, a, 0)): s.cyl('altin', .13, .55, (0, 0, .1), r2=.2, seg=18)
    s.rod('beyaz', (.65, -.4, -1.1), (1.05, -.65, -1.2), .05); s.dish(.28, (1.1, -.7, -1.25), (150, 20, 0)); s.rod('beyaz', (-.65, -.4, -1.8), (-.85, -.6, -2.2), .05); s.dish(.18, (-.86, -.62, -2.25), (180, 0, 0)); _nextar_wings(s, 1.3, 1.25, 2.3, 3.0); s.export('worldview2')
@tip
def worldview3():                                                         # gümüş gövde, sekizgen teleskop kovanı ve ağız çerçevesi, yan kapaklar
    s = S(1.2); s.prism('gumus', _ngon(8, 1.15, 22.5), 1.5, (0, 0, .85)); [_face(s, 'gri', a, 1.07, .85, .6, 1.2, .04) for a in (45, 135, 225, 315)]; [_face(s, 'koyu', a, 1.07, .9, .5, .5, .04) for a in (90, 270)]; s.box('gri', (1.1, 1.1, .5), (0, 0, 1.8)); _frust(s, 'buyuk_akmli', _ngon(8, .85, 22.5), _ngon(8, 1.05, 22.5), -1.7, .1); s.tube('beyaz', .95, .14, (0, 0, -1.85), (0, 0, 22.5), seg=8, th=.14); s.cyl('koyu', .8, .02, (0, 0, -1.72), (0, 0, 22.5), seg=8); s.cyl('cam', .66, .02, (0, 0, -1.74), seg=32); s.cyl('koyu', .17, .1, (0, 0, -1.85)); [s.rod('koyu', (0, 0, -1.85), (.8 * math.cos(a), .8 * math.sin(a), -1.8), .025) for a in (.3, 2.4, 4.5)]
    [s.box('gumus', (.9, .04, 1.0), (0, d * 1.02, -.5), (d * 12, 0, 0), bev=0) for d in (1, -1)]; s.rod('gri', (.8, -.6, -1.3), (1.05, -.85, -1.9), .05); s.dish(.2, (1.06, -.86, -1.95), (180, 0, 0)); s.box('beyaz', (.35, .3, .5), (-.95, -.6, -1.2), (0, 0, 40)); _nextar_wings(s, 1.45, 1.25, 2.3, 3.0); s.export('worldview3')
@tip
def legion():                                                             # beyaz-gümüş daralan gövde, sekizgen teleskop ağzı, sırtta dikmelerle tutulan tek düz panel
    s = S(1.0); s.prism('buyuk_akmli', _ngon(8, .95, 22.5), 1.2, (0, 0, .75)); _frust(s, 'buyuk_akmli', _ngon(8, .66, 22.5), _ngon(8, .95, 22.5), -1.0, .15); s.tube('beyaz', .72, .16, (0, 0, -1.08), (0, 0, 22.5), seg=8, th=.12); s.cyl('cam', .55, .02, (0, 0, -1.02), seg=28); _spider(s, .55, -1.12); s.box('gri', (1.0, 1.0, .25), (0, 0, 1.45)); [_face(s, 'gumus', a, .885, .75, .5, .9, .03) for a in (225, 315, 0, 180)]; _face(s, 'beyaz', 270, .885, .75, .55, 1.0, .03); s.cyl('gri', .25, .35, (.55, -.45, -.35), (20, 0, 0), seg=18); s.rod('gri', (-.5, -.5, -.4), (-.7, -.75, -1.1), .035); s.dish(.15, (-.7, -.76, -1.13), (180, 0, 0))
    [s.rod('gri', (x, .7, z), (x * 1.5, 1.4, z), .03) for x in (-.6, .6) for z in (-.2, 1.1)]; s.box('karbon', (4.9, .05, 2.2), (0, 1.43, .45)); [s.box('hucre', (1.55, .012, 2.1), (x, 1.461, .45), bev=0, uv=6) for x in (-1.63, 0, 1.63)]; s.box('beyaz', (4.85, .012, 2.15), (0, 1.4, .45), bev=0); s.export('legion')
@tip
def coriolis():                                                           # altta kutu gövde, üstte 1,8 m çanaklı dönen WindSat kafesi, aşağı sarkan tek panel
    s = S(1.0); s.prism('bakir', _ngon(8, .68, 22.5), 1.3, (0, 0, -.3)); s.cyl('gri', .72, .12, (0, 0, -1.0), seg=8, rot=(0, 0, 22.5)); s.cyl('buyuk_akmli', .75, .08, (0, 0, .42), seg=28); [_face(s, 'koyu', a, .63, -.3, .4, .8, .06) for a in (0, 90)]; [s.box('buyuk_koyualtin', (.3, .2, .35), (x, -.68, -.1)) for x in (-.2, .2)]
    s.cyl('altin', .3, .2, (0, 0, .56)); s.box('altin', (.9, .8, .5), (0, 0, .95)); [s.cyl('metal', .06, .2, (-.3 + .15 * i, -.45, 1.05 + .12 * (i % 2)), (55, 0, 0), r2=.1, seg=12) for i in range(5)]; s.dish(.35, (.15, -.1, 1.45), (25, 0, 0), feed=False); [s.rod('altin', p, q, .025) for p, q in (((-.4, .35, 1.2), (-.45, .45, 2.75)), ((.4, .35, 1.2), (.45, .45, 2.75)), ((-.4, -.3, 1.2), (-.45, .45, 2.75)), ((.4, -.3, 1.2), (.45, .45, 2.75)), ((-.45, .45, 2.75), (.45, .45, 2.75)), ((-.45, .45, 2.75), (0, -.4, 2.95)), ((.45, .45, 2.75), (0, -.4, 2.95)), ((-.4, .35, 1.2), (.45, .45, 2.75)))]
    s.dish(.92, (0, -.5, 2.75), (-155, 0, 0), m='beyaz', fd=.5, feed=False, back='gri', seg=36); s.cyl('beyaz', .06, .1, (0, .1, 3.05)); [s.cyl('koyu', .09, .3, (.62 * math.cos(a), .62 * math.sin(a), .1), (0, 60, math.degrees(a)), seg=14) for a in (3.6, 5.8, 1.2)]; [s.thruster((x, .45, -1.1), .05, (180, 0, 0)) for x in (-.3, .3)]; s.cyl('buyuk_koyualtin', .3, .3, (.1, -.1, -1.2))
    with _at(s, (0, .72, -1.0), (0, 90, 0)): s.array(1.5, 5.4, (0, 0, 0), segs=4, yoke=.6, cs=.13)
    s.dish(.12, (0, .75, -7.05), (180, 0, 0)); s.export('coriolis')
@tip
def geoeye1():                                                            # altın altıgen gövde, siyah altıgen teleskop ağzı, sırtta boydan boya yedi parçalı panel
    s = S(1.2); s.prism('altin', _ngon(6, 1.2, 0), 1.3, (0, 0, .9)); s.prism('koyu', _ngon(6, 1.12, 0), .05, (0, 0, .24)); _frust(s, 'altin', _ngon(6, 1.12, 0), _ngon(6, 1.12, 0), -.9, .22)
    for i in range(6): a = 30 + 60 * i; _face(s, 'koyu', a, .955, -1.35, 1.1, .95, .04)
    s.cyl('koyu', .93, .04, (0, 0, -.95), seg=6, rot=(0, 0, 30)); s.cyl('cam', .62, .02, (0, 0, -.98), seg=32); _spider(s, .8, -1.55); [_face(s, 'gumus', a, 1.045, .9, .5, .6, .06) for a in (90, 210, 330)]; [_face(s, 'buyuk_koyualtin', a, 1.045, .9, .7, .9, .04) for a in (30, 150, 270)]; [s.box('altin', (.22, .22, .3), (1.05 * math.cos(a), 1.05 * math.sin(a), 0), (0, 0, math.degrees(a))) for a in np.arange(0, 6.2, 1.047)]; s.rod('beyaz', (.95, -.4, -.6), (1.45, -.65, -.95), .05); s.box('beyaz', (.4, .3, .06), (1.55, -.7, -1.0), (0, 20, 0)); [s.tracker((x, .8, 1.45), .09, (-40, 0, 0)) for x in (-.4, .4)]
    s.box('altin', (.8, .8, .35), (0, 0, 1.7)); [s.rod('gri', (x, y, 1.6), (x * 1.6, y, 2.02), .035) for x in (-.6, .6) for y in (-.35, .35)]; s.box('karbon', (5.5, 1.35, .05), (0, 0, 2.05)); [s.box('hucre', (.74, 1.28, .012), ((i - 3) * .785, 0, 2.082), bev=0, uv=6) for i in range(7)]; s.export('geoeye1')
@tip
def timed():                                                              # sekizgen gövde, üstte optik tezgâh, dörder panelli kanatlar
    s = S(1.0); s.prism('altin', _ngon(8, .72, 22.5), 1.35, (0, 0, -.1)); [_face(s, 'ayna', a, .67, -.1, .42, .9, .04) for a in (0, 180)]; s.box('altin', (.6, .12, .7), (0, -.72, -.05)); s.box('koyu', (.4, .02, .3), (0, -.79, .1), bev=0); s.cyl('beyaz', .85, .05, (0, 0, .62), seg=8, rot=(0, 0, 22.5)); s.box('altin', (.5, .45, .3), (.25, .2, .8)); s.box('gri', (.4, .3, .35), (-.35, .25, .82)); s.cyl('koyu', .1, .4, (.35, .15, 1.05), (0, 30, 0), seg=14)
    for a in (45, 135, 225, 315):
        with _at(s, rot=(0, 0, a)): s.cyl('koyu', .09, .7, (.62, 0, .85), (0, 75, 0), seg=14); s.cyl('koyu', .11, .05, (.97, 0, .76), (0, 75, 0), seg=14)
    [s.tracker((x, -.35, .65), .07, (35, x * 60, 0)) for x in (-.2, .2)]; s.rod('gri', (0, 0, .7), (0, 0, 1.3), .025); s.sphere('beyaz', .05, (0, 0, 1.3), 10); s.cyl('beyaz', .05, .3, (-.3, -.3, -.92), seg=10); s.box('gri', (.45, .3, .25), (.2, .2, -.88)); [s.rod('gri', (d * .7, 0, .45), (d * 1.0, 0, .45), .04) for d in (1, -1)]
    s.wings(1.15, 4.5, .95, .45, segs=4, yoke=.4, cs=.12); s.export('timed')
@tip
def sbss():                                                               # altıgen altın gövde, üstte iki eksenli çatalda teleskop, altta üçer panelli kanatlar
    s = S(1.0); s.prism('altin', _ngon(6, 1.05, 0), 1.6, (0, 0, -.7)); [_face(s, 'gumus', a, .91, -.7, .95, 1.6, .04) for a in (30, 150, 270)]; [s.box('siyahmli', (.25, .06, .3), (x, .93, z)) for x in (-.25, .25) for z in (-1.0, -.4)]; [s.cyl('koyu', .12, .35, (x, -1.05, z), (60, 0, 0), r2=.17, seg=16) for x, z in ((-.2, -.35), (.2, -.75))]; s.cyl('buyuk_krem', .35, .2, (0, 0, .2), seg=24); s.cyl('koyu', .28, .2, (0, 0, .38)); s.box('buyuk_krem', (1.0, .4, .15), (0, 0, .52)); [s.box('buyuk_krem', (.12, .35, .75), (d * .5, 0, .9)) for d in (1, -1)]; [s.cyl('gri', .16, .1, (d * .6, 0, 1.15), (0, 90, 0), seg=18) for d in (1, -1)]
    with _at(s, (0, 0, 1.15), (65, 0, 0)): s.box('siyahmli', (.8, .6, .75)); s.tube('gumus', .3, .7, (0, 0, .7), seg=28); s.cyl('cam', .27, .02, (0, 0, .5)); s.box('beyaz', (.7, .03, .5), (0, -.32, -.1), bev=0)
    s.tube('gri', .7, .1, (0, 0, -1.55), seg=32); s.wings(1.35, 3.9, .92, -1.35, segs=3, yoke=.15, cs=.13); s.export('sbss')
@tip
def tacsat4():                                                            # altıgen gövde, nadirde 3,8 m kaburgalı UHF çanağı, zenitte ayırma halkası, ikişer panelli kanatlar
    s = S(1.1); s.prism('buyuk_akmli', _ngon(8, .55, 22.5), .75, (0, 0, .75)); s.prism('gumus', _ngon(8, .4, 22.5), .6, (0, 0, .1)); s.tube('buyuk_koyualtin', .55, .18, (0, 0, 1.22), seg=36, th=.1); [s.rod('gri', (0, 0, 1.18), (.5 * math.cos(a), .5 * math.sin(a), 1.18), .02) for a in (.4, 1.97, 3.54, 5.11)]; [_face(s, 'ayna', a, .51, .75, .36, .5, .02) for a in (45, 135, 225, 315)]; s.cyl('koyu', .14, .3, (-.5, -.35, .25), (60, -50, 0), r2=.2, seg=16)
    n = 14; R, f = 1.9, 1.7; s.dish(R, (0, 0, -.15), (180, 0, 0), m='buyuk_krem', fd=f / 2 / R, feed=False, seg=n * 2, back='gri')
    for i in range(n): a = 2 * math.pi * i / n; P_ = [(R * k * math.cos(a), R * k * math.sin(a), -.15 - (R * k) ** 2 / 4 / f - .015) for k in (.1, .55, 1)]; [s.rod('koyu', p, q, .018, 4) for p, q in zip(P_, P_[1:])]; [s.rod('koyu', (p[0], p[1], p[2] + .06), (q[0], q[1], q[2] + .06), .018, 4) for p, q in zip(P_, P_[1:])]
    s.cyl('gri', .2, .9, (0, 0, -.6), seg=20); s.cyl('gumus', .24, .5, (0, 0, -1.2), seg=20); s.rod('gri', (-.55, 0, 1.0), (-1.35, 0, 1.0), .06); s.rod('gri', (.55, 0, 1.0), (1.35, 0, 1.0), .06); s.wings(1.5, 3.55, 1.3, 1.0, segs=2, yoke=.15, cs=.13); s.export('tacsat4')
@tip
def dmsp():                                                               # Block 5D-3: uçuş boyunca uzun turuncu gövde, panjur daireleri, önde SSMIS, arkada on panelli tek dizi
    s = S(1.1); s.box('bakir', (1.0, 2.1, 1.0), (0, -.2, 0)); s.box('gri', (1.04, .06, 1.04), (0, .86, 0), bev=0); s.cyl('buyuk_koyualtin', .62, .9, (0, 1.35, 0), (90, 0, 0), seg=16); s.cyl('gri', .5, .5, (0, 2.05, 0), (90, 0, 0), seg=20); [s.sphere('gri', .2, (.55 * math.cos(a), 1.75, .55 * math.sin(a)), 14) for a in (.785, 2.356, 3.927, 5.498)]; s.thruster((0, 2.3, 0), .25, (-90, 0, 0))
    for d in (1, -1): [(s.cyl('buyuk_krem', .2, .03, (d * .51, -1.0 + .46 * i, z), (0, 90, 0), seg=16), s.box('koyu', (.02, .34, .03), (d * .53, -1.0 + .46 * i, z), (45, 0, 0), bev=0), s.box('koyu', (.02, .34, .03), (d * .53, -1.0 + .46 * i, z), (-45, 0, 0), bev=0)) for i in range(4) for z in (-.24, .24)]
    s.box('siyahmli', (1.1, .8, 1.1), (0, -1.65, .05)); s.box('gumus', (.7, .7, .6), (.1, -2.2, -.2)); s.cyl('gumus', .27, .6, (0, -1.9, .85), seg=20); s.cyl('gri', .3, .15, (0, -1.9, 1.2), seg=20); s.rod('gri', (0, -1.75, 1.25), (0, -1.55, 1.85), .03); s.dish(.33, (0, -1.7, 1.85), (120, 0, 0), feed=False)
    with _at(s, (0, -2.75, -.1), (75, 0, 0)): s.cyl('buyuk_krem', .2, .3, (0, 0, -.2), r2=.6, seg=20)
    s.prism('beyaz', [(-.1, -.6), (1.6, -.45), (1.5, .3), (-.1, .45)], .03, (.6, .3, -.75), (0, 25, 0)); s.box('beyaz', (.03, 1.0, .9), (-.75, -1.7, -.4), (0, 15, 0), bev=0); s.rod('gri', (.2, .3, .5), (.6, .4, 3.4), .03); s.cyl('altin', .06, .15, (.6, .4, 3.45)); [s.rod('gri', (x, .6, -.5), (x * 1.2, .7, -1.2), .02) for x in (-.4, .3)]; [s.cyl('koyu', .12, .25, (x, -1.0, -.62), seg=14) for x in (-.3, 0, .3)]
    s.rod('gri', (0, 2.0, .45), (0, 3.2, .8), .05); s.box('gri', (.5, .14, .14), (0, 3.2, .78))
    with _at(s, (0, 3.2, .87), (35, 0, 0)): s.array(1.75, 5.35, (-2.675, 0, 0), segs=10, cs=.12)
    s.export('dmsp')
@tip
def globalstar():                                                         # LS-400: yamuk prizma gövde, nadirde S/L bandı faz dizileri, uzun dar kanatlar; resim bulunamadı
    s = S(.8); s.prism('gumus', [(-.75, -.3), (.75, -.3), (.32, .55), (-.32, .55)], .62, (0, 0, .05), (90, 0, 0)); s.box('siyahmli', (.6, .5, .05), (0, 0, .62)); s.cyl('beyaz', .42, .05, (-.32, 0, -.3), seg=6); s.cyl('beyaz', .3, .05, (.4, 0, -.3), seg=6); s.patches(6, 6, .55, .55, (-.32, 0, -.335), .035, 'yama', 6); s.patches(5, 5, .38, .38, (.4, 0, -.335), .03, 'yama', 6); [s.cyl('altin', .05, .1, (x, .26, -.32), seg=10) for x in (0, .1)]; s.thruster((0, 0, .66), .06); [s.box('ayna', (.5, .01, .4), (0, d * .315, .15), bev=0) for d in (1, -1)]
    s.wings(1.05, 4.6, .6, .15, segs=5, yoke=.75, cs=.12); s.export('globalstar')
@tip
def vigoride():                                                           # Momentus çekicisi: kutu gövde, yük tablası, iki uzun kanat; resim bulunamadı
    s = S(.6); s.box('siyahmli', (.75, .95, .55), (0, 0, 0)); s.box('gri', (.8, 1.0, .04), (0, 0, .3), bev=0); [s.box('koyu', (.2, .3, .2), (x, y, .42)) for x in (-.22, .05) for y in (-.28, .1)]; s.box('gumus', (.2, .3, .25), (.28, .2, .44)); [s.sphere('gri', .16, (x, .3, -.32), 14) for x in (-.18, .18)]; [s.thruster((x, .5, z), .05, (-90, 0, 0)) for x in (-.25, .25) for z in (-.15, .15)]; s.cyl('gumus', .1, .2, (0, .55, 0), (-90, 0, 0)); s.dish(.1, (.25, -.35, -.33), (180, 0, 0)); s.wings(.8, 2.6, .38, 0, segs=4, yoke=.3, cs=.09); s.export('vigoride')
@tip
def noss_b():                                                             # USA 122: üçlü NOSS için dağıtıcı; açık resim yok, yalnız boyut (3 × 4 m silindir)
    s = S(1.4); s.cyl('altin', 1.6, 1.5, (0, 0, .5), seg=36); s.cyl('buyuk_akmli', 2.0, .5, (0, 0, -.4), seg=36); s.tube('gri', 1.3, .3, (0, 0, 1.35), seg=36); s.cyl('koyu', .9, .1, (0, 0, 1.2)); s.thruster((0, 0, 1.2), .3)
    for i in range(3):
        with _at(s, rot=(0, 0, 90 + 120 * i)): s.box('gri', (.8, .8, .12), (1.0, 0, -.72)); s.tube('metal', .35, .15, (1.0, 0, -.85)); s.box('ayna', (.04, 1.0, .9), (1.6, 0, .5), bev=0); s.sphere('gumus', .3, (.5, .9, -.8), 16)
    s.export('noss_b')
@tip
def wsf_m():                                                              # turuncu altıgen gövde, üstte döner tambur ve ince çubuklarda 1,8 m çanak, yan direk, köşeleri kesik dik panel
    s = S(1.0); s.prism('bakir', _ngon(6, .82, 0), 1.75, (0, 0, -.9)); s.prism('buyuk_koyualtin', _ngon(6, .84, 0), .06, (0, 0, 0)); s.cyl('beyaz', .56, .35, (0, 0, -1.95), seg=32); s.cyl('koyu', .5, .25, (0, 0, .15), seg=20); s.prism('bakir', _ngon(6, .78, 0), .08, (0, 0, .3)); s.cyl('bakir', .55, .55, (0, 0, .62), seg=32); [s.rod('beyaz', (.57 * math.cos(a), .57 * math.sin(a), .34), (.57 * math.cos(a), .57 * math.sin(a), .92), .025, 5) for a in np.arange(0, 6.2, .628)]; s.cyl('beyaz', .6, .07, (0, 0, .94), seg=32)
    s.dish(.24, (-.12, .05, 1.2), (20, -50, 0), feed=False); s.cyl('gri', .1, .2, (.1, 0, 1.05), seg=14); [s.cyl('metal', .05, .16, (-.2 + .13 * i, -.4, 1.05), (45, 0, 0), r2=.08, seg=12) for i in range(4)]
    with _at(s, (0, .35, 3.25), (155, 0, 0)): s.dish(.92, m='gri', fd=.55, feed=False, back='beyaz', seg=36)
    [s.rod('gri', (x * .5, y * .4, .97), (x * .62, .35 + y * .6, 3.2 - y * .28), .014, 5) for x in (-1, 1) for y in (-1, 1)]; [s.rod('gri', (x * .5, -.4, .97), (x * .62, .95, 2.9), .012, 5) for x in (-1, 1)]
    s.rod('beyaz', (-.72, 0, .2), (-.72, 0, 1.15), .06); s.rod('metal', (-.72, 0, 1.15), (-1.25, 0, 2.5), .06); s.box('beyaz', (.32, .18, .1), (-1.35, 0, 2.6)); s.cyl('gri', .1, .15, (-.76, 0, 1.25), (0, -21, 0), seg=14)
    with _at(s, (-.45, -.75, -.5), (90, 0, -20)): s.cyl('gri', .12, .5, (0, 0, .15), r2=.16, seg=18)
    [s.box('koyu', b, (x, y, z)) for b, x, y, z in (((.3, .22, .25), .25, -.78, -1.35), ((.18, .1, .14), .1, -.75, -.9), ((.18, .1, .14), .35, -.75, -.9), ((.3, .3, .28), -.7, -.35, -1.45), ((.16, .08, .14), -.6, -.5, -.3))]; [s.thruster((x, 0, -1.85), .05, (180, 0, 0)) for x in (-.65, .65)]; [s.tracker((.72, y, z), .06, (0, 80, 0)) for y, z in ((-.25, -.5), (-.25, -1.2))]; [s.rod('altin', (.55, y, .28), (1.15, y * .5, .7), .025) for y in (-.3, .3)]
    s.rod('gri', (.6, .45, -.4), (.95, .72, -.4), .035); s.rod('gri', (.6, .45, -1.3), (.95, .72, -1.3), .035)
    with _at(s, (.9, .74, -.8), (90, 0, 0)):                                # dik panel: gövde düzlemi XZ, hücreler +Y (Güneş) yönünde
        p = [(-.75, -1.3), (1.0, -1.3), (1.5, -.8), (1.5, .8), (1.0, 1.3), (-.75, 1.3)]; s.prism('gri', p, .04); [s.box('hucre', b, (x, 0, -.026), bev=0, uv=6) for b, x in (((1.65, 2.5, .012), .12), ((.42, 1.6, .012), 1.22))]
    s.export('wsf_m')
@tip
def bluebird2():                                                          # BlueBird Block 2: yaklaşık 223 m² düz dizi; nadirde anten karoları, zenitte hücreler, ortada denetim gövdesi
    s = S(2.0); n = 8; g = 1.875; s.box('gri', (15, 15, .1), bev=0)
    for i in range(n):
        for j in range(n):
            x, y = (i - 3.5) * g, (j - 3.5) * g; s.box('yama', (1.79, 1.79, .03), (x, y, -.06), bev=0); (abs(x) > 1.6 or abs(y) > 1.6) and s.box('hucre', (1.79, 1.79, .015), (x, y, .058), bev=0, uv=5); s.box('beyaz', (1.2, 1.2, .02), (x, y, -.078), bev=0)
    s.cyl('gumus', 1.6, .9, (0, 0, .5), seg=32); s.cyl('gri', 1.3, .1, (0, 0, 1.0), seg=32); s.tube('metal', .8, .15, (0, 0, 1.1), seg=32); [s.dish(.3, (x, y, 1.05)) for x, y in ((-.95, -.4), (.95, .4))]; s.thruster((1.6, 0, .5), .1, (0, 90, 0)); s.export('bluebird2')
@tip
def starshield():                                                         # yassı gövde, nadirde faz dizileri, tek kanat; açık resim yok, GCAT ölçüleri
    s = S(1.0); s.box('gri', (2.6, 3.0, .2), (-1.0, 0, 0)); s.box('ayna', (2.4, 2.8, .02), (-1.0, 0, .11), bev=0); [s.box('beyaz', (.95, .95, .06), (x, y, -.13)) for x in (-1.6, -.5) for y in (-.6, .6)]; [s.dish(.2, (-1.05, d * 1.25, -.2), (180, 0, 0)) for d in (1, -1)]; [s.box('koyu', (.25, .25, .15), (x, 1.3, .18)) for x in (-1.9, -.2)]; s.cyl('koyu', .08, .15, (-2.35, 0, 0), (0, 90, 0)); s.array(2.7, 5.9, (.3, 0, 0), segs=9, yoke=.5, cs=.15); s.export('starshield')
@tip
def starshield2():                                                        # büyük yassı gövde, iki geniş kanat (29 m); açık resim yok, GCAT ölçüleri
    s = S(1.6); s.box('gri', (2.9, 4.1, .24)); s.box('ayna', (2.7, 3.9, .02), (0, 0, .13), bev=0); [s.box('beyaz', (1.2, 1.2, .07), (x, y, -.15)) for x in (-.68, .68) for y in (-1.25, .1)]; [s.dish(.27, (x, 1.45, -.2), (180, 0, 0)) for x in (-.8, 0, .8)]; [s.box('koyu', (.35, .3, .2), (x, 1.8, .22)) for x in (-.9, .9)]; [s.rod('gri', (d * 1.4, 0, 0), (d * 2.1, 0, 0), .08) for d in (1, -1)]; s.wings(4.1, 12.4, 2.05, 0, segs=10, yoke=.05, cs=.22); s.export('starshield2')
def _sda(s, b, w, l, x0, seg, dishes, foil='siyahmli', yoke=.15):           # SDA izleme/aktarma uyduları: küçük gövde, optik uçbirimler, iki kanat
    s.box(foil, b); s.box('ayna', (b[0] * .7, .01, b[2] * .7), (0, b[1] / 2 + .006, 0), bev=0); s.tube('metal', min(b[0], b[1]) * .3, .06, (0, 0, b[2] / 2 + .03)); s.box('beyaz', (b[0] * .75, b[1] * .45, .04), (0, b[1] * .2, -b[2] / 2 - .02))
    for x, y in dishes: s.cyl('gri', .07, .1, (x, y, -b[2] / 2 - .05), seg=14); s.sphere('koyu', .085, (x, y, -b[2] / 2 - .14), 14)
    s.wings(w, l, x0, b[2] * .1, segs=seg, yoke=yoke, cs=.09)
@tip
def lm_t1tl():                                                            # Lockheed/Terran T1 aktarma; resim bulunamadı, GCAT ölçüleri
    s = S(.5); _sda(s, (.6, .75, .45), .75, 1.35, .3, 2, ((-.2, -.28), (.2, -.28), (-.2, .3), (.2, .3))); s.dish(.1, (0, -.4, .1), (90, 0, 0)); s.thruster((0, .38, .1), .04, (-90, 0, 0)); s.export('lm_t1tl')
@tip
def ngsd_t1tl():                                                          # Northrop Grumman T1 aktarma; resim bulunamadı, GCAT ölçüleri
    s = S(.8); _sda(s, (1.0, 1.9, .7), 1.3, 2.7, .5, 3, ((-.35, -.8), (.35, -.8), (-.35, .82), (.35, .82)), 'gumus', .3); s.dish(.18, (0, -.55, -.42), (180, 0, 0)); s.thruster((0, .96, 0), .06, (-90, 0, 0)); s.export('ngsd_t1tl')
@tip
def l3h_izleme():                                                         # L3Harris T0 izleme (RAPTOR) ve HBTSS; resim bulunamadı, GCAT ölçüleri: iki eksenli kızılötesi kamera
    s = S(.5); _sda(s, (.6, .75, .75), .7, .65, .3, 1, ((-.2, .27), (.2, .27)), yoke=.05); s.cyl('gri', .2, .1, (0, -.1, -.45), seg=20); [s.box('gri', (.06, .2, .3), (d * .2, -.1, -.6)) for d in (1, -1)]
    with _at(s, (0, -.1, -.65), (20, 0, 0)): s.cyl('buyuk_akmli', .15, .3, seg=24); s.tube('koyu', .15, .15, (0, 0, -.2), seg=24); s.cyl('cam', .13, .01, (0, 0, -.16))
    s.export('l3h_izleme')
@tip
def ng_hbtss():                                                           # Northrop Grumman HBTSS; resim bulunamadı, GCAT ölçüleri
    s = S(.5); _sda(s, (.6, .9, .6), .85, .65, .3, 1, ((-.2, .32),), 'gumus', .05); s.box('buyuk_akmli', (.4, .4, .3), (0, -.2, -.42)); s.cyl('gumus', .16, .3, (0, -.2, -.68), seg=24); s.tube('koyu', .17, .12, (0, -.2, -.86), seg=24); s.cyl('cam', .15, .01, (0, -.2, -.83)); s.export('ng_hbtss')
@tip
def triton_x():                                                           # Athene-1; resim bulunamadı, GCAT kutu + iki panel
    s = S(.7); s.box('gumus', (.9, 1.0, .6)); s.box('siyahmli', (.8, .8, .35), (0, 0, .45)); s.tube('metal', .3, .06, (0, 0, .65)); s.dish(.2, (0, -.2, -.42), (180, 0, 0)); [s.box('beyaz', (.35, .35, .05), (x, .25, -.32)) for x in (-.22, .22)]; s.box('ayna', (.6, .01, .4), (0, .505, 0), bev=0); s.wings(1.0, 1.95, .45, 0, segs=3, yoke=.15, cs=.09); s.export('triton_x')
@tip
def ossie():                                                              # çekici/taşıyıcı; resim bulunamadı, GCAT 1 m kutu
    s = S(.6); s.prism('gumus', _ngon(8, .52, 22.5), .75); [s.box('hucre', (.02, .34, .55), (.482 * math.cos(a), .482 * math.sin(a), 0), (0, 0, math.degrees(a)), bev=0) for a in np.arange(0, 6.2, .7854)]; s.tube('metal', .32, .1, (0, 0, .42)); [s.box('gri', (.18, .22, .14), (x, y, -.44)) for x in (-.18, .18) for y in (-.16, .16)]; s.thruster((0, 0, .42), .1); s.export('ossie')
@tip
def gravitas():                                                           # K2 Gravitas: 3 × 3 m yassı gövde ve çok geniş iki kanat (GCAT 40 m); resim bulunamadı
    s = S(1.8); s.box('gumus', (3.0, 3.0, .9)); s.box('gri', (3.05, 3.05, .06), (0, 0, -.47), bev=0); [s.box('ayna', (2.6, .03, .7), (0, d * 1.52, 0), bev=0) for d in (1, -1)]; [s.box('beyaz', (1.0, 1.0, .12), (x, y, -.55)) for x in (-.7, .7) for y in (-.7, .7)]; [s.dish(.3, (x, -1.2, .75)) for x in (-.8, .8)]; s.thruster((0, .8, .55), .2); [s.thruster((x, 1.5, -.2), .1, (-90, 0, 0)) for x in (-1, 1)]; s.wings(3.0, 18.4, 1.5, 0, segs=8, yoke=.8, cs=.25); s.export('gravitas')
@tip
def element1():                                                           # GCAT kutu + iki panel (12,5 m); resim bulunamadı
    s = S(1.1); s.box('gumus', (1.5, 1.6, 1.6), (0, 0, .3)); s.box('siyahmli', (1.35, 1.45, .7), (0, 0, -.85)); s.box('beyaz', (1.1, 1.2, .1), (0, 0, -1.25)); [s.dish(.22, (x, -.45, -1.4), (180, 0, 0)) for x in (-.35, .35)]; [s.box('ayna', (1.1, .03, 1.2), (0, d * .815, .3), bev=0) for d in (1, -1)]; s.tube('metal', .45, .1, (0, 0, 1.15)); s.thruster((0, 0, 1.12), .08); s.wings(1.6, 4.9, .75, .4, segs=4, yoke=.6, cs=.15); s.export('element1')
@tip
def starcatcher1():                                                       # Protostar gövdesi; resim bulunamadı, GCAT 2 × 0,8 m kutu
    s = S(.8); s.box('gumus', (.8, .8, 1.5), (0, 0, .1)); s.box('siyahmli', (.7, .7, .3), (0, 0, -.8)); s.box('buyuk_akmli', (.55, .55, .2), (0, 0, -1.0)); s.box('ayna', (.6, .02, 1.1), (0, .41, .1), bev=0); s.tube('metal', .3, .08, (0, 0, .9)); s.thruster((0, 0, .85), .06); s.bodycells((.8, .8, 1.5), (0, 0, .1), '+x-x-y', .1); s.export('starcatcher1')

# ==== yörüngede kalan üst kademeler ====
def _stage(s, r, L, m, bell, ring='gri'):
    s.cyl(m, r, L, seg=40); [s.tube(ring, r * 1.012, .1, (0, 0, z), seg=40, th=.03) for z in (-L * .5 + .06, -L * .12, L * .5 - .06)]; s.cyl('koyu', r * .9, .03, (0, 0, L / 2 + .01), seg=32); [s.rod(ring, (r * 1.02 * math.cos(a), r * 1.02 * math.sin(a), -L * .45), (r * 1.02 * math.cos(a), r * 1.02 * math.sin(a), L * .45), .03) for a in (.8, 3.9)]; s.lathe('buyuk_tungsten', [(bell * .28, -L / 2 + .1), (bell * .2, -L / 2 - bell * .25), (bell * .55, -L / 2 - bell * .8), (bell * .85, -L / 2 - bell * 1.5), (bell, -L / 2 - bell * 2.1), (bell * .95, -L / 2 - bell * 2.1), (bell * .5, -L / 2 - bell * .8)], seg=28)
@tip
def spectrum_s2(): s = S(1.5); _stage(s, 1.0, 3.6, 'beyaz', .55); [s.sphere('gri', .22, (.65 * math.cos(a), .65 * math.sin(a), -1.95), 14) for a in (0, 2.09, 4.19)]; s.tube('gri', .45, .25, (0, 0, 1.9)); s.export('spectrum_s2')   # Spectrum ikinci kademesi
@tip
def avum():                                                               # Vega dördüncü kademesi: kısa gövde, dört küresel depo, tek lüle
    s = S(1.0); s.cyl('buyuk_akmli', .95, .55, (0, 0, .35), seg=36); s.cyl('gri', .95, .5, (0, 0, .85), r2=.5, seg=36); s.tube('metal', .5, .1, (0, 0, 1.13), seg=32); s.tube('gri', .97, .08, (0, 0, .08), seg=36); [s.sphere('altin', .33, (.5 * math.cos(a), .5 * math.sin(a), -.12), 20) for a in (.785, 2.356, 3.927, 5.498)]; s.lathe('buyuk_tungsten', [(.08, -.1), (.06, -.25), (.16, -.4), (.24, -.6), (.22, -.6), (.12, -.38)], seg=24); [s.box('gri', (.15, .12, .2), (.97 * math.cos(a), .97 * math.sin(a), .35), (0, 0, math.degrees(a))) for a in (0, 1.57, 3.14, 4.71)]; s.export('avum')
@tip
def simorgh_s2(): s = S(1.8); _stage(s, .75, 7.1, 'beyaz', .4); [s.cyl('gri', .09, .3, (.45 * math.cos(a), .45 * math.sin(a), -3.75), r2=.05, seg=12) for a in (.785, 2.356, 3.927, 5.498)]; s.export('simorgh_s2')   # Simorg ikinci kademesi
@tip
def naos():                                                               # LUXEOSys/NAOS: altıgen gövde, altta kamera, iki kanat; resim bulunamadı
    s = S(1.0); s.prism('altin', _ngon(6, .9, 0), 1.6, (0, 0, .55)); [_face(s, 'buyuk_krem', a, .785, .55, .6, 1.1, .02) for a in (90, 270)]; [_face(s, 'koyu', a, .785, .55, .5, .7, .02) for a in (30, 210)]; s.tube('metal', .5, .12, (0, 0, 1.42), seg=32); s.thruster((0, 0, 1.38), .08); s.cyl('altin', .6, .6, (0, 0, -.5), seg=32); _tel(s, 'koyu', [(.5, -.75), (.5, -1.5), (.45, -1.5), (.45, -.75)], .45, -1.3); s.dish(.14, (.62, -.45, -.35), (180, 0, 0)); [s.tracker((x, .4, 1.35), .08, (-35, 0, 0)) for x in (-.35, .35)]; s.wings(1.4, 3.7, .8, .8, segs=3, yoke=.5, cs=.12); s.export('naos')
