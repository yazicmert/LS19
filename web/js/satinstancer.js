// Tüm uydular için 3B model: her uydu, ailesinin (satfamilies.js) modeliyle InstancedMesh olarak çizilir.
// Ekranda görünen (görüş alanında, Dünya'nın arkasında değil) ve kameraya en yakın MAX_INST uydu model olur; geri kalanlar nokta kalır
// (satlayer.js'teki nokta gölgelendiricisi nearHide uzaklığından yakın noktaları gizler; görünmeyenlerin noktası zaten ekranda değil).
// Modeller yakında gerçek ölçekte, uzaklaştıkça ekranda ~PX piksel kalacak kadar büyütülür (gerçek boyut 1 pikselin çok altında kalır).
// PX'e büyütülen (gerçek boyutu PX pikselden küçük) uydular ailenin uzak sürümüyle (farGeometry: aileye göre 2,5–6 kat az üçgen) çizilir:
// 13 piksellik bir uyduda kaburga şeritleri ve 12 dilimli silindirler seçilmez (kaburgalar piksel altında kalır, panele renk olarak karışır). Gerçek (NASA) modeli olan uydular yakınlaşınca SatModels'e bırakılır.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FAMILIES, FAMILY_KEYS, FAMILY_DIR } from './satfamilies.js';

const MAX_INST = 1500;           // aynı anda en çok model
const MAX_DIST = 60000;          // km: bundan uzaktaki uydular yalnız nokta
const EXACT_DIST = 60, MAX_EXACT = 64;   // km / adet: bu kadar yakındaki uydular için kesin konum
const PX = 13;                   // ekranda en az görünür model boyu (piksel)
const LOD_Q = 1;                 // gerçek boyutu ekranda PX pikselden küçük kalan (PX'e büyütülen) uydu uzak sürümle çizilir
const R_OCC = 6340;              // km: Dünya'nın örttüğü küre (ekvator yarıçapından küçük: ufkun hemen ardındaki uydu yine model alır, zararsız)

