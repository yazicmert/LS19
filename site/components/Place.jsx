// gidilen yer adı ve bağlantısı: uzay aracı sayfası ile görev sayfası aynı gerçekleştirmeyi kullanır
// adres biçimi: "mars", "saturn/titan", "sb/<slug>" (küçük cisim), "earth"
import Link from 'next/link';
import { moonBySlug } from '@/lib/planets';
import { PLACE_RE } from '@/lib/craft';
import { SB_RE, smallBySlug, smallName } from '@/lib/smallbodies';

export function placeName(L, at) {
  const sb = SB_RE.exec(at || ''); if (sb) { const o = smallBySlug(sb[1]); return o ? smallName(o) : sb[1]; }
  const m = PLACE_RE.exec(at || '');
  if (!m) return L.cr.places[at] || at || '—';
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
