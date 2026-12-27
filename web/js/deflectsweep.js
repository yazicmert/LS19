// Önceden uyarı süresi eğrisi (deflectrun.js): aynı Δv farklı itki anlarında uygulanırsa B-düzlemindeki kayma ve geçişi çarpmadan çıkarmak için gereken Δv (durum geçiş matrisiyle).
import { DAY, YEAR, dirVector } from './deflect.js';
import { apply, araDuyarlilik, bestDir } from './deflectmath.js';

// Örnek anları (artan). Eğri yörünge döneminde salınır: 100 günden uzakta en çok 30 günde bir nokta (yalnız logaritmik örneklemede son aralıklar 5 yılı bulur, olmayan "en iyi an"lar
// çizilirdi); hesaplanan an da eğrinin üstünde
function itkiAnlari(et0, etCa, etA) {
  const leadMax = Math.min(etCa - et0, 30 * YEAR), grid = [];
  for (let k = 0; k < 48; k++) grid.push(etCa - Math.exp(Math.log(DAY) + (Math.log(leadMax) - Math.log(DAY)) * k / 47));
  for (let q = 100 * DAY; q < leadMax; q += 30 * DAY) grid.push(etCa - q);
  if (etCa - etA > DAY && etCa - etA < leadMax) grid.push(etA);
  return grid.sort((a, b) => a - b);
}

// itkinin başka anlardaki yönü: (S, r, v) → birim vektör
function yonKurali({ p, rh, vh }, dir) {
  if (p.dir === 'best') return bestDir;
  if (p.dir !== 'vec') return (S, r, v) => dirVector(p.dir, r, v);
  // önleme yörüngesinin yönü: başka anlarda da yörüngeye göre aynı bileşenlerle (radyal, teğet, normal) uygulanır; eğri böylece hesaplanan noktadan geçer
  const eksenler = (r, v) => ['radial', 'trans', 'normal'].map((k) => dirVector(k, r, v)), bil = eksenler(rh, vh).map((e) => e[0] * dir[0] + e[1] * dir[1] + e[2] * dir[2]);
  return (S, r, v) => { const e = eksenler(r, v); return [0, 1, 2].map((c) => bil[0] * e[0][c] + bil[1] * e[1][c] + bil[2] * e[2][c]); };
}

// Dönüş: [{ lead (gün), shift (km), dvReq (m/s) }]
export function sureEgrisi(H, G, { dir, dvKms }, stopped) {
  const { ca, J, b0 } = G, grid = itkiAnlari(H.T.et0, ca.et, G.etA), yon = yonKurali(G, dir), etS = grid[0] - 1;
  const recs = H.eng.stm(etS, H.stateAt(etS), ca.et, grid, { stopped }), PhiCa = recs[recs.length - 1].Phi;
  if (stopped()) return [];
  return recs.slice(0, -1).map((rc) => {
    const S = araDuyarlilik(J, PhiCa, rc.Phi), kayma = Math.hypot(...apply(S, yon(S, ...H.helioRV(rc.et, rc.y))));
    return { lead: (ca.et - rc.et) / DAY, shift: kayma * dvKms, dvReq: b0.bE / kayma * 1000 };
  });
}
