// Bir adımın yönelimi (engine.js'ten ayrıldı): yönelimsiz, kinematik (attitude.js) ve 6-DOF (attctl.js Dyn6). Üçü de aynı arayüzdedir:
//   hMax    bu dönme için en uzun adım
//   axis(h) h boyundaki adımda gerçek itki ekseni (saf: adım küçülürse yeniden çağrılır)
//   mid(u)  kabul edilen adımın itki ekseni; komutla birebirse u
//   commit(h, t0) kabul edilen adımın sonundaki yönelim
import { sub, norm } from './vec3.js';
import { MU_E, MU_M, moonPos } from './engineeph.js';
import { MOON_ZONE } from './enginestate.js';
import { attStep, D2R } from './attitude.js';
import { massProps } from './rigidbody.js';

// Yönelim ayarları: azami açısal hız (°/s) kademede 'slew' olarak verilebilir; verilmezse büyük itkılı (≥ 50 kN) üst kademe yavaş, iniş aracı sınıfı hızlı döner.
// tau: komuta yaklaşırken üstel yavaşlama (s); snap: bu açı içindeki komut tam izlenir (°); fine: bundan büyük bir dönme sürerken adım H_SLEW ile sınırlanır (kare kare örnekleme)
const ATT = { RATE_HEAVY: 2.0, RATE_LIGHT: 15.0, TAU: 0.8, SNAP_DEG: 0.5, FINE_DEG: 10.0, H_SLEW: 1.0 };
export const attParams = (st) => ({ rate: (st.slew != null ? st.slew : st.T >= 50 ? ATT.RATE_HEAVY : ATT.RATE_LIGHT) * D2R, tau: ATT.TAU, snap: ATT.SNAP_DEG * D2R });
const FAST_PHASES = new Set(['PDI', 'YAKLASMA', 'SON_INIS', 'INDI']);          // motorlu iniş: yönelim çevik

class NoTurn {
  constructor(u, cmd) { this.u = u; this.cmd = cmd; this.theta = 0; this.hMax = Infinity; }
  axis() { return this.u; }
  mid(u) { return u; }
  commit() {}
}

// hız sınırlı dönme: açısal hız ve komuta yaklaşırken yavaşlama (attStep)
class KinTurn {
  constructor(att, cmd, st) {
    this.att = att; this.cmd = cmd; this.par = attParams(st);
    this.hMax = att.angleTo(cmd) > ATT.FINE_DEG * D2R ? ATT.H_SLEW : Infinity;          // büyük bir dönme sürerken kare kare örnekle
  }
  get theta() { return this.A.theta; }
  axis(h) { this.A = attStep(this.att.q, this.cmd, Math.abs(h), this.par); return this.A.mid; }
  mid() { return this.A.mid; }
  commit() { this.att.q = this.A.q; }
}

// 6-DOF: denetleyici planı → (dönen yönelim için) aktüatör + RK4 dönme integrasyonu; itki gerçek (gimbal sapmalı) eksen boyuncadır.
// İtkili ya da yönelim hatalıyken adım ≤ denetim periyodu (kademe: 0,05–0,1 s), itkisiz ve komuta oturmuşken yarı-durağan tutma (hold): adım serbest (günlerce süzülme).
class DynTurn {
  // komut C.cmd yoksa mevcut yönelim korunur; C.source(): adım sonundaki komut (yeni durumla)
  constructor(P, C, B, hReq) {
    const D = P.att, { veh } = P, st = B.st, mp = massProps(veh.stages, veh.k), { ctl, rcs } = mp.sp;
    this.D = D; this.P = P; this.st = st; this.cmd = C.cmd || D.axis(); this.source = C.source; this.R = null;
    // denetleyicinin gördüğü itki: geçici rejimde ilk denetim periyodunun ortalaması
    this.plan = D.plan({ cmd: this.cmd, t: P.s.t, T: B.meanT(Math.min(ctl.dt, hReq)), Tmax: st.T, mp, rcsLeft: Math.max(0, rcs.prop - (st.rcsUsed || 0)),
      fast: P.attFast || FAST_PHASES.has(P.phase), aim: P.attAim });
    this.theta = this.plan.th;
    this.hMax = this.plan.hold ? Infinity : this.plan.free ? 10.0 : ctl.dt;
    this.ctx = this.plan.hold ? null : { gg: this.gravityGradient() };
  }
  // gravite gradyanı: baskın cisme göre konum
  gravityGradient() {
    const { s } = this.P, rg = s.geo()[0], rr = sub(rg, moonPos(s.t)), near = norm(rr) < MOON_ZONE, rv = near ? rr : rg, rn = norm(rv);
    return { rhat: [rv[0] / rn, rv[1] / rn, rv[2] / rn], k3: 3 * (near ? MU_M : MU_E) / (rn * rn * rn) };
  }
  axis(h) {
    if (this.plan.hold) return this.D.axis();
    this.R = this.D.integrate(this.plan, h, this.ctx);
    return this.R.u;
  }
  mid(u) { return this.R ? this.R.u : u; }
  commit(h, t0) {
    if (this.plan.hold) this.D.holdCommit(this.plan, this.source() || this.cmd, h, this.P.s.t);          // yarı-durağan tutma adım sonundaki komuta oturur
    else this.D.commit(this.R, this.plan, this.st, h, t0);
  }
}

// adımın yönelimi. C: { cmd, source } komut, B: adımın itkisi (Burn)
export function turnFor(P, C, B, hReq) {
  if (P.att && P.att.dynamic && hReq > 0) return new DynTurn(P, C, B, hReq);
  return P.att && C.cmd ? new KinTurn(P.att, C.cmd, B.st) : new NoTurn(B.u, C.cmd);
}
