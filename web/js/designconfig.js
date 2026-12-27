// Görev yapılandırması: varsayılan, hazır profiller, alan denetimi (normalizeConfig) ve etiketi; kullanıcının iniş aracının sınırları (görev tasarımı, design.js).
// Varsayılan değerler çıktıya yazılmaz (rampa, roket, iniş yeri): hazır tasarımların önbellek anahtarı değişmesin.
import { validSite, siteOf, DEFAULT_SITE } from './moonsite.js';
import { ROCKETS, DEFAULT_ROCKET, rocketOf, CUSTOM_ID, validCustom } from './rockets.js';
import { LEGACY_SITE, minIncl, inclRange } from './pads.js';
import { HALO_PRESETS } from './halo.js';
import { t as tr } from './i18n.js';

export const DEFAULT_RAISE = { n: 0, ha: 20000 };     // yörünge yükseltme: TLI öncesi apoje yükseltme yakışı sayısı (0 = yok) ve son apoje irtifası (km)
export const DEFAULT_CONFIG = {
  earth: { h: 185, inc: 28.7, revs: 1.5, raise: DEFAULT_RAISE },   // Dünya park yörüngesi: irtifa (km), eğim (°), tur (yükseltmeden önce park yörüngesinde)
  moon: { type: 'LLO', llo: { h: 110, revs: 2 }, halo: { preset: 'NRHO92', revs: 1 } },
};
const haloProfile = (preset) => ({ earth: DEFAULT_CONFIG.earth, moon: { type: 'HALO', llo: { h: 100, revs: 2 }, halo: { preset, revs: 1 } } });
export const PROFILES = {
  APOLLO: { name: 'Apollo, hızlı (LLO 110 km, 2 tur)', cfg: DEFAULT_CONFIG },
  APOLLO11: { name: 'Apollo 11 gibi (LLO 110 km, 13 tur)', cfg: { earth: { h: 185, inc: 32.5, revs: 1.5 }, moon: { type: 'LLO', llo: { h: 110, revs: 13 }, halo: DEFAULT_CONFIG.moon.halo } } },
  NRHO: { name: 'Artemis: NRHO 9:2 bekleme (1 tur) + LLO', cfg: haloProfile('NRHO92') },
  L2: { name: 'L2 halo bekleme + LLO', cfg: haloProfile('L2S13') },
  L1: { name: 'L1 halo bekleme + LLO', cfg: haloProfile('L1N10') },
  YUKSELTME: { name: 'Yörünge yükseltmeli: 3 yakış (apoje 40.000 km) + TLI + LLO', cfg: { earth: { h: 185, inc: 28.7, revs: 1.5, raise: { n: 3, ha: 40000 } }, moon: DEFAULT_CONFIG.moon } },
};

// ---------------------------------------------------------------- alan denetimi
const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// boş ya da sayı olmayan alan varsayılanı alır (+'' = 0 alt sınıra çekilip 30 km'lik LLO, 0,5 turluk park veriyordu)
const sayi = (v, d) => (v == null || (typeof v === 'string' && !v.trim()) || !Number.isFinite(+v) ? d : +v);

function normalizeRaise(r) {
  const n = clamp(Math.round(sayi(r.n, DEFAULT_RAISE.n)), 0, 4);
  return { ...r, n, ha: n ? clamp(sayi(r.ha, DEFAULT_RAISE.ha), 1000, 100000) : DEFAULT_RAISE.ha };     // yükseltme yoksa apoje anlamsız: tek biçim (önbellek anahtarı)
}
// fırlatma rampası (pads.js siteOf); yoksa null: eski varsayılan KSC noktası
function normalizePad(st) {
  if (!st || !Number.isFinite(+st.lat) || !Number.isFinite(+st.lon) || Math.abs(st.lat) > 90) return null;
  const out = { id: st.id | 0, name: String(st.name || 'Rampa').slice(0, 80), lat: +(+st.lat).toFixed(5), lon: +(+st.lon).toFixed(5) };
  if (Array.isArray(st.az) && st.az.length === 2 && st.az.every(Number.isFinite)) out.az = [+st.az[0], +st.az[1]];   // menzil güvenliği azimut aralığı (pads.js)
  return out;
}
// Menzilin izinli azimutlarıyla ulaşılabilen eğim aralığı (yoksa yalnız enlem sınırı); varsayılan rampa LC-39B: 28,7°–59,7°.
// Doğrudan fırlatmada park eğimi rampa enleminden küçük olamaz (köpek bacağı manevrası modellenmez)
function inclLimits(pad) {
  if (!pad) return inclRange(LEGACY_SITE.lat, LEGACY_SITE.az);
  return (pad.az && inclRange(pad.lat, pad.az)) || [minIncl(pad.lat), 90];
}

