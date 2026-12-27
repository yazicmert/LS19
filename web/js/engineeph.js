// Fizik motorunun gök sabitleri, efemeris sağlayıcısı, çerçeveleri ve zamanı (engine.js'ten ayrıldı). Birimler ve çerçeve: engine.js.
import { sub, scale, mm, mT, R1, R2, R3 } from './vec3.js';

export const MU_E = 398600.435507, MU_M = 4902.800118, MU_S = 132712440041.279;
export const R_E = 6378.1363, J2_E = 1.0826267e-3;
export const R_M_REF = 1738.0, R_M = 1737.4, J2_M = 2.03213e-4, C22_M = 2.2382e-5;
export const G0 = 9.80665e-3, SOI_M = 66100.0;
// Ay'ın J2 + C22 ivmesi (km/s², merkez terim hariç): PA çerçevesindeki konum (km), r2 = |p|²
export function moonJ2C22([x, y, z], r2 = x * x + y * y + z * z) {
  const r5 = r2 * r2 * Math.sqrt(r2), r7 = r5 * r2, Rr = R_M_REF * R_M_REF;
  const kJ = (-1.5 * J2_M * MU_M * Rr) / r5, q = (5 * z * z) / r2, kC = 3 * MU_M * Rr * C22_M, w = x * x - y * y;
  return [kJ * x * (1 - q) + kC * (2 * x / r5 - 5 * w * x / r7), kJ * y * (1 - q) + kC * (-2 * y / r5 - 5 * w * y / r7), kJ * z * (3 - q) + kC * (-5 * w * z / r7)];
}
const TT_UTC = 69.184, DAY = 86400.0;

// ------------------------------------------------------------------ efemeris
let EPH = null;

function chebder(c) {             // numpy.polynomial.chebyshev.chebder karşılığı
  const n = c.length, d = new Array(n - 1).fill(0);
  const cc = c.slice();
  for (let j = n - 1; j > 2; j--) { d[j - 1] = 2 * j * cc[j]; cc[j - 2] += (j * cc[j]) / (j - 2); }
  if (n - 1 > 1) d[1] = 4 * cc[2];
  d[0] = cc[1];
  return d;
}

export function loadEphemeris(data) {
  const me = data.me_from_pa_arcsec_313.map((a) => (a / 3600) * Math.PI / 180);
  EPH = {
    JD0: data.JD0, ndays: data.ndays,
    moon: data.moon, sun: data.sun, pa: data.pa,
    moon_d: data.moon.map((seg) => seg.map(chebder)),
    ME: mm(mm(R1(-me[2]), R2(-me[1])), R3(-me[0])),                 // PA -> ME (bkz. meMatrix)
  };
  PROV = tableProvider();
  return EPH;
}

function cheb(tab, t, span) {
  const d = t / DAY;
  let s = Math.floor(d / span);
  s = Math.min(Math.max(s, 0), tab.length - 1);
  const x = (2.0 * (d - s * span)) / span - 1.0;
  const seg = tab[s], n = seg[0].length;
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {             // Clenshaw
    const c = seg[k]; let b1 = 0, b2 = 0;
    for (let j = n - 1; j >= 1; j--) { const b0 = 2 * x * b1 - b2 + c[j]; b2 = b1; b1 = b0; }
    out[k] = x * b1 - b2 + c[0];
  }
  return out;
}

// ------------------------------------------------------------------ efemeris sağlayıcısı
// 'table': Ekim–Aralık 2026 için önceden uydurulmuş DE440 tabloları (eski, doğrulama için)
// 'live' : canlı N-cisim efemerisi (ephem.js) + IAU 2006/2000A Dünya yönelimi (earth.js)
let PROV = null;
// PA -> ME sabit dönüşümü (NAIF moon_de440_*.tf, TKFRAME AXES 3,2,1, ANGLES 67,8526″ 78,6944″ 0,2785″). SPICE TKFRAME açıları TK çerçevesinden (ME)
// göreli çerçeveye (PA) dönüşümü tanımlar; PA -> ME bunun tersidir: ME = R1(−0,2785″)·R2(−78,6944″)·R3(−67,8526″)·PA (Rᵢ: çerçeve döndürmesi).
// Doğrulama: açısal fark 0,02886° ≈ Ay yüzeyinde 875 m (NAIF'in verdiği değer); Skyfield aynı yönle Ay yüzeyindeki noktayı HORIZONS'a 101 m içinde uydurur.
// (Eski sürüm açıları ters işaretle uyguluyordu: ME çerçevesi doğrusundan 0,0577° ≈ 1,75 km sapıyordu; test/test_moonframe.js)
const ME_DEFAULT_ARCSEC = [67.8526, 78.6944, 0.2785];
export const meMatrix = (as) => { const me = as.map((a) => (a / 3600) * Math.PI / 180); return mm(mm(R1(-me[2]), R2(-me[1])), R3(-me[0])); };
const tableProvider = () => ({
  kind: 'table',
  moonPos: (t) => cheb(EPH.moon, t, 1.0), moonVel: (t) => scale(cheb(EPH.moon_d, t, 1.0), 2.0 / DAY), sunPos: (t) => cheb(EPH.sun, t, 8.0),
  planets: () => [],
  moonIcrfToPa: (t) => { const [phi, theta, psi] = cheb(EPH.pa, t, 1.0); return mm(mm(R3(psi), R1(theta)), R3(phi)); },
  pole: (t) => precessionIAU76(t)[2], npb: (t) => precessionIAU76(t),
  earthIcrfToItrf: (t) => mm(R3(gmst82(t)), precessionIAU76(t)),
  ttMinusUtc: () => TT_UTC,
});
export function setProvider(p) { PROV = p; }
export function getProvider() { return PROV; }
export const provider = () => PROV;

