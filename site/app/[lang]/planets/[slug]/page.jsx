// gezegen kaydı: başlık ve tür, fiziksel veriler ve yörünge (JPL; türetilenler işaretli), dokulu 3B küre, uyduları (büyükler kendi sayfasına;
// çizelge ve tam tablo, JPL), o cisme ulaşan bütün uzay araçları (GCAT lprcat + landercat; her biri araç sayfasına), kaynaklar
import Link from 'next/link';
import Crumb from '@/components/Crumb';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import PlanetGlobe from '@/components/PlanetGlobe';
import TexPreload from '@/components/TexPreload';
import MissionTable from '@/components/MissionTable';
import MoonSection from '@/components/MoonSection';
import SpectrumSection from '@/components/SpectrumSection';
import TrajectoryScene from '@/components/TrajectoryScene';
import { withViz } from '@/components/viz';
import { planetViz } from '@/components/vizRows';
import { pageMeta } from '@/lib/seo';
import { t, num, sig, date } from '@/lib/i18n';
import { BODIES, META, PL_RETRIEVED, PL_GCAT, bodyBySlug, derived, moonList, layersOf, miniTex } from '@/lib/planets';
import { moonSpectrumOf } from '@/lib/spectra';
import { sceneTracks, sceneBody, sceneMoons, sunWindow, TJ_RETRIEVED } from '@/lib/trajectories';
import { shapeOf } from '@/lib/gezegen3b/hesap';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, slug } = await params, b = bodyBySlug(slug); if (!b) return {};
  const P = t(lang).pl;
  return pageMeta(lang, `/planets/${slug}`, { title: P.names[slug], description: `${P.names[slug]} (${P.cls[META[slug].cls]}): ${num(lang, b.phys.r, 0)} km; ${P.missionsN(b.missions.length)}. JPL, GCAT.` });
}
const tjStrings = (T) => ({ aria: T.aria, loading: T.loading, error: T.error, play: T.play, pause: T.pause, speed: T.speed, follow: T.follow, hint: T.hint, legend: T.legend, allMissions: T.allMissions, seg: T.seg, note: T.note, schemNote: T.schemNote });
const sci = (lang, x) => { const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${num(lang, m, 3)} × 10${String(e).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c] || c).join('')}`; };
export default async function Planet({ params }) {
  const { lang, slug } = await params, b = bodyBySlug(slug); if (!b) notFound();
  const L = t(lang), P = L.pl, R = P.rows, D = derived(b), Ph = b.phys, O = b.orbit, name = P.names[slug], isMoon = slug === 'moon', spec = moonSpectrumOf(slug);
  const phys = [
    ['R', R.r, num(lang, Ph.r, 1), 'km', null, P.rel(sig(lang, D.rRel, 3))],
    ['M', R.mass, sci(lang, Ph.mass), 'kg', null, P.rel(sig(lang, D.mRel, 3))],
    ['ρ', R.rho, num(lang, Ph.rho, 3), 'g/cm³'],
    ['g', R.g, num(lang, Ph.g, 2), 'm/s²', null, P.rel(sig(lang, D.gRel, 3))],
    ['vₑ', R.vesc, num(lang, Ph.vesc, 2), 'km/s'],
    ['Pᵣ', R.rot, sig(lang, D.rotH, 5), P.hours, null, D.retro ? P.retro : D.rotH > 48 ? `${num(lang, D.rotH / 24, 2)} ${P.days}` : null],
    b.obliquity != null ? ['ε', R.ob, num(lang, b.obliquity, 2), '°'] : null,
    b.temp != null ? ['T', b.tempAt1bar ? R.temp1bar : R.temp, num(lang, b.temp, 0), 'K', null, `${num(lang, D.tempC, 0)} °C`] : null,
    b.pressure != null ? ['p', R.p, sig(lang, b.pressure, 3), 'bar'] : null,
    ['A', R.alb, num(lang, Ph.albedo, 3), null],
    !isMoon ? ['N', R.moons, num(lang, b.moons, 0), null, null, P.asOf(date(lang, PL_RETRIEVED))] : null,
  ];
  const orbit = [
    O.a != null ? ['a', R.a, sig(lang, O.a, 6), 'au', null, `${num(lang, D.aMkm, 1)} ${P.mkm}`] : ['a', R.aMoon, num(lang, O.aKm, 0), 'km'],
    ['e', R.e, num(lang, O.e, 4), null],
    ['i', R.i, num(lang, Math.abs(O.i) < 0.0005 ? 0 : O.i, 3), '°'],
    ['P', R.per, isMoon ? num(lang, D.perD, 2) : sig(lang, Ph.perY, 6), isMoon ? P.days : P.years, null, !isMoon ? `${num(lang, D.perD, 0)} ${P.days}` : null],
    D.q != null ? ['q Q', R.qQ, `${sig(lang, D.q, 4)} / ${sig(lang, D.Q, 4)}`, 'au'] : null,
  ];
  const vz = planetViz(lang, b, slug);   // değişken şemaları (etikete göre)
  return (
    <>
      <Masthead lang={lang} current="planets" altPath={`/planets/${slug}`} />
      <main id="main" className="wrap rec">
        <Crumb lang={lang} path={[['/planets', P.back], ...(slug === 'moon' ? [['/planets/earth', P.names.earth]] : [])]} here={name} />
        <header className="rec__head">
          <h1 className="rec__title">{name}</h1>
          <p className="rec__des"><span>{P.cls[META[slug].cls]}</span>{b.missions.length ? <a className="flag flag--cobalt" href="#ms-h">{P.missionsN(b.missions.length)}</a> : null}</p>
        </header>
        <div className="rec__grid">
          <div className="rec__data">
            <ElementBlock caption={P.physT} rows={withViz(phys, vz)} />
            <ElementBlock caption={P.orbitT} rows={withViz(orbit, vz)} />
            <p className="el__note">{P.derivedNote}</p>
          </div>
          <div className="rec__model">
            <TexPreload cors srcs={[miniTex(layersOf(slug)[0].tex), META[slug].ring && `/tex/${META[slug].ring}`].filter(Boolean)} />
            <PlanetGlobe slug={slug} r={Ph.r} layers={layersOf(slug)} names={P.layers} ring={META[slug].ring || null} sun={sunWindow(slug)} front={META[slug].view} tilt={b.obliquity || 0} retro={D.retro} pitchMin={META[slug].pitchMin} label={P.viewer(name)} loading={P.loading} error={P.error} hint={P.hint} />
            <p className="note">{P.globe[slug]}{shapeOf(slug, Ph.r).flat > 0.002 ? ` ${P.flat(num(lang, shapeOf(slug, Ph.r).flat * 100, 1))}` : null} {P.light}</p>
            {META[slug].partial ? <p className="note">{P.partial}</p> : null}
          </div>
        </div>
        {moonList(b).length ? <MoonSection lang={lang} b={b} /> : null}
        {slug === 'earth' ? (() => {
          // Dünya: tek uydu ve "görev yok" için iki ayrı ince bölüm yerine tek kart dizisi (Ay, uydular, fırlatmalar, üsler)
          const moon = bodyBySlug('moon'), E = P.earth;
          const cards = [
            ['planets/moon', P.names.moon, E.moonCls, `${num(lang, moon.phys.r, 0)} km · ${num(lang, moon.orbit.aKm, 0)} km${moon.missions.length ? ` · ${P.missionsN(moon.missions.length)}` : ''}`],
            ['satellites', L.nav.satellites, E.sat, null], ['launches', L.nav.launches, E.launch, null], ['launches/sites', L.nav.sites, E.sites, null],
          ];
          return (
            <section className="rec__sec" aria-labelledby="mo-h">
              <div className="sec__head"><h2 id="mo-h" className="sec__title">{E.title}</h2></div>
              <p className="ca__lead">{E.lead}</p>
              <ul className="plc plc--earth">
                {cards.map(([href, n, d, f]) => (
                  <li key={href} className="plc__item">
                    <Link href={`/${lang}/${href}`} className="plc__a">
                      <span className="plc__name">{n}</span>
                      <span className="plc__cls">{d}</span>
                      {f ? <span className="plc__facts mono">{f}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })() : null}
        {spec ? <SpectrumSection lang={lang} name={name} spec={spec} source /> : null}
        {sceneTracks(slug).length ? (
          <section className="rec__sec" aria-labelledby="tj-h">
            <div className="sec__head"><h2 id="tj-h" className="sec__title">{L.tj.title}</h2></div>
            <p className="ca__lead">{L.tj.lead(name)}</p>
            <TrajectoryScene lang={lang} mode="all" body={sceneBody(slug)} moons={sceneMoons(slug)} tracks={sceneTracks(slug)} S={tjStrings(L.tj)} />
            <p className="note">{L.tj.src(date(lang, TJ_RETRIEVED))}</p>
          </section>
        ) : null}
        {slug !== 'earth' ? <section className="rec__sec" aria-labelledby="ms-h">
          <div className="sec__head"><h2 id="ms-h" className="sec__title">{P.msT}</h2></div>
          {b.missions.length ? (
            <>
              <p className="ca__lead">{P.msLead(num(lang, b.missions.length, 0), name)}</p>
              <MissionTable lang={lang} missions={b.missions} label={P.msT} />
              <p className="note">{P.msNote}</p>
            </>
          ) : <p className="ca__lead">{P.msNone} {P.msNoneLinks.map(([k, label]) => <Link key={k} className="lnk" href={`/${lang}/${k}`}>{label}</Link>).reduce((a, x) => (a.length ? [...a, ' · ', x] : [x]), [])}</p>}
        </section> : null}
        <p className="note">{P.src(date(lang, PL_RETRIEVED), date(lang, PL_GCAT))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
