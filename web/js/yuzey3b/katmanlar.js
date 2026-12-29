// Yüzey parçası katmanları: Dünya'da GIBS Blue Marble, Landsat WELD ve HLS; Ay'da Trek LRO WAC ve Kaguya TC. Kurulmaları ve her karedeki güncellemeleri.
// Parçalar taban kürelerin gölgelendiricisini, ışığını ve dokularını paylaşır (uniform nesneleri ortak); parçaya özgü olanlar karociz.js'te eklenir.
import * as THREE from 'three';
import { TileLayer } from './karo.js';
import { VS_BODY, FS_EARTH, FS_MOON } from '../gezegen3b/index.js';
import { WGS84_F } from '../geo.js';
import { israrla } from '../israr.js';

// Dünya haritalarının enlemi jeodeziktir: küredeki yön yer merkezli enlemdedir (karoag.js merkezEnlem, gezegen3b/bodyshaders.js VS_BODY)
export const EARTH_E2 = WGS84_F * (2 - WGS84_F);
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/';
const TREK = 'https://trek.nasa.gov/tiles/Moon/EQ/';
const KAGUYA_ENLEM = 58;                                                       // derece: TC mozaiği bunun ötesinde kullanılmaz (kapsamı yaklaşık 65°K–65°G)
// parçanın düzeltme haritasındaki (kazancMap) kanalı; harita gelene dek bütün Ay'ın ortancası: parlaklık yaklaşık, yine kesintisiz
const KANAL_WAC = [1, 0], KANAL_KAGUYA = [0, 1];
export const KAZANC_YOK = [110, 130, 128, 0];
// Ay gölgelendiricisinin düzeltme değişkenleri (gezegen3b/bodyshaders.js FS_MOON); küre için başlangıç, haritayı loadMoonGain getirir
export function ayKazanci() {
  const yok = new THREE.DataTexture(new Uint8Array(KAZANC_YOK), 1, 1); yok.needsUpdate = true;
  return { kazancMap: { value: yok }, kazancKanal: { value: new THREE.Vector2() }, parcaKm: { value: 1 }, pikselAci: { value: 0 } };
}
const tabanTexel = (R) => 2 * Math.PI * R / 8192;                              // 8K taban dokunun pikseli (km)
const inceTexel = (R) => 2.25 * Math.PI / 180 * R / 512;                            // Blue Marble'ın en ince (z7) pikseli (km)
// son dokuz gün, yeniden eskiye: HLS'te günün şeridi boş ya da henüz yayımlanmamış olabilir
const hlsGunleri = () => Array.from({ length: 9 }, (_, k) => new Date(Date.now() - (k + 1) * 864e5).toISOString().slice(0, 10));

// tur: kaplamanın türü (gölgelendiricideki tileKind; 0: taban harita, 1: WELD, 2: HLS)
const dunyaMalzemesi = (eu, tur) => (tex) => new THREE.ShaderMaterial({
  uniforms: { ...eu, tileMap: { value: tex }, useTile: { value: 1 }, ...(tur ? { tileKind: { value: tur } } : null) }, vertexShader: VS_BODY, fragmentShader: FS_EARTH });
const wacTexel = (R) => 2 * Math.PI * R / (256 * 2 ** 9);                        // WAC'in en ince (z8) pikseli (km)
// R: Ay yarıçapı, h: parçanın küreden yüksekliği (km), cekme: tilePull, kanal: düzeltme haritasının kanalı, tabanKm: alttaki yüzeyin pikseli; ek: katmana özgü değişkenler
const ayMalzemesi = (mu, R, h, cekme, kanal, tabanKm, ek) => (tex) => new THREE.ShaderMaterial({
  uniforms: { ...mu, tileMap: { value: tex }, useTile: { value: 1 }, tilePull: { value: cekme }, radius: { value: R + h },
    kazancKanal: { value: new THREE.Vector2(...kanal) }, parcaKm: { value: tabanKm / 0.9 }, ...ek }, vertexShader: VS_BODY, fragmentShader: FS_MOON });

