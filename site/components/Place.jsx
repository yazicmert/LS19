// gidilen yer adı ve bağlantısı: uzay aracı sayfası ile görev sayfası aynı gerçekleştirmeyi kullanır
// adres biçimi: "mars", "saturn/titan", "sb/<slug>" (küçük cisim), "earth"
import Link from 'next/link';
import { PLACE_RE } from '@/lib/craft';
import { placeName } from '@/lib/placeName';
import { SB_RE, smallBySlug } from '@/lib/smallbodies';

export { placeName };
export function Place({ lang, L, at }) {
  const m = PLACE_RE.exec(at || ''), name = placeName(L, at), sb = SB_RE.exec(at || '');
  if (sb && smallBySlug(sb[1])) return <Link href={`/${lang}/planets/small-bodies/${sb[1]}`}>{name}</Link>;
  if (!m || m[1] === 'earth') return <>{name}</>;
  return <Link href={`/${lang}/planets/${m[2] ? `${m[1]}/${m[2]}` : m[1]}`}>{name}</Link>;
}
// 3B yörünge bileşeni için dizgeler (işlev geçirilmez)
export const tjStrings = (T) => ({ aria: T.aria, loading: T.loading, error: T.error, play: T.play, pause: T.pause, speed: T.speed, follow: T.follow, hint: T.hint, legend: T.legend, allMissions: T.allMissions, seg: T.seg, note: T.note, schemNote: T.schemNote });
