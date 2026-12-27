// Görev tasarımının küçük sayısal çözücüleri: doğrusal denklem, en küçük kareler, sınırlı Newton adımı, kök arama, Nelder–Mead. Ara sonuçlar bit düzeyinde
// sabittir (hazır tasarımlar önbellekte): işlem sırası değiştirilmez.
import { solve as linSolve } from './linalg.js';

export const solve = (A, b) => Array.from(linSolve(A, b));        // Gauss, kısmi pivot (linalg.js)
const transpose = (A) => A[0].map((_, j) => A.map((r) => r[j]));
const matmul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, x, k) => s + x * B[k][j], 0)));
const matvec = (A, b) => A.map((r) => r.reduce((s, x, k) => s + x * b[k], 0));
// en küçük kareler; eksik belirli ise en küçük normlu çözüm
function lstsq(J, F) {
  const Jt = transpose(J);
  if (J.length >= J[0].length) return solve(matmul(Jt, J), matvec(Jt, F));
  return matvec(Jt, solve(matmul(J, Jt), F));
}

// miss(x) = 0 için bir Newton adımı. F: miss(x); steps: sonlu fark adımları; scale: bilinmeyen ölçekleri; lim: bilinmeyen başına en büyük adım
// -> yeni x ve kısaltılmamış adım d
export function newtonStep(miss, x, F, { steps, scale, lim }) {
  const J = F.map(() => x.map(() => 0));
  steps.forEach((h, k) => {
    const xx = x.slice();
    xx[k] += h;
    miss(xx).forEach((v, i) => { J[i][k] = ((v - F[i]) / h) * scale[k]; });
  });
  const d = lstsq(J, F).map((v, i) => -v * scale[i]);
  const s = Math.min(1, ...d.map((v, i) => lim[i] / (Math.abs(v) + 1e-15)));
  return { x: x.map((v, i) => v + s * d[i]), d };
}

// azalan g için kök (g(0) > 0): braketle, yalancı konum (Illinois)
export function solveDecreasing(g, tau0) {
  let lo = 0, glo = g(0), hi = Math.max(tau0, 5), ghi = g(hi);
  for (let i = 0; i < 14 && ghi > 0; i++) { lo = hi; glo = ghi; hi *= 1.6; ghi = g(hi); }
  if (!(glo > 0) || !(ghi <= 0)) return null;
  let side = 0;                                                    // üst üste aynı uç yenilenirse öteki ucun değeri yarılanır
  for (let i = 0; i < 80 && hi - lo > 1e-6; i++) {
    const x = (lo * ghi - hi * glo) / (ghi - glo), gx = g(x);
    if (gx > 0) {
      lo = x; glo = gx;
      if (side === 1) ghi /= 2;
      side = 1;
    } else {
      hi = x; ghi = gx;
      if (side === -1) glo /= 2;
      side = -1;
    }
    if (Math.abs(gx) < 1e-9) return x;
  }
  return 0.5 * (lo + hi);
}

// Nelder–Mead, üreteç: her değerlendirmede yield (tarayıcı arada nefes alır)
export function* nelderMeadGen(f, x0, steps, { maxEval = 80, tol = 1e-3 } = {}) {
  const n = x0.length;
  let ev = 0, pts = [x0.slice()], vals = [];
  const F = (x) => { ev++; return f(x); };
  for (let i = 0; i < n; i++) { const p = x0.slice(); p[i] += steps[i]; pts.push(p); }
  for (const p of pts) { vals.push(F(p)); yield; }
  const replaceWorst = (x, v) => { pts[n] = x; vals[n] = v; };
  while (ev < maxEval) {
    const idx = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
    pts = idx.map((i) => pts[i]); vals = idx.map((i) => vals[i]);
    if (Math.abs(vals[n] - vals[0]) < tol) break;
    const c = new Array(n).fill(0);                                // en kötü dışındakilerin ağırlık merkezi
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += pts[i][j] / n;
    const worst = pts[n], at = (k) => c.map((cj, j) => cj + k * (worst[j] - cj));
    const xr = at(-1), fr = F(xr); yield;                          // yansıtma
    if (fr < vals[0]) {                                            // genişletme
      const xe = at(-2), fe = F(xe); yield;
      if (fe < fr) replaceWorst(xe, fe); else replaceWorst(xr, fr);
      continue;
    }
    if (fr < vals[n - 1]) { replaceWorst(xr, fr); continue; }
    const xc = fr < vals[n] ? at(-0.5) : at(0.5), fc = F(xc); yield;           // büzme
    if (fc < Math.min(fr, vals[n])) { replaceWorst(xc, fc); continue; }
    for (let i = 1; i <= n; i++) {                                 // küçültme: en iyiye doğru
      pts[i] = pts[i].map((x, j) => pts[0][j] + 0.5 * (x - pts[0][j]));
      vals[i] = F(pts[i]); yield;
    }
  }
}
