"""LL2 ve RocketLaunch.Live kayıtlarını web/js/launchdata.js ile aynı biçime dönüştürür."""
import calendar
import datetime
import math
import re
import time

LAUNCH_CREDITS = {'ll2': 'The Space Devs — Launch Library 2 (ücretsiz, anahtarsız)', 'rll': 'Data by RocketLaunch.Live'}
LAUNCH_STATUS = {1: 'go', 2: 'tbd', 3: 'basarili', 4: 'basarisiz', 5: 'bekleme', 6: 'ucusta', 7: 'kismi', 8: 'tbc'}
LAUNCH_DONE = {'basarili', 'basarisiz', 'kismi'}
ISO_RE = re.compile(r'^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.(\d+))?)?(Z|[+-]\d\d:?\d\d)?$')


def iso_ms(s):
    """ISO 8601 (LL2 '2026-11-06T23:35:00Z', RocketLaunch.Live '2026-11-06T23:35Z') -> ms; saat dilimi yoksa UTC"""
    m = ISO_RE.match(s.strip()) if isinstance(s, str) else None
    if not m:
        return None
    try:
        dt = datetime.datetime.fromisoformat(s.strip().replace('Z', '+00:00'))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=datetime.timezone.utc)
    return calendar.timegm(dt.utctimetuple()) * 1000 + dt.microsecond // 1000


def lstr(x):
    return x.strip() if isinstance(x, str) and x.strip() else None


def lnum(x):
    if x is None or x == '' or isinstance(x, bool):
        return None
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(v * 1e5):
        return None
    r = math.floor(v * 1e5 + 0.5) / 1e5                  # JS Math.round ile aynı yuvarlama
    return int(r) if r == int(r) else r


def coordinate(value, limit):
    n = lnum(value)
    return n if n is not None and abs(n) <= limit else None


def prec_ll2(np):
    i = lnum(np.get('id')) if isinstance(np, dict) else None
    if i is None or i < 0 or int(i) != i:
        return None
    return 'sn' if i <= 0 else 'dk' if i == 1 else 'sa' if i == 2 else 'gun' if i <= 5 else 'hafta' if i == 6 else 'ay' if i == 7 \
        else 'ceyrek' if i <= 11 else 'yariyil' if i <= 13 else 'yil'


def prune(o):
    """boş alanları at (None, '', boş liste, boş sözlük): launchdata.js prune ile aynı"""
    return {k: v for k, v in o.items() if not (v is None or v == '' or (isinstance(v, (list, dict)) and not v))}


def lint(x):
    v = lnum(x)
    return None if v is None else int(math.floor(v + 0.5))


def lcut(x, n):
    v = lstr(x)
    if not v:
        return v
    return v[:n - 1].rstrip() + '…' if len(v) > n else v


def tri(x):
    return True if x is True else False if x is False else None


def https(url):
    url = lstr(url)
    return url if url and url.startswith('https://') else None


def links(items, video=False):
    """Önce resmî bağlantı, sonra yüksek öncelik. Eşitlikte kaynak sırası korunur."""
    def rank(item):
        official = (item.get('type') or {}).get('id') == 1
        return (official, lnum(item.get('priority')) or 0)

    valid = [v for v in items or [] if isinstance(v, dict) and https(v.get('url'))]
    out = []
    for v in sorted(valid, key=rank, reverse=True)[:2]:
        label = {'b': lcut(v.get('title'), 90)} if video else {'k': lcut(v.get('source'), 40) or lcut(v.get('title'), 40)}
        out.append(prune({'u': https(v['url']), **label, 'resmi': rank(v)[0] or None}))
    return out


