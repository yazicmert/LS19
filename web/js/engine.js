// LS19 fizik motoru — rocsim_mission_engine.py'nin JavaScript karşılığı (N-cisim çerçevesi ve değişken kütleli itki eklendi)
// Birimler: km, s, kg. Zaman: TDB saniye (JD0 = 2026-10-01 00:00 TDB'den). Çerçeve: ICRF.
// Kuvvetler: merkez cisim (Dünya/Ay) + Dünya J2 (presesyonlu kutup) + Ay çekim alanı (GRAIL GRGM1200A, varsayılan 60. derece; PA çerçevesi; moongrav.js)
//            + Ay/Dünya/Güneş (ve canlı efemeriste gezegenler) üçüncü cisim çekimi (DE440 konumları) + sonlu itki.
// Çerçeve ('central'):
//   'E' Dünya merkezli, 'M' Ay merkezli (Ay'ın etki küresine girince/çıkınca durum kesin dönüşümle değişir) — iki merkez cisimli (patched) çerçeve.
//   'N' N-cisim: tek eylemsiz çerçeve (Dünya merkezli, ICRF eksenli), etki küresi geçişi YOK. Dünya, Ay, Güneş (+gezegenler) araca her an birlikte
//       çeker; Dünya J2 her yerde, Ay figürü (küresel harmonikler) Ay'ın MOON_FIG_RANGE yakınında uygulanır. Üçüncü cisimler dolaylı terimiyle (Dünya'nın ivmesi) alınır,
//       yani uzay aracının barisentrik hareket denklemiyle eşdeğerdir (bağımsız barisentrik entegrasyonla ≤ 1 m uyum: test/test_nbody.js).
// Sonlu itki: itki ivmesi her DOPRI aşamasında o aşamanın kütlesiyle (m₀ − ṁ·Δt) hesaplanır; böylece uygulanan Δv roket denklemine uyar.
// Entegratör: Dormand–Prince 5(4), uyarlamalı adım.
// Yönelim (isteğe bağlı): Propagator'a bir Attitude (attitude.js, kinematik: hız sınırlı) ya da Dyn6 (attctl.js, 6-DOF: rijit cisim + RCS/TVC) verilirse itki komuta doğru dönen GERÇEK itki ekseni boyunca
// uygulanır; yoksa itki yönü komutla birebir (eski davranış). Dyn6'da dönme Euler denklemleriyle, her denetim periyodunda (itkili ya da dönerken ≤ 0,05–0,1 s) ilerler; ötelemeyi bu dosyanın DOPRI5'i taşır.
// Parçalar: engineeph.js (sabitler, efemeris, çerçeveler, zaman), engineforce.js (kuvvetler), enginestate.js (araç, durum), engineburn.js (itki), engineturn.js (yönelim).
import { add, sub, scale, dot, cross, norm, unit, mv, mtv, mm, mT } from './vec3.js';
import { DP_A, DP_C, DP_B5, DP_B4 } from './dopri.js';
import { moonPos, moonIcrfToPa, getProvider } from './engineeph.js';
import { MOON_FIG_RANGE, accel } from './engineforce.js';
import { dummyVehicle } from './enginestate.js';
import { Burn } from './engineburn.js';
import { turnFor } from './engineturn.js';
export { add, sub, scale, dot, cross, norm, unit, mv, mtv, mm, mT };
export * from './engineeph.js';
export { OPTS, accel, accelBreakdown } from './engineforce.js';
export * from './enginestate.js';
export { ENG_DT, profMean } from './engineburn.js';
export { attParams } from './engineturn.js';

// ------------------------------------------------------------------ DOPRI5
const TOL = { ATOL_R: 1e-5, ATOL_V: 1e-8, RTOL: 1e-12 };
// bu adımdan kısa DOPRI adımlarında Ay çekimi alçak yörüngede (≤ 200 km) ızgaradan aradeğerlenir (moongrav.js: yakışlar 0,05 s adımla)
const FINE_H = 2.0;
const mabs = (a) => Math.max(Math.abs(a[0]), Math.abs(a[1]), Math.abs(a[2]));

