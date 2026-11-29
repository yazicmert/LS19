# Büyük uyduların dokuları: NASA Eyes on the Solar System küp haritaları (eyes.nasa.gov/assets/static/maps/<ad>/color_<boyut>_<0..5>)
# → eşdikdörtgen WebP (web/gok/tex/<ad>.webp; lookstar19 uydu sayfalarındaki küre). Yüz çerçeveleri Eyes'ın (Pioneer motoru)
# defaultCubeMapFaceFrames tanımından: her yüz [u, v, normal]; cisim çerçevesinde +Z kuzey kutbu, +X 0° boylamı, +Y 90° doğu.
# Yön, Ay'ın aynı kaynaktaki haritası LS19'un bilinen Ay dokusuyla karşılaştırılarak doğrulandı (Crisium doğuda, Orientale batıda).
# Titan: pusun altındaki yüzey (Cassini yakın kızılötesi; "surface" katmanı). Çıktı belirlenimci: aynı numpy/Pillow sürümleri aynı baytları verir.
#   python3 tools/model/kup_esdik.py [ad …]        (gereken: numpy, Pillow; .github/workflows/gezegen-varliklari.yml sürümleri sabitler)
import os, sys, urllib.request
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT, HAM = os.path.join(ROOT, 'web/gok/tex'), os.path.join(ROOT, '.model-ara/kup')
BASE = 'https://eyes.nasa.gov/assets/static/maps/'
# ad, katman, uzantı, yüz boyutu (Eyes'ın sunduğu en büyük ≤ 2048; Triton yalnız 4096 JPG ile gelir)
LISTE = [('io', 'color', 'png', 1024), ('europa', 'color', 'png', 1024), ('ganymede', 'color', 'png', 512), ('callisto', 'color', 'png', 512),
         ('titan', 'surface', 'png', 2048), ('enceladus', 'color', 'png', 2048), ('rhea', 'color', 'png', 2048), ('dione', 'color', 'png', 2048),
         ('tethys', 'color', 'png', 2048), ('iapetus', 'color', 'png', 2048), ('miranda', 'color', 'png', 256), ('ariel', 'color', 'png', 512),
         ('umbriel', 'color', 'png', 256), ('titania', 'color', 'png', 512), ('oberon', 'color', 'png', 512), ('triton', 'color', 'jpg', 4096),
         ('charon', 'color', 'png', 2048)]
X, Y, Z = np.eye(3)
FACES = [(Y, Z, X), (-X, Z, Y), (-Y, Z, -X), (X, Z, -Y), (Y, -X, Z), (Y, X, -Z)]

def yuz(ad, kat, ext, s, k):
    p = os.path.join(HAM, f'{ad}_{kat}_{s}_{k}.{ext}')
    if not os.path.exists(p):
        os.makedirs(HAM, exist_ok=True)
        req = urllib.request.Request(f'{BASE}{ad}/{kat}_{s}_{k}.{ext}', headers={'User-Agent': 'ls19-model'})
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

if __name__ == '__main__':
    only = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    for ad, kat, ext, s in LISTE:
        if only and ad not in only: continue
        faces = [yuz(ad, kat, ext, s, k) for k in range(6)]
        W = min(2048, 4 * min(s, 2048))
        cevir(faces, W).save(os.path.join(OUT, f'{ad}.webp'), quality=82, method=6)
        print(f'{ad:10s} {kat} {s}px → {W}×{W // 2}  {os.path.getsize(os.path.join(OUT, ad + ".webp")) // 1024} kB')
