// LS19 simülasyonu — Cloudflare Pages derlemesi. web/ → deploy/cloudflare/dist/ (yayımlanan klasör). Kaynak dosyalar DEĞİŞMEZ
// (Vercel derlemesindeki "kucult --yerinde"nin aksine küçültme kopyada yapılır).
//
//   node deploy/cloudflare/build.mjs            derle + denetle (Pages derleme komutu; package.json "cf:build")
//   node deploy/cloudflare/build.mjs --denetle  yalnız var olan dist/'i denetle
//
// Önkoşul (Pages derleme komutu bunları sırayla çalıştırır; docs/cloudflare-pages.md):
//   npm ci                                    → web/lib/occt/ (STEP/IGES çeviricisi, postinstall)
//   node tools/varliklar.mjs indir --site     → dokular, efemeris, modeller (GitHub Release "varliklar", SHA-256 denetimli)
//
// Adımlar:
//   1. varlık bildirimi denetimi (varliklar.json SHA-256): eksik ya da farklı dosya varsa derleme durur
//   2. web/ → dist/ kopyası; geliştirme ve özel dosyalar dışarıda kalır (DISARIDA): testler, Python sunucusu, başlatıcılar, yerel veri önbelleği,
//      JPL çekirdekleri (31 + 12 MiB; tarayıcı kullanmaz: efemeris parçaları data/eph/), web/package.json
//   3. küçültme (tools/kucult.mjs <dist>): js ve css kopyada küçültülür, kaynak haritalarıyla
//   4. dist/api/yapilandirma (durağan JSON; işlev çalıştırmaz), dist/_headers (önbellek, MIME, güvenlik), dist/_routes.json (yalnız /api/* işlev),
//      dist/404.html (Pages bilinmeyen yola 404 versin; yoksa index.html'i 200 ile döndürür)
//   5. denetim: dosya başına 25 MiB, en çok 20.000 dosya, dist'teki varlıkların SHA-256'sı bildirimle aynı, yasak dosya/sır taraması
//   6. envanter: deploy/cloudflare/.cikti/envanter.json ve envanter.md (yol, bayt, SHA-256, MIME). dist/'e konmaz.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BURASI = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(BURASI, '..', '..');
const WEB = path.join(ROOT, 'web');
export const DIST = path.join(BURASI, 'dist');
const CIKTI = path.join(BURASI, '.cikti');
const MiB = 1048576;
export const SINIR = { dosyaBayt: 25 * MiB, dosyaSayisi: 20000, headersKural: 100, routesKural: 100 };       // docs/cloudflare-pages.md "Sınırlar"

// web/'e göre göreli yollar: dışarıda kalanlar
export const DISARIDA = [
  /^test\//, /(^|\/)__pycache__\//, /(^|\/)\./, /\.pyc?$/, /^baslat\./, /^package\.json$/, /^BENIOKU\.md$/,
  /^data\/cache\//, /^data\/de440s\.bsp$/, /\.bpc$/, /\.bsp$/, /\.blend1?$/, /(^|\/)node_modules\//,
];
export const disarida = (rel) => DISARIDA.some((r) => r.test(rel));

// uzantı → MIME (Pages'in kendi eşlemesi de bunları verir; _headers yalnız belirsiz olanları açıkça yazar)
export const MIME = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
  map: 'application/json; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', ktx2: 'image/ktx2',
  glb: 'model/gltf-binary', wasm: 'application/wasm', bin: 'application/octet-stream', gz: 'application/gzip', webmanifest: 'application/manifest+json',
  txt: 'text/plain; charset=utf-8', md: 'text/markdown; charset=utf-8', '': 'application/octet-stream',
};
const uzanti = (f) => { const b = path.basename(f); return b.includes('.') ? b.split('.').pop().toLowerCase() : (b === 'LICENSE' ? 'txt' : ''); };

