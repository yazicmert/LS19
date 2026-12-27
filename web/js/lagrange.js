// Laboratuvar › Lagrange noktaları: saf hesap (DOM yok; Node'da sınanır: test/test_lagrange.js).
// Dairesel kısıtlı üç cisim problemi (CR3BP), dönen çerçeve, boyutsuz birimler: uzunluk L (iki cisim arası), zaman 1/n, μ = m2/(m1+m2).
// Büyük cisim (−μ, 0, 0), küçük cisim (1−μ, 0, 0). Etkin potansiyel Ω = (x²+y²)/2 + (1−μ)/r1 + μ/r2; Jacobi sabiti C = 2Ω − v².
// Tümleyici cr3bp.js'teki (DOPRI5, μ parametreli); halo aile üyeleri halo.js › haloMember'dan (Dünya–Ay birimleri). Bu modül onları değiştirmez.
import * as E from './engine.js';
import * as C from './cr3bp.js';
import { haloMember, HALO_PRESETS } from './halo.js';
import { fmt, fmtUs } from './format.js';
import { sayiOku } from './girdi.js';

const AU = 149597870.7, YEAR = 365.256363004 * 86400, R_SUN = 695700;
// sistem: { id, name, mu, L_km (uzunluk birimi), T_s (zaman birimi = 1/n), p1/p2: { name, R (km) } }
export const SYSTEMS = {
  em: { id: 'em', name: 'Dünya–Ay', mu: C.MU, L_km: C.L_CR, T_s: C.T_CR, p1: { name: 'Dünya', R: E.R_E }, p2: { name: 'Ay', R: E.R_M } },
  // Güneş – (Dünya + Ay): Dünya–Ay kütle merkezi küçük cisim sayılır (JWST'nin L2'si bu sistemin L2'sidir)
  se: { id: 'se', name: 'Güneş–Dünya', mu: (E.MU_E + E.MU_M) / (E.MU_S + E.MU_E + E.MU_M), L_km: AU, T_s: YEAR / (2 * Math.PI), p1: { name: 'Güneş', R: R_SUN }, p2: { name: 'Dünya', R: E.R_E } },
};
// varsayımsal sistem: Dünya–Ay ölçeğinde (uzunluk, zaman, cisim yarıçapları) ama kütle oranı μ serbest
export const MU_MIN = 1e-7, MU_MAX = 0.5;
export function systemOf(id, mu = null) {
  if (id === 'ozel') {
    const m = Math.min(MU_MAX, Math.max(MU_MIN, +mu || C.MU));
    return { ...SYSTEMS.em, id: 'ozel', name: 'Varsayımsal', mu: m, p1: { name: 'Büyük cisim', R: E.R_E }, p2: { name: 'Küçük cisim', R: E.R_M } };
  }
  return SYSTEMS[id] || SYSTEMS.em;
}
// Routh ölçütü (Gascheau 1843, Routh 1875): L4/L5 doğrusal kararlıdır ⇔ 27·μ(1−μ) < 1 ⇔ μ < μ_R
export const MU_ROUTH = 0.5 * (1 - Math.sqrt(23 / 27));

// ---------------------------------------------------------------- potansiyel
export function omega(x, y, z, mu) {
  const r1 = Math.hypot(x + mu, y, z), r2 = Math.hypot(x - 1 + mu, y, z);
  return 0.5 * (x * x + y * y) + (1 - mu) / r1 + mu / r2;
}
export function gradOmega(x, y, z, mu) {
  const r1 = Math.hypot(x + mu, y, z), r2 = Math.hypot(x - 1 + mu, y, z), a = (1 - mu) / r1 ** 3, b = mu / r2 ** 3;
  return [x - a * (x + mu) - b * (x - 1 + mu), y - a * y - b * y, -a * z - b * z];
}
export function hessOmega(x, y, z, mu) {
  const dx1 = x + mu, dx2 = x - 1 + mu, r1s = dx1 * dx1 + y * y + z * z, r2s = dx2 * dx2 + y * y + z * z, r1 = Math.sqrt(r1s), r2 = Math.sqrt(r2s);
  const a = (1 - mu) / (r1s * r1), b = mu / (r2s * r2), a5 = 3 * (1 - mu) / (r1s * r1s * r1), b5 = 3 * mu / (r2s * r2s * r2);
  return {
    xx: 1 - a - b + a5 * dx1 * dx1 + b5 * dx2 * dx2, yy: 1 - a - b + (a5 + b5) * y * y, zz: -a - b + (a5 + b5) * z * z,
    xy: (a5 * dx1 + b5 * dx2) * y, xz: (a5 * dx1 + b5 * dx2) * z, yz: (a5 + b5) * y * z,
  };
}
// s: [x, y, z, vx, vy, vz] → Jacobi sabiti
export const jacobi = (s, mu) => 2 * omega(s[0], s[1], s[2], mu) - (s[3] * s[3] + s[4] * s[4] + s[5] * s[5]);

