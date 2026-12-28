// Halo profili (Ay bekleme = halo/NRHO, iniş LLO üzerinden; görev tasarımı, design.js):
//   1) t_L; LLO girişi t_P2 = t_L − 700 − (N+½)·P_LLO
//   2) CR3BP halo üyesi -> tarihli efemeris halo referansı (çoklu atış), kalkış perilünü ≈ t_P2 − transfer süresi
//   3) halo -> LLO iki yakışlı transfer (designtransfer.js)
//   4) Dünya -> halo: varış halo üzerinde, varış hız yönü (θ, φ) Newton ile perije/eğim kısıtlarına; NRI Δv = |v_halo − v_varış|
//   5) TLI ve fazlama (varış noktası halo boyunca kayar; halo ve iniş zamanlaması sabit kalır)
import * as E from './engine.js';
import * as CR from './cr3bp.js';
import { HALO_PRESETS, haloMember } from './halo.js';
import { fmt } from './format.js';
import { D2R } from './designcontext.js';
import { findLandingWindow, periselVel } from './designmoon.js';
import { scanBack, setFastAbort, solveBack } from './designback.js';
import { designAt } from './designtli.js';
import { launchRecord, phaseToLaunch, tliRecord } from './designphase.js';
import { raiseOutput } from './designraise.js';
import { findDeparture } from './designtransfer.js';
import { doiDv, pdiDv, sizeLander } from './designvehicle.js';

const { add, sub, scale, dot, cross, norm, unit } = E;
const NRI_PAY = 0.05;                             // km/s: aracın yakıt payının (%3 + 20 m/s) rahatça karşıladığı NRI artışı
const byDv = (a, b) => a.dv - b.dv, byCost = (a, b) => a.cost - b.cost;

// ---------------------------------------------------------------- halo ve takvim
// halo üyesi, periyodu ve iniş takvimi
function* haloSetup(K, tFrom, log) {
  const { preset: key, revs } = K.cfg.moon.halo, preset = HALO_PRESETS[key];
  log(`Halo ailesi: ${preset.name} hesaplanıyor (CR3BP)`, 0.03); yield;
  const orb = haloMember(preset), Ts = orb.T * CR.T_CR, st = orb.stats;
  log(`  periyot ${fmt(st.periodDays, 2)} g, periselen ${fmt(st.rpKm, 0)} km, aposelen ${fmt(st.raKm, 0)} km, kararlılık ν=${fmt(orb.stability, 2)}`, 0.05); yield;
  const hoh = (r) => Math.PI * Math.sqrt(((r + K.R_LLO) / 2) ** 3 / E.MU_M);        // halo noktasından LLO'ya Hohmann süresi
  const landAfter = 4.0 * 86400 + (revs + 1.0) * Ts + hoh(st.raKm) + 700 + (K.N_REV + 0.5) * K.P_LLO;
  const tL = findLandingWindow(tFrom + landAfter, K.moonSite), tP2 = tL - 700 - (K.N_REV + 0.5) * K.P_LLO;
  log(`Aydınlanma penceresi: iniş ~${E.utcString(tL)}; LLO girişi ~${E.utcString(tP2)}`, 0.07); yield;
  return { key, revs, preset, orb, Ts, hoh, tL, tP2 };
}

// ---------------------------------------------------------------- Dünya → halo varışı
// varış durumu: halo üzerinde tA noktası, hız yönü halo hızından θ (Ay'dan dışa), φ (düzlem dışı) derece dönük
function haloArrival(K, ref, tA, [th, ph]) {
  const [rA, vH] = ref.state(tA), ev = unit(vH), ru = unit(rA), er = unit(sub(ru, scale(ev, dot(ru, ev)))), en = cross(ev, er);
  const inHalo = add(scale(ev, Math.cos(ph * D2R) * Math.cos(th * D2R)), scale(er, Math.cos(ph * D2R) * Math.sin(th * D2R)));
  return new E.State(tA, rA, scale(add(inHalo, scale(en, Math.sin(ph * D2R))), periselVel(K, norm(rA))), 'M');
}
const COARSE = [];                               // (θ, φ) kaba ızgarası, derece
for (let ph = -75; ph <= 75; ph += 25) for (let th = -180; th < 180; th += 30) COARSE.push([th, ph]);
// bir adayın çevresinde 7,5° adımlı yerel ızgara; seen: taranmış noktalar
function localGrid([th0, ph0], seen) {
  const loc = [];
  for (let dp = -15; dp <= 15; dp += 7.5) for (let dt = -15; dt <= 15; dt += 7.5) {
    const th = th0 + dt, ph = Math.max(-89, Math.min(89, ph0 + dp)), k = th.toFixed(1) + ',' + ph.toFixed(1);
    if (seen.has(k)) continue;
    seen.add(k); loc.push([th, ph]);
  }
  return loc;
}

