# Küçük cisimlere giden araçların aletleri (asteroit, kuyrukluyıldız, Kuiper kuşağı): site/public/alet/*.glb; not ve kaynaklar site/data/uydu-alet.json `g`.
# Kural cizim.py ile aynı: her çizimin yayımlanmış ölçüsü ve resmi vardır; ikisinden biri bulunamayan alet çizilmez (liste: docs/modeller.md).
# Her işlevin açıklaması hangi ölçünün yazılı, hangisinin resimden ölçeklendiğini söyler.
# Kullanım: python3 tools/alet/arac.py <çıktı> [ad …]   sonra: node tools/model/tip_sikistir.mjs <çıktı> site/public/alet
# Eksenler (mm): X sağ, Z yukarı, aletin yüzü -Y'ye bakar.
import math, os, sys
import bpy, bmesh
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cizim import MM, RENK, cember, izgara, uret

RENK.update({
    'siyah': ((0.022, 0.022, 0.026), 0.1, 0.6), 'gumus': ((0.66, 0.67, 0.70), 0.45, 0.3), 'sari': ((0.86, 0.50, 0.09), 0.45, 0.32), 'krem': ((0.55, 0.46, 0.27), 0.35, 0.42),
    'gri': ((0.27, 0.27, 0.28), 0.25, 0.5), 'jel': ((0.60, 0.72, 0.86), 0.0, 0.25), 'bakir': ((0.62, 0.27, 0.12), 0.45, 0.35), 'yesilfolyo': ((0.36, 0.47, 0.30), 0.35, 0.4),
})
V = Vector


def kutu(c, renk, m, b, don=None):
    """merkezi m, boyutları b (x, y, z) olan kutu; don: çevrim matrisi (merkez çevresinde)"""
    bmesh.ops.create_cube(c.ag(renk), size=1, matrix=Matrix.Translation(V(m) * MM) @ (don.to_4x4() if don else Matrix()) @ Matrix.Diagonal((b[0] * MM, b[1] * MM, b[2] * MM, 1)))


def cerceve(yon):
    """z'si yon olan dik eksen takımı"""
    return V(yon).normalized().to_track_quat('Z', 'Y').to_matrix()


def don(c, renk, m, yon, profil, n=64, a0=0, a1=360):
    """dönel yüzey: profil [(yarıçap, eksen boyu)…] m noktasından yon ekseni boyunca; a0–a1 derece arası (kesik gövde). Profil kapalıysa (ilk = son) kesik yüzler de kapanır."""
    b, M = c.ag(renk), cerceve(yon); tam = a1 - a0 >= 360; k = n if tam else max(2, round(n * (a1 - a0) / 360)) + 1; sira = []
    for r, h in profil:
        if r < 1e-6: q = b.verts.new((V(m) + M @ V((0, 0, h))) * MM); sira.append([q] * k); continue
        sira.append([b.verts.new((V(m) + M @ V((r * math.cos(t), r * math.sin(t), h))) * MM) for t in (math.radians(a0 + (a1 - a0) * i / (k if tam else k - 1)) for i in range(k))])
    for s0, s1 in zip(sira, sira[1:]):
        for i in range(k if tam else k - 1):
            j = (i + 1) % k; y = [s0[i], s0[j], s1[j], s1[i]]; y = [q for x, q in enumerate(y) if q not in y[:x]]
            if len(y) > 2: b.faces.new(y)
    if not tam and profil[0] == profil[-1]:
        bmesh.ops.remove_doubles(b, verts=[q for s in (sira[0], sira[-1]) for q in s if q.is_valid], dist=1e-7)
        for i in (0, k - 1):
            y = [s[i] for s in sira[:-1] if s[i].is_valid]
            if len(y) > 2: b.faces.new(y)


def sil(c, renk, p0, p1, r0, r1=None, n=32):
    """iki nokta arasında dolu silindir ya da kesik koni"""
    p0, p1 = V(p0), V(p1); h = (p1 - p0).length; don(c, renk, p0, p1 - p0, [(0, 0), (r0, 0), (r0 if r1 is None else r1, h), (0, h)], n)


def tup(c, renk, m, yon, ri, ro, h, n=64, a0=0, a1=360): don(c, renk, m, yon, [(ri, 0), (ro, 0), (ro, h), (ri, h), (ri, 0)], n, a0, a1)


def boru(c, renk, noktalar, r, n=10):
    """noktalardan geçen kablo/boru (Catmull-Rom ile yumuşatılır)"""
    p = [V(q) for q in noktalar]; p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]; yol = []
    for i in range(1, len(p) - 2):
        for k in range(6):
            t = k / 6; a, b, d, e = p[i - 1:i + 3]; yol.append(0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3))
    yol.append(p[-2]); b, once = c.ag(renk), None
    for i, q in enumerate(yol):
        M = cerceve(yol[min(i + 1, len(yol) - 1)] - yol[max(i - 1, 0)]); s = [b.verts.new((q + M @ V((r * math.cos(2 * math.pi * j / n), r * math.sin(2 * math.pi * j / n), 0))) * MM) for j in range(n)]
        if once:
            kay = min(range(n), key=lambda x: (s[x].co - once[0].co).length); s = s[kay:] + s[:kay]
            for j in range(n): b.faces.new((once[j], once[(j + 1) % n], s[(j + 1) % n], s[j]))
        else: b.faces.new(s)
        once = s
    b.faces.new(once)


def prizma(c, renk, kenar, M, kalin):
    """düzlem çokgeni (u, v) → M (sütunları u, v, kalınlık yönü; 4×4) → kalınlık"""
    b = c.ag(renk); a, u = ([b.verts.new((M @ V((x, y, h))) * MM) for x, y in kenar] for h in (0, kalin)); n = len(kenar)
    b.faces.new(a); b.faces.new(u)
    for i in range(n): b.faces.new((a[i], a[(i + 1) % n], u[(i + 1) % n], u[i]))


def eksen(o, u, v, w): return Matrix((V(u), V(v), V(w))).transposed().to_4x4() if o is None else Matrix.Translation(V(o)) @ Matrix((V(u), V(v), V(w))).transposed().to_4x4()


def egik(c, renk, m, yon, ust, ri, ro, kisa, uzun, n=96, ic=None, dudak=None):
    """ağzı eğik kesilmiş tüp: boyu `ust` yönünde `uzun`, karşısında `kisa`. ic: iç yüzün rengi, dudak: ağız kenarının rengi"""
    z = V(yon).normalized(); x = (V(ust) - V(ust).dot(z) * z).normalized(); y = z.cross(x); h = lambda co: (uzun + kisa) / 2 + (uzun - kisa) / 2 * co
    nokta = lambda r, t, d: (V(m) + r * (math.cos(t) * x + math.sin(t) * y) + d * z) * MM
    for renk2, cift in ((renk, 'dis'), (ic or renk, 'ic'), (dudak or renk, 'agiz')):
        b = c.ag(renk2); s = []
        for i in range(n):
            t = 2 * math.pi * i / n; u = h(math.cos(t))
            s.append([b.verts.new(q) for q in {'dis': (nokta(ro, t, 0), nokta(ro, t, u)), 'ic': (nokta(ri, t, u), nokta(ri, t, 0)), 'agiz': (nokta(ro, t, u), nokta(ri, t, u))}[cift]])
        for i in range(n): j = (i + 1) % n; b.faces.new((s[i][0], s[j][0], s[j][1], s[i][1]))


def dilim(c, renk, sira):
    """dörtgen kesitlerin birleştirilmesi (iki ucu kapalı)"""
    b = c.ag(renk); s = [[b.verts.new(q * MM) for q in k] for k in sira]
    for p, q in zip(s, s[1:]):
        for i in range(4): b.faces.new((p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]))
    b.faces.new(s[0]); b.faces.new(s[-1])


