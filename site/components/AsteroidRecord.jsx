// asteroit kaydı (ortak; satırlar ve şemalar asteroidRows.jsx'te): başlık, yörünge ve belirsizlikleri, yörünge çözümü, fiziksel veri, şekil modeli (varsa; yoksa ölçekli yörünge
// çizimi), uzay görevleri, yakın geçişler, çarpma riski, tarihçe, kaynaklar. Radar ve uzay aracı modeli olan 33 cismin statik sayfası ve 1,59 milyonluk kataloğun
// (ışık eğrisi modeli olanlar dahil: lib/damit-katalog.js) istekle üretilen sayfası (app/[lang]/sb/[des]) bunu kullanır.
import { Fragment } from 'react';
import Link from 'next/link';
import Crumb from './Crumb';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import ModelViewer from '@/components/ModelViewer';
import Approaches from '@/components/Approaches';
import Timeline from '@/components/Timeline';
import Spectrum from '@/components/Spectrum';
import { spectrumOf } from '@/lib/spectra';
import { asteroidEvents } from '@/lib/history';
import { missionsFor } from '@/lib/missions';
import { craftById } from '@/lib/craft';
import { SMALL } from '@/lib/smallbodies';
import { LS19_URL } from '@/lib/config';
import { t, num, sig, date, dateText, clsName } from '@/lib/i18n';
import { ls19Link } from '@/lib/asteroids';
import { shapeUrl } from '@/lib/asteroit3b';
import { ArrowOut, ArrowRight } from '@/components/Icon';
import { OrbitPlan, withViz } from '@/components/viz';
import { orbitRows, physRows, solutionRows, riskRows, modelRows, recordViz, diameterEstimate, isListed } from '@/components/asteroidRows';

const isLightcurve = (M) => !!M && M.method === 'lightcurve';
const Ext = ({ href, children }) => <a href={href} rel="noopener">{children}<ArrowOut size={11} /></a>;
function Sec({ id, title, className = 'rec__sec', children }) {
  return (
    <section className={className} aria-labelledby={id}>
      <div className="sec__head"><h2 id={id} className="sec__title">{title}</h2></div>
      {children}
    </section>
  );
}

function Head({ lang, o, visits }) {
  const L = t(lang), F = L.ast.flags, Ms = L.ms;
  return (
    <header className="rec__head">
      <h1 className="rec__title">{o.name}</h1>
      <p className="rec__des">
        <span className="mono">{o.fullname}</span>
        <span>{clsName(lang, o.orbitClass)}</span>
        {o.neo ? <span className="flag">{F.neo}</span> : null}
        {o.pha ? <span className="flag flag--ink">{F.pha}</span> : null}
        {visits.length ? <a className="flag flag--cobalt" href="#ms-h">{visits.some((v) => v.status !== 'planned') ? Ms.flagVisited : Ms.flagPlanned}</a> : null}
      </p>
    </header>
  );
}

// şekil modelinin eşdeğer çapı JPL'nin çapından %25'ten çok ayrılıyorsa söylenir
function ModelDiff({ lang, M, diameter }) {
  if (!M || isLightcurve(M) || !diameter) return null;
  const d = Math.cbrt(M.dims.reduce((a, b) => a * b, 1)), ratio = d / diameter;
  return ratio < 0.8 || ratio > 1.25 ? <p className="el__note">{t(lang).ast.modelDiff(sig(lang, d, 2), sig(lang, diameter, 2))}</p> : null;
}
function DataColumn({ lang, o, vz }) {
  const A = t(lang).ast, M = o.model, est = diameterEstimate(lang, A, o.phys);
  return (
    <div className="rec__data">
      <ElementBlock caption={`${A.orbit} · ${A.epoch} ${dateText(lang, o.epoch.date)} TDB`} rows={withViz(orbitRows(lang, o), vz)} />
      <p className="el__note">{A.sigmaNote}</p>
      <ElementBlock caption={A.sol.title} rows={withViz(solutionRows(lang, o), vz)} />
      <ElementBlock caption={A.phys} rows={withViz(physRows(lang, o), vz)} />
      {est ? <p className="el__note">{A.dEstNote(est.lo, est.hi, est.unit)}</p> : null}
      {M ? <ElementBlock caption={A.model} rows={modelRows(lang, M)} /> : null}
      <ModelDiff lang={lang} M={M} diameter={o.phys.diameter} />
      {M && !isLightcurve(M) ? (
        <div className="rec__act">
          <a className="btn btn--cobalt" href={`${ls19Link(LS19_URL, o)}&lang=${lang}`} rel="noopener">{A.openLS19}<ArrowOut /></a>
          <p className="rec__actnote">{A.openLS19Note}</p>
        </div>
      ) : null}
    </div>
  );
}

