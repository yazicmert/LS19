// LS19 görüntüleyici: tek sahne, gerçek ölçek (1 birim = 1 km), kamera merkezli çizim + logaritmik derinlik.
// Dünya, Ay, Güneş, yıldızlar ve araç gerçek konum/yönelimlerinde; her kare fizikten gelen durumla güncellenir.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { makeUpperStage } from './rocketmodels.js';
import { rocketOf } from './rockets.js';
import * as E from './engine.js';
import { loadTerrain, terrainBasis, HOLE_R } from './terrain.js';
import { israrla } from './israr.js';
import { VIEW, DEFAULT_SITE } from './moonsite.js';
import { BODIES } from './ephem.js';
import { HaloRef } from './halo.js';
import { AscentView } from './ascentview.js';
import { CameraRig } from './camerarig.js';
import { SkyView } from './skyview.js';
import { SurfaceView, EARTH_E2 } from './surfaceview.js';
import { VS_BODY, FS_EARTH, VS_ATM, FS_ATM, FS_MOON, EARTHSHINE, earthshine } from './bodyshaders.js';
import { patchRanges } from './bodyband.js';
import { sphereGeometry, releaseAfterUpload, pickLod, chordSag as sag, screenErr, m3ToQuat, glowTexture, ringTexture, unit3, conicEach, conicPoints, SUN_I } from './scenegeom.js';
import { mixin } from './mixin.js';
import { meter, adapt, sunVisible } from './pozlama.js';

export { conicEach, conicPoints };
import { PLANETS, poleVec, PLANET_VIS, planetMaterial, atmosphereMesh, ringMaterial } from './planets.js';
import { makeSpaceEnv, ENV_HALF_DEG, makePlume, plumeGeometry, setPlume, plumeTick, makeGlow, Particles } from './fx.js';
import { PointStore, synodicBasis, moonSynodic, fillMoonSynodic } from './pointstore.js';
import { mergeByMaterial } from './meshmerge.js';
import { modelDoku } from './modeldoku.js';
import { loadTextures, lowMemory } from './texload.js';
import { TEX, UPGRADE, laterKeys, moonFirst, vehicleFirst } from './texplan.js';


const { add, sub, scale, dot, cross, norm, unit } = E;
const ATM_K = 5.5;                        // atmosfer saçılmasının pozlaması (FS_ATM; diğer cisimlerle aynı tonlamada dengeli)
const EARTH_I = 1.15;                    // Dünya (bulutlar ve okyanus yansıması parlak olduğundan düşük)
const KM = 0.001;                        // m -> km
// Dünya küresinin ayrıntı düzeyi (LOD). Dünya küresi yer değiştirmesizdir (useHeight 0): köşeler yalnız şekli taşır, iki ağ arasındaki fark yalnız kiriş hatasıdır.
// Hata sınırı: 1024×512 ve 256×128 ızgarada her dörtgen Δ = 2π/nLon kenarlı iki dik üçgen; en büyük üçgen ekvatorda, çevrel açısal yarıçapı ρ = Δ/√2
// (hipotenüs ortası). Düzlem ile küre arasındaki en büyük uzaklık (sagitta) s = R(1 − cos ρ) ≈ RΔ²/4 (256'da 0,96 km, 1024'te 0,06 km). Kutup yelpazesindeki
// doku kayması da ≤ RΔ²/4 (teğet). Görünen herhangi bir yüzey noktasının kameraya uzaklığı ≥ h = d − R olduğundan s kadar kayma ekranda ≤ s/h radyan;
// piksel/radyan: (tampon yüksekliği / 2) / tan(fov/2), görüntü köşesine doğru büyüme payıyla × (1 + tan²(fov/2)(1 + en-boy²)) (merkezde 1, köşede ~1,9).
// Kaba ağ bu üst sınır EARTH_LOD_IN pikselin altındayken çizilir, EARTH_LOD_OUT'u aşınca ince ağa dönülür (histerezis bandı: eşikte titreme olmaz).
// Örnek (800×450, fov 50°): kaba ağa geçiş ~4.400 km yükseklikten öte (2× piksel oranlı 1080p'de ~21.000 km); park yörüngesi (~180 km) hep ince ağda kalır.
// Uzakta (küre ekranda küçükken) 64×32 ve 32×16 düzeyleri: aynı ölçütle seçilir (pickLod; gezegenlerdeki skyview.js ayrıntı düzeyiyle aynı). Ör. Saptırma ve
// Lagrange görünümlerinde Dünya, atmosfer ve Ay 0–4 piksel iken 65.536'şar üçgenle çiziliyordu; bu sahnelerde karenin yarısından fazlası onlara gidiyordu.
const EARTH_SEG = [[1024, 512], [256, 128], [64, 32], [32, 16]];
const BODY_PATCH = [32, 32];                                                                    // ince ağın ufuk yamaları: 32 satır × 32 sütun (16 × 32 = 512 yama)
const fullGroup = (g) => { g.addGroup(0, Infinity, 0); return g; };                             // malzeme dizisi: grubu olmayan ağ hiç çizilmez
const EARTH_SAG = EARTH_SEG.map(([n]) => sag(E.R_E, n));
const ATM_R = E.R_E * 1.0125, ATM_SAG = EARTH_SEG.map(([n]) => sag(ATM_R, Math.min(n, 256)));      // atmosfer kabuğu en ince 256×128
// Ay küresi LOD'u: kaba ağın köşeleri ince ağınkilerin alt kümesi (aynı uv, aynı LOLA yer değiştirmesi), bu yüzden hata ≤ kaba kiriş sapması +
// bir kaba hücre (4×4 ince hücre) içindeki en büyük yükseklik farkı. O fark tam ve düşük bellek yükseklik haritalarında en çok 8,93 km ölçüldü
// (tools/ay_lod.py; sabit bunun altına düşerse araç hata verir). Kamera ile görünür yüzey arasındaki en kısa uzaklık ≥ d − (R_ay + 11,05 km).
// Daha kaba düzeylerde hücre 16×16 (64×32) ve 32×32 (32×16) ince hücre: ölçülen en büyük farklar 12,39 ve 14,20 km.
const MOON_RELIEF = [0, 9.5, 13, 15];                                                          // km, düzey başına (0: ince ağın kendisi)
const MOON_ERR = EARTH_SEG.map(([n], i) => sag(E.R_M, n) + MOON_RELIEF[i]);
const EARTH_LOD_IN = 0.2, EARTH_LOD_OUT = 0.3;                                                 // piksel (en kötü durum üst sınırı; kenar yumuşatmalı sınırda < 24/255 fark)
// model malzemelerinin PBR değerleri [metalik, pürüzlülük] (kaynak: NASA modellerindeki Maya "blinn" malzemeleri, adlarıyla)
const PBR = {
  lander: { 'blinn1SG.002': [0.55, 0.36], 'blinn4SG.002': [0.4, 0.4], 'blinn5SG.002': [0.35, 0.5], 'blinn2SG.002': [0.4, 0.42], 'blinn6SG.001': [0.1, 0.6], 'initialShadingGr.001': [0.45, 0.4],
    'blinn9SG.001': [0.55, 0.38], 'blinn3SG.001': [0.4, 0.4], 'blinn7SG.002': [0.05, 0.45], 'blinn8SG.001': [0.4, 0.4], 'blinn12SG.001': [0.4, 0.4], 'blinn10SG.001': [0.55, 0.36] },
  orb: { 'blinn2SG': [0.4, 0.45], 'blinn11SG': [0.05, 0.5], 'blinn4SG': [0.4, 0.42], 'blinn13SG': [0.3, 0.5], 'apollohorns_blin': [0.6, 0.34] },
  stage: { 'blinn1SG': [0.0, 0.42], 'blinn2SG': [0.05, 0.6], 'blinn5SG': [0.25, 0.5] } };

