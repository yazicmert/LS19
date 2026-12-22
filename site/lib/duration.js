// süre biçimi (saniye → "8 g 3 sa 18 dk" / "8 d 3 h 18 min"): astronotların uzayda ve uzay yürüyüşünde geçen süresi, görev süresi. Saf
import { num } from './i18n.js';

const U = { en: ['y', 'd', 'h', 'min'], tr: ['y', 'g', 'sa', 'dk'] };
const YEAR = 1440 * 365.25, DAY = 1440;                                    // dakika
export function fmtDur(lang, s, parts = 3) {
  if (s == null) return null;
  // önce toplam dakikaya yuvarlanır, sonra tam sayı bölünür: "1 sa 60 dk" çıkamaz
  const u = U[lang === 'tr' ? 'tr' : 'en'], m = Math.round(s / 60), y = Math.floor(m / YEAR), r = m - y * YEAR;
  const v = [[y, u[0]], [Math.floor(r / DAY), u[1]], [Math.floor((r % DAY) / 60), u[2]], [r % 60, u[3]]];
  const i = v.findIndex(([n]) => n > 0); if (i < 0) return `0 ${u[3]}`;
  return v.slice(i, i + parts).filter(([n]) => n > 0).map(([n, x]) => `${num(lang, n, 0)} ${x}`).join(' ');
}
