// LS19 görüntüleyici: tek sahne, gerçek ölçek (1 birim = 1 km), kamera merkezli çizim + logaritmik derinlik.
// Dünya, Ay, Güneş, yıldızlar ve araç gerçek konum/yönelimlerinde; her kare fizikten gelen durumla güncellenir.
// World burada çizici, kare akışı (update) ve sinematik kiptir; öteki işler dosyanın sonunda karıştırılan modüllerde.
import * as THREE from 'three';
import { rocketOf } from './rockets.js';
import * as E from './engine.js';
import { HaloRef } from './halo.js';
import { AscentView } from './ascentview.js';
import { CameraRig } from './camerarig.js';
import { SkyView } from './skyview.js';
import { SurfaceView } from './surfaceview.js';
import { SceneLoad } from './sceneload.js';
import { SceneWarm } from './scenewarm.js';
import { SceneBuild } from './scenebuild.js';
import { PlanetBuild } from './planetbuild.js';
import { VehicleModels, MODEL_PLACE } from './vehiclemodels.js';
import { VehicleView } from './vehicleview.js';
import { SiteTerrain } from './siteterrain.js';
import { EarthLive } from './earthlive.js';
import { BodyLod, ATM_R } from './bodylod.js';
import { SceneLines, yeniIz } from './scenelines.js';
import { SceneLabels } from './scenelabels.js';
import { SceneLight } from './scenelight.js';
import { SceneFx } from './scenefx.js';
import { earthshine } from './bodyshaders.js';
import { m3ToQuat, unit3, conicEach } from './scenegeom.js';
import { mixin } from './mixin.js';

export { conicEach, MODEL_PLACE };

const { add, sub, scale, norm } = E;
const ORIJIN = [0, 0, 0];

// son işlem hattını (post.js) indir ve kur. Çizim çözünürlüğü: kademeye göre piksel oranı (post.js targetPixelRatio); 'ultra' = 4K iç çözünürlük.
// Kare süresi yetmezse kademe düşer (ultra → high → medium → low)
async function postKur(w, level) {
  const gl = w.renderer.getContext(), maxTex = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096);
  const PM = await import('./post.js');
  w._prOf = (l) => PM.targetPixelRatio(l, w.canvas.clientWidth, w.canvas.clientHeight, w._pr0 || 1, maxTex);
  const touch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  const uygun = () => (PM.wantsUltra({ touch, memGB: navigator.deviceMemory ?? 8, maxTex }) ? 'ultra' : 'high');
  return PM.Post.create(w.renderer, w.scene, w.camera, { level: level || uygun(),
    applyPixelRatio: (l) => w.renderer.setPixelRatio(w._prOf(l)),
    onLevel: (l) => {
      w.cine.level = l; w.resize(w.canvas.clientWidth, w.canvas.clientHeight);
      if (w._cineOnLevel) w._cineOnLevel(l);
    } });
}
async function sinemaAc(w, opts) {
  const pr0 = w._pr0 = w._pr0 || w.renderer.getPixelRatio();                   // çıkışta dönülecek oran: yükleme ve kademe değişikliğinden önce
  if (!w.post) {
    w._postLoad = w._postLoad || postKur(w, opts.level);
    try { w.post = await w._postLoad; } catch (e) { w._postLoad = null; throw e; }                    // yüklenemedi (ağ): sonraki deneme yeniden ister
  }
  w._pr0 = w._pr0 || pr0;                                                       // yüklenirken durdurulduysa silinmiştir
  w._cineOnLevel = opts.onLevel || null;
  if (opts.level && w.post.level !== opts.level) w.post.setLevel(opts.level);
  w.post.locked = !!opts.level;                                                 // sabit kalite (deneme/ayar): uyarlama kapalı
  w.renderer.setPixelRatio(w._prOf(w.post.level));
  w.cine.level = w.post.level;
}

