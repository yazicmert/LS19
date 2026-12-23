// Dosyadan yüklenen 3B modellerin (uydu, roket, uzay aracı, rampa, asteroit, kullanıcı modeli) ortak malzeme ayarı; ilk çizimden önce çağrılır.
//  - Eğik bakışta keskinlik: GLTFLoader dokuyu anizotropi 1 ile bırakır, yana dönen panel ve gövde yüzeylerinde yazı ve çizgiler bulanır.
//    Dünya, Ay ve gezegen dokularındaki değer (8) kullanılır; donanım daha azını destekliyorsa three kendisi kısar.
//  - metalTavan: ortam yansıması olmayan sahnede tam metal yüzey yalnız Güneş parlamasını gösterir, geri kalanı kapkara çıkar; metaliklik burada sınırlanır.
// three.js'e bağlı değildir (Node'da sınanır: test_modeldoku.js).
export const ANIZOTROPI = 8;
export function modelDoku(kok, { metalTavan = null } = {}) {
  kok.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      for (const v of Object.values(m)) if (v && v.isTexture && v.anisotropy < ANIZOTROPI) v.anisotropy = ANIZOTROPI;
      if (metalTavan !== null && m.metalness > metalTavan) m.metalness = metalTavan;
    }
  });
  return kok;
}
