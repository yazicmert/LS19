// konik yörünge (saf; Node'da sınanır): odak (Güneş/Dünya) başlangıçta, en yakın nokta +x yönünde. Kapalı yörünge elips, e ≥ 1 açık yol (parabol, hiperbol).
// Hiperbolde a negatiftir; q = a(1 − e) her iki durumda da en yakın uzaklıktır. Parabolde a tanımsız olduğundan açık yol q ile verilir.
export const isOpen = (e) => e >= 1;
// noktalar [[x, y], …]: elipste eşit aralıklı dış merkez açısıyla tam tur; açık yolda r = p / (1 + e·cos ν), p = q(1 + e), r ≤ rMax olan kol
export function conicPoints({ a, e, q = a * (1 - e) }, rMax = Infinity, n = 96) {
  const pts = [];
  if (!isOpen(e)) {
    const b = a * Math.sqrt(1 - e * e);
    for (let k = 0; k <= n; k++) { const E = (k / n) * 2 * Math.PI; pts.push([a * (Math.cos(E) - e), b * Math.sin(E)]); }
    return pts;
  }
  const p = q * (1 + e), lim = Number.isFinite(rMax) ? Math.max(rMax, q * 1.001) : 20 * q, nu1 = Math.acos(Math.max(-1, Math.min(1, (p / lim - 1) / e)));
  for (let k = 0; k <= n; k++) { const nu = nu1 * ((2 * k) / n - 1), r = p / (1 + e * Math.cos(nu)); pts.push([r * Math.cos(nu), r * Math.sin(nu)]); }
  return pts;
}
// yörünge düzlemindeki nokta (en yakın nokta +x) → başvuru düzlemine izdüşümü; düğüm Ω, eğim i, en yakın nokta açısı ω (derece). i = 0'da yalnız Ω + ω dönmesi
export function projector(om, i, w) {
  const D = Math.PI / 180, cO = Math.cos(om * D), sO = Math.sin(om * D), cw = Math.cos(w * D), sw = Math.sin(w * D), ci = Math.cos(i * D);
  return ([x, y]) => [(cO * cw - sO * sw * ci) * x + (-cO * sw - sO * cw * ci) * y, (sO * cw + cO * sw * ci) * x + (-sO * sw + cO * cw * ci) * y];
}
