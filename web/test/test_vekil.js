// Veri vekilinin dayanıklılığı (api/ ve sunucu.py): kaynak kuralları istemci ne sorarsa sorsun korunur, arıza ne kaynağı döver ne de önbelleği kirletir.
import { gunzipSync } from 'zlib';
import { execFileSync } from 'child_process';
import * as L from '../../api/_lib.js';
let fail = 0; const check = (ad, ok, ek = '') => { console.log((ok ? 'TAMAM ' : 'HATA  ') + ad + (ek ? ' — ' + ek : '')); if (!ok) fail++; };
const J = JSON.stringify, esit = (ad, a, b) => check(ad, J(a) === J(b), J(a) === J(b) ? '' : J(a));
let istek = [], yanit = () => new Response('{}');
globalThis.fetch = async (u, o = {}) => { istek.push(String(u)); return yanit(String(u), o); };
const al = async (mod, q = '') => { const m = await import(`../../api/${mod}.js`), r = await m.GET(new Request('https://x.example/api/' + mod + q));
  const b = Buffer.from(await r.arrayBuffer()); return { s: r.status, cc: r.headers.get('cache-control'), loc: r.headers.get('location'), t: b.length ? gunzipSync(b).toString() : '' }; };
const sifirla = (f) => { L.bellekTemizle(); istek = []; if (f) yanit = f; };
const gp = J([{ OBJECT_NAME: 'A', OBJECT_ID: '1998-067A', NORAD_CAT_ID: 25544, EPOCH: '2026-01-01T00:00:00', MEAN_MOTION: 15 }]);

// ---- sorgu dizesi önbelleği delemez
sifirla(() => new Response(gp));
esit('fazladan parametre 400, kaynağa gidilmez', [(await al('gp', '?group=active&x=1')).s, (await al('sbdb', '?des=433&v=1')).s, (await al('launches', '?a=')).s, (await al('gp', '?group=geo&group=geo')).s, istek.length], [400, 400, 400, 400, 0]);
{ const k = Math.floor(Date.now() / 7.2e6), y = await al('gp', '?group=active&v=999'), eski = await al('gp', `?group=active&v=${k - 1}`), yeni = await al('gp', `?group=active&v=${k}`);
  esit('?v=: geçersiz kova sürümsüz adrese yönlenir, geçerli ikisi sunulur', [y.s, y.loc, y.cc, eski.s, yeni.s, istek.length], [307, '/api/gp?group=active', 'no-store', 200, 200, 1]); }
sifirla(async () => { await new Promise((r) => setTimeout(r, 20)); return new Response(gp); });
await Promise.all(Array.from({ length: 10 }, () => al('gp', '?group=geo'))); await al('gp', '?group=geo');
check('örnek belleği: 10 eşzamanlı + 1 sonraki istek → kaynağa 1 istek', istek.length === 1, istek.length + ' istek');

// ---- kaynak reddederse beklenir
sifirla(() => new Response('Forbidden', { status: 403 }));
{ const a = [await al('gp', '?group=geo'), await al('gp', '?group=geo'), await al('gp', '?group=weather'), await al('gp', '?catnr=5')].map((x) => x.s);
  esit('CelesTrak 403: sonraki istekler (başka gruplar dahil) kaynağa gitmez', [a, istek.length], [[503, 503, 503, 503], 1]); }

// ---- tek uydu: yalnız "No GP data found" ya da boş dizi "kayıt yok" demektir
{ const r = []; for (const t of ['GP data has not updated since your last successful download', '', '[]', 'No GP data found', gp]) { sifirla(() => new Response(t)); r.push((await al('gp', '?catnr=25544')).s); }
  esit('gp?catnr: anlaşılmayan yanıt 503, kesin "yok" 404', r, [503, 503, 404, 404, 200]);
  const py = JSON.parse(execFileSync('python3', ['-c', `import sys,json; sys.dont_write_bytecode=True; sys.path.insert(0,'.'); import sunucu as S
r=[]
for t in json.loads(sys.argv[1]):
  S.http_get=lambda *a,**k: t.encode()
  try: S.fetch_gp_one(25544); r.append(200)
  except S.NoRecord: r.append(404)
  except ValueError: r.append(503)
print(json.dumps(r))`, J(['GP data has not updated since your last successful download', '', '[]', 'No GP data found', gp])], { cwd: new URL('..', import.meta.url).pathname }));
  esit('… sunucu.py aynı kararı verir', py, r); }

// ---- 200 koduyla gelen bakım sayfası saklanmaz
sifirla(() => new Response('<html>maintenance</html>'));
{ const a = [await al('sbdb', '?des=433'), await al('gp', '?group=geo'), await al('gp', '?catnr=5')];
  check('HTML yanıt: 503 ve en çok 60 sn CDN (JSON diye bir gün saklanmaz)', a.every((x) => x.s === 503 && /s-maxage=60\b/.test(x.cc)), J(a.map((x) => [x.s, x.cc]))); }
