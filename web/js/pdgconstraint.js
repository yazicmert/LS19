// Motorlu iniş probleminin (pdg.js) kısıtları ve amacı: her işlev konik probleme (C, conic.js) kendi satırlarını ekler. D: değişken düzeni (pdgvars.js).
// Satır ve terim sırası çözücünün yolunu belirler: değiştirilirse sonuçlar son basamaklarda oynar.
import { discretize } from './pdgzoh.js';
import { NX, NW, EKSEN, X, coneCos, perpBasis, tailOk } from './pdgvars.js';
import { dot } from './vec3.js';

// c·(n·r_k) ve n·v_k ifadelerinin terimleri; gevşek kısıtta dolgu terimi
const konum = (k, n, c = 1) => EKSEN.map((j) => [X(k, j), c * n[j]]);
const hiz = (k, n) => EKSEN.map((j) => [X(k, 3 + j), n[j]]);
const dolguTerimi = (yuva, k) => (yuva[k] !== undefined ? [[yuva[k], 1]] : []);

// başlangıç durumu ve son koşullar
export function ucKosullari(C, D) {
  const { P, N, Ls, Vs, nEnd } = D;
  const x0 = [(P.r0[0] - P.rf[0]) / Ls, (P.r0[1] - P.rf[1]) / Ls, (P.r0[2] - P.rf[2]) / Ls, P.v0[0] / Vs, P.v0[1] / Vs, P.v0[2] / Vs, 0];
  for (let i = 0; i < NX; i++) C.eq(-x0[i], [[X(0, i), 1]]);
  if (D.err) C.eq(0, konum(N, nEnd));                                       // yalnız yükseklik sıfır; yatay hata en aza indirilir
  else for (let i = 0; i < 3; i++) C.eq(0, [[X(N, i), 1]]);
  for (let i = 0; i < 3; i++) C.eq(-P.vf[i] / Vs, [[X(N, 3 + i), 1]]);
}

// dinamik: x'_{k+1} = Ad S x'_k / S + Bd As w'_k / S + (Ad x̄ − x̄ + Gd g)/S  (satır ölçekli)
export function dinamik(C, D) {
  const { P, N, Ls, Vs, As, W } = D, { Ad, Bd, Gd } = discretize(P.omega || [0, 0, 0], P.alpha, D.dt);
  const S = [Ls, Ls, Ls, Vs, Vs, Vs, 1], xbar = [P.rf[0], P.rf[1], P.rf[2], 0, 0, 0, Math.log(P.m0)];
  const sabit = (i, g) => {
    let c = -xbar[i];
    for (let j = 0; j < NX; j++) c += Ad[i][j] * xbar[j];
    for (let j = 0; j < 3; j++) c += Gd[i][j] * g[j];
    return c;
  };
  const terimler = (k, i) => {
    const T = [[X(k + 1, i), 1]];
    for (let j = 0; j < NX; j++) if (Ad[i][j] !== 0) T.push([X(k, j), -Ad[i][j] * S[j] / S[i]]);
    for (let j = 0; j < NW; j++) if (Bd[i][j] !== 0) T.push([W(k, j), -Bd[i][j] * As / S[i]]);
    return T;
  };
  for (let k = 0; k < N; k++) {
    const g = Array.isArray(P.g[0]) ? P.g[k] : P.g;
    for (let i = 0; i < NX; i++) C.eq(-sabit(i, g) / S[i], terimler(k, i));
  }
}

// itki sınırları (kayıpsız dışbükeyleştirme), işaretleme konileri ve kuru kütle
export function itkiKisitlari(C, D) {
  const { P, N } = D, mTaban = Math.max(P.mDry, 1e-3 * P.m0);
  for (let k = 0; k < N; k++) {
    itkiSinirlari(C, D, k, mTaban);
    isaretleme(C, D, k, P.point, D.dolgu.point);
    isaretleme(C, D, k, P.point2, D.dolgu.point2);
  }
  C.geq(-Math.log(mTaban / P.m0), [[X(N, 6), 1]]);                          // z_N ≥ ln m_kuru
}
// Taylor noktası: varsayılan en büyük itkıyla kütle yolu Z0 = ln(m0 − αρ2 t_k); ardışık yaklaşımda (P.zRef) bir önceki çözümün ζ'sı (sınırlar yine Z0 ≤ ζ ≤ Z1)
function itkiSinirlari(C, D, k, mTaban) {
  const { P, As, W } = D, tk = k * D.dt;
  const kutleYolu = (rho) => Math.log(Math.max(P.m0 - P.alpha * rho * tk, mTaban) / P.m0), Z0 = kutleYolu(P.rho2), Z1 = kutleYolu(P.rho1);
  const z = X(k, 6), sg = W(k, 3), Zr = P.zRef ? P.zRef[k] : Z0, ex = Math.exp(-Zr), a2 = (P.rho2 / (P.m0 * As)) * ex, a1 = (P.rho1 / (P.m0 * As)) * ex;
  C.soc([0, [[sg, 1]]], EKSEN.map((j) => [0, [[W(k, j), 1]]]));             // ‖U‖ ≤ Σ
  C.geq(-Z0, [[z, 1]]);                                                     // ζ ≥ Z0
  C.geq(Z1, [[z, -1]]);                                                     // ζ ≤ Z1
  C.geq(a2 * (1 + Zr), [[z, -a2], [sg, -1]]);                               // Σ ≤ a2 (1 − (ζ − Zr)): e^{−ζ}'nın teğeti, gerçek sınırın altında kalır
  if (P.rho1 > 0) {                                                         // Σ ≥ a1 (1 − d + d²/2), d = ζ − Zr  (dönel koni)
    C.soc([-1 - 2 * Zr, [[sg, 2 / a1], [z, 2]]], [[-2 * Zr, [[z, 2]]], [-3 - 2 * Zr, [[sg, 2 / a1], [z, 2]]]]);
  }
}
// n̂·u ≥ cosθ σ
function isaretleme(C, D, k, koni, yuva) {
  const ct = koni ? coneCos(D, koni, k) : null;
  if (ct !== null) C.geq(0, [[D.W(k, 3), -ct], ...EKSEN.map((j) => [D.W(k, j), koni.n[j]]), ...dolguTerimi(yuva, k)]);
}