const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : [])) : []);
const rel = (kok, f) => path.relative(kok, f).split(path.sep).join('/');
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// ---------------------------------------------------------------- _headers
// Pages: bir yola uyan bütün kurallar uygulanır, aynı başlık iki kez gelirse değerler virgülle birleşir. Bu yüzden Cache-Control kuralları
// ÇAKIŞMAZ: data/ altındaki her öğe ayrı yazılır (data/eph/ değişmez, kalanı haftalık). Güvenlik başlıkları tek, genel kuralda.
export function headersMetni(dist = DIST) {
  const k = [];
  const kural = (yol, h, ek = []) => k.push(yol + '\n' + [...Object.entries(h).map(([a, b]) => `  ${a}: ${b}`), ...ek.map((x) => '  ' + x)].join('\n'));
  kural('/*', {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    // yalnız gömme, temel adres ve eklenti kısıtları: kaynak yükleme (CelesTrak, GIBS, Google 3D Tiles, yazı tipleri…) kısıtlanmaz
    'Content-Security-Policy': "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
    'Permissions-Policy': 'camera=(), microphone=(), payment=(), usb=(), geolocation=(self)',
  },
  // Pages <link rel=modulepreload> etiketlerinden kendiliğinden Link başlığı üretir. Başlıktaki modüller HTML'deki importmap okunmadan işlenir;
  // dosyalar tarayıcı önbelleğindeyken "three" çözülemez ve sayfa "Dokular yükleniyor"da kalır (dil değişimi, yenileme). Etiketler zaten aynı işi yapar.
  ['! Link']);
  // *.pages.dev aynı sitenin ikinci adresidir: arama motorları yalnız gerçek alan adını dizinlesin (önizlemelerde Pages bunu kendisi ekler)
  kural('https://:proje.pages.dev/*', { 'X-Robots-Tag': 'noindex' });
  const hafta = 'public, max-age=604800, stale-while-revalidate=2592000';        // vercel.json ile aynı süreler
  const degismez = 'public, max-age=31536000, immutable';
  const gun = 'public, max-age=86400, stale-while-revalidate=2592000';
  const data = path.join(dist, 'data');
  for (const e of fs.existsSync(data) ? fs.readdirSync(data, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)) : []) {
    if (e.name === 'eph') kural('/data/eph/*', { 'Cache-Control': degismez });     // içerik özetli parça adları (ephstore.js)
    else kural(`/data/${e.name}${e.isDirectory() ? '/*' : ''}`, { 'Cache-Control': hafta });
  }
  kural('/textures/*', { 'Cache-Control': gun });
  kural('/models/*', { 'Cache-Control': gun });
  kural('/gok/*', { 'Cache-Control': gun });
  kural('/lib/*', { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' });
  // gzip'li uydu/asteroit modelleri tarayıcıda DecompressionStream ile açılır: ham gzip baytı olarak gitmeli (Content-Encoding YOK)
  // Yalnız .gz: aynı klasördeki JSON (damit.json) gzip türüyle gidince Cloudflare onu sıkıştırmıyordu (98 kB yerine 352 kB)
  kural('/models/sats/*.gz', { 'Content-Type': MIME.gz });
  kural('/models/ast/damit/*.gz', { 'Content-Type': MIME.gz });
  if (fs.existsSync(path.join(dist, 'hazir'))) kural('/hazir/*', { 'Cache-Control': 'public, max-age=3600' });   // işlevin yedek verisi (veri/kopyala.mjs)
  kural('/api/yapilandirma', { 'Content-Type': MIME.json, 'Cache-Control': 'public, max-age=300' });
  return k.join('\n\n') + '\n';
}

// yalnız /api/* işlev çalıştırır; durağan dosyalar (ve durağan /api/yapilandirma) Workers kotasından yemez
export const ROUTES = { version: 1, include: ['/api/*'], exclude: ['/api/yapilandirma'] };

// /api/yapilandirma: sunucu.py ile aynı biçim. Google Photorealistic 3D Tiles tarayıcı anahtarı (LS19_GOOGLE_3D_KEY) tarayıcıya gitmek için
// vardır (Google Cloud'da HTTP yönlendiren kısıtlı); derleme ortamında tanımlı değilse {} (google3d.js katmanı kapalı kalır).
export const yapilandirma = (env = process.env) => (env.LS19_GOOGLE_3D_KEY ? { g3dKey: String(env.LS19_GOOGLE_3D_KEY).trim() } : {});

// ---------------------------------------------------------------- denetim
const YASAK_METIN = [/ghp_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{40,}/, /gh[ousr]_[A-Za-z0-9]{30,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\\n]*[A-Za-z0-9+/=]{64,}/, /LS19_VERI_TOKEN\s*[=:]\s*['"][^'"\s]{8,}/];
const METIN_UZ = new Set(['html', 'js', 'css', 'json', 'map', 'svg', 'txt', 'md', 'webmanifest', '']);
export function denetle(dist = DIST, { env = process.env, log = console.log } = {}) {
  const hatalar = [], dosyalar = walk(dist).map((f) => ({ f, r: rel(dist, f), bayt: fs.statSync(f).size }));
  if (!dosyalar.length) hatalar.push('dist boş');
  if (dosyalar.length > SINIR.dosyaSayisi) hatalar.push(`dosya sayısı ${dosyalar.length} > ${SINIR.dosyaSayisi}`);
  const buyuk = dosyalar.filter((d) => d.bayt > SINIR.dosyaBayt);
  for (const d of buyuk) hatalar.push(`25 MiB sınırı aşıldı: ${d.r} (${(d.bayt / MiB).toFixed(2)} MiB)`);
  for (const d of dosyalar) if (!['_headers', '_routes.json'].includes(d.r) && disarida(d.r)) hatalar.push('yayımlanmaması gereken dosya: ' + d.r);
  // sır taraması: bilinen jeton biçimleri ve ortamdaki gerçek değerler
  const sirlar = ['LS19_VERI_TOKEN', 'GITHUB_TOKEN', 'CLOUDFLARE_API_TOKEN', 'BLOB_READ_WRITE_TOKEN'].map((k) => String(env[k] || '').trim()).filter((v) => v.length >= 8);
  for (const d of dosyalar) {
    if (!METIN_UZ.has(uzanti(d.f)) || d.bayt > 16 * MiB) continue;
    const t = fs.readFileSync(d.f, 'utf8');
    if (YASAK_METIN.some((r) => r.test(t)) || sirlar.some((s) => t.includes(s))) hatalar.push('sır benzeri içerik: ' + d.r);
  }
  // varlık bildirimi: dist'teki kopyalar bildirimdeki SHA-256 ile aynı olmalı
  const bildirim = JSON.parse(fs.readFileSync(path.join(ROOT, 'varliklar.json'), 'utf8'));
  let varlik = 0;
  const ozet = new Map(dosyalar.map((d) => [d.r, d]));
  for (const p of Object.values(bildirim.paketler)) {
    if (!p.site) continue;
    for (const [yol, h] of Object.entries(p.dosyalar)) {
      const r = yol.replace(/^web\//, ''), d = ozet.get(r);
      if (!d) { hatalar.push('varlık eksik: ' + r); continue; }
      d.sha = sha256(d.f); varlik++;
      if (d.sha !== h) hatalar.push('SHA-256 tutmuyor: ' + r);
    }
  }
  const headers = fs.existsSync(path.join(dist, '_headers')) ? fs.readFileSync(path.join(dist, '_headers'), 'utf8') : '';
  const kuralSayisi = headers.split(/\n\s*\n/).filter((b) => b.trim()).length;
  if (kuralSayisi > SINIR.headersKural) hatalar.push(`_headers kural sayısı ${kuralSayisi} > ${SINIR.headersKural}`);
  if (headers.split('\n').some((l) => l.length > 2000)) hatalar.push('_headers satırı 2000 karakteri aşıyor');
  log(`denetim: ${dosyalar.length} dosya, ${(dosyalar.reduce((a, d) => a + d.bayt, 0) / MiB).toFixed(1)} MiB, en büyük ${(Math.max(0, ...dosyalar.map((d) => d.bayt)) / MiB).toFixed(2)} MiB, ${varlik} varlık SHA-256 doğrulandı, _headers ${kuralSayisi} kural`);
  return { hatalar, dosyalar, varlik, kuralSayisi };
}

export function envanter(dosyalar, cikti = CIKTI) {
  fs.mkdirSync(cikti, { recursive: true });
  const liste = dosyalar.map((d) => ({ yol: d.r, bayt: d.bayt, sha256: d.sha || sha256(d.f), mime: MIME[uzanti(d.f)] || MIME[''] })).sort((a, b) => b.bayt - a.bayt);
  const toplam = liste.reduce((a, d) => a + d.bayt, 0);
  const klasor = {};
  for (const d of liste) { const k = d.yol.includes('/') ? d.yol.split('/')[0] + '/' : '(kök)'; klasor[k] = klasor[k] || { n: 0, bayt: 0 }; klasor[k].n++; klasor[k].bayt += d.bayt; }
  const tur = {};
  for (const d of liste) { const u = uzanti(d.yol) || '(yok)'; tur[u] = tur[u] || { n: 0, bayt: 0 }; tur[u].n++; tur[u].bayt += d.bayt; }
  const rapor = { uretim: new Date().toISOString(), dosya: liste.length, bayt: toplam, sinir: SINIR, asan: liste.filter((d) => d.bayt > SINIR.dosyaBayt).map((d) => d.yol), klasor, tur, dosyalar: liste };
  fs.writeFileSync(path.join(cikti, 'envanter.json'), JSON.stringify(rapor, null, 1));
  const mb = (b) => (b / MiB).toFixed(2);
  const md = ['# LS19 Cloudflare Pages — varlık envanteri', '', `Üretim: ${rapor.uretim} · ${liste.length} dosya · ${mb(toplam)} MiB · 25 MiB'ı aşan: ${rapor.asan.length ? rapor.asan.join(', ') : 'yok'}`, '',
    '| Klasör | Dosya | MiB |', '|---|---:|---:|', ...Object.entries(klasor).sort((a, b) => b[1].bayt - a[1].bayt).map(([k, v]) => `| ${k} | ${v.n} | ${mb(v.bayt)} |`), '',
    '| Uzantı | Dosya | MiB |', '|---|---:|---:|', ...Object.entries(tur).sort((a, b) => b[1].bayt - a[1].bayt).map(([k, v]) => `| ${k} | ${v.n} | ${mb(v.bayt)} |`), '',
    '## En büyük 25 dosya', '', '| Yol | MiB | MIME | SHA-256 |', '|---|---:|---|---|', ...liste.slice(0, 25).map((d) => `| ${d.yol} | ${mb(d.bayt)} | ${d.mime} | \`${d.sha256.slice(0, 16)}…\` |`), ''];
  fs.writeFileSync(path.join(cikti, 'envanter.md'), md.join('\n'));
  return rapor;
}

// ---------------------------------------------------------------- derleme
export function derle({ log = console.log, env = process.env } = {}) {
  if (!fs.existsSync(path.join(WEB, 'lib', 'occt', 'occt-import-js.wasm'))) throw new Error('web/lib/occt eksik: önce "npm ci" (postinstall tools/occt_kopyala.mjs)');
  log('1/5 varlık bildirimi (SHA-256)…');
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'varliklar.mjs'), 'denetle', '--site'], { stdio: 'inherit', cwd: ROOT });
  log('2/5 web/ → dist/ kopyası…');
  fs.rmSync(DIST, { recursive: true, force: true });
  let n = 0, atlanan = 0;
  for (const f of walk(WEB)) {
    const r = rel(WEB, f);
    if (disarida(r)) { atlanan++; continue; }
    const h = path.join(DIST, r);
    fs.mkdirSync(path.dirname(h), { recursive: true });
    fs.copyFileSync(f, h); n++;
  }
  log(`   ${n} dosya kopyalandı, ${atlanan} dosya dışarıda bırakıldı`);
  log('3/5 küçültme (tools/kucult.mjs)…');
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'kucult.mjs'), DIST], { stdio: 'inherit', cwd: ROOT });
  execFileSync(process.execPath, [path.join(BURASI, 'veri', 'kopyala.mjs'), path.join(DIST, 'hazir')], { stdio: 'inherit' });
  log('4/5 _headers, _routes.json, api/yapilandirma, 404.html…');
  fs.mkdirSync(path.join(DIST, 'api'), { recursive: true });
  fs.writeFileSync(path.join(DIST, 'api', 'yapilandirma'), JSON.stringify(yapilandirma(env)));
  fs.writeFileSync(path.join(DIST, '_headers'), headersMetni(DIST));
  fs.writeFileSync(path.join(DIST, '_routes.json'), JSON.stringify(ROUTES, null, 1) + '\n');
  // 404.html: yoksa Pages her bilinmeyen yola index.html'i 200 ile döndürür (tek sayfa uygulaması varsayımı); eksik doku/model isteği HTML almasın
  if (!fs.existsSync(path.join(DIST, '404.html'))) fs.writeFileSync(path.join(DIST, '404.html'), SAYFA_404);
}
export const SAYFA_404 = '<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 · LS19</title>'
  + '<body style="font:16px system-ui,sans-serif;background:#05070c;color:#dfe6f3;display:grid;place-items:center;min-height:100vh;margin:0">'
  + '<main style="text-align:center"><h1 style="font-weight:500">404</h1><p>Bu adres bulunamadı · Page not found</p><p><a href="/" style="color:#8ab4ff">LS19</a></p></main></body></html>\n';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (!process.argv.includes('--denetle')) derle();
    console.log('5/5 denetim ve envanter…');
    const d = denetle(DIST);
    const e = envanter(d.dosyalar);
    console.log(`envanter: ${path.relative(ROOT, path.join(CIKTI, 'envanter.md'))} (${e.dosya} dosya, ${(e.bayt / MiB).toFixed(1)} MiB)`);
    if (d.hatalar.length) { console.error('DERLEME DURDU:\n  - ' + d.hatalar.slice(0, 40).join('\n  - ')); process.exit(1); }
    console.log('TAMAM: deploy/cloudflare/dist yayına hazır');
  } catch (e) { console.error('DERLEME DURDU: ' + (e.message || e)); process.exit(1); }
}
