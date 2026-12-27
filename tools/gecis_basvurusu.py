# Uydu geçişi testinin bağımsız başvurusu: web/test/fixtures/iss_gecis.json (test_passes.js okur). Skyfield (bağımsız SGP4, WGS-84, DE440) ile
# her geçişin doğuş/tepe/batış anını, türünü ve görünür aralığını üretir. Görünür: uydu Güneş ışığında, Güneş gözlemcide −6°'nin altında.
# Kullanım (depo kökünden; pip install skyfield, web/data/de440s.bsp indirilmiş olmalı):  python3 tools/gecis_basvurusu.py
import json
import os
from datetime import timedelta
from skyfield.api import EarthSatellite, Loader, load_file, wgs84

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FX = os.path.join(KOK, 'web/test/fixtures')
ts = Loader('/tmp', verbose=False).timescale(builtin=True)
eph = load_file(os.path.join(KOK, 'web/data/de440s.bsp'))
omm = json.load(open(os.path.join(FX, 'iss_omm.json')))
sat = EarthSatellite.from_omm(ts, {k: str(v) for k, v in omm.items()})
yer, gunes = eph['earth'], eph['sun']
BAS, GUN = (2026, 9, 29), 6
ms = lambda t: round(t.utc_datetime().timestamp() * 1000)

out = []
for ad, lat, lon, h in (('İstanbul', 41.0082, 28.9784, 40), ('Santiago', -33.45, -70.6667, 570)):
    g = wgs84.latlon(lat, lon, h)
    t, ev = sat.find_events(g, ts.utc(*BAS), ts.utc(BAS[0], BAS[1], BAS[2] + GUN), altitude_degrees=0.0)
    gecis, cur = [], None
    for ti, e in zip(t, ev):
        if e == 0:
            cur = {'r': ti}
        elif cur and e == 1 and ('m' not in cur or (sat - g).at(ti).altaz()[0].degrees > (sat - g).at(cur['m']).altaz()[0].degrees):
            cur['m'] = ti
        elif cur and e == 2 and 'm' in cur:
            n = int((ti - cur['r']) * 86400) + 1                                  # saniyede bir
            tt = ts.utc([cur['r'].utc_datetime() + timedelta(seconds=k) for k in range(n)])
            isikli = sat.at(tt).is_sunlit(eph)
            gel = (yer + g).at(tt).observe(gunes).apparent().altaz()[0].degrees
            gm = (yer + g).at(cur['m']).observe(gunes).apparent().altaz()[0].degrees
            vis = [k for k in range(n) if isikli[k] and gel[k] < -6]
            m0 = ms(cur['r'])
            gecis.append({'r': m0, 'm': ms(cur['m']), 's': ms(ti), 'el': round(float((sat - g).at(cur['m']).altaz()[0].degrees), 3),
                          'tur': 'görünür' if vis else 'gölgede' if gm < -6 else 'gündüz', 'v': [m0 + 1000 * vis[0], m0 + 1000 * vis[-1]] if vis else None})
            cur = None
    out.append({'ad': ad, 'lat': lat, 'lon': lon, 'h': h / 1000, 'gecis': gecis})
t0 = ts.utc(*BAS)
iz = []
for k in range(0, 181, 10):
    ti = ts.utc(BAS[0], BAS[1], BAS[2], 0, k)
    p = wgs84.geographic_position_of(sat.at(ti))
    iz.append([ms(ti), round(p.latitude.degrees, 4), round(p.longitude.degrees, 4), round(p.elevation.km, 2)])
json.dump({'kaynak': 'Skyfield (tools/gecis_basvurusu.py), DE440', 'bas': ms(t0), 'gun': GUN, 'yerler': out, 'iz': iz}, open(os.path.join(FX, 'iss_gecis.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
for y in out:
    print(y['ad'], len(y['gecis']), {k: sum(g['tur'] == k for g in y['gecis']) for k in ('görünür', 'gölgede', 'gündüz')}, sum(1 for g in y['gecis'] if g['v'] and g['s'] - g['v'][1] > 20000), 'gölgeye giren')

# Güneş, Ay ve gezegenler: yön (kırılmasız) ve sonraki doğuş/batış, web/test/fixtures/gok_dogus.json (test_gozlemci.js). Doğuş/batış: üst kenar, ufukta 34′ kırılma
# (Skyfield almanac.find_risings'in kendi eşiği). Kutup dairesi: gün boyu doğmayan ve batmayan cisimler. Sıra: ephem.js BODIES
from skyfield import almanac  # noqa: E402

GOK = {0: 'sun', 4: 'moon', 1: 'mercury', 2: 'venus', 5: 'mars barycenter', 6: 'jupiter barycenter', 7: 'saturn barycenter'}
gok = []
for ad, lat, lon, h, an in (('İstanbul', 41.0082, 28.9784, 40, (2026, 9, 29, 9)), ('Santiago', -33.45, -70.6667, 570, (2026, 12, 20, 3)), ('Tromsø', 69.6492, 18.9553, 10, (2026, 12, 21, 12))):
    g, t0 = yer + wgs84.latlon(lat, lon, h), ts.utc(*an)
    t1 = ts.utc(an[0], an[1], an[2], an[3] + 26)
    cisim = {}
    for i, c in GOK.items():
        el, az, _ = g.at(t0).observe(eph[c]).apparent().altaz()
        # find_risings ufku hiç geçmeyen günler için de en yüksek anı False ile verir
        olay = [ms(x) for bul in (almanac.find_risings, almanac.find_settings) for x, y in zip(*bul(g, eph[c], t0, t1)) if y]
        cisim[i] = {'az': round(float(az.degrees), 4), 'el': round(float(el.degrees), 4), 'olay': min(olay) if olay else None}
    gok.append({'ad': ad, 'lat': lat, 'lon': lon, 'h': h / 1000, 'ms': ms(t0), 'cisim': cisim})
    print(ad, cisim)
json.dump({'kaynak': 'Skyfield (tools/gecis_basvurusu.py), DE440', 'yerler': gok}, open(os.path.join(FX, 'gok_dogus.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
