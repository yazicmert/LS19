// Yeniden giriş tahmininin belirsizliği: sınanabilir ufuk, %68 olası aralık, güven düzeyi ve sınıf öncül B*'ı. Hepsi gerçek yeniden girişlerle ölçüldü (impact.js).
import { YEAR } from './impactconst.js';

// ---------------------------------------------------------------- sürüklenme verisi olmayan kayıtlar: sınıf öncül B*'ı
// B* ≤ 0 ve ṅ ≤ 0 (ve geçmiş eğimi yok) olduğunda sürüklenme genliği bilinmez. B* ∝ C_D·A/m cismin kendi özelliğidir; sınıfının tipik B*'ı ile kaba bir tahmin verilir.
// Değerler (%16 / %50 / %84): McDowell arşivinde pasif LEO cisimlerinin (reentry_hist + reentry_km cisimleri, çift NORAD numaraları) perijesi 150–900 km olan
// B* > 0 TLE'lerinden (cisim başına en çok 5; docs/fizik_denetimi.md §4.2h). Sınıf GCAT türü; uygulamada ad ya da OBJECT_TYPE'tan (impactrecord.js objClass).
// Sınama (tek numaralı cisimlerin 312 B* ≤ 0 kaydı, 243'ü yeniden girmiş, gerisi sansürlü): medyan tahmin/gerçek 0,95; %84–%16 B*'tan kurulan ömür aralığının
// Kaplan–Meier kapsaması %66 (hedef %68). Aralık bu yüzden B* dağılımından kurulur (BAND'le çarpılmaz).
export const BSTAR_PRIOR = { R: [4.2e-5, 4.8e-4, 1.0e-3], D: [2.6e-4, 1.16e-3, 5.5e-3], P: [8.4e-5, 3.1e-4, 1.5e-3] };

// ---------------------------------------------------------------- sınanabilir ufuk
// Kaplan–Meier örneği 1965'ten bugüne en çok ~61 yıl izlenebildiği için 60 yılı aşan LEO tahminlerinin gerçek/tahmin dağılımı belirlenemez: bu dilimde (305 tahmin,
// medyan 108 yıl) en çok izlenebilen oran 0,72 ve F(0,49) = 0,08 (%16 dilimine bile ulaşılamıyor). Ayrıca o ölçekte hata kaynakları modelde olmayan etkenlerdir:
// gelecek 5+ Güneş çevriminin genliği, termosferin CO₂ kaynaklı uzun dönem soğuması (Emmert 2015) ve A/m'nin (tutum, parçalanma) değişmesi. Bu yüzden 60 yılı
// (derin uzayda 25 yılı) aşan tahminde tarih verilmez: "> 60 yıl" ve sınamada gözlenen alt sınır (tahminin 0,49'u; cisimlerin ~%92'si bundan sonra indi).
export const HORIZON_YEARS = { leo: 60, deep: 25 }, BEYOND_LO = 0.49;

