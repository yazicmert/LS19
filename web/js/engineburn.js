// Bir adımın itkisi (engine.js'ten ayrıldı): ana motor (ateşleme/kesme geçici rejimiyle) ve yardımcı itki; kuvvet, yakıt ve Δv hesabı.
import { scale, norm } from './vec3.js';
import { G0 } from './engineeph.js';
import { OPTS } from './engineforce.js';

// Motor geçici rejimi (isteğe bağlı; kademede st.eng, upperstage.js engineTransient): ateşlemede (MES) itki rampası, kesmede (MECO) sönüm (kuyruk itkisi).
// Profiller parça parça doğrusal [[τ (s), itki oranı], ...]: ramp son noktadan sonra 1, tail son noktadan sonra 0. Adıma o aralıktaki ORTALAMA itki uygulanır
// (profilin tam integrali): itki darbesi adım boyundan bağımsız kesindir. Kütle akışı itkiyle orantılıdır (sabit Isp). st.eng yoksa itki eskisi gibi basamaktır.
export const ENG_DT = 0.2;                                                      // geçici rejimde azami adım (s)
const profAt = (pr, x, tail) => {
  if (x <= pr[0][0]) return pr[0][1];
  for (let i = 1; i < pr.length; i++) if (x <= pr[i][0]) { const [a, fa] = pr[i - 1], [b, fb] = pr[i]; return fa + (fb - fa) * (x - a) / (b - a); }
  return tail ? 0 : 1;
};
// ∫ f dτ, profilin ilk noktasından x'e (doğrusal parçalarda tam)
function profInt(pr, x, tail) {
  let s = 0;
  for (let i = 1; i < pr.length; i++) {
    const [a, fa] = pr[i - 1], [b, fb] = pr[i];
    if (x <= a) return s;
    const xe = Math.min(x, b), fe = fa + (fb - fa) * (xe - a) / (b - a);
    s += 0.5 * (xe - a) * (fa + fe);
    if (x <= b) return s;
  }
  return s + (tail ? 0 : x - pr[pr.length - 1][0]);
}
// [a, b] aralığında profilin ortalaması
export const profMean = (pr, a, b, tail = false) => (b - a < 1e-12 ? profAt(pr, a, tail) : (profInt(pr, b, tail) - profInt(pr, a, tail)) / (b - a));

// Ana motor itkisinin bu adımdaki planı (durumu değiştirmez): thr gaz (kuyrukta kesmedeki gaz), mean(h) adım ortalaması oranı, hMax, tail.
// E: Propagator.eng (motorun durumu), pr: st.eng, thrCmd: istenen gaz, t0: adım başı
function engPlan(E, pr, thrCmd, t0) {
  if (thrCmd > 0) {
    const start = !E.on, tMes = start ? t0 : E.t, tau = t0 - tMes, pend = pr.ramp[pr.ramp.length - 1][0];
    return { thr: thrCmd, start, tMes, mean: (h) => profMean(pr.ramp, tau, tau + h), hMax: tau < pend ? ENG_DT : Infinity };
  }
  if (E.on || (E.thr > 0 && t0 - E.t < pr.tail[pr.tail.length - 1][0])) {
    const cut = E.on, tCut = cut ? t0 : E.t, fCut = cut ? profAt(pr.ramp, t0 - E.t, false) : E.fCut, tau = t0 - tCut;
    return { thr: E.thr, cut, tail: true, tCut, fCut, u: E.u, mean: (h) => fCut * profMean(pr.tail, tau, tau + h, true), hMax: ENG_DT };
  }
  return { thr: 0, mean: () => 0, hMax: Infinity };
}
function engCommit(E, { thr, start, tMes, tail, cut, tCut, fCut }, u) {
  if (tail) { if (cut) Object.assign(E, { on: false, t: tCut, fCut }); return; }
  if (!(thr > 0)) return;
  if (start) { E.on = true; E.t = tMes; }
  E.thr = thr; E.u = u;
}

