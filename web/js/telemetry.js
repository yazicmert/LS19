// LS19 uçuş telemetrisi: aracın anlık durumundan (konum, hız, kütle, itki) türetilen fiziksel büyüklükler.
// DOM'suz, saf fonksiyonlar: kontrol paneli (controlpanel.js) yalnız biçimlendirir; hesap burada yapılır ve test/test_telemetry.js'te
// analitik vakalarla ve motorun kendi entegrasyonuyla sınanır.
// Birimler: km, s, kg, kN (= kg·km/s²); açılar radyan. Çerçeve: ICRF eksenli, merkez cisme göre (eylemsiz); dönen cisme göre değerler ayrıca belirtilir.
//
// Tanımlar
//   Baskın cisim  Ay'ın gösterim bölgesindeyse (E.MOON_ZONE; varsayılan etki küresi 66.100 km) Ay, değilse Dünya.
//   Yüzeye göre   v_göreli = v − ω×r; ω cismin dönme vektörü (Dünya: IERS dönme hızı × gerçek kutup, Ay: yönelim matrisinin türevi).
//   Yörünge       o anki konum ve hızdan, yalnız merkez cismin çekimiyle osküle konik (J2, üçüncü cisimler ve itki dışarıda; Yörünge sekmesiyle aynı tanım).
//   Δv            ideal roket denklemi (Tsiolkovsky); kademeler sırayla yanar, biten kademenin kuru kütlesi atılır. Motorun saydığı Δv
//                 (Propagator.dvUsed) ile aynı büyüklüktür: roket denklemiyle tutarlı olduğu test/test_nbody.js'te sınanır.
//   İtki/ağırlık  azami itki ÷ (kütle × baskın cismin o yarıçaptaki μ/r²).
//   Özgül kuvvet  itki ÷ kütle (yerçekimi dışı ivme): mürettebatın hissedeceği ivme; birimi g₀ = 9,80665 m/s².
//
// Parçalar: telemetryorbit.js (yörünge), telemetrylight.js (görüş hattı, Güneş ışığı), telemetrydv.js (Δv bütçesi), telemetryatt.js (yönelim),
// telemetryalert.js (uyarılar); burada anlık durumdan telemetri kaydı kurulur.
import * as E from './engine.js';
import { OMEGA_E, WGS84_A, WGS84_F, geodetic as geodeticG } from './geo.js';
import { TWO_PI, apsisTimes, clamp, mod, orbitInfo, thirdBodyPerturbation, timeToRadius } from './telemetryorbit.js';
import { sphereBlocksSegment, sunlightFraction } from './telemetrylight.js';
import { stageDvs } from './telemetrydv.js';
import { attitudeInfo } from './telemetryatt.js';

export { orbitInfo, timeSincePeriapsis, apsisTimes, timeToRadius } from './telemetryorbit.js';
export { R_SUN, sphereBlocksSegment, discOverlapFraction, sunlightFraction } from './telemetrylight.js';
export { stageDvs, dvProgress, dvBaseline, dvBudget } from './telemetrydv.js';
export { LIMITS, LANDING_PHASES, touchRisk, alerts } from './telemetryalert.js';

const { add, sub, scale, dot, cross, norm, unit } = E;
const C_LIGHT = 299792.458;                 // ışık hızı, km/s
const ORIGIN = [0, 0, 0];                   // Dünya'nın merkezi (geosentrik çerçeve)
export const OMEGA_EARTH = OMEGA_E;               // Dünya'nın yıldız dönme hızı, rad/s (geo.js)
export const F_EARTH = WGS84_F;                    // WGS-84 basıklığı (geo.js)
export const A_EARTH = WGS84_A;                    // WGS-84 ekvator yarıçapı, km (jeodezik irtifa bununla; E.R_E = 6378,1363 km çekim modelinin yarıçapıdır, 0,7 m farklı)

