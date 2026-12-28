// Görev otopilotu: canlı sürüş (mission.js'ten ayrıldı; Mission'a karıştırılır; worker.js çağırır): geçmiş ve ara değer, ilerletme, kullanıcı müdahaleleri.
import * as E from './engine.js';
import { qSlerp } from './attitude.js';
import { fmt } from './format.js';
const { add, sub, scale, norm, unit } = E;

const INIS = new Set(['PDI', 'YAKLASMA', 'SON_INIS']);     // bu evrelerde teması güdüm kendisi izler
const lerp3 = (a, b, s) => (a && b ? [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * s) : b);

export class MissionLive {
  // Sabit fizik: otopilotta fizik adımları ekran saatinden bağımsızdır (hızlı hesapla birebir aynı sonuç);
  // fizik ekranın biraz önünde koşar, ekran iki fizik durumu arasında Hermite ile ara değer alır.
  attachHistory() {
    this.hist = [];
    const push = () => {
      this.hist.push(this.snapshot());
      if (this.hist.length > 4000) this.hist.splice(0, 2000);
    };
    push();
    this.P.onStep = push;
    this.pushHist = push;
  }

  // fiziğin şimdiki durumu (yer merkezli); geçmişin ve ara değerin birimi
  snapshot() {
    const P = this.P, [r, v] = P.s.geo(), st = this.veh.active, A = P.att, dyn = A && A.dynamic;
    return { t: P.s.t, r, v, m: this.veh.mass(), prop: st.prop, k: this.veh.k,
      thr: P.lastThr, u: P.lastU, q: A ? A.q.slice() : null, w: dyn ? A.w.slice() : null, att: dyn ? A.diag() : null,
      rcsUsed: st.rcsUsed || 0, phase: P.phase, dv: P.dvUsed };
  }
  // ekran zamanındaki durum (ara değer)
  stateAt(td) {
    const H = this.hist; if (!H || !H.length) return null;
    let j = H.length - 1;
    while (j > 0 && H[j - 1].t > td) j--;
    if (j === 0 || td >= H[H.length - 1].t) { const x = H[Math.max(0, Math.min(j, H.length - 1))]; return { ...x, t: Math.min(td, x.t) }; }
    return this.between(H[j - 1], H[j], td);
  }
  // iki fizik durumu arasında (bir adım) Hermite ara değer
  between(a, b, td) {
    const h = b.t - a.t, s = Math.max(0, Math.min(1, (td - a.t) / h));
    const h00 = 2 * s ** 3 - 3 * s ** 2 + 1, h10 = s ** 3 - 2 * s ** 2 + s, h01 = -2 * s ** 3 + 3 * s ** 2, h11 = s ** 3 - s ** 2;
    const d00 = 6 * s * s - 6 * s, d10 = 3 * s * s - 4 * s + 1, d01 = -6 * s * s + 6 * s, d11 = 3 * s * s - 2 * s;
    const r = [0, 1, 2].map((k) => h00 * a.r[k] + h10 * h * a.v[k] + h01 * b.r[k] + h11 * h * b.v[k]);
    const v = [0, 1, 2].map((k) => (d00 * a.r[k] + d01 * b.r[k]) / h + d10 * a.v[k] + d11 * b.v[k]);
    // yakış verisi: b adımında uygulanan itki (a→b aralığında sabit tutuldu)
    return { t: td, r, v, m: a.m + (b.m - a.m) * s, prop: a.k === b.k ? a.prop + (b.prop - a.prop) * s : b.prop, k: b.k,
      thr: b.thr, u: b.u, q: a.q && b.q ? qSlerp(a.q, b.q, s) : b.q, w: lerp3(a.w, b.w, s), att: b.att, rcsUsed: b.rcsUsed,
      phase: b.phase, dv: a.dv + (b.dv - a.dv) * s };
  }
  pruneHistory(td) { const H = this.hist; let i = 0; while (i < H.length - 2 && H[i + 1].t < td) i++; if (i > 0) H.splice(0, i); }

