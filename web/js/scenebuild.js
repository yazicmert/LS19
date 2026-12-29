// Sahnenin kurulması (scene.js'ten ayrıldı; World'e karıştırılır): yıldızlar, Güneş ve ışıklar, Dünya, atmosfer, Ay, işaretçiler, çizgiler ve etiketler.
// Bir kez çalışır (sceneload.js load). Araç arac3b/'de, iniş arazisi yuzey3b/'de, gezegenlerin ve Güneş'in gövdeleri gezegen3b/'de kurulur.
import * as THREE from 'three';
import * as E from './engine.js';
import { VIEW } from './moonsite.js';
import { Yuzey, EARTH_E2, ayKazanci } from './yuzey3b/index.js';
import { Gezegen, Gunes, PLANETS, Kure, cisimAglari, kirisHatasi, ayHatasi, sphereGeometry, releaseAfterUpload, EARTH_SEG, VS_BODY, FS_EARTH, VS_ATM, FS_ATM, FS_MOON, EARTHSHINE } from './gezegen3b/index.js';
import { BODIES } from './ephem.js';
import { SUN_I } from './scenegeom.js';
import { etiketYap, halkaIsareti, cizgiYap } from './temel3b/index.js';
import { makeSpaceEnv, makeGlow } from './etki3b/index.js';

export const ATM_R = E.R_E * 1.0125;     // atmosfer kabuğu
const ATM_K = 5.5;                       // atmosfer saçılmasının pozlaması (FS_ATM; diğer cisimlerle aynı tonlamada dengeli)
const EARTH_I = 1.15;                    // Dünya (bulutlar ve okyanus yansıması parlak olduğundan düşük)
// tek renkli 1×1 doku: henüz inmemiş dokunun yer tutucusu
const flat = (c) => { const d = new THREE.DataTexture(new Uint8Array(c), 1, 1); d.needsUpdate = true; return d; };
const BOS = [0, 0, 0, 255], GRI = [128, 128, 128, 255], DUZ_NORMAL = [128, 128, 255, 255];

const EMB = 3, GEZEGEN_RENK = { 1: 0xb1a79a, 2: 0xe8cf94, 3: 0x5fb0ff, 5: 0xe0764a, 6: 0xd8b98d, 7: 0xe6d49a, 8: 0x9fe0e6, 9: 0x6f8fff, 10: 0xb0a090 };      // efemeris numarası → işaret rengi; EMB: Dünya–Ay kütle merkezi
const ETIKETLER = [['stagetag', ''], ['earth', 'Dünya'], ['sun', 'Güneş'], ['moon', 'Ay'], ['veh', 'Araç'], ['site', ''],
  ['emb', 'Dünya–Ay kütle merkezi'], ['lp', 'L1'], ['lp2', 'L2']];

export const yerAdi = (site) => `${site.name.split(' · ')[0]} iniş yeri`;

