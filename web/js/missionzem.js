// Görev otopilotu: ZEM/ZEV inişi (mission.js'ten ayrıldı): frenleme → yaklaşma → son iniş; elle uçuştan devralmada evre ve süre aracın durumundan seçilir.
import * as E from './engine.js';
import { vAngle } from './attitude.js';
import { CMD } from './missiondata.js';
import { G_HI, V_HI, G_LO, V_LO, GATE_HI, GATE_LO, TILT_MAX_LOW, Join, blendVec, zemAccel, zemLeg, limitTilt, terminalAccel, terminalReach } from './descentlaw.js';
import { fmt } from './format.js';
const { sub, scale, norm, unit, mv, mtv } = E;

const TF_BRAKE = 310.0, TF_APPROACH = 45.0;                // çizelgedeki evre süreleri (s)
const TOP_UP = 0.5;                                        // km: devralmada yolun tepesi başlangıcın en çok bu kadar üstünde
const SLEW = 10 * Math.PI / 180;                           // rad/s: öngörüde itki ekseninin dönme hızı
// evreler: vardığı kapı (konum, hız), yatış sınırı (low) ve ekranda yazan evre
const LEGS = { BRAKE: { pf: G_HI, vf: V_HI, low: false, phase: 'PDI' }, APPROACH: { pf: G_LO, vf: V_LO, low: true, phase: 'YAKLASMA' } };

const moonG = (s) => scale(s, -E.MU_M / norm(s) ** 3);
// birim yönü en çok 'max' rad döndür
function turnToward(from, to, max) {
  const ang = from ? vAngle(from, to) : 0;
  return ang > max ? unit(blendVec(from, to, max / ang)) : to;
}
// Bir evreyi kapalı döngüde uçur: gaz sınırı, yatış sınırı, itki ekseninin dönme hızı ve azalan kütleyle. Yol gerçek geometride tümlenir (küresel Ay, merkezî çekim);
// yasa yerel durumu localState'teki gibi görür: x, y iniş yerinin düzleminde, z irtifa. Döner: miss (0: hedefe vardı; yaklaşmada ayrıca son iniş yasası iniş yerine
// erişebiliyor), dv (km/s), top en yüksek irtifa, m son kütle. car: { T, thrMin, ve, R0 }, axis: başlangıçtaki itki ekseni
function flyLeg(car, { p, v, m, axis = null }, { pf, vf, low }, tf) {
  const { T, thrMin, ve, R0 } = car, n = Math.ceil(tf), h = tf / n, law = zemLeg(), w = v.slice();
  const s = [p[0], p[1], Math.sqrt((R0 + p[2]) ** 2 - p[0] ** 2 - p[1] ** 2)];
  let dv = 0, top = p[2], q = p, u = axis;
  for (let k = 0; k < n; k++) {
    const g = moonG(s), full = T / m, at = sub(law(tf - k * h, q, w, pf, vf), g);
    if (low) limitTilt(at, TILT_MAX_LOW, thrMin * full);
    const a = Math.min(full, Math.max(thrMin * full, norm(at)));
    u = turnToward(u, unit(at), SLEW * h);
    for (let i = 0; i < 3; i++) { const ai = u[i] * a + g[i]; s[i] += w[i] * h + 0.5 * ai * h * h; w[i] += ai * h; }
    q = [s[0], s[1], norm(s) - R0];
    if (q[2] < 0.6 * Math.min(pf[2], p[2])) return { miss: Infinity, dv: Infinity, top, m };
    dv += a * h; m *= Math.exp((-a * h) / ve); top = Math.max(top, q[2]);
  }
  const miss = norm(sub(q, pf)) + 10 * norm(sub(w, vf)), vardi = low ? miss < 0.2 && terminalReach(q, w, moonG(s), T / m, thrMin) : miss < 0.12;
  return { miss: vardi ? 0 : miss, dv, top, m };
}

