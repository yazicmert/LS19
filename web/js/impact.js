// Çarpma / yeniden giriş tahmini (saf hesap; tarayıcı ve Node).
//
// UYDULAR — yörünge bozunması (manevra yapılmazsa doğal yeniden giriş). Ayarlanmış katsayı yoktur; her parça yayımlanmış bir modele dayanır:
//   • Sürüklenme genliği: B*, SGP4'ün kendi çıkardığı bozunma hızına çevrilir (da/dt = −2a₀C₁; Hoots & Roehrich 1980, Vallado vd. 2006; satellite.js ile aynı);
//     B* yoksa MEAN_MOTION_DOT'tan, serbest bozunan uyduda geçmiş a(t) eğiminden. İkisi de varsa tutarlılığı güven düzeyine yansır. Hiçbiri yoksa (B* ≤ 0, ṅ ≤ 0)
//     sınıfının (roket gövdesi / enkaz / yük) tipik B*'ı ile kaba tahmin ve B* dağılımından aralık (BSTAR_PRIOR; güven düşük).
//   • Atmosfer: NRL MSIS 2.1 (Emmert vd. 2021) küresel ortalama yoğunluk tablosu (msis_data.js) ve aynı modelin yılın gününe bağlı yarı yıllık / yıllık değişimi
//     (msis_mevsim.js; 400 km'de Nisan–Ekim ile Temmuz arası ~1,6 kat); Güneş aktivitesi ayın F10.7 ve Ap'si (aylık gözlenen + CelesTrak tahmini,
//     web/data/f107.json; yoksa ortalama 11 yıllık çevrim); yeniden giriş 120 km perije.
//   • Dinamik: a ve e için yörünge ortalamalı (Gauss) denklemler; toplama noktası sayısı perijedeki sürüklenme tepesinin genişliğine (√(H/ae)) göre.
//   • Periyodu ≥ 225 dk ve e > 0,1 olan yörüngelerde (GTO, Molniya, Cluster) yörünge ortalamalı Ay–Güneş + J2 denklemleri (Tremaine vd. 2009) sürüklenmeyle
//     birlikte tümlenir; irtifa Dünya basıklığıyla perije enleminde düzeltilir (Molniya'da ~17 km); yeniden giriş 60 km ortalama perijede. Güven düşüktür.
//   • Gerçek kayıtla karşılaştırma (test/test_impact.js; gerçek anlar GCAT): 758 cismin 1965–2016 yeniden girişlerinde 1,5–3 / 3–12 yıl kala medyan tahmin/gerçek
//     1,05 / 1,05, 2 kat içinde %87 / %75 (gözlenen F10.7 ile); 249 cismin 2025–26 yeniden girişlerinde %68'i 0,73–1,30 katı (o günkü tahminle);
//     464 GTO/HEO cismi (1975–2016) 0,7 yıldan uzun kala medyan 0,97, %88'i 2 kat içinde; Cluster II (ESA) 60–397 gün kala 0,65–1,24 katı.
//   • Her tahmine gerçek kayıtla ayarlanmış %68 olası aralık eşlik eder (lifeRange): sansürlü veriyle Kaplan–Meier, gelecek Güneş çevrimi bilinmiyormuş gibi.
//   • Sınırlar: 60 yılı aşan tahminlerde (derin uzayda 25) tarih verilmez (HORIZON_YEARS); aylık Ap ortalama yoğunluğu 400 km'de medyan %2 düşük verir; aktif uydular yörüngelerini korur;
//     çok eksantrik yörüngelerin son haftalarında ortalama elemanlar fiziksel perijeyi göstermez.
//   • Durum, güven, yöntem ve sınıf değerleri dilden bağımsız kodlardır (aşağıdaki sabitler); ekranda görünen Türkçe karşılıkları *_TR sözlüklerindedir.
//
// ASTEROİTLER — JPL Sentry (sanal çarpıcılar): olasılık ve olası yıllar (impactlist.js). Bilinen kesin çarpma yoktur.
//
// Parçalar: impactsolar.js (Güneş aktivitesi) → impactatmos.js (yoğunluk) → impactdrag.js (sürüklenme) ve impactlunar.js (Ay–Güneş, J2) → burada zaman tümlemesi;
// impactrecord.js (GP kaydı), impactrange.js (olası aralık, güven), impacthistory.js (geçmiş yörünge), impactlist.js (liste süzgeci), impactfmt.js (metin).
import { MU, RE, DAY, YEAR, RAD, REENTRY_KM } from './impactconst.js';
import { inDailyRange } from './impactsolar.js';
import { colAt, lnAt, scaleAt } from './impactatmos.js';
import { dadtFromBstar, derivs, krFromDadt, krFromNdot, krFromSlope } from './impactdrag.js';
import { geoOff, orbitAxes, secularStep } from './impactlunar.js';
import { ageYears, objClass, parseEpoch } from './impactrecord.js';
import { BEYOND_LO, BSTAR_PRIOR, HORIZON_YEARS, confidence, lifeRange } from './impactrange.js';

