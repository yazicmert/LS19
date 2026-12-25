// lookstar19 derlemesinden önce: asteroit ve uydu şekil modellerini (GLB) site/public/models/{ast,sat}/ altına koyar.
// Modeller git'te değil (ağır varlıklar GitHub sürüm paketinde: varliklar.json, docs/varliklar.md). Her kaynak dosya sha256 özetiyle
// denetlenir ve sırayla şuradan alınır:
//   1) depodaki web/models/... (LS19 varlıkları indirilmişse);  2) derleme önbelleği .next/cache/lookstar19-models (Vercel derlemeler
//   arasında .next/cache'i saklar: paket her seferinde inmez);  3) paket sürümden indirilir (zaman aşımı, üç deneme), gerekenler açılır.
// Asteroit modelleri olduğu gibi kopyalanır; uydu modelleri pakette .glb.gz: açılarak yazılır. Özeti tutmayan dosya yayına girmez.
// varliklar.json depo kökündedir: Vercel'de kök dizin "site" iken "Include files outside the root directory" açık kalmalı (varsayılan).
// Kullanım: node scripts/modeller.mjs (site/ içinden; npm run build bunu prebuild olarak çalıştırır)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bucketOf, encodeBucket } from '../lib/damit.js';
import { TYPE_KEYS } from '../lib/sattype.js';
import { diskler } from './diskler.mjs';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.resolve(SITE, '..');
const CACHE = path.join(SITE, '.next/cache/lookstar19-models'), MAN = path.join(ROOT, 'varliklar.json');
const die = (m) => { console.error(`modeller: ${m}`); process.exit(1); };
if (!fs.existsSync(MAN)) die(`${path.relative(SITE, MAN)} yok. Depo kökü derlemede görünmüyor: Vercel'de Settings → Build → "Include files outside the root directory in the Build Step" açık olmalı.`);
const man = JSON.parse(fs.readFileSync(MAN, 'utf8'));
const readData = (f) => JSON.parse(fs.readFileSync(path.join(SITE, 'data', f), 'utf8')).objects;
// paketteki bir klasörün dosyaları (bildirimden): anahtar = dosya adı
const inPack = (pk, dir) => Object.keys((man.paketler[pk] || {}).dosyalar || {}).filter((p) => p.startsWith(dir)).map((p) => p.slice(dir.length));