// süzülme konisi: ‖(r−rf)⊥‖ ≤ tanγ n̂·(r−rf)
export function suzulmeKonisi(C, D) {
  const G = D.P.glide;
  if (!G) return;
  const taban = perpBasis(G.n);
  for (let k = 0; k <= D.N; k++) {
    if (!tailOk(D, G, k)) continue;
    const yukari = konum(k, G.n, G.tanGamma);
    if (G.pyramid) piramit(C, k, yukari, taban);
    else C.soc([0, [...yukari, ...dolguTerimi(D.dolgu.glide, k)]], taban.map((e) => [0, konum(k, e)]));
  }
}
// |e1·R| ≤ tanγ n̂·R ve |e2·R| ≤ tanγ n̂·R (Malyuta vd. Mars örneğindeki biçim)
function piramit(C, k, yukari, taban) {
  for (const e of taban) for (const yon of [1, -1]) C.geq(0, [...yukari, ...konum(k, e, -yon)]);
}

// yüzey: n_k·r_k ≥ h_k
export function yuzey(C, D) {
  const { P, N, Ls } = D;
  if (!P.floor) return;
  for (let k = 0; k <= N; k++) {
    const f = P.floor[k];
    if (f) C.geq(dot(f.n, P.rf) - f.h, konum(k, f.n, Ls));
  }
}

// hız hunisi: iniş hızı ve yatay hız yükseklikle doğrusal sınırlı (yüzeye göre, son F.tail saniyede). Vs'ye bölünmüş (ölçekli) biçim; dolgu (varsa) ölçekli hız birimindedir
export function hizHunisi(C, D) {
  const { N, Ls, Vs, dolgu } = D, F = D.P.funnel;
  if (!F) return;
  const n = F.n, taban = perpBasis(n), vs = F.vsite || [0, 0, 0], nvs = dot(n, vs);
  for (let k = 0; k <= N; k++) {
    if (!tailOk(D, F, k)) continue;
    C.geq((F.vd0 - nvs) / Vs, [...konum(k, n, F.kd * Ls / Vs), ...hiz(k, n), ...dolguTerimi(dolgu.fun1, k)]);      // −n̂·v_göreli ≤ vd0 + kd h
    C.soc([F.vh0 / Vs, [...konum(k, n, F.kh * Ls / Vs), ...dolguTerimi(dolgu.fun2, k)]],
      taban.map((e) => [-dot(e, vs) / Vs, hiz(k, e)]));                     // ‖v_yatay‖ ≤ vh0 + kh h
  }
}

export function hizSiniri(C, D) {
  const { P, N, Vs } = D;
  if (!P.vmax) return;
  for (let k = 0; k <= N; k++) C.soc([P.vmax / Vs, []], EKSEN.map((j) => [0, [[X(k, 3 + j), 1]]]));
}

// amaç: yakıt (min Σσ Δt) ya da en küçük iniş hatası; önceki kumandaya bağlılık ve dolguların cezası eklenir
export function amac(C, D) {
  const { P, N, As, W, TE } = D;
  if (P.reg) for (let k = 0; k < N; k++) for (let j = 0; j < 3; j++) C.quad(W(k, j), P.reg.w / N, P.reg.u[k][j] / As);   // sürekliliği korur: düz yönleri ayırt eder
  for (const j of Object.values(D.dolgu).flat()) { C.geq(0, [[j, 1]]); C.cost(j, D.soft / N); }                           // dolgu ≥ 0, ağır ceza
  if (!D.err) {
    for (let k = 0; k < N; k++) C.cost(W(k, 3), 1 / N);
    return;
  }
  C.cost(TE, 1);
  C.soc([0, [[TE, 1]]], perpBasis(D.nEnd).map((e) => [0, konum(N, e)]));
}
