// Ana doku planı (temel3b/dokuplani.js) ve yükleme hattı (temel3b/doku.js, scene.js World.load) doğrulaması (Node 20+): cd web && node test/test_texplan.js
//  1) plandaki her dosya var; "lo" (düşük bellek) boyutu gerçek boyutun en-boy oranını korur ve gerçekten küçültür
//  2) R8 (red) dokuları gölgelendiricide yalnız .r ile okunur (yoksa G/B kanalı 0 gelir ve görüntü bozulur)
//  3) World.build'in beklediği doku anahtarlarının hepsi planda (ya da dem/model); nearest haritası texelFetch ile okunur
//  4) lowMemoryFrom doğruluk tablosu (?lowmem=1/0 her şeyden önce gelir)
//  5) yükleme hattı sözleşmeleri: bitmap kapatma yalnız GPU yüklemesinden sonra, yedek yol, derleme zaman aşımı, bağlam kaybı, boyut userData'dan
//  6) ilk yükleme her cihazda önceden küçültülmüş dosyalar (index.html erken indirmesi aynı liste; KTX2 ya da ?ktx=0 ise WebP); masaüstü tam çözünürlüğe yükseltir
//  (KTX2 dosyalarının kendisi: test/test_ktx2.js)
import fs from 'fs';
import { TEX, lowMemoryFrom, fileFor, UPGRADE, ktxWanted, moonFirst, laterKeys } from '../js/temel3b/dokuplani.js';
import { sceneSrc, tilesSrc, surfaceSrc } from './scenesrc.js';
import { appSrc } from './appsrc.js';

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const rd = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const tex = (f) => new URL(`../textures/${f}`, import.meta.url);

