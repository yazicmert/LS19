// Gök cisimlerinin küre ağı ve ayrıntı düzeyi: ekrandaki kiriş hatasına göre ağ seçimi, ince ağda yalnız kameranın görebileceği ufuk yamaları (bodyband.js).
// Dünya, atmosferi, Ay ve gezegenler aynı Kure sınıfını kullanır. Sınama: test_kurelod.js.
import * as THREE from 'three';
import { patchRanges } from './bodyband.js';
import { kureDizileri } from './kureag.js';

// like: aynı ızgaralı başka bir küre (sphereGeometry). Doku koordinatları ve üçgen dizini yarıçaptan bağımsızdır: onunkiler paylaşılır, yalnız konumlar
// hesaplanır (Dünya ve Ay 1024×512: dizin 12,6 MB + uv 4,2 MB bir kez; ekran kartında da tek arabellek, three öznitelik nesnesine göre arabellek tutar)
// patch: [pr, pc] verilirse dizin ufuk yamaları sırasında (bodyband.js patchIndex; userData.patches: yama tablosu). like ile paylaşılır.
// hazir: iş parçacığında üretilmiş diziler (kurework.js): verilirse burada hesap yapılmaz
export function sphereGeometry(R, nLon, nLat, like = null, patch = null, hazir = null) {
  const sh = like && like.userData.grid === `${nLon}x${nLat}` && !!like.userData.patches === !!patch ? like : null;
  const h = hazir && (sh || hazir.idx) ? hazir : kureDizileri(R, nLon, nLat, !sh, patch), g = new THREE.BufferGeometry(), s = h.sinir;
  g.setAttribute('position', new THREE.BufferAttribute(h.pos, 3));
  g.setAttribute('uv', sh ? sh.getAttribute('uv') : new THREE.BufferAttribute(h.uv, 2));
  g.setIndex(sh ? sh.index : new THREE.BufferAttribute(h.idx, 1));
  g.userData.grid = `${nLon}x${nLat}`;
  if (patch) g.userData.patches = sh ? sh.userData.patches : h.patches;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]);
  return g;
}
// Ayrıntı düzeyi seçimi: düzey 0 en ince, n − 1 en kaba; err(k) k düzeyinin ekrandaki en kötü hatası (piksel). Hatası eşiğin altında kalan en kaba düzey seçilir;
// şimdikinden kabaya geçmek için inn (0,2), şimdiki ya da daha ince düzeyde kalmak için out (0,3) yeter: histerezis bandı, eşikte titreme olmaz. Hiçbiri olmazsa 0.
// boylamı n dilimli küre ağının en büyük kiriş hatası (km) ve s km'lik sapmanın ekranda en kötü boyu (piksel): h görünür yüzeye en kısa uzaklık (km),
// fov dikey görüş açısı (derece), height piksel; görüntü köşesinde piksel/radyan büyür. Yüzeyde/içeride (h ≤ 0) ya da sayı değilse sonsuz
export const chordSag = (R, n) => R * (1 - Math.cos(Math.SQRT2 * Math.PI / n));
export function screenErr(h, s, { fov, aspect, height }) {
  const t2 = Math.tan(fov * Math.PI / 360) ** 2;
  return h > 0 ? s * (height / 2 / Math.sqrt(t2) * (1 + t2 * (1 + aspect * aspect))) / h : Infinity;
}
export function pickLod(cur, n, err, inn, out) {
  for (let k = n - 1; k >= 1; k--) if (err(k) <= (k > cur ? inn : out)) return k;
  return 0;
}
// ekran kartına yüklenince JS'teki kopyayı bırak (Dünya/Ay küreleri: bir daha okunmaz ve yazılmaz; bağlam kaybında sayfa yenilenir: scene.js webglcontextrestored).
// Sınırlar ve sayılar (boundingSphere, count) kurulurken hesaplandığı için korunur. Paylaşılan öznitelik bir kez yüklenir, bir kez bırakılır.
const released = new WeakSet();
export function releaseAfterUpload(g) {
  for (const a of [...Object.values(g.attributes), g.index]) if (a && !released.has(a)) { released.add(a); a.onUpload(function () { this.array = null; }); }
  return g;
}

