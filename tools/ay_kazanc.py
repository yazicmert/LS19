#!/usr/bin/env python3
"""Ay'ın yakın plan parçaları için düşük frekans düzeltme haritası üretir: web/data/moon_gain.webp (1024×512, eşdikdörtgen, 0. satır kuzey).

Neden: yakın plan mozaiklerin (LRO WAC, Kaguya TC) parlaklığı taban dokununkiyle (textures/moon_color.webp) aynı ölçekte değildir. Aradaki oran
parça parça hesaplanırsa parça kenarlarında basamak olur; bu yüzden bütün Ay için tek ve sürekli bir haritada, bir kez, burada hesaplanır.
Kanallar (0–255 → 0–1):
  R, G = (log2(taban / WAC) + 0,5) / 5 ve (log2(taban / Kaguya) + 0,5) / 5; doğrusal ışıkta 10,7 km'lik hücre ortalamaları
  B    = 2·log2(kırmızı / mavi) + 0,2: taban rengin aynı ortalamadan okunan tonu
Kaguya'nın boşlukları ve kullanılmayan enlemleri komşularından doldurulur. Parçalar güvenilmeyen girdidir: boş bir klasöre iner, yalnız Pillow ile açılır.
Kullanım: python3 -I tools/ay_kazanc.py boş_klasör   (1024 küçük parça, ~53 MB; klasör doluysa yeniden indirilmez)
"""
import concurrent.futures as cf
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
TREK = 'https://trek.nasa.gov/tiles/Moon/EQ/{}/1.0.0/default/default028mm/4/{}/{}.{}'
WAC, KAGUYA = ('LRO_WAC_Mosaic_Global_303ppd_v02', 'jpg'), ('Kaguya_TCortho_Mosaic_Global_4096ppd', 'png')
SATIR, SUTUN, PARCA, HUCRE = 16, 32, 256, 8          # 4. seviye: 8192×4096, taban dokuyla aynı ızgara; HUCRE: ortalama alınan piksel
EN_KOYU = 1e-3                                       # doğrusal; tam karanlık gölgede oran sonsuza gitmesin
WAC_ENLEM, KAGUYA_ENLEM = 72, 60                     # bunun kutup yanında mozaik çoğunlukla gölge: oran en yakın enlemden sürer


def dogrusal(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def ortalama(a):
    h, w = a.shape[:2]
    return a.reshape(h // HUCRE, HUCRE, w // HUCRE, HUCRE, *a.shape[2:]).mean((1, 3))


def indir(katman, klasor, yer):
    ad, tur = katman
    y, x = yer
    yol = os.path.join(klasor, f'{ad}_{y}_{x}.{tur}')
    if not os.path.exists(yol):
        with urllib.request.urlopen(TREK.format(ad, y, x, tur), timeout=60) as r:
            veri = r.read()
        with open(yol, 'wb') as f:
            f.write(veri)
    return yol


def mozaik(katman, klasor):
    """Hücre ortalamaları: (parlaklık, kapsam); parlaklık yalnız kapsanan pikselden."""
    yerler = [(y, x) for y in range(SATIR) for x in range(SUTUN)]
    with cf.ThreadPoolExecutor(8) as havuz:
        yollar = list(havuz.map(lambda yer: indir(katman, klasor, yer), yerler))
    isik, kapsam = np.zeros((2, SATIR * PARCA // HUCRE, SUTUN * PARCA // HUCRE))
    n = PARCA // HUCRE
    for (y, x), yol in zip(yerler, yollar):
        a = np.asarray(Image.open(yol).convert('LA')) / 255.0
        kutu = np.s_[y * n:(y + 1) * n, x * n:(x + 1) * n]
        isik[kutu], kapsam[kutu] = ortalama(dogrusal(a[..., 0]) * a[..., 1]), ortalama(a[..., 1])
    return isik / np.maximum(kapsam, 1e-6), kapsam


def doldur(a, gecerli):
    """Geçersiz hücreler: geçerli komşuların ortalaması, dıştan içe (boylamda sarar)."""
    a, gecerli = np.where(gecerli, a, 0.0), gecerli.astype(float)
    while gecerli.min() < 1:
        toplam, sayi = np.zeros_like(a), np.zeros_like(a)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            g = np.roll(gecerli, (dy, dx), (0, 1))
            if dy:
                g[0 if dy > 0 else -1] = 0
            toplam += np.roll(a * gecerli, (dy, dx), (0, 1)) * g
            sayi += g
        yeni = (gecerli == 0) & (sayi > 0)
        a[yeni], gecerli[yeni] = toplam[yeni] / sayi[yeni], 1
    return a


def kazanc(taban, katman, klasor, enlem_siniri):
    isik, kapsam = mozaik(katman, klasor)
    enlem = 90 - (np.arange(len(isik)) + 0.5) * 180 / len(isik)
    gecerli = (kapsam > 0.5) & (isik > EN_KOYU) & (np.abs(enlem) < enlem_siniri)[:, None]
    oran = np.log2(taban / np.maximum(isik, EN_KOYU))
    print(f'{katman[0]}: taban/mozaik medyan {2 ** np.median(oran[gecerli]):.3f}, log2 std {oran[gecerli].std():.3f}, dolan hücre %{100 * (1 - gecerli.mean()):.1f}')
    return doldur(oran, gecerli)


def main(klasor):
    os.makedirs(klasor, exist_ok=True)
    Image.MAX_IMAGE_PIXELS = None
    renk = ortalama(dogrusal(np.asarray(Image.open(os.path.join(WEB, 'textures', 'moon_color.webp')).convert('RGB')) / 255.0))
    taban = renk.mean(2)
    kanallar = [(kazanc(taban, WAC, klasor, WAC_ENLEM) + 0.5) / 5, (kazanc(taban, KAGUYA, klasor, KAGUYA_ENLEM) + 0.5) / 5,
                2 * np.log2(renk[..., 0] / renk[..., 2]) + 0.2]
    cikti = os.path.join(WEB, 'data', 'moon_gain.webp')
    Image.fromarray((np.clip(np.stack(kanallar, 2), 0, 1) * 255 + 0.5).astype(np.uint8)).save(cikti, lossless=True, method=6)
    print(f'{os.path.normpath(cikti)}: {os.path.getsize(cikti) // 1024} KB; medyan', [int(np.median(k) * 255 + 0.5) for k in kanallar])


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
