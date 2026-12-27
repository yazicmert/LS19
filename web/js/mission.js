// LS19 görevi — rocsim_mission.py'nin canlı (adım adım) JavaScript karşılığı.
// Otopilot bir üreteç (generator): her fizik adımında yield eder, ekran saatini (P.tLimit) aşmaz.
// Otopilot kapatılınca üreteç bekler, araç elle uçurulur; açılınca kaldığı yerden devam eder
// (rota düzeltmeleri o anki duruma göre yeniden hedefler).
// Sınıfın yöntemleri konularına göre mission*.js dosyalarındadır ve sonda Mission'a karıştırılır (mixin.js); sabitler missiondata.js, iniş yasaları descentlaw.js.
import * as E from './engine.js';
import { mixin } from './mixin.js';
import { HaloRef } from './halo.js';
import { SEP, timeline } from './separation.js';
import { siteOf, lunarTimes } from './moonsite.js';
import { fmt } from './format.js';
import { H_PARK, H_LLO, STAGES, DEFAULT_DESIGN } from './missiondata.js';
import { TWO_PI, burnTime, gaussSeeded } from './missionmath.js';
import { MissionAtt } from './missionatt.js';
import { MissionTli, tliLaw } from './missiontli.js';
import { MissionHalo } from './missionhalo.js';
import { MissionSep } from './missionsep.js';
import { MissionMcc } from './missionmcc.js';
import { MissionLoi } from './missionloi.js';
import { MissionLunar } from './missionlunar.js';
import { MissionZem } from './missionzem.js';
import { MissionOpt } from './missionopt.js';
import { MissionTouch } from './missiontouch.js';
import { MissionLive } from './missionlive.js';
const { norm } = E;

export * from './missiondata.js';
export { GATE_HI, GATE_LO, TERM, zemAccel, zemLeg, terminalReach } from './descentlaw.js';
export { energyJ2 } from './missionmath.js';

const TLI_DUR_ERROR = 0.05;                                // Python uyumunda TLI'nin fazla yakışı (s)
const HOUR = 3600;

