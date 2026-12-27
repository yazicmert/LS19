// Halo → LLO iki yakışlı transfer: kalkış anı, LLO varış noktası (uP) ve düzlem (β) Nelder–Mead ile en az Δv (halo profili, designhalo.js).
import * as E from './engine.js';
import { ephemerisHalo } from './halo.js';
import { lambert } from './lambert.js';                     // iki cisimli; saptırma deneyinin önleme görevi de kullanır
import { fmt } from './format.js';
import { D2R } from './designcontext.js';
import { nelderMeadGen, solve } from './designsolve.js';
import { lloState, planeBasis, planeNormal, siteAxes } from './designmoon.js';

const { add, sub, scale, dot, cross, norm, unit } = E;

// ---------------------------------------------------------------- itkisel atış
// hata küçülene dek adımı yarılar (en çok 6 kez; hiçbiri küçültmezse sonuncusu) -> { v, rv: [r, v], F }
function backtrack(fly, v, d, F, rTgt) {
  let lam = 1, out = null;
  for (let bt = 0; bt < 6; bt++) {
    const vN = add(v, scale(d, lam)), rv = fly(vN);
    out = { v: vN, rv, F: sub(rv[0], rTgt) };
    if (norm(out.F) < norm(F)) break;
    lam /= 2;
  }
  return out;
}
// tam modelde itkisel atış: (t0, r0) -> t1'de rTgt; v tahmininden Newton. Döner {v0, v1 (varış hızı), err}
function shootImpulse(t0, r0, vGuess, t1, rTgt, { tol = 0.05, iters = 25 } = {}) {
  const fly = (v) => {
    const P = new E.Propagator(new E.State(t0, r0, v, 'M'), E.dummyVehicle(), 1800.0);
    P.runUntil(t1);
    return P.s.seleno();
  };
  const h = 1e-6;
  let v = vGuess.slice(), rv = fly(v), F = sub(rv[0], rTgt);
  for (let it = 0; it < iters && norm(F) > tol; it++) {
    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let k = 0; k < 3; k++) {
      const vv = v.slice();
      vv[k] += h;
      const Fk = sub(fly(vv)[0], rTgt);
      for (let i = 0; i < 3; i++) J[i][k] = (Fk[i] - F[i]) / h;
    }
    let d = solve(J, F).map((x) => -x);
    const dn = norm(d);
    if (dn > 0.1) d = scale(d, 0.1 / dn);                   // km/s
    ({ v, rv, F } = backtrack(fly, v, d, F, rTgt));
    if (!Number.isFinite(norm(F))) return null;
  }
  return norm(F) <= tol * 20 ? { v0: v, v1: rv[1], err: norm(F) } : null;
}

// ---------------------------------------------------------------- transfer araması
// tek transfer: halodan tD'de ayrılıp tP2'de LLO'nun (uP, β) noktasına -> Δv'ler ve durumlar; çözümsüzse null
function transferAt(K, R, { tL, tP2 }, tD, uP, beta) {
  const [rD, vD] = R.state(tD), tgt = lloState(K, tP2, tL, uP, beta), lam = lambert(rD, tgt.r, tP2 - tD, E.MU_M, tgt.h);
  const sh = lam && shootImpulse(tD, rD, lam.v1, tP2, tgt.r);
  if (!sh) return null;
  const dv1 = norm(sub(sh.v0, vD)), dv2 = norm(sub(tgt.v, sh.v1));
  return { tot: dv1 + dv2, dv1, dv2, tD, vD, v0: sh.v0, tgt, uP, beta };
}
// başlangıç tahmini: düzlem ayrılış noktasını içersin (halo ile aynı dönüş yönünde), varış ayrılışın Ay'a göre karşısında
function initialGuess(K, R, { tL, tP2 }, tD) {
  const ax = siteAxes(K, tL), [rD, vD] = R.state(tD);
  let beta = Math.atan2(-dot(ax.n0, rD), dot(ax.m0, rD));
  if (dot(planeNormal(ax, beta), cross(rD, vD)) < 0) beta += Math.PI;
  const [e1, e2] = planeBasis(K, tL, beta, tP2), rq = scale(unit(rD), -1);
  return { uP: Math.atan2(dot(rq, e2), dot(rq, e1)) / D2R - 12, beta: beta / D2R };
}
// bir ayrılış seçeneğinin en iyisi; referans halo (R) seçeneğe göre yeniden kurulur
function* bestOf(K, H, opt) {
  const tD0 = H.tP2 - opt.tof, R = ephemerisHalo(H.orb, tD0 + opt.anchorOff, H.revs, { before: 1.0 });
  yield;
  const g = initialGuess(K, R, H, tD0);
  let best = null, evals = 0;
  const cost = ([dtH, uP, beta]) => {
    evals++;
    const tr = transferAt(K, R, H, tD0 + dtH * 3600, uP, beta);
    if (tr && (!best || tr.tot < best.tot)) best = tr;
    return tr ? tr.tot : 1e3;
  };
  yield* nelderMeadGen(cost, [0, g.uP, g.beta], [opt.stepH, 15, 8], { maxEval: 60, tol: 1e-4 });
  return { dep: best && { ...best, opt: opt.key, name: opt.name }, ref: R, evals };
}
// İki ayrılış seçeneği: (a) perilün civarından kısa transfer, (b) apolünden (düzlem değişimi ucuz) uzun transfer.
// H: { orb (CR3BP halo üyesi), Ts (periyot, s), revs, tL, tP2, hoh(r): halo noktasından LLO'ya Hohmann süresi } -> { dep (ayrılış), ref (referans halo) }
export function* findDeparture(K, H, log) {
  const { rpGridKm, raKm } = H.orb.stats;
  const options = [
    { key: 'peri', tof: H.hoh(rpGridKm), anchorOff: 0, name: 'periselenden', stepH: 0.5, frac: 0.2 },
    { key: 'apo', tof: H.hoh(raKm), anchorOff: 0.5 * H.Ts, name: 'aposelenden', stepH: 3, frac: 0.3 },
  ];
  let dep = null, ref = null, evals = 0;
  for (const opt of options) {
    const r = yield* bestOf(K, H, opt), b = r.dep;
    evals += r.evals;
    if (b) log(`  ${opt.name} ayrılış: Δv ${fmt(b.dv1 * 1000, 0)} + LLO girişi ${fmt(b.dv2 * 1000, 0)} m/s`, opt.frac);
    if (b && (!dep || b.tot < dep.tot)) { dep = b; ref = r.ref; }
  }
  if (!dep || dep.tot > 5) throw new Error('Halo→LLO transferi bulunamadı');
  log(`Halo→LLO: ${dep.name} ayrılış ${E.utcString(dep.tD)}, toplam ${fmt(dep.tot * 1000, 0)} m/s (${evals} deneme)`, 0.35); yield;
  return { dep, ref };
}
