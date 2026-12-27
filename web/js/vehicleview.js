// Aracın kendisi ve ayrılan kademeler (scene.js'ten ayrıldı; World'e karıştırılır): yığının kurulması, motor alevleri ve RCS iticileri, her karede etkin
// kademeye göre görünürlük, alev, gimbal ve motor ışığı, enkazın yeri ve yönelimi. Modeller vehiclemodels.js'te, alev gölgelendiricisi fx.js'te.
import * as THREE from 'three';
import { makePlume, plumeGeometry, setPlume, plumeTick, makeGlow } from './fx.js';

const KM = 0.001;                        // m -> km
const TABAN = 3.05;                      // yığının iniş aracından sonraki kademesinin başladığı yer (m, −z): ayak tabanı 2,9 + 0,15 aralık
// ayrılan kademelerin ekrandaki en büyük dönme hızı (rad/s gerçek zaman): 0,2 rad/s ≈ 11°/s (bir tur ~31 s); ×1 ve düşük hızlarda fizikteki dönme bunun çok altındadır
const DEBRIS_SPIN_MAX = 0.2;
const C = (r, g, b) => new THREE.Color(r, g, b);
// TLI kademesinin yakıtına göre alev: hidrolox (LH2/LOX) soluk mavi, kerolox (RP-1/LOX) turuncu
const YAKIT = {
  hydrolox: { hot: [1.9, 2.2, 3.2], cool: [0.12, 0.24, 1.3], glow: [0.8, 1.0, 1.7], diamonds: 0.12 },
  kerolox: { hot: [2.6, 1.7, 0.9], cool: [0.7, 0.32, 0.12], glow: [1.7, 1.0, 0.5], diamonds: 0.2 },
};
// alevin gazı ve çan çıkışındaki ışıma sprite'ının parlaklığı
function alev(f, v) {
  setPlume(f, v);
  const g = f.userData.glow, c = g.userData.col;
  g.visible = v > 0.004; g.material.color.setRGB(c.r * v, c.g * v, c.b * v);
}
// RCS iticileri: [eksen, işaret, konum, püskürtme yönü]; R: halkanın yarıçapı (m)
const rcsDefs = (R) => [
  [0, 1, [0, R, 0], [0, 0, -1]], [0, 1, [0, -R, 0], [0, 0, 1]], [0, -1, [0, R, 0], [0, 0, 1]], [0, -1, [0, -R, 0], [0, 0, -1]],
  [1, 1, [R, 0, 0], [0, 0, 1]], [1, 1, [-R, 0, 0], [0, 0, -1]], [1, -1, [R, 0, 0], [0, 0, -1]], [1, -1, [-R, 0, 0], [0, 0, 1]],
  [2, 1, [R, 0, 0], [0, -1, 0]], [2, 1, [-R, 0, 0], [0, 1, 0]], [2, -1, [R, 0, 0], [0, 1, 0]], [2, -1, [-R, 0, 0], [0, -1, 0]]];

