// Görev otopilotu: Dünya yörüngesi ve TLI (mission.js'ten ayrıldı; Mission'a karıştırılır): park durumu, yörünge yükseltme, güdümlü TLI kesmesi.
import * as E from './engine.js';
import { springSplit } from './separation.js';
import { STAGES } from './missiondata.js';
import { energyJ2 } from './missionmath.js';
import { fmt } from './format.js';
const { add, sub, scale, dot, cross, norm, unit } = E;

// TLI itki yönü: hız yönünden pitch kadar yukarı
export const tliLaw = (pitch) => (Pp) => {
  const { r, v } = Pp.s, vh = unit(v), nh = unit(cross(r, v)), rh = cross(nh, vh);
  return [1.0, add(scale(vh, Math.cos(pitch)), scale(rh, Math.sin(pitch)))];
};

export class MissionTli {
  parkStateAtIgn() {
    const { TLI } = this.D;
    const [phi, , , psi] = TLI.x, phat = TLI.phat, hhat = TLI.hhat;
    const h = unit(add(scale(hhat, Math.cos(psi)), scale(cross(phat, hhat), Math.sin(psi))));
    const p = unit(sub(phat, scale(h, dot(phat, h)))), q = cross(h, p);
    const rp = E.R_E + this.hPark, vc = Math.sqrt(E.MU_E / rp);
    if (this.D.RAISE && this.D.RAISE.n) {                             // yükseltilmiş elips (design.js parkState): perije rp, apoje R_E + ha; phi perijeden gerçek anomali
      const RA = E.R_E + this.D.RAISE.ha, e = (RA - rp) / (RA + rp), pp = rp * (1 + e), r = pp / (1 + e * Math.cos(phi)), w = Math.sqrt(E.MU_E / pp);
      const rh = add(scale(p, Math.cos(phi)), scale(q, Math.sin(phi))), th = add(scale(p, -Math.sin(phi)), scale(q, Math.cos(phi)));
      return new E.State(TLI.t_ign, scale(rh, r), add(scale(rh, w * e * Math.sin(phi)), scale(th, w * (1 + e * Math.cos(phi)))), 'E');
    }
    return new E.State(TLI.t_ign, add(scale(p, rp * Math.cos(phi)), scale(q, rp * Math.sin(phi))),
      add(scale(p, -vc * Math.sin(phi)), scale(q, vc * Math.cos(phi))), 'E');
  }
  // TLI hedefi: tasarımın TLI yakışı (design.js flyTli: aynı başlangıç durumu, araç ve sabit yunuslamalı yönlendirme, tasarım süresi) bittiğinde J2 dahil özgül enerji
  // ve ayrılma anındaki hız (yayın enerjiye katkısı v·Δv_L için). Tasarımın hedeflediği yörünge budur; araç bu enerjiye ulaşınca keser.
  tliTarget() {
    if (this._tliTgt) return this._tliTgt;
    const D = this.D, [, dur, pitch] = D.TLI.x;
    const Q = new E.Propagator(this.parkStateAtIgn(), new E.Vehicle(this.tliDesignStages()), 1800.0, 1.0);
    Q.runUntil(D.TLI.t_ign + dur, tliLaw(pitch));
    const Et = energyJ2(Q.s), [r, v] = Q.s.geo();
    Q.runUntil(Q.s.t + this.sepCoast());
    return (this._tliTgt = { E: Et, c3: dot(v, v) - 2 * E.MU_E / norm(r), vSep: norm(Q.s.geo()[1]) });
  }
  // tasarımın TLI yakışındaki araç (design.js flyTli: K.STAGES): yükseltmeli tasarımda kademe yükseltme yakışlarının yakıtını da taşır (D.STAGES'e sonradan eklenir), TLI başında o yakıt yoktur
  tliDesignStages() {
    const S = (this.D.STAGES || STAGES).map((x) => ({ ...x }));
    if (this.D.RAISE && this.D.RAISE.propExtra) S[0].prop = Math.max(0, S[0].prop - Math.round(this.D.RAISE.propExtra));
    return S;
  }
  // Güdümlü TLI kesmesi: her adımda kalan süre τ = (E_hedef − E) / (dE/dt), dE/dt = (T/m)·(v·u); son adım tam τ'ya kesilir (denetim periyodundan bağımsız).
  // E_hedef = tasarım enerjisi − ayrılma yayının iniş aracına vereceği enerji (v_ayrılma · Δv_L) − motor kuyruk itkisinin enerjisi + kesme hatası (v · δv).
  *tliBurn(tIgn, dur, ctrl) {
    const P = this.P, st = this.veh.active, tg = this.tliTarget(), tMax = tIgn + 1.5 * dur + 60;
    const tailImp = st.eng ? st.eng.tailImp || 0 : 0, tailDur = st.eng ? st.eng.tail[st.eng.tail.length - 1][0] : 0;
    for (;;) {
      yield* this.waitClock();
      const [, v] = P.s.geo(), m = this.veh.mass(), u = P.lastThr > 0 ? P.lastU : ctrl(P)[1], vu = dot(v, u);
      const mS = st.dry + st.prop, dvL = springSplit(m - mS, mS).dvL, aF = st.T / m;
      const eT = tg.E - tg.vSep * dvL - vu * tailImp * aF + norm(v) * (this.tliCutErr + this.tliError * aF);
      const tau = (eT - energyJ2(P.s)) / Math.max(1e-12, aF * vu);
      if (tau <= 1e-5 || st.prop <= 0 || P.s.t >= tMax) break;
      P.step(Math.min(tau, P.tLimit - P.s.t), ctrl);
      yield 1;
    }
    this.tliCut = { t: P.s.t, tg };
    if (tailDur > 0) yield* this.until(P.s.t + tailDur + 1e-3);                 // kuyruk itkisi (motor sönerken)
  }
  // TLI kesme günlüğü: yakış süresi, Δv, C3 (hedefle), perije/apoje, kalan yakıt
  logTliCut() {
    const P = this.P, st = this.veh.active, e0 = this.events.find((e) => e.key === 'TLI'), [r, v] = P.s.geo(), el = E.elements(r, v, E.MU_E);
    const c3 = dot(v, v) - 2 * E.MU_E / norm(r), tb = P.s.t - e0.t, dv = (P.dvUsed - e0.dv) * 1000, tg = this.tliCut ? this.tliCut.tg : null;
    const apo = el.e < 1 ? `${Math.round(el.ra - E.R_E)} km` : '∞';
    this.log(`TLI motor kesme: yakış ${fmt(tb, 1)} s, Δv ${fmt(dv, 1)} m/s, C3 ${fmt(c3, 3)} km²/s²${tg ? ` (tasarım ${fmt(tg.c3, 3)})` : ''}, perije ${fmt(el.rp - E.R_E, 1)} km, apoje ${apo}, kademede ${fmt(st.prop, 0)} kg yakıt`,
      'TLI_CUT', { c3, tb, dvm: dv, rp: el.rp - E.R_E, ra: el.ra - E.R_E });
  }

