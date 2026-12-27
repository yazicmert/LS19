'use client';
// ana sayfadaki büyük arama kutusu: başlıktaki aramayla aynı kapsam (bütün kayıt türleri); boşken türlerden örnekler. Altında bir asteroit kaydı: seçili satır
// şekil modeli olan bir asteroitse onunki, değilse Apophis. records: sunucuda biçimlenmiş kayıtlar (lib/asteroids.js lookupRecord), T: metinler
import { useId } from 'react';
import Link from 'next/link';
import AramaKutusu from './AramaKutusu';
import ElementBlock from './ElementBlock';
import { useSiteAra } from './useSiteAra';
import { ArrowRight } from './Icon';

const ILK = 'apophis';

function Kayit({ o, href, T }) {
  return (
    <section className="look__rec" aria-live="polite" key={o.id}>
      <header className="look__head">
        <h2 className="look__title">{o.name}</h2>
        <p className="look__meta">
          <span>{o.cls}</span>
          {o.neo ? <span className="flag">{T.neo}</span> : null}
          {o.pha ? <span className="flag flag--ink">{T.pha}</span> : null}
        </p>
      </header>
      <ElementBlock rows={T.rows.map(([sym, label, unit], i) => [sym, label, o.vals[i], unit])} className="el--print" />
      <Link className="btn btn--ink" href={href}>{T.open}<ArrowRight /></Link>
    </section>
  );
}
export default function Lookup({ lang, records, T }) {
  const s = useSiteAra(lang, { ornek: true }), id = useId(), adres = (o) => `/${lang}/asteroids/${o.id}`;
  const secili = s.open ? s.flat[s.active]?.href : null, cur = records.find((o) => adres(o) === secili) || records.find((o) => o.id === ILK);
  return (
    <div className="look">
      <AramaKutusu s={s} id={id} label={T.label} ph={T.ph} className="ss--lead" />
      <Kayit o={cur} href={adres(cur)} T={T} />
    </div>
  );
}
