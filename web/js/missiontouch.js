// Görev otopilotu: temas ve yüzey evresi (mission.js'ten ayrıldı; Mission'a karıştırılır; touchdown.js; NASA TN D-6850, ALSJ Apollo 11).
import * as E from './engine.js';
import { qSlerp, qRot, qMul, qNormalize, qSwing, vAngle, Z_AXIS } from './attitude.js';
import { massProps, Z_FEET } from './rigidbody.js';
import { TOUCH, SEEK_MAX, POST_LANDING, velEnvelope, tipOver, surfaceNormal, tiltDeg } from './touchdown.js';
import { qFromMat } from './missionmath.js';
import { fmt } from './format.js';
const { add, sub, scale, dot, cross, norm, unit, mv, mtv } = E;

const D2R = Math.PI / 180, SIFIR = [0, 0, 0];

export class MissionTouch {
  // en alçaktaki ayağın yüzeyden yüksekliği (m): fiziksel nokta ayak düzleminin merkezidir (sahne: model ayak tabanı); gövde θ yatıksa bir ayak R_PAD·sinθ daha alçaktadır
  padAlt() {
    const [rs] = this.P.s.seleno();
    return this.padHeight(rs, this.P.att ? this.P.att.axis() : unit(rs));
  }
  // rs konumunda, gövde ekseni ax iken
  padHeight(rs, ax) { return (norm(rs) - this.site.r) * 1000 - TOUCH.R_PAD * Math.sqrt(Math.max(0, 1 - dot(ax, unit(rs)) ** 2)); }
  // temas ışığı: ayakların altından sarkan 1,70 m'lik sondalardan biri yüzeye değdi. Işık anlık bir durumdur: araç yeniden yükselince (elle tırmanış, otopilotun
  // devralması) söner; motoru havada kesecek eski bir temas kaydı kalmaz.
  contactLight() {
    if (this.contact) return;
    this.contact = { t: this.P.s.t, tStop: null };
    this.log(`Temas ışığı: sonda yüzeye değdi (ayaklar ~${fmt(TOUCH.PROBE, 2)} m yukarıda), dikey hız ${fmt(this.touchFrame().v[2] * 1000, 2)} m/s`, 'CONTACT');
  }
  probesUp() {                                          // sondalar yerden kalktıysa temas kaydını siler (0,3 m pay: sınırda gidip gelmesin)
    if (this.padAlt() <= TOUCH.PROBE + 0.3) return false;
    this.contact = null; return true;
  }
  // Son metreler (sonda kipi, TN D-6850): güdüm sonda temasına dek sürer → temas ışığı → TOUCH.REACT s sonra motor kesme (itki TOUCH.DECAY s'de söner) →
  // araç ayaklarına düşer (yönelim kesmedeki eksende tutulur). Temas fiziği touchdown()'da: yönelim fizikten gelir (dikeye ışınlanmaz).
  // Bu sırada kullanıcı aracı yeniden yükseltip otopilotu açarsa baştan başlanır; lift() doğruysa (son iniş yasasının uçuramayacağı kadar yüksek) inişi bırakır.
  // Döner: görev bitti mi.
  *finalContact(ctrl, lift = null) {
    const P = this.P, pads = () => this.padAlt() <= 0, h0 = [P.hMaxBurn, P.hMaxCoast], birak = () => lift && lift();
    for (;;) {
      [P.hMaxBurn, P.hMaxCoast] = h0;
      this.probesUp();
      while (!this.contact) {
        if (yield* this.until(P.s.t + 1500, ctrl, () => this.padAlt() <= TOUCH.PROBE || birak())) break;
        if (this.stranded()) return true;
      }
      if (birak()) return false;
      if (pads()) break;
      this.contactLight();
      P.hMaxBurn = Math.min(P.hMaxBurn, 0.02); P.hMaxCoast = Math.min(P.hMaxCoast, 0.02);          // temas anı ~2 cm içinde
      yield* this.until(this.contact.t + TOUCH.REACT, ctrl, pads);
      if (pads()) break;
      if (this.probesUp()) continue;
      yield* this.dropToPads(pads);
      if (pads()) break;
    }
    [P.hMaxBurn, P.hMaxCoast] = h0;
    this.touchdown(); return true;
  }
  // motoru kes: itki söner, araç yönelimi tutarak ayaklarına düşer (elle yükseltilirse de biter)
  *dropToPads(pads) {
    const P = this.P, tc = P.s.t, thr0 = P.lastThr, hold = P.att ? P.att.axis() : unit(this.site.icrf(tc));
    this.contactLight(); this.contact.tStop = tc;
    this.log(`Motor durduruldu: temas ışığından ${fmt(tc - this.contact.t, 1)} s sonra (itki ${fmt(TOUCH.DECAY, 1)} s'de söner), araç ${fmt(this.padAlt(), 2)} m'den ayaklarına düşüyor`, 'ENGINE_STOP');
    const decay = (Pp) => { const f = (Pp.s.t - tc) / TOUCH.DECAY; return [f < 1 ? thr0 * (1 - f) : 0, hold]; };
    yield* this.until(P.s.t + 120, decay, () => pads() || this.padAlt() > TOUCH.PROBE + 0.3);
  }
  // yakıt bitti ve yörünge yüzeye inmiyor (ya da araç Ay'dan uzaklaşıyor): iniş hiç olmayacak, görev burada biter. Döner: bitti mi
  stranded() {
    if (this.veh.active.prop > 0) return false;
    const [rs, vs] = this.P.s.seleno(), el = E.elements(rs, vs, E.MU_M);
    if (el.rp < this.site.r && (el.e < 1 || dot(rs, vs) < 0)) return false;                 // eninde sonunda yüzeye iner
    this.log(el.e >= 1 ? 'Yakıt bitti: araç Ay yörüngesine giremedi, Ay\'dan uzaklaşıyor' : `Yakıt bitti: araç Ay yörüngesinde kaldı (periselen ${fmt(el.rp - this.site.r, 1)} km)`, 'STRANDED');
    this.result = { ok: false, stranded: true, prop: 0, why: this.fuelWhy() }; this.done = true;
    return true;
  }
  fuelWhy() { return this.fuelOut.map((f) => `${f.stage} yakıtı ${f.burn} yakışında bitti`); }

