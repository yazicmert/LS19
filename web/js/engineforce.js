// Kuvvet modeli (engine.js'ten ayrıldı): merkez cisim, Dünya J2, Ay'ın çekim alanı, üçüncü cisimler; kuvvet dökümü. Birimler ve çerçeveler: engine.js.
import { add, sub, scale, dot, norm, mv, mtv } from './vec3.js';
import { MU_E, MU_M, MU_S, R_E, J2_E, R_M_REF, J2_M, C22_M, SOI_M, moonPos, sunPos, moonIcrfToPa, getProvider } from './engineeph.js';
import { moonGravity } from './moongrav.js';

// N-cisim çerçevesinde Ay figür (J2/C22) terimi bu uzaklığın içinde uygulanır (km; sınırdaki ivme ~1e-14 km/s²)
export const MOON_FIG_RANGE = 150000.0;
// motor seçenekleri: exactMass=false eski davranış (itki ivmesi adım başı kütleyle sabit; TLI'da Δv'yi ~%0,14 eksik uygular)
// moonGravDeg: Ay çekim alanının derecesi (GRAIL GRGM1200A, en çok 100). 0 → yalnız J2/C22 (eski model). 60. derece 100 km'de
//   2–100. derece ivmesinin %98'ini verir (rms fark 0,013 mm/s²); kesme hatası 15 km'de ~0,4, yüzeyde 0,84 mm/s² (en çok 3,4) (güdüm kapalı döngüde karşılar).
//   30 km altında moongrav.js ızgaradan aradeğerler (hata ≤ 0,002 mm/s²).
export const OPTS = { exactMass: true, moonGravDeg: 60 };

// Ay'ın figür ivmesi (merkez terim hariç): r Ay'a göre konum (ICRF), M ICRF -> PA dönüşü; sonuç ICRF'de.
// OPTS.moonGravDeg ≥ 2 ise GRAIL küresel harmonikleri (moongrav.js), 0 ise yalnız J2/C22 (kapalı biçim).
// fine: kısa adım (yakış, iniş): alçak yörüngede de ızgaradan aradeğerlenir (moongrav.js); büyük adımlı süzülmede doğrudan toplam.
function moonFigure(M, r, rn2, rn, fine = false) {
  if (OPTS.moonGravDeg >= 2) return mtv(M, moonGravity(mv(M, r), MU_M, OPTS.moonGravDeg, fine));
  const [x, y, zz] = mv(M, r);
  const Rr = R_M_REF * R_M_REF, r5 = rn2 * rn2 * rn, r7 = r5 * rn2;
  const kJ = (-1.5 * J2_M * MU_M * Rr) / r5, q = (5 * zz * zz) / rn2;
  const kC = 3 * MU_M * Rr * C22_M, w = x * x - y * y;
  const loc = [kJ * x * (1 - q) + kC * (2 * x / r5 - 5 * w * x / r7),
               kJ * y * (1 - q) + kC * (-2 * y / r5 - 5 * w * y / r7),
               kJ * zz * (3 - q) + kC * (-5 * w * zz / r7)];
  return mtv(M, loc);
}
// Dünya'nın J2 ivmesi (km/s²): r yer merkezli konum, rn2 = |r|², rn = |r|, p tarihin kutbu
function earthJ2(r, rn2, rn, p) {
  const z = dot(r, p), k = (1.5 * J2_E * MU_E * R_E * R_E) / (rn2 * rn2 * rn), f = 5 * z * z / rn2 - 1;
  return [k * (f * r[0] - 2 * z * p[0]), k * (f * r[1] - 2 * z * p[1]), k * (f * r[2] - 2 * z * p[2])];
}
// üçüncü cisim çekimini a'ya ekle: cisim rb'de; çerçeve merkezinin ivmesi (dolaylı terim) düşülür
function addThird(a, gm, rb, r) {
  const d = sub(rb, r), dn = norm(d), bn = norm(rb), q1 = gm / (dn * dn * dn), q2 = gm / (bn * bn * bn);
  a[0] += q1 * d[0] - q2 * rb[0]; a[1] += q1 * d[1] - q2 * rb[1]; a[2] += q1 * d[2] - q2 * rb[2];
}
function addTo(a, b) { a[0] += b[0]; a[1] += b[1]; a[2] += b[2]; }
function pointMass(gm, r, rn2, rn) { const k = -gm / (rn2 * rn); return [k * r[0], k * r[1], k * r[2]]; }

