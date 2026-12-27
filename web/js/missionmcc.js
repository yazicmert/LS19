// Görev otopilotu: rota düzeltmeleri (mission.js'ten ayrıldı; Mission'a karıştırılır): başvuru yörüngesi, hedefleme (Newton) ve yakış.
import * as E from './engine.js';
import { ATT_LEAD } from './missionatt.js';
import { burnTime, solve3, cosNu, hyperTime } from './missionmath.js';
import { fmt } from './format.js';
const { add, sub, scale, dot, cross, norm, unit, mtv } = E;

const TOL = 0.05;                                          // hedefleme bu kalıntıda biter
// Yakın geçiş ölçüleri: periselen yarıçapı (km), düzlem (×100), periselen anı (tP'ye göre, ×0,1 s)
function periTargets(rs, vs, t, eksen, tP) {
  const el = E.elements(rs, vs, E.MU_M), nu = Math.sign(dot(rs, vs) || 1) * Math.acos(cosNu(el, norm(rs)));
  return [el.rp, 100.0 * dot(unit(el.h), eksen), (t - hyperTime(el, nu) - tP) / 10.0];
}
// ileri farkla türev: J[i][k] = ∂F_i/∂dv_k
function jacobian(miss, dv, F) {
  const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], hh = 1e-5;
  for (let k = 0; k < 3; k++) {
    const d = dv.slice(); d[k] += hh;
    const Fk = miss(d);
    for (let i = 0; i < 3; i++) J[i][k] = (Fk[i] - F[i]) / hh;
  }
  return J;
}
// miss(dv) = 0'ı Newton ile çöz → [dv, F]. damped: geri izlemeli (backtracking), büyük bozulmalarda da yakınsasın
function newton(miss, dv, iters, damped) {
  let F = miss(dv);
  for (let it = 0; it < iters; it++) {
    if (!F.every(Number.isFinite)) { F = [1e9, 0, 0]; break; }
    if (norm(F) < TOL) break;
    let step = solve3(jacobian(miss, dv, F), F).map((x) => -x);
    const sn = norm(step);
    if (sn > 0.05) step = scale(step, 0.05 / sn);
    let lam = 1.0, dvN = add(dv, step), FN = miss(dvN);
    while (damped && (!FN.every(Number.isFinite) || norm(FN) > norm(F)) && lam > 1 / 64) {
      lam /= 2; dvN = add(dv, scale(step, lam)); FN = miss(dvN);
    }
    dv = dvN; F = FN;
  }
  return [dv, F];
}

export class MissionMcc {
  referenceTrajectory() {
    const { ARRIVAL } = this.D;
    if (ARRIVAL.vP) return new E.State(ARRIVAL.t_P, ARRIVAL.rP, ARRIVAL.vP, 'M');
    const tL = this.D.t_L, s = scale(this.site.icrf(tL), 1 / this.site.r);
    const zp = mtv(E.moonIcrfToMe(tL), [0, 0, 1]);
    const n0 = unit(sub(zp, scale(s, dot(zp, s)))), b = ARRIVAL.beta * Math.PI / 180;
    const n = add(scale(n0, Math.cos(b)), scale(cross(s, n0), Math.sin(b))), h = scale(n, -1);
    const rP = ARRIVAL.rP;
    return new E.State(ARRIVAL.t_P, rP, scale(unit(cross(h, unit(rP))), ARRIVAL.vp), 'M');
  }
  // başvuru yörüngesinin t anındaki yer merkezli durumu
  refAt(ref, t) { const Q = new E.Propagator(ref.copy(), E.dummyVehicle(), 1800.0); Q.runUntil(t); return Q.s.geo(); }

  // st durumundan dv yakışını uçmuş kopya yayınım
  flyBurn(st, veh, dv) {
    const Q = this.prop(st.copy(), veh, 1800.0, 0.5);
    const dvm = norm(dv);
    if (dvm > 1e-9) { const tb = burnTime(veh, dvm), u = scale(dv, 1 / dvm); Q.runUntil(st.t + tb, () => [1.0, u]); }
    return Q;
  }

