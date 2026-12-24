// Saptırma deneyinin belirsizlik hesabı (saf; DOM yok, Node'da sınanır: test/test_uncert.js).
//   1) Hız değişiminin belirsizliği: asteroidin kütlesi (çap, yoğunluk ya da ölçülmüş GM) ve kinetik çarpmada momentum artış çarpanı β log-normal kabul edilir.
//      Kayma vektörü Δv ile doğrusal olduğundan örnek başına ölçeklenir: s = k·s₀, k = Δv/Δv₀.
//   2) Yörünge belirsizliği: JPL SBDB kovaryansı (kuyrukluyıldız öğeleri e, q, tp, Ω, ω, i ve kestirilmişse A1, A2) Kartezyen duruma (sayısal Jacobian),
//      oradan durum geçiş matrisi Φ ve B-düzlemi türevleri J ile yakın geçişe taşınır: Σ_B = G C Gᵀ (2×2, km²). A1/A2 kestirilmişse ATILAMAZ: öğelerle güçlü
//      ilişkilidirler; Apophis çözüm 220'de yalnız öğelerle (6×6) 2029 mesafe belirsizliği 17,3 km çıkar (16 kat fazla), A1/A2 sütunlarıyla (8×8) 1,093 km —
//      JPL CAD'in 3σ aralığından 1,093 km (test/test_uncert.js). Bu yüzden A1/A2'nin duyarlılığı (nongravSens) da taşınır.
//   3) Çarpma olasılığı (sayısal tümlev, rastgele sayı yok): B-düzlemindeki geçiş noktası = nominal + yörünge hatası + k·kayma; |B| < bE olma olasılığı.
//      Örneklemeyle (4.000 örnek) en küçük adım %0,025'ti: Sentry'nin olasılıkları (çoğu 10⁻⁴'ün altında) "%0" görünüyordu.
import { AU, DAY } from './deflect.js';

const D2R = Math.PI / 180, GM_SUN = 132712440041.279419;

// ---------------------------------------------------------------- normal dağılım
// erfc (Press vd., Numerical Recipes §6.2: Chebyshev yaklaşımı, bağıl hata < 1,2×10⁻⁷ — kuyrukta da)
function erfc(x) {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}
const ust = (z) => 0.5 * erfc(z / Math.SQRT2);                                    // P(Z > z)
export const normalAralik = (a, b) => (!(b > a) ? 0 : a > 0 ? ust(a) - ust(b) : ust(-b) - ust(-a));          // P(a < Z < b); fark hep küçük kuyruktan alınır

// ---------------------------------------------------------------- kütle ve β belirsizliği (doğal logaritmada 1σ)
// Varsayımlar (belgede gerekçeli):
//   β: DART'ta β = 3,61 (+0,19/−0,25) Dimorphos yoğunluğu bilinseydi; yoğunluk 1500–3300 kg/m³ aralığında β 2,2–4,9 (Cheng vd. 2023).
//      Başka bir hedefin yüzeyi bilinmediğinden σ_ln β = 0,25 (≈ 2,8–4,7 aralığı 1σ, β = 3,6 için).
//   Yoğunluk: tayf türünden tahmin σ_ln = 0,30 (S türü 2000–3300, C türü 1000–1800 kg/m³); ölçülmüşse 0,15.
//   Çap: ölçülmüşse (radar, termal) SBDB'nin σ'sı, yoksa %10; mutlak parlaklıktan (albedo bilinmiyor) σ_ln D = 0,35 (albedo 0,05–0,25 aralığı),
//   albedo biliniyorsa SBDB σ'sıyla σ_ln D = ½ σ_ln p. Ölçülmüş GM: SBDB σ'sı ya da %10.
export const BETA_SIG = 0.25;
// çapın ln-σ'sı (kütle modeliyle aynı varsayımlar); çekim traktöründe Δv ∝ 1/d² ∝ 1/R²
export function diamSigma(src = {}) {
  if (src.Dmeasured) return src.Dsig > 0 && src.D > 0 ? src.Dsig / src.D : 0.10;
  if (src.alb > 0 && src.albSig > 0) return 0.5 * Math.min(1, src.albSig / src.alb);
  return 0.35;
}
export function massSigma(src = {}) {
  if (src.GM > 0) return src.GMsig > 0 ? src.GMsig / src.GM : 0.1;
  const sRho = src.rhoMeasured ? 0.15 : 0.30;
  let sD;
  if (src.Dmeasured) sD = src.Dsig > 0 && src.D > 0 ? src.Dsig / src.D : 0.10;
  else if (src.alb > 0 && src.albSig > 0) sD = 0.5 * Math.min(1, src.albSig / src.alb);
  else sD = 0.35;
  return Math.hypot(3 * sD, sRho);
}
// Δv'nin ln-σ'sı: kinetik Δv = β m U / (M + m) ≈ β m U / M; sürekli itki Δv = F t / M; çekim traktörü Δv = G m t / (k R)² (kütleden bağımsız, yalnız çap)
export const dvSigma = (method, sM, sBeta = BETA_SIG, sD = sM / 3) => (method === 'kinetic' ? Math.hypot(sM, sBeta) : method === 'tractor' ? 2 * sD : sM);

