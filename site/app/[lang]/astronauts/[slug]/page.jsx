// astronot kaydı: uyruk, kurum, durum, doğum/ölüm, uçuş sayısı, uzayda ve uzay yürüyüşünde geçen süre; uçuşları (görev kaydına bağlı,
// görevi ve kişinin o uçuşta uzayda geçirdiği süreyle: başka araçla dönenlerde görevin süresinden farklı); İngilizce özgeçmiş ve Vikipedi bağlantısı (Launch Library 2)
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import CountryLinks from '@/components/CountryLinks';
import { pageMeta } from '@/lib/seo';
import { t, num, date, dateText, tblName, wikiName } from '@/lib/i18n';
import { fmtDur, fmtEva } from '@/lib/duration';
import { trOf } from '@/lib/ceviri';
import { ASTRONAUTS, AS_RETRIEVED, astronautBySlug, flightsOf, bioText, STATUS_GROUP } from '@/lib/insanli';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, slug } = await params, a = astronautBySlug(slug); if (!a) return {};
  const A = t(lang).as;
  return pageMeta(lang, `/astronauts/${slug}`, { title: a.name, description: `${[A.ty[a.type] || a.type, a.ag].filter(Boolean).join(', ') || a.name}: ${A.nfN(a.nf)}${a.tis ? `, ${fmtDur(lang, a.tis, 2)}` : ''}. Launch Library 2.` });
}
export default async function Astronaut({ params }) {
  const { lang, slug } = await params, a = astronautBySlug(slug); if (!a) notFound();
  if (a.slug !== slug) permanentRedirect(`/${lang}/astronauts/${a.slug}`);   // aynı kişinin LL2'deki ikinci kaydı
  const L = t(lang), A = L.as, R = A.rows, G = L.gv, fl = flightsOf(a), role = (r) => (r ? A.roles[r] || A.roles[r.replace(/ \d+$/, '')] || r : '—');
  const rows = [
    ['i:globe', R.country, a.cc.length ? <CountryLinks key="cc" lang={lang} keys={a.cc} what="as" sep=", " /> : '—', null, 'text'],
    a.ag ? ['i:flag', R.ag, a.ag, null, 'text', a.agName && a.agName !== a.ag ? a.agName : null] : null,
    ['i:status', R.status, A.st[STATUS_GROUP(a.status)] || a.status || '—', null, 'text'],
    a.type ? ['i:person', R.type, A.ty[a.type] || a.type, null, 'text'] : null,
    a.born ? ['i:cal', R.born, dateText(lang, a.born), null] : null,
    a.died ? ['i:cal', R.died, dateText(lang, a.died), null] : null,
    ['N', R.nf, num(lang, a.nf, 0), null, null, !a.nf && fl.length ? A.noSpace : null],
    a.tis ? ['Δt', R.tis, fmtDur(lang, a.tis, 3), null, null, a.now ? A.nowOn(date(lang, AS_RETRIEVED)) : null] : null,
    a.nEva ? ['N', R.ne, num(lang, a.nEva, 0), null] : null,
    a.eva ? ['Δt', R.eva, fmtEva(lang, a.eva), null] : null,
    a.first ? ['t₀', R.first, dateText(lang, a.first), null] : null,
    a.last && a.last !== a.first ? ['tₙ', R.last, dateText(lang, a.last), null] : null,
  ];
  return (
    <>
      <Masthead lang={lang} current="missions" altPath={`/astronauts/${slug}`} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={`/${lang}/missions`}>{A.back}</Link><span aria-hidden="true"> / </span><Link href={`/${lang}/astronauts`}>{A.title}</Link></nav>
        <header className="rec__head">
          <p className="rec__kicker">{A.kicker}</p>
          <h1 className="rec__title">{a.name}</h1>
          <p className="rec__des">{a.ag ? <span>{a.ag}</span> : null}<span className="flag">{A.st[STATUS_GROUP(a.status)] || a.status}</span>{a.now ? <span className="flag flag--ink">{A.nowOn(date(lang, AS_RETRIEVED))}</span> : null}{a.tis ? <span className="mono">{fmtDur(lang, a.tis, 2)}</span> : null}</p>
        </header>
        <div className="rec__grid">
          <div className="rec__data"><ElementBlock caption={A.rowsT} rows={rows} /></div>
          <div className="rec__model">
            {a.bio ? (
              <section aria-labelledby="bio-h" className="as__bio">
                <h2 id="bio-h" className="el__cap">{A.bioT}</h2>
                {(() => {
                  // Türkçe sayfada makine çevirisi (varsa), özgün İngilizce metin açılır kutuda
                  const lic = <a className="lnk" href={A.licUrl} rel="license noopener">{A.lic}</a>;
                  const tr = lang === 'tr' ? trOf(`as:${a.slug}`, a.bio) : null, paras = (s) => bioText(s).split(/\n+/).filter(Boolean).map((p, k) => <p key={k}>{p}</p>);
                  return tr ? (
                    <>
                      <div lang="tr">{paras(tr)}</div>
                      <p className="note">{A.mtNote} {lic}</p>
                      <details className="as__orig"><summary>{A.orig}</summary><div lang="en">{paras(a.bio)}</div></details>
                    </>
                  ) : <><div lang="en">{paras(a.bio)}</div><p className="note">{A.bioNote} {lic}</p></>;
                })()}
                <p className="note">{A.bioOld}</p>
                {a.wiki && /^https:\/\/[a-z]+\.wikipedia\.org\//.test(a.wiki) ? <p><a className="lnk" href={a.wiki} rel="noopener noreferrer">{wikiName(lang, a.wiki)}</a></p> : null}
              </section>
            ) : null}
          </div>
        </div>
        {fl.length ? (
          <section className="rec__sec" aria-labelledby="fl-h">
            <div className="sec__head"><h2 id="fl-h" className="sec__title">{A.flT}</h2></div>
            <div className="tbl" role="region" aria-label={tblName(lang, A.flT)} tabIndex={0}>
              <table className="tbl--text">
                <thead><tr><th scope="col">{A.flCols.date}</th><th scope="col">{A.flCols.name}</th><th scope="col">{A.flCols.role}</th><th scope="col">{A.flCols.sc}</th><th scope="col" className="r">{A.flCols.dur}</th></tr></thead>
                <tbody>
                  {fl.map(({ f, m, role: r, space, dur, now }) => (
                    <tr key={f.ll}>
                      <td className="mono">{f.d}</td>
                      <th scope="row">{m ? <Link href={`/${lang}/missions/${m.id}`}>{f.name}</Link> : f.name}{!space ? <span className="flag flag--sm">{A.noSpace}</span> : f.sub ? <span className="flag flag--sm">{A.sub}</span> : null}{m && m.ok === 'F' ? <span className="flag flag--sm flag--ink">{G.ok.F}</span> : null}</th>
                      <td>{role(r)}</td>
                      <td>{f.sc || '—'}</td>
                      <td className="r mono">{now ? A.still : space && dur ? fmtDur(lang, dur, 2) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
        <p className="note">{A.src(date(lang, AS_RETRIEVED))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
