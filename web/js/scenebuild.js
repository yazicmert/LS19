// Sahnenin kurulması (scene.js'ten ayrıldı; World'e karıştırılır): yıldızlar, Güneş ve ışıklar, Dünya, atmosfer, Ay, parçacıklar, işaretçiler, çizgiler ve etiketler.
// Bir kez çalışır (sceneload.js load). Araç vehicleview.js'te, iniş arazisi siteterrain.js'te, gezegenler planetbuild.js'te kurulur.
import * as THREE from 'three';
import * as E from './engine.js';
import { VIEW } from './moonsite.js';
import { EARTH_E2 } from './surfaceview.js';
import { VS_BODY, FS_EARTH, VS_ATM, FS_ATM, FS_MOON, EARTHSHINE } from './bodyshaders.js';
import { sphereGeometry, releaseAfterUpload, glowTexture, ringTexture, SUN_I } from './scenegeom.js';
import { makeSpaceEnv, makeGlow, Particles } from './fx.js';
import { EARTH_SEG, BODY_PATCH, ATM_R } from './bodylod.js';

const ATM_K = 5.5;                       // atmosfer saçılmasının pozlaması (FS_ATM; diğer cisimlerle aynı tonlamada dengeli)
const EARTH_I = 1.15;                    // Dünya (bulutlar ve okyanus yansıması parlak olduğundan düşük)
const fullGroup = (g) => { g.addGroup(0, Infinity, 0); return g; };                             // malzeme dizisi: grubu olmayan ağ hiç çizilmez
// tek renkli 1×1 doku: henüz inmemiş dokunun yer tutucusu
const flat = (c) => { const d = new THREE.DataTexture(new Uint8Array(c), 1, 1); d.needsUpdate = true; return d; };
const BOS = [0, 0, 0, 255], GRI = [128, 128, 128, 255], DUZ_NORMAL = [128, 128, 255, 255];