def payloads(rk):
    yuk = []
    for pf in (rk.get('payloads') if isinstance(rk.get('payloads'), list) else [])[:8]:
        pf = pf if isinstance(pf, dict) else {}
        p = pf.get('payload') or {}
        op, mf, n = p.get('operator') or {}, p.get('manufacturer') or {}, lint(pf.get('amount'))
        yuk.append(prune({'ad': lstr(p.get('name')), 'tur': lstr((p.get('type') or {}).get('name')), 'op': lstr(op.get('abbrev')) or lstr(op.get('name')),
                          'uretici': lstr(mf.get('abbrev')) or lstr(mf.get('name')), 'hedef': lstr(pf.get('destination')), 'adet': n if n is not None and n > 1 else None,
                          'kg': lnum(p.get('mass')), 'aciklama': lcut(p.get('description'), 400), 'url': https(p.get('info_link')), 'wiki': https(p.get('wiki_link'))}))
    scs = rk.get('spacecraft_stage') or []
    for st in (scs if isinstance(scs, list) else [scs])[:2]:
        st = st if isinstance(st, dict) else {}
        sc = st.get('spacecraft') or {}
        yuk.append(prune({'ad': lstr(sc.get('name')), 'tur': lstr((sc.get('spacecraft_config') or {}).get('name')), 'hedef': lstr(st.get('destination')), 'arac': True}))
    return [x for x in yuk if x.get('ad')]


def detail_ll2(r):
    """ayrıntılı kipteki zengin alanlar (launchdata.js detailLL2 ile aynı)"""
    mi, lsp = r.get('mission') or {}, r.get('launch_service_provider') or {}
    cfg = (r.get('rocket') or {}).get('configuration') or {}

    def names(arr, n):
        return [lstr(a.get('name')) for a in arr if isinstance(a, dict) and lstr(a.get('name'))][:n] if isinstance(arr, list) else []
    stages = []
    for st in ((r.get('rocket') or {}).get('launcher_stage') or [])[:3]:
        if not isinstance(st, dict):
            continue
        L = st.get('landing') or {}
        loc, lt, ln = L.get('landing_location') or {}, L.get('type') or {}, st.get('launcher') or {}
        inis = prune({'basari': tri(L.get('success')), 'yer': lstr(loc.get('abbrev')) or lstr(loc.get('name')), 'yerAd': lstr(loc.get('name')),
                      'tip': lstr(lt.get('abbrev')), 'mesafe': lint(L.get('downrange_distance'))}) if L.get('attempt') is True else None
        x = prune({'seri': lstr(ln.get('serial_number')), 'ucus': lint(st.get('launcher_flight_number')), 'tekrar': tri(st.get('reused')), 'inis': inis})
        if x:
            stages.append(x)
    ups = r.get('updates')
    up = ups[0] if isinstance(ups, list) and ups else None
    rk = r.get('rocket') or {}

    return prune({
        'aciklama': lcut(mi.get('description'), 700),
        'gorevTur': lstr(mi.get('type')),
        'yuk': payloads(rk),
        'site': links(r.get('info_urls')),
        'musteri': names(mi.get('agencies'), 3),
        'program': names(r.get('program'), 2),
        'tur': lstr((lsp.get('type') or {}).get('name')),
        'roket': prune({'toplam': lint(cfg.get('total_launch_count')), 'basarili': lint(cfg.get('successful_launches')), 'basarisiz': lint(cfg.get('failed_launches')),
                        'inis': lint(cfg.get('successful_landings')), 'inisDeneme': lint(cfg.get('attempted_landings')), 'ilk': lstr(cfg.get('maiden_flight')),
                        'leo': lint(cfg.get('leo_capacity')), 'gto': lint(cfg.get('gto_capacity')), 'tekrar': True if cfg.get('reusable') is True else None}),
        'itici': stages,
        'yayin': links(r.get('vid_urls'), video=True),
        'olasilik': lint(r.get('probability')),
        'hava': lcut(r.get('weather_concerns'), 200),
        'hata': lcut(r.get('failreason'), 300),
        'sayac': prune({'yil': lint(r.get('orbital_launch_attempt_count_year')), 'rampaYil': lint(r.get('pad_launch_attempt_count_year')),
                        'rampa': lint(r.get('pad_launch_attempt_count')), 'ajansYil': lint(r.get('agency_launch_attempt_count_year'))}),
        'son': prune({'m': lcut(up.get('comment'), 160), 't': iso_ms(up.get('created_on'))}) if isinstance(up, dict) and lstr(up.get('comment')) else None,
    })


