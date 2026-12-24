// Görev tasarımı (her tarih ve her görev yapılandırması için, tarayıcıda).
// Modüler: Dünya park yörüngesi (irtifa, eğim, tur) + Ay bekleme yörüngesi (alçak dairesel LLO ya da halo/NRHO) + iniş.
//  Apollo profili (Ay bekleme = LLO):
//   1) Aydınlanma penceresi: Apollo 11 yerinde Güneş ~12° yükselirken iniş -> t_L
//   2) Varış: t_L'de iniş yerini içeren LLO düzleminde (β ile döndürülmüş, J2 düğüm kaymasıyla geri alınmış) periselen;
//      geriye yayınımla Dünya perijesine (h_park, i hedefi) Newton (uP, β)
//   3) TLI sonlu yakış: yakın alan eşlemesi + t_P−8 sa uzak alan konum hedeflemesi
//   4) KSC LC-39B fırlatma fazlaması -> t_P kaydırması
//  Halo profili (Ay bekleme = halo/NRHO, iniş LLO üzerinden):
//   1) t_L; LLO girişi t_P2 = t_L − 700 − (N+½)·P_LLO
//   2) CR3BP halo üyesi -> tarihli efemeris halo referansı (çoklu atış), kalkış perilünü ≈ t_P2 − transfer süresi
//   3) Halo -> LLO iki yakışlı transfer: kalkış anı, LLO varış noktası (uP) ve düzlem (β) Nelder–Mead ile en az Δv
//   4) Dünya -> halo: varış halo üzerinde, varış hız yönü (θ, φ) Newton ile perije/eğim kısıtlarına; NRI Δv = |v_halo − v_varış|
//   5) TLI ve fazlama (varış noktası halo boyunca kayar; halo ve iniş zamanlaması sabit kalır)
//  Araç boyutlandırma: Δv bütçesinden iniş aracı ve TLI kademesi yakıtı (varsayılandan küçük olmaz).
import * as E from './engine.js';
import { STAGES as BASE_STAGES } from './mission.js';
import { siteOf, validSite, DEFAULT_SITE, lunarTimes } from './moonsite.js';
const LUNATION_RETRY = 29.6 * 86400;                 // s: sonraki aydınlanma penceresi (kameri ay 29,53 gün; arama başlangıcı önceki pencereyi kesin geçsin)
import { ROCKETS, DEFAULT_ROCKET, stageRecord, parkPropellant, rocketOf, CUSTOM_ID, validCustom, setCustomRocket } from './rockets.js';
import { LEGACY_SITE, minIncl, incPenalty, padAllowed, homeSite, inclRange, azInRange } from './pads.js';
import { HALO_PRESETS, haloMember, ephemerisHalo } from './halo.js';
import * as CR from './cr3bp.js';
import { solve as linSolve } from './linalg.js';
import { lambert } from './lambert.js';
import { ROLES } from './rigidbody.js';
import { ns, ew, t as tr } from './i18n.js';
const { add, sub, scale, dot, cross, norm, unit, mtv } = E;

// fırlatmadan yörüngeye girişe süre: seçili roketin gerçek giriş zamanı (rockets.js ascent.tIns; genel kademe 600 s) — kalkış canlandırması
// (ascentplay.js) bu süreyle gerçek zamanlı oynar, görev saati ile roketin uçuş saati aynıdır. Giriş noktası rampadan 16° uzakta.
const ASCENT_T = 600.0, ASCENT_ARC = 16.0 * Math.PI / 180;
export const ascentTime = (rocket) => { const a = rocketOf(rocket).ascent; return a && a.tIns > 0 ? a.tIns : ASCENT_T; };
const SUN_EL_TARGET = 12.0;                      // derece (Apollo 11: 10.8°)
const dummy = () => E.dummyVehicle();
const D2R = Math.PI / 180;

// ---------------------------------------------------------------- yapılandırma
const DEFAULT_RAISE = { n: 0, ha: 20000 };            // yörünge yükseltme: TLI öncesi apoje yükseltme yakışı sayısı (0 = yok) ve son apoje irtifası (km)
export const DEFAULT_CONFIG = {
  earth: { h: 185, inc: 28.7, revs: 1.5, raise: DEFAULT_RAISE },   // Dünya park yörüngesi: irtifa (km), eğim (°), tur (yükseltmeden önce park yörüngesinde)
  moon: { type: 'LLO', llo: { h: 110, revs: 2 }, halo: { preset: 'NRHO92', revs: 1 } },
};
export const PROFILES = {
  APOLLO: { name: 'Apollo, hızlı (LLO 110 km, 2 tur)', cfg: DEFAULT_CONFIG },
  APOLLO11: { name: 'Apollo 11 gibi (LLO 110 km, 13 tur)', cfg: { earth: { h: 185, inc: 32.5, revs: 1.5 }, moon: { type: 'LLO', llo: { h: 110, revs: 13 }, halo: DEFAULT_CONFIG.moon.halo } } },
  NRHO: { name: 'Artemis: NRHO 9:2 bekleme (1 tur) + LLO', cfg: { earth: DEFAULT_CONFIG.earth, moon: { type: 'HALO', llo: { h: 100, revs: 2 }, halo: { preset: 'NRHO92', revs: 1 } } } },
  L2: { name: 'L2 halo bekleme + LLO', cfg: { earth: DEFAULT_CONFIG.earth, moon: { type: 'HALO', llo: { h: 100, revs: 2 }, halo: { preset: 'L2S13', revs: 1 } } } },
  L1: { name: 'L1 halo bekleme + LLO', cfg: { earth: DEFAULT_CONFIG.earth, moon: { type: 'HALO', llo: { h: 100, revs: 2 }, halo: { preset: 'L1N10', revs: 1 } } } },
  YUKSELTME: { name: 'Yörünge yükseltmeli: 3 yakış (apoje 40.000 km) + TLI + LLO', cfg: { earth: { h: 185, inc: 28.7, revs: 1.5, raise: { n: 3, ha: 40000 } }, moon: DEFAULT_CONFIG.moon } },
};
const clone = (o) => JSON.parse(JSON.stringify(o));
// boş ya da sayı olmayan alan varsayılanı alır (+'' = 0 alt sınıra çekilip 30 km'lik LLO, 0,5 turluk park veriyordu)
const sayi = (v, d) => (v == null || (typeof v === 'string' && !v.trim()) || !Number.isFinite(+v) ? d : +v);
export function normalizeConfig(c) {
  const d = clone(DEFAULT_CONFIG), cfg = c ? clone(c) : {};
  const out = { earth: { ...d.earth, ...(cfg.earth || {}) }, moon: { ...d.moon, ...(cfg.moon || {}) } };
  out.earth.raise = { ...DEFAULT_RAISE, ...((cfg.earth || {}).raise || {}) };
  out.earth.raise.n = Math.min(4, Math.max(0, Math.round(sayi(out.earth.raise.n, DEFAULT_RAISE.n))));
  out.earth.raise.ha = out.earth.raise.n ? Math.min(100000, Math.max(1000, sayi(out.earth.raise.ha, DEFAULT_RAISE.ha))) : DEFAULT_RAISE.ha;     // yükseltme yoksa apoje anlamsız: tek biçim (önbellek anahtarı)
  out.moon.llo = { ...d.moon.llo, ...((cfg.moon || {}).llo || {}) };
  out.moon.halo = { ...d.moon.halo, ...((cfg.moon || {}).halo || {}) };
  out.earth.h = Math.min(1000, Math.max(160, sayi(out.earth.h, d.earth.h)));
  // fırlatma rampası (pads.js siteOf): yoksa eski varsayılan KSC noktası (yazılmaz: hazır tasarımların önbellek anahtarı değişmesin).
  // Doğrudan fırlatmada park eğimi rampa enleminden küçük olamaz (köpek bacağı manevrası modellenmez)
  const st = cfg.site;
  if (st && Number.isFinite(+st.lat) && Number.isFinite(+st.lon) && Math.abs(st.lat) <= 90) {
    out.site = { id: st.id | 0, name: String(st.name || 'Rampa').slice(0, 80), lat: +(+st.lat).toFixed(5), lon: +(+st.lon).toFixed(5) };
    if (Array.isArray(st.az) && st.az.length === 2 && st.az.every(Number.isFinite)) out.site.az = [+st.az[0], +st.az[1]];   // menzil güvenliği azimut aralığı (pads.js)
  }
  // menzilin izinli azimutlarıyla ulaşılabilen eğim aralığı (yoksa yalnız enlem sınırı)
  const ir = out.site ? (out.site.az ? inclRange(out.site.lat, out.site.az) : [minIncl(out.site.lat), 90]) : inclRange(LEGACY_SITE.lat, LEGACY_SITE.az);   // varsayılan: LC-39B, 28,7°–59,7°
  out.earth.inc = Math.min(ir ? ir[1] : 90, Math.max(ir ? ir[0] : minIncl(out.site.lat), sayi(out.earth.inc, d.earth.inc)));
  out.earth.revs = Math.min(15.5, Math.max(0.5, sayi(out.earth.revs, d.earth.revs)));
  out.moon.llo.h = Math.min(500, Math.max(30, sayi(out.moon.llo.h, d.moon.llo.h)));
  out.moon.llo.revs = Math.min(40, Math.max(1, Math.round(sayi(out.moon.llo.revs, d.moon.llo.revs))));
  // fırlatma aracı (rockets.js); varsayılan yazılmaz: hazır tasarımların önbellek anahtarı değişmesin
  if (cfg.rocket && cfg.rocket !== DEFAULT_ROCKET && ROCKETS[cfg.rocket]) out.rocket = cfg.rocket;
  else if (cfg.rocket === CUSTOM_ID && validCustom(cfg.ozel)) { out.rocket = CUSTOM_ID; out.ozel = validCustom(cfg.ozel); }      // kullanıcının roketi: tanımı yapılandırmada
  // kullanıcının iniş aracı (yoksa varsayılan araç: yakıtı göreve göre boyutlanır)
  if (validLander(cfg.lander)) out.lander = validLander(cfg.lander);
  // Ay iniş yeri (moonsite.js); varsayılan (Apollo 11) yazılmaz: hazır tasarımların ve önbelleğin anahtarı değişmesin. Kutup bölgeleri desteklenmez (validSite)
  if (cfg.moonSite && validSite(cfg.moonSite) !== DEFAULT_SITE) out.moonSite = validSite(cfg.moonSite);
  out.moon.halo.revs = Math.min(6, Math.max(1, Math.round(sayi(out.moon.halo.revs, d.moon.halo.revs))));
  if (!HALO_PRESETS[out.moon.halo.preset]) out.moon.halo.preset = 'NRHO92';
  if (out.moon.type !== 'HALO') out.moon.type = 'LLO';
  return out;
}
function configLabel(cfg) {
  const e = cfg.earth, m = cfg.moon;
  // parçalar ayrı ayrı çevrilir (birleşik satır tek kalıba uymaz)
  const park = tr('Dünya park {0} km, i {1}°, {2} tur', e.h, e.inc, e.revs) + (e.raise && e.raise.n ? ' ' + tr('+ {0} yükseltme yakışı (apoje {1} km)', e.raise.n, e.raise.ha) : '');
  const moon = (m.type === 'HALO' ? tr('{0}, {1} tur', tr(HALO_PRESETS[m.halo.preset].name), m.halo.revs) + ' + ' : '') + tr('LLO {0} km, {1} tur', m.llo.h, m.llo.revs);
  return (cfg.rocket ? tr(rocketOf(cfg.rocket).name) + ' · ' : '') + (cfg.site ? cfg.site.name + ' · ' : '') + `${park} · ${moon}` + (cfg.moonSite ? ' · ' + tr(siteOf(cfg.moonSite).name) : '');
}