// Dünya küresinin ayrıntı düzeyi (LOD). Dünya küresi yer değiştirmesizdir (useHeight 0): köşeler yalnız şekli taşır, iki ağ arasındaki fark yalnız kiriş hatasıdır.
// Hata sınırı: 1024×512 ve 256×128 ızgarada her dörtgen Δ = 2π/nLon kenarlı iki dik üçgen; en büyük üçgen ekvatorda, çevrel açısal yarıçapı ρ = Δ/√2
// (hipotenüs ortası). Düzlem ile küre arasındaki en büyük uzaklık (sagitta) s = R(1 − cos ρ) ≈ RΔ²/4 (256'da 0,96 km, 1024'te 0,06 km). Kutup yelpazesindeki
// doku kayması da ≤ RΔ²/4 (teğet). Görünen herhangi bir yüzey noktasının kameraya uzaklığı ≥ h = d − R olduğundan s kadar kayma ekranda ≤ s/h radyan;
// piksel/radyan: (tampon yüksekliği / 2) / tan(fov/2), görüntü köşesine doğru büyüme payıyla × (1 + tan²(fov/2)(1 + en-boy²)) (merkezde 1, köşede ~1,9).
// Kaba ağ bu üst sınır LOD_IN pikselin altındayken çizilir, LOD_OUT'u aşınca ince ağa dönülür (histerezis bandı: eşikte titreme olmaz).
// Örnek (800×450, fov 50°): kaba ağa geçiş ~4.400 km yükseklikten öte (2× piksel oranlı 1080p'de ~21.000 km); park yörüngesi (~180 km) hep ince ağda kalır.
// Uzakta (küre ekranda küçükken) 64×32 ve 32×16 düzeyleri: aynı ölçütle seçilir (pickLod). Ör. Saptırma ve Lagrange
// görünümlerinde Dünya, atmosfer ve Ay 0–4 piksel iken 65.536'şar üçgenle çiziliyordu; bu sahnelerde karenin yarısından fazlası onlara gidiyordu.
export const EARTH_SEG = [[1024, 512], [256, 128], [64, 32], [32, 16]];
export const BODY_PATCH = [32, 32];                                  // ince ağın ufuk yamaları: 32 satır × 32 sütun (16 × 32 = 512 yama)
// yarıçapı R olan kürenin düzey başına kiriş hatası (km)
export const kirisHatasi = (R, dilim = EARTH_SEG.map(([n]) => n)) => dilim.map((n) => chordSag(R, n));
// Ay küresi LOD'u: kaba ağın köşeleri ince ağınkilerin alt kümesi (aynı uv, aynı LOLA yer değiştirmesi), bu yüzden hata ≤ kaba kiriş sapması +
// bir kaba hücre (4×4 ince hücre) içindeki en büyük yükseklik farkı. O fark tam ve düşük bellek yükseklik haritalarında en çok 8,93 km ölçüldü
// (tools/ay_lod.py; sabit bunun altına düşerse araç hata verir). Kamera ile görünür yüzey arasındaki en kısa uzaklık ≥ d − (R_ay + 11,05 km).
// Daha kaba düzeylerde hücre 16×16 (64×32) ve 32×32 (32×16) ince hücre: ölçülen en büyük farklar 12,39 ve 14,20 km.
const MOON_RELIEF = [0, 9.5, 13, 15];                                // km, düzey başına (0: ince ağın kendisi)
export const ayHatasi = (R) => kirisHatasi(R).map((s, i) => s + MOON_RELIEF[i]);
const LOD_IN = 0.2, LOD_OUT = 0.3;                                   // piksel (en kötü durum üst sınırı; kenar yumuşatmalı sınırda < 24/255 fark)

