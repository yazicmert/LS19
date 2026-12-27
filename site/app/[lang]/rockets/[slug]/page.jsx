// roket kaydı: ölçüler, kademeler, fırlatma kaydı; ölçülerden çizilmiş 3B görünüm; ilk uçuştan bugüne her fırlatma (yıllara göre).
// Kademe listesi etkileşimli (components/RocketExplorer.jsx): seçilen kademe 3B'de ayrılır, kesiti açılır; kademe bilgisi GCAT ve data/rocket-detail.json'dan
import Link from 'next/link';
import Crumb from '@/components/Crumb';
import { missionHref } from '@/lib/missionId';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import { RocketLaunchRows } from '@/components/LaunchRows';
import RocketExplorer from '@/components/RocketExplorer';
import { pageMeta } from '@/lib/seo';
import { t, num, pct, date, dateText, tblName } from '@/lib/i18n';
import { ROCKETS, RK_UPDATED_ISO, rocketBySlug, rocketCountries, rocketForLL2 } from '@/lib/rockets';
import { companyOfMaker } from '@/lib/sirketler';
import CountryLinks from '@/components/CountryLinks';
import { stageList } from '@/lib/rocket-detail';
import { rocketLayout } from '@/lib/rocket3d';
import { cizimOf } from '@/lib/roketCizim';
import detail from '@/data/rocket-detail.json';
import Upcoming, { upcomingOf } from '@/components/Upcoming';
import RocketReach from '@/components/RocketReach';
import { MISSIONS, missionById } from '@/lib/gorevler';
import { reachOf } from '@/lib/roketYorunge';
import { missionId } from '@/lib/missionId';
import { siteBySlug, siteName } from '@/lib/sites';
import { ArrowOut } from '@/components/Icon';
import { withViz } from '@/components/viz';
import { rocketViz, rateViz } from '@/components/vizRows';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const revalidate = 1800;                                            // yaklaşan fırlatmalar
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, slug } = await params, v = rocketBySlug(slug); if (!v) return {};
  const R = t(lang).rk;
  return pageMeta(lang, `/rockets/${slug}`, { title: v.aka ? `${v.name} (${v.aka})` : v.name, description: `${v.name}: ${num(lang, v.spec.length, 1)} m × ${num(lang, v.spec.diameter, 2)} m; ${R.r.total.toLocaleLowerCase(lang)} ${v.stats.total}, ${R.r.success.toLocaleLowerCase(lang)} ${v.stats.success} (${v.stats.first} – ${v.stats.last}).` });
}

