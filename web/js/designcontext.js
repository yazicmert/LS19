// Tasarım bağlamı K: yapılandırmadan türetilen sabitler, araç kademeleri ve yerler. Görev tasarımının bütün parçaları (design*.js) bunu taşır.
import * as E from './engine.js';
import { STAGES as BASE_STAGES } from './mission.js';
import { siteOf, DEFAULT_SITE } from './moonsite.js';
import { stageRecord, rocketOf, CUSTOM_ID, setCustomRocket } from './rockets.js';
import { LEGACY_SITE } from './pads.js';
import { ROLES } from './rigidbody.js';
import { DEFAULT_RAISE } from './designconfig.js';

export const D2R = Math.PI / 180;

// fırlatmadan yörüngeye girişe süre: seçili roketin gerçek giriş zamanı (rockets.js ascent.tIns; genel kademe 600 s) — kalkış canlandırması
// (ascentplay.js) bu süreyle gerçek zamanlı oynar, görev saati ile roketin uçuş saati aynıdır. Giriş noktası rampadan 16° uzakta (designphase.js).
const ASCENT_T = 600.0;
export function ascentTime(rocket) {
  const a = rocketOf(rocket).ascent;
  return a && a.tIns > 0 ? a.tIns : ASCENT_T;
}

// ---------------------------------------------------------------- kademeler
// yönelim iticileri ve yakıtı kuru kütleyle orantılı (varsayılan araç 1300 kg: aynı açısal ivme). Sabit kalsa hafif araç itici yakıtını (36 kg) iniş
// başlamadan darbelerle bitirip denetimsiz kalıyor, inişte çarpıyordu
function landerDyn(dry) {
  const k = dry / BASE_STAGES[1].dry, r = ROLES.lander.rcs;
  return k === 1 ? {} : { dyn: { rcs: { ...r, F: r.F * k, prop: r.prop * k } } };
}
const landerRecord = (L) => ({ name: 'İniş aracı', dry: L.dry, prop: L.tank, tank: L.tank, T: L.T, isp: L.isp, thr_min: 0.10, ...landerDyn(L.dry) });
// 0: TLI kademesi, 1: iniş aracı
function stagesOf(cfg) {
  const out = BASE_STAGES.map((s) => ({ ...s }));
  if (cfg.rocket) out[0] = stageRecord(cfg.rocket);
  if (cfg.lander) out[1] = landerRecord(cfg.lander);
  return out;
}

// denenecek park eğimleri: istenen, sonra giderek büyüyen
function inclinations(inc) {
  if (Math.abs(inc - 28.7) < 1e-9) return [28.7, 30, 32.5, 35, 40];
  return [inc, inc + 2, inc + 4, inc + 7, inc + 11].filter((x) => x <= 90);
}

export function designContext(cfg, stages) {
  if (cfg.rocket === CUSTOM_ID) setCustomRocket(cfg.ozel);                  // tasarım (ana iş parçacığı ya da worker) kullanıcının roketini kurar
  const H_PARK = cfg.earth.h, R_PARK = E.R_E + H_PARK;
  const H_LLO = cfg.moon.llo.h, R_LLO = E.R_M + H_LLO, N_LLOm = Math.sqrt(E.MU_M / R_LLO ** 3), P_LLO = 2 * Math.PI / N_LLOm;
  const N_REV = cfg.moon.llo.revs;
  // TLI öncesi yörünge: yükseltme yoksa dairesel park yörüngesi; varsa perijesi R_PARK, apojesi RA olan elips (TLI perijede başlar)
  const RAISE = cfg.earth.raise || DEFAULT_RAISE, RA = RAISE.n ? E.R_E + RAISE.ha : R_PARK;
  const V_PRE = RAISE.n ? Math.sqrt(E.MU_E * (2 / R_PARK - 2 / (R_PARK + RA))) : Math.sqrt(E.MU_E / R_PARK);
  return {
    cfg, H_PARK, R_PARK, PARK_REVS: cfg.earth.revs, incList: inclinations(cfg.earth.inc), H_LLO, R_LLO, N_LLOm, P_LLO, N_REV, VINF: 0.85, RAISE, RA, V_PRE,
    STAGES: stages || stagesOf(cfg),
    ROCKET: cfg.rocket || null, SITE: cfg.site || null,
    site: cfg.site || LEGACY_SITE, moonSite: siteOf(cfg.moonSite || DEFAULT_SITE),          // site: fırlatma rampası (Dünya); moonSite: Ay iniş yeri
    tLof: (tP) => tP + 700.0 + (N_REV + 0.5) * P_LLO,                       // LLO girişinden iniş anına
    arrState: null,                                                        // (tP, x) → Ay'a varış durumu; profil kurar (designapollo.js, designhalo.js)
  };
}
// yığının toplam kütlesi (kg)
export const stackMass = (K) => K.STAGES.reduce((s, q) => s + q.dry + q.prop, 0);