sifirla(() => new Response('{"message":"specified object was not found","code":"200"}'));
check('JPL\'in kendi "cisim yok" iletisi olduğu gibi geçer', /not found/.test((await al('sbdb', '?des=zzz')).t));

// ---- Horizons girdisi
{ const H = (...a) => L.horizonsGirdi(...a), K = [['-85', '2026-10-10', '2026-10-18', '10m'], ['-85', '2026-10-10 06:30', '2026-11-20', '20m'], ['-85', '2026-02-30', '2026-03-05', '10m'], ['-85', '2026-10-18', '2026-10-10', '10m'],
    ['-85', '2026-10-10', '2026-10-10', '10m'], ['-85', '2026-10-10', '2026-10-18', '0m'], ['-85', '2026-10-10', '2026-12-10', '1m'], ['499', '2026-10-10', '2026-10-18', '10m'], ['-85', '2026-10-10 24:00', '2026-10-18', '10m'], ['-85', '2028-02-29', '2028-03-01', '1h'], ['-85', '2026-10-10\n', '2026-10-18', '1h']];
  const js = K.map((k) => H(...k)), py = JSON.parse(execFileSync('python3', ['-c', `import sys,json; sys.dont_write_bytecode=True; sys.path.insert(0,'.'); import sunucu as S; print(json.dumps([S.horizons_girdi(*k) for k in json.loads(sys.argv[1])]))`, J(K)], { cwd: new URL('..', import.meta.url).pathname }).toString());
  const T = 'geçersiz tarih/adım';
  esit('Horizons girdisi: takvim, sıra, adım, satır sınırı', js, [null, null, T, T, T, T, 'aralık çok uzun', 'geçersiz hedef', T, null, T]); esit('Horizons girdisi: sunucu.py aynı kararı verir', py, js); }

// ---- sınırlı sıra
{ const s = L.sinirliSira({ enCok: 2, beklemeMs: 60 }); let ac = 0, enCok = 0;
  const is = (ms, hata) => s(async () => { enCok = Math.max(enCok, ++ac); await new Promise((r) => setTimeout(r, ms)); ac--; if (hata) throw new Error('x'); return 'ok'; }).catch((e) => (e.mesgul ? 'mesgul' : 'hata'));
  const ilk = is(20, true); await new Promise((r) => setTimeout(r, 1));                                 // çalışan iş sırada sayılmaz
  const a = await Promise.all([ilk, is(100), is(1), is(1)]);
  esit('JPL sırası: aynı anda tek iş, dolunca ve bekleme uzayınca "meşgul", hata sırayı durdurmaz', [a, enCok, await is(1)], [['hata', 'ok', 'mesgul', 'mesgul'], 1, 'ok']); }
{ sifirla(() => new Response('', { status: 503 })); const t = Date.now(); let e = null;
  try { await L.getText('https://x.example/a', { bitis: Date.now() + 1500 }); } catch (x) { e = x; }
  check('süre bütçesi: yeniden denemeler toplam süreyi aşmaz', e && e.status === 503 && Date.now() - t < 1400 && istek.length === 1, `${Date.now() - t} ms, ${istek.length} istek`); }