def vida(c, renk, noktalar, yon, r=2.4, h=1.6):
    for p in noktalar: sil(c, renk, p, V(p) + V(yon).normalized() * h, r, n=8)


X, Y, Z, ON = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1)), V((0, -1, 0))


# ---------------------------------------------------------------- New Horizons

def lorri(c):
    """0709.4278 çizelge 2, şekil 1, 4: 208 mm ayna, 2630 mm f/12,6 Ritchey-Chrétien, SiC ayna ve taşıyıcı, bileşik perde tüpü. Tüpün çapı ve boyu şekil 1'den aynaya oranla (kestirim). Tüpün dörtte biri, içi görünsün diye açık."""
    D = 122; L = 560
    don(c, 'siyah', (0, L / 2 - 60, 0), ON, [(D - 2.5, 0), (D, 0), (D, L - 60), (D - 2.5, L - 60), (D - 2.5, 0)], 96, 130, 385)     # perde tüpü
    don(c, 'siyah', (0, L / 2, 0), ON, [(0, 0), (D, 0), (D, 60), (0, 60)], 96)                                                    # arka gövde
    tup(c, 'gumus', (0, L / 2 - 66, 0), ON, D - 1, D + 9, 12, 96); vida(c, 'metal', [((D + 5) * math.cos(t), L / 2 - 78, (D + 5) * math.sin(t)) for t in (math.pi * k / 12 for k in range(24))], ON, 2)
    don(c, 'metal', (0, L / 2 - 66, 0), ON, [(30, 0), (112, 0), (112, 30), (104, 27), (60, 19.5), (30, 17), (30, 0)], 96)           # birincil ayna
    don(c, 'gumus', (0, L / 2 - 82, 0), ON, [(17, 0), (30, 0), (30, 12), (22, 12), (17, 90), (17, 0)], 48)                         # alan düzleyici mercek yuvası
    y2 = L / 2 - 66 - 330                                                                                                           # ikincil ayna
    for k in range(3):
        a = math.radians(90 + 120 * k); d = V((math.cos(a), 0, math.sin(a))); p0, p1 = d * 108 + V((0, L / 2 - 84, 0)), d * 34 + V((0, y2, 0))
        e = (p1 - p0); M = Matrix((d.cross(e).normalized(), e.cross(d.cross(e)).normalized(), e.normalized())).transposed(); kutu(c, 'metal', (p0 + p1) / 2, (22, 7, e.length), M)
    don(c, 'metal', (0, y2 - 14, 0), Y, [(0, 0), (36, 0), (36, 16), (31, 20), (0, 18)], 48); don(c, 'siyah', (0, y2 - 15, 0), ON, [(0, 0), (32, 0), (32, 4), (0, 4)], 48)
    don(c, 'metal', (0, L / 2, 0), Y, [(0, 0), (88, 0), (88, 10), (46, 14), (46, 58), (0, 58)], 64); kutu(c, 'krem', (0, L / 2 + 74, 0), (104, 34, 104))   # CCD ve odak düzlemi birimi
    for s in (-1, 1):                                                                                                               # cam elyafı ayaklar
        for z in (-1, 1): sil(c, 'beyaz', (s * 124, L / 2 - 72, z * 26), (s * 104, L / 2 + 36, z * 92), 6, n=16); sil(c, 'metal', (s * 104, L / 2 + 30, z * 92), (s * 103, L / 2 + 40, z * 95), 10, n=20)


def ralph(c):
    """0709.4281 şekil 2 (çizimde 19,5 × 16,0 × 11,6 inç = 495 × 406 × 295 mm; fotoğraf), §3: 75 mm açıklık, iki kademeli yuvarlak ışınım yüzeyi. Öteki parçalar aynı şekilden ölçeklenir. Yalıtım örtüsü çizilmez."""
    alt = -147
    kutu(c, 'krem', (0, 84, alt + 24), (406, 336, 40)); kutu(c, 'metal', (0, 84, alt + 46), (406, 346, 5))                          # elektronik kutusu
    for x in (-150, -50, 50, 150): kutu(c, 'krem', (x, -94, alt + 24), (70, 10, 26))
    don(c, 'gumus', (0, 60, 147 - 22), Z, [(0, 0), (203, 0), (203, 5), (0, 5)], 96); don(c, 'beyaz', (0, 60, 147 - 6), Z, [(0, 0), (165, 0), (165, 6), (0, 6)], 96)
    for k in range(6): a = math.radians(60 * k + 15); sil(c, 'beyaz', (150 * math.cos(a), 60 + 150 * math.sin(a), 130), (150 * math.cos(a), 60 + 150 * math.sin(a), 142), 7, n=16)
    kutu(c, 'metal', (30, 70, -30), (220, 200, 130)); kutu(c, 'metal', (30, -32, -30), (150, 14, 112))                              # teleskop gövdesi
    vida(c, 'gri', [(30 + x, -39, -30 + z) for x in (-66, -22, 22, 66) for z in (-48, 48)], ON, 3)
    don(c, 'siyah', (78, -39, -22), ON, [(39, 0), (52, 0), (52, 148), (39, 148), (39, 0)], 64); tup(c, 'gumus', (78, -39, -22), ON, 52, 62, 10, 64)       # ışık perdesi, 75 mm açıklık
    don(c, 'siyah', (78, -42, -22), ON, [(0, 0), (39, 0)], 64)
    for d in (30, 62, 94, 126): tup(c, 'siyah', (78, -39 - d, -22), ON, 38, 40, 2, 48)
    kutu(c, 'metal', (-132, 20, -34), (84, 120, 108)); kutu(c, 'yesil', (-132, -42, -34), (56, 6, 74))                              # MVIC odak düzlemi
    kutu(c, 'metal', (-20, -58, -58), (74, 50, 66)); kutu(c, 'krem', (-20, -86, -58), (46, 8, 44))                                 # LEISA odak düzlemi
    boru(c, 'bakir', [(-132, 20, 18), (-134, 6, 60), (-104, 30, 100), (-90, 50, 124)], 7); boru(c, 'bakir', [(-20, -58, -26), (-24, -66, 30), (-10, -30, 90), (0, 0, 124)], 7)       # ısı şeritleri
    sil(c, 'gumus', (-190, -10, -20), (-190, -64, -4), 13, n=24); kutu(c, 'metal', (-190, 20, -26), (30, 70, 46))                   # güneş ışığı açıklığı (SIA)
    for x, y in ((-170, -70), (170, -70), (-170, 190), (170, 190)): kutu(c, 'gumus', (x, y, alt + 66), (12, 18, 40)); sil(c, 'gumus', (x, y, alt + 80), (x * 0.82, 60 + (y - 60) * 0.82, 124), 5, n=12)
    kutu(c, 'gri', (40, 246, 6), (320, 6, 210))                                                                                    # arka ısı perdesi


