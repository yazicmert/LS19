// büyük uydu kaydı: fiziksel veriler (JPL GM ve yarıçaptan türetilenler işaretli), yörünge, keşif, dokulu küre ya da şekil modeli (NASA Eyes),
// kendi etki alanına giren uzay araçları (GCAT), kaynaklar
import Link from 'next/link';
import Crumb from '@/components/Crumb';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import PlanetGlobe from '@/components/PlanetGlobe';
import TexPreload from '@/components/TexPreload';
import ModelViewer from '@/components/ModelViewer';
import MissionTable from '@/components/MissionTable';
import SpectrumSection from '@/components/SpectrumSection';
import TrajectoryScene from '@/components/TrajectoryScene';
import { withViz } from '@/components/viz';
import { moonViz } from '@/components/vizRows';
import { pageMeta } from '@/lib/seo';
import { t, num, sig, date } from '@/lib/i18n';
import { MOON_META, MOON_PAGES, PL_RETRIEVED, PL_GCAT, moonBySlug, moonDerived } from '@/lib/planets';
import { moonSpectrumOf } from '@/lib/spectra';
import { sceneTracks, sceneBody, TJ_RETRIEVED } from '@/lib/trajectories';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, slug, moon } = await params, { body, m } = moonBySlug(slug, moon); if (!m) return {};
  const L = t(lang), M = L.mo;
  return pageMeta(lang, `/planets/${slug}/${moon}`, { title: m.name, description: `${M.of(L.pl.names[slug])}: ${m.r != null ? `${num(lang, m.r, 0)} km, ` : ''}${num(lang, m.a, 0)} km; ${m.year || ''} ${m.by || ''}. JPL, GCAT.`.trim() });
}
const tjStrings = (T) => ({ aria: T.aria, loading: T.loading, error: T.error, play: T.play, pause: T.pause, speed: T.speed, follow: T.follow, hint: T.hint, legend: T.legend, allMissions: T.allMissions, seg: T.seg, note: T.note, schemNote: T.schemNote });
const sci = (lang, x) => { const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${num(lang, m, 3)} × 10${String(e).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹⁻'['0123456789-'.indexOf(c)] || c).join('')}`; };
export default async function Moon({ params }) {
  const { lang, slug, moon } = await params, { body, m } = moonBySlug(slug, moon); if (!m) notFound();
  const L = t(lang), M = L.mo, P = L.pl, R = M.rows, D = moonDerived(m), meta = MOON_META[moon] || {}, planet = P.names[slug], ms = m.missions || [], spec = moonSpectrumOf(slug, moon);
  const phys = [
    m.r != null ? ['R', R.r, num(lang, m.r, 1), 'km', null, M.rel(sig(lang, D.rRel, 3))] : null,
    D.mass != null ? ['M', R.mass, sci(lang, D.mass), 'kg'] : null,
    m.rho != null ? ['ρ', R.rho, num(lang, m.rho, 3), 'g/cm³'] : null,
    D.g != null ? ['g', R.g, sig(lang, D.g, 3), 'm/s²'] : null,
    D.vesc != null ? ['vₑ', R.vesc, sig(lang, D.vesc, 3), 'km/s'] : null,
  ];
  const orbit = [
    ['a', R.a, num(lang, m.a, 0), 'km', null, `${num(lang, m.a / (body.phys.rEq || body.phys.r), 1)} × R`],
    ['e', R.e, num(lang, m.e, 4), null],
    ['i', R.i, num(lang, m.i, 2), '°', null, D.retro ? M.retroNote : null],
    ['P', R.P, Math.abs(m.P) < 1 ? num(lang, Math.abs(m.P), 4) : sig(lang, Math.abs(m.P), 6), M.days, null, Math.abs(m.P) < 3 ? `${num(lang, Math.abs(m.P) * 24, 1)} ${M.hours}` : null],
    ['i:orbit', R.frame, M.frames[m.frame] || m.frame, null],
  ];
  const vz = moonViz(lang, body, slug, m);   // değişken şemaları (etikete göre)
  const disc = [m.n ? ['#', R.n, m.n, null] : null, m.year ? ['i:cal', R.year, String(m.year), null] : null, m.by ? ['i:person', R.by, m.by, null] : null, m.des ? ['i:tag', R.des, m.des, null] : null];
  return (
    <>
      <Masthead lang={lang} current="planets" altPath={`/planets/${slug}/${moon}`} />
      <main id="main" className="wrap rec">
        <Crumb lang={lang} path={[['/planets', P.back], [`/planets/${slug}#mo-h`, planet]]} here={m.name} />
        <header className="rec__head">
          <h1 className="rec__title">{m.name}</h1>
          <p className="rec__des"><span>{M.of(planet)}</span>{m.n ? <span className="mono">{`${planet} ${m.n}`}</span> : null}{ms.length ? <a className="flag flag--cobalt" href="#ms-h">{P.missionsN(ms.length)}</a> : null}</p>
        </header>
        <div className="rec__grid">
          <div className="rec__data">
            {phys.some(Boolean) ? <ElementBlock caption={M.physT} rows={withViz(phys, vz)} /> : null}
            <ElementBlock caption={M.orbitT} rows={withViz(orbit, vz)} />
            {disc.some(Boolean) ? <ElementBlock caption={M.discT} rows={disc} /> : null}
            <p className="el__note">{M.derivedNote}</p>
          </div>
          <div className="rec__model">
            {meta.tex ? <TexPreload cors srcs={[`/gok/tex/${meta.tex}`]} /> : null}
            {meta.tex
              ? <PlanetGlobe layers={[{ k: null, tex: `/gok/tex/${meta.tex}` }]} tilt={0} label={M.viewer(m.name)} loading={M.loading} error={M.error} hint={M.hint} />
              : meta.shape ? <ModelViewer src={`/gok/sekil/${meta.shape}`} keepMaterials label={M.shapeViewer(m.name)} loading={M.loading} error={M.error} hint={M.hint} scaleLabel={M.size} scaleValue={m.r != null ? `${num(lang, m.r, 1)} km` : null} /> : null}
            {meta.partial ? <p className="note">{M.partial}</p> : null}
            {meta.surface ? <p className="note">{M.surface}</p> : null}
          </div>
        </div>
        {spec ? <SpectrumSection lang={lang} name={m.name} spec={spec} source /> : null}
        {sceneTracks(`${slug}/${moon}`).length ? (
          <section className="rec__sec" aria-labelledby="tj-h">
            <div className="sec__head"><h2 id="tj-h" className="sec__title">{L.tj.title}</h2></div>
            <p className="ca__lead">{L.tj.lead(m.name)}</p>
            <TrajectoryScene lang={lang} mode="all" body={sceneBody(`${slug}/${moon}`)} moons={[]} tracks={sceneTracks(`${slug}/${moon}`)} S={tjStrings(L.tj)} />
            <p className="note">{L.tj.src(date(lang, TJ_RETRIEVED))}</p>
          </section>
        ) : null}
        <section className="rec__sec" aria-labelledby="ms-h">
          <div className="sec__head"><h2 id="ms-h" className="sec__title">{M.msT}</h2></div>
          {ms.length ? (
            <>
              <p className="ca__lead">{M.msLead(num(lang, ms.length, 0), m.name)}</p>
              <MissionTable lang={lang} missions={ms} label={M.msT} />
            </>
          ) : <p className="ca__lead">{M.msNone(m.name, planet)} <Link className="lnk" href={`/${lang}/planets/${slug}#ms-h`}>{planet}</Link></p>}
        </section>
        <p className="note">{M.src(date(lang, PL_RETRIEVED), date(lang, PL_GCAT))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
