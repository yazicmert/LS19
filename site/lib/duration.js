// süre biçimi (saniye → "8 gün 3 sa 18 dk" / "8 d 3 h 18 min"): astronotların uzayda ve uzay yürüyüşünde geçen süresi, görev süresi. Saf
import { num } from './i18n.js';

// en büyük birim gün: uzayda geçen süreler her kaynakta gün olarak verilir ("803 gün 9 sa"; "2 y 73 gün" karşılaştırılamıyordu)
const U = { en: ['d', 'h', 'min'], tr: ['gün', 'sa', 'dk'] };
const DAY = 1440;                                                          // dakika
export function fmtDur(lang, s, parts = 3) {
  if (s == null) return null;
  // önce toplam dakikaya yuvarlanır, sonra tam sayı bölünür: "1 sa 60 dk" çıkamaz
  const u = U[lang === 'tr' ? 'tr' : 'en'], m = Math.round(s / 60);
  const v = [[Math.floor(m / DAY), u[0]], [Math.floor((m % DAY) / 60), u[1]], [m % 60, u[2]]];
  const i = v.findIndex(([n]) => n > 0); if (i < 0) return `0 ${u[2]}`;
  return v.slice(i, i + parts).filter(([n]) => n > 0).map(([n, x]) => `${num(lang, n, 0)} ${x}`).join(' ');
}
// uzay yürüyüşü süresi saatle söylenir: 82 sa 22 dk ("3 gün 10 sa" değil)
export function fmtEva(lang, s) {
  if (s == null) return null;
  const u = U[lang === 'tr' ? 'tr' : 'en'], m = Math.round(s / 60), h = Math.floor(m / 60);
  return [h ? `${num(lang, h, 0)} ${u[1]}` : null, m % 60 || !h ? `${m % 60} ${u[2]}` : null].filter(Boolean).join(' ');
}
