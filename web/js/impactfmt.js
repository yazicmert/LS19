// Çarpma riski sayılarının ekrandaki biçimi: süre, tarih, olası aralık, çap, hız, olasılık ve yeniden giriş tahmininin tek satırlık özeti.
import { LOC, MONTHS_SHORT } from './i18n.js';
import { fmt } from './format.js';
import { YEAR } from './impactconst.js';
import { CONF_TR, HORIZON_YEARS } from './impactrange.js';

const DAY_MS = 864e5;
const yearOf = (ms) => new Date(ms).getUTCFullYear();
const monthYear = (ms) => `${MONTHS_SHORT[new Date(ms).getUTCMonth()]} ${yearOf(ms)}`;

export function fmtSpan(days) {
  if (!(days >= 0)) return '—';
  if (days < 2) return `${Math.max(1, Math.round(days * 24))} saat`;
  if (days < 90) return `${Math.round(days)} gün`;
  if (days < 730) return `${fmt(days / 30.44, 1)} ay`;
  return `${fmt(days / YEAR, days / YEAR < 20 ? 1 : 0)} yıl`;
}
export const fmtDate = (ms) => `${new Date(ms).getUTCDate()} ${monthYear(ms)}`;

// ---------------------------------------------------------------- asteroit
// çap (km) -> metin: Sentry'nin verdiği duyarlıkla (10 m'den küçükte ondalık: 1,5 m "2 m" olmasın)
export function fmtDiam(D, d = 1) {
  if (!(D > 0)) return '—';
  return D >= 1 ? `${fmt(D, d)} km` : `${fmt(D * 1000, D < 0.01 ? 1 : 0)} m`;
}
// v∞ (km/s) -> metin; Sentry geçici uydu olmuş cisimlerde (ör. 2020 CD3, 2006 RH120) v∞ vermez
export const fmtVinf = (v) => (v == null || v === '' || !Number.isFinite(+v) ? '—' : `${fmt(+v, 1)} km/s`);
// Sentry'nin son gözlem günü: "2026-12-07" ya da kesirli gün ("2020-10-3.80160") -> öteki tarihlerle aynı biçim; çözülemeyen metin olduğu gibi
export function fmtGozlem(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:\.\d+)?$/.exec(String(s ?? '').trim());
  return m ? fmtDate(Date.UTC(+m[1], m[2] - 1, +m[3])) : s || '—';
}
export const fmtOdds = (ip) => (ip > 0 ? '1 / ' + Math.round(1 / ip).toLocaleString(LOC) : '—');

// ---------------------------------------------------------------- yeniden giriş
// olası aralık metni: kısa sürelerde gün/ay, uzunlarda yıl ("Ara 2026 – Nis 2027", "2029–2034"); geçmişte kalan alt sınır "şimdi";
// üst sınır belirlenemiyorsa "2045 sonrası"
export function fmtRange(rg, nowMs = Date.now()) {
  if (!rg) return '';
  const end = rg.hiMs == null ? rg.loMs : rg.hiMs, span = (end - nowMs) / DAY_MS, past = rg.loMs <= nowMs;
  const f = (ms) => {
    if (span < 120) return fmtDate(ms);
    return span < 730 ? monthYear(ms) : String(yearOf(ms));
  };
  if (rg.hiMs == null) return `${f(Math.max(rg.loMs, nowMs))} sonrası`;
  const a = past ? 'şimdi' : f(rg.loMs), b = f(rg.hiMs);
  if (a === b) return a;
  return span >= 730 && !past ? `${a}–${b}` : `${a} – ${b}`;
}

// derin uzay yörüngesi notu: Ay–Güneş çekimi hesaba katıldıysa (yörünge açıları varsa) ortalama model, yoksa yalnız sürüklenme
const deepNote = (r) => (r.lunisolar ? 'Ay–Güneş çekimi dahil (ortalama model; düşük güven)' : 'Ay–Güneş çekimi modelde yok');
const priorNote = (r) => (r.method === 'prior' ? ' · sürüklenme verisi yok (B* ≤ 0): sınıfının tipik B*\'ı ile kaba tahmin' : '');
// tarihi olmayan durumların metni (assessSat().durum)
const NO_DATE = {
  nodata: 'hesaplanamadı',
  high: 'çok yüksek yörünge: sürüklenme ihmal edilebilir (yüzyıllar)',
  uzak: 'tarih verilmez: Ay ve Güneş\'in çekimi perijeyi binlerce km oynatıyor, ortalama model bu uzaklıkta yeterince duyarlı değil',
  nodrag: 'belirsiz: sürüklenme verisi yok (B* ≤ 0)',
  reentry: 'yeniden giriş aşamasında (perije < 120 km)',
};

function fmtCapped(r) {
  if (!r.deep) return '> 300 yıl (çok yavaş bozunma)';
  return r.lunisolar ? `> 100 yıl · ${deepNote(r)}` : `yalnız sürüklenmeyle > 300 yıl; ${deepNote(r)}, gerçek süre çok farklı olabilir`;
}
// sınanabilir ufkun ötesi: tarih verilmez (HORIZON_YEARS)
function fmtBeyond(r) {
  if (r.deep) return `> ${HORIZON_YEARS.deep} yıl (bu uzaklıkta tahmin sınanamaz) · ${deepNote(r)}${priorNote(r)}`;
  return `> ${HORIZON_YEARS.leo} yıl (tarih sınanamaz; en erken olası ~${r.range ? yearOf(r.range.loMs) : '—'})${priorNote(r)}`;
}
// bilgi kartı / liste için tek satır
export function fmtReentry(r, nowMs = Date.now()) {
  const noDate = NO_DATE[r ? r.durum : 'nodata'];
  if (noDate) return noDate;
  if (r.capped) return fmtCapped(r);
  if (r.beyond) return fmtBeyond(r);
  const rem = (r.reentryMs - nowMs) / DAY_MS;
  if (rem <= 0) return `yörünge öğelerine göre yeniden girmiş olmalı (${fmtDate(r.reentryMs)}); veri eski olabilir`;
  const when = rem < 730 ? fmtDate(r.reentryMs) : yearOf(r.reentryMs), range = r.range ? `; olası aralık ${fmtRange(r.range, nowMs)}` : '';
  return `~${when} (${fmtSpan(rem)} sonra${range}) · güven: ${CONF_TR[r.conf] || CONF_TR.low}${r.deep ? ` · ${deepNote(r)}` : ''}${priorNote(r)}`;
}
