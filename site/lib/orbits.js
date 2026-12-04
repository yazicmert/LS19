// gezegenlerin güneş merkezli konumu, JPL "Approximate Positions of the Planets" Tablo 1'den (E. M. Standish; J2000 ekliptiği, 1800–2050):
// el = [a (au), e, I, L, ϖ, Ω] (derece), rt = aynılarının yüzyıllık değişimi. Doğruluk yayın tablosundaki gibi dakikalar düzeyinde: üstten
// görünüm için yeter, gözlem için değil. Saf işlevler (sunucu, istemci ve test aynılarını kullanır).
const D2R = Math.PI / 180;
// Julian yüzyılı (J2000.0 = JD 2451545.0 = 2000-01-01 12:00 TT; buradaki ölçekte TT ile UTC farkı önemsiz)
export const centuries = (ms) => (ms / 86400000 + 2440587.5 - 2451545.0) / 36525;
// Kepler denklemi E − e·sin E = M (radyan), Newton yinelemesi
export function eccAnomaly(M, e) {
  let E = e < 0.8 ? M : Math.PI;
  for (let k = 0; k < 30; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
  return E;
}
// o andaki elemanlar ve yörünge düzlemindeki konumdan ekliptik x, y, z (au); x ilkbahar noktasına doğru, z ekliptiğin kuzeyine
function rotate(xp, yp, w, O, I) {
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, sw * sI * xp + cw * sI * yp];
}
export function elementsAt(el, rt, T) {
  const [a, e, I, L, pi, O] = el.map((v, k) => v + rt[k] * T);
  return { a, e, I: I * D2R, L, w: (pi - O) * D2R, O: O * D2R, M: ((((L - pi) % 360) + 540) % 360 - 180) * D2R };
}
export function position(el, rt, ms) {
  const k = elementsAt(el, rt, centuries(ms)), E = eccAnomaly(k.M, k.e);
  return rotate(k.a * (Math.cos(E) - k.e), k.a * Math.sqrt(1 - k.e * k.e) * Math.sin(E), k.w, k.O, k.I);
}
// yörüngenin n noktası (o andaki elemanlarla), üstten görünüm için x, y
export function orbitPath(el, rt, ms, n = 180) {
  const k = elementsAt(el, rt, centuries(ms)), b = Math.sqrt(1 - k.e * k.e), out = [];
  for (let j = 0; j < n; j++) { const E = (2 * Math.PI * j) / n, p = rotate(k.a * (Math.cos(E) - k.e), k.a * b * Math.sin(E), k.w, k.O, k.I); out.push([p[0], p[1]]); }
  return out;
}
// güneş merkezli ekliptik boylam (derece, 0–360)
export const longitude = (p) => ((Math.atan2(p[1], p[0]) / D2R) + 360) % 360;
