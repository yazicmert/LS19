// Gökyüzünün sabit gövdeleri: yıldız küresi, Dünya (atmosferiyle) ve Ay. Gölgelendirici değişkenleri .u'dadır; dokular sonradan gelirse değer orada değişir
// (sceneload.js applyUpgrade) ve yüzey parçaları (yuzey3b) aynı nesneleri paylaşır.
import * as THREE from 'three';
import { Kure, cisimAglari, kirisHatasi, ayHatasi, sphereGeometry, releaseAfterUpload, EARTH_SEG } from './kure.js';
import { VS_BODY, FS_EARTH, VS_ATM, FS_ATM, FS_MOON, EARTHSHINE } from './bodyshaders.js';

const ATM_K = 5.5;                       // atmosfer saçılmasının pozlaması (FS_ATM; diğer cisimlerle aynı tonlamada dengeli)
const EARTH_I = 1.15;                    // Dünya (bulutlar ve okyanus yansıması parlak olduğundan düşük)
// tek renkli 1×1 doku: henüz inmemiş dokunun yer tutucusu
const flat = (c) => { const d = new THREE.DataTexture(new Uint8Array(c), 1, 1); d.needsUpdate = true; return d; };
const BOS = [0, 0, 0, 255], GRI = [128, 128, 128, 255], DUZ_NORMAL = [128, 128, 255, 255];

export function yildizKuresi(scene, harita) {
  const m = new THREE.Mesh(sphereGeometry(1e7, 64, 32), new THREE.MeshBasicMaterial({ map: harita || null, side: THREE.BackSide, depthWrite: false }));
  m.renderOrder = -10; m.frustumCulled = false; scene.add(m); return m;
}

// Dünya ve atmosfer kabuğu. A: dokular ({ day, night, clouds, spec, enorm }; eksikse yer tutucu), R, atmR: yarıçaplar (km), e2: haritanın basıklığı,
// aglar: iş parçacığında kurulmuş ince ağlar (inceAglar) ya da null
export class Dunya {
  constructor(scene, { A, R, atmR, e2, aglar }) {
    const eu = this.u = {
      dayMap: { value: A.day || flat([40, 80, 160, 255]) }, nightMap: { value: A.night || flat(BOS) },
      cloudMap: { value: A.clouds || flat(BOS) }, cloudOn: { value: 1 }, specMap: { value: A.spec || flat(BOS) },
      normalMap: { value: A.enorm || flat(DUZ_NORMAL) }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, sunI: { value: EARTH_I },
      heightMap: { value: flat(BOS) }, hSize: { value: new THREE.Vector2(1, 1) }, radius: { value: R },
      useHeight: { value: 0 }, e2: { value: e2 },
      tileMap: { value: flat(BOS) }, useTile: { value: 0 }, tileKind: { value: 0 }, pikselAci: { value: 0 },
      parentMap: { value: flat(BOS) }, pXf: { value: new THREE.Vector4(1, 1, 0, 0) }, pHas: { value: 0 }, tileFade: { value: 1 },      // parça geçişi (her parça kendi kopyasını alır: yuzey3b/karo.js)
      realMap: { value: flat(BOS) }, useReal: { value: 0 },             // görev gününün gerçek bulutları (setRealClouds; parçalar aynı nesneyi paylaşır)
      seasonMap: { value: flat([128, 128, 128, 0]) }, useSeason: { value: 0 } };    // görev döneminin kara rengi (setSeason)
    // görüş dışındaki cisim köşe işlemeye girmez (frustum culling): her biri ~1 milyon üçgen
    this.kure = new Kure({ aglar: cisimAglari(R, null, aglar && aglar.dunya), sapma: kirisHatasi(R), R, yama: [R - 0.07, R],
      malzeme: [new THREE.ShaderMaterial({ uniforms: eu, vertexShader: VS_BODY, fragmentShader: FS_EARTH })] });
    scene.add(this.kure.mesh);
    // atmosfer (FS_ATM): tek saçılmalı ışın yürütme; önçarpımlı karışım (saçılan ışık + yüzeyi puslayan geçirgenlik). Kamera atmosferin
    // içindeyken kabuğun arka yüzü çizilir (scene.js placeFrame, her kare)
    const kabuk = EARTH_SEG.map(([a, b], i) => (i ? sphereGeometry(atmR, a, b, this.kure.aglar[i]) : null));                  // en ince 256×128 (içeride, yakında)
    this.hava = new Kure({ aglar: kabuk, sapma: kirisHatasi(atmR), R: atmR, enInce: 1, malzeme: new THREE.ShaderMaterial({
      uniforms: { sunDir: eu.sunDir, sunI: eu.sunI, Rp: { value: R }, Ra: { value: atmR }, atmK: { value: ATM_K } },
      vertexShader: VS_ATM, fragmentShader: FS_ATM, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }) });
    scene.add(this.hava.mesh);
  }
}

