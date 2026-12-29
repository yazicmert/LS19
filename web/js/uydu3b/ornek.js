// Tüm uydular için 3B model: her uydu, ailesinin (tur.js) modeliyle InstancedMesh olarak çizilir.
// Ekranda görünen (görüş alanında, Dünya'nın arkasında değil) ve kameraya en yakın MAX_INST uydu model olur; geri kalanlar nokta kalır
// (nokta gölgelendiricisi, index.js: nearHide uzaklığından yakın noktaları gizler; görünmeyenlerin noktası zaten ekranda değil).
// Modeller yakında gerçek ölçekte, uzaklaştıkça ekranda ~PX piksel kalacak kadar büyütülür (gerçek boyut 1 pikselin çok altında kalır).
// PX'e büyütülen (gerçek boyutu PX pikselden küçük) uydular ailenin uzak sürümüyle (uzakbicim.js: aileye göre 2,5–6 kat az üçgen) çizilir:
// 13 piksellik bir uyduda kaburga şeritleri ve 12 dilimli silindirler seçilmez (kaburgalar piksel altında kalır, panele renk olarak karışır).
// Gerçek (NASA) modeli olan uydular yakınlaşınca SatModels'e bırakılır.
import * as THREE from 'three';
import { israrla } from '../israr.js';
import { modelci } from '../temel3b/index.js';
import { showDist } from './katalog.js';
import { FAMILIES, FAMILY_KEYS } from './tur.js';
import { farGeometry } from './uzakbicim.js';
import { KODLU, kutuGeometrisi } from './kodlu.js';
import { ilerlet, seen, enKucukler, yonMatrisi } from './hesap.js';

const MAX_INST = 1500;           // aynı anda en çok model
const MAX_DIST = 60000;          // km: bundan uzaktaki uydular yalnız nokta
const EXACT_DIST = 60, MAX_EXACT = 64;   // km / adet: bu kadar yakındaki uydular için kesin konum
const PX = 13;                   // ekranda en az görünür model boyu (piksel)
const LOD_Q = 1;                 // gerçek boyutu ekranda PX pikselden küçük kalan (PX'e büyütülen) uydu uzak sürümle çizilir
const R_OCC = 6340;              // km: Dünya'nın örttüğü küre (ekvator yarıçapından küçük: ufkun hemen ardındaki uydu yine model alır, zararsız)
const GERCEK_PAY = 1.3;          // gerçek model, görünme uzaklığının bu katından önceden yüklenir
const ANAHTAR = 131072;          // sıralama anahtarı: uzaklık (m) · 131072 + uydu sırası
const YEDEK_AILE = 'bus';
const K0 = new Float64Array(3);    // ilerletilen konum (km)

const cizilmez = (key) => !!(FAMILIES[key] && FAMILIES[key].cizilmez);
// yalnız çizilen örnekler ekran kartına yollanır
function ornekSayisi(im, c) {
  im.count = c; im.visible = c > 0;
  if (!c) return;
  const M = im.instanceMatrix;
  M.clearUpdateRanges(); M.addUpdateRange(0, 16 * c); M.needsUpdate = true;
}
// sahnedeki ilk ağın geometrisi (kopya, dönüşümü uygulanmış); ağ yoksa null
function ilkAg(sahne) {
  let mesh = null;
  sahne.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  return mesh && mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
}

