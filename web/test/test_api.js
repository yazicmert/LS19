// Bulut (Vercel) veri işlevlerinin sınaması: kaynak yanıtları yerel dosyalardan taklit edilir; biçim, sıkıştırma ve
// yerel sunucuyla (sunucu.py compact_sbdb) aynı çıktı denetlenir. Kullanım: node test/test_api.js [taklit veri klasörü]
import fs from 'fs';
import { gunzipSync } from 'zlib';
import { execFileSync } from 'child_process';
const dir = process.argv[2] || new URL('./fixtures/', import.meta.url).pathname;
const file = (f) => fs.readFileSync(dir + f, 'utf8');
const seenUA = {};
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url); let body;
  seenUA[new URL(u).host] = opts.headers && opts.headers['User-Agent'];
  if (u.includes('thespacedevs.com') && u.includes('/upcoming/')) body = file('ll2_upcoming.json');
  else if (u.includes('thespacedevs.com') && u.includes('/previous/')) body = file('ll2_previous.json');
  else if (u.includes('rocketlaunch.live')) body = file('rll_next.json');
  else if (u.includes('sbdb_query') && u.includes('sb-group=neo')) body = file('sb_neo.json');
  else if (u.includes('sbdb_query')) body = file('sb_mb.json');
  else if (u.includes('sentry.api')) body = file('sentry.json');
  else if (u.includes('sup-gp.php')) body = file('sup_iss.json');
  else if (u.includes('sbdb.api')) body = file('sbdb_99942.json');
  else if (u.includes('CATNR=5&')) body = JSON.stringify([{ OBJECT_NAME: 'VANGUARD 1', OBJECT_ID: '1958-002B', NORAD_CAT_ID: 5, EPOCH: '2026-11-06T00:00:00', MEAN_MOTION: 10.85, ECCENTRICITY: 0.18, INCLINATION: 34.25 }]);
  else if (u.includes('CATNR=')) body = 'No GP data found';
  else if (u.includes('celestrak')) body = file('gp_active.json');
  else return new Response('yok', { status: 404 });
  return new Response(body, { status: 200 });
};
const call = async (mod, q = '') => {
  const m = await import(`../../api/${mod}.js`), r = await m.GET(new Request('https://ls19.example/api/' + mod + q));
  const buf = Buffer.from(await r.arrayBuffer()), txt = r.headers.get('content-encoding') === 'gzip' ? gunzipSync(buf).toString() : buf.toString();
  return { status: r.status, cc: r.headers.get('cache-control'), hk: r.headers.get('x-ls19-kaynak'), size: buf.length, raw: txt.length, j: JSON.parse(txt) };
};
let ok = true;
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); ok = ok && c; };
const neo = await call('asteroids', '?set=neo');
check(neo.status === 200 && neo.j.n === neo.j.cols.a.length && neo.j.n === JSON.parse(file('sb_neo.json')).data.length, `asteroids neo: ${neo.j.n} cisim, gzip ${(neo.size / 1e6).toFixed(2)} MB (ham ${(neo.raw / 1e6).toFixed(2)} MB) < 4,5 MB`);
check(neo.size < 4.5e6, 'Vercel yanıt sınırının altında');
check(/s-maxage=86400/.test(neo.cc), 'CDN önbelleği 24 sa: ' + neo.cc);
const mb = await call('asteroids', '?set=mb'); check(mb.status === 200 && mb.j.n > 0, `asteroids mb: ${mb.j.n}`);
const bad = await call('asteroids', '?set=x'); check(bad.status === 400, 'geçersiz küme 400');
const se = await call('sentry'); check(se.status === 200 && se.j.n > 0 && se.j.data[0].des, `sentry: ${se.j.n}`);
{ const { compactSentry } = await import('../../api/_ortak.js'), D = ['2020-10-3.80160', '2026-12-07', '', undefined], js = compactSentry({ data: [...D, ...Array(6).fill('')].map((last_obs) => ({ des: 'x', last_obs })) }).map((s) => s.last_obs).slice(0, 4);
  const src = fs.readFileSync(new URL('../sunucu.py', import.meta.url), 'utf8'), i = src.indexOf('def gozlem_gunu'), py = JSON.parse(execFileSync('python3', ['-I', '-c', 'import re, json\n' + src.slice(i, src.indexOf('def fetch_sentry')) + `\nprint(json.dumps([gozlem_gunu(s) for s in ${JSON.stringify(D.slice(0, 3))}]))`], { encoding: 'utf8' }));
  check(js[0] === '2020-10-03' && js[1] === D[1] && js[2] === '' && js[3] === undefined && JSON.stringify(py) === JSON.stringify(js.slice(0, 3)), 'sentry: kesirli son gözlem günü YYYY-AA-GG olur (bulut ve sunucu.py aynı)'); }
