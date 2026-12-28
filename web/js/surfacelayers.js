// Yüzey parçası katmanları (surfaceview.js'ten ayrıldı; World'e karıştırılır): Dünya'da GIBS Blue Marble, Landsat WELD ve HLS; Ay'da Trek LRO WAC ve Kaguya TC.
// Parçalar taban kürelerin gölgelendiricisini, ışığını ve dokularını paylaşır (uniform nesneleri ortak); parçaya özgü olanlar tiledraw.js'te eklenir.
import * as THREE from 'three';
import * as E from './engine.js';
import { TileLayer } from './tiles.js';
import { VS_BODY, FS_EARTH, FS_MOON } from './gezegen3b/index.js';
import { WGS84_F } from './geo.js';
import { israrla } from './israr.js';

// Dünya haritalarının enlemi jeodeziktir: küredeki yön yer merkezli enlemdedir (tilegrid.js merkezEnlem, gezegen3b/bodyshaders.js VS_BODY)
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
const INCE_TEXEL = 2.25 * Math.PI / 180 * E.R_E / 512;                         // Blue Marble'ın en ince (z7) pikseli (km)
// son dokuz gün, yeniden eskiye: HLS'te günün şeridi boş ya da henüz yayımlanmamış olabilir
const hlsGunleri = () => Array.from({ length: 9 }, (_, k) => new Date(Date.now() - (k + 1) * 864e5).toISOString().slice(0, 10));

// tur: kaplamanın türü (gölgelendiricideki tileKind; 0: taban harita, 1: WELD, 2: HLS)
const dunyaMalzemesi = (eu, tur) => (tex) => new THREE.ShaderMaterial({
  uniforms: { ...eu, tileMap: { value: tex }, useTile: { value: 1 }, ...(tur ? { tileKind: { value: tur } } : null) }, vertexShader: VS_BODY, fragmentShader: FS_EARTH });
const WAC_TEXEL = 2 * Math.PI * E.R_M / (256 * 2 ** 9);                         // WAC'in en ince (z8) pikseli (km)
// h: parçanın küreden yüksekliği (km), cekme: tilePull, kanal: düzeltme haritasının kanalı, tabanKm: alttaki yüzeyin pikseli; ek: katmana özgü değişkenler
const ayMalzemesi = (mu, h, cekme, kanal, tabanKm, ek) => (tex) => new THREE.ShaderMaterial({
  uniforms: { ...mu, tileMap: { value: tex }, useTile: { value: 1 }, tilePull: { value: cekme }, radius: { value: E.R_M + h },
    kazancKanal: { value: new THREE.Vector2(...kanal) }, parcaKm: { value: tabanKm / 0.9 }, ...ek }, vertexShader: VS_BODY, fragmentShader: FS_MOON });

export class SurfaceLayers {
  // eu, mu: Dünya ve Ay küresinin gölgelendirici değişkenleri
  buildTiles(eu, mu) {
    const nTex = (n) => (this.lowMem ? Math.round(n / 2) : n);                 // telefonda ekran küçük: yarısı yeter (512'lik parça ~1,4 MB)
    this.buildEarthTiles(eu, nTex);
    this.buildMoonTiles(mu, nTex);
    for (const L of [this.earthTiles, this.earthWeld, this.earthHls, this.moonTiles, this.moonTiles2]) L.renderer = this.renderer;      // promote: bu karede çizilecek parçanın dokusu açılırken hemen yüklenir (tiledraw.js)
  }
  buildEarthTiles(eu, nTex) {
    const dunya = { parent: this.earth, R: E.R_E, scheme: 'gibs', tileSize: 512, e2: EARTH_E2, shells: true };
    this.earthTiles = new TileLayer({ ...dunya, minZ: 3, maxZ: 7, baseTexelKm: tabanTexel(E.R_E), maxTextures: nTex(130), concurrency: 16,
      url: (z, x, y) => `${GIBS}BlueMarble_ShadedRelief_Bathymetry/default/500m/${z}/${y}/${x}.jpeg`,
      material: dunyaMalzemesi(eu, 0) });
    // Dünya kaplamaları (Blue Marble'ın ≈490 m'sinden daha ince): Landsat WELD (30 m, bulutsuz, ~2000) ya da HLS (30 m, güncel, bulutlu); düğmeyle seçilir
    const kaplama = { ...dunya, rootZ: 4, minZ: 8, maxZ: 11, baseTexelKm: INCE_TEXEL };
    this.earthWeld = new TileLayer({ ...kaplama, maxTextures: nTex(110), concurrency: 16, minBytes: 8000, overlay: true, blend: true,
      url: (z, x, y) => `${GIBS}Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/31.25m/${z}/${y}/${x}.jpeg`,
      material: dunyaMalzemesi(eu, 1) });
    this.earthHls = new TileLayer({ ...kaplama, maxTextures: nTex(70), concurrency: 12, minBytes: 3000, noBoost: true, overlay: true,
      urls: (z, x, y) => hlsGunleri().map((d) => `${GIBS}HLS_S30_Nadir_BRDF_Adjusted_Reflectance/default/${d}/31.25m/${z}/${y}/${x}.png`),
      material: dunyaMalzemesi(eu, 2) });
  }
  buildMoonTiles(mu, nTex) {
    const ay = { parent: this.moon, R: E.R_M, scheme: 'eq', tileSize: 256 };
    this.moonTiles = new TileLayer({ ...ay, minZ: 4, maxZ: 8, baseTexelKm: tabanTexel(E.R_M), maxTextures: nTex(260),
      url: (z, x, y) => `${TREK}LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/${z}/${y}/${x}.jpg`,
      material: ayMalzemesi(mu, 0.004, 0.0589, KANAL_WAC, tabanTexel(E.R_M)) });
    // WAC'in (≈83 m) üstüne SELENE/Kaguya TC ortho mozaiği (≈21 m): yalnız çok yakında; kapsam dışı saydam, orada WAC kalır
    this.moonTiles2 = new TileLayer({ ...ay, rootZ: 4, minZ: 8, maxZ: 10, latLimit: KAGUYA_ENLEM, baseTexelKm: WAC_TEXEL, maxTextures: nTex(200), lodBias: 1.15, overlay: true, blend: true,
      url: (z, x, y) => `${TREK}Kaguya_TCortho_Mosaic_Global_4096ppd/1.0.0/default/default028mm/${z}/${y}/${x}.png`,
      material: ayMalzemesi(mu, 0.009, 0.0735, KANAL_KAGUYA, WAC_TEXEL, { tileAlpha: { value: 1 }, latCut: { value: Math.sin(KAGUYA_ENLEM * Math.PI / 180) } }) });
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
      this.moonU.kazancMap.value = t;
      return true;
    });
  }
}