export class Mission {
  // nbody: true (varsayılan) N-cisim çözücü (tek eylemsiz çerçeve, etki küresi geçişi yok); false etki küresi (iki merkez cisimli) çözücü
  // landing: 'zem' (sıfır-çaba-ıskası güdümü) | 'opt' | 'free' (yakıt-optimal, kayıpsız dışbükeyleştirilmiş SOCP; LANDING_MODES; konik çözücü yüklü değilse ZEM)
  // attitude: 'dyn6' (varsayılan; true) 6-DOF rijit cisim dinamiği (attctl.js: RCS + TVC, Euler denklemleri) | 'kin' kinematik hız sınırlı yönelim (attitude.js) | false yönelimsiz (itki yönü komutla birebir)
  // nav: iniş seyrüseferi (landnav.js): {} ya da { seed, faults, … } = açık (güdüm IMU + radar + TRN kestirimini kullanır) | false (varsayılan: güdüm gerçek durumu bilir; hazır nominal veri ve testler bununla)
  // TLI kesmesi güdümle (enerji hedefi): tliCutErr (m/s, işaretli) açık kesme hatası; tliDisp { sigma (m/s, 1σ), seed } tohumlu normal dağılım; tliError (s) eski
  // zamanlama hatası seçeneği (kesmedeki ivmeyle Δv'ye çevrilir; varsayılan 0). Python uyumunda (compat) TLI eskisi gibi süreli (TLI_DUR_ERROR fazla yakışla).
  constructor({ tliError = 0, tliCutErr = 0, tliDisp = null, verbose = false, compat = false, design = DEFAULT_DESIGN, nbody = true, landing = 'zem', attitude = 'dyn6', nav = false } = {}) {
    Object.assign(this, { D: design, nbody, landing, compat, verbose });               // compat: Python sürümüyle birebir (MCC-3 yok, LOI 20 s kuantalı)
    this.site = siteOf(design);              // Ay iniş yeri (moonsite.js): tasarımın MOONSITE alanı, yoksa Apollo 11 (bugünkü sabitlerle bit düzeyinde aynı)
    this.descentInfo = null;
    this.navOpt = compat || nav === false ? null : nav; this.nav = null;
    this.attModel = compat || !attitude ? null : attitude === 'kin' ? 'kin' : 'dyn6';
    this.attitude = !!this.attModel;               // true: itki, dönen GERÇEK yönelim ekseni boyunca uygulanır (6-DOF ya da kinematik); false: itki yönü komutla birebir
    this.debris = [];              // ayrılan kademeler: { id, kind: 'tli' | 'orb', name, P: yayınım, q: ayrılma anındaki yönelim, rot: 6-DOF serbest dönme durumu { q, w, I, t } (yoksa q eylemsiz sabit), t }
    this.setProfile(design);
    this.events = []; this.tliError = compat ? TLI_DUR_ERROR : tliError;
    // TLI kesme hatası (km/s, hız yönünde): açık değer + tohumlu dağılım. Gerçek üst kademeler hedef enerjiye (C3) göre keser; kalan hata kesme dağılımıdır.
    this.tliCutErr = (tliCutErr || 0) / 1000 + (tliDisp && tliDisp.sigma ? (tliDisp.sigma / 1000) * gaussSeeded(tliDisp.seed ?? 1) : 0);
    this.stage = null;                       // ayrılan TLI kademesi (separation.js SpentStage)
    this.auto = true; this.status = ''; this.tNext = null; this.done = false; this.result = null;
    this.fuelOut = [];                 // yakıtı yakış ortasında biten kademeler: { stage, burn } (sonuç kartındaki neden)
    this.takeover = 0;                 // otopilotun elle uçuştan sonra kaç kez devraldığı: güdüm eski planını bununla geçersiz sayar
    this.stageP = null; this.t_sep = null; this.local = null; this.drAxis = null;
    const s0 = this.startState();
    this.t0 = s0.t;
    this.P = this.prop(s0.copy(), this.veh, 30.0, 1.0);
    this.P.phase = 'PARK';
    if (this.attitude) this.initAttitude();
    this.plan = this.makePlan();
    this.gen = this.run();
  }
  // modüler yapılandırma (eski tasarımlarda yoksa Apollo varsayılanları)
  setProfile({ EARTH, LLO, HALO, profile, STAGES: kademeler }) {
    this.hPark = EARTH ? EARTH.h : H_PARK;
    this.hLlo = LLO?.h || H_LLO;
    this.nLlo = LLO?.revs || 2;
    this.halo = profile === 'HALO' ? new HaloRef(null, HALO.patches, HALO.tDep, HALO.tNri) : null;
    this.veh = new E.Vehicle(kademeler || STAGES);
  }
  // yörüngeye giriş anındaki durum: yörünge yükseltmeli tasarımda tasarımdan, yoksa park yörüngesinde TLI ateşlemesinden geriye (J2 dahil tutarlı)
  startState() {
    const { INS, LAUNCH } = this.D;
    if (INS) return new E.State(INS.t, INS.r, INS.v, 'E');
    const Q = this.prop(this.parkStateAtIgn(), E.dummyVehicle(), 30.0);
    Q.runUntil(LAUNCH.t_ins);
    return Q.s;
  }

