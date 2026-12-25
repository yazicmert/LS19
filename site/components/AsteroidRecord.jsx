// asteroit kaydı (ortak): başlık, yörünge ve belirsizlikleri, yörünge çözümü, fiziksel veri, şekil modeli (varsa; yoksa ölçekli yörünge
// çizimi), uzay görevleri, yakın geçişler, çarpma riski, tarihçe, kaynaklar. Radar ve uzay aracı modeli olan 33 cismin statik sayfası ve 1,59 milyonluk kataloğun
// (ışık eğrisi modeli olanlar dahil: lib/damit-katalog.js) istekle üretilen sayfası (app/[lang]/sb/[des]) bunu kullanır.
import { Fragment } from 'react';
import Link from 'next/link';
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
import { SMALL } from '@/lib/smallbodies';
import { LS19_URL } from '@/lib/config';
import { t, num, sig, sci, date, dateText, clsName } from '@/lib/i18n';
import { sizeEstimate, oddsOf } from '@/lib/jpl';
import { auKm, ls19Link } from '@/lib/asteroids';
import { shapeUrl } from '@/lib/damit';
import { isOpen } from '@/lib/conic';
import { ArrowOut, ArrowRight } from '@/components/Icon';
import { OrbitTop, OrbitPlan, Incl, Node, ArgPeri, MeanAnom, Ticks, Ladder, Scale, Size, Spin, Albedo, Arc, Odds, withViz, LD_KM } from '@/components/viz';

