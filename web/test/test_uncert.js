// Saptırma belirsizliği (uncert.js): kovaryans ayrıştırma, öğe dönüşümleri, B-düzlemine doğrusal taşıma ↔ örneklenmiş yörüngelerin tam tümlemesi,
// çarpma olasılıkları ve kütle/β belirsizlik modeli.
import fs from 'fs';
import * as D from '../js/deflect.js';
import * as U from '../js/uncert.js';

let ok = true;
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); ok = ok && !!c; };
const ab = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const eng = new D.DeflectEngine(ab(new URL('../data/de440s.bsp', import.meta.url)));
const j = JSON.parse(fs.readFileSync(new URL('./fixtures/sbdb_99942.json', import.meta.url)));
eng.ng = D.ngFromSbdb(j.orbit.model_pars);
// tohumlu normal dağılım (mulberry32 + Box–Muller): bağımsız örnekleme denetimleri için
function rng(seed) {
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { normal: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) };
}

// ---------------------------------------------------------------- 1. tohumlu normal dağılım
{
  const R = rng(7); let s = 0, s2 = 0; const N = 20000;
  for (let k = 0; k < N; k++) { const x = R.normal(); s += x; s2 += x * x; }
  const R2 = rng(7);
  check(Math.abs(s / N) < 0.02 && Math.abs(s2 / N - 1) < 0.03 && R2.normal() === rng(7).normal(), 'rng: ortalama 0, varyans 1, aynı tohum aynı dizi');
}

// ---------------------------------------------------------------- 2. kütle ve β belirsizliği
check(Math.abs(U.massSigma({ GM: 2, GMsig: 0.2 }) - 0.1) < 1e-12, 'ölçülmüş GM: σ = GMσ/GM');
check(Math.abs(U.massSigma({ D: 0.34, Dsig: 0.04, Dmeasured: true }) - Math.hypot(3 * 0.04 / 0.34, 0.3)) < 1e-12, 'ölçülmüş çap (Apophis 0,34 ± 0,04 km) + tahmini yoğunluk');
check(Math.abs(U.massSigma({}) - Math.hypot(1.05, 0.3)) < 1e-12 && U.massSigma({ rhoMeasured: true, Dmeasured: true }) < U.massSigma({}), 'mutlak parlaklıktan çap: kütle belirsizliği en büyük');
check(Math.abs(U.dvSigma('kinetic', 0.3) - Math.hypot(0.3, 0.25)) < 1e-12 && U.dvSigma('thrust', 0.3) === 0.3, 'Δv belirsizliği: kinetikte β da katılır');
check(U.dvSigma('tractor', 1.1, 0.25, 0.35) === 0.7 && U.diamSigma({ Dmeasured: true, D: 0.34, Dsig: 0.04 }) === 0.04 / 0.34, 'çekim traktörü: Δv ∝ 1/R², kütleden bağımsız (σ = 2·σ_D)');