// Ay (LOLA ile yer değiştirmiş). A: { mcol, mnorm, mh }, sunI: Güneş aydınlığı, yer: iniş yerinin yönü (birim, Ay'a bağlı), kazanc: parçaların düzeltme
// değişkenleri (yuzey3b ayKazanci), dunya: uv ve dizinleri paylaşılan Dunya
export class Ay {
  constructor(scene, { A, R, sunI, yer, kazanc, aglar, dunya }) {
    // renk dokusu sonra inerse yer tutucu: iniş arazisi malzemesi aynı programla (map'li) derlensin; doku gelince yerine geçer
    const mcol = this.harita = A.mcol || flat([150, 150, 150, 255]); if (!A.mcol) mcol.colorSpace = THREE.SRGBColorSpace;
    const mu = this.u = {
      colorMap: { value: mcol }, normalMap: { value: A.mnorm || flat(DUZ_NORMAL) }, heightMap: { value: A.mh || flat(BOS) },
      hSize: { value: new THREE.Vector2(...(A.mh ? A.mh.userData.size : [1, 1])) },          // boyut: yükleyici saklar (bitmap GPU'ya yüklenince kapatılır)
      radius: { value: R }, useHeight: { value: A.mh ? 1 : 0 }, e2: { value: 0 },
      sunDir: { value: new THREE.Vector3(1, 0, 0) }, earthDir: { value: new THREE.Vector3(1, 0, 0) }, earthLit: { value: EARTHSHINE }, sunI: { value: sunI },
      siteDir: { value: new THREE.Vector3(...yer) }, albScale: { value: 0.8 },
      holeCos: { value: 2.0 },          // delik (arazi yaması varken küre çizilmez): arazi hazır olunca açılır (yuzey3b/arazi.js)
      tileMap: { value: flat(GRI) }, useTile: { value: 0 }, tileAlpha: { value: 0 }, latCut: { value: 2 }, tilePull: { value: 0 }, ...kazanc,
      parentMap: { value: flat(GRI) }, pXf: { value: new THREE.Vector4(1, 1, 0, 0) }, pHas: { value: 0 }, tileFade: { value: 1 } };
    // görünen yüzey LOLA kabartmasıyla −10…+11 km (+ kiriş hatası); uv ve dizin Dünya'nınkiyle ortak, JS kopyaları yüklenince bırakılır
    const ay = cisimAglari(R, dunya.kure.aglar, aglar && aglar.ay);
    for (const g of ay) g.boundingSphere.radius = R + 15;
    for (const g of new Set([...dunya.kure.aglar, ...ay, ...dunya.hava.aglar])) if (g) releaseAfterUpload(g);
    this.kure = new Kure({ aglar: ay, sapma: ayHatasi(R), R: R + 11.05, yama: [R - 10.1, R + 11.05], malzeme: [new THREE.ShaderMaterial({ uniforms: mu, vertexShader: VS_BODY, fragmentShader: FS_MOON })] });
    scene.add(this.kure.mesh);
  }
}

// yerden bakışta ufkun altını örten (alt) ya da gökyüzünü aydınlatan (toplamalı) yarım küre; yönü her karede verilir
export function yarimKubbe(scene, { R, renk, alt = false, sira }) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 16, 0, 2 * Math.PI, alt ? Math.PI / 2 : 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: renk,
    side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: alt ? THREE.NormalBlending : THREE.AdditiveBlending }));
  m.frustumCulled = false; m.renderOrder = sira; scene.add(m); return m;
}
