// Yörünge yükseltme zinciri (TLI öncesi enerji yükseltme; görev tasarımı, design.js).
//
// TLI, perijesi R_PARK, apojesi RA olan eliptik yörüngenin perijesinde başlar. Bu yörünge park yörüngesinden n apoje yükseltme yakışıyla kurulur.
// Her yakış: önceki perijede ortalı, tam itkili sonlu yakış; itki yönü eylemsiz sabit (perije hızı yönü). Zincir TLI'dan GERİYE doğru çözülür
// (tam model: J2 + Ay + Güneş): her yakış için yakıştan sonraki yay geriye yayınlanıp önceki perije bulunur; yakış süresi τ, yakış öncesi yörüngenin
// apojesi hedef apojeye (ilk yakışta dairesel hıza) eşit olacak biçimde çözülür. Yakış değişken kütleli itkiyle geriye entegre edilir (mission.js ileri
// yönde aynı itkiyi uygular; sabit yönlü yakış tam ters çevrilebilir). Çıktı: yakışlar (ileri sırayla), ilk yakış öncesi (park) durumu, ek yakıt.
import * as E from './engine.js';
import { stackMass } from './designcontext.js';
import { solveDecreasing } from './designsolve.js';
import { refinePerigee } from './designback.js';
import { tliStart } from './designtli.js';

const { add, scale, dot, norm, unit } = E;

// eşit özgül enerji adımlarıyla apoje yarıçapları ra[0] (dairesel) … ra[n] (= RA)
function apogeeSchedule(K) {
  const n = K.RAISE.n, rp = K.R_PARK, mu = E.MU_E, e0 = -mu / (2 * rp), en = -mu / (rp + K.RA), out = [];
  for (let k = 0; k <= n; k++) out.push(2 * (-mu / (2 * (e0 + ((en - e0) * k) / n))) - rp);
  return out;
}
// S'den önceki turun perijesi: geriye yayınımda r·v'nin ikinci sıfır geçişi (birincisi apoje)
function perigeeBefore(S) {
  const P = new E.Propagator(S.copy(), E.dummyVehicle(), 600.0);
  let prev = dot(P.s.r, P.s.v), crossings = 0;
  for (let i = 0; i < 40000 && crossings < 2; i++) {
    P.step(-1e9);
    const rv = dot(P.s.r, P.s.v);
    if (rv * prev < 0) crossings++;
    prev = rv;
  }
  return crossings < 2 ? null : refinePerigee(P.s);
}
// yakışın bitiş durumundan geriye: sabit yönlü (u), tam itkili (T kN), kütle akışı mdot, bitişteki kütle mEnd; süre tau
function burnBack(s, u, tau, { T, mdot }, mEnd) {
  const st = s.copy(), tGoal = s.t - tau;
  let m = mEnd;
  while (st.t > tGoal + 1e-9) {
    let h = Math.max(-1.0, tGoal - st.t), [r5, v5, err] = E.dopriStep(st, h, { u, T, m, mdot });
    while (!(err <= 1)) {
      h *= Math.max(0.2, 0.9 * err ** -0.2);
      [r5, v5, err] = E.dopriStep(st, h, { u, T, m, mdot });
    }
    st.r = r5; st.v = v5; st.t += h; m -= mdot * h;
  }
  return st;
}

// per perijesinde ortalı yakışın geriye çözücüsü: end(τ) yakışın bitişi (perijeden τ/2 sonra), before(τ, yön) yakışın öncesi
function burnAt(per, engine, mEnd) {
  const end = (tau) => {
    const Q = new E.Propagator(per.copy(), E.dummyVehicle(), 60.0);
    Q.runUntil(per.t + tau / 2);
    return Q.s;
  };
  return { end, before: (tau, u) => burnBack(end(tau), u, tau, engine, mEnd) };
}
// yakış süresi: yakış öncesi yörüngenin apojesi raPre; raPre null ise (ilk yakış) yakış öncesi dairesel hız
function burnDuration(burn, per, raPre, engine, mEnd) {
  const mu = E.MU_E, rP = norm(per.r), u = unit(per.v), circular = raPre == null;
  const excess = (tau) => {
    const B = burn.before(tau, u);
    return circular ? dot(B.v, B.v) - mu / norm(B.r) : E.elements(B.r, B.v, mu).ra - raPre;
  };
  const aPre = circular ? rP : (rP + raPre) / 2, dvEst = norm(per.v) - Math.sqrt(mu * (2 / rP - 1 / aPre));
  return solveDecreasing(excess, (mEnd / engine.mdot) * (1 - Math.exp(-Math.max(dvEst, 0.01) / engine.c)));
}
// Park yörüngesi gerçekten dairesel olsun: ilk yakışta süre τ ve eğim α (yönün perije düzleminde radyal yöne eğimi) birlikte çözülür (hız dairesel ve
// radyal hız sıfır); yakınsamazsa 1B çözüm (tau, perije hızı yönü) kalır
function circularStart(burn, per, tau) {
  const mu = E.MU_E, vh = unit(per.v), rh = unit(per.r);
  const dirOf = (alpha) => unit(add(scale(vh, Math.cos(alpha)), scale(rh, Math.sin(alpha))));
  const F = ([ta, alpha]) => {
    const B = burn.before(ta, dirOf(alpha)), r = norm(B.r), v = norm(B.v);
    return [(v * v - mu / r) / (mu / r), dot(B.r, B.v) / (r * v)];
  };
  const converged = (f) => Math.abs(f[0]) < 1e-9 && Math.abs(f[1]) < 1e-9;
  let x = [tau, 0], f = F(x);
  for (let it = 0; it < 10 && !converged(f); it++) {
    const [a, b] = [0.02, 1e-4].map((h, j) => {                       // sütunlar: ∂F/∂τ, ∂F/∂α
      const xx = x.slice();
      xx[j] += h;
      return F(xx).map((v, i) => (v - f[i]) / h);
    });
    const det = a[0] * b[1] - b[0] * a[1];
    if (!Number.isFinite(det) || Math.abs(det) < 1e-30) break;
    const d = [(b[1] * f[0] - b[0] * f[1]) / det, (-a[1] * f[0] + a[0] * f[1]) / det];
    const sc = Math.min(1, 20 / (Math.abs(d[0]) + 1e-12), 0.1 / (Math.abs(d[1]) + 1e-12));
    x = [x[0] - d[0] * sc, x[1] - d[1] * sc]; f = F(x);
    if (!Number.isFinite(f[0]) || x[0] <= 0) break;
  }
  return converged(f) ? { dur: x[0], u: dirOf(x[1]) } : { dur: tau, u: vh };
}

