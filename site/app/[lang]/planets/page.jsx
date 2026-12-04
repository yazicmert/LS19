// gezegenler dizini: ölçekli büyüklük şeridi (gerçek dokularla), bugünkü konumlar (üstten), her cismin kartı ve karşılaştırma tablosu. Veri: data/planets.json (JPL, GCAT)
import Link from 'next/link';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import { pageMeta } from '@/lib/seo';
import { t, num, sig, date, tblName } from '@/lib/i18n';
import { BODIES, META, PL_RETRIEVED, PL_GCAT, derived } from '@/lib/planets';
import SmallCards from '@/components/SmallCards';
import { SMALL, firstVisit } from '@/lib/smallbodies';
import { ArrowRight } from '@/components/Icon';
import SolarSystem from '@/components/SolarSystem';

export async function generateMetadata({ params }) {
  const { lang } = await params, P = t(lang).pl;
  return pageMeta(lang, '/planets', { title: P.title, description: P.description });
}
// disklerde dokunun ortası: 0° boylamı, ya da META.face (Plüton'da kalp, 180°). Doku yatayda iki kat geniş; u = (boylam + 180) / 360
const faceU = (slug) => ((META[slug].face || 0) + 180) / 360;
const ballPos = (slug) => `${Math.round((2 * faceU(slug) - 0.5) * 1000) / 10}% 50%`;            // background-size 200%: %50 → u 0,25…0,75
const stripX = (slug) => { const x = 0.5 - 2 * faceU(slug); return [x, x + 2].filter((v) => v < 1 && v + 2 > 0); };   // sınırda sarar: iki kopya
// ölçekli şerit: diskler ortalama yarıçapla orantılı, tabanları aynı çizgide
function SizeStrip({ lang, P }) {
  // her disk kendi adı kadar yer kaplar (küçük cisimlerin adları üst üste binmesin); 10 px yazıda harf başına ~5,6 birim
  const S = 70 / Math.max(...BODIES.map((b) => b.phys.r)), gap = 12; let x = 4;
  const items = BODIES.map((b) => { const r = Math.max(1.2, b.phys.r * S), w = Math.max(2 * r, P.names[b.slug].length * 5.6 + 4), it = { b, r, cx: x + w / 2 }; x += w + gap; return it; });
  return (
    <figure className="pls">
      <svg viewBox={`0 0 ${x} 170`} role="img" aria-label={P.sizeT}>
        <defs>{items.map(({ b }) => <pattern key={b.slug} id={`tx-${b.slug}`} patternContentUnits="objectBoundingBox" width="1" height="1">{stripX(b.slug).map((x) => <image key={x} href={`/tex/${META[b.slug].tex}`} width="2" height="1" x={x} preserveAspectRatio="none" />)}</pattern>)}</defs>
        {items.map(({ b, r, cx }) => (
          <g key={b.slug}>
            <circle cx={cx} cy={150 - r} r={r} fill={`url(#tx-${b.slug})`} className="pls__d"><title>{`${P.names[b.slug]}: ${num(lang, b.phys.r, 0)} km`}</title></circle>
            <text x={cx} y={166} textAnchor="middle" className="pls__n">{P.names[b.slug]}</text>
          </g>
        ))}
      </svg>
      <figcaption className="note">{P.sizeNote}</figcaption>
    </figure>
  );
}
export default async function Planets({ params }) {
  const { lang } = await params, L = t(lang), P = L.pl, R = P.rows;
  return (
    <>
      <Masthead lang={lang} current="planets" altPath="/planets" />
      <main id="main" className="wrap page">
        <h1 className="page__title">{P.title}</h1>
        <p className="page__lead">{P.lead}</p>
        <p className="cat__banner"><Link className="lnk" href={`/${lang}/planets/craft`}>{L.cc.homeLink}<ArrowRight /></Link></p>
        <SizeStrip lang={lang} P={P} />
        <section className="rec__sec" aria-labelledby="ss-h">
          <div className="sec__head"><h2 id="ss-h" className="sec__title">{P.ssT}</h2></div>
          <SolarSystem lang={lang} now0={Date.parse(PL_RETRIEVED) || 0} bodies={BODIES.filter((b) => b.orbit.el).map((b) => ({ slug: b.slug, name: P.names[b.slug], el: b.orbit.el, rt: b.orbit.rt }))} />
        </section>
        <ul className="plc">
          {BODIES.map((b) => { const D = derived(b); return (
            <li key={b.slug} className="plc__item">
              <Link href={`/${lang}/planets/${b.slug}`} className="plc__a">
                <span className="plc__ball" style={{ backgroundImage: `url(/tex/${META[b.slug].tex})`, backgroundPosition: ballPos(b.slug) }} aria-hidden="true" />
                <span className="plc__name">{P.names[b.slug]}</span>
                <span className="plc__cls">{P.cls[META[b.slug].cls]}</span>
                <span className="plc__facts mono">{num(lang, b.phys.r, 0)} km · {b.orbit.a != null ? `${sig(lang, b.orbit.a, 3)} au` : `${num(lang, b.orbit.aKm, 0)} km`} · {b.missions.length ? P.missionsN(b.missions.length) : '—'}</span>
              </Link>
            </li>
          ); })}
        </ul>
        <div className="tbl" role="region" aria-label={tblName(lang, P.title)} tabIndex={0}>
          <table>
            <thead><tr><th scope="col"> </th><th scope="col" className="r">{R.r} (km)</th><th scope="col" className="r">{R.mass} (⊕)</th><th scope="col" className="r">{R.g} (m/s²)</th><th scope="col" className="r">{R.rot} ({P.hours})</th><th scope="col" className="r">{R.per} ({P.years})</th><th scope="col" className="r">{R.ob}</th><th scope="col" className="r">{R.temp} (K)</th><th scope="col" className="r">{R.moons}</th><th scope="col" className="r">{P.msT}</th></tr></thead>
            <tbody>
              {BODIES.map((b) => { const D = derived(b); return (
                <tr key={b.slug}>
                  <th scope="row"><Link href={`/${lang}/planets/${b.slug}`}>{P.names[b.slug]}</Link></th>
                  <td className="r">{num(lang, b.phys.r, 0)}</td><td className="r">{sig(lang, D.mRel, 3)}</td><td className="r">{num(lang, b.phys.g, 2)}</td>
                  <td className="r">{D.retro ? '−' : ''}{sig(lang, D.rotH, 4)}</td><td className="r">{sig(lang, b.phys.perY, 4)}</td>
                  <td className="r">{b.obliquity != null ? `${num(lang, b.obliquity, 1)}°` : '—'}</td><td className="r">{b.temp != null ? num(lang, b.temp, 0) : '—'}</td>
                  <td className="r">{b.slug === 'moon' ? '—' : num(lang, b.moons, 0)}</td><td className="r">{b.missions.length ? num(lang, b.missions.length, 0) : '—'}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
        <p className="note">{P.derivedNote}</p>
        <section className="rec__sec" aria-labelledby="sb-h">
          <div className="sec__head"><h2 id="sb-h" className="sec__title"><Link href={`/${lang}/planets/small-bodies`}>{L.sb.secT}</Link></h2></div>
          <p className="ca__lead">{L.sb.lead(num(lang, SMALL.length, 0), num(lang, new Set(SMALL.flatMap((s) => s.missions.map((m) => m.tag))).size, 0))}</p>
          <SmallCards lang={lang} list={[...SMALL].sort((a, b) => ((firstVisit(a) || '9') < (firstVisit(b) || '9') ? -1 : 1))} B={L.sb} />
        </section>
        <p className="note">{P.src(date(lang, PL_RETRIEVED), PL_GCAT)}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
