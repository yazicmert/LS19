// Uydunun geçmiş yörüngesi: manevra (yükseltme) sıçramaları, bozunma eğimi ve kontrol sınıfı (korunuyor / serbest / belirsiz).
// gecmis.json (tools/gecmis_derle.mjs) satırları ve yeniden giriş tahmininin (impact.js) kalibrasyonu buradan geçer.
import { MU, RE, DAY, REENTRY_KM } from './impactconst.js';
import { colAt, scaleAt } from './impactatmos.js';
import { dadtFromBstar, derivs } from './impactdrag.js';

const DAY_MS = 864e5;
// geçmişe göre kontrol sınıfı (controlFromHistory().klass) ve ekrandaki adları
export const KLASS_TR = { kept: 'korunuyor', free: 'serbest', unknown: 'belirsiz' };

// ---------------------------------------------------------------- a(t) serisi
const byValue = (x, y) => x - y, days = (ms) => ms / DAY_MS;

// Theil–Sen: en az 1 gün arayla bütün ikili eğimlerin ortancası (km/gün)
function theilSen(seg) {
  const sl = [];
  for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) {
    const dt = days(seg[j].t - seg[i].t);
    if (dt >= 1) sl.push((seg[j].a - seg[i].a) / dt);
  }
  sl.sort(byValue);
  return sl.length ? sl[sl.length >> 1] : 0;
}
// eğimin kalıntıları: ortancalarına göre rms (km)
function slopeResidual(seg, slope) {
  const res = seg.map((p) => p.a - slope * days(p.t - seg[0].t)), med = [...res].sort(byValue)[seg.length >> 1];
  return Math.sqrt(res.reduce((s, x) => s + (x - med) ** 2, 0) / seg.length);
}
// S: [{t (ms), a (km)}] zaman sıralı yarı büyük eksen serisi -> manevra (yükseltme) sıçramaları ve bozunma eğimi (Theil–Sen, son manevradan beri)
export function analyzeHistory(S, { boostKm = 0.35 } = {}) {
  const n = S.length;
  if (n < 3) return { durum: 'short', n };
  const boosts = [];
  for (let i = 1; i < n; i++) {
    const da = S[i].a - S[i - 1].a;
    if (da > boostKm) boosts.push({ i, t: S[i].t, da });
  }
  const last = boosts.at(-1), seg = S.slice(last ? last.i : 0), segDays = days(seg.at(-1).t - seg[0].t);
  let slope = 0, rms = 0;
  if (seg.length >= 3 && segDays >= 7) { slope = theilSen(seg); rms = slopeResidual(seg, slope); }
  return { durum: 'ok', n, spanDays: days(S[n - 1].t - S[0].t), boostCount: boosts.length, lastBoostMs: last ? last.t : 0, boosts, slopeKmDay: slope, slopeRms: rms, segDays, segN: seg.length };
}

// B*'tan beklenen serbest bozunma hızı (km/gün, pozitif = alçalma); B* ≤ 0 ise 0
// (eğim bilinmiyorsa ortalama yörüngelerde tipik 50°; C₁'deki eğim terimi küçüktür)
export function expectedDecayKmDay(a, e, bstar, incDeg = 50) {
  if (!(bstar > 1e-7) || a * (1 - e) - RE < REENTRY_KM) return 0;
  const dadt = dadtFromBstar(Math.sqrt(MU / a ** 3) * DAY / (2 * Math.PI), e, incDeg, bstar);
  return dadt < 0 ? -dadt * DAY : 0;
}

// ---------------------------------------------------------------- kontrol sınıfı
// geçmiş özeti (manevra sayısı, son manevra, gözlenen eğim, beklenen bozunma) -> klass: 'kept' (korunuyor) | 'free' (serbest) | 'unknown' (belirsiz)
//   korunuyor: son 120 günde yükseltme sıçraması ya da gözlenen bozunma beklenenin %40'ından az (sürekli itki, ör. Starlink)
//   serbest:   uzun geçmiş (≥ 120 gün), a(t) düzenli (rms ≤ 3 km), gözlenen bozunma B*'tan beklenenin 0,6–5 katı ve yakın zamanda manevra yok
//   belirsiz:  geçmiş kısa, a(t) düzensiz (aşağı manevra / yörünge değişimi), gözlenen ile beklenen bozunma uyuşmuyor
export function controlFromHistory(h, nowMs = Date.now()) {
  if (!h || !(h.spanDays >= 120)) return { klass: 'unknown', ratio: null, neden: 'geçmiş verisi kısa' };
  const obs = -h.slopeKmDay, ratio = h.expKmDay > 0 ? obs / h.expKmDay : null;
  const sonuc = (klass, neden) => ({ klass, ratio, neden });
  if (h.lastBoostMs && nowMs - h.lastBoostMs < 120 * DAY_MS) return sonuc('kept', 'son 120 günde yörünge yükseltme');
  if (ratio != null && ratio < 0.4) return sonuc('kept', 'gözlenen bozunma beklenenin çok altında (sürekli itki)');
  if (h.rms != null && h.rms > 3 + (h.rmsModel || 0)) return sonuc('unknown', 'yarı büyük eksen düzensiz değişiyor: alçaltma manevrası ya da yörünge değişimi');
  if (ratio != null && ratio > 5) return sonuc('unknown', 'gözlenen bozunma beklenenden çok hızlı (itkiyle alçalıyor olabilir)');
  const freeFall = ratio != null ? ratio >= 0.6 : obs > 0.002 && h.boostCount === 0;
  if (freeFall) return sonuc('free', h.boostCount ? `son manevra ${Math.round((nowMs - h.lastBoostMs) / DAY_MS)} gün önce` : 'geçmişte hiç yükseltme yok');
  return sonuc('unknown', 'gözlenen ve beklenen bozunma uyuşmuyor');
}

