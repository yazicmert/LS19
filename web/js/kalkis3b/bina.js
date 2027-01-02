// Kalkış canlandırmasında rampa çevresinin gerçek binaları — anahtarsız, açık veri: OpenStreetMap (ODbL) binaları, OpenFreeMap'in OpenMapTiles
// vektör karolarından (https://openfreemap.org; ücretsiz, anahtar yok, kullanım sınırı yok). Sitenin 3B bina katmanı budur.
//   · Karolar: 14. seviye (OpenFreeMap'in en ince seviyesi; ~2,4 km), rampa çevresinde RADIUS_M yarıçapındaki karolar. building katmanı:
//     taban halkaları + render_height / render_min_height (OSM height, min_height, building:levels'tan; yoksa OpenMapTiles varsayılanı)
//   · Halkalar: MVT'de dış halka saat yönünde (karo biriminde y aşağı: işaretli alan > 0), delikler ters yönde; her dış halka kendinden sonraki deliklerle bir çokgen
//   · Konum: karo → enlem/boylam (Web Mercator) → rampa çerçevesi (kalkis3b/zemin.js ile aynı: m; x doğu, y yukarı, z güney); Dünya eğriliği y'de (d²/2R)
//   · Çizim: duvarlar (dörtgenler) + çatı (ShapeUtils üçgenlemesi), tek birleştirilmiş geometri, köşe renkleri (OSM colour ya da açık gri), Lambert ışığı
// Saf yardımcılar (tilesAround, ringArea, polygonsFromLayer, padXZ) Node'da sınanır: test/test_padground.js.
import { decodeTile } from './mvt.js';
import { gzIndir } from '../veriindir.js';
import { yedekliIsci } from '../iscisoru.js';
import { israrla } from '../israr.js';
import { inRect } from './ksc.js';
import { destPoint, R_M } from './zemin.js';

export const TILEJSON = 'https://tiles.openfreemap.org/planet';
export const Z = 14, RADIUS_M = 8000, MIN_H = 2.5;
export const ATTRIB = ['Harita: © OpenStreetMap katkıcıları (ODbL)', '© OpenMapTiles', 'OpenFreeMap'].join(' · ');
const R_E = 6378137, D2R = Math.PI / 180;

// enlem/boylam → 14. seviye karo (kesirli)
export function tileXY(lat, lon, z = Z) {
  const n = 2 ** z, la = lat * D2R;
  return [(lon + 180) / 360 * n, (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n];
}
// rampa çevresinde r metre içindeki karolar (yakından uzağa)
export function tilesAround(lat, lon, r = RADIUS_M, z = Z) {
  const [x, y] = tileXY(lat, lon, z), m = (2 * Math.PI * R_E * Math.cos(lat * D2R)) / 2 ** z, k = Math.ceil(r / m), out = [];
  for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) {
    const tx = Math.floor(x) + i, ty = Math.floor(y) + j, cx = tx + 0.5 - x, cy = ty + 0.5 - y;
    if (Math.hypot(cx, cy) * m <= r + m * 0.75) out.push({ x: ((tx % 2 ** z) + 2 ** z) % 2 ** z, y: ty, z, d: Math.hypot(cx, cy) });
  }
  return out.sort((a, b) => a.d - b.d);
}
// karo içi nokta → rampa çerçevesi (m): [doğu, güney] ve eğrilik düşüşü
export function padXZ(tile, extent, px, py, site) {
  const n = 2 ** tile.z, lon = (tile.x + px / extent) / n * 360 - 180, yy = Math.PI * (1 - 2 * (tile.y + py / extent) / n), lat = Math.atan(Math.sinh(yy)) / D2R;
  // zeminin ağıyla (kalkis3b/zemin.js buildGround) aynı izdüşüm: küre noktasının rampadaki teğet düzleme dik izi. Eşdikdörtgen yaklaşım (Δboylam · cos φ₀)
  // 8 km'de 28,6° enlemde 3 m, 63°'de 11 m kayıyor, binalar görüntüdeki yerlerinden ayrılıyordu
  const p = lat * D2R, p0 = site.lat * D2R, dl = (lon - site.lon) * D2R;
  return [R_M * Math.cos(p) * Math.sin(dl), -R_M * (Math.sin(p) * Math.cos(p0) - Math.cos(p) * Math.sin(p0) * Math.cos(dl))];
}
// tersi: rampa çerçevesi (doğu, güney; m) → [enlem, boylam] (derece)
export function padLL(e, s, site) { const d = Math.hypot(e, s); return d > 0 ? destPoint(site.lat, site.lon, Math.atan2(e, -s), R_M * Math.asin(Math.min(1, d / R_M))) : [site.lat, site.lon]; }
// işaretli alan (karo biriminde, y aşağı): > 0 saat yönü (MVT dış halkası)
export function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; }
// building katmanı → çokgenler { outer: [[x, z]], holes: [[[x, z]]], h, minH, color } (rampa çerçevesi, m); r metre dışı ve alçak yapılar atılır
export function polygonsFromLayer(layer, tile, site, { radius = RADIUS_M, minH = MIN_H } = {}) {
  const out = [];
  if (!layer) return out;
  for (const f of layer.features) {
    if (f.type !== 3) continue;
    const h = +f.props.render_height, h0 = Math.max(0, +f.props.render_min_height || 0);
    if (!(h >= minH) || h <= h0) continue;
    let cur = null;
    for (const ring of f.rings) {
      if (ring.length < 3) continue;
      const pts = ring.map(([px, py]) => padXZ(tile, layer.extent, px, py, site));
      if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
      if (ringArea(ring) > 0) { cur = { outer: pts, holes: [], h, minH: h0, color: typeof f.props.colour === 'string' ? f.props.colour : null }; out.push(cur); }
      else if (cur) cur.holes.push(pts);
    }
  }
  return out.filter((p) => { const c = p.outer.reduce((a, q) => [a[0] + q[0] / p.outer.length, a[1] + q[1] / p.outer.length], [0, 0]); p.c = c; p.d = Math.hypot(c[0], c[1]); return p.d <= radius; });
}