  // temasın yerel çerçevesi: z aracın altındaki yerel dikey (iniş yerininki değil: 200 km ötede dikey 6,6° döner), x yaklaşma ekseninin yatay izdüşümü;
  // hız yüzeye göredir. Konum hatası localState'te iniş yerine göre kalır.
  touchFrame() {
    const [rs, vs] = this.P.s.seleno(), t = this.P.s.t, up = unit(rs), ax = this.drAxis || vs;
    let xh = sub(ax, scale(up, dot(ax, up))); if (norm(xh) < 1e-6 * norm(ax)) xh = cross([0, 1, 0], up);
    const x = unit(xh), Rf = [x, cross(up, x), up];
    return { Rf, v: mv(Rf, sub(vs, cross(E.omegaMoon(t), rs))) };
  }

  // Temas: yüzeye göre hız, yönelim ve açısal hız fizikten; başarı = hız zarfı (10-7-4) + devrilmeme (enerji) + eğim ≤ 12°. Temas yönelimi ya da açısal hız
  // 3σ zarfını (6°, 6°/s, sapma 1,5°/s) aşarsa iniş 'sınırda' sayılır (uyarı). Sonra yüzey evresi: araç dönen Ay'a bağlanır, saat işlemeye devam eder (surfaceAdvance).
  touchdown(manual = false) {
    const P = this.P, { t } = P.s;
    P.phase = 'INDI';
    const c = this.touchState(), z = this.touchLimits(c), { p } = this.localState(), { v } = c;
    const grade = !z.ok ? 'fail' : z.attOk && z.rateOk ? 'ok' : 'marginal', why = this.touchWhy(c, z), kontak = this.contact || { t: null, tStop: null };
    this.result = { t, utc: E.utcString(t), posErr_m: [p[0] * 1000, p[1] * 1000], v_mps: [v[0] * 1000, v[1] * 1000, c.vz], prop: this.veh.active.prop, ok: z.ok, manual,
      grade, tilt_deg: c.tilt, rate_dps: c.rate, yawRate_dps: c.yawRate, slope_deg: c.slopeDeg,
      env: { vel: z.env.ok, vzMax: z.env.vzMax, att: z.attOk, rate: z.rateOk, slope: z.slopeOk }, tip: { margin: z.tip.margin, dirDeg: z.tip.dirDeg, stable: z.tip.stable, phiDeg: z.tip.phiDeg },
      tContact: kontak.t, tStop: kontak.tStop, why };
    P.lastThr = 0;
    this.settle(c);
    if (this.pushHist) this.pushHist();                                      // temas anındaki durum (çarpma hızıyla); ilk yüzey adımından sonra araç yüzeye bağlanır
    const tipTxt = z.tip.margin > 100 ? 'devrilme payı > 100×' : `devrilme payı ${fmt(z.tip.margin, 1)}×`;
    this.log(`${z.ok ? 'TEMAS' : 'ÇARPMA'}${manual ? ' (elle)' : ''}: konum hatası ${fmt(Math.hypot(p[0], p[1]) * 1000, 1)} m, dikey hız ${fmt(c.vz, 2)} m/s, yatay ${fmt(c.vh, 2)} m/s, kalan yakıt ${fmt(this.veh.active.prop, 0)} kg`, 'INDI');
    this.log(`Temas zarfı: eğim ${fmt(c.tilt, 1)}°, açısal hız ${fmt(c.rate, 1)}°/s, ${tipTxt}${why.length ? ' — ' + why.join('; ').replace(/\d+\.(\d+)/g, (x, o) => fmt(+x, o.length)) : ''}`, 'TOUCH_ENV');
    this.done = true;
  }
  // temas anının ölçüleri: yerel çerçevede hız (m/s) ve yönelim, eğim, açısal hız (°/s), zemin eğimi
  touchState() {
    const { att } = this.P, { v, Rf } = this.touchFrame(), q = att ? att.q.slice() : null, wB = att && att.dynamic && att.w ? att.w : SIFIR;
    const yerel = (b) => (q ? mv(Rf, qRot(q, b)) : b), axis = yerel(Z_AXIS), slope = this.siteSlope || null;
    return { v, Rf, q, axis, xb: yerel([1, 0, 0]), wL: yerel(wB), vh: Math.hypot(v[0], v[1]) * 1000, vz: v[2] * 1000,
      tilt: tiltDeg(axis), rate: Math.hypot(wB[0], wB[1]) / D2R, yawRate: Math.abs(wB[2]) / D2R, slope, slopeDeg: slope ? slope.deg : 0 };
  }
  // sınırlar: hız zarfı, devrilme, zemin eğimi (başarı); yönelim ve açısal hız (uyarı)
  touchLimits(c) {
    const mp = massProps(this.veh.stages, this.veh.k), g = (E.MU_M / norm(this.P.s.seleno()[0]) ** 2) * 1000;
    const tip = tipOver({ axis: c.axis, xb: c.xb, v: scale(c.v, 1000), w: c.wL, m: mp.m, It: mp.I[0], h: mp.zCg - Z_FEET, g, slope: c.slope });
    const env = velEnvelope(c.vz, c.vh), slopeOk = c.slopeDeg <= TOUCH.SLOPE;
    return { env, tip, slopeOk, attOk: c.tilt <= TOUCH.TILT, rateOk: c.rate <= TOUCH.RATE && c.yawRate <= TOUCH.YAW_RATE, ok: env.ok && tip.stable && slopeOk };
  }
  // başarısızlık ve uyarı nedenleri; nokta ondalıklı: mcstats.js failReasons sayıları ayıklayıp arayüz dilinde yazar
  touchWhy(c, z) {
    const why = [], st = this.veh.active;
    if (!z.env.ok) why.push(`hız zarfı aşıldı (dikey sınır ${z.env.vzMax.toFixed(2)} m/s, yatay ${TOUCH.VH.toFixed(2)} m/s)`);
    if (!z.tip.stable) why.push(`araç devrildi (yön ${z.tip.dirDeg}°)`);
    if (!z.slopeOk) why.push(`eğim ${c.slopeDeg.toFixed(1)}° > ${TOUCH.SLOPE.toFixed(0)}°`);
    if (!z.ok) {
      why.push(...this.fuelWhy());
      if (st.prop <= 0 && !this.fuelOut.some((f) => f.stage === st.name)) why.push(`${st.name} yakıtı iniş sırasında bitti`);
      return why;
    }
    if (!z.attOk) why.push(`temas yönelimi ${c.tilt.toFixed(1)}° > ${TOUCH.TILT.toFixed(0)}°`);
    if (!z.rateOk) why.push(`temas açısal hızı ${c.rate.toFixed(1)}°/s (sapma ${c.yawRate.toFixed(1)}°/s)`);
    return why;
  }
  // yüzey evresinin başlangıcı: ayak düzlemi yüzeye (this.site.r) oturur, Ay'a bağlı konum; yönelim TOUCH.SETTLE s'de zemin normaline oturur (sapma korunur)
  settle({ Rf, q, slope }) {
    const { t } = this.P.s, M0 = E.moonIcrfToMe(t), up = unit(this.P.s.seleno()[0]), nI = mtv(Rf, surfaceNormal(slope)), tTemas = this.contact ? this.contact.t : t;
    let q1 = q;
    if (q) { const a = qRot(q, Z_AXIS), th = vAngle(a, nI); if (th > 1e-12) q1 = qNormalize(qMul(qSwing(a, nI, q, th), q)); }
    this.surf = { t0: t, M0, rMe: mv(M0, scale(up, this.site.r)), q0: q, q1, restTilt: q ? vAngle(qRot(q1, Z_AXIS), up) / D2R : 0,
      ev: POST_LANDING.map((e) => ({ ...e, t: Math.max(t + 0.05, tTemas + e.dt) })), i: 0 };
  }
  // yüzeyde: t anında Ay'a bağlı konum/hız ve yönelim (oturma geçişi + Ay'ın dönmesi)
  pinSurface(t) {
    const S = this.surf, P = this.P, M = E.moonIcrfToMe(t), rs = mtv(M, S.rMe), vs = cross(E.omegaMoon(t), rs);
    P.s.t = t;
    if (P.s.central === 'M') { P.s.r = rs; P.s.v = vs; } else { P.s.r = add(rs, E.moonPos(t)); P.s.v = add(vs, E.moonVel(t)); }
    if (P.att && S.q0) {
      const f = Math.min(1, Math.max(0, (t - S.t0) / TOUCH.SETTLE)), qb = qSlerp(S.q0, S.q1, f * f * (3 - 2 * f));
      const Rm = [0, 1, 2].map((i) => [0, 1, 2].map((j) => M[0][i] * S.M0[0][j] + M[1][i] * S.M0[1][j] + M[2][i] * S.M0[2][j]));      // ICRF(t0) → ICRF(t): Ay'a bağlı dönme
      this.holdAttitude(qNormalize(qMul(qFromMat(Rm), qb)));
    }
    P.lastThr = 0; P.lastU = [0, 0, 0];
  }
  holdAttitude(q) {
    const A = this.P.att;
    if (!A.dynamic) { A.set(q); return; }
    A.set(q, [0, 0, 0]);
    Object.assign(A, { tq: [0, 0, 0], tqRcs: [0, 0, 0], tqTvc: [0, 0, 0], duty: [0, 0, 0], err: 0, mode: 'hold' });
  }
  surfaceSeek(t) { this.surfaceAdvance(Math.min(t, this.surf.t0 + SEEK_MAX)); }      // temastan sonraya atlama
  // temas sonrası saat: araç Ay yüzeyinde durur, olay çizelgesi (motor emniyeti, duruş raporu, tank tahliyesi, kalış kararı) zamanı gelince günlüğe düşer
  surfaceAdvance(tTarget) {
    const S = this.surf, P = this.P; if (!S) return;
    while (P.s.t < tTarget - 1e-9) {
      const nx = S.i < S.ev.length ? S.ev[S.i].t : Infinity, dt = P.s.t - S.t0 < TOUCH.SETTLE + 0.5 ? 0.1 : 10;
      const t = Math.min(tTarget, nx, P.s.t + dt);
      this.pinSurface(t);
      while (S.i < S.ev.length && S.ev[S.i].t <= t + 1e-9) this.surfaceEvent(S.ev[S.i++]);
      if (this.pushHist) this.pushHist();
    }
  }
  surfaceEvent({ key, msg }) {
    const R = this.result;
    if (key !== 'TILT') { this.log(msg, key); return; }
    this.log(`Yüzeyde duruş: araç dikeyden ${fmt(this.surf.restTilt, 1)}° eğik (temasta ${fmt(R.tilt_deg, 1)}°, zemin eğimi ${fmt(R.slope_deg, 1)}°), ${R.ok ? 'kalkış için uygun' : 'araç hasarlı'}`, 'TILT');
  }

