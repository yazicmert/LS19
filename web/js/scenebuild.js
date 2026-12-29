// Sahnenin kurulması (scene.js'ten ayrıldı; World'e karıştırılır): yıldızlar, Güneş ve ışıklar, Dünya, atmosfer, Ay, işaretçiler, çizgiler ve etiketler.
// Bir kez çalışır (sceneload.js load). Araç arac3b/'de, iniş arazisi yuzey3b/'de, gök cisimleri gezegen3b/'de kurulur.
import * as THREE from 'three';
import * as E from './engine.js';
import { VIEW } from './moonsite.js';
import { Yuzey, EARTH_E2, ayKazanci } from './yuzey3b/index.js';
import { Gezegen, Gunes, PLANETS, yildizKuresi, Dunya, Ay } from './gezegen3b/index.js';
import { BODIES } from './ephem.js';
import { SUN_I } from './scenegeom.js';
import { etiketYap, halkaIsareti, cizgiYap, isikKur } from './temel3b/index.js';
import { makeSpaceEnv, makeGlow } from './etki3b/index.js';

export const ATM_R = E.R_E * 1.0125;     // atmosfer kabuğu

const EMB = 3, GEZEGEN_RENK = { 1: 0xb1a79a, 2: 0xe8cf94, 3: 0x5fb0ff, 5: 0xe0764a, 6: 0xd8b98d, 7: 0xe6d49a, 8: 0x9fe0e6, 9: 0x6f8fff, 10: 0xb0a090 };      // efemeris numarası → işaret rengi; EMB: Dünya–Ay kütle merkezi
const ETIKETLER = [['stagetag', ''], ['earth', 'Dünya'], ['sun', 'Güneş'], ['moon', 'Ay'], ['veh', 'Araç'], ['site', ''],
  ['emb', 'Dünya–Ay kütle merkezi'], ['lp', 'L1'], ['lp2', 'L2']];

export const yerAdi = (site) => `${site.name.split(' · ')[0]} iniş yeri`;

export class SceneBuild {
  build(A) {
    const S = this.scene, { lowMem, aglar } = this; this.aglar = null;  // iş parçacığında kurulmuş ince ağlar (inceAglar) ya da null
    this.stars = yildizKuresi(S, A.stars); this.starLight(0.55);
    this.gunes = new Gunes(S);
    Object.assign(this, isikKur(S, SUN_I)); S.onBeforeRender = () => this.isikDengele();
    const D = new Dunya(S, { A, R: E.R_E, atmR: ATM_R, e2: EARTH_E2, aglar });
    const L = new Ay(S, { A, R: E.R_M, sunI: SUN_I, yer: VIEW.site.me, kazanc: ayKazanci(), aglar, dunya: D });
    this.dunya = D.kure; this.earth = D.kure.mesh; this.hava = D.hava; this.atm = D.hava.mesh; this.ay = L.kure; this.moon = L.kure.mesh;
    const eu = this.earthU = this.canli.eu = D.u, mu = this.moonU = L.u;
    this.yuzey = new Yuzey({ dunya: this.earth, ay: this.moon, eu, mu, RE: E.R_E, RM: E.R_M, renderer: this.renderer, base: this.base, lowMem });
    this.arazi.kur({ site: VIEW.site, mu, harita: L.harita, katman: this.yuzey.moonTiles2, lowMem });
    this.arac.kur(); this.vehicle = this.arac.grup;                    // vehicle: aracın sahnedeki grubu (görünürlük, kalkış roketi)
    // uzay ortamı (earthshine/moonshine IBL): yalnız dolaylı ışık; Güneş DirectionalLight
    this.env = makeSpaceEnv(this.renderer); S.environment = this.env.earth; S.environmentIntensity = 0;
    this.buildMarkers();
    this.buildLines();
    this.buildPlanets();
    for (const [k, txt] of ETIKETLER) this.labels[k] = this.addLabel('lbl lbl-' + k, k === 'site' ? yerAdi(VIEW.site) : txt);
  }
  // yıldızların parlaklığı (0–1); doku yokken karanlık: dokusuz küre düz gri gökyüzü çizerdi
  starLight(k) { this.stars.material.color.setScalar(this.stars.material.map ? k : 0); }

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
