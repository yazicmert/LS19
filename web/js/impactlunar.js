// Ay–Güneş çekimi ve J2: derin uzay yörüngelerinin (GTO, Molniya) yörünge ortalamalı denklemleri (yeniden giriş hesabı, impact.js).
//
// Periyodu ≥ 225 dk olan alçak perijeli yörüngelerde perijeyi sürüklenmeden çok Ay ve Güneş'in çekimi değiştirir. Dış merkezlik vektörü
// E = e·ê ve J = √(1−e²)·ĥ (Milankovitch öğeleri) için dörtkutup yaklaşımında yörünge ortalamalı denklemler (Tremaine, Touma & Namouni 2009):
//   dJ/dt = −(1/√(μa)) (J × ∇_J U + E × ∇_E U),   dE/dt = −(1/√(μa)) (J × ∇_E U + E × ∇_J U)
//   Güneş (uydu yörüngesi üzerinden tek ortalama; Güneş anlık yönünde r̂, uzaklık d):  U = (μ☉ a²/4d³) [−1 + 6e² − 15 (E·r̂)² + 3 (J·r̂)²]
//   Ay (ayrıca Ay'ın yörüngesi üzerinden ortalama; yörünge normali n̂):               U = (μ☾ a²/8a☾³(1−e☾²)^1.5) [1 − 6e² − 3 (J·n̂)² + 15 (E·n̂)²]
// Güneş için yarı yıllık terimler (2λ☉) büyük olduğundan tek ortalama; Ay için aylık terimler küçük ve kısa periyotlu olduğundan çift ortalama kullanılır.
// J2 düğümü ve perijeyi döndürür (Ω̇ = −1,5 n J2 (R/p)² cos i, ω̇ = 0,75 n J2 (R/p)² (5cos² i − 1)); ω'nın dönmesi Ay–Güneş etkisinin işaretini belirler.
// Çerçeve: tarihin ekvatoru (TEME ≈ gerçek ekvator; fark burada önemsiz). Güneş: düşük duyarlıklı formül (Astronomical Almanac, ~0,01°).
// Ay yörünge düzlemi: ekliptiğe 5,145° eğik, düğümü 18,6 yılda geri döner.
import { MU, RE, RAD } from './impactconst.js';

const MU_SUN = 1.32712440018e11, AU_KM = 149597870.7;
const MU_MOON = 4902.800, A_MOON = 384400, E_MOON = 0.0549;
const J2 = 1.08262668e-3, OBLIQ = 23.439 * Math.PI / 180, J2000_MS = Date.UTC(2000, 0, 1, 12), Z = [0, 0, 1];

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// v += k·w
function add(v, k, w) { v[0] += k * w[0]; v[1] += k * w[1]; v[2] += k * w[2]; }