// ---------------------------------------------------------------- beş nokta
// x ekseni üzerinde Ωx = 0 kökü (aralıkta ikiye bölme, sonra Newton)
function collinear(lo, hi, mu) {
  const f = (x) => gradOmega(x, 0, 0, mu)[0];
  let a = lo, b = hi, fa = f(a);
  for (let k = 0; k < 200; k++) { const m = 0.5 * (a + b), fm = f(m); if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m; if (b - a < 1e-15) break; }
  let x = 0.5 * (a + b);
  for (let k = 0; k < 5; k++) { const d = f(x) / hessOmega(x, 0, 0, mu).xx; x -= d; if (Math.abs(d) < 1e-16) break; }
  return x;
}
// doğrusallaştırılmış dinamik (Szebehely 1967): düzlemde λ⁴ + (4 − Ωxx − Ωyy)λ² + (ΩxxΩyy − Ωxy²) = 0; düzleme dik ω_z² = −Ωzz.
//   growth: λ'nın en büyük gerçel kısmı (boyutsuz; > 0 kararsız), osc: düzlem içi salınım açısal hızları, wz
export function linearize(x, y, mu) {
  const H = hessOmega(x, y, 0, mu), b = 4 - H.xx - H.yy, c = H.xx * H.yy - H.xy * H.xy, disc = b * b - 4 * c;
  let growth = 0; const osc = [];
  if (disc >= 0) {
    for (const L2 of [(-b + Math.sqrt(disc)) / 2, (-b - Math.sqrt(disc)) / 2]) { if (L2 > 0) growth = Math.max(growth, Math.sqrt(L2)); else osc.push(Math.sqrt(-L2)); }
  } else {                                                                   // karmaşık λ²: λ = ±(p ± iq), p > 0 → kararsız (Routh ölçütü aşıldı)
    const re = -b / 2, im = Math.sqrt(-disc) / 2, mod = Math.hypot(re, im);
    growth = Math.sqrt((mod + re) / 2); osc.push(Math.sqrt((mod - re) / 2));
  }
  return { growth, osc, wz: Math.sqrt(Math.max(0, -H.zz)), stable: growth < 1e-9 };
}
// μ → [{ id: 'L1'…'L5', x, y, C (Jacobi), lin }]; L1 küçük cisimle büyük cisim arasında, L2 küçük cismin ötesinde, L3 büyük cismin ötesinde
export function points(mu) {
  const x1 = collinear(-mu + 1e-9, 1 - mu - 1e-12, mu), x2 = collinear(1 - mu + 1e-12, 2, mu), x3 = collinear(-2, -mu - 1e-9, mu);
  const P = [['L1', x1, 0], ['L2', x2, 0], ['L3', x3, 0], ['L4', 0.5 - mu, Math.sqrt(3) / 2], ['L5', 0.5 - mu, -Math.sqrt(3) / 2]];
  return P.map(([id, x, y]) => ({ id, x, y, C: 2 * omega(x, y, 0, mu), lin: linearize(x, y, mu) }));
}
// Doğrusal kuramda ilk hatanın kararsız kipe düşen payı (L1–L3: tek gerçel λ > 0). Konum hatasının büyüyen bileşeni ≈ k·e^(λt); k, hatanın kendisi
// değildir: x yönündeki hatada Dünya–Ay L1'de 0,66 katı, L3'te 16 katı (L3'te e-katlanma salınıma yakındır; hata önce büyük bir salınım kurar).
// Sağ özvektör (1, σ, λ, λσ), σ = (λ² − Ωxx)/2λ; sol özvektör (Ωxx/λ, −σΩyy/λ, 1, −σ). dr, dv: boyutsuz [x, y, z]; z hatası bu kipi uyarmaz (k = 0).
// Dönüş: k (boyutsuz uzunluk); kararlı noktada ve L4/L5'te (karmaşık λ) null
export function unstableShare(p, mu, dr, dv = [0, 0, 0]) {
  const K = kararsizKip(p, mu);
  return K && Math.abs(K.pay(dr, dv) / K.payda) * Math.hypot(1, K.s);
}
// kip: { s: σ, a: sol özvektör, pay(dr, dv), payda: sol · sağ özvektör } ya da null
function kararsizKip(p, mu) {
  if (p.lin.stable || p.y !== 0) return null;
  const H = hessOmega(p.x, 0, 0, mu), l = p.lin.growth, s = (l * l - H.xx) / (2 * l), a = [H.xx / l, -s * H.yy / l, 1, -s];
  return { s, a, pay: (dr, dv) => a[0] * dr[0] + a[1] * dr[1] + a[2] * dv[0] + a[3] * dv[1], payda: H.xx / l - s * s * H.yy / l + l * (1 - s * s) };
}
// noktanın sistem birimleriyle özeti: küçük cisme ve büyük cisme uzaklık (km), kararsızlıkta e-katlanma süresi (gün), x yönündeki hatanın büyüyen payı, salınım periyotları (gün)
export function pointInfo(p, sys) {
  const mu = sys.mu, d1 = Math.hypot(p.x + mu, p.y) * sys.L_km, d2 = Math.hypot(p.x - 1 + mu, p.y) * sys.L_km, day = sys.T_s / 86400;
  return { ...p, d1Km: d1, d2Km: d2, efoldDays: p.lin.stable ? null : day / p.lin.growth, shareX: unstableShare(p, mu, [1, 0, 0]),
    oscDays: p.lin.osc.map((w) => 2 * Math.PI / w * day), zDays: 2 * Math.PI / p.lin.wz * day };
}