// görüntü boyutu: PNG IHDR / JPEG SOF / WebP (VP8, VP8L, VP8X)
function dims(file) {
  const b = fs.readFileSync(tex(file));
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const c = b.toString('latin1', 12, 16);
    if (c === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (c === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
    if (c === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    return null;
  }
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

// ---------------------------------------------------------------- 1) plan ↔ dosyalar
{
  const keys = TEX.map((s) => s.key), uniq = new Set(keys).size === keys.length && new Set(TEX.map((s) => s.f)).size === TEX.length;
  check('plan: anahtarlar ve dosyalar tekil', uniq, keys.join(','));
  const missing = TEX.filter((s) => !fs.existsSync(tex(s.f))).map((s) => s.f);
  check('plan: her dosya web/textures içinde var', missing.length === 0, missing.join(','));
  const bad = [], info = [];
  for (const s of TEX) {
    const d = dims(s.f); if (!d) { bad.push(`${s.f}: boyut okunamadı`); continue; }
    if (s.lo) {
      const ratio = Math.abs(s.lo[0] / s.lo[1] - d[0] / d[1]) < 1e-3, smaller = s.lo[0] < d[0] && s.lo[1] < d[1], enough = s.lo[0] * 2 >= d[0] * 0.5;        // en-boy oranı korunur; küçülür; ≥ ¼ alan
      if (!ratio || !smaller || !enough) bad.push(`${s.f}: ${d.join('×')} → ${s.lo.join('×')}`);
      info.push(`${s.f} ${d.join('×')}→${s.lo.join('×')}`);
    }
  }
  check('plan: düşük bellek boyutları en-boy oranını korur, küçültür ve ¼ alandan az değil', bad.length === 0, bad.join('; ') || info.slice(0, 2).join(', ') + '…');
  // WebP ana dosyalar, önceden küçültülmüş düşük bellek dosyaları, özgün yedekler (tools/doku_webp.py)
  const fbBad = TEX.filter((s) => !s.fb || !fs.existsSync(tex(s.fb)) || String(dims(s.fb)) !== String(dims(s.f))).map((s) => s.f);
  check('plan: her WebP dokunun özgün yedeği (JPG/PNG) var ve aynı boyutta', fbBad.length === 0, fbBad.join(','));
  const loBad = TEX.filter((s) => s.lo && (!s.flo || !fs.existsSync(tex(s.flo)) || String(dims(s.flo)) !== String(s.lo))).map((s) => s.flo || s.f);
  check('plan: "lo" boyutlu her dokunun önceden küçültülmüş dosyası var, boyutu tam lo', loBad.length === 0 && TEX.every((s) => !s.flo || s.lo), loBad.join(','));
  check('plan: tüm ana dosyalar WebP', TEX.every((s) => /\.webp$/.test(s.f)));
  const mhs = TEX.find((s) => s.key === 'mh'), p1 = fileFor(TEX[0], true), p2 = fileFor(TEX[0], false), p3 = fileFor(TEX[0], true, true), pm = fileFor(mhs, true), pmf = fileFor(mhs, true, true);
  check('fileFor: düşük bellekte küçük dosya (yeniden küçültme yok), tam katmanda ana dosya, yedekte özgün dosya + cihazda küçültme; yükseklik haritası yedekte küçültülmez (paketli 16 bit)',
    p1.file === TEX[0].flo && p1.spec.lo === null && p2.file === TEX[0].f && p2.spec === TEX[0] && p3.file === TEX[0].fb && p3.spec.lo === TEX[0].lo && pm.file === 'moon_height_lo.webp' && pm.spec.lo === null && pmf.file === 'moon_height.png' && pmf.spec.lo === null);
  const first = TEX.reduce((a, s) => a + fs.statSync(tex(fileFor(s, true).file)).size, 0), whole = TEX.reduce((a, s) => a + fs.statSync(tex(s.f)).size, 0);
  check('ilk yükleme (önceden küçültülmüş dosyalar) tam çözünürlüğün en çok %40\'ı', first <= 0.4 * whole, `${(first / 1e6).toFixed(1)} MB / ${(whole / 1e6).toFixed(1)} MB`);
  const sz = (lo) => TEX.reduce((a, s) => a + fs.statSync(tex(fileFor(s, lo).file)).size, 0) / 1e6, szOld = TEX.reduce((a, s) => a + fs.statSync(tex(s.fb)).size, 0) / 1e6;
  check('indirme: WebP masaüstünde özgünden ≥ %25, düşük bellekte ≥ %60 az', sz(false) <= 0.75 * szOld && sz(true) <= 0.4 * szOld, `özgün ${szOld.toFixed(1)} MB → masaüstü ${sz(false).toFixed(1)} MB, düşük bellek ${sz(true).toFixed(1)} MB`);
  // bellek: RGBA8 (+mip %33) varsayımıyla toplam GPU belleği; R8 ve düşük bellek katmanı belirgin düşürür
  const mem = (lo) => TEX.reduce((a, s) => { const d = lo && s.lo ? s.lo : dims(s.f); return a + d[0] * d[1] * (s.red ? 1 : 4) * (s.nearest ? 1 : 4 / 3); }, 0) / 1e6;
  const full = mem(false), low = mem(true);
  check('bellek: tam katman ≤ 1000 MB, düşük bellek katmanı ≤ 300 MB', full <= 1000 && low <= 300, `${full.toFixed(0)} MB / ${low.toFixed(0)} MB`);
}

// ---------------------------------------------------------------- 2) R8 yalnız .r ile okunur
{
  const src = sceneSrc();
  const names = { clouds: 'cloudMap', spec: 'specMap' };
  for (const s of TEX.filter((t) => t.red)) {
    const u = names[s.key], uses = [...src.matchAll(new RegExp(`texture2D\\(\\s*${u}\\s*,[^;]*?\\)(\\.[a-z]+)?`, 'g'))];
    // eşleşme içinde iç içe parantez olabilir: kanal seçiciyi doğrudan çağrının hemen sonrasında ara
    const calls = [...src.matchAll(new RegExp(`texture2D\\(\\s*${u}\\s*,\\s*[a-zA-Z0-9_.]+\\s*\\)(\\.[a-z]+)?`, 'g'))];
    const chans = calls.map((m) => m[1] || '(yok)');
    check(`${s.f} (R8): gölgelendiricide ${u} yalnız .r ile okunur`, calls.length > 0 && chans.every((c) => c === '.r') && uses.length === calls.length, `${calls.length} okuma: ${chans.join(',')}`);
  }
  const nearest = TEX.filter((s) => s.nearest).map((s) => s.key);
  check('nearest: yalnız LOLA yükseklik haritası (mh); köşe gölgelendiricisinde texelFetch ile okunur', nearest.join() === 'mh' && /texelFetch\(\s*heightMap/.test(src), nearest.join());
}

// ---------------------------------------------------------------- 3) World.build anahtarları
{
  const src = sceneSrc(), build = src.slice(src.indexOf('  build(A) {'), src.indexOf('  buildMarkers(')) + rd('../js/gezegen3b/cisimler.js');
  const used = new Set([...build.matchAll(/\bA\.([a-zA-Z]+)\b/g)].map((m) => m[1]));
  const planKeys = new Set(TEX.map((s) => s.key)), extra = new Set(['dem']);
  const unknown = [...used].filter((k) => !planKeys.has(k) && !extra.has(k)), unused = [...planKeys].filter((k) => !used.has(k));
  check('World.build: kullandığı her doku anahtarı planda; plandaki her doku kullanılıyor', unknown.length === 0 && unused.length === 0, `bilinmeyen: ${unknown.join(',') || '-'}; kullanılmayan: ${unused.join(',') || '-'}`);
}

// ---------------------------------------------------------------- 4) lowMemoryFrom
{
  const L = lowMemoryFrom, chrome = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120', phone = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) Mobile Safari';
  const rows = [
    [{}, false], [{ ua: chrome }, false], [{ ua: chrome, deviceMemory: 8 }, false], [{ ua: chrome, deviceMemory: 4 }, true], [{ ua: chrome, deviceMemory: 2 }, true],
    [{ ua: phone }, true], [{ ua: phone, deviceMemory: 8 }, true], [{ ua: 'iPhone' }, true],
    [{ search: '?lowmem=1', ua: chrome, deviceMemory: 16 }, true], [{ search: '?lowmem=0', ua: phone, deviceMemory: 2 }, false], [{ search: '?a=1&lowmem=1' }, true], [{ search: '?lowmem=x', ua: chrome }, false],
  ];
  const bad = rows.filter(([o, w]) => L(o) !== w).map(([o, w]) => `${JSON.stringify(o)} → ${!w}`);
  check('lowMemoryFrom: ?lowmem=1/0 her şeyden önce; deviceMemory ≤ 4 GB ve mobil UA düşük bellek', bad.length === 0, bad.join('; '));
}

// ---------------------------------------------------------------- 5) hat sözleşmeleri (kaynak denetimi)
{
  const tl = rd('../js/temel3b/doku.js'), sc = sceneSrc(), tiles = tilesSrc();
  check('texload: createImageBitmap seçenekleri flipY + premultiplyAlpha none + colorSpaceConversion none (WebGL ImageBitmap\'te bu ayarları yok sayar)', /imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none'/.test(tl) && /t\.flipY = false/.test(tl));
  check('texload: tarayıcı flipY desteğini yoklar, desteklemiyorsa <img> yedeği (decodeImage)', /bitmapSupported/.test(tl) && /useBm \? (await )?decodeBitmap/.test(tl) && /decodeImage/.test(tl));
  check('texload: çözülmüş piksel belleği (release: bitmap.close / tuval 0×0) yalnız initTexture başarılı olunca bırakılır; başarısızsa bırakılmaz (ilk çizimde yeniden denenir)', /try \{ renderer\.initTexture\(t\); \} catch \(e\) \{ return; \}[^\n]*\n\s*if \(probe\) \{/.test(tl) && /\n  t\.userData\.release\(\);/.test(tl) && /\(\) => bm\.close\(\)/.test(tl) && /cv\.width = cv\.height = 0/.test(tl));
  check('texload: R8 yüklemesi GL hatası verirse (tarayıcı ImageBitmap → RED desteklemiyor) doku atılıp RGBA olarak yeniden yüklenir; sonraki R8 dokular baştan RGBA (bulut/özyansıma kaybolmaz)', /t\.dispose\(\); t\.format = THREE\.RGBAFormat; t\.needsUpdate = true;\s*\n?\s*try \{ renderer\.initTexture\(t\)/.test(tl) && /drain\(\)/.test(tl) && /r8 = gl\.getError\(\) === gl\.NO_ERROR/.test(tl) && /t\.format === THREE\.RedFormat && r8 === false\) \{ t\.format = THREE\.RGBAFormat/.test(tl));
  const getErr = (tl.match(/gl\.getError\(\)/g) || []).length;
  check('texload: eşzamanlı gl.getError (GPU kuyruğunu bekler) yalnız ilk R8 denetiminde ve bantlı yüklemenin sonunda (çit beklendikten sonra) bir kez; öteki yüklemeler beklemeden', getErr === 3 && (tl.match(/const err = gl\.getError\(\);/g) || []).length === 1 && /if \(idle && BANDED && t\.isCompressedTexture\)/.test(tl) && /const probe = t\.format === THREE\.RedFormat && r8 === null;/.test(tl) && /if \(probe\) drain\(\);/.test(tl), `${getErr} çağrı`);
  check('texload: düşük bellek katmanı üç yolda da çalışır: resize destekli bitmap, resize\'ı yok sayan tarayıcı (tuvalle küçült), <img> yedek yolu (tuvalle küçült)', /opt\.resizeWidth = want\[0\]/.test(tl) && /bm\.width !== want\[0\] \|\| bm\.height !== want\[1\]/.test(tl) && /downscale\(bm, want\[0\], want\[1\]\)/.test(tl) && /downscale\(img, s\.lo\[0\], s\.lo\[1\]\)/.test(tl) && /decodeImage\(blob, s, lowmem\)/.test(tl));
  check('tiles: parça çözme de aynı flipY yoklamasını kullanır (flipY\'yi yok sayan tarayıcıda parçalar ters çıkmasın); yoklama başarısızsa <img> yolu', /import \{ bitmapSupported \} from '\.\.\/temel3b\/index\.js'/.test(tiles) && /if \(await bitmapSupported\(\)\)/.test(tiles) && /t\.flipY = true; return t;/.test(tiles));
  check('bağlam kaybı: 30 sn içinde ikinci kayıpta yenileme yok; onContextProblem ile kullanıcıya "sayfayı yenile" bildirilir (sessiz bozulma yok)', /else if \(this\.onContextProblem\) this\.onContextProblem\(\)/.test(sc) && /world\.onContextProblem = \(\) => \{/.test(appSrc()) && /Sayfayı yenile/.test(appSrc()));
  check('texload: yükleme boyutları userData.size\'da saklanır (kapatılan bitmap\'te image.width 0 olur)', /userData\.size = \[w, h\]/.test(tl) && /userData\.size/.test(sc) && !/A\.mh\.image/.test(sc));
  check('texload: nearest/mip ayarı yükleme öncesi (finish) yapılır; build() sonradan değiştirmez', /nearest\) \{ t\.magFilter = t\.minFilter = THREE\.NearestFilter; t\.generateMipmaps = false/.test(tl) && !/A\.mh\.(magFilter|minFilter|generateMipmaps|flipY)/.test(sc));
  check('texload: R8 yalnız bitmap yolunda (yedek yol RGBA: eski davranış)', /if \(s\.red\) \{ t\.format = THREE\.RedFormat/.test(tl) && !/decodeImage[\s\S]{0,400}RedFormat/.test(tl));
  check('World.load: dokular (her cihazda önce küçük dosyalar), arazi verisi ve modeller birlikte iner; derleme ardından ready', /Promise\.all\(\[loadTextures\(this\.renderer, base, \{ specs: first, lowmem: true, conc: lowmem \? 2 : 3, tick \}\)/.test(sc) && /this\.arac\.yukle\(base, \{ ertele: deferModels, tick \}\)\]\)/.test(sc) && /await this\.precompile\(\);[^]*this\.ready = true/.test(sc) && /first\.length \* 2 \+ \(deferModels \? 2 : 5\)/.test(sc));
  check('precompile: derleme sırasında checkShaderErrors kapalı (paralel derleme), sonra eski değer ve bağlama durumu denetimi; 10 sn zaman aşımı; eklenti yoksa eşzamanlı compile (uyarı yok)', /checkShaderErrors = false/.test(sc) && /finally \{ r\.debug\.checkShaderErrors = was;/.test(sc) && /LINK_STATUS/.test(sc) && /setTimeout\(res, 10000\)/.test(sc) && /extensions\.has\('KHR_parallel_shader_compile'\)/.test(sc) && /else r\.compile\(kok, camera, hedef\);/.test(sc) && /await derle\(r, scene, camera, null\)/.test(sc) && /await sahneDerle\(this\.renderer, this\.scene, this\.camera, this\.warmMats\)/.test(sc));
  check('bağlam kaybı: webglcontextlost preventDefault; geri gelince bir kez yenile (30 sn içinde ikinci kayıpta döngü yok)', /webglcontextlost[^\n]*preventDefault/.test(sc) && /webglcontextrestored/.test(sc) && /ls19\.ctxReload/.test(sc) && /Date\.now\(\) - last > 30000/.test(sc));
  check('precompile: bindirme katmanlarının saydam geçiş malzemesi (warmMaterial) de derlenir, sonra sahneden çıkarılır; malzeme atılmaz (warmMats)', /warmMaterial\(\) \{[^]*m\.transparent = true/.test(tiles) && /isinacak\(\) \{ return this\.katmanlar\.filter\(\(L\) => L\.overlay\)\.map\(\(L\) => L\.warmMaterial\(\)\)/.test(sc) && /this\.warmMats = this\.yuzey\.isinacak\(\)/.test(sc) && /for \(const o of gecici\) \{ scene\.remove\(o\); o\.geometry\.dispose\(\); \}/.test(sc));
  {
    const app = appSrc();
    check('app.js: görev motorunda ilk durum gelmeden sahne çizilmez (konumlanmamış ~2,2 M üçgen); yükleme örtüsü ilk gerçek kare GPU\'da bitince kalkar, durum gelmezse 1,5 sn sonra', /const placed = S\.MODE === 'sky' \? skyPlaced : ascent\.active \|\| !!S\.latest;/.test(app) && /function skyFrame\(ms, now, dt\) \{\s*skyPlaced = true;/.test(app) && /if \(!S\.designing && placed\) \{ world\.render\(\); staleCleared = false; \}/.test(app) && /else if \(S\.MODE === 'sky' && !placed && !staleCleared\) \{ world\.renderer\.clear\(\); staleCleared = true; \}/.test(app)
      && /revealAt = performance\.now\(\) \+ 1500/.test(app) && /function reveal\(drawn\)[^]*gl\.readPixels\(0, 0, 1, 1/.test(app) && !/world\.resetDynamic\(\);\n\s*\$\('#loading'\)\.style\.display = 'none';/.test(app));
  }
  {
    const warm = rd('../js/temel3b/derle.js'), warmGovde = warm.slice(warm.indexOf('async function katmanDerle('), warm.indexOf('export function gizliyiCiz('));
    const app = appSrc(), inst = fs.readFileSync(new URL('../js/uydu3b/ornek.js', import.meta.url), 'utf8');
    check('gökyüzü katmanlarının programları ilk gökyüzü karesinde, gökyüzü ışıklarıyla ısıtılır (uydu/asteroit noktaları, aile modelleri yüklenince); yalnız vekiller derlenir, nesneler 1. sahneden', /skyWarm = \[S\.sats\.points, S\.asts\.points\];/.test(app) && /S\.sats\.inst\.onReady = \(\) => skyWarm\.push\(S\.sats\.inst\.group\)/.test(app)
      && /world\.updateSky\(skyT, \{ dtReal: dt \}\);\s*if \(skyWarm && skyWarm\.length\) \{ world\.warm\(skyWarm\); skyWarm = \[\]; \}/.test(app) && /if \(ilk && this\.ready && this\.onReady\) this\.onReady\(\);/.test(inst)
      && /function vekil\(o\) \{[^}]*= new THREE\.InstancedMesh\(o\.geometry, o\.material, 1\)/.test(warm) && /vekil\(o\)[^]*derle\(r, tmp, camera, scene\)/.test(warmGovde) && /r\.compileAsync\(kok, camera, hedef\)/.test(warm) && /await katmanDerle\(this\.renderer, objs, this\.scene, this\.camera\)/.test(rd('../js/scenewarm.js')) && !/debug\.checkShaderErrors =/.test(warmGovde));
  }
  check('tiles: bu karede istenen yaprağın dokusu açılırken hemen yüklenir (initTexture); öne bakan/ata parçalar tembel kalır (bellek); katmanlara çizici verilir', /W\.clear\(\); for \(const n of leaves\) W\.add\(n\.key\);/.test(tiles) && /if \(R && D && D\.has\(e\.n\.key\)\) R\.initTexture\(e\.tex\)/.test(tiles)
    && /L\.renderer = renderer;/.test(surfaceSrc()));
  check('tiles: parça bitmap\'i GPU yüklemesinden sonra (onUpdate) ve atılırken kapatılır', /t\.onUpdate = \(\) => \{ t\.onUpdate = null; bm\.close\(\); \}/.test(tiles) && (tiles.match(/closeBitmap\(/g) || []).length >= 3);
}

// ---------------------------------------------------------------- 6) index.html erken indirme listesi = temel3b/dokuplani.js (dosyalar ve düşük bellek kuralı)
{
  const html = rd('../index.html'), m = /<script id="earlyFetch">([\s\S]*?)<\/script>/.exec(html);
  check('index.html: erken indirme betiği var, modül betiklerinden önce', !!m && html.indexOf('id="earlyFetch"') < html.indexOf('type="module"'));
  const vm = await import('node:vm'), cases = [];
  for (const search of ['', '?lowmem=1', '?lowmem=0', '?ktx=0', '?lowmem=1&ktx=0', '?seek=86400', '?cine=1', '?cam=moon', '?cam=MOON&ktx=0', '?cam=earth', '?mode=sky']) for (const deviceMemory of [0, 2, 4, 8]) for (const ua of ['Mozilla/5.0 (X11; Linux x86_64) Chrome/130', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile Safari']) cases.push({ search, deviceMemory, ua });
  const bad = [];
  for (const c of cases) {
    const links = [], fetched = [], document = { head: { appendChild: (l) => links.push(l) }, createElement: () => ({ setAttribute(k, v) { this[k] = v; } }) };
    const fetch = (u, o) => { fetched.push([u, o]); return { then: () => ({ catch: () => null }) }; }, window = {};
    vm.runInNewContext(m[1], { document, window, fetch, location: { search: c.search }, navigator: { deviceMemory: c.deviceMemory || undefined, userAgent: c.ua }, URLSearchParams });
    window.fetch = fetch; fetched.length = 0; links.length = 0;
    vm.runInNewContext(m[1], { document, window, fetch, location: { search: c.search }, navigator: { deviceMemory: c.deviceMemory || undefined, userAgent: c.ua }, URLSearchParams });
    const k = ktxWanted(c.search), tex = fetched.map(([u]) => u.slice(9)), want = TEX.filter((s) => !laterKeys(c.search).includes(s.key)).map((s) => fileFor(s, true, false, k).file);          // Ay dokuları yalnız Ay'a yakın açılabilen adreslerde baştan          // ilk yükleme her cihazda aynı (KTX2 ya da ?ktx=0 ise WebP)
    if (JSON.stringify(tex) !== JSON.stringify(want) || !fetched.every(([u, o]) => u.startsWith('textures/') && o.priority === 'low') || JSON.stringify(Object.keys(window.LS19_EARLY.tex)) !== JSON.stringify(want)) bad.push(JSON.stringify(c));
    if (!links.some((l) => l.href === 'data/eph/v1/index.json') || !links.some((l) => l.href === 'data/eph/v1/head.bin') || links.some((l) => /textures\//.test(l.href))) bad.push('eph ' + JSON.stringify(c));
    if (links.some((l) => /basis_transcoder/.test(l.href))) bad.push('çevirici preload ' + JSON.stringify(c));      // büyük preload yanıtı fetch ile eşlenirken ara sıra hata verir (§12.3): temel3b/doku.js init() ile hemen indirir
  }
  check(`erken indirme: ${cases.length} durumda (?lowmem, deviceMemory, mobil UA) dokular temel3b/doku.js'in ilk yüklemede indireceğiyle aynı (KTX2, ?ktx=0 ise WebP), fetch ile başlatılır (preload değil) ve sözler LS19_EARLY'de; efemeris dizini preload (KTX2 çeviricisi değil: temel3b/doku.js yükleyiciyi kurunca indirir)`, bad.length === 0, bad.slice(0, 2).join(' | '));
  const { headersMetni } = await import('../../deploy/cloudflare/build.mjs');
  const hdr = Object.fromEntries(headersMetni(new URL('../', import.meta.url).pathname).split('\n\n').map((k) => [k.split('\n')[0].replace(/\/\*$/, '/(.*)'), (/Cache-Control: (.*)/.exec(k) || [])[1] || '']));
  check('yayın başlıkları (_headers): dokular, modeller ve kütüphaneler (lib/: three, KTX2 çeviricisi, Clarabel) tarayıcıda 1 gün taze + arka planda yenilenir; uygulama kodu (js/) önbellek kuralsız (eski ve yeni modüller karışmasın)',
    ['/textures/(.*)', '/models/(.*)', '/lib/(.*)'].every((k) => /public, max-age=86400, stale-while-revalidate=\d+/.test(hdr[k] || '')) && !Object.keys(hdr).some((k) => /^\/js|^\/\(\.\*\)/.test(k) && /max-age=[1-9]/.test(hdr[k])), JSON.stringify(hdr['/lib/(.*)']));
  check('texload: erken sözü kullanır (tek istek), yoksa ya da boş dönerse base + "textures/" + dosya adıyla indirir, başarısızsa bir kez yeniden dener', /LS19_EARLY/.test(rd('../js/temel3b/doku.js')) && /delete early\[f\]/.test(rd('../js/temel3b/doku.js')) && /fetch\(base \+ 'textures\/' \+ f, priority \? \{ priority \} : undefined\)/.test(rd('../js/temel3b/doku.js')) && /net\(f, n - 1\)/.test(rd('../js/temel3b/doku.js')) && /world\.load\('\.\/'/.test(appSrc()));
}

// ---------------------------------------------------------------- 7) tam çözünürlüğe yükseltme (masaüstü)
{
  const sc = sceneSrc(), ua = sc.indexOf('  applyUpgrade(T, kat = 1) {'), up = sc.slice(sc.indexOf('  eksikDoku('), sc.indexOf('\n  }\n', ua));      // yükseltme + uygulama (applyUpgrade)
  const keys = [...UPGRADE.earth, ...UPGRADE.moon];
  check('yükseltme grupları: Dünya (gündüz, gece, bulut, yıldız) ve Ay (renk, normal, yükseklik); hepsinin küçük dosyası var, küçük dosyası olan her doku bir grupta',
    keys.every((k) => TEX.find((s) => s.key === k && s.flo)) && TEX.filter((s) => s.flo).every((s) => keys.includes(s.key)), keys.join(','));
  check('yükseltme: yalnız düşük bellekli olmayan ve veri tasarrufu kapalı cihazda; Dünya ilk görüntüden sonra, Ay kamera ~40 Ay yarıçapına yaklaşınca; tek sefer',
    /if \(!lowmem && !saveData\) \{ this\.texUp = \{\}; setTimeout\(\(\) => this\.netTurn\(\)\.then\(\(\) => this\.upgradeTextures\('earth'\)\)/.test(sc) && /this\.texUp && !this\.texUp\.moon && this\.moon\.position\.length\(\) < 40 \* E\.R_M\) this\.upgradeTextures\('moon'\)/.test(sc) && /if \(!this\.texUp \|\| this\.texUp\[group\]\) return;/.test(up));
  check('yükseltme: tam dosyalar düşük öncelikle, tek tek, GPU yüklemesi tarayıcı boştayken; yükseklikte boyut da güncellenir; eski doku atılır, inmeyen küçük kalır',
    /lowmem: false, conc: 1, priority: 'low', idle: true/.test(up) && /requestIdleCallback\(\(\) => res\(\), \{ timeout: 2000 \}\)/.test(rd('../js/temel3b/doku.js')) && /day: \[eu, 'dayMap'\][^\n]*mh: \[mu, 'heightMap'\]/.test(up) && /mu\.hSize\.value\.set\(\.\.\.t\.userData\.size\)/.test(up) &&
    /old\.dispose\(\)/.test(up) && /if \(!t\) continue;/.test(up) && /swap\(old, t\);/.test(up));
  check('yükseltme: eski doku sahnedeki her malzemede (özellikler ve uniform\'lar) yenisiyle değişir, sonra atılır (iniş arazisi Ay renk dokusunu map olarak kullanır)',
    /this\.scene\.traverse\(/.test(up) && /if \(m\[k\] === old\) \{ m\[k\] = t; m\.needsUpdate = true; \}/.test(up) && /if \(u && u\.value === old\) u\.value = t;/.test(up) && up.indexOf('swap(old, t)') < up.indexOf('old.dispose()') && /map: harita,/.test(sc) && /harita: L\.harita/.test(sc) && /const mcol = this\.harita = A\.mcol/.test(sc));
  check('yükseltme: her doku ekran kartına geçince ayrı karede devreye girer (üçü aynı karede girince o kare donuyordu)',
    /if \(kat === 2\) o\.hazir = \(k, t\) => this\.applyUpgrade\(\{ \[k\]: t \}, kat\);/.test(up) && /if \(kat !== 2\) this\.applyUpgrade\(T, kat\);/.test(up) && /hazir\(s\.key, t\); await nextFrame\(\); await nextFrame\(\);/.test(rd('../js/temel3b/doku.js')));
  // statik bulut dokusu: gerçek bulutlar gelirse tam çözünürlüklüsü indirilmez (davranış: sahte "this" ile; indirme isteği sayılır, doku inmez)
  {
    const { register } = await import('node:module'); register('./importmap_loader.mjs', import.meta.url);
    const { World } = await import('../js/scene.js');
    const run = async (real, { early = true, never = false } = {}) => {
      const calls = [], w = Object.assign(Object.create(World.prototype), { texUp: {}, renderer: null, base: '', canli: {}, earthU: { useReal: { value: 0 } }, texGetir: async (k) => { calls.push(k); return false; } });
      const job = new Promise((r) => setTimeout(() => { if (real) w.earthU.useReal.value = 1; r(real); }, 30));
      if (!never && early) w.canli.realP = job;
      if (!never && !early) setTimeout(() => { w.canli.realP = job; }, 10);
      w.realCloudsSettled = (ms) => World.prototype.realCloudsSettled.call(w, never ? 50 : ms);
      await World.prototype.upgradeTextures.call(w, 'earth');
      return { n: calls.length, skipped: !!w.texUp.cloudsSkipped, done: w.texUp.earth };
    };
    const a = await run(true), b = await run(false), c = await run(true, { early: false }), d = await run(false, { never: true });
    check('statik bulut: gündüz/gece/yıldız önce; bulut en sonda ve gerçek bulutlar gelirse hiç indirilmez (tek uygulama); gelmezse, sonradan istenip gelmezse ya da hiç istenmezse indirilir',
      a.n === 1 && a.skipped && a.done === 'eksik' && b.n === 2 && !b.skipped && c.n === 1 && c.skipped && d.n === 2 && !d.skipped, JSON.stringify({ a, b, c, d }));
    check('gerçek bulut: aynı gün ikinci istek hemen döner, sürmekte olan indirme beklenir (realBusy); sonuç realP\'de', /this\.realBusy = B\.bulutMozaigi\(/.test(sc) && /while \(this\.canli\.realBusy\) await this\.canli\.realBusy/.test(sc) && /setRealClouds\(ms\) \{ const p = this\.loadRealClouds\(ms\); this\.realP = p; return p; \}/.test(sc));
  }
  // bulut dokusu ilk görüntüyü beklemez, gelince yumuşakça belirir; büyük indirmeler örtüyü ve uydu listesini bekler
  {
    const { World } = await import('../js/scene.js'), bek = (ms) => new Promise((r) => setTimeout(r, ms)), P = World.prototype;
    check('bulut dokusu ilk yüklemede beklenmez; zamanda ileri, sinematik ve Ay kamerası adreslerinde baştan iner', laterKeys('').includes('clouds') && laterKeys('?mode=sky').includes('clouds') && !laterKeys('?cine=1').length && !laterKeys('?seek=9').length
      && /later\.includes\('clouds'\)\) this\.startClouds\(\);/.test(sc) && /cs = cloudOn \* smoothstep/.test(rd('../js/gezegen3b/bodyshaders.js')));
    const w = { earthU: { cloudOn: { value: 1 } }, texKat: {}, texIsrar: () => ({ ilk: Promise.resolve(true) }) }; P.startClouds.call(w);
    P.cloudFade.call(w, 0.5); const yok = w.earthU.cloudOn.value; w.texKat.clouds = 1; P.cloudFade.call(w, 0.4); const ara = w.earthU.cloudOn.value; for (let i = 0; i < 5; i++) P.cloudFade.call(w, 0.4);
    check('bulutlar doku gelmeden görünmez, gelince kademeli belirir ve tam görünürlükte kalır', yok === 0 && ara === 0.4 && w.earthU.cloudOn.value === 1, [yok, ara, w.earthU.cloudOn.value].join());
    const sira = async (v, once) => { const iz = [], q = Object.assign(Object.create(P), once ? { netFirst: once } : {}); q.netTurn(v, v).then(() => iz.push('doku')); await bek(20); iz.push('örtü'); q.revealed(); await bek(20); iz.push('ara'); await bek(80); return iz.join(); };
    const gpli = await sira(5000, bek(70)), gpsiz = await sira(5000, null), takili = await sira(30, new Promise(() => {}));
    check('büyük dokular: önce örtü kalkar, sonra uydu listesi iner, sonra dokular; Ay görevinde yalnız örtü beklenir; uydu isteği takılırsa süre dolunca iner', gpli === 'örtü,ara,doku' && gpsiz === 'örtü,doku,ara' && takili === 'örtü,ara,doku', [gpli, gpsiz, takili].join(' | '));
  }
  // Ay dokuları ilk görüntüyü beklemez (açılışta Ay ekranda ~8 piksel); Ay'a yakın açılabilen adreslerde baştan iner
  {
    const { World } = await import('../js/scene.js');
    check('Ay dokuları: yalnız seek, cine ya da cam=moon adreslerinde ilk yüklemede; öbür adreslerde (Laboratuvar, gökyüzü, Dünya kamerası) sonra',
      moonFirst('?seek=86400') && moonFirst('?cine=1') && moonFirst('?cam=moon') && moonFirst('?cam=MOON') && !moonFirst('') && !moonFirst('?mode=sky') && !moonFirst('?cam=earth') && !moonFirst('?exp=ay'));
    const ph = { isDataTexture: true, id: 'yer tutucu' }, phH = { isDataTexture: true, id: 'yükseklik yer tutucu' }, terrain = { map: ph, needsUpdate: false };
    const mu = { colorMap: { value: ph }, normalMap: { value: { isDataTexture: true } }, heightMap: { value: phH }, hSize: { value: { v: null, set(...a) { this.v = a; } } }, useHeight: { value: 0 } };
    const fake = { texKat: {}, moonU: mu, earthU: {}, stars: { material: {} }, scene: { traverse: (fn) => { fn({ material: terrain }); fn({ material: { uniforms: mu } }); } } };
    const col = { id: 'renk' }, hh = { id: 'yükseklik', userData: { size: [1440, 720] } };
    World.prototype.applyUpgrade.call(fake, { mcol: col, mh: hh });
    check('ertelenen Ay dokuları gelince: Ay küresi ve iniş arazisi (map) yer tutucudan gerçek dokuya geçer; kabartma açılır ve boyutu yazılır; yer tutucu atılmaz',
      mu.colorMap.value === col && terrain.map === col && terrain.needsUpdate && mu.heightMap.value === hh && mu.useHeight.value === 1 && mu.hSize.value.v.join() === '1440,720');
    const W = (def, pend, d) => { const w = { moonDeferred: def, moonPending: pend, starts: 0, moon: { position: { length: () => d } } }; w.startMoonLo = () => { w.starts++; w.moonDeferred = false; w.moonPending = true; }; return [World.prototype.moonTexWait.call(w), w.starts]; };
    const near = W(true, false, 3e4), far = W(true, false, 3e5), busy = W(false, true, 3e4), done = W(false, false, 3e4);
    check('Ay dokuları yükleme örtüsü kalkınca başlar; kamera Ay\'a yakınsa (< 40 Ay yarıçapı) hemen başlar ve örtü onları bekler (en çok 15 sn; yalnız konumlanmış sahnede); uzaktaysa ya da indiyse beklenmez',
      near[0] && near[1] === 1 && !far[0] && far[1] === 0 && busy[0] && !done[0] && /!\(placed && \(world\.arac\.bekliyor\(\) \| world\.moonTexWait\(\)\) && now < revealAt \+ 15000\)/.test(appSrc()) && /\$\('#loading'\)\.style\.display = 'none';\n  world\.revealed\(\); world\.netTurn\(\)\.then\(\(\) => \{ world\.arac\.modelleriBaslat\(\); world\.startMoonLo\(\); \}\);/.test(appSrc()));
    check('ertelenen yükleme: küçük dosyalar istenir (tam çözünürlük önce uygulandıysa atılır: test_cizim); arazi malzemesi map\'li yer tutucuyla derlenir',
      /this\.texIsrar\(UPGRADE\.moon, 1\)/.test(sc) && /const mcol = this\.harita = A\.mcol \|\| flat\(\[150, 150, 150, 255\]\); if \(!A\.mcol\) mcol\.colorSpace = THREE\.SRGBColorSpace;/.test(sc) && /colorMap: \{ value: mcol \}/.test(sc) && /this\.moonDeferred = deferMoon;/.test(sc));
  }
  // araç modelleri ilk görüntüyü beklemez (Laboratuvar açılışında araç gizli); yer tutucular gelen modelle değişir
  {
    const THREE = await import('three'), { Arac, MODEL_PLACE } = await import('../js/arac3b/index.js'), { vehicleFirst } = await import('../js/temel3b/dokuplani.js');
    const belge = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }) }) }) };          // ışıma dokusunun tuvali (etki3b makeGlow)
    const extras = (f) => { const b = fs.readFileSync(new URL(`../models/${f}.glb`, import.meta.url)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()); return j.scenes[j.scene || 0].extras; };
    check('MODEL_PLACE model dosyalarının yerleşim sayılarıyla (glTF extras) aynı: modeller ertelenince alevler ve iticiler doğru yerde kurulur',
      ['lander', 'stage', 'orb'].every((k) => JSON.stringify(extras(k)) === JSON.stringify(MODEL_PLACE[k])), JSON.stringify(['lander', 'stage', 'orb'].map(extras)));
    check('araç modelleri: yalnız aracın açılışta görünebildiği adreslerde (Ay\'a yakın açılışlar, play, cam=vehicle) ilk yüklemede',
      vehicleFirst('?play=1') && vehicleFirst('?cam=vehicle') && vehicleFirst('?seek=10') && vehicleFirst('?cam=moon') && !vehicleFirst('') && !vehicleFirst('?mode=sky') && !vehicleFirst('?exp=ay'));
    const isitilan = [], w = new Arac(new THREE.Scene(), { isit: (L) => isitilan.push(L.length) }); w.kur();
    const sivb = w.kademeler.sivb.group, slot = (g) => g.children.find((c) => c.userData.modelSlot), oneSlot = (g) => g.children.filter((c) => c.userData.modelSlot).length === 1;
    const fake = (n) => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ name: 'x' })); m.name = n; g.add(m); g.userData = { ...MODEL_PLACE.lander }; return g; };
    w.enkaz.parcalar.set(1, new THREE.Group());
    const once = { ...w.yer.stage }; w.modelleriKoy({ lander: fake('LM'), stage: Object.assign(fake('SIVB'), { userData: once }) });
    const lmOk = slot(w.inis).children[0].children.some((c) => c.isMesh || c.children.length);
    check('model gelince: iniş aracı, S-IVB şablonu ve yığındaki kopyası yer tutucudan modele geçer; alevler grupta kalır; Ay yörünge kademesi modeli inmediyse çizimle kurulur; enkaz kopyaları yenilenir; programlar ısıtılır',
      lmOk && w.inis.children.includes(w.alevL) && w.tli.children.includes(w.alevS[0]) && oneSlot(w.inis) && oneSlot(sivb) && oneSlot(w.tli) && oneSlot(w.yorungeSablonu) && oneSlot(w.yorunge)
      && slot(w.yorungeSablonu).children.length > 3 && slot(w.yorunge).children.length === slot(w.yorungeSablonu).children.length && slot(w.tli) !== slot(sivb) && w.enkaz.parcalar.size === 0 && isitilan.join() === '3');
    // S-IVB modeli başka bir roketin kademesi seçiliyken gelirse o kademenin yerleşimi değişmez; Saturn V'ye dönünce S-IVB'ninki gelir
    const g = new Arac(new THREE.Scene()); g.kur(); g.tasarim(2, 'icps'); const icps = JSON.stringify(g.yer.stage);
    g.modelleriKoy({ stage: Object.assign(fake('SIVB'), { userData: { ...MODEL_PLACE.stage } }) }); const ayni = JSON.stringify(g.yer.stage) === icps && !slot(g.tli); g.tasarim(2, 'sivb');
    check('geç gelen S-IVB modeli seçili kademenin yerleşimini bozmaz; her kademenin etiketi kademenin ortasında', ayni && g.yer.stage.exitZ === MODEL_PLACE.stage.exitZ && oneSlot(g.tli) && Number.isFinite(g.tliOrtasi()) && g.tliOrtasi() < -0.003);
    const vis = (ertelendi, zincir) => { const a = new Arac(new THREE.Scene()), ust = new THREE.Group(); a.kur(); a.ertelendi = ertelendi; ust.visible = zincir[1]; ust.add(a.grup); a.grup.visible = zincir[0]; let n = 0; a.modelleriBaslat = () => { n++; }; return [a.bekliyor(), n]; };
    const a = vis(true, [true, true]), b = vis(true, [false, true]), c = vis(true, [true, false]), d = vis(false, [true, true]);
    check('yükleme örtüsü modelleri yalnız araç görünüyorken bekler ve indirmeyi o anda başlatır (Laboratuvar açılışında araç gizli: beklenmez)', a[0] && a[1] === 1 && !b[0] && !c[0] && !d[0]);
    if (belge) globalThis.document = belge; else delete globalThis.document;
  }
  // Dünya ve Ay küreleri: doku koordinatları ve üçgen dizini ortak (yarıçaptan bağımsız); JS kopyaları ekran kartına yüklenince bırakılır
  {
    const { sphereGeometry, releaseAfterUpload } = await import('../js/gezegen3b/kure.js');
    const e = sphereGeometry(6378.137, 64, 32), m = sphereGeometry(1737.4, 64, 32, e), m0 = sphereGeometry(1737.4, 64, 32), o = sphereGeometry(1737.4, 32, 16, e);
    const same = (a, b) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
    check('küre: aynı ızgarada uv ve dizin paylaşılır (aynı nesne), konumlar kendi yarıçapıyla; sonuç ayrı kurulanla bit bit aynı; farklı ızgarada paylaşılmaz',
      m.index === e.index && m.getAttribute('uv') === e.getAttribute('uv') && m.getAttribute('position') !== e.getAttribute('position')
      && same(m.getAttribute('position').array, m0.getAttribute('position').array) && same(m.getAttribute('uv').array, m0.getAttribute('uv').array) && same(m.index.array, m0.index.array)
      && m.boundingSphere.radius === m0.boundingSphere.radius && o.index !== e.index);
    releaseAfterUpload(e); releaseAfterUpload(m); const cb = e.index.onUploadCallback; releaseAfterUpload(e);
    const cnt = [e.index.count, m.getAttribute('position').count], r = e.boundingSphere.radius;
    for (const a of [e.index, e.getAttribute('uv'), e.getAttribute('position'), m.getAttribute('position')]) a.onUploadCallback.call(a);      // three yükleyince çağırır
    check('yüklenince JS kopyası bırakılır (dizi null); sayılar ve sınır küresi korunur; paylaşılan öznitelik bir kez kaydedilir',
      e.index.array === null && m.index.array === null && e.getAttribute('uv').array === null && m.getAttribute('position').array === null && e.index.count === cnt[0] && m.getAttribute('position').count === cnt[1] && e.boundingSphere.radius === r && e.index.onUploadCallback === cb);
    check('sahne: Ay ve atmosfer küreleri Dünya kürelerinin ızgarasını paylaşır; hepsinin JS kopyaları yüklenince bırakılır',
      /ay = cisimAglari\(R, dunya\.kure\.aglar, aglar && aglar\.ay\)/.test(sc) && /sphereGeometry\(R, a, b, like && like\[i\], i === 0 \? BODY_PATCH : null, i === 0 \? hazir : null\)/.test(sc) && /sphereGeometry\(atmR, a, b, this\.kure\.aglar\[i\]\)/.test(sc) && /for \(const g of new Set\(\[\.\.\.dunya\.kure\.aglar, \.\.\.ay, \.\.\.dunya\.hava\.aglar\]\)\) if \(g\) releaseAfterUpload\(g\);/.test(sc));
  }
  const surf = surfaceSrc();
  check('yüzey parçaları Dünya/Ay uniform nesnelerini paylaşır ({ ...eu }, { ...mu }): yükseltilen doku parçalarda da görünür', /uniforms: \{ \.\.\.eu,/.test(surf) && /uniforms: \{ \.\.\.mu,/.test(surf));
}

console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