// ---------------------------------------------------------------- 3. çarpma olasılığı
{
  const base = { n0: [0, 0], shift: [10000, 0], bE: 10000, sDv: 0.3, SB: null }, m = U.carpmaOlasiligi(base);
  check(m.pImpact0 === 1 && Math.abs(m.pImpact - 0.5) < 1e-6, 'kayma = yakalama yarıçapı, Δv belirsiz → kurtulma olasılığı %50');
  const m2 = U.carpmaOlasiligi({ ...base, shift: [10000 * U.dvForConfidence(1, 0.3, 1), 0] });
  check(Math.abs(1 - m2.pImpact - 0.841345) < 1e-5, '%84 güven için gereken Δv çarpanı exp(σ): ' + (1 - m2.pImpact).toFixed(5));
  const m3 = U.carpmaOlasiligi({ ...base, sDv: 0, shift: [3000, 4000], n0: [20000, 0] });
  check(m3.pImpact0 === 0 && m3.pImpact === 0 && m3.kQ.every((k) => k === 1), 'belirsizlik yoksa sonuç kesin');
  check(Math.abs(U.daireOlasiligi([0, 0], [[1, 0], [0, 1]], 1) - (1 - Math.exp(-0.5))) < 1e-5, 'yörünge hatası: 2B normal, 1σ dairesinin içi %39,35 (kapalı biçim)');
  const s = 5e6, a = 1.5e7, tail = U.daireOlasiligi([0, a], [[1, 0], [0, s * s]], 1e4), an = 2e4 / (s * Math.sqrt(2 * Math.PI)) * Math.exp(-a * a / 2 / s / s);
  check(Math.abs(tail / an - 1) < 1e-3, `Sentry ölçeğinde küçük olasılık sıfıra yuvarlanmaz: ${tail.toExponential(3)} (kapalı biçim ${an.toExponential(3)})`);
  // bağımsız örnekleme: eğik elips + belirsiz kayma
  const o = { n0: [2e4, -5e3], shift: [1e3, 8e3], bE: 13773, sDv: 0.4, SB: [[9e7, 4e7], [4e7, 6e7]] }, r = U.carpmaOlasiligi(o), R = rng(5), N = 200000, l = Math.sqrt(9e7), c = 4e7 / l, q = Math.sqrt(6e7 - c * c); let h0 = 0, h1 = 0;
  for (let k = 0; k < N; k++) { const z = R.normal(), x = o.n0[0] + l * z, y = o.n0[1] + c * z + q * R.normal(), kk = Math.exp(0.4 * R.normal()); if (Math.hypot(x, y) < o.bE) h0++; if (Math.hypot(x + kk * 1e3, y + kk * 8e3) < o.bE) h1++; }
  check(Math.abs(r.pImpact0 - h0 / N) < 0.003 && Math.abs(r.pImpact - h1 / N) < 0.003, `sayısal tümlev ↔ 200.000 örnek: ${r.pImpact0.toFixed(4)} / ${(h0 / N).toFixed(4)}, itkili ${r.pImpact.toFixed(4)} / ${(h1 / N).toFixed(4)}`);
  const e = U.ellipse([[4, 0], [0, 1]]), e2 = U.ellipse([[2.5, 1.5], [1.5, 2.5]]);
  check(Math.abs(e.s1 - 2) < 1e-12 && Math.abs(e.s2 - 1) < 1e-12 && Math.abs(e.ang) < 1e-12 && Math.abs(e2.s1 - 2) < 1e-12 && Math.abs(e2.ang - Math.PI / 4) < 1e-12, 'kovaryans elipsi: yarı eksenler ve açı');
}

// ---------------------------------------------------------------- 4. JPL kovaryansı → B-düzlemi
// Depodaki JPL yanıtı kovaryans içermez (cov=mat sonradan eklendi); biçim JPL SBDB API belgesine göre kurulur (labels, data, epoch):
// kovaryans yörüngeyle aynı devirde, öğeler yörüngeden. Varyanslar çözüm 220'nin ölçeğinde seçildi (B-düzleminde birkaç km).
const sig = [3e-9, 1e-9, 2e-6, 3e-7, 4e-7, 2e-7], labels = ['e', 'q', 'tp', 'node', 'peri', 'i', 'A1', 'A2'];
const rho01 = 0.6;                                                            // e–q ilişkisi (gerçek çözümlerde güçlüdür)
const data = labels.map((_, r) => labels.map((__, c) => (r < 6 && c < 6 ? (r === c ? sig[r] ** 2 : (r + c === 1 ? rho01 * sig[0] * sig[1] : 0)) : r === c ? 1e-30 : 0)));
const cov = U.covFromSbdb({ ...j.orbit, covariance: { epoch: j.orbit.epoch, labels, data } });
check(cov && cov.C.length === 6 && Math.abs(cov.C[0][1] - rho01 * sig[0] * sig[1]) < 1e-30 && cov.epoch === +j.orbit.epoch, 'kovaryans ayrıştırma: 6×6 blok (A1, A2 atılır), öğeler yörüngeden');
const lower = data.map((row, r) => row.slice(0, r + 1));
const covL = U.covFromSbdb({ ...j.orbit, covariance: { epoch: j.orbit.epoch, labels, data: lower } });
check(covL && covL.C.every((row, a) => row.every((x, b) => x === cov.C[a][b])), 'alt üçgen biçimi de okunur');
check(U.covFromSbdb({ ...j.orbit, covariance: { epoch: 2459215.5, labels, data } }) === null && U.covFromSbdb(j.orbit) === null, 'farklı devirde öğesiz kovaryans ya da kovaryanssız yanıt: null');