// narin yapı (kule: yıldırım kuleleri, anten, servis kulesi): OSM'de taban alanı + yükseklikle "bina"; dolu prizma duvar gibi görünür → kafes kule çizilir
export const isSlender = (p) => {
  if (p.outer.length > 8 || p.h - p.minH < 40) return false;                       // delikler önemsiz (kafes kuleler OSM'de delikli çokgen olabilir)
  const xs = p.outer.map((q) => q[0]), zs = p.outer.map((q) => q[1]), span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  return span >= 6 && (p.h - p.minH) / span >= 4;                                  // 6 m'den ince direkler (su kulesi ayakları) dolu kalır
};
// kafes kule kirişleri: tabanın köşelerinden tepeye daralan ayaklar (tepe TOP oranında), yatay kuşaklar ve çaprazlar → [[a, b], …] (rampa çerçevesi, m)
export function latticeBeams(p, { top = 0.22, bay = 12 } = {}) {
  const [cx, cz] = p.c || p.outer.reduce((a, q) => [a[0] + q[0] / p.outer.length, a[1] + q[1] / p.outer.length], [0, 0]);
  const H = p.h - p.minH, nB = Math.max(2, Math.round(H / bay)), out = [];
  const at = (q, k) => { const s = 1 - (1 - top) * k; return [cx + (q[0] - cx) * s, p.minH + H * k, cz + (q[1] - cz) * s]; };
  const V = p.outer;
  for (const q of V) out.push([at(q, 0), at(q, 1)]);                                                  // ayaklar
  for (let i = 0; i <= nB; i++) for (let j = 0; j < V.length; j++) {
    const a = V[j], b = V[(j + 1) % V.length], k0 = i / nB, k1 = (i + 1) / nB;
    out.push([at(a, k0), at(b, k0)]);                                                                  // kuşak
    if (i < nB) out.push(i % 2 ? [at(a, k0), at(b, k1)] : [at(b, k0), at(a, k1)]);                     // çapraz (zikzak)
  }
  return out;
}

