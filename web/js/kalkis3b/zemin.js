// Kalkış zemini: rampa çevresinin iç içe, çok çözünürlüklü uydu görüntüsü ve gerçek kabartması (GEV'in harita yığınından esinle; kalkış canlandırması).
// Tek ağ, tek çizim: rampa çerçevesinde (metre; x doğu, y yukarı, z güney) Dünya eğriliğini izleyen kare ızgara; köşe aralığı rampada ~1 m, kenarda ~200 km
// (üstel aralık). Gölgelendirici her noktada eldeki en ince görüntü seviyesini seçer (z18 ≈ 0,5 m/piksel rampada → z5 ≈ 4 km/piksel ufukta),
// seviye kenarlarında yumuşak geçiş yapar; uzak zemin hava perspektifiyle (pus) gökyüzü rengine karışır, gece alevin ışığı rampayı aydınlatır.
// Görüntü yalnız açık lisanslı kaynaklardan: her yerde EOX Sentinel-2 cloudless 2016 (CC BY 4.0; ~10 m), ABD rampalarında yakın plan USGS The National Map
// ortofotosu (USDA NAIP; kamu malı; ~1 m, z14–z16; verisiz yerler, ör. deniz, siyah gelir → saydam: altındaki EOX görünür). Kabartma: AWS Terrain Tiles (Terrarium, Mapzen;
// USGS 3DEP/SRTM/GMTED2010/ETOPO1 vb.). Rampa çevresi (≈ 400 m) düz tutulur; rampadan alçak yerler rampa düzeyine kırpılır (fizik rampayı küre yüzeyine koyar,
// taban Dünya küresinin altında kalınmasın). Saf yardımcılar (Mercator, Terrarium çözme, ızgara, yükseklik örnekleme) Node'da sınanır: test/test_padground.js.
import { karoBellek } from '../karobellek.js';
import { yedekliIsci } from '../iscisoru.js';
import { israrla } from '../israr.js';

export const ZREF = 18;                                   // köşe başına Mercator kayması bu seviyenin karo biriminde saklanır (float32 duyarlığı)
export const LEVELS = [18, 16, 14, 11, 9, 7, 5];         // görüntü seviyeleri (ince → kaba); kaynağın sınırının üstündeki seviye boş kalır (bir kaba seviye görünür)
export const LEVEL_N = 6;                                 // seviye başına N × N karo (256 px) → 1536 px doku
export const HEIGHT_LEVELS = [14, 11, 8, 5];              // Terrarium seviyeleri (her biri 3 × 3 karo)
export const HEIGHT_N = 3;
export const R_M = 6378136.3;                             // küre yarıçapı (m; engine R_E ile aynı)
const D2R = Math.PI / 180;

