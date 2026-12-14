// Fiziksel çıkış benzetimi (kalkış canlandırması): düzlemde nokta kütle, ters kare çekim, U.S. Standard Atmosphere 1976, Dünya ile dönen hava,
// sürüklenme, kademeli itki (yanma süreleri, itki/ağırlık, kütle oranı; birinci kademede basınca göre itki), güdüm:
//   dikey yükseliş → eğilme (pitch-over, δ) → hücum açısı sıfır yerçekimi dönüşü (birinci kademe) → üst kademelerde kapalı döngü uç güdüm:
//   kalan süre τ ile istenen düşey ivme a_r = 6 (r1 − r − v_r τ)/τ² + 2 v_r/τ (girişte yarıçap r1, düşey hız 0; E-güdümü / PEG'in düşey kanalı),
//   sin ψ = (a_r + g − v_t²/r) / a_T  (ψ: itkinin yerel ufka göre açısı).
// İki bilinmeyen aynı uçuş üzerinden birlikte çözülür: δ → birinci kademe ayrılma irtifası = roketin gerçek değeri (veh.hSep); itki ölçeği k → girişte eylemsiz hız = v1.
// Saf (DOM yok); test/test_ascent.js Apollo 11 değerleriyle (NASA SP-4029) karşılaştırır.
// Kaynaklar: Wikipedia "Gravity turn"; arXiv 2008.13239 (eğilme programı); NASA NTRS 20180002035 (SLS PEG / doğrusal teğet güdüm);
//            U.S. Standard Atmosphere 1976 (NASA TM-X-74335).

import { MU_E as MU, OMEGA_E as OMEGA } from './geo.js';
const G0 = 9.80665e-3;                                            // km/s²
// ---------------------------------------------------------------- U.S. Standard Atmosphere 1976 (0–86 km; üstü üstel)
const LAYERS = [[0, 288.15, -6.5, 101325], [11, 216.65, 0, 22632.06], [20, 216.65, 1.0, 5474.889], [32, 228.65, 2.8, 868.0187],
  [47, 270.65, 0, 110.9063], [51, 270.65, -2.8, 66.93887], [71, 214.65, -2.0, 3.956420]];
const R_AIR = 287.053, G_STD = 9.80665;
// h: geometrik irtifa (km) → { p (Pa), rho (kg/m³), T (K) }
export function atmosphere(h) {
  if (h < 0) h = 0;
  if (h > 86) { const p86 = 0.37338, rho86 = 6.958e-6, H = 6.5; return { p: p86 * Math.exp(-(h - 86) / H), rho: rho86 * Math.exp(-(h - 86) / H), T: 186.87 }; }
  const hg = 6356.766 * h / (6356.766 + h);                       // jeopotansiyel irtifa
  let L = LAYERS[0]; for (const l of LAYERS) if (hg >= l[0]) L = l;
  const [hb, Tb, lap, pb] = L, dh = hg - hb, T = Tb + lap * dh;
  const p = lap === 0 ? pb * Math.exp(-G_STD * dh * 1000 / (R_AIR * Tb)) : pb * Math.pow(Tb / T, G_STD / (R_AIR * lap / 1000));
  return { p, rho: p / (R_AIR * T), T };
}

// Yakıt her yanma boyunca doğrusal azalır. Kesmede kalan kütlenin drop kadarı
// araçta kalır. İki yanma arasında kütle sabittir. Aralıklar [t0, t1).
function stageState(stages, t) {
  let mass = 1;
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    if (t < s.t0) return { frac: mass, si: -1, left: null, until: s.t0 };
    if (t < s.t1) {
      const left = (s.t1 - t) / (s.t1 - s.t0);
      const relative = left + (1 - left) / s.mr;
      return { frac: mass * relative, si: i, left, relative, until: s.t1 };
    }
    mass *= (s.drop ?? 0.85) / s.mr;
  }
  return { frac: mass, si: -1, left: null, until: Infinity };
}

export function massState(veh, t) {
  const { frac, si, left } = stageState(veh.stages, t);
  return { frac, si, left };
}

function pitch(veh, tgt, delta, t, r, vr, vt, wind, si, thrust) {
  if (si < 0 || t < veh.tVert) return Math.PI / 2;
  if (si === 0) {
    if (t < veh.tVert + veh.tPitch) return Math.PI / 2 - delta * (t - veh.tVert) / veh.tPitch;
    return Math.atan2(vr, wind);
  }
  const tau = Math.max(2, tgt.tEnd - t);
  const ar = 6 * (tgt.r1 - r) / (tau * tau) - 4 * vr / tau;
  const vertical = (ar + MU / (r * r) - vt * vt / r) / thrust;
  return Math.asin(Math.max(-0.9, Math.min(0.9, vertical)));
}

// r km, hızlar km/s. Hava Dünya ile döner. q Pa, beta kg/m², q/beta m/s².
function rates(veh, tgt, delta, k, wE, t, r, vr, vt) {
  const state = stageState(veh.stages, t), stage = veh.stages[state.si];
  const atm = atmosphere(r - tgt.r0), wind = vt - wE * r, vrel = Math.hypot(vr, wind);
  const q = 0.5 * atm.rho * (vrel * 1000) ** 2;
  const drag = vrel ? q / (veh.beta * state.frac * 1000 * vrel) : 0;
  const pressure = state.si === 0 && stage.alt ? 1 + stage.alt * (1 - atm.p / 101325) : 1;
  const thrust = stage ? k * stage.twr * G0 * pressure / state.relative : 0;
  const psi = pitch(veh, tgt, delta, t, r, vr, vt, wind, state.si, thrust);
  const radial = thrust * Math.sin(psi) - drag * vr;
  const tangent = thrust * Math.cos(psi) - drag * wind;
  return {
    ar: radial + vt * vt / r - MU / (r * r), at: tangent - vr * vt / r,
    omega: vt / r, q, vrel, psi, stage: state.si, until: state.until,
    gAx: Math.hypot(radial, tangent) / G0,
  };
}

