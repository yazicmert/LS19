// Parça akışının akıcılığı (yuzey3b/karo.js) ve uyarlanır çözünürlükle bağlantısı (Node 20+): cd web && node test/test_tiles.js
//  1) parentXf: çocuk parçanın uvT'si atanın uvT'sinde aynı boylam/enleme düşer (geçişte ata dokusu doğru yerden örneklenir), tüm şemalarda
//  2) promote: kare bütçesi korunur; aynı atanın kardeşleri birlikte açılır (yamalı görüntü yok), bütçe en çok 3 aşılır
//  3) perfgov: busy karelerde ölçüm yapılmaz (akış takılması çözünürlüğü düşürmez); floorRatio tabanı (2 → 1,5)
//  5) harita enlemi: parça köşeleri ve taban küre WGS-84 noktasının gerçek yönünde (geo.js ecfFromGeodetic ile); kabuklar iç içe; görünen her noktaya parça
//  6) bozuk ağ ve bellek (sahte saat, gerçek pump/evict): yüklenen parça atılabilir, sınır korunur; erişilemeyen sunucu seyrek yoklanır; yanıtsız istek bırakılır
//  4) bağlantılar: gölgelendiriciler geçiş değişkenlerini bildirir, taban malzemeler varsayılanları taşır, kaplamalar overlay, app.js busy'yi iletir
import fs from 'fs';
import { register } from 'node:module';
import { sceneSrc, tilesSrc } from './scenesrc.js';
import { appSrc } from './appsrc.js';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three');
const { TileLayer, parentXf, FADE_MS, merkezEnlem, shellLift, RELEASE_MS, TIMEOUT_MS } = await import('../js/yuzey3b/karo.js');
const { ecfFromGeodetic, WGS84_F } = await import('../js/geo.js');
const { PixelGovernor, floorRatio } = await import('../js/perfgov.js');

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const rd = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const mk = (scheme, tileSize, minZ) => new TileLayer({ parent: new THREE.Group(), R: 6378, scheme, tileSize, minZ, maxZ: 12, baseTexelKm: 5, url: () => '', material: () => new THREE.ShaderMaterial() });

// ---------------------------------------------------------------- 1) parentXf
for (const [scheme, ts, minZ] of [['gibs', 512, 3], ['eq', 256, 4]]) {
  const L = mk(scheme, ts, minZ); let worst = 0, n = 0, seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 400; k++) {
    const z = minZ + 1 + Math.floor(rnd() * 5), x = Math.floor(rnd() * L.S.cols(z)), y = Math.floor(rnd() * L.S.rows(z)), c = L.node(z, x, y);
    let p = L.up(c); for (let j = Math.floor(rnd() * 3); j > 0 && L.up(p); j--) p = L.up(p);
    const [su, sv, ou, ov] = parentXf(c, p);
    for (const [fu, fv] of [[0, 0], [1, 1], [0.3, 0.7]]) {
      const lon = c.lon0 + fu * (c.lon1 - c.lon0), lat = c.lat0 + fv * (c.lat1 - c.lat0);
      const u = (lon - c.lon0) / c.span, v = 1 - (c.lat1 - lat) / c.span;                                     // çocuk uvT (tileGeometry ile aynı tanım)
      const uP = (lon - p.lon0) / p.span, vP = 1 - (p.lat1 - lat) / p.span;                                   // atanın uvT'si
      worst = Math.max(worst, Math.abs(u * su + ou - uP), Math.abs(v * sv + ov - vP)); n++;
    }
  }
  check(`parentXf (${scheme}): çocuk uvT → ata uvT aynı noktaya düşer (${n} nokta)`, worst < 1e-9, `en büyük hata ${worst.toExponential(2)}`);
}

// ---------------------------------------------------------------- 2) promote
{
  const L = mk('gibs', 512, 3), tex = () => new THREE.Texture();
  const add = (z, x, y, prio) => { const n = L.node(z, x, y), e = { n, tex: null, ready: tex(), prio }; L.cache.set(n.key, e); L.nReady++; return e; };
  const sib = [[10, 6], [11, 6], [10, 7], [11, 7]].map(([x, y], i) => add(6, x, y, i === 0 ? 1 : 50 + i));   // dörtlü: biri en öncelikli, kardeşleri sonda
  const other = [1, 2, 3].map((k) => add(6, 30 + 2 * k, 2, 2 + k));                                          // başka atalar, orta öncelik
  const k1 = L.promote(2);
  check('promote: en öncelikli parça açılınca hazır kardeşleri de aynı karede açılır', sib.every((e) => e.tex) && k1 === 4 && other.every((e) => !e.tex), `açılan ${k1}`);
  check('promote: bütçe en çok 3 aşılır; nReady tutarlı', k1 <= 2 + 3 && L.nReady === 7 - k1);
  const k2 = L.promote(4);
  check('promote: kalanlar sonraki karede, öncelik sırasıyla', other.every((e) => e.tex) && k2 === 3 && L.nReady === 0);
  check('geçiş süresi makul (300–700 ms)', FADE_MS >= 300 && FADE_MS <= 700, `${FADE_MS} ms`);
}