// ---------------------------------------------------------------- saf yardımcılar
// enlem/boylam (derece) → Web Mercator [0,1) koordinatı (x doğuya, y güneye artar)
export function merc01(lat, lon) {
  const la = Math.max(-85.0511, Math.min(85.0511, lat)) * D2R;
  return [(lon + 180) / 360 - Math.floor((lon + 180) / 360), (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2];
}
// seviye z'de N × N karoluk pencere: rampa ortaya yakın; xc, yc kesirli karo koordinatı
export function levelRect(lat, lon, z, n) {
  const [X, Y] = merc01(lat, lon), s = 2 ** z, xc = X * s, yc = Y * s;
  return { z, n, xc, yc, x0: Math.floor(xc - n / 2 + 0.5), y0: Math.max(0, Math.min(s - n, Math.floor(yc - n / 2 + 0.5))) };
}
// büyük daire üzerinde varış noktası: başlangıç (derece), azimut (radyan, kuzeyden saat yönü), uzaklık d (m)
export function destPoint(lat, lon, az, d, R = R_M) {
  const p1 = lat * D2R, l1 = lon * D2R, a = d / R, sp = Math.sin(p1) * Math.cos(a) + Math.cos(p1) * Math.sin(a) * Math.cos(az);
  const p2 = Math.asin(Math.max(-1, Math.min(1, sp))), l2 = l1 + Math.atan2(Math.sin(az) * Math.sin(a) * Math.cos(p1), Math.cos(a) - Math.sin(p1) * sp);
  return [p2 / D2R, ((l2 / D2R + 540) % 360) - 180];
}
// Terrarium PNG pikselleri (RGBA) → yükseklik (m): h = R·256 + G + B/256 − 32768
export function decodeTerrarium(rgba, out = new Float32Array(rgba.length / 4)) {
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = rgba[i] * 256 + rgba[i + 1] + rgba[i + 2] / 256 - 32768;
  return out;
}
// ızgarada çift doğrusal örnekleme (fx, fy piksel; kenarda sıkıştırılır)
export function sampleGrid(g, w, h, fx, fy) {
  const x = Math.max(0, Math.min(w - 1, fx - 0.5)), y = Math.max(0, Math.min(h - 1, fy - 0.5)), x0 = Math.min(Math.floor(x), w - 2), y0 = Math.min(Math.floor(y), h - 2), u = x - x0, v = y - y0, i = y0 * w + x0;
  return (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + w] * (1 - u) + g[i + w + 1] * u) * v;
}
// "veri yok" yer tutucusu mu? (düz açık gri karo) — örnek pikseller (RGBA dizisi): hepsi neredeyse aynı, doygunluksuz ve açık.
// Düz renkli gerçek karolar (açık deniz) mavidir, elenmez.
export function isPlaceholder(px) {
  let lo = 255, hi = 0, sat = 0;
  for (let i = 0; i < px.length; i += 4) { const r = px[i], g = px[i + 1], b = px[i + 2], m = Math.max(r, g, b), n = Math.min(r, g, b); lo = Math.min(lo, n); hi = Math.max(hi, m); sat = Math.max(sat, m - n); }
  return hi - lo < 8 && sat < 6 && lo > 190;
}
// siyah (verisiz) pikselleri saydam yap (RGBA dizisi, yerinde); döner: verili piksel oranı yeterli mi (%2)
export function blackToAlpha(d, lim = 24) {
  let n = 0;
  for (let o = 0; o < d.length; o += 4) if (d[o] + d[o + 1] + d[o + 2] <= lim) d[o + 3] = 0; else n++;
  return n >= (d.length / 4) * 0.02;
}
// ABD ortofoto kapsamı (USGS The National Map: ABD anakarası, Alaska, Hawaii; kaba kutular, verisiz yerler zaten saydam olur)
export const inUsgs = (lat, lon) => (lat > 24 && lat < 49.6 && lon > -125.5 && lon < -66.5) || (lat > 51 && lat < 71.5 && lon > -170 && lon < -129) || (lat > 18.5 && lat < 22.5 && lon > -160.5 && lon < -154.5);
// üstel köşe aralığı: t ∈ [−1, 1] → metre (rampada ince, kenarda kaba)
export const spacing = (t, rMax, k = 12) => Math.sign(t) * rMax * (Math.exp(k * Math.abs(t)) - 1) / (Math.exp(k) - 1);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// yükseklik → rampa çerçevesinde zeminin yüksekliği (m): rampa çevresi düz, rampadan alçak yerler rampa düzeyinde (taban küre altta kalsın), az bir kaldırma
export const groundY = (h, hPad, d) => Math.max(0, h - hPad) * smooth(400, 1400, d) + 0.25;