// ---------------------------------------------------------------- JPL SBDB kovaryansı
// orbit: SBDB yanıtının orbit nesnesi (cov=mat). Dönüş: { epoch (JD TDB), el: { e, q, tp, om, w, i }, C (6×6; birimler AB, gün, derece) } ya da null.
// Biçim: orbit.covariance = { epoch, labels: ['e','q','tp','node','peri','i', ('A1','A2'…)], data: tam ya da alt üçgen matris, elements: [{ name, value }] }.
const ALIAS = { node: 'om', peri: 'w', om: 'om', w: 'w', e: 'e', q: 'q', tp: 'tp', i: 'i' };
const ORDER = ['e', 'q', 'tp', 'om', 'w', 'i'];
// o.full: true → { epoch, el, C (8×8: e, q, tp, om, w, i ve varsa A1, A2), labels } (kütleçekimsel olmayan parametreler dahil tam kovaryans)
export function covFromSbdb(orbit, o = {}) {
  const cv = orbit && orbit.covariance; if (!cv || !Array.isArray(cv.labels) || !Array.isArray(cv.data)) return null;
  const lab = cv.labels.map((l) => ALIAS[l] || l), n = lab.length, M = [];
  for (let r = 0; r < n; r++) { M.push([]); for (let c = 0; c < n; c++) M[r].push(NaN); }
  cv.data.forEach((row, r) => { if (Array.isArray(row)) row.forEach((x, c) => { M[r][c] = +x; if (row.length <= r + 1) M[c][r] = +x; }); });       // alt üçgen de olabilir
  const idx = ORDER.map((k) => lab.indexOf(k)); if (idx.some((k) => k < 0)) return null;
  const NG = ['A1', 'A2', 'A3'].filter((k) => lab.includes(k)), order = o.full ? [...ORDER, ...NG] : ORDER, ix = order.map((k) => lab.indexOf(k));
  const C = order.map((_, a) => order.map((__, b) => M[ix[a]][ix[b]]));
  if (C.some((row) => row.some((x) => !Number.isFinite(x)))) return null;
  for (let a = 0; a < C.length; a++) for (let b = 0; b < a; b++) { const s = 0.5 * (C[a][b] + C[b][a]); C[a][b] = C[b][a] = s; }
  if (C.some((row, a) => !(row[a] >= 0))) return null;
  const epoch = +(cv.epoch ?? orbit.cov_epoch);
  const el = {};
  for (const x of cv.elements || []) { const k = ALIAS[x.name] || x.name; if (ORDER.includes(k)) el[k] = +x.value; }
  if (ORDER.some((k) => !Number.isFinite(el[k]))) {                                                   // öğeler yoksa yörüngenin kendisi (aynı devirdeyse)
    if (!(Math.abs(+orbit.epoch - epoch) < 1e-6)) return null;
    const o = {}; for (const x of orbit.elements || []) o[x.name] = +x.value;
    if (!Number.isFinite(o.tp)) { const a = o.a * AU, nn = Math.sqrt(GM_SUN / a ** 3); o.tp = epoch - (((o.ma + 180) % 360) - 180) * D2R / nn / DAY; }
    Object.assign(el, { e: o.e, q: o.q ?? o.a * (1 - o.e), tp: o.tp, om: o.om, w: o.w, i: o.i });
  }
  if (!(Number.isFinite(epoch) && ORDER.every((k) => Number.isFinite(el[k])) && el.e < 1)) return null;
  return { epoch, el, C, labels: order };
}
// kuyrukluyıldız öğeleri → deflect.js keplerHelio biçimi (a AB, ortalama anomali derece, devir JD)
export function cometaryToKepler(el, epochJd) {
  const a = el.q / (1 - el.e), n = Math.sqrt(GM_SUN / (a * AU) ** 3);
  return { a, e: el.e, i: el.i, om: el.om, w: el.w, ma: n * (epochJd - el.tp) * DAY / D2R, epoch: epochJd };
}
// ∂x/∂el (6×6) sayısal (merkezî fark). state(el) → [r, v] (Güneş merkezli ICRF, km, km/s)
export function stateJacobian(el, state) {
  const H = { e: 1e-8, q: 1e-9, tp: 1e-5, om: 1e-7, w: 1e-7, i: 1e-7 }, J = Array.from({ length: 6 }, () => new Array(6).fill(0));
  ORDER.forEach((k, c) => {
    const p = { ...el, [k]: el[k] + H[k] }, m = { ...el, [k]: el[k] - H[k] }, [rp, vp] = state(p), [rm, vm] = state(m), xp = [...rp, ...vp], xm = [...rm, ...vm];
    for (let r = 0; r < 6; r++) J[r][c] = (xp[r] - xm[r]) / (2 * H[k]);
  });
  return J;
}
const mul = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)));
const tr = (A) => A[0].map((_, j) => A.map((row) => row[j]));
// Σ_B = G C Gᵀ, G = J (2×6) · Φ (6×6) · Jx (6×6)
export function bplaneCov(J, Phi, Jx, C) { const G = mul(mul(J, Phi), Jx); return mul(mul(G, C), tr(G)); }
// kütleçekimsel olmayan parametrelerle: G₈ = [J·Φ·Jx | J·∂y/∂A1 | J·∂y/∂A2], Σ_B = G₈ C₈ G₈ᵀ. dA: yakın geçiş anındaki durumun her parametreye
// duyarlılığı (6-vektör; sayısal, kovaryans devrinden tümlenerek), C8: covFromSbdb(..., { full: true }).C
export function bplaneCov8(J, Phi, Jx, dA, C8) {
  const G6 = mul(mul(J, Phi), Jx), G = G6.map((row, r) => [...row, ...dA.map((d) => J[r].reduce((s, jk, k) => s + jk * d[k], 0))]);
  return mul(mul(G, C8), tr(G));
}
// yakın geçiş anındaki durumun kütleçekimsel olmayan parametrelere duyarlılığı (merkezî fark, ±1σ): eng (DeflectEngine), kovaryans devrindeki durum
// (etC, yC) → et; labels/C: covFromSbdb(..., { full: true }). Dönüş: her A parametresi için 6-vektör (km ya da km/s başına birim parametre)
export function nongravSens(eng, etC, yC, et, labels, C) {
  const ng = eng.ng, out = [];
  for (let k = 6; k < labels.length; k++) {
    const name = labels[k], s0 = Math.sqrt(C[k][k]);
    if (!ng || !(s0 > 0)) { out.push([0, 0, 0, 0, 0, 0]); continue; }
    const f = (sg) => { eng.ng = { ...ng, [name]: (ng[name] || 0) + sg * s0 }; try { return eng.integrate(etC, yC, et).y; } finally { eng.ng = ng; } };
    const p = f(1), m = f(-1); out.push([0, 1, 2, 3, 4, 5].map((i) => (p[i] - m[i]) / (2 * s0)));
  }
  return out;
}
// 2×2 kovaryansın elipsi: yarı eksenler (1σ) ve ξ ekseninden açı
export function ellipse(S) {
  const a = S[0][0], b = S[0][1], d = S[1][1], m = 0.5 * (a + d), q = Math.sqrt(Math.max(0, 0.25 * (a - d) ** 2 + b * b));
  return { s1: Math.sqrt(Math.max(0, m + q)), s2: Math.sqrt(Math.max(0, m - q)), ang: 0.5 * Math.atan2(2 * b, a - d) };
}