  // Rota düzeltmesi: hedefleme, ateşlemedeki (tBurn) ÖNGÖRÜLEN durumdan ATT_LEAD s önce yapılır; araç yakış yönüne önceden döner ve tam tBurn'de ateşlenir
  // (itkisiz süzülme deterministiktir: öngörülen ve gerçek durum cm düzeyinde aynıdır). Elle müdahale/bozulma durumu değiştirdiyse ateşlemede yeniden hedeflenir.
  // tTarget, ref(t) → [r, v]: hedef an ve başvuru yörüngesi (yer merkezli) · mode: 'pos' konum, 'peri' yakın geçiş · minDv (m/s): altındaki düzeltme yakılmaz · coast: süzülme
  // evresinin adı · dv0: başlangıç tahmini
  *mcc({ name, tBurn, tTarget, ref, mode = 'pos', minDv = 0, coast = 'SUZULME', dv0 = null }) {
    const P = this.P, lead = this.attitude ? ATT_LEAD : 0;
    P.phase = coast; this.tNext = tBurn;
    yield* this.until(tBurn - lead);
    if (P.s.t > tTarget - 600) return;                  // hedef anı geçmiş (elle uçuştan sonra)
    const hedef = this.mccTarget(mode, ref, tTarget), solve = (s) => () => this.mccSolve(s, hedef, dv0), msg = `${name} hedefleniyor…`;
    const early = lead > 0 && P.s.t < tBurn - 1e-6;      // ateşlemeden önce hedefle ve hizalan
    const sPred = early ? this.coastCopy(P.s, tBurn) : P.s;
    let [dv, F] = yield* this.compute(msg, solve(sPred));
    const gerekmez = () => minDv > 0 && norm(dv) * 1000 < minDv;
    if (early) {
      if (norm(dv) > 1e-6 && !gerekmez()) { const u0 = scale(dv, 1 / norm(dv)); this.attMode = () => u0; }       // yakış yönüne dön, tBurn'e kadar süzül; gerekmeyecek yakış için dönülmez
      yield* this.until(tBurn);
      const sapti = norm(sub(P.s.r, sPred.r)) > 1e-3 || norm(sub(P.s.v, sPred.v)) > 1e-6;
      if (sapti) [dv, F] = yield* this.compute(msg, solve(P.s));               // durum öngörüden sapmış (bozulma, elle uçuş): ateşlemede yeniden hedefle
    }
    if (gerekmez()) { this.attMode = null; this.log(`${name} gerekmedi (Δv ${fmt(norm(dv) * 1000, 3)} m/s)`, name + '_SKIP'); P.phase = coast; return; }
    yield* this.mccBurn(name, dv, F, mode);
    P.phase = coast;
  }
  *mccBurn(name, dv, F, mode) {
    const P = this.P, dvm = norm(dv);
    P.phase = name;
    const fx = norm(F) > 1 && mode === 'peri' ? ` (rp ${fmt(F[0], 1)} km, düzlem ${fmt(F[1] / 100, 3)}, t_peri ${fmt(F[2] * 10, 0)} s)` : '';
    this.log(`${name}: Δv=${fmt(dvm * 1000, 2)} m/s, kalan hedef hatası ${fmt(norm(F), 4)}${fx}`, name, { dvm: dvm * 1000 });
    if (dvm > 1e-6) {
      const u = scale(dv, 1 / dvm); P.hMaxBurn = 0.5;
      yield* this.burn(name, P.s.t + burnTime(this.veh, dvm), () => [1.0, u], null, dvm);
    }
    this.attMode = null;
  }
  // Hedef ölçüleri. Düzlem ölçüsü yörünge normalinin 'eksen'deki bileşenidir. Ay kutbu (eğim) yetmez: aynı eğimde iki düzlem vardır ve birbirine yakınsa çözüm ötekine
  // kayıyordu (2028-04-26 fırlatması: iniş yeri düzlemin 180 km yanında kaldı, araç çarptı). Eksen başvuru düzleminde hıza diktir: düzlemin hız çevresinde dönüşünü tek anlamlı ölçer
  mccTarget(mode, ref, t) {
    const [r, v] = ref(t);
    if (mode !== 'peri') return { mode, t, r };
    const { t_P } = this.D.ARRIVAL, rs = sub(r, E.moonPos(t)), vs = sub(v, E.moonVel(t));
    const eksen = this.compat ? mtv(E.moonIcrfToMe(t_P), [0, 0, 1]) : unit(cross(vs, cross(rs, vs)));
    const olc = (a, b) => periTargets(a, b, t, eksen, t_P);
    return { mode, t, r, olc, T0: olc(rs, vs) };
  }
  // sStart: yakışın başladığı durum → [dv, F]. Python uyumunda sönümsüz Newton, 12 yineleme
  mccSolve(sStart, { mode, t, r, olc, T0 }, dv0) {
    const end = (dv) => { const Q = this.flyBurn(sStart, this.veh.clone(), dv); Q.runUntil(t); return Q.s; };
    const miss = { pos: (dv) => sub(end(dv).geo()[0], r), peri: (dv) => sub(olc(...end(dv).seleno()), T0) };
    const ilk = newton(miss[mode], dv0 ? dv0.slice() : [0, 0, 0], this.compat ? 12 : 30, !this.compat);
    if (this.compat || mode !== 'peri' || norm(ilk[1]) < TOL) return ilk;
    // büyük sapma: önce iyi koşullu konum hedeflemesi, sonra periselen hedeflemesi
    const [dvP] = newton(miss.pos, [0, 0, 0], 30, true), son = newton(miss.peri, dvP, 30, true);
    return norm(son[1]) < norm(ilk[1]) ? son : ilk;
  }
}