// Varış araması: K.arrState'i halo varışına kurar. tA: varış anı, x: (θ, φ), dv: NRI Δv'si (km/s)
class ArrivalSearch {
  constructor(K, H, dep, ref) {
    Object.assign(this, { K, dep, ref, Ts: H.Ts, prov: E.provider() });
    this.planets = this.prov.planets;
    this.fMax = (dep.tD - H.revs * H.Ts - ref.tNri) / H.Ts;        // halo'da en az 'revs' tur kalınsın: varış, ayrılıştan en az revs·T önce
    K.arrState = (tA, x) => haloArrival(K, ref, tA, x);
  }
  nriDv(tA, x) { return norm(sub(this.ref.state(tA)[1], this.K.arrState(tA, x).v)); }
  // hızlı tarama: gezegen çekimi kapalı, Dünya'dan uzaklaşan geri yörüngeler erken bırakılır. Önce kaba ızgara, sonra en iyi dört adayın çevresi
  *scan(tA, inc) {
    setFastAbort(true); this.prov.planets = () => [];
    try {
      const coarse = scanBack(this.K, tA, inc, COARSE), seen = new Set(), cands = []; yield;
      for (const c of coarse.slice(0, 4)) { cands.push(...scanBack(this.K, tA, inc, localGrid(c.x, seen))); yield; }
      return cands.sort(byCost);
    } finally { setFastAbort(false); this.prov.planets = this.planets; }
  }
  // tA'da en ucuz varış çözümü ya da null: birbirinden 5°'den uzak en çok altı adaydan çözülen ilk üçü karşılaştırılır
  *solveAt(tA, inc) {
    const cands = yield* this.scan(tA, inc), sols = [];
    for (const c of cands.slice(0, 6)) {
      if (sols.some((s0) => Math.hypot(s0.x0[0] - c.x[0], s0.x0[1] - c.x[1]) < 5)) continue;
      const sb = solveBack(this.K, tA, c.x, inc); yield;
      if (sb) sols.push({ x: sb.x, x0: c.x, dv: this.nriDv(tA, sb.x) });
      if (sols.length >= 3) break;
    }
    return sols.sort(byDv)[0] || null;
  }
  // fTop ve öncesindeki varış fazlarının (halo turu) en ucuzu
  *bestPhase(fTop, inc, log) {
    const { ref, dep, Ts } = this, tries = [];
    for (const f of [fTop, fTop - 0.125, fTop - 0.25, fTop - 0.5]) {
      const tA = ref.tNri + f * Ts;
      if (tA < ref.t0 + 3600 || tA > dep.tD - 0.2 * Ts) continue;
      const r = yield* this.solveAt(tA, inc);
      if (r) tries.push({ ...r, tA, f });
      log(`  varış fazı ${fmt(f, 2)} (i=${inc}°): ${r ? 'NRI ' + fmt(r.dv * 1000, 0) + ' m/s' : 'çözüm yok'}`, 0.4);
    }
    return tries.sort(byDv)[0] || null;
  }
  // önce istenen kalışla; doğrudan varış geometrisi yoksa varış yarım tur geç (kalış kısalır) -> { x, dv, tA, f, inc, fLim }
  *find(log) {
    const { K, fMax } = this;
    for (const fTop of [fMax, fMax + 0.5]) {
      for (const inc of K.incList.slice(0, fTop === fMax ? 2 : K.incList.length)) {
        const best = yield* this.bestPhase(fTop, inc, log);
        if (best) return { ...best, inc, fLim: fTop };
      }
      log(`  istenen kalışla doğrudan varış bulunamadı; varış yarım tur geciktiriliyor`, 0.42);
    }
    throw new Error('Dünya→halo varış geometrisi çözülemedi');
  }
  // fazı yerel olarak inceltir (±1/16 tur, sıcak başlangıçla)
  *refine(arr) {
    const { K, ref, Ts } = this;
    for (const df of [-1 / 16, 1 / 16]) {
      const tA = arr.tA + df * Ts;
      if (tA < ref.t0 + 3600 || tA > ref.tNri + (arr.fLim + 0.02) * Ts) continue;
      const sb = solveBack(K, tA, arr.x, arr.inc); yield;
      const dv = sb ? this.nriDv(tA, sb.x) : Infinity;
      if (dv < arr.dv) arr = { ...arr, x: sb.x, dv, tA, f: arr.f + df };
    }
    return arr;
  }
}