// ---------------------------------------------------------------- dilim boyunca beklenen bozunma
// yörüngeyi son öğelerden geriye tümler -> dilim ortasındaki hız ve yörünge, a(t) eğrisi (T: gün geriye, A: km)
function backwardDecay(h, e, tEnd, col0) {
  let a = h.aLast, ee = e, hp = a * (1 - e) - RE, t = 0;
  const kr = h.expKmDay / DAY / -derivs(a, ee, 1, 0, col0)[0], T = [0], A = [a], mid = { exp: h.expKmDay, a, e: ee };
  while (t < h.segDays) {
    const col = colAt(tEnd - t * DAY_MS, true), [dadt, dedt] = derivs(a, ee, kr, 0, col);
    const da = -dadt * DAY, dp = da * (1 - ee) + a * dedt * DAY;                              // km/gün; geriye doğru ikisi de büyür
    if (t <= h.segDays / 2) { mid.exp = da; mid.a = a; mid.e = ee; }
    const dt = Math.min(h.segDays - t, h.segDays / 24, Math.max(0.02, 0.05 * scaleAt(col, hp) / Math.max(dp, 1e-9)));
    a += da * dt; hp = Math.min(hp + dp * dt, a - RE); ee = Math.max(0, 1 - (hp + RE) / a);
    t += dt; T.push(t); A.push(a);
  }
  return { mid, T, A };
}
// eğriyi eşit aralıkla örnekleyip doğrusal uyumdan kalan rms (yalnız eğrilikten gelen; analyzeHistory'nin rms'inin karşılığı)
function curvatureRms(T, A, segDays) {
  const N = 25, y = new Float64Array(N);
  let j = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let k = 0; k < N; k++) {
    const x = segDays * k / (N - 1);
    while (j < T.length - 2 && T[j + 1] < x) j++;
    y[k] = A[j] + (A[j + 1] - A[j]) * Math.min(1, (x - T[j]) / (T[j + 1] - T[j]));
    sx += x; sy += y[k]; sxx += x * x; sxy += x * y[k];
  }
  const b = (N * sxy - sx * sy) / (N * sxx - sx * sx), c = (sy - b * sx) / N;
  let ss = 0;
  for (let k = 0; k < N; k++) ss += (y[k] - c - b * segDays * k / (N - 1)) ** 2;
  return Math.sqrt(ss / N);
}
// B*'tan beklenen bozunma (expKmDay) son öğelerin hızıdır; gözlenen eğim ise dilimin ortancası. İrtifa düştükçe bozunma hızlandığından ikisi doğrudan
// karşılaştırılamaz: yeniden girişe haftalar kala son hız, aylar boyu ortanca eğimin 5–100 katıdır ve serbestçe düşen cisim "yörüngesini koruyor" sayılıyordu
// (7 Kasım 2026 kaydında sonraki 43 günde inen, takımyıldız dışı 17 cismin 16'sı; hepsi varsayılan listeden düşüyordu). Bu yüzden aynı sürüklenmeyle
// (B*'ın son hızına ölçeklenir) yörünge geriye tümlenir ve eğimle aynı biçimde özetlenir: dilim ortasındaki hız ve doğrusal uyumdan kalan rms (eğrilik).
// h: histRow özeti, e: dış merkezlik -> { exp (km/gün), rms (km), a, e }; düzeltme önemsizse (dilim boyunca düşüş ölçek yüksekliğinin %5'inden az) null
export function expectedOverSegment(h, e = 0) {
  const hp = h.aLast * (1 - e) - RE;
  if (!(h.expKmDay > 0) || !(h.segDays > 0) || !(hp > 90)) return null;
  const tEnd = h.epochDay * DAY_MS, col0 = colAt(tEnd, true);
  if (h.expKmDay * h.segDays < 0.05 * scaleAt(col0, hp)) return null;
  const { mid, T, A } = backwardDecay(h, e, tEnd, col0);
  return { exp: mid.exp, rms: curvatureRms(T, A, h.segDays), a: mid.a, e: mid.e };
}

// gecmis.json satırı (tools/gecmis_derle.mjs `alanlar`) -> geçmiş özeti + sınıf. e: cismin dış merkezliği (GP kaydından; satırda yok)
export function histRow(r, nowMs = Date.now(), e = 0) {
  const [n, spanDays, boostCount, boostDay, slopeKmDay, rms, aLast, epochDay, expKmDay, segDays] = r;
  const h = { n, spanDays, boostCount, lastBoostMs: boostDay * DAY_MS, slopeKmDay, rms, aLast, epochDay, expKmDay, segDays };
  const m = expectedOverSegment(h, e);
  if (m) { h.expKmDay = m.exp; h.rmsModel = m.rms; h.mid = { a: m.a, e: m.e }; }
  h.ctl = controlFromHistory(h, nowMs);
  return h;
}
// sürüklenme kalibrasyonunda kullanılacak geçmiş: yalnız serbest bozunanlar (aksi halde eğim manevra izidir)
export const calibHist = (h) => (h && h.ctl && h.ctl.klass === 'free' ? h : null);