  // ---------------------------------------------------------------- plan (ekrandaki çizelge)
  makePlan() {
    const D = this.D, { TLI, ARRIVAL, LAUNCH } = D, LT = lunarTimes(D, this.hLlo, this.nLlo), tSep = TLI.t_ign + TLI.x[1] + this.sepCoast();
    return [
      { key: 'INS', name: 'Yörüngeye giriş', t: LAUNCH.t_ins },
      ...this.raisePlan(),
      { key: 'TLI', name: 'TLI ateşleme', t: TLI.t_ign },
      ...this.sepPlan(tSep),
      { key: 'MCC-1', name: 'MCC-1', t: tSep + 20 * HOUR },
      { key: 'MCC-2', name: 'MCC-2', t: ARRIVAL.t_P - 22 * HOUR },
      ...(this.halo ? this.haloPlan(LT) : [{ key: 'LOI', name: 'LOI', t: ARRIVAL.t_P - 84 }]),
      ...this.loi2Plan(),
      { key: 'DOI', name: 'DOI', t: LT.DOI },
      ...(D.SEP2 ? [{ key: 'SEP2', name: 'Ay yörünge kademesi ayrılır', t: LT.SEP2 }] : []),
      { key: 'PDI', name: 'PDI', t: LT.PDI },
      { key: 'INDI', name: 'Temas', t: LT.INDI }];
  }
  raisePlan() {
    const R = this.D.RAISE;
    return R ? R.burns.map((b) => ({ key: 'RAISE-' + b.k, name: `Yörünge yükseltme ${b.k}/${R.n} (apoje ${Math.round(b.apo)} km)`, t: b.t })) : [];
  }
  haloPlan(LT) {
    const { ARRIVAL, DEP } = this.D;
    return [{ key: 'NRI', name: 'Halo girişi (NRI)', t: ARRIVAL.t_P - 60 },
      ...this.skTimes().map((sk, i) => ({ key: 'SK-' + (i + 1), name: `İstasyon tutma ${i + 1}`, t: sk.t })),
      { key: 'DEP', name: "Halo'dan ayrılış", t: DEP.t - 90 },
      ...this.tcmTimes().map((c, i) => ({ key: c.key, name: `Transfer düzeltmesi ${i + 1}`, t: c.t })),
      { key: 'LOI', name: 'LLO girişi', t: LT.LOI }];
  }
  // LOI-2: LOI-1'den yaklaşık yarım tur sonra (en yakın noktada) kısa düzeltme yakışı; tek turluk LLO'da ve Python uyumluluk kipinde yok
  loi2Plan() {
    if (this.compat || this.nLlo < 2) return [];
    const Pl = TWO_PI * Math.sqrt((E.R_M + this.hLlo) ** 3 / E.MU_M), tP = this.halo ? this.D.LLO.tP : this.D.ARRIVAL.t_P;
    return [{ key: 'LOI-2', name: 'LOI-2 (dairesel yörünge düzeltmesi)', t: tP + 120 + 0.5 * Pl }];
  }

  // TLI motor kesmeden ayrılmaya süzülme: Artemis I'deki gibi 610 s (separation.js [A1]); Python uyumunda eski 30 dk
  sepCoast() { return this.compat ? 1800.0 : SEP.coast; }
  // ayrılma ve kademenin işleri (plan çizelgesi): ayrılma, CCAM, bertaraf yakışı, boşaltma, görev sonu
  sepPlan(tSep, S = null) {
    if (this.compat) return [{ key: 'SEP', name: 'TLI kademesi ayrılır', t: tSep }];
    const T = S ? S.tl : timeline(0, 1);
    return [{ key: 'SEP', name: 'TLI kademesi ayrılır', t: tSep }, { key: 'SEP-CCAM', name: 'Kademe kaçınma manevrası (CCAM)', t: tSep + SEP.ccam0 },
      ...(T.disp ? [{ key: 'SEP-DISP', name: 'Kademe bertaraf yakışı', t: tSep + T.disp[0] }] : []),
      ...(T.bd ? [{ key: 'SEP-BD', name: 'Kademe itici boşaltma', t: tSep + T.bd[0] }] : []), { key: 'SEP-EOM', name: 'Kademe pasifleştirme', t: tSep + T.eom }];
  }
  // görevin tüm yayınımları aynı çözücüyü kullanır (N-cisim ya da etki küresi)
  prop(state, veh, hMaxCoast, hMaxBurn = 1.0) { return new E.Propagator(state, veh, hMaxCoast, hMaxBurn, { nbody: this.nbody }); }
  // çözücüyü uçuş sırasında değiştir: durum iki çerçeve arasında kesin dönüştürülür (fizik değişmez, yalnız çerçeve)
  setSolver(nbody) {
    if (nbody === this.nbody) return;
    this.nbody = nbody;
    const frame = (s) => (nbody ? 'N' : norm(s.seleno()[0]) < E.SOI_M ? 'M' : 'E');
    this.P.s = this.P.s.toFrame(frame(this.P.s)); this.P.nbody = nbody;
    for (const d of this.debris) { d.P.s = d.P.s.toFrame(frame(d.P.s)); d.P.nbody = nbody; }
  }

