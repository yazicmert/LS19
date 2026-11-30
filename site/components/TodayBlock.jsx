'use client';
// ana sayfada "Tarihte bugün": sayfa statik üretilebildiği için "bugün" tarayıcıda (UTC) seçilir; sunucudan yalnız küçük gün dizini gelir.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from '@/components/Icon';

export default function TodayBlock({ lang, index, title, all, empty, headingId }) {
  const [md, setMd] = useState(null);
  useEffect(() => { setMd(new Date().toISOString().slice(5, 10)); }, []);
  const items = md ? index[md] || [] : null;
  return (
    <section className="sec wrap" aria-labelledby={headingId}>
      <div className="sec__head">
        <h2 id={headingId} className="sec__title">{title}</h2>
        <Link className="lnk" href={`/${lang}/missions/today`}>{all}<ArrowRight /></Link>
      </div>
      {items && items.length > 0 && (
        <ul className="gv__ev gv__today">
          {items.map(([y, text, href]) => (<li key={href + y + text}><span className="mono">{y}</span><Link className="lnk" href={href}>{text}</Link></li>))}
        </ul>
      )}
      {items && items.length === 0 && <p className="note">{empty}</p>}
      {!items && <p className="note" aria-hidden="true">&nbsp;</p>}
    </section>
  );
}
