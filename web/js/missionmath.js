// Görev otopilotunun küçük hesapları (mission.js'ten ayrıldı; saf hesap): yakış süresi, TLI enerjisi, yörünge zamanları, doğrusal çözücü.
import * as E from './engine.js';
const { add, sub, scale, dot, cross, norm, unit } = E;

export const TWO_PI = 2 * Math.PI;
export const mod2pi = (a) => ((a % TWO_PI) + TWO_PI) % TWO_PI;
export const dot2 = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export const clamp1 = (x) => Math.max(-1, Math.min(1, x));

// Dünya'ya göre özgül enerji (km²/s²), J2 potansiyeli dahil: Φ = −μ/r + μJ2R²(3 sin²φ − 1)/(2r³). İtkisiz süzülmede (J2 eksen simetrik, durağan) korunur;
// bu yüzden TLI kesmesi yakışın bitiş anından ve konumundan bağımsız aynı yörüngeyi hedefler (oskülatör Kepler enerjisi J2 yüzünden ~0,06 km²/s² salınırdı ≈ 6 m/s).
export function energyJ2(s) {
  const [r, v] = s.geo(), rn = norm(r), p = E.provider().pole(s.t), sp = dot(r, p) / rn;
  return 0.5 * dot(v, v) - E.MU_E / rn + E.MU_E * E.J2_E * E.R_E * E.R_E * (3 * sp * sp - 1) / (2 * rn ** 3);
}

// ---------------------------------------------------------------- TLI (tasarım ve uçuş aynı başlangıcı ve yasayı kullanır)
// TLI öncesi durum: rp yarıçaplı dairesel park yörüngesi; ra > rp ise perijesi phat yönünde rp, apojesi ra olan elips.
// phi: perijeden gerçek anomali; psi: düzlemin phat çevresinde dönüşü
export function parkState(rp, ra, { t_ign: t, phat, hhat }, phi, psi) {
  const h = unit(add(scale(hhat, Math.cos(psi)), scale(cross(phat, hhat), Math.sin(psi))));
  const p = unit(sub(phat, scale(h, dot(phat, h)))), q = cross(h, p), c = Math.cos(phi), s = Math.sin(phi);
  if (!(ra > rp)) {
    const vc = Math.sqrt(E.MU_E / rp);
    return new E.State(t, add(scale(p, rp * c), scale(q, rp * s)), add(scale(p, -vc * s), scale(q, vc * c)), 'E');
  }
  const e = (ra - rp) / (ra + rp), pp = rp * (1 + e), w = Math.sqrt(E.MU_E / pp), rh = add(scale(p, c), scale(q, s)), th = add(scale(p, -s), scale(q, c));
  return new E.State(t, scale(rh, pp / (1 + e * c)), add(scale(rh, w * e * s), scale(th, w * (1 + e * c))), 'E');
}
// TLI itki yönü: hız yönünden pitch kadar yukarı
export const tliLaw = (pitch) => (Pp) => {
  const { r, v } = Pp.s, vh = unit(v), nh = unit(cross(r, v)), rh = cross(nh, vh);
  return [1.0, add(scale(vh, Math.cos(pitch)), scale(rh, Math.sin(pitch)))];
};

// sabit yönlü yakış süresi (s): dvm km/s
export function burnTime(veh, dvm) {
  const st = veh.active, m0 = veh.mass(), mdot = st.T / (st.isp * E.G0);
  return (m0 * (1 - Math.exp(-dvm / (st.isp * E.G0)))) / mdot;
}
// J x = F (Cramer)
export function solve3(J, F) {
  const d = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  const D = d(J), x = [0, 0, 0];
  for (let k = 0; k < 3; k++) { const M = J.map((row, i) => row.map((v, j) => (j === k ? F[i] : v))); x[k] = d(M) / D; }
  return x;
}
// hız açığını (dv, km/s) kapatan itki komutu: açığa doğru, açık kapandıkça kısılır
export function closeGap(dv, veh) {
  const st = veh.active, amax = st.T / veh.mass();
  return [Math.min(1.0, Math.max(st.thr_min, norm(dv) / (amax * 2.0))), unit(dv)];
}

// ---------------------------------------------------------------- Ay merkezli yörüngede zaman (el: E.elements)
// r yarıçapındaki gerçek anomalinin kosinüsü
export const cosNu = (el, r) => clamp1((el.p / r - 1) / el.e);
// periselenden geçen süre (s; nu < 0: periselen öncesi): hiperbol ve elips
export function hyperTime({ e, a }, nu) {
  const F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2));
  return (e * Math.sinh(F) - F) * Math.sqrt(Math.abs(a) ** 3 / E.MU_M);
}
export function periTime(el, nu) {
  if (el.e > 1) return hyperTime(el, nu);
  const e = el.e, Ea = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu / 2));
  return (Ea - e * Math.sin(Ea)) * Math.sqrt(Math.abs(el.a) ** 3 / E.MU_M);
}

// dönme matrisinden kuaterniyon [x, y, z, w] (Shepperd): R eylemsiz vektörleri döndürür (R·v)
export function qFromMat(R) {
  const tr = R[0][0] + R[1][1] + R[2][2];
  if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; return [(R[2][1] - R[1][2]) / S, (R[0][2] - R[2][0]) / S, (R[1][0] - R[0][1]) / S, 0.25 * S]; }
  if (R[0][0] > R[1][1] && R[0][0] > R[2][2]) { const S = Math.sqrt(1 + R[0][0] - R[1][1] - R[2][2]) * 2; return [0.25 * S, (R[0][1] + R[1][0]) / S, (R[0][2] + R[2][0]) / S, (R[2][1] - R[1][2]) / S]; }
  if (R[1][1] > R[2][2]) { const S = Math.sqrt(1 + R[1][1] - R[0][0] - R[2][2]) * 2; return [(R[0][1] + R[1][0]) / S, 0.25 * S, (R[1][2] + R[2][1]) / S, (R[0][2] - R[2][0]) / S]; }
  const S = Math.sqrt(1 + R[2][2] - R[0][0] - R[1][1]) * 2; return [(R[0][2] + R[2][0]) / S, (R[1][2] + R[2][1]) / S, 0.25 * S, (R[1][0] - R[0][1]) / S];
}
