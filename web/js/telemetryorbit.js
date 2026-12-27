// Uçuş telemetrisinin yörünge hesabı (telemetry.js): osküle konik, apsis süreleri, yüzeye çarpma süresi ve üçüncü cisimlerin bozucu ivmesi.
// Birimler km, s, radyan; çerçeve merkez cisme göre eylemsiz.
import * as E from './engine.js';

const { add, sub, scale, dot, cross, norm, unit } = E;
export const TWO_PI = 2 * Math.PI;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mod = (x, m) => ((x % m) + m) % m;

// xref/yref: eylemsiz ekvator düzleminde başvuru eksenleri (Dünya için tarihin gerçek ekinoksu); yoksa RAAN verilmez.
export function orbitInfo(r, v, mu, pole, xref = null, yref = null) {
  const el = E.elements(r, v, mu), hn = norm(el.h), hh = scale(el.h, 1 / hn), rh = unit(r);
  const inc = Math.acos(clamp(dot(hh, pole), -1, 1));
  const nv = cross(pole, hh), nn = norm(nv), nodeOk = nn > 1e-12, nhat = nodeOk ? scale(nv, 1 / nn) : (xref || [1, 0, 0]);
  const aci = (a, b) => Math.atan2(dot(cross(a, b), hh), dot(a, b));                            // a'dan b'ye, yörünge düzleminde, (−π, π]
  const raan = nodeOk && xref ? mod(Math.atan2(dot(nhat, yref), dot(nhat, xref)), TWO_PI) : null;
  let argp = null, nu;
  if (el.e > 1e-9) {
    const eh = scale(el.evec, 1 / el.e);
    nu = aci(eh, rh);                                                                           // gerçek anomali
    argp = nodeOk ? mod(aci(nhat, eh), TWO_PI) : null;
  } else nu = aci(nhat, rh);                                                                    // dairesel: enlem argümanı
  const rn = norm(r), vn = norm(v);
  return { ...el, hn, hh, inc, raan, argp, nu, vCirc: Math.sqrt(mu / rn), vEsc: Math.sqrt(2 * mu / rn), vInf: el.energy > 0 ? Math.sqrt(2 * el.energy) : null,
           period: el.e < 1 ? TWO_PI * Math.sqrt(el.a ** 3 / mu) : Infinity, vis: vn * vn - mu * (2 / rn - 1 / el.a) };
}

// Periapsisten geçen süre (s), gerçek anomaliden: elips için M/n, hiperbol için M_h/n_h. ν ∈ (−π, π]; periapsisten önce negatiftir.
export function timeSincePeriapsis(nu, e, a, mu) {
  if (e < 1) {
    const Ea = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
    return (Ea - e * Math.sin(Ea)) / Math.sqrt(mu / (a * a * a));
  }
  const F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2));
  return (e * Math.sinh(F) - F) / Math.sqrt(mu / Math.abs(a) ** 3);
}
// Sonraki periapsis ve apoapsise kalan süre (s). Hiperbolde periapsis geçtiyse negatif, apoapsis yoktur.
export function apsisTimes(el, nu, mu) {
  const tau = timeSincePeriapsis(nu, el.e, el.a, mu);
  if (el.e >= 1) return { tPeri: -tau, tApo: null };
  const T = TWO_PI * Math.sqrt(el.a ** 3 / mu);
  return { tPeri: mod(-tau, T), tApo: mod(T / 2 - tau, T) };
}
// Motor kesilirse (yalnız merkez cisim çekimiyle) rg yarıçaplı küreye (yüzey) ulaşmaya kalan süre (s); ulaşılmıyorsa null.
// Yaklaşan dalda r = p/(1+e·cosν) = rg çözülür; elipste gelecek geçiş, hiperbolde geçilmediyse.
export function timeToRadius(el, nu, r, rg, mu) {
  if (r <= rg) return 0;
  if (!(el.rp < rg)) return null;
  const c = (el.p / rg - 1) / el.e;
  if (!(Math.abs(c) <= 1)) return null;
  const dt = timeSincePeriapsis(-Math.acos(c), el.e, el.a, mu) - timeSincePeriapsis(nu, el.e, el.a, mu);
  if (el.e < 1) return mod(dt, TWO_PI * Math.sqrt(el.a ** 3 / mu));
  return dt >= 0 ? dt : null;
}

// Üçüncü cisimlerin merkez cisim çerçevesindeki bozucu ivmesi (km/s²): Σ μ_B (d_B/|d_B|³ − dc_B/|dc_B|³); d_B araçtan, dc_B merkez cisimden cisme.
// Osküle koniğin ne kadar güvenilir olduğunu gösterir: bozucu/merkezi çekim oranı küçükse (< 10⁻³) konik gelecek hareketi iyi tarif eder.
export function thirdBodyPerturbation(rv, rC, bodies) {
  let a = [0, 0, 0];
  for (const [gm, rB] of bodies) {
    const d = sub(rB, rv), dc = sub(rB, rC);
    a = add(a, sub(scale(d, gm / norm(d) ** 3), scale(dc, gm / norm(dc) ** 3)));
  }
  return a;
}