function ShapeModel({ lang, M, name }) {
  const A = t(lang).ast, lc = isLightcurve(M), longest = M.dims ? Math.max(...M.dims) : null;
  return (
    <>
      <ModelViewer src={lc ? shapeUrl(M.des) : `/models/ast/${M.key}.glb`} shape={lc ? M.des : null} label={A.viewer(name)} loading={A.viewerLoading} error={A.viewerError} hint={A.viewerHint}
        scaleLabel={A.scale} scaleValue={longest ? `${sig(lang, longest, 3)} ${A.km}` : A.lc.noSize} />
      {lc ? <p className="mv__made"><strong>{A.lc.made}</strong> {A.lc.note(M.convex)} {M.checked ? A.lc.checked : A.lc.unchecked} {A.lc.src} {M.links.map(([ad, u], i) => <Fragment key={u}>{i ? ', ' : ''}<Ext href={u}>{ad}</Ext></Fragment>)}</p> : null}
    </>
  );
}

function SpectrumSection({ lang, o, spec }) {
  const Sp = t(lang).ast.spec, norm = num(lang, spec.norm, 2);
  const notes = [spec.cls ? Sp.cls(spec.cls) : null, spec.nirOnly ? Sp.nirOnly : null, spec.r.includes(null) ? Sp.gaps : null];
  return (
    <Sec id="spec-h" title={Sp.title}>
      <p className="ca__lead">{Sp.lead(norm)}</p>
      <Spectrum lang={lang} s={spec} label={Sp.aria(o.name || o.fullname, norm, ...spec.range.map((w) => num(lang, w, 2)))} xLabel={Sp.x} yLabel={Sp.y} />
      <p className="note">{notes.filter(Boolean).join(' ')}</p>
    </Sec>
  );
}

const eventDate = (lang, e) => dateText(lang, e.prec === 'year' ? e.date.slice(0, 4) : e.prec === 'month' ? e.date.slice(0, 7) : e.date);
function Visit({ lang, visit: { mission: m, target, status, closest } }) {
  const L = t(lang), Ms = L.ms, planned = status === 'planned';
  const ev = [...target.events].sort((a, b) => (a.date < b.date ? -1 : 1)), first = ev[0], last = ev[ev.length - 1];
  return (
    <li className="ms__item">
      <h3 className="ms__name">{m.ms ? <Link href={`/${lang}/missions/${m.ms}`}>{m.name}</Link> : m.name}</h3>
      <p className="ms__tags"><span className="flag">{m.agency}</span><span className={planned ? 'flag' : 'flag flag--ink'}>{Ms.status[status]}</span></p>
      <dl className="ms__facts">
        <div><dt>{Ms.role}</dt><dd>{Ms.roles[target.role]}</dd></div>
        <div><dt>{planned ? Ms.when : Ms.dates}</dt><dd className="mono">{first === last ? eventDate(lang, first) : `${eventDate(lang, first)} – ${eventDate(lang, last)}`}</dd></div>
        {closest != null ? <div><dt>{Ms.closest}</dt><dd className="mono">{`≈ ${num(lang, closest, closest < 10 ? 1 : 0)} ${L.ast.km}`}</dd></div> : null}
        <div><dt>{Ms.launch}</dt><dd className="mono">{dateText(lang, m.launch)}</dd></div>
      </dl>
      <p className="ms__desc">{m[lang] || m.en}</p>
      <p className="lcd__alinks">{craftById(m.ms) ? <Link className="lnk" href={`/${lang}/planets/craft/${m.ms}`}>{L.gv.craft}</Link> : null}{m.url ? <a className="lnk" href={m.url} rel="noopener">{Ms.agencySite}<ArrowOut size={11} /></a> : null}</p>
    </li>
  );
}
function Visits({ lang, o, visits }) {
  const Ms = t(lang).ms, sb = SMALL.find((x) => x.des === o.des);
  return (
    <Sec id="ms-h" title={Ms.title}>
      <p className="ca__lead">{Ms.lead(o.name, visits.length)}</p>
      {sb ? <p className="ca__lead"><Link className="lnk" href={`/${lang}/planets/small-bodies/${sb.slug}`}>{Ms.sbLink}</Link></p> : null}
      <ul className="ms">{visits.map((v) => <Visit key={v.mission.id} lang={lang} visit={v} />)}</ul>
      <p className="note">{Ms.note}</p>
    </Sec>
  );
}