// ---------------------------------------------------------------- Jacobi sabiti → hangi kapılar açık (sıfır hız eğrileri)
// C'ye göre hareket bölgesi: C > C1: iki cismin çevresi ayrı (hapsolur); C1 > C > C2: L1 kapısı açık (iki cisim arası geçiş);
// C2 > C > C3: L2 kapısı da açık (sistemden çıkış); C3 > C > C4: L3 de; C < C4 (= C5): her yer açık
export function gates(Cj, pts) {
  const [c1, c2, c3, c4] = pts.slice(0, 4).map((p) => p.C);
  return { L1: Cj < c1, L2: Cj < c2, L3: Cj < c3, L4: Cj < c4, L5: Cj < c4 };
}
// görünür pencerede yasak bölge ızgarası (2Ω < C: o enerjiyle hız sanal olur). view: { x0, x1, y0, y1 }; n×m hücre → Uint8Array (1: yasak)
export function forbiddenGrid(Cj, mu, view, n, m) {
  const out = new Uint8Array(n * m);
  for (let j = 0; j < m; j++) {
    const y = view.y1 - (j + 0.5) / m * (view.y1 - view.y0);
    for (let i = 0; i < n; i++) { const x = view.x0 + (i + 0.5) / n * (view.x1 - view.x0); out[j * n + i] = 2 * omega(x, y, 0, mu) < Cj ? 1 : 0; }
  }
  return out;
}

