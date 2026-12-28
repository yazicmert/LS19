// Alet kitaplığı: uzay araçlarının aletlerinin yüzeyleri. Modeldeki her renk bir malzemeye, her malzeme bir desene (desen.js) bağlanır.
//   aletYuzeyi('ralph') → { desen: desen.js, of(renkAdı) → { desen, sik, kabarti, fark, puruz, metal } } | null (kendi dokusu olan model)
// sik: modelin en uzun kenarı boyunca karo tekrarı; desen görünsün diye gerçeğinden iridir. fark: açıklık değişimi. Malzemenin türü kaynaktandır, deseni temsilidir (docs/modeller.md).
// Kullanan: model3b/izleyici.js (yalnız alet kutusu açılınca iner). Sınama: test_alet3b.mjs.
import * as desen from './desen.js';

export const MALZEME = {
  folyo: { desen: 'folyo', sik: 3, kabarti: 1.1, fark: 0.6, puruz: 0.34, metal: 0.8 },                 // çok katlı yalıtım, folyo
  islenmis: { desen: 'islenmis', sik: 4, kabarti: 0.7, fark: 0.26, puruz: 0.42, metal: 0.75 },         // takım izli çıplak metal
  kaplama: { desen: 'kum', sik: 4, kabarti: 0.5, fark: 0.3, puruz: 0.32, metal: 0.55 },                // altın, alodin ve benzeri kaplama
  boya: { desen: 'kum', sik: 4, kabarti: 0.7, fark: 0.3, puruz: 0.62, metal: 0 },
  eloksal: { desen: 'kum', sik: 4, kabarti: 0.8, fark: 0.5, puruz: 0.5, metal: 0.25 },                 // siyah ve gri mat yüzeyler
  seramik: { desen: 'kum', sik: 5, kabarti: 0.4, fark: 0.35, puruz: 0.4, metal: 0.3 },                 // silisyum karbür
  karbon: { desen: 'karbon', sik: 3, kabarti: 0.9, fark: 0.9, puruz: 0.38, metal: 0.1 },
  algilayici: { desen: 'piksel', sik: 4, kabarti: 0.4, fark: 0.9, puruz: 0.25, metal: 0.4 },
  elek: { desen: 'elek', sik: 3, kabarti: 0.8, fark: 0.9, puruz: 0.4, metal: 0.6 },
  delikli: { desen: 'kanal', sik: 4, kabarti: 0.8, fark: 0.9, puruz: 0.35, metal: 0.4 },
  kirinim: { desen: 'cubuk', sik: 6, kabarti: 0.8, fark: 0.7, puruz: 0.3, metal: 0.8 },
  aerojel: { desen: 'jel', sik: 4, kabarti: 0.6, fark: 0.6, puruz: 0.5, metal: 0 },
  devre: { desen: 'devre', sik: 5, kabarti: 0.6, fark: 0.9, puruz: 0.45, metal: 0.1 },
};
// çizimlerimizin renk adı (tools/alet/cizim.py, arac.py) → malzeme
const RENK = {
  metal: 'islenmis', gumus: 'islenmis', bakir: 'islenmis', altin: 'kaplama', sari: 'kaplama', krem: 'kaplama', bej: 'kaplama', plaka: 'seramik', beyaz: 'boya', siyah: 'eloksal', koyu: 'eloksal', gri: 'eloksal',
  silikon: 'algilayici', mavi: 'algilayici', kizil: 'algilayici', mor: 'algilayici', cam: 'delikli', jel: 'aerojel', yesil: 'devre',
};
// aletin genelden ayrılan yüzeyleri; boş satır: genel çizelge yeter. cos'un kendi dokusu var, burada yok
export const ALET = {
  acis: {}, gaia: {}, vis: {}, nisp: {}, wfi: {}, ralph: {}, nh_alice: {}, pepssi: {}, sdc: { metal: 'kaplama' }, polycam: {}, ros_alice: {}, miro: {},
  hrc: {}, hetg: { altin: 'kirinim', bej: 'kirinim' }, lat: { beyaz: 'folyo', koyu: 'karbon', altin: 'karbon' }, nirspec: { silikon: 'elek', plaka: 'islenmis' },
  lorri: { siyah: 'karbon', metal: 'seramik', gumus: 'seramik' }, swap: {}, ovirs: { gumus: 'folyo' }, otes: {}, tagsam: {}, dfms: { kizil: 'boya' }, sci: { kizil: 'boya' }, stardust: { gumus: 'folyo' },
  acs: { gri: 'islenmis' }, fgs: { gri: 'islenmis' }, aia: {}, eve: {}, hmi: {}, gbm: {},
};
// NASA modellerinde malzeme yalnız rengiyle adlandırılmış (SDO-silver-sm, GLAST-gold-fl.001)
const NASA = [[/gold/i, 'folyo'], [/bronze/i, 'kaplama'], [/silver/i, 'islenmis'], [/white/i, 'boya'], [/./, 'eloksal']];

export function aletYuzeyi(alet) {
  const A = ALET[alet]; if (!A) return null;
  return { desen, of: (ad) => MALZEME[A[ad] || RENK[ad] || NASA.find(([r]) => r.test(ad))[1]] };
}
