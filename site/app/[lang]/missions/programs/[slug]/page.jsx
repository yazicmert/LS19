// görev programı: başlık, açıklama, bir bakışta olgular (simgeli element bloğu), yıllara göre fırlatma sütunları, programın bütün
// fırlatmaları (görev kaydına bağlı) ve kaynaklar. Her program her dilde derlemede üretilir (lib/programs.js kuralları).
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import CountryLinks from '@/components/CountryLinks';
import { Kurumlar } from '@/components/Iliski';
import { pageMeta } from '@/lib/seo';
import { t, num, pct, date, dateText, tblName } from '@/lib/i18n';
import { MS_RETRIEVED, MS_GCAT, nameOf } from '@/lib/gorevler';
import { PROGRAMS, programBySlug } from '@/lib/programs';
import { programMissions, programStats } from '@/lib/programStats';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, slug } = await params, p = programBySlug(slug); if (!p) return {};
  const lk = lang === 'tr' ? 'tr' : 'en';
  return pageMeta(lang, `/missions/programs/${slug}`, { title: p.name[lk], description: p.desc[lk] });
}
export default async function Program({ params }) {
  const { lang, slug } = await params, p = programBySlug(slug); if (!p) notFound();
  const L = t(lang), G = L.gv, P = L.gvp, lk = lang === 'tr' ? 'tr' : 'en', S = programStats(p), list = programMissions(p.slug);
  const link = (m) => <Link href={`/${lang}/missions/${m.id}`}>{nameOf(m, lang)}</Link>;
  const rows = [
    ['Σ', P.rows.n, num(lang, S.n, 0)],
    ['✓', P.rows.ok, num(lang, S.ok, 0), null, null, [P.rate(pct(lang, S.rate)), S.part ? P.partial(num(lang, S.part, 0)) : null].filter(Boolean).join(' · ')],
    ['✗', P.rows.fail, num(lang, S.fail, 0)],
    ['t₀', P.rows.first, link(S.first), null, 'text', dateText(lang, S.first.d)],
    ['tₙ', P.rows.last, link(S.last), null, 'text', dateText(lang, S.last.d)],
    ['i:globe', P.rows.country, <CountryLinks key="cc" lang={lang} keys={p.cc} what="ms" sep=", " />, null, 'text'],
    ['i:flag', P.rows.agency, <Kurumlar key="ag" lang={lang} names={p.ag} sep=", " />, null, 'text'],
    ['i:rocket', P.rows.rockets, S.rockets.map((r, i) => <span key={r.lv}>{i ? ', ' : ''}{r.lvs ? <Link href={`/${lang}/rockets/${r.lvs}`}>{r.lv}</Link> : r.lv} ({num(lang, r.n, 0)})</span>), null, 'text'],
  ];
  return (
    <>
      <Masthead lang={lang} current="missions" altPath={`/missions/programs/${slug}`} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={`/${lang}/missions`}>{P.back}</Link><span aria-hidden="true"> / </span><Link href={`/${lang}/missions/programs`}>{P.title}</Link></nav>
        <header className="rec__head">
          <p className="rec__kicker">{P.kicker} · {S.y0 === S.y1 ? S.y0 : `${S.y0}–${S.y1}`}</p>
          <h1 className="rec__title">{p.name[lk]}</h1>
          <p className="rec__des"><span className="flag">{P.groups[p.group]}</span></p>
        </header>
        <div className="rec__grid">
          <div className="rec__data"><ElementBlock caption={P.factsT} rows={rows} /></div>
          <div className="rec__model">
            <p className="gv__sum">{p.desc[lk]}</p>
            <p><Link className="lnk" href={`/${lang}/missions/programs`}>{P.all}</Link></p>
          </div>
        </div>
        <section className="rec__sec" aria-labelledby="yr-h">
          <div className="sec__head"><h2 id="yr-h" className="sec__title">{P.yearsT}</h2></div>
          <figure className="gvp__fig" role="img" aria-label={P.years(S.y0, S.y1, S.peak.n, S.peak.y)}>
            <ol className="gvp__bars" aria-hidden="true">
              {S.years.map((y) => (
                <li key={y.y} title={`${y.y}: ${y.n}`}><span className="gvp__bar" style={{ '--h': S.peak.n ? y.n / S.peak.n : 0, '--f': y.n ? y.f / y.n : 0 }}><span className="gvp__f" /></span></li>
              ))}
            </ol>
            <p className="gvp__axis mono" aria-hidden="true"><span>{S.y0}</span><span>{S.peak.y}: {S.peak.n}</span><span>{S.y1}</span></p>
          </figure>
          {S.fail ? <p className="note">{P.yearsFail}</p> : null}
        </section>
        <section className="rec__sec" aria-labelledby="fl-h">
          <div className="sec__head"><h2 id="fl-h" className="sec__title">{P.flightsT}</h2></div>
          <p className="ca__lead">{P.flightsLead(num(lang, S.n, 0))}</p>
          <div className="tbl" role="region" aria-label={tblName(lang, P.flightsT)} tabIndex={0}>
            <table className="tbl--text">
              <thead><tr><th scope="col">{P.cols.date}</th><th scope="col">{P.cols.name}</th><th scope="col">{P.cols.lv}</th><th scope="col">{P.cols.ok}</th><th scope="col" className="r">{P.cols.n}</th></tr></thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id}>
                    <td className="mono">{m.d}</td>
                    <th scope="row"><Link href={`/${lang}/missions/${m.id}`} prefetch={false}>{nameOf(m, lang)}</Link></th>
                    <td>{m.lvs ? <Link href={`/${lang}/rockets/${m.lvs}`} prefetch={false}>{m.lv}</Link> : m.lv || '—'}</td>
                    <td>{G.ok[m.ok]}</td>
                    <td className="r mono">{m.p.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="rec__sec" aria-labelledby="sr-h">
          <div className="sec__head"><h2 id="sr-h" className="sec__title">{P.srcT}</h2></div>
          <ul className="sb__links gv__links">
            {p.src.map((u) => <li key={u}><a className="lnk" href={u} rel="noopener noreferrer">{/nssdc\.gsfc/.test(u) ? `NASA NSSDCA · ${u.split('id=')[1]}` : new URL(u).hostname.replace(/^www\./, '')}</a></li>)}
          </ul>
        </section>
        <p className="note">{P.note}</p>
        <p className="note">{G.src(date(lang, MS_RETRIEVED), date(lang, MS_GCAT))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