export class Burn {
  // P: Propagator; thr, u: kumandanın gazı ve yönü. Geçici rejimde (st.eng) kuyruktaki itki, kesmedeki gaz ve (yönelimsizse) son yön ile sürer
  constructor(P, thr, u) {
    const st = P.veh.active, eg = st.eng ? engPlan(P.eng, st.eng, thr, P.s.t) : null;
    if (eg && eg.tail) { thr = eg.thr; if (!P.att && eg.u) u = eg.u; }
    Object.assign(this, { P, st, eg, thr, u, m: P.veh.mass() });
    this.T = thr > 0 && st.prop > 0 ? thr * st.T : 0.0;                 // tam itki (geçici rejimde adım ortalamasıyla çarpılır)
    this.mdot = this.T > 0 ? this.T / (st.isp * G0) : 0.0;
    this.Te = this.T; this.mde = this.mdot;                             // bu adımın ortalama itkisi ve kütle akışı
    this.ax = P.aux && P.aux.T > 0 ? P.aux : null;                      // yardımcı itki
    if (this.ax) { this.ua = P.auxAxis(); this.mda = this.ax.T / (this.ax.isp * G0); }
  }
  get hMax() {
    const h = this.T > 0 || this.ax ? this.P.hMaxBurn : this.P.hMaxCoast;
    return this.eg ? Math.min(h, this.eg.hMax) : h;
  }
  // yakıt bitişinde adım biter (itki o anda kesilir)
  limitFuel(h) { return this.T > 0 && this.mdot * Math.abs(h) > this.st.prop ? Math.sign(h) * (this.st.prop / this.mdot) : h; }
  // [0, h] aralığındaki ortalama ana motor itkisi (kN)
  meanT(h) { return this.eg && this.T > 0 ? this.T * this.eg.mean(h) : this.T; }
  // h boyundaki adımın itkisi, dopriStep biçiminde; ux: ana motorun gerçek itki ekseni
  force(h, ux) {
    if (this.eg && this.T > 0) { this.Te = this.meanT(Math.abs(h)); this.mde = this.Te / (this.st.isp * G0); }
    const { Te, m, mde, ax } = this;
    if (ax) return this.withAux(Te > 0 ? ux : null);
    if (Te <= 0) return null;
    return OPTS.exactMass ? { u: ux, T: Te, m, mdot: mde } : scale(ux, Te / m);
  }
  // ana motor + yardımcı itki (ayrı eksenler): toplam kuvvet vektörü, toplam kütle akışı
  withAux(um) {
    const { Te, m, mde, mda, ua, ax: { T: Ta } } = this;
    const F = um ? [Te * um[0] + Ta * ua[0], Te * um[1] + Ta * ua[1], Te * um[2] + Ta * ua[2]] : scale(ua, Ta), Fn = norm(F);
    return OPTS.exactMass ? { u: scale(F, 1 / Fn), T: Fn, m, mdot: mde + mda } : scale(F, 1 / m);
  }
  // kabul edilen adımın yakıtı ve Δv'si
  commit(h) {
    const { P, st, m } = this, dt = Math.abs(h);
    if (this.Te > 0) {
      const dm = Math.min(this.mde * dt, st.prop);
      P.dvUsed += st.isp * G0 * Math.log(m / (m - dm));
      st.prop -= dm; if (st.prop < 1e-9) st.prop = 0;       // yuvarlama artığı kalmasın (bitiş adımı yakıtı tam tüketir)
    }
    if (this.ax) this.commitAux(this.mda * dt, m - (this.Te > 0 ? this.mde * dt : 0));
  }
  // yardımcı itki yakıtı (hidrazin) kademenin kuru kütlesinden düşer; Δv sayacına eklenir
  commitAux(dm, m) {
    const { P, st, ax } = this, d = Math.min(dm, Math.max(0, st.dry - 1));
    if (!(d > 0)) return;
    P.dvUsed += ax.isp * G0 * Math.log(m / (m - d));
    st.dry -= d; st.auxUsed = (st.auxUsed || 0) + d; ax.used = (ax.used || 0) + d;
  }
  // motorun durumu; u: bu adımdaki itki ekseni
  commitEngine(u) { if (this.eg) engCommit(this.P.eng, this.eg, u); }
}
