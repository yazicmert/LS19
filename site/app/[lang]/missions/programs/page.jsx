// görev programları dizini: insanlı uçuş, robotik keşif, yük gemileri ve takımyıldızlar; her kartta fırlatma sayısı, yıllar, başarı oranı
// (kurallar lib/programs.js'te; sayılar lib/programStats.js'te)
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import { pageMeta } from '@/lib/seo';
import { t, num, pct, date } from '@/lib/i18n';
import { MISSIONS, MS_RETRIEVED, MS_GCAT } from '@/lib/gorevler';
import { PROGRAMS } from '@/lib/programs';
import { programGroups, PROGRAMMED } from '@/lib/programStats';

export async function generateMetadata({ params }) {
  const { lang } = await params, P = t(lang).gvp;
  return pageMeta(lang, '/missions/programs', { title: P.title, description: P.description });
}
export default async function Programs({ params }) {
  const { lang } = await params, L = t(lang), G = L.gv, P = L.gvp, lk = lang === 'tr' ? 'tr' : 'en', groups = programGroups();
  return (
    <>
      <Masthead lang={lang} current="missions" altPath="/missions/programs" />
      <main id="main" className="wrap page">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={`/${lang}/missions`}>{P.back}</Link></nav>
        <h1 className="page__title">{P.title}</h1>
        <p className="page__lead">{P.lead(num(lang, PROGRAMS.length, 0), num(lang, PROGRAMMED, 0))}</p>
        {groups.map(({ g, items }) => (
          <section key={g} className="rec__sec" aria-labelledby={`pg-${g}`}>
            <div className="sec__head"><h2 id={`pg-${g}`} className="sec__title">{P.groups[g]}</h2></div>
            <p className="ca__lead">{P.groupLead[g]}</p>
            <ul className="plc gv__cards">
              {items.map(({ p, s }) => (
                <li key={p.slug} className="plc__item">
                  <Link href={`/${lang}/missions/programs/${p.slug}`} className="plc__a">
                    <span className="mono gv__yr">{s.y0 === s.y1 ? s.y0 : `${s.y0}–${s.y1}`}</span>
                    <span className="plc__name">{p.name[lk]}</span>
                    <span className="plc__cls">{P.card.n(num(lang, s.n, 0))}</span>
                    <span className="plc__facts">{P.card.rate(pct(lang, s.rate))}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="note">{P.note}</p>
        <p className="note">{G.src(date(lang, MS_RETRIEVED), date(lang, MS_GCAT))}</p>
        <p className="note"><Link className="lnk" href={`/${lang}/missions`}>{G.allMs} ({num(lang, MISSIONS.length, 0)})</Link></p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