// Güneş'in yönü (birim) ve uzaklığı (km), ekvator çerçevesi
export function sunDir(ms) {
  const d = (ms - J2000_MS) / 864e5, g = (357.528 + 0.9856003 * d) * RAD;
  const L = (280.460 + 0.9856474 * d + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
  return {
    u: [Math.cos(L), Math.cos(OBLIQ) * Math.sin(L), Math.sin(OBLIQ) * Math.sin(L)],
    d: (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * AU_KM,
  };
}
// Ay yörüngesinin normali (birim), ekvator çerçevesi
export function moonNormal(ms) {
  const d = (ms - J2000_MS) / 864e5, O = (125.04452 - 0.0529538083 * d) * RAD, i = 5.145 * RAD;
  const x = Math.sin(i) * Math.sin(O), y = -Math.sin(i) * Math.cos(O), z = Math.cos(i);
  return [x, Math.cos(OBLIQ) * y - Math.sin(OBLIQ) * z, Math.sin(OBLIQ) * y + Math.cos(OBLIQ) * z];
}

// Dünya basıklığı: perije enleminde yüzey ekvatordan R_e·f·sin²φ kadar içeride (f = 1/298,257, WGS-84). Yoğunluk ve yeniden giriş irtifaya (yüzeyden) bağlıdır;
// r − R_e bunu yüksek enlemli perijede (ör. Molniya, φ ≈ −63°: ~17 km) küçük gösterir. Perije yönünün z bileşeni sin φ'dir (eh: perije birim vektörü).
export const geoOff = (eh) => (eh ? RE / 298.257 * eh[2] * eh[2] : 0);

// yörünge açıları (rad) -> perije yönü (eh) ve açısal momentum (hh) birim vektörleri
export function orbitAxes(inc, raan, argp) {
  const hh = [Math.sin(inc) * Math.sin(raan), -Math.sin(inc) * Math.cos(raan), Math.cos(inc)];
  const node = [Math.cos(raan), Math.sin(raan), 0], q = cross(hh, node);
  return { hh, eh: node.map((x, i) => x * Math.cos(argp) + q[i] * Math.sin(argp)) };
}

function addSun(dE, dJ, E, J, JxE, n, ms) {
  const { u: r, d } = sunDir(ms), A = MU_SUN / d ** 3 / (4 * n);
  const Er = dot(E, r), Jr = dot(J, r), Jxr = cross(J, r), Exr = cross(E, r);
  add(dJ, -6 * A * Jr, Jxr); add(dJ, 30 * A * Er, Exr);
  add(dE, -12 * A, JxE); add(dE, 30 * A * Er, Jxr); add(dE, -6 * A * Jr, Exr);
}
function addMoon(dE, dJ, E, J, JxE, n, ms) {
  const m = moonNormal(ms), A = MU_MOON / (A_MOON ** 3 * (1 - E_MOON ** 2) ** 1.5) / (8 * n);
  const Em = dot(E, m), Jm = dot(J, m), Jxm = cross(J, m), Exm = cross(E, m);
  add(dJ, 6 * A * Jm, Jxm); add(dJ, -30 * A * Em, Exm);
  add(dE, 12 * A, JxE); add(dE, -30 * A * Em, Jxm); add(dE, 6 * A * Jm, Exm);
}
function addJ2(dE, dJ, E, J, JxE, n, a, e2) {
  const jj = Math.sqrt(Math.max(1e-12, 1 - e2)), p = a * (1 - e2), k = n * J2 * (RE / p) ** 2, ci = J[2] / jj;
  const dO = -1.5 * k * ci, dw = 0.75 * k * (5 * ci * ci - 1);
  add(dE, dO, cross(Z, E)); add(dE, dw / jj, JxE); add(dJ, dO, cross(Z, J));
}
// (E, J, a, zaman) -> [dE/dt, dJ/dt] (1/s): Güneş + Ay + J2 (toplama sırası sonucu bit düzeyinde belirler)
function secularRates(E, J, a, ms) {
  const n = Math.sqrt(MU / a ** 3), JxE = cross(J, E), dE = [0, 0, 0], dJ = [0, 0, 0];
  addSun(dE, dJ, E, J, JxE, n, ms);
  addMoon(dE, dJ, E, J, JxE, n, ms);
  addJ2(dE, dJ, E, J, JxE, n, a, dot(E, E));
  return [dE, dJ];
}

// bir adım (orta nokta): sürüklenmenin belirlediği e büyüklüğünden başlar; dönen: yeni e ve birim vektörler
export function secularStep(eh, hh, e, a, ms, dt) {
  const jj = Math.sqrt(1 - e * e), E0 = eh.map((x) => x * e), J0 = hh.map((x) => x * jj);
  const [k1E, k1J] = secularRates(E0, J0, a, ms);
  const Em = E0.map((x, i) => x + k1E[i] * dt / 2), Jm = J0.map((x, i) => x + k1J[i] * dt / 2);
  const [k2E, k2J] = secularRates(Em, Jm, a, ms + dt * 500);
  const E1 = E0.map((x, i) => x + k2E[i] * dt), J1 = J0.map((x, i) => x + k2J[i] * dt);
  // birim vektörler: ĥ normalleştirilir, ê ĥ'ye dik kalır
  const e1 = Math.min(0.999999, Math.hypot(...E1)), jn = Math.hypot(...J1), h1 = J1.map((x) => x / jn);
  const q = dot(E1, h1), ep = E1.map((x, i) => x - q * h1[i]), en = Math.hypot(...ep) || 1;
  return [e1, ep.map((x) => x / en), h1];
}
