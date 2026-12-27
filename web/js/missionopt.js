// Görev otopilotu: yakıt-optimal iniş (mission.js'ten ayrıldı; çözücü pdg.js). PDI'da yakıt-optimal plan (kayıpsız dışbükeyleştirme + SOCP), planı uygula, her
// OPT.REPLAN s'de (son dakikada 4 s) sıcak başlangıçlı yeniden çöz; plan, iniş yerinin GATE_H irtifalı kapısına biter, ardından son iniş yasası temas edene dek sürer.
// Plan Ay merkezli eylemsiz çerçevede (ICRF eksenleri), SI birimlerindedir. Çözüm bulunamazsa ZEM/ZEV güdümüne dönülür (missionzem.js).
// Kumanda: düğümlerdeki ivme vektörü u → itki = m·|u| (gerçek kütleyle), tam itkıya ve en küçük kısmaya kırpılır. Dengeli güdümde itki vektörü sürekli tutulur (görüntü ve
// aktüatörler için; fizik aynı): düğümler arası doğrusal ara değer (FOH), yeni planın ilk düğümü önceki komuttan kesintisiz bağlanır (JOIN), plandan son iniş yasasına
// geçişte CMD.HANDOVER saniyelik yumuşak adım.
import * as E from './engine.js';
import { vAngle } from './attitude.js';
import { solvePDG, replanPDG, controlAt, controlAtSmooth } from './pdg.js';
import { CMD, OPT_DESCENT } from './missiondata.js';
import { Join, blendVec, terminalAccel, terminalReach } from './descentlaw.js';
import { fmt } from './format.js';
const { add, sub, scale, cross, norm, unit, mtv } = E;

const AIM_LEAD = 6;                                 // s: erişilemeyen iniş yerinde nişan, yatay hızın bu süredeki yolu kadar önde (durma yolu)
const G0M = E.G0 * 1e3, MU = E.MU_M * 1e9;               // SI
const cosDeg = (deg) => Math.cos(deg * Math.PI / 180), clamp01 = (x) => Math.min(1, Math.max(0, x)), smoothstep = (x) => x * x * (3 - 2 * x);
const moonG = (r) => { const n = Math.hypot(r[0], r[1], r[2]), k = -MU / (n * n * n); return [r[0] * k, r[1] * k, r[2] * k]; };
const cone = (deg, tail) => (deg ? { cosTheta: cosDeg(deg), tail } : undefined);

class OptGuide {
  constructor(M) {
    this.M = M; this.stg = M.veh.active;
    this.O = { ...OPT_DESCENT, ...OPT_DESCENT.PRESETS[M.landing] }; this.O.VD_GATE = 1.0 + 0.07 * this.O.GATE_H;
    this.smooth = !!this.O.CONE;                                              // yumuşak itki yönü (FOH, kesintisiz plan geçişi): yalnız işaretleme koni çizelgeli (dengeli) güdümde; son iniş yasasına devir (CMD.HANDOVER) tüm güdümlerde yumuşak
    this.mode = 'PDG'; this.take = M.takeover; this.fails = 0; this.solves = 0;
    this.aim = [0, 0]; this.tAim = -Infinity; this.aimLog = false;            // iniş yerine göre nişan (km)
    this.lastU = null;                                                        // en son uygulanan itki ivmesi vektörü (m/s²): yeni plana kesintisiz geçiş için
    this.prev = null;                                                         // önceki plan komutunun yönü ve anı
    this.join = new Join(); this.blend = 0;                                   // plandan son iniş yasasına geçişte yumuşak adım
  }