  log(msg, key = null, extra = {}) {
    const P = this.P;
    const ev = { t: P.s.t, utc: E.utcString(P.s.t), phase: P.phase, key, msg, m: this.veh.mass(), dv: P.dvUsed, ...extra };
    this.events.push(ev);
    if (this.verbose) console.log(`[${ev.utc}] ${P.phase.padEnd(12)} ${msg}  m=${ev.m.toFixed(1)}  Δv=${(ev.dv * 1000).toFixed(1)} m/s`);
    return ev;
  }

  // ---------------------------------------------------------------- canlı adım ilkelleri
  *waitClock() { while (!this.auto || this.P.s.t >= this.P.tLimit - 1e-9) yield 0; }
  *until(tEnd, control = null, stop = null) {
    const P = this.P;
    while (tEnd - P.s.t > 1e-9) {
      yield* this.waitClock();
      if (tEnd - P.s.t <= 1e-9) break;
      if (stop && stop(P)) return true;
      P.step(Math.min(tEnd - P.s.t, P.tLimit - P.s.t), control);
      yield 1;
    }
    return false;
  }
  // ayrılabilecek boş kademe: Ay yörünge kademesi (iki kademeli iniş). TLI kademesinin ayrılması kendi çizelgesindedir (run), son kademenin ardı yoktur.
  hasNextStage() { return !this.compat && this.veh.k >= 1 && this.veh.k < this.veh.stages.length - 1; }
  // Yakış: until gibi, ama kademe durumunu izler. Etkin kademenin yakıtı yakış bitmeden tükenirse boş kademe ayrılır ve yakış sıradaki kademeyle sürer
  // (kumandalar bu yüzden kademeyi this.veh.active'den okur). dvWant (km/s) verilirse yakış sürelidir: süre her kademe için kalan Δv'den kurulur; verilmezse stop ölçütü
  // ya da tEnd bitirir. Döner: true yakış amacına ulaştı, false yakıt yetmedi (ya da süre doldu ve ölçüt sağlanmadı).
  *burn(name, tEnd, control, stop = null, dvWant = null) {
    const P = this.P, dv0 = P.dvUsed;
    for (;;) {
      const st = this.veh.active; let met = false;
      yield* this.until(tEnd, control, (Pp) => (met = !!(stop && stop(Pp))) || (st.prop <= 0 && this.veh.active === st));
      const left = dvWant == null ? 0 : dvWant - (P.dvUsed - dv0);
      if (met || st.prop > 0 || (dvWant != null && left < 1e-6)) return met || dvWant != null;
      if (this.veh.active !== st) continue;                                   // kademe bu arada elle ayrıldı: yakış yeni kademeyle sürer
      this.fuelOut.push({ stage: st.name, burn: name });
      const next = this.hasNextStage();
      this.log(next ? `${st.name} yakıtı ${name} yakışında bitti: boş kademe ayrılıyor, yakış sıradaki kademeyle sürüyor` : `${st.name} yakıtı ${name} yakışında bitti, yakış yarım kaldı`, 'STAGE_OUT');
      if (!next) return false;
      this.separateStage();
      if (dvWant != null) tEnd = P.s.t + burnTime(this.veh, left);
    }
  }
  *stepOnce(control = null) {
    yield* this.waitClock();
    this.P.step(Math.min(1e9, this.P.tLimit - this.P.s.t), control);
    yield 1;
  }
  // uzun hesap: önce durum yazısı ekrana çıksın diye 'COMPUTE' verilir, sonra fn çalışır; fn'nin sonucunu döndürür
  *compute(msg, fn) {
    this.status = msg; yield 'COMPUTE';
    const r = fn(); this.status = '';
    return r;
  }

