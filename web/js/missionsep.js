// Görev otopilotu: kademe ayrılması ve ayrılan kademeler (mission.js'ten ayrıldı; Mission'a karıştırılır; fizik separation.js).
import * as E from './engine.js';
import { qFromZ } from './attitude.js';
import { massProps, freeRot } from './rigidbody.js';
import { SEP, SpentStage, springSplit, tipOff, ccamDir, sepAxis, timeline } from './separation.js';
import { fmt } from './format.js';
const { add, sub, scale, dot, norm, unit, mv, mtv } = E;

const H_ATM = 80;                                          // km: Dünya'ya dönen kademe burada atmosfere girmiş sayılır
// en yakın cismin yüzeyine uzaklık ve oraya en erken varış süresi
function nearestBody(s) {
  const [r, v] = s.geo(), rs = sub(r, E.moonPos(s.t)), moon = norm(rs) < E.SOI_M;
  const x = moon ? rs : r, w = moon ? sub(v, E.moonVel(s.t)) : v, R = moon ? E.R_M : E.R_E + H_ATM, mu = moon ? E.MU_M : E.MU_E, n = norm(x);
  return { moon, alt: n - R, tMin: (n - R) / Math.sqrt(dot(w, w) + 2 * mu * Math.max(0, 1 / R - 1 / n)), x };
}

export class MissionSep {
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