def nh_alice(c):
    """0709.4279 şekil 2-3: yaklaşık 45 cm uzun, 40 × 40 mm giriş açıklığı, yanda güneş örtülme kanalı (1 mm). Plan şekil 2'nin üst çiziminden (332 piksel = 450 mm); derinlik fotoğraftan kestirim."""
    k = 450 / 332; X0 = lambda p: (p - 999) * k; Z0 = lambda q: (108 - q) * k; dy = 92
    P = lambda noktalar: [(X0(p), Z0(q)) for p, q in noktalar]; M = lambda y: eksen((0, y, 0), X, Z, ON)
    govde = P([(833, 160), (1122, 160), (1122, 74), (1070, 52), (945, 46), (833, 46)])
    prizma(c, 'krem', govde, M(dy / 2), dy); prizma(c, 'siyah', [(x * 0.985, z * 0.97) for x, z in govde], M(-dy / 2), 3)
    vida(c, 'metal', [(x * 0.95, -dy / 2 - 3, z * 0.90) for x, z in P([(840, 156), (890, 160), (940, 160), (990, 160), (1040, 160), (1090, 160), (1120, 150), (1122, 110), (1118, 76), (1070, 54), (1010, 48), (945, 46), (890, 46), (836, 50), (833, 100)])], ON, 2.6)
    # giriş tüneli
    z = Z0(138); x0 = X0(1122); w = 58
    for a, b in ((-1, 0), (1, 0), (0, -1), (0, 1)): kutu(c, 'siyah', (x0 + 29, a * (w / 2 - 1), z + b * (w / 2 - 1)), (58, 2 if a else w, 2 if b else w))
    for a, b in ((-1, 0), (1, 0), (0, -1), (0, 1)): kutu(c, 'siyah', (x0 + 57, a * 31, z + b * 31), (4, 12 if a else 74, 12 if b else 74))
    kutu(c, 'koyu', (x0 + 1, 0, z), (2, 40, 40))
    # güneş örtülme kanalı, kapak ve kapı düzenekleri
    sx = X0(1037); alt = Z0(160)
    sil(c, 'gumus', (sx, 0, alt), (sx, 0, alt - 14), 19); sil(c, 'krem', (sx, 0, alt - 14), (sx, 0, alt - 44), 13); sil(c, 'gumus', (sx, 0, alt - 44), (sx, 0, alt - 54), 17); sil(c, 'siyah', (sx, 0, alt - 54), (sx, 0, alt - 55), 5)
    for px, r in ((1004, 9), (1070, 8), (1088, 8)): sil(c, 'gumus', (X0(px), -12, alt), (X0(px), -12, alt - 22), r, n=20); sil(c, 'krem', (X0(px), -12, alt - 22), (X0(px), -12, alt - 30), r * 0.6, n=16)
    # dedektör vakum bağlantısı ve elektronik kapağı
    kutu(c, 'krem', (X0(889), -dy / 2 - 5, Z0(81)), (96 * k, 6, 60 * k)); vida(c, 'metal', [(X0(px), -dy / 2 - 8, Z0(q)) for px in (845, 889, 933) for q in (55, 107)], ON, 2.4)
    for px in (962, 1050): kutu(c, 'krem', (X0(px), 0, Z0(46) + 10), (16, 34, 24)); sil(c, 'gumus', (X0(px), -14, Z0(46) + 14), (X0(px), -22, Z0(46) + 14), 4, n=12)
    kutu(c, 'krem', (X0(964), 0, alt - 9), (16, 34, 20))
    boru(c, 'beyaz', [(X0(940), -dy / 2 - 6, Z0(100)), (X0(975), -dy / 2 - 16, Z0(112)), (X0(1010), -dy / 2 - 12, Z0(132)), (X0(1012), -30, alt - 6)], 3.4)


def swap(c):
    """0709.4505 §3.1.1, şekil 12, 18-21: dört ızgaranın dış çapları 174,4 / 169,6 / 166,4 / 161,6 mm, 33,3 mm yükseklik; iç ve dış yarım küre 61,0 / 74,5 mm yarıçap; ızgaranın açık alanı 276°. Gövdenin öteki boyları şekil 18 ve 19'dan (kestirim)."""
    y0 = -140; g = lambda y: (0, y0 + y, 0)
    # alet yatay durur: ağız -Y'de; ızgara penceresinin 84°lik kapalı bölümü altta
    don(c, 'siyah', g(0), Y, [(0, 0), (30, 0), (60, 7), (84, 8), (88.9, 8), (88.9, 14), (0, 14)], 96); kutu(c, 'koyu', (0, y0 + 5, 0), (4, 5, 150))
    for k in range(4): a = math.pi * k / 4; kutu(c, 'koyu', (0, y0 + 4.5, 0), (164, 3, 3), Matrix.Rotation(a, 3, 'Y'))
    for r, renk in ((87.2, 'gri'), (84.8, 'siyah'), (83.2, 'gri'), (80.8, 'siyah')): tup(c, renk, g(14), Y, r - 0.76, r, 33.3, 96)
    for y in izgara(8, 4): tup(c, 'koyu', g(30.6 + y), Y, 87.1, 87.5, 0.8, 60)                                                    # ızgara dokusu (delikler 0,34 mm; tek tek çizilmez)
    for k in range(60): a = 2 * math.pi * k / 60; kutu(c, 'koyu', (87.3 * math.cos(a), y0 + 30.6, 87.3 * math.sin(a)), (0.6, 33.3, 0.6))
    don(c, 'gumus', g(47.3), Y, [(74, 0), (92, 0), (92, 8), (88, 8), (88, 26), (94, 26), (94, 32), (70, 32)], 96)
    for r0, r1 in ((104, 112), (70, 80)): tup(c, 'beyaz', g(86), Y, r0, r1, 5, 96)                                                 # kablo tutucu tekerlek
    for k in range(12): a = 2 * math.pi * k / 12; kutu(c, 'beyaz', (92 * math.cos(a), y0 + 88.5, 92 * math.sin(a)), (26, 5, 6), Matrix.Rotation(-a, 3, 'Y'))
    m = 30.6 + 75.1                                                                                                                # yarım kürelerin merkezi (şekil 12)
    don(c, 'gumus', g(m), Y, [(74.5 * math.sin(math.radians(a)), -74.5 * math.cos(math.radians(a))) for a in range(75, 146, 7)] + [(38, 66), (38, 88)], 72)
    don(c, 'gumus', g(m + 84), Y, [(0, 0), (102, 0), (102, 5), (0, 5)], 96); don(c, 'krem', g(m + 89), Y, [(0, 0), (86, 0), (86, 84), (98, 84), (98, 92), (0, 92)], 96)
    kutu(c, 'krem', (52, y0 + m + 60, 30), (38, 46, 34)); kutu(c, 'krem', (-46, y0 + m + 64, -34), (34, 38, 30))                    # yük yükselteci (CHAMP) kutuları
    for a in (20, 70, 115, 160, 205, 250, 300, 340):
        t = math.radians(a); d = V((math.cos(t), 0, math.sin(t))); boru(c, 'beyaz', [d * 88 + V(g(91)), d * 86 + V(g(118)), d * 66 + V(g(150)), d * 74 + V(g(m + 84))], 3.2)
    # açık kapağın iki yarısı (şekil 18, 20): menteşe kapalı bölümde
    kutu(c, 'gri', (0, y0 + 31, -92), (70, 40, 14))
    for s in (-1, 1):
        u = math.radians(100); m = V((58.9 - 58.9 * math.cos(u) + 65.4 * math.sin(u), 0, -65.4 + 58.9 * math.sin(u) + 65.4 * math.cos(u)))    # menteşe; 100° dönünce yayın merkezi
        dilim(c, 'gri', [[V((s * (m.x + r * math.cos(t)), y0 + 10 + e, m.z + r * math.sin(t))) for r, e in ((85, 0), (88, 0), (88, 42), (85, 42))] for t in (math.radians(-148 + 138 * k / 28) for k in range(29))])
        kutu(c, 'gumus', (s * 46, y0 + 31, -84), (34, 34, 12))