// zemin ağının köşeleri: yer(k) → [doğu, güney] (yer boyunca m), y(lat, lon, d) → merkezdeki zemine göre yükseklik (m); Dünya eğriliği ve Mercator kayması burada
export function zeminAgi({ lat, lon, n, yer, y, R = R_M }) {
  const pos = new Float32Array(n * 3), mxy = new Float32Array(n * 2), [Xc, Yc] = merc01(lat, lon), S = 2 ** ZREF;
  for (let k = 0; k < n; k++) {
    const [e, s] = yer(k), d = Math.hypot(e, s), az = Math.atan2(e, -s);          // kuzey = −z
    const [la, lo] = d > 0 ? destPoint(lat, lon, az, d, R) : [lat, lon], hr = d > 0 ? (R * Math.sin(d / R)) / d : 1;
    pos[k * 3] = e * hr; pos[k * 3 + 1] = R * Math.cos(d / R) - R + y(la, lo, d); pos[k * 3 + 2] = s * hr;
    const [X, Y] = merc01(la, lo); let dX = X - Xc; if (dX > 0.5) dX -= 1; else if (dX < -0.5) dX += 1;
    mxy[k * 2] = dX * S; mxy[k * 2 + 1] = (Y - Yc) * S;
  }
  return { pos, mxy };
}
// ızgara: { lat, lon (derece), nSeg, rMax (m), heightAt(lat, lon) → m | null, hPad } → köşeler (rampa çerçevesi, m), Mercator kayması (ZREF karo birimi), indis
export function buildGround({ lat, lon, nSeg = 192, rMax = 1.65e6, heightAt = null, hPad = 0, R = R_M }) {
  const n = nSeg + 1, idx = new Uint32Array(nSeg * nSeg * 6), ax = Array.from({ length: n }, (_, i) => spacing(-1 + (2 * i) / nSeg, rMax));
  const y = (la, lo, d) => { const h = heightAt ? heightAt(la, lo) : null; return h == null ? 0.25 : groundY(h, hPad, d); };
  const { pos, mxy } = zeminAgi({ lat, lon, n: n * n, yer: (k) => [ax[k % n], ax[(k / n) | 0]], y, R });
  let q = 0;
  for (let j = 0; j < nSeg; j++) for (let i = 0; i < nSeg; i++) { const a = j * n + i, b = a + 1, c = a + n, dd = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = dd; }
  return { pos, mxy, idx, n };
}
// seviyenin gölgelendirici dönüşümü: uv = (mxy · s + off) / N  (mxy ZREF biriminde; off = rampanın karo içi konumu − pencere başı)
export function levelXf(rect) { const s = 2 ** (rect.z - ZREF); return [s, rect.xc - rect.x0, rect.yc - rect.y0]; }

