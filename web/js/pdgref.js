// Motorlu iniş aramasının (pdg.js, pdgreplan.js) ortak parçaları: referans yol, solveFixed girdisi, maliyet, altın oran ve merkezi çekim sabit noktası.
import { solveFixed } from './pdgfixed.js';
import { EKSEN, unit } from './pdgvars.js';
import { dot, norm, add, sub, scale } from './vec3.js';

// normalleşmiş zaman τ ∈ [0,1] → düğüm aralığı k ve aralık içindeki oran
function aralik(sol, tau) {
  const x = Math.min(Math.max(tau, 0), 1) * sol.N, k = Math.min(Math.floor(x), sol.N - 1);
  return [k, x - k];
}
// çözüm düğümlerinden konum: kübik Hermite (v = dr/dt, tf ile ölçekli)
export function posAt(sol, tau) {
  const [k, s] = aralik(sol, tau), h = sol.dt;
  const h00 = 2 * s ** 3 - 3 * s ** 2 + 1, h10 = s ** 3 - 2 * s ** 2 + s, h01 = -2 * s ** 3 + 3 * s ** 2, h11 = s ** 3 - s ** 2;
  return EKSEN.map((j) => h00 * sol.r[k][j] + h10 * h * sol.v[k][j] + h01 * sol.r[k + 1][j] + h11 * h * sol.v[k + 1][j]);
}
// ζ düğümlerinden doğrusal ara değer (ż = −ασ aralıkta sabit olduğundan ζ parçalı doğrusaldır)
function zetaAt(sol, tau) {
  const [k, f] = aralik(sol, tau);
  return sol.zeta[k] + f * (sol.zeta[k + 1] - sol.zeta[k]);
}
export const zRefOf = (sol, Nn) => Array.from({ length: Nn }, (_, k) => zetaAt(sol, k / Nn));

// ilk referans: r0 ile rf arasında küresel (slerp) yol, yarıçap doğrusal; yalnız çekim yinelemesini başlatır
export function slerpRef(r0, rf) {
  const a = norm(r0), b = norm(rf), c = Math.max(-1, Math.min(1, dot(r0, rf) / (a * b))), om = Math.acos(c), so = Math.sin(om);
  return (tau) => {
    if (so < 1e-9) return add(scale(r0, 1 - tau), scale(rf, tau));
    const w0 = Math.sin((1 - tau) * om) / so, w1 = Math.sin(tau * om) / so, rr = a + (b - a) * tau, d = add(scale(r0, w0 / a), scale(rf, w1 / b));
    return scale(d, rr / norm(d));
  };
}

// çekim ya da yüzey yola bağlı: çözüm referans yol üzerinde yinelenir
export const yolaBagli = (P) => !!(P.gfun || P.surfaceR);
// hedefin düşeyi (up) tf ile değişince eksene bağlı kısıtlar da döner
function kisitlariDondur(Q, P, vsite) {
  for (const ad of ['point', 'point2', 'glide']) if (P[ad]) Q[ad] = { ...P[ad], n: Q.up };
  if (P.funnel) Q.funnel = { ...P.funnel, n: Q.up, vsite: vsite || P.funnel.vsite };
}
// tf ve referans yol r(τ) için solveFixed girdisi: hedef (tf'e bağlı), merkezi çekim düğümlerde, yüzey (teğet yarı uzay)
export function makeForTf(P) {
  return (tf, r, Nn) => {
    const T = P.target ? P.target(tf) : {}, Q = { ...P, ...T };
    if (Q.up) kisitlariDondur(Q, P, T.vsite);
    if (P.gfun) Q.g = Array.from({ length: Nn }, (_, k) => P.gfun(r((k + 0.5) / Nn)));
    if (P.surfaceR) Q.floor = Array.from({ length: Nn + 1 }, (_, k) => (k === Nn ? null : { n: unit(r(k / Nn)), h: P.surfaceR + (P.floorMargin || 0) }));
    return Q;
  };
}

// maliyet (kg eşdeğeri): yakıt + gevşek kısıt aşımı cezası (aşımsız çözümlerde yakıttır)
export const costOf = ({ fuel, viol }) => fuel + (viol ? 20 * (viol.vd + viol.vh) + 0.2 * viol.glide + 5000 * (viol.point + (viol.point2 || 0)) : 0);

// altın oran araması: f'nin [x1, x2] içindeki en küçüğü; aralık tol'e inince ya da maxIt yinelemede durur. Döner: x
export function altinOran(f, x1, x2, tol, maxIt) {
  const gr = (Math.sqrt(5) - 1) / 2;
  let c = x2 - gr * (x2 - x1), d = x1 + gr * (x2 - x1), fc = f(c), fd = f(d), it = 0;
  while (x2 - x1 > tol && it++ < maxIt) {
    if (fc < fd) {
      x2 = d; d = c; fd = fc;
      c = x2 - gr * (x2 - x1); fc = f(c);
    } else {
      x1 = c; c = d; fc = fd;
      d = x1 + gr * (x2 - x1); fd = f(d);
    }
  }
  return fc < fd ? c : d;
}

// merkezi çekim sabit noktası: çekim, önceki çözümün yolu boyunca yeniden değerlendirilir (her geçişte hata ~10 kat azalır); Taylor noktası da çözümden alınır.
// say: her çözümde çağrılır
export function converge(P, sol, passes, say) {
  if (!yolaBagli(P)) return sol;
  const forTf = makeForTf(P);
  for (let i = 0; i < passes; i++) {
    const s0 = sol; say();
    const q = solveFixed({ ...forTf(s0.tf, (tau) => posAt(s0, tau), s0.N), zRef: s0.zeta.slice(0, s0.N) }, s0.tf, s0.N);
    if (!q.ok) break;
    sol = q;
    if (enBuyukKayma(q, s0) < 0.2) break;
  }
  return sol;
}
const enBuyukKayma = (a, b) => a.r.reduce((dr, r, k) => Math.max(dr, norm(sub(r, b.r[k]))), 0);     // düğüm konumları arasında, m
