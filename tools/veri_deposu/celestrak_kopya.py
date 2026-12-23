#!/usr/bin/env python3
"""CelesTrak verisinin kopyası -> ÖZEL deponun "data" dalı (LS19-data; tools/veri_deposu/celestrak-data.yml çalıştırır).

Kurallar:
  - önceki kopya alınamazsa iş durur (dal hiç yoksa ilk kurulumdur); alınamayan bir kopyanın üzerine asla yazılmaz
  - inen dosya en az kayıt sayısını (büyük listelerde önceki kopyanın yarısını da) tutturmazsa kullanılmaz, önceki kopya kalır
  - meta.json: t = gp_active.json'un gerçekten indiği an; indirme = dosya başına son başarılı indirme anı (okuyanlar tazeliği buna göre ölçer)
  - CelesTrak kuralı (aynı dosya en sık 2 saatte bir) burada uygulanır: son indirmesinden bu yana 2 saat geçmemiş dosya sorulmaz. GitHub zamanlanmış işleri
    atladığı ve geciktirdiği için iş saatte bir denenir; kuralı zamanlamanın kendisi tutamaz
  - denenen dosyaların hiçbiri yenilenmediyse dal değişmez ve iş başarısız sayılır; süresi gelen dosya yoksa iş sessizce biter
"""
import argparse
import json
import os
import subprocess
import sys
import time

UA = 'LS19/1.1 (Look Star 19 egitim simulasyonu; +https://github.com/yazicmert/LS19)'
GP = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json'
SUP = 'https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=%s&FORMAT=json'
# dosya -> (adres, en az kayıt). CelesTrak kuralı: her dosya en sık 2 saatte bir (ARALIK_MS), sıkıştırılmış aktarım
KAYNAKLAR = {'gp_active.json': (GP, 5000)}
for _ad, _enaz in (('iss', 1), ('starlink', 1000), ('oneweb', 100), ('planet', 10), ('gps', 20), ('glonass', 10), ('intelsat', 10), ('ses', 10), ('kuiper', 1), ('ast', 1), ('cpf', 1)):
    KAYNAKLAR['sup_%s.json' % _ad] = (SUP % _ad, _enaz)
ORAN, ORAN_ALT = 0.5, 100      # önceki kopyada 100+ kayıt varsa onun en az yarısı (küçük listeler, ör. iss, kendiliğinden yarılanabilir)
ARA_SN = 3
ARALIK_MS = 2 * 3600 * 1000
PAY_MS = 120 * 1000          # süresinin dolmasına en çok 2 dakika kalan dosya için beklenir: iki saat sonraki koşu birkaç saniye erken başlarsa aralık 3 saate çıkmasın


class Hata(Exception):
    pass


def git(*a, cwd=None):
    return subprocess.run(('git',) + a, cwd=cwd, capture_output=True, text=True)


def onceki_kopya(uzak, hedef):
    """data dalını hedef klasöre açar. Dal yoksa boş klasör (ilk kurulum); başka her hatada Hata."""
    r = git('ls-remote', '--heads', uzak, 'refs/heads/data')
    if r.returncode != 0:
        raise Hata('depo okunamadı; önceki kopya bilinmeden yazılmaz')
    if not r.stdout.strip():
        os.makedirs(hedef, exist_ok=True)
        return False
    for k in range(3):
        if git('clone', '-q', '--depth', '1', '--single-branch', '-b', 'data', uzak, hedef).returncode == 0:
            subprocess.run(['rm', '-rf', os.path.join(hedef, '.git')], check=True)
            return True
        subprocess.run(['rm', '-rf', hedef], check=True)
        time.sleep(2 * k)
    raise Hata('data dalı klonlanamadı; önceki kopya korunuyor')