  // ---------------------------------------------------------------- plan
  problem() {
    const { M, O, stg } = this, [rs, vs] = M.navSel(), m = M.veh.mass(), t0 = M.P.s.t;
    return { r0: scale(rs, 1000), v0: scale(vs, 1000), m0: m, mDry: m - stg.prop + O.RESERVE, rho1: stg.thr_min * stg.T * 1000, rho2: O.THR_MARGIN * stg.T * 1000, alpha: 1 / (stg.isp * G0M),
      gfun: moonG, surfaceR: M.site.r * 1000, floorMargin: 0, soft: O.SOFT,
      point: O.CONE ? { sched: O.CONE.map(([tgo, deg]) => [tgo, cosDeg(deg)]) } : cone(O.POINT_DEG, O.POINT_TAIL),
      point2: O.CONE ? undefined : cone(O.END_DEG, O.END_TAIL),
      funnel: { vd0: O.VD_GATE, kd: O.KD, vh0: O.VH0, kh: O.KH, tail: O.FUNNEL_TAIL },
      target: (tf) => this.gateState(t0 + tf) };
  }
  // t anında kapının (iniş yerinin GATE_H üstü) durumu
  gateState(t) {
    const { M, O } = this, s = M.site.icrf(t), up = unit(s), rf = add(scale(s, 1000), scale(up, O.GATE_H)), vsite = cross(E.omegaMoon(t), rf);
    return { rf, vf: sub(vsite, scale(up, O.VD_GATE)), up, vsite };
  }
  solve(o = {}) { return solvePDG(this.problem(), { Nfinal: this.O.N, ...o }); }
  setPlan(sol, join) { this.plan = { t0: this.M.P.s.t, sol, join }; if (this.info) this.info.plan = this.plan; this.fails = 0; }
  tEnd() { return this.plan.t0 + this.plan.sol.tf; }
  // ilk plan (PDI); döner: bulundu mu
  *start() {
    const { M, stg } = this, P = M.P, R = yield* M.compute('İniş yörüngesi hesaplanıyor…', () => this.solve());
    if (!R.ok) { M.log(`Optimal iniş planı bulunamadı (${R.why}): ZEM/ZEV güdümü`, 'PLAN_FAIL'); return false; }
    M.drAxis = M.approachAxis();
    this.setPlan(R.sol);
    this.info = M.descentInfo = { tf: R.tf, fuel: R.fuel, calls: R.calls, planMs: R.ms, replans: 0, fails: 0, replanMs: 0, violMax: R.sol.violMax ?? 0, gateT: null, plan: this.plan };
    P.phase = 'PDI'; P.hMaxBurn = 0.2;
    M.log(`PDI ateşleme (irtifa ${fmt(norm(P.s.seleno()[0]) - M.site.r, 2)} km)`, 'PDI');
    M.log(`Optimal iniş planı (SOCP): ${fmt(R.tf, 0)} s, ~${fmt(R.fuel, 0)} kg yakıt (Δv ${fmt(stg.isp * G0M * Math.log(M.veh.mass() / R.sol.m[R.sol.N]), 0)} m/s), ${R.calls} çözüm / ${R.ms} ms`, 'PLAN', { fuel: R.fuel, tf: R.tf });
    M.tNext = null;
    return true;
  }

