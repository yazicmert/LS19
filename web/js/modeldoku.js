// Dosyadan yüklenen 3B modellerin (uydu, roket, uzay aracı, rampa, asteroit, kullanıcı modeli) ortak malzeme ayarı; ilk çizimden önce çağrılır.
//  - Eğik bakışta keskinlik: GLTFLoader dokuyu anizotropi 1 ile bırakır, yana dönen panel ve gövde yüzeylerinde yazı ve çizgiler bulanır.
//    Dünya, Ay ve gezegen dokularındaki değer (8) kullanılır; donanım daha azını destekliyorsa three kendisi kısar.
//  - metalTavan: ortam yansıması olmayan sahnede tam metal yüzey yalnız Güneş parlamasını gösterir, geri kalanı kapkara çıkar; metaliklik burada sınırlanır.
//  - Işık geçirgenliği kapatılır: VAB'ın üç malzemesi ve RADARSAT-1'in bütün gövdesi dosyada tam geçirgen (dışa aktarıcı artığı, KHR_materials_transmission = 1);
//    three bunları cam gibi çiziyor (arkası görünen kara gövde) ve cam için bütün sahneyi bir kez daha çiziyordu. Sitenin hiçbir modelinde gerçek cam yok.
//    gecirgen: true (kullanıcı modeli) dosyadaki değeri korur.
// three.js'e bağlı değildir (Node'da sınanır: test_modeldoku.js).
export const ANIZOTROPI = 8;
export function modelDoku(kok, { metalTavan = null, gecirgen = false } = {}) {
  kok.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v && v.isTexture && v.anisotropy < ANIZOTROPI) v.anisotropy = ANIZOTROPI;
      if (!gecirgen && m.transmission > 0) m.transmission = 0;
      if (metalTavan !== null && m.metalness > metalTavan) m.metalness = metalTavan;
    }
  });
  return kok;
}
