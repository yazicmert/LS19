// şirketler dizini: roket yapanlar, uydu işletenler, uydu üretenler (lib/sirketler.js)
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import { pageMeta } from '@/lib/seo';
import { t, num, date } from '@/lib/i18n';
import { countryLabel } from '@/lib/country';
import { COMPANIES, CO_SAT_DAY, CO_RETRIEVED, companyGroups } from '@/lib/sirketler';

export async function generateMetadata({ params }) {
  const { lang } = await params, C = t(lang).co;
  return pageMeta(lang, '/companies', { title: C.title, description: C.description });
}
export default async function Companies({ params }) {
  const { lang } = await params, L = t(lang), C = L.co;
  return (
    <>
      <Masthead lang={lang} current="companies" altPath="/companies" />
      <main id="main" className="wrap page">
        <h1 className="page__title">{C.title}</h1>
        <p className="page__lead">{C.lead(num(lang, COMPANIES.length, 0))}</p>
        {companyGroups().map(({ g, items }) => (
          <section key={g} className="rec__sec" aria-labelledby={`co-${g}`}>
            <div className="sec__head"><h2 id={`co-${g}`} className="sec__title">{C.groups[g]}</h2></div>
            <ul className="plc gv__cards">
              {items.map((c) => (
                <li key={c.slug} className="plc__item">
                  <Link href={`/${lang}/companies/${c.slug}`} className="plc__a" prefetch={false}>
                    <span className="mono gv__yr">{countryLabel(lang, c.cc)}</span>
                    <span className="plc__name">{c.name}</span>
                    {c.total ? <span className="plc__cls">{C.card.launch(num(lang, c.total, 0), c.total)}</span> : null}
                    {c.own && c.own * 2 >= c.built ? <span className="plc__facts">{C.card.own(num(lang, c.own, 0), c.own)}</span> : c.built ? <span className="plc__facts">{C.card.built(num(lang, c.built, 0), c.built)}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="note">{C.scope}</p>
        <p className="note">{C.src(date(lang, CO_SAT_DAY), date(lang, CO_RETRIEVED))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
