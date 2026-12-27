// Aracın 3B modelleri (scene.js'ten ayrıldı; World'e karıştırılır): NASA glTF dosyalarının indirilmesi, gelene dek duran yer tutucular, Ay yörünge
// kademesinin çizimle kurulması ve tasarımdaki roketin TLI kademesi. Alevler, iticiler ve her karedeki yerleşim vehicleview.js'te.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { makeUpperStage } from './rocketmodels.js';
import { israrla } from './israr.js';
import { mergeByMaterial } from './meshmerge.js';
import { modelDoku } from './modeldoku.js';

const KM = 0.001;                        // m -> km
// model malzemelerinin PBR değerleri [metalik, pürüzlülük] (kaynak: NASA modellerindeki Maya "blinn" malzemeleri, adlarıyla)
const PBR = {
  lander: { 'blinn1SG.002': [0.55, 0.36], 'blinn4SG.002': [0.4, 0.4], 'blinn5SG.002': [0.35, 0.5], 'blinn2SG.002': [0.4, 0.42], 'blinn6SG.001': [0.1, 0.6], 'initialShadingGr.001': [0.45, 0.4],
    'blinn9SG.001': [0.55, 0.38], 'blinn3SG.001': [0.4, 0.4], 'blinn7SG.002': [0.05, 0.45], 'blinn8SG.001': [0.4, 0.4], 'blinn12SG.001': [0.4, 0.4], 'blinn10SG.001': [0.55, 0.36] },
  orb: { 'blinn2SG': [0.4, 0.45], 'blinn11SG': [0.05, 0.5], 'blinn4SG': [0.4, 0.42], 'blinn13SG': [0.3, 0.5], 'apollohorns_blin': [0.6, 0.34] },
  stage: { 'blinn1SG': [0.0, 0.42], 'blinn2SG': [0.05, 0.6], 'blinn5SG': [0.25, 0.5] } };
// model dosyalarının yerleşim sayıları (glTF sahne extras'ı: çan çıkışı z/yarıçap, iticiler halkası z/yarıçap, len: kademe boyu; m). Modeller ertelenince
// (vehicleFirst) alevler ve iticiler bu sayılarla kurulur; model gelince aynı değerleri yazar (test_texplan.js dosyalarla karşılaştırır)
export const MODEL_PLACE = { lander: { exitZ: -2.65, exitR: 0.4, rcsZ: -0.26, rcsR: 1.5 }, stage: { exitZ: -8.96, exitR: 0.92, rcsZ: -7, rcsR: 2.15 }, orb: { exitZ: -6.19, exitR: 1.09, len: 4.55, rcsZ: -1.3, rcsR: 1.95 } };
export const MODEL_KINDS = Object.keys(MODEL_PLACE);

const golgeli = (g) => g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
// grubun model yuvası: dosyadan gelen (ya da yer tutan) parça; alevler ve iticiler onun kardeşleridir
const slotOf = (g) => (g ? g.children.find((c) => c.userData.modelSlot) : null);
// yer tutucuyu GPU'dan at (kopyalar aynı geometriyi paylaşır)
const yuvayiAt = (old) => old.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material) o.material.dispose(); } });
// dosya yoksa basit yedek geometri
function yerTutucu(kind) {
  const lander = kind === 'lander', g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: lander ? 0xc8a24a : 0xdadde2, metalness: 0.6, roughness: 0.4 });
  const m = new THREE.Mesh(lander ? new THREE.CylinderGeometry(1.6, 1.8, 3.2, 16) : new THREE.CylinderGeometry(1.6, 1.6, 12, 16), mat);
  m.rotation.x = Math.PI / 2; if (!lander) m.position.z = -8;
  m.userData.modelSlot = m.userData.yerTutucu = true;              // model gelince yerine geçer (applyModels)
  g.add(m); g.scale.setScalar(KM); golgeli(g);
  return g;
}