// Merkez cisme göre konumdan jeodezik enlem ve elipsoid üstü yükseklik (km). pole: dönme ekseni (birim), a: ekvator yarıçapı, f: basıklık.
// Sabit nokta yinelemesi (Bowring); kutupta ve kutuptan uzakta (Ay mesafesi dahil) yakınsar.
export const geodetic = (r, pole, a = A_EARTH, f = F_EARTH) => geodeticG(r, pole, a, f);     // geo.js (Bowring yinelemesi)

// Cismin gövdeye bağlı eksenleri (satırlar, ICRF bileşenleri; x,y,z) ve dönme vektörü ω (rad/s, ICRF).
// Dünya: ITRS (Greenwich), Ay: ortalama yer/dönme ekseni (ME). Ay'ın ω'sı yönelim matrisinin türevidir (serbest dönme + libration).
function bodyAxes(isMoon, t) {
  if (isMoon) { const M = E.moonIcrfToMe(t); return { x: M[0], y: M[1], z: M[2], omega: E.omegaMoon(t) }; }
  const M = E.earthIcrfToItrf(t); return { x: M[0], y: M[1], z: M[2], omega: scale(M[2], OMEGA_EARTH) };
}

// ------------------------------------------------------------------ telemetri kaydının bölümleri
// Baskın cisim ve ona göre konum, hız, yerel düşey (up), doğu ve kuzey (kutupta null). rg, vg geosentrik; rm, vm Ay; sunG Güneş
function cerceve(s) {
  const t = s.t, rg = s.r, vg = s.v, rm = E.moonPos(t), vm = E.moonVel(t), sunG = E.sunPos(t);
  const rM = sub(rg, rm), vM = sub(vg, vm), dM = norm(rM), dE = norm(rg);
  const isMoon = dM < E.MOON_ZONE, mu = isMoon ? E.MU_M : E.MU_E;
  const rb = isMoon ? rM : rg, vb = isMoon ? vM : vg, r = norm(rb), up = scale(rb, 1 / r), ax = bodyAxes(isMoon, t);
  const e = cross(ax.z, up), en = norm(e), east = en > 1e-9 ? scale(e, 1 / en) : null, north = east ? cross(up, east) : null;
  return { t, rg, vg, rm, sunG, rM, vM, dM, dE, isMoon, mu, rb, vb, r, up, ax, east, north, g: mu / (r * r) };
}
// yatay yön: kuzeyden saat yönünde, [0, 2π)
const azimut = (C, u) => (C.east ? mod(Math.atan2(dot(u, C.east), dot(u, C.north)), TWO_PI) : null);

// konum: Dünya'da jeodezik (WGS-84 türü elipsoid), Ay'da ortalama küre (R_M) ve iniş yeri yüzeyi (R_SITE)
function konum(C, rSite) {
  const { rb, up, r, ax } = C, lon = Math.atan2(dot(rb, ax.y), dot(rb, ax.x));
  if (C.isMoon) return { lon, alt: r - E.R_M, lat: Math.asin(clamp(dot(up, ax.z), -1, 1)), altSite: rSite ? r - rSite : null };
  const g = geodetic(rb, ax.z);
  return { lon, alt: g.h, lat: g.lat, altSite: null };
}

// hız: eylemsiz (merkez cisme göre) ve dönen yüzeye göre. Dikey hız radyal bileşendir; (ω×r)·r = 0 olduğundan ikisinde aynıdır.
function hiz(C) {
  const v = norm(C.vb), vr = dot(C.vb, C.up), vt = Math.sqrt(Math.max(0, v * v - vr * vr));
  const vRelV = sub(C.vb, cross(C.ax.omega, C.rb)), vRel = norm(vRelV), vRelH = Math.sqrt(Math.max(0, vRel * vRel - vr * vr));
  return { v, vr, vt, gamma: Math.atan2(vr, vt), vRel, vRelH, gammaRel: Math.atan2(vr, vRelH), azRel: vRelH > 1e-9 ? azimut(C, vRelV) : null };
}

