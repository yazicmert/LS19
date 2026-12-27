// Motorlu iniş probleminin (pdg.js) karar değişkenleri: ölçekler, dizin düzeni, kısıtın geçerli olduğu süre ve gevşek kısıtların dolgu değişkenleri.
// Sıra: x_0 … x_N (7'şer: konum, hız, ζ = ln m/m0), w_0 … w_{N−1} (4'er: u, σ), [en küçük iniş hatası], [dolgular].
import { cross, norm, sub, unit as unit0, Z_UP } from './vec3.js';

export const NX = 7, NW = 4, EKSEN = [0, 1, 2];
export const X = (k, i) => k * NX + i;                                      // k. düğümün i. durum bileşeni

export const unit = (a) => unit0(a, Z_UP);                                  // sıfır vektörde +z
// n̂'ye dik iki birim vektör
export function perpBasis(n) {
  const a = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], e1 = unit(cross(n, a));
  return [e1, cross(n, e1)];
}

// Çözüm düzeni: ölçekler (Ls uzunluk, Vs hız, As ivme), W(k, j) kumanda dizini, tgo(k) düğümün kalan süresi, TE iniş hatası değişkeni (yalnız en küçük hatada),
// dolgu: gevşek kısıtların değişkenleri (kısıt → düğüm → dizin), nvar: değişken sayısı
export function degiskenDuzeni(P, tf, N) {
  const err = P.objective === 'error', dt = tf / N;
  const Ls = P.lengthScale || Math.max(norm(sub(P.r0, P.rf)), 200), Vs = Ls / tf, As = Ls / (tf * tf);
  const w0 = NX * (N + 1), base = w0 + NW * N;
  const D = {
    P, tf, N, dt, err, Ls, Vs, As, soft: P.soft || 0,
    W: (k, j) => w0 + NW * k + j,
    tgo: (k) => tf - k * dt,
    TE: err ? base : -1,
    nEnd: err ? (P.errAxis || [0, 0, 1]) : null,
  };
  return Object.assign(D, dolguDegiskenleri(D, base + (err ? 1 : 0)));
}

// c.tail: kısıt yalnız son c.tail saniyede geçerli
export const tailOk = (D, c, k) => !c.tail || D.tgo(k) <= c.tail + 1e-9;

// koni çizelgesi S = [[kalan süre (s), cos(açı)], …] (kalan süre azalan sırada): parçalı doğrusal; ilk kalan süreden önce kısıt yok (null), son noktadan sonra son değer
function cizelgeCos(S, tgo) {
  if (tgo > S[0][0] + 1e-9) return null;
  const i = S.findIndex((nokta, k) => k > 0 && tgo >= nokta[0] - 1e-9);
  if (i < 0) return S[S.length - 1][1];
  const [t0, c0] = S[i - 1], [t1, c1] = S[i], f = (t0 - tgo) / Math.max(1e-9, t0 - t1);
  return c0 + (c1 - c0) * Math.min(1, Math.max(0, f));
}
// işaretleme konisi (point/point2): kalan süre ≤ tail iken cosTheta; c.ramp > 0 ise tail ile tail + ramp arasında koni kosinüsü cosFrom'dan cosTheta'ya doğrusal daralır.
// c.sched verilirse açı çizelgeden gelir. Koni açısı basamak yerine eğimdir: itki yönü sıçramaz, araç yumuşak döner. Kısıt yoksa null.
export function coneCos(D, c, k) {
  const tgo = D.tgo(k);
  if (c.sched) return cizelgeCos(c.sched, tgo);
  if (!c.tail || tgo <= c.tail + 1e-9) return c.cosTheta;
  if (c.ramp > 0 && tgo <= c.tail + c.ramp + 1e-9) return c.cosTheta + ((c.cosFrom ?? 0) - c.cosTheta) * (tgo - c.tail) / c.ramp;
  return null;
}

// gevşek kısıtların dolgu değişkenleri (soft > 0): süzülme, işaretleme (iki koni), huni dikey, huni yatay
function dolguDegiskenleri(D, ilk) {
  const { P, N } = D, dolgu = { glide: [], point: [], point2: [], fun1: [], fun2: [] };
  let nvar = ilk;
  if (!D.soft) return { dolgu, nvar };
  const koniVar = (c, k) => c && k < N && coneCos(D, c, k) !== null;
  for (let k = 0; k <= N; k++) {
    if (P.glide && !P.glide.pyramid && tailOk(D, P.glide, k)) dolgu.glide[k] = nvar++;
    if (koniVar(P.point, k)) dolgu.point[k] = nvar++;
    if (koniVar(P.point2, k)) dolgu.point2[k] = nvar++;
    if (P.funnel && tailOk(D, P.funnel, k)) { dolgu.fun1[k] = nvar++; dolgu.fun2[k] = nvar++; }
  }
  return { dolgu, nvar };
}
