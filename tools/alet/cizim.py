# Uzay teleskoplarının aletlerinden, yerleşimi yayımlanmış olanların 3B çizimi (site/public/alet/*.glb; not ve kaynaklar: site/data/alet-model.json).
# Kural: parça sayısı, boyu ve aralığı kaynaktan; kaynakta olmayan yalnız taşıyıcı plaka ve kalınlıklardır. Yerleşimi bulunamayan alet çizilmez.
# Kullanım: python3 tools/alet/cizim.py <çıktı> [ad …]   sonra: node tools/model/tip_sikistir.mjs <çıktı> site/public/alet
# Eksenler (metre): X sağ, Z yukarı, aletin yüzü -Y'ye bakar. Yardımcılar milimetre alır.
import math, os, sys
import bpy, bmesh
from mathutils import Matrix, Vector

MM = 0.001
RENK = {  # renk, metalik, pürüz
    'silikon': ((0.03, 0.09, 0.32), 0.3, 0.22), 'mavi': ((0.02, 0.30, 0.62), 0.3, 0.25), 'kizil': ((0.42, 0.05, 0.05), 0.3, 0.28), 'mor': ((0.27, 0.08, 0.16), 0.3, 0.25),
    'altin': ((0.80, 0.52, 0.14), 0.45, 0.35), 'metal': ((0.58, 0.59, 0.61), 0.4, 0.38), 'plaka': ((0.42, 0.41, 0.38), 0.2, 0.55), 'koyu': ((0.045, 0.045, 0.055), 0.2, 0.5),
    'bej': ((0.62, 0.52, 0.33), 0.25, 0.45), 'beyaz': ((0.80, 0.80, 0.78), 0.0, 0.55), 'cam': ((0.10, 0.13, 0.17), 0.2, 0.12), 'yesil': ((0.05, 0.34, 0.12), 0.1, 0.5),
}


class Cizim:
    def __init__(self, ad): self.ad, self.b = ad, {}

    def ag(self, renk): return self.b.setdefault(renk, bmesh.new())

    def kutu(self, renk, x, z, en, boy, y=0, kalin=2, aci=0):
        """yüzü y'de (mm), arkaya doğru `kalin`; merkez (x, z), saat yönünün tersine `aci` derece"""
        M = Matrix.Translation(Vector((x, y + kalin / 2, z)) * MM) @ Matrix.Rotation(-math.radians(aci), 4, 'Y') @ Matrix.Diagonal((en * MM, kalin * MM, boy * MM, 1))
        bmesh.ops.create_cube(self.ag(renk), size=1, matrix=M)

    def levha(self, renk, kenar, y, kalin, delik=None):
        """kenar noktaları (x, z) mm olan düz levha; delik: aynı sayıda noktalı iç kenar"""
        b = self.ag(renk); n = len(kenar)
        kat = lambda ns, yy: [b.verts.new(Vector((px, yy, pz)) * MM) for px, pz in ns]
        d0, d1 = kat(kenar, y), kat(kenar, y + kalin)
        for i in range(n): b.faces.new((d0[i], d0[(i + 1) % n], d1[(i + 1) % n], d1[i]))
        if delik is None: b.faces.new(d0); b.faces.new(d1); return
        i0, i1 = kat(delik, y), kat(delik, y + kalin)
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((i0[i], i0[j], i1[j], i1[i])); b.faces.new((d0[i], d0[j], i0[j], i0[i])); b.faces.new((d1[i], d1[j], i1[j], i1[i]))

    def halka(self, renk, r0, r1, y, kalin, n=144): self.levha(renk, cember(r1, n), y, kalin, cember(r0, n))

    def yaz(self, cikti, yumusak=None):
        """yumusak: verilen açıdan (derece) küçük kırıklar düz geçer (yuvarlak gövdeler)"""
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for renk, b in self.b.items():
            bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new(renk); b.to_mesh(me); b.free()
            if yumusak: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(yumusak))
            m = bpy.data.materials.new(renk); m.use_nodes = True; k = m.node_tree.nodes['Principled BSDF']; c, metalik, puruz = RENK[renk]
            k.inputs['Base Color'].default_value = (*c, 1); k.inputs['Metallic'].default_value = metalik; k.inputs['Roughness'].default_value = puruz
            me.materials.append(m); bpy.context.scene.collection.objects.link(bpy.data.objects.new(renk, me))
        bpy.ops.export_scene.gltf(filepath=os.path.join(cikti, self.ad + '.glb'), export_format='GLB')
        print('yazıldı', self.ad)