// tasarım bağlamı: yapılandırmadan türetilen sabitler
// ---------------------------------------------------------------- kullanıcının iniş aracı ("Kendi aracım")
// kuru kütle (kg), tank (kg), itki (kN), Isp (s). Varsayılan araçtan farkı: yakıt göreve göre boyutlanmaz, tank doludur; gereken tanktan fazlaysa tasarım
// "yetmez" der (sizeLander). TLI kademesi dolu aracı taşır.
export const LANDER_LIMITS = { dry: [200, 50000], tank: [100, 100000], T: [0.5, 500], isp: [200, 470] };
export function validLander(o) {
  if (!o || typeof o !== 'object') return null;
  const out = {};
  for (const [k, [a, b]] of Object.entries(LANDER_LIMITS)) { const v = +o[k]; if (!Number.isFinite(v) || v < a || v > b) return null; out[k] = k === 'isp' || k === 'T' ? Math.round(v * 10) / 10 : Math.round(v); }
  return out;
}
// yönelim iticileri ve yakıtı kuru kütleyle orantılı (varsayılan araç 1300 kg: aynı açısal ivme). Sabit kalsa hafif araç itici yakıtını (36 kg) iniş
// başlamadan darbelerle bitirip denetimsiz kalıyor, inişte çarpıyordu
const landerDyn = (dry) => { const k = dry / BASE_STAGES[1].dry, r = ROLES.lander.rcs; return k === 1 ? {} : { dyn: { rcs: { ...r, F: r.F * k, prop: r.prop * k } } }; };
const landerRecord = (L) => ({ name: 'İniş aracı', dry: L.dry, prop: L.tank, tank: L.tank, T: L.T, isp: L.isp, thr_min: 0.10, ...landerDyn(L.dry) });
function ctx(cfg, stages) {
  if (cfg.rocket === CUSTOM_ID) setCustomRocket(cfg.ozel);                  // tasarım (ana iş parçacığı ya da worker) kullanıcının roketini kurar
  const H_PARK = cfg.earth.h, R_PARK = E.R_E + H_PARK;
  const H_LLO = cfg.moon.llo.h, R_LLO = E.R_M + H_LLO, N_LLOm = Math.sqrt(E.MU_M / R_LLO ** 3), P_LLO = 2 * Math.PI / N_LLOm;
  const N_REV = cfg.moon.llo.revs;
  const incList = Math.abs(cfg.earth.inc - 28.7) < 1e-9 ? [28.7, 30, 32.5, 35, 40] : [cfg.earth.inc, cfg.earth.inc + 2, cfg.earth.inc + 4, cfg.earth.inc + 7, cfg.earth.inc + 11].filter((x) => x <= 90);
  // TLI öncesi yörünge: yükseltme yoksa dairesel park yörüngesi; varsa perijesi R_PARK, apojesi RA olan elips (TLI perijede başlar)
  const RAISE = cfg.earth.raise || DEFAULT_RAISE, RA = RAISE.n ? E.R_E + RAISE.ha : R_PARK;
  const V_PRE = RAISE.n ? Math.sqrt(E.MU_E * (2 / R_PARK - 2 / (R_PARK + RA))) : Math.sqrt(E.MU_E / R_PARK);
  return { cfg, H_PARK, R_PARK, PARK_REVS: cfg.earth.revs, incList, H_LLO, R_LLO, N_LLOm, P_LLO, N_REV, VINF: 0.85, RAISE, RA, V_PRE,
    STAGES: stages || BASE_STAGES.map((s, i) => (i === 0 && cfg.rocket ? stageRecord(cfg.rocket) : i === 1 && cfg.lander ? landerRecord(cfg.lander) : { ...s })),
    ROCKET: cfg.rocket || null, SITE: cfg.site || null,
    site: cfg.site || LEGACY_SITE, moonSite: siteOf(cfg.moonSite || DEFAULT_SITE),          // site: fırlatma rampası (Dünya); moonSite: Ay iniş yeri
    tLof: (tP) => tP + 700.0 + (N_REV + 0.5) * P_LLO, arrState: null };
}

// ---------------------------------------------------------------- küçük doğrusal cebir
const solve = (A, b) => Array.from(linSolve(A, b));        // Gauss, kısmi pivot (linalg.js)
const T = (A) => A[0].map((_, j) => A.map((r) => r[j]));
const matmul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, x, k) => s + x * B[k][j], 0)));
function lstsq(J, F) {                           // en küçük kareler; eksik belirli ise en küçük normlu çözüm
  const m = J.length, n = J[0].length;
  if (m >= n) { const Jt = T(J); return solve(matmul(Jt, J), Jt.map((r) => r.reduce((s, x, k) => s + x * F[k], 0))); }
  const y = solve(matmul(J, T(J)), F); return T(J).map((r) => r.reduce((s, x, k) => s + x * y[k], 0));
}

// ---------------------------------------------------------------- Ay tarafı
// site: moonsite.js siteOf(...) sonucu (varsayılan Apollo 11)
export function sunElevationAtSite(t, site = siteOf(DEFAULT_SITE)) {
  const s = site.icrf(t), up = unit(s), sun = sub(E.sunPos(t), add(E.moonPos(t), s));
  return Math.asin(dot(up, unit(sun))) * 180 / Math.PI;
}
export function findLandingWindow(tFrom, site = siteOf(DEFAULT_SITE)) {       // Güneş SUN_EL_TARGET'ı yükselerek geçtiği ilk an
  let t = tFrom, prev = sunElevationAtSite(t, site);
  for (let i = 0; i < 24 * 40; i++) {
    const t2 = t + 3600, e2 = sunElevationAtSite(t2, site);
    if (prev < SUN_EL_TARGET && e2 >= SUN_EL_TARGET) {
      let a = t, b = t2;
      for (let k = 0; k < 40; k++) { const m = 0.5 * (a + b); if (sunElevationAtSite(m, site) < SUN_EL_TARGET) a = m; else b = m; }
      return 0.5 * (a + b);
    }
    t = t2; prev = e2;
  }
  throw new Error('Aydınlanma penceresi bulunamadı');
}
// Ay kutbu etrafında dönüş (Rodrigues)
function rotAbout(v, k, a) { const c = Math.cos(a), s = Math.sin(a); return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c))); }
// t_L'de iniş yerini içeren LLO düzlemi; tP'deki düzlem J2 düğüm kaymasıyla geriye alınır (uzun LLO kalışında iniş yeri düzlemde kalsın)
function planeBasis(K, tL, beta, tP = tL) {
  const s = unit(K.moonSite.icrf(tL)), zp = mtv(E.moonIcrfToMe(tL), [0, 0, 1]);
  const n0 = unit(sub(zp, scale(s, dot(zp, s))));
  const n = add(scale(n0, Math.cos(beta)), scale(cross(s, n0), Math.sin(beta)));
  let h = scale(n, -1), e1 = s;
  if (tP !== tL) {
    const ci = dot(h, zp), dOm = -1.5 * K.N_LLOm * E.J2_M * (E.R_M_REF / K.R_LLO) ** 2 * ci;     // rad/s
    const a = -dOm * (tL - tP);
    h = rotAbout(h, zp, a); e1 = rotAbout(e1, zp, a);
  }
  return [e1, cross(h, e1), h];
}
// Apollo varışı: LLO periselen durumu (hiperbolik, VINF)
function stPof(K, tP, uPd, betaD) {
  const [e1, e2] = planeBasis(K, K.tLof(tP), betaD * D2R, tP), u = uPd * D2R, vp = Math.sqrt(K.VINF ** 2 + 2 * E.MU_M / K.R_LLO);
  return new E.State(tP, add(scale(e1, K.R_LLO * Math.cos(u)), scale(e2, K.R_LLO * Math.sin(u))), add(scale(e1, -vp * Math.sin(u)), scale(e2, vp * Math.cos(u))), 'M');
}
// LLO üzerinde dairesel durum (halo profili, varış noktası)
function lloState(K, tP, tL, uPd, betaD) {
  const [e1, e2, h] = planeBasis(K, tL, betaD * D2R, tP), u = uPd * D2R, vc = Math.sqrt(E.MU_M / K.R_LLO);
  return { r: add(scale(e1, K.R_LLO * Math.cos(u)), scale(e2, K.R_LLO * Math.sin(u))), v: add(scale(e1, -vc * Math.sin(u)), scale(e2, vc * Math.cos(u))), h };
}
function refinePerigee(s0) {
  const Q = new E.Propagator(s0.copy(), dummy(), 5.0);
  for (let i = 0; i < 60; i++) {
    const rv = dot(Q.s.r, Q.s.v), a = E.accel(Q.s.t, Q.s.r, 'E');
    let dt = -rv / (dot(Q.s.v, Q.s.v) + dot(Q.s.r, a)); dt = Math.max(-600, Math.min(600, dt));
    if (Math.abs(dt) < 1e-6) break;
    Q.runUntil(Q.s.t + dt);
  }
  return Q.s.copy();
}
let FAST_ABORT = false;                         // halo varış taramasında: Dünya'dan uzaklaşan geri yörüngeleri erken bırak
function backToPerigee(st, tMax = 6 * 86400) {
  const P = new E.Propagator(st.copy(), dummy(), 1800.0);
  let best = null; const tEnd = st.t - tMax;
  while (P.s.t > tEnd) {
    P.step(-1e9);
    const g = norm(P.s.geo()[0]);
    if (g < 3000) { best = [g, P.s.copy()]; break; }
    if (!best || g < best[0]) best = [g, P.s.copy()];
    else if (P.s.central === 'E' && g > best[0] * 1.5 && best[0] < 60000) break;
    if (FAST_ABORT && (g > 700000 || (st.t - P.s.t > 1.5 * 86400 && g > best[0] + 50000))) return null;
  }
  if (!best || best[1].central !== 'E') return null;
  if (best[0] > 20000) return null;                                // gerçekten Dünya'ya inmeyen geri yörünge geçersiz
  return refinePerigee(best[1]);
}
function earthTargets(pst) {
  // perije irtifası: oskülatör konikten (tam perijede |r| ile aynı; perije bulunamazsa — Dünya'yı delip geçen yörünge — da anlamlı)
  const h = cross(pst.r, pst.v), pole = E.precession(pst.t)[2], rn = norm(pst.r);
  const sinG = Math.abs(dot(pst.r, pst.v)) / (rn * norm(pst.v));
  const hp = sinG < 1e-3 ? rn - E.R_E : E.elements(pst.r, pst.v, E.MU_E).rp - E.R_E;
  return [hp, Math.acos(dot(h, pole) / norm(h)) * 180 / Math.PI];
}
function back(K, tP, x) {
  const pst = backToPerigee(K.arrState(tP, x));
  if (!pst) return null;
  const [hp, inc] = earthTargets(pst);
  return { hp, inc, pst };
}
function solveBack(K, tP, x0, incT) {
  let x = x0.slice();
  for (let it = 0; it < 40; it++) {
    const a = back(K, tP, x); if (!a) return null;
    const F = [a.hp - K.H_PARK, a.inc - incT];
    if (Math.abs(F[0]) < 0.01 && Math.abs(F[1]) < 1e-4) {
      const sinG = Math.abs(dot(a.pst.r, a.pst.v)) / (norm(a.pst.r) * norm(a.pst.v));
      return sinG < 1e-3 ? { x, a } : null;                          // gerçek perije olmalı
    }
    const J = [[0, 0], [0, 0]];
    for (const [k, dx] of [[0, 0.005], [1, 0.01]]) {
      const xx = x.slice(); xx[k] += dx; const b = back(K, tP, xx); if (!b) return null;
      J[0][k] = (b.hp - K.H_PARK - F[0]) / dx; J[1][k] = (b.inc - incT - F[1]) / dx;
    }
    const d = solve(J, F).map((v) => -v);
    const s = Math.min(1.0, 2.0 / Math.max(Math.abs(d[0]), 1e-9), 3.0 / Math.max(Math.abs(d[1]), 1e-9));
    x = [x[0] + s * d[0], x[1] + s * d[1]];
  }
  return null;
}
// başlangıç tahmini taraması (Apollo: (uP, β); halo: varış hız yönü (θ, φ))
function scanBack(K, tP, incT, grid) {
  const cands = [];
  for (const [a, b] of grid) {
    const r = back(K, tP, [a, b]);
    if (r && r.hp > -3000 && r.hp < 60000) cands.push({ x: [a, b], cost: Math.abs(r.hp - K.H_PARK) / 2000 + Math.abs(r.inc - incT) / 8 });
  }
  return cands.sort((p, q) => p.cost - q.cost);
}
const APOLLO_GRID = [];
for (const b of [-25, -10, 0, 10, 25]) for (let u = 0; u < 360; u += 15) APOLLO_GRID.push([u, b]);

