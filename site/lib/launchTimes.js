// fırlatma ayrıntısının zaman metinleri: süre, geri sayım çizelgesi, rampadaki yerel saat ve "Fırlatma penceresi" bloğunun satırları.
// Pencere NET'ten ayrıntılı olabilir (NET "saat" düzeyinde, pencere dakikalı): satırlar bunu söyler, kaynağın vermediği pencereyi uydurmaz
import { pct, dateTime, netLabel } from './i18n.js';
import { countable, isDone } from './launches.js';

const pad2 = (n) => String(n).padStart(2, '0');
// süre: "47 gün 5 sa", "38 dk"
export function dur(lang, sec) {
  if (sec == null || !Number.isFinite(sec)) return null;
  const U = lang === 'tr' ? { d: 'gün', h: 'sa', m: 'dk', s: 'sn' } : { d: 'd', h: 'h', m: 'min', s: 's' };
  const s = Math.round(Math.abs(sec)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d} ${U.d}${h ? ` ${h} ${U.h}` : ''}`;
  if (h) return `${h} ${U.h}${m ? ` ${m} ${U.m}` : ''}`;
  return m ? `${m} ${U.m}` : `${s % 60} ${U.s}`;
}
// geri sayım çizelgesi: T−00:38:00, T+00:02:30 (gün varsa önde)
export function tOffset(sec, lang = 'en') {
  const s = Math.round(Math.abs(sec)), d = Math.floor(s / 86400), r = s % 86400;
  return `T${sec < 0 ? '−' : '+'}${d ? `${d} ${lang === 'tr' ? 'gün' : 'd'} ` : ''}${pad2(Math.floor(r / 3600))}:${pad2(Math.floor((r % 3600) / 60))}:${pad2(r % 60)}`;
}
function localTime(lang, iso, tz) {
  if (!tz || !iso) return null;
  try {
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz, timeZoneName: 'short' }).format(new Date(iso));
  } catch { return null; }
}
// kalkmış fırlatmada kaynağın "net" alanı gerçekleşen andır, plan değil
export const isLifted = (st) => isDone(st) || st.abbrev === 'In Flight';
// NET satırının adı: pencere NET'ten önce açılıyorsa o an "en erken" değil, pencere içinde planlanan andır
export function netName(F, d, plain = F.net) {
  if (isLifted(d.status)) return F.liftoff;
  return countable(d.precision) && d.windowStart && Date.parse(d.windowStart) < Date.parse(d.net) ? F.planned : plain;
}
// pencerenin süresi (sn). Saat kesinliğinde açılış, kapanış ve NET aynı ansa kaynak pencere vermemiştir (null), "anlık" değildir
function windowLength(d) {
  const len = (Date.parse(d.windowEnd) - Date.parse(d.windowStart)) / 1000;
  return len > 0 || (len === 0 && d.precision.kind === 'exact') ? len : null;
}
// saat yalnız "saat" düzeyinde verilmiş ama NET bir saatten dar bir pencerenin içindeyse kesinliği pencere belirler
const inNarrowWindow = (d, len) => d.precision.kind === 'hour' && len != null && len < 3600 && Date.parse(d.windowStart) <= Date.parse(d.net) && Date.parse(d.net) <= Date.parse(d.windowEnd);
function precisionRow({ lang, L, F, d }, len) {
  if (inNarrowWindow(d, len)) return ['i:clock', F.precision, L.precWindow(dur(lang, len)), null, 'text', L.precWindowNote];
  return ['i:clock', F.precision, L.prec[d.precision.kind] || L.prec.day, null, 'text'];
}
function openCloseRows({ lang, L, F, d }, len) {
  if (len == null) return [['Δt', F.window, L.notStated, null, 'text']];
  return [
    ['t₀', F.open, dateTime(lang, d.windowStart), null],
    ['t₁', F.close, dateTime(lang, d.windowEnd), null],
    ['Δt', F.winLength, len === 0 ? F.instant : dur(lang, len), null],
  ];
}
export function windowRows(x) {
  const { lang, F, d, p, exact, raw } = x, len = windowLength(d), local = exact ? localTime(lang, d.net, p.tz) : null;
  return [
    [isLifted(d.status) ? 't' : 'NET', netName(F, d), netLabel(lang, d.net, d.precision), null],
    precisionRow(x, len),
    ...(exact ? openCloseRows(x, len) : []),
    local ? ['i:clock', F.local, `${d.precision.kind === 'hour' ? '~' : ''}${local}`, null, null, p.tz] : null,
    d.probability != null ? ['P', F.prob, pct(lang, d.probability / 100, 0), null] : null,
    d.weather ? ['i:cloud', F.weather, raw(d.weather), null, 'text'] : null,
  ];
}