  // adım içinde yüzeye varış anı (ikiye bölme) ve o andaki durum
  backToSurface(a) {
    const b = this.snapshot(); if (!a || !(b.t - a.t > 1e-6)) return;
    const altOf = (x) => { const rs = sub(x.r, E.moonPos(x.t)); return this.padHeight(rs, x.q ? qRot(x.q, Z_AXIS) : unit(rs)); };
    if (altOf(a) <= 0) return;
    let lo = a.t, hi = b.t;
    for (let i = 0; i < 60 && hi - lo > 1e-6; i++) { const m = 0.5 * (lo + hi); if (altOf(this.between(a, b, m)) > 0) lo = m; else hi = m; }
    const x = this.between(a, b, hi); this.restore(x);
    if (this.hist) { this.hist = this.hist.filter((e) => e.t < x.t - 1e-9); this.pushHist(); }
  }
  // Ay yüzeyine (ya da Dünya atmosferine) çarpma / elle temas denetimi; before: adımdan önceki durum (snapshot).
  // Süzülürken bir adım 60 s sürebilir (~100 km): adımın sonunda araç yüzeyin kilometrelerce altındadır. Temas, ayakların yüzeye vardığı ana geri alınarak değerlendirilir.
  checkSurface(manual, before = null) {
    const P = this.P;
    if (P.s.inMoonFrame()) {
      if (this.padAlt() <= 0) { this.backToSurface(before); this.touchdown(manual); return true; }
      if (manual && !this.probesUp() && this.padAlt() <= TOUCH.PROBE) this.contactLight();
    } else if (norm(P.s.geo()[0]) < E.R_E + 80) {
      this.log('Dünya atmosferine girdi — görev sona erdi', 'REENTRY'); this.done = true; this.result = { ok: false, reentry: true }; return true;
    }
    return false;
  }
}