// ---------------------------------------------------------------- 3) perfgov
{
  const g = new PixelGovernor({ max: 2, min: 1 }); let now = 0, ch = 0;
  for (let i = 0; i < 4000; i++) { now += 40; if (g.tick(40, now, true)) ch++; }
  check('perfgov: akış sürerken (busy) yavaş kareler oranı düşürmez', ch === 0 && g.r === 2);
  let r = null; for (let i = 0; i < 200 && !r; i++) { now += 40; r = g.tick(40, now, false); }
  check('perfgov: akış bitip sahne gerçekten yavaşsa yine düşer', r === 1.75, `oran ${r}`);
  check('floorRatio: 2 → 1,5 · 1,5 → 1,25 · 1,25 → 1 · 1 → 1 · 3 → 2,25', floorRatio(2) === 1.5 && floorRatio(1.5) === 1.25 && floorRatio(1.25) === 1 && floorRatio(1) === 1 && floorRatio(3) === 2.25);
}

// ---------------------------------------------------------------- 4) bağlantılar
{
  const sc = sceneSrc(), app = appSrc();
  const decl = (sc.match(/uniform sampler2D parentMap; uniform vec4 pXf; uniform float pHas, tileFade;/g) || []).length;
  check('Dünya ve Ay gölgelendiricileri geçiş değişkenlerini bildirir', decl === 2);
  check('taban malzemeler (eu, mu) varsayılanları taşır (eksik uniform çizimi bozmasın)', (sc.match(/pHas: \{ value: 0 \}, tileFade: \{ value: 1 \}/g) || []).length === 2);
  check('kaplama katmanları (Landsat, HLS, Kaguya) overlay: atası yoksa saydamlıkla belirir', (sc.match(/overlay: true/g) || []).length === 3);
  check('app.js: taban floorRatio, busy bilgisi governor\'a gider', /min: floorRatio\(world\.prMax\)/.test(app) && /gov\.tick\(dtMs, now, !!world\.tilesBusy \|\| kareHizi\.seyrek\)/.test(app) && /this\.tilesBusy = this\.yuzey\.mesgul/.test(sc));
}

