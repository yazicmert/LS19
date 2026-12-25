# lookstar19 uydu tasarımları, grup: geo2. tools/uydu_tipleri.py tarafından çalıştırılır (S, tip, math, Matrix … oradan gelir).
# Yer eşzamanlı platformlar. Çanaklar gövdenin doğu/batı (±Y) yüzünden açılır, ağızları nadire (-Z) bakar ve odağa (gövdeye) doğru eğiktir.
MATS['geo2_canak'] = ((0.55, 0.56, 0.58), 0.0, 0.6, None); MATS['geo2_mavi'] = ((0.60, 0.67, 0.75), 0.4, 0.2, None); MATS['geo2_krem'] = ((0.80, 0.76, 0.66), 0.0, 0.6, None)
MATS['geo2_agalt'] = ((0.62, 0.45, 0.16), 0.3, 0.5, None)

MATS['geo2_bronz'] = ((1, 1, 1), 0.2, 0.35, 'geo2_b'); MATS['geo2_turkuaz'] = ((1, 1, 1), 0.2, 0.3, 'geo2_t')   # Boeing (bakır) ve SSL (turkuaz) hücreleri
class S(S):                                                          # hafif dosya: dokusuz malzemede UV bölünmesi yok, ince çubuk kapaksız, küçük kutu pahsız
    def put(s, m, tmp, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False, uv=None): super().put(m, tmp, loc, rot, smooth, uv if MATS[m][3] else 1e-9)
    def box(s, m, size, loc=(0, 0, 0), rot=(0, 0, 0), bev=None, uv=None): super().box(m, size, loc, rot, 0 if bev is None and (max(size) < 1.2 or min(size) < .1) else bev, uv)
    def rod(s, m, p, q, r, seg=6):
        p, q = Vector(p), Vector(q); d = q - p; t = bmesh.new(); bmesh.ops.create_cone(t, cap_ends=False, segments=min(seg, 6), radius1=r, radius2=r, depth=d.length); s.put(m, t, (p + q) / 2, [math.degrees(a) for a in d.to_track_quat('Z', 'Y').to_euler()], smooth=True)
    def export(s, name):
        mat('gri')
        if 'geo2_b' not in _img: _img['geo2_b'] = cell_tex('geo2_b', (0.40, 0.23, 0.14), (0.78, 0.55, 0.36)); _img['geo2_t'] = cell_tex('geo2_t', (0.12, 0.30, 0.44), (0.62, 0.70, 0.76))
        super().export(name)
def g2_dish(s, r, loc=(0, 0, 0), rot=(0, 0, 0), m='beyaz', fd=.6, seg=24, feed=False):   # hafif parabol (az halka); feed: ortada besleme ve üç ayak
    f = 2 * r * fd; z = lambda q: q * q / (4 * f); T = s.M; s.M = T @ Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    s.lathe(m, [(r * i / 4, z(r * i / 4)) for i in range(5)] + [(r, z(r) - .04 * r)] + [(r * i / 2, z(r * i / 2) - .04 * r) for i in (1, 0)], seg=seg); s.cyl('gri', .2 * r, .12 * r, (0, 0, -.08 * r), seg=8)
    if feed: [s.rod('gri', (r * .8 * math.cos(a), r * .8 * math.sin(a), z(r * .8)), (0, 0, f * .92), r * .018, 4) for a in (0, 2.094, 4.189)]; s.cyl('gri', r * .13, r * .1, (0, 0, f * .92), seg=8)
    s.M = T
def g2_body(s, w, d, h, foil='altin', rad='ayna', deck=None, over=0, lae=True, zr=None):
    """Haberleşme gövdesi: ±X kuzey/güney ışınım yüzeyleri, nadirde anten güvertesi, başucunda ayırma halkası ve yörünge motoru."""
    s.box(foil, (w, d, h))
    for x in (-1, 1):
        s.box(rad, (.05, d * .97 + over, (zr or h * .94)), (x * (w / 2 + .03), 0, 0)); [s.box('gri', (.02, d * .97 + over, .025), (x * (w / 2 + .06), 0, z * h), bev=0) for z in (-.24, 0, .24)]
    s.box(deck or foil, (w * .94, d * .94, .08), (0, 0, -h / 2 - .04)); s.tube('metal', min(w, d) * .33, .16, (0, 0, h / 2 + .07))
    if lae: s.thruster((0, 0, h / 2), .17)
    [s.cyl('koyu', .05, .14, (x * w * .42, y * d * .42, h / 2 + .06), r2=.08, seg=10) for x in (-1, 1) for y in (-1, 1)]; s.tracker((w * .3, d * .3, h / 2), .09, (30, 0, 0)); s.tracker((-w * .3, d * .3, h / 2), .09, (30, 0, 0))
def g2_refl(s, d, h, side, x, r, z=None, gap=.3, tilt=20, m='beyaz', fd=.6, e=1, seg=24, feed=True, xb=None, zb=None):
    """Yandan açılan ofset yansıtıcı, kolu ve güverte kenarındaki besleme boynuzu. e: X yönünde oval oranı."""
    z = -h * .2 if z is None else z; y = side * (d / 2 + gap + r * math.cos(math.radians(tilt))); T = s.M; xb = x * .7 if xb is None else xb; zb = z + r * .5 if zb is None else zb
    s.M = T @ Matrix.Translation((x, y, z)) @ Matrix.Diagonal((e, 1, 1, 1)); g2_dish(s, r, (0, 0, 0), (180 - side * tilt, 0, 0), m, fd, seg); s.M = T
    [s.rod('gri', (xb + q * .22, side * d * .49, zb), (x + q * .18 * r, y, z + .06 * r), .035) for q in (-1, 1)]
    if feed: v = Vector((x - xb, y - side * d * .4, z + h / 2 + .3)).normalized(); p = Vector((xb, side * d * .38, -h / 2 - .3)); s.box('altin', (.34, .3, .4), (xb, side * d * .38, -h / 2 - .2)); s.rod('anten', p, p + v * .45, .11, 10)
def g2_rim(r, tilt, side, c, fd, back):                                  # ofset çanağın gövdeye en yakın kenar noktası
    M = Matrix.Translation(c) @ Matrix.Rotation(math.radians(180 - side * tilt), 4, 'X'); f = 2 * r * fd; zz = r * r / (4 * f); a, b = M @ Vector((0, r, zz)), M @ Vector((0, -r, zz)); return a if abs(a.y) < abs(b.y) else b
