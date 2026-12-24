// Önleme görevi (saf; DOM yok, Node'da sınanır: test/test_intercept.js): Dünya'dan asteroide giden kinetik çarpıcının fırlatma penceresi (porkchop).
//   Her (fırlatma günü, uçuş süresi) için Güneş merkezli iki cisimli Lambert yörüngesi: Dünya'nın o günkü konumundan asteroidin varış günündeki konumuna.
//   Kalkış: v∞ = v₁ − v⊕, C3 = |v∞|² (roketin bu enerjide taşıyabileceği yük: rockets.js › c3Capacity). Varış: çarpıcının asteroide göre hızı U = v₂ − v_ast.
//   Momentum aktarımı (başa baş çarpma, yüzey normali U boyunca kabulü): Δv = β·m·U / (M + m) — yönü çarpma hızının yönüdür, asteroidin yörünge yönü değil.
//   Etki: yakın geçişte B-düzlemindeki kayma = |S(t_varış)·Δv|, S = J·Φ(CA, t)[:, 3:6] (deflectwork.js, durum geçiş matrisi).
// Sınırlar (belgede): Dünya'nın çekim kuyusundan çıkış ve fırlatma yerinin enlemine göre kalkış asimptotu sapması (DLA) modellenmez; tek tur; ara manevra yok.
import { lambert } from './lambert.js';
import { cross, norm, sub, scale } from './vec3.js';

export const GM_SUN = 132712440041.279419;