export class VehicleModels {
  // araç modelleri: istenen türler → { tür: sahne } (inmeyen tür yok)
  async fetchModels(kinds, tick = () => {}) {
    const gl = new GLTFLoader(), M = {}; gl.setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(kinds.map((k) => gl.loadAsync(`${this.base}models/${k}.glb`)
      .then((g) => { M[k] = modelDoku(g.scene); tick(`${k}.glb`); }, () => tick(k + ' (yok)'))));
    return M;
  }
  // eksik modelleri indir ve yerlerine koy → hepsi geldi mi
  async modelGetir() {
    const M = await this.fetchModels(MODEL_KINDS.filter((k) => !this.modelVar[k]));
    this.applyModels(M);
    for (const k of Object.keys(M)) this.modelVar[k] = true;
    return MODEL_KINDS.every((k) => this.modelVar[k]);
  }
  // eksik araç modellerini başlat (bir kez): yükleme örtüsü kalkınca ya da araç görünür olunca. İlk deneme beklenir, inmeyenler arkada yeniden denenir
  startModels() {
    if (this.modelsDeferred) {
      this.modelsDeferred = false; this.modelsPending = true;
      this.modelsP = israrla(() => this.modelGetir()).ilk.finally(() => { this.modelsPending = false; });
    }
    return this.modelsP;
  }
  // modeller yoldayken araç görünüyor mu: yükleme örtüsü modelleri bekler (app.js reveal); indirme hemen başlar
  modelWait() {
    if (!(this.modelsDeferred || this.modelsPending) || !this.vehicle) return false;
    for (let o = this.vehicle; o; o = o.parent) if (!o.visible) return false;
    this.startModels(); return true;
  }
  // gelen modeller yer tutucuların yerine geçer: şablon (landerModel, S-IVB şablonu, orbModel) ve ondan klonlanmış yığındaki kopyalar. Alevler, iticiler ve
  // motor ışığı grupta kalır (yerleşim MODEL_PLACE ile aynı). İnmeyen tür: iniş aracı/S-IVB yer tutucusu kalır, Ay yörünge kademesi çizimle kurulur;
  // model sonraki denemede gelirse çizimin de yerine geçer.
  applyModels(M) {
    const sivb = this.stageModels && this.stageModels.sivb ? this.stageModels.sivb.group : this.stageModel;
    const holders = { lander: [this.landerModel], stage: [sivb, this.stageKey === 'sivb' ? this.stackStage : null], orb: [this.orbModel, this.orbStage] };
    let degisti = false;
    for (const kind of MODEL_KINDS) {
      const old = slotOf(holders[kind][0]), cizim = kind === 'orb' && old && old.userData.yerTutucu;
      const src = M[kind] ? this.prepModel(M[kind], kind) : cizim && this.makeOrbitalStage();
      if (!src) continue;
      let inner = slotOf(src);
      if (!inner) { inner = new THREE.Group(); while (src.children.length) inner.add(src.children[0]); }       // çizimle kurulan kademe: parçalar doğrudan grupta
      inner.userData.modelSlot = true; degisti = true;
      if (old) yuvayiAt(old);
      holders[kind].forEach((g, i) => { const s = slotOf(g); if (!g || !s) return; g.remove(s); g.add(i ? inner.clone() : inner); });
      if (kind === 'orb' && this.flameO) this.flameO.position.z = this.place.orb.exitZ;                 // çizilen kademenin çanı modelinkinden kısa: alev çıkışa taşınır
    }
    if (!degisti) return;
    for (const m of this.debrisMeshes.values()) this.scene.remove(m);
    this.debrisMeshes.clear();
    this.warm([this.landerModel, sivb, this.orbModel]);                  // yeni malzemelerin programları çizimden önce
  }
  // Araç modeli hazırla: glTF Y-yukarı → gövde çerçevesi (z itki ekseni, motor çanı −z), birim metre (grup ölçeği 1e-3). Modeller NASA'nın resmî Apollo modellerinden üretilir (tools/apollo_modelleri.mjs):
  // iniş aracı ← LM, Ay yörünge kademesi ← hizmet modülü, TLI kademesi ← Saturn V S-IVB; yerleşim sayıları (çan çıkışı, iticiler halkası, kademe boyu) dosyanın extras'ında (userData) gelir.
  prepModel(scene3, kind) {
    if (!scene3) return yerTutucu(kind);
    const g = new THREE.Group(), inner = new THREE.Group();
    inner.rotation.x = Math.PI / 2; inner.add(scene3); inner.userData.modelSlot = true;   // glTF Y-yukarı -> gövde Z-yukarı
    g.add(inner); g.scale.setScalar(KM);
    golgeli(scene3);
    // kaynak modeller Maya "blinn" malzemeleri (metalik yok): folyo ve metal yüzeylere ortam yansıması için PBR değeri verilir
    const pbr = PBR[kind] || {};
    scene3.traverse((o) => { const m = o.isMesh && o.material, t = m && pbr[m.name]; if (t) { m.metalness = t[0]; m.roughness = t[1]; } });
    (this.mergeInfo = this.mergeInfo || {})[kind] = mergeByMaterial(scene3);               // yüzlerce küçük ağ → malzeme başına bir ağ (çizim çağrısı ve gölge geçişi yükü)
    const u = scene3.userData || {};
    for (const k of ['exitZ', 'exitR', 'len', 'rcsZ', 'rcsR']) if (typeof u[k] === 'number') this.place[kind][k] = u[k];
    return g;
  }