const el0 = {}; for (const x of j.orbit.elements) el0[x.name] = +x.value;
const kep = U.cometaryToKepler(cov.el, cov.epoch);
check(Math.abs(kep.a - el0.a) < 1e-12 && Math.abs(((kep.ma - el0.ma + 540) % 360) - 180) < 1e-7, 'kuyrukluyıldız öğeleri (q, tp) → a, ortalama anomali: SBDB ile aynı');

const et0 = D.etFromJd(cov.epoch), helio = (e) => D.keplerHelio(U.cometaryToKepler(e, cov.epoch), et0);
const ssb = (e) => { const [r, v] = helio(e), [ps, vs] = eng.sun(et0); return [r[0] + ps[0], r[1] + ps[1], r[2] + ps[2], v[0] + vs[0], v[1] + vs[1], v[2] + vs[2]]; };
const y0 = ssb(cov.el), etEnd = D.etFromJd(2462250.5);
const ca = eng.scan(et0, y0, etEnd, { maxDist: 0.01 * D.AU }).list[0];
const { b0, J } = eng.bplanePartials(ca), Phi = eng.stm(et0, y0, ca.et)[0].Phi;
const SB = U.bplaneCov(J, Phi, U.stateJacobian(cov.el, helio), cov.C), E = U.ellipse(SB);
console.log(`  doğrusal: σ1 ${E.s1.toFixed(2)} km, σ2 ${E.s2.toFixed(2)} km, açı ${(E.ang * 180 / Math.PI).toFixed(1)}°`);
// örneklenmiş öğeler (Cholesky) → tam tümleme → B-düzlemi
const L = (() => { const n = 6, A = cov.C, M = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let k = 0; k <= i; k++) { let s = A[i][k]; for (let p = 0; p < k; p++) s -= M[i][p] * M[k][p]; M[i][k] = i === k ? Math.sqrt(s) : s / M[k][k]; } return M; })();
const R = rng(11), keys = ['e', 'q', 'tp', 'om', 'w', 'i'], pts = [];
for (let k = 0; k < 150; k++) {
  const z = keys.map(() => R.normal()), el = { ...cov.el };
  keys.forEach((kk, i) => { let d = 0; for (let p = 0; p <= i; p++) d += L[i][p] * z[p]; el[kk] += d; });
  const c2 = eng.scan(ca.et - 20 * 86400, eng.integrate(et0, ssb(el), ca.et - 20 * 86400).y, ca.et + 5 * 86400, { maxDist: 0.01 * D.AU }).list[0];
  const b = eng.bplaneAt(c2), B = [b.xi * b.xh[0] + b.zeta * b.zh[0], b.xi * b.xh[1] + b.zeta * b.zh[1], b.xi * b.xh[2] + b.zeta * b.zh[2]];
  pts.push([B[0] * b0.xh[0] + B[1] * b0.xh[1] + B[2] * b0.xh[2] - b0.xi, B[0] * b0.zh[0] + B[1] * b0.zh[1] + B[2] * b0.zh[2] - b0.zeta]);
}
const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, mz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
const Sx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0) / (pts.length - 1), Sz = pts.reduce((s, p) => s + (p[1] - mz) ** 2, 0) / (pts.length - 1);
const Sxz = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - mz), 0) / (pts.length - 1), EN = U.ellipse([[Sx, Sxz], [Sxz, Sz]]);
console.log(`  örneklem (150 tam tümleme): σ1 ${EN.s1.toFixed(2)} km, σ2 ${EN.s2.toFixed(2)} km, açı ${(EN.ang * 180 / Math.PI).toFixed(1)}°`);
const dAng = Math.abs(((E.ang - EN.ang) * 180 / Math.PI + 270) % 180 - 90);
check(Math.abs(EN.s1 / E.s1 - 1) < 0.15 && dAng < 5 && Math.hypot(mx, mz) < 0.3 * E.s1, 'doğrusal taşıma (J·Φ·Jx) örneklenmiş yörüngelerin tam tümlemesiyle uyumlu (büyük eksen %15, açı 5° içinde)');
check(E.s1 > 0.1 && E.s1 < 1000, 'Apophis 2029 B-düzlemi belirsizliği km düzeyinde: ' + E.s1.toFixed(2) + ' km');