// aşamanın itki ivmesi: thrust null | [ax, ay, az] (sabit, km/s²) | { u, T, m, mdot } (birim yön, itki kN, adım başı kütle kg, kütle akışı kg/s):
// üçüncüsünde i. aşamanın kütlesiyle (m − ṁ·Cᵢ·h) hesaplanır
function stageThrust(thrust, i, h) {
  if (!thrust || Array.isArray(thrust)) return thrust;
  const { u, T, m, mdot } = thrust, k = T / (m - mdot * DP_C[i] * h);
  return [u[0] * k, u[1] * k, u[2] * k];
}
// Ay'ın dönüşü (ICRF → PA) adım ortasında bir kez hesaplanır; figürün uygulanmadığı uzaklıkta null
function moonRotation({ t, r, central }, h) {
  if (central === 'E') return null;
  if (central === 'N') { const s = sub(r, moonPos(t)); if (!(dot(s, s) < MOON_FIG_RANGE * MOON_FIG_RANGE)) return null; }
  return moonIcrfToPa(t + h / 2);
}
// x + Σ h·aⱼ·kⱼ
function combine(x, k, a, h) {
  const y = x.slice();
  for (let j = 0; j < a.length; j++) {
    if (!a[j]) continue;
    const ha = h * a[j], kj = k[j];
    y[0] += ha * kj[0]; y[1] += ha * kj[1]; y[2] += ha * kj[2];
  }
  return y;
}
// h boyunda bir Dormand–Prince adımı → [r, v, hata oranı (≤ 1 kabul)]
export function dopriStep({ t, r, v, central }, h, thrust) {
  const pole = central !== 'M' ? getProvider().pole(t) : null, Mpa = moonRotation({ t, r, central }, h), fine = h < FINE_H, kr = [], kv = [];
  for (let i = 0; i < 7; i++) {
    const vi = combine(v, kv, DP_A[i], h), ri = combine(r, kr, DP_A[i], h);
    kr.push(vi);
    kv.push(accel(t + DP_C[i] * h, ri, central, stageThrust(thrust, i, h), pole, Mpa, fine));
  }
  const r5 = combine(r, kr, DP_B5, h), v5 = combine(v, kv, DP_B5, h), r4 = combine(r, kr, DP_B4, h), v4 = combine(v, kv, DP_B4, h);
  const scR = TOL.ATOL_R + TOL.RTOL * Math.max(mabs(r), mabs(r5)), scV = TOL.ATOL_V + TOL.RTOL * Math.max(mabs(v), mabs(v5));
  return [r5, v5, Math.max(mabs(sub(r5, r4)) / scR, mabs(sub(v5, v4)) / scV)];
}