// çarpma riski hesabının dışarıya açık yüzü (arayüz, iş parçacıkları, araçlar ve testler buradan alır)
export { inDailyRange, setSolarTable, solarAp, solarCycleF107, solarF107, solarTableInfo } from './impactsolar.js';
export { atmosphereDensity, solarDensityFactor } from './impactatmos.js';
export { sgp4C1 } from './impactdrag.js';
export { moonNormal, sunDir } from './impactlunar.js';
export { SAT_FIELDS, ageYears, launchYear, objClass, parseEpoch } from './impactrecord.js';
export { BAND, BEYOND_LO, BSTAR_PRIOR, CONF_TR, HORIZON_YEARS, confWithHistory, confidence, lifeRange } from './impactrange.js';
export { KLASS_TR, analyzeHistory, calibHist, controlFromHistory, expectedDecayKmDay, expectedOverSegment, histRow } from './impacthistory.js';
export { asteroitAdi, controlNote, selectSats, sentryRows, yilYazi } from './impactlist.js';
export { fmtDate, fmtDiam, fmtGozlem, fmtOdds, fmtRange, fmtReentry, fmtSpan, fmtVinf } from './impactfmt.js';

const MAX_DAYS = 300 * YEAR, MAX_DAYS_DEEP = 100 * YEAR, MAX_STEPS = 60000, DAY_MS = 864e5;
// Çok eksantrik (Ay–Güneş) yörüngede tek perije geçişi cismi yakalamaz: yeniden giriş daha alçak ortalama perijede sayılır. 464 gerçek GTO/HEO yeniden girişinin
// iki yarısında ayrı ayrı en iyi 50–70 km (basıklık düzeltmesinden önce ve sonra); 2 aydan kısa kala 2 kat içinde: 80 km'de %53, 60 km'de %74 (§4.2e–f)
const DEEP_REENTRY_KM = 60;
// Ortalama Ay–Güneş modelinin geçerli olduğu en büyük yarı büyük eksen (km). Temmuz 2025 TLE'lerinden 17 ay sonraki gerçek perijeyle karşılaştırma (36 uydu): a ≤ 67.000 km'de
// (manevra yapmayanlarda) fark ≤ 60 km; Chandra'da (80.800 km) 580, MMS'te (97.500 km) 730 km. Aynı yörüngelerin tam sayısal çözümünde (gerçekten farkı ≤ 60 km) perije 380–470 km'nin
// altına inmiyor, ortalama model ise 4–6 yıl içinde yeniden giriş veriyordu (docs/fizik_denetimi.md §4.2i). Bu yüzden ötesinde tarih verilmez (durum 'uzak').
const DEEP_MAX_A = 75000;
// sürüklenme bu perijenin üstünde ihmal edilebilir (yüzyıllar)
const HIGH_KM = 1400;
export const DEEP_PERIOD_MIN = 225;                                     // SGP4 derin uzay sınırı: bundan uzun periyotta Ay–Güneş çekimi perijeyi değiştirir

// solar: false -> sabit (ortalama aktivite) atmosfer; varsayılan Güneş çevrimi modeli. lunisolar: false -> derin uzay yörüngesinde de yalnız sürüklenme.
// curveStepDays: eğri eşit aralıklı örneklenir (varsayılan: seyrekleşen örnekleme)
const optionsOf = ({ solar = true, lunisolar = true, curveStepDays = 0, deepReentryKm = DEEP_REENTRY_KM, geodetic = true, season = true, prior = true } = {}) =>
  ({ solar, lunisolar, curveStepDays, deepReentryKm, geodetic, season, prior });