// ---------------------------------------------------------------- çarpma olasılığı
// P(|n + e| < R), e ~ N(0, S): asal eksenlerde x boyunca tümlev (x = R sin θ), y yönü kapalı biçimde. S yoksa nokta içeride mi dışarıda mı
export function daireOlasiligi(n, S, R, N = 400) {
  const e = S ? ellipse(S) : null; if (!e || !(e.s1 > 0)) return n[0] * n[0] + n[1] * n[1] < R * R ? 1 : 0;
  const c = Math.cos(e.ang), s = Math.sin(e.ang), a = n[0] * c + n[1] * s, b = -n[0] * s + n[1] * c, s2 = Math.max(e.s2, 1e-9 * e.s1);
  const as = (x) => Math.asin(Math.max(-1, Math.min(1, x / R))), t0 = as(a - 9 * e.s1), t1 = as(a + 9 * e.s1), h = (t1 - t0) / N; if (!(h > 0)) return 0;
  let p = 0;
  for (let k = 0; k < N; k++) { const t = t0 + (k + 0.5) * h, y = R * Math.cos(t), q = (R * Math.sin(t) - a) / e.s1; p += Math.exp(-0.5 * q * q) * y * normalAralik((-y - b) / s2, (y - b) / s2); }
  return Math.min(1, p * h / (e.s1 * Math.sqrt(2 * Math.PI)));
}
// o: { n0: [ξ, ζ] nominal geçiş noktası (çarpacak olsaydı: [0, 0]), shift: [Δξ, Δζ] nominal kayma, bE, sDv (ln-σ), SB (2×2 ya da null) }
// Dönüş: { pImpact0 (itkisiz), pImpact (itkili), kQ: [5, 50, 95] yüzdelik Δv çarpanı (log-normal, medyan 1), shiftQ (km) }
export function carpmaOlasiligi(o) {
  const { n0, shift, bE, sDv, SB } = o, s0 = Math.hypot(...shift), at = (k) => [n0[0] + k * shift[0], n0[1] + k * shift[1]];
  let p;
  if (!(sDv > 0) || !(s0 > 0)) p = daireOlasiligi(at(1), SB, bE);
  else if (!SB) {                                                             // |n0 + k·kayma| = bE'nin kökleri arasında kalan k (kapalı biçim)
    const B = (n0[0] * shift[0] + n0[1] * shift[1]) / (s0 * s0), C = (n0[0] ** 2 + n0[1] ** 2 - bE * bE) / (s0 * s0), q = B * B - C, z = (k) => (k > 0 ? Math.log(k) / sDv : -Infinity);
    p = q > 0 ? normalAralik(z(-B - Math.sqrt(q)), z(-B + Math.sqrt(q))) : 0;
  } else {                                                                    // Δv çarpanının dağılımı üzerinden ortalama (±6σ, orta nokta)
    const N = 1200, h = 12 / N; p = 0;
    for (let k = 0; k < N; k++) { const z = -6 + (k + 0.5) * h; p += Math.exp(-0.5 * z * z) * daireOlasiligi(at(Math.exp(sDv * z)), SB, bE, 120); }
    p *= h / Math.sqrt(2 * Math.PI);
  }
  const kQ = [-1.6449, 0, 1.6449].map((z) => Math.exp(z * sDv));
  return { pImpact0: daireOlasiligi(n0, SB, bE), pImpact: p, kQ, shiftQ: kQ.map((k) => k * s0) };
}
// "çarpacak olsaydı" senaryosunda belirli bir olasılıkla kurtarmak için gereken Δv çarpanı (yalnız Δv belirsizliği; yörünge hatası varsayımsal merkezde anlamsız):
// P(k·s₀ ≥ bE) = p  ⇔  Δv_p = Δv_req · exp(z_p σ)
export const dvForConfidence = (dvReq, sDv, z = 1.6449) => dvReq * Math.exp(z * sDv);
