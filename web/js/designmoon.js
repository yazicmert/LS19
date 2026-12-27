// Ay tarafı: iniş yerinin aydınlanma penceresi, iniş yerini içeren LLO düzlemi ve o düzlemde varış durumları (görev tasarımı, design.js).
import * as E from './engine.js';
import { siteOf, DEFAULT_SITE } from './moonsite.js';
import { D2R } from './designcontext.js';

const { add, sub, scale, dot, cross, unit, mtv } = E;
export const SUN_EL_TARGET = 12.0;               // derece (Apollo 11: 10.8°)

// ---------------------------------------------------------------- aydınlanma
// site: moonsite.js siteOf(...) sonucu (varsayılan Apollo 11)
export function sunElevationAtSite(t, site = siteOf(DEFAULT_SITE)) {
  const s = site.icrf(t), up = unit(s), sun = sub(E.sunPos(t), add(E.moonPos(t), s));
  return Math.asin(dot(up, unit(sun))) * 180 / Math.PI;
}
// Güneş SUN_EL_TARGET'ı yükselerek geçtiği ilk an: saatlik tarama, sonra ikiye bölme
export function findLandingWindow(tFrom, site = siteOf(DEFAULT_SITE)) {
  const below = (t) => sunElevationAtSite(t, site) < SUN_EL_TARGET;
  let t = tFrom, prev = below(t);
  for (let i = 0; i < 24 * 40; i++) {
    const t2 = t + 3600, now = below(t2);
    if (prev && !now) {
      let a = t, b = t2;
      for (let k = 0; k < 40; k++) { const m = 0.5 * (a + b); if (below(m)) a = m; else b = m; }
      return 0.5 * (a + b);
    }
    t = t2; prev = now;
  }
  throw new Error('Aydınlanma penceresi bulunamadı');
}

// ---------------------------------------------------------------- LLO düzlemi
// k çevresinde a kadar dönüş (Rodrigues)
function rotAbout(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}
// t_L'de iniş yeri: yönü (s), Ay kutbu (zp) ve yere dik iki eksen (n0 kutba doğru, m0 = s × n0); β bu iki eksen arasında düzlem normalini döndürür
export function siteAxes(K, tL) {
  const s = unit(K.moonSite.icrf(tL)), zp = mtv(E.moonIcrfToMe(tL), [0, 0, 1]), n0 = unit(sub(zp, scale(s, dot(zp, s))));
  return { s, zp, n0, m0: cross(s, n0) };
}
export const planeNormal = ({ n0, m0 }, beta) => scale(add(scale(n0, Math.cos(beta)), scale(m0, Math.sin(beta))), -1);
// t_L'de iniş yerini içeren LLO düzlemi [e1, e2, h]; tP'deki düzlem J2 düğüm kaymasıyla geriye alınır (uzun LLO kalışında iniş yeri düzlemde kalsın)
export function planeBasis(K, tL, beta, tP = tL) {
  const ax = siteAxes(K, tL), { zp } = ax;
  let h = planeNormal(ax, beta), e1 = ax.s;
  if (tP !== tL) {
    const ci = dot(h, zp), dOm = -1.5 * K.N_LLOm * E.J2_M * (E.R_M_REF / K.R_LLO) ** 2 * ci;     // rad/s
    const a = -dOm * (tL - tP);
    h = rotAbout(h, zp, a); e1 = rotAbout(e1, zp, a);
  }
  return [e1, cross(h, e1), h];
}
// düzlemde u açısındaki, yatay v hızlı (km/s) durum
const inPlane = ([e1, e2], R, u, v) => ({
  r: add(scale(e1, R * Math.cos(u)), scale(e2, R * Math.sin(u))),
  v: add(scale(e1, -v * Math.sin(u)), scale(e2, v * Math.cos(u))),
});
// LLO yarıçapında hiperbolik geçişin (VINF) periselen hızı
export const periselVel = (K, r = K.R_LLO) => Math.sqrt(K.VINF ** 2 + 2 * E.MU_M / r);
// Apollo varışı: LLO periselen durumu (hiperbolik, VINF)
export function apolloArrival(K, tP, uPd, betaD) {
  const { r, v } = inPlane(planeBasis(K, K.tLof(tP), betaD * D2R, tP), K.R_LLO, uPd * D2R, periselVel(K));
  return new E.State(tP, r, v, 'M');
}
// LLO üzerinde dairesel durum (halo profili, varış noktası)
export function lloState(K, tP, tL, uPd, betaD) {
  const B = planeBasis(K, tL, betaD * D2R, tP);
  return { ...inPlane(B, K.R_LLO, uPd * D2R, Math.sqrt(E.MU_M / K.R_LLO)), h: B[2] };
}
