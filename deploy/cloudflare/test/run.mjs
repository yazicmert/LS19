// LS19 Cloudflare Pages — yerel bütünleşme testleri. GERÇEK Workers çalışma zamanında (workerd, `wrangler pages dev`) koşar; dış kaynaklar
// sahte sunucudan (sahte-kaynak.mjs, web/test/fixtures'daki gerçek yanıtlar). İnternet ve Cloudflare hesabı gerekmez.
//
//   cd deploy/cloudflare/test && npm ci && node run.mjs [--tarayici]      (--tarayici: Chromium; yolu CHROME=/yol/chrome ile verilebilir)
//   (önce: node deploy/cloudflare/build.mjs → dist/)
//
// Bölümler: 1) Node birim (önbellek bayat yedeği, arşiv kuralları, derleme denetimi)  2) yayımlayıcı (veri/yayimla.mjs) → sahte "cf-veri"
// 3) workerd: durağan dosyalar (MIME, önbellek, güvenlik başlıkları, 404, gizli dosyalar), API uyumluluğu, doğrulama, önbellek, istek birleştirme,
//    JPL sırası, kaynak hataları, sır yalıtımı, R2 arşivi  4) ölçüm: workerd süreç CPU'su / istek, bellek  5) --tarayici: başsız Chromium.
// Sonuç: ../.cikti/test-sonuc.json. YEREL ölçümdür: gerçek Cloudflare'deki CPU süresi Pages panosundan (Functions → Metrics) okunmalıdır.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { sahteKaynak, etkinListe } from './sahte-kaynak.mjs';
import { kopanIstemci } from './kopan-istemci.mjs';