// ------------------------------------------------------------------ yayınım
export class Propagator {
  // opts.nbody: durumu N-cisim çerçevesine ('N') alır; etki küresi geçişi yapılmaz
  constructor(state, vehicle, hMaxCoast = 900.0, hMaxBurn = 1.0, opts = {}) {
    this.nbody = !!opts.nbody;
    this.s = this.nbody ? state.toFrame('N') : state; this.veh = vehicle; this.h = 10.0;
    this.hMaxCoast = hMaxCoast; this.hMaxBurn = hMaxBurn;
    this.phase = ''; this.dvUsed = 0.0;
    this.tLimit = Infinity;          // canlı modda ekran saatinin ötesine geçme
    this.lastThr = 0; this.lastU = [0, 0, 0];
    this.onStep = null;              // (P, h, thr, u) geri çağrısı (kayıt için)
    this.att = null;                 // Attitude (attitude.js) ya da null: yoksa itki yönü komutla birebir
    this.attCmd = null;              // (P) -> birim yön | null: itkisiz süzülürken yönelim komutu (itkili adımda komut kumandanın yönüdür)
    this.lastQ = null;               // son adımdan sonraki yönelim kuaterniyonu [x, y, z, w] (gövde → ICRF)
    this.lastCmd = null; this.lastTheta = 0;
    this.attAim = false;             // true: yakış öncesi hizalama (itki vektörü hedefe baksın: kırpma gimbali ve itki sapması hesaba katılır)
    this.attFast = false;            // true: yönelim denetleyicisi çevik (azami dönme hızı wMax; elle uçuş); false: seyir dönme hızı sınırı (hizalama)
    this.eng = { on: false, t: 0, thr: 0, fCut: 1, u: null };   // motor geçici rejimi (st.eng varsa): on ateşlemede, t MES ya da MECO anı, kuyrukta gaz/yön/kesmedeki oran
    this.aux = null;                 // yardımcı itki (hidrazin yerleştirme / CCAM iticileri): { T (kN), isp (s) } gövde +z ekseni boyunca; yakıtı kademenin kuru kütlesinden (RCS gibi)
  }
  // yardımcı itki ekseni (gövde +z; yönelim yoksa son itki yönü ya da hız yönü)
  auxAxis() { return this.att ? this.att.axis() : unit(norm(this.lastU) > 0 ? this.lastU : this.s.v); }
  // adımın komutu: gaz, itki yönü ve yönelim komutu; source: aynı komutu o anki durumdan yeniden hesaplar (yoksa null)
  command(control) {
    const c = control ? control(this) : null;
    if (c) return { thr: c[0], u: c[1], cmd: c[1], source: () => { const son = control(this); return son && son[1]; } };
    const source = () => (this.att && this.attCmd ? this.attCmd(this) : null);
    return { thr: 0, u: [0, 0, 0], cmd: source(), source };
  }
  // control(P) -> [throttle, u] ya da null. u (birim yön) itki YÖNÜ KOMUTUdur; yönelim varsa gerçek itki ekseni komuta hız sınırlı döner.
  // throttle = 0 ile verilen [0, u] itkisiz yönelim komutudur.
  step(hReq, control = null) {
    const { s } = this, t0 = s.t, C = this.command(control), B = new Burn(this, C.thr, C.u), D = turnFor(this, C, B, hReq);
    let h = B.limitFuel(Math.sign(hReq) * Math.min(Math.abs(hReq), B.hMax, D.hMax, Math.abs(this.h))), r5, v5, err;
    for (;;) {
      const ux = D.axis(h);
      [r5, v5, err] = dopriStep(s, h, B.force(h, ux));
      if (err <= 1.0) break;
      h *= Math.max(0.2, 0.9 * err ** -0.2);
    }
    s.r = r5; s.v = v5; s.t += h;
    B.commit(h);
    D.commit(h, t0);
    const u = B.Te > 0 ? D.mid(B.u) : B.u;                             // itkili adımda GERÇEK itki ekseni
    B.commitEngine(u);
    this.h = Math.min(Math.abs(h) * (err < 1e-10 ? 5.0 : Math.min(5.0, 0.9 * err ** -0.2)), this.hMaxCoast);
    if (this.att) this.lastQ = this.att.q;
    this.lastCmd = D.cmd; this.lastTheta = D.theta;                    // komut ve adım başındaki yönelim hatası (rad; yönelim yoksa 0)
    this.lastThr = B.Te > 0 ? B.thr : 0; this.lastU = u;
    s.switchIfNeeded();
    if (this.onStep) this.onStep(this, h, this.lastThr, B.u);
    return h;
  }
  runUntil(tEnd, control = null, stop = null) {          // canlı olmayan (hesap) kullanım
    const sign = tEnd >= this.s.t ? 1 : -1;
    while (sign * (tEnd - this.s.t) > 1e-9) {
      if (stop && stop(this)) return true;
      this.step(sign * Math.min(Math.abs(tEnd - this.s.t), 1e9), control);
    }
    return false;
  }
}

// s0'dan en yakın perijeye süre (s; geçtiyse negatif): r·v = 0 kökü, tam kuvvet modeliyle Newton (s0 perijeye ~ çeyrek turdan yakın olmalı)
export function timeToPerigee(s0, hMax = 60.0) {
  const Q = new Propagator(s0.copy(), dummyVehicle(), hMax), t0 = Q.s.t;
  for (let i = 0; i < 40; i++) {
    const r = Q.s.r, v = Q.s.v, a = accel(Q.s.t, r, Q.s.central), rv = dot(r, v);
    const dt = Math.max(-600, Math.min(600, -rv / (dot(v, v) + dot(r, a))));
    if (Math.abs(dt) < 1e-6) break;
    Q.runUntil(Q.s.t + dt);
  }
  return Q.s.t - t0;
}