// JPL liste yanıtının tamlık kuralı üç sunucuda aynı: boş, kesik, listesiz yanıt iyi veri sayılmaz
{ const { jplTam } = await import('../../api/_ortak.js'), D = (n) => Array(n).fill({ des: 'x' }), V = [[{ count: 0, data: [] }, 1], [{ count: '1900', data: D(1) }, 1], [{ message: 'x' }, 1], [{ count: 12, data: D(12) }, 10], [{ count: '9', data: D(9) }, 10], [{ data: D(3) }, 1], [null, 1], [{ count: 2, data: 'ab' }, 1]];
  const js = V.map(([j, n]) => { try { jplTam(j, n); return 1; } catch (e) { return 0; } });
  const py = JSON.parse(execFileSync('python3', ['-c', `import sys,json; sys.dont_write_bytecode=True; sys.path.insert(0,'.'); import sunucu as S
def d(j,n):
    try: S.jpl_tam(j,n); return 1
    except ValueError: return 0
def sen(j):
    S.get_retry=lambda u,t=0: json.dumps(j).encode()
    try: return json.loads(S.fetch_sentry())['n']
    except ValueError: return 'hata'
V=json.loads(sys.argv[1]); print(json.dumps([[d(j,n) for j,n in V],[sen(V[k][0]) for k in (0,1,2,3)]]))`, JSON.stringify(V)], { encoding: 'utf8', cwd: new URL('..', import.meta.url) }));
  check(js.join() === '0,0,0,1,0,1,0,0' && py[0].join() === js.join() && py[1].join() === 'hata,hata,hata,12', 'JPL listesi: boş, kesik ve listesiz yanıt hata; kural bulutta ve sunucu.py\'de aynı ' + JSON.stringify([js, py])); }
const sb = await call('sbdb', '?des=99942'); check(sb.status === 200 && sb.j.orbit && sb.j.object, 'sbdb 99942');
const sbBad = await call('sbdb', '?des=' + encodeURIComponent('<script>')); check(sbBad.status === 400, 'geçersiz tanım 400');
const gp = await call('gp', '?group=active'); check(gp.status === 200 && Array.isArray(gp.j) && gp.j.length > 0 && gp.size < 4.5e6, `gp: ${gp.j.length} uydu, gzip ${(gp.size / 1e6).toFixed(2)} MB`);
check(/s-maxage=7200/.test(gp.cc), 'CelesTrak için 2 sa önbellek');
const gpc = await call('gp', '?group=active&fmt=col');
const { ommFromColumns } = await import('../js/gpdata.js');
check(gpc.status === 200 && gpc.j.n === gp.j.length && JSON.stringify(ommFromColumns(gpc.j)) === JSON.stringify(gp.j) && /s-maxage=7200/.test(gpc.cc),
  `gp&fmt=col: sütunlu, açılınca OMM dizisiyle aynı, 2 sa önbellek`);
