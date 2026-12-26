// Yakınlaştıkça yüksek çözünürlüklü yüzey: küre üzerinde kuadağaç (quadtree) parça (tile) yükleyici.
// Dünya: NASA GIBS (Blue Marble + kabartma + deniz tabanı, ≈490 m/piksel) · Ay: NASA Trek (LRO WAC mozaiği, ≈83 m/piksel). Her ikisi de kamu malı,
// tarayıcıdan doğrudan (CORS açık). Taban küre (8K doku) uzaktan yeter; kamera yaklaştıkça yalnız görünen bölgenin daha ince parçaları iner.
// Her parça, taban küreyle aynı gölgelendiriciyi kullanan küçük bir küre dilimidir (aynı ışık, bulut, gece ışıkları, gölge, kabartma).
//
// Hız: parçalar Cache API'de saklanır (ikinci ziyarette ağ yok) · indirme + çözme ana iş parçacığı dışında (fetch + createImageBitmap) ·
// yakından uzağa öncelik; her parça için iki seviye üst ata da hemen istenir (önce bulanık, sonra net, boşluk yok) ·
// kamera yaklaşırken bir sonraki seviye önceden istenir (boşta bant genişliğiyle) · gerekmeyen istekler iptal edilir ·
// kare başına en çok MAX_PROMOTE yeni parça GPU'ya yüklenir (takılma olmasın).
// Bozuk ağ: yanıt vermeyen istek TIMEOUT_MS sonra bırakılır · başarısız parça artan aralıkla yeniden denenir (RETRY: 15 sn … 5 dk; 404 = parça yok: hemen en
// uzunu) · art arda DOWN_N başarısızlıkta sunucu "erişilemiyor" sayılır: katman bekler, sonra tek istekle yoklar; yanıt gelince ya da bağlantı dönünce sürer.
// Bellek: en çok maxTextures doku; katman RELEASE_MS boyunca kapalı kalırsa (Dünya görünmüyor, öbür kaplama seçili) hepsi bırakılır (geri dönüşte Cache API'den).
// Yer: harita enlemi jeodeziktir, küredeki yön ise yer merkezli. cfg.e2 verilirse parça köşeleri gerçek yönlerine konur (merkezEnlem): uydu alt noktaları,
// rampalar ve istasyonlar (hepsi ITRS yönüyle çizilir) haritadaki yerlerine düşer; yoksa 45° enlemde 21 km kayarlardı.
// Akıcılık ("parça parça / piksel piksel" görünmesin): yeni parça yerini aldığı kaba görüntüden (en yakın hazır ata ya da taban doku) FADE_MS içinde
// yumuşak geçişle gelir (gölgelendiricide iki örnek karışır; kaplama katmanı atası yoksa saydamlıkla belirir) · aynı atanın kardeş parçaları aynı karede
// açılır (yamalı bohça görünmesin) · öncelik ekran merkezine yakınlıkla da ağırlıklanır (bakılan yer önce netleşir) · busy: GPU'ya yükleme/geçiş sürüyor
// (uyarlanır çözünürlük bu karelerdeki kısa takılmaları "yavaş sahne" sanıp çözünürlüğü düşürmesin: app.js → perfgov.js).
import * as THREE from 'three';
import { bitmapSupported } from './texload.js';

