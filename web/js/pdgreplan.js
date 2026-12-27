// Kapalı döngü yeniden çözüm (pdg.js, sıcak başlangıç): çekim yolu, Taylor noktası ve (opts.reg > 0 ise) kumanda önceki plandan alınır; her değerlendirme tek çözümdür.
import { solveFixed } from './pdgfixed.js';
import { altinOran, converge, costOf, makeForTf, posAt } from './pdgref.js';

// önceki planın mutlak zamanda okunması: prev = { t0, sol }
function oncekiPlan({ t0, sol }) {
  const son = sol.N - 1, sinirla = (k) => Math.min(son, Math.max(0, k));
  return {
    konum: (t) => posAt(sol, (t - t0) / sol.tf),
    zeta(t) {
      const x = (t - t0) / sol.dt, k = sinirla(Math.floor(x)), f = Math.min(1, Math.max(0, x - k));
      return sol.zeta[k] + f * (sol.zeta[k + 1] - sol.zeta[k]);
    },
    kumanda: (t) => sol.u[sinirla(Math.floor((t - t0) / sol.dt + 1e-9))],
  };
}

// D.best'i izleyen tek değişkenli maliyet: D.J(tf)
function degerlendirici(P, prev, tNow, opts) {
  const N = opts.N || prev.sol.N, forTf = makeForTf(P), onceki = oncekiPlan(prev), z0 = onceki.zeta(tNow), regW = opts.reg ?? 0;
  const D = { best: null, calls: 0, stat: [] };
  D.J = (tf) => {
    D.calls++;
    const Q = forTf(tf, (tau) => onceki.konum(tNow + tau * tf), N);
    Q.zRef = Array.from({ length: N }, (_, k) => onceki.zeta(tNow + k * tf / N) - z0);
    if (regW > 0) Q.reg = { w: regW, u: Array.from({ length: N }, (_, k) => onceki.kumanda(tNow + (k + 0.5) * tf / N)) };
    const q = solveFixed(Q, tf, N, { tol: opts.tol });
    D.stat.push(`${tf.toFixed(1)}:${q.status}`);
    if (!q.ok) return Infinity;
    const c = costOf(q);
    if (!D.best || c < costOf(D.best)) D.best = q;
    return c;
  };
  return D;
}

// kalan süre yetmiyor: uzatarak ara. Döner: uygun süre bulundu mu
function uzatarakAra(D, tf) {
  for (let i = 0; i < 14; i++) {
    tf *= 1.06;
    if (D.J(tf) < Infinity) return true;
  }
  return false;
}
// sabit iniş anında hız hunisi/işaretleme aşılıyor: iniş anını uzat (hız hunisi ihlalini en aza indirir)
function asimiAzalt(D, tf, violTol) {
  for (let i = 0; i < 10; i++) {
    tf *= 1.04;
    const c = D.J(tf);
    if (D.best.violMax <= violTol || c === Infinity) return;
  }
}

// Varsayılan: iniş anı sabit (kalan süre) — yakıt tf'de düz olduğundan sık tf araması planı sürükler; yalnız uygun değilse kalan süre uzatılır.
// opts.span > 0 ise çevresinde altın oran araması yapılır (seyrek yeniden eniyileme için). prev: { t0 (mutlak), sol }, tNow: mutlak zaman.
// P.r0, P.v0, P.m0 şimdiki durumdur. Döner: { ok, sol, tf, fuel, calls, ms } (sol'ün zamanı tNow'dan başlar)
export function replanPDG(P, prev, tNow, opts = {}) {
  const t0 = Date.now(), rem = prev.t0 + prev.sol.tf - tNow, violTol = opts.violTol ?? 0.05, span = opts.span ?? 0;
  if (!(rem > 0.5)) return { ok: false, why: 'plan bitti', calls: 0, ms: 0 };
  const D = degerlendirici(P, prev, tNow, opts);
  if (D.J(rem) === Infinity) {
    if (!uzatarakAra(D, rem)) return { ok: false, why: 'yeniden çözüm uygun değil', stat: D.stat, calls: D.calls, ms: Date.now() - t0 };
  } else if (D.best.viol && D.best.violMax > violTol) asimiAzalt(D, rem, violTol);
  if (span > 0) {
    const c0 = D.best.tf;
    altinOran(D.J, c0 * (1 - span), c0 * (1 + span), Math.max(0.15, 0.004 * c0), 8);
  }
  const best = converge(P, D.best, opts.convPasses ?? 1, () => D.calls++);
  return { ok: true, sol: best, tf: best.tf, fuel: best.fuel, stat: D.stat, calls: D.calls, ms: Date.now() - t0 };
}