// ---------------------------------------------------------------- TLI
// TLI öncesi durum: yükseltme yoksa dairesel park yörüngesi; varsa perijesi phat yönünde R_PARK, apojesi RA olan elips. phi: perijeden gerçek anomali (açı)
function parkState(K, t, phat, hhat, phi, psi) {
  const h = unit(add(scale(hhat, Math.cos(psi)), scale(cross(phat, hhat), Math.sin(psi))));
  const p = unit(sub(phat, scale(h, dot(phat, h)))), q = cross(h, p);
  if (!K.RAISE.n) {
    const vc = Math.sqrt(E.MU_E / K.R_PARK);
    return new E.State(t, add(scale(p, K.R_PARK * Math.cos(phi)), scale(q, K.R_PARK * Math.sin(phi))), add(scale(p, -vc * Math.sin(phi)), scale(q, vc * Math.cos(phi))), 'E');
  }
  const e = (K.RA - K.R_PARK) / (K.RA + K.R_PARK), pp = K.R_PARK * (1 + e), r = pp / (1 + e * Math.cos(phi)), w = Math.sqrt(E.MU_E / pp);
  const rh = add(scale(p, Math.cos(phi)), scale(q, Math.sin(phi))), th = add(scale(p, -Math.sin(phi)), scale(q, Math.cos(phi)));
  return new E.State(t, scale(rh, r), add(scale(rh, w * e * Math.sin(phi)), scale(th, w * (1 + e * Math.cos(phi)))), 'E');
}
function flyTli(K, x, ref, tStop) {
  const [phi, dur, pitch, psi] = x;
  const P = new E.Propagator(parkState(K, ref.t_ign, ref.phat, ref.hhat, phi, psi), new E.Vehicle(K.STAGES), 1800.0, 1.0);
  const c = (Pp) => { const r = Pp.s.r, v = Pp.s.v, vh = unit(v), nh = unit(cross(r, v)), rh = cross(nh, vh); return [1.0, add(scale(vh, Math.cos(pitch)), scale(rh, Math.sin(pitch)))]; };
  P.runUntil(ref.t_ign + dur, c); P.runUntil(tStop);
  return P;
}
// Görevin gerçek yolu (brifing çizimi): TLI yakışı ve Ay'a aktarma (tasarımın kuvvet modeli, flyTli ile aynı), halo profillerinde NRI'den sonra bir halo turu
// (doğal hareket, istasyon tutmasız). Dönüş: [{ kind: 'transfer' | 'halo', pts: [[x, y, z]] }] Dünya–Ay dönen çerçevesinde (x Ay'a doğru, z yörünge normali),
// birim Ay'ın o anki uzaklığı (brifingtext.js profilePath ile aynı). Canlı efemeris tasarımla aynı başlangıçtan kurulu olmalı (designwork.js).
export function missionPath(D, n = 140) {
  const T = D && D.TLI, A = D && D.ARRIVAL; if (!T || !A || !T.x) return null;
  const K = ctx(normalizeConfig(D.cfg), D.STAGES);
  const rot = (t, r) => { const rm = E.moonPos(t), vm = E.moonVel(t), d = norm(rm), x = scale(rm, 1 / d), z = unit(cross(rm, vm)), y = cross(z, x); return [dot(r, x) / d, dot(r, y) / d, dot(r, z) / d]; };
  const [phi, dur, pitch, psi] = T.x;
  const P = new E.Propagator(parkState(K, T.t_ign, T.phat, T.hhat, phi, psi), new E.Vehicle(K.STAGES), 1800.0, 1.0);
  const c = (Pp) => { const r = Pp.s.r, v = Pp.s.v, vh = unit(v), nh = unit(cross(r, v)), rh = cross(nh, vh); return [1.0, add(scale(vh, Math.cos(pitch)), scale(rh, Math.sin(pitch)))]; };
  const tr = [rot(P.s.t, P.s.geo()[0])];
  for (let k = 1; k <= 8; k++) { P.runUntil(T.t_ign + dur * k / 8, c); tr.push(rot(P.s.t, P.s.geo()[0])); }
  const t0 = P.s.t, t1 = A.t_P;
  for (let k = 1; k <= n; k++) { const u = k / n, tk = t0 + (t1 - t0) * (1 - Math.cos(Math.PI * u)) / 2; P.runUntil(tk); tr.push(rot(P.s.t, P.s.geo()[0])); }      // varışta sık örnek (yol Ay çevresinde kıvrılır)
  const e = tr[tr.length - 1]; if (Math.hypot(e[0] - 1, e[1], e[2]) > 0.25) return null;          // Ay'a ulaşmadı (ör. yükseltmeli profilin TLI'ı ayrı yoldan): çizilmez
  const out = [{ kind: 'transfer', pts: tr }];
  if (A.vHalo && D.HALO && D.HALO.T) {
    const Q = new E.Propagator(new E.State(A.t_P, A.rP, A.vHalo, 'M'), E.dummyVehicle(), 60, 1.0, { nbody: true }), h = [];
    for (let k = 0; k <= 160; k++) { Q.runUntil(A.t_P + D.HALO.T * k / 160); h.push(rot(Q.s.t, Q.s.geo()[0])); }
    out.push({ kind: 'halo', pts: h });
  }
  return out;
}
function designAt(K, tP, x0, incT, log) {
  const sb = solveBack(K, tP, x0, incT);
  if (!sb) return null;
  const pg = sb.a.pst, phat = unit(pg.r), hhat = unit(cross(pg.r, pg.v));
  const vc = K.V_PRE, dvImp = norm(pg.v) - vc;                        // TLI öncesi perije hızı (dairesel ya da yükseltilmiş elips)
  sizeTli(K, dvImp, incT);
  const st = K.STAGES[0], m0 = K.STAGES.reduce((s, q) => s + q.dry + q.prop, 0);
  const mdot = st.T / (st.isp * E.G0), tb = (m0 * (1 - Math.exp(-dvImp / (st.isp * E.G0)))) / mdot;
  const ref = { t_ign: pg.t - tb / 2, phat, hhat };
  const tc = pg.t + tb / 2 + 600.0;
  const Q = new E.Propagator(pg.copy(), dummy(), 60.0); Q.runUntil(tc);
  const [rc, vcv] = Q.s.geo();
  let x = [(-vc / K.R_PARK) * tb / 2, tb, 0.0, 0.0];
  const resNear = (xx) => { const [r, v] = flyTli(K, xx, ref, tc).s.geo(); return [...sub(r, rc), ...scale(sub(v, vcv), 1000)]; };
  for (let it = 0; it < 12; it++) {
    const F = resNear(x), steps = [1e-6, 1e-2, 1e-6, 1e-7];
    const J = F.map(() => [0, 0, 0, 0]);
    steps.forEach((h, k) => { const xx = x.slice(); xx[k] += h; const Fk = resNear(xx); Fk.forEach((v, i) => (J[i][k] = (v - F[i]) / h)); });
    const d = lstsq(J, F).map((v) => -v), lim = [0.02, 10.0, 0.05, 0.01];
    const s = Math.min(1, ...d.map((v, i) => lim[i] / (Math.abs(v) + 1e-15)));
    x = x.map((v, i) => v + s * d[i]);
    if (Math.hypot(...d.map((v, i) => v / [1e-5, 1e-2, 1e-5, 1e-6][i])) < 1) break;
  }
  const stP = K.arrState(tP, sb.x), tTgt = tP - 8 * 3600;
  const R = new E.Propagator(stP.copy(), dummy(), 1800.0); R.runUntil(tTgt);
  const rRef = R.s.geo()[0];
  let F = null;
  for (let it = 0; it < 40; it++) {                                  // adım sınırlı (düzlem dönüşü ≤ 0,002 rad): 180°'ye yakın aktarmada 15 adım yetmiyordu
    F = sub(flyTli(K, x, ref, tTgt).s.geo()[0], rRef);
    if (norm(F) < 0.2) break;
    const steps = [2e-6, 2e-4, 2e-6, 2e-7], Sd = [1e-3, 1, 1e-3, 1e-3];
    const J = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    steps.forEach((h, k) => { const xx = x.slice(); xx[k] += h; const Fk = sub(flyTli(K, xx, ref, tTgt).s.geo()[0], rRef); for (let i = 0; i < 3; i++) J[i][k] = ((Fk[i] - F[i]) / h) * Sd[k]; });
    const d = lstsq(J, F).map((v, i) => -v * Sd[i]), lim = [0.01, 5, 0.01, 0.002];
    const s = Math.min(1, ...d.map((v, i) => lim[i] / (Math.abs(v) + 1e-15)));
    x = x.map((v, i) => v + s * d[i]);
  }
  // Aktarma 180°'ye çok yakınsa hedef −phat yönündedir: düzlemi phat çevresinde döndürmek (psi) onu düzlem dışına taşıyamaz, hedefleme binlerce km'de takılır.
  // O zaman phat'ın kendisi de düzlem dışına eğilir (beşinci bilinmeyen, ε); bulunan eğim phat ve hhat'a işlenir
  if (!(norm(F) < 50)) {
    const phat0 = ref.phat, hhat0 = ref.hhat, tilt = (e) => ({ t_ign: ref.t_ign, phat: add(scale(phat0, Math.cos(e)), scale(hhat0, Math.sin(e))), hhat: sub(scale(hhat0, Math.cos(e)), scale(phat0, Math.sin(e))) });
    const miss = (y) => sub(flyTli(K, y, tilt(y[4]), tTgt).s.geo()[0], rRef), steps = [2e-6, 2e-4, 2e-6, 2e-7, 2e-7], Sd = [1e-3, 1, 1e-3, 1e-3, 1e-3], lim = [0.01, 5, 0.01, 0.004, 0.004];
    let y = [...x, 0];
    for (let it = 0; it < 30; it++) {
      F = miss(y); if (norm(F) < 0.2) break;
      const J = [0, 1, 2].map(() => [0, 0, 0, 0, 0]);
      steps.forEach((h, k) => { const yy = y.slice(); yy[k] += h; const Fk = miss(yy); for (let i = 0; i < 3; i++) J[i][k] = ((Fk[i] - F[i]) / h) * Sd[k]; });
      const d = lstsq(J, F).map((v, i) => -v * Sd[i]), s = Math.min(1, ...d.map((v, i) => lim[i] / (Math.abs(v) + 1e-15)));
      y = y.map((v, i) => v + s * d[i]);
    }
    Object.assign(ref, tilt(y[4])); x = y.slice(0, 4);
  }
  log && log(`  TLI: ateşleme ${E.utcString(ref.t_ign)}, süre ${x[1].toFixed(1)} s, uzak alan hatası ${norm(F).toFixed(3)} km`);
  if (!(norm(F) < 50)) return null;                                // TLI hedeflemesi yakınsamadı
  return { t_P: tP, xArr: sb.x, rP: stP.r, vP: stP.v, t_ign: ref.t_ign, phat, hhat, x, inc: incT, farErr: norm(F), dvTli: dvImp };
}

