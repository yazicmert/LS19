# lookstar19 gezegen kürelerinin dokuları (web/gok/gezegen/*.webp), yalnız belgeli ölçümlerden. Kaynaklar NASA ve USGS (halka geçirgenliği:
# Solar System Scope, CC BY 4.0):
#   Merkür  MESSENGER MDIS LOI mozaiği (trek.nasa.gov) + USGS stereo yükseklik modeli (665 m) → normal haritası
#   Venüs   Magellan C3-MDIR radar mozaiği (trek.nasa.gov); bulut tepesinin doğrulanabilir bütün küre haritası bulunamadı
#   Dünya   Suomi/NOAA-20 VIIRS gerçek renk, tek gün (gibs.earthdata.nasa.gov) ve Blue Marble Next Generation (bulutsuz)
#   Ay      LOLA yüksekliği (NASA SVS CGI Moon Kit) → normal haritası; rengi doku paketinde (moon_color_lo.webp)
#   Mars    USGS Viking renkli mozaiği (925 m; renk dengesi PIA00407) + MGS MOLA yükseklik modeli (463 m) → normal haritası
#   Jüpiter PIA07782 (Cassini, Aralık 2000; eşit aralıklı planetosentrik enlem)
#   Satürn  PIA11141 (Cassini, 23 Temmuz 2008, doğal renk) → harita; halkalar PIA11142 (Cassini, 26 Kasım 2008, doğal renk)
#   Uranüs  PIA00032 (Voyager 2, 17 Ocak 1986, gerçek renk): ayrıntı görülmediği için düz renk
#   Neptün  PIA00046 (Voyager 2, 16-17 Ağustos 1989) → harita
# Satürn ve Neptün'ün kamu malı bütün küre haritası yok: tek görüntü elipsoide geri izdüşürülür (geometri: disk kenarı ve bantlar; ışık:
# Minnaert), görüntülenmeyen boylamlar aynı enlemin ortalamasını alır. Uydurma ayrıntı eklenmez. Normal haritaları gerçek oranda (abartısız).
# Bütün haritalar: solda 180° batı, planetosentrik enlem. Çıktı belirlenimci (kup_esdik.py ile aynı numpy/Pillow sürümleri).
#   python3 tools/model/gezegen_doku.py [ad …]     (iner: ~3,3 GB, .model-ara/gezegen; gereken: numpy, Pillow)
import io, json, os, sys, tarfile, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT, HAM = os.path.join(ROOT, 'web/gok/gezegen'), os.path.join(ROOT, '.model-ara/gezegen')
USGS = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/'
TREK = 'https://trek.nasa.gov/tiles/{}/EQ/{}/1.0.0/default/default028mm/{}/{}/{}.{}'
GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&FORMAT=image/png&STYLES='
D = np.pi / 180

def indir(url, ad):
    p = os.path.join(HAM, ad)
    if not os.path.exists(p):
        os.makedirs(HAM, exist_ok=True)
        for k in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'texture-fetch'}), timeout=300) as r, open(p + '.tmp', 'wb') as f:
                    while b := r.read(1 << 22): f.write(b)
                break
            except OSError:
                if k == 2: raise
                time.sleep(3 * (k + 1))
        os.replace(p + '.tmp', p)
    return p
resim = lambda p: Image.open(p).convert('RGB')
pia = lambda ad: np.asarray(resim(indir(f'https://images-assets.nasa.gov/image/{ad}/{ad}~orig.jpg', f'{ad}.jpg'))).astype(np.float64)
def trek(cisim, katman, z, ext):
    W = Image.new('RGB', (512 << z, 256 << z))
    def al(rc): return rc, resim(indir(TREK.format(cisim, katman, z, *rc, ext), f'{katman}_{z}_{rc[0]}_{rc[1]}.{ext}'))
    with ThreadPoolExecutor(6) as p:
        for (r, c), im in p.map(al, [(r, c) for r in range(1 << z) for c in range(2 << z)]): W.paste(im, (c * 256, r * 256))
    return W
