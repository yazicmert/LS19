// Dünya, Ay ve atmosfer kürelerinin ayrıntı düzeyi (scene.js'ten ayrıldı; World'e karıştırılır): ekrandaki kiriş hatasına göre ağ seçimi ve
// ince ağda yalnız kameranın görebileceği ufuk yamalarının çizilmesi (bodyband.js).
import * as THREE from 'three';
import * as E from './engine.js';
import { patchRanges } from './bodyband.js';
import { pickLod, chordSag as sag, screenErr } from './scenegeom.js';

// Dünya küresinin ayrıntı düzeyi (LOD). Dünya küresi yer değiştirmesizdir (useHeight 0): köşeler yalnız şekli taşır, iki ağ arasındaki fark yalnız kiriş hatasıdır.
// Hata sınırı: 1024×512 ve 256×128 ızgarada her dörtgen Δ = 2π/nLon kenarlı iki dik üçgen; en büyük üçgen ekvatorda, çevrel açısal yarıçapı ρ = Δ/√2
// (hipotenüs ortası). Düzlem ile küre arasındaki en büyük uzaklık (sagitta) s = R(1 − cos ρ) ≈ RΔ²/4 (256'da 0,96 km, 1024'te 0,06 km). Kutup yelpazesindeki
// doku kayması da ≤ RΔ²/4 (teğet). Görünen herhangi bir yüzey noktasının kameraya uzaklığı ≥ h = d − R olduğundan s kadar kayma ekranda ≤ s/h radyan;
// piksel/radyan: (tampon yüksekliği / 2) / tan(fov/2), görüntü köşesine doğru büyüme payıyla × (1 + tan²(fov/2)(1 + en-boy²)) (merkezde 1, köşede ~1,9).
// Kaba ağ bu üst sınır EARTH_LOD_IN pikselin altındayken çizilir, EARTH_LOD_OUT'u aşınca ince ağa dönülür (histerezis bandı: eşikte titreme olmaz).
// Örnek (800×450, fov 50°): kaba ağa geçiş ~4.400 km yükseklikten öte (2× piksel oranlı 1080p'de ~21.000 km); park yörüngesi (~180 km) hep ince ağda kalır.
// Uzakta (küre ekranda küçükken) 64×32 ve 32×16 düzeyleri: aynı ölçütle seçilir (pickLod; gezegenlerdeki skyview.js ayrıntı düzeyiyle aynı). Ör. Saptırma ve
// Lagrange görünümlerinde Dünya, atmosfer ve Ay 0–4 piksel iken 65.536'şar üçgenle çiziliyordu; bu sahnelerde karenin yarısından fazlası onlara gidiyordu.
export const EARTH_SEG = [[1024, 512], [256, 128], [64, 32], [32, 16]];
export const BODY_PATCH = [32, 32];                                  // ince ağın ufuk yamaları: 32 satır × 32 sütun (16 × 32 = 512 yama)
export const ATM_R = E.R_E * 1.0125;                                 // atmosfer kabuğu
const EARTH_SAG = EARTH_SEG.map(([n]) => sag(E.R_E, n));
const ATM_SAG = EARTH_SEG.map(([n]) => sag(ATM_R, Math.min(n, 256)));      // atmosfer kabuğu en ince 256×128
// Ay küresi LOD'u: kaba ağın köşeleri ince ağınkilerin alt kümesi (aynı uv, aynı LOLA yer değiştirmesi), bu yüzden hata ≤ kaba kiriş sapması +
// bir kaba hücre (4×4 ince hücre) içindeki en büyük yükseklik farkı. O fark tam ve düşük bellek yükseklik haritalarında en çok 8,93 km ölçüldü
// (tools/ay_lod.py; sabit bunun altına düşerse araç hata verir). Kamera ile görünür yüzey arasındaki en kısa uzaklık ≥ d − (R_ay + 11,05 km).
// Daha kaba düzeylerde hücre 16×16 (64×32) ve 32×32 (32×16) ince hücre: ölçülen en büyük farklar 12,39 ve 14,20 km.
const MOON_RELIEF = [0, 9.5, 13, 15];                                // km, düzey başına (0: ince ağın kendisi)
const MOON_ERR = EARTH_SEG.map(([n], i) => sag(E.R_M, n) + MOON_RELIEF[i]);
const EARTH_LOD_IN = 0.2, EARTH_LOD_OUT = 0.3;                       // piksel (en kötü durum üst sınırı; kenar yumuşatmalı sınırda < 24/255 fark)