// ---------------------------------------------------------------- yörünge yükseltme zinciri (TLI öncesi enerji yükseltme)
// TLI, perijesi R_PARK, apojesi RA olan eliptik yörüngenin perijesinde başlar. Bu yörünge park yörüngesinden n apoje yükseltme yakışıyla kurulur.
// Her yakış: önceki perijede ortalı, tam itkili sonlu yakış; itki yönü eylemsiz sabit (perije hızı yönü). Zincir TLI'dan GERİYE doğru çözülür
// (tam model: J2 + Ay + Güneş): her yakış için yakıştan sonraki yay geriye yayınlanıp önceki perije bulunur; yakış süresi τ, yakış öncesi yörüngenin
// apojesi hedef apojeye (ilk yakışta dairesel hıza) eşit olacak biçimde çözülür. Yakış değişken kütleli itkiyle geriye entegre edilir (mission.js ileri
// yönde aynı itkiyi uygular; sabit yönlü yakış tam ters çevrilebilir). Çıktı: yakışlar (ileri sırayla), ilk yakış öncesi (park) durumu, ek yakıt.
function apogeeSchedule(K) {                       // eşit özgül enerji adımlarıyla apoje yarıçapları ra[0] (dairesel) … ra[n] (= RA)
  const n = K.RAISE.n, rp = K.R_PARK, mu = E.MU_E, e0 = -mu / (2 * rp), en = -mu / (rp + K.RA), out = [];
  for (let k = 0; k <= n; k++) out.push(2 * (-mu / (2 * (e0 + ((en - e0) * k) / n))) - rp);
  return out;
}
function perigeeBefore(S) {                         // S'den önceki turun perijesi: geriye yayınımda r·v'nin ikinci sıfır geçişi (birincisi apoje)
  const P = new E.Propagator(S.copy(), dummy(), 600.0);
  let prev = dot(P.s.r, P.s.v), cr = 0;
  for (let i = 0; i < 40000 && cr < 2; i++) {
    P.step(-1e9);
    const rv = dot(P.s.r, P.s.v);
    if (rv * prev < 0) cr++;
    prev = rv;
  }
  return cr < 2 ? null : refinePerigee(P.s);
}
// yakışın bitiş durumundan geriye: sabit yönlü (u), tam itkili (T kN), kütle akışı mdot, bitişteki kütle mEnd; süre tau
function burnBack(s, u, tau, T, mdot, mEnd) {
  const st = s.copy(), tGoal = s.t - tau; let m = mEnd;
  while (st.t > tGoal + 1e-9) {
    let h = Math.max(-1.0, tGoal - st.t), r5, v5, err;
    for (;;) { [r5, v5, err] = E.dopriStep(st, h, { u, T, m, mdot }); if (err <= 1) break; h *= Math.max(0.2, 0.9 * err ** -0.2); }
    st.r = r5; st.v = v5; st.t += h; m -= mdot * h;
  }
  return st;
}
// azalan g için kök (g(0) > 0): braketle, yalancı konum (Illinois)
function solveDecreasing(g, tau0) {
  let lo = 0, glo = g(0), hi = Math.max(tau0, 5), ghi = g(hi);
  for (let i = 0; i < 14 && ghi > 0; i++) { lo = hi; glo = ghi; hi *= 1.6; ghi = g(hi); }
  if (!(glo > 0) || !(ghi <= 0)) return null;
  let side = 0;
  for (let i = 0; i < 80 && hi - lo > 1e-6; i++) {
    const x = (lo * ghi - hi * glo) / (ghi - glo), gx = g(x);
    if (gx > 0) { lo = x; glo = gx; if (side === 1) ghi /= 2; side = 1; } else { hi = x; ghi = gx; if (side === -1) glo /= 2; side = -1; }
    if (Math.abs(gx) < 1e-9) return x;
  }
  return 0.5 * (lo + hi);
}
// yükseltme yakışları istenmişse zinciri çöz (çözülemezse tasarım durur); istenmemişse null
const raiseChainFor = (K, sol) => { if (!K.RAISE.n) return null; const c = raiseChain(K, sol); if (!c) throw new Error('Yörünge yükseltme zinciri çözülemedi'); return c; };
function raiseChain(K, sol) {
  const n = K.RAISE.n, st = K.STAGES[0], T = st.T, c = st.isp * E.G0, mdot = T / c, ra = apogeeSchedule(K);
  let S = parkState(K, sol.t_ign, sol.phat, sol.hhat, sol.x[0], sol.x[3]);          // TLI yakışının başlangıç durumu (yükseltilmiş elips)
  let mass = K.STAGES.reduce((q, x) => q + x.dry + x.prop, 0);                       // TLI başlangıcındaki kütle
  const burns = [];
  for (let k = n; k >= 1; k--) {
    const per = perigeeBefore(S); if (!per) return null;                             // yakış k'nın ortalandığı perije (yakıştan sonraki yayın perijesi)
    let u = unit(per.v); const mEnd = mass, rh = unit(per.r);                        // eylemsiz sabit itki yönü (perije hızı yönü); yakış sonu kütlesi
    const dirOf = (alpha) => unit(add(scale(unit(per.v), Math.cos(alpha)), scale(rh, Math.sin(alpha))));   // alpha: yönün perije düzleminde radyal yöne eğimi
    const burnWith = (tau, ud) => {                                                  // perijeden τ/2 sonraki yay durumundan geriye yakış
      const Q = new E.Propagator(per.copy(), dummy(), 60.0); Q.runUntil(per.t + tau / 2);
      return burnBack(Q.s, ud, tau, T, mdot, mEnd);
    };
    const burn = (tau) => burnWith(tau, u);
    const mu = E.MU_E, rP = norm(per.r);
    const g = k > 1 ? (tau) => { const B = burn(tau); return E.elements(B.r, B.v, mu).ra - ra[k - 1]; }       // yakış öncesi yörüngenin apojesi = hedef
      : (tau) => { const B = burn(tau); return dot(B.v, B.v) - mu / norm(B.r); };                             // ilk yakış: öncesi dairesel hız
    const aPre = k > 1 ? (rP + ra[k - 1]) / 2 : rP, dvEst = norm(per.v) - Math.sqrt(mu * (2 / rP - 1 / aPre));
    const tau = solveDecreasing(g, (mEnd / mdot) * (1 - Math.exp(-Math.max(dvEst, 0.01) / c)));
    if (tau == null || !(tau > 0)) return null;
    let tauK = tau;
    if (k === 1) {
      // park yörüngesi gerçekten dairesel olsun: ilk yakışta süre τ ve eğim α birlikte çözülür (hız dairesel ve radyal hız sıfır); yakınsamazsa 1B çözüm kalır
      const F = (x) => { const B = burnWith(x[0], dirOf(x[1])), r = norm(B.r), v = norm(B.v); return [(v * v - mu / r) / (mu / r), dot(B.r, B.v) / (r * v)]; };
      let x = [tau, 0], f = F(x), ok = Math.abs(f[0]) < 1e-9 && Math.abs(f[1]) < 1e-9;
      for (let it = 0; it < 10 && !ok; it++) {
        const hs = [0.02, 1e-4], J = [[0, 0], [0, 0]];
        hs.forEach((h, j) => { const xx = x.slice(); xx[j] += h; const f1 = F(xx); J[0][j] = (f1[0] - f[0]) / h; J[1][j] = (f1[1] - f[1]) / h; });
        const det = J[0][0] * J[1][1] - J[0][1] * J[1][0]; if (!Number.isFinite(det) || Math.abs(det) < 1e-30) break;
        let d = [(J[1][1] * f[0] - J[0][1] * f[1]) / det, (-J[1][0] * f[0] + J[0][0] * f[1]) / det];
        const sc = Math.min(1, 20 / (Math.abs(d[0]) + 1e-12), 0.1 / (Math.abs(d[1]) + 1e-12)); d = d.map((q) => q * sc);
        x = [x[0] - d[0], x[1] - d[1]]; f = F(x); ok = Math.abs(f[0]) < 1e-9 && Math.abs(f[1]) < 1e-9;
        if (!Number.isFinite(f[0]) || x[0] <= 0) break;
      }
      if (ok) { tauK = x[0]; u = dirOf(x[1]); }
    }
    const B = burnWith(tauK, u), m0 = mEnd + mdot * tauK;
    // otopilot için: yakışın bitişindeki osküle apoje (kapalı döngü kesme hedefi) ve ateşlemeden önceki yörüngenin perijesine kalan süre (perije senkronu)
    const Qe = new E.Propagator(per.copy(), dummy(), 60.0); Qe.runUntil(per.t + tauK / 2);
    const raEnd = E.elements(Qe.s.r, Qe.s.v, E.MU_E).ra, tauPeri = k > 1 ? E.timeToPerigee(B) : null;
    burns.unshift({ k, t_s: B.t, dur: tauK, u, dv: c * Math.log(m0 / mEnd), m0, apoAfter: ra[k] - E.R_E, raEnd, tauPeri });
    S = B; mass = m0;
  }
  const el = E.elements(S.r, S.v, E.MU_E);
  const sT0 = parkState(K, sol.t_ign, sol.phat, sol.hhat, sol.x[0], sol.x[3]);
  return { burns, S1: S, tliTauPeri: E.timeToPerigee(sT0), propExtra: mdot * burns.reduce((q, b) => q + b.dur, 0), dv: burns.reduce((q, b) => q + b.dv, 0),
    leoAlt: norm(S.r) - E.R_E, leoPeri: el.rp - E.R_E, leoApo: el.ra - E.R_E };
}

