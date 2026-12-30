// gezegen görevinin araç sayfası: GCAT'ten ana aracın özellikleri (kütle, boyut, platform, üretici, motor), 3B model(ler) (NASA), gittiği her
// gezegen ve büyük uydu (ne oldu, en yakın geçiş, yörünge), aletleri (data/uydu-alet.json; yoksa NASA NSSDCA listesi), inişler, parçalar ve bütün olaylar
// (GCAT lprcat; cisme göre), kaynaklar
import Link from 'next/link';
import Crumb from '@/components/Crumb';
import { missionHref, missionId } from '@/lib/missionId';
import { missionById, siteLabel } from '@/lib/gorevler';
import { Bag, Kurumlar, Us } from '@/components/Iliski';
import { notFound } from 'next/navigation';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import CraftModels from '@/components/CraftModels';
import { NoModel } from '@/components/ModelNotu';
import Instruments from '@/components/Instruments';
import { offCatalog } from '@/lib/aletler';
import CraftTrajectories from '@/components/CraftTrajectories';
import { AsteroidVisits, Place, placeName, tjStrings } from '@/components/Place';
import VarTip from '@/components/VarTip';
import PlanetKinds, { orbitLines } from '@/components/PlanetKinds';
import { withViz } from '@/components/viz';
import { craftViz, flybyViz, shapeWords } from '@/components/vizRows';
import { pageMeta } from '@/lib/seo';
import { t, num, date, dateText, tblName } from '@/lib/i18n';
import { CRAFT, CR_GCAT, craftById, craftCountries, modelsOf, sizeOf } from '@/lib/craft';
import CountryLinks from '@/components/CountryLinks';
import { craftScenes, sceneBody, sceneMoons, TJ_RETRIEVED } from '@/lib/trajectories';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, id } = await params, c = craftById(id); if (!c) return {};
  const L = t(lang), places = [...new Set(c.at.map((a) => placeName(L, atKey(a))))].join(', ');
  return pageMeta(lang, `/planets/craft/${id}`, { title: c.name, description: `${L.cr.kicker}: ${c.name} (${[...c.owner, dateText(lang, c.launch)].filter(Boolean).join(', ')}) — ${places}. GCAT, NASA NSSDCA.` });
}
// küçük cisim adresi: "sb/<slug>"
const atKey = (a) => (a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug);
// GCAT olay kodu; sondaki "?" kaydın belirsiz olduğunu söyler
const evName = (C, s) => { const k = String(s || '').replace(/\?$/, ''); return k ? `${C.ev[k] || k}${k !== s ? ' (?)' : ''}` : '—'; };
const km = (lang, v) => (v == null ? '—' : num(lang, v, v > 0 && v < 1 ? 2 : 0));

