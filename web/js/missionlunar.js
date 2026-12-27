// Görev otopilotu: Ay yörüngesinden inişe (mission.js'ten ayrıldı; Mission'a karıştırılır): DOI ve PDI zamanlaması, iniş yerine bağlı çerçeve, iniş seyrüseferi, çağrılar.
import * as E from './engine.js';
import { conicReady } from './conic.js';
import { LandNav, NAV } from './landnav.js';
import { TOUCH, dustOnset } from './touchdown.js';
import { ATT_LEAD } from './missionatt.js';
import { TWO_PI, mod2pi } from './missionmath.js';
import { fmt } from './format.js';
const { sub, scale, dot, cross, norm, unit, mv } = E;

const PDI_ANGLE = 9.0 * Math.PI / 180, H_PDI = 15.0, PDI_LEAD = 60.0;
const CALL_ALT = [1000, 500, 100, 30, 10], CALL_LOW = 0.05;                 // irtifa çağrıları (m); düşük yakıt: kalan/başlangıç (Apollo 11: "Five percent. Quantity light" [ALSJ 102:44:45])

export class MissionLunar {
  angleToSite(tLand = null) {
    const [rs, vs] = this.P.s.seleno(), h = unit(cross(rs, vs)), s = this.site.icrf(tLand ?? this.P.s.t);
    const sp = unit(sub(s, scale(h, dot(s, h)))), rh = unit(rs);
    return mod2pi(Math.atan2(dot(cross(rh, sp), h), dot(rh, sp)));
  }
  *lunarOps() {
    // yakıtı biten ve inemeyecek araç burada durur: yoksa Ay'dan uzaklaşan araca aylarca iniş güdümü uçuruluyordu (dakikalarca işlemci). İki kademede iniş kademesinin yakıtı ayrıdır
    const sonKademe = this.veh.k === this.veh.stages.length - 1;
    if ((sonKademe || E.elements(...this.P.s.seleno(), E.MU_M).e >= 1) && this.stranded()) return;
    const n = Math.sqrt(E.MU_M / (E.R_M + this.hLlo) ** 3);                  // LLO'nun ortalama hareketi (rad/s)
    yield* this.waitDoi(n);
    yield* this.doi();
    const optimal = (this.landing === 'opt' || this.landing === 'free') && conicReady();
    yield* this.waitPdi(n, optimal);
    yield* (optimal ? this.descentOptimal() : this.descent());
  }
  // DOI'yi bekle: iniş yeri yarım tur + PDI_ANGLE ileride olunca
  *waitDoi(n) {
    const P = this.P, doiAng = Math.PI + PDI_ANGLE;
    const tMin = (this.tLlo ?? P.s.t) + (this.nLlo - 0.5) * (TWO_PI / n);          // LLO başlangıcından (LOI-1 sonu; LOI-2 araya girse de)
    P.hMaxCoast = 60.0;
    this.tNext = Math.max(tMin, (this.plan.find((p) => p.key === 'DOI') || { t: 0 }).t);
    yield* this.until(tMin);
    for (;;) {
      const tLand = P.s.t + (doiAng - PDI_ANGLE) / n + 700.0, rem = mod2pi(this.angleToSite(tLand) - doiAng);
      if (rem < 2e-4 || rem > TWO_PI - 0.02) return;
      if (this.attitude && !this.attMode && rem / n < ATT_LEAD) this.attMode = (Pp) => this.retro(Pp);        // DOI ve sonrası PDI ters yönde (motor ileri): iniş inişe kadar bu yönelimde kalır
      this.tNext = P.s.t + rem / n;
      P.hMaxCoast = Math.max(0.2, Math.min(60.0, (rem / n) * 0.5));
      yield* this.stepOnce();
    }
  }
  // periselen iniş yerinin H_PDI üstüne insin
  *doi() {
    const P = this.P, peri = (Pp) => { const [rs, vs] = Pp.s.seleno(); return { rp: E.elements(rs, vs, E.MU_M).rp, vs }; }, rHedef = this.site.r + H_PDI;
    P.phase = 'DOI'; P.hMaxBurn = 0.05;
    this.log('DOI ateşleme', 'DOI');
    const ctrl = (Pp) => { const { rp, vs } = peri(Pp); return [Math.min(1.0, Math.max(this.veh.active.thr_min, (rp - rHedef) / 20.0)), scale(unit(vs), -1)]; };
    const met = yield* this.burn('DOI', P.s.t + 300, ctrl, (Pp) => peri(Pp).rp <= rHedef), { rp } = peri(P);
    this.log(met ? `DOI tamam: periselen ${fmt(rp - this.site.r, 2)} km (iniş yerine göre)` : `DOI yarım kaldı: periselen ${fmt(rp - this.site.r, 2)} km (iniş yerine göre)`, 'DOI_END');
    P.phase = 'INIS_SUZULME';
  }
  // PDI'yi bekle; iki kademeli inişte yörünge kademesi son hSep km'de ayrılır
  *waitPdi(n, optimal) {
    const P = this.P, sep2 = this.D.SEP2 && this.veh.k === 1 && this.veh.stages.length > 2, bekler = () => sep2 && this.veh.k === 1;
    for (;;) {
      const rem = mod2pi(this.angleToSite(P.s.t + 650.0) - PDI_ANGLE);
      if (rem < 2e-5 || rem > TWO_PI - 0.02) break;
      if (bekler() && norm(P.s.seleno()[0]) - this.site.r <= this.D.SEP2.hSep) this.separateStage(1);
      if (this.attitude && !optimal && !bekler() && rem / n < PDI_LEAD) { const u = this.brakeAim(P.s.t + rem / n); this.attMode = () => u; }
      this.tNext = P.s.t + rem / n;
      P.hMaxCoast = Math.max(0.1, Math.min(60.0, (rem / n) * 0.5));
      yield* this.stepOnce();
    }
    if (sep2) this.separateStage(1);                       // irtifa ölçütü sağlanmadan PDI geldiyse ateşlemeden hemen önce ayır
  }