// fırlatmanın üssü: görev kaydındaki üs, sitenin adıyla; üs listesinde yoksa GCAT'in kısa adı
function siteCell(lang, l) {
  const s = siteBySlug(missionById(missionId(l.tag))?.ss);
  return s ? [siteName(lang, s), `/${lang}/launches/sites/${s.slug}`] : [l.site || '', 0];
}
export default async function Rocket({ params }) {
  const { lang, slug } = await params, v = rocketBySlug(slug); if (!v) notFound();
  const L = t(lang), R = L.rk, S = v.spec, St = v.stats, Y = R.sym, reach = reachOf(v, MISSIONS), cc = rocketCountries(v), cizim = cizimOf(slug), upd = date(lang, RK_UPDATED_ISO);
  const by = (k) => (S.src[k] ? detail.sources[S.src[k]].by : null);        // GCAT'ten gelmeyen değerin altında kaynağın adı
  // ilk sütun simgedir (ikon yeri boş kalmasın): L boy, D çap, m kütle, F itki, LEO/GTO yük, aile ve çizilen tür kısaltmayla
  const dims = [
    [Y.length, R.d.length, num(lang, S.length, 1), R.m, null, by('length')],
    [Y.diameter, R.d.diameter, num(lang, S.diameter, 2), R.m],
    S.launchMass != null ? [Y.mass, R.d.mass, num(lang, S.launchMass, 1), R.t, null, by('launchMass')] : null,
    S.thrust ? [Y.thrust, R.d.thrust, num(lang, S.thrust, 0), R.kn, null, by('thrust')] : null,
    S.leo ? [Y.leo, R.d.leo, num(lang, S.leo, 0), R.kg, null, by('leo')] : null,
    S.gto ? [Y.gto, R.d.gto, num(lang, S.gto, 0), R.kg, null, by('gto')] : null,
    S.tli ? [Y.tli, R.d.tli, num(lang, S.tli, 0), R.kg, null, by('tli')] : null,
    reach ? ['i:orbit', R.orb.row, R.orb.tier[reach.tier], null, 'text', <RocketReach key="r" lang={lang} reach={reach} />] : null,
    v.family ? ['i:rocket', R.family, v.family, null] : null,
    v.variant ? ['i:box', R.variant, v.variant, null] : null,
    cc.length ? ['i:globe', L.cc.label, <CountryLinks lang={lang} keys={cc} what="rk" />, null, 'text'] : null,   // ülke: üreticinin devleti (Ariane, Vega: ayrıca ESA)
  ];
  const up = await upcomingOf((l) => rocketForLL2(l.vehicle)?.slug === slug);
  const stages = stageList(v, detail), notes = [Object.keys(S.src).length ? R.dimSrc : null, S.dropped.length ? R.dropped(S.dropped.map((k) => R.d[k === 'launchMass' ? 'mass' : k].toLocaleLowerCase(lang)).join(', '), S.dropped.length) : null].filter(Boolean);
  const srcs = [...new Map([...Object.values(S.src).map((id) => ({ id, ...detail.sources[id] })), ...stages.flatMap((x) => x.sources)].map((x) => [x.id, x])).values()];
  const record = [
    [Y.total, R.r.total, num(lang, St.total, 0), null],
    [Y.success, R.r.success, num(lang, St.success, 0), null],
    [Y.failure, R.r.failure, num(lang, St.failure, 0), null],
    St.pad ? [Y.pad, R.r.pad, num(lang, St.pad, 0), null] : null,
    [Y.rate, R.r.rate, St.total ? pct(lang, St.success / St.total) : null, null],
    [Y.first, R.r.first, dateText(lang, St.first), null],
    [Y.last, R.r.last, dateText(lang, St.last), null],
  ];
  // değişken şemaları (etikete göre): ölçüler ve başarı oranı
  const vz = { ...rocketViz(lang, { length: S.length, diameter: S.diameter, massT: S.launchMass, thrust: S.thrust, leo: S.leo, gto: S.gto }, R.d), [R.r.rate]: rateViz(lang, St.success, St.total) };
  const years = []; for (const l of [...v.launches].reverse()) { const y = l.date.slice(0, 4); if (!years.length || years[years.length - 1][0] !== y) years.push([y, []]); years[years.length - 1][1].push(l); }
  const H = R.hcols;
  return (
    <>
      <Masthead lang={lang} current="rockets" altPath={`/rockets/${v.slug}`} />
      <main id="main" className="wrap rec">
        <Crumb lang={lang} path={[['/rockets', R.back(ROCKETS.length)]]} here={v.name} />
        <header className="rec__head">
          <h1 className="rec__title">{v.name}</h1>
          <p className="rec__des">{cc.length ? <span><CountryLinks lang={lang} keys={cc} what="rk" /></span> : null}{v.manufacturer.length ? <span>{v.manufacturer.map((m, i) => { const c = companyOfMaker(m); return <span key={m}>{i ? ' / ' : ''}{c ? <Link href={`/${lang}/companies/${c.slug}`} prefetch={false}>{m}</Link> : m}</span>; })}</span> : null}{v.aka ? <span>{v.aka}</span> : null}<span className="mono">{St.first?.slice(0, 4)} – {St.last?.slice(0, 4)}</span></p>
        </header>
        <RocketExplorer lang={lang} name={v.name} spec={S} cizim={cizim} stages={stages} updated={upd} shrunk={!cizim && rocketLayout(S).shrink < 0.97} retrieved={detail.retrieved}
          dims={<div className="el"><ElementBlock caption={R.dims} rows={withViz(dims, vz)} />{notes.map((x) => <p key={x} className="el__note">{x}</p>)}</div>} record={<ElementBlock caption={R.record} rows={withViz(record, vz)} />} />
        {up.ok && !up.list.length ? null : <Upcoming lang={lang} up={up} title={L.co.nextT} />}
        <section className="rec__sec" aria-labelledby="hist-h">
          <div className="sec__head"><h2 id="hist-h" className="sec__title">{R.hist}</h2></div>
          <p className="ca__lead">{R.histLead(St.total, St.first ? St.first.slice(0, 4) : '', St.pad)}</p>
          {years.map(([y, ls], k) => (
            <details key={y} className="yr" open={k < 2}>
              <summary><span className="yr__y">{y}</span><span className="yr__n mono">{ls.filter((l) => l.outcome !== 'E').length}{ls.some((l) => l.outcome === 'F') ? ` · ${ls.filter((l) => l.outcome === 'F').length} ${R.r.failure.toLocaleLowerCase(lang)}` : ''}{ls.some((l) => l.outcome === 'E') ? ` · ${ls.filter((l) => l.outcome === 'E').length} ${R.out.E.toLocaleLowerCase(lang)}` : ''}</span></summary>
              <div className="tbl" role="region" aria-label={tblName(lang, `${R.hist} ${y}`)} tabIndex={0}>
                <table>
                  <thead><tr><th scope="col">{H.date}</th><th scope="col">{H.flight}</th><th scope="col">{H.mission}</th><th scope="col">{H.site}</th><th scope="col">{H.outcome}</th></tr></thead>
                  <tbody>
                    <RocketLaunchRows out={R.out} rows={ls.map((l) => [`${l.date}${l.time ? ` ${l.time}` : ''}`, l.flight || '—', l.mission || l.tag, missionHref(lang, l.tag), ...siteCell(lang, l), l.pad || '', l.outcome])} />
                  </tbody>
                </table>
              </div>
            </details>
          ))}
        </section>
        <section className="rec__src" aria-labelledby="src-h">
          <h2 id="src-h" className="rec__srch">{L.ast.sources}</h2>
          <ul>
            <li>{R.src(upd)} <a href="https://planet4589.org/space/gcat/" rel="noopener">GCAT<ArrowOut size={11} /></a></li>
            {srcs.map((x) => (
              <li key={x.id}>{x.by}, {x.t}; {x.ozet ? R.x.extract(date(lang, x.ozet)) : R.x.retrieved(date(lang, x.at || detail.retrieved))} <a href={x.u} rel="noopener">{new URL(x.u).hostname.replace(/^www\./, '')}<ArrowOut size={11} /></a></li>
            ))}
          </ul>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  );
}