export class BodyLod {
  // Dünya küresi ayrıntı düzeyi (bkz. EARTH_SEG): ekrandaki en kötü kiriş hatası (piksel) eşiğin altında kalan en kaba ağ (32×16 … 1024×512).
  // Kamera orijinde: Dünya merkezine uzaklık = earth.position'ın boyu. Yüzeyde/içeride (h ≤ 0) ya da sayı değilse ince ağ.
  earthLodErr(k = 1) { return this.lodErr(this.earth.position.length() - E.R_E, EARTH_SAG[k]); }
  moonLodErr(k = 1) { return this.lodErr(this.moon.position.length() - (E.R_M + 11.05), MOON_ERR[k]); }
  atmLodErr(k) { return this.lodErr(this.earth.position.length() - ATM_R, ATM_SAG[k]); }
  // en kötü ekran hatası (piksel): yüzey sapması s, görünür yüzeye en kısa uzaklık h; piksel/radyan görüntü köşesi büyümesiyle
  lodErr(h, s) {
    return screenErr(h, s, { fov: this.camera.fov, aspect: this.camera.aspect, height: this.renderer.domElement.height });
  }
  earthLodUpdate() {
    const lod = pickLod(this.earthLod, EARTH_SEG.length, (k) => this.earthLodErr(k), EARTH_LOD_IN, EARTH_LOD_OUT);          // NaN → 0
    if (lod !== this.earthLod) { this.earthLod = lod; this.earth.geometry = this.earthGeo[lod]; }
    // atmosfer: içeride/yakında 256×128
    const al = Math.max(1, pickLod(this.atmLod, EARTH_SEG.length, (k) => this.atmLodErr(k), EARTH_LOD_IN, EARTH_LOD_OUT));
    if (al !== this.atmLod) { this.atmLod = al; this.atm.geometry = this.atmGeo[al]; }
  }
  moonLodUpdate() {
    const lod = pickLod(this.moonLod, EARTH_SEG.length, (k) => this.moonLodErr(k), EARTH_LOD_IN, EARTH_LOD_OUT);
    if (lod !== this.moonLod) { this.moonLod = lod; this.moon.geometry = this.moonGeo[lod]; }
  }
  // Ufuk yamaları (bodyband.js): ince küre ağında yalnız kameradan görülebilecek yamalar çizilir (geometry.groups, dizinde art arda olanlar tek çağrı).
  // Kamera orijinde: yerel çerçevedeki konumu −Q⁻¹·P. Görülemeyen üçgenler zaten arka yüz ya da örtülü olduğundan görüntü değişmez; köşe işi azalır
  // (185 km park yörüngesinde Dünya'nın ~14°'lik başlığı görünür; Ay'a 9.000 km'den bakınca ağın yarısı arkada kalır).
  bodyBand(mesh, rMin, rMax) {
    const g = mesh.geometry, T = g.userData.patches;
    if (!T) return;
    const r = this._br || (this._br = []);
    if (this.noBand) { r.length = 0; r.push(0, T.total); }           // karşılaştırma (sayfa içi A/B denetimi)
    else this.visiblePatches(mesh, rMin, rMax, T, r);
    const G = g.groups; G.length = r.length / 2;                     // grup nesneleri yeniden kullanılır (her karede)
    for (let i = 0; i < G.length; i++) {
      const o = G[i] || (G[i] = { start: 0, count: 0, materialIndex: 0 });
      o.start = r[2 * i]; o.count = r[2 * i + 1];
    }
  }
  visiblePatches(mesh, rMin, rMax, T, r) {
    const q = this._bq || (this._bq = new THREE.Quaternion()), v = this._bv || (this._bv = new THREE.Vector3());
    q.copy(mesh.quaternion).invert();
    v.copy(mesh.position).negate().applyQuaternion(q);
    patchRanges([v.x, v.y, v.z], rMin, rMax, T, r);
  }
}