const ALCAK_INIS = 0.36;                                                       // km: alçak kalkış kamerasında kabukların indirilmesi
const bakis = new THREE.Vector3(), gozC = new THREE.Vector3(), bakisC = new THREE.Vector3(), qTers = new THREE.Quaternion();

export class Yuzey {
  // dunya, ay: küre ağları; eu, mu: gölgelendirici değişkenleri; RE, RM: yarıçaplar (km); base: site kökü; lowMem: telefon
  constructor({ dunya, ay, eu, mu, RE, RM, renderer, base = '', lowMem = false }) {
    Object.assign(this, { dunya, ay, eu, mu, RE, RM, base });
    const nTex = (n) => (lowMem ? Math.round(n / 2) : n);                      // telefonda ekran küçük: yarısı yeter (512'lik parça ~1,4 MB)
    this.buildEarthTiles(eu, nTex);
    this.buildMoonTiles(mu, nTex);
    this.katmanlar = [this.earthTiles, this.earthWeld, this.earthHls, this.moonTiles, this.moonTiles2];
    for (const L of this.katmanlar) L.renderer = renderer;                     // promote: bu karede çizilecek parçanın dokusu açılırken hemen yüklenir (karociz.js)
    this.mesgul = false;                                                       // parça GPU'ya yükleniyor ya da geçiş yapıyor
    this.durum = { pending: 0, failed: 0, loaded: 0, drawn: 0 };               // katmanların toplam durumu
  }
  // Her kare. camera: sahne kamerası (orijinde), H: görüntü yüksekliği (piksel), secili: Dünya kaplaması ('weld' | 'hls' | 'bm'),
  // dunyaKapali: Dünya'yı rampa zemini çiziyor, alcak: alçak kalkış kamerası
  guncelle({ camera, H, secili, dunyaKapali = false, alcak = false }) {
    this.earthWeld.userOn = secili === 'weld'; this.earthHls.userOn = secili === 'hls';
    if (this.ay.position.length() < 40 * this.RM) this.loadMoonGain();         // Ay dokularının tam çözünürlük eşiği (scene.js)
    camera.updateMatrixWorld(true); camera.getWorldDirection(bakis);
    const D = this.durum, fov = camera.fov * Math.PI / 180;
    D.pending = D.failed = D.loaded = D.drawn = 0; this.mesgul = false;
    for (const L of this.katmanlar) {
      const govde = L === this.moonTiles || L === this.moonTiles2 ? this.ay : this.dunya;
      if (!govde.visible || L.userOn === false || (dunyaKapali && govde === this.dunya)) { L.setEnabled(false); continue; }
      (govde === this.ay ? this.mu : this.eu).pikselAci.value = 2 * Math.tan(fov / 2) / H;
      // rampa zemini yokken (iniyor ya da alınamadı) alçak kalkış kamerası: ince parçaların kabuğu (~400 m, karoag.js shellLift) rampayı örtmesin, 360 m alçaltılır
      if (L.shells) L.group.scale.setScalar(alcak ? 1 - ALCAK_INIS / this.RE : 1);
      qTers.copy(govde.quaternion).invert();                                   // kamera cisim sabit çerçevesinde
      L.update(gozC.copy(govde.position).negate().applyQuaternion(qTers), bakisC.copy(bakis).applyQuaternion(qTers), fov, camera.aspect, H);
      for (const k of Object.keys(D)) D[k] += L.stats[k];
      if (L.busy) this.mesgul = true;
    }
  }
  // saydam çizilen katmanların malzemeleri: programları açılışta derlensin (scenewarm.js)
  isinacak() { return this.katmanlar.filter((L) => L.overlay).map((L) => L.warmMaterial()); }
  buildEarthTiles(eu, nTex) {
    const dunya = { parent: this.dunya, R: this.RE, scheme: 'gibs', tileSize: 512, e2: EARTH_E2, shells: true };
    this.earthTiles = new TileLayer({ ...dunya, minZ: 3, maxZ: 7, baseTexelKm: tabanTexel(this.RE), maxTextures: nTex(130), concurrency: 16,
      url: (z, x, y) => `${GIBS}BlueMarble_ShadedRelief_Bathymetry/default/500m/${z}/${y}/${x}.jpeg`,
      material: dunyaMalzemesi(eu, 0) });
    // Dünya kaplamaları (Blue Marble'ın ≈490 m'sinden daha ince): Landsat WELD (30 m, bulutsuz, ~2000) ya da HLS (30 m, güncel, bulutlu); düğmeyle seçilir
    const kaplama = { ...dunya, rootZ: 4, minZ: 8, maxZ: 11, baseTexelKm: inceTexel(this.RE) };
    this.earthWeld = new TileLayer({ ...kaplama, maxTextures: nTex(110), concurrency: 16, minBytes: 8000, overlay: true, blend: true,
      url: (z, x, y) => `${GIBS}Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/31.25m/${z}/${y}/${x}.jpeg`,
      material: dunyaMalzemesi(eu, 1) });
    this.earthHls = new TileLayer({ ...kaplama, maxTextures: nTex(70), concurrency: 12, minBytes: 3000, noBoost: true, overlay: true,
      urls: (z, x, y) => hlsGunleri().map((d) => `${GIBS}HLS_S30_Nadir_BRDF_Adjusted_Reflectance/default/${d}/31.25m/${z}/${y}/${x}.png`),
      material: dunyaMalzemesi(eu, 2) });
  }
  buildMoonTiles(mu, nTex) {
    const ay = { parent: this.ay, R: this.RM, scheme: 'eq', tileSize: 256 };
    this.moonTiles = new TileLayer({ ...ay, minZ: 4, maxZ: 8, baseTexelKm: tabanTexel(this.RM), maxTextures: nTex(260),
      url: (z, x, y) => `${TREK}LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/${z}/${y}/${x}.jpg`,
      material: ayMalzemesi(mu, this.RM, 0.004, 0.0589, KANAL_WAC, tabanTexel(this.RM)) });
    // WAC'in (≈83 m) üstüne SELENE/Kaguya TC ortho mozaiği (≈21 m): yalnız çok yakında; kapsam dışı saydam, orada WAC kalır
    this.moonTiles2 = new TileLayer({ ...ay, rootZ: 4, minZ: 8, maxZ: 10, latLimit: KAGUYA_ENLEM, baseTexelKm: wacTexel(this.RM), maxTextures: nTex(200), lodBias: 1.15, overlay: true, blend: true,
      url: (z, x, y) => `${TREK}Kaguya_TCortho_Mosaic_Global_4096ppd/1.0.0/default/default028mm/${z}/${y}/${x}.png`,
      material: ayMalzemesi(mu, this.RM, 0.009, 0.0735, KANAL_KAGUYA, wacTexel(this.RM), { tileAlpha: { value: 1 }, latCut: { value: Math.sin(KAGUYA_ENLEM * Math.PI / 180) } }) });
    this.moonTiles2.group.renderOrder = -1;                                    // saydam: toz, çizgi ve etiketlerden önce çizilsin
  }
  // parçaları taban dokunun parlaklığına ve tonuna oturtan harita (tools/ay_kazanc.py): Ay'a yaklaşılınca bir kez iner
  loadMoonGain() {
    if (this.kazancP) return;
    this.kazancP = israrla(async () => {
      const r = await fetch(this.base + 'data/moon_gain.webp', { priority: 'low' });
      if (!r.ok) return false;
      const t = await this.moonTiles.decode(await r.blob());
      t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
      this.mu.kazancMap.value = t;
      return true;
    });
  }
}
