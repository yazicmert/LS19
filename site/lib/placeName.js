// gidilen ya da inilen yerin dile göre adı (saf): gezegen, uydu, küçük cisim, sözlükteki yer (i18n cr.places) ya da GCAT koordinatı. Bağlantısı components/Place.jsx
import { num } from './i18n.js';
import { moonBySlug } from './planets.js';
import { PLACE_RE } from './craft.js';
import { SB_RE, smallBySlug, smallName } from './smallbodies.js';

// GCAT koordinatı "118.0W 27.5N?" ya da "21 40S 165 22W" (derece dakika) → "27,5° K, 118,0° B"
const YON = { en: 'NSEW', tr: 'KGDB' };
function coordName(lang, s) {
  const m = [...s.matchAll(/(\d+(?:\.\d+)?)(?:\s+(\d\d))?\s*([NSEW])/g)]; if (m.length !== 2 || m.map((x) => x[0]).join(' ').length !== s.trim().length) return null;
  const y = (x) => { const d = +x[1] + (x[2] ? +x[2] / 60 : 0); return `${num(lang, d, x[2] ? 2 : (x[1].split('.')[1] || '').length)}° ${YON[lang][('NSEW').indexOf(x[3])]}`; };
  const [lat, lon] = 'NS'.includes(m[0][3]) ? m : [m[1], m[0]]; return `${y(lat)}, ${y(lon)}`;
}
export function placeName(L, at0) {
  const at = String(at0 || '').replace(/\?$/, ''), son = at !== (at0 || '') ? ' (?)' : '';                       // sondaki "?": kaynak yerden emin değil
  if (son) return `${placeName(L, at)}${son}`;
  const sb = SB_RE.exec(at || ''); if (sb) { const o = smallBySlug(sb[1]); return o ? smallName(o) : sb[1]; }
  const m = PLACE_RE.exec(at || '');
  if (!m) return L.cr.places[at] || coordName(L.dil, at) || at || '—';
  if (!m[2]) return L.pl.names[m[1]];
  const { m: mo } = moonBySlug(m[1], m[2]); return mo ? mo.name : m[2];
}