// k. yakış (S: yakıştan sonraki yayın bir durumu, mEnd: yakış sonu kütlesi) -> kaydı ve yakış öncesi durum
function solveBurn(k, S, mEnd, ra, engine) {
  const per = perigeeBefore(S);                                        // yakışın ortalandığı perije (yakıştan sonraki yayın perijesi)
  if (!per) return null;
  const burn = burnAt(per, engine, mEnd), tau = burnDuration(burn, per, k > 1 ? ra[k - 1] : null, engine, mEnd);
  if (tau == null || !(tau > 0)) return null;
  const { dur, u } = k > 1 ? { dur: tau, u: unit(per.v) } : circularStart(burn, per, tau);
  const before = burn.before(dur, u), after = burn.end(dur), m0 = mEnd + engine.mdot * dur;
  // otopilot için: yakışın bitişindeki osküle apoje (kapalı döngü kesme hedefi) ve ateşlemeden önceki yörüngenin perijesine kalan süre (perije senkronu)
  const raEnd = E.elements(after.r, after.v, E.MU_E).ra, tauPeri = k > 1 ? E.timeToPerigee(before) : null;
  return { before, rec: { k, t_s: before.t, dur, u, dv: engine.c * Math.log(m0 / mEnd), m0, apoAfter: ra[k] - E.R_E, raEnd, tauPeri } };
}
function raiseChain(K, sol) {
  const st = K.STAGES[0], c = st.isp * E.G0, engine = { T: st.T, c, mdot: st.T / c }, ra = apogeeSchedule(K), burns = [];
  const start = tliStart(K, sol);                                      // TLI yakışının başlangıç durumu (yükseltilmiş elips)
  let S = start, mass = stackMass(K);
  for (let k = K.RAISE.n; k >= 1; k--) {
    const b = solveBurn(k, S, mass, ra, engine);
    if (!b) return null;
    burns.unshift(b.rec);
    S = b.before; mass = b.rec.m0;
  }
  const el = E.elements(S.r, S.v, E.MU_E), total = (f) => burns.reduce((q, b) => q + b[f], 0);
  return {
    burns, S1: S, tliTauPeri: E.timeToPerigee(start), propExtra: engine.mdot * total('dur'), dv: total('dv'),
    leoAlt: norm(S.r) - E.R_E, leoPeri: el.rp - E.R_E, leoApo: el.ra - E.R_E,
  };
}
// yükseltme yakışları istenmişse zinciri çöz (çözülemezse tasarım durur); istenmemişse null
export function raiseChainFor(K, sol) {
  if (!K.RAISE.n) return null;
  const chain = raiseChain(K, sol);
  if (!chain) throw new Error('Yörünge yükseltme zinciri çözülemedi');
  return chain;
}

// yükseltme zincirinden tasarım çıktısı: yakış listesi ve park (giriş) durumu (ilk yakışın öncesi, tIns anına geriye yayınlanmış)
export function raiseOutput(K, chain, tIns) {
  const P = new E.Propagator(chain.S1.copy(), E.dummyVehicle(), 30.0);
  P.runUntil(tIns);
  return {
    RAISE: {
      n: K.RAISE.n, ha: K.RAISE.ha, propExtra: chain.propExtra, tliTauPeri: chain.tliTauPeri, leo: { alt: chain.leoAlt, peri: chain.leoPeri, apo: chain.leoApo },
      burns: chain.burns.map((b) => ({ k: b.k, t: b.t_s, dur: b.dur, u: b.u, dv: b.dv * 1000, apo: b.apoAfter, raEnd: b.raEnd, tauPeri: b.tauPeri })),
    },
    INS: { t: tIns, r: P.s.r.slice(), v: P.s.v.slice() },
  };
}
