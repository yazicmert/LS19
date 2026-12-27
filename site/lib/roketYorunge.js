// roketin çıkabildiği en yüksek yörünge: LEO < MEO < GEO, iç içe (GEO'ya çıkan MEO'ya ve LEO'ya da çıkar). Saf modül: tarayıcıda ve Node'da.
// Dayanak yalnız iki şeydir: yayımlanmış yük (spec.gto, tli, leo) ve başarılı görevlerin GCAT hedef sınıfı (gorevler.json orb).
// İkisi de yoksa roketin düzeyi yoktur; tahmin edilmez. Düzey "kanıtlanan en yüksek"tir, tasarım sınırı değildir.
export const TIERS = ['LEO', 'MEO', 'GEO'];

// GCAT hedef sınıfı (planet4589.org/space/gcat/web/intro/profile.html) → düzey:
//   GEO doğrudan yer eşzamanlı; GTO, STO (yerötesi > 45 000 km) aktarma: son adımı çoğunlukla uydu atar, GEO sayılır
//   MTO: MEO'ya aktarma, daireselleştirmeyi yük yapar
//   MOL, HEO: yerötesi GEO'dan yüksek olabilir ama eğimi büyük ya da yükü küçüktür; ekvator üstüne çıkabildiğini göstermez → MEO
//   DSO, EEO: enerjisi GTO'dan çok, ama son itkiyi yükle giden ek kademe verebilir (Electron + Photon, CAPSTONE: roket 154 × 171 km'ye
//   bıraktı); tek başına yalnız LEO'yu kanıtlar. Ay'a giden büyük roketin düzeyi yayımlanmış TLI yükünden gelir
const CLASS_TIER = { LEO: 'LEO', SSO: 'LEO', ISS: 'LEO', LSS: 'LEO', DSO: 'LEO', EEO: 'LEO', MEO: 'MEO', MTO: 'MEO', HEO: 'MEO', MOL: 'MEO', GTO: 'GEO', STO: 'GEO', GEO: 'GEO' };
// yayımlanmış yük → düzey, yüksekten alçağa. TLI (C3 ≈ −2 km²/s²) GTO'dan (≈ −16) çok enerji ister: Ay'a yük taşıyan GTO'ya da taşır
const PAYLOAD_TIER = [['gto', 'GEO'], ['tli', 'GEO'], ['leo', 'LEO']];
// hedef sınıfı "GTO" yazılı ama yükün katalogdaki yörüngesi (satcat.tsv) GCAT'in GTO tanımına (dönem 10 sa – 12 sa 30 dk, eğim ≤ 85°) uymayan
// fırlatmalar: Arase 426 × 32 258 km, dönemi 9,5 sa; Shi Jian 26 490 × 503 km, 97,5°. Yüksekliğe bakan genel kural kurulmaz: gorevler.json'daki
// ha ilk bırakma yörüngesidir, çok ateşlemeli gerçek GTO uçuşlarında da alçaktır
const NOT_GTO = { '2016-080': 'MEO', '2025-115': 'LEO' };

const level = (tier) => TIERS.indexOf(tier);
// süzgeç kuralı: düzeyi istenen kadar ya da daha yüksek olan. İstek boşsa hepsi (düzeysiz roketler yalnız burada görünür)
export const reaches = (tier, want) => !want || (level(want) >= 0 && level(tier) >= level(want));

// bir görevin kanıtladığı düzey; başarısız, kısmen başarılı (hedefe varmamış) ve kalkmamış görev kanıt değildir
export function tierOfFlight(m) {
  return m.ok === 'S' ? NOT_GTO[m.id] || CLASS_TIER[m.orb] || null : null;
}
// { tier, pay: dayanak olan yük alanı (gto, tli, leo) ya da null, n: o düzeydeki başarılı görev sayısı, last: sonuncusu }; kanıt yoksa null
export function reachOf(v, missions) {
  const flights = missions.filter((m) => m.lvs === v.slug).map((m) => [tierOfFlight(m), m]);
  const paid = PAYLOAD_TIER.filter(([k]) => v.spec[k]);
  const tier = [...TIERS].reverse().find((t) => paid.some(([, p]) => p === t) || flights.some(([f]) => f === t));
  if (!tier) return null;
  const same = flights.filter(([f]) => f === tier).map(([, m]) => m), pay = paid.find(([, p]) => p === tier);
  return { tier, pay: pay ? pay[0] : null, n: same.length, last: same.at(-1) || null };
}
