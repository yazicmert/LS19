# Büyük uyduların dokuları: NASA Eyes on the Solar System küp haritaları (eyes.nasa.gov/assets/static/maps/<ad>/color_<boyut>_<0..5>)
# → eşdikdörtgen WebP (web/gok/tex/<ad>.webp; lookstar19 uydu sayfalarındaki küre). Yüz çerçeveleri Eyes'ın (Pioneer motoru)
# defaultCubeMapFaceFrames tanımından: her yüz [u, v, normal]; cisim çerçevesinde +Z kuzey kutbu, +X 0° boylamı, +Y 90° doğu.
# Yön, Ay'ın aynı kaynaktaki haritası LS19'un bilinen Ay dokusuyla karşılaştırılarak doğrulandı (Crisium doğuda, Orientale batıda).
# Titan: pusun altındaki yüzey (Cassini yakın kızılötesi; "surface" katmanı). Çıktı belirlenimci: aynı numpy/Pillow sürümleri aynı baytları verir.
# Plüton (cüce gezegen; lookstar19 gezegen sayfası, web/gok/gezegen/): New Horizons 2015 geçişinin yakın yarıküresi ve yaklaşmada düşük
# çözünürlükle görülen uzak yüzü. Güney ~-38°'nin altı geçişte kutup gecesindeydi, hiç görüntülenmedi; Eyes orayı uydurma, yumuşak bir dolguyla
# kapatır. Bu betik o dolguyu bulup Charon'daki gibi düz griye çevirir (gri_dolgu): bilinmeyen yer, arazi gibi gösterilmez.
#   python3 tools/model/kup_esdik.py [ad …]        (gereken: numpy, Pillow; .github/workflows/gezegen-varliklari.yml sürümleri sabitler)
import os, sys, urllib.request
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT, OUT_G, HAM = os.path.join(ROOT, 'web/gok/tex'), os.path.join(ROOT, 'web/gok/gezegen'), os.path.join(ROOT, '.model-ara/kup')
BASE = 'https://eyes.nasa.gov/assets/static/maps/'
# ad, katman, uzantı, yüz boyutu (Eyes'ın sunduğu en büyük ≤ 2048; Triton yalnız 4096 JPG ile gelir)
LISTE = [('io', 'color', 'png', 1024), ('europa', 'color', 'png', 1024), ('ganymede', 'color', 'png', 512), ('callisto', 'color', 'png', 512),
         ('titan', 'surface', 'png', 2048), ('enceladus', 'color', 'png', 2048), ('rhea', 'color', 'png', 2048), ('dione', 'color', 'png', 2048),
         ('tethys', 'color', 'png', 2048), ('iapetus', 'color', 'png', 2048), ('miranda', 'color', 'png', 256), ('ariel', 'color', 'png', 512),
         ('umbriel', 'color', 'png', 256), ('titania', 'color', 'png', 512), ('oberon', 'color', 'png', 512), ('triton', 'color', 'jpg', 4096),
         ('charon', 'color', 'png', 2048), ('pluto', 'color', 'png', 2048)]
# Eyes'ta adı farklı olanlar, gezegen dokuları (çıktı klasörü, genişlik: 2048'lik yüzler 4096 genişliği taşır) ve dolgusu griye dönecekler
EYES_AD = {'pluto': '134340_pluto'}
GEZEGEN = {'pluto': 4096}
GRI_DOLGU = {'pluto'}
GRI = 104                                                            # Eyes'ın görüntülenmemiş yerler için kullandığı gri (Charon, Miranda)
X, Y, Z = np.eye(3)
FACES = [(Y, Z, X), (-X, Z, Y), (-Y, Z, -X), (X, Z, -Y), (Y, -X, Z), (Y, X, -Z)]

def yuz(ad, kat, ext, s, k):
    p = os.path.join(HAM, f'{ad}_{kat}_{s}_{k}.{ext}')
    if not os.path.exists(p):
        os.makedirs(HAM, exist_ok=True)
        req = urllib.request.Request(f'{BASE}{EYES_AD.get(ad, ad)}/{kat}_{s}_{k}.{ext}', headers={'User-Agent': 'ls19-model'})
        with urllib.request.urlopen(req, timeout=180) as r, open(p + '.tmp', 'wb') as f: f.write(r.read())
        os.replace(p + '.tmp', p)
    return np.asarray(Image.open(p).convert('RGB'), dtype=np.float32)