// yükseltme zincirinden tasarım çıktısı: yakış listesi ve park (giriş) durumu (ilk yakışın öncesi, tIns anına geriye yayınlanmış)
function raiseOutput(K, chain, tIns) {
  const P = new E.Propagator(chain.S1.copy(), dummy(), 30.0); P.runUntil(tIns);
  return { RAISE: { n: K.RAISE.n, ha: K.RAISE.ha, propExtra: chain.propExtra, tliTauPeri: chain.tliTauPeri, leo: { alt: chain.leoAlt, peri: chain.leoPeri, apo: chain.leoApo },
      burns: chain.burns.map((b) => ({ k: b.k, t: b.t_s, dur: b.dur, u: b.u, dv: b.dv * 1000, apo: b.apoAfter, raEnd: b.raEnd, tauPeri: b.tauPeri })) },
    INS: { t: tIns, r: P.s.r.slice(), v: P.s.v.slice() } };
}

// ---------------------------------------------------------------- KSC fırlatma fazlaması
const siteText = (s) => `${s.name} (${Math.abs(s.lat).toFixed(4)}°${ns(s.lat)}, ${Math.abs(s.lon).toFixed(4)}°${ew(s.lon)})`;
// fırlatma rampasının ICRF birim vektörü (küresel Dünya; jeodezik/jeosentrik enlem farkı ~0,2° — azimut ve faz için ihmal edilir)
function siteIcrfOf(site, t) {
  const la = site.lat * D2R, lo = site.lon * D2R, x = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  return mtv(E.earthIcrfToItrf(t), x);
}
const rotz = (a, v) => [Math.cos(a) * v[0] - Math.sin(a) * v[1], Math.sin(a) * v[0] + Math.cos(a) * v[1], v[2]];
// ref: ilk manevranın (TLI ya da ilk yükseltme yakışı) başlangıç durumu {t, r, v}; verilmezse TLI başlangıcındaki dairesel park durumu
function phasingShift(K, sol, ref = null) {
  const st = ref ? { r: ref.r, v: ref.v } : parkState(K, sol.t_ign, sol.phat, sol.hhat, sol.x[0], sol.x[3]), tRef = ref ? ref.t : sol.t_ign;
  const Rpk = ref ? norm(st.r) : K.R_PARK;
  const h0 = unit(cross(st.r, st.v)), n = Math.sqrt(E.MU_E / Rpk ** 3), Tp = 2 * Math.PI / n;
  const inc = Math.acos(dot(h0, E.precession(tRef)[2]));
  const dOm = -1.5 * n * E.J2_E * (E.R_E / Rpk) ** 2 * Math.cos(inc);
  const hz = (t) => rotz(dOm * (t - tRef), h0);
  const kscIcrf = (t) => siteIcrfOf(K.site, t);
  const f = (t) => dot(kscIcrf(t), hz(t));
  const cands = [];
  const span = (K.PARK_REVS + 1) * Tp + 30 * 3600;
  let t0 = tRef - span, f0 = f(t0);
  for (let t = t0 + 30; t < tRef + 30 * 3600; t += 30) {
    const f1 = f(t);
    if (f0 * f1 < 0) { let a = t - 30, b = t; for (let k = 0; k < 40; k++) { const m = 0.5 * (a + b); if (f(a) * f(m) <= 0) b = m; else a = m; } cands.push(0.5 * (a + b)); }
    f0 = f1;
  }
  const tliDir = unit(st.r);
  return cands.map((tc) => {
    const tIns = tc + ascentTime(K.ROCKET), h = hz(tIns), k = kscIcrf(tc), kp = unit(sub(k, scale(h, dot(k, h))));
    const ins = add(scale(kp, Math.cos(ASCENT_ARC)), scale(cross(h, kp), Math.sin(ASCENT_ARC)));
    const tp = unit(sub(tliDir, scale(h, dot(tliDir, h))));
    let ang = Math.atan2(dot(cross(ins, tp), h), dot(ins, tp)); ang = ((ang % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let coast = ang / n; while (coast < (K.PARK_REVS - 0.5) * Tp) coast += Tp;
    const east = unit(cross([0, 0, 1], k)), north = cross(k, east), d = cross(h, k);
    return { t_launch: tc, t_ins: tIns, coast, delta: tIns + coast - tRef, az: Math.atan2(dot(d, east), dot(d, north)) * 180 / Math.PI };
  }).filter((o) => !K.site.az || azInRange(o.az, K.site.az));              // menzil güvenliği: izinli azimut dışındaki fırsatlar atılır
}

// ---------------------------------------------------------------- araç boyutlandırma
const PDI_DV = 1.915, MCC_RES = 0.020, MARGIN = 1.03;
function doiDv(K) {                              // LLO -> 15 km perilünlü elips (Hohmann yarısı)
  const r1 = K.R_LLO, r2 = K.moonSite.r + 15, a = (r1 + r2) / 2;
  return Math.sqrt(E.MU_M / r1) - Math.sqrt(E.MU_M * (2 / r1 - 1 / a));
}
// PDI'dan temasa Δv (km/s): LLO 110 km'de 1915 m/s; daha yüksek LLO'da periselen hızı farkı eklenir (500 km: +77 m/s; uçulan 1982)
function pdiDv(K) {
  const rp = K.moonSite.r + 15, v = (h) => Math.sqrt(E.MU_M * (2 / rp - 2 / (rp + E.R_M + h)));
  return PDI_DV + Math.max(0, v(K.H_LLO) - v(110)) + (K.PDI_EK || 0);
}
// Düşük itkide frenleme uzar ve yer çekimi kaybı büyür: PDI'da itki/kütle a (m/s²) iken uçulan iniş Δv'si ~2190 + 525·(4,75 − a) m/s (18 uçuş, 200–5000 kg
// kuru kütle, a = 2,6–4,8; en çok 45 m/s üstünde). a < 2,5 m/s²'de iniş yayı aracı durdurmaya yetmez.
const pdiExtra = (a) => Math.max(0, 0.275 + 0.525 * (4.75 - a)), A_MIN = 2.5, A_ZEM = 4.6;
function sizeLander(K, lunarDv, log) {
  K.PDI_EK = 0;
  const st = K.STAGES[1], c = st.isp * E.G0, dv = (MCC_RES + lunarDv + doiDv(K) + pdiDv(K)) * MARGIN;
  K.LANDER_NEED = Math.ceil(st.dry * (Math.exp(dv / c) - 1) / 10) * 10;             // gereken (tabansız; pencere karşılaştırması için)
  if (st.tank != null) {                                                          // kullanıcının aracı: tank dolu, gereken sığmalı
    if (K.LANDER_NEED > st.tank) throw new Error(`İniş aracının yakıtı bu göreve yetmez: ${K.LANDER_NEED} kg gerekir, tankta ${st.tank} kg (eksik ${K.LANDER_NEED - st.tank} kg)`);
    // dolu tankla uçulur: PDI'daki kütle ve itki/kütle bellidir. Gereken yakıt dolu aracın harcayacağıdır (fazla yakıt da taşınır)
    const m0 = st.dry + st.tank, m1 = m0 * Math.exp(-(MCC_RES + lunarDv + doiDv(K)) / c), a = st.T * 1000 / m1, ek = pdiExtra(a), need = m0 * (1 - Math.exp(-(dv + ek * MARGIN) / c));
    if (a < A_MIN) throw new Error(`İniş aracının itkisi bu kütle için düşük: motorlu iniş ${a.toFixed(1)} m/s² ile başlar, en az ${A_MIN} m/s² gerekir. İtkiyi artır ya da aracı hafiflet`);
    if (need > st.tank) throw new Error(`İniş aracının itkisi bu kütle için düşük: motorlu iniş ${a.toFixed(1)} m/s² ile başlar ve ~${((pdiDv(K) + ek) * 1000).toFixed(0)} m/s ister, kalan yakıt ${(c * Math.log(m1 / st.dry) * 1000).toFixed(0)} m/s verir. İtkiyi artır ya da aracı hafiflet`);
    K.PDI_EK = ek; K.LANDER_NEED = Math.min(st.tank, Math.ceil(need / 10) * 10);
    if (a < A_ZEM && log) log(`  Uyarı: iniş aracının itkisi düşük (motorlu iniş ${a.toFixed(1)} m/s² ile başlar): dengeli ya da en az yakıtlı güdümle iner, ZEM/ZEV ile çarpar`, 0.5);
    st.prop = st.tank; return dv;
  }
  st.prop = Math.max(BASE_STAGES[1].prop, K.LANDER_NEED);
  return dv;
}
function sizeTli(K, dvTli, incT = 28.5) {
  const st = K.STAGES[0], c = st.isp * E.G0, pay = K.STAGES[1].dry + K.STAGES[1].prop;
  // sonlu yakış yerçekimi kaybı payı: yakış süresinin karesiyle büyür (varsayılan araçta ~20 m/s)
  let prop = (pay + st.dry) * (Math.exp((dvTli + 0.02) / c) - 1);
  const tb = prop / (st.T / c), margin = 0.004 + 0.016 * (tb / 274) ** 2 + 0.008 * Math.max(0, tb / 274 - 1);
  prop = (pay + st.dry) * (Math.exp((dvTli + margin) / c) - 1);
  // yakış park yörüngesinin ~0,4 turunu aşarsa perijede tek yakış olmaktan çıkar, hedefleme yakınsamaz (genel kademe, 100 kN: ~33 t'dan ağır araç)
  const sure = prop / (st.T / c), sinir = 0.4 * 2 * Math.PI * Math.sqrt(K.R_PARK ** 3 / E.MU_E);
  if (sure > sinir) throw new Error(`${rocketOf(K.ROCKET || DEFAULT_ROCKET).name} bu aracı Ay'a gönderemez: ${pay.toFixed(0)} kg yük için TLI yakışı ${(sure / 60).toFixed(0)} dakika sürer (en çok ${(sinir / 60).toFixed(0)}); üst kademenin itkisi ${st.T} kN. Daha hafif araç ya da daha güçlü roket seç`);
  // yükseltmeli tasarımda burası yalnız TLI yakışının yakıtı (yükseltme yakışlarınınki raiseChain'de eklenir): taban yakıt uygulanmaz
  const floor = K.RAISE && K.RAISE.n ? 0 : BASE_STAGES[0].prop;
  K.ASCENT = { inc: incT, dvPen: incPenalty(incT) * 1000 };                       // başvuru eğimine (28,5°) göre kalkışın ek Δv'si (m/s; bilgi)
  if (!K.ROCKET) { st.prop = Math.max(floor, Math.ceil(prop / 10) * 10); K.TLI_NEED = Math.ceil(prop / 10) * 10; return; }   // TLI_NEED: tabansız gereken
  // gerçek roket: üst kademenin park yörüngesindeki yakıtı roketin başarımından gelir (rockets.js); gereken yakıt sığmalı, artanı kademede kalır
  // park eğimi başvurudan (28,5°) yüksekse Dünya dönüşünün katkısı azalır: üst kademe ek Δv'yi karşılar, park yörüngesine daha az kütle ulaşır (pads.js)
  const pen = incPenalty(incT), avail = parkPropellant(K.ROCKET, pay, pen);
  // yükseltmeli tasarımda kademe yükseltme yakışlarını da yapar: TLI başındaki yakıt x, yükseltme yakıtı (kuru + yük + x)(e^(Δv/c) − 1) (dürtüsel kestirim;
  // gerçeği raiseChain'de sonlu yakışlarla eklenir), toplam = park yakıtı → x = (avail + kuru + yük)·e^(−Δv/c) − (kuru + yük)
  const kR = K.RAISE && K.RAISE.n ? Math.exp((K.V_PRE - Math.sqrt(E.MU_E / K.R_PARK)) / c) : 1;
  const x = (avail * (kR > 1 ? 0.99 : 1) + pay + st.dry) / kR - (pay + st.dry);                 // sonlu yakış kaybı için %1 pay (yalnız yükseltmede)
  if (prop > x) {
    const r = rocketOf(K.ROCKET);
    throw new Error(`${r.name} bu aracı Ay'a gönderemez: TLI için ${Math.ceil(((pay + st.dry + prop) * kR - pay - st.dry) / 100) * 100} kg yakıt gerekir, ${r.stage.name} park yörüngesinde ${Math.floor(avail / 100) * 100} kg yakıtla kalır (yük ${pay.toFixed(0)} kg)`);
  }
  st.prop = Math.floor(x / 10) * 10;
  K.TLI_NEED = Math.ceil(((pay + st.dry + prop) * kR - pay - st.dry) / 10) * 10;                 // gereken (yükseltme dahil); st.prop − TLI_NEED: yakıt payı
}

// ---------------------------------------------------------------- ana giriş
// tFrom: en erken fırlatma (motor zamanı); progress(msg, frac); cfg: görev yapılandırması
// Üreteç: her ilerleme adımında durur (yield). designMission eşzamanlı koşar (Node testleri, worker),
// designMissionAsync adımlar arasında tarayıcıya nefes aldırır (ana iş parçacığında çizim/ilerleme çubuğu donmaz).
// opts.retry: tasarlanamayan aydınlanma penceresinden sonra sonraki pencere (Apollo 11 yerinde bir, öteki yerlerde en çok iki) denensin mi (yalnız Tasarla: app.js;
// pencere/gün taramaları ve profil karşılaştırması "bu tarih" içindir, açmaz)
export function designMission(tFrom, progress = () => {}, cfg = DEFAULT_CONFIG, opts = {}) {
  const g = designSteps(tFrom, progress, cfg, opts);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
const macrotask = () => new Promise((res) => { const ch = new MessageChannel(); ch.port1.onmessage = () => res(); ch.port2.postMessage(0); });
export async function designMissionAsync(tFrom, progress = () => {}, cancelled = () => false, cfg = DEFAULT_CONFIG, opts = {}) {
  const g = designSteps(tFrom, progress, cfg, opts);
  for (;;) {
    const r = g.next(); if (r.done) return r.value;
    await macrotask();
    if (cancelled()) return null;
  }
}
function* designSteps(tFrom, progress, cfg0, opts = {}) {
  const cfg = normalizeConfig(cfg0);
  const log = (m, f) => progress(m, f);
  log('Yapılandırma: ' + configLabel(cfg), 0.01);
  if (cfg.rocket && cfg.site && !padAllowed(cfg.rocket, cfg.site.id)) throw new Error(`${rocketOf(cfg.rocket).name}: ${cfg.site.name} rampasından fırlatılmıyor (gerçek rampaları dışında seçilemez; her rampa için genel TLI kademesini seçin)`);
  // Bir aydınlanma penceresi tasarlanamazsa (varış geometrisi, TLI, fırlatma fırsatı) sonraki pencere (≈ 1 kameri ay sonra) denenir: "Tasarla" o tarihten sonraki
  // ilk UYGUN pencereyi kurar. Her deneme tasarım bağlamını (K) baştan kurar. Apollo 11 yerinde bir kez (efemeris 120 gün yüklüdür), öteki yerlerde en çok iki kez (200 gün).
  const retry = !opts.retry ? 0 : cfg.moonSite && cfg.moonSite !== DEFAULT_SITE ? 2 : 1;
  let D = null, K = null, tF = tFrom;
  for (let k = 0; ; k++) {
    try { ({ D, K } = yield* designAttempt(cfg, tF, log)); break; }
    catch (e) {
      if (!(k < retry && /yakınsamadı|geometrisi çözülemedi|fırsatı bulunamadı|transferi bulunamadı/.test(e.message))) throw k ? new Error(`${e.message}: ${siteOf(cfg.moonSite).name} için ${k + 1} aydınlanma penceresi denendi`) : e;
      tF += LUNATION_RETRY;
      log(`Bu aydınlanma penceresinde görev kurulamadı (${e.message}); sonraki pencere deneniyor (${E.utcString(tF).slice(0, 10)} sonrası)`, 0.05);
    }
  }
  D.cfg = cfg; D.STAGES = K.STAGES.map((s) => ({ ...s }));
  if (D.RAISE) D.STAGES[0].prop = Math.round(D.STAGES[0].prop + D.RAISE.propExtra);   // TLI kademesi yükseltme yakışlarının yakıtını da taşır
  if (K.ASCENT) D.ASCENT = K.ASCENT;
  if (K.TLI_NEED != null) D.TLI_NEED = K.TLI_NEED;
  if (K.LANDER_NEED != null) D.LANDER_NEED = K.LANDER_NEED;
  D.EARTH = { h: K.H_PARK, revs: K.PARK_REVS }; D.LLO = { ...(D.LLO || {}), h: K.H_LLO, revs: K.N_REV, P: K.P_LLO };
  if (K.moonSite.id !== DEFAULT_SITE) D.MOONSITE = K.moonSite.id;           // yalnız varsayılan değilse: Mission ve görüntü yeri buradan alır (moonsite.js siteOf)
  D.tTouch = lunarTimes(D).INDI;
  D.sunElAtLanding = sunElevationAtSite(D.tTouch, K.moonSite);
  const m0 = D.STAGES.reduce((s, q) => s + q.dry + q.prop, 0);
  log(`Araç: toplam ${m0.toFixed(0)} kg (TLI kademesi yakıtı ${D.STAGES[0].prop} kg, iniş aracı yakıtı ${D.STAGES[1].prop} kg)`, 0.99);
  log(`Tasarım tamam: fırlatma ${E.utcString(D.LAUNCH.t_launch)}, iniş ~${E.utcString(D.tTouch)}, Güneş ${D.sunElAtLanding.toFixed(1)}°`, 1);
  return D;
}

// tek tasarım denemesi (bağlam K baştan kurulur): rampa ve park eğimi yeniden denemeleri burada
function* designAttempt(cfg, tFrom, log) {
  const K = ctx(cfg);
  // rampa verilmemişse gerçek roket kendi rampasından (pads.js homeSite: Vulcan → SLC-41, Falcon 9 → SLC-40, Falcon Heavy → LC-39A; SLS/Saturn V LC-39B'de kalır).
  // Yapılandırmaya yazılmaz (cfg aynı kalır: önbellek anahtarı değişmez); fırlatma kaydı (LAUNCH.site, siteId, lat, lon) bu rampadandır
  const home = cfg.rocket && !cfg.site ? homeSite(cfg.rocket) : null;
  if (home) { K.site = home; K.SITE = home; log(`Rampa: ${home.name} (roketin kendi rampası)`, 0.015); }
  if (cfg.rocket) { const r = rocketOf(cfg.rocket), st = r.stage; log(`Fırlatma aracı: ${r.name} (${K.site.short || K.site.name}); TLI kademesi ${st.name}: ${st.engine}, ${st.T} kN, Isp ${st.isp} s, kuru ${st.dry} kg`, 0.02); }
  for (;;) {
    try { return { D: cfg.moon.type === 'HALO' ? yield* designHalo(K, tFrom, log) : yield* designApollo(K, tFrom, log), K }; }
    catch (e) {
      // uzun TLI yakışında (ör. ICPS ~13 dk) çözülen park düzlemi biraz döner; eğim KSC enleminin (28,57°) altına inerse rampa düzlemden geçmez.
      // Gerçek roket seçiliyse sıradaki park eğimiyle yeniden denenir (varsayılan araçta davranış değişmez)
      if (!((K.ROCKET || K.SITE) && /fırlatma fırsatı/.test(e.message) && K.incList.length > 1)) throw e;
      K.incList = K.incList.slice(1);
      log(`  ${e.message}: park eğimi ${K.incList[0]}° ile yeniden deneniyor`, 0.3);
    }
  }
}

// fırlatma fazlaması yinelemesi: tasarım ↔ en yakın fırlatma anı; bir fırsatın varışı çözümsüzse sıradaki fırsata (öteki azimut ya da ertesi gün) geçilir
const PHASE_ITERS = 20, PHASE_TOL = 120, NEXT_OPP = '  bu fırsatta varış çözümü yok; sıradaki fırlatma fırsatı deneniyor';

// ---------------------------------------------------------------- Apollo profili (LLO)
function* designApollo(K, tFrom, log) {
  K.arrState = (tP, x) => stPof(K, tP, x[0], x[1]);
  const vp = Math.sqrt(K.VINF ** 2 + 2 * E.MU_M / K.R_LLO), loiDv = vp - Math.sqrt(E.MU_M / K.R_LLO);
  sizeLander(K, loiDv, log);
  const LAND_AFTER = 4.35 * 86400 + (K.N_REV - 2) * K.P_LLO;
  const tL0 = findLandingWindow(tFrom + LAND_AFTER, K.moonSite);
  log(`Aydınlanma penceresi: iniş ~${E.utcString(tL0)} (Güneş ${SUN_EL_TARGET}° yükseklikte)`, 0.05); yield;
  let tP = tL0 - 700 - (K.N_REV + 0.5) * K.P_LLO;
  const tP0 = tP;
  let incT = K.incList[0], x0 = null, sol = null;
  // ilk varış anı çözümsüzse (geri yörünge perijeye oturmuyor ya da aktarma 180°'ye çok yakın: TLI hedeflemesi takılıyor) varış birkaç saat geciktirilir (Güneş saatte 0,5° yükselir)
  for (const dh of [0, 4, 8, 12, 16]) {
    tP = tP0 + dh * 3600; x0 = null;
    if (dh) { log(`  varış ${dh} saat geciktiriliyor`, 0.12); yield; }
    for (const inc of K.incList) {
      const cands = scanBack(K, tP, inc, APOLLO_GRID); yield;
      for (const c of cands.slice(0, 5)) { const sb = solveBack(K, tP, c.x, inc); yield; if (sb) { x0 = sb.x; incT = inc; break; } }
      if (x0) break;
      log(`  i=${inc}° ile çözüm yok, eğim artırılıyor`, 0.1);
    }
    if (!x0) continue;
    sol = designAt(K, tP, x0, incT, (m) => log(m, 0.2)); yield;
    if (sol) break;
  }
  if (!x0) throw new Error('Varış geometrisi çözülemedi');
  log(`Geri çözüm: uP=${x0[0].toFixed(2)}°, β=${x0[1].toFixed(2)}°, eğim ${incT}°`, 0.15); yield;
  if (!sol) throw new Error('TLI tasarımı yakınsamadı');
  let opt = null, chain = null, alt = [];
  for (let it = 0; it < PHASE_ITERS; it++) {
    const fr = Math.min(0.85, 0.2 + it * 0.07), say = (m) => log(m, fr);
    if (it > 0) sol = designAt(K, tP, x0, incT, say);
    if (!sol) {                                           // kaydırmadan sonra eski başlangıç tahmini yakınsamayabilir: varış geometrisi yeniden taranır
      const cands = scanBack(K, tP, incT, APOLLO_GRID); yield;
      for (const c of cands.slice(0, 5)) { const sb = solveBack(K, tP, c.x, incT); yield; if (sb) { sol = designAt(K, tP, sb.x, incT, say); if (sol) break; } }
    }
    if (!sol && alt.length) { tP = alt.shift(); log(NEXT_OPP, fr); yield; continue; }
    if (!sol) throw new Error('TLI tasarımı yakınsamadı');
    yield;
    x0 = sol.xArr;
    chain = raiseChainFor(K, sol);
    if (chain) { log(`  yükseltme: ${chain.burns.map((b) => `${b.dur.toFixed(0)} s (apoje ${b.apoAfter.toFixed(0)} km)`).join(' → ')}; park ${chain.leoAlt.toFixed(0)} km`, fr); yield; }
    const opts = phasingShift(K, sol, chain && { t: chain.S1.t, r: chain.S1.r, v: chain.S1.v }).filter((o) => o.delta > -3 * 3600).sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
    if (!opts.length) throw new Error(`${K.site.short || K.site.name}: fırlatma fırsatı bulunamadı`);
    opt = opts[0];
    log(`Fazlama ${it + 1}: fırlatma ${E.utcString(opt.t_launch)}, azimut ${opt.az.toFixed(1)}°, kaydırma ${(opt.delta / 60).toFixed(2)} dk`, fr); yield;
    if (Math.abs(opt.delta) < 1.0) break;
    alt = opts.slice(1, 4).map((o) => tP + o.delta);
    tP += opt.delta;
  }
  if (!sol || Math.abs(opt.delta) > PHASE_TOL) throw new Error('TLI tasarımı yakınsamadı');      // fazlama oturmadı: fırlatma anı park düzlemiyle uyuşmaz
  return {
    profile: 'APOLLO',
    TLI: { x: sol.x, t_ign: sol.t_ign, phat: sol.phat, hhat: sol.hhat },
    ARRIVAL: { t_P: sol.t_P, rP: sol.rP, vP: sol.vP, uP: sol.xArr[0], beta: sol.xArr[1], vp, kind: 'peri' },
    LAUNCH: { t_launch: opt.t_launch, t_ins: opt.t_ins, az: opt.az, coast: opt.coast, site: siteText(K.site), siteId: K.site.id, lat: K.site.lat, lon: K.site.lon },
    t_L: K.tLof(sol.t_P), inc: incT, label: E.utcString(opt.t_launch),
    DV: { ...(chain ? { RAISE: chain.dv * 1000 } : {}), TLI: sol.dvTli * 1000, LOI: loiDv * 1000, DOI: doiDv(K) * 1000, PDI: pdiDv(K) * 1000 },
    ...(chain ? raiseOutput(K, chain, opt.t_ins) : {}),
  };
}

// iki cisimli Lambert: lambert.js (saptırma deneyinin önleme görevi de kullanır)
// tam modelde itkisel atış: (t0, r0) -> t1'de rTgt; v tahmininden Newton. Döner {v0, v1 (varış hızı), err}
function shootImpulse(t0, r0, vGuess, t1, rTgt, { tol = 0.05, iters = 25 } = {}) {
  const fly = (v) => { const P = new E.Propagator(new E.State(t0, r0, v, 'M'), dummy(), 1800.0); P.runUntil(t1); return P.s.seleno(); };
  let v = vGuess.slice(), [rf, vf] = fly(v), F = sub(rf, rTgt);
  for (let it = 0; it < iters && norm(F) > tol; it++) {
    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], h = 1e-6;
    for (let k = 0; k < 3; k++) { const vv = v.slice(); vv[k] += h; const Fk = sub(fly(vv)[0], rTgt); for (let i = 0; i < 3; i++) J[i][k] = (Fk[i] - F[i]) / h; }
    let d = solve(J, F).map((x) => -x); const dn = norm(d); if (dn > 0.1) d = scale(d, 0.1 / dn);
    let lam = 1, vN, FN, rv;
    for (let bt = 0; bt < 6; bt++) { vN = add(v, scale(d, lam)); rv = fly(vN); FN = sub(rv[0], rTgt); if (norm(FN) < norm(F)) break; lam /= 2; }
    v = vN; F = FN; [rf, vf] = rv;
    if (!Number.isFinite(norm(F))) return null;
  }
  return norm(F) <= tol * 20 ? { v0: v, v1: vf, err: norm(F) } : null;
}

// ---------------------------------------------------------------- halo profili
function* designHalo(K, tFrom, log) {
  return yield* designHaloInner(K, tFrom, log);
}
function* designHaloInner(K, tFrom, log) {
  const hc = K.cfg.moon.halo, preset = HALO_PRESETS[hc.preset];
  log(`Halo ailesi: ${preset.name} hesaplanıyor (CR3BP)`, 0.03); yield;
  const orb = haloMember(preset), Ts = orb.T * CR.T_CR, st = orb.stats;
  log(`  periyot ${st.periodDays.toFixed(2)} g, perilün ${st.rpKm.toFixed(0)} km, apolün ${st.raKm.toFixed(0)} km, kararlılık ν=${orb.stability.toFixed(2)}`, 0.05); yield;
  const hoh = (r) => Math.PI * Math.sqrt(((r + K.R_LLO) / 2) ** 3 / E.MU_M);        // halo noktasından LLO'ya Hohmann süresi
  const LAND_AFTER = 4.0 * 86400 + (hc.revs + 1.0) * Ts + hoh(st.raKm) + 700 + (K.N_REV + 0.5) * K.P_LLO;
  const tL = findLandingWindow(tFrom + LAND_AFTER, K.moonSite);
  const tP2 = tL - 700 - (K.N_REV + 0.5) * K.P_LLO;
  log(`Aydınlanma penceresi: iniş ~${E.utcString(tL)}; LLO girişi ~${E.utcString(tP2)}`, 0.07); yield;
  // iki ayrılış seçeneği: (a) perilün civarından kısa transfer, (b) apolünden (düzlem değişimi ucuz) uzun transfer
  const s = unit(K.moonSite.icrf(tL)), zp = mtv(E.moonIcrfToMe(tL), [0, 0, 1]), n0 = unit(sub(zp, scale(s, dot(zp, s)))), m0 = cross(s, n0);
  const hOf = (b) => scale(add(scale(n0, Math.cos(b)), scale(m0, Math.sin(b))), -1);
  let dep = null, ref = null, nEval = 0;
  for (const opt of [{ key: 'peri', tof: hoh(st.rpGridKm), anchorOff: 0, name: 'perilünden' }, { key: 'apo', tof: hoh(st.raKm), anchorOff: 0.5 * Ts, name: 'apolünden' }]) {
    const tD0 = tP2 - opt.tof, anchor = tD0 + opt.anchorOff;
    const R = ephemerisHalo(orb, anchor, hc.revs, { before: 1.0 });
    yield;
    const [rD0, vD0] = R.state(tD0), hHalo = cross(rD0, vD0);
    let beta0 = Math.atan2(-dot(n0, rD0), dot(m0, rD0));          // düzlem rD'yi içersin
    if (dot(hOf(beta0), hHalo) < 0) beta0 += Math.PI;
    const [e1, e2] = planeBasis(K, tL, beta0, tP2), rq = scale(unit(rD0), -1);
    const u0 = Math.atan2(dot(rq, e2), dot(rq, e1)) / D2R - 12;
    let best = null;
    const cost = ([dtH, uP, bD]) => {
      nEval++;
      const tD = tD0 + dtH * 3600, [rD, vD] = R.state(tD), tgt = lloState(K, tP2, tL, uP, bD);
      const lam = lambert(rD, tgt.r, tP2 - tD, E.MU_M, tgt.h);
      if (!lam) return 1e3;
      const sh = shootImpulse(tD, rD, lam.v1, tP2, tgt.r);
      if (!sh) return 1e3;
      const dv1 = norm(sub(sh.v0, vD)), dv2 = norm(sub(tgt.v, sh.v1)), tot = dv1 + dv2;
      if (!best || tot < best.tot) best = { tot, dv1, dv2, tD, rD, vD, v0: sh.v0, vArr: sh.v1, tgt, uP, beta: bD, opt: opt.key, name: opt.name };
      return tot;
    };
    const nm = nelderMeadGen(cost, [0, u0, beta0 / D2R], [opt.key === 'apo' ? 3 : 0.5, 15, 8], { maxEval: 60, tol: 1e-4 });
    for (let r = nm.next(); !r.done; r = nm.next()) yield;
    if (best) log(`  ${opt.name} ayrılış: Δv ${(best.dv1 * 1000).toFixed(0)} + LLO girişi ${(best.dv2 * 1000).toFixed(0)} m/s`, opt.key === 'peri' ? 0.2 : 0.3);
    if (best && (!dep || best.tot < dep.tot)) { dep = best; ref = R; }
  }
  if (!dep || dep.tot > 5) throw new Error('Halo→LLO transferi bulunamadı');
  log(`Halo→LLO: ${dep.name} ayrılış ${E.utcString(dep.tD)}, toplam ${(dep.tot * 1000).toFixed(0)} m/s (${nEval} deneme)`, 0.35); yield;
  // Dünya -> halo varışı: varış noktası halo boyunca (faz) ve varış hız yönü (θ, φ) aranır
  K.arrState = (tA, [th, ph]) => {
    const [rA, vH] = ref.state(tA), ev = unit(vH), ru = unit(rA), er = unit(sub(ru, scale(ev, dot(ru, ev)))), en = cross(ev, er);
    const d = add(add(scale(ev, Math.cos(ph * D2R) * Math.cos(th * D2R)), scale(er, Math.cos(ph * D2R) * Math.sin(th * D2R))), scale(en, Math.sin(ph * D2R)));
    const vp = Math.sqrt(K.VINF ** 2 + 2 * E.MU_M / norm(rA));
    return new E.State(tA, rA, scale(d, vp), 'M');
  };
  const nriDv = (tA, x) => { const s0 = K.arrState(tA, x); return norm(sub(ref.state(tA)[1], s0.v)); };
  const GRID = []; for (let ph = -75; ph <= 75; ph += 25) for (let th = -180; th < 180; th += 30) GRID.push([th, ph]);
  const prov = E.provider(), planets = prov.planets;
  const solveAt = function* (tA, inc) {                         // tA'da en ucuz varış çözümü
    FAST_ABORT = true; prov.planets = () => [];
    let cands = [];
    try {
      const coarse = scanBack(K, tA, inc, GRID); yield;
      // ince tarama: en iyi kaba adayların çevresinde 7.5° adımlı yerel ızgara
      const seen = new Set();
      for (const c of coarse.slice(0, 4)) {
        const loc = [];
        for (let dp = -15; dp <= 15; dp += 7.5) for (let dt = -15; dt <= 15; dt += 7.5) {
          const th = c.x[0] + dt, ph = Math.max(-89, Math.min(89, c.x[1] + dp)), k = th.toFixed(1) + ',' + ph.toFixed(1);
          if (!seen.has(k)) { seen.add(k); loc.push([th, ph]); }
        }
        cands.push(...scanBack(K, tA, inc, loc)); yield;
      }
      cands.sort((p, q) => p.cost - q.cost);
    } finally { FAST_ABORT = false; prov.planets = planets; }
    const sols = [];
    for (const c of cands.slice(0, 6)) {
      if (sols.some((s0) => Math.hypot(s0.x0[0] - c.x[0], s0.x0[1] - c.x[1]) < 5)) continue;
      const sb = solveBack(K, tA, c.x, inc); yield; if (sb) sols.push({ x: sb.x, x0: c.x, dv: nriDv(tA, sb.x) });
      if (sols.length >= 3) break;
    }
    sols.sort((a, b) => a.dv - b.dv);
    return sols[0] || null;
  };
  const tNriP = ref.tNri;                                         // referansın NRI perilünü
  // halo'da en az 'revs' tur kalınsın: varış, ayrılıştan en az revs·T önce
  const fMax = (dep.tD - hc.revs * Ts - tNriP) / Ts;
  let incT = null, arr = null, fLim = fMax;
  // önce istenen kalışla; doğrudan varış geometrisi yoksa varış yarım tur geç (kalış kısalır)
  for (const fTop of [fMax, fMax + 0.5]) {
    for (const inc of K.incList.slice(0, fTop === fMax ? 2 : K.incList.length)) {
      const tries = [];
      for (const f of [fTop, fTop - 0.125, fTop - 0.25, fTop - 0.5]) {
        const tA = tNriP + f * Ts; if (tA < ref.t0 + 3600 || tA > dep.tD - 0.2 * Ts) continue;
        const r = yield* solveAt(tA, inc);
        if (r) tries.push({ ...r, tA, f });
        log(`  varış fazı ${f.toFixed(2)} (i=${inc}°): ${r ? 'NRI ' + (r.dv * 1000).toFixed(0) + ' m/s' : 'çözüm yok'}`, 0.4);
      }
      if (tries.length) { tries.sort((a, b) => a.dv - b.dv); arr = tries[0]; incT = inc; fLim = fTop; break; }
    }
    if (arr) break;
    log(`  istenen kalışla doğrudan varış bulunamadı; varış yarım tur geciktiriliyor`, 0.42);
  }
  if (!arr) throw new Error('Dünya→halo varış geometrisi çözülemedi');
  // fazı yerel olarak inceltelim (±1/16 tur, sıcak başlangıçla)
  for (const df of [-1 / 16, 1 / 16]) {
    const tA = arr.tA + df * Ts; if (tA < ref.t0 + 3600 || tA > tNriP + (fLim + 0.02) * Ts) continue;
    const sb = solveBack(K, tA, arr.x, incT); yield;
    if (sb) { const dv = nriDv(tA, sb.x); if (dv < arr.dv) arr = { x: sb.x, dv, tA, f: arr.f + df }; }
  }
  let tA = arr.tA, x0 = arr.x;
  log(`Halo varışı: ${E.utcString(tA)} (faz ${arr.f.toFixed(3)}), NRI ~${(arr.dv * 1000).toFixed(0)} m/s, eğim ${incT}°, halo'da ~${((dep.tD - tA) / Ts).toFixed(2)} tur`, 0.5); yield;
  // iniş aracı boyutlandırma
  const skRes = (preset.by === 'period' ? 0.002 : 0.010) * (hc.revs + 1);
  sizeLander(K, arr.dv + skRes + dep.dv1 + dep.dv2, log);
  let sol = null, opt = null, chain = null, alt = [];
  for (let it = 0; it < PHASE_ITERS; it++) {
    const fr = Math.min(0.95, 0.55 + it * 0.04);
    sol = designAt(K, tA, x0, incT, (m) => log(m, fr));
    if (!sol && it > 0) {                                           // fazlama kaydırması büyükse eski başlangıç tahmini yakınsamayabilir: varış çözümü yeniden taranır
      const r = yield* solveAt(tA, incT);
      if (r) { x0 = r.x; sol = designAt(K, tA, x0, incT, (m) => log(m, fr)); }
    }
    if (!sol && alt.length) {                                       // en yakın fırlatma fırsatının varışı çözümsüz: sıradaki fırsat (öteki azimut ya da ertesi gün) denenir
      tA = alt.shift(); log(NEXT_OPP, fr); yield; continue;
    }
    if (!sol) throw new Error('TLI tasarımı yakınsamadı');
    yield;
    x0 = sol.xArr;
    chain = raiseChainFor(K, sol);
    // varış halo boyunca kayabilir: halo ve iniş zamanlaması sabit kalır
    const lo = ref.t0 + 3600 - tA, hi = Math.min(tNriP + (fLim + 0.05) * Ts, dep.tD - 0.15 * Ts) - tA;
    const all = phasingShift(K, sol, chain && { t: chain.S1.t, r: chain.S1.r, v: chain.S1.v }), opts = all.filter((o) => o.delta > lo && o.delta < hi).sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
    if (!opts.length) throw new Error(`${K.site.short || K.site.name}: fırlatma fırsatı bulunamadı`);
    opt = opts[0];
    log(`Fazlama ${it + 1}: fırlatma ${E.utcString(opt.t_launch)}, azimut ${opt.az.toFixed(1)}°, varış kaydırma ${(opt.delta / 60).toFixed(2)} dk`, fr); yield;
    if (Math.abs(opt.delta) < 1.0) break;
    alt = opts.slice(1, 4).map((o) => tA + o.delta);
    tA += opt.delta;
  }
  if (!sol || Math.abs(opt.delta) > PHASE_TOL) throw new Error('TLI tasarımı yakınsamadı');      // fazlama oturmadı: fırlatma anı park düzlemiyle uyuşmaz
  const nri = nriDv(sol.t_P, sol.xArr);
  const [, vH] = ref.state(sol.t_P);
  return {
    profile: 'HALO',
    TLI: { x: sol.x, t_ign: sol.t_ign, phat: sol.phat, hhat: sol.hhat },
    ARRIVAL: { t_P: sol.t_P, rP: sol.rP, vP: sol.vP, th: sol.xArr[0], ph: sol.xArr[1], kind: 'halo', vHalo: vH },
    LAUNCH: { t_launch: opt.t_launch, t_ins: opt.t_ins, az: opt.az, coast: opt.coast, site: siteText(K.site), siteId: K.site.id, lat: K.site.lat, lon: K.site.lon },
    HALO: { preset: hc.preset, name: preset.name, revs: hc.revs, T: Ts, stats: st, stability: orb.stability,
      patches: ref.patches, tNri: sol.t_P, tDep: dep.tD, depFrom: dep.opt },
    DEP: { t: dep.tD, dv: sub(dep.v0, dep.vD), tP2, rP2: dep.tgt.r, vP2: dep.tgt.v, h: dep.tgt.h, uP: dep.uP, beta: dep.beta, from: dep.opt },
    LLO: { tP: tP2, n: dep.tgt.h },
    t_L: tL, inc: incT, label: E.utcString(opt.t_launch),
    DV: { ...(chain ? { RAISE: chain.dv * 1000 } : {}), TLI: sol.dvTli * 1000, NRI: nri * 1000, SK: skRes * 1000, DEP: dep.dv1 * 1000, LLOI: dep.dv2 * 1000, DOI: doiDv(K) * 1000, PDI: pdiDv(K) * 1000 },
    ...(chain ? raiseOutput(K, chain, opt.t_ins) : {}),
  };
}
// Nelder–Mead'in üreteç sürümü (her değerlendirmede yield)
function* nelderMeadGen(f, x0, steps, { maxEval = 80, tol = 1e-3 } = {}) {
  const n = x0.length; let pts = [x0.slice()];
  for (let i = 0; i < n; i++) { const p = x0.slice(); p[i] += steps[i]; pts.push(p); }
  let vals = []; for (const p of pts) { vals.push(f(p)); yield; }
  let ev = n + 1;
  const F = (x) => { ev++; return f(x); };
  while (ev < maxEval) {
    const idx = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]); pts = idx.map((i) => pts[i]); vals = idx.map((i) => vals[i]);
    if (Math.abs(vals[n] - vals[0]) < tol) break;
    const c = new Array(n).fill(0); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += pts[i][j] / n;
    const at = (k) => c.map((cj, j) => cj + k * (pts[n][j] - cj));
    const xr = at(-1), fr = F(xr); yield;
    if (fr < vals[0]) { const xe = at(-2), fe = F(xe); yield; if (fe < fr) { pts[n] = xe; vals[n] = fe; } else { pts[n] = xr; vals[n] = fr; } }
    else if (fr < vals[n - 1]) { pts[n] = xr; vals[n] = fr; }
    else {
      const xc = fr < vals[n] ? at(-0.5) : at(0.5), fc = F(xc); yield;
      if (fc < Math.min(fr, vals[n])) { pts[n] = xc; vals[n] = fc; }
      else { for (let i = 1; i <= n; i++) { pts[i] = pts[i].map((x, j) => pts[0][j] + 0.5 * (x - pts[0][j])); vals[i] = F(pts[i]); yield; } }
    }
  }
  const i0 = vals.indexOf(Math.min(...vals));
  return { x: pts[i0], f: vals[i0], evals: ev };
}