  // ---------------------------------------------------------------- kumanda
  control(Pp) {
    this.M.navTick(); this.M.callouts();
    return this.mode === 'PDG' ? this.planCommand(Pp) : this.finalCommand(Pp);
  }
  thrust(T) { return Math.min(1.0, Math.max(this.stg.thr_min, T / this.stg.T)); }         // kN → gaz
  planCommand(Pp) {
    const { M, plan, smooth } = this, t = Pp.s.t - plan.t0, c = (smooth && CMD.FOH ? controlAtSmooth : controlAt)(plan.sol, t, plan.join ? 1 : 0);
    const u = this.lastU = plan.join && c.k === 0 && plan.sol.N > 1 ? this.joinedAccel(t) : c.u;
    Pp.phase = this.alt() > 3.0 ? 'PDI' : 'YAKLASMA';
    const thr = this.thrust((M.veh.mass() * norm(u)) / 1000);                 // kg·m/s² = N → kN
    const dir = smooth ? this.preTurn(Pp, unit(u)) : this.slowTurn(Pp, unit(u), thr);
    this.prev = { dir, t: Pp.s.t };
    this.join.last = scale(dir, thr);
    return [thr, dir];
  }
  // Yeni planın ilk düğümü önceki planın izlediği değeri düzeltir ve sıçrayabilir (bir düğüm süresince, ~15°); ilk aralıkta komutun yönü önceki komuttan (ja) ikinci
  // düğüme (jb) küresel ara değerle döner, ikinci aralığın ilk yarısında düğüm 1'de kalır. Büyüklük iki parçalı doğrusaldır: orta değer, aralık ortalaması planın
  // |u₀|'ı olacak biçimde seçilir (¼|ja| + ½mc + ¼|jb| = |u₀|). Doğrudan |ja| → |jb| geçişi u₀'ı yok sayıyordu; plan u₀'da gaz basamağındaysa (tam itki ↔ en küçük gaz)
  // aralığın itkisi 20+ m/s şaşıyor, kapıya hunideki ~9 m/s yerine 14–16 m/s alçalışla varılıyor ve kalan yakıt küçük bozulmalara (ör. Ay çekim alanının derecesi)
  // ±15 kg duyarlı oluyordu. Yön düzeltilmez: açık gazdan gelir, yönü değiştirmek dönme yükünü artırır (test/test_dynamics6)
  joinedAccel(t) {
    const { join: ja, sol } = this.plan, jb = sol.u[1], na = norm(ja), nb = norm(jb), x = clamp01(t / sol.dt);
    const mc = Math.max(0, 2 * norm(sol.u[0]) - 0.5 * (na + nb)), d = blendVec(ja, jb, x), nd = norm(d);
    const m = x < 0.5 ? na + (mc - na) * 2 * x : mc + (nb - mc) * (2 * x - 1);
    return nd > 1e-12 ? scale(d, m / nd) : d;
  }
  // serbest güdüm (ZOH, işaretleme sınırı yok): en küçük gazda planın itki yönü düğümden düğüme ~40° dönebilir (itki istenenden fazla, yön önemsizleşir);
  // en küçük gazdayken komut yönü CMD.MINTHR_RATE °/s ile sınırlanır (dönme zaten ≤ 15°/s; gazın üstünde plan aynen uygulanır)
  slowTurn(Pp, dir, thr) {
    const { prev } = this;
    if (!prev || thr > this.stg.thr_min + 1e-9) return dir;
    const th = vAngle(prev.dir, dir), mx = CMD.MINTHR_RATE * Math.PI / 180 * Math.max(0, Pp.s.t - prev.t);
    return th > mx ? unit(blendVec(prev.dir, dir, mx / th)) : dir;
  }
  // ön geçiş (dengeli): kapıya CMD.PRE s kala itki YÖNÜ son iniş yasasının yönüne smoothstep ile döner, büyüklük planda kalır. Plan kapıya koninin
  // kenarında (~19° eğik) varır, son iniş yasası ise dikeye yakın (2–4°) ister; dönüş kapıda en küçük gaza yakın itkiyle (TVC yetkisi az) yapılınca
  // eksen hatası 13°'ye, |ω| 8°/s'ye çıkıyordu. Kapıya kalan süre: plan süresi ile irtifa/alçalış hızının küçüğü.
  preTurn(Pp, dir) {
    if (!(CMD.PRE > 0)) return dir;
    const { M, stg } = this, L = M.localNav(Pp.s.t), ga = this.alt() * 1000 - this.O.GATE_H;
    const tg = Math.min(this.tEnd() - Pp.s.t, ga > 0 ? ga / Math.max(1, -L.v[2] * 1000) : 0);
    if (tg >= CMD.PRE) return dir;
    const at = terminalAccel(L.p, L.v, L.g, (stg.thr_min * stg.T) / M.veh.mass());
    return unit(blendVec(dir, mtv(L.Rf, unit(at)), smoothstep(clamp01(1 - tg / CMD.PRE))));
  }
  finalCommand(Pp) {
    const { M, stg, join } = this, { t } = Pp.s, L = M.localNav(t), full = stg.T / M.veh.mass();
    if (L.p[2] > 0.02 && !(t - this.tAim < 1)) { this.tAim = t; this.reAim(L, full); }
    const at = terminalAccel([L.p[0] - this.aim[0], L.p[1] - this.aim[1], L.p[2]], L.v, L.g, stg.thr_min * full);
    if (this.blend) { join.start(t, this.blend); this.blend = 0; }
    return join.apply(t, this.thrust(M.veh.mass() * norm(at)), mtv(L.Rf, unit(at)), stg.thr_min);
  }
  // seyrüsefer hatası plana geç yansıyınca (TRN'siz ~800 m) serbest plan kapıya hızlı ve yana kaymış varabilir: iniş yerini kovalayan yasa yere 10–16 m/s yatay hızla çarpıyordu.
  // İniş yeri bu durumdan erişilemiyorsa nişan, araca doğru en az kaydırılmış erişilebilir noktaya alınır (yatay hız önce söner)
  reAim({ p, v, g }, full) {
    const ok = (a) => terminalReach([p[0] - a[0], p[1] - a[1], p[2]], v, g, full, this.stg.thr_min);
    if (ok(this.aim)) return;
    const son = [p[0] + v[0] * AIM_LEAD, p[1] + v[1] * AIM_LEAD];
    let aim = son, lo = 0, hi = 1;
    for (let k = 0; k < 7; k++) {
      const m = 0.5 * (lo + hi), a = this.aim.map((x, i) => x + (son[i] - x) * m);
      if (ok(a)) { hi = m; aim = a; } else lo = m;
    }
    if (!this.aimLog) { this.aimLog = true; this.M.log(`İniş yerine bu hızla erişilemiyor: ${fmt(Math.hypot(aim[0], aim[1]) * 1000, 0)} m yanına iniliyor`, 'AIM'); }
    this.aim = aim;
  }