// ---------------------------------------------------------------- 5) yer: harita enlemi, kabuklar, kapsam
const R = 6378.1363, D2R = Math.PI / 180, E2 = WGS84_F * (2 - WGS84_F), baseTexelKm = 2 * Math.PI * R / 8192;
const dunya = (o = {}) => new TileLayer({ parent: new THREE.Group(), R, scheme: 'gibs', tileSize: 512, minZ: 3, maxZ: 7, baseTexelKm, e2: E2, shells: true, maxTextures: 130, concurrency: 16, url: (z, x, y) => `${z}/${y}/${x}`, material: () => new THREE.ShaderMaterial({ uniforms: {} }), ...o });
const yon = (la, lo) => new THREE.Vector3(Math.cos(la * D2R) * Math.cos(lo * D2R), Math.cos(la * D2R) * Math.sin(lo * D2R), Math.sin(la * D2R));
{
  let w = 0, wv = 0;
  for (let la = -90; la <= 90; la += 2.5) { const p = ecfFromGeodetic(la, 30, 0), g = Math.atan2(p[2], Math.hypot(p[0], p[1])) / D2R; w = Math.max(w, Math.abs(merkezEnlem(la, E2) - g));
    const q = E2 / (2 - E2), z = Math.sin(g * D2R), s2 = 2 * z * Math.cos(g * D2R); wv = Math.max(wv, Math.abs(g * D2R + q * s2 * (1 + q * (1 - 2 * z * z)) - la * D2R) * R * 1000); }      // VS_BODY'nin serisi
  check('jeodezik → yer merkezli enlem WGS-84 noktasıyla aynı; gölgelendiricinin ters serisi 1 m içinde', w < 1e-12 && wv < 1, `${w.toExponential(1)}°, ${wv.toFixed(2)} m`);
  const sh = sceneSrc();
  check('taban küre aynı düzeltmeyi uygular (yoksa rampa ve istasyonlar haritada 20 km kayar)', /vUv = vec2\(uv\.x, uv\.y \+ q \* s2 \* \(1\.0 \+ q \* \(1\.0 - 2\.0 \* dir\.z \* dir\.z\)\) \/ PI\);/.test(sh) && /useHeight: \{ value: 0 \}, e2: \{ value: e2 \}/.test(sh) && /new Dunya\(S, \{ [^\n]*e2: EARTH_E2/.test(sh) && /e2: \{ value: 0 \}/.test(sh));
  // LC-39A'yı içeren z7 parçasında, uvT'nin gösterdiği enlem/boylamda duran köşe yönü = rampanın yönü (en yakın köşe çevresinde doğrusal ara değer)
  const L = dunya(), la = 28.60839, lo = -80.60433, n = L.node(7, Math.floor((lo + 180) / 2.25), Math.floor((90 - la) / 2.25)), g = L.geometry(n), P = g.getAttribute('position'), T = g.getAttribute('uvT'), N = Math.sqrt(P.count) - 1;
  const fu = (lo - n.lon0) / n.span * N, fv = (n.lat1 - la) / n.span * N, i = Math.floor(fv), j = Math.floor(fu), a = fu - j, b = fv - i, at = (A, k) => { const o = i * (N + 1) + j, f = (q) => [A.getX(q), A.getY(q), A.getZ ? A.getZ(q) : 0][k]; return (f(o) * (1 - a) + f(o + 1) * a) * (1 - b) + (f(o + N + 1) * (1 - a) + f(o + N + 2) * a) * b; };
  const p = new THREE.Vector3(at(P, 0), at(P, 1), at(P, 2)), t = new THREE.Vector3(...ecfFromGeodetic(la, lo, 0)), hata = p.angleTo(t) * R * 1000;
  check('LC-39A: parçadaki yeri rampanın gerçek yönünde', hata < 30 && Math.abs(at(T, 0) - (lo - n.lon0) / n.span) < 1e-6, `${hata.toFixed(1)} m (önceden 18 km)`);
}
{
  // kabuk: her seviyenin en alçak noktası (üçgen ortası) bir öncekinin en yüksek köşesinin üstünde; z3 taban kürenin üstünde
  const L = dunya({ maxZ: 11 }); let ust = R, ok = true, son = 0;
  for (let z = 3; z <= 11; z++) {
    const n = L.node(z, 1, Math.floor(L.S.rows(z) / 2)), g = L.geometry(n), P = g.getAttribute('position'), I = g.index, v = new THREE.Vector3(); let lo = 1e9, hi = 0;
    for (let k = 0; k < P.count; k++) hi = Math.max(hi, v.fromBufferAttribute(P, k).length());
    for (let k = 0; k < I.count; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) lo = Math.min(lo, v.fromBufferAttribute(P, I.getX(k + a)).add(new THREE.Vector3().fromBufferAttribute(P, I.getX(k + b))).length() / 2);
    ok = ok && lo > ust; ust = hi; son = hi - R;
  }
  check('kabuklar iç içe: hiçbir seviye bir altındakinin (ya da taban kürenin) içine göçmez', ok && son < 0.6 && Math.abs(son - shellLift(R, L.S, 11)) < 1e-3, `en üst kabuk ${(son * 1000).toFixed(0)} m`);
}
{
  // kapsam: rastgele kameralarda görüntüdeki, taban dokudan ince ayrıntı isteyen her yüzey noktası istenen bir yaprağın içinde
  let seed = 5, bad = 0, tot = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, fov = 40 * D2R, as = 1.6, H = 800;
  for (let c = 0; c < 200; c++) {
    const L = dunya({ noBoost: true }), ls = []; L.request = (n) => ls.push(n);
    const h = 300 + rnd() * 2200, cam = yon(c % 2 ? 60 + 30 * rnd() : -90 + 180 * rnd(), 360 * rnd()).multiplyScalar(R + h), dn = cam.clone().normalize().negate(), t = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(dn).normalize(), e = rnd() * 1.1;
    const fwd = dn.multiplyScalar(Math.cos(e)).addScaledVector(t, Math.sin(e)).normalize(); L.update(cam, fwd, fov, as, H);
    const x = new THREE.Vector3(0, 0, 1).cross(fwd).normalize(), y = fwd.clone().cross(x), k = Math.tan(fov / 2);
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const d = fwd.clone().addScaledVector(x, i / 6 * k * as).addScaledVector(y, j / 6 * k).normalize(), B = cam.dot(d), q = B * B - cam.lengthSq() + R * R; if (q < 0 || B > 0) continue;
      const s = -B - Math.sqrt(q); if (baseTexelKm <= s * 2 * k / H * 0.92) continue;
      const p = cam.clone().addScaledVector(d, s), la = Math.atan(p.z / Math.hypot(p.x, p.y) / (1 - E2)) / D2R, lo = Math.atan2(p.y, p.x) / D2R; tot++;
      if (!ls.some((n) => la >= n.lat0 - 1e-6 && la <= n.lat1 + 1e-6 && lo >= n.lon0 - 1e-6 && lo <= n.lon1 + 1e-6)) bad++;
    }
  }
  check('görüntüdeki her noktaya parça istenir (kutuplar ve çok yakın kamera dahil)', bad === 0 && tot > 10000, `${bad} / ${tot}`);
}

// ---------------------------------------------------------------- 6) bozuk ağ ve bellek
{
  let T = 0, kip = 'ok'; const eski = performance.now; performance.now = () => T;
  const kat = () => {
    const L = dunya(), bek = []; L.reqs = []; L.decode = async () => new THREE.Texture();
    L.getBlob = (u, ctl) => new Promise((ok, no) => { L.reqs.push(T); ctl.signal.addEventListener('abort', () => no(Object.assign(new Error('iptal'), { name: 'AbortError' }))); const k = kip; if (k !== 'asili') bek.push([T + 300, () => (k === 'ok' ? ok({ size: 6e4 }) : no(Object.assign(new Error('x'), +k ? { status: +k } : {})))]); });
    L.tik = () => { for (let i = bek.length - 1; i >= 0; i--) if (bek[i][0] <= T) bek.splice(i, 1)[0][1](); }; return L;
  };
  const kos = async (L, sn, poz) => { for (const e = T + sn * 1000; T < e;) { T += 100; L.tik(); await new Promise((r) => setImmediate(r)); const c = poz(); L.update(c, c.clone().normalize().negate(), 45 * D2R, 1.6, 800); } };
  const sabit = () => yon(41, 29).multiplyScalar(R + 800); let a = 0;
  let L = kat(); await kos(L, 60, () => yon(51 * Math.sin(a += 0.01), a * 200).multiplyScalar(R + 420));
  check('bellek: uzun gezintide parça sayısı sınırda kalır (yüklenen parça atılabilir)', L.okCount > 400 && L.cache.size <= 130 && L.meshes.size <= 130, `inen ${L.okCount}, bellekte ${L.cache.size}`);
  L.setEnabled(false); T += RELEASE_MS + 1; L.setEnabled(false);
  check('bellek: kapalı kalan katman dokularını bırakır', L.cache.size === 0 && L.meshes.size === 0 && L.group.children.length === 0);
  await kos(L, 5, sabit); check('bellek: yeniden açılınca sürer', L.stats.drawn > 10);
  await kos(L, 1, () => yon(41, 29).multiplyScalar(60 * R)); check('bellek: uzaklaşınca parçalar hemen gizlenir', L.group.children.every((m) => !m.visible) && L.stats.drawn === 0 && L.cache.size > 0);
  await kos(L, RELEASE_MS / 1000 + 1, () => yon(41, 29).multiplyScalar(60 * R)); check('bellek: uzakta kalan katman da dokularını bırakır', L.cache.size === 0 && L.group.children.length === 0);
  await kos(L, 5, sabit); check('bellek: yaklaşınca geri gelir', L.stats.drawn > 10);
  kip = 'ok'; L = kat(); await kos(L, 20, sabit); const n0 = L.reqs.length; await kos(L, 20, sabit);
  check('duran kamerada bir sonraki seviye istenmez', L.reqs.length === n0 && L.okCount < 2 * L.stats.drawn, `${n0} istek, ${L.stats.drawn} parça çizili`);
  kip = 'ağ'; L = kat(); await kos(L, 300, sabit);
  check('erişilemeyen sunucu: 5 dakikada en çok birkaç yoklama; "iniyor" denmez', L.reqs.length <= 40 && L.stats.pending === 0 && L.fails > 0, `${L.reqs.length} istek (önceden 1.075)`);
  kip = 'ok'; await kos(L, 320, sabit); check('sunucu dönünce parçalar gelir', L.stats.drawn > 10 && L.downK === 0);
  kip = '404'; L = kat(); await kos(L, 200, sabit); const r4 = L.reqs.length; kip = 'ok';
  check('olmayan parça (404) sunucuyu "kapalı" saydırmaz, 5 dk dolmadan yeniden istenmez', L.downUntil === 0 && new Set(L.cache.keys()).size >= r4, `${r4} istek`);
  kip = '403'; L = kat(); await kos(L, 200, sabit); check('geri çeviren sunucu (403) da "erişilemiyor" sayılır: birkaç yoklama', L.reqs.length <= 40 && L.downK > 0, `${L.reqs.length} istek`);
  kip = 'asili'; L = kat(); await kos(L, TIMEOUT_MS / 1000 - 1, sabit); const as = L.loading.size; kip = 'ok'; await kos(L, 60, sabit);
  check('yanıt vermeyen istek yuvayı tutup kalmaz: süre dolunca bırakılır, katman toparlanır', as === 16 && L.stats.drawn > 10, `asılı ${as}, sonra çizilen ${L.stats.drawn}`);
  performance.now = eski;
  const silinen = (rd('../js/kalkis3b/zemin.js').match(/caches\.delete\('([^']+)'\)/) || [])[1], ad = (tilesSrc().match(/CACHE_NAME = '([^']+)'/) || [])[1];
  check('önbellek adı: kalkış zemini yüzey parçalarının önbelleğini silmez', silinen && ad && silinen !== ad, `${ad} ≠ ${silinen}`);
}

// ---------------------------------------------------------------- 7) kaynak düğmesi: çizilen katman, tarih, bulut ve mevsim
{
  const { yuzeyMetni, havaMetni, kameraMetni } = await import('../js/surfaceview.js'), y = (o) => yuzeyMetni(o);
  const a = [y({ kat: 'bm', m: 489, secili: 'weld' }), y({ kat: 'bm', m: 489, secili: 'weld', want: 6 }), y({ kat: 'bm', m: 489, secili: 'weld', want: 6, pending: 2 }), y({ kat: 'weld', m: 30.6, secili: 'weld' }), y({ kat: 'temel', m: 4892, secili: 'bm' }),
    y({ kat: 'hls', m: 61, secili: 'hls', gunler: ['2027-01-02', '2026-12-28'] })];
  check('Landsat yalnız çizilince yazılır; seçilip çizilmeyen ayrıntının nedeni yazar', a[0] === 'Dünya yüzeyi: Blue Marble ≈490 m · NASA GIBS · yaklaşınca Landsat' && a[1].endsWith('burada Landsat yok') && a[2].endsWith('NASA GIBS') && a[3] === 'Dünya yüzeyi: Landsat ≈31 m (bulutsuz, 2000 yılı dolayı) · NASA GIBS' && a[4] === 'Dünya yüzeyi: temel harita ≈5 km', a.slice(0, 5).join(' | '));
  check('Sentinel-2: çizilen parçaların günleri ve Copernicus bildirimi (yıllarıyla)', a[5] === 'Dünya yüzeyi: Sentinel-2 (HLS S30) ≈61 m · görüntü günü 28 Ara 2026 – 2 Oca 2027 · değiştirilmiş Copernicus Sentinel verisi 2026, 2027 içerir · NASA GIBS', a[5]);
  check('bulut ve mevsim: çizilen gün ve kaynak; mozaik yoksa temsilî', havaMetni(null, null) === 'Bulutlar temsilî' && /^Bulutlar 23 Ara 2026 · VIIRS, NASA GIBS$/.test(havaMetni('2026-12-23', null)) && /kar ve bitki örtüsü 9 Kas 2026 – 10 Ara 2026 · VIIRS/.test(havaMetni('2026-12-23', ['2026-11-09', '2026-12-03'])) && kameraMetni(5012) === 'Kamera yüksekliği 5.000 km', havaMetni('2026-12-23', ['2026-11-09', '2026-12-03']));
  const T1 = await import('../js/i18n.js'), EN = (await import('../js/i18n/en.js')).default, { ATTRIB } = await import('../js/kalkis3b/bina.js'), P = await import('../js/kalkis3b/zemin.js'); T1.useDictionary(EN);
  const en = [T1.translateText([P.CREDITS ? Object.values(P.CREDITS).join(' · ') : '', ATTRIB].filter(Boolean).join(' · ')), y({ kat: 'hls', m: 61, secili: 'hls', gunler: ['2026-12-28'] }), havaMetni('2026-12-23', ['2026-11-09', '2026-12-03'])];
  check('İngilizcede kalkış atfı (birleşik metin) ve kaynak düğmesi çevrilir', /Map: © OpenStreetMap contributors \(ODbL\) · © OpenMapTiles · OpenFreeMap$/.test(en[0]) && !/katkıcı|içerir|örtüsü|Bulut|Dünya/.test(en.join()), en.join(' | ').slice(0, 330));
  const fs1 = rd('../js/gezegen3b/bodyshaders.js'), app = appSrc();
  check('güncel uydu görüntüsüne (HLS) mevsim oranı uygulanmaz', /if \(useTile < 0\.5 \|\| tileKind < 1\.5\) day = seasonal\(vUv, day, landE\);/.test(fs1));
  // app.js goruntuGunu: canlı saatte gün değişince, motor değişince ister; her vuruşta istemez
  const src = app.slice(app.indexOf('const GUN_BEKLE'), app.indexOf('const camStore = {')), ist = [], S = { MODE: 'sky', DESIGN: { LAUNCH: { t_launch: Date.UTC(2026, 9, 13, 12) } } }; let simdi = Date.UTC(2026, 11, 24, 12), saat = 0;
  let merkez = false; let israr = null; const f = new Function('S', 'clock', 'E', 'world', 'performance', 'merkezde', 'israrla', src + '; return { ac: () => { goruntuAcik = true; goruntuGunu(true); }, vur: () => goruntuGunu() };')(S, { nowMs: () => simdi }, { utcMsFromT: (x) => x }, { canli: { setRealClouds: async (ms) => { ist.push(new Date(ms).toISOString().slice(0, 10)); }, setSeason: async () => {} } }, { now: () => saat }, () => merkez, (is) => { israr = is; is(); });
  const dur = () => { for (let i = 0; i < 12; i++) { saat += 200; f.vur(); } };                  // gün 2 sn aynı kalınca istenir
  f.vur(); const once = ist.length; f.ac(); for (let i = 0; i < 50; i++) { simdi += 200; f.vur(); } const bir = ist.length; simdi = Date.UTC(2026, 11, 25, 3); dur(); const erken = ist.length; simdi = Date.UTC(2026, 11, 25, 5); dur(); S.MODE = 'mission'; f.vur(); f.vur(); S.MODE = 'sky'; f.vur();
  check('açılışta görüntü isteği adresin görünümü uygulandıktan sonra (yoksa kalkış gününün görüntüsü boşuna iner)', app.indexOf('goruntuAcik = true; goruntuGunu(true);') > app.indexOf('urlApplied = true; applyUrlParams();'));
  check('bulut ve mevsim: açılışta tek istek; canlı gökyüzünde dün, günde bir yenilenir; Ay görevinde kalkış günü', once === 0 && bir === 1 && erken === 1 && ist.join() === '2026-12-23,2026-12-24,2026-10-13,2026-12-24', ist.join());
  { const n = ist.length, eski = israr; await israr(); const ayni = ist.length; S.MODE = 'mission'; f.vur(); const yeni = ist.length, biter = eski ? await eski() : null; S.MODE = 'sky'; f.vur();
    check('bulut ve mevsim: inmeyince aynı gün yeniden denenir; gün ya da motor değişince eski deneme bırakılır', !!eski && ayni === n && biter === true && yeni === n + 1); ist.length = n; }
  { const n = ist.length; S.MODE = 'mission'; merkez = true; f.vur(); const ayni = ist.length === n; merkez = false; S.MODE = 'sky';
    check('deney merkezinde görev motoru hazırlanırken de bugünün görüntüsü geçerli: görev gününün görüntüsü boşuna inmez', ayni, ist.slice(n).join()); }
  const n0 = ist.length; for (let i = 0; i < 100; i++) { saat += 200; simdi += 864e5; f.vur(); } const hizli = ist.length - n0; dur();
  check('hızlandırılmış gökyüzü saatinde her gün için görüntü istenmez; gün durunca son gün istenir', hizli === 0 && ist.length === n0 + 1 && ist[n0] === new Date(simdi - 28 * 36e5).toISOString().slice(0, 10), `${hizli} · ${ist.slice(n0)}`);
}

console.log(fail ? `\n${fail} denetim BAŞARISIZ` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