// rampa çevresinin karoları → { polys (binalar), tiles: [{ t, layers: { landcover, water, transportation_name } }] } (saf; iş parçacığında da: kalkis3b/osmwork.js)
// yerden: gözlemci yerdedir (gozlem.js), ufukta görünmeyecek kadar küçük kalan uzak binalar elenir (büyük şehirde 8 km'de yüz binlerce bina vardır)
export const yerdenGorunur = (p) => p.d < 2000 || p.h > 0.004 * p.d;               // 0,004 rad: 70° görüş açısında ~2–3 piksel
export async function fetchOsm(site, fetchFn, signal, yerden = false) {
  const polys = [], out = [];
  const tj = await (await fetchFn(TILEJSON, { signal })).json(), tpl = tj.tiles && tj.tiles[0];
  if (!tpl) throw new Error('TileJSON');
  await Promise.all(tilesAround(site.lat, site.lon).map(async (t) => {
    try {
      const buf = await gzIndir(tpl.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y), { signal }, fetchFn);
      const layers = decodeTile(new Uint8Array(buf)); out.push({ t, layers: { landcover: layers.landcover, water: layers.water, transportation_name: layers.transportation_name } });     // doğal unsurlar (kalkis3b/doga.js), Crawlerway (kalkis3b/ksc.js)
      const P = polygonsFromLayer(layers.building, t, site); for (const p of P) if (!yerden || yerdenGorunur(p)) polys.push(p);
    } catch (e) { if (e.name === 'AbortError') throw e; }
  }));
  return { polys, tiles: out };
}
// paylaşılan iş parçacığı (kalkis3b/osmwork.js); yoksa (kurulamadı, çöktü) null: yedek yol ana iş parçacığında aynı işlevlerle
let osmOwner = 0;
const osmJob = yedekliIsci(() => new Worker(new URL('./osmwork.js', import.meta.url), { type: 'module', name: 'ls19:osm' }));
// bina geometrisi (saf; iş parçacığında da: kalkis3b/osmwork.js): duvarlar + çatı + yükseltilmiş taban, köşe rengi ve cephe koordinatı. y0s: çokgen başına zemin
// yüksekliği (rampa düzeyine göre, m), rgbs: çokgen başına çatı rengi (sRGB; NaN = yok, p.rgb ya da OSM rengi). Döner: { pos, col, fac } (Float32Array)
export function buildingArrays(THREE, polys, { exclude = [], y0s = null, rgbs = null } = {}) {
  const pos = [], col = [], fac = [], c = new THREE.Color();
    const drop = (x, z) => -(x * x + z * z) / (2 * R_E);                         // Dünya eğriliği (12 km'de ~11 m)
    for (let i = 0; i < polys.length; i++) {
      const p = polys[i];
      if (exclude.some((r) => inRect(p.c[0], p.c[1], r))) continue;                  // yerine resmî 3B modeli konan yapı (kalkis3b/ksc.js: VAB)
      const rgb = rgbs && !Number.isNaN(rgbs[3 * i]) ? [rgbs[3 * i], rgbs[3 * i + 1], rgbs[3 * i + 2]] : p.rgb;
      if (rgb) c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);         // uydu görüntüsünden çatı rengi (recolor)
      else { try { c.set(p.color || '#d8d6d0'); } catch (e) { c.set('#d8d6d0'); } }
      const tone = 0.85 + 0.15 * ((p.h * 7.3) % 1), cr = c.r * tone, cg = c.g * tone, cb = c.b * tone;
      const y0 = y0s ? y0s[i] : 0;                  // zeminin kabartması (rampa düzeyine göre; düz zeminde 0)
      const put = (x, y, z, k = 1, fu = 0, fv = 0, fw = 0) => { pos.push(x, y + y0 + drop(x, z), z); col.push(cr * k, cg * k, cb * k); fac.push(fu, fv, fw); };
      if (isSlender(p)) {                                                                    // kafes kule: her kiriş ince kare kesitli çubuk
        const w = Math.max(0.35, Math.min(1.2, (p.h - p.minH) / 300));
        for (const [a, b] of latticeBeams(p)) {
          const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L < 1e-6) continue;
          const u = d.map((v) => v / L), ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
          let n1 = [u[1] * ref[2] - u[2] * ref[1], u[2] * ref[0] - u[0] * ref[2], u[0] * ref[1] - u[1] * ref[0]]; const l1 = Math.hypot(...n1); n1 = n1.map((v) => (v / l1) * w / 2);
          const n2 = [u[1] * n1[2] - u[2] * n1[1], u[2] * n1[0] - u[0] * n1[2], u[0] * n1[1] - u[1] * n1[0]];
          const corner = (P, s1, s2) => [P[0] + s1 * n1[0] + s2 * n2[0], P[1] + s1 * n1[1] + s2 * n2[1], P[2] + s1 * n1[2] + s2 * n2[2]];
          const sq = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
          for (let k = 0; k < 4; k++) {
            const [s1, s2] = sq[k], [t1, t2] = sq[(k + 1) % 4], A0 = corner(a, s1, s2), A1 = corner(a, t1, t2), B0 = corner(b, s1, s2), B1 = corner(b, t1, t2), sh = k % 2 ? 0.8 : 1;
            for (const q of [A0, A1, B1, A0, B1, B0]) put(q[0], q[1], q[2], sh);
          }
        }
        continue;
      }
      for (const ring of [p.outer, ...p.holes]) for (let i = 0; i < ring.length; i++) {        // duvarlar
        const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length];
        // cephe koordinatı (fac: duvar boyunca m, yerden m, pencere bayrağı): pencere sıraları ve zemin gölgesi gölgelendiricide; pencere yalnız 6–70 m arası
        // yapılarda ve 6 m'den uzun duvarlarda (tank, baraka, kule ayağı düz kalır); bayrak 2: yalnız zemin gölgesi
        const L = Math.hypot(x1 - x0, z1 - z0), H = p.h - p.minH, w = H >= 6 && H <= 70 && L >= 6 && p.minH === 0 ? 1 : 2, u1 = Math.max(1, Math.round(L / 3.2)) * 3.2, v1 = w === 1 ? Math.max(1, Math.round(H / 3.4)) * 3.4 : H;
        put(x0, p.minH, z0, 0.92, 0, 0, w); put(x1, p.minH, z1, 0.92, u1, 0, w); put(x1, p.h, z1, 1, u1, v1, w); put(x0, p.minH, z0, 0.92, 0, 0, w); put(x1, p.h, z1, 1, u1, v1, w); put(x0, p.h, z0, 1, 0, v1, w);
      }
      const o2 = p.outer.map(([x, z]) => new THREE.Vector2(x, z)), h2 = p.holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
      const all = [...o2, ...h2.flat()];
      for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(o2, h2)) { for (const k of [a, b, d]) put(all[k].x, p.h, all[k].y, 1.05); }   // çatı
      if (p.minH > 0) for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(o2, h2)) { for (const k of [d, b, a]) put(all[k].x, p.minH, all[k].y, 0.7); }   // yükseltilmiş parçanın tabanı (tank)
    }
  return { pos: new Float32Array(pos), col: new Float32Array(col), fac: new Float32Array(fac) };
}