class ZemGuide {
  // devam: iniş ortasında devralma: ilk komutta evre yeniden seçilir
  constructor(M, devam) {
    this.M = M; this.stg = M.veh.active; this.join = new Join();
    this.leg = 'BRAKE'; this.t0 = M.P.s.t; this.tf = TF_BRAKE; this.law = zemLeg();
    this.take = devam ? -1 : M.takeover;
    this.own = false; this.retries = 0;                                       // own: evre ve süre durumdan seçildi (çizelgeden değil)
    this.blend = 0;                                                           // sıradaki komutta başlayacak yumuşak geçişin süresi (s)
  }
  thrMinAcc() { return (this.stg.thr_min * this.stg.T) / this.M.veh.mass(); }    // en küçük gazın ivmesi
  reach({ p, v, g }) { return terminalReach(p, v, g, this.stg.T / this.M.veh.mass(), this.stg.thr_min); }
  enter(leg, t, tf = this.tf) { this.leg = leg; this.t0 = t; this.tf = tf; this.M.P.phase = leg === 'TERMINAL' ? 'SON_INIS' : LEGS[leg].phase; }

  // Devralma: sıradaki evre ve süresi aracın durumundan seçilir. Her aday (yaklaşma ya da frenleme + yaklaşma, 15–600 s) kapalı döngüde uçurulur (flyLeg).
  // Hedefine varan, yolu alçalmayan, tepesi başlangıcın en çok TOP_UP üstünde kalan ve yakıta sığan adaylardan Δv'si en küçük olan uçulur; yoksa Δv + aşımların
  // cezası en küçük olan. Eskiden isteği gaz sınırına sığan ilk süre alınıyordu: 5 km'de 1 s'lik elle uçuştan sonra araç 21 km'ye tırmanıp yakıtını bitiriyordu.
  pick(t, only = null) {
    const { M, stg } = this;
    M.drAxis = M.approachAxis(); this.take = M.takeover; this.blend = 0; this.law = zemLeg();
    const L = M.localNav(t), left = this.tf - (t - this.t0);
    if (L.p[2] <= GATE_LO.z && this.reach(L)) { this.enter('TERMINAL', t); return; }
    const m = M.veh.mass(), ve = stg.isp * E.G0, car = { T: stg.T, thrMin: stg.thr_min, ve, R0: M.site.r };
    const start = { p: L.p, v: L.v, m, axis: M.P.att ? mv(L.Rf, M.P.att.axis()) : null, dvHave: 0.9 * ve * Math.log(m / (m - stg.prop)) };
    const legs = only || (L.p[2] > GATE_HI.z ? ['APPROACH', 'BRAKE'] : ['APPROACH']);
    let best = null;
    for (const leg of legs) for (let tf = 15; tf <= 600; tf += 5) {
      const a = this.candidate(car, start, leg, tf);
      if (!best || (a.ok !== best.ok ? a.ok : a.puan < best.puan)) best = a;
    }
    if (legs.includes(this.leg) && left > 15) {                               // süren evre belirgin pahalı değilse sürer
      const s = this.candidate(car, start, this.leg, left);
      if (s.ok && s.dv < best.dv * 1.1 + 0.02) best = s;
    }
    this.own = true; this.enter(best.leg, t, best.tf);
  }
  candidate(car, start, leg, tf) {
    const r = flyLeg(car, start, LEGS[leg], tf);
    let dv = r.dv;
    if (leg === 'BRAKE' && r.miss < Infinity) dv += flyLeg(car, { p: G_HI, v: V_HI, m: r.m }, LEGS.APPROACH, TF_APPROACH).dv;
    const asim = Math.max(0, r.top - Math.max(start.p[2], GATE_LO.z) - TOP_UP), eksik = Math.max(0, dv - start.dvHave);
    return { leg, tf, dv, ok: !r.miss && !asim && !eksik, puan: dv + 2 * r.miss + 0.1 * asim + 5 * eksik };
  }