  // ---------------------------------------------------------------- görev programı
  *run() {
    const { LAUNCH, RAISE } = this.D;
    this.log(`Yörüngeye giriş (fırlatma ${E.utcString(LAUNCH.t_launch)}, ${(LAUNCH.site || 'KSC').replace(/\s*\(.*$/, '')}, azimut ${fmt(LAUNCH.az, 1)}°) — ${fmt(RAISE ? RAISE.leo.alt : this.hPark, 0)} km park yörüngesi`, 'INS');
    yield* this.tli();
    // kademe ayrılması; kademe kendi yayınımı ve tutum denetimiyle uçar, işleri (CCAM, bertaraf, boşaltma, pasifleştirme) zamanında kaydedilir.
    // Kullanıcı kademeyi elle ayırdıysa (B) bekleme biter ve başka kademe atılmaz.
    this.separateStage(0);
    this.P.hMaxCoast = 1800.0;
    if (this.stage) yield* this.stageEvents();
    yield* (this.halo ? this.toHalo() : this.toMoon());
    yield* this.lunarOps();
    this.done = true;
  }
  // TLI: güdümlü kesme (hedef enerji; ayrılma yayının iniş aracına vereceği Δv ve kuyruk itkisi hesaba katılır); Python uyumunda süreli
  *tli() {
    const P = this.P, { TLI, RAISE } = this.D, [, dur, pitch] = TLI.x, ctrl = tliLaw(pitch);
    let tIgn = TLI.t_ign;
    if (RAISE) {
      yield* this.raiseBurns();
      this.tNext = tIgn; P.hMaxCoast = 600.0;
      tIgn = yield* this.tliSync();
    }
    this.tNext = tIgn;
    yield* this.approach(tIgn, (Pp) => ctrl(Pp)[1]);
    P.phase = 'TLI'; this.log('TLI ateşleme', 'TLI');
    yield* (this.compat ? this.until(tIgn + dur + this.tliError, ctrl) : this.tliBurn(tIgn, dur, ctrl));
    this.attMode = null;
    this.logTliCut();
    P.phase = 'SUZULME'; P.hMaxCoast = 120.0;
    this.tNext = this.tSepPlan = P.s.t + this.sepCoast();
    yield* this.until(this.tSepPlan, null, () => this.veh.k > 0);
  }
  // MCC-1 iki profilde aynıdır; döner: başvuru yörüngesi
  *mcc1() {
    const refS = this.referenceTrajectory(), ref = (t) => this.refAt(refS, t);
    yield* this.mcc({ name: 'MCC-1', tBurn: this.t_sep + 20 * HOUR, tTarget: this.D.ARRIVAL.t_P - 8 * HOUR, ref });
    return ref;
  }
  // halo varışı: tam varış noktasına konum hedeflemesi
  *toHalo() {
    const ref = yield* this.mcc1(), { ARRIVAL: { t_P }, LLO } = this.D;
    yield* this.mcc({ name: 'MCC-2', tBurn: t_P - 22 * HOUR, tTarget: t_P, ref });
    yield* this.mcc({ name: 'MCC-3', tBurn: t_P - 5 * HOUR, tTarget: t_P, ref, minDv: 0.1 });
    yield* this.nri();
    yield* this.haloOps();
    yield* this.loi(LLO.n);
  }
  *toMoon() {
    const ref = yield* this.mcc1(), { t_P } = this.D.ARRIVAL, peri = { tTarget: t_P - 1 * HOUR, ref, mode: 'peri' };
    yield* this.mcc({ name: 'MCC-2', tBurn: t_P - 22 * HOUR, ...peri });
    // MCC-3: yalnız bozulma varsa (nominal uçuşta gerekmez)
    if (!this.compat) yield* this.mcc({ name: 'MCC-3', tBurn: t_P - 5 * HOUR, ...peri, minDv: 0.1 });
    yield* this.loi();
  }
}
mixin(Mission, MissionAtt, MissionTli, MissionHalo, MissionSep, MissionMcc, MissionLoi, MissionLunar, MissionZem, MissionOpt, MissionTouch, MissionLive);