const BURASI = path.dirname(fileURLToPath(import.meta.url)), CF = path.resolve(BURASI, '..'), ROOT = path.resolve(CF, '..', '..');
const arg = process.argv.slice(2), TARAYICI = arg.includes('--tarayici');
const TOKEN = 'tok_deneme_' + Math.random().toString(36).slice(2) + '_gizli';
const sonuc = { tarih: new Date().toISOString(), ortam: { node: process.version, platform: `${os.platform()} ${os.arch()}`, cpu: (os.cpus()[0] || {}).model }, testler: [], olcum: {} };
let hata = 0;
const check = (ad, ok, ayrinti = '') => { sonuc.testler.push({ ad, ok: !!ok, ayrinti: String(ayrinti).slice(0, 300) }); if (!ok) hata++; console.log(`  ${ok ? '✓' : '✗'} ${ad}${!ok && ayrinti ? ' — ' + String(ayrinti).slice(0, 300) : ''}`); };
const bolum = (t) => console.log('\n' + t);
const bekle = (ms) => new Promise((z) => setTimeout(z, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ls19-cf-'));

// ================================================================= 1) Node birim
bolum('1) Node birim testleri');
{
  const O = await import('../src/onbellek.js');
  let simdi = 1e12; const gercek = Date.now; Date.now = () => simdi;
  try {
    let n = 0, dusur = false;
    const loader = async () => { n++; if (dusur) throw new Error('kaynak düştü'); return { buf: new TextEncoder().encode('v' + n).buffer, meta: {} }; };
    const ctx = { host: 'x', waitUntil: null }, al = () => O.onbellekli(ctx, { key: 'k', ttl: 60, stale: 3600, loader });
    const a = await al(), b = await al();
    simdi += 61e3; dusur = true; const c = await al();
    simdi += 3600e3; let d = null; try { await al(); } catch (e) { d = e; }
    check('önbellek: taze kayıt bellekten; süresi dolunca kaynak düşerse bayat kayıt döner; bayatlık sınırı aşılınca hata', a.katman === 'kaynak' && b.katman === 'bellek' && c.katman === 'bayat' && d && n === 3, JSON.stringify([a.katman, b.katman, c.katman, !!d, n]));
    O.bellekTemizle(); n = 0; dusur = false;
    const [p1, p2, p3] = await Promise.all([al(), al(), al()]);
    check('önbellek: eşzamanlı aynı anahtar tek kaynak isteği (istek birleştirme)', n === 1 && p1.entry === p2.entry && p2.entry === p3.entry, 'kaynak isteği ' + n);
    O.bellekTemizle();
    for (let i = 0; i < 8; i++) await O.onbellekli(ctx, { key: 'b' + i, ttl: 60, loader: async () => ({ buf: new ArrayBuffer(6 * 1048576), meta: {} }) });
    check('önbellek: bellek bayt sınırı (LRU, 32 MiB) aşılmaz, en yeni kayıtlar kalır', O.bellekDurumu().bayt <= O.MEM_MAX && O.bellekDurumu().kayit === 5, JSON.stringify(O.bellekDurumu()));
    O.bellekTemizle();
  } finally { Date.now = gercek; }

  const A = await import('../src/arsiv.js'), { SART_SURUM } = await import('../../../web/js/usersart.js');
  const onay = JSON.stringify({ surum: SART_SURUM, onay: 1 });
  const k1 = A.yuklemeKurallari('arsiv/0123456789abcdef/model.stl', { onay, tur: 'model/stl', uzunluk: '1000' });
  check('arşiv kuralları: geçerli model → rastgele sonekli anahtar, tür uzantıdan', !k1.hata && /^arsiv\/0123456789abcdef\/model-[0-9a-z]{16}\.stl$/.test(k1.anahtar) && A.OKUMA_YOL.test(k1.anahtar) && k1.tur === 'model/stl', JSON.stringify(k1));
  const kotu = [
    ['arsiv/0123456789abcdef/../x.stl', { onay, tur: 'model/stl', uzunluk: '10' }, 'yol'],
    ['arsiv/0123456789abcdef/model.exe', { onay, tur: 'model/stl', uzunluk: '10' }, 'yol'],
    ['arsiv/0123456789abcdef/model.stl', { onay: JSON.stringify({ surum: 'eski', onay: 1 }), tur: 'model/stl', uzunluk: '10' }, 'onay'],
    ['arsiv/0123456789abcdef/model.stl', { onay, tur: 'text/html', uzunluk: '10' }, 'tur'],
    ['arsiv/0123456789abcdef/model.stl', { onay, tur: 'model/stl', uzunluk: null }, 'boy-gerekli'],
    ['arsiv/0123456789abcdef/model.stl', { onay, tur: 'model/stl', uzunluk: String(40e6 + 1) }, 'cok-buyuk'],
    ['arsiv/0123456789abcdef/meta.json', { onay, tur: 'application/json', uzunluk: String(64e3 + 1) }, 'cok-buyuk'],
  ];
  const ks = kotu.map(([y, o, bek]) => [A.yuklemeKurallari(y, o).hata, bek]);
  check('arşiv kuralları: yol, uzantı, eski şart, tür, eksik/aşırı boy reddedilir', ks.every(([a, b]) => a === b), JSON.stringify(ks));
  check('arşiv kotaları: tanımsız/boş değişken varsayılana düşer (0 olmaz); geçersiz değer de', JSON.stringify(A.kotalar({})) === JSON.stringify(A.KOTA_VARSAYILAN) && A.kotalar({ LS19_ARSIV_GUNLUK_ADET: ' ' }).gunAdet === A.KOTA_VARSAYILAN.gunAdet && A.kotalar({ LS19_ARSIV_GUNLUK_ADET: 'x' }).gunAdet === A.KOTA_VARSAYILAN.gunAdet && A.kotalar({ LS19_ARSIV_GUNLUK_ADET: '3' }).gunAdet === 3);
  check('arşiv okuma yolu: yalnız rastgele sonekli model dosyaları (kayıtlar ve yol oyunları değil)', !A.OKUMA_YOL.test('arsiv/0123456789abcdef/meta-abcdefghijklmnop.json') && !A.OKUMA_YOL.test('arsiv/0123456789abcdef/model.stl') && !A.OKUMA_YOL.test('../arsiv/0123456789abcdef/model-abcdefghijklmnop.stl'));

  {                                                                                    // R2: aynı nesneye saniyede ikinci yazma istisna atar
    let v = null, son = 0; const depo = { get: async () => v && { etag: v.e, json: async () => JSON.parse(v.s) },
      put: async (k, s) => { if (Date.now() - son < 1000) throw new Error('10058: rate limited'); son = Date.now(); v = { s, e: String(son) }; return {}; } };
    const kt = A.kotalar({}), r = []; try { r.push(await A.kotaAyir(depo, kt, 10), await A.kotaAyir(depo, kt, 5)); } catch (e) { r.push(String(e)); }
    check('arşiv kotası: R2 yazma sınırına takılan sayaç yeniden denenir, iki ayırma da sayılır', r[0] === true && r[1] === true && JSON.parse(v.s).bayt === 15, JSON.stringify(r));
  }

  const B = await import('../build.mjs');
  check('derleme: dışarıda bırakılanlar (testler, Python, başlatıcılar, çekirdekler, önbellek, gizli dosyalar)',
    ['test/test_api.js', 'sunucu.py', '__pycache__/x.pyc', 'baslat.bat', 'data/de440s.bsp', 'data/moon_pa_de440_200625.bpc', 'data/cache/gp.json', '.env', 'package.json', 'BENIOKU.md'].every(B.disarida)
    && !['index.html', 'js/app.js', 'lib/occt/occt-import-js.wasm', 'data/eph/v1/y207.bin', 'lib/clarabel/LICENSE'].some(B.disarida));
  check('derleme: _routes.json yalnız /api/* (durağan /api/yapilandirma hariç)', JSON.stringify(B.ROUTES.include) === '["/api/*"]' && B.ROUTES.exclude.includes('/api/yapilandirma'));
  const dist = B.DIST;
  if (!fs.existsSync(path.join(dist, 'index.html'))) { console.log('  dist/ yok: önce node deploy/cloudflare/build.mjs'); process.exit(2); }
  const dn = B.denetle(dist, { env: { LS19_VERI_TOKEN: TOKEN }, log: () => {} });
  check('derleme denetimi: dist geçerli (25 MiB, 20.000 dosya, SHA-256, sır taraması)', dn.hatalar.length === 0, dn.hatalar.join('; '));
  sonuc.olcum.dist = { dosya: dn.dosyalar.length, bayt: dn.dosyalar.reduce((a, d) => a + d.bayt, 0), enBuyuk: Math.max(...dn.dosyalar.map((d) => d.bayt)), varlikSha: dn.varlik, headersKural: dn.kuralSayisi };
  // sır taraması gerçekten yakalıyor mu: geçici bir kopyaya jeton yaz
  const t2 = path.join(tmp, 'sirli'); fs.mkdirSync(path.join(t2, 'js'), { recursive: true }); fs.writeFileSync(path.join(t2, 'js', 'x.js'), `const k = "${TOKEN}";`);
  const dn2 = B.denetle(t2, { env: { LS19_VERI_TOKEN: TOKEN }, log: () => {} });
  check('derleme denetimi: dosyaya sızmış jeton derlemeyi durdurur', dn2.hatalar.some((h) => h.includes('sır benzeri')), dn2.hatalar.join('; '));
}

// ================================================================= 2) sahte kaynak + yayımlayıcı
bolum('2) Veri yayımlayıcı (deploy/cloudflare/veri/yayimla.mjs) → sahte cf-veri');
const cfv = path.join(tmp, 'cf-veri'); fs.mkdirSync(cfv);
const cfvKlasor = cfv;
const sk = await sahteKaynak({ token: TOKEN, cfVeriKlasor: cfv });
process.env.LS19_TEST_UPSTREAM = sk.url;
{
  const Y = await import('../veri/yayimla.mjs');
  const t0 = Date.now(), r = await Y.yayimla(cfv, { log: () => {} });
  const m = r.manifest, jplIstek = sk.kayit.filter((k) => /jpl/.test(k.host));
  check('yayımlayıcı: dört küme üretildi, manifest geçerli', r.yeni.length === 4 && m.surum === 1 && Object.values(m.dosyalar).every((d) => fs.existsSync(path.join(cfv, d.dosya)) && fs.statSync(path.join(cfv, d.dosya)).size === d.bayt), JSON.stringify(r.yeni));
  check('yayımlayıcı: JPL istekleri sırayla (aynı anda en çok 1) ve kimlikli User-Agent', sk.jplEnCok() === 1 && jplIstek.length === 4 && jplIstek.every((k) => /info@lookstar19\.org/.test(k.ua)), `en çok ${sk.jplEnCok()}, ${jplIstek.length} istek`);
  const neo = JSON.parse(gunzipSync(fs.readFileSync(path.join(cfv, m.dosyalar.asteroids_neo.dosya))));
  const V = await import('../../../api/_ortak.js');
  const ref = V.compactSbdb([JSON.parse(fs.readFileSync(path.join(ROOT, 'web/test/fixtures/sb_neo.json')))]);
  check('yayımlayıcı: asteroit kümesi Vercel/yerel dönüşümüyle bayt bayt aynı sütunlar', JSON.stringify(neo.cols) === JSON.stringify(ref) && neo.set === 'neo' && neo.kaynak === 'JPL SBDB');
  // bir küme düşerse önceki kayıt korunur
  sk.durum.jpl = 'fail'; sk.durum.ll2 = 'fail'; sk.durum.rll = 'fail';
  const r2 = await Y.yayimla(path.join(tmp, 'cf2'), { onceki: m, kumeler: ['sentry', 'launches'], log: () => {} });
  check('yayımlayıcı: kaynak düşünce önceki kayıt korunur (bayat ama geçerli), yeni dosya yazılmaz', r2.korunan.length === 2 && r2.manifest.dosyalar.sentry.dosya === m.dosyalar.sentry.dosya, JSON.stringify(r2));
  sk.durum.jpl = 'ok'; sk.durum.ll2 = 'ok'; sk.durum.rll = 'ok';
  // GitHub zamanlanmış işi saatlerce atlayabilir: fırlatma kataloğu 5 saatlikmiş gibi sunulur, uç yine LL2 kataloğunu vermelidir (aşağıda)
  const mf = path.join(cfv, 'manifest.json'), my = JSON.parse(fs.readFileSync(mf)); my.dosyalar.launches.t -= 5 * 3600e3; fs.writeFileSync(mf, JSON.stringify(my));
  sonuc.olcum.yayimlayici = { sure_ms: Date.now() - t0, dosyalar: Object.fromEntries(Object.entries(m.dosyalar).map(([k, d]) => [k, { gzip: d.bayt, ham: d.ham, n: d.n }])) };
}

// ================================================================= 3) workerd (wrangler pages dev)
bolum('3a) İstemcisi kopan istek (doğrudan workerd)');
await kopanIstemci(check, tmp);

bolum('3) Workers çalışma zamanı (wrangler pages dev, workerd)');
const PORT = 8790 + Math.floor(Math.random() * 100), B = `http://127.0.0.1:${PORT}`;
const wlog = [];
const wr = spawn(path.join(BURASI, 'node_modules', '.bin', 'wrangler'), ['pages', 'dev', '--port', String(PORT), '--ip', '127.0.0.1',
  '--binding', `LS19_TEST_UPSTREAM=${sk.url}`, '--binding', `LS19_VERI_TOKEN=${TOKEN}`, '--binding', 'LS19_ARSIV=1', '--binding', 'LS19_ARSIV_GUNLUK_ADET=4',
  '--r2', 'ARSIV', '--persist-to', path.join(tmp, 'wr'), '--log-level', 'info'], { cwd: CF, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1', NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
wr.stdout.on('data', (d) => wlog.push(String(d))); wr.stderr.on('data', (d) => wlog.push(String(d)));
const kapat = async () => { try { wr.kill('SIGTERM'); } catch (e) { /* */ } await bekle(500); await sk.kapat(); };
process.on('exit', () => { try { wr.kill('SIGKILL'); } catch (e) { /* */ } });
let hazir = false;
for (let i = 0; i < 90 && !hazir; i++) { await bekle(1000); try { hazir = (await fetch(B + '/')).ok; } catch (e) { hazir = false; } }
if (!hazir) { console.log(wlog.join('').slice(-3000)); await kapat(); process.exit(1); }
const get = async (p, o = {}) => { const r = await fetch(B + p, o); const buf = Buffer.from(await r.arrayBuffer()); return { r, buf, text: () => buf.toString('utf8'), json: () => JSON.parse(buf.toString('utf8')) }; };
const kontrol = async (q) => (await fetch(sk.url + '__kontrol?' + q)).json();

try {
  // ---- durağan dosyalar
  const dist = path.join(CF, 'dist'), ilk = (d, re) => fs.readdirSync(path.join(dist, d)).find((f) => re.test(f));
  const varlik = [
    ['/', /^text\/html/, null], ['/js/app.js', /javascript/, null], ['/lib/occt/occt-import-js.wasm', /^application\/wasm$/, /max-age=86400/],
    [`/models/craft/${ilk('models/craft', /\.glb$/)}`, /^model\/gltf-binary$/, /max-age=86400/], [`/textures/${ilk('textures', /\.ktx2$/)}`, /^image\/ktx2$/, /max-age=86400/],
    [`/models/sats/${ilk('models/sats', /\.glb\.gz$/)}`, /^application\/gzip$/, /max-age=86400/], ['/data/eph/v1/y207.bin', /^application\/octet-stream$/, /immutable/],
    ['/data/launchdb.json', /^application\/json/, /max-age=604800/], ['/models/ast/damit/damit.json', /^application\/json/, /max-age=86400/], ['/css/' + ilk('css', /\.css$/), /^text\/css/, null],
  ];
  const vs = [];
  for (const [p, ct, cc] of varlik) {
    const { r, buf } = await get(p);
    const ok = r.status === 200 && ct.test(r.headers.get('content-type') || '') && (!cc || cc.test(r.headers.get('cache-control') || '')) && r.headers.get('x-content-type-options') === 'nosniff' && /frame-ancestors/.test(r.headers.get('content-security-policy') || '');
    if (p.endsWith('.glb.gz')) vs.push([p, ok && !r.headers.get('content-encoding') && buf[0] === 0x1f && buf[1] === 0x8b]);
    else vs.push([p, ok, r.status, r.headers.get('content-type'), r.headers.get('cache-control')]);
  }
  check('durağan: doğru MIME (HTML, JS, CSS, WASM, GLB, KTX2, gzip, ikili), önbellek süreleri ve güvenlik başlıkları', vs.every((v) => v[1]), JSON.stringify(vs.filter((v) => !v[1])));
  // yerel wrangler bu başlığı üretmez, gerçek Pages üretir: burada yalnız kapatma kuralının yayımlandığı denetlenir (docs/LIMITS.md)
  check('durağan: _headers Pages\'in kendiliğinden Link başlığını kapatıyor (modüller importmap\'ten önce işlenmesin)', /^\/\*\n(?: {2}.+\n)* {2}! Link$/m.test(fs.readFileSync(path.join(dist, '_headers'), 'utf8')));
  const ws = fs.readFileSync(path.join(dist, 'lib/occt/occt-import-js.wasm')), wg = await get('/lib/occt/occt-import-js.wasm');
  check('durağan: WASM bayt bayt aynı (SHA-256 korunur)', Buffer.compare(ws, wg.buf) === 0);
  const gizli = [];
  for (const p of ['/test/test_api.js', '/sunucu.py', '/data/de440s.bsp', '/baslat.bat', '/package.json', '/BENIOKU.md', '/data/cache/x.json', '/__pycache__/sunucu.cpython-312.pyc', '/yok.png']) {
    const { r, text } = await get(p); gizli.push([p, r.status, /^text\/html/.test(r.headers.get('content-type') || '') && text().includes('404')]);
  }
  check('durağan: geliştirme/özel dosyalar yayımlanmaz, bilinmeyen yol 404 (index.html 200 değil)', gizli.every(([, s, h]) => s === 404 && h), JSON.stringify(gizli));
  const ix = await get('/index.html?mode=lab&sats=0', { redirect: 'manual' });
  check('durağan: /index.html?… sorguyu koruyarak / adresine yönlenir (Pages güzel adresleri)', ix.r.status === 308 && ix.r.headers.get('location') === '/?mode=lab&sats=0', ix.r.status + ' ' + ix.r.headers.get('location'));
  const yp = await get('/api/yapilandirma');
  check('/api/yapilandirma: durağan JSON (işlev çalıştırmaz), sunucu.py biçimi', yp.r.status === 200 && /^application\/json/.test(yp.r.headers.get('content-type')) && JSON.stringify(yp.json()) === '{}', yp.r.headers.get('content-type'));

  // ---- soğuk önbellekte GitHub reddi (gerçek Cloudflare'de görüldü: paylaşımlı çıkış IP'lerine HTTP 429) → derlemedeki kopya
  await kontrol('sifirla=1&cfveri=fail');
  const yd = [];
  for (const p of ['/api/asteroids?set=neo', '/api/asteroids?set=mb', '/api/sentry']) { const y = await get(p); const j = JSON.parse((y.buf[0] === 0x1f ? gunzipSync(y.buf) : y.buf).toString()); yd.push([p, y.r.status, y.r.headers.get('x-ls19-onbellek'), j.n]); }
  check('hazır veri yedeği: soğuk önbellek + GitHub 429 → derlemedeki kopyadan 200 (dist/hazir)', yd.every(([, s, k, n]) => s === 200 && k === 'derleme' && n > 100), JSON.stringify(yd));
  await kontrol('cfveri=ok'); await new Promise((z) => setTimeout(z, 2300));      // hata kaydının süresi (testte 2 sn) dolsun

  // ---- API uyumluluğu (biçim, durum kodu, doğrulama)
  await kontrol('sifirla=1');
  const sv = await get('/api/surum'), s = sv.json();
  check('/api/surum: Vercel ile aynı şema (mod bulut, kaynak kovaları)', s.mod === 'bulut' && s.denetim_s === 600 && ['gp', 'neo', 'mb', 'sentry', 'launch'].every((k) => Number.isInteger(s.kaynaklar[k].surum) && s.kaynaklar[k].aralik_s > 0));
  const g1 = await get('/api/gp?group=active&fmt=col&v=1');
  const gpArr = g1.json(), { ommFromColumns } = await import('../../../web/js/gpdata.js');
  check('/api/gp etkin: özel kopyadan ham OMM dizisi (gpdata.js ommFromColumns açar), kaynak ve yaş başlıkları', g1.r.status === 200 && Array.isArray(gpArr) && gpArr.length === 16900 && ommFromColumns(gpArr).length === 16900
    && decodeURIComponent(g1.r.headers.get('x-ls19-kaynak')).includes('kopya') && Date.now() - Number(g1.r.headers.get('x-ls19-t')) >= 3500e3, `${g1.r.status} ${g1.buf.length} B ${g1.r.headers.get('x-ls19-kaynak')}`);
  const gk = await kontrol('');
  check('sır yalıtımı: jeton yalnız raw.githubusercontent.com isteklerinde gider', gk.kayit.filter((k) => k.auth).every((k) => k.host === 'raw.githubusercontent.com') && gk.kayit.some((k) => k.auth === 'token ' + TOKEN));
  check('CelesTrak kuralı: kopya varken CelesTrak toplu grubu hiç indirilmez', !gk.kayit.some((k) => k.host === 'celestrak.org'));
  {
    // gzip'li geçiş: kaçırma ve isabette, gzip isteyen ve istemeyen istemciye aynı baytlar
    const asil = etkinListe(), son = [];
    for (const [ad, p] of [['kaçırma', '/api/gp?group=geo'], ['isabet', '/api/gp?group=geo'], ['kopya isabet', '/api/gp?group=active']]) for (const ae of ['gzip', 'identity']) {
      const y = await get(p, { headers: { 'accept-encoding': ae } }); son.push([ad, ae, y.r.status, y.r.headers.get('x-ls19-onbellek'), Buffer.compare(y.buf, asil) === 0]);
    }
    check('gzip geçişi: 7 MB liste kaynaktan ve önbellekten bayt bayt aynı (gzip ve identity istemci)', son.every((x) => x[2] === 200 && x[4]) && son.some((x) => x[3] === 'kenar'), JSON.stringify(son));
  }
  const bad = [];
  for (const [p, st] of [['/api/gp?group=evil', 400], ['/api/gp?catnr=abc', 400], ['/api/gp?catnr=0', 400], ['/api/gp?catnr=1234567', 400], ['/api/supgp?file=../x', 400], ['/api/asteroids?set=x', 400],
    ['/api/sbdb?des=' + encodeURIComponent('a;b<script>'), 400], ['/api/horizons?cmd=499&start=2026-01-01&stop=2026-01-02', 400], ['/api/horizons?cmd=-85&start=2026-1-1&stop=2026-01-02', 400],
    ['/api/horizons?cmd=-85&start=2026-01-01&stop=2026-01-02&step=1y', 400], ['/api/horizons?cmd=-85&start=2026-02-30&stop=2026-03-02', 400], ['/api/horizons?cmd=-85&start=2026-01-01&stop=2026-12-31&step=1m', 400], ['/api/bilinmeyen', 404], ['/api/gp?catnr=99', 404]]) {
    const { r, json } = await get(p); let j = null; try { j = json(); } catch (e) { j = null; }
    bad.push([p, r.status, r.status === st && j && typeof j.hata === 'string' && r.headers.get('cache-control') === 'no-store']);
  }
  check('doğrulama: geçersiz parametreler 400, bilinmeyen 404 — { hata } gövdesi, önbelleğe alınmaz (açık vekil yok)', bad.every((b) => b[2]), JSON.stringify(bad.filter((b) => !b[2])));
  const po = await get('/api/gp?group=active', { method: 'POST', body: 'x' });
  check('yöntem: veri uçlarına POST 405', po.r.status === 405 && /GET/.test(po.r.headers.get('allow') || ''));
  const iss = await get('/api/gp?catnr=25544');
  check('/api/gp?catnr: tek uydu CelesTrak\'tan (dizi, NORAD eşleşir)', iss.r.status === 200 && iss.json()[0].NORAD_CAT_ID == 25544);
  const sup = await get('/api/supgp?file=iss');
  check('/api/supgp: SupGP kopyadan, kaynak başlığı "SupGP ·"', sup.r.status === 200 && Array.isArray(sup.json()) && decodeURIComponent(sup.r.headers.get('x-ls19-kaynak')).startsWith('SupGP'));
  const as = await get('/api/asteroids?set=neo&v=3', { headers: { 'accept-encoding': 'gzip' } });
  const asj = JSON.parse((as.buf[0] === 0x1f ? gunzipSync(as.buf) : as.buf).toString());
  check('/api/asteroids: hazır küme, Vercel şeması { set, aciklama, kaynak, t, n, cols }', as.r.status === 200 && asj.set === 'neo' && asj.n === asj.cols.a.length && asj.n > 100 && as.r.headers.get('x-ls19-hazir') === '1');
  const mb = await get('/api/asteroids?set=mb'); const mbj = JSON.parse((mb.buf[0] === 0x1f ? gunzipSync(mb.buf) : mb.buf).toString());
  check('/api/asteroids?set=mb: ana kuşak + Truvalılar', mb.r.status === 200 && mbj.set === 'mb' && mbj.n > 100);
  const se = await get('/api/sentry'); const sej = JSON.parse((se.buf[0] === 0x1f ? gunzipSync(se.buf) : se.buf).toString());
  check('/api/sentry: { kaynak, t, n, data }', se.r.status === 200 && sej.kaynak === 'JPL Sentry' && sej.n === sej.data.length && 'ip' in sej.data[0]);
  const la = await get('/api/launches'); const laj = JSON.parse((la.buf[0] === 0x1f ? gunzipSync(la.buf) : la.buf).toString());
  const { buildCatalog } = await import('../../../web/js/launchdata.js');
  check('/api/launches: 5 saatlik LL2 kataloğu sunulur, 5 kayıtlık yedeğe düşülmez (launchdata.js buildCatalog biçimi), kaynak adı', la.r.status === 200 && laj.kod === 'll2' && Array.isArray(laj.yaklasan) && Array.isArray(laj.gecmis) && Object.keys(buildCatalog('ll2', [], [])).every((k) => k in laj));
  const sb = await get('/api/sbdb?des=99942');
  check('/api/sbdb: JPL yanıtı olduğu gibi (object, orbit)', sb.r.status === 200 && sb.json().object && sb.json().orbit);
  const hz = await get('/api/horizons?cmd=-85&start=2026-10-10&stop=2026-10-11&step=10m');
  check('/api/horizons: { cmd, ad, satirlar } (JD + 6 bileşen)', hz.r.status === 200 && hz.json().cmd === '-85' && hz.json().satirlar.length === 6 && hz.json().satirlar[0].length === 7);
  await kontrol('horizons=hata'); const hzA = await get('/api/horizons?cmd=-85&start=2026-10-12&stop=2026-10-13&step=10m');
  await kontrol('horizons=ok'); await new Promise((z) => setTimeout(z, 2300)); const hzB = await get('/api/horizons?cmd=-85&start=2026-10-12&stop=2026-10-13&step=10m');
  check('/api/horizons: geçici JPL arızası 5xx döner ve önbelleğe girmez (sonraki istek veriyi alır)', hzA.r.status >= 500 && hzB.r.status === 200 && hzB.json().satirlar.length === 6, `${hzA.r.status} → ${hzB.r.status}`);
  const kayitlar = (await kontrol('')).kayit;
  check('Launch Library 2: Workers LL2\'yi hiç sormaz (hazır katalog; anahtarsız IP sınırı korunur)', !kayitlar.some((k) => k.host === 'll.thespacedevs.com'));

  // ---- önbellek ve istek birleştirme
  await kontrol('sifirla=1');
  const paralel = await Promise.all(Array.from({ length: 20 }, (_, i) => get('/api/sbdb?des=' + encodeURIComponent('2024 YR4') + '&v=' + (i % 2))));
  let kk = await kontrol('');
  check('istek birleştirme: 20 eşzamanlı aynı sorgu → kaynağa 1 istek', paralel.every((p) => p.r.status === 200) && kk.kayit.filter((k) => k.yol === '/sbdb.api').length === 1, kk.kayit.length + ' istek');
  await kontrol('sifirla=1');
  await Promise.all(['433', '1036', '4179', '25143', '101955'].map((d) => get('/api/sbdb?des=' + d)));
  kk = await kontrol('');
  check('JPL sırası: farklı 5 sorgu aynı anda gelse de kaynağa aynı anda en çok 1 istek (yalıtım içi)', kk.jplEnCok === 1 && kk.kayit.length === 5, 'en çok ' + kk.jplEnCok);
  const gt = []; for (const n of [77, 78, 79]) gt.push((await get('/api/gp?catnr=' + n)).r.status);
  check('/api/gp?catnr: "has not updated" ve boş gövde kaynak hatası (503); yalnız "No GP data found" kayıt yok (404)', JSON.stringify(gt) === '[503,503,404]', JSON.stringify(gt));
  await bekle(2300);                                                                    // hata kayıtlarının süresi dolsun
  await kontrol('sifirla=1');
  for (let i = 0; i < 5; i++) await get('/api/gp?group=active&v=' + i);
  kk = await kontrol('');
  check('önbellek: farklı ?v= ile tekrarlanan etkin liste kaynağa gitmez (2 saat)', kk.kayit.length === 0, kk.kayit.length + ' istek');

  // ---- kaynak hataları
  await kontrol('sifirla=1&celestrak=fail');
  const c404 = await get('/api/gp?group=stations');
  check('kaynak hatası: CelesTrak düşük ve kopya yok → 503 { hata }, no-store (hata önbelleklenmez)', c404.r.status === 503 && c404.json().hata && c404.r.headers.get('cache-control') === 'no-store');
  await kontrol('celestrak=ok');
  const c200 = await get('/api/gp?group=stations');
  check('kaynak hatası: hemen ardından gelen istek kaynağa gitmez, aynı hata (hata kaydı; testte 2 sn, üretimde 1–30 dk)', c200.r.status === 503 && c200.r.headers.get('cache-control') === 'no-store');
  const cAyri = await get('/api/gp?group=weather'), kc = (await kontrol('')).kayit.filter((k) => k.host === 'celestrak.org').length;
  check('CelesTrak 403: başka gruplar da kaynağa gitmez (toplam 1 istek)', cAyri.r.status === 503 && kc === 1, kc + ' istek');
  await new Promise((z) => setTimeout(z, 2300));
  const cSon = await get('/api/gp?group=stations');
  check('kaynak hatası: bekleme dolunca veri', cSon.r.status === 200 && Array.isArray(cSon.json()));
  // istek birleştirme, akışlı liste: öncü deftere yükleyiciden ÖNCE yazılır
  await kontrol('sifirla=1&gecikme=300');
  const apar = await Promise.all(Array.from({ length: 8 }, () => get('/api/gp?group=geo-protected'.replace('geo-protected', 'gps-ops'))));
  const ka = (await kontrol('gecikme=0')).kayit.filter((k) => k.host === 'celestrak.org').length;
  check('istek birleştirme (akışlı liste): 8 eşzamanlı istek → CelesTrak\'a 1 istek, hepsi tam gövde', apar.every((p) => p.r.status === 200 && p.buf.length === apar[0].buf.length) && ka === 1, ka + ' istek');
  await kontrol('sbdb=html');
  const sh = await get('/api/sbdb?des=887'); await kontrol('sbdb=ok');
  check('/api/sbdb: 200 koduyla gelen HTML bakım sayfası 503 olur, saklanmaz', sh.r.status === 503);
  await kontrol('jpl=fail');
  const jf = await get('/api/sbdb?des=3200');
  check('kaynak hatası: JPL 503 → { hata } 503', jf.r.status === 503 && /SBDB/.test(jf.json().hata));
  const jok = await get('/api/sbdb?des=99942');
  check('bayat yedek: önbellekteki kayıt kaynak düşükken de sunulur', jok.r.status === 200);
  await kontrol('jpl=ok&cfveri=fail');
  // hazır manifest önbellekte: cf-veri düşse de sunulmaya devam eder
  const lf = await get('/api/launches');
  check('hazır veri: Release erişilemezken önbellekteki katalog sunulur', lf.r.status === 200);
  await kontrol('cfveri=ok');

  // ---- sır yalıtımı (yanıtlar ve günlük)
  const tum = [];
  for (const p of ['/api/durum', '/api/arsiv', '/api/surum', '/api/gp?group=active', '/api/gp?catnr=1', '/api/bilinmeyen', '/api/yapilandirma', '/']) { const g = await get(p); tum.push(g.text() + JSON.stringify([...g.r.headers])); }
  const du = (await get('/api/durum')).json();
  check('sır yalıtımı: jeton hiçbir yanıt gövdesinde/başlığında yok; /api/durum yalnız var/yok söyler', !tum.some((t) => t.includes(TOKEN)) && du.yapilandirma.veri_jetonu === true && !JSON.stringify(du).includes(TOKEN));
  check('sır yalıtımı: Wrangler/workerd günlüğünde jeton yok', !wlog.join('').includes(TOKEN));

  // ---- R2 arşivi
  const { SART_SURUM } = await import('../../../web/js/usersart.js');
  const onay = encodeURIComponent(JSON.stringify({ surum: SART_SURUM, onay: Date.now() }));
  const stl = Buffer.from('solid deneme\nendsolid deneme\n'.repeat(400));
  const put = (yol, govde, h = {}) => get('/api/arsiv/y/' + yol, { method: 'PUT', headers: { origin: B, 'content-type': 'model/stl', 'x-ls19-onay': onay, ...h }, body: govde });
  const ad = await get('/api/arsiv');
  check('arşiv: GET { acik: true, kip: r2, surum }', ad.json().acik === true && ad.json().kip === 'r2' && ad.json().surum === SART_SURUM);
  const p1 = await put('arsiv/0123456789abcdef/model.stl', stl), pj = p1.json();
  const okuyol = pj.url ? new URL(pj.url).pathname : '';
  const gm = await get(okuyol);
  check('arşiv: aynı kökenden yükleme 201 → kendi adresinden aynı baytlar, tür uzantıdan, değişmez önbellek, sandbox', p1.r.status === 201 && /^\/api\/arsiv\/d\/arsiv\/0123456789abcdef\/model-[0-9a-z]{16}\.stl$/.test(okuyol)
    && gm.r.status === 200 && Buffer.compare(gm.buf, stl) === 0 && gm.r.headers.get('content-type') === 'model/stl' && /immutable/.test(gm.r.headers.get('cache-control')) && /sandbox/.test(gm.r.headers.get('content-security-policy')) && gm.r.headers.get('x-content-type-options') === 'nosniff', JSON.stringify(pj));
  const p2 = await put('arsiv/0123456789abcdef/model.stl', stl);
  check('arşiv: aynı yola ikinci yükleme yeni anahtar (üzerine yazılamaz)', p2.r.status === 201 && p2.json().url !== pj.url);
  const red = [];
  red.push(['başka köken', (await put('arsiv/0123456789abcdef/model.stl', stl, { origin: 'https://evil.example' })).r.status, 403]);
  red.push(['kökensiz', (await get('/api/arsiv/y/arsiv/0123456789abcdef/model.stl', { method: 'PUT', headers: { 'content-type': 'model/stl', 'x-ls19-onay': onay }, body: stl })).r.status, 403]);
  red.push(['onaysız', (await put('arsiv/0123456789abcdef/model.stl', stl, { 'x-ls19-onay': '' })).r.status, 400]);
  red.push(['tür', (await put('arsiv/0123456789abcdef/model.stl', stl, { 'content-type': 'text/html' })).r.status, 415]);
  red.push(['yol', (await put('arsiv/zz/model.stl', stl)).r.status, 400]);
  red.push(['büyük', (await put('arsiv/0123456789abcdef/model.stl', Buffer.alloc(40e6 + 1))).r.status, 413]);
  red.push(['kayıt kimliği', (await put('arsiv/0123456789abcdef/meta.json', JSON.stringify({ id: 'ffffffffffffffff', onay: { surum: SART_SURUM } }), { 'content-type': 'application/json' })).r.status, 400]);
  red.push(['GET yükleme', (await get('/api/arsiv/y/arsiv/0123456789abcdef/model.stl')).r.status, 405]);
  check('arşiv: başka köken/kökensiz 403, onaysız 400, yanlış tür 415, kötü yol 400, 40 MB üstü 413, kimliği tutmayan kayıt 400', red.every(([, a, b]) => a === b), JSON.stringify(red.filter(([, a, b]) => a !== b)));
  const meta = await put('arsiv/0123456789abcdef/meta.json', JSON.stringify({ id: '0123456789abcdef', onay: { surum: SART_SURUM, t: 1 }, ad: 'Deneme' }), { 'content-type': 'application/json' });
  const mk = meta.json().pathname;
  const mo = await get('/api/arsiv/d/' + mk);
  check('arşiv: kayıt (meta.json) yüklenir ama dışarıdan okunamaz (404)', meta.r.status === 201 && /meta-[0-9a-z]{16}\.json$/.test(mk) && mo.r.status === 404, meta.r.status + ' ' + mo.r.status);
  const dorduncu = await put('arsiv/0123456789abcdef/model.stl', stl), dolu = await put('arsiv/0123456789abcdef/model.stl', stl);
  check('arşiv kotası: günlük adet (deneme: 4) dolunca 507 arsiv-dolu; reddedilen yüklemeler kotadan yemez', dorduncu.r.status === 201 && dolu.r.status === 507 && dolu.json().hata === 'arsiv-dolu', dorduncu.r.status + ' ' + dolu.r.status);

  // ================================================================= 4) ölçüm
  bolum('4) Ölçüm (YEREL workerd; gerçek Cloudflare değeri değil)');
  const workerdPid = () => execFileSync('pgrep', ['-x', 'workerd']).toString().trim().split('\n').filter(Boolean).map(Number);
  const cpuMs = () => workerdPid().reduce((a, p) => { try { const f = fs.readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' '); return a + (Number(f[11]) + Number(f[12])) * 10; } catch (e) { return a; } }, 0);
  const rssMb = () => workerdPid().reduce((a, p) => { try { return a + Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${p}/status`, 'utf8'))[1]) / 1024; } catch (e) { return a; } }, 0);
  const olc = async (ad, p, n, opt = {}) => {
    for (let i = 0; i < 3; i++) await (await fetch(B + p, opt)).arrayBuffer();
    const c0 = cpuMs(), t0 = performance.now();
    for (let i = 0; i < n; i++) await (await fetch(B + p, opt)).arrayBuffer();
    const r = { istek: n, cpu_ms_istek: +((cpuMs() - c0) / n).toFixed(3), sure_ms_istek: +((performance.now() - t0) / n).toFixed(2) };
    sonuc.olcum[ad] = r; console.log(`  ${ad.padEnd(28)} ${String(r.cpu_ms_istek).padStart(7)} ms CPU/istek (süreç toplamı) · ${r.sure_ms_istek} ms yanıt`);
  };
  await olc('durağan index.html', '/', 300);
  await olc('durağan 7 MB doku', '/textures/earth_clouds.jpg', 40);
  await olc('/api/surum', '/api/surum', 300);
  await olc('/api/asteroids (hazır, önbellek)', '/api/asteroids?set=neo', 300);
  await olc('/api/launches (hazır, önbellek)', '/api/launches', 300);
  await olc('/api/sbdb (önbellek)', '/api/sbdb?des=99942', 300);
  await olc('/api/gp etkin 7 MB (önbellek)', '/api/gp?group=active', 40);
  // aynı istek sıkıştırmasız: fark, yerel workerd'nin yanıtı gzip'lemesidir (Cloudflare'de sıkıştırma kenarda yapılır)
  await olc('/api/gp etkin 7 MB (identity)', '/api/gp?group=active', 40, { headers: { 'accept-encoding': 'identity' } });
  await olc('durağan 7 MB doku (identity)', '/textures/earth_clouds.jpg', 40, { headers: { 'accept-encoding': 'identity' } });
  // önbellek kaçırma: her istek yeni anahtar (kaynaktan getir + belleğe yaz + Cache API'ye koy)
  { const c0 = cpuMs(), n = 40; for (let i = 0; i < n; i++) await (await fetch(`${B}/api/sbdb?des=${1000 + i}`)).arrayBuffer(); sonuc.olcum['/api/sbdb (kaçırma)'] = { istek: n, cpu_ms_istek: +((cpuMs() - c0) / n).toFixed(3) }; console.log(`  ${'/api/sbdb (kaçırma)'.padEnd(28)} ${String(sonuc.olcum['/api/sbdb (kaçırma)'].cpu_ms_istek).padStart(7)} ms CPU/istek`); }
  { const c0 = cpuMs(); await (await fetch(`${B}/api/gp?group=weather`)).arrayBuffer(); sonuc.olcum['/api/gp 7 MB (kaçırma, tek)'] = { istek: 1, cpu_ms_istek: cpuMs() - c0 }; console.log(`  ${'/api/gp 7 MB (kaçırma, tek)'.padEnd(28)} ${String(sonuc.olcum['/api/gp 7 MB (kaçırma, tek)'].cpu_ms_istek).padStart(7)} ms CPU`); }
  { const c0 = cpuMs(), n = 3; for (const gr of ['science', 'beidou', 'galileo']) await (await fetch(`${B}/api/gp?group=${gr}`, { headers: { 'accept-encoding': 'identity' } })).arrayBuffer(); sonuc.olcum['/api/gp 7 MB (kaçırma, identity)'] = { istek: n, cpu_ms_istek: +((cpuMs() - c0) / n).toFixed(1) }; console.log(`  ${'/api/gp 7 MB (kaçırma, identity)'.padEnd(28)} ${String(sonuc.olcum['/api/gp 7 MB (kaçırma, identity)'].cpu_ms_istek).padStart(7)} ms CPU/istek`); }
  check('CPU gerilemesi: 7 MB liste kaçırması JS\'te akıtılmaz (süreç CPU < 200 ms; JS\'ten geçince ~330 ms)', sonuc.olcum['/api/gp 7 MB (kaçırma, tek)'].cpu_ms_istek < 200, sonuc.olcum['/api/gp 7 MB (kaçırma, tek)'].cpu_ms_istek + ' ms');
  sonuc.olcum.workerd_rss_mb = +rssMb().toFixed(1);
  console.log(`  workerd RSS (bütün süreç, Wrangler'in yerel R2/önbellek benzetimi dahil): ${sonuc.olcum.workerd_rss_mb} MB`);
  // ---- işlev kodunun kendi CPU süresi (V8, Node): Workers'ın faturaladığı "CPU time"a en yakın yerel ölçü. Dış istekler bellekten
  // yanıtlanır (ağ ve sunucu süresi girmez), Cache API yok (yalnız bellek katmanı), yanıt gövdesi okunmaz (Workers'ta gövde aktarımı JS dışında).
  {
    const Yd = await import('../src/yonlendir.js'), Ob = await import('../src/onbellek.js');
    const gpB = etkinListe(), fxd = (f) => fs.readFileSync(path.join(ROOT, 'web/test/fixtures', f));
    const gercekFetch = globalThis.fetch, gercekCaches = globalThis.caches;
    globalThis.fetch = async (u) => {
      const x = new URL(typeof u === 'string' ? u : u.url), h = x.host, yol = x.pathname;
      if (h === 'raw.githubusercontent.com') return new Response(yol.endsWith('meta.json') ? JSON.stringify({ t: Date.now() - 3 * 3600e3, indirme: { 'sup_iss.json': Date.now() - 3600e3 } }) : yol.endsWith('gp_active.json') ? gpB : fxd('sup_iss.json'));
      if (h === 'github.com') { const f = path.join(cfvKlasor, path.basename(yol)); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('yok', { status: 404 }); }
      if (h === 'ssd-api.jpl.nasa.gov') return new Response(fxd(yol === '/sentry.api' ? 'sentry.json' : 'sbdb_99942.json'));
      if (h === 'celestrak.org') return new Response(gpB);
      return new Response('yok', { status: 404 });
    };
    // Cache API taklidi (isabet ölçümü için): kayıtlar ölçüm dışında doldurulur
    const depo = new Map(), bekleyen = [];
    const sahteCache = { default: { async match(q) { const e = depo.get(q.url); return e ? new Response(e.buf, { headers: e.h }) : undefined; }, async put(q, r) { const buf = await r.arrayBuffer(); depo.set(q.url, { buf, h: [...r.headers] }); } } };
    const env = { LS19_VERI_TOKEN: TOKEN }, cagir = (p) => Yd.yonlendir({ request: new Request('https://ls19.example' + p), env, waitUntil: (x) => bekleyen.push(x) });
    const v8 = {};
    const olcV8 = async (ad, p, n, { kacir = false, beklenen = 200 } = {}) => {
      if (kacir) delete globalThis.caches; else globalThis.caches = sahteCache;
      for (let i = 0; i < 3; i++) { const r = await cagir(p); await r.arrayBuffer(); await Promise.all(bekleyen.splice(0)); }
      const ms = [];
      for (let i = 0; i < n; i++) {
        if (kacir) Ob.bellekTemizle();
        const c = process.cpuUsage(); const r = await cagir(p); const d = process.cpuUsage(c); ms.push((d.user + d.system) / 1000);
        if (r.status !== beklenen) throw new Error(ad + ': ' + r.status);
        await r.body?.cancel(); await Promise.all(bekleyen.splice(0));
      }
      ms.sort((a, b) => a - b);
      v8[ad] = { n, medyan_ms: +ms[Math.floor(n / 2)].toFixed(3), p95_ms: +ms[Math.floor(n * 0.95)].toFixed(3), en_cok_ms: +ms[n - 1].toFixed(3) };
      console.log(`  V8 ${ad.padEnd(42)} medyan ${v8[ad].medyan_ms} ms · p95 ${v8[ad].p95_ms} ms · en çok ${v8[ad].en_cok_ms} ms`);
    };
    // taban: taklidin kendisi (Node'da 7 MB'lık Response kurup ilk parçayı okumak). İşlev payı ≈ ölçüm − taban.
    { const ms = []; for (let i = 0; i < 103; i++) { const c = process.cpuUsage(); const r = new Response(gpB); const rd = r.body.getReader(); await rd.read(); await rd.cancel(); const d = process.cpuUsage(c); if (i >= 3) ms.push((d.user + d.system) / 1000); }
      ms.sort((a, b) => a - b); v8['taban: Node 7 MB Response taklidi'] = { n: 100, medyan_ms: +ms[50].toFixed(3), p95_ms: +ms[95].toFixed(3), en_cok_ms: +ms[99].toFixed(3) };
      console.log(`  V8 ${'taban: Node 7 MB Response taklidi'.padEnd(42)} medyan ${ms[50].toFixed(3)} ms · p95 ${ms[95].toFixed(3)} ms (işlev payı değil)`); }
    try {
      { const yas = async (p) => { const r = await cagir(p); await r.body?.cancel(); return (Date.now() - r.headers.get('x-ls19-t')) / 3600e3; }, [liste, iss] = [await yas('/api/gp?group=active'), await yas('/api/supgp?file=iss')];
        check('kopyanın yaşı dosyanın kendi indirme anından (meta.json indirme), yoksa ortak t\'den', Math.abs(liste - 3) < 0.01 && Math.abs(iss - 1) < 0.01, `${liste.toFixed(2)} sa, ${iss.toFixed(2)} sa`); }
      await olcV8('/api/surum', '/api/surum', 500);
      await olcV8('/api/gp etkin (Cache API isabeti, 7 MB akış)', '/api/gp?group=active', 200);
      await olcV8('/api/gp etkin (kaçırma: kopyadan 7 MB akış)', '/api/gp?group=active', 50, { kacir: true });
      await olcV8('/api/supgp (isabet)', '/api/supgp?file=iss', 300);
      await olcV8('/api/asteroids (isabet)', '/api/asteroids?set=neo', 300);
      await olcV8('/api/asteroids (kaçırma: manifest + gzip akış)', '/api/asteroids?set=neo', 50, { kacir: true });
      await olcV8('/api/sentry (isabet)', '/api/sentry', 300);
      await olcV8('/api/launches (isabet)', '/api/launches', 300);
      await olcV8('/api/sbdb (bellek isabeti)', '/api/sbdb?des=99942', 300);
      await olcV8('/api/sbdb (kaçırma: 24 kB tampon)', '/api/sbdb?des=99942', 100, { kacir: true });
      await olcV8('/api/gp?group=evil (400)', '/api/gp?group=evil', 300, { beklenen: 400 });
    } finally { globalThis.fetch = gercekFetch; if (gercekCaches) globalThis.caches = gercekCaches; else delete globalThis.caches; Ob.bellekTemizle(); }
    sonuc.olcum.v8_islev_cpu = v8;
    sonuc.olcum.v8_not = 'İşlev kodunun V8 CPU süresi (Node ' + process.version + ', bu makine). Cloudflare\'in faturaladığı CPU süresine en yakın yerel ölçüdür ama aynı değildir; gerçek değer Pages → Functions → Metrics\'ten okunmalıdır.';
  }
  sonuc.olcum.not = 'Değerler yerel workerd sürecinin (yerel sunucu, R2/Cache benzetimi ve HTTP katmanı dahil) toplam CPU süresidir; tek bir işlev çağrısının Cloudflare\'de faturalanan CPU süresi değildir, üst sınır olarak okunmalıdır. /proc saat tıkı 10 ms çözünürlüklü: çok istekli ortalamalar kullanılır.';

  // ================================================================= 5) tarayıcı
  if (TARAYICI) {
    bolum('5) Tarayıcı (başsız Chromium → yerel Pages; API istekleri gerçek işlevlere gider)');
    let chromium; try { ({ chromium } = await import('playwright-core')); } catch (e) { chromium = null; }
    if (!chromium) check('tarayıcı: Playwright bulunamadı', false);
    else {
      const br = await chromium.launch({ headless: true, ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
      try {
        const ac = async (sorgu, dil) => {
          const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(), hatalar = [], api = [], yerel404 = [];
          page.setDefaultTimeout(240000);
          page.on('pageerror', (e) => hatalar.push(e.message));
          page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|CORS|ERR_TUNNEL|ERR_CERT/.test(m.text())) hatalar.push(m.text().slice(0, 200)); });
          page.on('response', (r) => { const u = new URL(r.url()); if (u.host === `127.0.0.1:${PORT}`) { if (u.pathname.startsWith('/api/')) api.push([u.pathname + u.search.replace(/[?&]v=\d+/, ''), r.status()]); else if (r.status() >= 400) yerel404.push([u.pathname, r.status()]); } });
          await page.route((u) => !u.host.startsWith('127.0.0.1'), (r) => r.abort());     // dış ağ yok: yalnız yerel Pages
          await page.addInitScript((l) => { try { localStorage.clear(); localStorage.setItem('ls19.lang', l); } catch (e) { /* */ } }, dil);
          await page.goto(B + '/' + sorgu, { waitUntil: 'domcontentloaded' });
          await page.waitForFunction(() => { const l = document.querySelector('#loading'); return l && getComputedStyle(l).display === 'none'; }, null, { timeout: 280000 });
          return { ctx, page, hatalar, api, yerel404 };
        };
        // Canlı Gökyüzü (Türkçe): uydu kataloğu, asteroitler, Sentry, fırlatmalar gerçek işlevlerden
        const g = await ac('?mode=sky', 'tr');
        await g.page.waitForFunction(() => { const L = window.LS19; return L && L.sats && L.asts && L.launches && L.sats.n > 1000; }, null, { timeout: 200000 }).catch(() => {});
        await g.page.waitForTimeout(8000);
        const d = await g.page.evaluate(() => { const L = window.LS19; const n = (x) => { try { return x; } catch (e) { return null; } };
          return { lang: document.documentElement.lang, webgl: !!document.querySelector('canvas'), sats: n(L.sats && L.sats.n), upd: L.updater ? { err: L.updater.err, info: !!L.updater.info } : null }; });
        const yol = (p) => g.api.filter(([u]) => u.startsWith(p));
        check('tarayıcı (TR, Canlı Gökyüzü): uygulama açıldı, WebGL, html lang=tr, sayfa hatası yok', d.webgl && d.lang === 'tr' && g.hatalar.length === 0, JSON.stringify(d) + ' ' + g.hatalar.slice(0, 4).join(' | '));
        check('tarayıcı: /api/surum ve uydu kataloğu (api/gp etkin, 16.900 uydu) işlevden', yol('/api/surum').some(([, s]) => s === 200) && yol('/api/gp?group=active').some(([, s]) => s === 200) && d.sats >= 16000, JSON.stringify({ sats: d.sats, api: g.api }));
        check('tarayıcı: asteroit kümeleri, Sentry, fırlatma kataloğu işlevden 200', ['/api/asteroids?set=neo', '/api/asteroids?set=mb', '/api/sentry', '/api/launches'].every((p) => yol(p).some(([, s]) => s === 200)), JSON.stringify(g.api));
        check('tarayıcı: bütün API yanıtları < 400 ve yerel durağan dosyalarda 4xx/5xx yok', g.api.every(([, s]) => s < 400) && g.yerel404.length === 0, JSON.stringify({ api: g.api.filter(([, s]) => s >= 400), yerel: g.yerel404.slice(0, 8) }));
        await g.ctx.close();
        // dil değiştirme sayfayı yeniden yükler: modüller önbellekteyken de açılmalı (importmap'ten önce işlenen modül "three"yi çözemez)
        {
          const ctx = await br.newContext({ locale: 'tr-TR', viewport: { width: 800, height: 600 } }), page = await ctx.newPage(), hatalar = [], diller = [];
          page.on('pageerror', (x) => hatalar.push(x.message));
          await page.route((u) => !u.host.startsWith('127.0.0.1'), (r) => r.abort());
          await page.goto(B + '/?sats=0&ast=0&launch=0', { waitUntil: 'commit' });
          const acildi = (dil) => page.waitForFunction((l) => !!window.LS19 && document.documentElement.lang === l, dil, { timeout: 60000 }).then(() => diller.push(dil), () => diller.push(dil + ':AÇILMADI'));
          await acildi('tr');
          for (const dil of ['en', 'tr', 'en']) { await page.evaluate(() => document.getElementById('langBtn').click()).catch(() => {}); await acildi(dil); }
          check('tarayıcı: dil değişimi TR → EN → TR → EN, sayfa her seferinde açılıyor', diller.join() === 'tr,en,tr,en' && !hatalar.some((x) => /module specifier/.test(x)), diller.join() + ' ' + hatalar.slice(0, 3).join(' | '));
          await ctx.close();
        }
        // Ay görevi (İngilizce): görev motoru, efemeris, WASM, Three.js
        const e = await ac('?mode=lab&exp=ay&sats=0&ast=0&launch=0', 'en');
        await e.page.waitForTimeout(6000);
        const de = await e.page.evaluate(() => ({ lang: document.documentElement.lang, exp: document.body.dataset.exp, webgl: !!document.querySelector('canvas'), t: document.title }));
        sonuc.olcum.tarayici_ay_api = e.api;
        check('tarayıcı (EN, Ay görevi, katmanlar kapalı): /api/* çağrısı yalnız sürüm denetimi ya da hiç (işlev kotası)', e.api.every(([u]) => u.startsWith('/api/surum') || u.startsWith('/api/horizons')), JSON.stringify(e.api));
        check('tarayıcı (EN, Ay görevi): html lang=en, deney ay, WebGL, sayfa hatası yok, yerel dosyalar 2xx', de.lang === 'en' && de.exp === 'ay' && de.webgl && e.hatalar.length === 0 && e.yerel404.length === 0, JSON.stringify(de) + ' ' + e.hatalar.slice(0, 4).join(' | ') + JSON.stringify(e.yerel404.slice(0, 5)));
        await e.ctx.close();
        sonuc.olcum.tarayici = { api: g.api, d, de };
      } finally { await br.close(); }
    }
  }
} catch (e) {
  check('beklenmeyen hata', false, e.stack || e);
} finally {
  await kapat();
  fs.mkdirSync(path.join(CF, '.cikti'), { recursive: true });
  fs.writeFileSync(path.join(CF, '.cikti', 'test-sonuc.json'), JSON.stringify(sonuc, null, 1));
  fs.rmSync(tmp, { recursive: true, force: true });
  const n = sonuc.testler.length;
  console.log(`\n${n - hata}/${n} test geçti${hata ? ` — ${hata} HATA` : ''} · ayrıntı: deploy/cloudflare/.cikti/test-sonuc.json`);
  process.exit(hata ? 1 : 0);
}
