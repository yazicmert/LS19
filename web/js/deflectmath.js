// Saptırma hesabının küçük matris işlemleri (saf). S: 2×3 duyarlılık matrisi, B-düzlemindeki kayma (ξ, ζ; km) / Δv (km/s); J: B-düzlemi türevleri (2×6); Φ: durum geçiş matrisi (6×6)
import { matInv6, matMul6 } from './deflect.js';

export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
// durum vektörüne hız değişimi eklenir
export function addV(y, dv) {
  const z = Float64Array.from(y);
  z[3] += dv[0]; z[4] += dv[1]; z[5] += dv[2];
  return z;
}
// S = J·Φ[:, 3:6]
export const S23 = (J, Phi) => [0, 1].map((r) => [0, 1, 2].map((c) => J[r].reduce((s, jk, k) => s + jk * Phi[k][3 + c], 0)));
// ara anın duyarlılığı: PhiCa = Φ(CA, t0), Phi = Φ(t, t0) → J·Φ(CA, t)
export const araDuyarlilik = (J, PhiCa, Phi) => S23(J, matMul6(PhiCa, matInv6(Phi)));
export const apply = (S, d) => [S[0][0] * d[0] + S[0][1] * d[1] + S[0][2] * d[2], S[1][0] * d[0] + S[1][1] * d[1] + S[1][2] * d[2]];
// en büyük tekil değerin sağ tekil vektörü (SᵀS'in baskın özvektörü, kuvvet yöntemi): kaymayı en büyük yapan itki yönü
export function bestDir(S) {
  const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => S[0][i] * S[0][j] + S[1][i] * S[1][j]));
  let x = [1, 0.3, 0.2];
  for (let k = 0; k < 200; k++) {
    const y = [0, 1, 2].map((i) => A[i][0] * x[0] + A[i][1] * x[1] + A[i][2] * x[2]), n = Math.hypot(...y);
    x = y.map((v) => v / n);
  }
  return x;
}