// yörünge (osküle konik) ve apsis süreleri, motor kesilirse yüzeye çarpma
function yorunge(C, R, rSite) {
  const { mu } = C, [xref, yref] = C.isMoon ? [null, null] : E.precession(C.t), orb = orbitInfo(C.rb, C.vb, mu, C.ax.z, xref, yref);
  const orbit = { a: orb.a, e: orb.e, inc: orb.inc, raan: orb.raan, argp: orb.argp, nu: orb.nu, rp: orb.rp, ra: orb.ra, period: orb.period, energy: orb.energy,
    vCirc: orb.vCirc, vEsc: orb.vEsc, vInf: orb.vInf, hn: orb.hn, bound: orb.e < 1, evec: orb.evec, hh: orb.hh, p: orb.p,
    altPeri: orb.rp - R, altApo: orb.e < 1 ? orb.ra - R : null, ...(orb.e > 1e-4 ? apsisTimes(orb, orb.nu, mu) : {}) };
  return { orbit, tImpact: C.isMoon && rSite ? timeToRadius(orb, orb.nu, C.r, rSite, mu) : null };
}
// koniğin geçerliliği: üçüncü cisimlerin bozucu ivmesi / merkezi çekim (Dünya merkezliyken Ay + Güneş, Ay merkezliyken Dünya + Güneş)
function bozucuOrani(C) {
  const gunes = [E.MU_S, C.sunG];
  const pert = C.isMoon ? thirdBodyPerturbation(C.rg, C.rm, [[E.MU_E, ORIGIN], gunes]) : thirdBodyPerturbation(C.rg, ORIGIN, [[E.MU_M, C.rm], gunes]);
  return norm(pert) / C.g;
}

// itki, kütle akışı, ivme, Δv (aktif kademe: s.k); g: yerel çekim ivmesi
function itki(s, stages, g) {
  const st = stages[s.k] || null, c = st ? st.isp * E.G0 : 0, stageDv = stageDvs(stages, s.k, s.m, s.prop);
  const F = st && s.prop > 0 ? (s.thr || 0) * st.T : 0, mdot = F > 0 && c > 0 ? F / c : 0, aT = s.m > 0 ? F / s.m : 0;
  const tam = st && st.T > 0 ? { sure: s.prop / (st.T / c), a: st.T / s.m, twr: st.T / s.m / g, aski: s.m * g / st.T } : { sure: null, a: 0, twr: null, aski: null };   // azami itkiyle
  return { stage: st ? { k: s.k, name: st.name, T: st.T, isp: st.isp, c, thrMin: st.thr_min, cap: st.prop, dry: st.dry } : null,
    thr: F > 0 ? s.thr : 0, F, mdot, aT, gLoad: aT / E.G0, m: s.m, prop: s.prop, propFrac: st && st.prop > 0 ? s.prop / st.prop : null,
    tBurn: mdot > 0 ? s.prop / mdot : null, tBurnFull: tam.sure, g, aMax: tam.a, twrMax: tam.twr, twr: F > 0 ? aT / g : 0, hoverThr: tam.aski,
    dvUsed: s.dv, stageDv, dvStage: stageDv[s.k] ? stageDv[s.k].dv : 0, dvTotal: stageDv.reduce((a, q) => a + (q ? q.dv : 0), 0) };
}
// itki yönü: hıza ve yerel ufka göre
function itkiYonu(C, F, yon) {
  if (!(F > 0 && yon && norm(yon) > 0)) return null;
  const u = unit(yon);
  return { vsVel: Math.acos(clamp(dot(u, unit(C.vb)), -1, 1)), pitch: Math.asin(clamp(dot(u, C.up), -1, 1)), az: azimut(C, u) };
}

