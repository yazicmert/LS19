// küçük cisim kaydı: JPL SBDB fiziksel ve yörünge verisi (parlaklıktan tahmin edilen çap işaretli), 3B şekil modeli (asteroit kataloğu ya
// da NASA Eyes), görevlerin yolları (JPL Horizons; cismin şekli çevresinde, ekliptik düzleminde), görev tablosu (GCAT), ilgili kayıtlar
import Link from 'next/link';
import Crumb from '@/components/Crumb';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import ModelViewer from '@/components/ModelViewer';
import MissionTable from '@/components/MissionTable';
import SpectrumSection from '@/components/SpectrumSection';
import TrajectoryScene from '@/components/TrajectoryScene';
import { pageMeta } from '@/lib/seo';
import { t, num, sig, date, dateText, tblName } from '@/lib/i18n';
import { PL_GCAT, craftId } from '@/lib/planets';
import { SMALL, smallBySlug, smallModel, smallName, smallMass, smallD, smallExtra, srcOf, srcsOf, SB_RETRIEVED } from '@/lib/smallbodies';
import { spectrumOf } from '@/lib/spectra';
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
// ölçünün ondalığı kaynağınki kadar (0,5047 → 4 basamak; 5 → 0)
const asIs = (lang, x) => num(lang, x, (String(x).split('.')[1] || '').length);
// kaynak bağlantıları: "Kaynak 1 · Kaynak 2"
const Srcs = ({ list }) => list.flatMap((x, k) => [k ? ' · ' : null, <a key={x.href} className="lnk" href={x.href} rel="noopener noreferrer">{x.label}</a>]);
const sci = (lang, x) => { const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${num(lang, m, 3)} × 10${String(e).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹⁻'['0123456789-'.indexOf(c)] || c).join('')}`; };

export default async function SmallBody({ params }) {
  const { lang, slug } = await params, s = smallBySlug(slug); if (!s) notFound();
  const L = t(lang), B = L.sb, R = B.rows, name = smallName(s), model = smallModel(s), mass = smallMass(s), place = `sb/${slug}`, tracks = sceneTracks(place), spec = spectrumOf(s);
  const X = smallExtra(slug), ov = s.ov || {}, how = (k) => (ov[k] && ov[k].how ? B.how[ov[k].how] : ov[k] && ov[k].s ? `± ${asIs(lang, ov[k].s)}` : null);
  const phys = [
    s.D != null ? ['D', R.D, smallD(lang, s), 'km', null, how('D') || (s.Dest ? B.est : null)] : null,
    s.dims ? ['i:box', R.dims, s.dims.map((x) => asIs(lang, x)).join(' × '), 'km'] : null,
    mass ? ['M', R.mass, sci(lang, mass), 'kg'] : null,
    s.rho ? ['ρ', R.rho, asIs(lang, s.rho), 'g/cm³', null, how('rho')] : null,
    s.rot ? ['Pᵣ', R.rot, sig(lang, s.rot, 4), B.hours, null, X.tumbling ? B.tumbling : s.rot > 48 ? `${num(lang, s.rot / 24, 1)} ${B.days}` : s.rot < 1 ? `${num(lang, s.rot * 60, 1)} ${B.minutes}` : null] : X.tumbling ? ['Pᵣ', R.rot, B.tumbling, null, 'text'] : null,
    s.alb ? ['p', R.alb, asIs(lang, s.alb), null, null, B.albSub(num(lang, s.alb * 100, s.alb < 0.1 ? 1 : 0))] : null,
    s.tax ? ['i:tag', R.tax, s.tax, null, null, B.tax[s.tax[0]] || null] : null,
    s.H != null ? ['H', R.H, num(lang, s.H, 2), null] : null,
  ];
  const disc = s.disc ? [['i:cal', R.discD, dateText(lang, s.disc.d), null, 'text'], s.disc.who ? ['i:person', R.discWho, s.disc.who, null, 'text'] : null, s.disc.at ? ['i:pin', R.discAt, s.disc.at, null, 'text'] : null] : [];
  const visits = (X.visits || []).map((v) => ({ ...v, m: s.missions.find((m) => m.tags.includes(v.tag)) })).filter((v) => v.m), ovSrc = Object.entries(ov).filter(([, x]) => srcOf(x.src));
  // yörünge değerleri SBDB'den; dört anlamlı basamak yeter (öğeler zamanla değişir)
  const orbit = [
    s.cls ? ['i:orbit', R.cls, B.cls[s.cls] || s.cls, null] : null,
    s.a != null ? ['a', R.a, sig(lang, s.a, 4), 'au'] : null,
    s.e != null ? ['e', R.e, sig(lang, s.e, 4), null] : null,
    s.i != null ? ['i', R.i, sig(lang, s.i, 4), '°'] : null,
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
        <Crumb lang={lang} path={[['/planets', L.pl.back], ['/planets/small-bodies', B.title]]} here={name} />
        <header className="rec__head">
          <p className="rec__kicker">{B.kinds[s.kind].split('Kuiper').flatMap((x, k) => (k ? [<span key={k} lang="en">Kuiper</span>, x] : [x]))}</p>
          <h1 className="rec__title">{name}</h1>
          <p className="rec__des"><span className="mono">{s.full}</span>{s.missions.length ? <a className="flag flag--cobalt" href="#ms-h">{L.pl.missionsN(s.missions.length)}</a> : null}</p>
        </header>
        <div className="rec__grid">
          <div className="rec__data">
            {phys.some(Boolean) ? <ElementBlock caption={B.physT} rows={phys} /> : null}
            {orbit.some(Boolean) ? <ElementBlock caption={B.orbitT} rows={orbit} /> : null}
            {disc.length ? <ElementBlock caption={B.discT} rows={disc} /> : null}
            {s.Dest && !ov.D ? <p className="el__note">{B.estNote}</p> : null}
            {ovSrc.length ? <p className="el__note">{B.ovNote} {ovSrc.flatMap(([k, x], i) => [i ? '; ' : null, <span key={k}>{B.ovName[k]}: <Srcs list={[srcOf(x.src)]} /></span>])}.</p> : null}
          </div>
          <div className="rec__model">
            {model
              ? <ModelViewer src={model} keepMaterials={!s.ast} label={B.viewer(name)} loading={B.loading} error={B.error} hint={B.hint} scaleLabel={B.size} scaleValue={s.D != null ? `${smallD(lang, s)} km` : null} />
              : <p className="note cr__nomodel">{B.noModel}</p>}
          </div>
        </div>
        {(X.facts || []).length || X.sample ? (
          <section className="rec__sec" aria-labelledby="fx-h">
            <div className="sec__head"><h2 id="fx-h" className="sec__title">{B.factsT}</h2></div>
            <ul className="sbx">
              {(X.facts || []).map((f) => <li key={f.en}>{f[lang] || f.en} <span className="sbx__src"><Srcs list={srcsOf(f)} /></span></li>)}
              {X.sample ? <li><strong>{B.sampleT}</strong> {B.sample(X.sample[lang] || X.sample.en, dateText(lang, X.sample.d))} <span className="sbx__src"><Srcs list={srcsOf(X.sample)} /></span></li> : null}
              {(X.sats || []).map((x) => <li key={x.n}><strong>{B.satT}</strong> {x.n}: {x.size[lang] || x.size.en} <span className="sbx__src"><Srcs list={srcsOf(x)} /></span></li>)}
            </ul>
          </section>
        ) : null}
        {spec ? <SpectrumSection lang={lang} name={name} spec={spec} source /> : null}
        {visits.length ? (
          <section className="rec__sec" aria-labelledby="vs-h">
            <div className="sec__head"><h2 id="vs-h" className="sec__title">{B.visT}</h2></div>
            <p className="ca__lead">{B.visLead}</p>
            <div className="tbl" role="region" aria-label={tblName(lang, B.visT)} tabIndex={0}>
              <table className="tbl--text">
                <thead><tr><th scope="col">{B.vcols.d}</th><th scope="col">{B.vcols.ms}</th><th scope="col">{B.vcols.k}</th><th scope="col">{B.vcols.km}</th><th scope="col">{B.vcols.v}</th><th scope="col">{B.vcols.src}</th></tr></thead>
                <tbody>
                  {visits.map((v) => (
                    <tr key={v.tag + v.d + v.k}>
                      <td className="mono">{v.d}</td>
                      <th scope="row"><Link href={`/${lang}/planets/craft/${craftId(v.m)}`}>{v.m.name}</Link></th>
                      <td>{v.park ? B.vk.park : B.vk[v.k]}{v.on ? ` (${v.on})` : ''}</td>
                      <td>{v.km != null ? <><span className="mono">{v.ap ? '≈ ' : ''}{asIs(lang, v.km)}{v.s ? ` ± ${asIs(lang, v.s)}` : ''} km</span>{v.ref ? ` ${B.ref[v.ref]}` : ''}{v.kmS != null ? <span className="plm__orb">≈ {asIs(lang, v.kmS)} km {B.ref.s}</span> : null}</> : '—'}</td>
                      <td className="mono">{v.v != null ? `${asIs(lang, v.v)} km/s` : '—'}</td>
                      <td className="txt sbx__td"><Srcs list={srcsOf(v)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}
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
        <p className="note">{B.src(date(lang, SB_RETRIEVED), date(lang, PL_GCAT))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