def compact_ll2(r):
    if not isinstance(r, dict) or not r.get('id'):
        return None
    net = iso_ms(r.get('net'))
    if net is None:
        return None
    mi, pad, cfg, lsp = r.get('mission') or {}, r.get('pad') or {}, (r.get('rocket') or {}).get('configuration') or {}, r.get('launch_service_provider') or {}
    loc = pad.get('location') or {}
    parts = [x.strip() for x in str(r.get('name') or '').split('|')]
    durum = LAUNCH_STATUS.get((r.get('status') or {}).get('id'), 'tbd')
    orbit = lstr((mi.get('orbit') or {}).get('abbrev'))
    ws, we = iso_ms(r.get('window_start')), iso_ms(r.get('window_end'))
    pid = lnum(pad.get('id'))
    return {
        'id': str(r['id']),
        'gorev': lstr(mi.get('name')) or (parts[1] if len(parts) > 1 and parts[1] else None) or lstr(r.get('name')) or '?',
        'roket': lstr(cfg.get('full_name')) or lstr(cfg.get('name')) or (parts[0] or None) or '?',
        'saglayici': lstr(lsp.get('name')),
        'durum': durum,
        'net': net,
        'kesinlik': prec_ll2(r.get('net_precision')) or ('dk' if durum in LAUNCH_DONE else 'gun'),
        'pencere': [ws, we] if ws is not None and we is not None and ws <= we else None,
        'rampa': lstr(pad.get('name')),
        'rampaId': pid if pid is not None and pid > 0 and int(pid) == pid else None,
        'yer': lstr(loc.get('name')),
        'ulke': lstr((pad.get('country') or {}).get('alpha_2_code')),
        'enlem': coordinate(pad.get('latitude'), 90),
        'boylam': coordinate(pad.get('longitude'), 180),
        'yorunge': orbit if orbit and orbit != 'N/A' else None,
        'cospar': lstr(r.get('launch_designator')),
        'canli': r.get('webcast_live') is True,
        'd': detail_ll2(r),
    }


def compact_rll(r):
    if not isinstance(r, dict) or r.get('id') is None:
        return None
    t0, wo, wc = iso_ms(r.get('t0')), iso_ms(r.get('win_open')), iso_ms(r.get('win_close'))
    try:
        sd = float(r.get('sort_date'))
    except (TypeError, ValueError):
        sd = float('nan')
    net = t0 if t0 is not None else wo if wo is not None else (int(sd * 1000) if math.isfinite(sd) and sd > 0 else None)
    if net is None:
        return None
    e = r.get('est_date') or {}
    kes = 'dk' if t0 is not None or wo is not None else 'gun' if e.get('day') else 'ay' if e.get('month') else 'ceyrek' if e.get('quarter') else 'yil'
    pad = r.get('pad') or {}
    loc = pad.get('location') or {}
    mi = (r.get('missions') or [{}])[0] or {}
    res = lnum(r.get('result'))
    durum = 'basarili' if res == 1 else 'basarisiz' if res == 0 else 'kismi' if res == 2 else 'tbd'
    name = lstr(r.get('name'))
    yer = ', '.join(x for x in (lstr(loc.get('name')), lstr(loc.get('statename')) or lstr(loc.get('state')), lstr(loc.get('country'))) if x)
    return {
        'id': 'rll-' + str(r['id']), 'gorev': (name if name and name != 'TBD' else lstr(mi.get('name'))) or '?',
        'roket': lstr((r.get('vehicle') or {}).get('name')) or '?', 'saglayici': lstr((r.get('provider') or {}).get('name')),
        'durum': durum, 'net': net, 'kesinlik': kes, 'pencere': [wo, wc] if wo is not None and wc is not None and wo <= wc else None,
        'rampa': lstr(pad.get('name')), 'rampaId': None, 'yer': yer or None, 'ulke': None, 'enlem': None, 'boylam': None,
        'yorunge': None, 'cospar': lstr(r.get('cospar_id')), 'canli': False,
    }


def build_launch_catalog(kod, upcoming, previous, t=None):
    conv = compact_rll if kod == 'rll' else compact_ll2
    up = sorted((x for x in map(conv, upcoming or []) if x), key=lambda x: x['net'])
    prev = sorted((x for x in map(conv, previous or []) if x), key=lambda x: -x['net'])
    return {'kod': kod, 'kaynak': LAUNCH_CREDITS[kod], 't': int(time.time() * 1000) if t is None else t, 'yaklasan': up, 'gecmis': prev}