def g2_mesh(s, r, c, root, side=-1, tilt=25, fd=.6, style='truss', m='ag', e=1, n=18, ex=0, wire='gri', depth=.16):
    """Açılır ağ yansıtıcı. truss: çevre kafesli (AstroMesh); rib: şemsiye kaburgalı. root: kolun gövdedeki kökü."""
    T = s.M; f = 2 * r * fd; z = lambda q: q * q / (4 * f); s.M = T @ Matrix.Translation(c) @ Matrix.Rotation(math.radians(180 - side * tilt), 4, 'X') @ Matrix.Diagonal((e, 1, 1, 1))
    s.lathe(m, [(r * i / 5, z(r * i / 5)) for i in range(6)] + [(r * i / 3, z(r * i / 3) - .02 * r) for i in (3, 2, 1, 0)], seg=36); P = lambda k, q, zz: (q * math.cos(k * 2 * math.pi / n), q * math.sin(k * 2 * math.pi / n), zz)
    if style == 'truss':
        b = z(r) - depth * r
        for k in range(n):
            s.rod(wire, P(k, r, z(r)), P(k + 1, r, z(r)), .008 * r, 4); s.rod(wire, P(k, r, b), P(k + 1, r, b), .008 * r, 4); s.rod(wire, P(k, r, z(r)), P(k, r, b), .007 * r, 4); s.rod(wire, P(k, r, b), P(k + 1, r, z(r)), .004 * r, 4)
        for k in range(0, n, 3): s.rod(wire, P(k, r, b), P(k + n // 2, r, b), .002 * r, 3)
    else:
        for k in range(n): [s.rod(wire, P(k, r * q / 4 + .001, z(r * q / 4) - .02 * r - .05 * r * (1 - q / 4)), P(k, r * (q + 1) / 4, z(r * (q + 1) / 4) - .02 * r - .05 * r * (1 - (q + 1) / 4)), .007 * r, 4) for q in range(4)]
        s.cyl(wire, .08 * r, .14 * r, (0, 0, -.06 * r), seg=12)
    s.M = T; q = g2_rim(r, tilt, side, c, fd, 0); q = Vector(q) if style == 'truss' else Vector(c)
    k = Vector(root); el = Vector((ex, k.y + side * .9, (k.z * .55 + q.z * .45))); s.rod('karbon', k, el, .09, 8); s.rod('karbon', el, q, .07, 8); s.sphere('metal', .16, el, 10)
def g2_wing(s, x0, span, w, segs=4, cell='hucre', yoke=1.5, z=0, y=0, rot=0, cross=None, cw=None, back='arka', cs=None, plate=False):
    """Kanat çifti: span uçtan uca. cross: yan panelleri olan bölmenin sırası (haç biçimi). plate: ilk üçgen levha."""
    l = span / 2 - x0 - yoke; L = l / segs; cw = cw or w; cs = cs or w / 10; T = s.M
    for d in (1, -1):
        s.array(w, l, (d * x0, y, z), d, segs=segs, yoke=yoke, cell=cell, cs=cs, back=back, rot=rot * d, t=.05)
        s.M = T @ Matrix.Translation((d * x0, y, z)) @ Matrix.Rotation(math.pi if d < 0 else 0, 4, 'Z') @ Matrix.Rotation(math.radians(rot * d), 4, 'X')
        if plate: s.prism(back if plate is True else plate, [(yoke * .35, -.12), (yoke * .97, -w * .46), (yoke * .97, w * .46), (yoke * .35, .12)], .04)
        if cross is not None:
            X = yoke + L * (cross + .5)
            for q in (1, -1): Y = q * (w / 2 + cw / 2 + .05); s.box(back, (L * .97, cw, .05), (X, Y, 0), bev=0); s.box(cell, (L * .94, cw * .96, .015), (X, Y, .03), bev=0, uv=1 / (cs * 2)); [s.box('metal', (.12, .2, .07), (X + a * L * .35, q * (w / 2 + .02), 0), bev=0) for a in (-1, 1)]
        s.M = T
def g2_rosa(s, x0, span, w, yoke=1.0, cell='hucre_bakir', z=0, blankets=1):   # rulodan açılan esnek örtü ve iki kenar borusu
    T = s.M; l = span / 2 - x0 - yoke
    for d in (1, -1):
        s.M = T @ Matrix.Translation((d * x0, 0, z)) @ Matrix.Rotation(math.pi if d < 0 else 0, 4, 'Z'); s.rod('metal', (0, 0, 0), (yoke, 0, 0), .07, 8); s.cyl('gri', .09, w * 1.04, (yoke, 0, 0), (90, 0, 0), seg=10); s.cyl('metal', .06, w * 1.04, (yoke + l, 0, 0), (90, 0, 0), seg=10)
        [s.rod('koyu', (yoke, y * w * .5, 0), (yoke + l, y * w * .5, 0), .045, 6) for y in (-1, 1)]; s.box('yama', (l, w * .94, .012), (yoke + l / 2, 0, 0), bev=0)
        n = max(3, round(l / 1.1)); [s.box(cell, (l / n * .95, w * .92, .012), (yoke + l * (i + .5) / n, 0, .012), bev=0, uv=1 / .4) for i in range(n)]
    s.M = T
def g2_deck(s, x, y, r, h, up=.5, m='beyaz', aim=(180, 0, 0), foot='gri'):    # nadir güvertesinde yönlendirilebilir küçük çanak
    s.rod(foot, (x, y, -h / 2), (x, y, -h / 2 - up), max(.04, r * .12), 8); g2_dish(s, r, (x, y, -h / 2 - up), aim, m, .4, 18, True)
def g2_tower(s, w, d, h, th, foil='altin', r=.8, m='beyaz', sub=True):          # nadir güvertesinde kule: Gregoryen anten
    z = -h / 2; [s.rod('karbon', (x * w / 2, y * d / 2, z), (x * w * .36, y * d * .36, z - th), .05, 6) for x in (-1, 1) for y in (-1, 1)]; s.box(foil, (w * .7, d * .7, th * .45), (0, 0, z - th * .23)); s.box('karbon', (w * .8, d * .8, .06), (0, 0, z - th))
    g2_dish(s, r, (0, 0, z - th - .12), (180, 0, 0), m, .4, 20, True)
def g2_horns(s, pts, h, r=.12, l=.4, m='anten'): [s.cyl(m, r, l, (x, y, -h / 2 - l / 2 - .05), r2=r * .45, seg=12) for x, y in pts]
def g2_omni(s, x, y, h, l=1.0): s.rod('metal', (x, y, -h / 2), (x, y, -h / 2 - l), .03); s.cyl('beyaz', .07, .25, (x, y, -h / 2 - l), seg=10)
def g2_pps(s, w, d, h):                                                       # elektrikli iticili açılır kollar (başucu köşeleri)
    for x in (-1, 1): s.rod('gri', (x * w * .4, d * .35, h / 2 - .1), (x * (w * .5 + .25), d * .5 + .25, h / 2 + .2), .05); s.box('gumus', (.36, .36, .2), (x * (w * .5 + .25), d * .5 + .25, h / 2 + .25)); s.cyl('koyu', .1, .1, (x * (w * .5 + .25), d * .5 + .25, h / 2 + .4), seg=12)

# ==== Thales Alenia Space, Spacebus NEO ====
@tip
def ses17():                                                         # resim: her yanda dört Ka bandı çanağı, haç biçimli koyu kanatlar, üçgen kök levhası
    s = S(1.6); w, d, h = 2.5, 2.4, 4.6; g2_body(s, w, d, h, 'gumus', 'beyaz', 'altin'); s.box('altin', (w * 1.01, d * 1.02, 1.1), (0, 0, h / 2 - .75)); s.box('altin', (1.7, 1.6, .5), (0, 0, -h / 2 - .3)); g2_deck(s, 0, 0, .5, h + 1, .3)
    for sd in (-1, 1): [g2_refl(s, d, h, sd, x, 1.0, z, gap=g, seg=24, xb=x * .5) for x, z, g in ((-1.9, -.6, .5), (-.75, -1.5, 1.6), (.75, -1.5, 1.6), (1.9, -.6, .5))]
    g2_wing(s, w / 2, 46, 2.9, 4, 'hucre_koyu', 2.6, cross=2, plate='beyaz'); g2_pps(s, w, d, h); s.export('ses17')
@tip
def konnect_vhts():                                                  # çok yüksek gövde (8,8 m), dört büyük Ka bandı çanağı
    s = S(1.8); w, d, h = 2.5, 2.4, 7.4; g2_body(s, w, d, h, 'gumus', 'beyaz', 'altin'); s.box('altin', (w * 1.01, d * 1.02, 1.6), (0, 0, h / 2 - 1)); s.box('siyahmli', (2.0, 1.9, 1.1), (0, 0, -h / 2 - .55)); g2_horns(s, [(x, y) for x in (-.55, 0, .55) for y in (-.5, .5)], h + 2.2, .16, .3)
    for sd in (-1, 1): [g2_refl(s, d, h, sd, x, 1.45, -h * .22, gap=.7, xb=x * .4) for x in (-1.55, 1.55)]
    g2_wing(s, w / 2, 45, 2.9, 4, 'hucre_koyu', 2.6, cross=2, plate='beyaz', z=.8); g2_pps(s, w, d, h); s.export('konnect_vhts')
@tip
def eutelsat_10b():                                                  # iki yanda ikişer ayrı boy çanak ve güvertede çok demetli anten kulesi
    s = S(1.8); w, d, h = 2.5, 2.4, 6.4; g2_body(s, w, d, h, 'altin', 'beyaz'); g2_tower(s, 2.1, 2.0, h, 1.6, 'gumus', .85)
    for sd, r1, r2 in ((-1, 1.35, 1.35), (1, 1.6, 1.0)): g2_refl(s, d, h, sd, -1.5, r1, -1.4, gap=.6, xb=-.6); g2_refl(s, d, h, sd, 1.5, r2, -1.0, gap=.6, xb=.6)
    g2_wing(s, w / 2, 45, 2.9, 4, 'hucre_koyu', 2.6, cross=2, plate='beyaz', z=.6); g2_pps(s, w, d, h); s.export('eutelsat_10b')
@tip
def astra_1p():                                                      # yayın uydusu: her yanda tek büyük çift ızgaralı çanak ve yanında küçüğü
    s = S(1.7); w, d, h = 2.4, 2.4, 5.6; g2_body(s, w, d, h, 'altin', 'ayna'); g2_tower(s, 1.7, 1.7, h, 2.0, 'altin', .55)
    g2_refl(s, d, h, -1, 0, 1.75, -1.2, gap=.5); g2_refl(s, d, h, 1, 0, 1.75, -1.2, gap=.5); g2_refl(s, d, h, 1, -1.9, .7, .9, gap=.4, xb=-.9, feed=False)
    g2_wing(s, w / 2, 45, 2.7, 5, 'hucre_koyu', 2.4, cross=3, plate='beyaz', z=.6); g2_pps(s, w, d, h); s.export('astra_1p')

@tip
def spacebus_3000b3():                                               # Galaxy 17 / Star One C2: ince gövde, iki yan çanak, dört panelli uzun kanat
    s = S(1.4); w, d, h = 1.8, 2.3, 3.2; g2_body(s, w, d, h, 'altin', 'ayna'); g2_refl(s, d, h, -1, 0, 1.3, -.4); g2_refl(s, d, h, 1, 0, 1.3, -.4); s.box('altin', (1.1, 1.3, .6), (0, 0, -h / 2 - .3)); g2_horns(s, [(-.3, 0), (.3, 0)], h + 1.2, .17, .45); g2_wing(s, w / 2, 36.5, 2.2, 5, 'hucre_koyu', 2.2); s.export('spacebus_3000b3')

# ==== Airbus Eurostar ailesi ==== (altın folyo, koyu mavi kanat; resim: Eutelsat 9B, Inmarsat-4/-6)
@tip
def eurostar_3000e():                                                # tümü elektrikli büyük E3000: dört çanak + faz dizili/çok demetli yük
    s = S(1.6); w, d, h = 2.4, 2.6, 4.7; g2_body(s, w, d, h, 'altin', 'ayna'); s.box('altin', (1.7, 1.8, .7), (0, 0, -h / 2 - .35)); s.box('karbon', (.9, .9, .1), (-.35, 0, -h / 2 - .75)); s.patches(5, 5, .8, .8, (-.35, 0, -h / 2 - .83), .06); g2_deck(s, .55, .5, .35, h + 1.4, .25)
    for sd in (-1, 1): [g2_refl(s, d, h, sd, x, 1.2, -.9, gap=.5, m='geo2_canak', xb=x * .5) for x in (-1.3, 1.3)]
    g2_wing(s, w / 2, 39.3, 2.3, 5, yoke=2.2, cross=3, cw=2.0); g2_pps(s, w, d, h); s.export('eurostar_3000e')
@tip
def turksat_5a():                                                    # Ku bandı: iki büyük yan çanak, kulede üçüncü anten
    s = S(1.5); w, d, h = 2.3, 2.5, 4.0; g2_body(s, w, d, h, 'altin', 'ayna'); g2_tower(s, 1.5, 1.5, h, 1.3, r=.6, m='geo2_canak'); g2_refl(s, d, h, -1, 0, 1.45, m='geo2_canak'); g2_refl(s, d, h, 1, 0, 1.45, m='geo2_canak')
    g2_wing(s, w / 2, 34, 2.3, 4, yoke=2.0); g2_pps(s, w, d, h); s.export('turksat_5a')
@tip
def turksat_5b():                                                    # Ku ve Ka bandı: her yanda iki çanak, güvertede iki yönlendirilebilir anten
    s = S(1.5); w, d, h = 2.3, 2.6, 4.2; g2_body(s, w, d, h, 'altin', 'ayna'); s.box('altin', (1.5, 1.6, .5), (0, 0, -h / 2 - .25)); g2_deck(s, -.45, .3, .38, h + 1, .3); g2_deck(s, .45, -.3, .38, h + 1, .3)
    for sd, r in ((-1, 1.15), (1, 1.15)): [g2_refl(s, d, h, sd, x, r, -.7, gap=.45, m='geo2_canak', xb=x * .5) for x in (-1.25, 1.25)]
    g2_wing(s, w / 2, 34, 2.3, 4, yoke=2.0, cross=2, cw=1.6); g2_pps(s, w, d, h); s.export('turksat_5b')
@tip
def inmarsat_6():                                                    # resim: 9 m'lik çevre kafesli altın ağ, güverte ucunda büyük beyaz çanaklar, beş bölmeli kanat, sonunda dar yan panel
    s = S(1.7); w, d, h = 2.5, 2.6, 6.2; g2_body(s, w, d, h, 'altin', 'beyaz', over=.5); g2_deck(s, 0, -.2, 1.05, h, .9, 'geo2_krem'); [g2_deck(s, x, y, .4, h, .45, 'geo2_krem') for x, y in ((-1.2, .95), (1.2, .95), (-1.25, -1.1), (1.25, -1.1))]
    [s.cyl('geo2_krem', .22, .3, (x, 1.75, 1.3 + z), (90, 0, 0), seg=16) for x in (-.4, .4) for z in (0, .7)]; s.box('gri', (1.2, .6, 1.4), (0, 1.35, 1.6)); s.box('siyahmli', (1.6, .3, 2.6), (0, -1.45, -.6)); s.box('gri', (1.3, .04, 2.3), (0, -1.62, -.6))
    g2_mesh(s, 4.5, (0, -7.6, 2.6), (0, -1.3, 2.4), tilt=22, m='geo2_agalt', depth=.26, wire='koyu', n=16); g2_wing(s, w / 2, 47, 2.4, 5, 'hucre_koyu', 2.6, cross=3, cw=1.3); g2_pps(s, w, d, h); s.export('inmarsat_6')
@tip
def syracuse_4b():                                                   # askeri X/Ka: güvertede sık yönlendirilebilir çanaklar ve diziler, yanda iki çanak
    s = S(1.5); w, d, h = 2.3, 2.4, 4.0; g2_body(s, w, d, h, 'altin', 'ayna'); [g2_deck(s, x, y, r, h, u) for x, y, r, u in ((-.7, -.7, .4, .5), (.7, -.7, .4, .5), (-.75, .75, .3, .4), (.75, .75, .3, .4), (0, 0, .5, 1.0))]; [s.box('karbon', (.55, .55, .12), (x, 0, -h / 2 - .14)) for x in (-.85, .85)]
    g2_refl(s, d, h, -1, 0, 1.2); g2_refl(s, d, h, 1, 0, 1.2); g2_wing(s, w / 2, 30, 2.3, 4, yoke=1.9); g2_pps(s, w, d, h); s.export('syracuse_4b')
@tip
def optus_x():                                                       # esnek yük: her yanda üç küçük çanak
    s = S(1.5); w, d, h = 2.3, 2.4, 4.4; g2_body(s, w, d, h, 'altin', 'ayna'); s.box('altin', (1.6, 1.6, .5), (0, 0, -h / 2 - .25)); s.box('karbon', (1.1, 1.1, .12), (0, 0, -h / 2 - .56))
    for sd in (-1, 1): [g2_refl(s, d, h, sd, x, .9, z, gap=g, m='geo2_canak', xb=x * .5, seg=24) for x, z, g in ((-1.9, -.4, .4), (0, -1.2, 1.1), (1.9, -.4, .4))]
    g2_wing(s, w / 2, 38, 2.3, 5, yoke=2.1); g2_pps(s, w, d, h); s.export('optus_x')
@tip
def eurostar_3000s():                                                # resim (Eutelsat 9B): altın gövde, iki yanda büyük gri çanak, kulede Gregoryen anten
    s = S(1.5); w, d, h = 2.3, 2.4, 3.7; g2_body(s, w, d, h, 'altin', 'siyahmli'); g2_tower(s, 1.5, 1.5, h, 1.4, r=.55, m='geo2_canak'); g2_refl(s, d, h, -1, 0, 1.3, m='geo2_canak'); g2_refl(s, d, h, 1, 0, 1.3, m='geo2_canak'); g2_wing(s, w / 2, 35, 2.2, 4, yoke=2.0); s.export('eurostar_3000s')
@tip
def eurostar_3000m():                                                # Astra 3B / 1N: üç yan çanak, haç biçimli kanat ucu
    s = S(1.6); w, d, h = 2.4, 2.6, 4.8; g2_body(s, w, d, h, 'altin', 'siyahmli'); g2_tower(s, 1.6, 1.6, h, 1.2, r=.6, m='geo2_canak'); g2_refl(s, d, h, -1, -1.35, 1.2, -.8, m='geo2_canak', xb=-.6); g2_refl(s, d, h, -1, 1.35, 1.2, -.8, m='geo2_canak', xb=.6); g2_refl(s, d, h, 1, 0, 1.5, -.9, m='geo2_canak')
    g2_wing(s, w / 2, 39.8, 2.3, 5, yoke=2.2, cross=3, cw=1.2); s.export('eurostar_3000m')
@tip
def skybrasil_1():                                                   # Ku/Ka yayın: Brezilya'ya dönük dört büyük çanak
    s = S(1.6); w, d, h = 2.4, 2.6, 5.1; g2_body(s, w, d, h, 'altin', 'siyahmli'); s.box('altin', (1.5, 1.7, .8), (0, 0, -h / 2 - .4)); g2_deck(s, 0, 0, .45, h + 1.6, .2, 'geo2_canak')
    for sd in (-1, 1): g2_refl(s, d, h, sd, -1.45, 1.35, -1.1, gap=.45, m='geo2_canak', xb=-.6); g2_refl(s, d, h, sd, 1.3, 1.05, -.8, gap=.45, m='geo2_canak', xb=.6)
    g2_wing(s, w / 2, 39, 2.3, 5, yoke=2.2, cross=3, cw=2.0); s.export('skybrasil_1')
@tip
def t16():                                                           # DirecTV T16: Ku/Ka/ters bant yayın
    s = S(1.5); w, d, h = 2.4, 2.4, 3.9; g2_body(s, w, d, h, 'altin', 'siyahmli'); g2_tower(s, 1.3, 1.3, h, 1.1, r=.45, m='geo2_canak'); g2_refl(s, d, h, -1, 0, 1.35, -.5, m='geo2_canak'); g2_refl(s, d, h, 1, 0, 1.35, -.5, m='geo2_canak'); g2_refl(s, d, h, 1, 2.1, .6, .9, m='geo2_canak', xb=.9, feed=False); g2_refl(s, d, h, -1, 2.1, .6, .9, m='geo2_canak', xb=.9, feed=False)
    g2_wing(s, w / 2, 30.8, 2.3, 4, yoke=1.9, cross=2, cw=2.0); s.export('t16')
@tip
def skynet_5d():                                                     # askeri X/UHF: güvertede dört yönlendirilebilir çanak, dizi ve UHF sarmal antenler
    s = S(1.5); w, d, h = 2.4, 2.6, 4.2; g2_body(s, w, d, h, 'altin', 'siyahmli'); s.box('karbon', (.95, .95, .14), (0, 0, -h / 2 - .16)); s.patches(4, 4, .85, .85, (0, 0, -h / 2 - .26), .07); [g2_deck(s, x, y, .45, h, .55) for x in (-.85, .85) for y in (-.9, .9)]
    for x in (-1.7, 1.7):                                                    # UHF sarmallar
        for y in (-1, 1): s.rod('gri', (x * .6, y * 1.25, -.6), (x, y * 2.1, -1.2), .05); s.cyl('metal', .28, .06, (x, y * 2.1, -1.2), seg=16); s.rod('beyaz', (x, y * 2.1, -1.2), (x, y * 2.1, -3.0), .05); [s.tube('bakir', .15, .03, (x, y * 2.1, -1.5 - .3 * k), seg=8, th=.15) for k in range(5)]
    g2_wing(s, w / 2, 34, 2.3, 4, yoke=2.0); s.export('skynet_5d')
@tip
def inmarsat_4():                                                    # resim: uzun gövde, boy ekseninin ucunda 9 m çevre kafesli gümüş ağ, düz uzun kanatlar
    s = S(1.7); w, d, h = 2.3, 2.9, 7; g2_body(s, w, d, h, 'gumus', 'ayna'); s.box('siyahmli', (1.9, .35, 2.6), (0, -1.6, 1.2)); [s.cyl('beyaz', .1, .12, (-.75 + .3 * i, -1.82, .2 + .33 * j), (90, 0, 0), seg=8) for i in range(6) for j in range(7)]; g2_horns(s, [(-.5, 0), (.5, 0)], h, .3, .7); g2_omni(s, .9, 1.0, h)
    g2_mesh(s, 4.8, (0, -7.4, 7.2), (0, -1.3, 3.4), tilt=30, wire='metal', m='geo2_canak', depth=.3, n=16); g2_wing(s, w / 2, 45, 2.3, 6, yoke=2.2, z=-.8); s.export('inmarsat_4')
@tip
def alphasat():                                                      # resim: altın ön yüz, siyah yan levha, 11 m ağ anten, ikinci bölmede haç
    s = S(1.8); w, d, h = 2.8, 2.5, 6.4; g2_body(s, w, d, h, 'altin', 'siyahmli', over=.5); s.box('beyaz', (1.9, .35, 2.4), (0, -1.4, 1.4)); [s.cyl('gri', .1, .1, (-.75 + .3 * i, -1.6, .5 + .33 * j), (90, 0, 0), seg=8) for i in range(6) for j in range(6)]; [g2_deck(s, x, y, .33, h, .4) for x, y in ((-.7, .5), (.7, .5), (0, -.6))]
    s.box('gri', (.6, .5, .6), (.6, 1.4, -2.4)); s.cyl('cam', .1, .3, (.6, 1.4, -2.8)); g2_mesh(s, 5.5, (0, -8.4, 6.9), (0, -1.2, 3.1), tilt=28, m='beyaz', wire='metal', depth=.3, n=16); g2_wing(s, w / 2, 40, 2.8, 4, yoke=2.4, cross=1, cw=1.1); s.export('alphasat')
@tip
def asiastar():                                                      # WorldSpace radyo uydusu: iki büyük L bandı çanağı, uzun ince kanatlar
    s = S(1.2); w, d, h = 1.7, 2.1, 2.6; g2_body(s, w, d, h, 'altin', 'ayna'); g2_refl(s, d, h, -1, 0, 1.2, -.3); g2_refl(s, d, h, 1, 0, 1.2, -.3); g2_horns(s, [(-.4, 0), (.4, 0)], h, .2, .5); g2_omni(s, .6, .6, h); g2_wing(s, w / 2, 28, 1.8, 4, yoke=1.8); s.export('asiastar')
@tip
def eurostar_2000p():                                                # Hellas Sat 2 / Badr 4: iki yan çanak ve güvertede oval çanak
    s = S(1.3); w, d, h = 1.7, 2.3, 2.9; g2_body(s, w, d, h, 'altin', 'ayna'); g2_refl(s, d, h, -1, 0, 1.15, -.4, e=1.15); g2_refl(s, d, h, 1, 0, 1.15, -.4, e=1.15); s.rod('gri', (0, .5, -h / 2), (0, .35, -h / 2 - 1.3), .06); s.dish(.7, (0, .3, -h / 2 - 1.1), (155, 0, 0), feed=False); s.box('altin', (.35, .35, .6), (0, -.7, -h / 2 - .3)); g2_omni(s, .6, -.8, h); g2_wing(s, w / 2, 32, 1.9, 5, yoke=1.8); s.export('eurostar_2000p')

# ==== SSL / Maxar 1300 ailesi ==== (resim: Intelsat 40e – koyu gövde, ayna ışınım levhaları (resimdeki mavi yansıma), gri çanaklar, geniş mavi kanatlar)
def g2_ssl(s, w, d, h, span, dishes, segs=4, cross=None, cw=None, ww=2.8, tower=None, over=.5, foil='siyahmli', yoke=2.4, z=.5, cell='geo2_turkuaz', m='geo2_canak'):
    g2_body(s, w, d, h, foil, 'geo2_mavi', 'bakir', over); s.box('bakir', (w * .72, d * .7, .55), (0, 0, -h / 2 - .28)); g2_omni(s, w * .42, d * .42, h, 1.2)
    for q in dishes: g2_refl(s, d + over * .5, h, m=q[6] if len(q) > 6 else m, side=q[0], x=q[1], r=q[2], z=q[3], gap=q[4] if len(q) > 4 else .4, e=q[5] if len(q) > 5 else 1, xb=q[1] * .45)
    if tower: g2_tower(s, w * .65, d * .65, h, tower[0], 'bakir', tower[1], m)
    g2_wing(s, w / 2, span, ww, segs, cell, yoke, cross=cross, cw=cw, z=z)
@tip
def ssl1300():                                                       # C/Ku bandı: iki büyük çanak yanlarda, iki küçük
    s = S(1.5); g2_ssl(s, 2.2, 2.4, 4.4, 31, ww=3.0, segs=3, dishes=[(-1, -.6, 1.25, -.8), (1, -.6, 1.25, -.8), (1, 1.5, .75, .2), (-1, 1.5, .75, .2)]); g2_deck(s, .3, 0, .45, 5.4, .3, 'geo2_canak'); s.export('ssl1300')
@tip
def ssl1300_dbs():                                                   # yüksek güçlü yayın: iki yanda iki büyük, güvertede kule anteni, uzun gövde
    s = S(1.5); g2_ssl(s, 2.3, 2.6, 4.8, 31, [(-1, 0, 1.4, -1), (1, 0, 1.4, -1)], 5, tower=(1.1, .55), ww=2.7); s.export('ssl1300_dbs')
@tip
def ssl1300_cruci():                                                 # QuetzSat-1 / Hispasat 1E: haç biçimli kanat, Ku yayın
    s = S(1.5); g2_ssl(s, 2.2, 2.4, 4.6, 26.7, [(-1, 0, 1.3, -1), (1, -1.1, 1.0, -.9), (1, 1.1, 1.0, -.9)], 3, cross=1, cw=2.4, ww=2.5); s.export('ssl1300_cruci')
@tip
def optus_c1():                                                      # ticari Ku + askeri X/Ka/UHF: haç kanat, büyük UHF ağ çanağı ve sık güverte
    s = S(1.5); w, d, h = 2.3, 2.5, 4.8; g2_ssl(s, w, d, h, 24.9, [(1, -1.0, 1.05, -.8), (1, 1.1, 1.05, -.8), (-1, 1.2, .8, .6)], 3, cross=1, cw=2.4, ww=2.4); g2_refl(s, d, h, -1, -.6, 1.6, -1.3, m='ag', gap=.8); [g2_deck(s, x, y, .33, h, 1.0) for x, y in ((-.7, .6), (.6, .6), (0, -.7))]; g2_horns(s, [(-.8, -.4), (.8, -.4)], h + 1, .16, .5); s.export('optus_c1')
@tip
def ssl1300_large():                                                 # Intelsat 14, NSS-12, SES-4/-5: her yanda iki büyük çanak, 7–8 m'lik yığın
    s = S(1.6); g2_ssl(s, 2.4, 2.8, 5.8, 32.4, [(sd, x, r, -1.2, .5) for sd in (-1, 1) for x, r in ((-1.45, 1.4), (1.4, 1.15))], 5, tower=(1.5, .65), ww=2.7, z=1); s.export('ssl1300_large')
@tip
def ssl1300_o():                                                     # Intelsat 17/19/20: biri 3 m'ye yakın C bandı çanağı; ağır yük, geniş açıklık
    s = S(1.6); g2_ssl(s, 2.4, 2.8, 5.8, 36.1, [(-1, 0, 1.75, -1.4, .6), (1, -1.4, 1.3, -1.2, .5), (1, 1.4, 1.1, -1.0, .5)], 5, tower=(1.5, .55), ww=2.8, z=1); s.export('ssl1300_o')
@tip
def intelsat_30():                                                   # Intelsat 30/31 (DLA): Latin Amerika Ku yayını, yanlarda ikişer eş çanak
    s = S(1.6); g2_ssl(s, 2.5, 2.8, 6.2, 32.4, [(sd, x, 1.3, -1.4, .5) for sd in (-1, 1) for x in (-1.4, 1.4)], 5, tower=(1.9, .9), ww=2.8, z=1.2); s.export('intelsat_30')
@tip
def intelsat_9():                                                    # resim (Intelsat 901, MEV-1'den): bir yanda köşeleri kırık büyük kaburgalı çanak, öbüründe yuvarlak çanak; gümüş folyo
    s = S(1.5); w, d, h = 2.3, 2.5, 4.6; g2_body(s, w, d, h, 'gumus', 'ayna', 'altin'); y = d / 2 + .5 + 1.55; z0 = -.9
    s.prism('geo2_canak', [(a * 1.6 * k, b * 1.55 * j) for a, b, k, j in ((1, 1, 1, .6), (1, 1, .6, 1), (-1, 1, .6, 1), (-1, 1, 1, .6), (-1, -1, 1, .6), (-1, -1, .6, 1), (1, -1, .6, 1), (1, -1, 1, .6))], .09, (0, -y, z0), (-16, 0, 0))
    T = s.M; s.M = T @ Matrix.Translation((0, -y, z0)) @ Matrix.Rotation(math.radians(-16), 4, 'X'); s.grid('siyahmli', 3, 3, 2.3, 2.3, (0, 0, .1), .11); s.M = T; [s.rod('gri', (x, -d / 2, .4), (x, -y + .3, z0 + .25), .06) for x in (-.7, .7)]
    g2_refl(s, d, h, 1, 0, 1.25, -.8, gap=.7, m='geo2_canak'); s.box('altin', (1.5, 1.6, .7), (0, 0, -h / 2 - .35)); [g2_deck(s, x, y2, .4, h + 1.4, .25, 'geo2_canak') for x, y2 in ((-.4, -.4), (.4, .4))]; g2_wing(s, w / 2, 31, 2.0, 4, 'geo2_turkuaz', 2.3); s.export('intelsat_9')
@tip
def spainsat():                                                      # askeri X/Ka: güvertede faz dizisi, dört yönlendirilebilir çanak; büyük yan çanak yok
    s = S(1.5); w, d, h = 2.2, 2.4, 4.0; g2_ssl(s, w, d, h, 31.4, [], 5, ww=2.5); s.box('karbon', (.9, .9, .2), (0, 0, -h / 2 - .65)); s.patches(6, 6, .8, .8, (0, 0, -h / 2 - .78), .055); [g2_deck(s, x, y, .45, h, .9, 'geo2_canak') for x in (-.8, .8) for y in (-.85, .85)]; g2_horns(s, [(-.3, -.95), (.3, .95)], h + .3, .14, .5); s.export('spainsat')
@tip
def ipstar():                                                        # Thaicom 4: iki yanda ikişer Ka/Ku çok demetli çanak, yüksek gövde, geniş kısa kanat
    s = S(1.6); g2_ssl(s, 2.6, 3.0, 5.9, 26, [(sd, x, 1.3, -1.3, .5) for sd in (-1, 1) for x in (-1.35, 1.35)], 4, ww=3.0, z=1); s.box('bakir', (2.1, 2.3, .9), (0, 0, -3.4)); [g2_horns(s, [(x, y) for x in (-.7, 0, .7)], 7.6, .16, .35) for y in (-.7, .7)]; s.export('ipstar')
@tip
def viasat_1():                                                      # Ka bandı çok demetli: her yanda ikişer 2,6 m çanak, gövdeden uzak kollarda
    s = S(1.7); g2_ssl(s, 2.6, 2.9, 6.2, 26.1, [(sd, x, 1.35, -1.8, .8) for sd in (-1, 1) for x in (-1.5, 1.5)], 4, cross=2, cw=2.0, ww=2.7, z=1.2); s.box('siyahmli', (2.2, 2.3, 1.2), (0, 0, -3.7)); [s.box('karbon', (.9, .3, .8), (x, y, -3.7), (y * 20, 0, 0)) for x in (-.55, .55) for y in (-1.25, 1.25)]; s.export('viasat_1')
@tip
def sky_muster():                                                    # Ka bandı: 8,5 m yığın, her yanda ikişer eğik küme (toplam dokuz çanak sınıfı)
    s = S(1.7); g2_ssl(s, 2.6, 2.9, 6.0, 26, [(-1, -1.7, 1.1, -1.0, .5), (-1, 0, 1.0, -2.2, 1.7), (-1, 1.7, 1.1, -1.0, .5), (1, -1.7, 1.1, -1.0, .5), (1, 0, 1.0, -2.2, 1.7), (1, 1.7, 1.1, -1.0, .5)], 4, ww=2.8, z=1.4); s.box('bakir', (2.1, 2.2, 1.1), (0, 0, -3.5)); [g2_deck(s, x, 0, .4, 8.1, .25, 'geo2_canak') for x in (-.55, .55)]; s.export('sky_muster')
@tip
def jupiter_1300():                                                  # EchoStar 17/19 (Jupiter 1/2): iki yanda ikişer 2,4 m Ka çanağı, siyah besleme kulesi
    s = S(1.6); g2_ssl(s, 2.5, 2.8, 5.6, 26.1, [(sd, x, 1.25, -1.3, .6) for sd in (-1, 1) for x in (-1.35, 1.35)], 4, ww=2.9, z=1.2); s.box('karbon', (1.9, 2.1, 1.5), (0, 0, -3.6)); [s.box('gri', (.75, .12, .7), (x, y, -3.6)) for x in (-.45, .45) for y in (-1.08, 1.08)]; s.export('jupiter_1300')
@tip
def jupiter_3():                                                     # Jupiter 3 (EchoStar XXIV): 127 ft (38,7 m) açıklık, on dört panel: yedişer panelli, haç biçimli kanat; dört büyük Ka çanağı
    s = S(1.8); w, d, h = 2.9, 3.1, 6.6; g2_body(s, w, d, h, 'siyahmli', 'geo2_mavi', 'bakir', 1.0); s.box('karbon', (2.3, 2.4, 1.2), (0, 0, -h / 2 - .6)); [s.box('gri', (.8, .1, .8), (x, y, -h / 2 - .6)) for x in (-.55, .55) for y in (-1.24, 1.24)]
    for sd in (-1, 1): [g2_refl(s, d + .5, h, sd, x, 1.6, -1.6, gap=.8, m='geo2_canak', xb=x * .4) for x in (-1.75, 1.75)]; g2_refl(s, d + .5, h, sd, 0, .8, 1.6, gap=.4, m='geo2_canak', feed=False)
    g2_wing(s, w / 2, 38.7, 2.9, 5, 'hucre_koyu', 2.8, cross=3, cw=2.7, z=1.2); g2_pps(s, w, d, h); s.export('jupiter_3')
@tip
def vantage():                                                       # Telstar 18V/19V, Hispasat 30W-6: geniş C/Ku + Ka çok demetli karma yük, 7 m çanak açıklığı
    s = S(1.7); g2_ssl(s, 2.5, 2.8, 6.2, 26.1, [(-1, -1.3, 1.2, -1.6, .5), (-1, 1.3, 1.2, -1.6, .5), (1, -.8, 1.35, -1.6, .5), (1, 1.7, .75, -.6, .4), (-1, 0, .6, 1.6, .3)], 4, ww=2.8, z=1.4, tower=(1.8, .7)); s.export('vantage')
@tip
def ssl1300_ep():                                                    # Azerspace-2, Eutelsat 7C, Nusantara Satu: orta boy, elektrikli itki, üç çanak
    s = S(1.5); w, d, h = 2.2, 2.5, 4.4; g2_ssl(s, w, d, h, 27, [(-1, -1.2, 1.05, -.9), (-1, 1.2, 1.05, -.9), (1, 0, 1.3, -.9)], 4, ww=2.7, tower=(.9, .45)); g2_pps(s, w, d, h); s.export('ssl1300_ep')
@tip
def galaxy_31():                                                     # C bandı televizyon: iki büyük çanak, kısa gövde
    s = S(1.5); w, d, h = 2.2, 2.6, 4.0; g2_ssl(s, w, d, h, 27, [(-1, 0, 1.45, -.8, .5), (1, 0, 1.45, -.8, .5)], 4, ww=2.6); g2_pps(s, w, d, h); g2_horns(s, [(-.5, .5), (.5, .5), (0, -.5)], h + 1.1, .17, .5); s.export('galaxy_31')
@tip
def galaxy_35():                                                     # Galaxy 35/36: üst üste fırlatılan kısa kanatlı C bandı ikilisi (12 m açıklık)
    s = S(1.5); w, d, h = 2.4, 2.6, 4.2; g2_ssl(s, w, d, h, 12, [(-1, 0, 1.4, -.8, .5), (1, 0, 1.4, -.8, .5)], 2, ww=2.8, yoke=1.0); g2_horns(s, [(-.5, .5), (.5, .5), (0, -.5)], h + 1.1, .17, .5); s.export('galaxy_35')
@tip
def brisat():                                                        # BRIsat: C/Ku/Ka; güvertede dizi hâlinde küçük çanaklar
    s = S(1.4); w, d, h = 2.2, 2.4, 3.3; g2_ssl(s, w, d, h, 31, [(-1, -1.1, 1.0, -.6), (-1, 1.1, 1.0, -.6), (1, -1.1, 1.0, -.6), (1, 1.1, 1.0, -.6)], 4); [g2_deck(s, x, y, .38, h + 1.1, .3, 'geo2_canak') for x in (-.55, .55) for y in (-.5, .5)]; g2_deck(s, 0, 0, .3, h + 1.1, .7, 'geo2_canak'); s.export('brisat')
@tip
def mbsat():                                                         # S bandı ses/video yayını: 12 m'lik şemsiye kaburgalı ağ çanak
    s = S(1.6); w, d, h = 2.2, 2.4, 4.0; g2_ssl(s, w, d, h, 31, [(1, 0, 1.1, -.8)], 4); g2_mesh(s, 6, (0, -8.6, 4.6), (0, -1.2, 1.9), tilt=28, style='rib', n=16); s.box('siyahmli', (1.4, .3, 1.8), (0, -1.45, .4)); s.export('mbsat')
@tip
def ico_g1():                                                        # ICO G1: 12 m ağ çanak, S bandı besleme dizisi; ağır, yüksek gövde
    s = S(1.7); w, d, h = 2.4, 2.8, 5.8; g2_ssl(s, w, d, h, 30, [(1, 0, .8, -1.4)], 4, z=.2); g2_mesh(s, 6, (0, -9, 6.0), (0, -1.4, 2.8), tilt=30, style='rib', n=20); s.box('beyaz', (2.0, .3, 2.6), (0, -1.6, .6)); [s.cyl('gri', .13, .08, (-.75 + .5 * i, -1.8, -.4 + .5 * j), (90, 0, 0), seg=8) for i in range(4) for j in range(5)]; s.export('ico_g1')
@tip
def terrestar_1():                                                   # TerreStar-1: 18 m altın ağ, kasnaklı kafes
    s = S(1.8); w, d, h = 2.5, 2.8, 6.0; g2_ssl(s, w, d, h, 32.4, [(1, 0, .75, -1.6)], 5, z=0); g2_mesh(s, 9, (0, -12.6, 8.0), (0, -1.4, 2.9), tilt=30, n=20, m='geo2_agalt', depth=.12); s.box('beyaz', (2.0, .3, 2.8), (0, -1.6, .8)); [s.cyl('gri', .13, .08, (-.75 + .5 * i, -1.8, -.4 + .5 * j), (90, 0, 0), seg=8) for i in range(4) for j in range(6)]; s.export('terrestar_1')
@tip
def echostar_21():                                                   # EchoStar XXI (TerreStar-2): 18 m ağ, haç biçimli kanat ucu
    s = S(1.8); w, d, h = 2.5, 2.8, 6.0; g2_ssl(s, w, d, h, 32.4, [(1, 0, .9, -1.4)], 4, z=0, cross=2, cw=2.2, ww=2.7); g2_mesh(s, 9, (0, -12.4, 8.0), (0, -1.4, 2.9), tilt=30, n=24, style='rib', depth=.12); s.box('siyahmli', (2.0, .3, 2.8), (0, -1.6, .8)); g2_pps(s, w, d, h); s.export('echostar_21')
@tip
def sirius_xm5():                                                    # Sirius FM-5/-6, XM-5: 9 m sınıfı ağ yansıtıcı, X bandı yer bağlantısı çanakları
    s = S(1.6); w, d, h = 2.3, 2.6, 5.0; g2_ssl(s, w, d, h, 28, [(1, .3, .7, -1.2)], 4, z=0, ww=2.7); g2_mesh(s, 4.6, (0, -7.2, 4.6), (0, -1.3, 2.3), tilt=28, style='rib', n=16, m='geo2_agalt'); s.cyl('siyahmli', .75, .4, (0, -1.5, .7), (90, 0, 0), seg=20); [s.cyl('gri', .14, .5, (.42 * math.cos(a), -1.8, .7 + .42 * math.sin(a)), (90, 0, 0), seg=10) for a in np.arange(0, 6.2, 1.257)]; s.export('sirius_xm5')
@tip
def sxm_7():                                                         # SXM-7…-11: 9 m ağ, 8,2 m yığın, daha geniş kanat
    s = S(1.7); w, d, h = 2.5, 2.9, 6.0; g2_ssl(s, w, d, h, 30, [(1, -.9, .6, -1.5), (1, .9, .6, -1.5)], 4, z=0, ww=2.9, cross=2, cw=2.0); g2_mesh(s, 4.8, (0, -7.8, 5.6), (0, -1.4, 2.8), tilt=28, n=16, style='rib'); s.cyl('beyaz', .85, .4, (0, -1.6, 1.0), (90, 0, 0), seg=20); [s.cyl('gri', .15, .5, (.5 * math.cos(a), -1.95, 1 + .5 * math.sin(a)), (90, 0, 0), seg=10) for a in np.arange(0, 6.2, 1.047)]; g2_pps(s, w, d, h); s.export('sxm_7')
@tip
def ovzon_3():                                                       # SSL-500: küçük GEO, rulodan açılan kanatlar, yönlendirilebilir Ku çanakları
    s = S(1.2); w, d, h = 2.0, 2.0, 2.4; g2_body(s, w, d, h, 'siyahmli', 'geo2_mavi', 'bakir'); g2_rosa(s, w / 2, 27, 2.4, 1.6, 'hucre_koyu'); [g2_refl(s, d, h, sd, x, .7, -.3, gap=.3, m='geo2_canak', xb=x * .5) for sd in (-1, 1) for x in (-.8, .8)]; g2_deck(s, 0, 0, .55, h, .6, 'geo2_canak'); g2_pps(s, w, d, h); s.export('ovzon_3')

# ==== Boeing ==== (resim: Inmarsat-5 F3 – beyaz açılır ışınım levhaları, güvertede çanak kümesi, bakır renkli kanatlar)
def g2_bss(s, w, d, h, span, flaps=1.8, segs=5, ww=2.6, foil='gumus', cross=None, rad='beyaz', yoke=2.0, z=0, cell='geo2_bronz'):
    g2_body(s, w, d, h, foil, rad, 'siyahmli')
    if flaps:
        for x in (-1, 1): [s.box(rad, (.05, flaps, h * .82), (x * (w / 2 + .03), y * (d / 2 + flaps / 2 + .1), -.05 * h)) for y in (-1, 1)]; [s.rod('metal', (x * w / 2, y * d / 2, k * h * .3), (x * w / 2, y * (d / 2 + .15), k * h * .3), .05) for y in (-1, 1) for k in (-1, 1)]
    g2_wing(s, w / 2, span, ww, segs, cell, yoke, back='gri', cross=cross, z=z)
@tip
def inmarsat_5():                                                    # Global Xpress: güvertede sık çanak kümesi, yanda kol üstünde üçlü küçük + bir büyük çanak
    s = S(1.6); w, d, h = 2.4, 2.8, 3.8; g2_bss(s, w, d, h, 33.8, 2.0); s.box('gri', (2.0, 2.4, .5), (0, 0, -h / 2 - .25))
    for i, (x, y, r, u) in enumerate(((-.8, -.95, .42, .5), (0, -1.05, .42, .5), (.8, -.95, .42, .5), (-.85, -.05, .42, .9), (.85, -.05, .42, .9), (-.8, .9, .42, .5), (0, 1.0, .42, .5), (.8, .9, .42, .5), (0, -.05, .5, 1.4))): g2_deck(s, x, y, r, h + 1, u, aim=(180 + y * 10, x * 10, 0))
    s.rod('gri', (0, 1.3, -1.2), (0, 3.2, -2.3), .07); s.rod('gri', (-.7, 3.2, -2.3), (.7, 3.2, -2.3), .05); [g2_dish(s, r, (x, y, -2.45), (180, 0, 0), 'beyaz', .4, 18, True) for x, y, r in ((-.6, 3.0, .38), (.6, 3.0, .38), (0, 3.85, .62))]; s.rod('gri', (0, 3.2, -2.3), (0, 3.85, -2.4), .06); s.export('inmarsat_5')
@tip
def bss702hp():                                                      # Galaxy 3C, SES-9: 45–48 m açıklık, her yanda iki çanak
    s = S(1.7); w, d, h = 2.5, 3.0, 4.6; g2_bss(s, w, d, h, 46.5, 0, 5, 2.7); [g2_refl(s, d, h, sd, x, r, -1.0, gap=.45, xb=x * .5) for sd in (-1, 1) for x, r in ((-1.35, 1.2), (1.35, 1.2))]; s.box('siyahmli', (1.7, 2.0, .6), (0, 0, -h / 2 - .3)); g2_deck(s, 0, 0, .5, h + 1.2, .4); g2_omni(s, 1, 1.2, h); s.export('bss702hp')
@tip
def anik_f2():                                                       # C/Ku/Ka: yanlarda büyük, güvertede dört Ka çanağı
    s = S(1.7); w, d, h = 2.5, 3.0, 4.6; g2_bss(s, w, d, h, 45.6, 0, 5, 2.7); g2_refl(s, d, h, -1, 0, 1.4, -.9, gap=.5); g2_refl(s, d, h, 1, 0, 1.4, -.9, gap=.5); [g2_deck(s, x, y, .62, h, .8, aim=(180 + y * 9, 0, 0)) for x in (-.7, .7) for y in (-.85, .85)]; s.export('anik_f2')
@tip
def directv_11():                                                    # Ka bandı yerel yayın: iki yanda 2,8 m eş çanak, güvertede spot demet çanağı
    s = S(1.7); w, d, h = 2.6, 3.0, 5.2; g2_bss(s, w, d, h, 48.1, 1.2, 5, 2.8); g2_refl(s, d + 1.2, h, -1, 0, 1.5, -1.6, gap=1.2); g2_refl(s, d + 1.2, h, 1, 0, 1.5, -1.6, gap=1.2); g2_deck(s, 0, 0, 1.0, h, 1.2); [g2_deck(s, x, y, .3, h, .4) for x in (-.95, .95) for y in (-1.1, 1.1)]; s.export('directv_11')
@tip
def morelos_3():                                                     # Mexsat: 22 m sınıfı L bandı ağ yansıtıcı, 2 m Ku çanağı
    s = S(1.8); w, d, h = 2.6, 3.0, 4.6; g2_bss(s, w, d, h, 41, 1.6, 5, 2.7, z=-.6); g2_mesh(s, 11, (0, -14.6, 8.6), (0, -1.5, 2.1), tilt=30, n=24, m='geo2_agalt', depth=.12); g2_refl(s, d, h, 1, 0, 1.0, -1.2, gap=1.8); s.box('siyahmli', (2.0, .3, 2.2), (0, -1.65, .6)); s.export('morelos_3')
@tip
def viasat_2():                                                      # Ka: iki yanda büyük ağ/kompozit çanak çiftleri
    s = S(1.7); w, d, h = 2.5, 2.8, 5.0; g2_bss(s, w, d, h, 34, 0, 5, 3.0, cross=None); [g2_refl(s, d, h, sd, x, 1.65, -1.2, gap=1.1, xb=x * .3) for sd in (-1, 1) for x in (-1.75, 1.75)]; s.box('siyahmli', (2.1, 2.3, 1.1), (0, 0, -h / 2 - .55)); g2_pps(s, w, d, h); s.export('viasat_2')
@tip
def viasat_3():                                                      # Viasat blogu: 144 ft (44 m) açıklık, kanat başına sekiz panel, uzun kolda çok büyük ağ yansıtıcı
    s = S(1.8); w, d, h = 2.6, 3.0, 5.2; g2_bss(s, w, d, h, 44, 1.6, 8, 3.0, z=-.6); s.box('siyahmli', (2.0, .35, 2.8), (0, -1.65, .7)); g2_mesh(s, 7.5, (0, -12.5, 7.6), (0, -1.5, 2.4), tilt=30, n=24, m='geo2_agalt', depth=.14); [g2_deck(s, x, y, .5, h, .6) for x in (-.7, .7) for y in (-.8, .8)]; g2_pps(s, w, d, h); s.export('viasat_3')
@tip
def bss702mp():                                                      # Intelsat 21/22, 33e sınıfı: orta güç, dört panelli kanat, C/Ku çanakları
    s = S(1.6); w, d, h = 2.4, 2.9, 5.0; g2_bss(s, w, d, h, 36, 0, 4, 2.7); g2_refl(s, d, h, -1, 0, 1.45, -1.2, gap=.5); [g2_refl(s, d, h, 1, x, 1.1, -1.1, gap=.45, xb=x * .5) for x in (-1.2, 1.2)]; s.box('siyahmli', (1.6, 1.8, .6), (0, 0, -h / 2 - .3)); g2_horns(s, [(-.4, 0), (.4, 0)], h + 1.2, .2, .5); g2_omni(s, 1, 1.2, h); s.export('bss702mp')
@tip
def intelsat_epic():                                                 # Intelsat 35e/37e: çok demetli dört büyük çanak
    s = S(1.7); w, d, h = 2.5, 2.9, 5.6; g2_bss(s, w, d, h, 44, 0, 5, 2.7); [g2_refl(s, d, h, sd, x, 1.4, -1.3, gap=.7, xb=x * .4) for sd in (-1, 1) for x in (-1.5, 1.5)]; s.box('siyahmli', (2.0, 2.2, 1.0), (0, 0, -h / 2 - .5)); g2_deck(s, 0, 0, .7, h + 2, .4); s.export('intelsat_epic')
@tip
def horizons_3e():                                                   # Horizons 3e, Kacific-1, Amos 17: 35 m açıklıklı 702MP; çok demetli, üçer çanak
    s = S(1.6); w, d, h = 2.4, 2.9, 5.2; g2_bss(s, w, d, h, 35, 0, 4, 2.8); [g2_refl(s, d, h, sd, x, r, z, gap=g, xb=x * .5) for sd in (-1, 1) for x, r, z, g in ((-1.45, 1.25, -1.2, .6), (1.45, 1.25, -1.2, .6))]; [g2_deck(s, x, 0, .5, h, .8) for x in (-.6, .6)]; s.export('horizons_3e')
@tip
def bss702sp():                                                      # tümü elektrikli küçük gövde: iki yan çanak, köşelerde iyon iticileri
    s = S(1.4); w, d, h = 1.9, 2.1, 3.6; g2_bss(s, w, d, h, 38, 0, 4, 2.2, 'siyahmli', yoke=1.8); g2_refl(s, d, h, -1, 0, 1.25, -.6); g2_refl(s, d, h, 1, 0, 1.25, -.6); g2_horns(s, [(-.4, 0), (.4, 0)], h, .2, .6); [s.cyl('metal', .16, .16, (x * .7, y * .8, h / 2 + .12), seg=14) for x in (-1, 1) for y in (-1, 1)]; s.export('bss702sp')
@tip
def ses_20():                                                        # SES-20/21: üst üste fırlatılan C bandı ikilisi, 30 m açıklık
    s = S(1.4); w, d, h = 2.0, 2.4, 3.4; g2_bss(s, w, d, h, 30, 0, 4, 2.2, 'siyahmli', yoke=1.8); g2_refl(s, d, h, -1, 0, 1.45, -.5, gap=.45); g2_refl(s, d, h, 1, 0, 1.45, -.5, gap=.45); s.box('gri', (1.2, 1.2, .5), (0, 0, -h / 2 - .25)); g2_horns(s, [(-.35, -.35), (.35, .35), (-.35, .35), (.35, -.35)], h + 1, .17, .45); [s.cyl('metal', .16, .16, (x * .7, y * .9, h / 2 + .12), seg=14) for x in (-1, 1) for y in (-1, 1)]; s.export('ses_20')
@tip
def thuraya():                                                       # HS-GEM: 12,25 × 16 m oval ağ yansıtıcı, 128 elemanlı L bandı dizisi
    s = S(1.8); w, d, h = 2.6, 3.2, 5.2; g2_bss(s, w, d, h, 40.4, 0, 5, 2.6, z=-.8); g2_mesh(s, 6.15, (0, -9.6, 6.2), (0, -1.6, 2.4), tilt=30, e=1.3, n=24, m='geo2_agalt'); s.box('siyahmli', (2.2, .3, 3.0), (0, -1.75, .3)); [s.cyl('beyaz', .1, .1, (-.9 + .3 * i, -1.95, -1 + .32 * j), (90, 0, 0), seg=6) for i in range(7) for j in range(9)]; g2_refl(s, d, h, 1, 0, .65, -1.2, gap=.4); s.export('thuraya')
@tip
def skyterra_1():                                                    # 22 m L bandı ağ yansıtıcı (Harris), 1,5 m Ku çanağı
    s = S(1.8); w, d, h = 2.7, 3.2, 5.0; g2_bss(s, w, d, h, 41, 1.4, 5, 2.8, z=-.8); g2_mesh(s, 11, (0, -15.4, 9.4), (0, -1.6, 2.3), tilt=30, n=28, m='geo2_agalt', depth=.1); s.box('siyahmli', (2.2, .3, 2.6), (0, -1.75, .4)); [s.cyl('beyaz', .13, .1, (-.8 + .4 * i, -1.95, -.5 + .4 * j), (90, 0, 0), seg=6) for i in range(5) for j in range(6)]; g2_refl(s, d, h, 1, 0, .75, -1.3, gap=1.6); s.export('skyterra_1')

# ==== Orbital ATK / Northrop Grumman GEOStar ==== (resim: ASBM – siyah gövde, siyah çanaklar, kanatta önce beyaz boş levha, sonra mavi paneller)
def g2_star(s, w, d, h, span, ww, segs, dishes, foil='siyahmli', m='karbon', blank=False, yoke=1.3, z=.3, rad='ayna'):
    g2_body(s, w, d, h, foil, rad); [g2_refl(s, d, h, m=m, side=q[0], x=q[1], r=q[2], z=q[3], gap=q[4] if len(q) > 4 else .35, e=q[5] if len(q) > 5 else 1, xb=q[1] * .5) for q in dishes]
    if blank:
        for a in (-1, 1): s.box('beyaz', (1.0, ww, .05), (a * (w / 2 + yoke + .35), 0, z), bev=0)
        g2_wing(s, w / 2, span, ww, segs, yoke=yoke + .9, z=z)
    else: g2_wing(s, w / 2, span, ww, segs, yoke=yoke, z=z)
@tip
def star2_g2():                                                         # STAR-2 / 2.4 küçük: iki yanda 2,3 m çift ızgaralı çanak, dört panelli kanat
    s = S(1.2); w, d, h = 1.9, 2.1, 2.9; g2_star(s, w, d, h, 20, 1.9, 3, [(-1, 0, 1.15, -.4), (1, 0, 1.15, -.4)], m='beyaz'); g2_horns(s, [(-.35, 0), (.35, 0)], h, .18, .55); g2_omni(s, .75, .8, h, .8); s.export('star2_g2')
@tip
def star24():                                                        # SES-1/-2/-3, Intelsat 11/16: C ve Ku bandı, 22–24 m açıklık
    s = S(1.3); w, d, h = 2.0, 2.3, 3.3; g2_star(s, w, d, h, 23, 2.1, 4, [(-1, 0, 1.25, -.5), (1, 0, 1.25, -.5)], m='beyaz'); s.box('altin', (1.1, 1.2, .5), (0, 0, -h / 2 - .25)); g2_deck(s, 0, 0, .42, h + 1, .3); g2_omni(s, .8, .9, h, .8); s.export('star24')
@tip
def star24e_g2():                                                       # STAR-2.4E: Hylas 2 (Ka), Star One C3, Intelsat 18/23: dört yan çanak
    s = S(1.4); w, d, h = 2.1, 2.4, 3.9; g2_star(s, w, d, h, 23.2, 2.2, 4, [(sd, x, .95, -.7) for sd in (-1, 1) for x in (-1.05, 1.05)]); s.box('altin', (1.4, 1.5, .5), (0, 0, -h / 2 - .25)); g2_deck(s, 0, 0, .5, h + 1, .35, 'karbon'); s.export('star24e_g2')
@tip
def star23():                                                        # Thaicom 6/8: C/Ku, kısa kanat
    s = S(1.3); w, d, h = 2.0, 2.4, 3.6; g2_star(s, w, d, h, 18, 2.3, 3, [(-1, 0, 1.3, -.6), (1, 0, 1.15, -.6)], m='beyaz'); g2_tower(s, 1.2, 1.2, h, .9, r=.45); s.export('star23')
@tip
def al_yah_3():                                                      # Ka bandı spot demetler: her yanda ikişer siyah çanak, melez itki
    s = S(1.4); w, d, h = 2.1, 2.4, 3.8; g2_star(s, w, d, h, 18, 2.3, 3, [(sd, x, 1.0, -.7, .5) for sd in (-1, 1) for x in (-1.15, 1.15)]); s.box('siyahmli', (1.6, 1.8, .8), (0, 0, -h / 2 - .4)); g2_horns(s, [(x, y) for x in (-.4, .4) for y in (-.4, .4)], h + 1.6, .15, .3); g2_pps(s, w, d, h); s.export('al_yah_3')
@tip
def geostar2():                                                      # GEOStar-2 geç dönem: Sky Mexico-1, Eutelsat 5 West B, Mexsat Bicentenario
    s = S(1.3); w, d, h = 2.0, 2.4, 3.4; g2_star(s, w, d, h, 21.5, 2.2, 4, [(-1, 0, 1.2, -.5), (1, 0, 1.2, -.5)]); s.box('altin', (1.1, 1.3, .6), (0, 0, -h / 2 - .3)); g2_deck(s, -.3, .3, .35, h + 1.2, .25, 'karbon'); g2_deck(s, .35, -.3, .35, h + 1.2, .25, 'karbon'); s.export('geostar2')
@tip
def geostar24e():                                                    # Galaxy 30/33/34: C bandı, büyük siyah çanaklar, WAAS/UHF ek yükü
    s = S(1.4); w, d, h = 2.1, 2.5, 3.8; g2_star(s, w, d, h, 23, 2.3, 4, [(-1, 0, 1.45, -.7, .4), (1, 0, 1.45, -.7, .4)]); g2_horns(s, [(-.5, -.5), (.5, .5), (-.5, .5), (.5, -.5)], h, .19, .6); s.box('gri', (.6, .6, .15), (0, 0, -h / 2 - .15)); s.export('geostar24e')
@tip
def geostar3():                                                      # Hylas 4, SES-18/-19: elektrikli yörünge yükseltme, dört siyah çanak
    s = S(1.4); w, d, h = 2.2, 2.6, 3.8; g2_star(s, w, d, h, 23, 2.4, 4, [(-1, -1.15, 1.0, -.6), (-1, 1.15, 1.0, -.6), (1, 0, 1.4, -.6, .45)], blank=True); s.box('siyahmli', (1.5, 1.7, .6), (0, 0, -h / 2 - .3)); g2_deck(s, 0, 0, .5, h + 1.2, .3, 'karbon'); g2_pps(s, w, d, h); s.export('geostar3')
@tip
def asbm():                                                          # resim: siyah gövde, nadirde çember ağızlı büyük anten, bir yanda iki siyah kaburgalı çanak, beyaz boş levhalar
    s = S(1.4); w, d, h = 2.3, 2.5, 3.8; g2_star(s, w, d, h, 27, 2.5, 4, [], blank=True, rad='siyahmli', yoke=1.3); s.tube('beyaz', .95, .55, (0, .1, -h / 2 - .3), th=.07, seg=28); s.cyl('metal', .85, .05, (0, .1, -h / 2 - .12), seg=28); s.cyl('koyu', .16, .5, (0, .1, -h / 2 - .35), seg=12)
    for x, z in ((-1.0, .3), (1.0, -.7)): g2_refl(s, d, h, -1, x, 1.15, z, gap=.4, m='karbon', feed=False)
    g2_horns(s, [(-.85, -.95), (.85, -.95)], h, .12, .5); s.box('siyahmli', (.5, .6, .5), (.7, 1.45, -1.1)); s.export('asbm')
def g2_mev(s, segs=5):                                                # köşeleri kırık gümüş gövde; +Z ucunda kenetlenme düzeneği
    w, h = 2.1, 2.5; c = .32; p = [(a * k, b * j) for a, b, k, j in ((1, 1, 1.05, 1.05 - c), (1, 1, 1.05 - c, 1.05), (-1, 1, 1.05 - c, 1.05), (-1, 1, 1.05, 1.05 - c), (-1, -1, 1.05, 1.05 - c), (-1, -1, 1.05 - c, 1.05), (1, -1, 1.05 - c, 1.05), (1, -1, 1.05, 1.05 - c))]
    s.prism('gumus', p, h); s.prism('koyu', [(x * .9, y * .9) for x, y in p], .1, (0, 0, h / 2 + .05)); [s.box('ayna', (.03, 1.1, 1.7), (x * 1.07, 0, -.1)) for x in (-1, 1)]; s.tube('metal', .55, .2, (0, 0, -h / 2 - .1))
    for a in (.52, 2.62, 4.71): v = Vector((math.cos(a), math.sin(a), 0)); s.rod('metal', v * .7 + Vector((0, 0, h / 2)), v * .62 + Vector((0, 0, h / 2 + .65)), .05); s.box('gri', (.2, .2, .12), v * .62 + Vector((0, 0, h / 2 + .65)))
    s.cyl('metal', .09, 1.1, (0, 0, h / 2 + .5), seg=12); s.cyl('koyu', .05, .5, (0, 0, h / 2 + 1.2), r2=.02, seg=10); [s.cyl('cam', .08, .14, (x, y, h / 2 + .16), seg=12) for x, y in ((-.7, .2), (-.7, -.1), (.72, .2), (.72, -.1), (0, .78))]
    for y in (-1, 1): s.rod('gri', (0, y * 1.05, -.4), (.2, y * 2.2, -.8), .05); s.box('gumus', (.4, .4, .35), (.2, y * 2.3, -.85)); [s.cyl('koyu', .1, .12, (.2 + q * .1, y * 2.3, -1.08), seg=12) for q in (-1, 1)]
    s.rod('gri', (-.6, .9, h / 2 - .2), (-1.0, 1.9, h / 2 + .5), .03); s.cyl('beyaz', .1, .25, (-1.0, 1.9, h / 2 + .55), seg=10); g2_wing(s, 1.07, 25, 2.1, segs, yoke=1.6)
@tip
def mev(): s = S(1.2); g2_mev(s); s.export('mev')                              # resim: çanaksız, beş panelli iki kanat, itki kolları
@tip
def mrv():                                                           # MEV gövdesi + iki robot kol ve yanlarda taşınan itki kapsülleri
    s = S(1.2); g2_mev(s)
    for x in (-1, 1): q = [(x * .8, -.9, 1.25), (x * 1.3, -1.6, 2.1), (x * .7, -1.5, 3.1), (x * .3, -.8, 3.5)]; [s.rod('beyaz', a, b, .08, 6) for a, b in zip(q, q[1:])]; [s.sphere('metal', .13, a, 10) for a in q]
    [s.box('altin', (.75, .55, .9), (x, 1.4, 0)) for x in (-.45, .45)]; s.export('mrv')
@tip
def mep():                                                           # Mission Extension Pod: çanağa kenetlenen küçük itki kapsülü, iki dar kanat
    s = S(.6); w, d, h = .8, .8, 1.2; s.box('gumus', (w, d, h)); s.tube('metal', .22, .2, (0, 0, h / 2 + .1)); s.cyl('metal', .05, .6, (0, 0, h / 2 + .3), seg=10); s.rod('gri', (0, .4, -.3), (0, 1.0, -.7), .03); s.box('koyu', (.22, .22, .2), (0, 1.05, -.75)); s.cyl('metal', .07, .08, (0, 1.05, -.88), seg=12); s.tracker((.25, -.2, h / 2), .05, (20, 0, 0)); g2_wing(s, w / 2, 10, .8, 4, yoke=.5); s.export('mep')
@tip
def gssap():                                                         # GSSAP (GEOStar-1): küçük gövde, yönlü teleskop, iki kanat; ayrıntısı gizli
    s = S(.7); w, d, h = 1.0, 1.0, 1.7; s.box('siyahmli', (w, d, h)); s.box('ayna', (w * .8, .03, h * .6), (0, d / 2 + .02, 0)); s.tube('koyu', .3, .7, (0, -d / 2 - .3, .3), (90, 0, 0)); s.cyl('cam', .27, .03, (0, -d / 2 - .1, .3), (90, 0, 0)); s.box('gri', (.3, .3, .3), (.3, -.4, h / 2 + .15)); g2_deck(s, 0, 0, .3, h, .3); s.thruster((0, 0, h / 2), .1); g2_wing(s, w / 2, 5, 1.0, 2, yoke=.35); s.export('gssap')

# ==== Lockheed Martin A2100 ailesi ====
def g2_a21(s, w, d, h, span, ww, segs, dishes, foil='gumus', m='beyaz', yoke=1.6, z=.4, cross=None, cell='hucre'):
    g2_body(s, w, d, h, foil, 'ayna', 'altin'); [g2_refl(s, d, h, m=m, side=q[0], x=q[1], r=q[2], z=q[3], gap=q[4] if len(q) > 4 else .35, xb=q[1] * .5) for q in dishes]; g2_wing(s, w / 2, span, ww, segs, cell, yoke, z=z, cross=cross)
@tip
def a2100():                                                         # temel A2100: iki yan çanak, güvertede konik boynuzlar
    s = S(1.3); w, d, h = 1.8, 2.0, 3.4; g2_a21(s, w, d, h, 25.5, 2.2, 4, [(-1, 0, 1.2, -.5), (1, 0, 1.2, -.5)]); s.box('altin', (1.0, 1.1, .7), (0, 0, -h / 2 - .35)); g2_horns(s, [(-.25, 0), (.25, 0)], h + 1.4, .16, .4); g2_omni(s, .7, .8, h); s.export('a2100')
@tip
def a2100ax():                                                       # A2100AX: uzun gövde, bir yanda iki, bir yanda tek büyük çanak, kule anteni
    s = S(1.4); w, d, h = 1.9, 2.3, 4.2; g2_a21(s, w, d, h, 26.8, 2.4, 4, [(-1, -1.15, 1.05, -.8), (-1, 1.15, 1.05, -.8), (1, 0, 1.35, -.8)]); g2_tower(s, 1.2, 1.3, h, 1.1, r=.45); s.export('a2100ax')
@tip
def echostar_10():                                                   # Ku spot demetli yayın: iki yanda çok büyük tek çanak
    s = S(1.4); w, d, h = 2.0, 2.4, 4.2; g2_a21(s, w, d, h, 26, 2.4, 4, [(-1, 0, 1.6, -.9, .4), (1, 0, 1.6, -.9, .4)]); s.box('altin', (1.4, 1.6, .9), (0, 0, -h / 2 - .45)); s.export('echostar_10')
@tip
def arabsat_6a():                                                    # yenilenmiş A2100: katlanır esnek güneş kanatları, Ka çok demetli dört çanak
    s = S(1.5); w, d, h = 2.3, 2.5, 4.0; g2_body(s, w, d, h, 'gumus', 'ayna', 'altin'); [g2_refl(s, d, h, sd, x, 1.1, -.8, gap=.5, xb=x * .5) for sd in (-1, 1) for x in (-1.2, 1.2)]; s.box('altin', (1.5, 1.7, .6), (0, 0, -h / 2 - .3)); g2_deck(s, 0, 0, .4, h + 1.2, .3); g2_rosa(s, w / 2, 30.8, 3.0, 1.8, 'hucre_koyu', z=.4); s.export('arabsat_6a')
@tip
def jcsat_17():                                                      # S bandı 18 m ağ yansıtıcı (altın), C/Ku çanağı
    s = S(1.7); w, d, h = 2.3, 2.6, 4.4; g2_a21(s, w, d, h, 25, 2.6, 4, [(1, 0, 1.1, -1.0)], z=-.5); g2_mesh(s, 9, (0, -12.2, 7.2), (0, -1.3, 2.1), tilt=30, n=24, style='rib', m='geo2_agalt'); s.box('siyahmli', (1.8, .3, 2.0), (0, -1.45, .5)); s.export('jcsat_17')
@tip
def muos():                                                          # UHF: 14 m ve 5,4 m altın ağ yansıtıcılar, A2100 gövdesi
    s = S(1.7); w, d, h = 2.4, 3.0, 5.2; g2_a21(s, w, d, h, 28.7, 2.6, 4, [], z=-1.0); g2_mesh(s, 7, (0, -10.4, 6.6), (0, -1.5, 2.5), tilt=30, n=20, style='rib', m='geo2_agalt'); g2_mesh(s, 2.7, (0, 5.3, 2.4), (0, 1.5, 1.8), side=1, tilt=25, n=12, style='rib', m='geo2_agalt')
    s.box('beyaz', (2.0, .35, 2.6), (0, -1.65, .5)); [s.cyl('gri', .3, .1, (x, -1.88, z), (90, 0, 0), seg=14) for x in (-.5, .5) for z in (-.3, .5, 1.3)]; [g2_deck(s, x, 0, .35, h, .5) for x in (-.7, .7)]; s.export('muos')
@tip
def sbirs():                                                         # nadirde tarayıcı ve sabit bakışlı iki kızılötesi teleskop, güneş gölgelikleri
    s = S(1.4); w, d, h = 2.1, 2.3, 3.4; g2_body(s, w, d, h, 'altin', 'ayna', 'siyahmli'); s.box('siyahmli', (2.0, 2.2, .5), (0, 0, -h / 2 - .3))
    for x, r, l in ((-.55, .42, 1.3), (.55, .5, 1.1)): s.tube('siyahmli', r, l, (x, -.3, -h / 2 - .55 - l / 2), (0, 0, 0), th=.05); s.cyl('cam', r * .9, .04, (x, -.3, -h / 2 - .8)); s.prism('siyahmli', [(-r, 0), (r, 0), (r * .6, .6), (-r * .6, .6)], .04, (x, -.3 + r + .02, -h / 2 - .55 - l), (90, 0, 0))
    [g2_deck(s, x, .8, .3, h, .9) for x in (-.7, .7)]; s.rod('gri', (0, 1.1, 0), (0, 2.1, -.9), .05); g2_dish(s, .45, (0, 2.1, -1.0), (180, 0, 0), 'beyaz', .4, 18, True); g2_wing(s, w / 2, 25, 2.4, 3, yoke=1.8, z=.5); s.export('sbirs')
@tip
def aehf():                                                          # AEHF: uzun gövde + yük bölümü; faz dizileri, sıfırlama ve bölge kapsama çanakları, uydular arası bağlantı çanakları
    s = S(1.6); w, d, h = 2.2, 2.2, 5.6; g2_body(s, w, d, h, 'gumus', 'ayna', 'altin', zr=2.6); s.box('beyaz', (2.5, 2.6, 2.0), (0, 0, -h / 2 + .9)); [s.prism('karbon', [(.45 * math.cos(k * math.pi / 3), .45 * math.sin(k * math.pi / 3)) for k in range(6)], .14, (x, y, -h / 2 - .2)) for x, y in ((-.6, .55), (.6, .55), (0, -.55))]
    for sd in (-1, 1): s.rod('gri', (0, sd * 1.2, -1.6), (0, sd * 3.4, -2.6), .08); g2_dish(s, .95, (0, sd * 3.6, -2.8), (180, 0, 0), 'beyaz', .4, 22, True); s.rod('gri', (0, sd * 1.1, 1.9), (0, sd * 2.8, 2.5), .07); g2_dish(s, .5, (0, sd * 2.9, 2.6), (90 * sd * -1, 0, 0), 'beyaz', .4, 18, True)
    for x in (-1, 1): [(s.rod('gri', (x * 1.1, y, -2.7), (x * 1.6, y, -3.4), .05), g2_dish(s, .38, (x * 1.65, y, -3.5), (180, 0, 0), 'altin', .4, 16, True)) for y in (-.9, 0, .9)]
    s.box('altin', (.8, .8, 2.2), (0, 0, h / 2 + 1.2)); s.cyl('gri', .3, .5, (0, 0, h / 2 + 2.5), seg=14); g2_wing(s, w / 2, 27, 2.4, 5, 'hucre', 1.9, z=.8); s.export('aehf')
@tip
def milstar():                                                       # Milstar: 15,5 m uzunluğunda kafes gövde, iki ucunda uydular arası çanak kanatları, 35 m açıklıklı iki güneş kanadı
    s = S(1.8); s.box('gumus', (2.4, 3.6, 2.6)); s.box('ayna', (2.5, 2.8, 1.8)); s.tube('metal', .9, .25, (0, 0, 1.4)); s.thruster((0, 0, 1.3), .25)
    for sd in (-1, 1):
        s.box('altin', (1.9, 3.0, 1.5), (0, sd * 3.6, -.3)); [s.rod('karbon', (x, sd * 1.8, z), (x, sd * 6.6, z * .7), .06) for x in (-.8, .8) for z in (-.9, .9)]; [s.rod('karbon', (a, sd * y, .8), (-a, sd * (y + 1.0), .7), .04) for y, a in ((4.6, .8), (5.6, -.8))]
        s.box('siyahmli', (1.6, .9, 1.4), (0, sd * 6.5, 0)); s.dish(.75, (0, sd * 7.05, 0), (-90 * sd, 0, 0), seg=20); g2_dish(s, .9, (0, sd * 5.3, -1.6), (180, 0, 0), 'beyaz', .4, 22, True); s.rod('gri', (0, sd * 5.3, -.5), (0, sd * 5.3, -1.5), .08)
        [g2_dish(s, .42, (x, sd * 3.4, -1.55), (180, 0, 0), 'beyaz', .4, 16, True) for x in (-.6, .6)]; [s.rod('gri', (x, sd * 3.4, -1), (x, sd * 3.4, -1.5), .05) for x in (-.6, .6)]
    [s.cyl('anten', .16, .5, (x, y, -1.55), r2=.08, seg=12) for x in (-.7, 0, .7) for y in (-1.1, 0, 1.1)]; g2_wing(s, 1.2, 35, 2.9, 5, yoke=2.4, z=.6); s.export('milstar')
@tip
def dscs3():                                                         # DSCS III: küp gövde; nadirde 61 demetli mercek anten, iki 19 demetli verici, yönlendirilebilir çanak
    s = S(.9); w, d, h = 1.9, 1.9, 1.7; s.box('altin', (w, d, h)); [s.box('ayna', (.03, 1.6, 1.2), (x * .965, 0, 0)) for x in (-1, 1)]; s.box('gri', (1.8, 1.8, .06), (0, 0, -h / 2 - .03))
    s.cyl('beyaz', .56, .35, (0, .35, -h / 2 - .22), seg=28); s.cyl('gri', .48, .06, (0, .35, -h / 2 - .42), seg=28); [(s.cyl('beyaz', .34, .35, (x, -.52, -h / 2 - .22), seg=22), s.cyl('gri', .28, .06, (x, -.52, -h / 2 - .42), seg=22)) for x in (-.5, .5)]
    s.rod('gri', (0, -.95, -.5), (0, -1.45, -.8), .04); g2_dish(s, .42, (0, -1.5, -.85), (180, 0, 0), 'beyaz', .4, 20, True); g2_horns(s, [(-.75, .75), (.75, .75), (-.75, .1), (.75, .1)], h, .1, .45); s.rod('metal', (.8, -.85, -.8), (1.2, -1.3, -1.8), .03); s.thruster((0, 0, h / 2), .14); s.tube('metal', .55, .12, (0, 0, h / 2 + .05)); g2_wing(s, w / 2, 9.6, 1.6, 2, yoke=.9); s.export('dscs3')
@tip
def wgs():                                                           # WGS (702HP): nadirde iki X bandı faz dizisi, sekiz dar ve iki geniş Ka çanağı, açılır ışınım levhaları
    s = S(1.6); w, d, h = 2.5, 3.0, 3.8; g2_bss(s, w, d, h, 41, 2.0, 5, 2.7); s.box('gri', (2.2, 2.7, .3), (0, 0, -h / 2 - .15)); [s.box('beyaz', (1.0, 1.0, .25), (0, y, -h / 2 - .42)) for y in (-.62, .62)]; [s.patches(3, 3, .85, .85, (0, y, -h / 2 - .57), .09, 'gri', 6) for y in (-.62, .62)]
    for x in (-1, 1): [(s.rod('gri', (x * .95, y, -h / 2), (x * 1.25, y, -h / 2 - .75), .05), g2_dish(s, .42, (x * 1.25, y, -h / 2 - .8), (180, 0, 0), 'geo2_krem', .4, 18, True)) for y in (-1.35, -.45, .45, 1.35)]
    for y in (-1, 1): s.rod('gri', (0, y * 1.4, -1.2), (0, y * 2.5, -2.0), .07); g2_dish(s, .62, (0, y * 2.6, -2.1), (180, 0, 0), 'beyaz', .4, 20, True)
    s.export('wgs')

# ==== Hughes / Boeing HS-601 ====
def g2_ufo(s, span, segs, ww): 
    w, d, h = 2.2, 2.4, 2.7; s.box('siyahmli', (w, d, h)); [s.box('ayna', (.04, d * .95, h * .9), (x * (w / 2 + .02), 0, 0)) for x in (-1, 1)]; s.tube('metal', .7, .2, (0, 0, h / 2 + .1)); s.thruster((0, 0, h / 2), .18)
    s.box('gri', (2.6, 3.3, .1), (0, 0, -h / 2 - .06)); [(s.tube('beyaz', .42, .3, (x, y, -h / 2 - .25), seg=20, th=.05), s.cyl('metal', .1, .35, (x, y, -h / 2 - .25), seg=8)) for x, y in ((-.8, -1.1), (.8, -1.1), (-.8, 0), (.8, 0), (-.8, 1.1), (.8, 1.1))]
    for y in (-1, 1): s.rod('gri', (0, y * d / 2, -.9), (0, y * 1.9, -1.35), .05); s.box('gri', (2.2, .9, .08), (0, y * 2.15, -h / 2 - .06)); [(s.tube('beyaz', .36, .28, (x, y * 2.15, -h / 2 - .24), seg=18, th=.05), s.cyl('metal', .09, .33, (x, y * 2.15, -h / 2 - .24), seg=8)) for x in (-.6, .6)]
    g2_wing(s, w / 2, span, ww, segs, yoke=1.2); return h
@tip
def ufo(): s = S(1.2); h = g2_ufo(s, 18.3, 3, 2.2); s.cyl('beyaz', .35, .5, (0, 0, -h / 2 - .3), seg=18); s.export('ufo')   # UHF Follow-On: güverte ve yan levhalarda kupa antenler
@tip
def ufo_gbs():                                                       # UFO F10/F11: EHF ve Ka (GBS) çanakları, dört panelli uzun kanat
    s = S(1.3); h = g2_ufo(s, 26.2, 4, 2.3); [g2_deck(s, x, y, r, h, u) for x, y, r, u in ((0, -.55, .33, .7), (0, .55, .33, .7), (0, 0, .42, 1.2))]; s.export('ufo_gbs')
@tip
def goes_nop():                                                      # resim: tek yanda kanat (kök levhasında güneş aletleri), başucuna (Dünya'nın tersine) uzanan manyetometre direği (yükseklik 9,1 m), nadirde görüntüleyici, iklimleyici ve UHF kupası
    s = S(1); w, d, h = 1.88, 2.1, 1.9; z = -h / 2; s.box('siyahmli', (w, d, h)); [s.box('siyahmli', (.03, d * 1.05, h * .7), (x * (w / 2 + .02), 0, .1)) for x in (-1, 1)]; s.tube('metal', .6, .15, (0, 0, h / 2 + .07)); s.thruster((0, 0, h / 2), .15)
    s.tube('beyaz', .5, .4, (.35, .45, z - .3), th=.1, seg=28); s.cyl('metal', .42, .05, (.35, .45, z - .15), seg=28); s.cyl('koyu', .4, .2, (.35, .45, z - .06), seg=20); s.rod('metal', (.35, .45, z), (.35, .45, z - .6), .04)
    for x in (-.55, .4): s.box('altin', (.62, .75, .7), (x, -.72, z - .33)); s.box('koyu', (.42, .03, .45), (x, -1.11, z - .33)); s.box('bakir', (.8, .95, .04), (x, -.75, z - .72)); s.tube('metal', .2, .3, (x, -.3, z - .3), seg=16)
    [(s.tube('beyaz', r, .28, (x, y, z - .25), seg=18, th=.08), s.cyl('metal', .05, .35, (x, y, z - .25), seg=8)) for x, y, r in ((-.65, .75, .2), (-.65, .3, .2), (-.25, .85, .16), (-.25, .3, .16))]; [s.rod('metal', (x, y, z), (x * 1.3, y * 1.3, z - .95), .02) for x, y in ((-.8, .5), (0, .95))]
    [(s.rod('gri', (x * .8, y * .9, h / 2 - .1), (x * .95, y * 1.05, h / 2 + .45), .03), s.box('koyu', (.14, .14, .12), (x * .95, y * 1.05, h / 2 + .45))) for x in (-1, 1) for y in (-1, 1)]; [s.box('gri', (.5, .35, .4), (x, y * 1.2, .5)) for x in (-.5, .5) for y in (-1, 1)]
    s.box('gri', (2.3, 1.8, .05), (2.25, 0, 0)); s.rod('metal', (.9, 0, 0), (1.2, 0, 0), .09, 8); s.box('beyaz', (.6, .5, .3), (1.8, .3, .2)); s.cyl('koyu', .14, .8, (2.3, -.3, .45), seg=16); s.cyl('metal', .12, .5, (2.6, .3, .3), seg=14); s.box('altin', (.4, .4, .25), (2.8, -.35, .16)); s.array(2.7, 3.9, (3.45, 0, 0), segs=2, cs=.2, t=.04)
    s.rod('gri', (-.7, .8, h / 2 - .1), (-1.0, 1.0, 7.1), .07, 8); s.rod('beyaz', (-1.0, 1.0, 7.1), (-1.02, 1.01, 7.45), .1, 8); s.export('goes_nop')

# ==== öbür askeri ve küçük tasarımlar ====
@tip
def fltsatcom():                                                     # altıgen gövde, 4,9 m (16 ft) açılır çanak ve ortasında sarmal, yanda alıcı sarmal anten
    s = S(1.1); s.cyl('gumus', 1.2, 1.3, seg=6); s.cyl('altin', 1.15, .5, (0, 0, -.9), seg=6); [s.box('ayna', (.03, .95, 1.0), (1.05 * math.cos(a), 1.05 * math.sin(a), 0), (0, 0, math.degrees(a))) for a in (math.pi / 6, math.pi * 5 / 6, math.pi * 7 / 6, math.pi * 11 / 6)]; s.thruster((0, 0, .65), .18)
    s.M = Matrix.Translation((0, 0, -1.3)) @ Matrix.Rotation(math.pi, 4, 'X'); R = 2.45; z = lambda q: q * q / (4 * 2.2); s.lathe('ag', [(R * i / 5, z(R * i / 5)) for i in range(6)] + [(R * i / 2, z(R * i / 2) - .02) for i in (2, 1, 0)], seg=36); [[s.rod('metal', (R * q / 3 * math.cos(a), R * q / 3 * math.sin(a), z(R * q / 3) - .03), (R * (q + 1) / 3 * math.cos(a), R * (q + 1) / 3 * math.sin(a), z(R * (q + 1) / 3) - .03), .02, 4) for q in range(3)] for a in np.arange(0, 6.2, math.pi / 6)]
    s.rod('beyaz', (0, 0, 0), (0, 0, 1.9), .05); [s.tube('bakir', .17 - .005 * k, .03, (0, 0, .5 + .14 * k), seg=12) for k in range(10)]; s.M = Matrix.Identity(4)
    s.rod('gri', (0, -1.1, 0), (0, -3.1, -.8), .05); s.cyl('metal', .35, .05, (0, -3.1, -.85), seg=18); s.rod('beyaz', (0, -3.1, -.85), (0, -3.1, -4.2), .04); [s.tube('bakir', .15, .03, (0, -3.1, -1.1 - .19 * k), seg=12) for k in range(16)]; g2_wing(s, 1.1, 13.2, 2.6, 3, yoke=.9, z=.2); s.export('fltsatcom')
@tip
def dsp_f22():                                                       # DSP: nadir ekseninde dönen silindir; eğik kızılötesi teleskop, tabanda dört güneş kanatçığı; yükseklik 10 m, çap 6,7 m
    s = S(1.5); s.cyl('hucre', 1.75, 3.2, (0, 0, 2.2), seg=24, uv=1.6); [s.tube('metal', 1.77, .1, (0, 0, z), seg=24, th=.03) for z in (.6, 2.2, 3.8)]; s.cyl('beyaz', 1.6, .1, (0, 0, 3.85), seg=24); s.lathe('altin', [(1.7, .6), (1.45, -.2), (1.45, -1.0)], seg=24); s.cyl('siyahmli', 1.44, .06, (0, 0, -1.0), seg=24); s.thruster((0, 0, 3.8), .2); s.tube('metal', .8, .25, (0, 0, 3.95))
    s.M = Matrix.Translation((0, .1, -1.0)) @ Matrix.Rotation(math.radians(7.5), 4, 'X'); s.cyl('gumus', .75, 1.6, (0, 0, -.8), seg=24); s.tube('siyahmli', .62, 3.0, (0, 0, -3.0), seg=24, th=.04); s.lathe('siyahmli', [(.62, -4.4), (.75, -4.9), (.72, -4.9), (.6, -4.4)], seg=24); s.cyl('cam', .56, .04, (0, 0, -2.4)); s.M = Matrix.Identity(4)
    for k in range(4):
        s.M = Matrix.Rotation(k * math.pi / 2 + math.pi / 4, 4, 'Z'); s.box('arka', (1.6, 1.9, .06), (2.6, 0, 3.7), bev=0); s.box('hucre', (1.52, 1.82, .02), (2.6, 0, 3.75), bev=0, uv=2); s.box('hucre', (1.52, 1.82, .02), (2.6, 0, 3.66), bev=0, uv=2); [s.rod('metal', (1.7, y, 3.7), (1.85, y, 3.7), .05) for y in (-.6, .6)]
    s.M = Matrix.Identity(4); [(s.rod('gri', (1.2 * a, -.6, -.95), (1.9 * a, -.9, -1.9), .05), g2_dish(s, .38, (1.9 * a, -.9, -2.0), (180, 0, 0), 'beyaz', .4, 18, True)) for a in (-1, 1)]; s.cyl('beyaz', .12, .5, (0, -1.1, -1.3), seg=10); [s.box('koyu', (.3, .3, .5), (a * .9, .8, -1.3)) for a in (-1, 1)]; s.export('dsp_f22')
@tip
def microgeo():                                                      # Astranis MicroGEO: küp gövde, iki kısa kanat, yandan açılan tek çanak
    s = S(.8); w, d, h = 1.2, 1.2, 1.3; s.box('siyahmli', (w, d, h)); [s.box('ayna', (.03, 1.1, 1.1), (x * .62, 0, 0)) for x in (-1, 1)]; g2_refl(s, d, h, -1, 0, .75, -.1, gap=.2, tilt=22, xb=0); s.box('gri', (.5, .5, .15), (.2, .25, -h / 2 - .08)); s.tube('metal', .4, .12, (0, 0, h / 2 + .06)); [s.cyl('metal', .1, .12, (x * .35, .4, h / 2 + .06), seg=12) for x in (-1, 1)]; s.tracker((.4, -.4, h / 2), .06, (20, 0, 0)); g2_wing(s, w / 2, 10, 1.3, 3, 'hucre_koyu', .6); s.export('microgeo')
@tip
def turksat_6a():                                                    # TÜRKSAT 6A: 4,5 m yükseklik, 30 m açıklık; her yanda ikişer Ku çanağı, altın folyo
    s = S(1.4); w, d, h = 2.1, 2.3, 3.8; g2_body(s, w, d, h, 'altin', 'ayna'); [g2_refl(s, d, h, sd, x, r, -.7, gap=.4, xb=x * .5) for sd in (-1, 1) for x, r in ((-1.1, 1.05), (1.1, 1.05))]; g2_tower(s, 1.1, 1.1, h, .8, r=.4); g2_omni(s, .9, .95, h, .8); [s.cyl('koyu', .12, .16, (x * 1.0, 1.0, h / 2 + .1), seg=12) for x in (-1, 1)]; g2_wing(s, w / 2, 30, 2.3, 4, 'hucre_koyu', 1.9); s.export('turksat_6a')
def g2_ring(s, n=6, r=.78, h=.6):                                                # ESPA halkası ve bağlantı yuvaları
    s.tube('metal', r, h, seg=36, th=.08); [s.tube('gri', r + .03, .06, (0, 0, z), seg=36, th=.08) for z in (-h / 2, h / 2)]; return [(k * 2 * math.pi / n, r) for k in range(n)]
@tip
def ldpe():                                                          # LDPE-2: ESPA halkası üstünde altı yuvada aviyonik, yakıt ve konuk yükler; iki küçük kanat
    s = S(.6)
    for k, (a, r) in enumerate(g2_ring(s)): s.M = Matrix.Rotation(a + math.pi / 6, 4, 'Z'); s.tube('metal', .22, .08, (r + .03, 0, 0), (0, 90, 0), seg=20); (s.box if k % 2 else s.box)(('altin', 'gumus', 'siyahmli')[k % 3], (.38, .5, .48 if k % 2 else .55), (r + .25, 0, 0)); k in (1, 4) and s.cyl('koyu', .1, .25, (r + .5, 0, 0), (0, 90, 0), seg=14)
    s.M = Matrix.Identity(4); [s.sphere('gumus', .2, (.33 * math.cos(a), .33 * math.sin(a), 0), 14) for a in (0, 2.09, 4.19)]; g2_wing(s, .8, 3.7, .75, 1, yoke=.35, z=.42); [s.rod('gri', (x * .75, 0, .25), (x * .8, 0, .42), .04) for x in (-1, 1)]; g2_deck(s, 0, .55, .16, .6, .25); s.export('ldpe')
@tip
def nts3():                                                          # NTS-3: ESPAStar halkası; nadirde yönlendirilebilir L bandı faz dizisi, iki kanat
    s = S(.8); [(setattr(s, 'M', Matrix.Rotation(a + math.pi / 6, 4, 'Z')), s.box(('altin', 'siyahmli', 'gumus')[k % 3], (.3, .55, .5), (r + .2, 0, 0))) for k, (a, r) in enumerate(g2_ring(s))]; s.M = Matrix.Identity(4)
    s.cyl('siyahmli', .75, .5, (0, 0, -.55), seg=8); s.box('gri', (1.7, 1.7, .12), (0, 0, -.88)); s.patches(6, 6, 1.6, 1.6, (0, 0, -.98), .1, 'beyaz', 10, .08); s.box('gumus', (.7, .7, .35), (0, 0, .48)); s.tracker((.3, .2, .65), .06, (20, 0, 0)); s.thruster((0, 0, .65), .09); g2_wing(s, .85, 5, .95, 2, yoke=.4, z=.1); s.export('nts3')
@tip
def stpsat6():                                                       # STPSat-6 (A-500): kutu gövde, nadirde LCRD'nin iki optik teleskobu ve UVSC/SABRS yükleri; açılır paneller
    s = S(.9); w, d, h = 1.5, 1.2, 1.7; s.box('altin', (w, d, h)); s.box('ayna', (w * .85, .03, h * .7), (0, d / 2 + .02, 0)); [(s.box('beyaz', (.42, .42, .2), (x, -.1, -h / 2 - .1)), s.cyl('siyahmli', .15, .3, (x, -.1, -h / 2 - .33), seg=18), s.cyl('cam', .12, .02, (x, -.1, -h / 2 - .49), seg=18)) for x in (-.4, .4)]
    s.box('gri', (.4, .35, .4), (.5, .4, h / 2 + .2)); s.box('gumus', (.5, .4, .3), (-.4, .3, h / 2 + .15)); g2_deck(s, 0, .4, .2, h, .25); s.thruster((0, -.2, h / 2), .1); g2_wing(s, w / 2, 6, 1.3, 2, yoke=.4); s.export('stpsat6')
@tip
def wfov():                                                          # WFOV Testbed (Aquila M8): kutu gövde, nadirde 6° görüş alanlı kızılötesi algılayıcı ve güneş gölgeliği
    s = S(1.1); w, d, h = 1.7, 1.7, 2.3; s.box('siyahmli', (w, d, h)); [s.box('ayna', (.03, 1.5, 1.9), (x * .87, 0, 0)) for x in (-1, 1)]; s.cyl('gumus', .55, .5, (0, 0, -h / 2 - .25), seg=24); s.tube('siyahmli', .48, .9, (0, 0, -h / 2 - .9), th=.05); s.cyl('cam', .42, .04, (0, 0, -h / 2 - .7)); s.prism('siyahmli', [(-.48, 0), (.48, 0), (.3, .5), (-.3, .5)], .03, (0, .48, -h / 2 - 1.35), (90, 0, 0))
    [g2_deck(s, x, -.6, .25, h, .4) for x in (-.6, .6)]; s.tube('metal', .5, .15, (0, 0, h / 2 + .07)); s.thruster((0, 0, h / 2), .13); g2_wing(s, w / 2, 10, 1.6, 2, yoke=.6); s.export('wfov')
@tip
def s5_podsat():                                                     # AFRL S5 (Podsat): 60 kg'lık küçük gözlem uydusu; kutu, silindir teleskop, sabit panel
    s = S(.3); s.box('siyahmli', (.42, .36, .42)); s.tube('koyu', .11, .2, (0, -.27, .03), (90, 0, 0), seg=20, th=.1); s.cyl('cam', .095, .02, (0, -.21, .03), (90, 0, 0), seg=20); s.box('arka', (.5, .02, .5), (0, .22, 0), bev=0); s.box('hucre', (.48, .01, .48), (0, .235, 0), bev=0, uv=6); s.bodycells((.42, .36, .42), faces='+x-x', cs=.05); s.tracker((.12, .05, .21), .025, (20, 0, 0)); s.cyl('metal', .05, .06, (-.1, 0, .23), seg=14); s.export('s5_podsat')
@tip
def espasat():                                                       # ESPA sınıfı küçük uydu: panelsiz kutu, gövde hücreleri
    s = S(.4); w, d, h = .6, .6, .7; s.box('gumus', (w, d, h)); s.bodycells((w, d, h), faces='+x-x+y', cs=.06); s.tube('metal', .19, .04, (0, 0, h / 2 + .02), seg=24); s.tube('koyu', .1, .12, (-.1, -d / 2 - .05, .1), (90, 0, 0), seg=18); s.cyl('cam', .09, .01, (-.1, -d / 2 - .02, .1), (90, 0, 0), seg=18); s.cyl('beyaz', .06, .05, (.15, .1, -h / 2 - .02), seg=14); s.tracker((.2, .15, h / 2), .03, (20, 0, 0)); s.export('espasat')