def pepssi(c):
    """0709.4428 §3.2.1, şekil 1, 3, 4: 197 × 147 × 216 mm, kapaklar açılınca 251 mm. Kutu ile güneşliğin payı şekil 4'ten."""
    alt, h = -108, 122; ust = alt + h; e = 134
    for i, (y, k, renk) in enumerate(((-66, 14, 'gri'), (-46, 14, 'metal'), (-22, 24, 'gri'), (4, 20, 'gri'), (27, 20, 'gri'), (50, 20, 'gri'), (68, 9, 'metal'))): kutu(c, renk, (0, y, alt + h / 2 - (0 if i else 3)), (e, k, h - (0 if i else 6)))
    kutu(c, 'koyu', (0, 2, alt + h / 2), (e - 4, 140, h - 4)); kutu(c, 'gumus', (0, 73.5, alt + h / 2), (e, 2, h))
    for x in (-1, 1):
        for z in (alt + 9, ust - 9): sil(c, 'metal', (x * 58, -73.5, z), (x * 58, 74, z), 4, n=12)
        for y in (-22, 50): kutu(c, 'gri', (x * 72, y, alt + 16), (12, 20, 32)); kutu(c, 'gri', (x * 80, y, alt + 3), (20, 20, 6))
    kutu(c, 'gumus', (0, 5, ust + 2), (e, 138, 4))
    prizma(c, 'siyah', [(98.5 * math.cos(math.radians(a)), 98.5 * math.sin(math.radians(a))) for a in range(-14, 195, 8)], eksen((0, -58, ust - 6 + 1.5), X, Z, ON), 4)   # güneşlik
    don(c, 'gri', (0, -54, ust + 2), Y, [(40, 0), (62, 0), (62, 4), (40, 4), (40, 0)], 72, 0, 180); don(c, 'gri', (0, -30, ust + 2), Y, [(28, 0), (62, 0), (62, 4), (28, 4), (28, 0)], 72, 0, 180)
    for k in range(37): a = math.radians(5 * k); d = V((math.cos(a), 0, math.sin(a))); kutu(c, 'metal', d * 52 + V((0, -40, ust + 2)), (20, 20, 0.9), Matrix.Rotation(-a, 3, 'Y'))   # toplayıcı (kolimatör) kanatları
    don(c, 'bakir', (0, -24, ust + 2), Y, [(0, 0), (40, 0), (40, 12), (0, 12)], 72, 0, 180); don(c, 'gri', (0, -10, ust + 4), Y, [(0, 0), (30, 0), (30, 18), (0, 18)], 48, 0, 180)
    sil(c, 'altin', (0, -8, ust + 40), (0, 14, ust + 40), 11, n=24); sil(c, 'siyah', (0, 14, ust + 40), (0, 19, ust + 40), 12, n=24)
    for x in (-34, 6): kutu(c, 'gumus', (x, 34, ust + 10), (30, 22, 12)); kutu(c, 'koyu', (x, 34, ust + 17), (18, 8, 3))
    for s in (-1, 1):                                                                                                               # açılmış ses kapakları
        b = [V((s * (62 + 63.5 * math.sin(t)), -41, ust + 4 - 34 * (1 - math.cos(t)) - 6 * t)) for t in (math.pi / 2 * i / 8 for i in range(9))]
        for p, q in zip(b, b[1:]): kutu(c, 'sari', (p + q) / 2, ((q - p).length + 1, 24, 1.6), Matrix.Rotation(-math.atan2(q.z - p.z, q.x - p.x), 3, 'Y'))


def sdc(c):
    """PDS alet tanımı: algılayıcı tepsisi 46 × 30 cm, 14 PVDF film, her biri 14,2 × 6,5 cm (12'si toza açık, 2'si arkada denetim için); yerleşim eoPortal'daki LASP çiziminden. Ayakların boyu kestirim."""
    kutu(c, 'beyaz', (0, 6, 0), (300, 12, 460)); kutu(c, 'gumus', (0, -1.5, 0), (8, 3, 460))
    for sx in (-1, 1):
        for z in izgara(6, 75.6): kutu(c, 'gumus', (sx * 76, -0.7, z), (146, 1.4, 69)); kutu(c, 'metal', (sx * 76, -1.6, z), (142, 0.6, 65)); kutu(c, 'gumus', (sx * 6, -4, z + 34), (10, 3, 5))
        kutu(c, 'metal', (sx * 76, 12.5, 0), (142, 1, 65))
    for x, z in ((-110, -190), (110, -190), (0, 200)):
        kutu(c, 'gumus', (x, 32, z), (16, 40, 5)); kutu(c, 'gumus', (x, 53, z), (60, 3, 10))
        for s in (-1, 1): sil(c, 'gumus', (x + s * 30, 51.5, z), (x + s * 30, 54.5, z), 9, n=20)
    kutu(c, 'krem', (0, 2, -236), (54, 14, 14)); kutu(c, 'gumus', (-20, 2, -245), (30, 10, 6)); kutu(c, 'gumus', (20, 2, -245), (30, 10, 6))


# ---------------------------------------------------------------- OSIRIS-REx

def polycam(c):
    """1704.04531 §3.1, şekil 12; 1702.06981 şekil 14: 200 mm açıklıklı f/3,15 Ritchey-Chrétien. Tüpün çapı ve boyları fotoğraftan, açıklığa oranla (kestirim)."""
    r = 112; z0 = -365
    don(c, 'sari', (0, 0, z0), Z, [(0, 0), (128, 0), (132, 6), (132, 62), (126, 70), (r + 2, 70)], 96)                               # taban
    tup(c, 'siyah', (0, 0, z0 + 70), Z, r - 14, r - 10, 60, 96)
    for k in range(16):                                                                                                             # tabandaki çentikler arasında kalan ayaklar
        a = 2 * math.pi * k / 16; d, t = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        prizma(c, 'sari', [(-20, 60), (20, 60), (11, 0), (-11, 0)], eksen(V((0, 0, z0 + 70)) + d * (r - 5), t, Z, d), 6)
    don(c, 'sari', (0, 0, z0 + 126), Z, [(r - 5, 0), (r + 1, 0), (r + 1, 8), (r, 10), (r, 250), (r + 11, 250), (r + 11, 256), (r, 256), (r - 5, 256), (r - 5, 0)], 96)
    vida(c, 'gumus', [((r + 7) * math.cos(t), (r + 7) * math.sin(t), z0 + 382) for t in (math.pi * k / 9 for k in range(18))], Z, 3, 4)
    ust = V((-0.35, 1, 0)); egik(c, 'sari', (0, 0, z0 + 382), Z, ust, r - 6, r, 34, 348, 96, 'siyah', 'sari')                        # eğik ağızlı güneşlik
    for h in (60, 130, 200, 270):                                                                                                    # iç perdeler: eğik ağzın altında kalan yaylar
        yay(c, 'koyu', z0 + 382 + h, r - 20, r - 6, ust, 0.93 * math.acos(max(-1, min(1, (2 * h - 382) / 314))))
    don(c, 'siyah', (0, 0, z0 + 380), Z, [(0, 0), (r - 5, 0)], 96); don(c, 'gri', (0, 0, z0 + 381), Z, [(0, 0), (42, 0), (42, 10), (0, 10)], 48)            # ikincil ayna yuvası
    for k in range(3): a = math.radians(120 * k + 30); kutu(c, 'gri', (73 * math.cos(a), 73 * math.sin(a), z0 + 386), (64, 4, 8), Matrix.Rotation(a, 3, 'Z'))
    kutu(c, 'beyaz', (-62, -134, z0 + 46), (118, 5, 84), Matrix.Rotation(math.radians(-10), 3, 'Z'))                               # ışınım levhası
    vida(c, 'gumus', [(-62 + x, -138 - x * 0.17, z0 + 46 + z) for x in (-36, 0, 36) for z in (-22, 0, 22)], ON, 3)
    for a in (-52, 80, 200):
        t = math.radians(a); d = V((math.cos(t), math.sin(t), 0)); s = V((-math.sin(t), math.cos(t), 0))
        prizma(c, 'gri', [(-52, 0), (-30, 34), (30, 34), (52, 0), (30, -12), (18, -40), (-18, -40), (-30, -12)], eksen(V((0, 0, z0 + 40)) + d * 131, s, Z, d), 12)
    for x in (64, 88): t = math.radians(-x + 5); boru(c, 'gumus', [((r + 4) * math.cos(t), (r + 4) * math.sin(t), z0 + z) for z in (140, 200, 280, 340)] + [((r + 5) * math.cos(math.radians(-71)), (r + 5) * math.sin(math.radians(-71)), z0 + 366)], 3)


