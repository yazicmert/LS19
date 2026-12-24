// Cloudflare işlevleri (deploy/cloudflare/src) ve veri yayımlayıcısı: kaynak kuralları, bayat yedek, hazır kümeler — ağ ve Cache API sahte, saat elle ilerler.
// Gerçek çalışma zamanı (workerd) testleri: deploy/cloudflare/test/run.mjs. Kullanım: cd web && node test/test_cf_uclar.js
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const KOK = process.env.LS19_CF_KOK || new URL('../../', import.meta.url).pathname;                 // başka bir sürümü sınamak için
const al = (p) => import(path.join(KOK, p));
let fail = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? '✓' : '✗ HATA'}  ${ad}${ok ? '' : '  → ' + ek}`); if (!ok) fail++; };
const fx = (f) => JSON.parse(fs.readFileSync(new URL('./fixtures/' + f, import.meta.url)));

// ---- sahte saat, Cache API ve ağ
const gercek = Date.now; let kayma = 0; Date.now = () => gercek() + kayma;
const ilerle = (s) => { kayma += s * 1000; };
const depo = new Map();
globalThis.caches = { default: {
  async match(r) { const k = depo.get(r.url); return k && Date.now() < k.bitis ? new Response(k.buf, { headers: k.h }) : undefined; },
  async put(r, y) { const buf = await y.arrayBuffer(), h = Object.fromEntries(y.headers); depo.set(r.url, { buf, h, bitis: Date.now() + 1000 * +/max-age=(\d+)/.exec(h['cache-control'])[1] }); },
} };
let ag = [], yanit = () => null;
const J = (o, s = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (u, o = {}) => { const url = new URL(u), k = { host: url.host, yol: url.pathname + url.search, auth: new Headers(o.headers).get('authorization'), redirect: o.redirect }; ag.push(k); const r = await yanit(k, url); if (!r) return J('yok', 404); return r; };
const uyu = (ms) => new Promise((z) => setTimeout(z, ms));

const { yonlendir } = await al('deploy/cloudflare/src/yonlendir.js'), O = await al('deploy/cloudflare/src/onbellek.js'), Y = await al('deploy/cloudflare/veri/yayimla.mjs'), OR = await al('api/_ortak.js');
const TOKEN = 'deneme-jeton-0123456789';
const iste = async (yol, env = {}) => {
  const bek = [], r = await yonlendir({ request: new Request('https://ls19.example' + yol), env: { LS19_VERI_TOKEN: TOKEN, ...env }, waitUntil: (p) => bek.push(p) });
  let buf = Buffer.from(await r.arrayBuffer()); await Promise.all(bek); await uyu(5);
  if (r.headers.get('content-encoding') === 'gzip' && buf[0] === 0x1f) buf = zlib.gunzipSync(buf);
  return { s: r.status, h: r.headers, j: (() => { try { return JSON.parse(buf); } catch (e) { return null; } })() };
};
const say = (host) => ag.filter((k) => k.host === host).length;
const temiz = () => { depo.clear(); O.bellekTemizle(); ag = []; };

// ---------------------------------------------------------------- CelesTrak: 2 saat kuralı ve arıza kaydı
{
  const GP = fx('gp_active.json'), liste = Array.isArray(GP) ? GP.slice(0, 50) : [{ NORAD_CAT_ID: 1, OBJECT_NAME: 'X', EPOCH: '2026-01-01' }];
  let kopya = 200, ct = 200;
  yanit = (k) => (k.host === 'raw.githubusercontent.com' ? (k.yol.endsWith('meta.json') ? J({ t: Date.now(), indirme: {} }, kopya) : J(liste, kopya)) : k.host === 'celestrak.org' ? J(liste, ct) : null);
  temiz();
  const a = await iste('/api/gp?group=active');
  check('kopya: jetonlu istek yönlendirmeyi izlemez, yalnız raw.githubusercontent.com\'a gider', a.s === 200 && ag.length >= 2 && ag.every((k) => k.host === 'raw.githubusercontent.com' && k.auth === 'token ' + TOKEN && k.redirect === 'manual'), JSON.stringify(ag));
  kopya = 429; ilerle(31 * 60); ag = [];
  const b = await iste('/api/gp?group=active');
  check('kopya 429, eldeki veri 31 dakikalık: CelesTrak sorulmaz (2 saat kuralı), eldeki bayat işaretiyle sunulur', b.s === 200 && b.h.get('x-ls19-bayat') === '1' && b.j.length === liste.length && say('celestrak.org') === 0, `durum ${b.s}, CelesTrak ${say('celestrak.org')} istek`);
  ilerle(100 * 60); ct = 522; ag = [];
  const c = await iste('/api/gp?group=active');
  check('veri 2 saatten eski ve kopya düşük: CelesTrak bir kez sorulur; o da düşükse bayat veri', c.s === 200 && c.h.get('x-ls19-bayat') === '1' && say('celestrak.org') === 1, `durum ${c.s}, CelesTrak ${say('celestrak.org')} istek`);
  ag = [];
  for (let i = 0; i < 25; i++) { ilerle(65); await iste('/api/gp?group=active'); }
  check('CelesTrak arızası kaydı: 27 dakika boyunca kopya her dakika yeniden denenir, CelesTrak hiç sorulmaz', say('celestrak.org') === 0 && say('raw.githubusercontent.com') >= 25, `CelesTrak ${say('celestrak.org')}, kopya ${say('raw.githubusercontent.com')} istek`);
  kopya = 200; ilerle(65);
  const d = await iste('/api/gp?group=active');
  check('kopya düzelince taze veri hemen gelir', d.s === 200 && d.h.get('x-ls19-bayat') === null && /kopya/.test(decodeURIComponent(d.h.get('x-ls19-kaynak'))));
  // verinin anı (X-LS19-T): kopyanın kendi indirme anı; önbellekten sunulunca değişmez, bilinmiyorsa hiç yazılmaz. Eski X-LS19-Yas (donmuş yaş) yok
  { const T0 = Date.now() - 3600e3; let meta = 200; const once = yanit; yanit = (k, u) => (k.yol.endsWith('meta.json') ? J({ t: T0, indirme: {} }, meta) : once(k, u)); temiz();
    const x = await iste('/api/gp?group=active'); ilerle(600); const y = await iste('/api/gp?group=active'); meta = 500; temiz(); const z = await iste('/api/gp?group=active'); yanit = once;
    check('verinin anı: kopyanın indirildiği an, önbellekten de aynı; bilinmiyorsa başlık yok (taze denmez)', x.h.get('x-ls19-t') === String(T0) && y.h.get('x-ls19-t') === String(T0) && y.h.get('x-ls19-yas') === null && z.s === 200 && z.h.get('x-ls19-t') === null, [x, y, z].map((q) => q.h.get('x-ls19-t')).join()); }
  // hazır küme yokken Sentry JPL'den canlı gelir: boş ya da kesik liste sunulmaz ve saklanmaz; nedeni ayrı alanda
  { const once = yanit; for (const [ad, g] of [['boş', { count: 0, data: [] }], ['kesik', { count: '1900', data: [{ des: 'x' }] }]]) {
    yanit = (k) => (k.host === 'ssd-api.jpl.nasa.gov' ? J(g) : null); temiz(); const s = await iste('/api/sentry');
    check(`Sentry ${ad}: 503, önbelleğe girmez, iletide teknik ayrıntı yok`, s.s === 503 && s.h.get('cache-control') === 'no-store' && s.j.hata === 'Sentry verisi alınamadı' && /eksik yanıt/.test(s.j.ayrinti), JSON.stringify([s.s, s.j]).slice(0, 200)); } yanit = once; }
  // 403 bütün veri merkezinde geçerli: yalıtım belleği silinse de (yeni yalıtım) Cache API'deki kayıt tutar
  temiz(); ct = 403;
  await iste('/api/gp?catnr=25544'); O.bellekTemizle(); const n1 = say('celestrak.org');
  const e = await iste('/api/gp?catnr=20580');
  check('CelesTrak 403: aynı veri merkezindeki başka yalıtım başka uyduyu da sormaz', n1 === 1 && say('celestrak.org') === 1 && e.s === 503, `${n1} → ${say('celestrak.org')}`);
}

// ---------------------------------------------------------------- fırlatmalar: LL2 kataloğu eskiyken karma takvim
const paket = (ad, govde, t, kaynak) => { const gz = zlib.gzipSync(JSON.stringify(govde)), sha = crypto.createHash('sha256').update(gz).digest('hex'); return { gz, d: { dosya: `${ad}-${sha.slice(0, 12)}.json.gz`, bayt: gz.length, sha256: sha, t, n: 50, kaynak } }; };
{
  const L = await al('web/js/launchdata.js'), rll = fx('rll_next.json'), G = 86400e3;
  const rllKat = L.buildCatalog('rll', rll.result, []), sonNet = Math.max(...rllKat.yaklasan.map((l) => l.net));
  const kayit = (i, net, ek = {}) => ({ id: 'x' + i, gorev: 'Görev ' + i, roket: 'R', durum: 'go', net, kesinlik: 'dk', cospar: null, ...ek });
  const ll2 = (t) => ({ kod: 'll2', kaynak: L.CREDITS.ll2.t, t, yaklasan: [kayit(0, sonNet - G), kayit(1, sonNet + G, { gorev: rllKat.yaklasan[0].gorev.toUpperCase() }), ...Array.from({ length: 28 }, (_, i) => kayit(i + 2, sonNet + (i + 2) * G))],
    gecmis: Array.from({ length: 20 }, (_, i) => kayit('g' + i, t - (i + 1) * G, { durum: 'basarili' })) });
  let p, rllDurum = 200;
  const kur = (yasSa) => { temiz(); p = paket('launches', ll2(Date.now() - yasSa * 3600e3), Date.now() - yasSa * 3600e3, L.CREDITS.ll2.t); };
  yanit = (k) => (k.yol.endsWith('manifest.json') ? J({ surum: 1, dosyalar: { launches: p.d } }) : k.yol.endsWith(p.d.dosya) ? new Response(p.gz) : k.host === 'fdo.rocketlaunch.live' ? J(rll, rllDurum) : null);
  kur(5); const a = await iste('/api/launches');
  check('5 saatlik LL2 kataloğu olduğu gibi sunulur, yedek sorulmaz', a.j.kod === 'll2' && a.j.yaklasan.length === 30 && say('fdo.rocketlaunch.live') === 0);
  kur(9); const b = await iste('/api/launches'), adlar = b.j.yaklasan.map((l) => l.gorev.toLowerCase());
  check('9 saatlik katalog (GitHub zamanlamayı atladı): takvim 5 kayda düşmez — sonraki 5 yedekten, gerisi ve son 20 fırlatma eldekinden', b.s === 200 && b.j.kod === 'rll' && b.j.yaklasan.length === rllKat.yaklasan.length + 28 && b.j.gecmis.length === 20,
    `kod ${b.j.kod}, yaklaşan ${b.j.yaklasan.length}, geçmiş ${b.j.gecmis.length}`);
  check('karma takvim: aynı görev iki kez yok, zaman sırasında, iki kaynağın adı da var', new Set(adlar).size === adlar.length && b.j.yaklasan.every((l, i, d) => !i || i < rllKat.yaklasan.length || l.net >= d[i - 1].net) && /RocketLaunch/.test(b.j.kaynak) && /Space Devs/.test(b.j.kaynak), b.j.kaynak);
  check('karma takvim: LL2 bölümünün gerçek anı gider (ll2T), kaynak başına yaş yazılır', Math.abs(Date.now() - b.j.ll2T - 9 * 3600e3) < 5000 && Math.abs(Date.now() - b.j.t) < 5000 && L.enEskiT(b.j) === b.j.ll2T && L.kaynakT(b.j, L.CREDITS.ll2) === b.j.ll2T && L.kaynakT(b.j, L.CREDITS.rll) === b.j.t && L.kaynakT(b.j, L.CREDITS.ll2, true) === b.j.ll2T);
  ag = []; const b2 = await iste('/api/launches');
  check('karma takvim önbellekten gelir (yedek 10 dakikada bir sorulur)', b2.j.yaklasan.length === b.j.yaklasan.length && say('fdo.rocketlaunch.live') === 0);
  kur(9); rllDurum = 500; const c = await iste('/api/launches');
  check('yedek de düşükse eldeki LL2 kataloğu sunulur', c.s === 200 && c.j.kod === 'll2' && c.j.yaklasan.length === 30, `durum ${c.s}`);
  rllDurum = 200; kur(4 * 24); const e = await iste('/api/launches');
  check('4 günlük katalog kullanılmaz: yalnız yedek', e.j.kod === 'rll' && e.j.yaklasan.length === rllKat.yaklasan.length && e.j.gecmis.length === 0);
  check('Launch Library 2 işlevden hiç sorulmaz', say('ll.thespacedevs.com') === 0);
}

// ---------------------------------------------------------------- Horizons: günün ortak sorgusu hazır kümeden
if (OR.horizonsHazirAd) {
  const isler = Y.horizonsIsleri(), h = isler.find((x) => x.cmd === 'THEMIS-B'), govde = { cmd: h.cmd, ad: 'THEMIS-B', satirlar: [[1, 1, 1, 1, 1, 1, 1]] }, p = paket(h.ad, govde, Date.now(), 'JPL Horizons');
  yanit = (k) => (k.yol.endsWith('manifest.json') ? J({ surum: 1, dosyalar: { [h.ad]: p.d } }) : k.yol.endsWith(p.d.dosya) ? new Response(p.gz) : k.host === 'ssd.jpl.nasa.gov' ? J({ result: 'Target body name: X    \n$$SOE\n2461000.5, A.D., 1,2,3,4,5,6,\n$$EOE' }) : null);
  temiz();
  const u = (cmd, a, b) => `/api/horizons?${new URLSearchParams({ cmd, start: a, stop: b, step: '10m' })}`;
  const a = await iste(u(h.cmd, h.start, h.stop)); check('Horizons: günün sorgusu hazır kümeden, JPL sorulmaz', a.s === 200 && a.j.ad === 'THEMIS-B' && a.h.get('x-ls19-hazir') === '1' && say('ssd.jpl.nasa.gov') === 0, `durum ${a.s}, JPL ${say('ssd.jpl.nasa.gov')}`);
  const b = await iste(u('-85', h.start, h.stop)), c = await iste(u(h.cmd, '2025-01-01', '2025-01-02'));
  check('Horizons: hazır kümede olmayan araç ya da tarih canlı sorulur', b.s === 200 && c.s === 200 && say('ssd.jpl.nasa.gov') === 2);
  check('Horizons kümesinin adları: 2 gün × 6 araç, benzersiz ve dosya adı kuralına uygun', isler.length === 12 && new Set(isler.map((x) => x.ad)).size === 12 && isler.every((x) => /^[a-z0-9_]+$/.test(x.ad)));
  check('Horizons: yarım tablo ($$EOE yok) hata sayılır', !!OR.horizonsParse('-85', 'x\n$$SOE\n2461000.5, A.D., 1,2,3,4,5,6,\n2461000.6, A.D., 1,2').err);
} else check('Horizons hazır kümesi yok', false);

// ---------------------------------------------------------------- yayımlayıcı: yarım kaynak iyi verinin üstüne yazılmaz
{
  const cikti = fs.mkdtempSync(path.join(os.tmpdir(), 'ls19-cf-')), sus = { log: () => {} };
  const neo = fx('sb_neo.json'), sen = fx('sentry.json'), up = fx('ll2_upcoming.json'), prev = fx('ll2_previous.json');
  let kesik = 1, dilim = null, ll2 = 'ok', eskiGz = null; const jpl = { acik: 0, enCok: 0, n: 0 };
  yanit = async (k) => {
    if (/jpl\.nasa\.gov$/.test(k.host)) { jpl.n++; jpl.enCok = Math.max(jpl.enCok, ++jpl.acik); await uyu(2); jpl.acik--; }
    if (k.yol.startsWith('/sbdb_query')) { const data = dilim ? neo.data.slice(0, dilim) : neo.data; return J({ ...neo, data: data.slice(0, Math.ceil(data.length * kesik)), count: data.length }); }
    if (k.yol.startsWith('/sentry')) return J({ ...sen, data: sen.data.slice(0, Math.ceil(sen.data.length * kesik)) });
    if (k.host === 'ssd.jpl.nasa.gov') return J({ result: 'Target body name: X    \n$$SOE\n2461000.5, A.D., 1,2,3,4,5,6,\n$$EOE' });
    if (k.host === 'll.thespacedevs.com') return ll2 === 'yok' || (ll2 === 'yarim' && k.yol.includes('/previous/')) ? J('x', 403) : J(k.yol.includes('/previous/') ? prev : up);
    if (k.host === 'fdo.rocketlaunch.live') return J(fx('rll_next.json'));
    if (eskiGz && k.yol.endsWith('.json.gz')) return new Response(eskiGz);
    return null;
  };
  const r0 = await Y.yayimla(cikti, { kumeler: ['launches', 'sentry', 'asteroids_neo'], ...sus }), M0 = r0.manifest;
  check('yayımlayıcı: tam yanıtlar yayımlanır', r0.yeni.length === 3, JSON.stringify(r0.eksik));
  kesik = 0.5; const r1 = await Y.yayimla(cikti, { kumeler: ['sentry', 'asteroids_neo'], onceki: M0, ...sus });
  check('yarım JPL yanıtı (kayıtların yarısı, count tam): önceki kümeler korunur', r1.korunan.length === 2 && r1.manifest.dosyalar.asteroids_neo.n === M0.dosyalar.asteroids_neo.n, `NEO ${M0.dosyalar.asteroids_neo.n} → ${r1.manifest.dosyalar.asteroids_neo.n}, Sentry ${M0.dosyalar.sentry.n} → ${r1.manifest.dosyalar.sentry.n}`);
  kesik = 1; dilim = 400; const r2 = await Y.yayimla(cikti, { kumeler: ['asteroids_neo'], onceki: M0, ...sus });
  check('count tutsa da üçte bir küçülen küme yazılmaz', r2.korunan.length === 1);
  ilerle(11 * 86400); const r3 = await Y.yayimla(cikti, { kumeler: ['asteroids_neo'], onceki: M0, ...sus });
  check('küçülme 10 günden uzun sürerse kabul edilir (yayın kilitlenmez)', r3.yeni.length === 1); dilim = null;

  const M = { surum: 1, dosyalar: { launches: { ...M0.dosyalar.launches, t: Date.now() - 5 * 3600e3 } } };
  ll2 = 'yok'; const r4 = await Y.yayimla(cikti, { kumeler: ['launches'], onceki: M, ...sus });
  check('LL2 reddetti, yayındaki katalog 5 saatlik: 5 kayıtlık yedek onun yerine yazılmaz', r4.korunan.length === 1 && /Launch Library/.test(r4.manifest.dosyalar.launches.kaynak), r4.manifest.dosyalar.launches.kaynak);
  ll2 = 'yarim'; eskiGz = fs.readFileSync(path.join(cikti, M0.dosyalar.launches.dosya)); const r5 = await Y.yayimla(cikti, { kumeler: ['launches'], onceki: M, ...sus });
  const k5 = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(cikti, r5.manifest.dosyalar.launches.dosya))));
  check('LL2\'nin yalnız geçmiş listesi gelmedi: yaklaşanlar yeni, geçmiş yayındaki katalogdan', r5.yeni.length === 1 && k5.kod === 'll2' && k5.gecmis.length > 0, `geçmiş ${k5.gecmis.length}`);
  ll2 = 'ok';

  if (Y.vadesiGelen) {
    const t = Date.now(), d = Object.fromEntries([...Y.KUMELER, ...Y.horizonsIsleri(t).map((h) => h.ad)].map((ad) => [ad, { t: t - 3600e3 }]));
    check('süresi gelenler: hepsi tazeyse yalnız fırlatmalar', Y.vadesiGelen({ dosyalar: d }, t).join() === 'launches');
    check('süresi gelenler: 21 saatlik NEO yenilenir (GitHub günlük zamanlamayı atlasa da)', Y.vadesiGelen({ dosyalar: { ...d, asteroids_neo: { t: t - 21 * 3600e3 } } }, t).join() === 'launches,asteroids_neo');
    check('süresi gelenler: gün dönünce yarının Horizons kümeleri', Y.vadesiGelen({ dosyalar: d }, t + 86400e3).includes('horizons'));
    jpl.n = jpl.enCok = 0; const r6 = await Y.yayimla(cikti, { kumeler: ['horizons'], onceki: { surum: 1, dosyalar: { hz_eski_20200101: { dosya: 'x', t: 1 }, sentry: M0.dosyalar.sentry } }, ...sus });
    check('Horizons kümeleri: 12 sorgu JPL\'e tek tek gider, günü geçen küme düşer, ötekiler kalır', r6.yeni.length === 12 && jpl.n === 12 && jpl.enCok === 1 && !r6.manifest.dosyalar.hz_eski_20200101 && !!r6.manifest.dosyalar.sentry, JSON.stringify([r6.yeni.length, jpl]));
  } else check('süresi gelen kümeler yok', false);
  fs.rmSync(cikti, { recursive: true, force: true });
}
{
  const N = await al('tools/neo_epok.mjs');
  const d = (n, c) => ({ fields: 'pdes,epoch,a,e,i,om,w,ma,moid,condition_code'.split(','), data: new Array(n).fill(['x']), count: c });
  check('neo_epok: yarım ya da biçimsiz SBDB yanıtı ve yarıdan çok küçülen sonuç dosyaya yazılmaz', !!N.yanitSorunu && !N.yanitSorunu(d(43000, 43000)) && !N.yanitSorunu(d(43000)) && !!N.yanitSorunu(d(43000, 43497)) && !!N.yanitSorunu(d(500, 500)) && !!N.yanitSorunu({ message: 'x' })
    && !!N.sonucSorunu(4000, { n: 12000 }) && !N.sonucSorunu(11000, { n: 12000 }) && !N.sonucSorunu(10, null));
}
Date.now = gercek;
console.log(fail ? `\n${fail} HATA` : '\nTAMAM: Cloudflare uçları ve veri yayımlayıcısı');
process.exit(fail ? 1 : 0);