// Yer merkezli (eylemsiz) çerçevede ivme. figur: Ay'ın figürü de uygulanır ('N'; yalnız Ay'ın yakınında anlamlı)
function accelEarth(t, r, pole, figur, Mpa, fine) {
  const rm = moonPos(t), rn2 = dot(r, r), rn = Math.sqrt(rn2), PROV = getProvider(), a = pointMass(MU_E, r, rn2, rn);
  addTo(a, earthJ2(r, rn2, rn, pole || PROV.pole(t)));
  addThird(a, MU_M, rm, r);
  addThird(a, MU_S, sunPos(t), r);
  for (const [gm, rp] of PROV.planets(t)) addThird(a, gm, rp, r);             // gezegenler (canlı efemeriste)
  if (figur) {
    const s = sub(r, rm), sn2 = dot(s, s);
    if (sn2 < MOON_FIG_RANGE * MOON_FIG_RANGE) addTo(a, moonFigure(Mpa || moonIcrfToPa(t), s, sn2, Math.sqrt(sn2), fine));
  }
  return a;
}
// Ay merkezli çerçevede ivme
function accelMoon(t, r, Mpa, fine) {
  const rm = moonPos(t), rn2 = dot(r, r), rn = Math.sqrt(rn2), a = pointMass(MU_M, r, rn2, rn);
  addTo(a, moonFigure(Mpa || moonIcrfToPa(t), r, rn2, rn, fine));
  addThird(a, MU_E, [-rm[0], -rm[1], -rm[2]], r);
  addThird(a, MU_S, sub(sunPos(t), rm), r);
  for (const [gm, rp] of getProvider().planets(t)) addThird(a, gm, sub(rp, rm), r);
  return a;
}
// Toplam ivme (km/s²). central: 'E' | 'N' yer merkezli, 'M' Ay merkezli; thr: itki ivmesi ya da null; pole, Mpa: önceden hesaplanmış kutup ve Ay dönüşü
export function accel(t, r, central, thr, pole, Mpa, fine = false) {
  const a = central === 'M' ? accelMoon(t, r, Mpa, fine) : accelEarth(t, r, pole, central === 'N', Mpa, fine);
  if (thr) addTo(a, thr);
  return a;
}

// Kuvvet dökümü (arayüz ve inceleme için): araca etkiyen ivmelerin büyüklükleri, m/s².
// r: durumun merkez cismine göre konum (central: 'E' | 'M' | 'N'). Her cisim için iki değer:
//   direct: o cismin aracı tek başına çekmesi (μ/d²)
//   eff   : baskın cismin çerçevesinde hareketi gerçekten etkileyen kısım. Baskın cisim kendisi için direct'tir; diğerleri için
//           bozucu (gelgit) etkidir: cismin araca çekimi − baskın cisme çekimi (ortak ivme düşer, örn. Güneş: 6e-3 → ~1e-7 m/s²).
// frame: baskın cisim, araç Ay'ın etki küresinin içindeyse 'M', değilse 'E'.
export function accelBreakdown(t, r, central = 'N') {
  const K = 1000.0, rm = moonPos(t), rg = central === 'M' ? add(r, rm) : r, rn = norm(rg);
  const sMoon = sub(rg, rm), sn = norm(sMoon), frame = sn < SOI_M ? 'M' : 'E';
  const rc = frame === 'M' ? rm : [0, 0, 0];                              // baskın cismin (çerçeve merkezinin) geosentrik konumu
  const out = { frame, earthDist: rn, moonDist: sn };
  const body = (gm, rb) => {                                              // [doğrudan, etkin, bozucu vektör]
    const d = sub(rb, rg), dn = norm(d), dc = sub(rb, rc), dcn = norm(dc), direct = (K * gm) / (dn * dn);
    if (dcn < 1e-9) return [direct, direct, null];                        // baskın cismin kendisi
    const a = sub(scale(d, gm / dn ** 3), scale(dc, gm / dcn ** 3));
    return [direct, K * norm(a), a];
  };
  [out.earth, out.earthEff] = body(MU_E, [0, 0, 0]);
  [out.moon, out.moonEff] = body(MU_M, rm);
  [out.sun, out.sunEff] = body(MU_S, sunPos(t));
  let pl = [0, 0, 0];
  for (const [gm, rp] of getProvider().planets(t)) pl = add(pl, body(gm, rp)[2]);
  out.planets = K * norm(pl);
  out.earthJ2 = K * norm(earthJ2(rg, rn * rn, rn, getProvider().pole(t)));
  out.moonFig = sn < MOON_FIG_RANGE ? K * norm(moonFigure(moonIcrfToPa(t), sMoon, sn * sn, sn)) : 0;
  return out;
}