function Risk({ lang, o, vz }) {
  const R = t(lang).ast.risk, sen = o.sentry;
  return (
    <Sec id="risk-h" title={R.title} className="rec__sec rec__risk">
      {isListed(o) ? (<><p className="ca__lead">{R.listedLead}</p><ElementBlock rows={withViz(riskRows(lang, sen), vz)} /></>)
        : <p className="ca__lead">{sen.status === 'removed' ? R.removed(date(lang, sen.removed)) : R.none}</p>}
    </Sec>
  );
}

function Sources({ lang, o, cad, retrieved, spec, hasApproaches }) {
  const L = t(lang), A = L.ast, Sp = A.spec, M = o.model, des = encodeURIComponent(o.des), on = date(lang, retrieved);
  return (
    <section className="rec__src" aria-labelledby="src-h">
      <h2 id="src-h" className="rec__srch">{A.sources}</h2>
      <ul>
        <li>{A.srcOrbit(on)} <Ext href={`https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${des}`}>JPL SBDB</Ext></li>
        {hasApproaches ? <li>{A.srcCad(on)} <Ext href={`https://ssd-api.jpl.nasa.gov/cad.api?des=${des}&date-min=${cad.range[0]}&date-max=${cad.range[1]}&dist-max=${cad.maxAu}`}>CAD API</Ext></li> : null}
        {o.sentry ? <li>{A.srcSentry(on)} <Ext href={`https://ssd-api.jpl.nasa.gov/sentry.api?des=${des}`}>Sentry API</Ext></li> : null}
        {spec ? <li>{Sp.src}{(spec.survey ? Sp.orig(spec.survey) : Sp.origNone).replace(/\.?$/, '.')} <Ext href="https://doi.org/10.1051/0004-6361/202243587">A&amp;A 665, A26</Ext></li> : null}
        {M ? <li>{A.srcModel}: {M.source[lang]}. <Link href={`/${lang}/sources`}>{L.nav.sources}<ArrowRight size={11} /></Link></li> : null}
      </ul>
    </section>
  );
}

export default function AsteroidRecord({ lang, o, retrieved, today = retrieved, cad, missions, altPath, back }) {
  const L = t(lang), A = L.ast, E = o.elements, vz = recordViz(lang, o);
  const spec = spectrumOf(o), visits = missionsFor(o.des, missions, retrieved), hasApproaches = o.neo || o.approaches.length > 0;
  return (
    <>
      <Masthead lang={lang} current="asteroids" altPath={altPath} />
      <main id="main" className="wrap rec">
        <Crumb lang={lang} path={[[back.path, back.label]]} here={o.name} />
        <Head lang={lang} o={o} visits={visits} />
        <div className="rec__grid">
          <DataColumn lang={lang} o={o} vz={vz} />
          <div className="rec__model">
            {o.model ? <ShapeModel lang={lang} M={o.model} name={o.name} /> : null}
            <OrbitPlan a={E.a} e={E.e} q={E.q} i={E.i} w={E.w} om={E.om} lang={lang} name={o.name} />
          </div>
        </div>
        {spec ? <SpectrumSection lang={lang} o={o} spec={spec} /> : null}
        {visits.length ? <Visits lang={lang} o={o} visits={visits} /> : null}
        {hasApproaches ? <Sec id="ca-h" title={A.ca.title}><Approaches lang={lang} list={o.approaches} cad={cad} today={today} /></Sec> : null}
        {o.sentry ? <Risk lang={lang} o={o} vz={vz} /> : null}
        <Sec id="hist-h" title={L.hist.title}>
          <p className="ca__lead">{L.hist.lead}</p>
          <Timeline lang={lang} events={asteroidEvents(o, lang, retrieved, missions)} today={retrieved} headingId="hist-h" />
          {visits.length ? <p className="note">{L.hist.srcNote}</p> : null}
        </Sec>
        <Sources lang={lang} o={o} cad={cad} retrieved={retrieved} spec={spec} hasApproaches={hasApproaches} />
      </main>
      <Footer lang={lang} />
    </>
  );
}