const D2R = Math.PI / 180;
const NSEG = 14;
const MAX_PROMOTE = 4, LOOKAHEAD = 0.5, LOOK_MS = 3000, STALE_MS = 2500;
const CACHE_NAME = 'ls19-yuzey-v1';                 // 'ls19-tiles-v1' olamaz: kalkış zemini (padground.js) o adı eski önbellek diye siler
export const RETRY = [15e3, 30e3, 60e3, 120e3, 300e3], TIMEOUT_MS = 45000, DOWN_N = 12, RELEASE_MS = 30000;
export const FADE_MS = 450;
let netBack = -1e9;                                    // bağlantının geri geldiği an: bekleyen yeniden denemeler hemen yapılır
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('online', () => { netBack = performance.now(); });
// jeodezik enlem → yer merkezli enlem (derece): tan φ′ = (1 − e²) tan φ
export const merkezEnlem = (lat, e2 = 0) => (e2 ? Math.atan((1 - e2) * Math.tan(lat * D2R)) / D2R : lat);
// Kabartmasız kürede (Dünya) iç içe kabuklar: düz üçgenlerin ortası kürenin içine göçer (z4'te 14 dilimle 0,8 km) ve taban küre (1024 × 512 ağ) parçanın
// önüne geçerdi: ayrıntı yalnız köşelerin çevresinde görünür, ortası bulanık kalırdı. Her seviye bir öncekinin tamamen üstünde: göçme payı + 5 m.
const segs = (span) => Math.max(NSEG, Math.min(56, Math.ceil(span / 0.33)));
const sag = (R, span) => R * (1 - Math.cos(Math.SQRT2 * span * D2R / segs(span) / 2));
export function shellLift(R, S, z) { let h = 0; for (let k = 3; k <= z; k++) h += sag(R, S.span(k)) + 0.005; return h; }      // km
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
// çocuk parçanın uvT'sini atanın uvT'sine taşıyan doğrusal dönüşüm [ölçek u, ölçek v, kayma u, kayma v] (uvT: u = (boylam − lon0)/span, v = 1 − (lat1 − enlem)/span)
export function parentXf(n, p) { const s = n.span / p.span; return [s, s, (n.lon0 - p.lon0) / p.span, 1 - s - (p.lat1 - n.lat1) / p.span]; }

// ızgara şemaları: parça açısal genişliği (derece), sütun/satır sayısı
const SCHEMES = {
  gibs: { span: (z) => 288 / 2 ** z, cols: (z) => Math.ceil(360 / (288 / 2 ** z) - 1e-9), rows: (z) => Math.ceil(180 / (288 / 2 ** z) - 1e-9) },     // EPSG:4326, 512 px
  eq: { span: (z) => 180 / 2 ** z, cols: (z) => 2 ** (z + 1), rows: (z) => 2 ** z },                                                              // Trek eşdikdörtgen, 256 px
};

function tileGeometry(r, n, lat0, lat1, lon0, lon1, uMax, vMin, e2) {
  const pos = [], uvg = [], uvt = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const a = merkezEnlem(lat1 + (lat0 - lat1) * (i / n), e2), ca = Math.cos(a * D2R), sa = Math.sin(a * D2R);
    for (let j = 0; j <= n; j++) {
      const l = lon0 + (lon1 - lon0) * (j / n), cl = Math.cos(l * D2R), sl = Math.sin(l * D2R);
      pos.push(r * ca * cl, r * ca * sl, r * sa);
      uvg.push((l + 180) / 360, (a + 90) / 180);
      uvt.push(uMax * (j / n), 1 - (1 - vMin) * (i / n));
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvg, 2)); g.setAttribute('uvT', new THREE.Float32BufferAttribute(uvt, 2));
  g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r * 1.01); return g;
}

let cachePromise = null;
const openCache = () => (cachePromise = cachePromise || (typeof caches !== 'undefined' ? caches.open(CACHE_NAME).then((c) => { trimCache(c); return c; }, () => null) : Promise.resolve(null)));
// en eski parçalar atılır (oturum başında ve her 300 yeni parçada: kısa oturumlarda da büyüyüp gitmesin)
async function trimCache(c) { try { const ks = await c.keys(); if (ks.length > 4000) for (const k of ks.slice(0, ks.length - 3000)) await c.delete(k); } catch (err) { /* önbellek isteğe bağlı */ } }
const closeBitmap = (t) => { const im = t && t.image; if (im && typeof im.close === 'function') try { im.close(); } catch (err) { /* zaten kapalı */ } };      // atılan dokunun çözülmüş piksel belleğini bırak

