// gidilen yer adı ve bağlantısı: uzay aracı sayfası ile görev sayfası aynı gerçekleştirmeyi kullanır
// adres biçimi: "mars", "saturn/titan", "sb/<slug>" (küçük cisim), "earth"
import Link from 'next/link';
import { num } from '@/lib/i18n';
import { moonBySlug } from '@/lib/planets';
import { PLACE_RE } from '@/lib/craft';
import { SB_RE, smallBySlug, smallName } from '@/lib/smallbodies';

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
export function Place({ lang, L, at }) {
  const m = PLACE_RE.exec(at || ''), name = placeName(L, at), sb = SB_RE.exec(at || '');
  if (sb && smallBySlug(sb[1])) return <Link href={`/${lang}/planets/small-bodies/${sb[1]}`}>{name}</Link>;
  if (!m || m[1] === 'earth') return <>{name}</>;
  return <Link href={`/${lang}/planets/${m[2] ? `${m[1]}/${m[2]}` : m[1]}`}>{name}</Link>;
}
// 3B yörünge bileşeni için dizgeler (işlev geçirilmez)
export const tjStrings = (T) => ({ aria: T.aria, loading: T.loading, error: T.error, play: T.play, pause: T.pause, speed: T.speed, follow: T.follow, hint: T.hint, legend: T.legend, allMissions: T.allMissions, seg: T.seg, note: T.note, schemNote: T.schemNote });
