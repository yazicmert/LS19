// Sinematik gösterimin ortak hesapları: ara değer, yumuşatma, sayı yazımı ve çekimlerin zaman eğrisi (PCHIP).
import { LOC } from './i18n.js';

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); };
// çekim ayarı: sabit sayı ya da [başlangıç, bitiş] (k ile ara değer)
export const ara = (v, k) => (Array.isArray(v) ? lerp(v[0], v[1], k) : v);
export const fmt = (x, d = 0) => (Number.isFinite(x) ? x.toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');

// ---------------------------------------------------------------- tekdüze monoton kübik (PCHIP): gerçek süre (τ) → benzetim zamanı; türevi ileri besleme zaman hızıdır
// uç eğimi: üç noktalı kestirim; aşma yapmasın diye işareti ve büyüklüğü sınırlı
function ucEgimi(h0, h1, d0, d1) {
  const s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
  if (Math.sign(s) !== Math.sign(d0)) return 0;
  if (Math.sign(d0) !== Math.sign(d1) && Math.abs(s) > 3 * Math.abs(d0)) return 3 * d0;
  return s;
}
// iç düğüm eğimi: komşu eğimlerin ağırlıklı harmonik ortalaması; yön değişiyorsa 0
function icEgim(h0, h1, d0, d1) {
  if (d0 * d1 <= 0) return 0;
  const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
  return (w1 + w2) / (w1 / d0 + w2 / d1);
}
function egimler(h, d) {
  const son = d.length - 1;
  if (son === 0) return [d[0], d[0]];
  const m = [ucEgimi(h[0], h[1], d[0], d[1])];
  for (let i = 1; i <= son; i++) m.push(icEgim(h[i - 1], h[i], d[i - 1], d[i]));
  m.push(ucEgimi(h[son], h[son - 1], d[son], d[son - 1]));
  return m;
}
// xs, ys düğümleri → x için [değer, türev (≥ 0)]
export function pchip(xs, ys) {
  const n = xs.length, h = [], d = [];
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(1e-9, xs[i + 1] - xs[i]);
    d[i] = (ys[i + 1] - ys[i]) / h[i];
  }
  const m = egimler(h, d);
  return (x) => {
    x = clamp(x, xs[0], xs[n - 1]);
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
    const dy = ((6 * t2 - 6 * t) * ys[i] + (3 * t2 - 4 * t + 1) * h[i] * m[i] + (-6 * t2 + 6 * t) * ys[i + 1] + (3 * t2 - 2 * t) * h[i] * m[i + 1]) / h[i];
    return [y, Math.max(0, dy)];
  };
}
