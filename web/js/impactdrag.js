// Atmosfer sürüklenmesi: B*, ṅ ya da geçmiş eğiminden sürüklenme genliği (K·ρ, 1/km) ve yörünge ortalamalı a, e türevleri (yörünge bozunması hesabı, impact.js).
import { MU, RE, DAY } from './impactconst.js';
import { COL_MEAN, colAt, lnAt, scaleAt } from './impactatmos.js';

// ---------------------------------------------------------------- SGP4'ün B*'ı
// SGP4'ün B*'tan çıkardığı yörünge ortalamalı bozunma: a(t) = a₀(1 − C₁t − …)², yani çağda da/dt = −2a₀C₁ (Hoots & Roehrich 1980, Spacetrack Report #3;
// Vallado vd. 2006, "Revisiting Spacetrack Report #3", AIAA 2006-6753; sgp4init). B* SGP4'ün kendi yoğunluk yasasıyla (ρ ∝ ((q₀−s)/(r−s))⁴) uydurulduğundan
// B*'ı perijedeki yoğunluğa çevirmek eksantrik yörüngede yanlıdır (o yasanın ölçek yüksekliği MSIS'ten büyük; ortalama sürüklenme ∝ ρₚ√(H/ae)); bunun yerine
// SGP4'ün öngördüğü bozunma hızı korunur. Sabitler WGS-72 (SGP4). Bu uygulama satellite.js'in cc1 değeriyle 10⁻⁸ içinde aynıdır (test_impact.js).
const XKE = 60 / Math.sqrt(RE ** 3 / 398600.8), J2_SGP4 = 0.001082616;

// yoğunluk yasasının s ve (q₀ − s)⁴ sabitleri perije irtifasına (km) bağlıdır
function densityConsts(perige) {
  if (!(perige < 156)) return { s4: 1 + 78 / RE, q: ((120 - 78) / RE) ** 4 };
  const sf = perige < 98 ? 20 : perige - 78;
  return { s4: sf / RE + 1, q: ((120 - sf) / RE) ** 4 };
}
export function sgp4C1(nRevDay, e, incDeg, bstar) {
  const no = nRevDay * 2 * Math.PI / 1440, cosio = Math.cos((Number.isFinite(incDeg) ? incDeg : 50) * Math.PI / 180);
  const con41 = 3 * cosio * cosio - 1, omeosq = 1 - e * e, rteosq = Math.sqrt(omeosq);
  // Kozai ortalama hareketinden Brouwer'inkine
  const a1 = (XKE / no) ** (2 / 3), d1 = 0.75 * J2_SGP4 * con41 / (rteosq * omeosq), del1 = d1 / (a1 * a1);
  const adel = a1 * (1 - del1 * del1 - del1 * (1 / 3 + 134 * del1 / 81));
  const nun = no / (1 + d1 / (adel * adel)), ao = (XKE / nun) ** (2 / 3);
  const { s4, q } = densityConsts((ao * (1 - e) - 1) * RE);
  const tsi = 1 / (ao - s4), eta = ao * e * tsi, et2 = eta * eta, psi = Math.abs(1 - et2), coef1 = q * tsi ** 4 / psi ** 3.5;
  const cc2 = coef1 * nun * (ao * (1 + 1.5 * et2 + e * eta * (4 + et2)) + 0.375 * J2_SGP4 * tsi / psi * con41 * (8 + 3 * et2 * (8 + et2)));
  return { cc1: bstar * cc2, ao };
}
// B* -> çağdaki da/dt (km/s; negatif = alçalıyor). Eğim bilinmiyorsa 50° (C₁'deki eğim terimi ikinci derecedir)
export function dadtFromBstar(nRevDay, e, incDeg, bstar) {
  const { cc1, ao } = sgp4C1(nRevDay, e, incDeg, bstar);
  return -2 * ao * cc1 * RE / 60;
}

// ---------------------------------------------------------------- yörünge ortalamalı türevler
// orta nokta ızgarasının kosinüsleri cos(2π(k + ½)/N), N başına bir kez (değerler döngüde hesaplananla aynı ifade)
const cosGrids = new Map();
function cosGrid(N) {
  const hit = cosGrids.get(N);
  if (hit) return hit;
  const c = new Float64Array(N);
  for (let k = 0; k < N; k++) c[k] = Math.cos((2 * Math.PI * (k + 0.5)) / N);
  if (cosGrids.size > 512) cosGrids.clear();
  cosGrids.set(N, c);
  return c;
}