def cevir(faces, W):
    S, H = faces[0].shape[0], W // 2
    lon = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi
    lat = np.pi / 2 - (np.arange(H) + 0.5) / H * np.pi
    LO, LA = np.meshgrid(lon, lat)
    d = np.stack([np.cos(LA) * np.cos(LO), np.cos(LA) * np.sin(LO), np.sin(LA)], -1)
    img, best = np.zeros((H, W, 3), np.float32), np.full((H, W), -1.0)
    for k, (u, v, n) in enumerate(FACES):
        dn = d @ n
        m = (dn > 0) & (dn >= best)
        q = np.where(dn > 0, dn, 1)
        x = (((d @ u) / q + 1) / 2 * (S - 1)).clip(0, S - 1)
        y = ((1 - (d @ v) / q) / 2 * (S - 1)).clip(0, S - 1)
        px = faces[k][y.round().astype(int), x.round().astype(int)]
        img[m] = px[m]; best[m] = dn[m]
    return Image.fromarray(img.clip(0, 255).astype(np.uint8))

# Eyes'ın görüntülenmemiş güneyi kapatan dolgusu: ayrıntısız (8×8 bloklarda parlaklık sapması ~0), veri ise dokulu. Her boylamda dolgunun
# başladığı enlem -5° ile -50° arasında aranır: blok sınırının üstündeki ve altındaki 6 bloğun doku farkı en büyük, komşu boylamlarda en
# çok bir blok sıçrayan yol (dinamik programlama; boylamda sarar). Sınırın altı düz gri. Hep tam sayı ve tam yuvarlanan işlemler
# (toplam, frexp) kullanılır: işlemciye göre değişmez.
def gri_dolgu(img):
    a = np.asarray(img).copy(); H, W = a.shape[:2]; b, k = H // 256, 6
    L = a.astype(np.int64).sum(-1).reshape(H // b, b, W // b, b)
    n = b * b; v = n * (L * L).sum(axis=(1, 3)) - L.sum(axis=(1, 3)) ** 2          # blok varyansı × n² (tam)
    def log2(x): f, e = np.frexp(x.astype(np.float64)); return e + 2 * (f - 0.5)  # parçalı doğrusal log2: frexp tam, işlemciye göre değişmez
    g = (log2(v + 9 * n * n) - log2(np.array(9 * n * n))) / 2                   # ~ log(1 + sapma), sapma: blok ortalama parlaklığının
    h, w = g.shape; lat = 90 - (np.arange(h) + 0.5) / h * 180
    rows = np.arange(np.searchsorted(-lat, 5), np.searchsorted(-lat, 50))
    cs = np.vstack([np.zeros((1, w)), np.cumsum(g, 0)])
    e = (cs[rows] - cs[rows - k]) - (cs[rows + k] - cs[rows])                     # üstteki doku − alttaki doku
    m = len(rows); acc, back = e[:, 0].copy(), np.zeros((m, w), np.int64)
    for x in range(1, w):
        c = np.stack([np.r_[-np.inf, acc[:-1]], acc, np.r_[acc[1:], -np.inf]])
        j = c.argmax(0); back[:, x] = np.arange(m) + j - 1; acc = c.max(0) + e[:, x]
    p = np.zeros(w, np.int64); p[-1] = acc.argmax()
    for x in range(w - 1, 0, -1): p[x - 1] = back[p[x], x]
    r = 6; sb = np.convolve(np.r_[p[-r:], p, p[:r]], np.ones(2 * r + 1, np.int64), 'valid') / (2 * r + 1)   # yolu yumuşat (±6 blok, ~±4°)
    sb = (rows[0] + sb) * b                                                      # dolgunun başladığı piksel satırı (blok sütunu başına)
    xc = (np.arange(w) + 0.5) * b                                                # blok ortaları arasında doğrusal (boylamda sararak)
    sp = np.interp(np.arange(W) + 0.5, np.r_[xc[-1] - W, xc, xc[0] + W], np.r_[sb[-1], sb, sb[0]])
    t = np.clip((np.arange(H)[:, None] + 0.5 - sp[None, :]) / 16 + 0.5, 0, 1)[..., None]   # 16 piksellik geçiş
    a = np.round(a * (1 - t) + GRI * t).astype(np.uint8)
    return Image.fromarray(a), sb

if __name__ == '__main__':
    only = set(sys.argv[1:])
    for ad, kat, ext, s in LISTE:
        if only and ad not in only: continue
        faces = [yuz(ad, kat, ext, s, k) for k in range(6)]
        W, out = (GEZEGEN[ad], OUT_G) if ad in GEZEGEN else (min(2048, 4 * min(s, 2048)), OUT)
        img, ek = cevir(faces, W), ''
        if ad in GRI_DOLGU:
            img, sb = gri_dolgu(img); ek = f'  gri: {90 - sb.min() / (W // 2) * 180:.0f}° … {90 - sb.max() / (W // 2) * 180:.0f}° altı'
        os.makedirs(out, exist_ok=True); f = os.path.join(out, f'{ad}.webp')
        img.save(f, quality=82, method=6)
        print(f'{ad:10s} {kat} {s}px → {W}×{W // 2}  {os.path.getsize(f) // 1024} kB{ek}')