export class SceneBuild {
  build(A) {
    // Ay renk dokusu sonra inerse yer tutucu: iniş arazisi malzemesi aynı programla (map'li) derlensin; doku gelince yerine geçer (applyUpgrade)
    const mcol = A.mcol || flat([150, 150, 150, 255]); if (!A.mcol) mcol.colorSpace = THREE.SRGBColorSpace;
    this.buildSky(A);
    this.buildLights();
    const aglar = this.aglar; this.aglar = null;                       // iş parçacığında kurulmuş ince ağlar (inceAglar) ya da null
    this.buildEarth(A, aglar);
    this.buildAtmosphere();
    this.buildMoon(A, mcol, aglar);
    const { earthU: eu, moonU: mu, lowMem } = this;
    this.yuzey = new Yuzey({ dunya: this.earth, ay: this.moon, eu, mu, RE: E.R_E, RM: E.R_M, renderer: this.renderer, base: this.base, lowMem });
    this.arazi.kur({ site: VIEW.site, mu, harita: mcol, katman: this.yuzey.moonTiles2, lowMem });
    this.arac.kur(); this.vehicle = this.arac.grup;                    // vehicle: aracın sahnedeki grubu (görünürlük, kalkış roketi)
    // uzay ortamı (earthshine/moonshine IBL): yalnız dolaylı ışık; Güneş DirectionalLight
    this.env = makeSpaceEnv(this.renderer); this.scene.environment = this.env.earth; this.scene.environmentIntensity = 0;
    this.buildMarkers();
    this.buildLines();
    this.buildPlanets();
    for (const [k, txt] of ETIKETLER) this.labels[k] = this.addLabel('lbl lbl-' + k, k === 'site' ? yerAdi(VIEW.site) : txt);
  }
  buildSky(A) {
    this.stars = new THREE.Mesh(sphereGeometry(1e7, 64, 32), new THREE.MeshBasicMaterial({ map: A.stars || null, side: THREE.BackSide, depthWrite: false }));
    this.stars.renderOrder = -10; this.stars.frustumCulled = false; this.starLight(0.55);
    this.scene.add(this.stars);
    this.gunes = new Gunes(this.scene);
  }
  // yıldızların parlaklığı (0–1); doku yokken karanlık: dokusuz küre düz gri gökyüzü çizerdi
  starLight(k) { this.stars.material.color.setScalar(this.stars.material.map ? k : 0); }
  buildLights() {
    const S = this.scene, sun = this.sunLight = new THREE.DirectionalLight(0xffffff, Math.PI * SUN_I);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.00015; sun.shadow.normalBias = 0.00003;
    this.ambient = new THREE.AmbientLight(0x8899bb, 0.02);
    // sinematik kipte soğuk dolgu ışığı (kameradan): gölgedeki gövde silüete dönmesin
    this.cineFill = new THREE.DirectionalLight(0xaec3ff, 0);
    // uydu modellerinin dolgu ışığı (uydu3b/yakin.js kullanır): sahne kurulurken eklenir ki ışıklı malzemelerin programları ilk derlemede onu saysın.
    // Gökyüzü katmanları sonradan eklediğinde ışık sayısı değişiyor ve iniş aracının 4 programı hazır olduktan sonra yeniden derleniyordu.
    this.satFill = new THREE.DirectionalLight(0xbfd0ff, 0); this.satFill.name = 'satFill';
    S.add(sun, sun.target, this.ambient, this.cineFill, this.cineFill.target, this.satFill, this.satFill.target);
    // motor ışığı görünmezken sayılan yedek ışık (scenewarm.js isikDengele)
    this.yedekIsik = new THREE.PointLight(0x000000, 0, 0.1, 2); this.yedekIsik.name = 'yedekIsik'; S.add(this.yedekIsik);
    S.onBeforeRender = () => this.isikDengele();
  }
  // görüş dışındaki cisim köşe işlemeye girmez (frustum culling): her biri ~1 milyon üçgen
  buildEarth(A, aglar) {
    const eu = this.earthU = this.canli.eu = {
      dayMap: { value: A.day || flat([40, 80, 160, 255]) }, nightMap: { value: A.night || flat(BOS) },
      cloudMap: { value: A.clouds || flat(BOS) }, cloudOn: { value: 1 }, specMap: { value: A.spec || flat(BOS) },
      normalMap: { value: A.enorm || flat(DUZ_NORMAL) }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, sunI: { value: EARTH_I },
      heightMap: { value: flat(BOS) }, hSize: { value: new THREE.Vector2(1, 1) }, radius: { value: E.R_E },
      useHeight: { value: 0 }, e2: { value: EARTH_E2 },
      tileMap: { value: flat(BOS) }, useTile: { value: 0 }, tileKind: { value: 0 }, pikselAci: { value: 0 },
      parentMap: { value: flat(BOS) }, pXf: { value: new THREE.Vector4(1, 1, 0, 0) }, pHas: { value: 0 }, tileFade: { value: 1 },      // parça geçişi (her parça kendi kopyasını alır: yuzey3b/karo.js)
      realMap: { value: flat(BOS) }, useReal: { value: 0 },             // görev gününün gerçek bulutları (setRealClouds; parçalar aynı nesneyi paylaşır)
      seasonMap: { value: flat([128, 128, 128, 0]) }, useSeason: { value: 0 } };    // görev döneminin kara rengi (setSeason)
    this.dunya = new Kure({ aglar: cisimAglari(E.R_E, null, aglar && aglar.dunya), sapma: kirisHatasi(E.R_E), R: E.R_E, yama: [E.R_E - 0.07, E.R_E],
      malzeme: [new THREE.ShaderMaterial({ uniforms: eu, vertexShader: VS_BODY, fragmentShader: FS_EARTH })] });
    this.scene.add(this.earth = this.dunya.mesh);
  }
  // atmosfer (gezegen3b/bodyshaders.js FS_ATM): tek saçılmalı ışın yürütme; önçarpımlı karışım (saçılan ışık + yüzeyi puslayan geçirgenlik). Kamera atmosferin
  // içindeyken kabuğun arka yüzü çizilir (placeFrame, her kare)
  buildAtmosphere() {
    const eu = this.earthU;
    const aglar = EARTH_SEG.map(([a, b], i) => (i ? sphereGeometry(ATM_R, a, b, this.dunya.aglar[i]) : null));                  // en ince 256×128 (içeride, yakında)
    this.hava = new Kure({ aglar, sapma: kirisHatasi(ATM_R), R: ATM_R, enInce: 1, malzeme: new THREE.ShaderMaterial({
      uniforms: { sunDir: eu.sunDir, sunI: eu.sunI, Rp: { value: E.R_E }, Ra: { value: ATM_R }, atmK: { value: ATM_K } },
      vertexShader: VS_ATM, fragmentShader: FS_ATM, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }) });
    this.scene.add(this.atm = this.hava.mesh);
  }
  // Ay (LOLA ile yer değiştirmiş)
  buildMoon(A, mcol, aglar) {
    const mu = this.moonU = {
      colorMap: { value: mcol }, normalMap: { value: A.mnorm || flat(DUZ_NORMAL) }, heightMap: { value: A.mh || flat(BOS) },
      hSize: { value: new THREE.Vector2(...(A.mh ? A.mh.userData.size : [1, 1])) },          // boyut: yükleyici saklar (bitmap GPU'ya yüklenince kapatılır)
      radius: { value: E.R_M }, useHeight: { value: A.mh ? 1 : 0 }, e2: { value: 0 },
      sunDir: { value: new THREE.Vector3(1, 0, 0) }, earthDir: { value: new THREE.Vector3(1, 0, 0) }, earthLit: { value: EARTHSHINE }, sunI: { value: SUN_I },
      siteDir: { value: new THREE.Vector3(...VIEW.site.me) }, albScale: { value: 0.8 },
      holeCos: { value: 2.0 },          // delik (arazi yaması varken küre çizilmez): arazi hazır olunca açılır (yuzey3b/arazi.js)
      tileMap: { value: flat(GRI) }, useTile: { value: 0 }, tileAlpha: { value: 0 }, latCut: { value: 2 }, tilePull: { value: 0 }, ...ayKazanci(),
      parentMap: { value: flat(GRI) }, pXf: { value: new THREE.Vector4(1, 1, 0, 0) }, pHas: { value: 0 }, tileFade: { value: 1 } };
    // görünen yüzey LOLA kabartmasıyla −10…+11 km (+ kiriş hatası); uv ve dizin Dünya'nınkiyle ortak, JS kopyaları yüklenince bırakılır
    const { aglar: dunya } = this.dunya, ay = cisimAglari(E.R_M, dunya, aglar && aglar.ay);
    for (const g of ay) g.boundingSphere.radius = E.R_M + 15;
    for (const g of new Set([...dunya, ...ay, ...this.hava.aglar])) if (g) releaseAfterUpload(g);
    this.ay = new Kure({ aglar: ay, sapma: ayHatasi(E.R_M), R: E.R_M + 11.05, yama: [E.R_M - 10.1, E.R_M + 11.05], malzeme: [new THREE.ShaderMaterial({ uniforms: mu, vertexShader: VS_BODY, fragmentShader: FS_MOON })] });
    this.scene.add(this.moon = this.ay.mesh);
  }