def oku(yol):
    try:
        with open(yol, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def indir(url):
    r = subprocess.run(['curl', '-fsS', '--compressed', '--retry', '2', '--retry-delay', '5', '--max-time', '180', '-A', UA, url], capture_output=True)
    if r.returncode != 0:
        raise Hata('curl %d: %s' % (r.returncode, r.stderr.decode('utf-8', 'replace').strip()[:120]))
    return r.stdout


def denetle(govde, enaz, onceki):
    """Gövde kullanılabilir bir OMM listesi mi? Listeyi döndürür, değilse Hata."""
    try:
        d = json.loads(govde)
    except ValueError:
        raise Hata('JSON değil')
    if not isinstance(d, list) or not all(isinstance(o, dict) and 'MEAN_MOTION' in o and 'EPOCH' in o for o in d):
        raise Hata('GP kaydı listesi değil')
    alt = max(enaz, int(ORAN * len(onceki))) if isinstance(onceki, list) and len(onceki) >= ORAN_ALT else enaz
    if len(d) < alt:
        raise Hata('%d kayıt (en az %d)' % (len(d), alt))
    return d


def yaz(yol, d):
    with open(yol + '.yeni', 'w', encoding='utf-8') as f:
        json.dump(d, f, separators=(',', ':'))
    os.replace(yol + '.yeni', yol)


def yenile(klasor, getir=indir, simdi=lambda: int(time.time() * 1000), bekle=time.sleep):
    """Süresi gelen dosyaları yeniler, meta.json'u yazar; (yenilenen, denenen) dosya adlarını döndürür."""
    meta = oku(os.path.join(klasor, 'meta.json')) or {}
    # eski biçimdeki meta'da dosya başına zaman yoktu: t o turun anıydı, dosyalar en geç o an inmişti
    indirme = {ad: t for ad, t in {**{ad: meta.get('t') for ad in meta.get('dosyalar', {})}, **meta.get('indirme', {})}.items() if t}
    yeni, denenen = [], []
    for ad, (url, enaz) in KAYNAKLAR.items():
        yol = os.path.join(klasor, ad)
        if ad in indirme and 0 <= simdi() - indirme[ad] < ARALIK_MS and os.path.exists(yol):
            kalan = ARALIK_MS - (simdi() - indirme[ad])
            if kalan > PAY_MS:
                print('atlandı %s (son indirme %d dk önce)' % (ad, (simdi() - indirme[ad]) // 60000))
                continue
            bekle(kalan / 1000)
        if denenen:
            bekle(ARA_SN)
        denenen.append(ad)
        try:
            d = denetle(getir(url), enaz, oku(yol))
        except Hata as e:
            print('::warning::%s alınamadı (%s); önceki kopya korunuyor' % (ad, e))
            continue
        yaz(yol, d)
        indirme[ad] = simdi()
        yeni.append(ad)
        print('ok %s (%d kayıt)' % (ad, len(d)))
    dosyalar = {f: os.path.getsize(os.path.join(klasor, f)) for f in sorted(os.listdir(klasor)) if f.endswith('.json') and f not in ('meta.json', 'vercel.json')}
    if yeni:
        yaz(os.path.join(klasor, 'meta.json'), {'t': indirme.get('gp_active.json', 0), 'kaynak': 'CelesTrak', 'dosyalar': dosyalar, 'indirme': {f: indirme[f] for f in dosyalar if f in indirme}})
    return yeni, denenen


def gonder(uzak, klasor):
    """Geçmişsiz data dalı: klasörün tamamı tek işleme olarak yazılır."""
    yaz(os.path.join(klasor, 'vercel.json'), {'git': {'deploymentEnabled': False}})        # veri dalı Vercel'de yayına alınmasın
    zaman = time.strftime('%Y-%m-%dT%H:%MZ', time.gmtime())
    for a in (('init', '-q', '-b', 'data'), ('add', '-A'),
              ('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-q', '-m', 'CelesTrak verisi ' + zaman),
              ('push', '-q', '-f', uzak, 'data')):
        if git(*a, cwd=klasor).returncode != 0:
            raise Hata('git %s başarısız' % a[0])                                           # git'in iletisi yazılmaz: adreste jeton vardır


def ana(argv):
    p = argparse.ArgumentParser()
    p.add_argument('--klasor', default='out')
    a = p.parse_args(argv)
    uzak = os.environ.get('LS19_UZAK') or 'https://x-access-token:%s@github.com/%s.git' % (os.environ['GITHUB_TOKEN'], os.environ['GITHUB_REPOSITORY'])
    if os.path.exists(a.klasor):
        raise Hata('%s zaten var' % a.klasor)
    onceki_kopya(uzak, a.klasor)
    yeni, denenen = yenile(a.klasor)
    if not denenen:
        print('süresi gelen dosya yok')
        return
    if not yeni:
        raise Hata('hiçbir dosya yenilenemedi; data dalı olduğu gibi bırakıldı')
    if not os.path.exists(os.path.join(a.klasor, 'gp_active.json')):
        raise Hata('gp_active.json yok')
    gonder(uzak, a.klasor)
    print('%d/%d dosya yenilendi' % (len(yeni), len(denenen)))


if __name__ == '__main__':
    try:
        ana(sys.argv[1:])
    except Hata as e:
        print('::error::%s' % e)
        sys.exit(1)
