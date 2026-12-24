// Sayı ve tarih biçimleri (arayüz diline göre tr-TR ya da en-US; js/i18n.js). Intl biçimleyicileri bir kez kurulup önbelleğe alınır:
// Number.prototype.toLocaleString(yerel, seçenek) her çağrıda yeni biçimleyici kurar (~27 µs); önbellekli NumberFormat.format ~0,6 µs.
// Arayüz her 100 ms'de onlarca değer biçimlediği için fark ölçülebilir (kontrol sekmesi ~250 değer/güncelleme).
import { LOC, DAY, MONTHS_SHORT, UNIT, t } from './i18n.js';
export { LOC };
const nf = new Map();

// d basamaklı ondalık biçimleyici (önbellekli)
export function numberFormat(d = 0) {
  let f = nf.get(d);
  if (!f) { f = new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }); nf.set(d, f); }
  return f;
}
// sayı → "1.234,5" (İngilizcede "1,234.5"; sonlu değilse '—')
// sıfıra yuvarlanan eksi değer "-0,00" değil "0,00" yazılır
export const fmt = (x, d = 0) => { if (!Number.isFinite(x)) return '—'; const s = numberFormat(d).format(x); return s[0] === '-' && !/[1-9]/.test(s) ? s.slice(1) : s; };
// eksi işareti U+2212 ve "-0,00" yok: işaretin elle de yazıldığı panellerde (kontrol, efemeris) tek biçim
export const fmtEksi = (x, d = 0) => { const s = fmt(x, d); return s[0] !== '-' ? s : /[1-9]/.test(s) ? '−' + s.slice(1) : s.slice(1); };
// verinin yaşı (ms), her panelde aynı birimle: 90 dakikaya dek dk, 48 saate dek sa, sonra gün; bilinmiyorsa '—'
export function yasMetni(ms) {
  if (!Number.isFinite(ms)) return '—';
  const s = Math.max(60, ms / 1000);
  return s < 5400 ? `${fmt(s / 60, 0)} ${UNIT.min}` : s < 48 * 3600 ? `${fmt(s / 3600, s < 36e3 ? 1 : 0)} ${UNIT.h}` : t('{0} gün', fmt(s / 86400, 0));
}
export const ESKI_MS = 24 * 3600e3;                      // bundan eski yörünge verisi panelde uyarı rengiyle yazılır
// t (ms) anında alınmış veri eski mi; gunluk: günde bir yenilenen JPL listeleri (asteroit, Sentry): bir güncelleme kaçınca, 48 sa'ten sonra. Bilinmeyen an eski sayılmaz
export const eskiMi = (t, gunluk = false) => t > 0 && Date.now() - t > (gunluk ? 2 : 1) * ESKI_MS;
// yüzde, dile göre: "%12" (İngilizcede "12%"); işaret yanına yazılacaksa çevirmenin yüzde kuralı tutmaz
export const yuzde = (x, d = 0) => (LOC === 'en-US' ? fmt(x, d) + '%' : '%' + fmt(x, d));
// üstel yazım, arayüz dilinin ondalık ayracıyla: 3.04e-6 → "3,04e-6" (İngilizcede "3.04e-6")
const AYRAC = numberFormat(1).format(1.5)[1];
// fmt'nin tersi: arayüz dilinde yazılmış sayı → Number ("1.234,5" → 1234.5; İngilizcede "1,234.5")
export const fmtOku = (s) => Number(String(s).split(AYRAC === ',' ? '.' : ',').join('').replace(AYRAC, '.'));
export const fmtUs = (x, d = 1) => (Number.isFinite(x) ? x.toExponential(d).replace('.', AYRAC) : '—');
// yuvarlanmış tamsayı: seçeneksiz toLocaleString V8'de hızlı yoldadır
export const fmtInt = (x) => Math.round(x).toLocaleString(LOC);

// tarih/saat biçimleyicileri (seçenek kümesi başına bir kez)
const dtf = new Map();
export function dateFormat(opt) {
  const k = JSON.stringify(opt);
  let f = dtf.get(k);
  if (!f) { f = new Intl.DateTimeFormat(LOC, opt); dtf.set(k, f); }
  return f;
}
// saat: Türkçede "09:05", İngilizcede "9:05 AM"
export const HM = { hour: LOC === 'en-US' ? 'numeric' : '2-digit', minute: '2-digit' }, HMS = { ...HM, second: '2-digit' };

// görev çizelgesindeki an, utcString metninden (UTC; başlıkta yazar): önce gün, ay adı arayüz dilinde: "13 Eki 15:32", "13 Oct 15:32"
export const olayAni = (s, son = 16) => `${+s.slice(8, 10)} ${MONTHS_SHORT[+s.slice(5, 7) - 1]} ${s.slice(11, son)}`;

// görev süresi: [−][Ng ]SS:DD:ss (ör. 4g 06:32:06; İngilizcede 4d); arayüz ve sinematik şerit aynı biçimi kullanır
export function fmtDur(s) {
  const neg = s < 0; s = Math.abs(s);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60), z = (x) => String(x).padStart(2, '0');
  return (neg ? '−' : '') + (d ? `${d}${DAY} ` : '') + `${z(h)}:${z(m)}:${z(sec)}`;
}