// ---------------------------------------------------------------- başlangıç yörüngesi
const given = (x) => x != null && x !== '' && Number.isFinite(+x);
// GP kaydı -> çağdaki yörünge; öğeler geçersizse null
function orbitOf(o, nowMs, opt) {
  const n = +o.MEAN_MOTION, e = +o.ECCENTRICITY;
  if (!(n > 0) || !(e >= 0) || e >= 1) return null;
  const a = Math.cbrt(MU / (n * 2 * Math.PI / DAY) ** 2), ep = parseEpoch(o.EPOCH);
  const deep = 1440 / n >= DEEP_PERIOD_MIN;                                                              // perijeyi Ay–Güneş çekimi yönetir
  // Ay–Güneş hesabı: derin uzay, belirgin eksantrik (e > 0,1: GTO, Molniya, Cluster türü; GEO/MEO'da perije atmosfere inemez) ve açılar varsa
  const ls = deep && opt.lunisolar && e > 0.1 && [o.INCLINATION, o.RA_OF_ASC_NODE, o.ARG_OF_PERICENTER].every(given);
  // Ay–Güneş yörüngesinde açısal momentum (hh) ve perije yönü (eh) birim vektörleri; perije enlemi basıklık düzeltmesini (off, km) verir
  const { eh, hh } = ls ? orbitAxes(+o.INCLINATION * RAD, +o.RA_OF_ASC_NODE * RAD, +o.ARG_OF_PERICENTER * RAD) : { eh: null, hh: null };
  return {
    n, e, a, hp: a * (1 - e) - RE, ha: a * (1 + e) - RE, epochMs: Number.isFinite(ep) ? ep : nowMs, deep, ls, eh, hh,
    off: opt.geodetic ? geoOff(eh) : 0, reentryKm: ls ? opt.deepReentryKm : REENTRY_KM,
  };
}
// tümleme gerektirmeyen yörüngeler: yeniden giriş aşamasında, modelin ötesinde ya da sürüklenmesiz yüksek; değilse null
function withoutIntegration(orb) {
  if (orb.hp + orb.off < orb.reentryKm) return { durum: 'reentry', lifeDays: 0, reentryMs: orb.epochMs, conf: 'high', curve: [[0, orb.hp, orb.ha]] };
  if (orb.ls && orb.a > DEEP_MAX_A) return { durum: 'uzak', lifeDays: Infinity, reentryMs: Infinity, conf: 'low' };
  // Ay–Güneş çekimi yüksek perijeyi de indirebilir (ör. Cluster II: 2026'da perije 1 yılda 4.600 km'den yeniden girişe)
  if (orb.hp > HIGH_KM && !orb.ls) return { durum: 'high', lifeDays: Infinity, conf: 'mid' };
  return null;
}