check(gpc.size < 0.8 * gp.size && gpc.raw < 0.5 * gp.raw, `gp&fmt=col: gzip ${(gp.size / 1e6).toFixed(2)} → ${(gpc.size / 1e6).toFixed(2)} MB, ham ${(gp.raw / 1e6).toFixed(2)} → ${(gpc.raw / 1e6).toFixed(2)} MB`);
check(/github\.com\/yazicmert\/LS19/.test(seenUA['celestrak.org'] || ''), 'CelesTrak isteği iletişim adresli User-Agent taşır: ' + seenUA['celestrak.org']);
// tek uydu (etkin listede olmayan yükler): kayıt, kayıt yok (atmosfere girmiş), geçersiz numara
const g5 = await call('gp', '?catnr=5'); check(g5.status === 200 && g5.j.length === 1 && g5.j[0].NORAD_CAT_ID === 5 && /s-maxage=7200/.test(g5.cc), 'gp?catnr=5: tek uydu (Vanguard 1), 2 sa önbellek');
const g99 = await call('gp', '?catnr=99'); check(g99.status === 404 && /yörünge verisi yok/.test(g99.j.hata), 'kaydı olmayan uydu 404');
const gx = await call('gp', '?catnr=12a'); check(gx.status === 400, 'geçersiz NORAD numarası 400');
const sg = await call('supgp', '?file=iss'); check(sg.status === 200 && Array.isArray(sg.j) && sg.j[0].DATA_SOURCE, `supgp iss: ${sg.j.length} kayıt`);
const sgb = await call('supgp', '?file=../etc'); check(sgb.status === 400, 'geçersiz SupGP dosyası 400');
// CelesTrak engellerse özel depodaki kopyaya düşme (salt okunur jetonla)
const realFetch = globalThis.fetch; const rawAuth = [];
process.env.LS19_VERI_TOKEN = 'deneme-jetonu';
globalThis.fetch = async (url, o = {}) => { const u = String(url); if (u.includes('celestrak')) return new Response('Forbidden', { status: 403 });
  if (u.includes('raw.githubusercontent.com')) rawAuth.push([u, (o.headers || {}).Authorization]);
  if (u.includes('raw.githubusercontent.com') && u.endsWith('gp_active.json')) return new Response(file('gp_active.json'));
  if (u.includes('raw.githubusercontent.com') && u.endsWith('meta.json')) return new Response(JSON.stringify({ t: Date.now() - 3600e3, indirme: { 'gp_active.json': Date.now() - 7200e3 } }));
  return realFetch(url); };
(await import('../../api/_lib.js')).bellekTemizle();                       // bellekteki taze liste kopya yolunu gizlemesin
const gm = await call('gp', '?group=active'); check(gm.status === 200 && Array.isArray(gm.j) && /kopya/.test(decodeURIComponent(gm.hk || '')), 'CelesTrak 403 → özel depodaki kopya');
check(rawAuth.length >= 2 && rawAuth.every(([u, a]) => u.startsWith('https://raw.githubusercontent.com/yazicmert/LS19-data/data/') && a === 'token deneme-jetonu'),
  'kopya özel depodan (yazicmert/LS19-data) salt okunur jetonla okunur');
{ const L = await import('../../api/_lib.js'), k = await L.celestrakOrMirror('https://celestrak.org/yas-denemesi', 'gp_active.json');
  check(Math.abs(Date.now() - k.t - 7200e3) < 5000 && k.kaynak === 'CelesTrak kopyası', `kopyanın anı dosyanın kendi indirme anından (${k.t})`); }
const gmc = await call('gp', '?group=active&fmt=col'); check(gmc.status === 200 && gmc.j.n === gm.j.length && /kopya/.test(decodeURIComponent(gmc.hk || '')), 'CelesTrak 403 → kopya, sütunlu da');
globalThis.fetch = realFetch; delete process.env.LS19_VERI_TOKEN; (await import('../../api/_lib.js')).bellekTemizle();
{ const sl = fs.readFileSync(new URL('../js/satlayer.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../js/config.js', import.meta.url), 'utf8');
  check(!/raw\.githubusercontent|DATA_RAW/.test(sl) && !fs.existsSync(new URL('../../.github/workflows/celestrak-data.yml', import.meta.url)),
    'tarayıcı CelesTrak kopyasını okumaz (yalnız vekil); kopyalayan iş akışı bu herkese açık depoda çalışmaz'); }
