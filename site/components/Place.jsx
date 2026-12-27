// gidilen yer adı ve bağlantısı: uzay aracı sayfası ile görev sayfası aynı gerçekleştirmeyi kullanır
// adres biçimi: "mars", "saturn/titan", "sb/<slug>" (küçük cisim), "earth"
import Link from 'next/link';
import { PLACE_RE } from '@/lib/craft';
import { placeName } from '@/lib/placeName';
import { t } from '@/lib/i18n';
import { visitsOf } from '@/lib/ziyaret';
import { SB_RE, smallBySlug } from '@/lib/smallbodies';

export { placeName };
export function Place({ lang, L, at }) {
  const m = PLACE_RE.exec(at || ''), name = placeName(L, at), sb = SB_RE.exec(at || '');
  if (sb && smallBySlug(sb[1])) return <Link href={`/${lang}/planets/small-bodies/${sb[1]}`}>{name}</Link>;
  if (!m || m[1] === 'earth') return <>{name}</>;
  return <Link href={`/${lang}/planets/${m[2] ? `${m[1]}/${m[2]}` : m[1]}`}>{name}</Link>;
}
// görevin gittiği asteroitler, asteroit sayfasına bağlı (lib/ziyaret.js)
export function AsteroidVisits({ lang, ms }) {
  const Ms = t(lang).ms, list = visitsOf(ms);
  if (!list.length) return null;
  return (
    <>
      <h3 className="el__cap">{Ms.toT}</h3>
      <ul className="sb__links gv__links">{list.map((v) => <li key={v.des}><Link className="lnk" href={`/${lang}${v.path}`} prefetch={false}>{v.name}</Link><span className="plm__parts">{Ms.roles[v.role]}{v.status === 'done' ? '' : ` · ${Ms.status[v.status]}`}</span></li>)}</ul>
    </>
  );
}
// 3B yörünge bileşeni için dizgeler (işlev geçirilmez)
export const tjStrings = (T) => ({ aria: T.aria, loading: T.loading, error: T.error, play: T.play, pause: T.pause, speed: T.speed, follow: T.follow, hint: T.hint, legend: T.legend, allMissions: T.allMissions, seg: T.seg, note: T.note, schemNote: T.schemNote });