export class VehicleView {
  // ---------------------------------------------------------------- kurulum
  buildVehicle(A) {
    this.vehicle = new THREE.Group(); this.scene.add(this.vehicle);
    this.landerModel = this.prepModel(A.lander, 'lander');
    this.stageModel = this.prepModel(A.stage, 'stage');             // TLI kademesi (şablon; araçtaki ve ayrılan kopyalar bundan klonlanır)
    this.orbModel = this.prepModel(A.orb, 'orb');                   // Ay yörünge kademesi (iki kademeli iniş aracı; şablon); model henüz yoksa yer tutucu (startModels indirir, inmezse çizimle kurulur)
    this.vehicle.add(this.landerModel);
    // yığın (üstten alta): iniş aracı / Ay yörünge kademesi (varsa) / TLI kademesi; motorlar en altta
    this.orbStage = this.orbModel.clone(); this.orbStage.position.set(0, 0, -TABAN * KM); this.vehicle.add(this.orbStage);
    this.stackStage = this.stageModel.clone(); this.stackStage.position.set(0, 0, -TABAN * KM); this.vehicle.add(this.stackStage);
    this.buildEngines();
  }
  // alevler, motor ışığı ve iticiler. Plümler (fx.js) model grubunun içinde: birimler metre (grup ölçeği 1e-3)
  buildEngines() {
    const ML = this.place.lander, MO = this.place.orb, MS = this.place.stage;          // modellerin yerleşim sayıları (çan çıkışı/yarıçapı, iticiler halkası); model dosyasının extras'ından
    const hot = C(2.6, 2.0, 1.2), cool = C(0.35, 0.45, 1.5), glow = C(1.4, 1.0, 0.6);
    this.flameL = this._addPlume(this.landerModel, ML, 10, hot, cool, 0.7, { widen: 1.9, diamonds: 0.35, kS: 3.2 }, glow, 4.5);
    this.stageKey = 'sivb'; this.stageModels = { sivb: { group: this.stageModel, place: { ...MS, engines: [[0, 0]] }, plume: 'hydrolox' } };
    this.flameSx = [];
    this.flameS = this.makeStagePlume(this.stackStage, MS);
    this.flameO = this._addPlume(this.orbStage, MO, 13, hot.clone(), cool.clone(), 0.65, { widen: 1.8, kS: 3.2 }, glow.clone(), 4.2);
    this.engineLight = new THREE.PointLight(0xffb070, 0, 0.1, 2); this.engineLight.position.set(0, 0, ML.exitZ - 1.0); this.landerModel.add(this.engineLight);
    // motor ışığı görünmezken sayılan yedek ışık (scenewarm.js isikDengele)
    this.yedekIsik = new THREE.PointLight(0x000000, 0, 0.1, 2); this.yedekIsik.name = 'yedekIsik'; this.scene.add(this.yedekIsik);
    this.scene.onBeforeRender = () => this.isikDengele();
    // iticiler (gövde z, yarıçap; m); tli halkası yığın düzenine göre updateVehicle'da kaydırılır
    this.rcsSets = { lander: this.makeRcsPlumes(ML.rcsZ, ML.rcsR), orb: this.makeRcsPlumes(-TABAN + MO.rcsZ, MO.rcsR), tli: this.makeTliRcs() };
    for (const g of Object.values(this.rcsSets)) { this.vehicle.add(g.grp); g.grp.visible = false; }
  }
  // motor alevi (ex: çan çıkışı { exitZ, exitR }, m) ve çıkışta bloom'u besleyen HDR ışıma sprite'ı
  _addPlume(parent, ex, len, hot, cool, gain, opts, glowC, glowK) {
    const f = makePlume(ex.exitR, len, hot, cool, gain, opts);
    f.position.set(0, 0, ex.exitZ); parent.add(f);
    const g = makeGlow(C(1, 1, 1), ex.exitR * glowK);
    g.position.set(0, 0, -0.15); g.userData.col = glowC; f.add(g); f.userData.glow = g;
    return f;
  }
  // TLI kademesinin motor alevi; çok motorlu kademede ek alevler birincinin durumunu izler (flameSx)
  makeStagePlume(parent, MS, kind = 'hydrolox', engines = [[0, 0]]) {
    const Y = YAKIT[kind === 'kerolox' ? 'kerolox' : 'hydrolox'];
    const fs = engines.map(([x, y]) => {
      const f = this._addPlume(parent, MS, 24, C(...Y.hot), C(...Y.cool), 0.8, { widen: 1.9, diamonds: Y.diamonds, kS: 3.0 }, C(...Y.glow), 4.2);
      f.position.x = x; f.position.y = y; return f;
    });
    this.flameSx = fs.slice(1);
    return fs[0];
  }
  // TLI kademesinin alevlerini ve iticilerini GPU'dan at (kademe modeli değişirken: eski alevler yalnız buradaydı)
  dropStagePlumes() {
    for (const f of [this.flameS, ...this.flameSx, ...this.rcsSets.tli.jets.map((j) => j.m)]) {
      f.material.dispose();
      if (f.geometry !== this._rcsGeo) f.geometry.dispose();
      if (f.userData.glow) f.userData.glow.material.dispose();
    }
  }
  // RCS iticileri (6-DOF): gövde çerçevesinde (z, yarıçap; m) dört sıralı çift grubu; her eksen/işaret için iki duman (tork çifti). Fizikteki RCS görev oranı (x.att.duty) ile birebir yanar:
  //   τx>0: +y sıradaki jet −z yönünde, −y sıradaki +z yönünde püskürtür (kuvvet +z / −z); τy>0: +x'te +z, −x'te −z püskürtme (kuvvet −z / +z); τz>0: +x'te −y, −x'te +y püskürtme (teğetsel).
  makeRcsPlumes(z, R) {
    const grp = new THREE.Group(); grp.scale.setScalar(KM); grp.position.set(0, 0, z * KM);
    this._rcsGeo = this._rcsGeo || plumeGeometry(0.11, 1.7, 2.2);                                          // ortak geometri: yanma ekseni −z, setFromUnitVectors ile püskürtme yönüne döner
    const jets = rcsDefs(R).map(([axis, sign, pos, dir]) => {
      const m = makePlume(0.11, 1.7, C(2.4, 2.8, 3.6), C(0.45, 0.65, 1.8), 0.9, { diamonds: 0, kS: 1.4 }, this._rcsGeo);
      m.position.set(...pos); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(...dir));
      m.visible = false; grp.add(m);
      return { m, axis, sign };
    });
    return { grp, jets };
  }
  makeTliRcs() { return this.makeRcsPlumes(-TABAN + this.place.stage.rcsZ, this.place.stage.rcsR); }

  // ---------------------------------------------------------------- her kare (f: World.kare)
  // aktif kademeye göre araç: yığın (üstten alta) iniş aracı / Ay yörünge kademesi (iki kademeli iniş aracı, ayrılana dek) / TLI kademesi (ayrılana dek);
  // her kademenin kendi motoru yanar, ayrılan kademe araçtan kalkar ve enkaz olarak çizilir (updateDebris)
  updateVehicle(f) {
    const k = f.k, uc = this.nStages > 2, stackTop = TABAN + (uc ? this.place.orb.len : 0);
    f.tli = k === 0; f.orb = uc && k === 1; f.son = k === this.nStages - 1;                 // hangi kademe etkin
    this.stackStage.visible = f.tli;
    this.orbStage.visible = uc && k <= 1;
    this.stackStage.position.z = -stackTop * KM;                                           // TLI kademesi Ay yörünge kademesinin altında
    this.rcsSets.tli.grp.position.z = (-stackTop + this.place.stage.rcsZ) * KM;
    this.updateFlames(f);
    const att = f.x.att;                                                                   // 6-DOF: gimbal (gövde x, y teğetleri) ve RCS görev oranı fizikten gelir
    this.updateNozzles(f, att && att.g && f.thr > 0 ? att.g : null);
    this.showRcs(att ? this.activeRcs(f) : null, att ? att.duty : null);
    this.updateEngineLight(f, stackTop);
    if (!this.asc) return;
    for (const c of this.vehicle.children) if (c !== this.asc.root) c.visible = false;     // kalkış: yalnız tam roket
    this.engineLight.intensity = 0;
    this.applyAscent(f.rel);
  }
  updateFlames(f) {
    plumeTick(f.dtFx);
    alev(this.flameS, this.smoothThrottle('S', f.tli ? f.thr : 0, f.dtFx));
    for (const s of this.flameSx) alev(s, this.thrS.S || 0);
    alev(this.flameO, this.smoothThrottle('O', f.orb ? f.thr : 0, f.dtFx));
    alev(this.flameL, this.smoothThrottle('L', f.son ? f.thr : 0, f.dtFx));
  }
  // alev boyu/parlaklığı motorun gaz tepkisi gibi yumuşar (gaz basamakları alevi aniden büyütüp küçültmez; yalnız görüntü)
  smoothThrottle(key, target, dt) {
    const eski = this.thrS[key] ?? 0, v = eski + (target - eski) * (1 - Math.exp(-dt / 0.3));
    return (this.thrS[key] = target === 0 && v < 0.01 ? 0 : v);
  }
  updateNozzles(f, gim) {
    this.setNozzle(this.flameS, f.tli ? gim : null);
    for (const s of this.flameSx) this.setNozzle(s, f.tli ? gim : null);
    this.setNozzle(this.flameO, f.orb ? gim : null);
    this.setNozzle(this.flameL, f.son ? gim : null);
  }
  // gimbal: alev (−z yönünde uzanır) motorun gövdeye göre sapmasıyla (x, y teğet) döner
  setNozzle(flame, g) {
    if (!g) { flame.quaternion.identity(); return; }
    this._v1 = this._v1 || new THREE.Vector3(); this._v2 = this._v2 || new THREE.Vector3(0, 0, -1);
    flame.quaternion.setFromUnitVectors(this._v2, this._v1.set(-g[0], -g[1], -1).normalize());
  }
  activeRcs(f) {
    if (f.son) return this.rcsSets.lander;
    if (f.orb) return this.rcsSets.orb;
    return f.tli ? this.rcsSets.tli : null;
  }
  // fizikten gelen RCS görev oranlarını göster (duty: [x, y, z], −1..1); set: rcsSets girdisi ya da null (gizle)
  showRcs(set, duty) {
    for (const g of Object.values(this.rcsSets)) if (g !== set) g.grp.visible = false;
    if (!set) return;
    set.grp.visible = true;
    for (const j of set.jets) { const d = duty ? duty[j.axis] * j.sign : 0; setPlume(j.m, d > 0.02 ? Math.min(1, d) : 0); }
  }
  // motor ışığı: etkin motorun çıkışının 1 m altında; ışık yakındaki gövdeyi ve (inişte) zemini turuncu aydınlatır (Ay'da gölge kenarları, bacaklar)
  updateEngineLight(f, stackTop) {
    const P = this.place, L = this.engineLight, S = this.thrS;
    let cikis = -TABAN + P.orb.exitZ;
    if (f.son) cikis = P.lander.exitZ; else if (f.tli) cikis = -stackTop + P.stage.exitZ;
    L.position.z = cikis - 1.0;
    L.color.set(f.tli ? 0xa8c4ff : 0xffb070);
    L.intensity = f.dCam < 2 ? 3.0e-5 * (S.S || 0) * (f.tli ? 3 : 0) + 3.5e-5 * Math.max(S.L || 0, S.O || 0) : 0;
  }

  // ayrılan kademeler: her biri kendi modeliyle (TLI kademesi ya da Ay yörünge kademesi), kendi yörüngesinde ve ayrıldığı andaki eylemsiz yönelimiyle çizilir; görev boyunca kalır
  updateDebris(f) {
    const seen = new Set();
    for (const d of f.extra.debris || []) {
      let m = this.debrisMeshes.get(d.id);
      if (!m) { m = (d.kind === 'orb' ? this.orbModel : this.stageModel).clone(true); this.scene.add(m); this.debrisMeshes.set(d.id, m); }
      m.visible = true; f.rel(d.r, m.position);
      if (d.q) this.turnDebris(m, d.q, f.dt); else m.quaternion.copy(this.attQ);
      // ayrıldığı yığın konumundan (araç referans noktasının −z'sinde: TLI kademesi üstü 0,15 m, üç kademeli araçta Ay yörünge kademesinin altında) kopar: ayrılırken sıçrama olmaz
      const off = d.kind === 'orb' ? 0.15 : 0.15 + (this.nStages > 2 ? this.place.orb.len : 0);
      m.position.add(new THREE.Vector3(0, 0, -off * KM).applyQuaternion(m.quaternion));
      seen.add(d.id);
    }
    for (const [id, m] of this.debrisMeshes) if (!seen.has(id)) m.visible = false;
  }
  // yönelim: fizikteki kuaterniyon. Yüksek zaman hızında denetimsiz kademenin yavaş taklası (0,36°/s) saniyede onlarca tur gibi görünür (×1000'de 360°/s) ve hata
  // izlenimi verir: ekrandaki dönme hızı DEBRIS_SPIN_MAX ile sınırlanır (kare başına gerçek dönme, sınırı aşarsa aynı eksende sınır kadar uygulanır).
  turnDebris(m, q, dt) {
    const qn = this._dq1 || (this._dq1 = new THREE.Quaternion()), u = m.userData;
    qn.set(q[0], q[1], q[2], q[3]);
    if (!u.qTrue) { u.qTrue = qn.clone(); m.quaternion.copy(qn); return; }
    const dq = this._dq2 || (this._dq2 = new THREE.Quaternion());
    dq.copy(u.qTrue).invert().premultiply(qn);                                    // dq = qn · qTrue⁻¹ (eylemsiz çerçevede kare dönmesi)
    if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
    const ang = 2 * Math.acos(Math.min(1, dq.w)), lim = DEBRIS_SPIN_MAX * Math.max(1e-3, dt);
    if (ang <= lim) m.quaternion.copy(qn);                                        // yavaş: fizikle birebir
    else {
      const sn = Math.sqrt(Math.max(1e-12, 1 - dq.w * dq.w)), ax = this._dqA || (this._dqA = new THREE.Vector3());
      dq.setFromAxisAngle(ax.set(dq.x / sn, dq.y / sn, dq.z / sn), lim);
      m.quaternion.premultiply(dq).normalize();
    }
    u.qTrue.copy(qn);
  }
}