// ortam: uzaklıklar, ışık süresi, Dünya ile görüş hattı, Güneş ışığı
function ortam(C) {
  const { rg, vg, rm, rM, vM, dE, dM, sunG } = C, dunya = [ORIGIN, E.R_E], ay = [rm, E.R_M], sunFrac = sunlightFraction(rg, sunG, [dunya, ay]);
  return { dEarth: dE, dMoon: dM, dSun: norm(sub(sunG, rg)), lightTime: dE / C_LIGHT, rangeRateMoon: dot(rM, vM) / dM, rangeRateEarth: dot(rg, vg) / dE,
    earthVisible: !sphereBlocksSegment(rg, ORIGIN, rm, E.R_M), earthElev: C.isMoon ? Math.asin(clamp(dot(C.up, unit(scale(rg, -1))), -1, 1)) : null,
    sunFrac, eclipseBy: sunFrac < 0.999 ? golgeleyen(rg, sunG, dunya, ay) : null };
}
// Güneş'i daha çok örten cisim
const golgeleyen = (rg, sunG, dunya, ay) => (1 - sunlightFraction(rg, sunG, [dunya]) >= 1 - sunlightFraction(rg, sunG, [ay]) ? 'Dünya' : 'Ay');

// vr (< 0: alçalış) dikey hızını aNet net ivmesiyle sıfırlamak için gereken yükseklik
function durmaYuksekligi(vr, aNet) {
  if (!(vr < 0)) return 0;
  return aNet > 0 ? vr * vr / (2 * aNet) : Infinity;
}
// iniş göstergeleri (Ay'ın yakınında): ufuk yüksekliği, menzil, durma yüksekliği (azami itkiyle dikey), hız sıfırlama alt sınırı
function inis(C, tel, local, o) {
  if (!C.isMoon || !o.rSite || !(tel.alt < 200)) return null;
  const siteV = o.siteIcrf ? o.siteIcrf(C.t) : null, sh = siteV ? unit(siteV) : null, h = C.r - o.rSite;
  const aNet = tel.aMax - C.g, stopH = durmaYuksekligi(tel.vr, aNet);
  return { h, vz: tel.vr, vh: tel.vRelH, vRel: tel.vRel, aNet, stopH, stopMargin: h - stopH, tImpact: tel.tImpact,
    groundRange: sh ? o.rSite * Math.atan2(norm(cross(C.up, sh)), dot(C.up, sh)) : null,
    down: local ? local.p[0] : null, cross: local ? local.p[1] : null,
    sunElev: sh ? Math.asin(clamp(dot(sh, unit(sub(C.sunG, add(C.rm, siteV)))), -1, 1)) : null,
    hoverOk: tel.hoverThr != null ? tel.hoverThr >= tel.stage.thrMin && tel.hoverThr <= 1 : null };
}

// ------------------------------------------------------------------ ana hesap
// s: { t, r, v (geosentrik ICRF), m, prop, k, thr, u, phase, dv, local? }; o: { stages, siteIcrf(t), rSite, tLaunch }
export function computeTelemetry(s, o) {
  const C = cerceve(s), { isMoon } = C, R = isMoon ? E.R_M : E.R_E;
  const tel = { t: s.t, phase: s.phase, isMoon, body: isMoon ? 'Ay' : 'Dünya', mu: C.mu, R, r: C.r, ...konum(C, o.rSite), ...hiz(C), ...yorunge(C, R, o.rSite), pertRatio: bozucuOrani(C) };
  // yakınlık bayrakları: yüzeye göre hız yalnız gövdeye yakınken anlamlı (uzakta ω×r dönen çerçevenin sanal hızıdır), itki/ağırlık da öyle
  tel.near = { surf: tel.alt < R, grav: tel.alt < 2 * R };
  Object.assign(tel, itki(s, o.stages, C.g));
  tel.thrustDir = itkiYonu(C, tel.F, s.u);
  tel.att = attitudeInfo(s, o.stages);
  Object.assign(tel, ortam(C));
  tel.land = inis(C, tel, s.local, o);
  tel.met = o.tLaunch != null ? s.t - o.tLaunch : null;
  return tel;
}