// Ailenin uzak sürümü: model kutu (12 üçgen), silindir/çanak ve ince şeritlerden oluşur (tools/uydu_aileleri.py). Bağlı parçalar ayrılır:
// her boyutu modelin %4'ünden küçük parça (küçük kutu, kısa çubuk) atılır; ince uzun kutu (panel kaburgası) oturduğu panelin yüzüne
// renk olarak karışır; öteki ≤12 üçgenlik parça olduğu gibi kalır,
// daha çok üçgenli parça (silindir, çanak) kendi eksen hizalı kutusuyla (ortalama rengiyle) değişir. Çıktı indekssiz; öznitelikler kaynakla
// aynı (konum, normal, renk; renk öğe boyu korunur: iki sürüm aynı gölgelendirici programını paylaşır). Üçgenler %40'tan az azalacaksa kaynak döner.
export function farGeometry(geo) {
  const P = geo.attributes.position, C = geo.attributes.color, nv = P.count;
  const I = geo.index ? geo.index.array : Array.from({ length: nv }, (_, i) => i);
  const par = new Int32Array(nv).map((_, i) => i), find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  const at = new Map();
  for (let i = 0; i < nv; i++) { const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`; if (at.has(k)) uni(i, at.get(k)); else at.set(k, i); }
  for (let t = 0; t < I.length; t += 3) { uni(I[t], I[t + 1]); uni(I[t], I[t + 2]); }
  const comps = new Map(), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < I.length; t += 3) {
    const r = find(I[t]); let c = comps.get(r);
    if (!c) comps.set(r, c = { tris: [], mn: [Infinity, Infinity, Infinity], mx: [-Infinity, -Infinity, -Infinity], col: [0, 0, 0, 0], n: 0 });
    c.tris.push(t);
    for (let k = 0; k < 3; k++) {
      const v = I[t + k], p = [P.getX(v), P.getY(v), P.getZ(v)];
      for (let a = 0; a < 3; a++) { c.mn[a] = Math.min(c.mn[a], p[a]); c.mx[a] = Math.max(c.mx[a], p[a]); mn[a] = Math.min(mn[a], p[a]); mx[a] = Math.max(mx[a], p[a]); }
      if (C) { c.col[0] += C.getX(v); c.col[1] += C.getY(v); c.col[2] += C.getZ(v); c.col[3] += C.itemSize > 3 ? C.getW(v) : 1; }
      c.n++;
    }
  }
  const S = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]), cs = C ? C.itemSize : 0;
  const pos = [], nrm = [], col = [], N = geo.attributes.normal;
  const vert = (p, n, c) => { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); if (cs) col.push(...c.slice(0, cs)); };
  const FACES = [[[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [-1, 0, 0]], [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0], [1, 0, 0]],
    [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1], [0, 1, 0]],
    [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 1], [1, 1, 1], [1, 0, 1], [0, 0, 1]]];
  const V3 = (v) => new THREE.Vector3().fromBufferAttribute(P, v);
  const tri = (t) => { const a = V3(I[t]), n = V3(I[t + 1]).sub(a).cross(V3(I[t + 2]).sub(a)), ar = n.length() / 2; return { a, n: n.normalize(), ar }; };
  const list = [...comps.values()];
  for (const c of list) {
    c.d = [0, 1, 2].map((a) => c.mx[a] - c.mn[a]).sort((x, y) => y - x);
    c.ctr = new THREE.Vector3((c.mn[0] + c.mx[0]) / 2, (c.mn[1] + c.mx[1]) / 2, (c.mn[2] + c.mx[2]) / 2);
    c.kind = c.d[0] < 0.04 * S ? 'small' : c.d[1] < 0.04 * S ? 'thin' : c.tris.length <= 12 ? 'box' : 'solid';
  }
  // ince uzun kutu (panel kaburgası): oturduğu kutunun (panelin) en yakın yüzüne rengi alan oranında karışır. Açık renkli kaburgalar
  // uzaktan panele çizgili, açık bir ton verir: atılsalar panel koyulaşır, ayrı çizilseler üçgen kazancı yarıya iner.
  const e = 0.02 * S, bake = new Map();                                                     // üçgen → { col: alan ağırlıklı renk toplamı, ar }
  for (const c of list) {
    if (c.kind !== 'thin') continue;
    let host = null;
    for (const h of list) {
      if (h.kind !== 'box' || [0, 1, 2].some((a) => c.ctr.getComponent(a) < h.mn[a] - e || c.ctr.getComponent(a) > h.mx[a] + e)) continue;
      if (!host || h.d[0] < host.d[0]) host = h;
    }
    if (!host) { if (c.tris.length === 12) { c.kind = 'box'; } continue; }                // dayanaksız ince kutu: olduğu gibi kalır
    const near = host.tris.map((t) => { const T = tri(t), dd = c.ctr.clone().sub(T.a).dot(T.n); return [dd < -e ? Infinity : Math.abs(dd), t]; }).sort((x, y) => x[0] - y[0]);
    const face = [near[0][1], near[1][1]], far = face.reduce((sum, t) => sum + tri(t).ar, 0), ar = c.d[0] * c.d[1];
    const avg = c.col.map((x) => x / c.n);
    for (const t of face) { const B = bake.get(t) || { col: [0, 0, 0, 0], ar: 0, face: far }; for (let k = 0; k < 4; k++) B.col[k] += avg[k] * ar; B.ar += ar; bake.set(t, B); }
  }
  for (const c of list) {
    if (c.kind === 'small' || c.kind === 'thin') continue;                                  // küçük parça uzaktan görünmez; kaburga panele karıştı
    if (c.kind === 'box') {                                                                // kutu: olduğu gibi (döndürülmüş paneller yönünü korur)
      for (const t of c.tris) {
        const B = bake.get(t), f = B ? Math.min(1, B.ar / B.face) : 0;
        for (let k = 0; k < 3; k++) {
          const v = I[t + k], own = C ? [C.getX(v), C.getY(v), C.getZ(v), cs > 3 ? C.getW(v) : 1] : null;
          vert([P.getX(v), P.getY(v), P.getZ(v)], N ? [N.getX(v), N.getY(v), N.getZ(v)] : [0, 1, 0], own && B ? own.map((x, j) => x * (1 - f) + B.col[j] / B.ar * f) : own);
        }
      }
      continue;
    }
    const avg = c.col.map((x) => x / c.n), q = (u) => [0, 1, 2].map((a) => (u[a] ? c.mx[a] : c.mn[a]));
    for (const [a, b, e2, f, n] of FACES) for (const u of [a, b, e2, a, e2, f]) vert(q(u), n, avg);   // silindir/çanak → kutu (dış yüzler)
  }
  if (!pos.length || pos.length / 9 > 0.6 * I.length / 3) return geo;                   // kazanç azsa (cubesat: 6 kutu) asıl model kalır
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  if (cs) g.setAttribute('color', new THREE.Float32BufferAttribute(col, cs));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

const YEDEK_AILE = 'bus';
// Kodla kurulan aileler (satfamilies.js kod: true). Eksenler ailelerle aynı: Y başucu, Z uçuş yönü, X yörünge normali; ölçüler metre, yayımlanmış yaklaşık değerler
// Tiangong: Tianhe çekirdeği (16,6 m) uçuş ekseninde, laboratuvar modülleri (17,9 m) düğümün iki yanında; uçlarında ~27 m'lik esnek güneş kanatları
export function tiangongGeometrisi() {
  const P = [], N = [], C = [], v = new THREE.Vector3(), beyaz = [0.80, 0.80, 0.78], gri = [0.42, 0.43, 0.45], panel = [0.045, 0.07, 0.17], altin = [0.55, 0.38, 0.12];
  const ekle = (g, renk, m) => {
    const q = g.toNonIndexed(), p = q.attributes.position, n = q.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(...renk); }
    g.dispose(); q.dispose();
  };
  const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), RX = new THREE.Matrix4().makeRotationX(Math.PI / 2), RZ = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  const sil = (r, r2, boy, eksen, x, y, z, renk) => ekle(new THREE.CylinderGeometry(r, r2, boy, 20), renk, T(x, y, z).multiply(eksen === 'z' ? RX : RZ));
  const kutu = (a, b, c, x, y, z, renk) => ekle(new THREE.BoxGeometry(a, b, c), renk, T(x, y, z));
  // Tianhe: düğüm (önde), dar çalışma bölümü, geniş bölüm, arka kapı
  ekle(new THREE.SphereGeometry(1.5, 20, 14), beyaz, T(0, 0, 0));
  sil(1.4, 1.4, 5.6, 'z', 0, 0, -3.6, beyaz); sil(1.4, 2.1, 1.2, 'z', 0, 0, -7, gri); sil(2.1, 2.1, 6.6, 'z', 0, 0, -10.9, beyaz); sil(1.2, 1.2, 1, 'z', 0, 0, -14.7, gri); sil(0.75, 0.75, 1.4, 'z', 0, 0, 1.9, gri);
  for (const s of [-1, 1]) {
    kutu(9, 0.06, 2.6, s * 6.2, 0.4, -5, panel); kutu(9, 0.09, 0.12, s * 6.2, 0.4, -5, altin);                                   // Tianhe'nin kendi kanatları
    sil(0.8, 0.8, 1.2, 'x', s * 1.8, 0, 0, gri); sil(2.1, 2.1, 9.5, 'x', s * 7, 0, 0, beyaz); sil(1.4, 1.4, 6.6, 'x', s * 15, 0, 0, beyaz); kutu(3, 0.5, 0.5, s * 19.6, 0, 0, gri);
    for (const d of [-1, 1]) { kutu(3.6, 0.06, 26, s * 25, 0, d * 14.2, panel); kutu(0.14, 0.12, 26, s * 25, 0, d * 14.2, altin); }                  // esnek kanat çifti, modül ucundaki dönel bağda
    kutu(6, 0.35, 0.35, s * 23.5, 0, 0, gri);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
const KODLU = { tiangong: tiangongGeometrisi };
function kutuGeometrisi() {
  const g = new THREE.BoxGeometry(2, 2, 3); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.6), 3)); return g;
}
export class SatInstancer {
  constructor(scene) {
    this.scene = scene; this.fam = new Map(); this.ready = false; this.count = 0; this.hideRadius = 0; this.realNear = [];
    this.famOf = null; this.sizeKm = null;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.55, side: THREE.DoubleSide });
    // gölgede (Dünya'nın gölgesinde) de seçilebilsin: köşe renginin %30'u öz ışıma
    this.mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * 0.30;'); };
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.frustum = new THREE.Frustum(); this.tmpV = new THREE.Matrix4();
    this.loadAll();
  }
  // Aile modelleri birbirinden bağımsız iner; inmeyenler artan aralıkla yeniden denenir. Eksik ailenin uyduları o sürede genel uydu gövdesiyle (o da
  // yoksa kutuyla) çizilir: noktalar yakında topluca gizlendiği için modeli olmayan uydu tamamen görünmez kalırdı.
  async loadAll(araliklar = [20e3, 60e3, 300e3, 900e3]) {
    const loader = new GLTFLoader(), eksik = () => FAMILY_KEYS.filter((k) => !FAMILIES[k].kod && !FAMILIES[k].cizilmez && (!this.fam.has(k) || this.fam.get(k).yedek));
    for (let k = 0; ; k++) {
      let sira = Promise.resolve();                                                    // modeller peş peşe gelir: her biri ayrı görevde hazırlanır, aralarında kare çizilebilir
      await Promise.all(eksik().map(async (key) => {
        try {
          const g = await loader.loadAsync(FAMILY_DIR + key + '.glb');
          await (sira = sira.then(() => new Promise((r) => setTimeout(r, 4))));
          let mesh = null; g.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
          if (!mesh) return;
          const geo = mesh.geometry.clone(); geo.applyMatrix4(mesh.matrixWorld); this.aileKur(key, geo, farGeometry(geo));
        } catch (e) { /* sonraki turda yeniden */ }
      }));
      if (this.fam.size) for (const key of Object.keys(KODLU)) if (!this.fam.has(key)) { const g = KODLU[key](); this.aileKur(key, g, farGeometry(g)); }
      if (this.fam.size && !this.fam.has(YEDEK_AILE)) { this.aileKur(YEDEK_AILE, kutuGeometrisi()); this.fam.get(YEDEK_AILE).yedek = true; }
      const ilk = !this.ready; this.ready = this.fam.size > 0; this.bindFamilies();
      if (ilk && this.ready && this.onReady) this.onReady();                         // app.js: programlar ilk çizimden önce derlensin (World.warm)
      if (!eksik().length || k >= araliklar.length) return;
      await new Promise((r) => setTimeout(r, araliklar[k]));
    }
  }
  aileKur(key, geo, uzak = geo) {
    const eski = this.fam.get(key); if (eski) for (const im of [eski.im, eski.lo]) { this.group.remove(im); im.geometry.dispose(); im.dispose(); }
    geo.computeBoundingBox(); const size = geo.boundingBox.getSize(new THREE.Vector3());
    const mk = (g) => { const im = new THREE.InstancedMesh(g, this.mat, MAX_INST); im.frustumCulled = false; im.count = 0; im.renderOrder = 5; this.group.add(im); return im; };
    this.fam.set(key, { im: mk(geo), lo: mk(uzak), sizeKm: Math.max(size.x, size.y, size.z) / 1000, idx: [] });
  }
  // famKeys: uydu indeksi -> aile anahtarı dizisi
  setFamilies(famKeys) { this.famKeys = famKeys; this.bindFamilies(); }
  bindFamilies() {
    if (!this.famKeys || !this.ready) return;
    const n = this.famKeys.length, f = new Int8Array(n);
    for (let i = 0; i < n; i++) { f[i] = FAMILIES[this.famKeys[i]] && FAMILIES[this.famKeys[i]].cizilmez ? -1 : FAMILY_KEYS.indexOf(this.fam.has(this.famKeys[i]) ? this.famKeys[i] : YEDEK_AILE); }
    this.famOf = f; this.dist = new Float32Array(n); this.order = new Uint32Array(n);
    this.sizeKmOf = new Float64Array(FAMILY_KEYS.length); for (const [k, fm] of this.fam) this.sizeKmOf[FAMILY_KEYS.indexOf(k)] = fm.sizeKm;
  }
  sizeOf(key) { if (FAMILIES[key] && FAMILIES[key].cizilmez) return FAMILIES[key].olcu; const f = this.fam.get(key) || this.fam.get(YEDEK_AILE); return f ? f.sizeKm * 1000 : 0; }

  // P, V: ağ iş parçacığından gelen ICRF konum/hız (km, km/s), dt: onlardan bu yana süre (s) · mask/groups: grup görünürlüğü
  // exact(i): ana iş parçacığı SGP4 konumu (yakın uydular için: ağ iş parçacığının dönüşümüyle ~250 m fark vardır) · realIdx: Map(uydu indeksi -> { uid, key }) gerçek modeli olanlar · active(uid): gerçek model şu an çiziliyor mu
  update(P, V, dt, eye, camera, canvasH, mask, groups, mu, enabled, realIdx, active, exact) {
    this.realNear = [];
    if (!enabled || !this.ready || !this.famOf || !P || P.length / 3 !== this.famOf.length) { this.group.visible = false; this.count = 0; this.hideRadius = 0; return; }
    // Kare başına ~17.000 uydu gezilir: karekök yalnız gerekince alınır (Math.hypot V8'de Math.sqrt'ten kat kat yavaştır), kesin eleme (uzaklık) önce yapılır
    const n = this.famOf.length, D = this.dist, f = this.famOf, half = 0.5 * dt * dt, sizes = this.sizeKmOf, MAX2 = MAX_DIST * MAX_DIST;
    const theta = PX * 2 * Math.tan(camera.fov * Math.PI / 360) / canvasH;   // PX pikselin açısı (rad)
    // görüş alanı (sahne kameraya göre çizilir: kamera orijinde, konumlar eye'a göre) ve Dünya'nın örtmesi: görünmeyen uyduya model verilmez
    const pl = this.frustum.setFromProjectionMatrix(this.tmpV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).planes;
    const e0 = eye[0], e1 = eye[1], e2 = eye[2], ex = -e0, ey = -e1, ez = -e2, R2 = R_OCC * R_OCC, order = this.order;
    let m = 0;
    for (let i = 0; i < n; i++) {
      if (f[i] < 0 || !mask[groups[i]]) continue;
      const j = 3 * i, x0 = P[j], y0 = P[j + 1], z0 = P[j + 2]; if (x0 !== x0) continue;
      const rr = x0 * x0 + y0 * y0 + z0 * z0, k1 = 1 - mu / (rr * Math.sqrt(rr)) * half;
      const dx = x0 * k1 + V[j] * dt - e0, dy = y0 * k1 + V[j + 1] * dt - e1, dz = z0 * k1 + V[j + 2] * dt - e2;
      const dd = dx * dx + dy * dy + dz * dz; if (dd > MAX2) continue;
      const d = Math.sqrt(dd);
      if (!seen(pl, dx, dy, dz, d * theta + 2 * sizes[f[i]], ex, ey, ez, R2)) {             // pay: ekrandaki model boyu (büyütülmüş ya da gerçek)
        const re = realIdx && realIdx.get(i); if (re && d < re.show * 1.3) this.realNear.push(re.entry);   // gerçek model ekran dışında da önceden yüklensin
        continue;
      }
      D[i] = d; order[m++] = i;
    }
    // en yakın MAX_INST: fazlaysa uzaklığa göre sırala
    let ord = order.subarray(0, m);
    if (m > MAX_INST) {                                                     // anahtar = uzaklık(m) · 131072 + indeks -> karşılaştırıcısız yerel sıralama
      const all = this.keys && this.keys.length >= m ? this.keys : (this.keys = new Float64Array(order.length));
      for (let j = 0; j < m; j++) all[j] = Math.floor(D[ord[j]] * 1000) * 131072 + ord[j];
      enKucukler(all, m, MAX_INST); all.subarray(0, MAX_INST).sort();       // hepsini değil yalnız seçilen en yakınları sırala
      ord = this.near || (this.near = new Uint32Array(MAX_INST)); for (let j = 0; j < MAX_INST; j++) ord[j] = all[j] % 131072;
    }
    const byIdx = FAMILY_KEYS.map((k) => this.fam.get(k)); for (const f2 of this.fam.values()) f2.n = f2.nLo = 0;
    let far = 0, total = 0, nExact = 0;
    for (const i of ord) {
      const fam = byIdx[f[i]], re = realIdx && realIdx.get(i); let d = D[i];
      if (re) {                                                             // gerçek modeli olan: yakında SatModels çizer
        if (d < re.show * 1.3) this.realNear.push(re.entry);
        if (active && active(re.entry.uid)) continue;
      }
      if (fam.n + fam.nLo >= MAX_INST) continue;
      const j = 3 * i, x0 = P[j], y0 = P[j + 1], z0 = P[j + 2], rr = x0 * x0 + y0 * y0 + z0 * z0, q3 = -mu / (rr * Math.sqrt(rr)), k = q3 * half;
      let px = x0 + V[j] * dt + x0 * k, py = y0 + V[j + 1] * dt + y0 * k, pz = z0 + V[j + 2] * dt + z0 * k;
      if (exact && d < EXACT_DIST && nExact < MAX_EXACT) {
        const q = exact(i); if (q) { px = q[0]; py = q[1]; pz = q[2]; d = Math.sqrt((px - e0) ** 2 + (py - e1) ** 2 + (pz - e2) ** 2); nExact++; }
      }
      const s = 0.001 * Math.max(1, d * theta / fam.sizeKm);                   // gerçek ölçek x büyütme (m -> km: 0,001)
      const lo = d * theta / fam.sizeKm > LOD_Q, im = lo ? fam.lo : fam.im, o = 16 * (lo ? fam.nLo++ : fam.n++);
      yonMatrisi(im.instanceMatrix.array, o, px, py, pz, V[j] + q3 * x0 * dt, V[j + 1] + q3 * y0 * dt, V[j + 2] + q3 * z0 * dt, s, e0, e1, e2);
      total++; if (d > far) far = d;
    }
    for (const f2 of this.fam.values()) for (const [im, c] of [[f2.im, f2.n], [f2.lo, f2.nLo]]) { im.count = c; im.visible = c > 0; if (c) im.instanceMatrix.needsUpdate = true; }
    this.count = total; this.group.visible = total > 0;
    // MAX_INST dolduysa en uzak modelin ötesi nokta kalır; dolmadıysa MAX_DIST'e kadar her şey model
    this.hideRadius = ord.length >= MAX_INST ? far : MAX_DIST;
  }
}

// Örnek matrisini doğrudan diziye yaz (sütun sırası). Yönelim: Y = başucu, Z = hız yönü (yatay bileşen), X = yörünge normali (satmodels.js ile aynı)
export function yonMatrisi(a, o, px, py, pz, vx, vy, vz, s, e0, e1, e2) {
  const r = 1 / (Math.sqrt(px * px + py * py + pz * pz) || 1), ux = px * r, uy = py * r, uz = pz * r, h = vx * ux + vy * uy + vz * uz;
  let wx = vx - ux * h, wy = vy - uy * h, wz = vz - uz * h; const w = 1 / (Math.sqrt(wx * wx + wy * wy + wz * wz) || 1); wx *= w; wy *= w; wz *= w;
  a[o] = (uy * wz - uz * wy) * s; a[o + 1] = (uz * wx - ux * wz) * s; a[o + 2] = (ux * wy - uy * wx) * s; a[o + 3] = 0;
  a[o + 4] = ux * s; a[o + 5] = uy * s; a[o + 6] = uz * s; a[o + 7] = 0;
  a[o + 8] = wx * s; a[o + 9] = wy * s; a[o + 10] = wz * s; a[o + 11] = 0;
  a[o + 12] = px - e0; a[o + 13] = py - e1; a[o + 14] = pz - e2; a[o + 15] = 1;
}

// a[0..m) içindeki en küçük k değeri a[0..k)'ya getir (hızlı seçim; sıraları belirsiz)
export function enKucukler(a, m, k) {
  let lo = 0, hi = m - 1;
  while (lo < hi) {
    const x = a[(lo + hi) >> 1]; let i = lo, j = hi;
    while (i <= j) { while (a[i] < x) i++; while (a[j] > x) j--; if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }
    if (k - 1 <= j) hi = j; else if (k - 1 >= i) lo = i; else return;
  }
}

// Uydu ekranda görünebilir mi: (x, y, z) kameraya göre konum (km), rad: model yarıçapı payı (km), pl: görüş alanı düzlemleri,
// (ex, ey, ez): Dünya merkezinin kameraya göre konumu, R2: örten kürenin yarıçapının karesi. Göz → uydu doğru parçası küreyi keserse uydu Dünya'nın arkasında.
export function seen(pl, x, y, z, rad, ex, ey, ez, R2) {
  for (let j = 0; j < 6; j++) { const p = pl[j], nn = p.normal; if (nn.x * x + nn.y * y + nn.z * z + p.constant < -rad) return false; }
  const qq = x * x + y * y + z * z, tc = (ex * x + ey * y + ez * z) / qq;
  if (tc > 0 && tc < 1) { const cx = ex - tc * x, cy = ey - tc * y, cz = ez - tc * z; if (cx * cx + cy * cy + cz * cz < R2) return false; }
  return true;
}