// ------------------------------------------------------------------ dünya
// ayrılan kademelerin ekrandaki en büyük dönme hızı (rad/s gerçek zaman): 0,2 rad/s ≈ 11°/s (bir tur ~31 s); ×1 ve düşük hızlarda fizikteki dönme bunun çok altındadır
const DEBRIS_SPIN_MAX = 0.2;
// model dosyalarının yerleşim sayıları (glTF sahne extras'ı: çan çıkışı z/yarıçap, iticiler halkası z/yarıçap, len: kademe boyu; m). Modeller ertelenince
// (vehicleFirst) alevler ve iticiler bu sayılarla kurulur; model gelince aynı değerleri yazar (test_texplan.js dosyalarla karşılaştırır)
export const MODEL_PLACE = { lander: { exitZ: -2.65, exitR: 0.4, rcsZ: -0.26, rcsR: 1.5 }, stage: { exitZ: -8.96, exitR: 0.92, rcsZ: -7, rcsR: 2.15 }, orb: { exitZ: -6.19, exitR: 1.09, len: 4.55, rcsZ: -1.3, rcsR: 1.95 } };
const MODEL_KINDS = Object.keys(MODEL_PLACE);
export class World {
  constructor(canvas, labelsEl) {
    this.canvas = canvas; this.labelsEl = labelsEl;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.prMax = 0; this.syncDpr(); this.renderer.setPixelRatio(this.prMax);          // prMax: en yüksek çizim oranı (uyarlanır düşürme perfgov.js)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // GPU bağlamı kaybolursa (sürücü sıfırlaması, bellek baskısı) ana dokular yeniden yüklenemez: çözülmüş bitmap'ler GPU'ya yüklenince bırakılır (bellek).
    // Geri gelince sayfa bir kez yenilenir; 30 sn içinde ikinci kayıpta döngüye girmesin diye yenilenmez, onContextProblem ile kullanıcıya bildirilir (dokular geri gelmez)
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ctxLost = true; this.ctxKayitta = !!this.kayitta; });
    // Video kaydı sürerken kaybolduysa (kayitta: exporter.js) kendiliğinden yenilenmez: kayıt hatayla biter, panel nedeni gösterir
    canvas.addEventListener('webglcontextrestored', () => {
      if (this.ctxKayitta) { if (this.onContextProblem) this.onContextProblem(); return; }
      let last = Date.now(); try { last = +sessionStorage.getItem('ls19.ctxReload') || 0; sessionStorage.setItem('ls19.ctxReload', String(Date.now())); } catch (err) { /* depolama kapalı: kayıplar sayılamaz, döngüye girmemek için yenilenmez, söylenir */ }
      if (Date.now() - last > 30000) location.reload(); else if (this.onContextProblem) this.onContextProblem();
    });
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 1e-5, 1e11);
    this.cam = { mode: 'VEHICLE', az: -2.3, el: 0.22, dist: 0.055, auto: true, key: '' };
    this.trail = { E: new PointStore(), M: new PointStore(), S: new PointStore(), SM: new PointStore() };          // Dünya ve Ay merkezli iz (düz Float64 depolar); S: Dünya merkezli izin Ay'la dönen çerçevedeki koordinatları
    this.labels = {};
    this.attQ = null;                // görüntülenen araç yönelimi (THREE.Quaternion): fizik motorundan gelir (durum x.q)
    this.nStages = 2;                // görev tasarımındaki kademe sayısı (2: TLI kademesi + iniş aracı; 3: + Ay yörünge kademesi)
    this.debrisMeshes = new Map();   // ayrılan kademe kimliği -> model
    this.place = { lander: { exitZ: -1.6, exitR: 0.5, rcsZ: -0.4, rcsR: 1.7 }, orb: { exitZ: -3.28, exitR: 0.85, len: 3.4, rcsZ: -1.2, rcsR: 1.7 }, stage: { exitZ: -16, exitR: 1.0, rcsZ: -14, rcsR: 1.5 } };   // model yerleşimi (m): çan çıkışı z/yarıçap, iticiler halkası z/yarıçap, len: kademe boyu
    this.thrS = {};                  // alev gazı yumuşatma durumu (S: TLI kademesi, O: Ay yörünge kademesi, L: iniş aracı)
    this.camBlend = null;            // otomatik kamera geçişi harmanı (yakın kipler arası)
    this.ready = false;
    this.cine = { on: false, lines: false, rig: null };        // sinematik kip (cinema.js yönetir): rig(x, info, world) → kamera pozu; lines: iz çizgileri görünsün
    this.post = null; this._postLoad = null; this._lastRender = 0;
  }

  // Yükleme hattı: dokular (texload.js: ana iş parçacığı dışında çözme, GPU'ya kareler arasında yükleme), arazi verisi ve modeller birlikte iner;
  // sahne kurulunca gölgelendiriciler önceden derlenir (ilk çizim derleme için donmasın). Dokular her cihazda önce önceden küçültülmüş (_lo)
  // dosyalardan gelir (masaüstünde ~29 MB yerine ~9 MB); masaüstü tam çözünürlüğü sonra alır (upgradeTextures).
  // İnmeyen her doku ve model yer tutucuyla kurulur ve artan aralıkla yeniden istenir (israr.js): tek bir ağ hatası oturum boyunca eksik görüntü bırakmaz.
  async load(base, onProgress = () => {}) {
    this.base = base;
    const search = typeof location !== 'undefined' ? location.search : '';
    // Ay ve bulut dokuları ilk görüntüyü beklemez (texplan.js laterKeys): sahne yer tutucularla kurulur, dokular sonra iner (startMoonLo, startClouds)
    const deferMoon = !moonFirst(search), later = laterKeys(search), first = TEX.filter((s) => !later.includes(s.key));
    const deferModels = !vehicleFirst(search);
    const lowmem = this.lowMem = lowMemory(), total = first.length * 2 + (deferModels ? 2 : 5); let done = 0;       // doku başına 2 adım (çözüldü, GPU'da) + arazi verisi + 3 model + derleme
    const tick = (n) => { done++; onProgress(Math.min(1, done / total), n); };
    const aglar = this.inceAglar();                                        // dokular inerken iş parçacığında
    const [T, dem, models] = await Promise.all([loadTextures(this.renderer, base, { specs: first, lowmem: true, conc: lowmem ? 2 : 3, tick }),
      this.siteDem(DEFAULT_SITE).then((d) => { tick('dem'); return d; }), deferModels ? {} : this.fetchModels(MODEL_KINDS, tick)]);          // NASA resmî Apollo modelleri: LM, S-IVB, hizmet modülü (tools/apollo_modelleri.mjs)
    this.texKat = {}; for (const [k, t] of Object.entries(T)) if (t) this.texKat[k] = 1;
    this.modelVar = {}; for (const k of MODEL_KINDS) { if (models[k]) this.modelVar[k] = true; else Object.assign(this.place[k], MODEL_PLACE[k]); }
    this.aglar = await aglar;
    this.build({ ...T, dem, ...models });
    if (later.includes('clouds')) this.startClouds();                     // ilk görüntünün dokuları indi: bant genişliği boş
    await this.precompile(); tick('gölgelendiriciler');
    this.ready = true;
    this.modelsDeferred = MODEL_KINDS.some((k) => !this.modelVar[k]);     // eksik araç modelleri yükleme örtüsü kalkınca iner (startModels); araç görünürse hemen (modelWait)
    this.moonDeferred = deferMoon;                                        // Ay dokuları yükleme örtüsü kalkınca iner (startMoonLo; app.js reveal); Ay yakınsa hemen (moonTexWait)
    this.texIsrar(first.map((s) => s.key), 1);                            // ilk yüklemede inmeyenler
    // masaüstü: Dünya ve yıldızların tam çözünürlüğü ilk görüntüden kısa süre sonra; Ay'ınki kamera yaklaşınca (placeFrame). Veri tasarrufunda yükseltme yok.
    const saveData = typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData;
    if (!lowmem && !saveData) { this.texUp = {}; setTimeout(() => this.netTurn().then(() => this.upgradeTextures('earth')), 1500); }
  }
  // Dünya ve Ay'ın ince ağları (kurework.js) → { dunya, ay }; iş parçacığı yoksa, hata verirse ya da 4 sn'de yetişmezse null: build ağları kendisi kurar
  async inceAglar(ms = 4000) {
    let w = null, z = 0;
    try {
      w = new Worker(new URL('./kurework.js', import.meta.url), { type: 'module', name: 'ls19:kure' });
      return await new Promise((ok, no) => { z = setTimeout(() => ok(null), ms); w.onmessage = (e) => ok(e.data); w.onerror = w.onmessageerror = () => no(new Error('kurework')); w.postMessage({ Re: E.R_E, Rm: E.R_M, seg: EARTH_SEG[0], patch: BODY_PATCH }); });
    } catch (e) { return null; } finally { clearTimeout(z); if (w) w.terminate(); }
  }
  // Büyük dokuların ve modellerin ağ sırası: yükleme örtüsü kalkınca (revealed; app.js), canlı katmanın asıl verisi (netFirst: uydu listesi, app.js initSky)
  // indikten sonra. Birlikte inince yavaş ağda uydular en sona kalıyordu. İki bekleyişin de üst sınırı var; Ay görevinde netFirst yoktur, beklenmez
  async netTurn(revealMs = 30000, firstMs = 15000) {
    const wait = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(r, ms))]);
    if (!this.isRevealed) await wait(this.revealP || (this.revealP = new Promise((r) => { this.revealDone = r; })), revealMs);
    await wait(this.netFirst, firstMs);
  }
  revealed() { this.isRevealed = true; if (this.revealDone) this.revealDone(); }
  // bulut dokusu (küçük): kurulumdan sonra iner, gelince ~1 sn'de belirir (cloudFade). Tam çözünürlüğü upgradeTextures seçer
  startClouds() {
    this.earthU.cloudOn.value = 0;
    this.texIsrar(['clouds'], 1);
  }
  // geçici hareket: yüzey parçaları yükleniyor ya da geçiyor, kamera geçişi, bulutlar beliriyor (app.js çizim hızı)
  get akiyor() { const u = this.earthU && this.earthU.cloudOn; return !!(this.tilesBusy || this.camBlend || (u && u.value < 1 && this.texKat && this.texKat.clouds)); }
  cloudFade(dt) { const u = this.earthU && this.earthU.cloudOn; if (u && u.value < 1 && this.texKat.clouds) u.value = Math.min(1, u.value + dt); }
  // Dokunun sahnedeki katı (texKat): yok 0, küçük 1, tam 2. Yalnız uygulanan doku sayılır; bir dokuya daha düşük kat sonradan yazılmaz
  eksikDoku(keys, kat) { return TEX.filter((s) => keys.includes(s.key) && (this.texKat[s.key] || 0) < kat); }
  // eksik dokuları indir ve uygula → hepsi istenen kata ulaştı mı. Tam çözünürlük kullanıcı gezinirken iner: düşük öncelik, tek tek, GPU yüklemesi tarayıcı boştayken
  async texGetir(keys, kat) {
    const specs = this.eksikDoku(keys, kat); if (!specs.length) return true;
    const o = kat === 2 ? { lowmem: false, conc: 1, priority: 'low', idle: true } : { lowmem: true, conc: 2, priority: 'low' };
    // tam çözünürlükte her doku ekran kartına geçince ayrı karede devreye girer: aktarım ilk çizimde biter, üçü aynı karede girince o kare üçünü birden
    // bekliyordu (yazılım çiziminde 2 sn donma; docs/performans.md §22)
    if (kat === 2) o.hazir = (k, t) => this.applyUpgrade({ [k]: t }, kat);
    const T = await loadTextures(this.renderer, this.base, { specs, ...o }).catch(() => ({}));
    if (kat !== 2) this.applyUpgrade(T, kat);
    return !this.eksikDoku(keys, kat).length;
  }
  texIsrar(keys, kat) { return israrla(() => this.texGetir(keys, kat)); }
  // önceden küçültülmüş dokuları tam çözünürlüklüleriyle değiştir; ilk deneme beklenir, inmeyenler arkada yeniden denenir.
  // Yüzey parçaları aynı uniform nesnelerini paylaşır ({ ...eu }): değer burada değişince onlarda da değişir.
  async upgradeTextures(group) {
    if (!this.texUp || this.texUp[group]) return;
    this.texUp[group] = 'iniyor';
    const isler = [this.texIsrar(UPGRADE[group].filter((k) => k !== 'clouds'), 2)];
    await isler[0].ilk;
    // statik bulut dokusu (8192×4096, ~6,5 MB) en sona: görev gününün gerçek bulutları (setRealClouds) gelirse bulut onlardan okunur, statik doku yalnız
    // buzul ve kapsam boşluğunda kullanılır (bodyshaders.js cloudAt) ve orada önceden küçültülmüş 4096×2048'lik doku yeter: tam doku hiç indirilmez.
    // Gerçek bulutlar gelmezse (bulut=0, ağ hatası, istenmedi) eskisi gibi indirilir.
    if (UPGRADE[group].includes('clouds')) {
      await this.realCloudsSettled();
      isler.push(israrla(async () => { this.texUp.cloudsSkipped = this.earthU.useReal.value > 0.5; return this.texUp.cloudsSkipped || this.texGetir(['clouds'], 2); }));
    }
    const bitti = async (p) => (await Promise.all(isler.map((x) => x[p]))).every(Boolean);
    this.texUp[group] = (await bitti('ilk')) ? 'tamam' : 'eksik';
    if (this.texUp[group] === 'eksik') bitti('son').then((t) => { if (t) this.texUp[group] = 'tamam'; });
  }
  // araç modelleri: istenen türler → { tür: sahne } (inmeyen tür yok)
  async fetchModels(kinds, tick = () => {}) {
    const gl = new GLTFLoader(), M = {}; gl.setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(kinds.map((k) => gl.loadAsync(`${this.base}models/${k}.glb`).then((g) => { M[k] = modelDoku(g.scene); tick(`${k}.glb`); }, () => tick(k + ' (yok)'))));
    return M;
  }
  // eksik modelleri indir ve yerlerine koy → hepsi geldi mi
  async modelGetir() {
    const M = await this.fetchModels(MODEL_KINDS.filter((k) => !this.modelVar[k]));
    this.applyModels(M); for (const k of Object.keys(M)) this.modelVar[k] = true;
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
    const slotOf = (g) => (g ? g.children.find((c) => c.userData.modelSlot) : null);
    const sivb = this.stageModels && this.stageModels.sivb ? this.stageModels.sivb.group : this.stageModel;
    const holders = { lander: [this.landerModel], stage: [sivb, this.stageKey === 'sivb' ? this.stackStage : null], orb: [this.orbModel, this.orbStage] };
    let degisti = false;
    for (const kind of MODEL_KINDS) {
      const old = slotOf(holders[kind][0]), cizim = kind === 'orb' && old && old.userData.yerTutucu;
      const src = M[kind] ? this.prepModel(M[kind], kind) : cizim ? this.makeOrbitalStage() : null;
      if (!src) continue;
      let inner = slotOf(src);
      if (!inner) { inner = new THREE.Group(); while (src.children.length) inner.add(src.children[0]); }       // çizimle kurulan kademe: parçalar doğrudan grupta
      inner.userData.modelSlot = true; degisti = true;
      if (old) old.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material) o.material.dispose(); } });   // yer tutucu (kopyalar aynı geometriyi paylaşır)
      holders[kind].forEach((g, i) => { const s = slotOf(g); if (!g || !s) return; g.remove(s); g.add(i ? inner.clone() : inner); });
      if (kind === 'orb' && this.flameO) this.flameO.position.z = this.place.orb.exitZ;                 // çizilen kademenin çanı modelinkinden kısa: alev çıkışa taşınır
    }
    if (!degisti) return;
    for (const m of this.debrisMeshes.values()) this.scene.remove(m);
    this.debrisMeshes.clear();
    this.warm([this.landerModel, sivb, this.orbModel]);                  // yeni malzemelerin programları çizimden önce
  }
  // ertelenen Ay dokularını başlat (bir kez): yükleme örtüsü kalkınca ya da kamera Ay'a yaklaşınca. İlk görüntüye gereken verilerle (efemeris, görev
  // durumu) bant genişliği paylaşılmasın diye örtü kalkmadan başlamaz
  // (küçük dosyalar, düşük öncelikle). O sırada tam çözünürlük uygulandıysa küçükler atılır (applyUpgrade); inmediyse küçükler kalır
  startMoonLo() {
    if (!this.moonDeferred) return;
    this.moonDeferred = false; this.moonPending = true;
    this.texIsrar(UPGRADE.moon, 1).ilk.finally(() => { this.moonPending = false; });
  }
  // Ay dokuları henüz yokken kamera Ay'a yakın mı (~40 Ay yarıçapı, tam çözünürlük eşiği): yükleme örtüsü dokuları bekler (app.js reveal); indirme hemen başlar
  moonTexWait() {
    if (!(this.moonDeferred || this.moonPending) || !this.moon || !(this.moon.position.length() < 40 * E.R_M)) return false;
    this.startMoonLo(); return true;
  }
  // gerçek bulut isteğinin sonucunu bekle; istek yoksa en çok waitMs bekler (gökyüzüyle açılışta tasarım olmayabilir). Sonuçtan sonra useReal okunur
  async realCloudsSettled(waitMs = 20000) {
    const t0 = performance.now();
    while (!this.realP && performance.now() - t0 < waitMs) await new Promise((r) => setTimeout(r, 500));
    if (this.realP) await this.realP.catch(() => false);
    while (this.realBusy) await this.realBusy.catch(() => null).then(() => new Promise((r) => setTimeout(r, 0)));     // aynı gün ikinci istek hemen döner: sürmekte olan indirme beklenir
  }
  // gelen dokuları sahneye koy (kat: 1 küçük, 2 tam); kullanılmayan her doku atılır (GPU belleği)
  applyUpgrade(T, kat = 1) {
    const eu = this.earthU, mu = this.moonU, varKat = this.texKat;
    const slot = { day: [eu, 'dayMap'], night: [eu, 'nightMap'], clouds: [eu, 'cloudMap'], spec: [eu, 'specMap'], enorm: [eu, 'normalMap'], mcol: [mu, 'colorMap'], mnorm: [mu, 'normalMap'], mh: [mu, 'heightMap'] };
    // eski dokuyu kullanan her malzemede (iniş arazisi Ay renk dokusunu map olarak kullanır) ve uniform'da yenisiyle değiştir: atılan doku bir daha
    // çizilirse kapatılmış bitmap'ten yeniden yüklenmeye çalışılır (WebGL hatası, siyah yüzey)
    const swap = (old, t) => this.scene.traverse((o) => {
      for (const m of o.material ? [].concat(o.material) : []) {
        for (const k of Object.keys(m)) if (m[k] === old) { m[k] = t; m.needsUpdate = true; }
        if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value === old) u.value = t;
      }
    });
    for (const [k, t] of Object.entries(T)) {
      if (!t) continue;                                                            // inmediyse eldeki kalır
      if ((varKat[k] || 0) >= kat) { t.dispose(); continue; }                      // bu arada aynı ya da daha yüksek kat uygulandı
      const old = k === 'stars' ? this.stars.material.map : slot[k][0][slot[k][1]].value;
      if (old) swap(old, t); else { this.stars.material.map = t; this.stars.material.needsUpdate = true; }          // yıldız dokusu ilk yüklemede inmediyse malzemede map yoktur
      varKat[k] = kat;
      if (k === 'mh') { mu.hSize.value.set(...t.userData.size); mu.useHeight.value = 1; }      // ertelenmiş yüklemede kabartma ilk kez burada açılır
      if (old && !old.isDataTexture) old.dispose();
    }
  }
  // yıldızların parlaklığı (0–1); doku yokken karanlık: dokusuz küre düz gri gökyüzü çizerdi
  starLight(k) { this.stars.material.color.setScalar(this.stars.material.map ? k : 0); }
  // Programları (gölgelendirici bağlama) ilk çizimden önce derle: KHR_parallel_shader_compile varsa ana iş parçacığını tutmadan.
  // Eşzamanlı hata denetimi paralel derlemeyi engeller: derleme sırasında kapatılır, sonra bağlama durumu toplu denetlenir.
  // Program anahtarı görünür nokta ışığı sayısını taşır: araç (iniş motorunun ışığı) gizliyken sayı 1'den 0'a düşer, açılışta derlenen programlar kullanılmaz ve
  // ilk karede yeniden derlenirdi (performans.md §22). Görünen nokta ışığı yoksa yerine parlaklığı sıfır yedek ışık sayılır: sayı hep 1, görüntü aynı.
  isikDengele() {
    const gorunur = (o) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === this.scene) return true; } return false; };
    this.yedekIsik.visible = !(gorunur(this.engineLight) || (this.asc && this.asc.plumeLight && gorunur(this.asc.plumeLight)));
  }
  async precompile() {
    this.isikDengele();
    const r = this.renderer, gl = r.getContext(), was = r.debug.checkShaderErrors;
    // bindirme parçalarının (WELD/HLS, Kaguya) saydam geçiş programları da: derleme boyunca sahnede görünmez boyutta bir mesh; malzeme atılmaz (program önbellekte kalır)
    const warm = [this.earthWeld, this.earthHls, this.moonTiles2].filter((L) => L && L.overlay).map((L) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1e-6, 1e-6), L.warmMaterial()); o.frustumCulled = false; this.scene.add(o); return o; });
    this.warmMats = warm.map((o) => o.material);
    try {
      r.debug.checkShaderErrors = false;
      if (r.extensions.has('KHR_parallel_shader_compile')) await Promise.race([r.compileAsync(this.scene, this.camera), new Promise((res) => setTimeout(res, 10000))]);          // takılırsa ilk çizimde derlenir
      else r.compile(this.scene, this.camera);                                                    // eklenti yok: eşzamanlı derle (yine de ilk çizim karesinden önce, yükleme ekranındayken); compileAsync uyarı basardı
    } catch (e) { /* ilk çizimde derlenir */ } finally { r.debug.checkShaderErrors = was; for (const o of warm) { this.scene.remove(o); o.geometry.dispose(); } }
    for (const p of r.info.programs || []) if (p.program && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error('Gölgelendirici bağlanamadı:', gl.getProgramInfoLog(p.program));
  }
  // O ana kadar çizilmemiş (gizli) nesnelerin ilk çizimi yükleme örtüsü altında (app.js › reveal, ilk gerçek kareden hemen sonra): motor alevleri ve ışıma
  // sprite'ları ilk kez TLI yanmasında görünür; derlenmiş programın ilk kullanımı (three'nin eşzamanlı hata/uniform sorgusu, bazı sürücülerde ertelenmiş derleme)
  // uçuşun ortasında 0,5–0,8 sn kilitliyordu (performans.md §18). Vekiller asıl malzemeyle, asıl sahnenin ışıklarıyla (program anahtarı aynı) tuvale 1×1 makasla
  // çizilir; sahnenin geri kalanı o an gizlenir.
  // Kapsam yalnız araç (alevler, RCS, ışımalar) ve parçacıklar: sahnenin geri kalanındaki gizli katmanların dokuları ertelenmiş kalır (§15–§17).
  primeHidden() {
    const r = this.renderer, S = this.scene, prox = [], hid = [];
    const hidden = (o) => { for (let p = o; p && p !== S; p = p.parent) if (!p.visible) return true; return false; };
    for (const root of [this.vehicle, this.dust && this.dust.group, this.puffs && this.puffs.group]) if (root) root.traverse((o) => {
      if (!o.material || !hidden(o)) return;
      const p = o.isSprite ? new THREE.Sprite(o.material) : o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, o.material, 1) : o.isPoints ? new THREE.Points(o.geometry, o.material) : o.isMesh && !o.isSkinnedMesh ? new THREE.Mesh(o.geometry, o.material) : null;
      if (p) { p.receiveShadow = o.receiveShadow; p.castShadow = o.castShadow; p.frustumCulled = false; prox.push(p); }
    });
    if (!prox.length) return 0;
    for (const c of S.children) if (!c.isLight && c.visible) { c.visible = false; hid.push(c); }
    S.add(...prox);
    try { r.setScissorTest(true); r.setScissor(0, 0, 1, 1); r.render(S, this.camera); } catch (e) { /* ilk görünüşte çizilir */ } finally {
      r.setScissorTest(false); S.remove(...prox); for (const c of hid) c.visible = true;
      for (const p of prox) if (p.isInstancedMesh) p.dispose();
    }
    return prox.length;
  }

  // Sonradan eklenen katmanların (gökyüzü noktaları, uydu aile modelleri) programlarını ilk çizimlerinden önce derle; yoksa veri gelince ilk karede derlenip
  // ana iş parçacığını tutuyordu (docs/performans.md §17). Aynı geometri ve malzemeyle vekiller geçici bir sahneye konur ve yalnız onlar derlenir; ışıklar ve sis
  // asıl sahneden gelir (three r170: compile(nesneSahnesi, kamera, hedefSahne)). Bütün sahne derlenseydi bu görünümde hiç çizilmeyen nesnelerin programları da
  // derlenirdi (gökyüzüyle açılışta 16 fazla program). Paralel derleme varsa ana iş parçacığı tutulmaz.
  async warm(objs) {
    this.isikDengele();
    const r = this.renderer, tmp = new THREE.Scene();
    for (const root of objs) if (root) root.traverse((o) => {
      if (!o.material || !o.geometry) return;
      const p = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, o.material, 1) : o.isPoints ? new THREE.Points(o.geometry, o.material) : o.isLine ? null : o.isMesh ? new THREE.Mesh(o.geometry, o.material) : null;
      if (p) { p.receiveShadow = o.receiveShadow; p.castShadow = o.castShadow; tmp.add(p); }
    });
    if (!tmp.children.length) return;
    // ışık durumu program anahtarına girer: kare çizileceği ışıklarla çağrılmalı (app.js › skyFrame). Hata denetimi ilk kullanımda yapılır (checkShaderErrors).
    try {
      if (r.extensions.has('KHR_parallel_shader_compile')) await Promise.race([r.compileAsync(tmp, this.camera, this.scene), new Promise((res) => setTimeout(res, 10000))]);
      else r.compile(tmp, this.camera, this.scene);                     // r170: nesneler 1. sahneden, ışık/sis hedef sahneden
    } catch (e) { /* ilk çizimde derlenir */ }
  }

  build(A) {
    const S = this.scene;
    const flat = (c) => { const d = new THREE.DataTexture(new Uint8Array(c), 1, 1); d.needsUpdate = true; return d; };
    // yıldızlar
    const starGeo = sphereGeometry(1e7, 64, 32);
    // Ay renk dokusu sonra inerse yer tutucu: iniş arazisi malzemesi aynı programla (map'li) derlensin; doku gelince yerine geçer (applyUpgrade)
    const mcol = A.mcol || flat([150, 150, 150, 255]); if (!A.mcol) mcol.colorSpace = THREE.SRGBColorSpace;
    const starMat = new THREE.MeshBasicMaterial({ map: A.stars || null, side: THREE.BackSide, depthWrite: false });
    this.stars = new THREE.Mesh(starGeo, starMat); this.stars.renderOrder = -10; this.stars.frustumCulled = false; this.starLight(0.55); S.add(this.stars);
    // Güneş
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,244,225,1)'), sizeAttenuation: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.sunSprite.scale.set(0.09, 0.09, 1); this.sunSprite.renderOrder = -9; S.add(this.sunSprite);
    this.sunLight = new THREE.DirectionalLight(0xffffff, Math.PI * SUN_I);
    this.sunLight.castShadow = true; this.sunLight.shadow.mapSize.set(2048, 2048); this.sunLight.shadow.bias = -0.00015; this.sunLight.shadow.normalBias = 0.00003;
    S.add(this.sunLight); S.add(this.sunLight.target);
    this.ambient = new THREE.AmbientLight(0x8899bb, 0.02); S.add(this.ambient);
    this.cineFill = new THREE.DirectionalLight(0xaec3ff, 0); S.add(this.cineFill); S.add(this.cineFill.target);
    // uydu modellerinin dolgu ışığı (satmodels.js kullanır): sahne kurulurken eklenir ki ışıklı malzemelerin programları ilk derlemede onu saysın.
    // Gökyüzü katmanları sonradan eklediğinde ışık sayısı değişiyor ve iniş aracının 4 programı hazır olduktan sonra yeniden derleniyordu.
    this.satFill = new THREE.DirectionalLight(0xbfd0ff, 0); this.satFill.name = 'satFill'; S.add(this.satFill); S.add(this.satFill.target);      // sinematik kipte soğuk dolgu ışığı (kameradan): gölgedeki gövde silüete dönmesin
    // Dünya
    const eu = { dayMap: { value: A.day || flat([40, 80, 160, 255]) }, nightMap: { value: A.night || flat([0, 0, 0, 255]) },
      cloudMap: { value: A.clouds || flat([0, 0, 0, 255]) }, cloudOn: { value: 1 }, specMap: { value: A.spec || flat([0, 0, 0, 255]) },
      normalMap: { value: A.enorm || flat([128, 128, 255, 255]) }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, sunI: { value: EARTH_I },
      heightMap: { value: flat([0, 0, 0, 255]) }, hSize: { value: new THREE.Vector2(1, 1) }, radius: { value: E.R_E }, useHeight: { value: 0 }, e2: { value: EARTH_E2 }, obsMode: { value: 0 },
      tileMap: { value: flat([0, 0, 0, 255]) }, useTile: { value: 0 }, tileKind: { value: 0 }, pikselAci: { value: 0 },
      parentMap: { value: flat([0, 0, 0, 255]) }, pXf: { value: new THREE.Vector4(1, 1, 0, 0) }, pHas: { value: 0 }, tileFade: { value: 1 },      // parça geçişi (her parça kendi kopyasını alır: tiles.js)
      realMap: { value: flat([0, 0, 0, 255]) }, useReal: { value: 0 },             // görev gününün gerçek bulutları (setRealClouds; parçalar aynı nesneyi paylaşır)
      seasonMap: { value: flat([128, 128, 128, 0]) }, useSeason: { value: 0 } };    // görev döneminin kara rengi (setSeason)
    // ince ağın dizini ufuk yamaları sırasında (bodyband.js): her karede yalnız görülebilen yamalar çizilir (bodyBand; geometry.groups). Gruplar yalnız
    // malzeme dizisiyle çizildiği için Dünya ve Ay'ın malzemesi tek elemanlı dizi; kaba düzeylerde ağın tamamı tek grup.
    const hz = this.aglar; this.aglar = null;
    this.earthGeo = EARTH_SEG.map(([a, b], i) => fullGroup(sphereGeometry(E.R_E, a, b, null, i === 0 ? BODY_PATCH : null, i === 0 && hz ? hz.dunya : null))); this.earthLod = 0;          // ayrıntı düzeyleri (earthLodUpdate); hiçbiri atılmaz
    this.earth = new THREE.Mesh(this.earthGeo[0], [new THREE.ShaderMaterial({ uniforms: eu, vertexShader: VS_BODY, fragmentShader: FS_EARTH })]);
    S.add(this.earth);                                    // görüş dışındaki cisim köşe işlemeye girmez (frustum culling): her biri ~1 milyon üçgen
    // atmosfer (bodyshaders.js FS_ATM): tek saçılmalı ışın yürütme; önçarpımlı karışım (saçılan ışık + yüzeyi puslayan geçirgenlik). Kamera atmosferin içindeyken
    // kabuğun arka yüzü çizilir (earthLodUpdate yanında, her kare)
    this.atmGeo = EARTH_SEG.map(([a, b], i) => (i === 0 ? null : sphereGeometry(ATM_R, a, b, this.earthGeo[i]))); this.atmGeo[0] = this.atmGeo[1]; this.atmLod = 1;   // en ince 256×128
    this.atm = new THREE.Mesh(this.atmGeo[1], new THREE.ShaderMaterial({
      uniforms: { sunDir: eu.sunDir, sunI: eu.sunI, Rp: { value: E.R_E }, Ra: { value: E.R_E * 1.0125 }, atmK: { value: ATM_K } }, vertexShader: VS_ATM, fragmentShader: FS_ATM, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false }));
    S.add(this.atm);
    // Ay (LOLA ile yer değiştirmiş)
    const sd = VIEW.site.me;
    const mu = { colorMap: { value: mcol }, normalMap: { value: A.mnorm || flat([128, 128, 255, 255]) },
      heightMap: { value: A.mh || flat([0, 0, 0, 255]) }, hSize: { value: new THREE.Vector2(...(A.mh ? A.mh.userData.size : [1, 1])) },          // boyut: yükleyici saklar (bitmap GPU'ya yüklenince kapatılır)
      radius: { value: E.R_M }, useHeight: { value: A.mh ? 1 : 0 }, e2: { value: 0 },
      sunDir: { value: new THREE.Vector3(1, 0, 0) }, earthDir: { value: new THREE.Vector3(1, 0, 0) }, earthLit: { value: EARTHSHINE }, sunI: { value: SUN_I },
      siteDir: { value: new THREE.Vector3(sd[0], sd[1], sd[2]) }, albScale: { value: 0.8 }, holeCos: { value: 2.0 },          // delik (arazi yaması varken küre çizilmez): arazi hazır olunca açılır (loadTerrain)
      tileMap: { value: flat([128, 128, 128, 255]) }, useTile: { value: 0 }, lodDelta: { value: 0 }, tileAlpha: { value: 0 }, latCut: { value: 2 }, tilePull: { value: 0 },
      parentMap: { value: flat([128, 128, 128, 255]) }, pXf: { value: new THREE.Vector4(1, 1, 0, 0) }, pHas: { value: 0 }, tileFade: { value: 1 } };
    this.moonGeo = EARTH_SEG.map(([a, b], i) => { const g = fullGroup(sphereGeometry(E.R_M, a, b, this.earthGeo[i], i === 0 ? BODY_PATCH : null, i === 0 && hz ? hz.ay : null)); g.boundingSphere.radius = E.R_M + 15; return g; }); this.moonLod = 0;   // LOLA yer değiştirmesi (±11 km) küre sınırının dışına taşabilir
    for (const g of new Set([...this.earthGeo, ...this.moonGeo, ...this.atmGeo])) releaseAfterUpload(g);          // uv ve dizin Dünya ile Ay arasında ortak (sphereGeometry like); JS kopyaları yüklenince bırakılır
    this.moon = new THREE.Mesh(this.moonGeo[0], [new THREE.ShaderMaterial({ uniforms: mu, vertexShader: VS_BODY, fragmentShader: FS_MOON })]);
    S.add(this.moon);
    this.moonU = mu; this.earthU = eu; this.holeCos0 = mu.holeCos.value;
    this.buildTiles(eu, mu);                                           // yüzey parçaları (surfaceview.js)
    // iniş arazisi: üretimi Web Worker'da (~0,9 sn, ana iş parçacığını tutmaz). Gelene dek aynı öznitelik/malzeme kümesiyle yer tutucu ağ durur:
    // gölgelendirici derlemesi (precompile) hazır olur, Ay küresinde delik açılmaz (holeCos 2.0); hazır olunca geometri ve ayrıntı dokusu yerine geçer
    this.dem11 = A.dem; this.terrainSeq = 0; this.terrainJob = 0; this.moonSite = VIEW.site;
    {
      const S0 = this.moonSite, B = terrainBasis(S0.latDeg, S0.lonDeg, E.R_M, S0.r - E.R_M);
      const ph = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); ph.channel = 1; ph.needsUpdate = true;          // yer tutucu normal haritası (aynı uv kanalı: aynı program)
      const mat = new THREE.MeshStandardMaterial({ map: mcol, vertexColors: true, roughness: 1.0, metalness: 0.0, color: new THREE.Color(0.8, 0.8, 0.8),
        normalMap: ph, normalScale: new THREE.Vector2(0.9, 0.9) });
      const g0 = new THREE.BufferGeometry();
      for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 3]]) g0.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
      this.terrain = new THREE.Mesh(g0, mat); this.terrain.receiveShadow = true; this.terrain.visible = false; this.terrain.frustumCulled = false;
      this.terrainSite = B.sitePos; this.terrainReady = false; S.add(this.terrain);
      this.buildSiteTerrain();                                                       // geometri ayrı iş parçacığında kurulur; hazır olunca placeTerrain görünürlüğü ve deliği ayarlar
    }
    // araç
    this.vehicle = new THREE.Group(); S.add(this.vehicle);
    this.landerModel = this.prepModel(A.lander, 'lander');
    this.stageModel = this.prepModel(A.stage, 'stage');             // TLI kademesi (şablon; araçtaki ve ayrılan kopyalar bundan klonlanır)
    this.orbModel = this.prepModel(A.orb, 'orb');                   // Ay yörünge kademesi (iki kademeli iniş aracı; şablon); model henüz yoksa yer tutucu (startModels indirir, inmezse çizimle kurulur)
    this.vehicle.add(this.landerModel);
    // yığın (üstten alta): iniş aracı / Ay yörünge kademesi (varsa) / TLI kademesi; motorlar en altta
    this.orbStage = this.orbModel.clone(); this.orbStage.position.set(0, 0, -3.05 * KM); this.vehicle.add(this.orbStage);
    this.stackStage = this.stageModel.clone(); this.stackStage.position.set(0, 0, -3.05 * KM); this.vehicle.add(this.stackStage);
    // plümler (fx.js) model grubunun içinde: birimler metre (grup ölçeği 1e-3); çıkışta HDR ışıma sprite'ı bloom'u besler
    const ML = this.place.lander, MO = this.place.orb, MS = this.place.stage;          // modellerin yerleşim sayıları (çan çıkışı/yarıçapı, iticiler halkası); model dosyasının extras'ından
    const C = (r, g, b) => new THREE.Color(r, g, b);
    const addPlume = (parent, ex, len, hot, cool, gain, opts, glowC, glowK) => {
      const f = makePlume(ex.exitR, len, hot, cool, gain, opts); f.position.set(0, 0, ex.exitZ); parent.add(f);
      const g = makeGlow(C(1, 1, 1), ex.exitR * glowK); g.position.set(0, 0, -0.15); g.userData.col = glowC; f.add(g); f.userData.glow = g; return f;
    };
    this.flameL = addPlume(this.landerModel, ML, 10, C(2.6, 2.0, 1.2), C(0.35, 0.45, 1.5), 0.7, { widen: 1.9, diamonds: 0.35, kS: 3.2 }, C(1.4, 1.0, 0.6), 4.5);
    this._addPlume = addPlume;
    this.stageKey = 'sivb'; this.stageModels = { sivb: { group: this.stageModel, place: { ...MS, engines: [[0, 0]] }, plume: 'hydrolox' } };
    this.flameSx = [];
    this.flameS = this.makeStagePlume(this.stackStage, MS);
    this.flameO = addPlume(this.orbStage, MO, 13, C(2.6, 2.0, 1.2), C(0.35, 0.45, 1.5), 0.65, { widen: 1.8, kS: 3.2 }, C(1.4, 1.0, 0.6), 4.2);
    this.engineLight = new THREE.PointLight(0xffb070, 0, 0.1, 2); this.engineLight.position.set(0, 0, ML.exitZ - 1.0); this.landerModel.add(this.engineLight);
    this.yedekIsik = new THREE.PointLight(0x000000, 0, 0.1, 2); this.yedekIsik.name = 'yedekIsik'; S.add(this.yedekIsik); S.onBeforeRender = () => this.isikDengele();
    this.rcsSets = { lander: this.makeRcsPlumes(ML.rcsZ, ML.rcsR), orb: this.makeRcsPlumes(-3.05 + MO.rcsZ, MO.rcsR), tli: this.makeRcsPlumes(-3.05 + MS.rcsZ, MS.rcsR) };      // iticiler (gövde z, yarıçap; m); tli halkası yığın düzenine göre update'te kaydırılır
    for (const g of Object.values(this.rcsSets)) { this.vehicle.add(g.grp); g.grp.visible = false; }
    // parçacıklar: Ay tozu (iniş yerine bağlı çerçeve, normal harman) ve ayrılma pufları (aracı izleyen eylemsiz çerçeve, toplamalı)
    this.dust = new Particles(2800, { color: [0.52, 0.48, 0.43] }); S.add(this.dust.group);
    this.puffs = new Particles(500, { additive: true, color: [1.0, 0.92, 0.78] }); this.puffs.mat.uniforms.uLit.value = 3.0; S.add(this.puffs.group);
    // uzay ortamı (earthshine/moonshine IBL): yalnız dolaylı ışık; Güneş DirectionalLight
    this.env = makeSpaceEnv(this.renderer); this.scene.environment = this.env.earth; this.scene.environmentIntensity = 0;
    // işaretçiler
    const ring = ringTexture();
    const mk = (color, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ring, color, sizeAttenuation: false, depthTest: false, toneMapped: false }));
      s.scale.set(size, size, 1); s.renderOrder = 10; S.add(s); return s; };
    this.makeMarker = mk; this.debrisMarkers = new Map();                // ayrılan her kademenin işaretçisi ve (adlı) etiketi update'te yaratılır
    this.vehMarker = mk(0xffd27a, 0.022); this.siteMarker = mk(0x7ee0a8, 0.016);
    // sinematik geniş çekimlerde aracın ışıltısı (sabit açısal boyutlu HDR sprite; bloom'u besler)
    const bcn = (c, k) => { const g = makeGlow(c, 1); g.material.sizeAttenuation = false; g.material.depthTest = false; g.scale.set(k, k, 1); g.renderOrder = 11; g.visible = false; S.add(g); return g; };
    this.beacon = bcn(new THREE.Color(5, 3.6, 1.8), 0.03); this.beaconE = bcn(new THREE.Color(1.1, 1.8, 4.2), 0.034); this.beaconM = bcn(new THREE.Color(2.6, 2.5, 2.3), 0.022);
    // çizgiler
    const line = (n, color, opacity = 1) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setDrawRange(0, 0);
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false }));
      l.frustumCulled = false; S.add(l); return l;
    };
    this.osc = line(721, 0x49b6ff); this.trailLineE = line(40000, 0xff9d3c, 0.9); this.trailLineM = line(40000, 0xffb35c, 0.9);
    this.moonPath = line(600, 0x6f8f7a, 0.55); this.stageOsc = line(361, 0x8a93a6, 0.5);
    // Dünya–Ay kütle merkezi: iki cismin bu nokta etrafındaki yolları (canlı efemeristen)
    this.embEarth = line(400, 0x5fb0ff, 0.95); this.embEarth.material.depthTest = false; this.embEarth.renderOrder = 5;
    this.embMoon = line(400, 0xb9c4d0, 0.6);
    this.embMarker = mk(0xffffff, 0.013); this.embMarker.material.depthTest = false;
    // halo referans yörüngesi (Ay merkezli, eylemsiz) ve Dünya–Ay L1/L2 noktaları
    this.haloPath = line(4000, 0x5fd6c0, 0.75); this.haloPath.visible = false;
    this.lMarkers = [mk(0xd7b8ff, 0.011), mk(0xd7b8ff, 0.011)];
    // dönüş eksenleri ve başlangıç meridyeni (dönüşü gözle görünür kılar)
    const axisLine = (color) => { const l = line(2, color, 0.9); l.geometry.setDrawRange(0, 2); return l; };
    this.earthAxis = axisLine(0x9fd2ff); this.moonAxis = axisLine(0xd9d9d9);
    this.earthMer = axisLine(0xffd27a); this.moonMer = axisLine(0xffd27a);
    // Güneş sistemi: gezegen işaretçileri ve güneş merkezli anlık yörüngeleri
    this.planets = [];
    const PC = { 1: 0xb1a79a, 2: 0xe8cf94, 3: 0x5fb0ff, 5: 0xe0764a, 6: 0xd8b98d, 7: 0xe6d49a, 8: 0x9fe0e6, 9: 0x6f8fff, 10: 0xb0a090 };
    for (const i of [1, 2, 3, 5, 6, 7, 8, 9, 10]) {
      const m = mk(PC[i], i === 3 ? 0.012 : 0.009), o = line(361, PC[i], 0.55);
      const d = document.createElement('div'); d.className = 'lbl'; d.textContent = i === 3 ? 'Dünya–Ay' : BODIES[i].name; this.labelsEl.appendChild(d);
      const pl = { i, m, o, d }, info = PLANETS[i];
      if (info) {
        const vis = PLANET_VIS[i], pv = poleVec(info.pole); pl.vis = vis;
        pl.mesh = new THREE.Mesh(sphereGeometry(info.R, 256, 128, this.earthGeo[1]), planetMaterial(info, vis, pv));
        pl.mesh.frustumCulled = false; pl.mesh.visible = false; S.add(pl.mesh);
        pl.atm = atmosphereMesh(info, vis, sphereGeometry, pl.mesh.material.uniforms.sunDir); if (pl.atm) { pl.atm.renderOrder = 3; S.add(pl.atm); }
        if (info.ring) {
          const rg = new THREE.RingGeometry(info.ring[0], info.ring[1], 256, 8);
          // halka yoğunluğu: yarıçapa göre (C, B, Cassini boşluğu, A)
          const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1; const g2 = cv.getContext('2d');
          for (let x = 0; x < 512; x++) { const r = info.ring[0] + (info.ring[1] - info.ring[0]) * x / 511;
            let a = r < 92000 ? 0.25 : r < 117580 ? 0.85 : r < 122170 ? 0.08 : r < 136780 ? 0.6 : r < 139800 ? 0.03 : 0.3;
            g2.fillStyle = `rgba(222,205,165,${a})`; g2.fillRect(x, 0, 1, 1); }
          const tex = new THREE.CanvasTexture(cv);
          const pos = rg.attributes.position, uv = rg.attributes.uv;
          for (let k = 0; k < pos.count; k++) { const r = Math.hypot(pos.getX(k), pos.getY(k)); uv.setXY(k, (r - info.ring[0]) / (info.ring[1] - info.ring[0]), 0.5); }
          pl.ring = new THREE.Mesh(rg, ringMaterial(info, pv)); pl.ring.material.uniforms.ringMap.value = tex; pl.ring.renderOrder = 4;   // gerçek doku inince değişir
          pl.mesh.material.uniforms.ringMap.value = tex; pl.mesh.material.uniforms.ringOn.value = 1;
          pl.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), poleVec(info.pole));
          pl.ring.frustumCulled = false; pl.ring.visible = false; S.add(pl.ring);
        }
      }
      this.planets.push(pl);
    }
    // etiketler
    for (const [k, txt] of [['stagetag', ''], ['earth', 'Dünya'], ['sun', 'Güneş'], ['moon', 'Ay'], ['veh', 'Araç'], ['site', 'Apollo 11 iniş yeri'], ['emb', 'Dünya–Ay kütle merkezi'], ['lp', 'L1'], ['lp2', 'L2']]) {
      const d = document.createElement('div'); d.className = 'lbl lbl-' + k; d.textContent = txt; this.labelsEl.appendChild(d); this.labels[k] = d;
    }
  }

  // Araç modeli hazırla: glTF Y-yukarı → gövde çerçevesi (z itki ekseni, motor çanı −z), birim metre (grup ölçeği 1e-3). Modeller NASA'nın resmî Apollo modellerinden üretilir (tools/apollo_modelleri.mjs):
  // iniş aracı ← LM, Ay yörünge kademesi ← hizmet modülü, TLI kademesi ← Saturn V S-IVB; yerleşim sayıları (çan çıkışı, iticiler halkası, kademe boyu) dosyanın extras'ında (userData) gelir.
  // Dosya yoksa basit yedek geometri çizilir.
  // Ay iniş yeri değişince (app.js, görev hazır): küredeki delik yönü, arazi yaması ve işaretçi birlikte taşınır. Apollo 11: ölçülmüş LOLA 16 ppd yaması
  // (site_dem.json); öteki yerler: küresel dokudan türetilmiş yama (site_dems.json, yalnız gerekince indirilir). Eski yükleme sıra numarasıyla atılır.
  setMoonSite(site) {
    if (!this.terrain) return Promise.resolve();
    if (!this.moonSite || this.moonSite.id !== site.id) {
      this.moonSite = site; this.terrainJob = 0;
      if (this.labels.site) this.labels.site.textContent = `${site.name.split(' · ')[0]} iniş yeri`;
      this.moonU.siteDir.value.set(site.me[0], site.me[1], site.me[2]);            // yüzey parçaları da aynı uniform nesnesini paylaşır
      this.terrainReady = false; this.terrain.visible = false; this.holeCos0 = 2.0; this.moonU.holeCos.value = 2.0;
    }
    return this.terrainReady || this.terrainJob ? Promise.resolve() : this.buildSiteTerrain();          // aynı yer: hazırsa ya da kuruluyorsa iş yok; önceki deneme başarısızsa yeniden
  }
  // iniş yerinin yükseklik verisi; dosya inmezse null (sonraki çağrı yeniden indirir)
  async siteDem(id) {
    const al = (f) => fetch((this.base || '') + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
    try {
      if (id === DEFAULT_SITE) return this.dem11 || (this.dem11 = await al('data/site_dem.json'));
      this.demsP ||= al('data/site_dems.json');
      return (await this.demsP).sites[id] || null;
    } catch (e) { if (id !== DEFAULT_SITE) this.demsP = null; return null; }
  }
  // geçerli iniş yerinin arazisini kur; veri inmezse ya da kurulum düşerse artan aralıkla yeniden dener. Eski iş sıra numarasıyla geçersizleşir.
  // terrainJob: o an süren denemenin numarası (bekleme sırasında 0: setMoonSite beklemeden yeniden başlatabilir)
  buildSiteTerrain() {
    const site = this.moonSite, seq = ++this.terrainSeq, hS = site.r - E.R_M, eskidi = () => seq !== this.terrainSeq;
    return israrla(async () => {
      if (eskidi()) return true;
      this.terrainJob = seq;
      try {
        const dem = await this.siteDem(site.id); if (eskidi()) return true;
        if (!dem) return false;
        const { geometry, detail } = await loadTerrain(dem, site.latDeg, site.lonDeg, E.R_M, hS);
        if (eskidi()) { geometry.dispose(); detail.dispose(); return true; }        // bu arada başka iniş yeri seçildi
        const t = this.terrain, old = t.geometry, oldMap = t.material.normalMap;
        t.geometry = geometry; t.material.normalMap = detail; t.frustumCulled = true; old.dispose(); if (oldMap) oldMap.dispose();
        this.terrainSite = terrainBasis(site.latDeg, site.lonDeg, E.R_M, hS).sitePos; this.holeCos0 = Math.cos(HOLE_R / E.R_M); this.terrainReady = true;
        return true;
      } finally { if (this.terrainJob === seq) this.terrainJob = 0; }
    }).ilk;
  }
  prepModel(scene3, kind) {
    const g = new THREE.Group();
    if (!scene3) {
      const mat = new THREE.MeshStandardMaterial({ color: kind === 'lander' ? 0xc8a24a : 0xdadde2, metalness: 0.6, roughness: 0.4 });
      const m = kind === 'lander' ? new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 3.2, 16), mat) : new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 12, 16), mat);
      m.rotation.x = Math.PI / 2; if (kind !== 'lander') m.position.z = -8;
      m.userData.modelSlot = m.userData.yerTutucu = true;              // yer tutucu: model gelince yerine geçer (applyModels)
      g.add(m); g.scale.setScalar(KM);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return g;
    }
    const inner = new THREE.Group(); inner.rotation.x = Math.PI / 2; inner.add(scene3); inner.userData.modelSlot = true;   // glTF Y-yukarı -> gövde Z-yukarı
    g.add(inner); g.scale.setScalar(KM);
    const pbr = PBR[kind] || {};
    scene3.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material, t = m && pbr[m.name];
      if (t) { m.metalness = t[0]; m.roughness = t[1]; }           // kaynak modeller Maya "blinn" malzemeleri (metalik yok): folyo ve metal yüzeylere ortam yansıması için PBR değeri verilir
    });
    (this.mergeInfo = this.mergeInfo || {})[kind] = mergeByMaterial(scene3);               // yüzlerce küçük ağ → malzeme başına bir ağ (çizim çağrısı ve gölge geçişi yükü)
    const u = scene3.userData || {};
    for (const k of ['exitZ', 'exitR', 'len', 'rcsZ', 'rcsR']) if (typeof u[k] === 'number') this.place[kind][k] = u[k];
    return g;
  }

  // Ay yörünge kademesi (iki kademeli iniş aracı): beyaz boyalı yakıt tankı, altın MLI kuşağı, titanyum halkalar, niyobyum motor çanı; birimler metre (grup ölçeği 1e-3).
  // Kademe iniş aracının altına oturur (üst yüzü yerel z = 0), motor çanı en altta (egzoz −z). orbExitZ: çan çıkışı (m).
  makeOrbitalStage() {
    const g = new THREE.Group(), M = (o) => new THREE.MeshStandardMaterial(o);
    const white = M({ color: 0xe9e9e4, metalness: 0.0, roughness: 0.55 }), gold = M({ color: 0xc9983a, metalness: 1.0, roughness: 0.32 }),
      ti = M({ color: 0x9b9ea3, metalness: 1.0, roughness: 0.35 }), nb = M({ color: 0x6c6a6e, metalness: 1.0, roughness: 0.42, side: THREE.DoubleSide }), dark = M({ color: 0x3b3d42, metalness: 0.2, roughness: 0.6 });
    const cyl = (r0, r1, h, mat, z, open = false) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 48, 1, open), mat); o.rotation.x = Math.PI / 2; o.position.z = z; g.add(o); return o; };
    cyl(1.5, 1.5, 0.14, ti, -0.07);                                   // üst bağlantı halkası
    cyl(1.45, 1.45, 2.0, white, -1.14);                               // tank gövdesi
    cyl(1.47, 1.47, 0.55, gold, -1.14);                               // MLI kuşağı
    cyl(1.5, 1.5, 0.14, ti, -2.21);                                   // alt halka
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.45, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), white);
    dome.rotation.x = -Math.PI / 2; dome.scale.set(1, 0.4, 1); dome.position.z = -2.28; g.add(dome);          // alt kubbe (−z'ye doğru)
    cyl(0.33, 0.85, 1.0, nb, -2.78, true);                            // motor çanı
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.3), dark); b.position.set(1.56 * Math.cos(a), 1.56 * Math.sin(a), -0.5); b.rotation.z = a; g.add(b); }   // RCS blokları
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.scale.setScalar(KM); Object.assign(this.place.orb, { exitZ: -3.28, exitR: 0.85, len: 3.4, rcsZ: -1.2, rcsR: 1.7 });
    return g;
  }

  // RCS iticileri (6-DOF): gövde çerçevesinde (z, yarıçap; m) dört sıralı çift grubu; her eksen/işaret için iki duman (tork çifti). Fizikteki RCS görev oranı (x.att.duty) ile birebir yanar:
  //   τx>0: +y sıradaki jet −z yönünde, −y sıradaki +z yönünde püskürtür (kuvvet +z / −z); τy>0: +x'te +z, −x'te −z püskürtme (kuvvet −z / +z); τz>0: +x'te −y, −x'te +y püskürtme (teğetsel).
  makeRcsPlumes(z, R) {
    const grp = new THREE.Group(); grp.scale.setScalar(KM); grp.position.set(0, 0, z * KM);
    this._rcsGeo = this._rcsGeo || plumeGeometry(0.11, 1.7, 2.2);                                          // ortak geometri: yanma ekseni −z, setFromUnitVectors ile püskürtme yönüne döner
    // [eksen, işaret, konum, püskürtme yönü]
    const defs = [[0, 1, [0, R, 0], [0, 0, -1]], [0, 1, [0, -R, 0], [0, 0, 1]], [0, -1, [0, R, 0], [0, 0, 1]], [0, -1, [0, -R, 0], [0, 0, -1]],
      [1, 1, [R, 0, 0], [0, 0, 1]], [1, 1, [-R, 0, 0], [0, 0, -1]], [1, -1, [R, 0, 0], [0, 0, -1]], [1, -1, [-R, 0, 0], [0, 0, 1]],
      [2, 1, [R, 0, 0], [0, -1, 0]], [2, 1, [-R, 0, 0], [0, 1, 0]], [2, -1, [R, 0, 0], [0, 1, 0]], [2, -1, [-R, 0, 0], [0, -1, 0]]];
    const jets = defs.map(([axis, sign, pos, dir]) => {
      const m = makePlume(0.11, 1.7, new THREE.Color(2.4, 2.8, 3.6), new THREE.Color(0.45, 0.65, 1.8), 0.9, { diamonds: 0, kS: 1.4 }, this._rcsGeo);
      m.position.set(...pos); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(...dir)); m.visible = false; grp.add(m);
      return { m, axis, sign };
    });
    return { grp, jets };
  }
  // fizikten gelen RCS görev oranlarını göster (duty: [x, y, z], −1..1); set: rcsSets girdisi ya da null (gizle)
  showRcs(set, duty) {
    for (const g of Object.values(this.rcsSets)) if (g !== set) g.grp.visible = false;
    if (!set) return;
    set.grp.visible = true;
    for (const j of set.jets) { const d = duty ? duty[j.axis] * j.sign : 0; setPlume(j.m, d > 0.02 ? Math.min(1, d) : 0); }
  }
  // TLI kademesinin motor alevi: hidrolox (LH2/LOX) soluk mavi, kerolox (RP-1/LOX) turuncu; çok motorlu kademede ek alevler birincinin durumunu izler (flameSx)
  makeStagePlume(parent, MS, kind = 'hydrolox', engines = [[0, 0]]) {
    const C = (r, g, b) => new THREE.Color(r, g, b), ker = kind === 'kerolox';
    const mk = () => this._addPlume(parent, MS, 24, ker ? C(2.6, 1.7, 0.9) : C(1.9, 2.2, 3.2), ker ? C(0.7, 0.32, 0.12) : C(0.12, 0.24, 1.3), 0.8, { widen: 1.9, diamonds: ker ? 0.2 : 0.12, kS: 3.0 },
      ker ? C(1.7, 1.0, 0.5) : C(0.8, 1.0, 1.7), 4.2);
    const fs = engines.map(([x, y]) => { const f = mk(); f.position.x = x; f.position.y = y; return f; });
    this.flameSx = fs.slice(1);
    return fs[0];
  }
  // Tasarımdaki roketin TLI kademesini kullan (rockets.js model anahtarı): S-IVB resmî NASA modeli, diğerleri ölçüden çizim (rocketmodels.js).
  // Yığındaki kademe, alevi, iticileri ve ayrılan kademe enkazı şablonu değişir.
  setStageModel(key) {
    if (!this.stageModels || key === this.stageKey) return;
    let e = this.stageModels[key];
    if (!e) { const m = makeUpperStage(key); if (!m) return; e = this.stageModels[key] = m; }
    this.stageKey = key; this.stageModel = e.group; Object.assign(this.place.stage, e.place);
    const MS = this.place.stage;
    for (const f of [this.flameS, ...this.flameSx, ...this.rcsSets.tli.jets.map((j) => j.m)]) { f.material.dispose(); if (f.geometry !== this._rcsGeo) f.geometry.dispose(); if (f.userData.glow) f.userData.glow.material.dispose(); }   // eski alevler yalnız buradaydı
    this.vehicle.remove(this.stackStage);
    this.stackStage = e.group.clone(); this.stackStage.position.set(0, 0, -3.05 * KM); this.vehicle.add(this.stackStage);
    this.flameS = this.makeStagePlume(this.stackStage, MS, e.plume, e.place.engines || [[0, 0]]);
    this.vehicle.remove(this.rcsSets.tli.grp);
    this.rcsSets.tli = this.makeRcsPlumes(-3.05 + MS.rcsZ, MS.rcsR); this.vehicle.add(this.rcsSets.tli.grp); this.rcsSets.tli.grp.visible = false;
    for (const m of this.debrisMeshes.values()) this.scene.remove(m);
    this.debrisMeshes.clear();
  }
  // gimbal: alev (−z yönünde uzanır) motorun gövdeye göre sapmasıyla (x, y teğet) döner
  setNozzle(flame, g) {
    if (!g) { flame.quaternion.identity(); return; }
    this._v1 = this._v1 || new THREE.Vector3(); this._v2 = this._v2 || new THREE.Vector3(0, 0, -1);
    flame.quaternion.setFromUnitVectors(this._v2, this._v1.set(-g[0], -g[1], -1).normalize());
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

  resetTrail() { this.izSon = null; this.trail = { E: new PointStore(), M: new PointStore(), S: new PointStore(), SM: new PointStore() }; }
  addTrail(points, reset) {
    if (reset) this.resetTrail();
    for (const q of points) {
      const rm = E.moonPos(q.t), rs = sub(q.r, rm);
      const T = this.trail, B = synodicBasis(rm, E.moonVel(q.t)), ay = (p, m, b) => { T.M.push(p); T.SM.push(moonSynodic(p, m, b, E.MOON_ZONE)); };
      if (norm(rs) < E.MOON_ZONE) { if (this.izSon) ay(...this.izSon); this.izSon = null; ay(rs, rm, B); }                    // bölgeye girişte önceki nokta da eklenir: iki iz birleşir
      else { T.E.push(q.r); T.S.push([dot(q.r, B[0]), dot(q.r, B[1]), dot(q.r, B[2])]); this.izSon = [rs, rm, B]; }   // o anki Dünya→Ay eksenlerinde
    }
  }

  // ekran yoğunluğu → en yüksek çizim oranı (en çok 2×). Değiştiyse true; sinematik kipten dönüşte kullanılacak oran (_pr0) da yeni yoğunluğa taşınır
  syncDpr() {
    const m = Math.min(window.devicePixelRatio || 1, 2), eski = this.prMax;
    if (m === eski) return false;
    this.prMax = m; if (this._pr0 && eski) this._pr0 *= m / eski;
    return true;
  }
  setPixelRatio(r) { this.renderer.setPixelRatio(r); this.resize(this.canvas.clientWidth, this.canvas.clientHeight); }          // uyarlanır çözünürlük: tampon yeni orana göre yeniden boyutlanır
  // cine.prOverride: video dışa aktarımı (exporter.js) tam çıktı boyunu ister (sinematik kademenin piksel oranı yerine)
  resize(w, h) { if (this.cine.on && this.post && this._prOf) this.renderer.setPixelRatio(this.cine.prOverride || this._prOf(this.post.level)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.post) this.post.setSize(w, h); }

  // Dünya küresi ayrıntı düzeyi (bkz. EARTH_SEG): ekrandaki en kötü kiriş hatası (piksel) eşiğin altında kalan en kaba ağ (32×16 … 1024×512).
  // Kamera orijinde: Dünya merkezine uzaklık = earth.position'ın boyu. Yüzeyde/içeride (h ≤ 0) ya da sayı değilse ince ağ.
  earthLodErr(k = 1) { return this.lodErr(this.earth.position.length() - E.R_E, EARTH_SAG[k]); }
  moonLodErr(k = 1) { return this.lodErr(this.moon.position.length() - (E.R_M + 11.05), MOON_ERR[k]); }
  atmLodErr(k) { return this.lodErr(this.earth.position.length() - ATM_R, ATM_SAG[k]); }
  // en kötü ekran hatası (piksel): yüzey sapması s, görünür yüzeye en kısa uzaklık h; piksel/radyan görüntü köşesi büyümesiyle
  lodErr(h, s) { return screenErr(h, s, { fov: this.camera.fov, aspect: this.camera.aspect, height: this.renderer.domElement.height }); }
  moonLodUpdate() {
    const lod = pickLod(this.moonLod, EARTH_SEG.length, (k) => this.moonLodErr(k), EARTH_LOD_IN, EARTH_LOD_OUT);
    if (lod !== this.moonLod) { this.moonLod = lod; this.moon.geometry = this.moonGeo[lod]; }
  }
  // Ufuk yamaları (bodyband.js): ince küre ağında yalnız kameradan görülebilecek yamalar çizilir (geometry.groups, dizinde art arda olanlar tek çağrı).
  // Kamera orijinde: yerel çerçevedeki konumu −Q⁻¹·P. Görülemeyen üçgenler zaten arka yüz ya da örtülü olduğundan görüntü değişmez; köşe işi azalır
  // (185 km park yörüngesinde Dünya'nın ~14°'lik başlığı görünür; Ay'a 9.000 km'den bakınca ağın yarısı arkada kalır).
  bodyBand(mesh, rMin, rMax) {
    const q = this._bq || (this._bq = new THREE.Quaternion()), v = this._bv || (this._bv = new THREE.Vector3()), g = mesh.geometry, T = g.userData.patches;
    if (!T) return;
    const r = this._br || (this._br = []);
    if (this.noBand) { r.length = 0; r.push(0, T.total); }                                   // karşılaştırma (sayfa içi A/B denetimi)
    else { q.copy(mesh.quaternion).invert(); v.copy(mesh.position).negate().applyQuaternion(q); patchRanges([v.x, v.y, v.z], rMin, rMax, T, r); }
    const G = g.groups; G.length = r.length / 2;                                          // grup nesneleri yeniden kullanılır (her karede)
    for (let i = 0; i < G.length; i++) { const o = G[i] || (G[i] = { start: 0, count: 0, materialIndex: 0 }); o.start = r[2 * i]; o.count = r[2 * i + 1]; }
  }
  earthLodUpdate() {
    const lod = pickLod(this.earthLod, EARTH_SEG.length, (k) => this.earthLodErr(k), EARTH_LOD_IN, EARTH_LOD_OUT);          // NaN → 0
    if (lod !== this.earthLod) { this.earthLod = lod; this.earth.geometry = this.earthGeo[lod]; }
    const al = Math.max(1, pickLod(this.atmLod, EARTH_SEG.length, (k) => this.atmLodErr(k), EARTH_LOD_IN, EARTH_LOD_OUT));      // içeride/yakında 256×128
    if (al !== this.atmLod) { this.atmLod = al; this.atm.geometry = this.atmGeo[al]; }
  }
  // ortak kare yerleşimi (görev ve Canlı Gökyüzü): kamera yönü, Güneş yönü ve görüntüsü, Dünya/Ay konum ve yönelimi, yüzey parçaları, iniş arazisi.
  // Sahne kameraya göre çizilir (kamera orijinde): rel(p) dünya konumunu kameraya göre vektöre çevirir. Dönüş: { eye, rel, sd (Güneş yönü) }
  placeFrame(pose, sun, rm, Mitrf, Mme) {
    const eye = pose.eye;
    this.eye = eye;
    const rel = (p, v = new THREE.Vector3()) => v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
    // kamera yönü
    const tg = rel(pose.target), up = new THREE.Vector3(...pose.up);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), tg, up);
    this.camera.position.set(0, 0, 0); this.camera.quaternion.setFromRotationMatrix(m);
    this.camera.updateMatrixWorld(true);
    // Güneş
    const sd = new THREE.Vector3(...unit(sub(sun, eye)));
    this.earthU.sunDir.value.copy(unit3(sub(sun, [0, 0, 0])));
    this.moonU.sunDir.value.copy(unit3(sub(sun, rm)));
    this.moonU.earthDir.value.copy(unit3(scale(rm, -1)));
    this.moonU.earthLit.value = earthshine(sun, rm);
    this.sunSprite.position.copy(sd.clone().multiplyScalar(5e6));
    // Dünya ve Ay
    rel([0, 0, 0], this.earth.position); this.earth.quaternion.copy(m3ToQuat(E.mT(Mitrf)));
    this.atm.position.copy(this.earth.position); this.earthLodUpdate();
    this.atm.material.side = this.earth.position.length() < E.R_E * 1.0125 ? THREE.BackSide : THREE.FrontSide;      // atmosferin içinden (kalkış): arka yüz
    // kalkışta kamera atmosferin içindeyken kabuk gök kubbesinden (ascentview.js, −9) ÖNCE çizilir: kubbe yerde opak, irtifayla saydamlaşır ve altından kabuk belirir.
    // Kubbenin üstüne çizilince tek saçılmalı kabuk ufukta gökyüzünü söndürüp koyu zeytin yeşili bir şerit bırakıyordu
    this.atm.renderOrder = this.asc && this.atm.material.side === THREE.BackSide ? -10 : 0;
    if (this.earthLod === 0) this.bodyBand(this.earth, E.R_E - 0.07, E.R_E);                          // ince ağ: yalnız ufkun berisindeki yamalar
    rel(rm, this.moon.position); this.moon.quaternion.copy(m3ToQuat(E.mT(Mme)));
    this.moonLodUpdate();
    if (this.moonLod === 0) this.bodyBand(this.moon, E.R_M - 10.1, E.R_M + 11.05);                    // LOLA kabartması −10…+11 km (+ kiriş hatası)
    if (this.texUp && !this.texUp.moon && this.moon.position.length() < 40 * E.R_M) this.upgradeTextures('moon');          // Ay'a yaklaşıldı (~70.000 km): tam çözünürlük
    this.updateTiles();
    if (this.terrainReady) this.placeTerrain(rm, Mme, eye, rel, sun);
    return { eye, rel, sd };
  }
  // görev gününün gerçek bulutları (bulutlar.js, NASA GIBS VIIRS): ms = kalkış anı (UTC). Aynı gün yeniden indirilmez; inmezse durağan bulut dokusu kalır.
  // Düşük bellekte 2560 × 1280, değilse 5120 × 2560. ?bulut=0 kapatır.
  // mevsimsel Dünya (mevsim.js): görev tarihine göre 4 art arda 8 günlük VIIRS yüzey mozaiği → taban dokuya oran dokusu. Taban, sahnedeki gündüz dokusunun
  // 1280 × 640'a indirgenmiş hâli (mip ortalaması; ayrı indirme yok). Oran iş parçacığında hesaplanır. ?mevsim=0 kapatır; ağ yoksa taban doku olduğu gibi kalır
  async setSeason(ms) {
    if (/[?&]mevsim=0\b/.test(location.search)) return false;
    const n = this.mevsimIstek = (this.mevsimIstek || 0) + 1, M = await import('./mevsim.js'), gunler = M.mevsimDonemleri(ms), anahtar = gunler[0];
    if (n !== this.mevsimIstek) return false;
    if (anahtar === this.seasonKey) return true;
    this.seasonKey = anahtar; if (this.seasonAbort) this.seasonAbort.abort(); const ac = this.seasonAbort = new AbortController();
    const gecerli = () => !ac.signal.aborted && this.seasonKey === anahtar;
    let oldu = false;
    try {
      const kareler = (await Promise.all(gunler.map((g) => M.mevsimKaresi(g, { signal: ac.signal })))).filter(Boolean);
      const taban = gecerli() && kareler.length >= 2 ? this.seasonBase(M.MW, M.MH) : null;
      const r = taban ? await this.seasonRatio(kareler, taban) : null;
      if (r && gecerli()) { this.applySeason(r.data, M.MW, M.MH); this.mevsimAralik = [gunler[3], gunler[0]]; oldu = true; }
    } catch (e) { /* ağ ya da iş parçacığı hatası: taban doku kalır */ }
    if (!oldu && this.seasonKey === anahtar) this.seasonKey = null;            // başarısız dönem "yüklü" sayılmaz: sonraki görev kurulumu yeniden dener
    return oldu;
  }
  // oran dokusu ayrı iş parçacığında; iş parçacığı sonuç, hata ve ileti hatasında kapatılır
  async seasonRatio(kareler, taban) {
    const w = new Worker(new URL('./mevsimworker.js', import.meta.url), { type: 'module' });
    try {
      return await new Promise((ok, no) => { w.onmessage = (e) => ok(e.data); w.onerror = w.onmessageerror = () => no(new Error('mevsim')); w.postMessage({ kareler, taban }, [taban.buffer, ...kareler.map((k) => k.buffer)]); });
    } finally { w.terminate(); }
  }
  applySeason(oran, W, H) {
    const d = new Uint8Array(W * H * 4);                                   // DataTexture: satır 0 = v 0 = güney (oran kuzeyden başlar)
    for (let y = 0; y < H; y++) d.set(oran.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    const eu = this.earthU, old = eu.seasonMap.value; eu.seasonMap.value = t; eu.useSeason.value = 1;
    if (old && old.isDataTexture && old.image.width > 1) old.dispose();
  }
  // taban: gündüz dokusu (sRGB) + özyansıma (A), W × H, satır 0 = kuzey. Doku henüz yoksa null
  seasonBase(W, H) {
    const eu = this.earthU, day = eu.dayMap.value;
    if (!day || (day.isDataTexture && day.image.width <= 1)) return null;
    const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), sc = new THREE.Scene(), cam = new THREE.Camera();
    const mat = new THREE.ShaderMaterial({ uniforms: { dayMap: eu.dayMap, specMap: eu.specMap }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D dayMap, specMap; varying vec2 vUv;
        void main() { vec3 c = clamp(texture2D(dayMap, vUv).rgb, 0.0, 1.0);
          gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), texture2D(specMap, vUv).r); }` });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q);
    const R = this.renderer, prev = R.getRenderTarget(), px = new Uint8Array(W * H * 4);
    try { R.setRenderTarget(rt); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, W, H, px); } finally { R.setRenderTarget(prev); rt.dispose(); mat.dispose(); q.geometry.dispose(); }
    const out = new Uint8Array(W * H * 4);                                  // okunan satır 0 = alt (güney) → kuzeyden başlat
    for (let y = 0; y < H; y++) out.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    return out;
  }
  // sonuç (söz) realP'de: doku yükseltmesi statik bulutu indirip indirmeyeceğine buna bakarak karar verir (upgradeTextures)
  setRealClouds(ms) { const p = this.loadRealClouds(ms); this.realP = p; return p; }
  async loadRealClouds(ms) {
    if (/[?&]bulut=0\b/.test(location.search)) return false;
    const n = this.bulutIstek = (this.bulutIstek || 0) + 1, B = await import('./bulutlar.js'), gun = B.bulutGunu(ms);
    if (n !== this.bulutIstek) return false;                                // modül inerken daha yeni gün istendi (eşzamanlı import'ların sırası belli değil)
    if (gun === this.realGun) return true;
    this.realGun = gun; if (this.realAbort) this.realAbort.abort(); const ac = this.realAbort = new AbortController();
    const job = this.realBusy = B.bulutMozaigi(gun, this.lowMem ? 2 : 3, { signal: ac.signal });      // sürmekte olan indirme: aynı gün yeniden istenirse beklenecek olan
    let cv = null; try { cv = await job; } catch (e) { return false; } finally { if (this.realBusy === job) this.realBusy = null; }
    if (ac.signal.aborted || this.realGun !== gun) return false;
    if (!cv) { this.realGun = null; if (gun < B.ILK_GUN) { this.earthU.useReal.value = 0; this.bulutGun = null; } return false; }      // mozaik öncesi tarih (Apollo 11): bugünün bulutları kalmaz
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.onUpdate = () => { t.onUpdate = null; cv.width = cv.height = 0; };                                    // ekran kartına yüklenince tuvalin belleği (52 MB) bırakılır
    const eu = this.earthU, old = eu.realMap.value; eu.realMap.value = t; eu.useReal.value = 1; this.bulutGun = cv.gun;      // çizilen mozaiğin günü (istenen gün yayımlanmadıysa bir öncesi): kaynak düğmesinde yazar
   
    if (old && old.isCanvasTexture) old.dispose();
    return true;
  }

  // ---------------------------------------------------------------- kare güncelle
  update(x, extra) {
    if (!this.ready || !x) return;
    if (this.skyMode) this.setSkyMode(false);
    this.earthU.obsMode.value = 0;
    const t = x.t, rm = E.moonPos(t), sun = E.sunPos(t);
    const central = norm(sub(x.r, rm)) < E.MOON_ZONE ? 'M' : 'E';
    const Mme = E.moonIcrfToMe(t), Mitrf = E.earthIcrfToItrf(t);
    // araç yönelimi: fizik motoru taşır (x.q = gövde → ICRF kuaterniyonu, gövde +z itki ekseni; hız sınırlı, sürekli, itki bu eksen boyunca uygulanır). Görüntü yalnız çizer.
    if (!this.attQ) this.attQ = new THREE.Quaternion();
    if (x.q) this.attQ.set(x.q[0], x.q[1], x.q[2], x.q[3]);
    else this.attQ.copy(this.fallbackAttitude(x, central, rm, t));          // yönelimsiz fizik (uyumluluk kipi): kaba ideal yönelim
    const zNow = new THREE.Vector3(0, 0, 1).applyQuaternion(this.attQ);
    // model başvuru noktası: fiziksel nokta = iniş ayakları; model orijini gövde z boyunca 2.9 m yukarıda
    const vehPos = this.asc ? x.r.slice() : add(x.r, [zNow.x * 0.0029, zNow.y * 0.0029, zNow.z * 0.0029]);     // kalkışta roket tabanı = fiziksel nokta (rampaya oturur)
    const info = { rm, central, vehPos, drAxis: extra.drAxis, local: extra.local, axis: [zNow.x, zNow.y, zNow.z] };
    this.autoCamera(x, info);
    const pose = this.kadrajla(this.blendedPose(x, info, extra.dtReal || 0.016));
    const { eye, rel, sd } = this.placeFrame(pose, sun, rm, Mitrf, Mme);          // kamera, Güneş, Dünya, Ay, yüzey (skyview ile ortak)
    // araç
    rel(vehPos, this.vehicle.position); this.vehicle.quaternion.copy(this.attQ);
    if (this.cine.on && this.cine.place) this.cine.place(x, info, rel, this.attQ);          // fragmana eklenen nesneler (cinema.js: kullanıcının uydusu)
    // aktif kademeye göre araç: yığın (üstten alta) iniş aracı / Ay yörünge kademesi (iki kademeli iniş aracı, ayrılana dek) / TLI kademesi (ayrılana dek);
    // her kademenin kendi motoru yanar, ayrılan kademe araçtan kalkar ve aşağıdaki enkaz olarak çizilir
    const nSt = this.nStages, last = nSt - 1, k = x.k, thr = x.thr || 0;
    this.stackStage.visible = k === 0;
    this.orbStage.visible = nSt > 2 && k <= 1;
    const orbLen = this.place.orb.len, stackTop = 3.05 + (nSt > 2 ? orbLen : 0);
    this.stackStage.position.z = -stackTop * KM;                                           // TLI kademesi Ay yörünge kademesinin altında
    this.rcsSets.tli.grp.position.z = (-stackTop + this.place.stage.rcsZ) * KM;
    // alev boyu/parlaklığı motorun gaz tepkisi gibi yumuşar (gaz basamakları alevi aniden büyütüp küçültmez; yalnız görüntü)
    const sm = (key, target) => { const a = 1 - Math.exp(-Math.min(0.1, extra.dtReal || 0.016) / 0.3); const v = (this.thrS[key] ?? 0) + (target - (this.thrS[key] ?? 0)) * a; this.thrS[key] = target === 0 && v < 0.01 ? 0 : v; return this.thrS[key]; };
    plumeTick(Math.min(0.1, extra.dtReal || 0.016));
    const pl = (f, v) => { setPlume(f, v); const g = f.userData.glow, c = g.userData.col; g.visible = v > 0.004; g.material.color.setRGB(c.r * v, c.g * v, c.b * v); };
    pl(this.flameS, sm('S', k === 0 ? thr : 0)); for (const f of this.flameSx) pl(f, this.thrS.S || 0); pl(this.flameO, sm('O', nSt > 2 && k === 1 ? thr : 0)); pl(this.flameL, sm('L', k === last ? thr : 0));
    const A = x.att, gim = A && A.g && thr > 0 ? A.g : null;                               // 6-DOF: gimbal (gövde x, y teğetleri) ve RCS görev oranı fizikten gelir
    this.setNozzle(this.flameS, k === 0 ? gim : null); for (const f of this.flameSx) this.setNozzle(f, k === 0 ? gim : null); this.setNozzle(this.flameO, nSt > 2 && k === 1 ? gim : null); this.setNozzle(this.flameL, k === last ? gim : null);
    this.showRcs(A ? (k === last ? this.rcsSets.lander : nSt > 2 && k === 1 ? this.rcsSets.orb : k === 0 ? this.rcsSets.tli : null) : null, A ? A.duty : null);
    const dCamVeh = norm(sub(vehPos, eye));
    // motor ışığı: etkin motorun çıkışının 1 m altında; ışık yakındaki gövdeyi ve (inişte) zemini turuncu aydınlatır (Ay'da gölge kenarları, bacaklar)
    this.engineLight.position.z = (k === last ? this.place.lander.exitZ : k === 0 ? -stackTop + this.place.stage.exitZ : -3.05 + this.place.orb.exitZ) - 1.0;
    this.engineLight.color.set(k === 0 ? 0xa8c4ff : 0xffb070);
    this.engineLight.intensity = dCamVeh < 2 ? 3.0e-5 * (this.thrS.S || 0) * (k === 0 ? 3 : 0) + 3.5e-5 * Math.max(this.thrS.L || 0, this.thrS.O || 0) : 0;
    if (this.asc) { for (const c of this.vehicle.children) if (c !== this.asc.root) c.visible = false; this.engineLight.intensity = 0; }   // kalkış: yalnız tam roket
    if (this.asc) this.applyAscent(rel);
    // ayrılan kademeler: her biri kendi modeliyle (TLI kademesi ya da Ay yörünge kademesi), kendi yörüngesinde ve ayrıldığı andaki eylemsiz yönelimiyle çizilir; görev boyunca kalır
    const seenDebris = new Set();
    for (const d of extra.debris || []) {
      let m = this.debrisMeshes.get(d.id);
      if (!m) { m = (d.kind === 'orb' ? this.orbModel : this.stageModel).clone(true); this.scene.add(m); this.debrisMeshes.set(d.id, m); }
      m.visible = true; rel(d.r, m.position);
      // yönelim: fizikteki kuaterniyon. Yüksek zaman hızında denetimsiz kademenin yavaş taklası (0,36°/s) saniyede onlarca tur gibi görünür (×1000'de 360°/s) ve hata
      // izlenimi verir: ekrandaki dönme hızı DEBRIS_SPIN_MAX ile sınırlanır (kare başına gerçek dönme, sınırı aşarsa aynı eksende sınır kadar uygulanır).
      if (d.q) {
        const qn = this._dq1 || (this._dq1 = new THREE.Quaternion()), u = m.userData; qn.set(d.q[0], d.q[1], d.q[2], d.q[3]);
        if (!u.qTrue) { u.qTrue = qn.clone(); m.quaternion.copy(qn); }
        else {
          const dq = (this._dq2 || (this._dq2 = new THREE.Quaternion())).copy(u.qTrue).invert().premultiply(qn);          // dq = qn · qTrue⁻¹ (eylemsiz çerçevede kare dönmesi)
          if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
          const ang = 2 * Math.acos(Math.min(1, dq.w)), lim = DEBRIS_SPIN_MAX * Math.max(1e-3, extra.dtReal || 0.016);
          if (ang <= lim) m.quaternion.copy(qn);                                                                           // yavaş: fizikle birebir
          else { const sn = Math.sqrt(Math.max(1e-12, 1 - dq.w * dq.w)), ax = (this._dqA || (this._dqA = new THREE.Vector3())).set(dq.x / sn, dq.y / sn, dq.z / sn); dq.setFromAxisAngle(ax, lim); m.quaternion.premultiply(dq).normalize(); }
          u.qTrue.copy(qn);
        }
      } else m.quaternion.copy(this.attQ);
      // ayrıldığı yığın konumundan (araç referans noktasının −z'sinde: TLI kademesi üstü 0,15 m, üç kademeli araçta Ay yörünge kademesinin altında) kopar: ayrılırken sıçrama olmaz
      const off = d.kind === 'orb' ? 0.15 : 0.15 + (this.nStages > 2 ? this.place.orb.len : 0);
      m.position.add(new THREE.Vector3(0, 0, -off * KM).applyQuaternion(m.quaternion));
      seenDebris.add(d.id);
    }
    for (const [id, m] of this.debrisMeshes) if (!seenDebris.has(id)) m.visible = false;
    // tutulma: araç Dünya ya da Ay gölgesindeyse doğrudan Güneş ışığı yok (yarı gölge Güneş'in açısal yarıçapıyla)
    const sv = unit(sub(sun, x.r)), sunAng = 0.00465;
    let lit = 1;
    for (const [c, R] of [[[0, 0, 0], E.R_E], [rm, E.R_M]]) {
      const b = sub(c, x.r), bn = norm(b); if (dot(b, sv) <= 0) continue;
      const sep = Math.acos(Math.max(-1, Math.min(1, dot(b, sv) / bn))), bAng = Math.asin(Math.min(1, R / bn));
      lit = Math.min(lit, Math.max(0, Math.min(1, (sep - (bAng - sunAng)) / (2 * sunAng))));
    }
    this.sunLight.intensity = Math.PI * SUN_I * lit;
    this.ambient.intensity = 0.014 + (central === 'E' && lit < 1 ? 0.02 : 0);
    this.eclipse = lit;
    this.meterFrame(eye, pose.target, sun, rm, vehPos, lit, extra.dtReal || 0.016);
    this.updateEnv(vehPos, sun, rm, lit);
    this.updateFx(Math.min(0.1, extra.dtReal || 0.016), x, extra, info, zNow, rel, sd, lit, k, thr);
    // gölge: araç kendi üstüne ve yüzeye gölge atar; kamera uzaktaysa (>1 km) gölge haritası yenilenmez
    this.sunLight.castShadow = true; this.renderer.shadowMap.autoUpdate = dCamVeh < 1.0;
    const lt = rel(vehPos);
    this.sunLight.target.position.copy(lt); this.sunLight.position.copy(lt.clone().add(sd.clone().multiplyScalar(0.1)));
    if (this.cine.on) {                                                                 // dolgu: kamera tarafından, hafif yukarıdan ve sağdan; Güneş doğrudan ışığı baskın kalır
      const cq = this.camera.quaternion, fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cq), rt = new THREE.Vector3(1, 0, 0).applyQuaternion(cq), upv = new THREE.Vector3(0, 1, 0).applyQuaternion(cq);
      this.cineFill.target.position.copy(lt); this.cineFill.position.copy(lt.clone().addScaledVector(fw, -0.1).addScaledVector(rt, 0.04).addScaledVector(upv, 0.03));
      this.cineFill.intensity = Math.PI * (0.085 + 0.07 * (1 - Math.min(1, this.eclipse ?? 1)));              // tutulmada biraz daha güçlü: gövde silüete dönmesin
    } else this.cineFill.intensity = 0;
    const sc = this.sunLight.shadow.camera; sc.left = -0.035; sc.right = 0.035; sc.top = 0.035; sc.bottom = -0.035; sc.near = 0.03; sc.far = 0.17; sc.updateProjectionMatrix();
    // işaretçiler (uzakta sabit ekran boyu)
    this.vehMarker.visible = !this.asc && dCamVeh > 1.5; rel(x.r, this.vehMarker.position);          // kalkışta (yer kamerası uzakta) işaret halkası yok
    this.beacon.visible = this.cine.on && !!this.cine.beacon && dCamVeh > 0.8; rel(x.r, this.beacon.position);
    // geniş çekimlerde Dünya ve Ay çok küçükse (< ~9 piksel yarıçap) ışıltı işaretleri: yer imi gibi, cisimler büyütülmez
    const pxOf = (R, c) => { const d = norm(sub(c, eye)); return (R / d) * (this.canvas.clientHeight / 2) / Math.tan(this.camera.fov * Math.PI / 360); };
    this.beaconE.visible = this.cine.on && !!this.cine.beacon && pxOf(E.R_E, [0, 0, 0]) < 9; rel([0, 0, 0], this.beaconE.position);
    this.beaconM.visible = this.cine.on && !!this.cine.beacon && pxOf(E.R_M, rm) < 9; rel(rm, this.beaconM.position);
    const siteG = add(rm, VIEW.site.icrf(t)); rel(siteG, this.siteMarker.position);
    this.siteMarker.visible = norm(sub(siteG, eye)) > 25 && norm(sub(rm, eye)) < 60000;
    // çizgiler
    this.updateLines(x, t, rm, central, eye, extra);
    // etiketler
    const solarV = this.cam.mode === 'SOLAR';                 // Güneş sistemi görünümünde gezegen etiketleri yeterli
    this.placeLabel('earth', [0, 0, E.R_E * 1.08], norm(eye) > 30000 && !solarV, 0);
    this.placeLabel('moon', add(rm, [0, 0, E.R_M * 1.12]), norm(sub(rm, eye)) > 9000 && !solarV, 0);
    this.placeLabel('veh', x.r, dCamVeh > 1.5 && !solarV && !this.asc, 14); this.labelGive('earth', 'veh');
    // yakın planda (araç görünümü) TLI kademesinin etiketi: kademe takılıyken, kademenin ortasında
    if (this.labels.stagetag) {
      const on = this.stackStage.visible && dCamVeh < 0.6 && !this.cine.on && !!this.labels.stagetag.textContent;
      if (on) { const off = new THREE.Vector3(0, 0, this.stackStage.position.z - this.place.stage.len * KM * 0.5).applyQuaternion(this.attQ); this.placeLabel('stagetag', add(x.r, [off.x, off.y, off.z]), true, -10); }
      else this.labels.stagetag.style.display = 'none';
    }
    // ayrılan kademelerin işaretçileri ve etiketleri: her biri kendi adıyla (TLI kademesi, Ay yörünge kademesi); yakındayken (model görünür) işaretçi çizilmez
    const seenMk = new Set();
    for (const d of extra.debris || []) {
      let e = this.debrisMarkers.get(d.id);
      if (!e) {
        const el = document.createElement('div'); el.className = 'lbl lbl-stage'; el.textContent = d.name || 'Kademe'; this.labelsEl.appendChild(el);
        e = { mk: this.makeMarker(0x9aa3b5, 0.014), key: 'deb' + d.id }; this.labels[e.key] = el; this.debrisMarkers.set(d.id, e);
      }
      const far = norm(sub(d.r, eye)) > 1.5; e.mk.visible = far; rel(d.r, e.mk.position); this.placeLabel(e.key, d.r, far, 12); seenMk.add(d.id);
    }
    for (const [id, e] of this.debrisMarkers) if (!seenMk.has(id)) { e.mk.visible = false; this.labels[e.key].style.display = 'none'; }
    this.placeLabel('site', siteG, this.siteMarker.visible, 12);
    this.updateCelestial(t, rm, eye);
    // yıldızlar: aydınlık Ay yüzeyine ya da gündüz Dünya'ya pozlanan kamerada görünmez (Apollo fotoğraflarındaki gibi)
    const onSurface = extra.local && extra.local.p[2] < 30;
    this.starLight(onSurface ? 0.08 : 0.55);
    this.central = central; this.info = info;
    if (this.cine.on) this.applyCineVis();
  }

  // efektler: ayrılma parlaması/pufları ve iniş motorunun kaldırdığı Ay tozu
  updateFx(dt, x, extra, info, zNow, rel, sd, lit, k, thr) {
    const H = this.renderer.domElement.height || 800, pr = this.renderer.getPixelRatio(), fov = this.camera.fov, t = x.t, rm = info.rm;
    this.dust.setView(H, fov, pr); this.puffs.setView(H, fov, pr);                        // nokta boyu çizim tamponunun pikseliyle ölçülür
    const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    // --- ayrılma: yeni ayrılan kademe → parlama + pufları (ayrılma düzleminde halka)
    const deb = extra.debris || [], nDeb = deb.length;
    if (this._nDeb !== undefined && nDeb > this._nDeb && info.vehPos) {
      const d = deb[nDeb - 1], zSep = d.kind === 'orb' ? -3.05 : -(3.05 + (this.nStages > 2 ? this.place.orb.len : 0));
      const q = this.attQ, ax = new THREE.Vector3(0, 0, 1).applyQuaternion(q), bx = new THREE.Vector3(1, 0, 0).applyQuaternion(q), by = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const c = ax.clone().multiplyScalar(zSep);
      this.puffs.spawn(c.x, c.y, c.z, 0, 0, 0, 9, 0.42, 1.0);                                  // parlama
      for (let i = 0; i < 70; i++) {
        const th = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 7.5, ct = Math.cos(th), st = Math.sin(th), ax_ = (Math.random() - 0.5) * 3;
        const rx = bx.x * ct + by.x * st, ry = bx.y * ct + by.y * st, rz = bx.z * ct + by.z * st, r0 = 1.4 + Math.random() * 0.6;
        this.puffs.spawn(c.x + rx * r0, c.y + ry * r0, c.z + rz * r0, rx * sp + ax.x * ax_, ry * sp + ax.y * ax_, rz * sp + ax.z * ax_, 0.45 + Math.random() * 0.8, 0.9 + Math.random() * 1.1, 0.55 + Math.random() * 0.3);
      }
    }
    this._nDeb = nDeb;
    rel(info.vehPos, this.puffs.group.position); this.puffs.update(dt);
    // --- Ay tozu: son kademe (iniş aracı) motoru yere yakınken yüzeye çarpan plümün radyal savurduğu toz; yerel çerçeve: iniş yerinde (x: yaklaşma ekseni, z: dikey), Ay'la döner
    const lander = k === this.nStages - 1;
    const dg = this.dust;
    if (info.central === 'M') {
      const up = unit(VIEW.site.icrf(t)), sitePt = add(rm, VIEW.site.icrf(t)), axA = info.drAxis || unit(cross([0, 0, 1], up)), xx = unit(sub(axA, scale(up, dot(axA, up)))), yy = cross(up, xx);
      this._m4 = this._m4 || new THREE.Matrix4(); this._m4.makeBasis(V3(xx), V3(yy), V3(up)); dg.group.quaternion.setFromRotationMatrix(this._m4); rel(sitePt, dg.group.position);
      if (lander && thr > 0.02) {
        const zA = [zNow.x, zNow.y, zNow.z], eng = add(info.vehPos, scale(zA, this.place.lander.exitZ * KM)), h = dot(sub(eng, sitePt), up) * 1000, cosT = dot(zA, up);
        // toz başlangıç yüksekliği itkiyle ölçeklenir (touchdown.js dustOnset: SCALPSS/Blue Ghost ~15 m @ ~1 kN, h ∝ √T); itki = itki ivmesi (worker forces) × kütle
        const Tn = x.forces && x.forces.thrust ? x.forces.thrust * x.m : 0, hOn = 15 * Math.sqrt(Math.max(0, Tn) / 1000);
        if (h > 0.4 && h < hOn && cosT > 0.5) {
          const imp = add(eng, scale(zA, -(h / cosT) * KM)), px = dot(sub(imp, sitePt), xx) * 1000, py = dot(sub(imp, sitePt), yy) * 1000;
          const rate = 4200 * Math.min(1, thr * 1.4) * (1 - Math.min(1, Math.max(0, (h - 0.125 * hOn) / (0.875 * hOn)))), nn = rate * dt + Math.random();
          const sinE = Math.max(0, dot(unit(sub(E.sunPos(t), sitePt)), up));
          for (let i = 0; i < Math.floor(nn); i++) {            // ince parçacıklar, yere yakın radyal tabaka (vakumda sürtünme/bulut yok): yatay hız baskın, dikey küçük
            const th = Math.random() * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th), sp = (7 + Math.random() * 46) * (0.55 + 0.7 * Math.min(1, thr)), r0 = 0.5 + h * 0.1 * Math.random();
            dg.spawn(px + ct * r0, py + st * r0, 0.05, ct * sp, st * sp, 0.15 + Math.random() * 1.9 * Math.min(1, 12 / (h + 2)), 0.22 + Math.random() * 0.6, 3 + Math.random() * 3, 0.26 + Math.random() * 0.22);
          }
          dg.mat.uniforms.uLit.value = 0.1 + SUN_I * 0.62 * sinE * lit;
        }
      }
      dg.update(dt, [0, 0, -1.62], 0);
    } else if (dg.n) dg.update(dt, [0, 0, -1.62], 0);
    if (!lander || info.central !== 'M') { /* yer çerçevesi yok: mevcut parçacıklar kendi ömrüyle söner */ }
  }

  // dolaylı ışık: Dünya ve Ay'ın aracı aydınlatan yansıması (earthshine, moonshine). Harita +z'de bir ışık lekesi taşır; leke cisme doğru döndürülür, şiddeti
  //   albedo × Güneş aydınlığı × (araçtan görünen Güneş'in aydınlattığı kesir) × (açısal alanın haritadaki lekeye oranı, sin²) olur: LEO'da güçlü mavi dolgu, Ay mesafesinde ihmal edilebilir.
  updateEnv(vehPos, sun, rm, lit) {
    const sunU = unit(sub(sun, vehPos)), k0 = Math.sin(ENV_HALF_DEG * Math.PI / 180) ** 2;
    let best = null;
    for (const [c, R, alb, tex] of [[[0, 0, 0], E.R_E, 0.30, this.env.earth], [rm, E.R_M, 0.12, this.env.moon]]) {
      const d = sub(c, vehPos), D = norm(d); if (D < R * 1.0005) continue;
      const f = 0.5 + 0.5 * dot(unit(sub(vehPos, c)), sunU), sa2 = Math.min(1, (R / D) ** 2);
      const I = alb * SUN_I * f * Math.min(1.15, sa2 / k0) * lit;
      if (!best || I > best.I) best = { I, d, tex };
    }
    if (!best) { this.scene.environmentIntensity = 0; return; }
    this._ev = this._ev || { a: new THREE.Vector3(), z: new THREE.Vector3(0, 0, 1), q: new THREE.Quaternion() };
    this._ev.a.set(best.d[0], best.d[1], best.d[2]).normalize();
    this._ev.q.setFromUnitVectors(this._ev.a, this._ev.z);                          // ortam çevirimi örneklenen yönü döndürür: cisim yönü → harita +z
    this.scene.environment = best.tex; this.scene.environmentRotation.setFromQuaternion(this._ev.q);
    this.scene.environmentIntensity = best.I;
  }





  updateLines(x, t, rm, central, eye, extra) {
    // anlık (oskülatör) yörünge: merkez cisme göre; noktalar ara dizi kurmadan doğrudan GPU tamponuna yazılır
    const cen = central === 'M' ? rm : [0, 0, 0], vcen = central === 'M' ? E.moonVel(t) : [0, 0, 0];
    const mu = central === 'M' ? E.MU_M : E.MU_E;
    const r = sub(x.r, cen), v = sub(x.v, vcen), el = E.elements(r, v, mu);
    const oa = this.osc.geometry.attributes.position.array;
    const no = conicEach(el, r, mu, central === 'M' ? 60000 : 1.2e6, 721, (i, px, py, pz) => { oa[i * 3] = px + cen[0] - eye[0]; oa[i * 3 + 1] = py + cen[1] - eye[1]; oa[i * 3 + 2] = pz + cen[2] - eye[2]; });
    this.osc.geometry.setDrawRange(0, no); this.upload(this.osc.geometry.attributes.position, no);
    this.osc.material.color.set(central === 'M' ? 0xc88cff : (el.e < 1 ? 0x49b6ff : 0xff8a3d));
    this.osc.visible = !this.asc && x.phase !== 'INDI' && !(extra.local && extra.local.p[2] < 20);        // kalkışta anlık yörünge elipsi yanıltıcı (yer altına inen balistik yay)
    this.oscEl = { ...el, central };
    // iz: Dünya merkezli ve Ay merkezli ayrı (Ay yörüngesi Ay'la birlikte taşınır); noktalar fizik worker'ından gelir
    const T = this.trail;
    if (T.E.n > 39000) { T.E.dropFirst(1000); T.S.dropFirst(1000); } if (T.M.n > 39000) { T.M.dropFirst(1000); T.SM.dropFirst(1000); }
    const nearGround = !!this.asc || (extra.local && extra.local.p[2] < 20);             // kalkışta görev izi (yörüngeye girişten sonrası) çizilmez: yatay hareket izlenimi vermesin
    const trailsOn = !nearGround && (!this.cine.on || !!this.cine.lines);                 // görünmeyecek iz tamponları doldurulmaz/yüklenmez
    this.trailLineM.visible = !nearGround; this.trailLineE.visible = !nearGround;
    const fill = (line, st, off, own) => {
      const attr = line.geometry.attributes.position, a = attr.array, n = st.fillRelative(a, off, eye);
      let m = n;
      if (n && own) { a[n * 3] = x.r[0] - eye[0]; a[n * 3 + 1] = x.r[1] - eye[1]; a[n * 3 + 2] = x.r[2] - eye[2]; m = n + 1; }       // iz ucu aracın anlık konumuna bağlanır
      line.geometry.setDrawRange(0, m); this.upload(attr, m);
    };
    // Dünya–Ay görünümü (SYSTEM kamera): Dünya merkezli iz Ay'la birlikte dönen çerçevede çizilir — her nokta kendi anındaki Dünya→Ay eksenlerinde saklanır (T.S),
    // şimdiki eksenlere taşınır. Dünya–Ay doğrusu sabit kalır; gidiş yolu eylemsiz çerçevedeki yay yerine S biçiminde Ay'a varır (serbest dönüş "sekiz"inin gidiş yarısı).
    const syn = (this.cam.mode === 'SYSTEM' || (this.cine.on && !!this.cine.syn)) && T.S.n === T.E.n;
    if (trailsOn && syn) {
      const B = synodicBasis(rm, E.moonVel(t)), attr = this.trailLineE.geometry.attributes.position, a = attr.array, sa = T.S.a, n = T.S.n;
      for (let i = 0; i < n * 3; i += 3) { const u = sa[i], v = sa[i + 1], w = sa[i + 2]; a[i] = u * B[0][0] + v * B[1][0] + w * B[2][0] - eye[0]; a[i + 1] = u * B[0][1] + v * B[1][1] + w * B[2][1] - eye[1]; a[i + 2] = u * B[0][2] + v * B[1][2] + w * B[2][2] - eye[2]; }
      let m = n; if (n && central === 'E') { a[n * 3] = x.r[0] - eye[0]; a[n * 3 + 1] = x.r[1] - eye[1]; a[n * 3 + 2] = x.r[2] - eye[2]; m = n + 1; }
      this.trailLineE.geometry.setDrawRange(0, m); this.upload(attr, m);
      const aM = this.trailLineM.geometry.attributes.position; let k = fillMoonSynodic(aM.array, T.SM, T.M, B, norm(rm), E.MOON_ZONE, eye);
      if (k && central === 'M') { for (let i = 0; i < 3; i++) aM.array[k * 3 + i] = x.r[i] - eye[i]; k++; }
      this.trailLineM.geometry.setDrawRange(0, k); this.upload(aM, k);
      this.osc.visible = false;                                                           // anlık yörünge elipsi eylemsiz çerçevededir: dönen çerçevedeki izle çelişir
    } else if (trailsOn) { fill(this.trailLineE, T.E, [0, 0, 0], central === 'E'); fill(this.trailLineM, T.M, rm, central === 'M'); }
    // Ay'ın yolu (±4 gün)
    const mpVisible = !['EMB', 'SYSTEM', 'SOLAR'].includes(this.cam.mode) && (norm(eye) > 60000 || (norm(sub(rm, eye)) > 30000 && central === 'E'));
    this.drawMoonPath(t, eye, mpVisible);
  }
  // Ay'ın yolu (±4 gün, 600 nokta): örnekler saatte bir yenilenir, çizgi yalnız görünürken GPU'ya yüklenir (görev ve Canlı Gökyüzü ortak)
  drawMoonPath(t, eye, visible) {
    if (!this.moonPathT || Math.abs(t - this.moonPathT) > 3600) {
      this.moonPathT = t; this.moonPathPts = [];
      for (let i = 0; i < 600; i++) this.moonPathPts.push(E.moonPos(t - 4 * 86400 + (i * 8 * 86400) / 599));
    }
    if (visible) {
      const ma = this.moonPath.geometry.attributes.position.array;
      this.moonPathPts.forEach((p, i) => { ma[i * 3] = p[0] - eye[0]; ma[i * 3 + 1] = p[1] - eye[1]; ma[i * 3 + 2] = p[2] - eye[2]; });
      this.moonPath.geometry.setDrawRange(0, 600); this.upload(this.moonPath.geometry.attributes.position, 600);
    }
    this.moonPath.visible = visible;
  }
  // tamponun yalnız kullanılan ilk n noktasını GPU'ya yükle (varsayılan: tüm dizi; 40.000 noktalık iz tamponu ~480 KB'tır)
  upload(attr, n) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n * 3); attr.needsUpdate = true; }

  // araç Dünya'nın yanındayken iki yazı üst üste biner: Dünya'nınki çekilir (Dünya ekranda zaten görünür)
  labelGive(k, over) {
    const a = this.labels[k], b = this.labels[over]; if (!a || !b || a.style.display === 'none' || b.style.display === 'none' || !a.pos || !b.pos) return;
    const w = (d) => (d.wT === d.textContent ? d.w : (d.wT = d.textContent, d.w = d.offsetWidth));          // genişlik metin değişince ölçülür (her karede yerleşim hesabı olmasın)
    if (Math.abs(a.pos[0] - b.pos[0]) < (w(a) + w(b)) / 2 + 4 && Math.abs(a.pos[1] - b.pos[1]) < 20) a.style.display = 'none';
  }
  placeLabel(k, p, vis, dy) {
    const d = this.labels[k]; if (!d) return;
    if (!vis) { d.style.display = 'none'; return; }
    const e = this.eye, v = new THREE.Vector3(p[0] - e[0], p[1] - e[1], p[2] - e[2]).project(this.camera);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { d.style.display = 'none'; return; }
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const X = d.pos = [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h - dy]; if (k === 'stagetag' && w > 310) X[0] = Math.max(150, Math.min(w - 150, X[0]));          // uzun açıklama (en çok 280 px) ekranın kenarında kesilmesin
    d.style.display = 'block'; d.style.transform = `translate(${X[0]}px, ${X[1]}px) translate(-50%, -100%)`;
  }

  // pozlama uyarlaması ve Güneş mercek parlaması (pozlama.js): ölçüm sahne geometrisinden; kesmede (bakış 15°'den çok döner ya da göz hedefe uzaklığının
  // %25'inden çok sıçrar) beklemeden hedefe atlar. ?poz=0 kapatır (pozlama 1)
  meterFrame(eye, target, sun, rm, vehPos, lit, dt) {
    if (this.expOff === undefined) this.expOff = /[?&]poz=0\b/.test(location.search);
    const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion), dir = [fw.x, fw.y, fw.z];
    const cg = Math.max(-1, Math.min(1, dot(unit(sub(sun, rm)), unit(sub(eye, rm))))), tg = Math.sqrt((1 - cg) / Math.max(1 + cg, 1e-4));
    const wMoon = 0.55 * (1 + 1 / (1 + tg / 0.06)) / (1 + 1 / (1 + 1 / 0.06));          // Ay albedosu ve dolunay parlaması (FS_MOON ile aynı)
    const m = meter({ eye, dir, fovY: this.camera.fov, aspect: this.camera.aspect, sun, bodies: [{ c: [0, 0, 0], R: E.R_E, w: 1 }, { c: rm, R: E.R_M, w: wMoon }], veh: { p: vehPos, size: 0.012, lit } });
    const pe = this.expEye, cut = !pe || dot(dir, this.expDir) < Math.cos(0.26) || norm(sub(eye, pe)) > 0.25 * norm(sub(target, eye));
    this.expEye = eye.slice(); this.expDir = dir; this.expMeter = m;
    this.expCur = this.expOff ? 1 : cut ? m.target : adapt(this.expCur, m.target, dt);
    this.renderer.toneMappingExposure = (this.expBase || 1) * this.expCur;
    if (this.post) {
      const v = new THREE.Vector3(...unit(sub(sun, eye))).multiplyScalar(1e6).project(this.camera), x = (v.x + 1) / 2, y = (v.y + 1) / 2;
      const on = v.z < 1 ? 1 - Math.max(0, Math.min(1, (Math.max(Math.abs(v.x), Math.abs(v.y)) - 1) / 0.35)) : 0;
      this.post.setFlare(x, y, on > 0 ? on * sunVisible(eye, sun, [[[0, 0, 0], E.R_E], [rm, E.R_M]]) : 0);
    }
  }

  render() {
    if (!this.ready || this.ctxLost) return;                       // bağlam kaybı: küre verisi yüklenince bırakıldı, sayfa yenilenene dek çizilemez
    const now = performance.now(), raw = (now - this._lastRender) / 1000 || 0.016, dt = Math.min(0.1, raw); this._lastRender = now; this.cloudFade(dt);
    if (this.cine.on && this.post && this.post.active) this.post.render(dt, raw); else this.renderer.render(this.scene, this.camera);
  }

  // sinematik kip: son işlem hattı (post.js) ilk kullanımda yüklenir; piksel oranı bellek için sınırlanır; işaretçi/etiket/çizgiler gizlenir (cinema.js çağırır)
  async setCinematic(on, opts = {}) {
    if (on) {
      const pr0 = this._pr0 = this._pr0 || this.renderer.getPixelRatio();                   // çıkışta dönülecek oran: yükleme ve kademe değişikliğinden önce
      if (!this.post) {
        // çizim çözünürlüğü: kademeye göre piksel oranı (post.js targetPixelRatio); 'ultra' = 4K iç çözünürlük. Kare süresi yetmezse kademe düşer (ultra → high → medium → low)
        const gl = this.renderer.getContext(), maxTex = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096);
        this._postLoad = this._postLoad || import('./post.js').then((PM) => {
          this._prOf = (l) => PM.targetPixelRatio(l, this.canvas.clientWidth, this.canvas.clientHeight, this._pr0 || 1, maxTex);
          const touch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
          return PM.Post.create(this.renderer, this.scene, this.camera, { level: opts.level || (PM.wantsUltra({ touch, memGB: navigator.deviceMemory ?? 8, maxTex }) ? 'ultra' : 'high'),
            applyPixelRatio: (l) => this.renderer.setPixelRatio(this._prOf(l)),
            onLevel: (l) => { this.cine.level = l; this.resize(this.canvas.clientWidth, this.canvas.clientHeight); if (this._cineOnLevel) this._cineOnLevel(l); } });
        });
        try { this.post = await this._postLoad; } catch (e) { this._postLoad = null; throw e; }                    // yüklenemedi (ağ): sonraki deneme yeniden ister
      }
      this._pr0 = this._pr0 || pr0;                                                       // yüklenirken durdurulduysa silinmiştir
      this._cineOnLevel = opts.onLevel || null;
      if (opts.level) { if (this.post.level !== opts.level) this.post.setLevel(opts.level); this.post.locked = true; } else this.post.locked = false;       // sabit kalite (deneme/ayar): uyarlama kapalı
      this.renderer.setPixelRatio(this._prOf(this.post.level));
      this.cine.level = this.post.level;
    } else if (this._pr0) { this.renderer.setPixelRatio(this._pr0); this._pr0 = null; }
    this.cine.on = on;
    this.sunSprite.material.color.setScalar(on ? 3 : 1); this.sunSprite.scale.setScalar(on ? 0.03 : 0.09); this.expBase = on ? 0.92 : 1.0; this.renderer.toneMappingExposure = this.expBase * (this.expCur || 1);
    this.labelsEl.style.display = on ? 'none' : '';
    this.resize(this.canvas.clientWidth, this.canvas.clientHeight);
  }
  gorevIsaretleriGizle() {
    if (!this.lMarkers) return;                                                         // sahne daha kurulmadı
    const D = [...this.debrisMarkers.values()];
    for (const m of [...this.debrisMeshes.values(), ...D.map((e) => e.mk), ...this.lMarkers]) m.visible = false;
    for (const k of ['veh', 'lp', 'lp2', 'stagetag', ...D.map((e) => e.key)]) if (this.labels[k]) this.labels[k].style.display = 'none';
  }
  // sinematik kipte ekran işaretçileri ve çizgiler kapalı (iz çizgileri yalnız geniş çekimlerde, cine.lines)
  applyCineVis() {
    for (const o of [this.vehMarker, this.siteMarker, this.embMarker, ...this.lMarkers]) o.visible = false;
    for (const e of this.debrisMarkers.values()) e.mk.visible = false;
    for (const o of [this.stageOsc, this.moonPath, this.haloPath, this.earthAxis, this.moonAxis, this.earthMer, this.moonMer, this.embEarth, this.embMoon]) o.visible = false;
    this.osc.visible = this.osc.visible && !!this.cine.osc;                    // anlık yörünge elipsi yalnız istenen çekimlerde
    this.trailLineE.visible = this.trailLineM.visible = this.trailLineE.visible && !!this.cine.lines;            // kalkışta ve yüzeyde yine gizli
  }
}
mixin(World, AscentView, CameraRig, SkyView, SurfaceView);