// ---------------------------------------------------------------- sürüklenme genliği
// geçmiş özeti GP kaydıyla aynı döneme aitse kullanılır (haftalık yenilenir; 45 günden eski ya da ileri bir özet başka bir yörünge durumunu anlatır)
function slopeUsable(hist, epochMs) {
  if (!hist || (hist.epochDay > 0 && Math.abs(hist.epochDay * DAY_MS - epochMs) > 45 * DAY_MS)) return false;
  return hist.slopeKmDay < -1e-4 && hist.segDays >= 45;
}
// Genlik kaynakları: krH geçmiş eğimi, krB B*, krN gözlenen bozunma (ṅ); 0 = yok -> kullanılan genlik, iki kaynağın oranı, yöntem.
// Geçmiş eğimi (aylar boyu ortalama) ile B* (son günler) farklı hataları taşır; ikisi de varsa geometrik ortalamaları kullanılır. Gerçek yeniden girişlerde
// (docs/fizik_denetimi.md §4.2b) bu, yalnız eğimden ya da yalnız B*'tan daha iyi sonuç verdi (60–480 gün kala medyan |ln hata| 0,12–0,27).
// B* ile gözlenen bozunma (ṅ) 3 kattan çok uyuşmuyorsa gözlenen bozunma kullanılır: tarihsel TLE'lerde B* çoğu kez anlamsız küçüktü (yalnız B* ile
// bu tahminler gerçeğin ~130 katı uzun çıkıyordu); geçmiş eğimi varsa o öncelikli
function pickAmplitude(krH, krB, krN) {
  if (krH > 0) return krB > 0 ? { kr0: Math.sqrt(krH * krB), ratio: krH / krB, method: 'hist' } : { kr0: krH, ratio: null, method: 'hist' };
  if (!(krB > 0)) return { kr0: krN, ratio: null, method: 'ndot' };
  if (!(krN > 0)) return { kr0: krB, ratio: null, method: 'bstar' };
  const ratio = krB / krN;
  return ratio < 1 / 3 || ratio > 3 ? { kr0: krN, ratio, method: 'ndot' } : { kr0: krB, ratio, method: 'bstar' };
}
// genlik çağdaki yoğunluğa (hp0, çağın aktivitesi) bağlanır: B* ve gözlenen bozunma o günkü gerçek atmosferi yansıtır
function dragOf(o, orb, hist, opt) {
  const { n, a, e, off, epochMs } = orb, bstar = +o.BSTAR, ndot = +o.MEAN_MOTION_DOT;
  const col0 = colAt(epochMs, opt.solar, opt.season), lnr0 = lnAt(col0, orb.hp + off);
  const fromBstar = (b) => krFromDadt(dadtFromBstar(n, e, +o.INCLINATION, b), a, e, lnr0, col0, off);
  const krB = bstar > 1e-7 ? fromBstar(bstar) : 0;
  const krN = ndot > 0 && !orb.deep ? krFromNdot(ndot, a, e, lnr0, col0, off) : 0;                       // derin uzay TLE'sinde (SDP4) ṅ Ay–Güneş etkisini taşır, sürüklenmeyi değil
  // geçmiş yörünge eğimi (yarı büyük eksen a(t), manevrasız dilim) varsa genlik oradan kalibre edilir: gözlenen gerçek bozunma, tek anlık B*'tan daha sağlam
  const krH = slopeUsable(hist, epochMs) ? krFromSlope(hist, a, e, lnr0, epochMs, { solar: opt.solar, season: opt.season, off }) : 0;
  const amp = pickAmplitude(krH, krB, krN);
  if (amp.kr0 > 0 || !opt.prior) return { ...amp, lnr0, klass: null };
  // sürüklenme verisi yok: sınıfının tipik B*'ı (BSTAR_PRIOR; GTO/HEO'da da: Ay–Güneş yalnız 2 ay kala %60, öncülle %87 2 kat içinde, §4.2h)
  const klass = objClass(o);
  return { kr0: fromBstar(BSTAR_PRIOR[klass][1]), ratio: null, method: 'prior', lnr0, klass };
}

// ---------------------------------------------------------------- zaman tümlemesi
// yaşam eğrisi [gün, perije, apoje (km)]: eşit aralıklı ya da seyrekleşen örnekleme
function curveRecorder(first, stepDays) {
  const points = [first];
  let next = (stepDays > 0 ? stepDays : 0.5) * DAY;
  return {
    points,
    sample(t, hp, a, e) {
      if (!(t >= next)) return;
      points.push([t / DAY, hp, a * (1 + e) - RE]);
      if (stepDays > 0) next += stepDays * DAY; else next *= 1.15;
    },
  };
}
// perijenin yeniden giriş sınırına inmesine kadar -> { lifeDays, capped, curve }; capped: süre ya da adım sınırı doldu, inmedi
function integrateDecay(orb, { kr0, lnr0 }, opt, withCurve) {
  const { epochMs, ls, reentryKm: reK } = orb, { solar, season } = opt;
  const maxS = (ls ? MAX_DAYS_DEEP : MAX_DAYS) * DAY, maxDt = ls ? 4 * DAY : 60 * DAY;                  // Ay–Güneş terimleri (2λ☉, 2ω) 4 günlük adımla çözülür
  const rec = withCurve ? curveRecorder([0, orb.hp, orb.ha], opt.curveStepDays) : null;
  let { a, e, hp, off, eh, hh } = orb, t = 0;
  for (let steps = 0; hp + off > reK && t < maxS && steps < MAX_STEPS; steps++) {
    const ms = epochMs + t * 1000, col = colAt(ms, solar, season);
    const [dadt, dedt] = kr0 > 0 && hp < 1500 ? derivs(a, e, kr0, lnr0, col, off) : [0, 0], drp = dadt * (1 - e) - a * dedt;
    // adım: perije ölçek yüksekliğinin %3'ünden, a da (apoje − perije)/2 + H'nin %2'sinden çok değişmesin (eksantrik yörüngede perije neredeyse sabitken apoje hızla düşer)
    const H = scaleAt(col, hp + off), dtMax = solar && inDailyRange(ms) ? DAY : maxDt;
    const dt = Math.min(dtMax, Math.max(30, Math.min(0.03 * H / Math.max(-drp, 1e-18), 0.02 * (a * e + H) / Math.max(-dadt, 1e-18))));
    // durum (a, perije) olarak ilerletilir: (a, e) ile ilerletmek perijeye adım başına −Δa·Δe ikinci derece hatası ekler; GTO'da bu, gerçek perije
    // alçalmasından (Δa'nın ~2·10⁻⁴'ü) kat kat büyüktür ve ömrü ~3× kısaltıyordu
    a += dadt * dt; hp = Math.min(hp + drp * dt, a - RE); e = Math.max(0, 1 - (hp + RE) / a);
    if (ls && e > 1e-6) {
      [e, eh, hh] = secularStep(eh, hh, e, a, ms, dt);
      hp = a * (1 - e) - RE;
      if (opt.geodetic) off = geoOff(eh);
    }
    t += dt;
    if (rec) rec.sample(t, hp, a, e);
  }
  const capped = hp + off > reK, lifeDays = capped ? Infinity : t / DAY;
  if (rec && !capped) rec.points.push([lifeDays, reK, Math.max(reK, a * (1 + e) - RE)]);
  return { lifeDays, capped, curve: rec && rec.points };
}

