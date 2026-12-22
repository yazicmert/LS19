// Dairesel sınırlı üç cisim (js/cr3bp.js): Lagrange noktaları, halo yörüngelerinin düzeltilmesi. Yörüngeler bu dosyada ayrıca yazılmış bir
// tümleyiciyle (RK4, denklemler Szebehely'den) bir tam periyot yürütülür: kapanma ve Jacobi sabiti modülden bağımsız sınanır.
import * as C from '../js/cr3bp.js';
import { check, enCok, bitir } from './denetim.js';

const mu = C.MU, yari = (y) => [Math.hypot(y[0] + mu, y[1], y[2]), Math.hypot(y[0] - 1 + mu, y[1], y[2])];
const turev = (y) => {
  const [r1, r2] = yari(y), a = (1 - mu) / r1 ** 3, b = mu / r2 ** 3;
  return [y[3], y[4], y[5], 2 * y[4] + y[0] - a * (y[0] + mu) - b * (y[0] - 1 + mu), -2 * y[3] + y[1] - (a + b) * y[1], -(a + b) * y[2]];
};
const jacobi = (y) => { const [r1, r2] = yari(y); return y[0] ** 2 + y[1] ** 2 + 2 * (1 - mu) / r1 + 2 * mu / r2 - (y[3] ** 2 + y[4] ** 2 + y[5] ** 2); };
const topla = (y, k, h) => y.map((v, i) => v + h * k[i]);
function yurut(y0, T, n) {                                                          // adım Ay'a yaklaştıkça küçülür (NRHO perilünü ~3.300 km)
  let y = y0.slice(), t = 0, dC = 0; const C0 = jacobi(y0);
  while (t < T) {
    const h = Math.min(T - t, (T / n) * Math.min(1, (yari(y)[1] / 0.15) ** 1.5));
    const k1 = turev(y), k2 = turev(topla(y, k1, h / 2)), k3 = turev(topla(y, k2, h / 2)), k4 = turev(topla(y, k3, h));
    y = y.map((v, i) => v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])); t += h; dC = Math.max(dC, Math.abs(jacobi(y) - C0));
  }
  return { y, dC };
}

// Dünya–Ay: μ = 0,01215058…, L1 0,836915, L2 1,155682 (Szebehely; Koon vd. 2011)
enCok('μ', Math.abs(mu - 0.0121505844), 1e-9);
enCok('L1 ve L2 konumu', Math.max(Math.abs(C.xL(1) - 0.836915), Math.abs(C.xL(2) - 1.155682)), 1e-5);
for (const L of [1, 2]) enCok(`L${L} noktasında ivme`, Math.abs(turev([C.xL(L), 0, 0, 0, 0, 0])[3]), 1e-10);
check('birimler: uzunluk 384.748 km, zaman 4,348 gün', Math.abs(C.L_CR - 384748) < 1 && Math.abs(C.T_CR / 86400 - 4.3484) < 1e-3);

const YORUNGE = [
  { ad: 'NRHO 9:2 (L2 güney)', X0: [1.0221, 0, -0.1821, 0, -0.1033, 0], P: [6.4, 6.7], rp: [3100, 3500], ra: [70000, 73000], dik: -1, kapanma: 50 },
  { ad: 'L2 güney, Az 8.000 km', halo: [2, 8000, true], P: [14.6, 15], rp: [48000, 53000], ra: [72000, 77000], dik: -1, kapanma: 50 },
  { ad: 'L2 güney, Az 15.000 km', halo: [2, 15000, true], P: [14.6, 15], rp: [47000, 52000], ra: [73000, 78000], dik: -1, kapanma: 50 },
  { ad: 'L1 kuzey, Az 8.000 km', halo: [1, 8000, false], P: [11.8, 12.1], rp: [48000, 53000], ra: [62000, 66000], dik: 1, kapanma: 50 },
  { ad: 'L1 güney, Az 12.000 km', halo: [1, 12000, true], P: [11.8, 12.1], rp: [48000, 53000], ra: [63000, 67000], dik: -1, kapanma: 50 },
];
const icinde = (x, [a, b]) => x >= a && x <= b;
for (const o of YORUNGE) {
  const c = C.correct(o.X0 || C.richardson(...o.halo).X0, { fix: 2 });
  if (!check(`${o.ad}: düzeltme yakınsar (${c ? c.iters : '-'} yineleme)`, !!c && c.iters <= 12)) continue;
  const s = C.orbitStats(c), son = yurut(c.X0, 2 * c.halfT, 6000), kapanma = Math.hypot(...son.y.slice(0, 3).map((v, i) => v - c.X0[i])) * C.L_CR;
  check(`${o.ad}: periyot ${s.periodDays.toFixed(2)} gün, Ay'a ${s.rpKm.toFixed(0)}–${s.raKm.toFixed(0)} km, doğru yarıküre`, icinde(s.periodDays, o.P) && icinde(s.rpKm, o.rp) && icinde(s.raKm, o.ra) && Math.sign(c.X0[2]) === o.dik);
  check(`${o.ad}: bağımsız tümleyicide bir periyot sonra kapanır (${kapanma.toFixed(3)} km), Jacobi sapması ${son.dC.toExponential(1)}`, kapanma < o.kapanma && son.dC < 1e-9);
}
bitir('test_cr3bp', 20);
