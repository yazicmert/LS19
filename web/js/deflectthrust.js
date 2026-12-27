// Saptırma hesabının itkisi (deflectrun.js): itkinin yönü, büyüklüğü, birim Δv'nin kayması ve sürekli itkide zamanla değişen yön.
import { dirVector, kineticDv } from './deflect.js';
import { apply, araDuyarlilik, bestDir } from './deflectmath.js';

// B-düzleminde b̂ yönünün duyarlılığı: S(t)ᵀb̂
const geri = (S, b) => [0, 1, 2].map((c) => S[0][c] * b[0] + S[1][c] * b[1]);

// itki süresindeki örnekler: an, durum, duyarlılık ve tümlev ağırlığı (yamuk kuralı, süreye bölünmüş)
function yayOrnekleri({ etA, tEnd, yA, recs, S, J }) {
  const PhiCa = recs[recs.length - 1].Phi, ara = recs.slice(0, -1);
  const T = [etA, ...ara.map((rc) => rc.et)], Y = [yA, ...ara.map((rc) => rc.y)], SS = [S, ...ara.map((rc) => araDuyarlilik(J, PhiCa, rc.Phi))];
  const n = T.length, w = T.map((t, k) => 0.5 * ((k < n - 1 ? T[k + 1] - t : 0) + (k ? t - T[k - 1] : 0)) / (tEnd - etA));
  return { T, Y, SS, w };
}
// ∫|S(t)ᵀb̂|dt'yi en büyük yapan b̂ (yarım turda 1°'lik adımlarla taranır)
function enIyiB(SS, w) {
  let en = -1, b = [1, 0];
  for (let q = 0; q < 180; q++) {
    const a = Math.PI * q / 180, x = [Math.cos(a), Math.sin(a)], v = SS.reduce((s, S, k) => s + w[k] * Math.hypot(...geri(S, x)), 0);
    if (v > en) { en = v; b = x; }
  }
  return b;
}
function enIyiYonler(SS, w, isaret) {
  const b = enIyiB(SS, w);
  const U = SS.map((S) => { const g = geri(S, b), m = Math.hypot(...g) || 1; return g.map((x) => x / m); });
  return isaret(b, U[0]) < 0 ? U.map((x) => x.map((q) => -q)) : U;
}
// Sürekli itki: [etA, tEnd] boyunca S(t) = J·Φ(CA, t) örneklerinden (recs: stm kayıtları, sonuncusu yakın geçişte) her andaki itki yönü ve birim ivmenin kayması.
//   yön 'best': itki yıllarca sürerken asteroit Güneş'in çevresinde döner; ilk andaki en iyi yön uzayda sabit tutulursa itki kendini götürür (Apophis, 365 gün: 27 kat az kayma).
//   Kayma ∫S(t)·u(t)dt'dir: B-düzleminde seçilen b̂ yönünde en büyüğünü u(t) = S(t)ᵀb̂/|S(t)ᵀb̂| verir.
//   isaret(b̂) < 0 ise yön ters çevrilir. Dönüş: { u(et) → birim vektör, u0: ilk yön, g: ∫S·u dt / süre (km kayma / (km/s) toplam Δv) }
function itkiYayi(H, G, isaret) {
  const { etA, tEnd, p } = G, { T, Y, SS, w } = yayOrnekleri(G), n = T.length;
  const U = p.dir === 'best' ? enIyiYonler(SS, w, isaret) : T.map((t, k) => dirVector(p.dir, ...H.helioRV(t, Y[k])));
  const g = SS.reduce((s, S, k) => { const d = apply(S, U[k]); return [s[0] + w[k] * d[0], s[1] + w[k] * d[1]]; }, [0, 0]);
  const u = (et) => {
    const x = Math.max(0, Math.min(n - 1.000001, (et - etA) / (tEnd - etA) * (n - 1))), k = Math.floor(x), f = x - k;
    const v = [0, 1, 2].map((c) => U[k][c] * (1 - f) + U[k + 1][c] * f), m = Math.hypot(...v);
    return m > 0 ? v.map((q) => q / m) : U[k];
  };
  return { u, u0: U[0], g };
}

// anlık itkinin yönü
function anlikYon({ p, S, rh, vh }, isaret) {
  if (p.dir === 'best') {
    const d = bestDir(S);
    return isaret(apply(S, d), d) < 0 ? d.map((x) => -x) : d;
  }
  if (p.dir === 'vec' && Array.isArray(p.dirVec) && p.dirVec.every(Number.isFinite)) return dirVector('custom', rh, vh, p.dirVec);   // önleme görevi: çarpma hızının yönü
  return dirVector(p.dir, rh, vh);
}

// G: deflectrun.js'nin geçiş bağlamı. Dönüş: { dir (ilk yön), dvKms, g0: birim Δv'nin kayması (km / (km/s); gereken kuvvet ve Δv buradan), thrust(et, y) (kinetikte null), cuts, Fn (N) }
export function itkiKur(H, G) {
  const { p, b0, vh, etA, tEnd } = G;
  // 'best' gerçek yörüngede geçişi uzaklaştıracak, "çarpacak olsaydı"da harekete yakın işareti alır
  const isaret = (g, u) => (!p.hypo ? g[0] * b0.xi + g[1] * b0.zeta : u[0] * vh[0] + u[1] * vh[1] + u[2] * vh[2]);
  if (G.kin) {
    const dir = anlikYon(G, isaret);
    return { dir, dvKms: kineticDv(p.m, p.U, p.beta, p.M) / 1000, g0: apply(G.S, dir), thrust: null, cuts: [], Fn: 0 };
  }
  const aKms = p.F / p.M / 1000, yay = itkiYayi(H, G, isaret);
  const thrust = (et, y) => {
    if (et < etA || et > tEnd) return null;
    const u = p.dir === 'best' ? yay.u(et) : dirVector(p.dir, ...H.helioRV(et, y));
    return [u[0] * aKms, u[1] * aKms, u[2] * aKms];
  };
  return { dir: yay.u0, dvKms: aKms * (tEnd - etA), g0: yay.g, thrust, cuts: [etA, tEnd], Fn: p.F };
}