  // etkin kademeyi ayır (sonraki kademe varsa): TLI kademesi TLI kesmeden 610 s sonra (Artemis I), iki kademeli inişte Ay yörünge kademesi PDI'dan önce.
  // Kelepçe bandı açılır, yaylar ayrılma ekseni (yığının gövde +z ekseni; süzülmede TLI'dan sonra ileri, inişte geri yönelimli) boyunca SEP.dvRel bağıl hız verir;
  // momentum korunur (separation.js springSplit): iniş aracı +Δv_L, kademe −Δv_S, kütlelerle ters orantılı. 6-DOF'ta iki gövde ayrılma dönmesi (tip-off) alır:
  // iniş aracı SEP.tipL (Atlas V sınırları içinde), kademe eşit ve zıt açısal momentum. TLI kademesi kendi tutum denetimiyle uçan bir SpentStage olur (CCAM, bertaraf,
  // boşaltma, pasifleştirme, takla); Ay yörünge kademesi ayrılır ayrılmaz denetimsizdir (torksuz serbest dönme). Döner: şimdi ayrıldıysa true.
  // k: ayrılması istenen kademe; etkin kademe o değilse (daha önce ayrılmışsa) hiçbir şey atılmaz.
  separateStage(k = this.veh.k) {
    const st = this.veh.stages[k];
    if (k !== this.veh.k || k >= this.veh.stages.length - 1) return false;
    if (this.compat) this.separateCompat(k, st); else this.separateSpring(k, st);
    return true;
  }
  // boş kademenin itkisiz yayınımı
  coastStage(s, st, hMax) { return this.prop(s, new E.Vehicle([{ name: 'kademe', dry: st.dry, prop: st.prop, T: 0, isp: 1 }]), hMax); }
  // ayrılan kademeyi listeye ekle ve ayrılma anını yaz
  addDebris(k, name, d) {
    const t = this.P.s.t;
    this.debris.push(Object.assign(d, { id: this.debris.length, kind: k === 0 ? 'tli' : 'orb', name, P: this.stageP, t }));
    if (k === 0) this.t_sep = t; else this.t_sep2 = t;
  }
  // Python sürümü: kademe 0,5 m/s geri, iniş aracına itki yok
  separateCompat(k, st) {
    const sst = this.P.s.copy(); sst.v = sub(sst.v, scale(unit(sst.v), 0.0005));
    this.stageP = this.coastStage(sst, st, 1800.0);
    this.addDebris(k, st.name, { q: null, rot: null });
    this.veh.separate(); this.log(`${st.name} ayrıldı`, k === 0 ? 'SEP' : 'SEP2');
  }
  separateSpring(k, st) {
    const P = this.P, axis = sepAxis(P), mS = st.dry + st.prop, mL = this.veh.mass() - mS, { dvL, dvS } = springSplit(mL, mS);
    const sst = P.s.copy(); sst.v = sub(sst.v, scale(axis, dvS));
    const q = P.att ? P.att.q.slice() : null, { w, I } = this.tipOffSpin(k, st);
    const sep = { t: P.s.t, axis, dvL, dvS, mL, mS, vS: sst.v.slice(), vL: add(P.s.v, scale(axis, dvL)), v0: P.s.v.slice() };
    this.veh.separate();
    P.s.v = sep.vL.slice();
    if (this.pushHist) this.pushHist();                                 // ayrılma anı: yay itişi sonrası durum (ekran ara değeri sıçramayı karıştırmasın)
    const mms = { dvL: dvL * 1000, dvS: dvS * 1000 };
    if (k === 0) {
      const ucus = (s, v) => this.prop(s, v, 1800.0, 1.0);
      const S = this.stage = this.stageP = new SpentStage(sst, st, q || qFromZ(axis), w, axis, ccamDir(P.s.geo()[0], axis), ucus, { mL, mS, dvL, dvS });
      this.addDebris(k, st.name, { S, q, sep, get rot() { return S.rot; } });
      this.log(`${st.name} ayrıldı`, 'SEP', mms);
      this.log(`Kelepçe bandı açıldı: yaylar ${fmt(SEP.dvRel, 1)} m/s bağıl hız verdi (iniş aracı +${fmt(dvL * 1e6, 0)} mm/s, kademe −${fmt(dvS * 1e6, 0)} mm/s, momentum korunur); kademede ${fmt(st.prop, 0)} kg yakıt`, 'SEP-SPRING');
    } else {
      this.stageP = this.coastStage(sst, st, 60.0);
      this.addDebris(k, st.name, { q, rot: I && { q: q.slice(), w, I, t: P.s.t }, sep });
      this.log(`${st.name} ayrıldı (irtifa ${fmt(norm(P.s.seleno()[0]) - this.site.r, 1)} km, ${fmt(st.prop, 0)} kg yakıt atıldı); iniş kademesi ${fmt(this.veh.mass(), 0)} kg`, 'SEP2', mms);
    }
  }
  // ayrılma dönmesi (yalnız 6-DOF): kalan araç payını hemen alır; döner: kademenin açısal hızı ve eylemsizliği (kademe tek başına: kendi rolü ve geometrisi)
  tipOffSpin(k, st) {
    const A = this.P.att;
    if (!A || !A.dynamic) return { w: [0, 0, 0], I: null };
    const I = massProps([{ ...st }], 0).I, tip = tipOff(massProps(this.veh.stages, k + 1).I, I), w = add(A.w, tip.wS);
    A.w = add(A.w, tip.wL);
    A.mode = 'dyn'; A.cPrev = null;
    return { w, I };
  }
  // ayrılan TLI kademesinin işleri: kademe kendi yayınımıyla uçar; görev her işin anında kademeyi oraya dek ilerletir ve kaydeder
  *stageEvents() {
    const S = this.stage, t0 = S.t0;
    const at = function* (self, dt, key, msg) { self.tNext = t0 + dt; yield* self.until(t0 + dt); S.runUntil(t0 + dt); self.log(msg(), key); };
    yield* at(this, SEP.turn0, 'SEP-TURN', () => 'TLI kademesi CCAM yönelimine dönüyor (90°, itici gazı iniş aracından uzağa)');
    yield* at(this, SEP.ccam0, 'SEP-CCAM', () => `TLI kademesi CCAM: 4 × 27 N hidrazin iticisi ${fmt(SEP.ccam1 - SEP.ccam0, 0)} s`);
    yield* at(this, SEP.ccam1, 'SEP-CCAM_END', () => `TLI kademesi CCAM tamam: iniş aracına uzaklık ${fmt(this.stageRange() * 1000, 0)} m`);
    yield* this.stageDisposal();
    const T = S.tl;
    this.plan = this.plan.filter((p) => !/^SEP-/.test(p.key));
    this.plan.splice(this.plan.findIndex((p) => p.key === 'SEP') + 1, 0, ...this.sepPlan(t0, S).slice(1));
    if (T.bd) yield* at(this, T.bd[0], 'SEP-BD', () => `TLI kademesi kalan ${fmt(S.st.prop, 0)} kg LOX/LH2'yi motordan boşaltıyor`);
    this.tNext = t0 + T.eom; yield* this.until(t0 + T.eom); S.runUntil(t0 + T.eom); if (!S.rot) S.passivate();
    this.log(`TLI kademesi pasifleştirildi: görev sonu, tutum denetimi kapandı, denetimsiz süzülüyor (iniş aracına uzaklık ${fmt(this.stageRange(), 1)} km)`, 'SEP-EOM');
  }
  // bertaraf yakışı (kademenin ana motoru): stageDisposalPlan çözer; çözüm yoksa yakış yapılmaz
  *stageDisposal() {
    const S = this.stage, plan = this.stageDisposalPlan ? this.stageDisposalPlan() : null;
    if (plan && plan.dv) S.setDisposal(plan.dv);
  }
  // ayrılan TLI kademesinin iniş aracına uzaklığı (km): kademe şimdiki görev anına ilerletilir
  stageRange() {
    const S = this.stage; if (!S) return null;
    if (S.s.t < this.P.s.t) S.runUntil(this.P.s.t);
    const Q = this.prop(this.P.s.copy(), E.dummyVehicle(), 60.0); Q.runUntil(S.s.t);
    return norm(sub(S.s.geo()[0], Q.s.geo()[0]));
  }
  // ayrılan kademenin t anındaki yönelimi: TLI kademesi görev sonuna dek kendi denetimiyle, sonra (ve Ay yörünge kademesi hep) torksuz serbest dönme (Euler denklemleri);
  // kinematik/yönelimsiz modelde Ay yörünge kademesinin yönelimi ayrıldığı andaki gibi sabit kalır
  debrisQ(d, t) {
    if (d.S) return d.S.qAt(t) || d.q;
    const r = d.rot; if (!r) return d.q;
    if (t > r.t + 1e-9) { const s = freeRot(r.q, r.w, r.I, t - r.t); r.q = s.q; r.w = s.w; r.t = t; }
    return r.q;
  }

