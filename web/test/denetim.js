// Testlerin ortak denetleyicisi: check(ad, koşul) sonucu yazar, bitir(ad) sayıyı denetleyip özet satırını yazar ve çıkış kodunu belirler.
// Sayı: beklenen denetim sayısı verilirse, sessizce atlanan denetim de hatadır.
import fs from 'node:fs';
let n = 0, hata = 0;
export function check(ad, ok) { n++; if (!ok) hata++; console.log(`  ${ok ? 'TAMAM' : 'HATA '}  ${ad}`); return !!ok; }
// a ≤ sınır (sayı değilse hata): ölçülen değer adın içine yazılır
export const enCok = (ad, a, sinir, birim = '') => check(`${ad}: ${typeof a === 'number' ? a.toPrecision(3) : a} ≤ ${sinir}${birim ? ' ' + birim : ''}`, a <= sinir);
export function bitir(ad, beklenen = null) {
  if (beklenen != null && n !== beklenen) { hata++; console.log(`  HATA   ${n} denetim koştu, ${beklenen} bekleniyordu`); }
  console.log(hata ? `${ad}: ${hata} denetim BAŞARISIZ` : `TAMAM: ${ad} (${n} denetim)`);
  process.exit(hata ? 1 : 0);
}
export const okuJson = (yol) => JSON.parse(fs.readFileSync(new URL(yol, import.meta.url), 'utf8'));
export const okuIkili = (yol) => { const b = fs.readFileSync(new URL(yol, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
// JPL çekirdekleri (Release'ten): DE440s ve Ay asal eksen yönelimi
export const cekirdekler = () => ({ spk: okuIkili('../data/de440s.bsp'), pck: okuIkili('../data/moon_pa_de440_200625.bpc') });
export const enBuyukFark = (a, b) => Math.max(...a.map((x, i) => (Array.isArray(x) ? enBuyukFark(x, b[i]) : Math.abs(x - b[i]))));
export const uzunluk = (v) => Math.hypot(...v);
export const fark = (a, b) => a.map((x, i) => x - b[i]);
