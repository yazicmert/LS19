// Sabit son zamanlı motorlu iniş (pdg.js): dışbükey problem kurulur (pdgconstraint.js), Clarabel ile çözülür, sonuç SI birimlerine çevrilir.
import { Conic } from './conic.js';
import { EKSEN, X, degiskenDuzeni } from './pdgvars.js';
import { amac, dinamik, hizHunisi, hizSiniri, itkiKisitlari, suzulmeKonisi, ucKosullari, yuzey } from './pdgconstraint.js';
import { norm, sub } from './vec3.js';

// P: { r0, v0, m0, rf, vf, g (3-vektör ya da N uzunlukta dizi), omega?, rho1, rho2, alpha, mDry,
//      point?: {n, cosTheta, tail?, ramp?, cosFrom?, sched?}, point2?: {cosTheta, tail?, ramp?, cosFrom?, sched?} (ikinci işaretleme konisi: örn. son saniyelerde daha dar; ramp: koni tail'den önceki ramp saniyede cosFrom'dan cosTheta'ya daralır; sched: [[kalan süre, cos], …] çizelge), glide?: {n, tanGamma, tail?, pyramid?}, funnel?: {n, vd0, kd, vh0, kh, tail?, vsite?}, floor?: [{n, h}] (N+1 düğüm), vmax?,
//      soft?: w (>0: işaretleme, süzülme konisi ve hız hunisi gevşek kısıt olur: eksik değeri w ağırlıkla cezalanır, bozulma sonrası da çözüm bulunur),
//      objective?: 'fuel' | 'error', errAxis?: n̂ (en küçük hatada yükseklik ekseni) }
//   tail: kısıt yalnız son `tail` saniyede geçerli · funnel: yüzeye göre iniş hızı ≤ vd0 + kd·h ve yatay hız ≤ vh0 + kh·h (h = n̂·(r − rf))
// Döner: { ok, status, ... } SI birimlerinde düğüm dizileri (r, v, m, u, sigma, thrust), yakıt ve (soft ise) viol = en büyük kısıt aşımı.
export function solveFixed(P, tf, N, opts = {}) {
  const D = degiskenDuzeni(P, tf, N), C = new Conic(D.nvar);
  for (const ekle of [ucKosullari, dinamik, itkiKisitlari, suzulmeKonisi, yuzey, hizHunisi, hizSiniri, amac]) ekle(C, D);
  const res = coz(C, opts.tol);
  if (!res.x || !(res.ok || res.status.startsWith('almost'))) return { ok: false, status: res.status, tf, N, ms: res.ms };
  return cozumuAc(D, res);
}

// Clarabel'in "unknown" (yetersiz ilerleme) durumu sıkı toleransta görülür: tolerans gevşetilerek yeniden denenir (kesin infeasible/unbounded yeniden denenmez)
function coz(C, tol0) {
  let res = null;
  for (const tol of [tol0 || 1e-9, 1e-8, 1e-7]) {
    res = C.solve({ tol });
    if (res.ok || res.status === 'infeasible' || res.status === 'unbounded') break;
  }
  return res;
}

// ölçekli çözüm vektörü → SI birimlerinde düğüm dizileri
function cozumuAc(D, res) {
  const { P, tf, N, Ls, Vs, As, W } = D, x = res.x;
  const out = { ok: true, status: res.status, tf, N, dt: D.dt, ms: res.ms, iters: res.iters, r: [], v: [], m: [], u: [], sigma: [], thrust: [], gap: 0 };
  for (let k = 0; k <= N; k++) {
    out.r.push(EKSEN.map((j) => P.rf[j] + Ls * x[X(k, j)]));
    out.v.push(EKSEN.map((j) => Vs * x[X(k, 3 + j)]));
    out.m.push(P.m0 * Math.exp(x[X(k, 6)]));
  }
  for (let k = 0; k < N; k++) {
    const u = EKSEN.map((j) => As * x[W(k, j)]), sg = As * x[W(k, 3)];
    out.u.push(u); out.sigma.push(sg); out.thrust.push(out.m[k] * sg);
    out.gap = Math.max(out.gap, (sg - norm(u)) / Math.max(sg, 1e-9));       // kayıpsızlık: ‖u‖ = σ
  }
  if (D.soft) Object.assign(out, kisitAsimi(D, x));
  out.zeta = out.m.map((m) => Math.log(m / P.m0));
  out.fuel = P.m0 - out.m[N];
  out.landErr = D.err ? Ls * x[D.TE] : norm(sub(out.r[N], P.rf));
  return out;
}
// gevşek kısıtların en büyük aşımı (SI): dolguların en büyüğü
function kisitAsimi({ dolgu, Ls, Vs }, x) {
  const enBuyuk = (yuva, f) => yuva.reduce((q, j) => Math.max(q, f * x[j]), 0);
  const viol = { glide: enBuyuk(dolgu.glide, Ls), point: enBuyuk(dolgu.point, 1), point2: enBuyuk(dolgu.point2, 1), vd: enBuyuk(dolgu.fun1, Vs), vh: enBuyuk(dolgu.fun2, Vs) };
  return { viol, violMax: Math.max(viol.glide, viol.vd, viol.vh, 1e3 * viol.point, 1e3 * viol.point2) };
}