  // ---------------------------------------------------------------- işaretçiler, çizgiler, etiketler
  buildMarkers() {
    this.debrisMarkers = new Map();                // ayrılan her kademenin işaretçisi ve (adlı) etiketi updateDebrisTags'te yaratılır
    this.vehMarker = this.makeMarker(0xffd27a, 0.022); this.siteMarker = this.makeMarker(0x7ee0a8, 0.016);
    // sinematik geniş çekimlerde aracın, Dünya'nın ve Ay'ın ışıltısı
    this.beacon = this.makeBeacon(new THREE.Color(5, 3.6, 1.8), 0.03);
    this.beaconE = this.makeBeacon(new THREE.Color(1.1, 1.8, 4.2), 0.034);
    this.beaconM = this.makeBeacon(new THREE.Color(2.6, 2.5, 2.3), 0.022);
  }
  // sabit ekran boyunda işaret halkası
  makeMarker(renk, boy) { return halkaIsareti(this.scene, { renk, boy, sira: 10, cizgi: 6.4, yaricap: 23.04, nokta: 7.68 }); }
  // sabit açısal boyutlu HDR sprite; bloom'u besler
  makeBeacon(color, size) {
    const g = makeGlow(color, 1);
    g.material.sizeAttenuation = false; g.material.depthTest = false; g.scale.set(size, size, 1);
    g.renderOrder = 11; g.visible = false; this.scene.add(g);
    return g;
  }
  buildLines() {
    this.osc = this.makeLine(721, 0x49b6ff);
    this.trailLineE = this.makeLine(40000, 0xff9d3c, 0.9); this.trailLineM = this.makeLine(40000, 0xffb35c, 0.9);
    this.moonPath = this.makeLine(600, 0x6f8f7a, 0.55);
    // Dünya–Ay kütle merkezi: iki cismin bu nokta etrafındaki yolları (canlı efemeristen)
    this.embEarth = this.makeLine(400, 0x5fb0ff, 0.95); this.embEarth.material.depthTest = false; this.embEarth.renderOrder = 5;
    this.embMoon = this.makeLine(400, 0xb9c4d0, 0.6);
    this.embMarker = this.makeMarker(0xffffff, 0.013);
    // halo referans yörüngesi (Ay merkezli, eylemsiz) ve Dünya–Ay L1/L2 noktaları
    this.haloPath = this.makeLine(4000, 0x5fd6c0, 0.75); this.haloPath.visible = false;
    this.lMarkers = [this.makeMarker(0xd7b8ff, 0.011), this.makeMarker(0xd7b8ff, 0.011)];
    // dönüş eksenleri ve başlangıç meridyeni (dönüşü gözle görünür kılar)
    this.earthAxis = this.makeSegment(0x9fd2ff); this.moonAxis = this.makeSegment(0xd9d9d9);
    this.earthMer = this.makeSegment(0xffd27a); this.moonMer = this.makeSegment(0xffd27a);
  }
  // gezegenlerin işareti, güneş merkezli anlık yörüngesi, adı ve gövdesi (EMB: yalnız ilk üçü). Yerleri skyplanets.js
  buildPlanets() {
    this.planets = Object.entries(GEZEGEN_RENK).map(([k, renk]) => {
      const i = +k, emb = i === EMB;
      return { i, m: this.makeMarker(renk, emb ? 0.012 : 0.009), o: this.makeLine(361, renk, 0.55), d: this.addLabel('lbl', emb ? 'Dünya–Ay' : BODIES[i].name), govde: PLANETS[i] ? new Gezegen(this.scene, i, this.dunya.aglar[1]) : null };
    });
  }
  // en çok n noktalık çizgi; noktaları her karede yazılır (scenelines.js)
  makeLine(n, renk, opak = 1) { return cizgiYap(this.scene, n, renk, { opak }); }
  makeSegment(renk) { return this.makeLine(2, renk, 0.9); }
  addLabel(sinif, metin) { return etiketYap(this.labelsEl, sinif, metin); }
}