def yay(c, renk, z, r0, r1, ust, kes):
    """ust yönünün iki yanında ±kes radyanlık yatay halka parçası"""
    g = math.atan2(ust.y, ust.x); dilim(c, renk, [[V((r * math.cos(g + t), r * math.sin(g + t), z + h)) for r, h in ((r0, 0), (r1, 0), (r1, 2), (r0, 2))] for t in (-kes + 2 * kes * i / 40 for i in range(41))])


def ovirs(c):
    """1703.10574 şekil 2-4 (çizimde 35,5 × 14,0 × 7,9 inç = 902 × 356 × 201 mm), 80 mm açıklık. Giriş tüpü, güneş ayar kanalı ve iki kademeli ışınım levhalarının payı aynı şekilden."""
    sol, sag = -451, 451
    kutu(c, 'gumus', (165, 0, -36), (560, 300, 128)); kutu(c, 'gumus', (165, 0, 34), (540, 280, 14))                               # optik kutusu (yalıtım örtülü)
    kutu(c, 'beyaz', (150, 0, 50), (600, 356, 6)); kutu(c, 'gumus', (150, 0, 45), (604, 360, 3))                                  # ışınım levhaları
    kutu(c, 'gumus', (110, 0, 72), (330, 300, 36)); kutu(c, 'beyaz', (110, 0, 97), (340, 356, 7))
    for x in (-90, 60, 210, 360): kutu(c, 'gumus', (x, -151, -36), (4, 4, 126)); kutu(c, 'gumus', (x, 151, -36), (4, 4, 126))
    for y in (-1, 1):
        for x in (-60, 390): kutu(c, 'krem', (x, y * 158, -76), (44, 20, 46)); kutu(c, 'krem', (x, y * 161, -98), (60, 34, 5))
    d = V((-1, -0.36, 0)).normalized(); s = V((-d.y, d.x, 0)); o = V((-215, 20, -30))                                             # giriş tüpü kutunun ucunda, hafif dönük
    kutu(c, 'gumus', o, (170, 170, 128), Matrix.Rotation(math.atan2(-d.y, -d.x), 3, 'Z'))
    p = o + d * 80; egik(c, 'gumus', p, d, V((d.y, -d.x, 0.35)) * -1, 46, 52, 40, 172, 72, 'siyah', 'altin'); don(c, 'siyah', p + d, d, [(0, 0), (46, 0)], 48)
    egik(c, 'altin', p + d * 28, d, V((d.y, -d.x, 0.35)) * -1, 52, 53.5, 10, 144, 72)
    for y in (1, -1):                                                                                                              # güneş ayar kanalı (delikli) ve karşısındaki ışık tuzağı
        q = o + s * y * 80; sil(c, 'gumus', q, q + s * y * 62, 56, 50, 48)
        if y == 1: tup(c, 'altin', q + s * 62, s, 40, 52, 10, 48)
    q = o + s * 146; u = V((0, 0, 1)); don(c, 'altin', q, s, [(0, 0), (41, 0), (41, 2), (0, 2)], 48)
    for i in range(-4, 5):
        for j in range(-4, 5):
            a, b = (i + (j % 2) / 2) * 9, j * 8
            if a * a + b * b < 36 * 36: sil(c, 'siyah', q + d * a + u * b + s * 1.8, q + d * a + u * b + s * 2.6, 2.8, n=8)
    kutu(c, 'sari', (420, -140, -50), (62, 6, 90)); kutu(c, 'metal', (436, 60, -40), (30, 90, 60))                                 # dedektör kablo bağlantısı


def otes(c):
    """1704.02390 çizelge 3, şekil 2; 1702.06981 şekil 17: 374,9 × 289,1 × 521,9 mm, 152 mm açıklıklı Cassegrain. Güneşliğin çapı ve kesimi şekil 2'den."""
    y1 = 261; r = 104
    kutu(c, 'siyah', (0, y1 - 62, 0), (320, 96, 270))
    for x in izgara(6, 60): kutu(c, 'koyu', (x, y1 - 62, 0), (4, 100, 276))
    for z in izgara(5, 62): kutu(c, 'koyu', (0, y1 - 62, z), (326, 100, 4))
    kutu(c, 'siyah', (0, y1 - 116, 0), (326, 12, 282)); vida(c, 'gumus', [(x, y1 - 122, z) for x in (-152, -76, 0, 76, 152) for z in (-130, 130)] + [(x, y1 - 122, z) for x in (-152, 152) for z in (-65, 0, 65)], ON, 4)
    tup(c, 'krem', (0, y1 - 122, 0), ON, r - 3, r + 14, 9, 96); vida(c, 'gumus', [((r + 8) * math.cos(t), y1 - 131, (r + 8) * math.sin(t)) for t in (math.pi * k / 10 for k in range(20))], ON, 3)
    egik(c, 'gri', (0, y1 - 130, 0), ON, V((-0.25, 0, -1)), r - 4, r, 125, 392, 96, 'koyu', 'gri')                                   # karbon elyaf güneşlik
    y = y1 - 130                                                                                                                     # Cassegrain teleskop
    don(c, 'gumus', (0, y - 2, 0), ON, [(20, 0), (76, 0), (76, 14), (60, 9), (40, 5), (20, 3)], 72); tup(c, 'siyah', (0, y, 0), ON, 76, r - 5, 118, 72); tup(c, 'siyah', (0, y, 0), ON, 15, 20, 46, 32)
    don(c, 'siyah', (0, y - 100, 0), ON, [(0, 0), (22, 0), (22, 14), (0, 14)], 40); sil(c, 'gumus', (0, y - 114, 0), (0, y - 116, 0), 15, n=32)
    for k in range(3): a = math.radians(90 + 120 * k); kutu(c, 'siyah', (50 * math.cos(a), y - 107, 50 * math.sin(a)), (56, 10, 3), Matrix.Rotation(-a, 3, 'Y'))
    for x, z in ((-161, 122), (161, 122), (0, -141)): kutu(c, 'gumus', (x * 1.02, y1 - 30, z), (34, 44, 6)); kutu(c, 'gumus', (x * 1.02, y1 - 5, z), (46, 10, 14))      # bağlantı ayakları
    for x in (-70, -20, 60): kutu(c, 'gumus', (x, y1 - 8, 40), (42, 14, 14))