// ---------------------------------------------------------------- deney: noktaya bırakılan araç
// noktanın "yakını": iki cisim arasında ölçek, küçük cisme L1 uzaklığının yarısı (Hill küresi ölçeği; Dünya–Ay ≈ 29.000 km, Güneş–Dünya ≈ 750.000 km)
export const nearRadius = (pts, mu) => 0.5 * Math.abs(1 - mu - pts[0].x);
// adım içindeki konum (s: 0…1): iki uçtaki konum ve hızdan kübik Hermite. Eşik geçişleri adımın içinde bulunur; uzun denemede adım günlerce sürebilir
const stepPos = (Y, Yn, h, s) => {
  const a = s * s * (3 - 2 * s), b = h * s * (1 - s) * (1 - s), c = -h * s * s * (1 - s);
  return [0, 1, 2].map((k) => Y[k] + a * (Yn[k] - Y[k]) + b * Y[k + 3] + c * Yn[k + 3]);
};
// g(konum) işareti [0, s1] içinde değişir → değiştiği s
const stepRoot = (pos, g, s1 = 1) => { const ilk = g(pos(0)) > 0; let a = 0, b = s1; for (let k = 0; k < 45; k++) { const m = 0.5 * (a + b); if ((g(pos(m)) > 0) === ilk) a = m; else b = m; } return b; };
// g(konum) adımın içinde en küçük (az) ya da en büyük değerini aldığı s
const stepTurn = (pos, g, az) => { let a = 0, b = 1; for (let k = 0; k < 40; k++) { const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; if ((g(pos(m1)) < g(pos(m2))) === az) b = m2; else a = m1; } return b; };
// adım c'deki (x ekseni) R yarıçaplı cisme girer mi → s ya da null. En yakın geçiş adımın içindeyse o da denetlenir (iki ucu dışarıda kalan sıyırma)
function stepHit(Y, Yn, h, c, R) {
  const g = (q) => Math.hypot(q[0] - c, q[1], q[2]) - R, pos = (s) => stepPos(Y, Yn, h, s), yon = (S) => (S[0] - c) * S[3] + S[1] * S[4] + S[2] * S[5];
  if (g(Yn) < 0) return stepRoot(pos, g);
  if (!(yon(Y) < 0 && yon(Yn) > 0)) return null;
  const s = stepTurn(pos, g, true);
  return g(pos(s)) < 0 ? stepRoot(pos, g, s) : null;
}
// sys, id ('L1'…'L5'), dr: konum hatası (km, [x, y, z]), dv: hız hatası (m/s, [x, y, z]), days: süre
// Dönüş: { pts: [[x, y, z]…] (boyutsuz, örneklenmiş), t: [gün…], d: [noktaya uzaklık km…],
//   outcome: 'stay'|'leave'|'hit1'|'hit2'|'escape' ya da deney başlayamaz: 'in1'|'in2' (başlangıç cismin içinde), 'out' (sistemin dışında),
//   tLeave (gün; yakından ilk çıkış, başlangıç yakının dışındaysa 0), maxKm, growthMeas (ölçülen e-katlanma oranı, 1/gün; doğrusal bölgede 10× ve 100× büyüme arası),
//   linKm (hatanın büyüyen payı, km) ve tLin (gün; doğrusal kuramın öngördüğü çıkış) ya da null, dC (Jacobi kayması) }
export function runFrom(sys, id, { dr = [0, 0, 0], dv = [0, 0, 0], days = 60, samples = 1500 } = {}) {
  const mu = sys.mu, P = points(mu), p = P.find((q) => q.id === id) || P[0], L = sys.L_km, V = L / sys.T_s, toDay = sys.T_s / 86400;     // V: km/s
  const e0 = dr.map((x) => x / L), v0 = dv.map((x) => x / 1000 / V), Y0 = Float64Array.from([p.x + e0[0], p.y + e0[1], e0[2], ...v0]);
  const tEnd = days / toDay, R1 = sys.p1.R / L, R2 = sys.p2.R / L, near = nearRadius(P, mu), C0 = jacobi(Y0, mu);
  const n = Math.max(samples, Math.ceil(tEnd / 0.05));                         // uzun denemede de örnekler sık kalsın: çizilen yol köşeli olmasın
  const dist = (q) => Math.hypot(q[0] - p.x, q[1] - p.y, q[2]);
  const d0 = Math.max(dist(Y0), 1e-12), k = unstableShare(p, mu, e0, v0);
  const pts = [[Y0[0], Y0[1], Y0[2]]], ts = [0], ds = [d0 * L];
  let outcome = 'stay', maxD = d0, last = 0; const gecis = { yakin: d0 > near ? 0 : null, on: null, yuz: null };
  const esik = d0 > 1e-11 ? [['yakin', near], ['on', 10 * d0], ['yuz', 100 * d0]] : [['yakin', near]];     // yalnız hız hatasında ilk uzaklık sıfırdır: katları ölçülmez
  const ekle = (t, q) => { pts.push([q[0], q[1], q[2]]); ts.push(t * toDay); ds.push(dist(q) * L); };
  const son = (dC, tn) => ({ id, pts, t: ts, d: ds, outcome, tEnd: tn * toDay, tLeave: gecis.yakin == null ? null : gecis.yakin * toDay, maxKm: maxD * L, nearKm: near * L,
    growthMeas: gecis.on != null && gecis.yuz > gecis.on ? Math.log(10) / ((gecis.yuz - gecis.on) * toDay) : null,
    growthLin: p.lin.stable ? 0 : p.lin.growth / toDay, linKm: k == null ? null : k * L, tLin: k > 0 && k < near ? Math.log(near / k) / p.lin.growth * toDay : null, salinimGun: p.lin.stable ? 2 * Math.PI / Math.min(...p.lin.osc) * toDay : null, dC, d0Km: d0 * L });
  outcome = Math.hypot(Y0[0] + mu, Y0[1], Y0[2]) < R1 ? 'in1' : Math.hypot(Y0[0] - 1 + mu, Y0[1], Y0[2]) < R2 ? 'in2' : Math.hypot(Y0[0], Y0[1], Y0[2]) > 3 ? 'out' : 'stay';
  if (outcome !== 'stay') return son(0, 0);
  let bitis = null;                                                            // tümlemeyi durduran an ve yer (adımın içinde)
  const stop = (tn, Yn, Y, t) => {
    const h = tn - t, pos = (s) => stepPos(Y, Yn, h, s), bit = (o, s) => { outcome = o; bitis = [t + s * h, pos(s)]; return true; }, d = dist(Yn);
    for (const [ad, r] of esik) if (gecis[ad] == null && d > r) gecis[ad] = t + h * stepRoot(pos, (q) => dist(q) - r);
    const h1 = stepHit(Y, Yn, h, -mu, R1), h2 = stepHit(Y, Yn, h, 1 - mu, R2);
    if (h1 != null) return bit('hit1', h1);
    if (h2 != null) return bit('hit2', h2);
    return Math.hypot(Yn[0], Yn[1], Yn[2]) > 3 && bit('escape', stepRoot(pos, (q) => Math.hypot(...q) - 3));
  };
  const onStep = (t, Y) => { maxD = Math.max(maxD, dist(Y)); if (t - last >= tEnd / n) { ekle(t, Y); last = t; } };
  const res = C.integrate(Y0, 0, tEnd, { mu, stop, onStep, hmax: tEnd / n });
  const [tn, q] = bitis || [res.t, res.Y]; ekle(tn, q); maxD = Math.max(maxD, dist(q));
  if (outcome === 'stay' && gecis.yakin != null) outcome = 'leave';
  return son(Math.abs(jacobi(res.stopped ? res.Yn : res.Y, mu) - C0), tn);
}

