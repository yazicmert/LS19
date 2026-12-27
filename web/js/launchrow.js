// Fırlatma listelerinin ortak parçaları (launchpanel.js'ten ayrıldı): açılır satır, tarih kutucuğu, sonuç rozeti, ayrıntı çizelgesi, kısa biçimler.
import { precRank } from './launchdata.js';
import { success, partial, ORBIT } from './launchdb.js';
import { saatBelli } from './launchcal.js';
import { fmt } from './format.js';
import { mk } from './uiutil.js';
import { LOC, t, isEn } from './i18n.js';

const REDUCED = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const noTr = (el) => { el.setAttribute('translate', 'no'); return el; };
export const dateLong = (ms) => new Date(ms).toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const hmUtc = (ms) => `${new Date(ms).toISOString().slice(11, 16)} UTC`;
export const yearUtc = (ms) => new Date(ms).getUTCFullYear();
export const pct = (x) => (isEn ? `${fmt(100 * x, 1)}%` : `%${fmt(100 * x, 1)}`);
export const place = (l) => (l.yer || l.rampa || '').split(',')[0].trim();
export const orbitText = (y) => (y ? `${y}${ORBIT[y] ? ` · ${t(ORBIT[y])}` : ''}` : null);
// boş olmayanları ' · ' ile birleştir
export const dots = (...x) => x.filter(Boolean).join(' · ');
export const button = (cls, txt, fn) => { const b = mk('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); return b; };
export function extLink(cls, txt, u) { const a = mk('a', cls, txt); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
// kaynak metnindeki açık adresler bağ olur (LL2 güncelleme notları çoğu kez yalnız bir adrestir)
export function linkli(p, metin) {
  for (const s of String(metin).split(/(https?:\/\/[^\s<>"]+)/)) {
    const m = /^(https?:\/\/.+?)([.,;:!?)]*)$/.exec(s);
    if (m) p.append(extLink(null, m[1], m[1]), m[2]); else if (s) p.append(s);
  }
  return p;
}
// saati belli olmayan ya da geçmiş kayıt UTC günüyle (yanındaki tarih de öyle). Günü belli olmayanda kaynak dönemin sonunu yazar (31 Aralık):
// gün yazılmaz, yalnız ay ya da yıl
export function dayTile(l, past) {
  const el = mk('span', 'lp-day'), utc = past || !saatBelli(l), bic = (o) => new Date(l.net).toLocaleDateString(LOC, { ...o, ...(utc ? { timeZone: 'UTC' } : {}) });
  if (!past && precRank(l.kesinlik) >= precRank('ay')) {
    if (l.kesinlik === 'ay') el.appendChild(mk('span', null, bic({ month: 'short' })));
    el.appendChild(mk('span', 'yr', bic({ year: 'numeric' })));
    return el;
  }
  el.append(mk('b', null, bic({ day: 'numeric' })), mk('span', null, bic({ month: 'short' })));
  return el;
}
export function outcomeChip(db, i) {
  const ok = success(db, i), part = partial(db, i);
  const [lab, cls] = ok ? (part ? ['Kısmi başarı', 'warn'] : ['Başarılı', 'ok']) : ['Başarısız', 'bad'];
  const c = mk('span', 'lc-chip ' + cls, lab);
  if (db.c.fr[i] !== null) c.title = `Başarı oranı ${db.c.fr[i]}/100 (McDowell)`;
  return c;
}

// ayrıntı çizelgesi: boş değerin satırı yazılmaz; data: kaynak verisi (çevrilmez)
export const ddl = () => mk('dl', 'tk-dl lp-dl');
export function dd(dl, k, v, data = false) {
  if (v === null || v === undefined || v === '') return;
  const d = mk('dd', null, v); if (data) noTr(d);
  dl.append(mk('dt', null, k), d);
}
// Açılır liste satırı. ad: [roket, görev], meta: alt satırın parçaları, sol/sag: baştaki ve sondaki öğe, ayrinti(): açıksa altındaki kutu
export function launchRow({ on, ad, meta, sol, sag, toggle, ayrinti }) {
  const li = mk('li', 'tk-pass' + (on ? ' on' : '')), btn = button('tk-prow lp-row', null, toggle);
  btn.setAttribute('aria-expanded', on ? 'true' : 'false');
  const main = mk('span', 'tk-pmain'), nm = noTr(mk('b')), alt = mk('span', 'tk-pmeta');
  nm.append(ad[0] + ' · ', ad[1]);
  meta.forEach((m, k) => alt.append(...(k ? [' · ', m] : [m])));
  main.append(nm, alt); btn.append(sol, main, sag); li.appendChild(btn);
  if (on) { const det = ayrinti(); li.appendChild(det); enter(det); }
  return li;
}
function enter(el) {
  if (REDUCED() || !el.animate) return;
  el.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}