// o: { L: kalkış anları (s), K: varış örgüsü (s, artan), kOf(i, j) → varış örgüsü indisi, nT,
//      earth(i) → [r, v] (Güneş merkezli, km, km/s), ast(k) → [r, v], S(k) → 2×3 (km kayma / (km/s)) ya da null,
//      cap(C3) → kg ya da null, beta, M (kg), c3Max,
//      caps: [[ad, cap(C3)]] (isteğe bağlı: birden çok roket; Lambert örgüsü bir kez çözülür, her roket yalnız taşıdığı kütleyle ayrışır) }
// Dönüş: { nL, nT, C3, U, m, shift (Float64Array nL·nT; NaN: çözüm yok), best, bests: { ad: en iyi hücre | null } (caps verildiyse) }
export function porkchop(o) {
  const nL = o.L.length, nT = o.nT, N = nL * nT;
  const C3 = new Float64Array(N).fill(NaN), U = new Float64Array(N).fill(NaN), m = new Float64Array(N).fill(NaN), shift = new Float64Array(N).fill(NaN);
  let best = null;
  const caps = o.caps || [], bests = Object.fromEntries(caps.map(([id]) => [id, null]));
  const cell = (i, j, k, n, tof, c3, un, uh, mass, sh) => ({ i, j, k, n, etL: o.L[i], etA: o.K[k], tofDays: tof / 86400, C3: c3, vinf: Math.sqrt(c3), U: un, uDir: uh, m: mass, dvMps: o.beta * mass * un / (o.M + mass) * 1000, shift: sh });
  for (let i = 0; i < nL; i++) {
    const [rE, vE] = o.earth(i), h = cross(rE, vE);
    for (let j = 0; j < nT; j++) {
      const k = o.kOf(i, j); if (k == null || k < 0 || k >= o.K.length) continue;
      const tof = o.K[k] - o.L[i]; if (!(tof > 0)) continue;
      const [rA, vA] = o.ast(k), sol = lambert(rE, rA, tof, GM_SUN, h); if (!sol) continue;
      const vinf = sub(sol.v1, vE), c3 = vinf[0] ** 2 + vinf[1] ** 2 + vinf[2] ** 2;
      if (!(c3 <= (o.c3Max ?? 200))) continue;
      const u = sub(sol.v2, vA), un = norm(u), mass = o.cap ? o.cap(c3) : o.m0;
      const n = i * nT + j; C3[n] = c3; U[n] = un;
      const Sk0 = caps.length && o.S ? o.S(k) : null;
      if (Sk0) {                                                       // her roket: aynı yol, kendi kütlesi (kayma kütleyle doğrusal değil: Δv = β·m·U/(M + m))
        const uh = scale(u, 1 / un), g = Math.hypot(Sk0[0][0] * uh[0] + Sk0[0][1] * uh[1] + Sk0[0][2] * uh[2], Sk0[1][0] * uh[0] + Sk0[1][1] * uh[1] + Sk0[1][2] * uh[2]);
        for (const [id, cp] of caps) { const mm = cp(c3); if (!(mm > 0)) continue; const sh = g * o.beta * mm * un / (o.M + mm); if (!bests[id] || sh > bests[id].shift) bests[id] = cell(i, j, k, n, tof, c3, un, uh, mm, sh); }
      }
      if (!(mass > 0)) continue;
      m[n] = mass;
      const dv = o.beta * mass * un / (o.M + mass), uh = scale(u, 1 / un), Sk = o.S ? o.S(k) : null;
      if (Sk) {
        const sx = Sk[0][0] * uh[0] + Sk[0][1] * uh[1] + Sk[0][2] * uh[2], sz = Sk[1][0] * uh[0] + Sk[1][1] * uh[1] + Sk[1][2] * uh[2];
        shift[n] = Math.hypot(sx, sz) * dv;
        if (!best || shift[n] > best.shift) best = cell(i, j, k, n, tof, c3, un, uh, mass, shift[n]);
      }
    }
  }
  return { nL, nT, C3, U, m, shift, best, ...(caps.length ? { bests } : {}) };
}
// Örgünün en iyi hücresini iki yönde birer güne dek sıklaştır (desen araması): uzun aralıklarda örgü adımı haftalardır, fırlatma penceresi ise günlerle ölçülür.
// o: { earthAt(et), astAt(et) → [r, v], SAt(et) → 2×3, cap, beta, M, c3Max, etMin, etMax (varış), tofMin, tofMax (s) }; b: porkchop hücresi; adim: ilk adım (gün)
// Dönüş: aynı biçimde hücre (etL, etA, tofDays, C3, vinf, U, uDir, m, dvMps, shift); hiçbir komşu iyi değilse b'nin kendisi
export function sikistir(o, b, adim) {
  const DAY = 86400, bak = new Map();
  const dene = (etL, etA) => {
    const tof = etA - etL, ad = etL + '|' + etA;
    if (etL < o.etMin - 1 || etA > o.etMax + 1 || tof < o.tofMin - 1 || tof > o.tofMax + 1) return null;
    if (bak.has(ad)) return bak.get(ad);
    const [rE, vE] = o.earthAt(etL), [rA, vA] = o.astAt(etA), t = transfer(rE, vE, rA, vA, tof); let c = null;
    const m = t && t.C3 <= o.c3Max ? o.cap(t.C3) : 0;
    if (m > 0) {
      const S = o.SAt(etA), uDir = scale(t.u, 1 / t.U), dv = o.beta * m * t.U / (o.M + m);
      c = { etL, etA, tofDays: tof / DAY, C3: t.C3, vinf: Math.sqrt(t.C3), U: t.U, uDir, m, dvMps: dv * 1000, shift: dv * Math.hypot(...S.map((q) => q[0] * uDir[0] + q[1] * uDir[1] + q[2] * uDir[2])) };
    }
    bak.set(ad, c); return c;
  };
  let en = b;
  for (let h = Math.max(1, Math.round(adim)); h >= 1; h = Math.floor(h / 2)) {
    for (let tur = 0; tur < 50; tur++) {
      let y = en;
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (i || j) { const c = dene(en.etL + i * h * DAY, en.etA + j * h * DAY); if (c && c.shift > y.shift) y = c; }
      if (y === en) break; en = y;
    }
  }
  return en;
}
// tek bir aktarım (doğrulama ve ayrıntı için): kalkış ve varış durumlarından C3, U
export function transfer(rE, vE, rA, vA, tof) {
  const sol = lambert(rE, rA, tof, GM_SUN, cross(rE, vE)); if (!sol) return null;
  const vinf = sub(sol.v1, vE), u = sub(sol.v2, vA);
  return { C3: vinf[0] ** 2 + vinf[1] ** 2 + vinf[2] ** 2, vinf, U: norm(u), u, v1: sol.v1, v2: sol.v2 };
}