export default async function Craft({ params }) {
  const { lang, id } = await params, c = craftById(id); if (!c) notFound();
  const L = t(lang), C = L.cr, P = L.pl, R = C.rows, main = c.parts.find((p) => p.name === c.main) || c.parts[0] || {}, cc = craftCountries(c), ms = missionById(missionId(c.tags[0]));
  // iki dilli alet kaydı (data/uydu-alet.json) olan araçta aletler oradan; NSSDCA çizelgesi yalnız baş araştırmacıları yazıyorsa kalır
  const aletli = (ms?.p || []).map((p) => p.k).filter(offCatalog), yuk = !aletli.length || c.instr.some((x) => x.pi);
  const spec = [
    main.mass ? ['m', R.mass, num(lang, main.mass, 0), 'kg'] : null,
    main.dry && main.dry !== main.mass ? ['mₑ', R.dry, num(lang, main.dry, 0), 'kg'] : null,
    main.len ? ['L', R.len, num(lang, main.len, 1), 'm'] : null,
    main.dia ? ['D', R.dia, num(lang, main.dia, 1), 'm'] : null,
    main.span && main.span !== main.dia ? ['b', R.span, num(lang, main.span, 1), 'm'] : null,
    main.shape ? ['i:box', R.shape, main.shape, null] : null,
    main.bus ? ['i:box', R.bus, main.bus, null] : null,
    main.mfr && main.mfr.length ? ['i:factory', R.mfr, <Kurumlar key="m" lang={lang} names={main.mfr} sep=", " />, null, 'text'] : null,
    main.motor ? ['i:motor', R.motor, main.motor, null] : null,
    ['i:flag', R.owner, <Kurumlar key="o" lang={lang} names={c.owner} sep=", " />, null, 'text'],
    cc.length ? ['i:globe', L.cc.label, <CountryLinks lang={lang} keys={cc} what="cr" sep=", " />, null, 'text'] : null,   // ülke: parçaların GCAT devletleri, ana aracınki önce
    ['i:cal', R.launch, <Link key="ms" href={missionHref(lang, c.tags[0])}>{dateText(lang, c.launch) || '—'}</Link>, null, 'text'],
    ms && ms.lv ? ['i:rocket', L.gv.rows.lv, <Bag key="lv" href={ms.lvs ? `/${lang}/rockets/${ms.lvs}` : null}>{ms.lv}</Bag>, null, 'text'] : null,
    ms && siteLabel(ms, lang) ? ['i:pin', L.gv.rows.site, <Us key="us" lang={lang} slug={ms.ss}>{siteLabel(ms, lang)}</Us>, null, 'text'] : null,
  ];
  const size = sizeOf(main), models = modelsOf(c).map((x) => ({ src: x.src, label: C.models[x.part || 'main'], aria: C.viewer(`${c.name}${x.part ? ` — ${C.models[x.part]}` : ''}`), scale: !x.part && size ? `${num(lang, size, 1)} m` : '' }));
  // gittiği yerler: aynı cisim birden çok kez geçmez (Voyager 2: dört gezegen)
  const seen = new Set(), where = c.at.filter((a) => { const k = atKey(a); if (seen.has(k)) return false; seen.add(k); return true; });
  // zaman çizelgesi: cisme göre gruplar (ilk görünüş sırasıyla)
  const groups = new Map(); for (const e of c.events) { if (!groups.has(e.at)) groups.set(e.at, []); groups.get(e.at).push(e); }
  const parts = c.parts.filter((p) => p.name !== c.main || c.parts.length > 1);
  const tj = craftScenes(c.id).map(({ place, track }) => ({ place, track, label: placeName(L, place), body: sceneBody(place), moons: sceneMoons(place) }));
  return (
    <>
      <Masthead lang={lang} current="planets" altPath={`/planets/craft/${id}`} />
      <main id="main" className="wrap rec">
        <Crumb lang={lang} path={[['/planets', C.back], ['/planets/craft', L.cc.title]]} here={c.name} />
        <header className="rec__head">
          <p className="rec__kicker">{C.kicker}</p>
          <h1 className="rec__title">{c.name}</h1>
          <p className="rec__des">{cc.length ? <span><CountryLinks lang={lang} keys={cc} what="cr" sep=", " /></span> : null}<span>{c.owner.join(', ')}</span><Link className="mono" href={missionHref(lang, c.tags[0])}>{C.launched(dateText(lang, c.launch) || '—')}</Link></p>
        </header>
        <div className="rec__grid">
          <div className="rec__data">
            <ElementBlock caption={C.specT} rows={withViz(spec, craftViz(lang, main))} />
            <p className="el__note">{C.specNote}</p>
          </div>
          <div className="rec__model">
            {models.length ? <><CraftModels lang={lang} models={models} pick={C.modelPick} loading={C.loading} error={C.error} hint={C.hint} scaleLabel={C.scale} /><p className="note">{C.modelNote}</p></> : <NoModel lang={lang} id={c.id} />}
          </div>
        </div>

        <section className="rec__sec" aria-labelledby="wh-h">
          <div className="sec__head"><h2 id="wh-h" className="sec__title">{C.whereT}</h2></div>
          <p className="ca__lead">{C.whereLead}</p>
          <ul className="crw">
            {where.map((a) => { const at = atKey(a); return (
              <li key={at} className="crw__i">
                <p className="crw__n"><Place lang={lang} L={L} at={at} /></p>
                <p><PlanetKinds P={P} kinds={a.kinds} who={a.who} /></p>
                <p className="mono crw__f">{dateText(lang, a.arrive) || '—'}</p>
                {a.orb ? orbitLines(lang, C, a).map((x) => <p key={x} className="mono crw__f">{x}</p>) : a.close != null ? <p className="mono crw__f">{(() => { const fv = flybyViz(lang, a); return fv ? <VarTip label={C.close(km(lang, a.close))} text={fv.text}>{fv.node}</VarTip> : C.close(km(lang, a.close)); })()}</p> : null}
              </li>
            ); })}
          </ul>
          <AsteroidVisits lang={lang} ms={id} />
        </section>

        {tj.length ? (
          <section className="rec__sec" aria-labelledby="tj-h">
            <div className="sec__head"><h2 id="tj-h" className="sec__title">{L.tj.craftTitle}</h2></div>
            <p className="ca__lead">{L.tj.craftLead}</p>
            <CraftTrajectories lang={lang} scenes={tj} S={tjStrings(L.tj)} pick={C.whereT} />
            <p className="note">{L.tj.src(date(lang, TJ_RETRIEVED))}</p>
          </section>
        ) : null}

        {aletli.map((k) => <Instruments key={k} lang={lang} offcat={k} />)}
        {yuk ? <section className="rec__sec" aria-labelledby="py-h">
          <div className="sec__head"><h2 id="py-h" className="sec__title">{C.payT}</h2></div>
          {c.instr.length ? (
            <>
              <p className="ca__lead">{c.instrSrc ? C.payLeadAgency(num(lang, c.instr.length, 0)) : C.payLead(num(lang, c.instr.length, 0))}</p>
              <div className="tbl" role="region" aria-label={tblName(lang, C.payT)} tabIndex={0}>
                <table className="tbl--text">
                  <thead><tr><th scope="col">{C.payCols.n}</th>{c.instr.some((x) => x.pi) ? <th scope="col">{C.payCols.pi}</th> : null}</tr></thead>
                  <tbody>{c.instr.map((x, k) => <tr key={k}><th scope="row">{x.n}</th>{c.instr.some((y) => y.pi) ? <td>{x.pi || '—'}</td> : null}</tr>)}</tbody>
                </table>
              </div>
            </>
          ) : <p className="ca__lead">{C.payNone}</p>}
          {c.instrSrc ? <p className="note">{C.paySrc} {c.instrSrc.map((u) => <a key={u} className="lnk" href={u} rel="noopener noreferrer">{new URL(u).hostname.replace(/^www\./, '')}</a>)}</p> : null}
          {c.nssdc.length ? <p className="note">{c.nssdc.map((x) => <a key={x} className="lnk" href={`https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=${x}`} rel="noopener noreferrer">{C.payLink(x)}</a>).reduce((acc, x) => (acc.length ? [...acc, ' · ', x] : [x]), [])}</p> : null}
        </section> : null}

        {c.landings.length ? (
          <section className="rec__sec" aria-labelledby="ld-h">
            <div className="sec__head"><h2 id="ld-h" className="sec__title">{C.landT}</h2></div>
            <div className="tbl" role="region" aria-label={tblName(lang, C.landT)} tabIndex={0}>
              <table className="tbl--text">
                <thead><tr><th scope="col">{C.landCols.name}</th><th scope="col">{C.landCols.at}</th><th scope="col">{C.landCols.res}</th><th scope="col">{C.landCols.date}</th><th scope="col">{C.landCols.site}</th><th scope="col">{C.landCols.dur}</th></tr></thead>
                <tbody>
                  {c.landings.map((l, k) => (
                    <tr key={k}>
                      <th scope="row">{l.name}</th>
                      <td><Place lang={lang} L={L} at={l.at} /></td>
                      <td>{C.res[l.active ? 'active' : l.idle ? 'idle' : (l.status || '')[0]] || l.status || '—'}</td>
                      <td className="mono">{l.landed || '—'}</td>
                      <td>{l.site || '—'}{l.lat != null && l.lon != null ? <span className="plm__parts mono">{num(lang, l.lat, 2)}°, {num(lang, l.lon, 2)}°</span> : null}</td>
                      <td>{l.dur != null && !l.idle ? (l.active ? P.surfActive : P.surfDays)(num(lang, l.dur, l.dur < 10 ? 1 : 0)) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {parts.length ? (
          <section className="rec__sec" aria-labelledby="pt-h">
            <div className="sec__head"><h2 id="pt-h" className="sec__title">{C.partsT}</h2></div>
            <div className="tbl" role="region" aria-label={tblName(lang, C.partsT)} tabIndex={0}>
              <table className="tbl--text">
                <thead><tr><th scope="col">{C.partCols.name}</th><th scope="col">{C.partCols.pl}</th><th scope="col" className="r">{C.partCols.mass}</th><th scope="col" className="r">{C.partCols.size}</th><th scope="col">{C.partCols.shape}</th></tr></thead>
                <tbody>
                  {parts.map((p) => (
                    <tr key={p.name}>
                      <th scope="row">{p.name}</th>
                      <td>{p.pl && p.pl !== p.name ? p.pl : '—'}</td>
                      <td className="r">{p.mass ? num(lang, p.mass, 0) : '—'}</td>
                      <td className="r mono">{[p.len, p.dia, p.span].map((x) => (x ? num(lang, x, 1) : '–')).join(' × ')}</td>
                      <td>{p.shape ? <span title={`GCAT: ${p.shape}`}>{shapeWords(lang, p.shape)}</span> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {c.events.length ? <section className="rec__sec" aria-labelledby="tl-h">
          <div className="sec__head"><h2 id="tl-h" className="sec__title">{C.tlT}</h2></div>
          <p className="ca__lead">{C.tlLead(num(lang, c.events.length, 0))}</p>
          <div className="yrs">
            {[...groups.entries()].map(([at, evs]) => (
              <details key={at} className="yrs__y" open={evs.length <= 12}>
                <summary><span>{placeName(L, at)}</span><span className="yrs__n">{num(lang, evs.length, 0)}</span></summary>
                <div className="tbl" role="region" aria-label={tblName(lang, `${C.tlT}: ${placeName(L, at)}`)} tabIndex={0}>
                  <table className="tbl--text crt">
                    <thead><tr><th scope="col">{C.tlCols.d}</th><th scope="col">{C.tlCols.end}</th><th scope="col">{C.tlCols.who}</th><th scope="col">{C.tlCols.ev}</th><th scope="col" className="r">{C.tlCols.near}</th><th scope="col" className="r">{C.tlCols.inc}</th><th scope="col">{C.tlCols.next}</th></tr></thead>
                    <tbody>
                      {evs.map((e, k) => (
                        <tr key={k}>
                          <td className="mono">{e.d}</td>
                          <td className="mono">{e.end || '—'}</td>
                          <td>{e.who}</td>
                          <td>{e.plan ? C.plan : evName(C, e.s)}</td>
                          <td className="r mono">{e.peri != null || e.apo != null ? `${km(lang, e.peri)} / ${km(lang, e.apo)}` : '—'}</td>
                          <td className="r mono">{e.inc != null ? `${num(lang, e.inc, 1)}°` : '—'}</td>
                          <td>{e.dest ? <Place lang={lang} L={L} at={e.dest} /> : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </div>
        </section> : null}
        <p className="note">{C.src(date(lang, c.instrD), date(lang, CR_GCAT))}</p>
      </main>
      <Footer lang={lang} />
    </>
  );
}