// kova çağrıdan önce ve sonra hesaplanır: çağrı bir kova sınırına denk gelirse ikisinden biri doğrudur (yoksa test o anda yanlışlıkla düşerdi)
const kova = (p) => { const b0 = Math.floor(Date.now() / p); return (v) => v === b0 || v === Math.floor(Date.now() / p); };
const kGp = kova(7.2e6), kLa = kova(1.8e6), sv = await call('surum');
check(sv.j.mod === 'bulut' && kGp(sv.j.kaynaklar.gp.surum), 'surum kovaları');
check(sv.j.kaynaklar.launch && sv.j.kaynaklar.launch.aralik_s === 1800 && kLa(sv.j.kaynaklar.launch.surum), 'surum: fırlatma kataloğu 30 dk kovası');
// Horizons: geçici arıza hata olarak döner (önbelleğe girmez), kapsam dışı kalıcı yanıttır; bulut (_ortak.js) ve sunucu.py aynı davranır
{ const { horizonsQuery } = await import('../../api/_ortak.js');
  const kapsam = { result: 'No ephemeris for target "X" after A.D. 2026-OCT-05 05:01:09.0000 TDB' }, veri = { result: 'Target body name: X   {s}\n$$SOE\n2461000.5, A.D., 1,2,3,4,5,6,\n$$EOE' };
  const dene = async (yanit, bas = '2026-10-10', son = '2026-10-12') => { let n = 0; try { const r = await horizonsQuery('-85', bas, son, '10m', async () => yanit[Math.min(n++, yanit.length - 1)]); return [r.satirlar ? 'veri' : r.hata, n]; } catch (e) { return ['istisna', n]; } };
  const js = [await dene([{ error: 'temporarily unavailable' }]), await dene([{ result: 'Horizons busy, try again' }]), await dene([{}]), await dene([kapsam]), await dene([kapsam, veri], '2026-10-01'), await dene([veri]), await dene([kapsam, veri], '2026-10-05', '2026-10-06')];
  check(JSON.stringify(js) === JSON.stringify([['istisna', 1], ['istisna', 1], ['istisna', 1], ['kapsam dışı', 1], ['veri', 2], ['veri', 1], ['veri', 2]]), `Horizons: geçici arıza istisna, kapsam dışı kalıcı, daraltılan aralık yeniden sorulur (${JSON.stringify(js)})`);
  const py = JSON.parse(execFileSync('python3', ['-c', `import json,sys,os,tempfile,time; sys.path.insert(0,'.'); import sunucu as S
S.CACHE = tempfile.mkdtemp(); V = json.dumps(${JSON.stringify(veri)}).encode(); Y = V.replace(b'$$EOE', b''); K = json.dumps(${JSON.stringify(kapsam)}).encode(); out = []
def dene(yanit, bas='2026-10-10', son='2026-10-12', kez=1):
    n = [0]; S.FAILS.clear()
    def gr(u, t=0):
        n[0] += 1
        return yanit[min(n[0], len(yanit)) - 1]
    S.get_retry = gr
    for i in range(kez):
        try:
            r = json.loads(S.horizons('-85', bas, son, '10m')); s = 'veri' if 'satirlar' in r else r['hata']
        except Exception:
            s = 'istisna'
    return [s, n[0]]
out.append(dene([b'{"error":"x"}'])); out.append(dene([b'{"result":"busy"}'])); out.append(dene([b'{}'])); out.append(dene([K])); out.append(dene([K, V], '2026-10-01')); out.append(dene([V], '2026-11-01', '2026-11-02', 3)); out.append(dene([Y], '2026-12-01', '2026-12-02'))
for f in os.listdir(S.CACHE): os.utime(os.path.join(S.CACHE, f), (time.time() - 86400,) * 2)
out.append(dene([b'{}'], '2026-11-01', '2026-11-02'))
print(json.dumps(out))`], { cwd: new URL('..', import.meta.url).pathname }).toString());
  check(JSON.stringify(py) === JSON.stringify([['istisna', 1], ['istisna', 1], ['istisna', 1], ['kapsam dışı', 1], ['veri', 2], ['veri', 1], ['istisna', 1], ['veri', 1]]), `sunucu.py Horizons: aynı ayrım; arıza ve yarım tablo önbelleğe yazılmaz, veri yazılır, arızada eski kopya verilir (${JSON.stringify(py)})`); }
