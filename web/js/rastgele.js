// Tohumlu sözde rastgele sayılar (mulberry32): aynı tohum aynı diziyi verir (yeniden üretilebilir Monte Carlo). Tek kaynak.
// tohum → 32 bitlik tam sayı üreteci
function mulberry32(tohum) {
  let a = tohum;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; };
}
const boxMuller = (u1, u2) => Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

// [0, 1) düzgün dağılım üreteci
export const uniform = (tohum) => { const r = mulberry32((tohum >>> 0) || 1); return () => r() / 4294967296; };
// normal dağılım (ortalama 0, σ 1) üreteci; u ∈ (0, 1), log(0) oluşmaz
export const gauss = (tohum) => { const r = mulberry32(tohum >>> 0), u = () => (r() + 0.5) / 4294967296; return () => boxMuller(u(), u()); };
// tohumun tek normal sayısı (TLI kesme dağılımı)
export const gaussSeeded = (tohum) => { const u = uniform(tohum); return boxMuller(Math.max(1e-12, u()), u()); };