def cember(r, n): return [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def dikdortgen(en, boy): return [(-en / 2, -boy / 2), (en / 2, -boy / 2), (en / 2, boy / 2), (-en / 2, boy / 2)]
def izgara(n, adim): return [(i - (n - 1) / 2) * adim for i in range(n)]


def acis(c):
    """astro-ph/0503319 şekil 13-14: 1024 × 1024 piksel (24 µm) on CCD; ACIS-I 2×2 (22 piksel ara), ACIS-S 1×6 (18 piksel ara), aralarında 330 piksel. Koyu kısım çerçeve deposu."""
    p = 0.024; cip = 1024 * p; depo = 0.62 * cip; ust = (22 / 2 + 512) * p; s_z = -(22 / 2 + 1024 + 330 + 512) * p
    c.levha('metal', [(-88, 40), (88, 40), (88, -86), (-88, -86)], 3, 8)
    for sx in (-1, 1):
        for sz in (-1, 1):
            c.kutu('silikon', sx * ust, sz * ust, cip, cip); c.kutu('altin', sx * (ust + cip / 2 + depo / 2 + 0.3), sz * ust, depo, cip)
    for x in izgara(6, (1024 + 18) * p):
        c.kutu('silikon', x, s_z, cip, cip); c.kutu('altin', x, s_z - cip / 2 - depo / 2 - 0.3, cip, depo)


def hrc(c):
    """astro-ph/0503319 şekil 23-24: HRC-I 93 mm açık kare (45° dönük), HRC-S yan yana üç 100 × 30 mm parça; gövde fotoğraftaki köşesi yuvarlak üçgen."""
    kose = (((150, 95), 38, -30), ((-150, 95), 38, 90), ((0, -165), 42, 210))   # merkez, yarıçap, yayın başlangıç açısı
    yay = lambda x, z, r, a0: [(x + r * math.cos(math.radians(a0 + 120 * j / 11)), z + r * math.sin(math.radians(a0 + 120 * j / 11))) for j in range(12)]
    ucgen = lambda ek: [n for (x, z), r, a0 in kose for n in yay(x, z, r + ek, a0)]
    c.levha('metal', ucgen(14), -20, 60, ucgen(0)); c.levha('plaka', ucgen(0), 24, 14)
    c.kutu('metal', 0, -60, 116, 116, 4, 20, 45); c.kutu('cam', 0, -60, 93, 93, 2, 3, 45)
    c.kutu('metal', 0, 72, 330, 52, 6, 18)
    for x in izgara(3, 101.5): c.kutu('cam', x, 72, 100, 30, 3, 3)


def hetg(c):
    """astro-ph/0507035 §3.3, şekil 12: 1,1 m çaplı, 4 cm kalın, 12 kollu halka; 25 mm kare 336 kırınım yüzeyi: dış iki halkada 192, iç iki halkada 144. Yarıçaplar fotoğraftan."""
    for r0, r1 in ((532, 550), (420, 432), (334, 346), (238, 252)): c.halka('koyu', r0, r1, 0, 40)
    for k in range(12):
        a = math.radians(30 * k); c.kutu('koyu', 394 * math.cos(a), 394 * math.sin(a), 296, 6, 0, 40, 30 * k)
        for r, n, renk in ((518, 9, 'altin'), (406, 7, 'altin'), (360, 7, 'bej'), (266, 5, 'bej')):
            bas = math.degrees(16 / r)                                       # kolun yanındaki boşluk
            for j in range(n):
                g = 30 * k + bas + (30 - 2 * bas) * (j + 0.5) / n
                c.kutu(renk, r * math.cos(math.radians(g)), r * math.sin(math.radians(g)), 25, 25, 12, 2, g)
    for g in (30, 150, 270): c.kutu('koyu', 566 * math.cos(math.radians(g)), 566 * math.sin(math.radians(g)), 40, 44, 0, 40, g)


def gaia(c):
    """1609.04153 şekil 4: 106 CCD (4500 × 10 µm = 45 mm, 1966 × 30 µm = 59 mm) 17 sütun, 7 satır; sütun yerleri şekilden (0,97 m = 855 piksel). Renk CCD türü."""
    s = 970 / 855; X = lambda px: (px - 1460) * s; Z = lambda py: (335 - py) * 420 / 382
    satir = [168 + 55.6 * i for i in range(7)]                               # 7. satır üstte
    ccd = lambda renk, px, py: c.kutu(renk, X(px), Z(py), 45, 59)
    for px in (1112, 1158, 1209, 1251, 1294, 1336, 1379, 1422, 1465, 1507): [ccd('silikon', px, y) for y in satir]
    for i, y in enumerate(satir): ccd('silikon', 1565 if i == 3 else 1550, y)
    ccd('silikon', 1055, satir[2]); ccd('kizil', 1061, satir[5]); ccd('kizil', 1061, satir[6])
    for y in satir: ccd('mavi', 1615, y); ccd('kizil', 1707, y)
    for px in (1775, 1818, 1861): [ccd('kizil', px, y + 17) for y in satir[:4]]
    c.kutu('plaka', X(1460), 0, 1000, 545, 3, 28)
    for sx in (-1, 1):
        for z in (-235, 0, 235): c.kutu('plaka', sx * 520, z, 60, 70 if z else 50, 3, 28)


def vis(c):
    """2405.13492 çizelge 2, şekil 2, 3, 10: 6 × 6 CCD (49,2 × 49,6 mm ışığa duyarlı alan; dizi 304,3 × 343,3 mm), arkada iki ısı perdesi, 12 okuma elektroniği, yanlarda 12 güç kaynağı; bütünü 600 × 500 × 400 mm."""
    en, boy = 304.3 / 6, 343.3 / 6
    for x in izgara(6, en):
        for z in izgara(6, boy): c.kutu('silikon', x, z, 49.2, 49.6); c.kutu('metal', x, z, en - 0.5, boy - 0.5, 1, 6)
    c.levha('plaka', dikdortgen(430, 460), -4, 26, dikdortgen(312, 351))
    for y in (52, 74): c.kutu('metal', 0, 0, 400, 430, y, 3)
    for sx in (-1, 1):
        for sz in (-1, 1): c.kutu('koyu', sx * 185, sz * 205, 14, 14, 20, 90)
        for z in izgara(6, 62):
            c.kutu('koyu', sx * 100, z, 190, 40, 100, 240); c.kutu('bej', sx * 240, z, 80, 44, 150, 210)
    c.levha('metal', dikdortgen(400, 440), 96, 250, dikdortgen(392, 400))
    c.kutu('metal', 0, 0, 500, 440, 362, 12)


def nisp(c):
    """2405.13493 §3.5, şekil 11 ve 2405.13492 çizelge 1: 4 × 4 algılayıcı (2040 × 2040 piksel, 18 µm); aralıklar 0,763 × 0,722° görüş alanı ve 0,3″/piksel ölçeğinden. Çerçeve yuvarlak siyah perde."""
    a = 2040 * 0.018; adim = lambda derece: a + (derece * 3600 / 0.3 * 0.018 - 4 * a) / 3
    dx, dz = adim(0.763), adim(0.722)
    for x in izgara(4, dx):
        for z in izgara(4, dz): c.kutu('mor', x, z, a, a); c.kutu('koyu', x, z, a + 1.4, a + 1.4, 1, 14); c.kutu('altin', x, z, 30, 26, 18, 40)
    kare = lambda n: [(x * 86 / max(abs(x), abs(z)), z * 82 / max(abs(x), abs(z))) for x, z in cember(1, n)]
    c.levha('koyu', cember(135, 96), -8, 10, kare(96)); c.halka('metal', 135, 142, -12, 30)


def nirspec(c):
    """2202.03305 §2.2, şekil 4: dört bölümde 365 × 171'er mikro kapak (105 × 204 µm adım), bölümler arası 23″ ve 37″; arada beş sabit yarık ve 3,1 × 3,2″ açıklık (yerleri STScI SIAF tablosundan)."""
    en, boy = 365 * 0.105, 171 * 0.204; o = en / 98.2; ax, az = (en + 23 * o) / 2, (boy + 37 * o) / 2       # o: mm/yay saniyesi
    acik = 14                                                                # kapak tek tek çizilse 250 bin parça olur: her göz 14 × 7 kapaklık öbek
    for sx in (-1, 1):
        for sz in (-1, 1):
            c.levha('altin', [(x + sx * ax, z + sz * az) for x, z in dikdortgen(en + 5, boy + 5)], -1.2, 1.2, [(x + sx * ax, z + sz * az) for x, z in dikdortgen(en, boy)])
            c.kutu('silikon', sx * ax, sz * az, en, boy, 0.4, 0.6)
            for i in range(1, 365 // acik + 1): c.kutu('metal', sx * ax - en / 2 + i * acik * 0.105, sz * az, 0.16, boy, 0.1, 0.5)
            for i in range(1, 171 // 7 + 1): c.kutu('metal', sx * ax, sz * az - boy / 2 + i * 7 * 0.204, en, 0.16, 0.1, 0.5)
    c.kutu('metal', 0, 0, 2 * ax + en + 26, 2 * az + boy + 20, 1.2, 9)
    c.kutu('plaka', 0, 0, 2 * ax + en, 37 * o - 6, 0, 1.4)
    yer = {'S200A1': (331.87, -479.42, 0.2, 3.27), 'S200A2': (314.70, -489.61, 0.2, 3.3), 'S400A1': (321.59, -478.11, 0.4, 3.76), 'S1600A1': (321.26, -473.85, 1.6, 1.6), 'S200B1': (440.41, -364.88, 0.2, 3.3), 'IFU': (300.01, -498.08, 3.1, 3.2)}
    q1, q2, q3, m = Vector((466.32, -436.58)), Vector((381.81, -341.13)), Vector((375.51, -516.63)), Vector((378.80, -428.77))
    ex, ez = (q1 - q3).normalized(), (q1 - q2).normalized()
    for v2, v3, w, h in yer.values():
        d = Vector((v2, v3)) - m; c.kutu('koyu', d.dot(ex) * o, d.dot(ez) * o, w * o, h * o, -0.15, 1)


def wfi(c):
    """STScI Roman SIAF tablosu (pysiaf): 18 algılayıcının merkezleri; H4RG-10: 4096 × 10 µm = 41 mm. Taşıyıcı plaka temsilidir."""
    v = [(1454.084, -1163.304), (1910.388, -1425.174), (2318.378, -1659.325), (1127.659, -1538.267), (1584.537, -1800.936), (1991.214, -2034.215), (680.963, -1842.718), (1138.801, -2107.095), (1540.746, -2342.362),
         (1698.086, -739.871), (2153.43, -1001.268), (2561.322, -1235.917), (1856.646, -267.636), (2312.553, -530.054), (2719.63, -764.072), (1893.678, 271.807), (2353.077, 9.573), (2758.354, -219.637)]
    mm = 0.01 / 0.10932; a = math.radians(-60); d = [(x * math.cos(a) - z * math.sin(a), x * math.sin(a) + z * math.cos(a)) for x, z in v]
    ox, oz = (sum(k) / 18 for k in zip(*d)); d = [((x - ox) * mm, (z - oz) * mm) for x, z in d]
    for x, z in d: c.kutu('mor', x, z, 40.9, 40.9); c.kutu('koyu', x, z, 45, 45, 1.2, 10)
    c.levha('plaka', dis_kenar((x + sx * 34, z + sz * 34) for x, z in d for sx in (-1, 1) for sz in (-1, 1)), 11, 22)


def dis_kenar(n):
    """dışbükey zarf (Andrew)"""
    n = sorted(n)
    def yari(k):
        h = []
        for q in k:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (q[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (q[0] - h[-2][0]) <= 0: h.pop()
            h.append(q)
        return h[:-1]
    return yari(n) + yari(n[::-1])


def lat(c):
    """0902.1089 §2.2, şekil 1, 6, 9: 1,8 × 1,8 × 0,72 m; 4 × 4 kule (19 tepsili izleyici, altında 8 kat 12'şer 27 × 20 × 326 mm CsI çubuk), dışta 5 × 5 + 4 × 16 karo. Ön köşe içi görünsün diye açık."""
    K, alt = 374.5, -360                                                     # kule adımı, taban
    kul = izgara(4, K)
    for i, x in enumerate(kul):
        for j, y in enumerate(kul):
            onde = i < 2 and j < 2
            yatik(c, 'metal', x, y, alt + 20, 366, 366, 40)
            if onde and (i, j) == (0, 0):                                    # en öndeki kule kabuksuz: çubuklar ve tepsiler
                for k in range(8):
                    for m in izgara(12, 27.8): yatik(c, 'bej', x + (0 if k % 2 else m), y + (m if k % 2 else 0), alt + 55 + 21.5 * k, *((326, 27) if k % 2 else (27, 326)), 20)
                for k in range(19): yatik(c, 'altin' if k % 2 else 'metal', x, y, alt + 245 + 22 * k, 358, 358, 10)
            else:
                yatik(c, 'metal', x, y, alt + 135, 364, 364, 180); yatik(c, 'koyu', x, y, alt + 445, 364, 364, 420)
    for x in izgara(5, 357):
        for y in izgara(5, 357):
            if not (x < 100 and y < 100): yatik(c, 'beyaz', x, y, 354, 353, 353, 12)
    for z, h, n in ((258, 160, 5), (100, 144, 5), (-46, 140, 5), (-170, 100, 1)):
        for u in izgara(n, 1784 / n):
            e = 1784 / n - 4
            yatik(c, 'beyaz', u, 894, z, e, 12, h); yatik(c, 'beyaz', 894, u, z, 12, e, h)
            if n > 1 and u > 100: yatik(c, 'beyaz', u, -894, z, e, 12, h)
            if n > 1 and u > 100: yatik(c, 'beyaz', -894, u, z, 12, e, h)


def yatik(c, renk, x, y, z, en, derin, boy):
    """merkeziyle verilen kutu (kutu() yüzüyle verilir)"""
    c.kutu(renk, x, z, en, boy, y - derin / 2, derin)


def uret(cizimler, yumusak=None):
    """komut satırı: <çıktı> [ad …]"""
    cikti, yalniz = sys.argv[1], set(sys.argv[2:]); os.makedirs(cikti, exist_ok=True)
    for f in cizimler:
        if not yalniz or f.__name__ in yalniz: c = Cizim(f.__name__); f(c); c.yaz(cikti, yumusak)


if __name__ == '__main__': uret((acis, hrc, hetg, gaia, vis, nisp, nirspec, wfi, lat))