// operatör dosyalarının listesi dört yerde (tarayıcı, bulut, sunucu.py, özel depodaki kopyalayıcı): biri değişince ötekiler de değişmeli
{ const { SUP_FILES } = await import('../../api/_ortak.js'), { SUP_FILES: T } = await import('../js/config.js'), oku = (p, bas, son) => { const s = fs.readFileSync(new URL(p, import.meta.url), 'utf8'), i = s.indexOf(bas); return s.slice(i, s.indexOf(son, i)); };
  const L = [[...SUP_FILES], T, oku('../sunucu.py', 'SUP_FILES = {', '}').match(/'(\w+)'/g).map((x) => x.slice(1, -1)), [...oku('../../tools/veri_deposu/celestrak_kopya.py', 'for _ad, _enaz in (', '):').matchAll(/\('(\w+)'/g)].map((m) => m[1])].map((x) => x.sort().join());
  check(L.every((x) => x === L[0] && x.includes('starlink')), 'operatör dosyaları (SupGP) dört yerde aynı: ' + L[0]); }
// Horizons vekili yalnız Ay uyduları katmanının araçlarını sorar (satlayer.js MOON_SATS = api HZ_TARGETS = sunucu.py HZ_TARGETS)
{ const { HZ_TARGETS } = await import('../../api/horizons.js');
  const src = fs.readFileSync(new URL('../js/satlayer.js', import.meta.url), 'utf8'), ms = src.slice(src.indexOf('const MOON_SATS'), src.indexOf('];', src.indexOf('const MOON_SATS')));
  const cmds = [...ms.matchAll(/cmd: '([^']+)'/g)].map((m) => m[1]).sort(), py = fs.readFileSync(new URL('../sunucu.py', import.meta.url), 'utf8').match(/HZ_TARGETS = \{([^}]*)\}/)[1];
  const pyc = [...py.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
  check(cmds.length === 6 && cmds.join() === [...HZ_TARGETS].sort().join() && cmds.join() === pyc.join(), `Horizons hedef listesi üç yerde aynı (${cmds.join(', ')})`);
  const hz = await call('horizons', '?cmd=499&start=2026-01-01&stop=2026-01-02&step=1h');
  check(hz.status === 400, 'Horizons vekili listede olmayan hedefi reddeder (400)'); }
// fırlatma kataloğu: LL2 (yaklaşan + geçmiş), LL2 alınamazsa RocketLaunch.Live, ikisi de yoksa 503
const la = await call('launches');
check(la.status === 200 && la.j.kod === 'll2' && la.j.yaklasan.length === 5 && la.j.gecmis.length === 3, `launches: LL2, ${la.j.yaklasan.length} yaklaşan (NET'siz kayıt atlandı), ${la.j.gecmis.length} geçmiş`);
check(la.j.yaklasan.every((l, i, a) => !i || a[i - 1].net <= l.net) && la.j.gecmis.every((l, i, a) => !i || a[i - 1].net >= l.net), 'yaklaşan artan, geçmiş azalan sırada');
const lu = Object.fromEntries(la.j.yaklasan.map((l) => [l.id, l])), lp = Object.fromEntries(la.j.gecmis.map((l) => [l.id, l]));
check(lu['u-1'].kesinlik === 'sn' && lu['u-2'].kesinlik === 'sa' && lu['u-3'].kesinlik === 'ay' && lu['u-4'].kesinlik === 'dk' && lu['u-5'].kesinlik === 'ceyrek', 'T-0 kesinliği kimlikten (M = ay, MIN = dakika)');
check(lu['u-1'].durum === 'go' && lu['u-2'].durum === 'tbc' && lu['u-3'].durum === 'tbd' && lu['u-4'].durum === 'bekleme' && lp['p-1'].durum === 'basarisiz' && lp['p-3'].durum === 'kismi', 'durum kodları');
check(lu['u-1'].gorev === 'Starlink Ornek 1' && lu['u-1'].roket === 'Falcon 9 Block 5' && lu['u-1'].rampaId === 16 && lu['u-1'].enlem === 34.632 && lu['u-1'].canli && lu['u-1'].pencere.length === 2, 'görev, roket, rampa, pencere');
check(lu['u-2'].gorev === 'Unknown Payload' && lu['u-2'].yorunge === null && lu['u-3'].yorunge === null && lu['u-5'].rampa === null, 'eksik görev/rampa ve "N/A" yörünge');
check(lp['p-2'].cospar === '2026-246' && lp['p-3'].kesinlik === 'dk', 'COSPAR kodu; kesinliği olmayan geçmiş fırlatma dakika');
const d1 = lu['u-1'].d;
check(d1 && d1.roket.toplam === 644 && d1.roket.tekrar === true && d1.itici[0].seri === 'B1103' && d1.itici[0].ucus === 7 && d1.itici[0].inis.yer === 'OCISLY' && d1.itici[0].inis.mesafe === 574 && !('basari' in d1.itici[0].inis), 'ayrıntı: roket istatistiği, itici, bekleyen iniş');
check(d1.yayin.length === 2 && d1.yayin[0].resmi === true && d1.yayin[0].u.startsWith('https://x.com') && d1.yayin.every((v) => v.u.startsWith('https://')) && Array.from(d1.yayin[1].b).length === 90 && d1.yayin[1].b.endsWith('…'), 'canlı yayın: resmî önce, yalnız https, başlık 90 karakter');
check(Array.from(d1.aciklama).length === 700 && d1.musteri.length === 3 && d1.program[0] === 'Starlink' && d1.olasilik === 80 && d1.sayac.yil === 262 && d1.son.m.startsWith('Now targeting'), 'açıklama kırpılır, müşteri en çok 3, olasılık, sayaçlar, son güncelleme');
check(lp['p-2'].d.itici[0].inis.basari === true && lp['p-1'].d.hata && !lu['u-3'].d.roket, 'geçmiş: iniş başarılı, başarısızlık nedeni; normal kipte boş alanlar atlanır');
check(/s-maxage=1800/.test(la.cc) && /Launch Library 2/.test(decodeURIComponent(la.hk || '')), 'CDN 30 dk, kaynak başlığı');
check(/github\.com\/yazicmert\/LS19/.test(seenUA['ll.thespacedevs.com'] || ''), 'LL2 isteği de iletişim adresli User-Agent taşır');
const fetchOk = globalThis.fetch;
globalThis.fetch = async (url, o) => (String(url).includes('thespacedevs.com') ? new Response('Too Many Requests', { status: 429 }) : fetchOk(url, o));
(await import('../../api/_lib.js')).bellekTemizle();
const lr = await call('launches');
check(lr.status === 200 && lr.j.kod === 'rll' && lr.j.kaynak === 'Data by RocketLaunch.Live' && lr.j.yaklasan.length === 3 && lr.j.gecmis.length === 0 && /s-maxage=600/.test(lr.cc), 'LL2 429 → RocketLaunch.Live (10 dk önbellek)');
const rl = Object.fromEntries(lr.j.yaklasan.map((l) => [l.id, l]));
check(rl['rll-6261'].durum === 'tbd' && rl['rll-6261'].kesinlik === 'dk' && rl['rll-6261'].gorev === 'Ornek Yuk' && rl['rll-6300'].kesinlik === 'ay' && rl['rll-6257'].yer === 'Vandenberg SFB, California, United States', 'RocketLaunch.Live: sonuç yok ≠ başarısız, pencere, tahmini ay, yer');
globalThis.fetch = async (url, o) => (/thespacedevs|rocketlaunch/.test(String(url)) ? new Response('yok', { status: 503 }) : fetchOk(url, o));
(await import('../../api/_lib.js')).bellekTemizle();
const lf = await call('launches'); check(lf.status === 503 && /Fırlatma verisi alınamadı/.test(lf.j.hata), 'iki kaynak da yoksa 503');
globalThis.fetch = fetchOk;
// yerel sunucuyla aynı biçim
const py = execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0,'.'); import sunucu as S; print(json.dumps(S.compact_sbdb([json.load(open('${dir}sb_neo.json'))]), separators=(',',':')))`], { cwd: new URL('..', import.meta.url).pathname, maxBuffer: 1e9 }).toString();
const pyc = JSON.parse(py), jc = neo.j.cols;
let diff = 0;
for (const k of Object.keys(jc)) for (let i = 0; i < jc[k].length; i += 97) { const a = jc[k][i], b = pyc[k][i]; if (!(a === b || (typeof a === 'number' && Math.abs(a - b) <= 1e-9 * Math.abs(a)))) diff++; }
check(diff === 0, `sunucu.py ile aynı sütunlar (fark: ${diff})`);
// fırlatma kataloğu: sunucu.py ile aynı biçim (LL2 ve RocketLaunch.Live)
for (const [kod, a, b] of [['ll2', 'll2_upcoming.json', 'll2_previous.json'], ['rll', 'rll_next.json', null]]) {
  const fx = (f) => JSON.parse(file(f)), up = kod === 'll2' ? fx(a).results : fx(a).result, prev = b ? fx(b).results : [];
  const pyCat = execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0,'.'); import sunucu as S; f=json.load(open('${dir}${a}')); u=f['results'] if '${kod}'=='ll2' else f['result']; p=json.load(open('${dir}${b}'))['results'] if '${b}'!='null' else []; print(json.dumps(S.build_launch_catalog('${kod}',u,p,1)))`],
    { cwd: new URL('..', import.meta.url).pathname }).toString();
  const { buildCatalog } = await import('../js/launchdata.js');
  check(JSON.stringify(JSON.parse(pyCat)) === JSON.stringify(buildCatalog(kod, up, prev, 1)), `fırlatma kataloğu (${kod}): sunucu.py ile aynı`);
}
// sunucu.py sütunlu uydu listesi = api/_lib.js ommColumns (aynı alan sırası ve değerler)
// sunucu.py: tam eşleşme (sondaki satır sonu reddedilir), anahtar başına kilit, istek başına önbellek dosyalarının budanması
{ const r = execFileSync('python3', ['-c', `import json,sys,os,time,tempfile; sys.path.insert(0,'.'); import sunucu as S
d = tempfile.mkdtemp(); S.CACHE = d; old = time.time() - S.CACHE_KEEP_S - 60
for f, t in [('sbdb_a.json', old), ('hz_b.json', old), ('sbdb_c.json', None), ('gp_active.json', old), ('sbdb2_d.json', old), ('gp_cat_900.json', old)]:
    open(os.path.join(d, f), 'w').write('{}')
    if t: os.utime(os.path.join(d, f), (t, t))
n = S.prune_cache()
print(json.dumps({'n': n, 'kalan': sorted(os.listdir(d)), 'nl': S.DES_OK.fullmatch('99942\\n') is None, 'ok': S.DES_OK.fullmatch('2024 XA1') is not None,
  'kilit': S.key_lock('x') is S.key_lock('x') and S.key_lock('x') is not S.key_lock('y'), 'hz': sorted(S.HZ_TARGETS)}))`], { cwd: new URL('..', import.meta.url).pathname }).toString();
  const o = JSON.parse(r);
  check(o.n === 4 && o.kalan.join() === 'gp_active.json,sbdb_c.json' && o.nl && o.ok && o.kilit, `sunucu.py: eski tek cisim/Horizons önbelleği budanır (${o.n} dosya), kaynak önbelleği kalır; tam eşleşme; anahtar başına kilit`); }