  // Ayrılan kademelerin t anındaki durumu (ekran için): { id, kind, name, r, q }. Yüzeye varan kademe orada durur: Ay'a çarpan, çarpma noktasında Ay'la birlikte döner;
  // Dünya atmosferine giren listeden düşer. Varış günlüğe yazılır.
  debrisAt(t) {
    const out = [];
    for (const d of this.debris) {
      if (d.t > t + 1e-6) continue;
      if (!d.end) this.advanceDebris(d, t);
      if (d.end && !d.end.rMe) continue;
      const r = d.end ? add(mtv(E.moonIcrfToMe(t), d.end.rMe), E.moonPos(t)) : d.P.s.geo()[0];
      out.push({ id: d.id, kind: d.kind, name: d.name, r, q: d.end ? d.end.q : this.debrisQ(d, t) });
    }
    return out;
  }
  // kademeyi t'ye dek ilerlet; yüzeye ya da atmosfere varırsa d.end
  advanceDebris(d, t) {
    const S = d.P;
    while (t - S.s.t > 1e-9) {
      const a = nearestBody(S.s);
      if (a.alt <= 0) { this.endDebris(d, a); return; }
      S.runUntil(Math.min(t, S.s.t + Math.max(0.5, a.tMin)));
    }
  }
  endDebris(d, { moon, x }) {
    const { t } = d.P.s;
    d.end = { t, rMe: moon ? mv(E.moonIcrfToMe(t), scale(unit(x), E.R_M)) : null, q: this.debrisQ(d, t) };
    const ev = { t, utc: E.utcString(t), phase: this.P.phase, key: 'DEBRIS_END', msg: moon ? `${d.name} Ay yüzeyine çarptı` : `${d.name} Dünya atmosferine girdi`, m: this.veh.mass(), dv: this.P.dvUsed };
    const i = this.events.findIndex((e) => e.t > t);
    this.events.splice(i < 0 ? this.events.length : i, 0, ev);                 // günlük zamana göre sıralıdır (ekran sırayla okur)
  }
}