// küme: paket, kaynak yolu (depoda ve pakette), çıktı yolu, açma
const SETS = [
  { pk: 'asteroit', out: 'ast', keys: readData('asteroids.json').map((o) => o.model.key), src: (k) => `web/models/ast/${k}.glb`, gz: false },
  // lro, tess: katalog dışında da kurulur (gezegen sayfalarındaki Ay görevlerinin modeli; lib/craft.js)
  { pk: 'uydu', out: 'sat', keys: [...new Set([...readData('satellites.json').map((o) => o.model.key), 'lro', 'tess'])], src: (k) => `web/models/sats/${k}.glb.gz`, gz: true },
  // gezegen sayfalarının küre dokuları (Solar System Scope CC BY 4.0; Plüton NASA/JHUAPL/SwRI; Ay ve Dünya NASA): public/tex/ altına adıyla
  { pk: 'doku', dir: 'public/tex', label: 'doku', keys: ['planets/mercury.jpg', 'planets/venus.jpg', 'planets/mars.jpg', 'planets/jupiter.jpg', 'planets/saturn.jpg', 'planets/saturn_ring.png', 'planets/uranus.jpg', 'planets/neptune.jpg', 'moon_color_lo.webp', 'earth_day_lo.webp'],
    src: (k) => `web/textures/${k}`, gz: false, name: (k) => path.basename(k) },
  // Plüton'un bütün küresi (NASA Eyes küp haritası, New Horizons; görüntülenmemiş güney gri; tools/model/kup_esdik.py): o da public/tex/ altına
  { pk: 'gok', dir: 'public/tex', label: 'gok-gezegen', keys: inPack('gok', 'web/gok/gezegen/'), src: (k) => `web/gok/gezegen/${k}`, gz: false, name: (k) => k },
  // büyük uyduların dokuları ve küçük uyduların şekil modelleri (NASA Eyes on the Solar System; tools/model/arac.mjs, tools içi küp→eşdikdörtgen)
  { pk: 'gok', dir: 'public/gok/tex', label: 'gok-tex', keys: inPack('gok', 'web/gok/tex/'), src: (k) => `web/gok/tex/${k}`, gz: false, name: (k) => k },
  { pk: 'gok', dir: 'public/gok/sekil', label: 'gok-sekil', keys: inPack('gok', 'web/gok/sekil/'), src: (k) => `web/gok/sekil/${k}`, gz: false, name: (k) => k },
  // gezegen görevlerinin uzay aracı modelleri (NASA Eyes, NASA 3D Resources, science.nasa.gov; tools/model/arac.mjs)
  { pk: 'arac', dir: 'public/models/craft', label: 'arac', keys: inPack('arac', 'web/models/craft/'), src: (k) => `web/models/craft/${k}`, gz: false, name: (k) => k },
  // NASA modeli olmayan uyduların bizim çizdiğimiz modelleri; pakettekilerin yalnız sayfada gösterilenleri (lib/sattype.js TYPE_KEYS) (tools/uydu_tipleri.py: Blender, bu projede üretildi)
  { pk: 'tip', dir: 'public/models/tip', label: 'tip', keys: TYPE_KEYS.map((k) => `${k}.glb`), src: (k) => `web/models/tip/${k}`, gz: false, name: (k) => k },
  // ışık eğrisi şekil modelleri (DAMIT): ham parçalar yayına girmez, aşağıda kovalara bölünür
  { pk: 'asteroit', dir: '.next/cache/lookstar19-damit', label: 'damit', keys: inPack('asteroit', 'web/models/ast/damit/'), src: (k) => `web/models/ast/damit/${k}`, gz: false, name: (k) => k },
];
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
// aynı klasöre yazan kümeler (public/tex: doku ve gok-gezegen) birbirinin dosyasını silmesin: istenenler klasör başına
const outDir = (S) => path.join(SITE, S.dir || path.join('public/models', S.out)), outNameOf = (S) => S.name || ((k) => `${k}.glb`);
const wantIn = new Map();
for (const S of SETS) { const d = outDir(S); if (!wantIn.has(d)) wantIn.set(d, new Set()); for (const k of S.keys) wantIn.get(d).add(outNameOf(S)(k)); }

// Yeni bir paket Release'e, dal gönderildikten birkaç dakika sonra (gezegen-varliklari.yml üretip yükleyince) girer; Vercel ise derlemeye
// hemen başlar. Paket henüz yoksa (404) derleme hemen düşmez: 20 saniyede bir, en çok 10 dakika bekler. Öteki hatalarda üç deneme.
const WAIT_404 = 30, WAIT_404_MS = 20_000;
async function download(url, dest, tries = 3) {
  for (let k = 1, w = 0; ; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(180_000), headers: { 'User-Agent': 'lookstar19-build' } });
      if (r.status === 404 && w < WAIT_404) {
        w++; k--;
        console.warn(`modeller: ${path.basename(url)} henüz Release'te yok (iş akışı yüklüyor olabilir); ${WAIT_404_MS / 1000} sn sonra yeniden (${w}/${WAIT_404})`);
        await new Promise((res) => setTimeout(res, WAIT_404_MS)); continue;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 1024) throw new Error(`yanıt çok kısa (${buf.length} B)`);           // içerik denetimi: her dosyanın özeti (aşağıda)
      fs.writeFileSync(dest, buf); return;
    } catch (e) {
      if (k >= tries) throw new Error(`${url}: ${e.message}`);
      console.warn(`modeller: indirme ${k}. denemede olmadı (${e.message}); ${2 * k} sn sonra yeniden`);
      await new Promise((r) => setTimeout(r, 2000 * k));
    }
  }
}