  control(Pp) {
    const { M } = this, { t } = Pp.s;
    if (this.take !== M.takeover) this.pick(t);
    M.navTick(); M.callouts();
    const L = M.localNav(t);
    if (this.leg === 'TERMINAL') { this.startBlend(t); return this.command(t, L, terminalAccel(L.p, L.v, L.g, this.thrMinAcc())); }
    const at = sub(this.leg === 'BRAKE' ? this.brake(t, L) : this.approach(t, L), L.g);
    if (this.leg !== 'BRAKE') limitTilt(at, TILT_MAX_LOW, this.thrMinAcc());          // yaklaşma (ve son iniş yasasına geçiş adımı)
    if (this.leg === 'APPROACH') this.startBlend(t);
    return this.command(t, L, at);
  }
  // evre değişiminde komut CMD.HANDOVER_FAST s'de yumuşak adımla geçer (hedef ve eğim sınırı değişir: eskiden komut ~16° sıçrıyordu)
  startBlend(t) { if (this.blend) { this.join.start(t, this.blend); this.blend = 0; } }
  // yerel itki ivmesi → [gaz, yön]
  command(t, L, at) {
    const { stg } = this;
    return this.join.apply(t, Math.min(1.0, Math.max(stg.thr_min, (this.M.veh.mass() * norm(at)) / stg.T)), mtv(L.Rf, unit(at)), stg.thr_min);
  }
  legAccel(t, { p, v }) { const { pf, vf } = LEGS[this.leg]; return this.law(this.tf - (t - this.t0), p, v, pf, vf); }
  brake(t, L) {
    const a = this.legAccel(t, L);
    if (t - this.t0 >= this.tf) {
      this.law = zemLeg(); this.enter('APPROACH', t, TF_APPROACH);
      if (this.own) this.pick(t, ['APPROACH']);
      this.blend = CMD.HANDOVER_FAST;
    }
    return a;
  }
  approach(t, L) {
    const a = this.legAccel(t, L), son = t - this.t0 >= this.tf;
    // devralmadan sonra (own) araç kapıya kaçırarak varabilir ya da kapının altından başlayabilir: son iniş yasasının erişemeyeceği yerdeyse yeni evre seçilir
    if (this.own && son && this.retries < 4 && !this.reach(L)) { this.retries++; this.pick(t); this.blend = CMD.HANDOVER_FAST; }
    else if (son || (!this.own && L.p[2] <= GATE_LO.z + 0.0005)) { this.enter('TERMINAL', t); this.blend = CMD.HANDOVER_FAST; }
    return a;
  }
}

export class MissionZem {
  // ZEM/ZEV frenlemesinin tIgn'deki ilk itki yönü (itkisiz süzülüşle öngörülen durumdan): araç ateşlemeden önce buna döner
  brakeAim(tIgn) {
    const Q = this.coastCopy(this.P.s, tIgn), [rs, vs] = Q.seleno(), { p, v, g, Rf } = this.localState(tIgn, rs, vs);
    return mtv(Rf, unit(sub(zemAccel(p, v, G_HI, V_HI, TF_BRAKE), g)));
  }
  // devam: iniş ortasında devralma (elle uçuştan sonra ya da optimal plan bulunamayınca): evre süreleri çizelgeden değil, aracın o anki durumundan seçilir
  *descent(devam = false) {
    const P = this.P;
    this.drAxis = this.approachAxis();
    const G = new ZemGuide(this, devam);
    if (!this.nav) this.navStart();
    P.phase = 'PDI'; P.hMaxBurn = 0.2;
    if (!devam) this.log(`PDI ateşleme (irtifa ${fmt(norm(P.s.seleno()[0]) - this.site.r, 2)} km)`, 'PDI');
    this.tNext = null;
    yield* this.finalContact((Pp) => G.control(Pp));
  }
}