  // site'a bağlı yerel çerçeve: x menzil (yaklaşma yönü), y sol, z yukarı
  localState(t = this.P.s.t, rs = null, vs = null) {
    if (!rs) [rs, vs] = this.P.s.seleno();
    const s = this.site.icrf(t), up = unit(s), ax = this.drAxis || unit(sub(vs, scale(up, dot(vs, up))));
    const x = unit(sub(ax, scale(up, dot(ax, up)))), y = cross(up, x), Rf = [x, y, up];
    const w = E.omegaMoon(t), rel = sub(rs, s), vrel = sub(vs, cross(w, rs));
    const p = mv(Rf, rel), v = mv(Rf, vrel);
    p[2] = norm(rs) - this.site.r;
    const g = mv(Rf, scale(rs, -E.MU_M / norm(rs) ** 3));
    return { p, v, g, Rf };
  }

  // ---------------------------------------------------------------- iniş seyrüseferi (landnav.js): güdüm kestirimi kullanır, temas ve yüzey denetimi gerçeği
  navStart() {
    if (!this.navOpt) return;
    const P = this.P, [rs, vs] = P.s.seleno();
    this.nav = new LandNav(this.navOpt); this.nav.init(P.s.t, rs, vs, this.localState(P.s.t, rs, vs).Rf); this.navFlush();
  }
  // her güdüm çağrısında: hata durumunu IMU ile şimdiye ilerlet (son adımda uygulanan gerçek itki ivmesi), sırası gelen ölçümleri işle
  navTick() {
    const N = this.nav; if (!N) return;
    const P = this.P, t = P.s.t, [rs, vs] = P.s.seleno(), st = this.veh.active;
    const aThr = P.lastThr > 0 && P.lastU ? scale(unit(P.lastU), (P.lastThr * st.T) / this.veh.mass()) : [0, 0, 0];
    N.propagate(t, aThr, rs, E.MU_M);
    if (t < N.tMeas + NAV.DT - 1e-9) return;
    const L = this.localState(t, rs, vs);
    N.measure(t, { Rf: L.Rf, h: L.p[2] * 1000, vrel: sub(vs, cross(E.omegaMoon(t), rs)) }); this.navFlush();
  }
  navFlush() { for (const e of this.nav.ev) this.log(e.msg, e.key); this.nav.ev = []; }
  navSel() { const [rs, vs] = this.P.s.seleno(); return this.nav ? this.nav.estimate(rs, vs) : [rs, vs]; }            // güdümün bildiği Ay merkezli durum
  localNav(t = this.P.s.t) { const [rs, vs] = this.navSel(); return this.localState(t, rs, vs); }                 // güdümün bildiği yerel durum (iniş yerine göre)