// ---- fırlatma kataloğu
{ const { launchCatalogOf: C, buildCatalog: B } = await import('../js/launchdata.js'), fs = await import('fs'), fx = (f) => JSON.parse(fs.readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8'));
  const up = fx('ll2_upcoming.json'), prev = fx('ll2_previous.json'), rll = async () => fx('rll_next.json'), yok = async () => { throw new Error('x'); }, now = Date.now(), taze = B('ll2', up.results, prev.results, now - 3600e3), eski = { ...taze, t: now - 3 * 3600e3 };
  const oz = ({ cat, tam }) => [cat.kod, cat.gecmis.length > 0, cat.t === now, tam];
  esit('fırlatma: LL2 düşünce 2 saatten yeni katalog kalır, eskiyse yedek; geçmiş listesi son katalogdan', [oz(await C({ up, prev, rll: yok, now })), oz(await C({ up, son: taze, rll: yok, now })), oz(await C({ son: taze, rll, now })), oz(await C({ son: eski, rll, now })), oz(await C({ up, rll, now }))],
    [['ll2', true, true, true], ['ll2', true, true, false], ['ll2', true, false, false], ['rll', false, true, false], ['ll2', false, true, false]]); }

// ---- sunucu.py önbelleği
{ const o = JSON.parse(execFileSync('python3', ['-c', `import sys,json,os,tempfile,time,threading,urllib.error; sys.dont_write_bytecode=True; sys.path.insert(0,'.'); import sunucu as S
S.CACHE = tempfile.mkdtemp(); n = [0]; out = {}
def http(code):
    def f():
        n[0] += 1
        raise urllib.error.HTTPError('u', code, 'x', {}, None)
    return f
def dene(key, f, kez=3, age=7200, **k):
    n[0] = 0; r = []
    for i in range(kez):
        try: r.append(S.cached(key, age, f, **k)[1]['kaynak'])
        except Exception as e: r.append(type(e).__name__)
    return [n[0], r]
out['yok403'] = dene('a.json', http(403)); out['bekle403'] = S.FAILS['a.json'][0] - time.time() > 7000
out['bekle500'] = [dene('b.json', http(500))[0], S.FAILS['b.json'][0] - time.time() < 130]
S.write_cache('c.json', b'1'); os.utime(S.cache_path('c.json'), (time.time() - 9999,) * 2); out['bayat'] = dene('c.json', http(429)); out['zorla'] = dene('c.json', http(429), force=True)[0]
def norec():
    n[0] += 1
    raise S.NoRecord('yok')
out['kayityok'] = dene('d.json', norec)
S.http_get = lambda u, t=90: b'<html>bakim</html>'
S.get_retry = lambda u, t=90: b'<html>bakim</html>'
def tur(f):
    try: f(); return 'veri'
    except Exception as e: return type(e).__name__
out['html'] = [tur(lambda: S.sbdb_one('433')[0]) != 'veri', tur(lambda: S.fetch_gp_one(5)), [f for f in os.listdir(S.CACHE) if f.startswith('sbdb')]]
# taze kayıt, aynı kilitle süren yavaş indirmeyi beklemez
S.write_cache('e.json', b'1'); th = threading.Thread(target=lambda: S.cached('f.json', 60, lambda: (time.sleep(1), b'2')[1], S.SB_LOCK)); th.start(); time.sleep(.1); t = time.time(); S.cached('e.json', 60, None, S.SB_LOCK); out['beklemez'] = time.time() - t < .5; th.join()
# JPL sırası dolunca hemen reddeder
S.JPL_WAITERS = threading.BoundedSemaphore(1); S.JPL_WAITERS.acquire(); t = time.time()
import importlib; H = importlib.reload(S); H.JPL_WAITERS = threading.BoundedSemaphore(1); H.JPL_WAITERS.acquire(); out['dolu'] = tur(lambda: H.http_get('https://ssd-api.jpl.nasa.gov/x')); H.JPL_WAITERS.release()
H.JPL_WAIT_S = .1; H.JPL_LOCK.acquire(); out['bekleme'] = tur(lambda: H.http_get('https://ssd-api.jpl.nasa.gov/x')); H.CACHE = S.CACHE; tur(lambda: H.cached('g.json', 60, lambda: H.http_get('https://ssd-api.jpl.nasa.gov/x'))); out['mesgul_kayitsiz'] = 'g.json' not in H.FAILS
# fırlatma: LL2 düşerse taze katalog kalır
old = {'kod': 'll2', 't': time.time() * 1000 - 3600e3, 'yaklasan': [{'id': 1}], 'gecmis': [{'id': 2}]}
out['ll2'] = [H.launch_catalog_of(None, None, old, lambda: 1 / 0)[0]['kod'], H.launch_catalog_of(None, None, {**old, 't': 0}, lambda: json.load(open('test/fixtures/rll_next.json'))['result'])[0]['kod'], H.launch_catalog_of(json.load(open('test/fixtures/ll2_upcoming.json'))['results'], None, old, None)[0]['gecmis'], H.launch_catalog_of(json.load(open('test/fixtures/ll2_upcoming.json'))['results'], None, old, None)[1]]
print(json.dumps(out))`], { cwd: new URL('..', import.meta.url).pathname }).toString());
  esit('sunucu.py: 403/429 kaynağın aralığı kadar, öteki hatalar 2 dk yinelenmez; eski kopya sunulur; "Verileri yenile" yine sorar', [o.yok403, o.bekle403, o.bekle500, o.bayat, o.zorla], [[1, ['HTTPError', 'HTTPError', 'HTTPError']], true, [1, true], [1, ['eski önbellek', 'eski önbellek', 'eski önbellek']], 3]);
  esit('sunucu.py: "kayıt yok" yanıtı da önbellekte; bakım sayfası saklanmaz', [o.kayityok, o.html], [[1, ['NoRecord', 'NoRecord', 'NoRecord']], [true, 'ValueError', []]]);
  esit('sunucu.py: taze veri süren indirmeyi beklemez; JPL sırası sınırlı ve hata kaydı bırakmaz', [o.beklemez, o.dolu, o.bekleme, o.mesgul_kayitsiz], [true, 'Busy', 'Busy', true]);
  esit('sunucu.py: LL2 düşünce taze katalog kalır, eskiyse yedek; geçmiş son katalogdan', o.ll2, ['ll2', 'rll', [{ id: 2 }], false]); }
console.log(fail ? `\n${fail} HATA` : '\nTAMAM'); process.exit(fail ? 1 : 0);