  // Ay yörünge kademesi (iki kademeli iniş aracı): beyaz boyalı yakıt tankı, altın MLI kuşağı, titanyum halkalar, niyobyum motor çanı; birimler metre (grup ölçeği 1e-3).
  // Kademe iniş aracının altına oturur (üst yüzü yerel z = 0), motor çanı en altta (egzoz −z). orbExitZ: çan çıkışı (m).
  makeOrbitalStage() {
    const g = new THREE.Group(), M = (o) => new THREE.MeshStandardMaterial(o);
    const white = M({ color: 0xe9e9e4, metalness: 0.0, roughness: 0.55 }), gold = M({ color: 0xc9983a, metalness: 1.0, roughness: 0.32 });
    const ti = M({ color: 0x9b9ea3, metalness: 1.0, roughness: 0.35 }), dark = M({ color: 0x3b3d42, metalness: 0.2, roughness: 0.6 });
    const nb = M({ color: 0x6c6a6e, metalness: 1.0, roughness: 0.42, side: THREE.DoubleSide });
    const cyl = (r0, r1, h, mat, z, open = false) => {
      const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 48, 1, open), mat);
      o.rotation.x = Math.PI / 2; o.position.z = z; g.add(o);
    };
    cyl(1.5, 1.5, 0.14, ti, -0.07);                                   // üst bağlantı halkası
    cyl(1.45, 1.45, 2.0, white, -1.14);                               // tank gövdesi
    cyl(1.47, 1.47, 0.55, gold, -1.14);                               // MLI kuşağı
    cyl(1.5, 1.5, 0.14, ti, -2.21);                                   // alt halka
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.45, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), white);
    dome.rotation.x = -Math.PI / 2; dome.scale.set(1, 0.4, 1); dome.position.z = -2.28; g.add(dome);          // alt kubbe (−z'ye doğru)
    cyl(0.33, 0.85, 1.0, nb, -2.78, true);                            // motor çanı
    for (let i = 0; i < 4; i++) {                                     // RCS blokları
      const a = i * Math.PI / 2, b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.3), dark);
      b.position.set(1.56 * Math.cos(a), 1.56 * Math.sin(a), -0.5); b.rotation.z = a; g.add(b);
    }
    golgeli(g); g.scale.setScalar(KM);
    Object.assign(this.place.orb, { exitZ: -3.28, exitR: 0.85, len: 3.4, rcsZ: -1.2, rcsR: 1.7 });
    return g;
  }
  // Tasarımdaki roketin TLI kademesini kullan (rockets.js model anahtarı): S-IVB resmî NASA modeli, diğerleri ölçüden çizim (rocketmodels.js).
  // Yığındaki kademe, alevi, iticileri ve ayrılan kademe enkazı şablonu değişir.
  setStageModel(key) {
    if (!this.stageModels || key === this.stageKey) return;
    const e = this.stageModels[key] || makeUpperStage(key); if (!e) return;
    this.stageModels[key] = e;
    this.stageKey = key; this.stageModel = e.group;
    Object.assign(this.place.stage, e.place);
    this.dropStagePlumes();
    this.vehicle.remove(this.stackStage);
    this.stackStage = e.group.clone(); this.stackStage.position.set(0, 0, -3.05 * KM); this.vehicle.add(this.stackStage);
    this.flameS = this.makeStagePlume(this.stackStage, this.place.stage, e.plume, e.place.engines || [[0, 0]]);
    this.vehicle.remove(this.rcsSets.tli.grp);
    this.rcsSets.tli = this.makeTliRcs(); this.vehicle.add(this.rcsSets.tli.grp); this.rcsSets.tli.grp.visible = false;
    for (const m of this.debrisMeshes.values()) this.scene.remove(m);
    this.debrisMeshes.clear();
  }
}
