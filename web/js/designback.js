// Dünya'ya geri çözüm: Ay'a varış durumundan geriye yayınımla Dünya perijesi; varış bilinmeyenleri (x) perije irtifası ve park eğimi tutacak biçimde
// Newton ile bulunur, başlangıç tahmini ızgara taramasından gelir (görev tasarımı, design.js).
import * as E from './engine.js';
import { solve } from './designsolve.js';

const { dot, cross, norm } = E, DAY = 86400;

// ---------------------------------------------------------------- perije
// yol açısının sinüsü (mutlak): perijede ve apojede sıfır
const sinPath = (s) => Math.abs(dot(s.r, s.v)) / (norm(s.r) * norm(s.v));
const atApsis = (s) => sinPath(s) < 1e-3;

// yakın durumdan r·v = 0 olan ana (Newton, adım en çok 600 s)
export function refinePerigee(s0) {
  const Q = new E.Propagator(s0.copy(), E.dummyVehicle(), 5.0);
  for (let i = 0; i < 60; i++) {
    const rv = dot(Q.s.r, Q.s.v), a = E.accel(Q.s.t, Q.s.r, 'E');
    const dt = Math.max(-600, Math.min(600, -rv / (dot(Q.s.v, Q.s.v) + dot(Q.s.r, a))));
    if (Math.abs(dt) < 1e-6) break;
    Q.runUntil(Q.s.t + dt);
  }
  return Q.s.copy();
}

let FAST_ABORT = false;                         // halo varış taramasında: Dünya'dan uzaklaşan geri yörüngeleri erken bırak
export const setFastAbort = (on) => { FAST_ABORT = on; };

// Ay'a varış durumundan geriye, Dünya'ya en yakın an; Dünya'ya inmeyen geri yörünge null
function backToPerigee(st, tMax = 6 * DAY) {
  const P = new E.Propagator(st.copy(), E.dummyVehicle(), 1800.0), tEnd = st.t - tMax;
  let g0 = Infinity, near = null;
  while (P.s.t > tEnd) {
    P.step(-1e9);
    const g = norm(P.s.geo()[0]);
    if (g < 3000) { g0 = g; near = P.s.copy(); break; }
    if (!near || g < g0) { g0 = g; near = P.s.copy(); }
    else if (P.s.central === 'E' && g > g0 * 1.5 && g0 < 60000) break;
    if (FAST_ABORT && (g > 700000 || (st.t - P.s.t > 1.5 * DAY && g > g0 + 50000))) return null;
  }
  return near && near.central === 'E' && !(g0 > 20000) ? refinePerigee(near) : null;
}
// perije irtifası (km): oskülatör konikten (tam perijede |r| ile aynı; perije bulunamazsa — Dünya'yı delip geçen yörünge — da anlamlı) ve eğim (°)
export function earthTargets(pst) {
  const h = cross(pst.r, pst.v), pole = E.precession(pst.t)[2];
  const rp = atApsis(pst) ? norm(pst.r) : E.elements(pst.r, pst.v, E.MU_E).rp;
  return { hp: rp - E.R_E, inc: Math.acos(dot(h, pole) / norm(h)) * 180 / Math.PI };
}
function back(K, tP, x) {
  const pst = backToPerigee(K.arrState(tP, x));
  return pst && { ...earthTargets(pst), pst };
}

// ---------------------------------------------------------------- çözüm
// (perije irtifası, eğim) hatasının x'e göre Jacobian'ı, sonlu fark; bir komşu çözümsüzse null
function backJacobian(K, tP, x, incT, F) {
  const J = [[0, 0], [0, 0]];
  for (const [k, dx] of [[0, 0.005], [1, 0.01]]) {
    const xx = x.slice();
    xx[k] += dx;
    const b = back(K, tP, xx);
    if (!b) return null;
    J[0][k] = (b.hp - K.H_PARK - F[0]) / dx; J[1][k] = (b.inc - incT - F[1]) / dx;
  }
  return J;
}
// varış bilinmeyenleri x: perije H_PARK'ta, eğim incT -> { x, pst (perije durumu) } ya da null
export function solveBack(K, tP, x0, incT) {
  let x = x0.slice();
  for (let it = 0; it < 40; it++) {
    const a = back(K, tP, x);
    if (!a) return null;
    const F = [a.hp - K.H_PARK, a.inc - incT];
    if (Math.abs(F[0]) < 0.01 && Math.abs(F[1]) < 1e-4) return atApsis(a.pst) ? { x, pst: a.pst } : null;      // gerçek perije olmalı
    const J = backJacobian(K, tP, x, incT, F);
    if (!J) return null;
    const d = solve(J, F).map((v) => -v);
    const s = Math.min(1.0, 2.0 / Math.max(Math.abs(d[0]), 1e-9), 3.0 / Math.max(Math.abs(d[1]), 1e-9));
    x = [x[0] + s * d[0], x[1] + s * d[1]];
  }
  return null;
}
// başlangıç tahmini taraması (Apollo: (uP, β); halo: varış hız yönü (θ, φ)): perijesi Dünya yakınında olan ızgara noktaları, en iyisi önce
export function scanBack(K, tP, incT, grid) {
  const cands = [];
  for (const [a, b] of grid) {
    const r = back(K, tP, [a, b]);
    if (r && r.hp > -3000 && r.hp < 60000) cands.push({ x: [a, b], cost: Math.abs(r.hp - K.H_PARK) / 2000 + Math.abs(r.inc - incT) / 8 });
  }
  return cands.sort((p, q) => p.cost - q.cost);
}