const ETIKETLER = [['stagetag', ''], ['earth', 'Dünya'], ['sun', 'Güneş'], ['moon', 'Ay'], ['veh', 'Araç'], ['site', 'Apollo 11 iniş yeri'],
  ['emb', 'Dünya–Ay kütle merkezi'], ['lp', 'L1'], ['lp2', 'L2']];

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
    this.buildTiles(this.earthU, this.moonU);                          // yüzey parçaları (surfaceview.js)
    this.buildTerrain0(A.dem, mcol);
    this.buildVehicle(A);
    this.buildParticles();
    // uzay ortamı (earthshine/moonshine IBL): yalnız dolaylı ışık; Güneş DirectionalLight
    this.env = makeSpaceEnv(this.renderer); this.scene.environment = this.env.earth; this.scene.environmentIntensity = 0;
    this.buildMarkers();
    this.buildLines();
    this.buildPlanets();
    for (const [k, txt] of ETIKETLER) this.labels[k] = this.addLabel('lbl lbl-' + k, txt);
  }
  buildSky(A) {
    this.stars = new THREE.Mesh(sphereGeometry(1e7, 64, 32), new THREE.MeshBasicMaterial({ map: A.stars || null, side: THREE.BackSide, depthWrite: false }));
    this.stars.renderOrder = -10; this.stars.frustumCulled = false; this.starLight(0.55);
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,244,225,1)'), sizeAttenuation: false, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false }));
    this.sunSprite.scale.set(0.09, 0.09, 1); this.sunSprite.renderOrder = -9;
    this.scene.add(this.stars, this.sunSprite);
  }
  // yıldızların parlaklığı (0–1); doku yokken karanlık: dokusuz küre düz gri gökyüzü çizerdi
  starLight(k) { this.stars.material.color.setScalar(this.stars.material.map ? k : 0); }
  buildLights() {
    const S = this.scene, sun = this.sunLight = new THREE.DirectionalLight(0xffffff, Math.PI * SUN_I);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.00015; sun.shadow.normalBias = 0.00003;
    this.ambient = new THREE.AmbientLight(0x8899bb, 0.02);
    // sinematik kipte soğuk dolgu ışığı (kameradan): gölgedeki gövde silüete dönmesin
    this.cineFill = new THREE.DirectionalLight(0xaec3ff, 0);
    // uydu modellerinin dolgu ışığı (satmodels.js kullanır): sahne kurulurken eklenir ki ışıklı malzemelerin programları ilk derlemede onu saysın.
    // Gökyüzü katmanları sonradan eklediğinde ışık sayısı değişiyor ve iniş aracının 4 programı hazır olduktan sonra yeniden derleniyordu.
    this.satFill = new THREE.DirectionalLight(0xbfd0ff, 0); this.satFill.name = 'satFill';
    S.add(sun, sun.target, this.ambient, this.cineFill, this.cineFill.target, this.satFill, this.satFill.target);
  }
  // Cisim ağları: ince ağın dizini ufuk yamaları sırasında (bodyband.js): her karede yalnız görülebilen yamalar çizilir (bodyBand; geometry.groups). Gruplar
  // yalnız malzeme dizisiyle çizildiği için Dünya ve Ay'ın malzemesi tek elemanlı dizi; kaba düzeylerde ağın tamamı tek grup.
  // like(i): uv ve dizini ortak kullanılacak ağ; hazir: iş parçacığında kurulmuş ince ağ
  bodyGeos(R, like, hazir) {
    return EARTH_SEG.map(([a, b], i) => fullGroup(sphereGeometry(R, a, b, like(i), i === 0 ? BODY_PATCH : null, i === 0 ? hazir : null)));
  }
  // görüş dışındaki cisim köşe işlemeye girmez (frustum culling): her biri ~1 milyon üçgen
  buildEarth(A, aglar) {
    const eu = this.earthU = {
      dayMap: { value: A.day || flat([40, 80, 160, 255]) }, nightMap: { value: A.night || flat(BOS) },
      cloudMap: { value: A.clouds || flat(BOS) }, cloudOn: { value: 1 }, specMap: { value: A.spec || flat(BOS) },
      normalMap: { value: A.enorm || flat(DUZ_NORMAL) }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, sunI: { value: EARTH_I },
      heightMap: { value: flat(BOS) }, hSize: { value: new THREE.Vector2(1, 1) }, radius: { value: E.R_E },
      useHeight: { value: 0 }, e2: { value: EARTH_E2 }, obsMode: { value: 0 },
      tileMap: { value: flat(BOS) }, useTile: { value: 0 }, tileKind: { value: 0 }, pikselAci: { value: 0 },
      parentMap: { value: flat(BOS) }, pXf: { value: new THREE.Vector4(1, 1, 0, 0) }, pHas: { value: 0 }, tileFade: { value: 1 },      // parça geçişi (her parça kendi kopyasını alır: tiles.js)
      realMap: { value: flat(BOS) }, useReal: { value: 0 },             // görev gününün gerçek bulutları (setRealClouds; parçalar aynı nesneyi paylaşır)
      seasonMap: { value: flat([128, 128, 128, 0]) }, useSeason: { value: 0 } };    // görev döneminin kara rengi (setSeason)
    this.earthGeo = this.bodyGeos(E.R_E, () => null, aglar ? aglar.dunya : null); this.earthLod = 0;          // ayrıntı düzeyleri (earthLodUpdate); hiçbiri atılmaz
    this.earth = new THREE.Mesh(this.earthGeo[0], [new THREE.ShaderMaterial({ uniforms: eu, vertexShader: VS_BODY, fragmentShader: FS_EARTH })]);
    this.scene.add(this.earth);
  }
  // atmosfer (bodyshaders.js FS_ATM): tek saçılmalı ışın yürütme; önçarpımlı karışım (saçılan ışık + yüzeyi puslayan geçirgenlik). Kamera atmosferin
  // içindeyken kabuğun arka yüzü çizilir (placeFrame, her kare)
  buildAtmosphere() {
    this.atmGeo = EARTH_SEG.map(([a, b], i) => (i === 0 ? null : sphereGeometry(ATM_R, a, b, this.earthGeo[i])));
    this.atmGeo[0] = this.atmGeo[1]; this.atmLod = 1;                  // en ince 256×128
    const eu = this.earthU;
    this.atm = new THREE.Mesh(this.atmGeo[1], new THREE.ShaderMaterial({
      uniforms: { sunDir: eu.sunDir, sunI: eu.sunI, Rp: { value: E.R_E }, Ra: { value: ATM_R }, atmK: { value: ATM_K } },
      vertexShader: VS_ATM, fragmentShader: FS_ATM, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    this.scene.add(this.atm);
  }
  // Ay (LOLA ile yer değiştirmiş)
  buildMoon(A, mcol, aglar) {
    const mu = this.moonU = {
      colorMap: { value: mcol }, normalMap: { value: A.mnorm || flat(DUZ_NORMAL) }, heightMap: { value: A.mh || flat(BOS) },
      hSize: { value: new THREE.Vector2(...(A.mh ? A.mh.userData.size : [1, 1])) },          // boyut: yükleyici saklar (bitmap GPU'ya yüklenince kapatılır)
      radius: { value: E.R_M }, useHeight: { value: A.mh ? 1 : 0 }, e2: { value: 0 },
      sunDir: { value: new THREE.Vector3(1, 0, 0) }, earthDir: { value: new THREE.Vector3(1, 0, 0) }, earthLit: { value: EARTHSHINE }, sunI: { value: SUN_I },
      siteDir: { value: new THREE.Vector3(...VIEW.site.me) }, albScale: { value: 0.8 },
      holeCos: { value: 2.0 },          // delik (arazi yaması varken küre çizilmez): arazi hazır olunca açılır (siteterrain.js)
      tileMap: { value: flat(GRI) }, useTile: { value: 0 }, lodDelta: { value: 0 }, tileAlpha: { value: 0 }, latCut: { value: 2 }, tilePull: { value: 0 },
      parentMap: { value: flat(GRI) }, pXf: { value: new THREE.Vector4(1, 1, 0, 0) }, pHas: { value: 0 }, tileFade: { value: 1 } };
    this.holeCos0 = mu.holeCos.value;
    this.moonGeo = this.bodyGeos(E.R_M, (i) => this.earthGeo[i], aglar ? aglar.ay : null); this.moonLod = 0;
    for (const g of this.moonGeo) g.boundingSphere.radius = E.R_M + 15;           // LOLA yer değiştirmesi (±11 km) küre sınırının dışına taşabilir
    // uv ve dizin Dünya ile Ay arasında ortak (sphereGeometry like); JS kopyaları yüklenince bırakılır
    for (const g of new Set([...this.earthGeo, ...this.moonGeo, ...this.atmGeo])) releaseAfterUpload(g);
    this.moon = new THREE.Mesh(this.moonGeo[0], [new THREE.ShaderMaterial({ uniforms: mu, vertexShader: VS_BODY, fragmentShader: FS_MOON })]);
    this.scene.add(this.moon);
  }
  // Ay tozu (iniş yerine bağlı çerçeve, normal harman) ve ayrılma pufları (aracı izleyen eylemsiz çerçeve, toplamalı)
  buildParticles() {
    this.dust = new Particles(2800, { color: [0.52, 0.48, 0.43] });
    this.puffs = new Particles(500, { additive: true, color: [1.0, 0.92, 0.78] }); this.puffs.mat.uniforms.uLit.value = 3.0;
    this.scene.add(this.dust.group, this.puffs.group);
  }

  // ---------------------------------------------------------------- işaretçiler, çizgiler, etiketler
  buildMarkers() {
    this._ring = ringTexture();
    this.debrisMarkers = new Map();                // ayrılan her kademenin işaretçisi ve (adlı) etiketi updateDebrisTags'te yaratılır
    this.vehMarker = this.makeMarker(0xffd27a, 0.022); this.siteMarker = this.makeMarker(0x7ee0a8, 0.016);
    // sinematik geniş çekimlerde aracın, Dünya'nın ve Ay'ın ışıltısı
    this.beacon = this.makeBeacon(new THREE.Color(5, 3.6, 1.8), 0.03);
    this.beaconE = this.makeBeacon(new THREE.Color(1.1, 1.8, 4.2), 0.034);
    this.beaconM = this.makeBeacon(new THREE.Color(2.6, 2.5, 2.3), 0.022);
  }
  // sabit ekran boyunda işaret halkası
  makeMarker(color, size) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._ring, color, sizeAttenuation: false, depthTest: false, toneMapped: false }));
    s.scale.set(size, size, 1); s.renderOrder = 10; this.scene.add(s);
    return s;
  }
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
    this.moonPath = this.makeLine(600, 0x6f8f7a, 0.55); this.stageOsc = this.makeLine(361, 0x8a93a6, 0.5);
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
  // en çok n noktalık çizgi; noktaları her karede yazılır (scenelines.js)
  makeLine(n, color, opacity = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setDrawRange(0, 0);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false }));
    l.frustumCulled = false; this.scene.add(l);
    return l;
  }
  makeSegment(color) { const l = this.makeLine(2, color, 0.9); l.geometry.setDrawRange(0, 2); return l; }
  addLabel(cls, text) {
    const d = document.createElement('div');
    d.className = cls; d.textContent = text; this.labelsEl.appendChild(d);
    return d;
  }
}