for (const S of SETS) {
  const pk = man.paketler && man.paketler[S.pk];
  if (!pk || !pk.dosyalar) die(`varliklar.json içinde "${S.pk}" paketi yok`);
  const hashOf = (k) => pk.dosyalar[S.src(k)], good = (p, k) => fs.existsSync(p) && sha(p) === hashOf(k);
  const noHash = S.keys.filter((k) => !hashOf(k));
  if (noHash.length) die(`"${S.pk}" paketinde olmayan model: ${noHash.join(', ')} (site/data ile varliklar.json uyuşmuyor)`);
  const OUT = outDir(S), cdir = path.join(CACHE, S.out || S.label), outName = outNameOf(S);
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(cdir, { recursive: true });
  const cacheOf = (k) => path.join(cdir, path.basename(S.src(k)));
  // doğrulanmış kaynağı çıktıya yaz (geçici adla yazıp yeniden adlandırma: yarıda kalan dosya yayına girmez)
  const place = (src, k) => {
    const dst = path.join(OUT, outName(k)), tmp = `${dst}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, S.gz ? zlib.gunzipSync(fs.readFileSync(src)) : fs.readFileSync(src)); fs.renameSync(tmp, dst);
  };
  const from = { depo: 0, onbellek: 0, indirme: 0 }, missing = [];
  for (const k of S.keys) {
    const local = path.join(ROOT, S.src(k));
    if (good(local, k)) { place(local, k); fs.copyFileSync(local, cacheOf(k)); from.depo++; continue; }
    if (good(cacheOf(k), k)) { place(cacheOf(k), k); from.onbellek++; continue; }
    missing.push(k);
  }
  if (missing.length) {
    const url = `https://github.com/${man.depo}/releases/download/${man.etiket}/${pk.ad}`, tmp = fs.mkdtempSync(path.join(os.tmpdir(), `ls19-${S.out}-`));
    console.log(`modeller: ${S.pk}: ${missing.length} model eksik, ${pk.ad} indiriliyor`);
    try {
      const tar = path.join(tmp, pk.ad);
      await download(url, tar);
      execFileSync('tar', ['-xf', tar, '-C', tmp, ...missing.map(S.src)]);
      for (const k of missing) {
        const src = path.join(tmp, S.src(k));
        if (!good(src, k)) die(`${S.src(k)}: paketteki dosyanın özeti varliklar.json'la tutmuyor`);
        place(src, k); fs.copyFileSync(src, cacheOf(k)); from.indirme++;
      }
    } catch (e) { die(e.message); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  // listede olmayan eski modeller (cisim çıkarıldıysa) yayından kalkar
  const want = wantIn.get(OUT);
  for (const f of fs.readdirSync(OUT)) if (!want.has(f)) fs.rmSync(path.join(OUT, f), { force: true });
  console.log(`modeller: ${S.pk}: ${S.keys.length} dosya hazır (${Object.entries(from).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ')})`);
}
// kart ve şerit diskleri: indirilen dokulardan gösterim boyunda küçük kopyalar (scripts/diskler.mjs)
{
  const { n, bayt } = await diskler(SITE).catch((e) => die(`diskler: ${e.message}`));
  console.log(`modeller: disk: ${n} disk, ${Math.round(bayt / 1024)} kB`);
}
// doğrulanmış ışık eğrisi modelleri (data/damit.json; scripts/sekiller.mjs) → public/models/damit/<kova>.bin: sayfa ~40 kB indirir, 35 MB'lık paketi değil
{
  const ham = path.join(SITE, '.next/cache/lookstar19-damit'), OUT = path.join(SITE, 'public/models/damit'), idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'web/models/ast/damit/damit.json'), 'utf8')).m;
  const list = JSON.parse(fs.readFileSync(path.join(SITE, 'data/damit.json'), 'utf8')).rows.map((r) => r[0]), parca = new Map(), kova = new Map();
  for (const des of list) {
    const m = idx[des]; if (!m) die(`DAMIT dizininde ${des} yok: site/scripts/sekiller.mjs yeniden çalıştırılmalı`);
    const [sh, off, nv, nf] = m;
    if (!parca.has(sh)) parca.set(sh, zlib.gunzipSync(fs.readFileSync(path.join(ham, `damit_${String(sh).padStart(3, '0')}.bin.gz`))));
    const b = bucketOf(des); if (!kova.has(b)) kova.set(b, []);
    kova.get(b).push([des, parca.get(sh).subarray(off, off + (nv + nf) * 6), nv, nf]);
  }
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  for (const [b, items] of kova) fs.writeFileSync(path.join(OUT, `${b}.bin`), encodeBucket(items));
  console.log(`modeller: damit: ${list.length} şekil, ${kova.size} dosya`);
}
// Apollo Ay modülü (git'te: web/models/lander.glb, tools/apollo_modelleri.mjs; NASA 3D Resources) Apollo iniş görevlerinin araç modeli
fs.copyFileSync(path.join(ROOT, 'web/models/lander.glb'), path.join(SITE, 'public/models/craft/apollo_lm.glb'));
console.log('modeller: Apollo Ay modülü kopyalandı');
