// Alet yüzeylerinin desenleri: her biri kenarları birbirine eklenen BOY×BOY karo, kodla üretilir (indirilen resim yok). Tarayıcı gerektirmez.
// Karo RGBA: R, G yüzey eğimi (128 = düz), B açıklık (128 = değişmez), A pürüzlülük (128 = değişmez). Kullanan: malzeme.js, model3b/cizer.js. Sınama: test_alet3b.mjs.
export const BOY = 256;
const { floor, abs, min, max, hypot, sin, sqrt, PI } = Math, mod = (a, n) => ((a % n) + n) % n, ara = (a, b, t) => a + (b - a) * t, basamak = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const zar = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// a×b gözlü, karoda dönen yumuşak gürültü (0–1)
const pus = (u, v, a, b, s) => { const x = u * a, y = v * b, i = floor(x), j = floor(y), p = basamak(0, 1, x - i), q = basamak(0, 1, y - j), z = (k, l) => zar(mod(i + k, a), mod(j + l, b), s); return ara(ara(z(0, 0), z(1, 0), p), ara(z(0, 1), z(1, 1), p), q); };
// n×n gözde birer rastgele nokta: ikinci ile birinci yakın noktanın uzaklık farkı; buruşuk folyonun düz yüzlü kırıkları
const kirik = (u, v, n, s) => {
  const x = u * n, y = v * n, i = floor(x), j = floor(y); let a = 9, b = 9;
  for (let k = -1; k < 2; k++) for (let l = -1; l < 2; l++) { const p = mod(i + k, n), q = mod(j + l, n), d = (i + k + zar(p, q, s) - x) ** 2 + (j + l + zar(p, q, s + 1) - y) ** 2; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(b) - sqrt(a);
};
// her desen: (u, v) → [yükseklik, açıklık, pürüzlülük], 0–1 (açıklık ve pürüzlülüğün yalnız ortalamadan farkı kullanılır)
export const DESEN = {
  folyo: (u, v) => { const a = kirik(u, v, 5, 1), b = kirik(u, v, 13, 5); return [a * 0.7 + b * 0.22, 0.42 + 0.2 * a, 0.35 + 0.3 * pus(u, v, 6, 6, 9)]; },                          // buruşuk çok katlı yalıtım
  islenmis: (u, v) => { const a = pus(u, v, 5, 128, 11), b = pus(u, v, 3, 100, 12); return [0.025 * a + 0.02 * b, 0.25 * a + 0.22 * b, 0.35 * b]; },                               // işlenmiş metal: takım izleri
  kum: (u, v) => { const a = pus(u, v, 96, 96, 21), b = pus(u, v, 7, 7, 22); return [0.5 + 0.035 * a, 0.4 + 0.12 * a + 0.08 * b, 0.4 + 0.2 * b]; },                               // boya, eloksal, seramik: ince tane
  karbon: (u, v) => {                                                                                                                                                             // 2×2 dimi karbon dokuma
    const x = u * 24, y = v * 24, i = floor(x), j = floor(y), cozgu = mod(i + j, 4) < 2, t = cozgu ? x - i : y - j, l = cozgu ? v * 192 : u * 192;
    return [0.5 + 0.09 * sin(PI * t), (cozgu ? 0.62 : 0.3) + 0.1 * sin(2 * PI * l) * sin(PI * t), cozgu ? 0.4 : 0.6];
  },
  piksel: (u, v) => { const x = mod(u * 32, 1), y = mod(v * 32, 1), c = min(x, 1 - x) < 0.1, r = min(y, 1 - y) < 0.1; return [c || r ? 0.48 : 0.5, c ? 0.85 : r ? 0.68 : 0.4, c || r ? 0.65 : 0.45]; },     // algılayıcı: satır ve sütunlar
  elek: (u, v) => { const x = mod(u * 40, 1) - 0.5, y = mod(v * 40, 1) - 0.5, d = basamak(0.3, 0.42, max(abs(x), abs(y))); return [0.4 + 0.1 * d, 0.1 + 0.55 * d, 0.5]; },        // kare gözlü ızgara, kapakçıklar
  kanal: (u, v) => { const n = 28, y = v * n, j = floor(y), x = mod(u * n + (j % 2) / 2, 1) - 0.5, d = basamak(0.28, 0.4, hypot(x, y - j - 0.5)); return [0.4 + 0.1 * d, 0.12 + 0.55 * d, 0.5]; },     // mikrokanal plakanın delikleri
  cubuk: (u, v) => { const d = basamak(0.2, 0.32, abs(mod(u * 48, 1) - 0.5)); return [0.42 + 0.08 * d, 0.2 + 0.5 * d, 0.45]; },                                                   // kırınım ağının koşut çubukları
  jel: (u, v) => { const a = pus(u, v, 4, 4, 31), b = pus(u, v, 11, 11, 32); return [0.5 + 0.05 * a + 0.02 * b, 0.32 + 0.24 * a + 0.12 * b, 0.4 + 0.2 * b]; },                      // aerojel: bulutlu, donuk
  devre: (u, v) => { const n = 12, i = floor(u * n), j = floor(v * n), x = mod(u * n, 1) - 0.5, y = mod(v * n, 1) - 0.5, z = zar(i, j, 41), yol = abs(z < 0.5 ? x : y) < 0.07, ped = z > 0.35 && max(abs(x), abs(y)) < 0.2; return [ped ? 0.53 : yol ? 0.51 : 0.5, ped ? 0.95 : yol ? 0.7 : 0.4, ped ? 0.3 : 0.5]; },   // devre kartı
};
export const ADLAR = Object.keys(DESEN);
const EGIM = 24, bayt = (x) => max(0, min(255, Math.round(x)));                // EGIM: karonun kenarı 1 iken 128 birimlik eğim
export function karo(ad) {
  const N = BOY, n = N * N, H = new Float32Array(n), C = new Float32Array(n), R = new Float32Array(n), O = new Uint8Array(4 * n), f = DESEN[ad];
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) [H[i], C[i], R[i]] = f((k + 0.5) / N, (j + 0.5) / N);
  [C, R].forEach((D, q) => { const ort = D.reduce((a, b) => a + b, 0) / n; for (let i = 0; i < n; i++) O[4 * i + 2 + q] = bayt(128 + (D[i] - ort) * 256); });      // ortalaması 128: uzaktan bakınca malzemenin kendi rengi
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
    O[4 * i] = bayt(128 + (H[j * N + (k + 1) % N] - H[j * N + (k + N - 1) % N]) * N * 64 / EGIM); O[4 * i + 1] = bayt(128 + (H[((j + 1) % N) * N + k] - H[((j + N - 1) % N) * N + k]) * N * 64 / EGIM);
  }
  return O;
}
