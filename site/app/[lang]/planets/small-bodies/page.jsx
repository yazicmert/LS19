// küçük cisimler dizini: uzay araçlarının gittiği asteroitler, kuyrukluyıldızlar ve Kuiper kuşağı cismi (data/planets.json small; JPL SBDB, GCAT)
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import { pageMeta } from '@/lib/seo';
import { t, num, sig, date, tblName } from '@/lib/i18n';
import { PL_RETRIEVED, PL_GCAT } from '@/lib/planets';
import SmallCards from '@/components/SmallCards';
import { SMALL, smallName, firstVisit } from '@/lib/smallbodies';

export async function generateMetadata({ params }) {
  const { lang } = await params, B = t(lang).sb;
  return pageMeta(lang, '/planets/small-bodies', { title: B.title, description: B.description });
}
export default async function SmallBodies({ params }) {
  const { lang } = await params, L = t(lang), B = L.sb;
  const list = [...SMALL].sort((a, b) => (firstVisit(a) || '9') < (firstVisit(b) || '9') ? -1 : 1);
  const nMs = new Set(SMALL.flatMap((s) => s.missions.map((m) => m.tag))).size;
  return (
    <>
      <Masthead lang={lang} current="planets" altPath="/planets/small-bodies" />
      <main id="main" className="wrap page">
        <nav className="crumb" aria-label="breadcrumb"><Link href={`/${lang}/planets`}>{B.back}</Link></nav>
        <h1 className="page__title">{B.title}</h1>
        <p className="page__lead">{B.lead(num(lang, SMALL.length, 0), num(lang, nMs, 0))}</p>
        <SmallCards lang={lang} list={list} B={B} />
        <div className="tbl" role="region" aria-label={tblName(lang, B.title)} tabIndex={0}>
          <table>
            <thead><tr><th scope="col">{B.cols.name}</th><th scope="col">{B.cols.kind}</th><th scope="col" className="r">{B.cols.D}</th><th scope="col" className="r">{B.cols.a}</th><th scope="col" className="r">{B.cols.per}</th><th scope="col">{B.cols.first}</th><th scope="col">{B.cols.ms}</th></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.slug}>
                  <th scope="row"><Link href={`/${lang}/planets/small-bodies/${s.slug}`}>{smallName(s)}</Link></th>
                  <td>{B.cls[s.cls] || s.cls || B.kinds[s.kind]}</td>
                  <td className="r">{s.D != null ? `${s.Dest ? '≈ ' : ''}${sig(lang, s.D, 3)}` : '—'}</td>
                  <td className="r">{s.a != null ? num(lang, s.a, 2) : '—'}</td>
                  <td className="r">{s.per != null ? sig(lang, s.per / 365.25, 3) : '—'}</td>
                  <td className="mono">{firstVisit(s) || '—'}</td>
                  <td>{s.missions.map((m) => m.name).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">{B.estNote}</p>
        <p className="note">{B.src(date(lang, PL_RETRIEVED), PL_GCAT)}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