export class OsmBuildings {
  // THREE: three.js · parent: rampa grubu (ölçek KM, birim m) · site: { lat, lon } · onReady(this): binalar eklendi
  constructor(THREE, parent, site, { onReady, fetchFn = null, yerden = false } = {}) {
    this.T = THREE; this.yerden = yerden; this.parent = parent; this.site = site; this.onReady = onReady; this.fetch = fetchFn || ((u, o) => fetch(u, o)); this.customFetch = !!fetchFn; this.owner = ++osmOwner;
    this.ctl = new AbortController(); this.group = new THREE.Group(); parent.add(this.group); this.polys = []; this.tiles = []; this.exclude = []; this.ready = false; this.status = 'loading'; this.groundAt = null;
    this.gece = { value: 0 };                                                    // 1: pencerelerin bir bölümü ışıklı (gozlem.js); kalkışta 0
  }
  // bina olmasa da aynı karoların suyu ve bitkileri çizilir (kalkis3b/doga.js): kaynak yine yazılır
  credit() { const n = this.nature; return this.polys.length || (n ? n.polys.length || n.plants.length : this.tiles.length) ? ATTRIB : ''; }
  // rampanın r metresi içinde h metreden yüksek bina sayısı (prosedürel rampa yapılarını gizleme kararı)
  nearPad(r = 600, h = 20) { return this.polys.filter((p) => p.d <= r && p.h >= h).length; }
  // karolar iş parçacığında indirilip çözülür (kalkis3b/osmwork.js: MVT, bina çokgenleri, doğa alanları ve bitki yerleşimi); özel fetchFn verilmişse (sınamalar)
  // ya da iş parçacığı yoksa burada. Döner: bitti mi (geldi ya da bırakıldı)
  async load() {
    if (this.ctl.signal.aborted) return true;
    try {
      const w = this.customFetch ? null : await osmJob({ cmd: 'load', owner: this.owner, site: this.site, yerden: this.yerden });
      if (this.ctl.signal.aborted) return true;
      if (w && w.polys) {
        this.useWorker = true; this.polys = w.polys; this.tiles = w.tiles; this.nature = w.nature;           // nature: { polys (su), plants (paketli) } (kalkis3b/doga.js setData)
      } else {
        if (w && w.err) throw new Error(w.err);
        const r = await fetchOsm(this.site, this.fetch, this.ctl.signal, this.yerden);
        if (this.ctl.signal.aborted) return true;
        this.polys = r.polys; this.tiles = r.tiles;
      }
      this.build(); this.ready = true; this.status = 'ready'; if (this.onReady) this.onReady(this);
      return true;
    } catch (e) { this.status = 'error'; this.msg = String(e.message || e); return false; }
  }
  getir() { return israrla(() => this.load()).ilk; }                            // ağ hatasında yeniden istenir (israr.js)
  // çokgen başına zemin yüksekliği ve çatı rengi (ana iş parçacığında: kabartma ve uydu görüntüsü burada); geometri iş parçacığında ya da yedekte burada
  build() {
    const n = this.polys.length, y0s = new Float32Array(n), rgbs = new Float32Array(3 * n).fill(NaN);
    this.polys.forEach((p, i) => { if (this.groundAt) y0s[i] = this.groundAt(p.c[0], p.c[1]) - 0.25; if (p.rgb) rgbs.set(p.rgb, 3 * i); });
    const seq = (this.buildSeq = (this.buildSeq || 0) + 1);
    if (this.useWorker) {
      osmJob({ cmd: 'build', owner: this.owner, exclude: this.exclude, y0s, rgbs }).then((a) => {
        if (seq !== this.buildSeq || this.ctl.signal.aborted) return;
        this.setMesh(a && a.pos ? a : buildingArrays(this.T, this.polys, { exclude: this.exclude, y0s, rgbs }));      // iş parçacığı çöktüyse burada
      });
      return;
    }
    this.setMesh(buildingArrays(this.T, this.polys, { exclude: this.exclude, y0s, rgbs }));
  }
  setMesh({ pos, col, fac, nrm }) {
    const THREE = this.T;
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('fac', new THREE.BufferAttribute(fac, 3));
    if (nrm) g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); else g.computeVertexNormals();      // iş parçacığı normalleri hesaplayıp gönderir
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x3a3a3a });
    // cephe ayrıntısı: kat/aks ızgarasında koyu cam pencereler (uzakta, ızgara piksel altına inince söner: hare yok) ve duvar dibinde zemin gölgesi
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.gece = this.gece;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fac; varying vec3 vFac;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFac = fac;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFac; uniform float gece;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * isik * gece;').replace('#include <color_fragment>', `#include <color_fragment>
        float isik = 0.0;
        if (vFac.z > 0.5) {
          diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(0.0, 2.2, vFac.y));
          if (vFac.z < 1.5) {
            vec2 gq = vec2(vFac.x / 3.2, vFac.y / 3.4), gf = fract(gq);
            float aa = clamp(1.0 - 2.5 * max(fwidth(gq.x), fwidth(gq.y)), 0.0, 1.0);
            float win = smoothstep(0.2, 0.26, gf.x) * smoothstep(0.8, 0.74, gf.x) * smoothstep(0.34, 0.4, gf.y) * smoothstep(0.82, 0.76, gf.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.18, 0.25), win * 0.7 * aa);
            float zar = fract(sin(dot(floor(gq) + floor(vColor.rg * 97.0), vec2(127.1, 311.7))) * 43758.5453);
            isik = mix(0.05, win * step(0.72, zar) * (0.4 + 2.0 * (zar - 0.72)), aa);          // uzakta ortalaması
          }
        }`);
    };
    this.mesh = new THREE.Mesh(g, mat);   // öz ışıma: Güneş görmeyen yüzler simsiyah olmasın (gökyüzü ışığı yerine)
    this.mesh.frustumCulled = false; this.group.add(this.mesh);
  }
  // çatı renkleri uydu görüntüsünden: sampler(lat, lon) → [r, g, b] (sRGB 0..1) | null; groundAt(e, s): zeminin yüksekliği (binalar kabartmaya oturur); geometri yeniden kurulur. Çok koyu/çok açık örnekler
  // (gölge, parlama) sınırlanır; narin yapılar (kafes kuleler) görüntüde zemin rengini verir, onlar OSM rengiyle kalır.
  recolor(sampler, groundAt = null) {
    if (groundAt) this.groundAt = groundAt;
    let n = 0;
    for (const p of this.polys) {
      if (isSlender(p)) continue;
      const v = sampler(...padLL(p.c[0], p.c[1], this.site));
      if (!v) continue;
      const m = (v[0] + v[1] + v[2]) / 3, k = m < 0.25 ? 0.25 / Math.max(m, 0.01) : m > 0.92 ? 0.92 / m : 1;
      p.rgb = v.map((x) => Math.min(1, x * k)); n++;
    }
    this.build(); return n;                                                        // eski ağ yenisi gelince değişir (setMesh): arada binalar kaybolmaz
  }
  dispose() { this.ctl.abort(); osmJob.bildir({ cmd: 'abort', owner: this.owner }); if (this.group.parent) this.group.parent.remove(this.group); if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); } }
}
