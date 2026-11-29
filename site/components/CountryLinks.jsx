// ülke adları, her biri o ülkeye süzülmüş listeye bağlı (/satellites?country=JP, /rockets?country=FR, /planets/craft?country=I-ESA).
// Kanca yok: sunucu ve istemci bileşenlerinde aynı. what: 'sat' | 'rk' | 'cr' | 'ms' | 'as' (bağlantının başlığı ve hedef liste)
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { countryLabel } from '@/lib/country';

const BASE = { sat: '/satellites', rk: '/rockets', cr: '/planets/craft', ms: '/missions', as: '/astronauts' };
export default function CountryLinks({ lang, keys, what, sep = ' / ' }) {
  const T = t(lang).cc;
  if (!keys || !keys.length) return '—';
  return keys.map((k, i) => {
    const n = countryLabel(lang, k);
    return (
      <span key={k}>
        {i ? sep : null}
        <Link href={`/${lang}${BASE[what]}?country=${encodeURIComponent(k)}`} title={T.linkT[what](n)}>{n}</Link>
      </span>
    );
  });
}