// ---------------------------------------------------------------- 5. GERÇEK JPL kovaryansı (çözüm 220, cov=mat yanıtı: fixtures/sbdb_99942_cov.json)
// Ölçütler koşturmadan önce sabitlendi: birim denetimi < 200 km; 2029 mesafe belirsizliği (A1, A2 dahil 8×8) JPL CAD 3σ aralığından türetilen
// 1σ = (dist_max − dist_min)/6 değerinin %25 içinde. 6×6 (yalnız öğeler) ile oranı rapor edilir (ölçüm: 6×6 16 kat fazla → A1/A2 taşınır).
const TOL_UNITS_KM = 200, TOL_SIGMA = 0.25;
{
  const jc = JSON.parse(fs.readFileSync(new URL('./fixtures/sbdb_99942_cov.json', import.meta.url))), cv = U.covFromSbdb(jc.orbit), C8 = U.covFromSbdb(jc.orbit, { full: true });
  check(cv && cv.epoch === 2459215.5 && Math.abs(cv.el.tp - 2459101.039422462638) < 1e-9 && Math.abs(cv.el.om - 204.0389272089208) < 1e-12, 'gerçek yanıt: kovaryans devri 2021-01-01, öğeler covariance.elements\'tan (node → om, peri → w)');
  check(C8 && C8.C.length === 8 && C8.labels.join() === 'e,q,tp,om,w,i,A1,A2' && Math.abs(Math.sqrt(C8.C[7][7]) - 1.859e-16) < 1e-19, 'tam 8×8 (A1, A2 dahil) okunur');
  const ng = D.ngFromSbdb(jc.orbit.model_pars); eng.ng = ng;
  // birim denetimi: 2021 kovaryans öğeleri → 2026 yörünge devri; yörünge çözümünün kendi öğeleriyle Kartezyen konum karşılaştırması
  const etC = D.etFromJd(cv.epoch), helio = (e) => D.keplerHelio(U.cometaryToKepler(e, cv.epoch), etC);
  const ssbAt = (et, rv) => { const [ps, vs] = eng.sun(et); return [rv[0][0] + ps[0], rv[0][1] + ps[1], rv[0][2] + ps[2], rv[1][0] + vs[0], rv[1][1] + vs[1], rv[1][2] + vs[2]]; };
  const yC = ssbAt(etC, helio(cv.el)), etO = D.etFromJd(+jc.orbit.epoch), oel = {}; for (const x of jc.orbit.elements) oel[x.name] = +x.value;
  const yO = ssbAt(etO, D.keplerHelio({ a: oel.a, e: oel.e, i: oel.i, om: oel.om, w: oel.w, ma: oel.ma, epoch: +jc.orbit.epoch }, etO)), yP = eng.integrate(etC, yC, etO).y;
  const dpos = Math.hypot(yP[0] - yO[0], yP[1] - yO[1], yP[2] - yO[2]);
  console.log(`  birim denetimi: 2021 → 2026 taşıma ile 2026 çözümü arasındaki konum farkı ${dpos.toFixed(1)} km`);
  check(dpos < TOL_UNITS_KM, `kovaryans öğeleri ve birimleri doğru (fark < ${TOL_UNITS_KM} km; derece/radyan ya da tp hatası 10⁴–10⁶ km olurdu)`);
  // 2029 yakın geçişi: Φ(CA, 2021) ve A1/A2 duyarlılıkları (merkezî fark, ±1σ)
  const ca = eng.scan(etC, yC, D.etFromJd(2462300), { maxDist: 0.01 * D.AU }).list.find((c) => Math.abs(D.jdFromEt(c.et) - 2462240.4) < 1);
  const { b0, J } = eng.bplanePartials(ca), Phi = eng.stm(etC, yC, ca.et)[0].Phi, Jx = U.stateJacobian(cv.el, helio);
  const dA = U.nongravSens(eng, etC, yC, ca.et, C8.labels, C8.C);                 // worker'ın kullandığı işlev
  const S6 = U.bplaneCov(J, Phi, Jx, cv.C), S8 = U.bplaneCov8(J, Phi, Jx, dA, C8.C);
  // B-düzlemi → en yakın geçiş mesafesi: σ_rp = (drp/db)·√(ûᵀ Σ_B û), û = B/|B|, drp/db = x/√(1+x²), x = b·v∞²/μ
  const u = [b0.xi / b0.b, b0.zeta / b0.b], x = b0.b * b0.vinf ** 2 / 398600.435507, slope = x / Math.sqrt(1 + x * x);
  const sig = (S) => slope * Math.sqrt(u[0] * (S[0][0] * u[0] + S[0][1] * u[1]) + u[1] * (S[1][0] * u[0] + S[1][1] * u[1]));
  const cad = JSON.parse(fs.readFileSync(new URL('./fixtures/sbdb_99942.json', import.meta.url))).ca_data.find((c) => c.cd.startsWith('2029-Apr-13'));
  const jpl = (+cad.dist_max - +cad.dist_min) * D.AU / 6, s6 = sig(S6), s8 = sig(S8);
  console.log(`  2029 mesafe belirsizliği (1σ): JPL ${jpl.toFixed(3)} km · motor 8×8 ${s8.toFixed(3)} km · 6×6 ${s6.toFixed(3)} km (oran 6×6/8×8 ${(s6 / s8).toFixed(3)}; drp/db ${slope.toFixed(3)})`);
  console.log(`  B-düzlemi elipsi 8×8: ${U.ellipse(S8).s1.toFixed(2)} × ${U.ellipse(S8).s2.toFixed(3)} km`);
  check(Math.abs(s8 / jpl - 1) < TOL_SIGMA, `2029 yakın geçiş mesafesinin belirsizliği JPL CAD ile %${TOL_SIGMA * 100} içinde (A1, A2 dahil)`);
  // bulgu: A1 öğelerle güçlü ilişkili; yalnız öğelerle (6×6) taşımak belirsizliği ~16 kat abartır. Worker bu yüzden 8×8 kullanır (deflectwork.js).
  check(s6 / s8 > 5, `A1/A2 atılırsa belirsizlik ${(s6 / s8).toFixed(1)} kat abartılır: worker tam (8×8) kovaryansı kullanmalı`);
  check(/bplaneCov8\(J, PhiC/.test(['work', 'run'].map((ad) => fs.readFileSync(new URL(`../js/deflect${ad}.js`, import.meta.url), 'utf8')).join('\n')) && /full: !!ng/.test(fs.readFileSync(new URL('../js/deflectui.js', import.meta.url), 'utf8')), 'worker A1/A2 duyarlılığını taşır, arayüz tam kovaryansı ister');
}

console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