def tagsam(c):
    """1702.06981 şekil 12 (üstten fotoğraf, kesit); Springer s11214-022-00887-2: dış çap 32 cm, ağız çapı 21 cm, ağız aralığı 3 cm. Yükseklik kesitten (135 piksel = 320 mm). Taban değme yastıkları tek tek çizilmez."""
    k = 320 / 135; R = 160
    don(c, 'gumus', (0, 0, -50), Z, [(105, 0), (R, 0), (R, 7), (150, 7), (150, 12), (R, 12), (R, 80), (154, 84), (103, 104), (103, 92), (142, 78), (142, 9), (105, 9), (105, 0)], 128)
    for z in (18, 30, 42, 54, 66): tup(c, 'gri', (0, 0, -50 + z), Z, R - 1, R + 1, 6, 128)                                          # dış süzgeç halkası
    don(c, 'beyaz', (0, 0, -50), Z, [(0, 17), (58, 17), (62, 20), (126, 68), (130, 72), (130, 76), (0, 76)], 96)                    # içteki koni: örnek dıştaki halkaya yönelir
    tup(c, 'kizil', (0, 0, -50 + 70), Z, 106, 128, 1.5, 96)                                                                         # tek yönlü Mylar kanat
    don(c, 'metal', (0, 0, -50), Z, [(0, 84), (100, 84), (100, 92), (0, 92)], 96)
    sek = [(56, 24), (24, 56), (-24, 56), (-56, 24), (-56, -24), (-24, -56), (24, -56), (56, -24)]; prizma(c, 'metal', sek, eksen((0, 0, 42), X, Y, Z), 16)      # sekizgen gövde
    for a in range(45, 360, 90): t = math.radians(a); sil(c, 'gumus', (34 * math.cos(t), 34 * math.sin(t), 58), (34 * math.cos(t), 34 * math.sin(t), 60), 14, n=32)
    for a in (0, 90, 180, 270): t = math.radians(a); kutu(c, 'gumus', (78 * math.cos(t), 78 * math.sin(t), 52), (52, 13, 10), Matrix.Rotation(t, 3, 'Z'))         # gaz kolları
    for a in (45, 135, 225, 315):
        t = math.radians(a); d, v = V((math.cos(t), math.sin(t), 0)), V((-math.sin(t), math.cos(t), 0)); u = (d + V((0, 0, -20 / 51))).normalized(); M = eksen(d * 128 + V((0, 0, 44)), u, v, u.cross(v))      # üst kabuğun eğimine oturan levhalar
        prizma(c, 'metal', [(-17, -52), (17, -60), (21, -20), (21, 20), (17, 60), (-17, 52), (-8, 0)], M, 4); don(c, 'beyaz', M @ V((6, 0, 4)), u.cross(v), [(0, 0), (12, 0), (12, 1.5), (0, 1.5)], 32)
    for s in (-1, 1): kutu(c, 'metal', (s * 172, 0, 0), (26, 54, 46)); kutu(c, 'gri', (s * 188, 0, 6), (8, 40, 56))                 # iki yandaki mandallar
    sil(c, 'gumus', (0, 0, 58), (0, 0, 104), 17); sil(c, 'gumus', (-20, 0, 126), (20, 0, 126), 25); kutu(c, 'gumus', (0, 0, 126), (52, 24, 24)); sil(c, 'gumus', (0, 0, 126), (0, 0, 230), 15)       # bilek eklemi ve kolun ucu
    boru(c, 'gri', [(14, 10, 60), (34, 22, 100), (30, 22, 150), (18, 12, 210)], 6)


# ---------------------------------------------------------------- Rosetta, Stardust, Hayabusa2

def ros_alice(c):
    """astro-ph/0603585 çizelge 1, şekil 1-2: 204 × 413 × 122 mm, gövde genişliği 146 mm, 40 × 40 mm giriş açıklığı. Plan şekil 1a'dan (238 piksel = 413 mm)."""
    k = 413 / 238; X0 = lambda p: (p - 203) * k; Y0 = lambda q: (1074 - q) * k; d = 122
    P = lambda n: [(X0(p), Y0(q)) for p, q in n]; ust = d / 2
    govde = P([(84, 1116), (322, 1116), (322, 1082), (252, 1082), (246, 1042), (158, 1032), (84, 1032)])
    prizma(c, 'siyah', govde, eksen((0, 0, -ust), X, Y, Z), d - 4); prizma(c, 'koyu', [(x * 0.99, y * 0.98) for x, y in govde], eksen((0, 0, ust - 4), X, Y, Z), 3)
    vida(c, 'gumus', [(x * 0.965, y * 0.90, ust - 1) for x, y in P([(90, 1116), (130, 1116), (170, 1116), (210, 1116), (250, 1116), (290, 1116), (318, 1112), (318, 1086), (280, 1082), (240, 1050), (200, 1038), (158, 1034), (120, 1032), (88, 1034), (86, 1074)])], Z, 2.4)
    # giriş açıklığı: tünelin ucu (sağ)
    xs, yc = X0(322), Y0(1099); kutu(c, 'gumus', (xs + 1, yc, 0), (3, 34 * k, 74)); kutu(c, 'siyah', (xs + 2.6, yc, 0), (1, 40, 40)); vida(c, 'metal', [(xs + 2.5, yc + a, b) for a in (-25, 0, 25) for b in (-31, 31)] + [(xs + 2.5, yc + a, b) for a in (-25, 25) for b in (-15, 0, 15)], X, 1.8)
    # komuta elektroniği, dedektör elektroniği, kapak motoru, boşaltma borusu
    kutu(c, 'krem', (X0(106), Y0(1056), ust + 9), (62, 70, 18)); kutu(c, 'krem', (X0(106), Y0(1100), ust + 6), (62, 46, 12))
    for x in (92, 106, 120): kutu(c, 'gumus', (X0(x), Y0(1056), ust + 21), (14, 40, 8))
    kutu(c, 'krem', (X0(150), Y0(1060), ust + 7), (34, 60, 14))
    p = [(X0(172), Y0(1090), ust + 16), (X0(262), Y0(1090), ust + 16)]; sil(c, 'krem', *p, 8, n=24); sil(c, 'gumus', p[1], (X0(276), Y0(1090), ust + 16), 11, n=24); sil(c, 'krem', (X0(182), Y0(1090), ust), (X0(182), Y0(1090), ust + 28), 11, n=24)
    kutu(c, 'krem', (X0(250), Y0(1090), ust + 4), (8, 26, 10)); sil(c, 'gumus', (X0(208), Y0(1066), ust - 2), (X0(208), Y0(1066), ust + 26), 9, n=24)
    for y0 in (1050, 1066, 1100): boru(c, 'beyaz', [(X0(118), Y0(y0), ust + 14), (X0(134), Y0(y0 + 6), ust + 24), (X0(156), Y0(y0 - 2), ust + 20), (X0(176), Y0((y0 + 1074) / 2), ust + 4)], 3)
    # kapak düzenekleri ve ayaklar (toplam genişlik 204 mm)
    kutu(c, 'krem', (X0(268), Y0(1116) - 11, 10), (30, 22, 26)); sil(c, 'gumus', (X0(240), Y0(1116), 10), (X0(240), Y0(1116) - 20, 10), 8, n=20)
    for x, y in ((96, 1032), (150, 1032), (90, 1116), (200, 1116)):
        s = 1 if y < 1074 else -1; kutu(c, 'gri', (X0(x), Y0(y) + s * 14.5, -ust + 3), (22, 29, 6)); prizma(c, 'gri', [(0, 0), (s * 26, 0), (0, 34)], eksen((X0(x) - 3, Y0(y), -ust + 6), Y, Z, X), 6)