export class TileLayer {
  // cfg: { parent, R (km), urls(z, x, y) -> [adres…] (sırayla denenir; isteğe bağlı, ör. HLS için son günler), overlay (alttaki katmanın üstüne biner), blend (hep saydam: gölgelendirici alttakine yumuşatır), minBytes (bundan küçük yanıt = veri yok), noBoost, latLimit (derece; bu enlemin ötesinde katman yok), scheme: 'gibs'|'eq', tileSize, rootZ (taramanın başladığı seviye, varsayılan minZ), minZ (çizilen en kaba seviye), maxZ, url(z, x, y), baseTexelKm, e2 (dışmerkezliğin karesi; harita jeodezik enlemliyse), shells (kabartmasız küre: iç içe kabuklar), material(tex, node) -> THREE.Material, maxTextures, concurrency, lodBias }
  constructor(cfg) {
    Object.assign(this, cfg);
    this.rootZ = cfg.rootZ == null ? cfg.minZ : cfg.rootZ; this.S = SCHEMES[cfg.scheme]; this.nodes = new Map(); this.cache = new Map(); this.meshes = new Map(); this.queue = []; this.loading = new Set(); this.frame = 0;
    this.maxTextures = cfg.maxTextures || 150; this.concurrency = cfg.concurrency || 6; this.lodBias = cfg.lodBias || 1.15;
    this.group = new THREE.Group(); this.group.frustumCulled = false; cfg.parent.add(this.group);
    this.enabled = true; this.puts = 0; this.fails = 0; this.failRun = 0; this.downUntil = 0; this.downK = 0; this.okCount = 0; this.nReady = 0; this.stats = { drawn: 0, pending: 0, cached: 0, maxZ: 0, failed: 0, loaded: 0 };   // nReady: GPU'ya açılmayı bekleyen hazır doku sayısı
  }
  node(z, x, y) {
    const key = (z * 4096 + x) * 4096 + y; let n = this.nodes.get(key); if (n) return n;          // sayısal anahtar (metin birleştirme her karede yüzlerce kez çalışırdı)
    const S = this.S, span = S.span(z), lon0 = -180 + x * span, lat1 = 90 - y * span, lon1 = Math.min(180, lon0 + span), lat0 = Math.max(-90, lat1 - span);
    const e2 = this.e2 || 0, latc = merkezEnlem((lat0 + lat1) / 2, e2), lonc = (lon0 + lon1) / 2, cl = Math.cos(latc * D2R), sl = Math.sin(latc * D2R);
    // sınır yarıçapı: merkezden en uzak kenar noktası (köşe ya da ekvatora yakın kenar). Kutba yakın parçada geniş kenar ekvator yanındadır
    let cmin = 1; for (const la of [lat0, lat1, Math.min(lat1, Math.max(lat0, 0))]) { const p = merkezEnlem(la, e2) * D2R; cmin = Math.min(cmin, sl * Math.sin(p) + cl * Math.cos(p) * Math.cos((lon1 - lonc) * D2R)); }
    n = { key, z, x, y, lat0, lat1, lon0, lon1, span, uMax: (lon1 - lon0) / span, vMin: 1 - (lat1 - lat0) / span,
      c: new THREE.Vector3(cl * Math.cos(lonc * D2R), cl * Math.sin(lonc * D2R), sl),
      rad: Math.acos(Math.max(-1, cmin)),
      texelKm: span * D2R * this.R / this.tileSize };
    n.radKm = Math.max(2 * Math.sin(n.rad / 2) * this.R, 1e-3); this.nodes.set(key, n); return n;
  }
  geometry(n) { const S = this.shells; return tileGeometry(this.R + (S ? shellLift(this.R, this.S, n.z) : 0), S ? segs(n.span) : NSEG, n.lat0, n.lat1, n.lon0, n.lon1, n.uMax, n.vMin, this.e2 || 0); }
  up(n) { return n.z > this.minZ ? this.node(n.z - 1, n.x >> 1, n.y >> 1) : null; }
  // bindirme katmanının saydam geçiş malzemesi (update › fade: ata parçası yokken transparent = true): World.precompile açılışta derlesin diye.
  // Saydamlık program anahtarını değiştirir (three: opaque); yoksa ilk parça solarken büyük gövde gölgelendiricisi çizim karesinde derlenirdi.
  warmMaterial() {
    const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true;
    const m = this.material(t, this.node(this.rootZ, 0, 0)); m.transparent = true; return m;
  }
  // cam: kamera konumu (cisim sabit çerçevede, km) · fwd: bakış yönü (birim) · fov: dikey (rad) · aspect · viewH: piksel
  update(cam, fwd, fov, aspect, viewH) {
    this.frame++; this.allHidden = false; const now = performance.now();
    const R = this.R, d = cam.length(), tf = 2 * Math.tan(fov / 2) / viewH, halfDiag = Math.atan(Math.tan(fov / 2) * Math.hypot(1, aspect));
    const leaves = [], ahead = [];
    // en yakın nokta bile taban dokudan ince ayrıntı gerektirmeyecek kadar uzaksa kuadağaç gezilmez (yalnız yüklemeler/çıkarma sürer)
    const far = d > R * 1.0005 && this.baseTexelKm <= Math.max(0.03, d - R) * tf * 0.9;
    if (this.enabled && d > R * 1.0005 && !far) {
      const camDir = cam.clone().divideScalar(d), horizon = Math.acos(Math.min(1, R / d)), v = new THREE.Vector3(), dirV = new THREE.Vector3();
      // k: piksel boyu çarpanı (1: şimdi, <1: yaklaşırken ihtiyaç duyulacak daha ince seviye) · out: yaprak listesi
      const visit = (n, k, out) => {
        if (Math.acos(Math.min(1, Math.max(-1, n.c.dot(camDir)))) > horizon + n.rad) return;                 // ufkun ardında
        if (this.latLimit && n.lat0 * n.lat1 > 0 && Math.min(Math.abs(n.lat0), Math.abs(n.lat1)) > this.latLimit) return;   // kapsam dışı enlem (yalnız ilgili katman)
        v.copy(n.c).multiplyScalar(R).sub(cam); const dc = v.length(), dist = Math.max(0.03, dc - n.radKm);
        dirV.copy(v).divideScalar(dc); const ang = Math.acos(Math.min(1, Math.max(-1, dirV.dot(fwd))));
        if (dc > n.radKm && ang > halfDiag + Math.asin(n.radKm / dc) + 0.05) return;                         // görüntü dışı (kamera sınır küresinin içindeyse elenmez)
        const pf = dist * tf * k;                                                                            // piksel başına km (düğümün en yakın noktasında)
        if (this.baseTexelKm <= pf * 0.9) return;                                                            // taban doku yeter
        if (n.z < this.maxZ && (n.z < this.minZ || n.texelKm > pf * this.lodBias)) {
          for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
            const x = n.x * 2 + dx, y = n.y * 2 + dy; if (x >= this.S.cols(n.z + 1) || y >= this.S.rows(n.z + 1)) continue;
            visit(this.node(n.z + 1, x, y), k, out);
          }
        } else { n.dist = dist; n.ang = ang; out.push(n); }
      };
      const zr = this.rootZ;
      for (let y = 0; y < this.S.rows(zr); y++) for (let x = 0; x < this.S.cols(zr); x++) visit(this.node(zr, x, y), 1, leaves);
      // boşta bant genişliği varken: kamera yaklaşırsa gerekecek bir sonraki seviyeyi önceden iste
      // yalnız yaklaşırken (son LOOK_MS içinde): duran ya da yörüngede ilerleyen kamerada bir sonraki seviye hiç gerekmez, iki–dört kat veri boşa inerdi
      if (this.lastD && d - R < (this.lastD - R) * (1 - 1e-4)) this.closing = now;
      if (now - (this.closing ?? -1e9) < LOOK_MS && this.cache.size < this.maxTextures * 0.8 && this.queue.length + this.loading.size < 4 && leaves.length) {
        for (let y = 0; y < this.S.rows(zr); y++) for (let x = 0; x < this.S.cols(zr); x++) visit(this.node(zr, x, y), LOOKAHEAD, ahead);
      }
    }
    this.lastD = d;
    // her yaprak için: dokusu hazırsa kendisi, değilse en yakın hazır atası çizilir; hazır olmayan (ve iki seviye üst atası) istenir
    const draw = new Map(); let maxZ = 0;
    const hd = this.halfDiag = halfDiag;
    for (const n of leaves) n.pri = n.dist * (1 + 1.5 * Math.min(1, (n.ang || 0) / hd));                       // ekran merkezine yakın olan önce (bakılan yer önce netleşir)
    leaves.sort((a, b) => a.pri - b.pri);
    for (const n of leaves) {
      let a = n; while (a && !(this.cache.get(a.key) && this.cache.get(a.key).tex)) a = this.up(a);
      if (a !== n) {
        this.request(n, n.pri);
        let g = n; for (let i = 0; i < 2 && g && !this.noBoost; i++) g = this.up(g);
        if (g && !this.noBoost && !(this.cache.get(g.key) && this.cache.get(g.key).tex)) this.request(g, n.pri * 0.15);       // kaba ata önce gelir
      }
      if (a) { draw.set(a.key, a); maxZ = Math.max(maxZ, a.z); }
    }
    for (const n of ahead) if (!this.cache.has(n.key)) this.request(n, n.dist * 4 + 1e4, true);                      // en düşük öncelik
    const dt = this.lastT ? now - this.lastT : 16; this.lastT = now;
    if (this.nReady > 0) { const W = this.wantSet || (this.wantSet = new Set()); W.clear(); for (const n of leaves) W.add(n.key); }      // istenen yapraklar: açılınca bu karede kendileri çizilir
    const promoted = this.nReady > 0 ? this.promote(Math.min(24, Math.max(MAX_PROMOTE, Math.round(dt / 6)))) : 0;   // yavaş karede daha çok (kare başına sabit sınır yavaş cihazda beklemeye yol açmasın)
    if (promoted) this.lastPromote = now;
    this.pump(now);
    // görünürlük: yalnız değişenlere yazılır (yüzlerce mesh üzerinde her karede döngü yok)
    const vis = this.visSet || (this.visSet = new Set()), next = new Set(); let fading = 0;
    for (const n of draw.values()) {
      const e = this.cache.get(n.key); e.last = this.frame; e.t = now;
      let m = this.meshes.get(n.key);
      if (!m) {
        m = new THREE.Mesh(this.geometry(n), this.material(e.tex, n)); m.frustumCulled = false; m.renderOrder = 1; this.group.add(m); this.meshes.set(n.key, m);
        const u = m.material.uniforms;                                                                      // parçaya özgü geçiş değişkenleri (taban malzemeyle paylaşılmaz)
        u.tileFade = { value: 1 }; u.pHas = { value: 0 }; u.parentMap = { value: e.tex }; u.pXf = { value: new THREE.Vector4(1, 1, 0, 0) };
      }
      if (e.fade0 === undefined) {                                                                          // ilk görünüş: o ana dek yerinde çizilen kaba görüntüden geçiş
        let p = this.up(n); while (p && !(this.cache.get(p.key) && this.cache.get(p.key).tex)) p = this.up(p);
        e.fade0 = this.fadeMs === 0 ? -1e9 : now; e.par = p ? this.cache.get(p.key) : null;
        const u = m.material.uniforms; u.pHas.value = p ? 1 : 0; if (p) { u.parentMap.value = e.par.tex; u.pXf.value.fromArray(parentXf(n, p)); }
      }
      if (e.fade0 > -1e9) {
        const f = smooth((now - e.fade0) / (this.fadeMs ?? FADE_MS)), u = m.material.uniforms;
        if (f < 1 && (!e.par || this.cache.get(e.par.n.key) === e.par)) {
          u.tileFade.value = f; if (e.par) e.par.last = this.frame;                                           // ata geçiş bitene dek bellekte kalsın
          const tr = !!this.blend || (!!this.overlay && !e.par); if (m.material.transparent !== tr) { m.material.transparent = tr; m.renderOrder = tr ? -1 : 1; } fading++;        // saydamken atmosfer kabuğundan (0) önce çizilir: pusu silmesin
        } else { u.tileFade.value = 1; u.pHas.value = 0; u.parentMap.value = e.tex; if (m.material.transparent && !this.blend) { m.material.transparent = false; m.renderOrder = 1; } e.par = null; e.fade0 = -1e9; }
      }
      if (!vis.has(n.key)) m.visible = true;
      next.add(n.key);
    }
    for (const k of vis) if (!next.has(k)) { const m = this.meshes.get(k); if (m) m.visible = false; }
    this.visSet = next;
    this.evict();
    // erişilemeyen sunucuda bekleyen istek "iniyor" sayılmaz (kullanıcıya "alınamadı" denir: surfaceview.js)
    let need = 0; for (const e of this.queue) if (!e.ahead) need++; for (const e of this.loading) if (!e.ahead) need++;
    this.stats = { drawn: draw.size, pending: this.downK ? 0 : need, cached: this.cache.size, maxZ, failed: this.fails, loaded: this.okCount, fading, want: leaves.length };        // want: bu bakışta katmanın kapsadığı parça sayısı (0: henüz uzakta)
    this.busy = fading > 0 || now - (this.lastPromote || -1e9) < 400;                                        // GPU'ya yükleme / geçiş sürüyor (bkz. perfgov busy)
  }
  request(n, prio, ahead = false) {
    let e = this.cache.get(n.key); const now = performance.now();
    if (e) {
      e.last = this.frame; e.t = now; if (!ahead) e.ahead = false;
      if (e.failed && (now > e.retryAt || netBack > e.failedAt)) { e.failed = false; e.prio = prio; e.queued = true; this.queue.push(e); }   // geçici hatada yeniden dene
      else {
        if (prio < e.prio) e.prio = prio;
        // kuyruktan düşmüş (uzun süre istenmemiş) ama şimdi yine gerekli: yeniden kuyruğa al — yoksa parça sonsuza dek eksik kalırdı
        if (!e.tex && !e.ready && !e.loading && !e.empty && !e.failed && !e.queued) { e.queued = true; e.prio = prio; this.queue.push(e); }
      }
      return;
    }
    e = { tex: null, ready: null, loading: false, queued: true, ahead, last: this.frame, t: now, n, prio, ctl: null }; this.cache.set(n.key, e); this.queue.push(e);
  }
  // adresleri sırayla dene; yeterli büyüklükte ilk yanıt kazanır (HLS'te günlük şeritler boş olabilir); hiçbiri yoksa null
  async getBlobs(urls, ctl, e = null) {
    let last = null, err = null;
    for (const u of urls) {
      try { last = await this.getBlob(u, ctl); } catch (e) { if (e && e.name === 'AbortError') throw e; err = e; continue; }   // henüz yayımlanmamış tarih vb.: sonrakini dene
      if (!this.minBytes || last.size >= this.minBytes) { if (e) e.src = u; return last; }                      // src: kazanan adres (HLS'te görüntünün günü: surfaceview.js)
    }
    if (this.minBytes && last) return null;                                                                  // yanıt geldi ama hepsi boş: veri yok
    throw err || new Error('veri yok');
  }
  async getBlob(url, ctl) {
    const c = await openCache(); let blob = null;
    if (c) try { const hit = await c.match(url); if (hit) blob = await hit.blob(); } catch (err) { /* önbellek isteğe bağlı */ }
    if (blob) return blob;
    const r = await fetch(url, { signal: ctl.signal, mode: 'cors', credentials: 'omit' });
    if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
    if (c) { c.put(url, r.clone()).catch(() => {}); if (++this.puts % 300 === 0) trimCache(c); }
    return r.blob();
  }
  async decode(blob) {
    if (await bitmapSupported()) {                                                                            // tarayıcı flipY'yi uyguluyor (yoklama texload.js'te): çözme ana iş parçacığı dışında
      try {
        const bm = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const t = new THREE.Texture(bm); t.flipY = false;
        t.onUpdate = () => { t.onUpdate = null; bm.close(); };                                                 // GPU'ya yüklenince çözülmüş piksel belleği bırakılır (yüzlerce parça × 1 MB)
        return t;
      } catch (err) { /* aşağıdaki <img> yoluna düş */ }
    }
    const img = new Image(), u = URL.createObjectURL(blob); img.src = u; try { await img.decode(); } finally { URL.revokeObjectURL(u); }                       // yedek: flipY'yi sessizce yok sayan tarayıcılarda parçalar ters çıkmasın
    const t = new THREE.Texture(img); t.flipY = true; return t;
  }
  pump(now) {
    // yanıt vermeyen istek: yuvayı sonsuza dek tutmasın (abort → aşağıdaki catch başarısız sayar)
    for (const e of this.loading) if (now - e.t0 > TIMEOUT_MS && !e.late) { e.late = true; e.ctl.abort(); }
    // gerekmeyen istekleri at / sürenleri iptal et
    if (this.loading.size) for (const e of [...this.loading]) if (now - e.t > STALE_MS && e.last < this.frame - 30) { if (e.ctl) e.ctl.abort(); this.loading.delete(e); this.cache.delete(e.n.key); }
    if (this.queue.length) {
      this.queue = this.queue.filter((e) => { const keep = this.cache.get(e.n.key) === e && !e.loading && now - e.t < 6000; if (!keep) e.queued = false; return keep; });
      this.queue.sort((a, b) => a.prio - b.prio);
    }
    if (netBack > this.downAt) this.downUntil = 0;
    if (now < this.downUntil) return;                                                                          // sunucuya erişilemiyor: bekle
    const conc = this.downK ? 1 : this.concurrency;                                                            // yoklama: tek istek
    while (this.loading.size < conc && this.queue.length) {
      const e = this.queue.shift(); e.queued = false; e.loading = true; e.late = false; e.t0 = now; e.ctl = new AbortController(); this.loading.add(e);
      this.getBlobs(this.urls ? this.urls(e.n.z, e.n.x, e.n.y) : [this.url(e.n.z, e.n.x, e.n.y)], e.ctl, e).then((b) => (b ? this.decode(b) : null)).then((t) => {
        this.loading.delete(e); e.loading = false; this.failRun = 0; this.downK = 0; this.downUntil = 0;          // loading burada kapanmalı: evict yüklenen parçayı atmaz
        if (!t) { e.empty = true; return; }                                                                    // bu parçada veri yok (taban doku kalır)
        if (this.cache.get(e.n.key) !== e) { t.dispose(); closeBitmap(t); return; }
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; e.ready = t; this.okCount++; this.nReady++;
      }).catch((err) => {
        this.loading.delete(e); e.loading = false; if (this.cache.get(e.n.key) !== e) return;                     // iptal edilen istek (artık gerekmiyor)
        const at = performance.now(), yok = err && [400, 404, 410].includes(err.status);       // sunucu yanıt verdi: parça yok (401, 403, 429, 5xx: sunucu geri çeviriyor)
        e.failed = true; e.failedAt = at; e.nFail = (e.nFail || 0) + 1; e.retryAt = at + RETRY[yok ? RETRY.length - 1 : Math.min(e.nFail, RETRY.length) - 1]; this.fails++;
        if (yok) { this.failRun = 0; this.downK = 0; return; }
        if ((++this.failRun >= DOWN_N || this.downK) && at >= this.downUntil) { this.downAt = at; this.downUntil = at + RETRY[Math.min(this.downK, RETRY.length - 1)]; this.downK++; }
      });
    }
  }
  // hazır dokulardan kare başına en çok MAX_PROMOTE tanesini (en yakınlar önce) çizime aç: GPU yüklemesi takılma yapmasın.
  // Kardeşler (aynı ata) birlikte açılır: dörtlünün biri net, biri bulanık yamalı görüntü kalmasın (sınır en çok 3 aşılır). Dönen: açılan sayısı.
  promote(max = MAX_PROMOTE) {
    let k = 0; const list = [];
    for (const e of this.cache.values()) if (e.ready && !e.tex) list.push(e);
    list.sort((a, b) => (a.prio || 0) - (b.prio || 0));
    // bu karede çizilecek parçanın dokusu açılırken hemen yüklenir: çizim sırasında tembel yüklenseydi her biri o karenin önceki çizimlerini bekleyerek
    // arka arkaya dizilirdi (yazılım çiziminde kare başına saniyeler, docs/performans.md §16). Öne bakan / ata parçalar çizilirlerse tembel yüklenir (bellek).
    const R = this.renderer, D = this.wantSet;
    const open = (e) => { e.tex = e.ready; this.nReady--; k++; if (R && D && D.has(e.n.key)) R.initTexture(e.tex); };
    for (const e of list) {
      if (k >= max) break; if (e.tex) continue;
      open(e);
      const n = e.n; if (n.z <= this.minZ) continue;
      const px = n.x >> 1, py = n.y >> 1;
      for (const s of list) if (!s.tex && s !== e && s.n.z === n.z && s.n.x >> 1 === px && s.n.y >> 1 === py && k < max + 3) open(s);
    }
    return k;
  }
  drop(k, e) {
    this.cache.delete(k); if (e.loading) { e.ctl.abort(); this.loading.delete(e); }
    const m = this.meshes.get(k); if (m) { this.group.remove(m); m.geometry.dispose(); m.material.dispose(); this.meshes.delete(k); }
    if (e.tex) { e.tex.dispose(); closeBitmap(e.tex); } else if (e.ready) { e.ready.dispose(); closeBitmap(e.ready); this.nReady--; }
  }
  evict() {
    if (this.nodes.size > 20000) this.nodes.clear();                                                            // gezilen düğümler yeniden hesaplanır (uzun yörünge gezintisinde birikmesin)
    if (this.cache.size <= this.maxTextures) return;
    const old = [...this.cache.entries()].filter(([, e]) => e.last < this.frame - 2 && !e.loading).sort((a, b) => a[1].last - b[1].last);
    while (this.cache.size > this.maxTextures && old.length) this.drop(...old.shift());
  }
  setEnabled(on) {
    this.enabled = on; if (on) { this.offAt = 0; return; }
    const now = performance.now();
    if (!this.allHidden) { for (const m of this.meshes.values()) m.visible = false; this.visSet = new Set(); this.allHidden = true; }       // kapalıyken her karede yinelenmesin
    if (!this.offAt) this.offAt = now;
    else if (this.cache.size && now - this.offAt > RELEASE_MS) { for (const [k, e] of [...this.cache]) this.drop(k, e); this.queue = []; this.busy = false; this.stats = { ...this.stats, drawn: 0, pending: 0, cached: 0 }; }
  }
}