// ---------------------------------------------------------------- olası aralık (gün)
// öncül B*'la LEO tahmininde aralık B* dağılımının %84 ve %16'sından (sınamada Kaplan–Meier kapsaması %66)
function priorRange(o, nowMs, opt, klass, lifeDays) {
  const lifeWith = (b) => assessSat({ ...o, BSTAR: b, MEAN_MOTION_DOT: 0 }, nowMs, false, null, { ...opt, prior: false }).lifeDays;
  const [slow, , fast] = BSTAR_PRIOR[klass], lo = lifeWith(fast), hi = lifeWith(slow);
  return { lo: Math.min(lo, lifeDays), hi: hi < HORIZON_YEARS.leo * YEAR ? hi : null };
}

// o: CelesTrak GP (OMM) kaydı -> yeniden giriş tahmini (seçenekler: optionsOf)
// durum: nodata (kayıt geçersiz) · reentry (perije < 120 km) · high (perije > 1400 km) · uzak (a > 75.000 km: Ay–Güneş modeli yetersiz, tarih yok) ·
//        nodrag (sürüklenme verisi yok ve öncül kapalı) · decaying · long (> 300 yıl ya da sınanabilir ufkun ötesi: beyond)
export function assessSat(o, nowMs = Date.now(), withCurve = true, hist = null, options = {}) {
  const opt = optionsOf(options), orb = orbitOf(o, nowMs, opt);
  if (!orb) return { durum: 'nodata' };
  const { epochMs, deep, ls } = orb;
  const base = { perigeeKm: orb.hp, apogeeKm: orb.ha, ecc: orb.e, epochMs, age: ageYears(o, nowMs), deep, lunisolar: ls };
  const direct = withoutIntegration(orb);
  if (direct) return { ...base, ...direct };
  const drag = dragOf(o, orb, hist, opt), { klass, ratio, method, kr0 } = drag;
  if (!(kr0 > 0) && !ls) return { ...base, durum: 'nodrag', lifeDays: Infinity, conf: 'low' };          // Ay–Güneş yörüngesinde sürüklenmesiz de tümlenir
  const { lifeDays, capped, curve } = integrateDecay(orb, drag, opt, withCurve);
  // sınanabilir ufkun ötesi (HORIZON_YEARS): tarih verilmez, durum 'long'; LEO'da sınamada gözlenen alt sınır
  const beyond = !capped && lifeDays > (ls ? HORIZON_YEARS.deep : HORIZON_YEARS.leo) * YEAR;
  let range = null;
  if (beyond) range = ls ? null : { lo: lifeDays * BEYOND_LO, hi: null };
  else if (!capped) range = klass && !ls ? priorRange(o, nowMs, opt, klass, lifeDays) : lifeRange(lifeDays, ls);
  const msAt = (days) => epochMs + days * DAY * 1000;
  return {
    ...base, durum: capped || beyond ? 'long' : 'decaying', lifeDays,
    range: range && { loMs: msAt(range.lo), hiMs: range.hi == null ? null : msAt(range.hi) },
    reentryMs: capped ? Infinity : msAt(lifeDays), conf: deep || klass ? 'low' : confidence({ ratio, lifeDays }),
    horizonYears: ls ? 100 : 300, method, klass, ratio, kr0, curve, capped, beyond,
  };
}
