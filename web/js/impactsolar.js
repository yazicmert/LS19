// Güneş aktivitesi: ayın (ya da günün) F10.7 ve Ap'si (yörünge bozunması hesabı, impact.js).
//
// Termosfer yoğunluğu Güneş çevrimiyle değişir; MSIS 2.1'e göre küresel ortalamada en az (F10.7 = 80) ile en çok (250) arası 200 km'de 2,2×, 400 km'de 12×,
// 600 km'de 35×. Yoğunluk bu yüzden ayın F10.7 ve Ap'siyle MSIS tablosundan alınır (impactatmos.js; ayar katsayısı yok).
// F10.7(t): öncelik aylık tablodadır (web/data/f107.json; tools/uzay_havasi.mjs CelesTrak SW-All.txt'ten üretir): 1957'den bugüne gözlenen aylık ortalama ve
// CelesTrak'ın ~16 yıllık aylık tahmini. Tablo yüklenmediyse ya da tarih tablonun dışındaysa 11 yıllık ortalama çevrim biçimi kullanılır: en az 70 sfu,
// en çok 185 sfu (son dört çevrimin en yüksek yıllık ortalamalarının ortalaması: 1989 213, 2001 184, 2014 146, 2024 191), 25. çevrim en azı Aralık 2019.
// Gelecek çevrimlerin gerçek genliği önceden bilinemez: uzun vadeli tahmin yine belirsizdir (güven kuralları).
import { YEAR } from './impactconst.js';

const DAY_MS = 864e5;
const F_MIN = 70, F_MAX = 185, CYCLE_YR = 11, CYCLE_RISE_YR = 4.85, CYCLE_T0 = Date.UTC(2019, 11, 15), AP = 15;

export function solarCycleF107(ms) {
  const x = ((((ms - CYCLE_T0) / (YEAR * DAY_MS)) % CYCLE_YR) + CYCLE_YR) % CYCLE_YR;
  const s = x < CYCLE_RISE_YR
    ? 0.5 * (1 - Math.cos(Math.PI * x / CYCLE_RISE_YR))
    : 0.5 * (1 + Math.cos(Math.PI * (x - CYCLE_RISE_YR) / (CYCLE_YR - CYCLE_RISE_YR)));
  return F_MIN + (F_MAX - F_MIN) * s;
}

// ---------------------------------------------------------------- aylık ve günlük tablo
// { ilkAy: 'YYYY-AA', f: [sfu…] } (f107.json); null -> ortalama çevrim. Değerler ay ortasına yerleştirilip doğrusal aradeğerlenir.
let SOLAR = null;

const validTable = (j) => !!j && Array.isArray(j.f) && j.f.length >= 2 && j.f.every((x) => x > 30) && /^\d{4}-\d{2}$/.test(j.ilkAy || '');

// tahmin aylarının Ap'si: son 12 gözlenen ayın ortalaması
function apTailOf(j) {
  const ap = Array.isArray(j.ap) ? j.ap.filter((x) => x != null && x >= 0) : [];
  return ap.length ? ap.slice(-12).reduce((s, x) => s + x, 0) / Math.min(12, ap.length) : AP;
}

// günlük (son ~3 yıl, gözlenen): 81 günlük ortalama F10.7 ve günlük Ap; bu aralıkta aylık değerlerin yerine geçer, ölçümü olmayan gün (null) aylık değere döner
function dailyOf(g) {
  if (!g || !Array.isArray(g.f81) || !/^\d{4}-\d{2}-\d{2}$/.test(g.ilkGun || '')) return null;
  const d0 = Date.parse(g.ilkGun + 'T00:00:00Z');
  return { d0, d1: d0 + g.f81.length * DAY_MS, f81: g.f81, ap: g.ap };
}

export function setSolarTable(j) {
  if (!validTable(j)) { SOLAR = null; return false; }                   // bozuk tablo yerine ortalama çevrim
  const [y, m] = j.ilkAy.split('-').map(Number), n = j.f.length;
  // ay başları ve ay ortaları bir kez (tümleyici her adımda sorar; Date.UTC ve new Date her çağrıda pahalıydı): ms0[k] ≤ t < ms0[k+1] ise t, tablonun k. ayında
  const ms0 = new Float64Array(n + 1), midT = new Float64Array(n);
  for (let k = 0; k <= n; k++) ms0[k] = Date.UTC(y, m - 1 + k, 1);
  for (let k = 0; k < n; k++) midT[k] = Date.UTC(y, m - 1 + k, 15, 12);
  SOLAR = {
    ms0, midT, n, kLast: 0, t0: midT[0], t1: midT[n - 1],
    f: j.f, ap: Array.isArray(j.ap) ? j.ap : [], apTail: apTailOf(j),
    sonGozlem: j.sonGozlem || null, guncelleme: j.guncelleme || null,
    day: dailyOf(j.gunluk),
  };
  return true;
}
export const solarTableInfo = () => (SOLAR ? { from: SOLAR.t0, to: SOLAR.t1, sonGozlem: SOLAR.sonGozlem, guncelleme: SOLAR.guncelleme } : null);

const dayIdx = (ms) => (SOLAR && SOLAR.day && ms >= SOLAR.day.d0 && ms < SOLAR.day.d1 ? Math.floor((ms - SOLAR.day.d0) / DAY_MS) : -1);
const inTable = (ms) => !!SOLAR && !(ms < SOLAR.t0) && !(ms > SOLAR.t1);
// gözlenen günlük veri aralığında mı (tümleyici orada adımı 1 güne sınırlar)
export const inDailyRange = (ms) => dayIdx(ms) >= 0;

// t'nin tablodaki ay sırası (t0 ≤ t ≤ t1): son bulunan ay önce denenir (tümleyici zamanda ilerler), değilse ikiye bölerek arama.
// Sonuç (yıl − y0)·12 + ay − (m0 − 1) ile aynıdır (test_decaywork.js)
function monthIdx(ms) {
  const M = SOLAR.ms0, k = SOLAR.kLast;
  if (ms >= M[k] && ms < M[k + 1]) return k;
  if (ms >= M[k + 1] && ms < M[k + 2]) return (SOLAR.kLast = k + 1);
  let lo = 0, hi = SOLAR.n;                                             // M[lo] ≤ t < M[hi]
  while (hi - lo > 1) {
    const c = (lo + hi) >> 1;
    if (ms >= M[c]) lo = c; else hi = c;
  }
  return (SOLAR.kLast = lo);
}

// aylık ortalama Ap (gözlenen; tablo dışında ya da tahmin aylarında son 12 ayın ortalaması, tablo yoksa 15)
export function solarAp(ms) {
  const di = dayIdx(ms);
  if (di >= 0 && SOLAR.day.ap[di] != null) return SOLAR.day.ap[di];
  if (!inTable(ms)) return SOLAR ? SOLAR.apTail : AP;
  const v = SOLAR.ap[monthIdx(ms)];
  return v != null && v >= 0 ? v : SOLAR.apTail;
}
export function solarF107(ms) {
  const di = dayIdx(ms);
  if (di >= 0 && SOLAR.day.f81[di] > 30) return SOLAR.day.f81[di];
  if (!inTable(ms)) return solarCycleF107(ms);
  const T = SOLAR.midT;
  let k = monthIdx(ms);
  if (ms < T[k]) k--;
  k = Math.max(0, Math.min(SOLAR.n - 2, k));
  const u = (ms - T[k]) / (T[k + 1] - T[k]);
  return SOLAR.f[k] + (SOLAR.f[k + 1] - SOLAR.f[k]) * u;
}