// Dünya'nın ve Ay'ın ağları (ince … kaba). İnce ağın dizini ufuk yamaları sırasındadır. Gruplar yalnız malzeme dizisiyle çizildiği için bu ağların malzemesi tek elemanlı
// dizidir ve kaba düzeylerde ağın tamamı tek gruptur. like: uv ve dizini ortak kullanılacak ağlar; hazir: iş parçacığında kurulmuş ince ağ
export const cisimAglari = (R, like = null, hazir = null) => EARTH_SEG.map(([a, b], i) => { const g = sphereGeometry(R, a, b, like && like[i], i === 0 ? BODY_PATCH : null, i === 0 ? hazir : null); g.addGroup(0, Infinity, 0); return g; });

const ters = new THREE.Quaternion(), yerel = new THREE.Vector3(), aralik = [];
// aglar: ince … kaba ağlar, ya da i → ağ (ilk gerekince kurulur); sapma: düzey başına yüzey hatası (km); R: görünen yüzeyin en büyük yarıçapı; yama: yüzeyin [en küçük, en büyük]
// yarıçapı (ince ağ yamalıysa); enInce: izin verilen en ince düzey; duzey: ilk düzey
export class Kure {
  constructor({ aglar, sapma, R, malzeme, yama = null, enInce = 0, duzey = enInce }) {
    Object.assign(this, { sapma, R, yama, enInce, duzey, kur: typeof aglar === 'function' ? aglar : null, aglar: typeof aglar === 'function' ? [] : aglar });
    this.mesh = new THREE.Mesh(this.ag(duzey), malzeme);
  }
  ag(k) { return (this.aglar[k] ||= this.kur(k)); }
  // her kare, yeri ve yönelimi yazıldıktan sonra. bakis: { fov, aspect, height } (screenErr). Kamera orijinde: merkeze uzaklık = position'ın boyu.
  // Yüzeyde/içeride (h ≤ 0) ya da sayı değilse en ince ağ
  duzeyle(bakis) {
    const h = this.mesh.position.length() - this.R, k = Math.max(this.enInce, pickLod(this.duzey, this.sapma.length, (i) => screenErr(h, this.sapma[i], bakis), LOD_IN, LOD_OUT));
    if (k !== this.duzey) { this.duzey = k; this.mesh.geometry = this.ag(k); }
    if (this.yama && k === 0) this.yamala();
  }
  // Ufuk yamaları (bodyband.js): ince küre ağında yalnız kameradan görülebilecek yamalar çizilir (geometry.groups, dizinde art arda olanlar tek çağrı).
  // Kamera orijinde: yerel çerçevedeki konumu −Q⁻¹·P. Görülemeyen üçgenler zaten arka yüz ya da örtülü olduğundan görüntü değişmez; köşe işi azalır
  // (185 km park yörüngesinde Dünya'nın ~14°'lik başlığı görünür; Ay'a 9.000 km'den bakınca ağın yarısı arkada kalır).
  yamala() {
    const { mesh: m, yama: [enAz, enCok] } = this, T = m.geometry.userData.patches, G = m.geometry.groups, r = aralik;
    yerel.copy(m.position).negate().applyQuaternion(ters.copy(m.quaternion).invert()); patchRanges([yerel.x, yerel.y, yerel.z], enAz, enCok, T, r);
    G.length = r.length / 2;                                         // grup nesneleri yeniden kullanılır (her karede)
    for (let i = 0; i < G.length; i++) { const o = G[i] ||= { start: 0, count: 0, materialIndex: 0 }; o.start = r[2 * i]; o.count = r[2 * i + 1]; }
  }
}
// Dünya ve Ay'ın ince ağları iş parçacığında (kurework.js) → { dunya, ay }; iş parçacığı yoksa, hata verirse ya da süresinde yetişmezse null: ağları sahne kendisi kurar
export async function inceAglar(Re, Rm, ms = 4000) {
  let w = null, z = 0;
  try {
    w = new Worker(new URL('./kurework.js', import.meta.url), { type: 'module', name: 'ls19:kure' });
    return await new Promise((ok, no) => {
      z = setTimeout(() => ok(null), ms);
      w.onmessage = (e) => ok(e.data);
      w.onerror = w.onmessageerror = () => no(new Error('kurework'));
      w.postMessage({ Re, Rm, seg: EARTH_SEG[0], patch: BODY_PATCH });
    });
  } catch (e) { return null; } finally { clearTimeout(z); if (w) w.terminate(); }
}
