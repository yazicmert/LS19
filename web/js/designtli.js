// Ay'a aktarma yakışı (TLI): park durumundan sabit yunuslamalı sonlu yakış; yakın alanda itkisel çözüme, uzak alanda varıştan 8 sa önceki konuma hedeflenir
// (görev tasarımı, design.js).
import * as E from './engine.js';
import { fmt } from './format.js';
import { stackMass } from './designcontext.js';
import { newtonStep } from './designsolve.js';
import { solveBack } from './designback.js';
import { sizeTli } from './designvehicle.js';

const { add, sub, scale, dot, cross, norm, unit } = E;

// TLI öncesi durum: yükseltme yoksa dairesel park yörüngesi; varsa perijesi phat yönünde R_PARK, apojesi RA olan elips.
// phi: perijeden gerçek anomali (açı); psi: düzlemin phat çevresinde dönüşü
export function parkState(K, { t_ign: t, phat, hhat }, phi, psi) {
  const h = unit(add(scale(hhat, Math.cos(psi)), scale(cross(phat, hhat), Math.sin(psi))));
  const p = unit(sub(phat, scale(h, dot(phat, h)))), q = cross(h, p);
  if (!K.RAISE.n) {
    const vc = Math.sqrt(E.MU_E / K.R_PARK);
    return new E.State(t, add(scale(p, K.R_PARK * Math.cos(phi)), scale(q, K.R_PARK * Math.sin(phi))), add(scale(p, -vc * Math.sin(phi)), scale(q, vc * Math.cos(phi))), 'E');
  }
  const e = (K.RA - K.R_PARK) / (K.RA + K.R_PARK), pp = K.R_PARK * (1 + e), r = pp / (1 + e * Math.cos(phi)), w = Math.sqrt(E.MU_E / pp);
  const rh = add(scale(p, Math.cos(phi)), scale(q, Math.sin(phi))), th = add(scale(p, -Math.sin(phi)), scale(q, Math.cos(phi)));
  return new E.State(t, scale(rh, r), add(scale(rh, w * e * Math.sin(phi)), scale(th, w * (1 + e * Math.cos(phi)))), 'E');
}
// çözülen TLI yakışının (sol: designAt sonucu) başlangıç durumu
export const tliStart = (K, sol) => parkState(K, sol, sol.x[0], sol.x[3]);

// TLI yakışının başındaki tümleyici ve güdümü. x: [phi, süre, yunuslama (hız yönünden yukarı, rad), psi]
export function tliPropagator(K, ref, [phi, , pitch, psi]) {
  const steer = (Pp) => {
    const { r, v } = Pp.s, vh = unit(v), nh = unit(cross(r, v)), rh = cross(nh, vh);
    return [1.0, add(scale(vh, Math.cos(pitch)), scale(rh, Math.sin(pitch)))];
  };
  return { P: new E.Propagator(parkState(K, ref, phi, psi), new E.Vehicle(K.STAGES), 1800.0, 1.0), steer };
}
// yakış ve ardından tStop'a süzülme -> Dünya merkezli [r, v]
function flyTli(K, x, ref, tStop) {
  const { P, steer } = tliPropagator(K, ref, x);
  P.runUntil(ref.t_ign + x[1], steer);
  P.runUntil(tStop);
  return P.s.geo();
}
// serbest süzülme -> Dünya merkezli [r, v]
function coastTo(s, t, hMax) {
  const Q = new E.Propagator(s.copy(), E.dummyVehicle(), hMax);
  Q.runUntil(t);
  return Q.s.geo();
}

// ---------------------------------------------------------------- hedefleme
const NEAR = { steps: [1e-6, 1e-2, 1e-6, 1e-7], scale: [1, 1, 1, 1], lim: [0.02, 10.0, 0.05, 0.01] }, NEAR_TOL = [1e-5, 1e-2, 1e-5, 1e-6];
const FAR = { steps: [2e-6, 2e-4, 2e-6, 2e-7], scale: [1e-3, 1, 1e-3, 1e-3], lim: [0.01, 5, 0.01, 0.002] };
const TILT = { steps: [2e-6, 2e-4, 2e-6, 2e-7, 2e-7], scale: [1e-3, 1, 1e-3, 1e-3, 1e-3], lim: [0.01, 5, 0.01, 0.004, 0.004] };
const FAR_TOL = 0.2, FAR_MAX = 50;              // km: yakınsama ve kabul sınırı