  // otopilottan elle uçuşa geçerken fiziği ekran zamanına geri al
  rewindTo(td) {
    const x = this.stateAt(td); if (!x || x.t >= this.P.s.t - 1e-9) return;
    this.restore(x);
    this.hist = this.hist.filter((e) => e.t <= td); this.pushHist();
  }
  // fiziği daha önceki bir duruma (snapshot/between) geri koy
  restore(x) {
    const st = new E.State(x.t, x.r, x.v, this.nbody ? 'N' : 'E');
    if (!this.nbody && norm(sub(x.r, E.moonPos(x.t))) < E.SOI_M) { st.r = sub(x.r, E.moonPos(x.t)); st.v = sub(x.v, E.moonVel(x.t)); st.central = 'M'; }
    this.P.s = st; this.P.h = 1.0;
    if (this.veh.k === x.k) this.veh.active.prop = x.prop;
    this.P.dvUsed = x.dv;
    if (this.P.att && x.q) this.P.att.set(x.q, x.w);
    if (x.rcsUsed != null && this.veh.k === x.k) { const st = this.veh.active; st.rcsUsed = x.rcsUsed; st.dry = (st.dry0 != null ? st.dry0 : st.dry) - x.rcsUsed; }
  }

  // tTarget'e kadar ilerle; bütçe (ms) aşılırsa bırak. Döner: 'COMPUTE' | 'DONE' | null
  advance(tTarget, budgetMs, manualCtrl = null, now = () => Date.now()) {
    if (this.done) { if (this.surf) this.surfaceAdvance(tTarget); return 'DONE'; }
    const t0 = now(), surer = () => this.P.s.t < tTarget - 1e-9 && now() - t0 < budgetMs;
    return this.auto ? this.advanceAuto(surer) : this.advanceManual(tTarget, surer, manualCtrl);
  }
  advanceManual(tTarget, surer, ctrl) {        // elle uçuş: adımlar ekran saatine kırpılır (anında tepki)
    const P = this.P;
    P.tLimit = tTarget;
    while (surer()) {
      const before = this.snapshot();
      P.step(Math.min(1e9, tTarget - P.s.t), ctrl);
      if (this.checkSurface(true, before)) return 'DONE';
    }
    return null;
  }
  advanceAuto(surer) {
    this.P.tLimit = Infinity;
    while (surer()) {
      const r = this.adim();
      if (r === 0) break;
      if (r) return r;
    }
    return this.done ? 'DONE' : null;
  }
  // otopilotun bir adımı ve yüzey denetimi. Döner: 'DONE' | 'COMPUTE' | 0 (saat doldu) | null
  adim() {
    const before = this.snapshot(), r = this.gen.next();
    if (r.done) { this.done = true; return 'DONE'; }
    if (r.value === 'COMPUTE' || r.value === 0) return r.value;
    return !INIS.has(this.P.phase) && this.checkSurface(false, before) ? 'DONE' : null;
  }

  // ---------------------------------------------------------------- kullanıcı müdahaleleri
  setAuto(on, td) {
    if (on === this.auto || this.done) return;
    if (!on) { this.rewindTo(td); this.auto = false; this.P.attFast = true; this.log('Otopilot kapatıldı — elle kontrol', 'AUTO_OFF'); }
    else { this.auto = true; this.takeover++; this.P.attFast = false; this.log('Otopilot yeniden devrede (rota düzeltmeleri o anki durumdan hedefler)', 'AUTO_ON'); }
  }
  perturb(td, dvMps, dir = null) {
    if (this.done) return;
    this.rewindTo(td);
    let d = dir;
    if (!d) { const u = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]; d = unit(u); }
    this.P.s.v = add(this.P.s.v, scale(d, dvMps / 1000));
    this.log(`Bozulma uygulandı: ${fmt(dvMps, 1)} m/s`, 'PERTURB', { dvm: dvMps });
    this.hist = this.hist.filter((e) => e.t < this.P.s.t); this.pushHist();
  }
  manualSeparate(td) { if (this.veh.k < this.veh.stages.length - 1 && !this.done) { this.rewindTo(td); this.separateStage(); this.pushHist(); } }
}
