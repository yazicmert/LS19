// İspat betiklerinin ortak parçaları: seçenekler, sonuç tablosu, JPL verisi, bağımsız tümleyici, bağımsız Ay çekimi, çok çekirdek.
// Buradaki fizik bilerek sitenin kodundan AYRI yazılmıştır; sitenin modülleri (../web/js) yalnız sınanan taraf olarak betiklerde kullanılır.
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { GRGM } from '../web/js/moongrav_data.js';                              // GRAIL katsayı tablosu (veri; hesap değil)

// ---------------------------------------------------------------- seçenekler ve tablo
export const uzun = process.argv.includes('--uzun'), hizli = process.argv.includes('--hizli');
export const sec = (h, n, u) => (hizli ? h : uzun ? u : n);                    // --hizli / varsayılan / --uzun değeri
export const say = (x, n = 2) => (Math.abs(x) >= 1e-3 && Math.abs(x) < 1e6) || x === 0 ? x.toFixed(n).replace('.', ',') : x.toExponential(1).replace('.', ',');
const t0 = performance.now();
let satirlar = [];
export function baslik(ad, iddia, yontem) { console.log(`\n${ad}\n${'='.repeat(ad.length)}\nİddia : ${iddia}\nYöntem: ${yontem}\n`); }
export const satir = (ne, olculen, sinir, uygun) => satirlar.push([ne, olculen, sinir, uygun ? 'UYGUN' : 'UYMUYOR']);
// tabloyu basar; uymayan satır varsa süreç 1 koduyla biter
export function bitir() {
  const hepsi = [['Sınanan', 'Ölçülen', 'Kabul sınırı', 'Sonuç'], ...satirlar], w = [0, 1, 2, 3].map((k) => Math.max(...hepsi.map((s) => s[k].length)));
  const yaz = (s) => console.log('| ' + s.map((x, k) => x.padEnd(w[k])).join(' | ') + ' |');
  yaz(hepsi[0]); console.log('|' + w.map((n) => '-'.repeat(n + 2)).join('|') + '|'); satirlar.forEach(yaz);
  const kotu = satirlar.filter((s) => s[3] !== 'UYGUN').length;
  console.log(`\n${kotu ? `UYMUYOR: ${kotu} satır sınırın dışında` : 'TAMAM: hepsi sınırın içinde'} (${say((performance.now() - t0) / 1000, 0)} sn)`);
  process.exitCode = kotu ? 1 : 0; satirlar = [];
}