const pyCol = execFileSync('python3', ['-c', `import json,sys; sys.path.insert(0,'.'); import sunucu as S; print(json.dumps(S.omm_columns(json.load(open('${dir}gp_active.json'))), separators=(',',':'), ensure_ascii=False))`],
  { cwd: new URL('..', import.meta.url).pathname, maxBuffer: 1e9 }).toString();
const { ommColumns } = await import('../../api/_lib.js');
check(JSON.stringify(JSON.parse(pyCol)) === JSON.stringify(ommColumns(JSON.parse(file('gp_active.json')))), 'sunucu.py omm_columns = api ommColumns');
// sunucu.py tek uydu: kayıt döner, "No GP data found" -> NoRecord (404)
const pyOne = execFileSync('python3', ['-c', `import sys; sys.path.insert(0,'.'); import sunucu as S
S.http_get = lambda u, t=90: b'No GP data found' if 'CATNR=99&' in u else b'[{"NORAD_CAT_ID":5}]'
print(S.fetch_gp_one(5).decode())
try:
    S.fetch_gp_one(99); print('var')
except S.NoRecord:
    print('yok')`], { cwd: new URL('..', import.meta.url).pathname }).toString().trim().split('\n');
check(pyOne[0] === '[{"NORAD_CAT_ID":5}]' && pyOne[1] === 'yok', 'sunucu.py tek uydu: kayıt / kayıt yok');
// JPL istekleri: kimlikli ve iletişim adresli User-Agent, aynı anda tek istek; başka sunucular eski başlıkla, beklemeden
{
  const L = await import('../../api/_lib.js'), real = globalThis.fetch; let jplAct = 0, jplPeak = 0; const seen = [];
  globalThis.fetch = async (url, o) => { const j = L.isJpl(url); if (j) jplPeak = Math.max(jplPeak, ++jplAct); seen.push([url, o.headers['User-Agent']]);
    await new Promise((r) => setTimeout(r, 15)); if (j) jplAct--; return new Response('{"ok":1}'); };
  try { await Promise.all([L.getJson('https://ssd-api.jpl.nasa.gov/sbdb.api?x'), L.getJson('https://ssd.jpl.nasa.gov/api/horizons.api?y'), L.getJson('https://ssd-api.jpl.nasa.gov/sentry.api'), L.getJson('https://celestrak.org/z')]); }
  finally { globalThis.fetch = real; }
  const ua = (h) => seen.filter(([u]) => u.includes(h)).map(([, a]) => a);
  check(jplPeak === 1 && ua('jpl.nasa.gov').length === 3 && ua('jpl.nasa.gov').every((a) => a.includes('Muzaffer Mert <info@lookstar19.org>')) && !ua('celestrak')[0].includes('info@')
    && seen.findIndex(([u]) => u.includes('celestrak')) < 2, 'JPL: kimlikli User-Agent (Muzaffer Mert, info@lookstar19.org), aynı anda tek istek; CelesTrak beklemez');
  const py = execFileSync('python3', ['-c', "import sys; sys.path.insert(0,'.'); import sunucu as S; print(S.JPL_UA['User-Agent'])"], { cwd: new URL('..', import.meta.url).pathname }).toString();
  const gz = fs.readFileSync(new URL('../../site/scripts/gezegenler.mjs', import.meta.url), 'utf8');
  // site: aynı anda gelen üç arama JPL'e sırayla, kimlikli başlıkla gider
  const { al: siteAl } = await import('./site_yukle.js'), SL = await siteAl('lib/sbdb-live.js'); let sAct = 0, sPeak = 0; const sUa = [];
  globalThis.fetch = async (url, o) => { sPeak = Math.max(sPeak, ++sAct); sUa.push(o.headers['User-Agent']); await new Promise((r) => setTimeout(r, 5)); sAct--; return new Response('{"message":"specified object was not found"}'); };
  try { await Promise.all(['apophis', 'bennu', 'ceres'].map((q) => SL.liveFind(q))); } finally { globalThis.fetch = real; }
  check(sPeak === 1 && sUa.length >= 3 && sUa.every((a) => a.includes('Muzaffer Mert <info@lookstar19.org>')), 'site canlı SBDB: eşzamanlı aramalar JPL\'e tek tek, kimlikli başlıkla gider');
  check(py.includes('Muzaffer Mert <info@lookstar19.org>') && /JPL_LOCK/.test(fs.readFileSync(new URL('../sunucu.py', import.meta.url), 'utf8'))
    && /jplT\.push\(await get\(u, f\)\)/.test(gz) && !/Promise\.all\(\[q\(/.test(fs.readFileSync(new URL('../../api/asteroids.js', import.meta.url), 'utf8')),
    'JPL kimliği ve sıra: sunucu.py (kilit), gezegen derlemesi (sırayla), /api/asteroids (sırayla)');
}
console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
