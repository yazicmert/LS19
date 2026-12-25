// küçük cisim kaydı: JPL SBDB fiziksel ve yörünge verisi (parlaklıktan tahmin edilen çap işaretli), 3B şekil modeli (asteroit kataloğu ya
// da NASA Eyes), görevlerin yolları (JPL Horizons; cismin şekli çevresinde, ekliptik düzleminde), görev tablosu (GCAT), ilgili kayıtlar
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import ModelViewer from '@/components/ModelViewer';
import MissionTable from '@/components/MissionTable';
import TrajectoryScene from '@/components/TrajectoryScene';
import { pageMeta } from '@/lib/seo';
import { t, num, sig, date } from '@/lib/i18n';
import { PL_RETRIEVED, PL_GCAT } from '@/lib/planets';
import { SMALL, smallBySlug, smallModel, smallName, smallMass, smallD } from '@/lib/smallbodies';
import { desToSlug } from '@/lib/sbdb-live';
import { sceneTracks, sceneBody, TJ_RETRIEVED } from '@/lib/trajectories';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, slug } = await params, s = smallBySlug(slug); if (!s) return {};
  const B = t(lang).sb;
  return pageMeta(lang, `/planets/small-bodies/${slug}`, { title: smallName(s), description: `${B.kinds[s.kind]}${s.D != null ? `, ${smallD(lang, s)} km` : ''}: ${s.missions.map((m) => m.name).join(', ')}. JPL SBDB, GCAT, JPL Horizons.` });
}
const tjStrings = (T, note) => ({ aria: T.aria, loading: T.loading, error: T.error, play: T.play, pause: T.pause, speed: T.speed, follow: T.follow, hint: T.hint, legend: T.legend, allMissions: T.allMissions, seg: T.seg, note, schemNote: T.schemNote });
const sci = (lang, x) => { const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${num(lang, m, 3)} × 10${String(e).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹⁻'['0123456789-'.indexOf(c)] || c).join('')}`; };

export default async function SmallBody({ params }) {
  const { lang, slug } = await params, s = smallBySlug(slug); if (!s) notFound();
  const L = t(lang), B = L.sb, R = B.rows, name = smallName(s), model = smallModel(s), mass = smallMass(s), place = `sb/${slug}`, tracks = sceneTracks(place);
  const phys = [
    s.D != null ? ['D', R.D, smallD(lang, s), 'km', null, s.Dest ? B.est : null] : null,
    mass ? ['M', R.mass, sci(lang, mass), 'kg'] : null,
    s.rot ? ['Pᵣ', R.rot, sig(lang, s.rot, 4), B.hours, null, s.rot > 48 ? `${num(lang, s.rot / 24, 1)} ${B.days}` : null] : null,
    s.H != null ? ['H', R.H, num(lang, s.H, 2), null] : null,
  ];
  // yörünge değerleri SBDB'nin kısa yanıtından, üç anlamlı basamakla gelir (Ceres a = 2,77): dördüncü basamak yazılırsa uydurma olur
  const orbit = [
    s.cls ? ['i:orbit', R.cls, B.cls[s.cls] || s.cls, null] : null,
    s.a != null ? ['a', R.a, sig(lang, s.a, 3), 'au'] : null,
    s.e != null ? ['e', R.e, sig(lang, s.e, 3), null] : null,
    s.i != null ? ['i', R.i, sig(lang, s.i, 3), '°'] : null,
    s.per != null ? ['P', R.per, sig(lang, s.per / 365.25, 3), B.years, null, s.per < 3650 ? `${num(lang, s.per, 0)} ${B.days}` : null] : null,
  ];
  // ilgili kayıtlar: şekil modelli asteroitse zengin asteroit sayfası; numaralı asteroit ya da Kuiper cismiyse katalog sayfası; her durumda JPL
  const links = [
    s.ast ? { href: `/${lang}/asteroids/${s.ast}`, label: B.linkAst } : s.kind !== 'comet' ? { href: `/${lang}/sb/${desToSlug(s.des)}`, label: B.linkSb, sb: true } : null,
    { href: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(s.des)}`, label: B.linkJpl, ext: true },
  ].filter(Boolean);
  return (
    <>
      <Masthead lang={lang} current="planets" altPath={`/planets/small-bodies/${slug}`} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={`/${lang}/planets`}>{L.pl.back}</Link><span aria-hidden="true"> / </span><Link href={`/${lang}/planets/small-bodies`}>{B.title}</Link></nav>
        <header className="rec__head">
          <p className="rec__kicker">{B.kinds[s.kind].split('Kuiper').flatMap((x, k) => (k ? [<span key={k} lang="en">Kuiper</span>, x] : [x]))}</p>
          <h1 className="rec__title">{name}</h1>
          <p className="rec__des"><span className="mono">{s.full}</span>{s.missions.length ? <a className="flag flag--cobalt" href="#ms-h">{L.pl.missionsN(s.missions.length)}</a> : null}</p>
        </header>
        <div className="rec__grid">
          <div className="rec__data">
            {phys.some(Boolean) ? <ElementBlock caption={B.physT} rows={phys} /> : null}
            {orbit.some(Boolean) ? <ElementBlock caption={B.orbitT} rows={orbit} /> : null}
            {s.Dest ? <p className="el__note">{B.estNote}</p> : null}
          </div>
          <div className="rec__model">
            {model
              ? <ModelViewer src={model} keepMaterials={!s.ast} label={B.viewer(name)} loading={B.loading} error={B.error} hint={B.hint} scaleLabel={B.size} scaleValue={s.D != null ? `${smallD(lang, s)} km` : null} />
              : <p className="note cr__nomodel">{B.noModel}</p>}
          </div>
        </div>
        {tracks.length ? (
          <section className="rec__sec" aria-labelledby="tj-h">
            <div className="sec__head"><h2 id="tj-h" className="sec__title">{L.tj.title}</h2></div>
            <p className="ca__lead">{L.tj.lead(name)}</p>
            <TrajectoryScene lang={lang} mode="all" body={sceneBody(place)} moons={[]} tracks={tracks} S={tjStrings(L.tj, B.tjNote)} />
            <p className="note">{L.tj.src(date(lang, TJ_RETRIEVED))}</p>
          </section>
        ) : null}
        <section className="rec__sec" aria-labelledby="ms-h">
          <div className="sec__head"><h2 id="ms-h" className="sec__title">{B.msT}</h2></div>
          <p className="ca__lead">{B.msLead(num(lang, s.missions.length, 0), name, s.missions.length)}</p>
          <MissionTable lang={lang} missions={s.missions} label={B.msT} />
        </section>
        <section className="rec__sec" aria-labelledby="mr-h">
          <div className="sec__head"><h2 id="mr-h" className="sec__title">{B.more}</h2></div>
          <ul className="sb__links">{links.map((x) => <li key={x.href}>{x.ext ? <a className="lnk" href={x.href} rel="noopener noreferrer">{x.label}</a> : <Link className="lnk" href={x.href} prefetch={x.sb ? false : undefined}>{x.label}</Link>}</li>)}</ul>
        </section>
        <p className="note">{B.src(date(lang, PL_RETRIEVED), date(lang, PL_GCAT))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