// yakın alan: yakıştan 10 dk sonraki durum itkisel çözümünkine (perijeden süzülme) eşlenir
function aimNear(K, x0, ref, pg, tb) {
  const tc = pg.t + tb / 2 + 600.0, [rc, vc] = coastTo(pg, tc, 60.0);
  const miss = (x) => { const [r, v] = flyTli(K, x, ref, tc); return [...sub(r, rc), ...scale(sub(v, vc), 1000)]; };
  let x = x0;
  for (let it = 0; it < 12; it++) {
    const step = newtonStep(miss, x, miss(x), NEAR);
    x = step.x;
    if (Math.hypot(...step.d.map((v, i) => v / NEAR_TOL[i])) < 1) break;
  }
  return x;
}
// uzak alan: miss(x) (km) sıfıra
function aimFar(miss, x0, maxIter, params) {
  let x = x0, F = null;
  for (let it = 0; it < maxIter; it++) {
    F = miss(x);
    if (norm(F) < FAR_TOL) break;
    x = newtonStep(miss, x, F, params).x;
  }
  return { x, err: norm(F) };
}
// phat'ı e kadar düzlem dışına eğilmiş başvuru
const tilted = ({ t_ign, phat, hhat }, e) => ({
  t_ign, phat: add(scale(phat, Math.cos(e)), scale(hhat, Math.sin(e))), hhat: sub(scale(hhat, Math.cos(e)), scale(phat, Math.sin(e))),
});
// varıştan 8 sa önceki konum
function aimAtMoon(K, x0, ref, stP) {
  const tTgt = stP.t - 8 * 3600, rRef = coastTo(stP, tTgt, 1800.0)[0];
  const missFrom = (r, x) => sub(flyTli(K, x, r, tTgt)[0], rRef);
  const far = aimFar((x) => missFrom(ref, x), x0, 40, FAR);        // adım sınırlı (düzlem dönüşü ≤ 0,002 rad): 180°'ye yakın aktarmada 15 adım yetmiyordu
  if (far.err < FAR_MAX) return { ...far, ref };
  // Aktarma 180°'ye çok yakınsa hedef −phat yönündedir: düzlemi phat çevresinde döndürmek (psi) onu düzlem dışına taşıyamaz, hedefleme binlerce km'de takılır.
  // O zaman phat'ın kendisi de düzlem dışına eğilir (beşinci bilinmeyen, ε); bulunan eğim dönen başvuruya işlenir
  const t = aimFar((y) => missFrom(tilted(ref, y[4]), y), [...far.x, 0], 30, TILT);
  return { x: t.x.slice(0, 4), err: t.err, ref: tilted(ref, t.x[4]) };
}

// tP'de Ay'a varan tasarım: geri çözüm (perije), TLI kademesi, sonlu yakış. Yakınsamazsa null
export function designAt(K, tP, x0, incT, log) {
  const sb = solveBack(K, tP, x0, incT);
  if (!sb) return null;
  const pg = sb.pst, phat = unit(pg.r), hhat = unit(cross(pg.r, pg.v));
  const vc = K.V_PRE, dvImp = norm(pg.v) - vc;                        // TLI öncesi perije hızı (dairesel ya da yükseltilmiş elips)
  sizeTli(K, dvImp, incT);
  const st = K.STAGES[0], mdot = st.T / (st.isp * E.G0), tb = (stackMass(K) * (1 - Math.exp(-dvImp / (st.isp * E.G0)))) / mdot;
  const ref = { t_ign: pg.t - tb / 2, phat, hhat }, stP = K.arrState(tP, sb.x);
  const xNear = aimNear(K, [(-vc / K.R_PARK) * tb / 2, tb, 0.0, 0.0], ref, pg, tb);
  const { x, err, ref: aimed } = aimAtMoon(K, xNear, ref, stP);
  if (log) log(`  TLI: ateşleme ${E.utcString(ref.t_ign)}, süre ${fmt(x[1], 1)} s, uzak alan hatası ${fmt(err, 3)} km`);
  if (!(err < FAR_MAX)) return null;                                // TLI hedeflemesi yakınsamadı
  return { t_P: tP, xArr: sb.x, rP: stP.r, vP: stP.v, t_ign: ref.t_ign, phat: aimed.phat, hhat: aimed.hhat, x, inc: incT, farErr: err, dvTli: dvImp };
}