// ---------------------------------------------------------------- noktada kalma: araGun günde bir ölçüm ve küçük bir düzeltme yakışı
// Yakış, ölçülen hatanın kararsız kipe düşen payını sıfırlayan en küçük Δv'dir: yönü (1, −σ), boyu |pay|/√(1 + σ²). Salınım kipleri büyümez, onlara dokunulmaz.
// Ölçüm hatası x ve y bileşenlerinde Gauss dağılımlıdır (1σ = |dr|, |dv|); tohum sabit olduğundan sonuç yinelenebilir. Yakış hatasız ve anlıktır.
export const TUT_ORAN = 1.11;                                                  // en az Δv isteyen aralık / e-katlanma süresi: √(1 + e^2x)/x'in en küçüğü
// düzeltme denemesi yapılabilen nokta: üç doğrusal nokta; en iyi aralık alan sınırına sığmalı (Güneş–Dünya L3'ünde 60 yıl)
export const tutulur = (p, sys) => !p.lin.stable && p.y === 0 && TUT_ORAN / p.lin.growth * sys.T_s / 86400 <= LG_SINIR.araGun.en;
// yılda gereken Δv (m/s), doğrusal kuram: her yakış önceki ölçüm hatasının büyümüş hâlini ve yeni ölçüm hatasını taşır
export function tutKuram(p, sys, srKm, svMps, araGun) {
  const { a, s } = kararsizKip(p, sys.mu), V = sys.L_km / sys.T_s * 1000, x = p.lin.growth * araGun * 86400 / sys.T_s;
  const su = Math.hypot(a[0] * srKm / sys.L_km, a[1] * srKm / sys.L_km, svMps / V * Math.hypot(1, s));
  return Math.sqrt(2 / Math.PI) * su * Math.sqrt(1 + Math.exp(2 * x)) / Math.hypot(1, s) * V * 365.25 / araGun;
}
function gauss(tohum) {                                                        // Box–Muller, mulberry32
  let a = tohum >>> 0;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let x = Math.imul(a ^ (a >>> 15), a | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return (((x ^ (x >>> 14)) >>> 0) + 0.5) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
}
// Dönüş: runFrom'un çizim alanları (pts, t, d, tEnd, maxKm, nearKm…) ve outcome 'kept' | 'lost', nYakis, dvYil (m/s; yakış yoksa null), dvKuram
export function runKept(sys, id, { dr = [0, 0, 0], dv = [0, 0, 0], days = 60, araGun = 7, tohum = 1 } = {}) {
  const mu = sys.mu, P = points(mu), p = P.find((q) => q.id === id) || P[0], K = kararsizKip(p, mu), L = sys.L_km, V = L / sys.T_s * 1000, gun = sys.T_s / 86400, near = nearRadius(P, mu);
  const sr = Math.hypot(...dr) / L, sv = Math.hypot(...dv) / V, g = gauss(tohum), tEnd = days / gun, h = araGun / gun, n2 = K.s * K.s;
  let Y = Float64Array.from([p.x + dr[0] / L, p.y + dr[1] / L, dr[2] / L, ...dv.map((x) => x / V)]), t = 0, top = 0, nYakis = 0, son = 0;
  const dist = (q) => Math.hypot(q[0] - p.x, q[1] - p.y, q[2]), pts = [[Y[0], Y[1], Y[2]]], ts = [0], ds = [Math.max(dist(Y), 1e-12) * L];
  let maxD = dist(Y);
  const ekle = (tn, q) => { pts.push([q[0], q[1], q[2]]); ts.push(tn * gun); ds.push(dist(q) * L); son = tn; };
  const kos = (dt) => {                                                        // dt boyunca süzülür; yakının dışına çıkarsa durur
    const t0 = t, r = C.integrate(Y, 0, dt, { mu, hmax: h / 12, stop: (tn, Yn) => dist(Yn) > near, onStep: (tn, Yn) => { maxD = Math.max(maxD, dist(Yn)); if (t0 + tn - son >= tEnd / 2500) ekle(t0 + tn, Yn); } });
    Y = r.stopped ? r.Yn : r.Y; t = t0 + r.t; maxD = Math.max(maxD, dist(Y));
    return !r.stopped;
  };
  let kaldi = maxD <= near;
  while (kaldi && t < tEnd - 1e-12) {
    kaldi = kos(Math.min(h, tEnd - t));
    if (!kaldi || t >= tEnd - 1e-12) break;
    const d = -K.pay([Y[0] - p.x + g() * sr, Y[1] + g() * sr], [Y[3] + g() * sv, Y[4] + g() * sv]) / (1 + n2);
    Y[3] += d; Y[4] -= K.s * d; top += Math.abs(d) * Math.sqrt(1 + n2) * V; nYakis++;
  }
  ekle(t, Y);
  return { id, pts, t: ts, d: ds, outcome: kaldi ? 'kept' : 'lost', tEnd: t * gun, tLeave: kaldi ? null : t * gun, maxKm: maxD * L, nearKm: near * L, growthMeas: null, growthLin: p.lin.growth / gun,
    linKm: 0, tLin: null, d0Km: ds[0], araGun, nYakis, dvYil: kaldi && nYakis ? top / (nYakis * araGun) * 365.25 : null, dvKuram: tutKuram(p, sys, sr * L, sv * V, araGun) };
}
// düzeltmeli ya da düzeltmesiz deney (lagrangeui.js, lagrangework.js)
export const deneyKos = (sys, id, opts) => (opts.araGun ? runKept : runFrom)(sys, id, opts);

// ---------------------------------------------------------------- halo yörüngeleri (yalnız Dünya–Ay: halo.js birimleri)
// Genlik aralığı: halo.js'in Richardson + düzeltme yöntemiyle yakınsadığı aralık (Node taraması, test_lagrange.js kilitler).
// Daha büyük genlikler aile boyunca süreklilik ister (yapılmadı); NRHO periyotla seçilir (Gateway: kameri ayın 2/9'u).
export const HALO_AZ = { 1: [2000, 26000], 2: [2000, 34000] };
// spec: { L: 1|2, Az (km) } ya da { nrho: true } → { L, south, Az, periodDays, rpKm (Ay'a en yakın), raKm, stability (ν), pts (dönen çerçeve, boyutsuz), closeKm (bir periyot sonra kapanma hatası) }
export function haloOf(spec) {
  let s;
  if (spec.nrho) s = HALO_PRESETS.NRHO92;
  else { const L = spec.L === 1 ? 1 : 2, [a, b] = HALO_AZ[L]; s = { L, south: L === 2, by: 'Az', value: Math.round(Math.min(b, Math.max(a, +spec.Az || 10000)) / 100) * 100 }; }
  const h = haloMember({ L: s.L, south: s.south, by: s.by, value: s.value });
  // Ay'a en yakın ve en uzak: her adımda, uzaklığın döndüğü adımda adımın içinde (stats.rpKm 800 örneğin en küçüğüdür; NRHO perilününü 28 km uzak bulur)
  const T = h.T, pts = [], ay = (q) => Math.hypot(q[0] - 1 + C.MU, q[1], q[2]), yon = (Y) => (Y[0] - 1 + C.MU) * Y[3] + Y[1] * Y[4] + Y[2] * Y[5];
  let last = -1, onceki = [0, Float64Array.from(h.X0)], rp = ay(h.X0), ra = rp;
  const r = C.integrate(onceki[1], 0, T, { hmax: T / 300, onStep: (t, Y) => {
    const [t0, Y0] = onceki, d = [ay(Y)]; onceki = [t, Y];
    if (yon(Y0) * yon(Y) < 0) d.push(ay(stepPos(Y0, Y, t - t0, stepTurn((s) => stepPos(Y0, Y, t - t0, s), ay, yon(Y0) < 0))));
    rp = Math.min(rp, ...d); ra = Math.max(ra, ...d);
    if (t - last >= T / 300 * 0.999) { pts.push([Y[0], Y[1], Y[2]]); last = t; }
  } });
  pts.unshift(h.X0.slice(0, 3));
  const closeKm = Math.hypot(r.Y[0] - h.X0[0], r.Y[1] - h.X0[1], r.Y[2] - h.X0[2]) * C.L_CR;
  return { L: s.L, south: s.south, nrho: !!spec.nrho, Az: h.stats.AzKm, periodDays: h.stats.periodDays, rpKm: rp * C.L_CR, raKm: ra * C.L_CR, stability: h.stability, pts, closeKm,
    preset: spec.nrho ? 'NRHO' : (s.L === 2 && s.value === 13000 ? 'L2' : s.L === 1 && s.value === 10000 ? 'L1' : null) };
}

// ---------------------------------------------------------------- düz dil
// deney sonucu → kart { kind: 'good'|'bad'|'info', title, detail }
// Dünya–Ay L4/L5'te hüküm yalnız modelin hükmüdür: Güneş'in çekimi eklenince (dairesel Güneş, 8 başlangıç evresi, hatasız araç) uzaklık bir yılda 23.000–115.000 km'ye
// çıkar, evrelerin çoğunda sınır 13–160 günde aşılır. Tümleme değişmez, bu yanında yazılır
export const gunesNotu = (run, sys) => (sys.id === 'em' && run.growthLin === 0 && !['in1', 'in2', 'out'].includes(run.outcome)
  ? "Güneş'in çekimi bu modelde yok. Gerçekte Güneş, L4 ve L5'teki aracı on binlerce kilometre salındırır; araç çoğu zaman haftalar ya da aylar içinde bu sınırı aşar." : '');
export function verdict(run, sys) {
  const where = run.id, near = yakinKm(run.nearKm), kararsiz = run.growthLin > 0;
  if (run.outcome === 'kept') return { kind: 'good', title: `${where} noktasında tutulur`, detail: `${fmtDays(run.tEnd)} boyunca ${nf(run.nYakis)} düzeltme yapıldı; araç noktadan en çok ${fmtKm(run.maxKm)} uzaklaştı. Yılda yaklaşık ${dvYazi(run.nYakis >= 10 ? run.dvYil : run.dvKuram)} hız değişimi gerekir.` };
  if (run.outcome === 'lost') return { kind: 'bad', title: `${where} noktasında tutulamaz`, detail: `${fmtDays(run.tEnd)} sonra noktadan ${fmtKm(near)} uzaklaştı: iki düzeltme arasında hata çok büyüyor. Daha sık düzelt ya da ölçüm hatasını küçült; en az yakıt isteyen aralık burada ${fmtDays(TUT_ORAN / run.growthLin)}.` };
  if (run.outcome === 'in1' || run.outcome === 'in2') return { kind: 'info', title: 'Araç cismin içinde başlar', detail: `${where} noktasından bu hatayla bırakılan araç daha başlangıçta yüzeyin altındadır. Daha küçük bir hata ya da (varsayımsal sistemde) başka bir kütle oranı gerekir.` };
  if (run.outcome === 'out') return { kind: 'info', title: 'Araç sistemin dışında başlar', detail: `Başlangıç hatası ${fmtKm(run.d0Km)}: iki cisim arasındaki uzaklığın katları. Daha küçük bir hata gerekir.` };
  if (run.outcome === 'hit1' || run.outcome === 'hit2') {
    const b = run.outcome === 'hit1' ? sys.p1.name : sys.p2.name;
    return { kind: 'bad', title: HIT_TITLE[b] || 'Cisme düşer', detail: `${where} noktasından ayrılan araç ${fmtDays(run.tEnd)} sonra yüzeye ulaştı.` };
  }
  if (run.outcome === 'escape') return { kind: 'bad', title: 'Sistemden kaçar', detail: `${where} noktasından ayrılan araç ${fmtDays(run.tEnd)} içinde iki cisimden de uzaklaştı.` };
  if (run.outcome === 'leave') {
    const title = `${where} noktasında kalmaz`;
    if (run.tLeave === 0) return { kind: 'bad', title, detail: `Başlangıç hatası ${fmtKm(run.d0Km)}, noktanın yakını sayılan ${fmtKm(near)} sınırından büyük: araç noktanın yakınında başlamaz.` };
    if (!kararsiz) return { kind: 'bad', title, detail: `${fmtDays(run.tLeave)} sonra noktadan ${fmtKm(near)} uzaklaştı. Nokta küçük hatalara karşı kararlıdır; bu hata onun için büyük.` };
    return { kind: 'bad', title, detail: `${fmtDays(run.tLeave)} sonra noktadan ${fmtKm(near)} uzaklaştı. Bu nokta kararsızdır: küçük bir hata üstel büyür; araç konumunu korumak için düzenli yakış yapmalıdır.` };
  }
  // kararsız noktada sınırın içinde kalmak yalnız sürenin kısalığındandır: hata büyümeye devam eder
  if (kararsiz) return { kind: 'info', title: `${where} noktasından henüz ayrılmadı`, detail: `${fmtDays(run.tEnd)} boyunca noktadan en çok ${fmtKm(run.maxKm)} uzaklaştı (sınır ${fmtKm(near)}). Bu nokta kararsızdır: hata her ${fmtDays(1 / run.growthLin)} içinde e ≈ 2,7 katına çıkar, daha uzun izlemede ayrılır.` };
  // kararlı noktada bir salınım bitmeden "kalır" denmez: Güneş–Dünya L4'te 1 m/s'lik hata 749.000 km sınırını 5.965. günde aşar, 10 yıllık izleme bunu görmez
  if (run.tEnd < run.salinimGun * 0.999) return { kind: 'info', title: `${where} noktasından henüz ayrılmadı`, detail: `${fmtDays(run.tEnd)} boyunca noktadan en çok ${fmtKm(run.maxKm)} uzaklaştı (sınır ${fmtKm(near)}). Nokta kararlıdır, ama en uzun salınım ${fmtDays(run.salinimGun)} sürer: bu izleme, aracın sınırın içinde kalacağını göstermez.` };
  return { kind: 'good', title: `${where} noktası çevresinde kalır`, detail: `${fmtDays(run.tEnd)} boyunca noktadan en çok ${fmtKm(run.maxKm)} uzaklaştı (sınır ${fmtKm(near)}).` };
}
// yakın sınırının yazımı: en çok bin km'ye, küçük sistemde iki anlamlı basamağa yuvarlanır
export const yakinKm = (km) => { const b = Math.min(1000, 10 ** (Math.floor(Math.log10(km)) - 1)); return Math.round(km / b) * b; };
const HIT_TITLE = { 'Dünya': "Dünya'ya düşer", 'Ay': "Ay'a düşer", 'Güneş': "Güneş'e düşer", 'Büyük cisim': 'Büyük cisme düşer', 'Küçük cisim': 'Küçük cisme düşer' };
const nf = (x, d = 0) => fmt(x, d);
// Jacobi sabitinin basamak sayısı: C(L1) ile C(L2) yazıda ayrılsın (Güneş–Dünya'da farkları 4·10⁻⁶, μ = 10⁻⁷'de 1,3·10⁻⁷); en az 4
export const cDigits = (pts) => Math.min(9, Math.max(4, Math.ceil(-Math.log10(pts[0].C - pts[1].C))));
// üstel yazım: 3,04·10⁻⁶ (panelin metinleriyle aynı biçim)
const UST = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const us10 = (x, d = 1) => fmtUs(x, d).replace(/e([+-])(\d+)$/, (_, i, n) => '·10' + (i === '-' ? '⁻' : '') + n.replace(/\d/g, (c) => UST[c]));
export const muText = (mu) => (mu >= 1e-3 ? nf(mu, 5) : us10(mu, 2));
export const kaymaText = (dC) => (dC < 1e-15 ? '< 10⁻¹⁵' : us10(dC));                    // çift duyarlığın altındaki kayma "0" değildir, ölçülemez
export const fmtKm = (km) => (km >= 999999.5 ? nf(km / 1e6, 2) + ' milyon km' : km >= 100 ? nf(Math.round(km)) + ' km' : km > 0 && km < 0.095 ? nf(km * 1000, km < 0.01 ? 1 : 0) + ' m' : nf(km, Number.isInteger(+km.toFixed(1)) ? 0 : 1) + ' km');
export const dvYazi = (v) => fmt(v, v < 0.1 ? 3 : v < 1 ? 2 : v < 100 ? 1 : 0) + ' m/s';
export const fmtDays = (d) => (d >= 730 ? nf(d / 365.25, 1) + ' yıl' : d >= 10 ? nf(d, 0) + ' gün' : nf(d, 1) + ' gün');

// ---------------------------------------------------------------- paylaşılabilir bağlantı
// Anahtarlar saptırmanın (labtext.js LINK_KEYS) ve Ay görevinin (aytext.js AY_LINK_KEYS) anahtarlarıyla çakışmaz (test_lagrange.js).
export const LG_LINK_KEYS = ['sistem', 'kutle', 'nokta', 'sapma', 'hata', 'yonu', 'sure', 'enerji', 'aile', 'genlik', 'duzeltme'];
export const DIRS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
// st: { sys, mu, point, drKm, dvMps, dir, days, tut, araGun, Cj, haloL ('1'|'2'|'nrho'), haloAz } → { anahtar: metin }
export function lgLinkFromState(st) {
  const o = { sistem: st.sys, nokta: st.point, sapma: String(st.drKm), hata: String(st.dvMps), yonu: st.dir, sure: String(st.days) };
  if (st.tut) o.duzeltme = String(st.araGun);
  if (st.sys === 'ozel') o.kutle = String(st.mu);
  if (Number.isFinite(st.Cj)) o.enerji = String(st.Cj);                     // tam duyarlık: Güneş–Dünya'da C(L1) − C(L2) ≈ 4·10⁻⁶, yuvarlanan C kapıların durumunu değiştirir
  if (st.haloL) { o.aile = st.haloL; if (st.haloL !== 'nrho') o.genlik = String(st.haloAz); }
  return o;
}
// deneyin sayı alanları: sınır dışı kırpılır; boş, sayı olmayan ya da eksi değer (sürede 0 da) geçersizdir → null
export const LG_SINIR = { drKm: { en: 1e6 }, dvMps: { en: 1000 }, days: { en: 3650, sifirYok: true }, araGun: { en: 365, az: 0.5, sifirYok: true } };
// ondalik: kullanıcının yazdığı alanda arayüz dilinin ondalık ayracı (binlik kuralı uygulanır); bağlantıda verilmez, orada sayı String(x) ile yazılmıştır ("1.125" bir tam sekizde birdir)
export function lgAlan(k, ham, ondalik = null) {
  const s = String(ham ?? '').trim(), o = sayiOku(s, ondalik || (s.includes(',') ? ',' : '.')), v = o ? o.v : NaN, S = LG_SINIR[k];
  return !Number.isFinite(v) || v < 0 || (S.sifirYok && v === 0) ? null : Math.max(S.az || 0, Math.min(S.en, v));
}
const numOf = (s) => (s != null && s !== '' && Number.isFinite(+s) ? +s : null);
// q: URLSearchParams → durum ya da null (anahtar yoksa); bozuk değerler atılır, sınırlar kırpılır
export function lgStateFromLink(q) {
  if (!LG_LINK_KEYS.some((k) => q.has(k))) return null;
  const st = {};
  const s = q.get('sistem'); if (s === 'em' || s === 'se' || s === 'ozel') st.sys = s;
  const mu = numOf(q.get('kutle')); if (mu != null && mu > 0) st.mu = Math.min(MU_MAX, Math.max(MU_MIN, mu));
  const p = q.get('nokta'); if (/^L[1-5]$/.test(p || '')) st.point = p;
  for (const [ad, k] of [['sapma', 'drKm'], ['hata', 'dvMps'], ['sure', 'days']]) { const v = lgAlan(k, q.get(ad)); if (v != null) st[k] = v; }
  const ara = lgAlan('araGun', q.get('duzeltme')); if (ara != null) { st.tut = true; st.araGun = ara; }
  const d = q.get('yonu'); if (Object.hasOwn(DIRS, d || '')) st.dir = d;
  const c = numOf(q.get('enerji')); if (c != null) st.Cj = c;
  const a = q.get('aile'); if (a === '1' || a === '2' || a === 'nrho') st.haloL = a;
  const az = numOf(q.get('genlik')); if (az != null && az > 0) st.haloAz = Math.min(HALO_AZ[2][1], Math.max(HALO_AZ[1][0], Math.round(az / 1000) * 1000));      // kaydırıcının adımı (1.000 km): yazılan genlik hesaplananla aynı olsun
  return st;
}
