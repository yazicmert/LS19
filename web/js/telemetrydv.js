// Uçuş telemetrisinin Δv bütçesi (telemetry.js): kademelerin roket denklemiyle kalan Δv'si, planlı manevraların durumu ve kademe payları.
import { G0 } from './engine.js';
import { dvKeys } from './dvbudget.js';

// Kademe başına kalan Δv (km/s): etkin kademe şimdiki kütle ve yakıtla, sonrakiler tam yakıtla (arkalarındaki kademeler yük).
// Atılmış kademe (j < k) için null. stages: [{dry, prop, T, isp}], k: etkin kademe, mNow/propNow: etkin kademenin şimdiki toplam kütlesi/yakıtı.
export function stageDvs(stages, k, mNow, propNow) {
  return stages.map((st, j) => {
    if (j < k) return null;
    let payload = 0;
    for (let i = j + 1; i < stages.length; i++) payload += stages[i].dry + stages[i].prop;
    const prop = j === k ? propNow : st.prop, m0 = j === k ? mNow : st.dry + st.prop + payload, c = st.isp * G0;
    return { dv: prop > 0 ? c * Math.log(m0 / (m0 - prop)) : 0, prop, m0, c };
  });
}

// ------------------------------------------------------------------ planlı manevralar
// başlangıç ve bitiş olayı olan yakışlar
const BURN_PAIRS = { TLI: ['TLI', 'TLI_CUT'], LOI: ['LOI', 'LOI_END'], LLOI: ['LOI', 'LOI_END'], NRI: ['NRI', 'NRI_END'], DOI: ['DOI', 'DOI_END'], PDI: ['PDI', 'INDI'] };
const YAPILMADI = { used: 0, done: false };

// Olay kaydından manevraların durumu: durum(key) → { used (m/s), done }. dvNow: şimdiye kadar harcanan Δv (km/s)
class ManevraKaydi {
  constructor(design, events, dvNow) { this.design = design; this.events = events; this.dvNow = dvNow; }
  olay(key) { return this.events.find((e) => e.key === key); }
  // bas olayından son olayına (yoksa şimdiye) kadar harcanan, m/s
  harcanan(bas, son) { return son ? (son.dv - bas.dv) * 1000 : Math.max(0, (this.dvNow - bas.dv) * 1000); }
  // başlangıç olayı planlı Δv'yi (dvm) taşıyan kısa yakışlar (MCC, SK, DEP): olaydan beri uygulanan Δv, planlıyı geçmez
  kisaHarcanan(e) { return Math.min(e.dvm || 0, Math.max(0, (this.dvNow - e.dv) * 1000)); }
  kisaYakis(e) {
    const used = this.kisaHarcanan(e);
    return { used, done: used >= (e.dvm || 0) - 1e-6 };
  }
  ciftYakis([bas, son]) {
    const a = this.olay(bas), b = this.olay(son);
    return a ? { used: this.harcanan(a, b), done: !!b } : YAPILMADI;
  }
  duzeltme(key) {
    const e = this.olay(key);
    return e ? this.kisaYakis(e) : { used: 0, done: !!this.olay(key + '_SKIP') };
  }
  yukseltme() {
    const cuts = this.events.filter((e) => /^RAISE-\d+_CUT$/.test(e.key)), n = this.design?.RAISE ? this.design.RAISE.n : 0;
    const used = this.events.filter((e) => /^RAISE-\d+$/.test(e.key)).reduce((a, e) => a + this.harcanan(e, cuts.find((c) => c.key === e.key + '_CUT')), 0);
    return { used, done: n > 0 && cuts.length >= n };
  }
  istasyonTutma() {
    const used = this.events.filter((e) => /^SK-\d+$/.test(e.key)).reduce((a, e) => a + this.kisaHarcanan(e), 0);
    return { used, done: !!(this.olay('DEP') || this.olay('DEP_SKIP')) };
  }
  ayrilis() {
    const e = this.olay('DEP');
    return e ? this.kisaYakis(e) : YAPILMADI;
  }
  durum(key) {
    if (BURN_PAIRS[key]) return this.ciftYakis(BURN_PAIRS[key]);
    if (/^MCC-\d$/.test(key)) return this.duzeltme(key);
    if (key === 'RAISE') return this.yukseltme();
    if (key === 'SK') return this.istasyonTutma();
    return key === 'DEP' ? this.ayrilis() : YAPILMADI;
  }
}

// manevrayı yapan kademe. 0: TLI kademesi, 1: iniş aracı ya da Ay yörünge kademesi, 2: iniş kademesi (3 kademeli araçta PDI son kademededir)
function manevraKademesi(key, kademeSayisi) {
  if (key === 'RAISE' || key === 'TLI') return 0;
  return key === 'PDI' && kademeSayisi > 2 ? 2 : 1;
}

// Planlı manevraların durumu: her kalem için nominal Δv, şimdiye kadar yapılan, bitti mi, kalan (m/s) ve kademe.
// nominal: bozulmasız uçuşun manevra Δv'leri (dvFromEvents biçimi); yoksa tasarımın tahmini. events: görev olayları (key, dv km/s, dvm m/s).
export function dvProgress(design, nominal, events, dvNow) {
  const kayit = new ManevraKaydi(design, events, dvNow), kademeSayisi = design?.STAGES ? design.STAGES.length : 2;
  return dvKeys(design).map((key) => {
    const { used, done } = kayit.durum(key), nom = nominal?.[key] ?? design?.DV?.[key] ?? 0;
    return { key, stage: manevraKademesi(key, kademeSayisi), nom, used, done, rem: done ? 0 : Math.max(0, nom - used) };
  });
}

// ------------------------------------------------------------------ kademe payları
// Tasarım payı (m/s), kademe başına: dolu kademenin roket denklemi Δv'si − o kademenin planlı manevralarının toplamı. Görev başında pay budur.
export function dvBaseline(design, nominal, stages) {
  const prog = dvProgress(design, nominal, [], 0), full = stageDvs(stages, 0, stages.reduce((a, s) => a + s.dry + s.prop, 0), stages[0].prop);
  return full.map((s, j) => (s ? s.dv * 1000 - prog.filter((p) => p.stage === j).reduce((a, p) => a + p.nom, 0) : null));
}
// Kademe başına Δv payı (m/s): kalan Δv (roket denklemi) − o kademenin yapacağı planlı manevraların kalanı. Bozulmasız uçuşta sabit kalır
// (harcanan Δv hem kalandan hem gereksinimden düşer); plan dışı harcama (bozulma, elle yakış) payı azaltır. unplanned = tasarım payı − şimdiki pay.
function dvMargins(progress, sd, base = null) {
  const rows = [];
  sd.forEach((s, j) => {
    if (!s) return;
    const req = progress.filter((p) => p.stage === j).reduce((a, p) => a + p.rem, 0), avail = s.dv * 1000, margin = avail - req;
    rows.push({ stage: j, avail, req, margin, base: base ? base[j] : null, unplanned: base && base[j] != null ? base[j] - margin : null });
  });
  return rows;
}
// Görev Δv bütçesi: planlı manevra durumları ve kademe payları (UI ve testler için tek giriş)
export function dvBudget(design, nominal, events, s, stages) {
  const progress = dvProgress(design, nominal, events, s.dv);
  return { progress, rows: dvMargins(progress, stageDvs(stages, s.k, s.m, s.prop), dvBaseline(design, nominal, stages)) };
}