  // yaklaşma ekseni (yerel çerçevenin x'i): aracın yatay hız yönü. Elle uçuştan devralırken araç neredeyse duruyorsa hız yön vermez: iniş yerine doğru olan yön alınır.
  approachAxis() {
    const { t } = this.P.s, [rs, vs] = this.P.s.seleno(), s = this.site.icrf(t), up = unit(s), flat = (a) => sub(a, scale(up, dot(a, up)));
    const vh = flat(vs);
    if (!this.takeover) return unit(vh);
    const vr = flat(sub(vs, cross(E.omegaMoon(t), rs))), to = flat(sub(s, rs));
    return norm(vr) > 0.02 ? unit(vh) : norm(to) > 0.01 ? unit(to) : this.drAxis || unit(vh);
  }

  // Çağrılar (L7, Apollo 11 iniş dökümündeki gibi: "100 feet, 3 1/2 down, 9 forward", "Five percent. Quantity light", "60 seconds", "Picking up some dust" [ALSJ]):
  // evre geçişi, irtifa/hız çağrıları (kestirim: mürettebatın gördüğü değerler), düşük yakıt (%5) ve askıda kalma yakıtının 60/30 s'ye inmesi, toz kalkışı.
  callouts() {
    const c = this.calls || (this.calls = { h: [...CALL_ALT], phase: this.P.phase, low: false, hov: [60, 30], dust: false });
    const { p, v } = this.localNav(), L = { h: p[2] * 1000, ds: Math.hypot(p[0], p[1]), vz: v[2] * 1000, vh: Math.hypot(v[0], v[1]) * 1000 };
    this.callPhase(c, L);
    while (c.h.length && L.h <= c.h[0]) { const H = c.h.shift(); this.log(`${H} m: alçalış ${fmt(-L.vz, 1)} m/s, yatay ${fmt(L.vh, 1)} m/s`, 'CALL'); }
    this.callFuel(c);
    this.callDust(c);
  }
  callPhase(c, { h, ds, vz, vh }) {
    const { phase } = this.P;
    if (phase === c.phase) return;
    c.phase = phase;
    if (phase === 'YAKLASMA') this.log(`Yaklaşma evresi: irtifa ${fmt(h, 0)} m, iniş yerine ${fmt(ds, 2)} km, alçalış ${fmt(-vz, 1)} m/s`, 'PHASE');
    else if (phase === 'SON_INIS' && !this.events.some((e) => e.key === 'GATE')) this.log(`Son iniş evresi: irtifa ${fmt(h, 0)} m, alçalış ${fmt(-vz, 1)} m/s, yatay ${fmt(vh, 1)} m/s`, 'PHASE');
  }
  callFuel(c) {
    const st = this.veh.active, g = (E.MU_M / norm(this.P.s.seleno()[0]) ** 2) * 1000, mdotH = (this.veh.mass() * g) / (st.isp * E.G0 * 1000), tHov = st.prop / mdotH;
    if (!c.low && st.prop <= CALL_LOW * (st.prop0 || st.prop)) { c.low = true; this.log(`Düşük yakıt: %${fmt(CALL_LOW * 100, 0)} kaldı (${fmt(st.prop, 0)} kg, askıda ~${fmt(tHov, 0)} s)`, 'LOW_FUEL'); }
    while (c.hov.length && tHov <= c.hov[0]) { const H = c.hov.shift(); this.log(`Yakıt: askıda kalmaya ${H} s`, 'FUEL'); }
  }
  callDust(c) {
    if (c.dust) return;
    const Tn = this.P.lastThr * this.veh.active.T * 1000, he = (norm(this.P.s.seleno()[0]) - this.site.r) * 1000 + TOUCH.EXIT;
    if (Tn > 0 && he < dustOnset(Tn)) { c.dust = true; this.log(`Toz kalkıyor: motor çıkışı yüzeyden ${fmt(he, 0)} m yukarıda (itki ${fmt(Tn / 1000, 1)} kN)`, 'DUST'); }
  }
}