// ---------------------------------------------------------------- tarayıcı tarafı
// s2cloudless_3857 = 2016 katmanı (CC BY 4.0; EOX WMTS yetenek belgesi). 2018 ve sonrası CC BY-NC-SA: kullanılmaz. 2017 katmanı rampalarda boş.
export const EOX = { name: 'eox', url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`, minZ: 0, maxZ: 15 };
export const USGS = { name: 'usgs', url: (z, x, y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`, minZ: 14, maxZ: 16, black: true, minGot: 0.25 };
// rampanın görüntü planı: ABD'de ince seviyeler (z14, z16) USGS, kabalar EOX; başka yerde hepsi EOX (z ≤ 15). Kaynaklar aynı seviyeye yazmaz.
export const imageryPlan = (lat, lon) => (inUsgs(lat, lon) ? [{ ...EOX, maxZ: USGS.minZ - 1 }, USGS] : [EOX]);
const TERRARIUM = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
export const CREDITS = {
  eox: 'Görüntü: Sentinel-2 cloudless 2016 — s2maps.eu, EOX IT Services GmbH (değiştirilmiş Copernicus Sentinel verisi 2016; CC BY 4.0)',
  usgs: 'Yakın plan: USGS The National Map, USDA NAIP ortofoto (kamu malı)',
  dem: 'Yükselti: AWS Terrain Tiles (Mapzen; USGS 3DEP, SRTM, GMTED2010, ETOPO1 ve diğerleri)',
};
if (typeof caches !== 'undefined') caches.delete('ls19-tiles-v1').catch(() => {});                                                          // eski Esri paftaları
const getBlob = karoBellek({ ad: 'ls19-tiles-v2', enCok: 3000, kalan: 2000, her: 500 });          // her rampa birkaç yüz pafta bırakır
// sınırlı eşzamanlılık (sıralı kuyruk): önce gelen önce. Bütün seviyelerin paftaları aynı kuyruktan geçer; kaba seviyeler önce kuyruğa girdiği için önce iner
export function limiter(conc) {
  let active = 0; const q = [];
  const next = () => { if (active >= conc || !q.length) return; active++; const [job, res, rej] = q.shift(); job().then(res, rej).finally(() => { active--; next(); }); };
  return (job) => new Promise((res, rej) => { q.push([job, res, rej]); next(); });
}
export const wrapX = (x, z) => ((x % 2 ** z) + 2 ** z) % 2 ** z;
// bir seviyenin N × N paftasını 2B bağlama (g: tuval ya da OffscreenCanvas bağlamı) çiz; veri olmayan (yer tutucu) paftayı saydam bırak. Döner: gelen pafta sayısı.
// Hem iş parçacığında (kalkis3b/zeminwork.js) hem yedek yolda (ana iş parçacığı) aynı işlev.
// black: verisiz pikseller siyah gelir (USGS: deniz, kapsam dışı) → saydam yapılır; karo ancak yeterince verili pikselle sayılır
export async function composeLevel(g, n, urlAt, signal, slot, black = false) {
  let got = 0;
  await Promise.all([...Array(n * n)].map((_, q) => slot(async () => {
    const i = q % n, j = (q / n) | 0, b = await getBlob(urlAt(i, j), signal);
    const bm = await createImageBitmap(b); g.drawImage(bm, i * 256, j * 256); if (bm.close) bm.close();
    const sm = g.getImageData(i * 256 + 8, j * 256 + 8, 240, 240).data, pts = new Uint8ClampedArray(64);           // 16 örnek piksel
    for (let k = 0; k < 16; k++) { const o = (((k >> 2) * 76 + 10) * 240 + (k & 3) * 76 + 10) * 4; pts.set(sm.subarray(o, o + 4), k * 4); }
    if (isPlaceholder(pts)) { g.clearRect(i * 256, j * 256, 256, 256); return; }                                  // veri yok: saydam bırak
    if (black) { const im = g.getImageData(i * 256, j * 256, 256, 256); if (!blackToAlpha(im.data)) { g.clearRect(i * 256, j * 256, 256, 256); return; } g.putImageData(im, i * 256, j * 256); }
    got++;
  }).catch(() => {})));                                                                                             // tek pafta inmezse saydam kalır
  return got;
}
// Terrarium seviyesi (N × N pafta) → yükseklik ızgarası (W × W, m); eksik pafta varsa null
export async function demGrid(z, r, n, signal, slot) {
  const W = n * 256, grid = new Float32Array(W * W); let got = 0;
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(256, 256) : Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const g = cv.getContext('2d', { willReadFrequently: true });
  await Promise.all([...Array(n * n)].map((_, q) => slot(async () => {
    const i = q % n, j = (q / n) | 0, b = await getBlob(TERRARIUM(z, wrapX(r.x0 + i, z), r.y0 + j), signal);
    const bm = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    g.clearRect(0, 0, 256, 256); g.drawImage(bm, 0, 0); if (bm.close) bm.close();
    const h = decodeTerrarium(g.getImageData(0, 0, 256, 256).data);
    for (let y = 0; y < 256; y++) grid.set(h.subarray(y * 256, y * 256 + 256), (j * 256 + y) * W + i * 256);
    got++;
  }).catch(() => {})));
  return got === n * n ? grid : null;
}
// paftaları indirip çözen paylaşılan iş parçacığı (kalkis3b/zeminwork.js): ana iş parçacığı yalnız hazır görüntüyü ekran kartına yükler. Yoksa (OffscreenCanvas
// desteklenmiyor, kurulamadı ya da çöktü) null: yedek yol ana iş parçacığında aynı işlevlerle
const tileJob = yedekliIsci(() => typeof OffscreenCanvas !== 'undefined' && new Worker(new URL('./zeminwork.js', import.meta.url), { type: 'module', name: 'ls19:pad' }));
let ownerSeq = 0;

const VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 mxy; uniform float radius;
varying vec2 vM; varying vec3 vW; varying vec3 vNw; varying vec3 vUpW;
void main() {
  vM = mxy; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
  vNw = normalize(mat3(modelMatrix) * normal);
  vUpW = normalize(mat3(modelMatrix) * (position - vec3(0.0, -radius, 0.0)));
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
// ufuk pusu gökyüzünün ufuk rengine yakın (açık, hafif mavi): uzak zemin gökyüzüne çizgisiz karışır; kapalı havada grileşir (day, sunDim: gölgelendiricinin değişkenleri)
export const PUS_RENGI = 'mix(vec3(0.015, 0.02, 0.035), mix(vec3(0.6, 0.62, 0.64), vec3(0.78, 0.83, 0.9), sunDim), day)';
const FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${LEVELS.map((_, k) => `uniform sampler2D t${k}; uniform vec4 L${k};`).join('\n')}
uniform float N; uniform vec3 sunDir; uniform float day, camH, sunI, hazeL, sunDim, golge; uniform vec3 alcakRenk; uniform vec3 plumeW, plumeCol; uniform float plumeI;
varying vec2 vM; varying vec3 vW; varying vec3 vNw; varying vec3 vUpW;
vec4 lvl(sampler2D t, vec4 L, vec2 dx, vec2 dy) {
  vec2 uv = (vM * L.x + L.yz) / N; float e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)), k = 0.66 * L.x / N;
  if (L.w <= 0.0 || e <= 0.0) return vec4(0.0);
  vec4 tx = textureGrad(t, vec2(uv.x, 1.0 - uv.y), vec2(dx.x, -dx.y) * k, vec2(dy.x, -dy.y) * k);              // hafif keskin mip (yatık bakışta şeritlenme az); eksik karo saydam: kaba seviye görünür
  return vec4(tx.rgb, L.w * smoothstep(0.0, 0.16, e) * smoothstep(0.5, 0.95, tx.a));     // geniş geçiş: seviyeler farklı kaynaklardan (EOX / USGS renk farkı)
}
void main() {
  #include <logdepthbuf_fragment>
  // en ince seviyeden başlar, nokta dolunca kabalar okunmaz (türevler dallanmadan önce alınır)
  vec3 col = vec3(0.0); float a = 0.0, rest = 1.0; vec4 c; vec2 dx = dFdx(vM), dy = dFdy(vM);
  ${LEVELS.map((_, k) => `if (rest > 0.004) { c = lvl(t${k}, L${k}, dx, dy); col += rest * c.a * c.rgb; rest *= 1.0 - c.a; a = max(a, c.a); }`).join('\n  ')}
  if (a < 0.01) discard;
  col /= max(a, 1e-3);
  // aydınlanma: görüntüde gölge zaten var — kabartmanın düzlemden farkı (yamaç) ve Güneş yüksekliği; gece alevin ışığı
  vec3 L = normalize(sunDir), Nf = normalize(vUpW), Nt = normalize(vNw);
  float sf = max(dot(Nf, L), 0.0), st = max(dot(Nt, L), 0.0), relief = (0.35 + 0.65 * st) / (0.35 + 0.65 * sf);
  float sunAmt = smoothstep(-0.08, 0.25, dot(Nf, L)) * sunDim;                // bulut altında doğrudan Güneş azalır (kalkis3b/bulut.js sunDim)
  vec3 lit = col * (golge + (1.0 - golge) * sunAmt) * mix(1.0, relief, 0.8) * mix(alcakRenk, vec3(1.0), smoothstep(0.0, 0.3, sf));
  float dp = distance(vW, plumeW); lit += col * plumeCol * plumeI / (1.0 + dp * dp / 0.04);
  // hava perspektifi: pus alçak katmanda (ölçek yüksekliği H ≈ 2 km) yoğun. Işının deniz düzeyi eşdeğeri yolu = H·(1 − e^(−h/H)) / sin(görüş açısı)
  // (yerdeki kamerada bu uzaklığın kendisi; yüksekten aşağı bakınca kısa, ufka doğru uzun); sönüm uzunluğu hazeL (varsayılan 22 km; gerçek havada görüşten: kalkis3b/bulut.js hazeLength)
  float dist = length(vW), sinE = max(dot(normalize(-vW), Nf), 0.02), H = 2.0;
  float path = min(dist, H * (1.0 - exp(-max(camH, 0.0) / H)) / sinE + (camH < 0.05 ? dist : 0.0)), hz = (1.0 - exp(-path / hazeL)) * 0.92;
  // golge: Güneş görmeyen yerin aydınlığı, alcakRenk: alçak Güneş'in rengi (gözlemcide alacakaranlıkla değişir: gozlem.js)
  vec3 hazeC = ${PUS_RENGI};
  gl_FragColor = vec4(mix(lit * sunI, hazeC, hz), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class PadGround {
  // THREE: three.js modülü · parent: rampa grubu (ölçek KM, birim m) · site: { lat, lon }
  constructor(THREE, parent, site, { onProgress } = {}) {
    this.T = THREE; this.site = site; this.onProgress = onProgress; this.ctl = new AbortController(); this.providers = new Set(); this.hasDem = false; this.ready = false; this.gelen = 0;
    this.slotImg = limiter(12); this.slotDem = limiter(8); this.owner = ++ownerSeq;                     // görüntü ve kabartma ayrı sunucularda: ayrı sınırlar (tarayıcının sunucu başına bağlantı sınırı)
    const u = { N: { value: LEVEL_N }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, day: { value: 1 }, camH: { value: 0 }, sunI: { value: 1.25 }, radius: { value: R_M }, hazeL: { value: 22 }, sunDim: { value: 1 },
      golge: { value: 0.04 }, alcakRenk: { value: new THREE.Color(1, 0.72, 0.5) },
      plumeW: { value: new THREE.Vector3() }, plumeCol: { value: new THREE.Color(1, 0.6, 0.3) }, plumeI: { value: 0 } };
    this.rects = LEVELS.map((z) => levelRect(site.lat, site.lon, z, LEVEL_N));
    this.rects.forEach((r, k) => { const [s, ox, oy] = levelXf(r); u['t' + k] = { value: null }; u['L' + k] = { value: new THREE.Vector4(s, ox, oy, 0) }; });
    this.u = u;
    const g = this.geometry(null, 0);
    // saydam geçişte, gökyüzü kubbesinden (renderOrder −9) SONRA çizilir (çıkış alfası 1): yoksa yarı saydam kubbe, yarıçapının ötesindeki zemini griye boyar
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: true }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.mesh.visible = false; parent.add(this.mesh);
  }
  // zeminin ağı ve yükseklik kuralı: gözlemcinin zemini (gozlem.js) kendininkini verir
  ag(heightAt, hPad) { return buildGround({ lat: this.site.lat, lon: this.site.lon, heightAt, hPad }); }
  zeminY(h, d) { return groundY(h, this.hPad || 0, d); }
  get anizo() { return 16; }                                                    // yatık bakışta doku süzgecinin örnek sayısı
  geometry(heightAt, hPad) {
    const T = this.T, G = this.ag(heightAt, hPad), g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(G.pos, 3)); g.setAttribute('mxy', new T.BufferAttribute(G.mxy, 2)); g.setIndex(new T.BufferAttribute(G.idx, 1));
    g.computeVertexNormals(); g.boundingSphere = new T.Sphere(new T.Vector3(), 3e6); return g;
  }
  // görüntü ve kabartmayı indir. Önce en kaba seviye (kaynak çalışıyor mu; hemen bir zemin görünsün), sonra öbür seviyeler BİRLİKTE: paftalar ortak
  // sınırlı kuyruktan kaba → ince sırayla geçer, her seviye hazır olunca zemine eklenir. Eskiden seviyeler sırayla iniyordu (7 seviye × 36 pafta,
  // her seviye bir öncekinin bitmesini bekliyordu): süre seviye sayısıyla katlanıyordu. Kabartma paralel (loadDem, kendi seviyeleri de birlikte).
  // Kaynaklar (imageryPlan) birlikte iner, her biri kendi seviyelerine yazar; bir kaynağın en kaba seviyesi gelmezse o kaynağın öbür seviyeleri denenmez.
  // Yeniden çağrılınca yalnız eksikleri ister. Döner: bitti mi (her şey geldi ya da zemin bırakıldı); onProgress'in ikinci değeri: bu yeniden denemede yeni veri geldi
  async load() {
    if (this.ctl.signal.aborted) return true;
    const tekrar = !!this.done, once = this.gelen; this.done = false;
    const dem = this.hasDem ? null : this.loadDem().catch(() => null);
    const plan = this.plan || imageryPlan(this.site.lat, this.site.lon);
    await Promise.all(plan.map(async (prov) => {
      const ks = []; for (let k = LEVELS.length - 1; k >= 0; k--) { const z = this.rects[k].z; if (z >= (prov.minZ || 0) && z <= prov.maxZ && !(this.cv && this.cv[k])) ks.push(k); }        // kaba → ince
      if (!ks.length) return;
      const first = await this.loadLevel(prov, this.rects[ks[0]]);
      if (this.ctl.signal.aborted || !first) return;                               // en kaba seviye bile gelmediyse bu kaynağı bırak
      this.applyLevel(prov, ks[0], first);
      await Promise.all(ks.slice(1).map(async (k) => { const tex = await this.loadLevel(prov, this.rects[k]); if (tex && !this.ctl.signal.aborted) this.applyLevel(prov, k, tex); }));
    }));
    await dem;
    if (this.ctl.signal.aborted) return true;
    this.done = true; if (this.onProgress) this.onProgress(this, tekrar && this.gelen > once);
    return this.hasDem && plan.every((prov) => this.rects.every((r, k) => r.z < (prov.minZ || 0) || r.z > prov.maxZ || (this.cv && this.cv[k])));
  }
  // ağ hatasında eksikler artan aralıkla ve bağlantı gelince yeniden istenir (israr.js)
  getir() { return israrla(() => this.load()).ilk; }
  // seviyenin dokusunu zemine ekle (seviyeler birbirinden bağımsız: gölgelendirici hepsini kabadan inceye karıştırır; geliş sırası önemsiz)
  applyLevel(prov, k, tex) {
    const U = this.u; if (U['t' + k].value) U['t' + k].value.dispose(); U['t' + k].value = tex; this.cv = this.cv || []; this.cv[k] = tex.image; this.gelen++; U['L' + k].value.w = 1;
    this.providers.add(prov.name); this.mesh.visible = true; this.ready = true; if (this.onProgress) this.onProgress(this);
  }
  // uydu görüntüsünden renk (sRGB 0..1): noktayı kapsayan en ince seviyenin tuvalinden r piksellik kare ortalaması; yoksa null (OSM bina çatıları)
  sample(lat, lon, r = 2) {
    if (!this.cv) return null;
    for (let k = 0; k < LEVELS.length; k++) {
      const cv = this.cv[k], R = this.rects[k]; if (!cv) continue;
      const [X, Y] = merc01(lat, lon), s = 2 ** R.z, px = Math.round((X * s - R.x0) * 256), py = Math.round((Y * s - R.y0) * 256), W = R.n * 256;
      if (px < r || py < r || px >= W - r || py >= W - r) continue;
      try {
        let a = 0; const c = [0, 0, 0];
        if (cv.data) {                                                                     // iş parçacığından gelen pikseller (satır 0 = kuzey, tuvalle aynı düzen)
          const D = cv.data;
          for (let y = py - r; y <= py + r; y++) for (let x = px - r; x <= px + r; x++) { const o = (y * W + x) * 4; if (D[o + 3] > 200) { c[0] += D[o]; c[1] += D[o + 1]; c[2] += D[o + 2]; a++; } }
        } else {
          const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(px - r, py - r, 2 * r + 1, 2 * r + 1).data;
          for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { c[0] += d[i]; c[1] += d[i + 1]; c[2] += d[i + 2]; a++; }
        }
        if (a) return [c[0] / a / 255, c[1] / a / 255, c[2] / a / 255];
      } catch (e) { return null; }
    }
    return null;
  }
  // seviyenin dokusu: paftalar iş parçacığında indirilip birleştirilir (gelen pikseller hem doku hem çatı rengi örneklemesi için); iş parçacığı
  // yoksa ana iş parçacığında. Yarıdan azı geldiyse null
  async loadLevel(prov, r) {
    const T = this.T, n = r.n, W = n * 256, urls = []; for (let q = 0; q < n * n; q++) urls.push(prov.url(r.z, wrapX(r.x0 + (q % n), r.z), r.y0 + ((q / n) | 0)));
    const w = await tileJob({ cmd: 'level', owner: this.owner, n, urls, black: !!prov.black }), need = n * n * (prov.minGot || 0.5);
    let t;
    if (w) {
      if (!w.pix || w.got < need) return null;
      t = new T.DataTexture(w.pix, W, W, T.RGBAFormat); t.flipY = true; t.magFilter = T.LinearFilter;           // tuval dokusuyla aynı yön ve süzgeç
    } else {
      const cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d', { willReadFrequently: true });
      const got = await composeLevel(g, n, (i, j) => urls[j * n + i], this.ctl.signal, this.slotImg, !!prov.black);
      if (got < need) return null;
      t = new T.CanvasTexture(cv);
    }
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = this.anizo; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.needsUpdate = true;
    return t;
  }
  // Terrarium kabartması: her seviyede 3 × 3 karo → yükseklik ızgarası; ağ yeniden kurulur (rampa yüksekliği hPad ızgaranın en incesinden)
  async loadDem() {
    // seviyeler birlikte iner (ortak sınırlı kuyruk); ızgaralar yine inceden kabaya sıralanır (heightAt ilk kapsayan, en ince ızgarayı kullanır)
    const lv = await Promise.all(HEIGHT_LEVELS.map((z) => this.demLevel(z)));
    const grids = lv.filter(Boolean);
    if (!grids.length || this.ctl.signal.aborted) return;
    this.useDem(grids);
  }
  async demLevel(z) {
    const r = levelRect(this.site.lat, this.site.lon, z, HEIGHT_N), W = HEIGHT_N * 256;
    const w = await tileJob({ cmd: 'dem', owner: this.owner, z, r, n: HEIGHT_N });
    const grid = w ? w.grid || null : await demGrid(z, r, HEIGHT_N, this.ctl.signal, this.slotDem);
    return grid ? { z, r, W, grid } : null;
  }
  useDem(grids) {
    const heightAt = (la, lo) => {
      const [X, Y] = merc01(la, lo);
      for (const G of grids) { const s = 2 ** G.z, fx = (X * s - G.r.x0) * 256, fy = (Y * s - G.r.y0) * 256; if (fx >= 1 && fy >= 1 && fx < G.W - 1 && fy < G.W - 1) return sampleGrid(G.grid, G.W, G.W, fx, fy); }
      return null;
    };
    const hPad = heightAt(this.site.lat, this.site.lon) ?? 0;
    const old = this.mesh.geometry; this.mesh.geometry = this.geometry(heightAt, hPad); old.dispose();
    this.heightAt = heightAt;
    this.hasDem = true; this.gelen++; this.hPad = hPad; if (this.onProgress) this.onProgress(this);
  }
  // rampa çerçevesinde (doğu e, güney s; m) zeminin yüksekliği (m; kabartma yoksa 0,25): yer kameraları yamacın içinde kalmasın
  groundAt(e, s) {
    if (!this.heightAt) return 0.25;
    const d = Math.hypot(e, s), [la, lo] = d > 0 ? destPoint(this.site.lat, this.site.lon, Math.atan2(e, -s), d) : [this.site.lat, this.site.lon], h = this.heightAt(la, lo);
    return h == null ? 0.25 : this.zeminY(h, d);
  }
  credit() { const p = ['eox', 'usgs'].filter((k) => this.providers.has(k)).map((k) => CREDITS[k]); return p.length ? p.join(' · ') + (this.hasDem ? ' · ' + CREDITS.dem : '') : ''; }
  // her kare: o (Kalkis.durum), plumeW (alev tabanı, dünya km), thr
  frame({ sunDir, sunUp, h, plumeW, thr, plumeCol }) {
    const U = this.u; if (sunDir) U.sunDir.value.set(sunDir[0], sunDir[1], sunDir[2]);
    U.day.value = Math.max(0, Math.min(1, (sunUp + 0.1) / 0.35)); U.camH.value = h || 0;
    if (plumeW) U.plumeW.value.copy(plumeW); U.plumeI.value = (thr || 0) * (0.5 + 1.3 * (1 - U.day.value)); if (plumeCol) U.plumeCol.value.copy(plumeCol);   // gece belirgin
  }
  dispose() {
    this.ctl.abort(); tileJob.bildir({ cmd: 'abort', owner: this.owner });     // iş parçacığındaki indirmeler de durur
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
    for (let k = 0; k < LEVELS.length; k++) { const t = this.u['t' + k].value; if (t) t.dispose(); }
    this.cv = null;                                                            // bekleyen yeniden deneme pikselleri bellekte tutmasın
  }
}