  // ---------------------------------------------------------------- durum ölçütleri
  alt() { return norm(this.M.navSel()[0]) - this.M.site.r; }                 // km: güdümün bildiği irtifa
  onGround() { return norm(this.M.P.s.seleno()[0]) - this.M.site.r <= 0.0; }          // gerçek irtifa
  atGate() { return this.alt() <= this.O.GATE_H / 1000 + 0.002; }
  low() { return this.alt() <= (2 * this.O.GATE_H) / 1000; }                  // son iniş yasasının işi: kapı ve hemen üstü
  taken() { return this.M.takeover !== this.take; }                          // otopilot elle uçuştan devraldı: araç artık planın yolunda değil
  reach() { const { p, v, g } = this.M.localNav(); return terminalReach(p, v, g, this.stg.T / this.M.veh.mass(), this.stg.thr_min); }

  // ---------------------------------------------------------------- uçuş: her adım true dönerse iniş bitti
  *fly() {
    for (;;) if (yield* (this.mode === 'PDG' ? this.planStep() : this.finalStep())) return;
  }
  // iniş ZEM/ZEV güdümüyle sürer
  *toZem(msg, key) { this.M.log(msg, key); yield* this.M.descent(true); return true; }
  toFinal() { this.mode = 'TERMINAL'; this.blend = this.smooth ? CMD.HANDOVER : 0; this.M.P.phase = 'SON_INIS'; }
  *planStep() {
    const { M, O } = this, P = M.P;
    // Plan geçersiz: devralma ya da süresi kapıdan yüksekte dolmuş plan (son iniş yasası kilometrelerce yukarıdan ve iniş yerinden uzaktan uçurmak için değildir)
    const stale = this.taken() || this.tEnd() - P.s.t <= 0.5;
    if (stale && !this.low()) return yield* this.rebuild();
    if (this.taken() && !this.reach()) return yield* this.toZem('Devralma son iniş yasasının erişemeyeceği yerde: ZEM/ZEV ile iniş yerinin üstüne', 'REPLAN');          // alçakta ama iniş yerinden uzakta ya da hızlı
    this.take = M.takeover;
    if (stale || this.atGate()) { this.passGate(); return false; }            // stale burada yalnız alçakta doğrudur: planın sonu ya da kapının hemen üstünde devralma
    const tEnd = this.tEnd(), dur = tEnd - P.s.t > 60 ? O.REPLAN : 4;
    const hit = yield* M.until(Math.min(P.s.t + dur, tEnd), (Pp) => this.control(Pp), () => this.onGround() || this.atGate() || this.taken());
    if (hit && this.onGround()) { M.touchdown(); return true; }
    if (hit || P.s.t >= tEnd - 1e-9 || tEnd - P.s.t <= 8) return false;
    return yield* this.refresh(tEnd - P.s.t);
  }
  passGate() {
    const { M } = this, { v } = M.localNav();
    this.toFinal(); this.info.gateT = M.P.s.t;
    M.log(`Son iniş kapısı: irtifa ${fmt(this.alt() * 1000, 0)} m, dikey hız ${fmt(v[2] * 1000, 1)} m/s, yatay ${fmt(Math.hypot(v[0], v[1]) * 1000, 1)} m/s`, 'GATE');
  }
  // o anki durumdan yeni plan; çözüm yoksa ZEM/ZEV
  *rebuild() {
    const { M, O, info } = this;
    if (this.taken() && !O.CONE && !O.END_DEG) { O.END_DEG = 40; O.END_TAIL = 15; }      // serbest güdüm: devralmadan sonraki kısa plan kapıya ~70° yatık varabiliyordu; son iniş yasası onu doğrulturken yana kayıyordu
    this.take = M.takeover; M.drAxis = M.approachAxis();
    const R = yield* M.compute('İniş yörüngesi yeniden hesaplanıyor…', () => (this.solves++ < 6 ? this.solve() : { ok: false, why: 'yeniden çözüm sınırı' }));
    if (!R.ok) return yield* this.toZem(`Optimal iniş planı yeniden kurulamadı (${R.why}): ZEM/ZEV güdümü`, 'PLAN_FAIL');
    this.setPlan(R.sol); this.prev = null; this.lastU = null; info.replans++; info.replanMs += R.ms;
    M.log(`İniş planı o anki durumdan yeniden kuruldu: ${fmt(R.tf, 0)} s, ~${fmt(R.fuel, 0)} kg yakıt`, 'REPLAN', { fuel: R.fuel, tf: R.tf });
    return false;
  }
  // süren planı sıcak başlangıçla yeniden çöz (left: planın sonuna kalan süre)
  *refresh(left) {
    const { M, O, info } = this;
    let q = replanPDG(this.problem(), this.plan, M.P.s.t, { N: Math.max(10, Math.min(O.N, Math.round(left / 0.6))), reg: O.REG });
    if (!q.ok && this.fails >= 1) q = this.solve({ tfGuess: Math.max(left, 20), tfSpan: 0.6 });   // art arda ikinci başarısızlık (elle uçuş, büyük bozulma): sıfırdan çöz
    if (q.ok) {
      this.setPlan(q.sol, this.smooth && CMD.JOIN ? this.lastU : null);
      info.replans++; info.replanMs += q.ms; info.violMax = Math.max(info.violMax, q.sol.violMax ?? 0);
      return false;
    }
    info.fails++; this.fails++;
    if (this.fails < 4) return false;
    if (!this.low()) return yield* this.toZem('Optimal iniş planı sürdürülemedi: ZEM/ZEV güdümüne geçildi', 'PLAN_FAIL');
    this.toFinal(); M.log('Optimal iniş planı sürdürülemedi: son iniş yasasına geçildi', 'PLAN_FAIL');
    return false;
  }
  *finalStep() {
    const lift = () => { if (!this.taken()) return false; if (!this.low() || !this.reach()) return true; this.take = this.M.takeover; return false; };
    if (yield* this.M.finalContact((Pp) => this.control(Pp), lift)) return true;
    this.mode = 'PDG';                                                        // son inişte elle yükseltilip geri verildi: yeni plan
    return false;
  }
}

export class MissionOpt {
  *descentOptimal() {
    const G = new OptGuide(this);
    this.navStart();
    if (yield* G.start()) yield* G.fly(); else yield* this.descent();
  }
}