// ---------------------------------------------------------------- JPL verisi
const VERI = new URL('../web/data/', import.meta.url), oku = (f) => { const b = fs.readFileSync(new URL(f, VERI)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
export const json = (f) => JSON.parse(fs.readFileSync(new URL(f, VERI)));
export function jpl() {
  if (!fs.existsSync(new URL('de440s.bsp', VERI)) || !fs.existsSync(new URL('moon_pa_de440_200625.bpc', VERI))) {
    console.error('JPL verisi yok. Önce depo klasöründe şunu çalıştırın (44 MB indirir):\n\n  node tools/varliklar.mjs indir --grup cekirdek\n'); process.exit(1);
  }
  return { spk: oku('de440s.bsp'), pck: oku('moon_pa_de440_200625.bpc'), eo: json('earth_orient.json') };
}

// ---------------------------------------------------------------- vektör
export const topla = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const boy = (a) => Math.hypot(a[0], a[1], a[2]);
export const ic = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const carp = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------------------------------------------------------------- bağımsız tümleyici
// Gragg–Bulirsch–Stoer dış kestirimi (Hairer, Nørsett, Wanner, "Solving ODEs I", §II.9): değiştirilmiş orta nokta kuralı n = 2, 4, … 16 alt adımla,
// h²'ye göre dış kestirim → 16. mertebe. Sitenin tümleyicisi (Dormand–Prince 5(4)) ile ortak hiçbir yanı yoktur.
const N = [2, 4, 6, 8, 10, 12, 14, 16];
function gbsAdim(f, t, y, h) {
  const n = y.length, T = [], f0 = f(t, y);
  for (let j = 0; j < N.length; j++) {
    const m = N[j], g = h / m; let a = y, b = y.map((v, i) => v + g * f0[i]);
    for (let k = 1; k < m; k++) { const d = f(t + k * g, b), c = new Array(n); for (let i = 0; i < n; i++) c[i] = a[i] + 2 * g * d[i]; a = b; b = c; }
    const d = f(t + h, b); let sat = new Array(n); for (let i = 0; i < n; i++) sat[i] = 0.5 * (a[i] + b[i] + g * d[i]);
    const yeni = [sat];
    for (let k = 1; k <= j; k++) { const q = 1 / ((N[j] / N[j - k]) ** 2 - 1), o = T[k - 1]; sat = sat.map((v, i) => v + (v - o[i]) * q); yeni.push(sat); }
    T.splice(0, T.length, ...yeni);
  }
  return [T[7], T[6]];
}
// f(t, y) → türev; olcek(i): i. bileşenin hata birimi (km ya da km/s); dur(t, y) doğruysa biter. Dönüş { t, y, adim }
export function gbs(f, y0, ta, tb, { tol = 1e-12, olcek = () => 1, h = (tb - ta) / 100, hmax = Infinity, her = null } = {}) {
  let t = ta, y = [...y0], adim = 0;
  while ((tb - t) * Math.sign(tb - ta) > 1e-9 * Math.abs(h)) {
    h = Math.sign(tb - ta) * Math.min(Math.abs(h), Math.abs(tb - t), hmax);
    const [u, v] = gbsAdim(f, t, y, h); let e = 0;
    for (let i = 0; i < u.length; i++) e = Math.max(e, Math.abs(u[i] - v[i]) / (tol * olcek(i)));
    if (e <= 1) { t += h; y = u; adim++; if (her && her(t, y)) break; }
    h *= Math.min(3, Math.max(0.2, 0.9 * Math.max(e, 1e-12) ** (-1 / 15)));
  }
  return { t, y, adim };
}

// ---------------------------------------------------------------- bağımsız Ay çekimi
// Tam normalleştirilmiş Legendre işlevleriyle küresel koordinatlarda gradyan (Heiskanen ve Moritz 1967, "Physical Geodesy", §2). Site aynı alanı
// Cunningham V/W özyinelemesiyle Kartezyen hesaplar (moongrav.js). p: Ay'a bağlı (PA) eksenlerde km; dönüş km/s², merkez çekim dahil
const kN = (n, m) => n * (n + 1) / 2 + m, EN = 100, an = new Float64Array(kN(EN, EN) + 1), bn = new Float64Array(kN(EN, EN) + 1), P = new Float64Array(kN(EN, EN) + 1);
for (let n = 1; n <= EN; n++) for (let m = 0; m < n; m++) {
  an[kN(n, m)] = Math.sqrt((2 * n - 1) * (2 * n + 1) / ((n - m) * (n + m)));
  bn[kN(n, m)] = n - m > 1 ? Math.sqrt((2 * n + 1) * (n + m - 1) * (n - m - 1) / ((n - m) * (n + m) * (2 * n - 3))) : 0;
}
export function ayCekimi(p, mu, derece) {
  const r = boy(p), s = p[2] / r, c = Math.hypot(p[0], p[1]) / r, cl = p[0] / (r * c), sl = p[1] / (r * c), q = GRGM.R / r;
  P[0] = 1;
  for (let m = 1; m <= derece; m++) P[kN(m, m)] = (m === 1 ? Math.sqrt(3) : Math.sqrt((2 * m + 1) / (2 * m))) * c * P[kN(m - 1, m - 1)];
  let gr = 1, gf = 0, gl = 0, qn = q;                                          // yarıçap, enlem, boylam türevleri (μ/r² biriminde)
  for (let n = 1; n <= derece; n++) {
    for (let m = 0; m < n; m++) P[kN(n, m)] = an[kN(n, m)] * s * P[kN(n - 1, m)] - (n - m > 1 ? bn[kN(n, m)] * P[kN(n - 2, m)] : 0);
    if (n < 2) continue;
    qn *= q; let cm = 1, sm = 0, A = 0, B = 0, D = 0;
    for (let m = 0; m <= n; m++) {
      const k = kN(n, m), C = GRGM.C[k], S = GRGM.S[k], w = C * cm + S * sm, pp = P[k];
      const dp = m < n ? (Math.sqrt((n - m) * (n + m) * (2 * n + 1) / (2 * n - 1)) * P[kN(n - 1, m)] - n * s * pp) / c : -n * s * pp / c;   // dP/dφ
      A += w * pp; B += w * dp; D += m * (S * cm - C * sm) * pp;
      const x = cm * cl - sm * sl; sm = sm * cl + cm * sl; cm = x;
    }
    gr += (n + 1) * qn * A; gf += qn * B; gl += qn * D;
  }
  const g = mu / (r * r), R = -g * gr, F = g * gf, L = g * gl / c;
  return [(R * c - F * s) * cl - L * sl, (R * c - F * s) * sl + L * cl, R * s + F * c];
}
// 3-1-3 Euler açılarından (φ, θ, ψ) ICRF vektörünü Ay eksenlerine çevirir; ters: Ay eksenlerinden ICRF'ye
export function ayDonus([f, h, p]) {
  const a = Math.cos(f), b = Math.sin(f), c = Math.cos(h), d = Math.sin(h), e = Math.cos(p), g = Math.sin(p);
  const M = [[a * e - b * c * g, b * e + a * c * g, d * g], [-a * g - b * c * e, -b * g + a * c * e, d * e], [b * d, -a * d, c]];
  return { duz: (v) => M.map((s) => ic(s, v)), ters: (v) => [0, 1, 2].map((k) => M[0][k] * v[0] + M[1][k] * v[1] + M[2][k] * v[2]) };
}

// ---------------------------------------------------------------- çok çekirdek
// dosya: işçi olarak da çalışan betik (import.meta.url); isler: ayrı ayrı yollanan işler; ek: her işçiye bir kez verilen veri. Sonuçlar iş sırasıyla döner.
// Çekirdek sayısı LS19_CEKIRDEK ile sınırlanabilir (varsayılan: hepsi)
export const cekirdek = Math.max(1, +process.env.LS19_CEKIRDEK || os.availableParallelism());
export async function paylas(dosya, isler, ek = null) {
  const sonuc = new Array(isler.length); let sira = 0, biten = 0;
  const ilerle = () => { if (process.stderr.isTTY) process.stderr.write(`\r${biten}/${isler.length} `); };
  await Promise.all(Array.from({ length: Math.min(cekirdek, isler.length) }, () => new Promise((tamam, hata) => {
    const w = new Worker(fileURLToPath(dosya), { workerData: { ek }, argv: process.argv.slice(2) });
    let k = -1; const ver = () => { if (sira >= isler.length) { w.terminate(); tamam(); return; } k = sira++; w.postMessage(isler[k]); };
    w.on('message', (m) => { sonuc[k] = m; biten++; ilerle(); ver(); }); w.on('error', hata); ver();
  })));
  if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');
  return sonuc;
}