// ---------------------------------------------------------------- tasarım
export function* designHalo(K, tFrom, log) {
  const H = yield* haloSetup(K, tFrom, log), { Ts, tL, tP2, revs, preset } = H;
  const { dep, ref } = yield* findDeparture(K, H, log);
  const S = new ArrivalSearch(K, H, dep, ref), arr = yield* S.refine(yield* S.find(log));
  log(`Halo varışı: ${E.utcString(arr.tA)} (faz ${fmt(arr.f, 3)}), NRI ~${fmt(arr.dv * 1000, 0)} m/s, eğim ${arr.inc}°, halo'da ~${fmt((dep.tD - arr.tA) / Ts, 2)} tur`, 0.5); yield;
  const skRes = (preset.by === 'period' ? 0.002 : 0.010) * (revs + 1);             // istasyon tutma payı (km/s)
  const boyutla = (nri) => sizeLander(K, nri + skRes + dep.dv1 + dep.dv2, log);
  const fazla = (t, x0) => phaseToLaunch(K, log, {
    t, x0, incT: arr.inc,
    frac: (it) => Math.min(0.95, 0.55 + it * 0.04),
    // varış halo boyunca kayabilir: halo ve iniş zamanlaması sabit kalır
    window: (tA) => [ref.t0 + 3600 - tA, Math.min(ref.tNri + (arr.fLim + 0.05) * Ts, dep.tD - 0.15 * Ts) - tA],
    *rescan(tA, x0, say) {                       // fazlama kaydırması büyükse eski başlangıç tahmini yakınsamayabilir
      const r = yield* S.solveAt(tA, arr.inc);
      return r ? { sol: designAt(K, tA, r.x, arr.inc, say), x0: r.x } : { sol: null, x0 };
    },
    report: (it, o) => `Fazlama ${it + 1}: fırlatma ${E.utcString(o.t_launch)}, azimut ${fmt(o.az, 1)}°, varış kaydırma ${fmt(o.delta / 60, 2)} dk`,
  });
  // Fazlama varışı halo boyunca kaydırınca NRI Δv'si değişir; payı aşan artışta iniş aracının yakıtı yeni değerle baştan hesaplanır (yoksa inişte yakıt biter)
  let nri = arr.dv; boyutla(nri);
  let faz = yield* fazla(arr.tA, arr.x);
  for (let k = 0; k < 3; k++) {
    const yeni = S.nriDv(faz.sol.t_P, faz.sol.xArr);
    if (yeni < nri + NRI_PAY) break;
    log(`  fazlamadan sonra NRI ${fmt(yeni * 1000, 0)} m/s; araç yeniden boyutlandırılıyor`, 0.9); yield;
    nri = yeni; boyutla(nri);
    faz = yield* fazla(faz.sol.t_P, faz.sol.xArr);
  }
  const { sol, opt, chain } = faz;
  return {
    profile: 'HALO',
    TLI: tliRecord(sol),
    ARRIVAL: { t_P: sol.t_P, rP: sol.rP, vP: sol.vP, th: sol.xArr[0], ph: sol.xArr[1], kind: 'halo', vHalo: ref.state(sol.t_P)[1] },
    LAUNCH: launchRecord(K, opt),
    HALO: { preset: H.key, name: preset.name, revs, T: Ts, stats: H.orb.stats, stability: H.orb.stability, patches: ref.patches, tNri: sol.t_P, tDep: dep.tD, depFrom: dep.opt },
    DEP: { t: dep.tD, dv: sub(dep.v0, dep.vD), tP2, rP2: dep.tgt.r, vP2: dep.tgt.v, h: dep.tgt.h, uP: dep.uP, beta: dep.beta, from: dep.opt },
    LLO: { tP: tP2, n: dep.tgt.h },
    t_L: tL, inc: arr.inc, label: E.utcString(opt.t_launch),
    DV: { ...(chain ? { RAISE: chain.dv * 1000 } : {}), TLI: sol.dvTli * 1000, NRI: S.nriDv(sol.t_P, sol.xArr) * 1000, SK: skRes * 1000, DEP: dep.dv1 * 1000, LLOI: dep.dv2 * 1000, DOI: doiDv(K) * 1000, PDI: pdiDv(K) * 1000 },
    ...(chain ? raiseOutput(K, chain, opt.t_ins) : {}),
  };
}