export class SatInstancer {
  constructor(scene) {
    this.fam = new Map(); this.ready = false; this.hideRadius = 0; this.realNear = []; this.famOf = null; this.near = new Uint32Array(MAX_INST);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.55, side: THREE.DoubleSide });
    // gölgede (Dünya'nın gölgesinde) de seçilebilsin: köşe renginin %30'u öz ışıma
    this.mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * 0.30;'); };
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.frustum = new THREE.Frustum(); this.tmpV = new THREE.Matrix4(); this.gercekli = new Set();       // gercekli: gerçek modeli çizilen uyduların sıraları
    this.kare = {};                                                                    // karenin ortak değerleri (update doldurur); her karede aynı nesne
  }

  // ---------------------------------------------------------------- aile modelleri
  // Uydu listesiyle birlikte istenir (satload.js load): uyduların çizilmediği deneylerde inmez. Aile modelleri birbirinden bağımsız iner; inmeyenler artan aralıkla yeniden denenir. Eksik ailenin uyduları o sürede genel uydu gövdesiyle (o da
  // yoksa kutuyla) çizilir: noktalar yakında topluca gizlendiği için modeli olmayan uydu tamamen görünmez kalırdı.
  loadAll(aralik = [20e3, 60e3, 300e3, 900e3]) {
    return israrla(async () => {
      await this.aileleriIndir(this.eksikAileler());
      if (this.fam.size) this.kodluAileleriKur();
      const ilk = !this.ready; this.ready = this.fam.size > 0; this.bindFamilies();
      if (ilk && this.ready && this.onReady) this.onReady();                           // appgok.js: programlar ilk çizimden önce derlensin (World.warm)
      return !this.eksikAileler().length;
    }, { aralik }).son;
  }
  eksikAileler() { return FAMILY_KEYS.filter((k) => !FAMILIES[k].kod && !FAMILIES[k].cizilmez && (!this.fam.has(k) || this.fam.get(k).yedek)); }
  async aileleriIndir(anahtarlar) {
    let sira = Promise.resolve();                                                      // modeller peş peşe gelir: her biri ayrı görevde hazırlanır, aralarında kare çizilebilir
    await Promise.all(anahtarlar.map(async (key) => {
      try {
        const g = await modelci.ac(`models/fam/${key}.glb`);
        await (sira = sira.then(() => new Promise((r) => setTimeout(r, 4))));
        const geo = ilkAg(g);
        if (geo) this.aileKur(key, geo, farGeometry(geo));
      } catch (e) { /* sonraki turda yeniden */ }
    }));
  }
  kodluAileleriKur() {
    for (const key of Object.keys(KODLU)) if (!this.fam.has(key)) { const g = KODLU[key](); this.aileKur(key, g, farGeometry(g)); }
    if (!this.fam.has(YEDEK_AILE)) { this.aileKur(YEDEK_AILE, kutuGeometrisi()); this.fam.get(YEDEK_AILE).yedek = true; }
  }
  aileKur(key, geo, uzak = geo) {
    const eski = this.fam.get(key);
    if (eski) for (const im of [eski.im, eski.lo]) { this.group.remove(im); im.geometry.dispose(); im.dispose(); }
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new THREE.Vector3());
    this.fam.set(key, { im: this.ornekAgi(geo), lo: this.ornekAgi(uzak), sizeKm: Math.max(size.x, size.y, size.z) / 1000 });
  }
  ornekAgi(g) {
    const im = new THREE.InstancedMesh(g, this.mat, MAX_INST);
    im.frustumCulled = false; im.count = 0; im.renderOrder = 5; this.group.add(im);
    return im;
  }
  // famKeys: uydu indeksi -> aile anahtarı dizisi
  setFamilies(famKeys) { this.famKeys = famKeys; this.bindFamilies(); }
  bindFamilies() {
    if (!this.famKeys || !this.ready) return;
    const n = this.famKeys.length, f = new Int8Array(n);
    for (let i = 0; i < n; i++) f[i] = this.aileNo(this.famKeys[i]);
    this.famOf = f; this.dist = new Float32Array(n); this.order = new Uint32Array(n); this.keys = new Float64Array(n);
    this.sizeKmOf = new Float64Array(FAMILY_KEYS.length);
    for (const [k, fm] of this.fam) this.sizeKmOf[FAMILY_KEYS.indexOf(k)] = fm.sizeKm;
  }
  // ailenin sırası; modeli yoksa genel gövdeninki, hiç çizilmeyen ailede −1
  aileNo(key) { return cizilmez(key) ? -1 : FAMILY_KEYS.indexOf(this.fam.has(key) ? key : YEDEK_AILE); }
  // ailenin en büyük boyu (m)
  sizeOf(key) {
    if (cizilmez(key)) return FAMILIES[key].olcu;
    const f = this.fam.get(key) || this.fam.get(YEDEK_AILE);
    return f ? f.sizeKm * 1000 : 0;
  }

  // ---------------------------------------------------------------- her kare
  // P, V: ağ iş parçacığından gelen ICRF konum/hız (km, km/s), dt: onlardan bu yana süre (s) · mask/groups: grup görünürlüğü
  // exact(i): ana iş parçacığı SGP4 konumu (yakın uydular için: ağ iş parçacığının dönüşümüyle ~250 m fark vardır) · realIdx: Map(uydu indeksi -> kayıt) gerçek modeli olanlar · active(uid): gerçek model şu an çiziliyor mu
  update(P, V, dt, eye, camera, canvasH, mask, groups, mu, enabled, realIdx, active, exact) {
    this.realNear = [];
    if (!enabled || !this.ready || !this.famOf || !P || P.length / 3 !== this.famOf.length) { this.group.visible = false; this.hideRadius = 0; return; }
    const K = this.kare;
    K.P = P; K.V = V; K.dt = dt; K.mu = mu; K.eye = eye; K.exact = exact;
    K.theta = PX * 2 * Math.tan(camera.fov * Math.PI / 360) / canvasH;                 // PX pikselin açısı (rad)
    if (realIdx) this.gercekModeller(realIdx, mask, groups, active);
    const ord = this.enYakinlar(this.gorunenler(camera, mask, groups)), far = this.yerlestir(ord);
    // MAX_INST dolduysa en uzak modelin ötesi nokta kalır; dolmadıysa MAX_DIST'e kadar her şey model
    this.hideRadius = ord.length >= MAX_INST ? far : MAX_DIST;
  }
  // görünen uyduların sıralarını order'a, uzaklıklarını dist'e yaz; dönen: sayıları. Görüş alanı dışındaki (sahne kameraya göre çizilir: kamera orijinde,
  // konumlar eye'a göre) ve Dünya'nın örttüğü uyduya model verilmez.
  // Kare başına ~17.000 uydu gezilir: karekök yalnız gerekince alınır (Math.hypot V8'de Math.sqrt'ten kat kat yavaştır), kesin eleme (uzaklık) önce yapılır
  gorunenler(camera, mask, groups) {
    const { P, V, dt, mu, theta, eye } = this.kare, f = this.famOf, n = f.length, D = this.dist, order = this.order, sizes = this.sizeKmOf;
    const pl = this.frustum.setFromProjectionMatrix(this.tmpV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).planes;
    const e0 = eye[0], e1 = eye[1], e2 = eye[2], R2 = R_OCC * R_OCC, MAX2 = MAX_DIST * MAX_DIST;
    let m = 0;
    for (let i = 0; i < n; i++) {
      if (f[i] < 0 || !mask[groups[i]]) continue;
      ilerlet(P, V, 3 * i, dt, mu, K0);
      const dx = K0[0] - e0, dy = K0[1] - e1, dz = K0[2] - e2, dd = dx * dx + dy * dy + dz * dz;
      if (!(dd <= MAX2)) continue;                                                     // uzak ya da çökmüş kayıt (NaN)
      const d = Math.sqrt(dd);
      if (seen(pl, dx, dy, dz, d * theta + 2 * sizes[f[i]], -e0, -e1, -e2, R2)) { D[i] = d; order[m++] = i; }        // pay: ekrandaki model boyu (büyütülmüş ya da gerçek)
    }
    return m;
  }
  // gerçek modeli olan uydulardan yakındakiler realNear'a (ekran dışındakinin modeli de önceden yüklensin), modeli çizilenler gercekli'ye
  gercekModeller(realIdx, mask, groups, active) {
    const { P, V, dt, mu, eye } = this.kare;
    this.gercekli.clear();
    for (const [i, e] of realIdx) {
      if (this.famOf[i] < 0 || !mask[groups[i]]) continue;
      ilerlet(P, V, 3 * i, dt, mu, K0);
      if (Math.hypot(K0[0] - eye[0], K0[1] - eye[1], K0[2] - eye[2]) < showDist(e.key) * GERCEK_PAY) this.realNear.push(e);
      if (active && active(e.uid)) this.gercekli.add(i);
    }
  }
  // görünen m uydudan en yakın MAX_INST tanesinin sıraları
  enYakinlar(m) {
    if (m <= MAX_INST) return this.order.subarray(0, m);
    const D = this.dist, order = this.order, all = this.keys, near = this.near;        // sayısal anahtar: karşılaştırıcısız yerel sıralama
    for (let j = 0; j < m; j++) all[j] = Math.floor(D[order[j]] * 1000) * ANAHTAR + order[j];
    enKucukler(all, m, MAX_INST); all.subarray(0, MAX_INST).sort();                    // hepsini değil yalnız seçilen en yakınları sırala
    for (let j = 0; j < MAX_INST; j++) near[j] = all[j] % ANAHTAR;
    return near;
  }
  // ord'daki uyduların modellerini ailelerinin örneklerine yaz; dönen: en uzak modelin uzaklığı (km)
  yerlestir(ord) {
    const { P, V, dt, mu, theta, eye, exact } = this.kare, f = this.famOf, byIdx = FAMILY_KEYS.map((k) => this.fam.get(k));
    for (const fam of this.fam.values()) fam.n = fam.nLo = 0;
    let far = 0, total = 0, nExact = 0;
    for (const i of ord) {
      if (this.gercekli.has(i)) continue;                                              // yakında SatModels çizer
      let d = this.dist[i];
      const fam = byIdx[f[i]], j = 3 * i, q3 = ilerlet(P, V, j, dt, mu, K0);
      let px = K0[0], py = K0[1], pz = K0[2];
      const q = exact && d < EXACT_DIST && nExact < MAX_EXACT ? exact(i) : null;
      if (q) { px = q[0]; py = q[1]; pz = q[2]; d = Math.sqrt((px - eye[0]) ** 2 + (py - eye[1]) ** 2 + (pz - eye[2]) ** 2); nExact++; }
      const buyut = d * theta / fam.sizeKm, s = 0.001 * Math.max(1, buyut), lo = buyut > LOD_Q;      // gerçek ölçek x büyütme (m -> km: 0,001)
      yonMatrisi((lo ? fam.lo : fam.im).instanceMatrix.array, 16 * (lo ? fam.nLo++ : fam.n++), px, py, pz,
        V[j] + q3 * P[j] * dt, V[j + 1] + q3 * P[j + 1] * dt, V[j + 2] + q3 * P[j + 2] * dt, s, eye[0], eye[1], eye[2]);
      total++; if (d > far) far = d;
    }
    for (const fam of this.fam.values()) { ornekSayisi(fam.im, fam.n); ornekSayisi(fam.lo, fam.nLo); }
    this.group.visible = total > 0;
    return far;
  }
}