def gibs(katman, gun, W):                                               # WMS en çok 2048 piksel: dört parça
    out = Image.new('RGBA', (W, W // 2)); h = W // 2
    for i in range(2):
        for j in range(2):
            bb = f'{-180 + 180 * i},{-90 * j},{180 * i},{90 - 90 * j}'
            u = f'{GIBS}&BBOX={bb}&WIDTH={h}&HEIGHT={h // 2}&LAYERS={katman}&TIME={gun}'
            out.paste(Image.open(indir(u, f'{katman}_{gun}_{W}_{i}{j}.png')).convert('RGBA'), (h * i, h // 2 * j))
    return out
def yaz(ad, img, q=84, **k):
    os.makedirs(OUT, exist_ok=True); f = os.path.join(OUT, f'{ad}.webp'); img.save(f, quality=q, method=6, **k)
    print(f'{ad:16s} {img.size[0]}×{img.size[1]}  {os.path.getsize(f) // 1024} kB', flush=True)
def ikili(ad, img, q):                                                   # tam boy ve küçük ekranlar için 2048'lik kopya (lib/gezegen3b/hesap.js texFor)
    yaz(ad, img, q); yaz(ad + '_2k', img.resize((2048, 1024), Image.LANCZOS), q)
# depodaki dokulardan biri (git dışı, "doku" paketi): yerelde yoksa Release'teki paketten yalnız o dosya
def doku(f):
    p = os.path.join(ROOT, f)
    if os.path.exists(p): return p
    b = json.load(open(os.path.join(ROOT, 'varliklar.json'))); ad = b['paketler']['doku']['ad']
    with tarfile.open(indir(f"https://github.com/{b['depo']}/releases/download/{b['etiket']}/{ad}", ad)) as t: return io.BytesIO(t.extractfile(f).read())
rgb = lambda a: Image.fromarray(np.round(a).clip(0, 255).astype(np.uint8))

# sıkıştırılmamış TIFF (USGS: satır satır, bant sıralı) → W×W/2 alan ortalaması; ilk bant sayısı kadar
def tif(p, w, h, ofs, tip, bant, W):
    a = np.memmap(p, tip, 'r', ofs, (bant, h, w)); H = W // 2; out = np.zeros((H, W, bant))
    ye, xe = np.round(np.arange(H + 1) * h / H).astype(int), np.round(np.arange(W + 1) * w / W).astype(int)
    for b in range(bant):
        for y in range(H):
            s = np.asarray(a[b, ye[y]:ye[y + 1]], np.float64); g = np.isfinite(s) if s.dtype.kind == 'f' else None
            out[y, :, b] = np.add.reduceat(s.sum(0), xe[:-1]) / np.diff(xe) / s.shape[0]
    return out

# yükseklik (m) → teğet uzayında normal haritası, gerçek oranda: x doğu, y kuzey
def normal(h, R):
    H, W = h.shape; la = (90 - (np.arange(H) + 0.5) / H * 180) * D; dy = np.pi * R / H
    dx = 2 * np.pi * R / W * np.maximum(np.cos(la), 0.05)[:, None]
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * dx); g = np.vstack([h[:1], h, h[-1:]]); gy = (g[:-2] - g[2:]) / (2 * dy)
    n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.sqrt((n * n).sum(-1, keepdims=True))
    return rgb(n * 127.5 + 127.5)

# ---- tek görüntüden harita: elipsoid (ekvator yarıçapı 1, kutup c), izdüşüm geometrisi g: disk ortası, yarıçap (piksel), eğim, aracın enlemi, uzaklığı
def yuzey(la, lo, c):
    r = 1 / np.sqrt(np.cos(la) ** 2 + (np.sin(la) / c) ** 2)
    return np.stack([r * np.cos(la) * np.cos(lo), r * np.cos(la) * np.sin(lo), r * np.sin(la)], -1)
yon = lambda la, lo: np.array([np.cos(la * D) * np.cos(lo * D), np.cos(la * D) * np.sin(lo * D), np.sin(la * D)])
def ornek(a, x, y):
    x, y = x.clip(0, a.shape[1] - 1.001), y.clip(0, a.shape[0] - 1.001); i, j = x.astype(int), y.astype(int); u, v = (x - i)[..., None], (y - j)[..., None]
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v
def bulanik(a, n):                                                      # kutu bulanıklığı iki kez, iki yönde (kenarda sıfır)
    for ek in (0, 1, 0, 1):
        c = np.cumsum(np.concatenate([np.zeros_like(np.take(a, [0], ek)), a], ek), ek); m = a.shape[ek]; i = np.arange(m)
        a = (np.take(c, np.minimum(i + n, m), ek) - np.take(c, np.maximum(i - n, 0), ek)) / (2 * n)
    return a
def diskten(a, W, c, g, gunes, k, ortu=None, esik=0.32):
    H = W // 2; la, lo = np.meshgrid(90 - (np.arange(H) + 0.5) / H * 180, (np.arange(W) + 0.5) / W * 360 - 180, indexing='ij')
    p = yuzey(la * D, lo * D, c); d = yon(g['B'], 0); s = yon(*gunes); B, t = g['B'] * D, g['egim'] * D
    e = d * g['R'] - p; e /= np.sqrt((e * e).sum(-1, keepdims=True)); n = p / np.array([1, 1, c * c]); n /= np.sqrt((n * n).sum(-1, keepdims=True))
    mu, m0 = (n * e).sum(-1), n @ s; f = 1 / (1 - (p @ d) / g['R'])
    X, Y = p[..., 1] * f * g['s'], -(p @ np.array([-np.sin(B), 0, np.cos(B)])) * f * g['s']
    v = ornek(a, g['cx'] + X * np.cos(t) - Y * np.sin(t), g['cy'] + X * np.sin(t) + Y * np.cos(t))
    v = v / (m0.clip(0.05, 1)[..., None] ** np.array(k) * mu.clip(0.05, 1)[..., None] ** (np.array(k) - 1))      # Minnaert: ışık ve bakış açısı çıkar
    w = ((np.minimum(mu, m0) - esik) / 0.18).clip(0, 1); w = w * w * (3 - 2 * w)
    if ortu is not None: w = w * ~ortu(p, e, s)
    def ortala(v):                                                       # enlem ortalaması; görülmeyen enlem: komşu iki enlem arası doğrusal, kutupta son görülen
        top = w.sum(1); var = top > W * 0.03; return var, np.stack([np.interp(np.arange(H), np.nonzero(var)[0], (v[..., i] * w).sum(1)[var] / top[var]) for i in range(3)], -1)
    var, ort = ortala(v); pay = np.log(v.clip(1) / ort[:, None].clip(1))        # kalan geniş ölçekli ışık farkı (> ~30°) görüntüden çıkar; bulut ve leke kalır
    n = W // 24; ww = bulanik(w[..., None], n); v = v / np.exp(bulanik(pay * w[..., None], n) / ww.clip(1e-6)); var, ort = ortala(v)
    ic = (np.abs(la[:, 0]) < 40) & ~var; print(f'  görülen enlem {la[var][0, 0]:.0f}° … {la[var][-1, 0]:.0f}°' + (f', arada örtülü {la[ic][0, 0]:.0f}° … {la[ic][-1, 0]:.0f}°' if ic.any() else ''))
    return v * w[..., None] + ort[:, None] * (1 - w[..., None])

SAT_A = 60268.0
HALKA = (74000.0, 141000.0)                                             # halka şeridinin iç ve dış kenarı (km); site/lib/gezegen3b/hesap.js ile aynı
def halka_ortu(p, e, s):                                                  # görüntüde halkanın önünde ya da gölgesinde kalan yüzey
    o = np.zeros(p.shape[:2], bool)
    for y in (e, np.broadcast_to(s, e.shape)):
        t = -p[..., 2] / np.where(np.abs(y[..., 2]) < 1e-6, 1e-6, y[..., 2]); q = p + y * t[..., None]; r = np.hypot(q[..., 0], q[..., 1]) * SAT_A
        o |= (t > 0) & (r > 73500) & (r < 141500)
    n = o.shape[0] // 120; return bulanik(o[..., None] * 1.0, n)[..., 0] > 1e-9    # 1,5° pay
# halkalar: PIA11142'nin orta satırları (Satürn'den dışa) bilinen sınırlara (km) oturtulur, arası doğrusal. Geçirgenlik: Solar System Scope
# halka şeridi (CC BY 4.0), o da aynı sınırlarla. Renk ışık alan yüzün doğal rengi: geçirgenliğe bölünür ki siyah üstünde görüntüdeki parlaklık çıksın
KM = [74490, 77870, 87500, 117570, 133589, 136770, 140180]              # C içi, Colombo, Maxwell, B dışı, Encke, A dışı, F
PIA_X, SSS_X = [1109, 1674, 3302, 8100, 10582, 11064, 11634], [240, 515.5, 1375, 1834, 1925, 2029]   # sınırların sütunları (SSS'de Colombo'dan başlayarak)
def halka(W=4096):
    a = pia('PIA11142'); h = a.shape[0] // 2; r = a[h - 12:h + 12].mean(0)
    q = np.asarray(Image.open(doku('web/textures/planets/saturn_ring.png')).convert('RGBA')).astype(np.float64)[60, :, 3] / 255
    km = HALKA[0] + (np.arange(W) + 0.5) / W * (HALKA[1] - HALKA[0])
    c = np.stack([np.interp(np.interp(km, KM, PIA_X, 0, 0), np.arange(len(r)), r[:, i]) for i in range(3)], -1); c[(km < KM[0] - 150) | (km > KM[-1] + 250)] = 0
    o = np.interp(np.polyval(np.polyfit(KM[1:], SSS_X, 1), km), np.arange(len(q)), q); o = np.maximum(o, c.max(-1) / 255); o[c.max(-1) < 4] = 0
    s = np.concatenate([(c / o.clip(1e-3)[:, None]).clip(0, 255), o[:, None] * 255], -1).round().astype(np.uint8)
    yaz('saturn_ring', Image.fromarray(np.broadcast_to(s, (4, W, 4)).copy(), 'RGBA'), lossless=True, exact=True)

def merkur():
    ikili('mercury', trek('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_LOI_Mosaic_Global_166m', 3, 'jpg'), 80)
    f = 'Mercury_Messenger_USGS_DEM_Global_665m_v2.tif'; h = tif(indir(USGS + f, f), 23040, 11520, 92981, '<i2', 1, 4096)[..., 0] * 0.5
    ikili('mercury_normal', normal(np.roll(h, 2048, 1), 2439400), 88)
# Mozaiğin karşıtlığı koyu bölgeleri maviye kaydırıyor. Renk dengesi, NASA/USGS'nin aynı Viking verisinden yayımladığı PIA00407'den: 20° K 60° B
# merkezli yarıkürede piksel piksel en küçük kareler (parlaklık ilişkisi 0,97; artık 2–5 / 255)
MARS_RENK = [[0.725, 0.623, -0.028, 6.329], [0.291, 0.467, 0.110, 12.519], [-0.153, 0.420, 0.392, 11.671]]
def mars():
    f = 'Mars_Viking_ClrMosaic_global_925m.tif'; a = tif(indir(USGS + f, f), 23059, 11530, 277367, 'u1', 3, 4096)
    b = a @ np.array(MARS_RENK)[:, :3].T + np.array(MARS_RENK)[:, 3]; w = ((a.min(-1, keepdims=True) - 150) / 50).clip(0, 1)     # buz örtüsü (beyaz) olduğu gibi
    ikili('mars', rgb(b * (1 - w) + a * w), 84)
    f = 'Mars_MGS_MOLA_DEM_mosaic_global_463m.tif'; h = tif(indir(USGS + f, f), 46080, 23040, 184973, '<i2', 1, 4096)[..., 0]
    ikili('mars_normal', normal(h, 3389500), 88)
def ay():                                                               # LOLA yüksekliği: NASA SVS CGI Moon Kit (moon_height.png: 16 bit, −10 … +11 km)
    a = np.asarray(Image.open(doku('web/textures/moon_height.png')).convert('RGB')).astype(np.float64)
    yaz('moon_normal', normal((a[..., 0] * 256 + a[..., 1]) / 65535 * 21000 - 10000, 1737400), 88)
def venus(): ikili('venus_radar', trek('Venus', 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m', 3, 'png'), 80)
def jupiter():
    a = pia('PIA07782'); ikili('jupiter', rgb(a[:1800, :3600]), 88)
def saturn():
    g = dict(cx=2302.0, cy=1133.7, s=859.8, egim=0.52, B=-6, R=18.3)     # kenar: 167 noktada ort. 0,6 piksel; B künyede 6° güney, bantlardan −5,8°
    ikili('saturn', rgb(1.1 * diskten(pia('PIA11141'), 4096, 54364 / SAT_A, g, (-5.9, 19), (0.858, 0.796, 0.692), halka_ortu, 0.18)), 90)
    halka()
def neptun():
    g = dict(cx=483.6, cy=495.0, s=290.0, egim=4.3, B=-28, R=1e6)
    yaz('neptune', rgb(diskten(pia('PIA00046'), 2048, 24341 / 24764, g, (-22.6, -19), (0.844, 0.860, 0.812))), 90)
def uranus():
    a = pia('PIA00032'); y, x = np.mgrid[:a.shape[0], :a.shape[1]]; m = np.hypot(x - 491, y - 505) < 140   # soldaki (gerçek renk) diskin ortası
    r = a[m].mean(0); yaz('uranus', rgb(np.broadcast_to(r * 1.25, (32, 64, 3))), lossless=True)              # 1,25: yalnız parlaklık
# tek günün görüntüsünde kutup çevresi karanlıktaydı: kuzey 73-76° üstü 8 Nisan, güney 68-71° altı 15 Şubat 2026 geçişlerinden (aynı uydu)
def dunya():
    k = 'VIIRS_NOAA20_CorrectedReflectance_TrueColor'; g, n, s = [np.asarray(gibs(k, t, 4096)).astype(np.float64) for t in ('2026-03-21', '2026-04-08', '2026-02-15')]
    la = (90 - (np.arange(2048) + 0.5) / 2048 * 180)[:, None, None]; u, v = ((la - 73) / 3).clip(0, 1), ((-68.5 - la) / 3).clip(0, 1)
    a = g * (1 - u) * (1 - v) + n * u + s * v; a[:8], a[-8:] = np.median(a[8], 0), np.median(a[-9], 0)          # kutbun son 0,7°'si boş piksel içerir
    print(f'  boş piksel %{(a[..., 3] < 128).mean() * 100:.3f}'); ikili('earth_viirs', rgb(a[..., :3]), 80)
    ikili('earth_bluemarble', gibs('BlueMarble_NextGeneration', '2004-07-01', 4096).convert('RGB'), 82)

if __name__ == '__main__':
    HEPSI = dict(mercury=merkur, venus=venus, earth=dunya, moon=ay, mars=mars, jupiter=jupiter, saturn=saturn, uranus=uranus, neptune=neptun)
    for ad in sys.argv[1:] or HEPSI: HEPSI[ad]()