// canlı sağlayıcı: LiveEphemeris (SSB) + earth.js
export function liveProvider(L, EO, IDX) {
  const et = (t) => t + (JD0_ENGINE - 2451545.0) * DAY;
  let cT = NaN, cE = null, cM = null, cS = null;
  const upd = (t) => {
    if (t === cT) return;
    const e = et(t); cE = L.body(IDX.IE, e); cM = L.body(IDX.IM, e); cS = L.body(IDX.IS, e); cT = t;
  };
  const planetIdx = [1, 2, 5, 6, 7, 8, 9, 10].filter((i) => i !== IDX.IE && i !== IDX.IM && i !== IDX.IS);
  return {
    kind: 'live', L, EO,
    moonPos: (t) => { upd(t); return sub(cM[0], cE[0]); },
    moonVel: (t) => { upd(t); return sub(cM[1], cE[1]); },
    sunPos: (t) => { upd(t); return sub(cS[0], cE[0]); },
    planets: (t) => { upd(t); const e = et(t); return planetIdx.map((i) => [IDX.GM[i], sub(L.body(i, e)[0], cE[0])]); },
    moonIcrfToPa: (t) => { const { q } = L.moonAttitude(et(t)); const [w, x, y, z] = q;
      return [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]]; },
    pole: (t) => EO.truePoleFast(jdTdb(t)), npb: (t) => EO.npbFast(jdTdb(t)).R,
    earthIcrfToItrf: (t) => EO.icrfToItrfFast(jdTdb(t)),
    ttMinusUtc: (jd) => EO.ttMinusUtc(jd),
  };
}

const JD0_ENGINE = 2461314.5;                  // motor zaman orijini: 2026-10-01 00:00 TDB (t = 0)
export const moonPos = (t) => PROV.moonPos(t);
export const moonVel = (t) => PROV.moonVel(t);
export const sunPos = (t) => PROV.sunPos(t);
export const moonIcrfToPa = (t) => PROV.moonIcrfToPa(t);
let ME = meMatrix(ME_DEFAULT_ARCSEC);
export const moonIcrfToMe = (t) => mm(ME, moonIcrfToPa(t));
export const jdTdb = (t) => JD0_ENGINE + t / DAY;
export const tFromJdTdb = (jd) => (jd - JD0_ENGINE) * DAY;
export const precession = (t) => PROV.npb(t);            // satır 2: tarihin (gerçek) kutbu
export const earthIcrfToItrf = (t) => PROV.earthIcrfToItrf(t);

function precessionIAU76(t) {
  const T = (jdTdb(t) - 2451545.0) / 36525.0, as2r = Math.PI / 180 / 3600;
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as2r;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as2r;
  const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as2r;
  return mm(mm(R3(-z), R2(th)), R3(-zeta));
}
function gmst82(t) {
  const jd = jdTdb(t) - TT_UTC / DAY, D = jd - 2451545.0, T = D / 36525.0;
  const g = 280.46061837 + 360.98564736629 * D + 0.000387933 * T * T - T ** 3 / 38710000.0;
  return (((g % 360) + 360) % 360) * Math.PI / 180;
}

// ------------------------------------------------------------------ UTC
function utcParts(t) {
  const jdT = jdTdb(t), jd = jdT - PROV.ttMinusUtc(jdT) / DAY + 0.5;
  const Z = Math.floor(jd), F = jd - Z;
  const alpha = Math.floor((Z - 1867216.25) / 36524.25), A_ = Z + 1 + alpha - Math.floor(alpha / 4);
  const B = A_ + 1524, C_ = Math.floor((B - 122.1) / 365.25), D_ = Math.floor(365.25 * C_), E_ = Math.floor((B - D_) / 30.6001);
  const day = B - D_ - Math.floor(30.6001 * E_) + F;
  const month = E_ < 14 ? E_ - 1 : E_ - 13, year = month > 2 ? C_ - 4716 : C_ - 4715;
  const d = Math.floor(day); const s = (day - d) * 86400.0;
  return { year, month, day: d, hh: Math.floor(s / 3600), mm: Math.floor((s % 3600) / 60), ss: s % 60 };
}
// UTC (Date ya da ms) -> motor zamanı t (TDB s)
export function tFromUtcMs(ms) {
  const jdU = ms / 86400000 + 2440587.5;
  let jdT = jdU + PROV.ttMinusUtc(jdU + 69 / DAY) / DAY;
  return (jdT - JD0_ENGINE) * DAY;
}
export function utcMsFromT(t) { const jdT = jdTdb(t), jdU = jdT - PROV.ttMinusUtc(jdT) / DAY; return (jdU - 2440587.5) * 86400000; }
export function utcString(t) {
  let p = utcParts(t); if (p.ss >= 59.95) p = utcParts(t + 60.001 - p.ss);          // "60.0" diye yuvarlanacak saniye sonraki dakikanın 00.0'ıdır
  const z = (x, n = 2) => String(x).padStart(n, '0');
  return `${z(p.year, 4)}-${z(p.month)}-${z(p.day)} ${z(p.hh)}:${z(p.mm)}:${p.ss.toFixed(1).padStart(4, '0')} UTC`;
}

// Ay'ın ICRF açısal hız vektörü (sayısal türev)
export function omegaMoon(t) {
  const M0 = moonIcrfToMe(t - 5), M1 = moonIcrfToMe(t + 5), M = moonIcrfToMe(t);
  const dM = M0.map((row, i) => row.map((x, j) => (M1[i][j] - x) / 10.0));
  const W = mm(mT(M), dM);
  const Wa = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) Wa[i][j] = 0.5 * (W[i][j] - W[j][i]);
  return [-Wa[2][1], -Wa[0][2], -Wa[1][0]];
}