export function normalizeConfig(c) {
  const d = clone(DEFAULT_CONFIG), cfg = c ? clone(c) : {}, cEarth = cfg.earth || {}, cMoon = cfg.moon || {};
  const earth = { ...d.earth, ...cEarth, raise: normalizeRaise({ ...DEFAULT_RAISE, ...(cEarth.raise || {}) }) };
  const moon = { ...d.moon, ...cMoon, llo: { ...d.moon.llo, ...(cMoon.llo || {}) }, halo: { ...d.moon.halo, ...(cMoon.halo || {}) } };
  const out = { earth, moon }, pad = normalizePad(cfg.site);
  if (pad) out.site = pad;
  const [incMin, incMax] = inclLimits(pad);
  earth.h = clamp(sayi(earth.h, d.earth.h), 160, 1000);
  earth.inc = clamp(sayi(earth.inc, d.earth.inc), incMin, incMax);
  earth.revs = clamp(sayi(earth.revs, d.earth.revs), 0.5, 15.5);
  moon.llo.h = clamp(sayi(moon.llo.h, d.moon.llo.h), 30, 500);
  moon.llo.revs = clamp(Math.round(sayi(moon.llo.revs, d.moon.llo.revs)), 1, 40);
  moon.halo.revs = clamp(Math.round(sayi(moon.halo.revs, d.moon.halo.revs)), 1, 6);
  if (!HALO_PRESETS[moon.halo.preset]) moon.halo.preset = 'NRHO92';
  if (moon.type !== 'HALO') moon.type = 'LLO';
  // fırlatma aracı (rockets.js); kullanıcının roketinin tanımı yapılandırmada taşınır
  const ozel = cfg.rocket === CUSTOM_ID ? validCustom(cfg.ozel) : null;
  if (cfg.rocket && cfg.rocket !== DEFAULT_ROCKET && ROCKETS[cfg.rocket]) out.rocket = cfg.rocket;
  else if (ozel) { out.rocket = CUSTOM_ID; out.ozel = ozel; }
  // kullanıcının iniş aracı (yoksa varsayılan araç: yakıtı göreve göre boyutlanır)
  const lander = validLander(cfg.lander);
  if (lander) out.lander = lander;
  // Ay iniş yeri (moonsite.js). Kutup bölgeleri desteklenmez (validSite)
  if (cfg.moonSite && validSite(cfg.moonSite) !== DEFAULT_SITE) out.moonSite = validSite(cfg.moonSite);
  return out;
}

// parçalar ayrı ayrı çevrilir (birleşik satır tek kalıba uymaz)
export function configLabel(cfg) {
  const e = cfg.earth, m = cfg.moon, parts = [];
  if (cfg.rocket) parts.push(tr(rocketOf(cfg.rocket).name));
  if (cfg.site) parts.push(cfg.site.name);
  const raise = e.raise && e.raise.n ? ' ' + tr('+ {0} yükseltme yakışı (apoje {1} km)', e.raise.n, e.raise.ha) : '';
  parts.push(tr('Dünya park {0} km, i {1}°, {2} tur', e.h, e.inc, e.revs) + raise);
  const halo = m.type === 'HALO' ? tr('{0}, {1} tur', tr(HALO_PRESETS[m.halo.preset].name), m.halo.revs) + ' + ' : '';
  parts.push(halo + tr('LLO {0} km, {1} tur', m.llo.h, m.llo.revs));
  if (cfg.moonSite) parts.push(tr(siteOf(cfg.moonSite).name));
  return parts.join(' · ');
}

// ---------------------------------------------------------------- kullanıcının iniş aracı ("Kendi aracım")
// kuru kütle (kg), tank (kg), itki (kN), Isp (s). Varsayılan araçtan farkı: yakıt göreve göre boyutlanmaz, tank doludur; gereken tanktan fazlaysa tasarım
// "yetmez" der (designvehicle.js sizeLander). TLI kademesi dolu aracı taşır.
export const LANDER_LIMITS = { dry: [200, 50000], tank: [100, 100000], T: [0.5, 500], isp: [200, 470] };
const ONDALIK = new Set(['isp', 'T']);                // 0,1 duyarlıkla saklanan alanlar; ötekiler tam sayı
export function validLander(o) {
  if (!o || typeof o !== 'object') return null;
  const out = {};
  for (const [k, [a, b]] of Object.entries(LANDER_LIMITS)) {
    const v = +o[k];
    if (!Number.isFinite(v) || v < a || v > b) return null;
    out[k] = ONDALIK.has(k) ? Math.round(v * 10) / 10 : Math.round(v);
  }
  return out;
}