// Orta nokta (RK2): kütle, atmosfer ve itki yönü ikinci değerlendirmede de güncellenir.
// Kesme veya ateşleme anını adımın içinde bırakma. Çizim de o anda yeni duruma geçer.
function fly(veh, tgt, delta, k, record = false) {
  const wE = OMEGA * Math.cos(tgt.inc * Math.PI / 180);
  let r = tgt.r0, th = 0, vr = 0, vt = wE * r, t = 0;
  const out = record ? [] : null;
  let h1;
  let maxQ = { q: 0, t: 0, h: 0 };
  while (true) {
    if (t === veh.stages[0].t1) h1 = r - tgt.r0;
    const a = rates(veh, tgt, delta, k, wE, t, r, vr, vt);
    if (record) {
      const { q, vrel, psi, stage, gAx } = a, h = r - tgt.r0;
      if (q > maxQ.q) maxQ = { q, t, h };
      out.push({ t, r, th, vr, vt, h, q, psi, stage, vrel, gAx });
    }
    if (t >= tgt.tEnd) break;
    const end = Math.min(t + 0.5, a.until, tgt.tEnd), dt = end - t, half = dt / 2;
    const vrMid = vr + half * a.ar;
    const mid = rates(veh, tgt, delta, k, wE, t + half, r + half * vr, vrMid, vt + half * a.at);
    r += dt * vrMid;
    th += dt * mid.omega;
    vr += dt * mid.ar;
    vt += dt * mid.at;
    t = end;
    if (r < tgt.r0 - 0.01) { r = tgt.r0; vr = Math.max(0, vr); }
  }
  return { r, th, vr, vt, out, maxQ, h1 };
}
// hedefe uyan güdümü çöz; dönüş: { x: [δ, k], res, samples, maxQ, ok, h1 }
export function solveAscent(veh, tgt) {
  const sep = { ...tgt, tEnd: veh.stages[0].t1 };
  // İlk tahminde yalnız ilk kademeyi çöz. Sonraki yinelemelerde her iki
  // artık da aynı uçuşun kesme ve yörüngeye giriş durumlarından gelir.
  let lo = 0.001, hi = 0.8;
  for (let j = 0; j < 30; j++) {
    const angle = Math.sqrt(lo * hi);
    if (fly(veh, sep, angle, 1).h1 > veh.hSep) lo = angle;
    else hi = angle;
  }
  const G = (logAngle, scale) => {
    const e = fly(veh, tgt, Math.exp(logAngle), scale);
    return [(e.h1 - veh.hSep) / 10, (Math.hypot(e.vr, e.vt) - tgt.v1) * 10];
  };
  let d = Math.sqrt(lo * hi), k = 1;
  let ld = Math.log(d), g = G(ld, k), n0 = Math.hypot(...g);
  for (let it = 0; it < 30 && n0 > 1e-4; it++) {
    const ga = G(ld + 1e-3, k), gb = G(ld, k + 1e-4);
    const J = [[(ga[0] - g[0]) / 1e-3, (gb[0] - g[0]) / 1e-4], [(ga[1] - g[1]) / 1e-3, (gb[1] - g[1]) / 1e-4]], det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
    if (!Number.isFinite(det) || Math.abs(det) < 1e-14) break;
    const dl = (-g[0] * J[1][1] + g[1] * J[0][1]) / det, dk = (-g[1] * J[0][0] + g[0] * J[1][0]) / det;
    // Bileşenleri ayrı kırpmak Newton yönünü bozup hatayı artırabilir.
    let st = 1 / Math.max(1, Math.abs(dl) / 0.5, Math.abs(dk) / 0.05), ok = false;
    for (let ls = 0; ls < 10; ls++, st /= 2) {
      const gn = G(ld + st * dl, k + st * dk), nn = Math.hypot(...gn);
      if (nn < n0) {
        ld += st * dl; k += st * dk; g = gn; n0 = nn; ok = true;
        break;
      }
    }
    if (!ok) break;
  }
  d = Math.exp(ld);
  const e = fly(veh, tgt, d, k, true);
  const res = Math.hypot((e.r - tgt.r1) / 10, e.vr * 10, (Math.hypot(e.vr, e.vt) - tgt.v1) * 10);
  const ok = Math.abs(e.r - tgt.r1) < 1 && Math.abs(e.vr) < 0.08 && Math.abs(Math.hypot(e.vr, e.vt) - tgt.v1) < 0.01;   // 1 km, 80 m/s düşey, 10 m/s hız (kalan fark canlandırmada yumuşakça birleşir)
  return { x: [d, k], res, samples: e.out, maxQ: e.maxQ, ok, thEnd: e.th, h1: e.h1 };
}
// örneklerden t (gerçek s) anı: doğrusal ara değer
export function sampleAt(samples, t) {
  if (t <= samples[0].t) return samples[0];
  if (t >= samples.at(-1).t) return samples.at(-1);
  let lo = 0, hi = samples.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (samples[m].t <= t) lo = m; else hi = m; }
  const a = samples[lo], b = samples[hi], u = Math.min(1, Math.max(0, (t - a.t) / ((b.t - a.t) || 1)));
  // Ateşleme ve kesmede konum/hız sürekli, itki yönü ve yük kesiklidir.
  const o = { ...a };
  for (const k of Object.keys(a)) {
    if (k === 'stage' || (a.stage !== b.stage && (k === 'psi' || k === 'gAx'))) continue;
    if (typeof a[k] === 'number') o[k] += (b[k] - a[k]) * u;
  }
  return o;
}
