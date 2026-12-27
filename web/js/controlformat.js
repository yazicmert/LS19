// Kontrol panelinin sayı biçimleri (controlpanel.js'ten ayrıldı): uzaklık, hız, açı, süre, enlem/boylam ve işaretli değer. Uzunluklar km, hızlar km/s, açılar radyan gelir.
import { fmtEksi as fmt } from './format.js';
import { DAY, ns, ew } from './i18n.js';

export const D = 180 / Math.PI;

export function km(x) {
  if (x === Infinity) return '∞';
  if (!Number.isFinite(x)) return '—';
  if (Math.abs(x) < 5e-5) x = 0;
  const a = Math.abs(x);
  if (a >= 10000) return fmt(x, 0) + ' km';
  if (a >= 100) return fmt(x, 1) + ' km';
  if (a >= 1) return fmt(x, 2) + ' km';
  return fmt(x * 1000, a >= 0.1 ? 0 : 1) + ' m';
}
export function spd(x) {
  if (!Number.isFinite(x)) return '—';
  const a = Math.abs(x);
  return a >= 1 ? fmt(x, 3) + ' km/s' : fmt(x * 1000, a >= 0.1 ? 1 : 2) + ' m/s';
}
export const ang = (rad, d = 2) => (Number.isFinite(rad) ? fmt(rad * D, d) + '°' : '—');

const iki = (x) => String(x).padStart(2, '0');
export function dur(s) {
  if (!Number.isFinite(s)) return '—';
  const a = Math.abs(s);
  if (a < 100) return fmt(s, 1) + ' s';
  const gun = Math.floor(a / 86400), saat = Math.floor((a % 86400) / 3600), dk = Math.floor((a % 3600) / 60), sn = Math.floor(a % 60);
  return (s < 0 ? '−' : '') + (gun ? `${gun}${DAY} ` : '') + `${iki(saat)}:${iki(dk)}:${iki(sn)}`;
}
export const latlon = (lat, lon) => `${fmt(Math.abs(lat * D), 2)}° ${ns(lat)} · ${fmt(Math.abs(lon * D), 2)}° ${ew(lon)}`;

function isaret(x) {
  if (x > 0) return '+';
  return x < 0 ? '−' : '';
}
export const sg = (x, f) => isaret(x) + f(Math.abs(x));
