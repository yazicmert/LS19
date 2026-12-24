// fırlatma üssü kaydı: konum (küre), sayılar, yıllara göre fırlatmalar, roketler, rampalar, ulaşılan eğimler, konumun yakıt bedeli ve
// 1957'den bu yana bütün fırlatmalar (yıllara göre açılır). Veri: data/sites.json (GCAT, J. McDowell, CC BY 4.0).
import Link from 'next/link';
import { missionHref } from '@/lib/missionId';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import SiteGlobe from '@/components/SiteGlobe';
import ElementBlock from '@/components/ElementBlock';
import { YearBars, InclBars } from '@/components/SiteCharts';
import { pageMeta } from '@/lib/seo';
import { t, num, date, tblName } from '@/lib/i18n';
import { SITES, SITES_RETRIEVED, SITES_UPDATED, siteBySlug, countryName, globeSites, fmtLat, fmtLon, rocketHref, siteName } from '@/lib/sites';
import { siteSummary, inclHistogram, inclFromAz, siteFeatures } from '@/lib/launchsite';
import { withViz } from '@/components/viz';
import { siteViz } from '@/components/vizRows';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, slug } = await params, s = siteBySlug(slug); if (!s) return {};
  const L = t(lang).ls;
  return pageMeta(lang, `/launches/sites/${slug}`, { title: siteName(lang, s), description: `${siteName(lang, s)} (${countryName(lang, s.cc)}): ${L.launchesN(num(lang, s.stats.total, 0))}, ${s.stats.first.slice(0, 4)}–${s.stats.last.slice(0, 4)}. ${fmtLat(lang, s.lat)}, ${fmtLon(lang, s.lon)}.` });
}
export default async function Site({ params }) {
  const { lang, slug } = await params, s = siteBySlug(slug); if (!s) notFound();
  const T = t(lang), L = T.ls, St = s.stats, E = siteSummary(s), out = T.rk.out;
  const years = Object.entries(s.byYear).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), peak = years[0];
  const byYear = {}; for (const l of [...s.launches].reverse()) (byYear[l.d.slice(0, 4)] ||= []).push(l);
  const yearList = Object.keys(byYear).sort().reverse();
  const ir = E.range ? inclFromAz(s.lat, E.range.az) : null, Ft = L.feat, FS = siteFeatures(s, SITES_RETRIEVED), pct = (x, d = 0) => (lang === 'tr' ? `%${num(lang, 100 * x, d)}` : `${num(lang, 100 * x, d)}%`);
  const noPad = St.total - s.pads.reduce((n, p) => n + p.n, 0), aborts = s.aborts || [], hist = inclHistogram(s.launches);
  const feat = [
    ['i:globe', Ft.country, countryName(lang, s.cc), null, 'text'],
    ['i:flag', Ft.operator, s.operator ? `${s.operator.short}${s.operator.name && s.operator.name !== s.operator.short ? ` (${s.operator.name})` : ''}` : Ft.opNone, null, 'text', s.operator && s.operator.cls ? Ft.opCls[s.operator.cls] : null],
    ['i:cal', Ft.since, Ft.sinceVal(s.established, St.last.slice(0, 4), FS.active), null, 'text'],
    ['i:status', Ft.status, FS.active ? Ft.on : Ft.off, null, 'text', Ft.statusNote],
    ['i:box', Ft.kind, s.sea ? Ft.sea : Ft.land, null, 'text'],
    s.pads.length ? ['i:pin', Ft.pads, Ft.padsVal(num(lang, FS.pads.active, 0), num(lang, FS.pads.total, 0)), null, 'text'] : null,
    FS.orbits.length ? ['i:orbit', Ft.orbitsTop, FS.orbits.slice(0, 4).map((o) => `≈ ${o.deg}°${o.k ? ` (${Ft.oc[o.k]})` : ''} ${pct(o.share)}`).join(' · '), null, 'text'] : null,
  ];
  const eff = [
    ['vᵣ', L.eff.rot, num(lang, E.rot, 0), 'm/s'],
    ['iₘ', L.eff.minInc, num(lang, E.minInc, 1), '°'],
    ['Δv', L.eff.geo, num(lang, E.geoDv, 0), 'm/s'],
    ['+Δv', L.eff.extra, `+${num(lang, E.geoExtra, 0)}`, 'm/s'],
    E.range ? ['Az', L.eff.range, `${E.range.az.map((a) => num(lang, (a + 360) % 360, 1)).join('°–')}°`, null, null, `→ i ${num(lang, ir[0], 1)}°–${num(lang, ir[1], 1)}°`] : null,
  ];
  const stats = [['total', num(lang, St.total, 0)], ['success', num(lang, St.success, 0)], ['failure', num(lang, St.failure, 0)], ['deep', num(lang, St.deep, 0)], ['first', St.first], ['last', St.last]];
  return (
    <>
      <Masthead lang={lang} current="sites" altPath={`/launches/sites/${s.slug}`} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label="breadcrumb"><Link href={`/${lang}/launches/sites`}>{L.back}</Link></nav>
        <header className="rec__head">
          <h1 className="rec__title">{siteName(lang, s)}</h1>
          <p className="rec__des">
            <span>{countryName(lang, s.cc)}</span>
            <span className="mono">{fmtLat(lang, s.lat)}, {fmtLon(lang, s.lon)}</span>
            {s.sea ? <span className="flag">{L.sea}</span> : null}
          </p>
          {s.full && s.full !== siteName(lang, s) ? <p className="rec__sub" lang="en">{s.full.replace(/[\s,;]+$/, '')}</p> : null}
        </header>
        <div className="rec__grid">
          <div className="rec__data">
            <dl className="pr__stats">{stats.map(([k, v]) => <div key={k}><dt>{L.stats[k]}</dt><dd className="mono">{v}</dd></div>)}</dl>
            <ElementBlock caption={Ft.title} rows={feat} />
            <p className="ls__now"><b>{Ft.now}</b> {FS.rocketsNow.length ? FS.rocketsNow.map((r, k) => { const h = rocketHref(lang, r.slug); return <span key={r.name}>{k ? ', ' : ''}{h ? <Link href={h}>{r.name}</Link> : r.name} <span className="mono">{num(lang, r.n, 0)}</span></span>; }) : Ft.none}</p>
            <ElementBlock caption={L.effT} rows={withViz(eff, siteViz(lang, s, E, ir))} />
            <p className="el__note">{L.assume}</p>
          </div>
          <div className="rec__model"><SiteGlobe sites={globeSites(lang, L)} focus={s.slug} lang={lang} height={380} /></div>
        </div>

        <section className="rec__sec" aria-labelledby="yr-h">
          <div className="sec__head"><h2 id="yr-h" className="sec__title">{L.yearT}</h2></div>
          <p className="ca__lead">{L.yearLead(St.first.slice(0, 4), St.last.slice(0, 4), num(lang, peak[1], 0), peak[0])}</p>
          <YearBars lang={lang} byYear={Object.fromEntries(Object.entries(s.byYear).map(([y, v]) => [+y, v]))} label={L.yearT} />
        </section>

        {/* hiçbir fırlatması yörüngeye ulaşmamış üste (Bowen) boş grafik çizilmez */}
        {hist.some(Boolean) ? (
          <section className="rec__sec" aria-labelledby="inc-h">
            <div className="sec__head"><h2 id="inc-h" className="sec__title">{L.incT}</h2></div>
            <p className="ca__lead">{L.incLead(num(lang, Math.abs(s.lat), 1))}</p>
            <InclBars lang={lang} hist={hist} lat={s.lat} label={L.incT} />
          </section>
        ) : null}

        <div className="pr__cols">
          <section className="rec__sec" aria-labelledby="rk-h">
            <div className="sec__head"><h2 id="rk-h" className="sec__title">{L.rocketsT}</h2></div>
            <div className="tbl" role="region" aria-label={tblName(lang, L.rocketsT)} tabIndex={0}>
              <table>
                <thead><tr><th scope="col">{L.rkCols.name}</th><th scope="col" className="r">{L.rkCols.n}</th><th scope="col">{L.rkCols.share}</th></tr></thead>
                <tbody>
                  {s.rockets.map((r) => { const h = rocketHref(lang, r.slug), w = r.n / St.total; return (
                    <tr key={r.name}>
                      <th scope="row">{h ? <Link href={h}>{r.name}</Link> : r.name}</th>
                      <td className="r">{num(lang, r.n, 0)}</td>
                      <td className="pr__sh"><span className="pr__bar" aria-hidden="true"><span style={{ width: `${Math.max(0.6, 100 * w)}%` }} /></span><span className="mono">{pct(w, 1)}</span></td>
                    </tr>
                  ); })}
                </tbody>
              </table>
            </div>
          </section>
          {s.pads.length ? (
            <section className="rec__sec" aria-labelledby="pad-h">
              <div className="sec__head"><h2 id="pad-h" className="sec__title">{L.padsT}</h2></div>
              <div className="tbl" role="region" aria-label={tblName(lang, L.padsT)} tabIndex={0}>
                <table>
                  <thead><tr><th scope="col">{L.padCols.name}</th><th scope="col" className="r">{L.padCols.n}</th><th scope="col" className="r">{L.padCols.first}</th><th scope="col" className="r">{L.padCols.last}</th></tr></thead>
                  <tbody>
                    {/* GCAT rampa kodu: kısa adlar tekil değil (ELA4’ün kısa adı “ELA3”, Mahia’da iki rampa da “RLLC1”); fırlatma listesi de kodu yazar */}
                    {s.pads.map((p) => (
                      <tr key={p.code}><th scope="row" title={p.lat != null ? `${fmtLat(lang, p.lat)}, ${fmtLon(lang, p.lon)}` : undefined}>{p.code}</th><td className="r">{num(lang, p.n, 0)}</td><td className="r">{p.first ? p.first.slice(0, 4) : '—'}</td><td className="r">{p.last ? p.last.slice(0, 4) : '—'}</td></tr>
                    ))}
                    {noPad ? <tr><th scope="row" className="txt">{L.padNone}</th><td className="r">{num(lang, noPad, 0)}</td><td className="r">—</td><td className="r">—</td></tr> : null}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>

        <section className="rec__sec" aria-labelledby="ls-h">
          <div className="sec__head"><h2 id="ls-h" className="sec__title">{L.listT}</h2></div>
          <p className="ca__lead">{L.listLead(num(lang, St.total, 0))}</p>
          <div className="yrs">
            {yearList.map((y, k) => (
              <details key={y} className="yrs__y" open={k === 0}>
                <summary><span className="mono">{y}</span><span className="yrs__n">{L.launchesN(num(lang, byYear[y].length, 0))}</span></summary>
                <div className="tbl" role="region" aria-label={tblName(lang, `${L.listT} ${y}`)} tabIndex={0}>
                  <table className="tbl--text">
                    <thead><tr><th scope="col">{L.lcols.date}</th><th scope="col">{L.lcols.rocket}</th><th scope="col">{L.lcols.mission}</th><th scope="col">{L.lcols.pad}</th><th scope="col" className="r">{L.lcols.inc}</th><th scope="col">{L.lcols.out}</th></tr></thead>
                    <tbody>
                      {byYear[y].map((l) => { const h = rocketHref(lang, s.rockets.find((r) => r.name === l.lv)?.slug); return (
                        <tr key={l.tag}>
                          <td className="mono">{l.d}{l.t ? ` ${l.u ? '~' : ''}${l.t}` : ''}</td>
                          <td>{h ? <Link href={h}>{l.lv}</Link> : l.lv}</td>
                          <td>{l.m ? <Link href={missionHref(lang, l.tag)}>{l.m}</Link> : <Link href={missionHref(lang, l.tag)}>{l.tag}</Link>}{l.deep ? <span className="flag flag--sm">{L.deep}</span> : null}{l.air ? <span className="flag flag--sm">{L.air}</span> : null}</td>
                          <td className="mono">{l.pad || '—'}</td>
                          <td className="r mono">{l.inc != null ? `${num(lang, l.inc, 1)}°` : '—'}</td>
                          <td><span className={l.o === 'F' ? 'flag flag--sm flag--ink' : 'flag flag--sm'}>{out[l.o]}</span></td>
                        </tr>
                      ); })}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </div>
          {aborts.length ? (
            <>
              <h3 className="pr__h">{L.abortT}</h3>
              <p className="ca__lead">{L.abortLead}</p>
              <div className="tbl" role="region" aria-label={tblName(lang, L.abortT)} tabIndex={0}>
                <table className="tbl--text">
                  <thead><tr><th scope="col">{L.lcols.date}</th><th scope="col">{L.lcols.rocket}</th><th scope="col">{L.lcols.mission}</th><th scope="col">{L.lcols.pad}</th><th scope="col">{L.lcols.out}</th></tr></thead>
                  <tbody>{aborts.map((x) => <tr key={x.tag}><td className="mono">{x.d}{x.t ? ` ${x.t}` : ''}</td><td>{x.lv}</td><td><Link href={missionHref(lang, x.tag)}>{x.m || x.tag}</Link></td><td className="mono">{x.pad || '—'}</td><td><span className="flag flag--sm">{L.abortK[x.o]}</span></td></tr>)}</tbody>
                </table>
              </div>
            </>
          ) : null}
          <p className="note">{L.countNote}</p>
          <p className="note">{L.src(date(lang, SITES_RETRIEVED), SITES_UPDATED)} {L.gcat}: {s.gcat.join(', ')}.</p>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  );
}
