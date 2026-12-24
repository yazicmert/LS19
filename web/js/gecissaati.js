// Geçiş saatlerinin dilimi: bir yerin geçişi o yerin saatiyle söylenir, dilimin adı ekranda hep yazar. Konumun IANA dilimi biliniyorsa (yerleşik kentler)
// o, bilinmiyorsa (özel konum, tarayıcı konumu) cihazın dilimi kullanılır ve öyle adlandırılır. Liste, kart, gökyüzü çizimi, bildirim ve üst kart buradan okur.
import { t } from './i18n.js';
import { dateFormat, HM } from './format.js';

export const cihazDilimi = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export function dilimGecerli(tz) { if (typeof tz !== 'string' || !tz) return false; try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch (e) { return false; } }
const dilim = (obs) => (obs && obs.tz) || cihazDilimi();
export const saat = (ms, obs, sn = false) => dateFormat({ ...HM, ...(sn ? { second: '2-digit' } : {}), timeZone: dilim(obs) }).format(ms);
export const tarih = (ms, obs, opt) => dateFormat({ ...opt, timeZone: dilim(obs) }).format(ms);
// UTC farkı (GMT+3): kısa etiket, saatin hemen yanında durur. Eski tarayıcıda (shortOffset yok) dilimin kısa adı
const FARK = new Map();
export function fark(ms, obs) {
  const tz = dilim(obs), k = tz + '|' + Math.floor(ms / 9e5); let v = FARK.get(k); if (v) return v;            // üst kart saniyede birkaç kez sorar
  const al = (ad) => { const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: ad }).formatToParts(ms).find((x) => x.type === 'timeZoneName'); return p ? p.value : ''; };
  try { v = al('shortOffset').replace('-', '−'); } catch (e) { v = al('short'); }
  if (FARK.size > 200) FARK.clear(); FARK.set(k, v); return v;
}
// o dilimde takvim günü farkı → "Bugün" / "Yarın" / "Cmt 26 Ara"
const gunNo = (ms, tz) => { const p = {}; for (const x of dateFormat({ timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(ms)) p[x.type] = +x.value; return Date.UTC(p.year, p.month - 1, p.day) / 86400000; };
export function gun(ms, obs, simdi = Date.now()) {
  const tz = dilim(obs), d = gunNo(ms, tz) - gunNo(simdi, tz);
  return d === 0 ? t('Bugün') : d === 1 ? t('Yarın') : tarih(ms, obs, { weekday: 'short', day: 'numeric', month: 'short' });
}
// "İstanbul saati (GMT+3)" · "cihazının saati, America/New_York (GMT−5)"
export function dilimAdi(obs, ms = Date.now()) {
  const f = fark(ms, obs);
  return obs && obs.tz ? t('{0} saati ({1})', t(obs.name), f) : t('cihazının saati: {0} ({1})', cihazDilimi().replace(/_/g, ' '), f);
}
// JPL'in yakın geçiş ve keşif tarihleri ("2027-Dec-29 14:23", "2004-Jun-19") arayüzün biçiminde; ölçek (TDB) çağıranca yazılır. Çözülemeyen metin olduğu gibi kalır
export function jplTarih(s) {
  const m = /^(\d{4})-([A-Z][a-z]{2})-(\d{2})(?: (\d{2}):(\d{2}))?/.exec(s || ''), ay = m ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3 : -1; if (!(ay >= 0)) return s || '';
  return dateFormat({ timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric', ...(m[4] ? HM : {}) }).format(Date.UTC(+m[1], ay, +m[3], +(m[4] || 0), +(m[5] || 0)));
}
