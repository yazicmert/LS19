import Link from 'next/link';
import { sig } from '@/lib/i18n';
import { smallName } from '@/lib/smallbodies';

// kartlar: ad, tür, çap, görevler (gezegenler dizinindeki kartlarla aynı biçim; küre yerine tür işareti)
export default function SmallCards({ lang, list, B }) {
  return (
    <ul className="plc sbc">
      {list.map((s) => (
        <li key={s.slug} className="plc__item">
          <Link href={`/${lang}/planets/small-bodies/${s.slug}`} className="plc__a">
            <span className={`sbc__k sbc__k--${s.kind}`} aria-hidden="true" />
            <span className="plc__name">{smallName(s)}</span>
            <span className="plc__cls">{B.kinds[s.kind]}</span>
            <span className="plc__facts mono">{s.D != null ? `${s.Dest ? '≈ ' : ''}${sig(lang, s.D, 3)} km` : '—'} · {s.missions.map((m) => m.name).join(', ')}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
