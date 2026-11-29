// gezegen kaydı: başlık ve tür, fiziksel veriler ve yörünge (JPL; türetilenler işaretli), dokulu 3B küre, o cisme ulaşan bütün uzay araçları
// (GCAT lprcat + landercat: ne oldu, varış, yüzeyde kalış), kaynaklar
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import PlanetGlobe from '@/components/PlanetGlobe';
import { pageMeta } from '@/lib/seo';
import { LANGS } from '@/lib/config';
import { t, num, sig, date } from '@/lib/i18n';
import { BODIES, META, PL_RETRIEVED, PL_GCAT, bodyBySlug, derived, kindCounts, byDecade } from '@/lib/planets';

export const dynamicParams = false;
export function generateStaticParams() { return LANGS.flatMap((lang) => BODIES.map((b) => ({ lang, slug: b.slug }))); }
export async function generateMetadata({ params }) {
  const { lang, slug } = await params, b = bodyBySlug(slug); if (!b) return {};
  const P = t(lang).pl;
  return pageMeta(lang, `/planets/${slug}`, { title: P.names[slug], description: `${P.names[slug]} (${P.cls[META[slug].cls]}): ${num(lang, b.phys.r, 0)} km; ${P.missionsN(b.missions.length)}. JPL, GCAT.` });
}
const sci = (lang, x) => { const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${num(lang, m, 3)} × 10${String(e).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c] || c).join('')}`; };
export default async function Planet({ params }) {
  const { lang, slug } = await params, b = bodyBySlug(slug); if (!b) notFound();
  const L = t(lang), P = L.pl, R = P.rows, D = derived(b), Ph = b.phys, O = b.orbit, name = P.names[slug], isMoon = slug === 'moon';
  const phys = [
    ['R', R.r, num(lang, Ph.r, 1), 'km', null, P.rel(sig(lang, D.rRel, 3))],
    ['M', R.mass, sci(lang, Ph.mass), 'kg', null, P.rel(sig(lang, D.mRel, 3))],
    ['ρ', R.rho, num(lang, Ph.rho, 3), 'g/cm³'],
    ['g', R.g, num(lang, Ph.g, 2), 'm/s²', null, P.rel(sig(lang, D.gRel, 3))],
    ['vₑ', R.vesc, num(lang, Ph.vesc, 2), 'km/s'],
    ['', R.rot, sig(lang, D.rotH, 5), P.hours, null, D.retro ? P.retro : D.rotH > 48 ? `${num(lang, D.rotH / 24, 2)} ${P.days}` : null],
    b.obliquity != null ? ['', R.ob, num(lang, b.obliquity, 2), '°'] : null,
    b.temp != null ? ['', b.tempAt1bar ? R.temp1bar : R.temp, num(lang, b.temp, 0), 'K', null, `${num(lang, D.tempC, 0)} °C`] : null,
    b.pressure != null ? ['', R.p, sig(lang, b.pressure, 3), 'bar'] : null,
    ['', R.alb, num(lang, Ph.albedo, 3), null],
    !isMoon ? ['', R.moons, num(lang, b.moons, 0), null] : null,
  ];
  const orbit = [
    O.a != null ? ['a', R.a, sig(lang, O.a, 6), 'au', null, `${num(lang, D.aMkm, 1)} ${P.mkm}`] : ['a', R.aMoon, num(lang, O.aKm, 0), 'km'],
    ['e', R.e, num(lang, O.e, 4), null],
    ['i', R.i, num(lang, O.i, 3), '°'],
    ['P', R.per, isMoon ? num(lang, D.perD, 2) : sig(lang, Ph.perY, 6), isMoon ? P.days : P.years, null, !isMoon ? `${num(lang, D.perD, 0)} ${P.days}` : null],
    D.q != null ? ['', R.qQ, `${sig(lang, D.q, 4)} / ${sig(lang, D.Q, 4)}`, 'au'] : null,
  ];
  const K = kindCounts(b.missions), groups = byDecade(b.missions);
  return (
    <>
      <Masthead lang={lang} current="planets" altPath={`/planets/${slug}`} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label="breadcrumb"><Link href={`/${lang}/planets`}>{P.back}</Link></nav>
        <header className="rec__head">
          <h1 className="rec__title">{name}</h1>
          <p className="rec__des"><span>{P.cls[META[slug].cls]}</span>{b.missions.length ? <a className="flag flag--cobalt" href="#ms-h">{P.missionsN(b.missions.length)}</a> : null}</p>
        </header>
        <div className="rec__grid">
          <div className="rec__data">
            <ElementBlock caption={P.physT} rows={phys} />
            <ElementBlock caption={P.orbitT} rows={orbit} />
            <p className="el__note">{P.derivedNote}</p>
          </div>
          <div className="rec__model">
            <PlanetGlobe tex={META[slug].tex} ring={META[slug].ring || null} tilt={b.obliquity || 0} retro={D.retro} label={P.viewer(name)} loading={P.loading} error={P.error} hint={P.hint} />
          </div>
        </div>
        <section className="rec__sec" aria-labelledby="ms-h">
          <div className="sec__head"><h2 id="ms-h" className="sec__title">{P.msT}</h2></div>
          {b.missions.length ? (
            <>
              <p className="ca__lead">{P.msLead(num(lang, b.missions.length, 0), name)}</p>
              <p className="plm__kinds">{K.map(([k, n]) => <span key={k} className={`flag plm__k plm__k--${k}`}>{P.kinds[k]} <span className="mono">{num(lang, n, 0)}</span></span>)}</p>
              <div className="yrs">
                {groups.map(([dec, ms], gi) => (
                  <details key={dec} className="yrs__y" open={groups.length <= 3 || gi >= groups.length - 2}>
                    <summary><span className="mono">{dec}</span><span className="yrs__n">{P.missionsN(ms.length)}</span></summary>
                    <div className="tbl" role="region" aria-label={`${P.msT} ${dec}`} tabIndex={0}>
                      <table className="tbl--text">
                        <thead><tr><th scope="col">{P.cols.launch}</th><th scope="col">{P.cols.name}</th><th scope="col">{P.cols.owner}</th><th scope="col">{P.cols.what}</th><th scope="col">{P.cols.arrive}</th><th scope="col">{P.cols.surface}</th></tr></thead>
                        <tbody>
                          {ms.map((m) => { const sf = m.landings.find((x) => x.dur != null && /^L/.test(x.status || '')); return (
                            <tr key={m.tag}>
                              <td className="mono">{m.launch}</td>
                              <th scope="row">{m.name}{m.parts.length ? <span className="plm__parts">{m.parts.slice(0, 4).join(', ')}{m.parts.length > 4 ? '…' : ''}</span> : null}</th>
                              <td>{m.owner.join(', ')}</td>
                              <td>{m.kinds.map((k) => <span key={k} className={`flag flag--sm plm__k--${k}`}>{P.kinds[k]}</span>)}{m.inOrbit ? <span className="flag flag--sm flag--ink">{P.inOrbit}</span> : null}</td>
                              <td className="mono">{m.arrive || '—'}</td>
                              <td>{sf ? <>{sf.site ? `${sf.site} · ` : ''}{(sf.status === 'LC' ? P.surfActive : P.surfDays)(num(lang, sf.dur, sf.dur < 10 ? 1 : 0))}</> : '—'}</td>
                            </tr>
                          ); })}
                        </tbody>
                      </table>
                    </div>
                  </details>
                ))}
              </div>
              <p className="note">{P.msNote}</p>
            </>
          ) : <p className="ca__lead">{P.msNone} {P.msNoneLinks.map(([k, label]) => <Link key={k} className="lnk" href={`/${lang}/${k}`}>{label}</Link>).reduce((a, x) => (a.length ? [...a, ' · ', x] : [x]), [])}</p>}
        </section>
        <p className="note">{P.src(date(lang, PL_RETRIEVED), PL_GCAT)}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