  // ---------------------------------------------------------------- Dünya park yörüngesinde enerji yükseltme (TLI öncesi)
  // Her yakış tam itkılı ve sabit eylemsiz yönlüdür (tasarım). İlk yakış tasarım anında başlar (dairesel yörüngede faz yakışın yerini belirler);
  // sonrakiler aracın KENDİ perijesine göre ortalanır (süzülme hatası zamanlamayı kaydırmasın) ve yakış süresi, tasarımın bitiş apojesine ulaşacak biçimde
  // ateşlemede gerçek durumdan çözülür (enerji hatası bir sonraki yakışa taşınmasın). Nominal uçuşta tasarımla birebir aynı an ve süredir.
  *raiseBurns() {
    const P = this.P, R = this.D.RAISE;
    for (const b of R.burns) {
      P.phase = b.k === 1 ? 'PARK' : 'YUKSELTME'; P.hMaxCoast = b.k === 1 ? 30.0 : 600.0;
      let tIgn = b.t; this.tNext = b.t;
      if (b.k > 1) {
        yield* this.until(b.t - 1200);
        P.hMaxCoast = 60.0; tIgn = Math.max(P.s.t, P.s.t + E.timeToPerigee(P.s) - b.tauPeri);
      }
      this.tNext = tIgn;
      yield* this.approach(tIgn, () => b.u);
      const dur = this.raiseDuration(b);                                 // ateşlemede gerçek durumdan çözülen süre (nominalde tasarım süresi)
      P.phase = 'RAISE-' + b.k; P.hMaxBurn = 1.0; this.tNext = P.s.t + dur;
      this.log(`Yörünge yükseltme ${b.k}/${R.n}: ${fmt(dur, 1)} s, hedef apoje ~${Math.round(b.apo)} km`, 'RAISE-' + b.k);
      yield* this.until(P.s.t + dur, () => [1.0, b.u]);
      this.attMode = null;
      const el = E.elements(P.s.r, P.s.v, E.MU_E);
      this.log(`Yörünge yükseltme ${b.k} tamam: perije ${fmt(el.rp - E.R_E, 1)} km, apoje ${fmt(el.ra - E.R_E, 0)} km`, 'RAISE-' + b.k + '_CUT');
      P.phase = 'YUKSELTME'; P.hMaxCoast = 600.0; P.hMaxBurn = 1.0;
    }
  }
  // yakış süresi: aracın şimdiki durumundan, kopya yayınımla tasarımın bitiş apojesine (osküle) ulaşma süresi (ikiye bölme; apoje süreyle hızla artar,
  // bu yüzden yalancı konum güvenilmez); bulunamazsa tasarım süresi
  raiseDuration(b) {
    const s0 = this.P.s, apo = (tau) => {
      const Q = this.prop(s0.copy(), this.veh.clone(), 600.0, 1.0); Q.runUntil(s0.t + tau, () => [1.0, b.u]);
      return E.elements(Q.s.r, Q.s.v, E.MU_E).ra - b.raEnd;
    };
    let lo = 0.5 * b.dur, hi = 1.5 * b.dur;
    if (!(apo(lo) < 0 && apo(hi) > 0)) return b.dur;
    for (let i = 0; i < 48; i++) { const x = 0.5 * (lo + hi); if (apo(x) < 0) lo = x; else hi = x; }
    return 0.5 * (lo + hi);
  }
  // TLI öncesi yüksek elips: ateşleme aracın kendi perijesine göre (tasarımdaki perijeye kalan süre korunur)
  *tliSync() {
    const P = this.P;
    yield* this.until(this.D.TLI.t_ign - 1200);
    P.hMaxCoast = 60.0;
    return Math.max(P.s.t, P.s.t + E.timeToPerigee(P.s) - this.D.RAISE.tliTauPeri);
  }
}