// kaynağın verdiği basamak kadar (en çok max): 14.28 saat "14,2800" diye olduğundan kesin gösterilmez
const given = (lang, x, max) => (x == null ? null : num(lang, x, Math.min(max, (String(x).split('.')[1] || '').length)));
const fmtE = (lang, e) => dateText(lang, e.prec === 'year' ? e.date.slice(0, 4) : e.prec === 'month' ? e.date.slice(0, 7) : e.date);
export default function AsteroidRecord({ lang, o, retrieved, today = retrieved, cad, missions, altPath, back }) {
  const L = t(lang), A = L.ast, E = o.elements, Sg = o.sigma || {}, P = o.phys, M = o.model, el = A.el, So = o.solution || {}, R = A.risk, sen = o.sentry;
  const pm = (k) => (Sg[k] != null ? `± ${sci(lang, Sg[k])}` : null);
  const spec = spectrumOf(o), Sp = A.spec;
  const moidKm = auKm(o.moid), lc = !!M && M.method === 'lightcurve', longest = M && M.dims ? Math.max(...M.dims) : null, visits = missionsFor(o.des, missions, retrieved), Ms = L.ms;
  // çapı ölçülmemiş cisim: H'den tahmin, varsayımıyla birlikte. Şekil modelinin eşdeğer çapı JPL'nin çapından %25'ten çok ayrılıyorsa söylenir
  const est = P.diameter == null ? sizeEstimate(P.H) : null, eu = est && est.d < 1 ? 1000 : 1;
  const mD = M && !lc ? Math.cbrt(M.dims.reduce((a, b) => a * b, 1)) : null, off = mD && P.diameter ? mD / P.diameter : 1;
  const orbit = [
    ['a', el.a, num(lang, E.a, 6), 'au', null, pm('a')],
    ['e', el.e, num(lang, E.e, 6), null, null, pm('e')],
    ['i', el.i, num(lang, E.i, 4), '°', null, pm('i')],
    ['Ω', el.om, num(lang, E.om, 4), '°', null, pm('om')],
    ['ω', el.w, num(lang, E.w, 4), '°', null, pm('w')],
    ['M', el.ma, num(lang, E.ma, 4), '°', null, pm('ma')],
    ['q', el.q, num(lang, E.q, 6), 'au', null, pm('q')],
    ['Q', el.ad, num(lang, E.ad, 6), 'au', null, pm('ad')],
    ['P', el.per, num(lang, E.per, 1), A.days, null, pm('per')],
    ['MOID', el.moid, sig(lang, o.moid, 4), moidKm != null && moidKm < 1e8 ? `au · ${num(lang, moidKm, 0)} ${A.km}` : 'au'],
  ];
  const phys = [
    ['H', el.H, num(lang, P.H, 2), null],
    est ? ['D', A.dEst, `≈ ${sig(lang, est.d * eu, 2)}`, eu > 1 ? A.m : A.km, null, A.dEstSub] : ['D', el.D, sig(lang, P.diameter, 3), A.km],
    ['T', el.rot, given(lang, P.rotPer, 4), A.hours],
    ['pᵥ', el.alb, given(lang, P.albedo, 3), null],
    ['λ', el.spec, [P.specB && `SMASS ${P.specB}`, P.specT && `Tholen ${P.specT}`].filter(Boolean).join(' · ') || null, null],
  ];
  const S = A.sol, u = o.conditionCode == null ? null : Number(o.conditionCode);
  const solution = [
    ['i:tag', S.id, So.id, null],
    ['i:cal', S.date, dateText(lang, So.date), null],
    ['i:eye', S.obs, num(lang, So.nObs, 0), null],
    (So.nDel || So.nDop) ? ['i:eye', S.radar, `${num(lang, So.nDel || 0, 0)} / ${num(lang, So.nDop || 0, 0)}`, null] : null,
    ['Δt', S.arc, So.first && So.last ? `${dateText(lang, So.first)} – ${dateText(lang, So.last)}` : null, null, null, o.dataArc != null ? `${num(lang, o.dataArc, 0)} ${o.dataArc === 1 ? A.day1 : A.days}` : null],
    ['σ', S.rms, num(lang, So.rms, 3), '″'],
    ['U', S.u, u == null ? null : String(u), null, null, S.uMeaning(u)],
  ];
  const risk = sen && sen.status === 'listed' ? [
    ['Pᵢ', R.ip, sci(lang, sen.ip, 3), null, null, sen.ip > 0 ? R.oneIn(num(lang, oddsOf(sen.ip), 0)) : null],
    ['PS', R.psCum, num(lang, sen.psCum, 2), null],
    ['PSₘ', R.psMax, num(lang, sen.psMax, 2), null],
    ['TS', R.tsMax, sen.tsMax == null ? R.tsNone : String(sen.tsMax), null, null, sen.tsMax == null ? R.tsNoneWhy : null],   // boş: 100 yıldan uzak çarpmalar, ölçeğin dışında (0 değil)
    ['N', R.nImp, num(lang, sen.nImp, 0), null],
    sen.years ? ['i:cal', R.years, sen.years[0] === sen.years[1] ? String(sen.years[0]) : `${sen.years[0]}–${sen.years[1]}`, null] : null,
    ['i:cal', R.computed, sen.computed, null],
  ] : null;
  // değişken şemaları (etikete göre): kaydın gerçek değerleriyle
  const V = L.viz, tr = lang === 'tr', ld = (au) => (au * 149597870.7) / LD_KM;
  const pal = (v) => <Scale v={v} min={-10} max={2} zero={0} lang={lang} label={num(lang, v, 2)} ticks={[[-10, '−10'], [-6, '−6'], [-2, '−2'], [0, '0'], [2, '+2']]} left={tr ? 'arka plan riskinin altında' : 'below background'} right={tr ? 'üstünde' : 'above'} />;
  // açık yol (e ≥ 1; HYA sınıfı): günöte, dönem ve "bir turun payı" (M) yok, a uzaklık ortalaması değil → o şemalar çizilmez
  const open = isOpen(E.e), top = (mark) => <OrbitTop a={E.a} e={E.e} q={E.q} mark={mark} lang={lang} />;
  const vz = {
    [el.a]: open ? null : { node: top('a'), text: V.a },
    [el.e]: open && E.a == null ? null : { node: top('e'), text: open ? V.eOpen : V.e('sun') },
    [el.i]: { node: <Incl i={E.i} lang={lang} />, text: V.i('ecliptic') },
    [el.om]: { node: <Node om={E.om} lang={lang} />, text: V.om('ecliptic') },
    [el.w]: { node: <ArgPeri w={E.w} e={E.e} lang={lang} />, text: V.w('sun') },
    [el.ma]: open ? null : { node: <MeanAnom M={E.ma} lang={lang} />, text: V.ma('sun') },
    [el.q]: { node: top('q'), text: V.q },
    [el.ad]: open ? null : { node: top('Q'), text: V.Q },
    [el.per]: open ? null : { node: <Ticks value={E.per} unit={365.25} lang={lang} unitLabel={tr ? 'Dünya yılı: 365,25 gün' : 'Earth year: 365.25 days'} valueLabel={`P = ${num(lang, E.per, 1)} ${A.days}`} />, text: V.per },
    [el.moid]: o.moid != null ? { node: <Ladder ld={ld(o.moid)} lang={lang} label={`MOID = ${sig(lang, ld(o.moid), 3)} ${tr ? 'Ay uzaklığı' : 'lunar distances'}`} />, text: V.moid } : null,
    [el.H]: P.H != null ? { node: <Scale v={P.H} min={Math.min(0, Math.floor(P.H))} max={Math.max(30, Math.ceil(P.H))} lang={lang} label={`H = ${num(lang, P.H, 2)}`} ticks={[[0, '0'], [10, '10'], [17.75, '1 km'], [22, '140 m'], [30, '30']]} left={tr ? 'parlak' : 'bright'} right={tr ? 'sönük' : 'faint'} />, text: V.H } : null,
    [el.D]: P.diameter != null ? { node: <Size km={P.diameter} lang={lang} />, text: V.D } : null,
    [el.rot]: P.rotPer != null ? { node: <Spin h={P.rotPer} lang={lang} />, text: V.rot } : null,
    [el.alb]: P.albedo != null ? { node: <Albedo p={P.albedo} lang={lang} />, text: V.alb } : null,
    [S.u]: u != null ? { node: <Scale v={u} min={-0.5} max={9.5} boxes={10} lang={lang} label={`U = ${u}`} ticks={[[0, '0'], [9, '9']]} left={tr ? 'iyi bilinen' : 'well known'} right={tr ? 'zayıf bilinen' : 'poorly known'} />, text: V.U } : null,
    [S.arc]: So.first && So.last ? { node: <Arc first={So.first} last={So.last} lang={lang} />, text: V.arc } : null,
    ...(sen && sen.status === 'listed' ? {
      [R.ip]: { node: <Odds ip={sen.ip} lang={lang} />, text: V.ip },
      [R.psCum]: { node: pal(sen.psCum), text: V.ps },
      [R.psMax]: { node: pal(sen.psMax), text: V.ps },
      [R.tsMax]: sen.tsMax != null ? { node: <Scale v={sen.tsMax} min={-0.5} max={10.5} boxes={11} lang={lang} label={`${sen.tsMax}`} ticks={[[0, '0'], [10, '10']]} />, text: V.ts } : null,
    } : {}),
  };
  const model = M ? [
    ['i:doc', el.method, A.methodLong[M.method], null, 'text'],
    M.dims ? ['L', el.dims, M.dims.map((x) => sig(lang, x, 3)).join(' × '), A.km] : ['L', A.lc.ratio, M.ratio.map((x) => num(lang, x, 2)).join(' : '), null],
    lc ? ['β', A.lc.pole, `λ ${num(lang, M.pole[0], 0)}°, β ${num(lang, M.pole[1], 0)}°`, null] : null,
    ['N△', el.tris, num(lang, M.tris, 0), null],
    ['i:doc', el.src, M.source[lang], null, 'text'],
  ] : null;
  return (
    <>
      <Masthead lang={lang} current="asteroids" altPath={altPath} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={back.href}>{back.label}</Link></nav>
        <header className="rec__head">
          <h1 className="rec__title">{o.name}</h1>
          <p className="rec__des">
            <span className="mono">{o.fullname}</span>
            <span>{clsName(lang, o.orbitClass)}</span>
            {o.neo ? <span className="flag">{A.flags.neo}</span> : null}
            {o.pha ? <span className="flag flag--ink">{A.flags.pha}</span> : null}
            {visits.length ? <a className="flag flag--cobalt" href="#ms-h">{visits.some((v) => v.status !== 'planned') ? Ms.flagVisited : Ms.flagPlanned}</a> : null}
          </p>
        </header>
        <div className="rec__grid">
          <div className="rec__data">
            <ElementBlock caption={`${A.orbit} · ${A.epoch} ${dateText(lang, o.epoch.date)} TDB`} rows={withViz(orbit, vz)} />
            <p className="el__note">{A.sigmaNote}</p>
            <ElementBlock caption={S.title} rows={withViz(solution, vz)} />
            <ElementBlock caption={A.phys} rows={withViz(phys, vz)} />
            {est ? <p className="el__note">{A.dEstNote(sig(lang, est.lo * eu, 2), sig(lang, est.hi * eu, 2), eu > 1 ? A.m : A.km)}</p> : null}
            {model ? <ElementBlock caption={A.model} rows={model.filter(Boolean)} /> : null}
            {off < 0.8 || off > 1.25 ? <p className="el__note">{A.modelDiff(sig(lang, mD, 2), sig(lang, P.diameter, 2))}</p> : null}
            {M && !lc ? (
              <div className="rec__act">
                <a className="btn btn--cobalt" href={`${ls19Link(LS19_URL, o)}&lang=${lang}`} rel="noopener">{A.openLS19}<ArrowOut /></a>
                <p className="rec__actnote">{A.openLS19Note}</p>
              </div>
            ) : null}
          </div>
          <div className="rec__model">
            {M ? (<>
              <ModelViewer src={lc ? shapeUrl(M.des) : `/models/ast/${M.key}.glb`} shape={lc ? M.des : null} label={A.viewer(o.name)} loading={A.viewerLoading} error={A.viewerError} hint={A.viewerHint}
                scaleLabel={A.scale} scaleValue={longest ? `${sig(lang, longest, 3)} ${A.km}` : A.lc.noSize} />
              {lc ? <p className="mv__made"><strong>{A.lc.made}</strong> {A.lc.note(M.convex)} {M.checked ? A.lc.checked : A.lc.unchecked} {A.lc.src} {M.links.map(([ad, u], i) => <Fragment key={u}>{i ? ', ' : ''}<a href={u} rel="noopener">{ad}<ArrowOut size={11} /></a></Fragment>)}</p> : null}
              <OrbitPlan a={E.a} e={E.e} q={E.q} i={E.i} w={E.w} om={E.om} lang={lang} name={o.name} />
            </>) : <OrbitPlan a={E.a} e={E.e} q={E.q} i={E.i} w={E.w} om={E.om} lang={lang} name={o.name} />}
          </div>
        </div>
        {spec ? (
          <section className="rec__sec" aria-labelledby="spec-h">
            <div className="sec__head"><h2 id="spec-h" className="sec__title">{Sp.title}</h2></div>
            <p className="ca__lead">{Sp.lead(num(lang, spec.norm, 2))}</p>
            <Spectrum lang={lang} s={spec} label={Sp.aria(o.name || o.fullname, num(lang, spec.norm, 2), ...spec.range.map((w) => num(lang, w, 2)))} xLabel={Sp.x} yLabel={Sp.y} />
            <p className="note">{[spec.cls ? Sp.cls(spec.cls) : null, spec.nirOnly ? Sp.nirOnly : null, spec.r.includes(null) ? Sp.gaps : null].filter(Boolean).join(' ')}</p>
          </section>
        ) : null}
        {visits.length ? (
          <section className="rec__sec" aria-labelledby="ms-h">
            <div className="sec__head"><h2 id="ms-h" className="sec__title">{Ms.title}</h2></div>
            <p className="ca__lead">{Ms.lead(o.name, visits.length)}</p>
            {(() => { const sb = SMALL.find((x) => x.des === o.des); return sb ? <p className="ca__lead"><Link className="lnk" href={`/${lang}/planets/small-bodies/${sb.slug}`}>{Ms.sbLink}</Link></p> : null; })()}
            <ul className="ms">
              {visits.map(({ mission: m, target: tg, status, closest }) => {
                const ev = [...tg.events].sort((a, b) => (a.date < b.date ? -1 : 1)), a = ev[0], z = ev[ev.length - 1];
                return (
                  <li key={m.id} className="ms__item">
                    <h3 className="ms__name">{m.url ? <a href={m.url} rel="noopener">{m.name}<ArrowOut size={13} /></a> : m.name}</h3>
                    <p className="ms__tags"><span className="flag">{m.agency}</span><span className={status === 'planned' ? 'flag' : 'flag flag--ink'}>{Ms.status[status]}</span></p>
                    <dl className="ms__facts">
                      <div><dt>{Ms.role}</dt><dd>{Ms.roles[tg.role]}</dd></div>
                      <div><dt>{status === 'planned' ? Ms.when : Ms.dates}</dt><dd className="mono">{a === z ? fmtE(lang, a) : `${fmtE(lang, a)} – ${fmtE(lang, z)}`}</dd></div>
                      {closest != null ? <div><dt>{Ms.closest}</dt><dd className="mono">{`≈ ${num(lang, closest, closest < 10 ? 1 : 0)} ${A.km}`}</dd></div> : null}
                      <div><dt>{Ms.launch}</dt><dd className="mono">{dateText(lang, m.launch)}</dd></div>
                    </dl>
                    <p className="ms__desc">{m[lang] || m.en}</p>
                  </li>
                );
              })}
            </ul>
            <p className="note">{Ms.note}</p>
          </section>
        ) : null}
        {o.neo || o.approaches.length ? (
          <section className="rec__sec" aria-labelledby="ca-h">
            <div className="sec__head"><h2 id="ca-h" className="sec__title">{A.ca.title}</h2></div>
            <Approaches lang={lang} list={o.approaches} cad={cad} today={today} />
          </section>
        ) : null}
        {sen ? (
          <section className="rec__sec rec__risk" aria-labelledby="risk-h">
            <div className="sec__head"><h2 id="risk-h" className="sec__title">{R.title}</h2></div>
            {risk ? (<><p className="ca__lead">{R.listedLead}</p><ElementBlock rows={withViz(risk, vz)} /></>)
              : <p className="ca__lead">{sen.status === 'removed' ? R.removed(date(lang, sen.removed)) : R.none}</p>}
          </section>
        ) : null}
        <section className="rec__sec" aria-labelledby="hist-h">
          <div className="sec__head"><h2 id="hist-h" className="sec__title">{L.hist.title}</h2></div>
          <p className="ca__lead">{L.hist.lead}</p>
          <Timeline lang={lang} events={asteroidEvents(o, lang, retrieved, missions)} today={retrieved} headingId="hist-h" />
          {visits.length ? <p className="note">{L.hist.srcNote}</p> : null}
        </section>
        <section className="rec__src" aria-labelledby="src-h">
          <h2 id="src-h" className="rec__srch">{A.sources}</h2>
          <ul>
            <li>{A.srcOrbit(date(lang, retrieved))} <a href={`https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(o.des)}`} rel="noopener">JPL SBDB<ArrowOut size={11} /></a></li>
            {o.neo || o.approaches.length ? <li>{A.srcCad(date(lang, retrieved))} <a href={`https://ssd-api.jpl.nasa.gov/cad.api?des=${encodeURIComponent(o.des)}&date-min=${cad.range[0]}&date-max=${cad.range[1]}&dist-max=${cad.maxAu}`} rel="noopener">CAD API<ArrowOut size={11} /></a></li> : null}
            {sen ? <li>{A.srcSentry(date(lang, retrieved))} <a href={`https://ssd-api.jpl.nasa.gov/sentry.api?des=${encodeURIComponent(o.des)}`} rel="noopener">Sentry API<ArrowOut size={11} /></a></li> : null}
            {spec ? <li>{Sp.src}{(spec.survey ? Sp.orig(spec.survey) : Sp.origNone).replace(/\.?$/, '.')} <a href="https://doi.org/10.1051/0004-6361/202243587" rel="noopener">A&amp;A 665, A26<ArrowOut size={11} /></a></li> : null}
            {M ? <li>{A.srcModel}: {M.source[lang]}. <Link href={`/${lang}/sources`}>{L.nav.sources}<ArrowRight size={11} /></Link></li> : null}
          </ul>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  );
}
