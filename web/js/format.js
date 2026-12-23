// Sayı ve tarih biçimleri (arayüz diline göre tr-TR ya da en-GB; js/i18n.js). Intl biçimleyicileri bir kez kurulup önbelleğe alınır:
// Number.prototype.toLocaleString(yerel, seçenek) her çağrıda yeni biçimleyici kurar (~27 µs); önbellekli NumberFormat.format ~0,6 µs.
// Arayüz her 100 ms'de onlarca değer biçimlediği için fark ölçülebilir (kontrol sekmesi ~250 değer/güncelleme).
import { LOC, DAY } from './i18n.js';
export { LOC };
const nf = new Map();

// d basamaklı ondalık biçimleyici (önbellekli)
export function numberFormat(d = 0) {
  let f = nf.get(d);
  if (!f) { f = new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }); nf.set(d, f); }
  return f;
}
// sayı → "1.234,5" (İngilizcede "1,234.5"; sonlu değilse '—')
export const fmt = (x, d = 0) => (Number.isFinite(x) ? numberFormat(d).format(x) : '—');
// üstel yazım, arayüz dilinin ondalık ayracıyla: 3.04e-6 → "3,04e-6" (İngilizcede "3.04e-6")
const AYRAC = numberFormat(1).format(1.5)[1];
export const fmtUs = (x, d = 1) => (Number.isFinite(x) ? x.toExponential(d).replace('.', AYRAC) : '—');
// yuvarlanmış tamsayı: seçeneksiz toLocaleString V8'de hızlı yoldadır
export const fmtInt = (x) => Math.round(x).toLocaleString(LOC);

// Hazır metindeki ondalık noktayı arayüz dilinin ayracına çevirir. Görev günlüğü, tasarım ve hesap iletileri sayıyı toFixed ile yazar (metni testler ve sinematik
// ayrıştırır, işçiler gönderir): "periselen 110.0 km" ekranda "110,0 km" görünür. Tarih (16.07.1969), sürüm ve "30. gün" gibi yazımlar değişmez.
export const ondalik = (s) => (AYRAC === '.' || typeof s !== 'string' ? s : s.replace(/(?<![\d.,\p{L}])(\d+)\.(\d+)(?!\d|[.,]\d)/gu, `$1${AYRAC}$2`));

// tarih/saat biçimleyicileri (seçenek kümesi başına bir kez)
const dtf = new Map();
export function dateFormat(opt) {
  const k = JSON.stringify(opt);
  let f = dtf.get(k);
  if (!f) { f = new Intl.DateTimeFormat(LOC, opt); dtf.set(k, f); }
  return f;
}
export const HM = { hour: '2-digit', minute: '2-digit' }, HMS = { hour: '2-digit', minute: '2-digit', second: '2-digit' };

// görev süresi: [−][Ng ]SS:DD:ss (ör. 4g 06:32:06; İngilizcede 4d); arayüz ve sinematik şerit aynı biçimi kullanır
export function fmtDur(s) {
  const neg = s < 0; s = Math.abs(s);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60), z = (x) => String(x).padStart(2, '0');
  return (neg ? '−' : '') + (d ? `${d}${DAY} ` : '') + `${z(h)}:${z(m)}:${z(sec)}`;
}