def miro(c):
    """ESA alet çizelgesi: algılayıcı birim 476 × 300 × 681 mm, 30 cm eksen dışı ana ayna. Parçaların yeri ve payı eoPortal'daki MIRO ekibi görüntüsünden (469 × 318 piksel = 681 × 476 mm)."""
    k = 681 / 469; N = lambda x, y: V((0, (x - 1812) * k, (209 - y) * k))                                                          # görüntüdeki piksel → mm; bakış yönü solda (-Y)
    kutu(c, 'siyah', N(1876, 222), (300, 62, 399)); kutu(c, 'koyu', N(1852.5, 222), (286, 4, 385))                                 # taşıyıcı plaka
    a, b = N(1690, 50), N(1786, 254); m = (a + b) / 2; boy = (b - a).normalized(); n = V((0, -boy.z, boy.y)); n = n if n.y < 0 else -n  # ana ayna (çukur yüzü ikincil aynaya bakar)
    R = 150; e = (b - a).length / 2; bm = c.ag('gumus'); hl = []
    for r in (0.0, 0.25, 0.5, 0.75, 1.0): hl.append([bm.verts.new((m + X * (R * r * math.cos(t)) + boy * (e * r * math.sin(t)) - n * (26 * (1 - r * r))) * MM) for t in (2 * math.pi * i / 72 for i in range(72))] if r else [bm.verts.new((m - n * 26) * MM)] * 72)
    for h0, h1 in zip(hl, hl[1:]):
        for i in range(72): j = (i + 1) % 72; y = [h0[i], h1[i], h1[j], h0[j]]; bm.faces.new([q for t, q in enumerate(y) if q not in y[:t]])
    bg = c.ag('siyah'); u = [[bg.verts.new((m + X * ((R + 1) * math.cos(t)) + boy * ((e + 1) * math.sin(t)) - n * h) * MM) for t in (2 * math.pi * i / 72 for i in range(72))] for h in (0, 34)]
    for i in range(72): bg.faces.new((u[0][i], u[0][(i + 1) % 72], u[1][(i + 1) % 72], u[1][i]))
    bg.faces.new(u[1])
    for s in (-1, 1):                                                                                                            # aynayı plakaya bağlayan yan duvarlar
        b2 = c.ag('siyah'); kenar = [a.lerp(b, 0.12) - n * 30, b - n * 30, N(1786, 292), N(1846, 292), N(1846, 250), N(1826, 226)]
        d0, d1 = ([b2.verts.new((V((s * x, 0, 0)) + q) * MM) for q in kenar] for x in (88, 92)); b2.faces.new(d0); b2.faces.new(d1)
        for i in range(6): b2.faces.new((d0[i], d0[(i + 1) % 6], d1[(i + 1) % 6], d1[i]))
    sil(c, 'gumus', N(1796, 276), N(1846, 276), 58, n=48); tup(c, 'gri', N(1845, 276), ON, 58, 68, 8, 48)                          # ışının plakadan geçtiği tüp
    kol0, kol1 = N(1802, 326), N(1598, 341)                                                                                       # ikincil ayna kolu
    for x in (-30, 30): sil(c, 'altin', kol0 + X * x, kol1 + X * x * 0.6, 13, n=20)
    kutu(c, 'altin', (kol0 + kol1) / 2, (56, (kol1 - kol0).length * 0.96, 8), Matrix.Rotation(math.atan2(-(kol0 - kol1).z, (kol0 - kol1).y) * -1, 3, 'X'))
    for s in (-1, 1): sil(c, 'altin', N(1700, 330) + X * s * 24, N(1802, 268) + X * s * 52, 6, n=14)
    t0, t1 = N(1580, 256), N(1606, 330); yon = (t1 - t0).normalized(); nn = V((0, -yon.z, yon.y)); nn = nn if nn.y > 0 else -nn
    kutu(c, 'gumus', (t0 + t1) / 2, (74, 6, (t1 - t0).length), Matrix((X, nn, yon)).transposed()); kutu(c, 'altin', (t0 + t1) / 2 - nn * 5, (60, 6, (t1 - t0).length * 0.8), Matrix((X, nn, yon)).transposed()); kutu(c, 'altin', N(1596, 345), (62, 34, 26))
    sil(c, 'altin', N(1862, 126) + X * -80, N(1838, 156) + X * -80, 20, n=28); sil(c, 'siyah', N(1839, 155) + X * -80, N(1837, 157) + X * -80, 15, n=28)      # yıldız ışığı deliği
    kutu(c, 'koyu', N(1945, 212), (240, 84, 240))                                                                                  # alıcı elektroniği
    for s in (-1, 1): sil(c, 'krem', N(1916, 170) + X * s * 128, N(1970, 296) + X * s * 128, 5, n=12); sil(c, 'krem', N(1970, 170) + X * s * 128, N(1916, 296) + X * s * 128, 5, n=12)
    kutu(c, 'siyah', N(2008, 238), (300, 108, 298)); kutu(c, 'gri', N(2046, 238), (288, 3, 286))


def dfms(c):
    """2306.09645: 63 × 63 × 26 cm, 16,2 kg. Parçaların yeri ve payı eoPortal'daki Bern Üniversitesi fotoğrafından (yükseklik 595 piksel = 630 mm); arka yüz görünmediği için sade bırakıldı."""
    alt = -315; T = 230                                                                                                          # T: elektronik kutusunun üstü
    kutu(c, 'gri', (0, 0, alt + 14), (520, 260, 28)); kutu(c, 'metal', (0, 0, alt + T - 10), (500, 250, 20)); kutu(c, 'koyu', (0, 6, alt + T / 2 + 6), (464, 214, T - 40))
    for x in izgara(5, 124): kutu(c, 'gri', (x, -131, alt + 12), (16, 14, 24)); kutu(c, 'gri', (x, 131, alt + 12), (16, 14, 24))
    kutu(c, 'gumus', (-242, 0, alt + T / 2 + 4), (6, 236, T - 44)); kutu(c, 'kizil', (-246, 20, alt + 130), (4, 22, 26)); [kutu(c, 'koyu', (-246, y, alt + 126), (4, 12, 56)) for y in (-60, -30, 60)]
    for x in (-150, -30): kutu(c, 'gumus', (x, -124, alt + T / 2 + 4), (5, 8, T - 44))
    for x in izgara(8, 24): kutu(c, 'krem', (-95 + x, -110, alt + 150), (16, 20, 30)); kutu(c, 'yesil', (-95 + x, -106, alt + 88), (18, 14, 50))
    don(c, 'beyaz', (70, -114, alt + 118), ON, [(50, 0), (62, 0), (62, 14), (50, 14), (50, 0)], 48); kutu(c, 'koyu', (200, -112, alt + 120), (90, 20, 110)); kutu(c, 'gumus', (200, -124, alt + 160), (70, 6, 30))
    for x in izgara(24, 20.6): kutu(c, 'gumus', (x, -127, alt + T - 10), (3, 6, 20))
    # iyon kaynağı ve elektrostatik çözümleyici (sol), üstünde altın kaplı kapak
    kutu(c, 'gri', (-168, 0, alt + T + 34), (110, 150, 68)); sil(c, 'gumus', (-172, 0, alt + T + 62), (-172, 0, alt + T + 150), 44, n=48); tup(c, 'gri', (-172, 0, alt + T + 146), Z, 40, 54, 9, 48)
    sil(c, 'gumus', (-215, 0, alt + T + 92), (-285, 0, alt + T + 92), 24, n=36); tup(c, 'gri', (-262, 0, alt + T + 92), -X, 24, 33, 6, 36); sil(c, 'beyaz', (-285, 0, alt + T + 92), (-315, 0, alt + T + 92), 15, n=28)       # kapaklı giriş
    kutu(c, 'gumus', (-168, 0, alt + T + 196), (134, 150, 84)); kutu(c, 'gri', (-168, -77, alt + T + 196), (118, 4, 62)); don(c, 'altin', (-160, 0, alt + T + 238), Z, [(0, 58), (30, 57), (50, 50), (60, 38), (62, 20), (62, 0), (0, 0)][::-1], 56)
    don(c, 'gumus', (-10, 0, alt + T + 152), Y, [(0, -88), (78, -88), (78, 88), (0, 88)], 64, -100, 100); kutu(c, 'gumus', (-62, 0, alt + T + 160), (112, 176, 132)); vida(c, 'gri', [(-10 + 64 * math.cos(math.radians(t)), -88, alt + T + 152 - 64 * math.sin(math.radians(t))) for t in range(-80, 90, 32)], ON, 3)
    prizma(c, 'gumus', [(-84, 0), (-30, 0), (-8, 130), (-64, 130)], eksen((0, -82, alt + T), X, Z, ON), 5)
    # mıknatıslı bölüm: yatay tüpten yukarı kıvrılan iyon yolu
    m = V((70, 0, alt + T + 190)); yol = [V((-60, 0, alt + T + 84)), V((-10, 0, alt + T + 82)), V((44, 0, alt + T + 92)), V((92, 0, alt + T + 122)), V((122, 0, alt + T + 160))]
    boru(c, 'siyah', yol, 52, 28)
    for q, w in ((V((-24, 0, alt + T + 82)), V((1, 0, 0))), (V((14, 0, alt + T + 86)), V((1, 0, 0.15))), (V((50, 0, alt + T + 95)), V((1, 0, 0.35)))): tup(c, 'gumus', q, w, 52, 57, 8, 36)
    kutu(c, 'krem', (96, 0, alt + T + 36), (130, 176, 72)); prizma(c, 'krem', [(30, 0), (166, 0), (140, 74), (60, 74)], eksen((0, -88, alt + T), X, Z, ON), 6)
    d = V((0.42, 0, 0.91)).normalized(); o = yol[-1] - d * 20; profil = [(0, 0), (66, 0), (66, 10), (56, 14), (52, 90), (60, 90), (60, 98), (44, 98), (44, 150), (52, 150), (52, 158), (42, 158), (42, 262), (0, 262)]
    son = (315 - (o.z)) / d.z; f = (son - 6) / 262; don(c, 'gumus', o, d, [(r, h * f) for r, h in profil], 48)                      # büyütme merceği ve dedektör kulesi
    for h, r, renk in ((40, 62, 'gri'), (66, 60, 'gri'), (118, 54, 'krem'), (184, 52, 'beyaz'), (252, 48, 'gri')): tup(c, renk, o + d * h * f, d, 40, r, 7, 48)
    yan = cerceve(d)
    for h, n, r in ((120, 6, 74), (187, 8, 76), (258, 12, 70)):
        for i in range(n): t = 2 * math.pi * i / n; e = yan @ V((math.cos(t), math.sin(t), 0)); q = o + d * h * f; sil(c, 'beyaz', q + e * 46, q + e * r, 4, n=12); sil(c, 'gumus', q + e * r, q + e * (r + 7), 2, n=8)
    boru(c, 'sari', [o + d * 215 * f + yan @ V((0, -46, 0)), o + d * 150 * f + yan @ V((10, -62, 0)), o + d * 60 * f + yan @ V((26, -72, 0)), V((168, -70, alt + T + 60)), V((170, -80, alt + T))], 5)
    for x in (56, 104): sil(c, 'beyaz', (x - 70, -96, alt + T), (x - 70, -96, alt + T + 26), 17, n=28)


