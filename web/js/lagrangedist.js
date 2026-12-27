// Lagrange deneyinin uzaklık grafiği: aracın noktadan uzaklığı (logaritmik, km) gün gün; ayrılış sınırı ve doğrusal kuramın öngörüsü (lagrangeui.js çizdirir).
import * as G from './lagrange.js';
import { COL, cizgi, gunCizgileri, yaz, yol } from './lagrangedraw.js';
import { fmt } from './format.js';
import { t } from './i18n.js';

const SOL = 34, SAG = 8;                         // kenar payları (piksel)

function kmYazi(v, e) {                          // e: v'nin onluk basamağı
  if (e >= 9) return `${fmt(v / 1e9)}G`;
  if (e >= 6) return `${fmt(v / 1e6)}M`;
  if (e >= 3) return `${fmt(v / 1e3)}k`;
  return fmt(v, Math.max(0, -e));
}
function kmEkseni({ g, w, Y, dmin, dmax, l0, l1 }) {
  const ara = l1 - l0 < 2 ? [1, 2, 5] : [1];     // dar aralıkta (kararlı nokta) 2 ve 5 katları da: tek çizgiyle ölçek okunmaz
  for (let e = Math.floor(l0); e <= Math.floor(l1); e++) for (const m of ara) {
    const v = m * 10 ** e;
    if (v < dmin || v > dmax) continue;
    const y = Y(v);
    cizgi(g, SOL, y, w - SAG, y);
    g.fillText(kmYazi(v, e), 2, y + 4);
  }
}
// yuvarlak günler; birim yazısının altına düşen yazılmaz
function gunEkseni({ g, w, h, X, T }) {
  const son = t('km · gün →'), sag = w - SAG - g.measureText(son).width;
  g.fillText(son, sag, h - 3);
  for (const v of gunCizgileri(T)) {
    const x = X(v), yazi = fmt(v, v % 1 ? 1 : 0);
    cizgi(g, x, h - 16, x, h - 12);
    if (x + g.measureText(yazi).width < sag - 6) g.fillText(yazi, x + 2, h - 3);
  }
}
// doğrusal kuram: k·e^(λt), k hatanın büyüyen payı (z hatasında 0: kuram büyüme öngörmez, çizgi yok); L4/L5'te (karmaşık λ) yalnız eğim, ilk hatadan
function kuramCizgisi({ g, X, Y, T, dmin, dmax }, { linKm, d0Km, growthLin }) {
  const k0 = linKm == null ? d0Km : linKm;
  if (!(growthLin > 0 && k0 > 1e-9 && k0 < dmax)) return;
  const tA = Math.max(0, Math.log(dmin / k0) / growthLin), tB = Math.min(T, Math.log(dmax / k0) / growthLin), d = (tt) => k0 * Math.exp(growthLin * tt);
  if (!(tB > tA)) return;
  g.setLineDash([5, 4]); g.strokeStyle = COL.text;
  cizgi(g, X(tA), Y(d(tA)), X(tB), Y(d(tB)));
  g.setLineDash([]);
}

// cv: prepCanvas sonucu · r: deney (lagrange.js runFrom)
export function drawDist({ g, w, h }, r) {
  const T = r.tEnd || 1, near = r.nearKm;
  const dmin = Math.max(1e-3, Math.min(...r.d)), dmax = Math.max(dmin * 10, ...r.d), l0 = Math.log10(dmin), l1 = Math.log10(dmax);
  const X = (tt) => SOL + (w - SOL - SAG) * tt / T, Y = (d) => h - 16 - (h - 30) * (Math.log10(Math.max(d, dmin)) - l0) / (l1 - l0);
  const M = { g, w, h, X, Y, T, dmin, dmax, l0, l1 };
  g.strokeStyle = COL.grid; g.fillStyle = COL.text;
  kmEkseni(M);
  gunEkseni(M);
  if (near < dmax) {
    g.setLineDash([2, 3]); g.strokeStyle = COL.bad;
    cizgi(g, SOL, Y(near), w - SAG, Y(near));
    g.setLineDash([]);
  }
  kuramCizgisi(M, r);
  yol(g, r.t.length, (k) => [X(r.t[k]), Y(r.d[k])], COL.path, 1.5);
  if (near < dmax) yaz(g, t('sınır {0}', G.fmtKm(G.yakinKm(near))), SOL + 4, Y(near) + (Y(near) < 24 ? 13 : -4), COL.bad);      // eğri sağda yükselir: yazı solda
}