export class World {
  constructor(canvas, labelsEl) {
    this.canvas = canvas; this.labelsEl = labelsEl;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.prMax = 0; this.syncDpr(); this.renderer.setPixelRatio(this.prMax);          // prMax: en yüksek çizim oranı (uyarlanır düşürme perfgov.js)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.watchContext(canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 1e-5, 1e11);
    this.cam = { mode: 'VEHICLE', az: -2.3, el: 0.22, dist: 0.055, auto: true, key: '' };
    this.trail = yeniIz();           // görevin izi (scenelines.js)
    this.kare = {};                  // o karenin ortak değerleri (update doldurur, alt adımlar okur); her karede aynı nesne
    this.labels = {};
    this.attQ = null;                // görüntülenen araç yönelimi (THREE.Quaternion): fizik motorundan gelir (durum x.q)
    this.nStages = 2;                // görev tasarımındaki kademe sayısı (2: TLI kademesi + iniş aracı; 3: + Ay yörünge kademesi)
    this.debrisMeshes = new Map();   // ayrılan kademe kimliği -> model
    // model yerleşimi (m): çan çıkışı z/yarıçap, iticiler halkası z/yarıçap, len: kademe boyu
    this.place = { lander: { exitZ: -1.6, exitR: 0.5, rcsZ: -0.4, rcsR: 1.7 }, orb: { exitZ: -3.28, exitR: 0.85, len: 3.4, rcsZ: -1.2, rcsR: 1.7 },
      stage: { exitZ: -16, exitR: 1.0, rcsZ: -14, rcsR: 1.5 } };
    this.thrS = {};                  // alev gazı yumuşatma durumu (S: TLI kademesi, O: Ay yörünge kademesi, L: iniş aracı)
    this.camBlend = null;            // otomatik kamera geçişi harmanı (yakın kipler arası)
    this.ready = false;
    this.cine = { on: false, lines: false, rig: null };        // sinematik kip (cinema.js yönetir): rig(x, info, world) → kamera pozu; lines: iz çizgileri görünsün
    this.post = null; this._postLoad = null; this._lastRender = 0;
  }
  watchContext(canvas) {
    // GPU bağlamı kaybolursa (sürücü sıfırlaması, bellek baskısı) ana dokular yeniden yüklenemez: çözülmüş bitmap'ler GPU'ya yüklenince bırakılır (bellek).
    // Geri gelince sayfa bir kez yenilenir; 30 sn içinde ikinci kayıpta döngüye girmesin diye yenilenmez, onContextProblem ile kullanıcıya bildirilir (dokular geri gelmez)
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ctxLost = true; this.ctxKayitta = !!this.kayitta; });
    // Video kaydı sürerken kaybolduysa (kayitta: exporter.js) kendiliğinden yenilenmez: kayıt hatayla biter, panel nedeni gösterir
    canvas.addEventListener('webglcontextrestored', () => {
      if (this.ctxKayitta) { if (this.onContextProblem) this.onContextProblem(); return; }
      let last = Date.now(); try { last = +sessionStorage.getItem('ls19.ctxReload') || 0; sessionStorage.setItem('ls19.ctxReload', String(Date.now()));
      } catch (err) { /* depolama kapalı: kayıplar sayılamaz, döngüye girmemek için yenilenmez, söylenir */ }
      if (Date.now() - last > 30000) location.reload(); else if (this.onContextProblem) this.onContextProblem();
    });
  }

  resetDynamic() {
    this.embT = null; this.plT = null; this.embRef = null; this.moonPathT = null; this.attQ = null; this._nDeb = undefined;
    if (this.puffs) { this.puffs.n = 0; this.puffs.group.visible = false; this.dust.n = 0; this.dust.group.visible = false; }
    for (const m of this.debrisMeshes.values()) m.visible = false;
    if (this.rcsSets) this.showRcs(null, null);
  }
  // tasarım: halo profilinde referans halo yörüngesini (Ay'a göre) örnekle
  setDesign(D) {
    this.haloPts = null;
    this.nStages = D && D.STAGES ? D.STAGES.length : 2;
    const rk = rocketOf(D && D.STAGES && D.STAGES[0] ? D.STAGES[0].rocket : null);
    this.setStageModel(rk.model);
    if (this.labels.stagetag) this.labels.stagetag.textContent = rk.stageNote || '';     // yakın planda TLI kademesinin ne olduğu
    if (D && D.profile === 'HALO' && D.HALO && D.HALO.patches) {
      const ref = new HaloRef(null, D.HALO.patches, D.HALO.tDep, D.HALO.tNri);
      this.haloPts = ref.sample(Math.max(600, D.HALO.T / 400)).map((q) => q.r);
    }
  }


  // ekran yoğunluğu → en yüksek çizim oranı (en çok 2×). Değiştiyse true; sinematik kipten dönüşte kullanılacak oran (_pr0) da yeni yoğunluğa taşınır
  syncDpr() {
    const m = Math.min(window.devicePixelRatio || 1, 2), eski = this.prMax;
    if (m === eski) return false;
    this.prMax = m; if (this._pr0 && eski) this._pr0 *= m / eski;
    return true;
  }
  // uyarlanır çözünürlük: tampon yeni orana göre yeniden boyutlanır
  setPixelRatio(r) { this.renderer.setPixelRatio(r); this.resize(this.canvas.clientWidth, this.canvas.clientHeight); }
  // cine.prOverride: video dışa aktarımı (exporter.js) tam çıktı boyunu ister (sinematik kademenin piksel oranı yerine)
  resize(w, h) {
    if (this.cine.on && this.post && this._prOf) this.renderer.setPixelRatio(this.cine.prOverride || this._prOf(this.post.level));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.post) this.post.setSize(...(this.cine.on ? [w, h] : [1, 1]));          // film dışında ara hedefler bellekte yer tutmaz (~200 MB)
  }

  // ortak kare yerleşimi (görev ve Canlı Gökyüzü): kamera yönü, Güneş yönü ve görüntüsü, Dünya/Ay konum ve yönelimi, yüzey parçaları, iniş arazisi.
  // Sahne kameraya göre çizilir (kamera orijinde): rel(p) dünya konumunu kameraya göre vektöre çevirir. Dönüş: { eye, rel, sd (Güneş yönü) }
  placeFrame(pose, sun, rm, Mitrf, Mme) {
    const eye = this.eye = pose.eye;
    const rel = (p, v = new THREE.Vector3()) => v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
    const yon = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), rel(pose.target), new THREE.Vector3(...pose.up));
    this.camera.position.set(0, 0, 0); this.camera.quaternion.setFromRotationMatrix(yon);
    this.camera.updateMatrixWorld(true);
    const sd = unit3(sub(sun, eye));
    this.earthU.sunDir.value.copy(unit3(sun));
    this.moonU.sunDir.value.copy(unit3(sub(sun, rm)));
    this.moonU.earthDir.value.copy(unit3(scale(rm, -1)));
    this.moonU.earthLit.value = earthshine(sun, rm);
    this.sunSprite.position.copy(sd).multiplyScalar(5e6);
    rel(ORIJIN, this.earth.position); this.earth.quaternion.copy(m3ToQuat(E.mT(Mitrf)));
    this.placeEarthShells();
    rel(rm, this.moon.position); this.moon.quaternion.copy(m3ToQuat(E.mT(Mme)));
    this.moonLodUpdate();
    if (this.moonLod === 0) this.bodyBand(this.moon, E.R_M - 10.1, E.R_M + 11.05);                    // LOLA kabartması −10…+11 km (+ kiriş hatası)
    if (this.texUp && !this.texUp.moon && this.moon.position.length() < 40 * E.R_M) this.upgradeTextures('moon');          // Ay'a yaklaşıldı (~70.000 km): tam çözünürlük
    this.updateTiles();
    if (this.terrainReady) this.placeTerrain(rm, Mme, eye, rel, sun);
    return { eye, rel, sd };
  }
  // atmosfer kabuğunun yeri ve çizilen yüzü, Dünya'nın ayrıntı düzeyi
  placeEarthShells() {
    this.atm.position.copy(this.earth.position); this.earthLodUpdate();
    this.atm.material.side = this.earth.position.length() < ATM_R ? THREE.BackSide : THREE.FrontSide;      // atmosferin içinden (kalkış): arka yüz
    // kalkışta kamera atmosferin içindeyken kabuk gök kubbesinden (ascentview.js, −9) ÖNCE çizilir: kubbe yerde opak, irtifayla saydamlaşır ve altından kabuk belirir.
    // Kubbenin üstüne çizilince tek saçılmalı kabuk ufukta gökyüzünü söndürüp koyu zeytin yeşili bir şerit bırakıyordu
    this.atm.renderOrder = this.asc && this.atm.material.side === THREE.BackSide ? -10 : 0;
    if (this.earthLod === 0) this.bodyBand(this.earth, E.R_E - 0.07, E.R_E);                          // ince ağ: yalnız ufkun berisindeki yamalar
  }

  // ---------------------------------------------------------------- kare güncelle
  update(x, extra) {
    if (!this.ready || !x) return;
    if (this.skyMode) this.setSkyMode(false);
    this.earthU.obsMode.value = 0;
    const f = this.beginFrame(x, extra), info = f.info;
    this.placeCamera(f);
    const rel = f.rel;
    rel(f.vehPos, this.vehicle.position); this.vehicle.quaternion.copy(this.attQ);
    if (this.cine.on && this.cine.place) this.cine.place(x, info, rel, this.attQ);          // fragmana eklenen nesneler (cinema.js: kullanıcının uydusu)
    this.updateVehicle(f);
    this.updateDebris(f);
    this.updateLight(f);
    this.updateFx(f);
    this.updateShadow(f);
    this.updateMarkers(f);
    this.updateLines(f);
    this.updateLabels(f);
    this.updateCelestial(f.t, f.rm, f.eye);
    // yıldızlar: aydınlık Ay yüzeyine ya da gündüz Dünya'ya pozlanan kamerada görünmez (Apollo fotoğraflarındaki gibi)
    const onSurface = extra.local && extra.local.p[2] < 30;
    this.starLight(onSurface ? 0.08 : 0.55);
    this.central = f.central; this.info = info;
    if (this.cine.on) this.applyCineVis();
  }
  // karenin ortak değerleri (this.kare): zaman, gök cisimleri, aracın yeri ve etkin kademesi. dt: gerçek zaman (sn), dtFx: efektlerde üst sınırlı
  beginFrame(x, extra) {
    const f = this.kare, t = x.t, rm = E.moonPos(t);
    f.x = x; f.extra = extra; f.t = t; f.rm = rm; f.sun = E.sunPos(t);
    f.dt = extra.dtReal || 0.016; f.dtFx = Math.min(0.1, f.dt);
    f.k = x.k; f.thr = x.thr || 0;
    f.central = norm(sub(x.r, rm)) < E.MOON_ZONE ? 'M' : 'E';
    const z = this.updateAttitude(x, f.central, rm);
    // model başvuru noktası: fiziksel nokta = iniş ayakları; model orijini gövde z boyunca 2.9 m yukarıda. Kalkışta roket tabanı = fiziksel nokta (rampaya oturur)
    f.vehPos = this.asc ? x.r.slice() : add(x.r, scale(z, 0.0029));
    f.info = { rm, central: f.central, vehPos: f.vehPos, drAxis: extra.drAxis, local: extra.local, axis: z };
    return f;
  }
  // araç yönelimi: fizik motoru taşır (x.q = gövde → ICRF kuaterniyonu, gövde +z itki ekseni; hız sınırlı, sürekli, itki bu eksen boyunca uygulanır). Görüntü yalnız çizer.
  // Dönüş: itki ekseni (ICRF)
  updateAttitude(x, central, rm) {
    if (!this.attQ) this.attQ = new THREE.Quaternion();
    if (x.q) this.attQ.set(x.q[0], x.q[1], x.q[2], x.q[3]);
    else this.attQ.copy(this.fallbackAttitude(x, central, rm, x.t));          // yönelimsiz fizik (uyumluluk kipi): kaba ideal yönelim
    const z = new THREE.Vector3(0, 0, 1).applyQuaternion(this.attQ);
    return [z.x, z.y, z.z];
  }
  // kamera pozu ve ona göre Güneş, Dünya, Ay, yüzey (placeFrame: skyview ile ortak)
  placeCamera(f) {
    const { x, t, sun, rm, info } = f, Mitrf = E.earthIcrfToItrf(t), Mme = E.moonIcrfToMe(t);
    this.autoCamera(x, info);
    const pose = this.kadrajla(this.blendedPose(x, info, f.dt)), { eye, rel, sd } = this.placeFrame(pose, sun, rm, Mitrf, Mme);
    f.target = pose.target; f.eye = eye; f.rel = rel; f.sd = sd;
    f.dCam = norm(sub(f.vehPos, eye));                                       // aracın kameraya uzaklığı (km)
  }

  render() {
    if (!this.ready || this.ctxLost) return;                       // bağlam kaybı: küre verisi yüklenince bırakıldı, sayfa yenilenene dek çizilemez
    const now = performance.now(), raw = (now - this._lastRender) / 1000 || 0.016, dt = Math.min(0.1, raw);
    this._lastRender = now; this.cloudFade(dt);
    if (this.cine.on && this.post && this.post.active) this.post.render(dt, raw); else this.renderer.render(this.scene, this.camera);
  }

  // sinematik kip: son işlem hattı (post.js) ilk kullanımda yüklenir; piksel oranı bellek için sınırlanır; işaretçi/etiket/çizgiler gizlenir (cinema.js çağırır)
  async setCinematic(on, opts = {}) {
    if (on) await sinemaAc(this, opts);
    else if (this._pr0) { this.renderer.setPixelRatio(this._pr0); this._pr0 = null; }
    this.cine.on = on;
    this.sunSprite.material.color.setScalar(on ? 3 : 1); this.sunSprite.scale.setScalar(on ? 0.03 : 0.09);
    this.expBase = on ? 0.92 : 1.0; this.renderer.toneMappingExposure = this.expBase * (this.expCur || 1);
    this.labelsEl.style.display = on ? 'none' : '';
    this.resize(this.canvas.clientWidth, this.canvas.clientHeight);
  }
  // Ay görevine ait her şey (araç, izler, kademeler, L1/L2, etiketleri): görev kurulmamışken ve Canlı Gökyüzü'nde
  gorevGizle() {
    if (!this.lMarkers) return;                                                         // sahne daha kurulmadı
    const D = [...this.debrisMarkers.values()];
    const gorev = [this.vehicle, this.vehMarker, this.osc, this.trailLineE, this.trailLineM, this.haloPath];
    for (const m of [...gorev, ...this.debrisMeshes.values(), ...D.map((e) => e.mk), ...this.lMarkers]) m.visible = false;
    for (const k of ['veh', 'lp', 'lp2', 'stagetag', ...D.map((e) => e.key)]) if (this.labels[k]) this.labels[k].style.display = 'none';
  }
  // sinematik kipte ekran işaretçileri ve çizgiler kapalı (iz çizgileri yalnız geniş çekimlerde, cine.lines)
  applyCineVis() {
    for (const o of [this.vehMarker, this.siteMarker, this.embMarker, ...this.lMarkers]) o.visible = false;
    for (const e of this.debrisMarkers.values()) e.mk.visible = false;
    for (const o of [this.moonPath, this.haloPath, this.earthAxis, this.moonAxis, this.earthMer, this.moonMer, this.embEarth, this.embMoon]) {
      o.visible = false;
    }
    this.osc.visible = this.osc.visible && !!this.cine.osc;                    // anlık yörünge elipsi yalnız istenen çekimlerde
    this.trailLineE.visible = this.trailLineM.visible = this.trailLineE.visible && !!this.cine.lines;            // kalkışta ve yüzeyde yine gizli
  }
}
mixin(World, AscentView, CameraRig, SkyView, SurfaceView, SceneLoad, SceneWarm, SceneBuild, PlanetBuild, VehicleModels, VehicleView, SiteTerrain,
  EarthLive, BodyLod, SceneLines, SceneLabels, SceneLight, SceneFx);