def stardust(c):
    """NASA PIA03188 fotoğrafı düzeltilerek sayıldı: 132 göz (130 dikdörtgen, 2 yamuk); göz 2 × 4 cm, aerojel 3 cm (Sandford ve ark., NTRS 20210016242). Çerçeve duvarı (2 mm) ve alttaki kol bağlantısı kestirim. Kuyrukluyıldıza dönük yüz."""
    a, b, g, d = 21, 42, 1.0, 34                                                                                                  # adım (göz + duvar), duvarın yarısı, derinlik
    goz = lambda x, z, en, boy: (goz_ciz(c, [(x - en / 2, z - boy / 2), (x + en / 2, z - boy / 2), (x + en / 2, z + boy / 2), (x - en / 2, z + boy / 2)], g, d))
    for x in range(-8, 8): goz(x * a, 0, a, b)
    for s in (-1, 1):
        for x in range(-8, 8): goz(x * a, s * b, a, b)
        goz_ciz(c, [(7.5 * a, s * b / 2), (8 * a, s * b / 2), (8.5 * a, s * (b * 0.95)), (8.5 * a, s * 1.5 * b), (7.5 * a, s * 1.5 * b)][::s], g, d)   # yamuk göz (menteşe yanı)
        for x in range(-6, 9): goz(x * a, s * 2 * b, a, b)
        goz(-7.5 * a, s * 1.75 * b, 2 * a, b / 2)
        for x in range(-6, 7): goz(x * a, s * 3 * b, a, b)
        for x in range(-3, 4): goz(x * a, s * 4 * b, a, b)
        for x in (-4.5, 4.5): goz(x * a, s * 3.75 * b, 2 * a, b / 2)
        for x in (-2, 0, 2): goz(x * a, s * 4.75 * b, 2 * a, b / 2)
    prizma(c, 'metal', [(158, -62), (216, -24), (236, -24), (236, 24), (216, 24), (158, 62), (158, 20), (158, -20)], eksen((0, d / 2, 0), X, Z, ON), d - 6)
    sil(c, 'gumus', (214, 0, -44), (214, 0, 44), 13, n=32); vida(c, 'gri', [(226, -d / 2 + 6, z) for z in (-16, 0, 16)], ON, 4)


def goz_ciz(c, k, g, d):
    """tek göz: dışa doğru kenarı (saat yönünün tersine) verilen çokgenin içine duvar ve aerojel"""
    n = len(k); mx, mz = sum(p[0] for p in k) / n, sum(p[1] for p in k) / n; ic = []
    for i in range(n):                                                                                                            # kenarları g kadar içe al
        p, q, r = V(k[i - 1]), V(k[i]), V(k[(i + 1) % n]); u, v = (q - p).normalized(), (r - q).normalized(); nu, nv = V((-u.y, u.x)), V((-v.y, v.x)); t = nu + nv; ic.append(tuple(q + t * (g / max(0.2, t.dot(nu)))))
    c.levha('gumus', k, -d / 2, d, ic); c.levha('jel', [(mx + (x - mx) * 0.985, mz + (z - mz) * 0.985) for x, z in ic], -d / 2 + 2, 30)


def sci(c):
    """JAXA sunumu (ISAS P2-114): bütünü çap 300 × 300 mm, patlayıcı bölüm 265 mm çaplı koni, bakır astar. Üst düzen ve gövde eoPortal'daki uçuş modeli fotoğrafından; koninin derinliği kestirim."""
    A = -150; don(c, 'metal', (0, 0, A), Z, [(133, 0), (150, 0), (150, 5), (143, 5), (143, 128), (146, 128), (146, 140), (150, 143), (150, 152), (132, 152), (132, 144), (0, 144)], 128)
    don(c, 'bakir', (0, 0, A), Z, [(0, 24), (45, 21), (90, 12), (132.5, 1)], 128)                                                   # bakır astar
    vida(c, 'gumus', [(146 * math.cos(t), 146 * math.sin(t), A + 5) for t in (math.pi * k / 12 for k in range(24))], Z, 2.4)
    for a in (250, 305): t = math.radians(a); kutu(c, 'gumus', (146 * math.cos(t), 146 * math.sin(t), A + (112 if a == 250 else 16)), (12, 54, 14), Matrix.Rotation(t, 3, 'Z'))
    don(c, 'beyaz', (0, 0, A + 144), Z, [(0, 0), (130, 0), (128, 6), (0, 6)], 16)
    for k in range(8): t = math.radians(45 * k + 22.5); vida(c, 'siyah', [(121 * math.cos(t), 121 * math.sin(t), A + 150)], Z, 8, 3)
    don(c, 'gumus', (0, 0, A + 150), Z, [(110, 0), (110, 30), (104, 34), (0, 34)][::-1], 12)                                        # çokgen elektronik gövdesi
    for x, y, r in ((-76, -30, 20), (72, -34, -20), (-60, 58, -40), (62, 56, 40)): R = Matrix.Rotation(math.radians(r), 3, 'Z'); kutu(c, 'kizil', (x, y, A + 188), (58, 46, 7), R); kutu(c, 'siyah', (x, y, A + 192.5), (48, 38, 3), R)
    prizma(c, 'beyaz', [(-46, 0), (46, 0), (46, 74), (34, 108), (-34, 108), (-46, 74)], eksen((0, 44, A + 184), X, Z, ON), 84)
    for x in (-26, 26): kutu(c, 'siyah', (x, -20, A + 295), (28, 34, 7)); kutu(c, 'bakir', (x, -20, A + 291.5), (32, 38, 2))
    kutu(c, 'sari', (0, -62, A + 184), (76, 30, 6))


if __name__ == '__main__': uret((lorri, ralph, nh_alice, swap, pepssi, sdc, polycam, ovirs, otes, tagsam, ros_alice, miro, dfms, stardust, sci), 32)
