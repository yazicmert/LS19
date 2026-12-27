// Dosyadan yüklenen 3B modellerin (uydu, roket, uzay aracı, rampa, asteroit, kullanıcı modeli) ortak malzeme ayarı; ilk çizimden önce çağrılır.
//  - Eğik bakışta keskinlik: GLTFLoader dokuyu anizotropi 1 ile bırakır, yana dönen panel ve gövde yüzeylerinde yazı ve çizgiler bulanır.
//    Dünya, Ay ve gezegen dokularındaki değer (8) kullanılır; donanım daha azını destekliyorsa three kendisi kısar.
//  - metalTavan: ortam yansıması olmayan sahnede tam metal yüzey yalnız Güneş parlamasını gösterir, geri kalanı kapkara çıkar; metaliklik burada sınırlanır.
//  - Işık geçirgenliği kapatılır: VAB'ın üç malzemesi dosyada tam geçirgen (dışa aktarıcı artığı, KHR_materials_transmission = 1);
//    three bunları cam gibi çiziyor (arkası görünen kara gövde) ve cam için bütün sahneyi bir kez daha çiziyordu. Sitenin hiçbir modelinde gerçek cam yok.
//    gecirgen: true (kullanıcı modeli) dosyadaki değeri korur.
//  - Üçgen yönü normale uydurulur: Hinode, SDO, Swift, SAC-C ve SeaStar'ın kaynağında köşe sırası normalin tersine (yüzeyin %96–99'u). Çift yüzlü çizimde three
//    normali köşe sırasına göre çevirir, yani bu uyduların Güneş gören yüzü kara, gölgede kalan yüzü aydınlık çıkıyordu.
// Sınama: test_modeldoku.js.
import { BufferAttribute } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const ANIZOTROPI = 8;
const _k = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)];
// normaline ters sıralı üçgenlerin iki köşesi yer değiştirir; önce 400 üçgenlik örnek (çoğu model sağlam: tamamı taranmaz). Dönen: çevrilen üçgen sayısı
export function yonDuzelt(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index; if (!P || !N) return 0;
  const n = Math.floor((I ? I.count : P.count) / 3), kose = (t) => [0, 1, 2].map((j) => (I ? I.getX(3 * t + j) : 3 * t + j));
  const ters = (t) => {
    const k = kose(t), [a, b, c] = k.map((i) => _k(P, i)), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...g); if (!l) return false;
    let d = 0; for (const i of k) d += g[0] * N.getX(i) + g[1] * N.getY(i) + g[2] * N.getZ(i);
    return d < -0.3 * l;                                                              // üç köşe toplamı: kenara dik normaller (yumuşatılmış sırt) çevrilmez
  };
  const adim = Math.max(1, Math.floor(n / 400)); let s = 0, orn = 0; for (let t = 0; t < n; t += adim, orn++) if (ters(t)) s++;
  if (s <= 0.02 * orn) return 0;
  const yeni = new (P.count > 65535 ? Uint32Array : Uint16Array)(3 * n); let say = 0;
  for (let t = 0; t < n; t++) { const [a, b, c] = kose(t), x = ters(t); if (x) say++; yeni[3 * t] = a; yeni[3 * t + 1] = x ? c : b; yeni[3 * t + 2] = x ? b : c; }
  geo.setIndex(new BufferAttribute(yeni, 1)); return say;                             // yeni dizin: dosyadaki dizin tamponu başka ağla ortak olabilir
}
export function modelDoku(kok, { metalTavan = null, gecirgen = false } = {}) {
  const bakildi = new Set();
  kok.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry && !bakildi.has(o.geometry)) { bakildi.add(o.geometry); yonDuzelt(o.geometry); }
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v && v.isTexture && v.anisotropy < ANIZOTROPI) v.anisotropy = ANIZOTROPI;
      if (!gecirgen && m.transmission > 0) m.transmission = 0;
      if (metalTavan !== null && m.metalness > metalTavan) m.metalness = metalTavan;
    }
  });
  return kok;
}
// Modeli bellekten bırak: ağlar, malzemeler, dokular (gölgelendirici değişkenlerindekiler de); ImageBitmap'in belleği çöp toplayıcı beklenmeden boşalır
export function modelBirak(kok) {
  const doku = (t) => { t.dispose(); const d = t.source && t.source.data; if (d && typeof d.close === 'function') d.close(); };
  kok.traverse((o) => {
    if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.skeleton) o.skeleton.dispose();
    for (const m of o.material ? [].concat(o.material) : []) { for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u.value)]) if (v && v.isTexture) doku(v); m.dispose(); }
  });
}
// sitenin tek glTF yükleyicisi; modelIndir: dosyayı indirir, malzeme ayarı yapılmış sahnesini döndürür
let _gltf = null;
export const gltf = () => (_gltf ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder));
export const modelIndir = async (yol, secenek) => modelDoku((await gltf().loadAsync(yol)).scene, secenek);