// ---------------------------------------------------------------- olası aralık (%68)
// Gerçek / tahmin oranının %16 ve %84 dilimleri, TAHMİN EDİLEN ömür dilimlerine göre (docs/fizik_denetimi.md §4.2f):
//   LEO: Kaplan–Meier çarpım-limit kestiricisi (Kaplan & Meier 1958, JASA 53:457), sağdan sansürlü veriyle. 1.551 pasif cisim (roket gövdesi, enkaz, parça;
//        GCAT + McDowell arşivi), sonuca bakılmadan seçilmiş 1965–2015 TLE çağları; 9 Kasım 2026'da hâlâ yörüngede olanlar sansürlü gözlemdir. Tahminler bir
//        tahmin vekiliyle yapıldı: çağa kadar gözlenen F10.7/Ap, sonrası son bilinen çevrim minimumuna (SILSO) göre evrelenmiş ortalama genlikli çevrim — gelecek
//        Güneş çevriminin belirsizliği aralığın içindedir. 25–60 yıllık dilimde sansür yüzünden üst sınır belirlenemez; 60 yılı aşan tahminler sınanamaz.
//   GTO/HEO: 464 gerçek yeniden giriş (1975–2016), gerçek süreye göre dilimlenmiş (bu yörüngelerde sonuçtan bağımsız sansürlü örnek kurulamıyor: perije Ay–Güneş
//        etkisiyle iki yönde değişir); 25 yılı aşan tahminler sınanamaz.
// Kapsama (test/test_impact.js): LEO cisimlerin iki yarısında aralıklar kararlı; 2025–26 gerçek yeniden girişlerinde ve GTO/HEO'da %64–69 ve üstü.
export const BAND = {
  days: [0, 30, 120, 365, 1826, 9131, 21915],
  leo: [[0.73, 1.36], [0.39, 1.31], [0.58, 1.84], [0.57, 3.63], [0.52, 1.82], [0.49, null]],
  heo: [[0.22, 1.35], [0.72, 1.56], [0.89, 1.5], [0.96, 1.24], [0.95, 1.18], null],
};
// tahmin edilen ömür (gün) -> { lo, hi } gün; hi null: üst sınır belirlenemez; null: aralık sınanamaz
export function lifeRange(days, deep = false) {
  const D = BAND.days;
  if (!(days > 0) || days >= D[D.length - 1]) return null;
  let k = 0;
  while (k < D.length - 2 && days >= D[k + 1]) k++;
  const q = (deep ? BAND.heo : BAND.leo)[k];
  return q && { lo: days * q[0], hi: q[1] == null ? null : days * q[1] };
}

// ---------------------------------------------------------------- güven
// güven kodları ve ekrandaki adları
export const CONF_TR = { high: 'yüksek', mid: 'orta', low: 'düşük' };
// Gerçek yeniden girişlerle karşılaştırma (GCAT tarihleri; docs/fizik_denetimi.md §4.2d–f): "yüksek" verilen tahminlerin %97–98'i gerçeğin 2 katı içinde
// (1965–2016: 330 tahmin; 2025–26: 192 tahmin); tüm tahminlerde 2 kat içinde kalma 1,5 yıla kadar %89–95, 1,5–3 yılda %87, 3–12 yılda %75.
// Gelecek Güneş çevrimlerinin genliği bilinmediğinden süre uzadıkça güven düşer:
//   yüksek: iki kaynak uyumlu (oran 1/3–3) ve süre < 60 gün
//   orta:   iki kaynak uyumlu ve süre < 25 yıl; ya da tek kaynak ve süre < 30 gün
//   düşük:  kaynaklar uyumsuz, tek kaynak, süre ≥ 25 yıl
export function confidence({ ratio, lifeDays }) {
  if (ratio == null) return lifeDays < 30 ? 'mid' : 'low';
  if (!(ratio > 0.33 && ratio < 3)) return 'low';
  if (lifeDays < 60) return 'high';
  return lifeDays < 25 * YEAR ? 'mid' : 'low';
}

// Geçmişe göre güven: B* ile ṅ aynı yörünge uydurmasından gelir; itkili uyduda ikisi birlikte itkiyi "sürüklenme" sanır ve uyumlu görünür. Şubat, Haziran
// ve Kasım 2026 kayıtlarında yörüngesini koruyan sınıfta "yüksek" güvenli 1.043 tahminin yalnız %4'ü gerçeğin 2 katı içindeydi, serbest bozunan (takımyıldız
// dışı) 130 tahminin %88'i. Bu yüzden: korunuyor -> düşük; belirsiz -> bir kademe düşük; serbest ya da geçmişi yok -> aynı
export function confWithHistory(conf, h) {
  if (!h || !h.ctl || h.ctl.klass === 'free') return conf;
  return h.ctl.klass !== 'kept' && conf === 'high' ? 'mid' : 'low';
}