// a (km), e, K·ρ0 (1/km, perije yüksekliği hp0'daki değer), lnr0 (K·ρ0'ın bağlandığı ln ρ), col (o anki atmosfer sütunu), off (yoğunluk için irtifaya eklenen
// basıklık düzeltmesi, km; impactlunar.js geoOff) -> [da/dt (km/s), de/dt (1/s)]
export function derivs(a, e, kr0, lnr0, col = COL_MEAN, off = 0) {
  if (a * e < 4) {                                                                           // dairesel: e ≈ 0 kalır, yükseklik = a − Rₑ
    const v = Math.sqrt(MU / a), kr = kr0 * Math.exp(lnAt(col, a - RE + off) - lnr0);
    return [-(a * a / MU) * kr * v ** 3, 0];
  }
  // sürüklenme perije çevresinde E'de ~√(H/ae) genişliğinde bir tepedir; orta nokta toplaması tepeyi σ/1,5 aralıkla örnekler
  const N = Math.min(4096, Math.max(12, 2 * Math.ceil(1.5 * Math.PI * Math.sqrt(a * e / scaleAt(col, a * (1 - e) - RE + off)))));
  // E ile 2π − E aynı yüksekliktedir: yalnız perijeden apojeye yarım ızgara toplanıp ikiyle çarpılır. Yoğunluk yükseklikle azaldığından perijedekinin
  // e⁻⁴⁵'inin (~3·10⁻²⁰) altına inince kalan örnekler toplamı değiştirmez (ağırlık ve hız oranı en çok ~10², toplamın ~10⁻¹⁸'i); döngü orada biter
  const C = cosGrid(N), half = N >> 1, lnP = lnAt(col, a * (1 - e * C[0]) - RE + off);
  let sV3 = 0, sV = 0;
  for (let k = 0; k < half; k++) {
    const cE = C[k], r = a * (1 - e * cE), ln = lnAt(col, r - RE + off);
    if (ln - lnP < -45) break;
    const v = Math.sqrt(MU * (2 / r - 1 / a)), w = (1 - e * cE) / N, kr = kr0 * Math.exp(ln - lnr0);
    sV3 += w * kr * v ** 3; sV += w * kr * v;
  }
  sV3 *= 2; sV *= 2;
  const dadt = -(a * a / MU) * sV3;
  const dedt = e < 1e-5 ? 0 : ((1 - e * e) / e) * (0.5 * sV + 0.5 * dadt / a);
  return [dadt, dedt];
}

// ---------------------------------------------------------------- gözlenen bozunmadan genlik
// gözlenen da/dt'den (km/s, negatif = alçalıyor) perijedeki K·ρ (1/km): da/dt K·ρ ile doğrusal olduğundan modelin kendi yörünge ortalamasıyla
// ölçeklenir. Dairesel yörüngede −(da/dt)/√(μa)'ya iner; eksantrik yörüngede ortalama perije değerinden çok küçük olduğu için dairesel formül kullanılamaz.
// (a, e): gözlemin ait olduğu yörünge; lnr0: genliğin bağlandığı (hp0, çağ) ln yoğunluğu; col: gözlem anındaki atmosfer sütunu
export function krFromDadt(obsKmS, a, e, lnr0, col, off = 0) {
  const ref = 1e-11, [dadt] = derivs(a, e, ref, lnr0, col, off);
  return dadt < 0 && obsKmS < 0 ? ref * (obsKmS / dadt) : 0;
}
// MEAN_MOTION_DOT'tan (GP alanı ṅ/2'dir, tur/gün²)
export function krFromNdot(ndotRevDay2, a0, e0, lnr0, col0, off = 0) {
  const n = Math.sqrt(MU / a0 ** 3), dn = 2 * ndotRevDay2 * 2 * Math.PI / DAY ** 2;         // rad/s, rad/s²
  return krFromDadt(-(2 * a0 / (3 * n)) * dn, a0, e0, lnr0, col0, off);
}

// geçmiş diliminin ortasındaki yörünge: varsa B*'la geriye tümlenmiş olan (hızlanan alçalmada doğrusal uzatma orta irtifayı çok alçak, genliği ~2 kat küçük
// gösterir), yoksa eğimle doğrusal
function midOrbit(hist, a0, e0) {
  if (hist.mid) return hist.mid;
  const a = (hist.aLast > RE ? hist.aLast : a0) - hist.slopeKmDay * (hist.segDays / 2);
  if (e0 > 0.1) return { a, e: Math.max(0, Math.min(0.99, 1 - a0 * (1 - e0) / a)) };         // çok eksantrikte sürüklenme perijeyi neredeyse sabit tutar, a’yı indirir
  return { a, e: Math.min(0.99, a0 * e0 / a) };
}
// Geçmiş a(t) eğiminden (km/gün). Theil–Sen eğimi dilimin ortasındaki bozunma hızıdır: o andaki (daha yüksek) yörüngeye ve o günün aktivitesine bağlanır.
// Eğimi bugünkü yörüngenin hızı saymak, bozunma hızlandığı için genliği küçültüyordu (gerçek yeniden girişlerde 60–120 gün kala ömür %40 uzun çıkıyordu).
export function krFromSlope(hist, a0, e0, lnr0, epochMs, { solar, season, off }) {
  const half = hist.segDays / 2, endMs = hist.epochDay > 0 ? hist.epochDay * 864e5 : epochMs, { a, e } = midOrbit(hist, a0, e0);
  return krFromDadt(hist.slopeKmDay / DAY, a, e, lnr0, colAt(endMs - half * 864e5, solar, season), off);
}
