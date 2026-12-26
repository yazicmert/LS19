// görev kaydı: bir yörünge ya da derin uzay fırlatması (data/gorevler.json; GCAT). Fırlatma bloğu (tarih, roket, üs, rampa, fırlatan
// kuruluş, sonuç, hedeflenen yörünge, ulaşılan yükseklikler), taşınan yükler (uydu kataloğuna ya da uzay aracı sayfasına bağlı), ilgili sayfalar, önceki/sonraki
// fırlatma. İnsanlı, Ay, gezegen ve derin uzay görevleri derlemede üretilir; Dünya yörüngesindekiler ilk istekte (veri derlemede gelir).
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { telModel } from '@/lib/teleskopmodel';
import TelescopeOutput from '@/components/TelescopeOutput';
import Instruments from '@/components/Instruments';
import Measurements from '@/components/Measurements';
import Masthead from '@/components/Masthead';
import Footer from '@/components/Footer';
import ElementBlock from '@/components/ElementBlock';
import CountryLinks from '@/components/CountryLinks';
import { pageMeta } from '@/lib/seo';
import { t, num, date, dateText, tblName } from '@/lib/i18n';
import { countryLabel } from '@/lib/country';
import { MISSIONS, MS_RETRIEVED, MS_GCAT, missionById, neighbours, featured, nameOf, siteLabel } from '@/lib/gorevler';
import CraftModels from '@/components/CraftModels';
import ModelViewer from '@/components/ModelViewer';
import { zoomHint } from '@/lib/modelzoom';
import MissionOrbit from '@/components/MissionOrbit';
import { craftById, modelsOf } from '@/lib/craft';
import { SATS } from '@/lib/satellites';
import { SITES } from '@/lib/sites';
import { crewOf, AS_RETRIEVED } from '@/lib/insanli';
import { fmtDur } from '@/lib/duration';
import { trOf } from '@/lib/ceviri';
import CraftTrajectories from '@/components/CraftTrajectories';
import { Place, placeName, tjStrings } from '@/components/Place';
import { craftScenes, sceneBody, sceneMoons, TJ_RETRIEVED } from '@/lib/trajectories';
import { programOfMission } from '@/lib/programStats';
import { reachedOrbit, HA_MAX } from '@/lib/gorevKural';

// Derlemede üretilmez: her sayfa ilk ziyarette üretilip dağıtım boyunca önbellekte kalır (ISR). Hepsini derlemede üretmek dağıtım
// başına ~1 GB tutuyordu (Vercel dağıtım depolaması). Bilinmeyen kimlik aşağıda notFound() ile 404 olur; dil düzende denetlenir.
export const dynamicParams = true;
export function generateStaticParams() { return []; }
export async function generateMetadata({ params }) {
  const { lang, id } = await params, m = missionById(id); if (!m) return {};
  const G = t(lang).gv;
  const fe = featured(m);
  return pageMeta(lang, `/missions/${id}`, { title: `${nameOf(m, lang)} (${m.d.slice(0, 4)})`, description: fe ? fe.s[lang === 'tr' ? 'tr' : 'en'] : `${G.kinds[m.kind]}: ${[nameOf(m, lang), dateText(lang, m.d), m.lv, siteLabel(m, lang)].filter(Boolean).join(', ')} — ${G.ok[m.ok]}. ${m.p.length ? `${m.p.slice(0, 4).map((x) => x.n).join(', ')}. ` : ''}GCAT.` });
}
export default async function Mission({ params }) {
  const { lang, id } = await params, m = missionById(id); if (!m) notFound();
  const L = t(lang), G = L.gv, R = G.rows, AS = L.as, crew = crewOf(m), role = (r) => (r ? AS.roles[r] || AS.roles[r.replace(/ \d+$/, '')] || r : '—'), site = m.ss ? SITES.find((s) => s.slug === m.ss) : null, stName = siteLabel(m, lang), { prev, next } = neighbours(m);
  // yükseklikler: yörüngeye ulaşan fırlatmada yakın × uzak nokta, ulaşamayanda (varsa) çıkılan en yüksek nokta
  const orbited = reachedOrbit(m), km = (v) => (v == null ? '—' : `${v === HA_MAX ? '> ' : ''}${num(lang, v, 0)}`), pair = orbited ? m.hp != null || m.ha != null : !m.nl && m.hp != null && m.hp > -100;
  const rows = [
    ['i:cal', R.date, dateText(lang, `${m.d}${m.t ? ` ${m.t}` : ''}`, { utc: false }), null, null, m.u ? G.uncertain : null],
    ['i:rocket', R.lv, m.lvs ? <Link href={`/${lang}/rockets/${m.lvs}`}>{m.lv}</Link> : m.lv || '—', null, 'text', m.lvv ? m.lvv : null],
    ['i:pin', R.site, site ? <Link href={`/${lang}/launches/sites/${site.slug}`}>{stName}</Link> : stName || '—', null, 'text', m.pad ? `${R.pad} ${m.pad}` : null],
    ['i:flag', R.agency, m.ag.join(', ') || '—', null, 'text'],
    ['i:globe', R.country, <CountryLinks key="cc" lang={lang} keys={m.cc} what="ms" sep=", " />, null, 'text', m.lcc ? m.lcc.map((k) => countryLabel(lang, k)).join(', ') : null],
    ['i:status', R.ok, G.ok[m.ok], null, 'text', m.nl ? G.held[m.nl] : null],
    G.orb[m.orb] ? ['i:orbit', m.sub ? R.path : R.orbit, m.atm ? G.atm : G.orb[m.orb], null, 'text'] : null,
    pair ? ['hₚ hₐ', R.peri, `${km(m.hp)} × ${km(m.ha)}`, 'km'] : !orbited && !m.nl && m.ha > 0 ? ['hₘₐₓ', R.apex, km(m.ha), 'km'] : null,
    m.i != null ? ['i', R.inc, num(lang, m.i, 1), '°'] : null,
    m.dur ? ['Δt', L.as.dur, fmtDur(lang, m.dur, 3), null, null, m.end ? `→ ${dateText(lang, m.end.slice(0, 16))}` : null] : null,
    m.sc ? ['i:person', L.as.sc, m.sc, null, 'text'] : null,
    m.tag ? ['i:tag', R.tag, m.tag, null] : null,
    m.f ? ['i:tag', R.flight, m.f, null] : null,
    m.hw ? ['i:box', R.hw, m.hw, null, 'text'] : null,
  ];
  // öne çıkan görev: açıklama, olaylar, kaynaklar; 3B model: gezegen aracının modeli ya da yüklerden 3B modeli olan uydununki
  const fe = featured(m), lk = lang === 'tr' ? 'tr' : 'en', C = L.cr, craft = m.cr ? craftById(m.cr) : null;
  const craftModels = craft ? modelsOf(craft).map((x) => ({ src: x.src, label: C.models[x.part || 'main'], aria: C.viewer(`${craft.name}${x.part ? ` — ${C.models[x.part]}` : ''}`), scale: '' })) : [];
  const tm = craftModels.length ? null : telModel(m.id);   // teleskop: gezegen kaydında da etkin kümede de yok
  if (tm) craftModels.push({ src: tm.src, label: C.models.main, aria: C.viewer(tm.name), scale: '', yaw: tm.yaw });
  const satModel = !craftModels.length ? m.p.map((x) => (x.L === 's' ? SATS.find((o) => o.norad === x.k) : null)).find((o) => o && o.model) : null;
  // ulaşılan Dünya yörüngesi (yakın/uzak nokta biliniyorsa); yörüngeye ulaşamayan fırlatmada, kaçış, derin uzay ve alt yörünge görevlerinde çizilmez
  // yalnız uzak nokta kayıtlıysa (GCAT'te çoğu kayıt) daire, istasyon yörüngesinde ve değer yoksa anma değerler (410 km, 51,6°) çizilir; sayfa notu söyler
  const GO = L.gvo, closed = ['EEO', 'DSO', 'SUB'].includes(m.orb), nom = !closed && m.orb === 'ISS' && m.ha == null && m.hp == null;
  const oHa = nom ? 410 : m.ha != null ? m.ha : m.hp, oHp = nom ? 410 : m.hp != null ? m.hp : m.ha, oInc = m.i != null ? m.i : nom ? 51.6 : null, oMode = nom ? 'nom' : m.hp == null || m.ha == null ? 'circ' : '';
  const hasOrb = !closed && orbited && m.ha !== HA_MAX && oHa != null && oHa > 0 && oHa < 600000;
  const payHref = (x) => (x.L === 's' ? `/${lang}/satellites/${x.k}` : x.L === 'c' ? `/${lang}/sat/${x.k}` : null);
  // gezegen aracı görevi: gidilen yerler ve 3B yörünge sahneleri (uzay aracı sayfasıyla aynı bileşen)
  // ulaşılamayan hedefin yanına ne olduğu yazılır (yanından geçtiyse "ıskaladı")
  const dest = m.cr ? [...new Set(m.to || [])] : [], MISS = ['failed', 'lost', 'missed'];
  const missed = new Map((craft ? craft.at : []).filter((a) => a.kinds.length && a.kinds.every((k) => MISS.includes(k))).map((a) => [a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug, L.pl.kinds[a.kinds[0] === 'failed' && a.close != null ? 'missed' : a.kinds[0]]]));
  const tj = m.cr ? craftScenes(m.cr).map(({ place, track }) => ({ place, track, label: placeName(L, place), body: sceneBody(place), moons: sceneMoons(place) })) : [];
  return (
    <>
      <Masthead lang={lang} current="missions" altPath={`/missions/${id}`} />
      <main id="main" className="wrap rec">
        <nav className="crumb" aria-label={t(lang).nav.crumb}><Link href={`/${lang}/missions`}>{G.allMs}</Link><span aria-hidden="true"> / </span><Link href={`/${lang}/missions?kind=${m.kind}`}>{G.kinds[m.kind]}</Link></nav>
        <header className="rec__head">
          <p className="rec__kicker">{G.kicker} · {m.d.slice(0, 4)}{m.sub && !m.atm ? ` · ${AS.sub}` : ''}</p>
          <h1 className="rec__title">{nameOf(m, lang)}</h1>
          <p className="rec__des">
            <span className={`flag gv__k--${m.kind}`}>{G.kinds[m.kind]}</span>
            <span className={`flag${m.ok === 'F' ? ' flag--ink' : ''}`}>{G.ok[m.ok]}</span>
            <span className="mono">{dateText(lang, m.d)}</span>
            {fe ? <span className="flag gv__fe">{G.fe}</span> : null}
          </p>
        </header>
        <div className="rec__grid">
          <div className="rec__data"><ElementBlock caption={G.launchT} rows={rows} /></div>
          <div className="rec__model">
            {craftModels.length ? <div className="gv__model"><CraftModels lang={lang} models={craftModels} pick={C.modelPick} loading={C.loading} error={C.error} hint={C.hint} scaleLabel={C.scale} /><p className="note">{C.modelNote}</p></div> : null}
            {satModel ? <div className="gv__model"><ModelViewer src={`/models/sat/${satModel.model.key}.glb`} keepMaterials label={C.viewer(satModel.name)} loading={C.loading} error={C.error} hint={zoomHint(satModel.model.key, C.hint, lang)} /></div> : null}
            {hasOrb ? <div className="gv__model"><MissionOrbit hp={oHp} ha={oHa} inc={oInc} lat={site && site.lat != null ? site.lat : null} lon={site && site.lat != null ? site.lon : null} omega={m.orb === 'MOL' ? 270 : 0} label={GO.alt(num(lang, Math.min(oHp, oHa), 0), num(lang, Math.max(oHp, oHa), 0), oInc != null ? num(lang, oInc, 1) : null, site ? stName : null)} loading={GO.loading} error={GO.error} hint={GO.hint} /><p className="note">{GO.note(oInc != null)}{oMode ? ` ${GO[oMode === 'nom' ? 'noteNom' : 'noteCirc']}` : ''}{m.orb === 'MOL' ? ` ${GO.noteMol}` : ''}</p></div> : null}
            <section aria-labelledby="mr-h" className="gv__more">
              <h2 id="mr-h" className="el__cap">{G.moreT}</h2>
              <ul className="sb__links gv__links">
                {programOfMission(m) ? <li><Link className="lnk" href={`/${lang}/missions/programs/${programOfMission(m).slug}`}>{L.gvp.on(programOfMission(m).name[lang === 'tr' ? 'tr' : 'en'])}</Link></li> : null}
                {m.cr ? <li><Link className="lnk" href={`/${lang}/planets/craft/${m.cr}`}>{G.craft}</Link></li> : null}
                {m.lvs ? <li><Link className="lnk" href={`/${lang}/rockets/${m.lvs}`}>{G.rocketLink(m.lv)}</Link></li> : null}
                {site ? <li><Link className="lnk" href={`/${lang}/launches/sites/${site.slug}`}>{G.siteLink(stName)}</Link></li> : null}
                <li><Link className="lnk" href={`/${lang}/missions?decade=${Math.floor(+m.d.slice(0, 4) / 10) * 10}&kind=${m.kind}`}>{`${G.kinds[m.kind]} · ${G.decade(Math.floor(+m.d.slice(0, 4) / 10) * 10)}`}</Link></li>
              </ul>
              <p className="gv__nav">
                {prev ? <Link href={`/${lang}/missions/${prev.id}`}>← {G.prevMs}: {nameOf(prev, lang)}</Link> : null}
                {next ? <Link href={`/${lang}/missions/${next.id}`}>{G.nextMs}: {nameOf(next, lang)} →</Link> : null}
              </p>
            </section>
          </div>
        </div>
        {fe ? (
          <section className="rec__sec" aria-labelledby="sm-h">
            <div className="sec__head"><h2 id="sm-h" className="sec__title">{G.sumT}</h2></div>
            <p className="gv__sum">{fe.s[lk]}</p>
            <h3 className="el__cap">{G.evT}</h3>
            <ol className="gv__ev">{fe.e.map(([d, en, tr]) => <li key={d + en}><span className="mono">{d}</span><span>{lk === 'tr' ? tr : en}</span></li>)}</ol>
            <p className="note">{G.srcT}: {fe.src.map((u) => <a key={u} className="lnk" href={u} rel="noopener noreferrer">{new URL(u).hostname.replace(/^www\./, '')}</a>).reduce((a, x) => (a.length ? [...a, ' · ', x] : [x]), [])}</p>
          </section>
        ) : null}
        {m.p.length === 1 ? <Instruments lang={lang} offcat={m.p[0].k} /> : null}
        <TelescopeOutput lang={lang} mission={m.id} />
        <Measurements lang={lang} mission={m.id} />
        {crew.length ? (
          <section className="rec__sec" aria-labelledby="cw-h">
            <div className="sec__head"><h2 id="cw-h" className="sec__title">{AS.crewT}</h2></div>
            <p className="ca__lead">{AS.crewLead(crew.length)}</p>
            <div className="tbl" role="region" aria-label={tblName(lang, AS.crewT)} tabIndex={0}>
              <table className="tbl--text">
                <thead><tr><th scope="col">{AS.crewCols.name}</th><th scope="col">{AS.crewCols.role}</th><th scope="col">{AS.crewCols.country}</th></tr></thead>
                <tbody>
                  {crew.map((c) => (
                    <tr key={c.slug}>
                      <th scope="row">{c.a ? <Link href={`/${lang}/astronauts/${c.slug}`}>{c.a.name}</Link> : c.slug}{!c.landed ? <span className="plm__parts">{AS.notLanded}</span> : null}</th>
                      <td>{role(c.role)}</td>
                      <td className="txt">{c.a && c.a.cc.length ? c.a.cc.map((k) => countryLabel(lang, k)).join(', ') : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {m.desc ? (() => {
              // Türkçe sayfada makine çevirisi (varsa), özgün İngilizce açılır kutuda
              const tr = lang === 'tr' ? trOf(`ms:${m.id}`, m.desc) : null, lic = <a className="lnk" href={AS.licUrl} rel="license noopener">{AS.lic}</a>;
              return (
                <>
                  <h3 className="el__cap gv__crew">{AS.about}</h3>
                  {/^ss1-/.test(m.ll || '') ? <><p className="ca__lead">{tr || m.desc}</p><p className="note">{AS.ownNote}</p></>
                    : tr ? <><p lang="tr" className="ca__lead">{tr}</p><p className="note">{AS.mtNote} {lic}</p><details className="as__orig"><summary>{AS.orig}</summary><p lang="en">{m.desc}</p></details></>
                    : <><p lang="en" className="ca__lead">{m.desc}</p>{AS.bioNote ? <p className="note">{AS.bioNote.replace('Özgeçmiş', 'Açıklama')} {lic}</p> : null}</>}
                </>
              );
            })() : null}
            <p><Link className="lnk" href={`/${lang}/astronauts`}>{AS.link}</Link></p>
          </section>
        ) : null}
        {/* kalkmayan fırlatmada ve atmosfer içi denemede yük yok: "GCAT yük kaydetmemiş" notu yanıltırdı */}
        {m.nl || m.atm ? null : (
          <section className="rec__sec" aria-labelledby="py-h">
          <div className="sec__head"><h2 id="py-h" className="sec__title">{G.payT}</h2></div>
          {m.p.length ? (
            <>
              <p className="ca__lead">{G.payLead(m.p.length)}</p>
              <div className="tbl" role="region" aria-label={tblName(lang, G.payT)} tabIndex={0}>
                <table className="tbl--text">
                  <thead><tr><th scope="col">{G.payCols.name}</th><th scope="col">{G.payCols.piece}</th><th scope="col">{G.payCols.owner}</th><th scope="col">{G.payCols.country}</th><th scope="col" className="r">{G.payCols.norad}</th></tr></thead>
                  <tbody>
                    {m.p.map((x) => { const h = payHref(x); return (
                      <tr key={x.p || x.n}>
                        <th scope="row">{h ? <Link href={h}>{x.n}</Link> : x.n}{x.h ? <span className="flag flag--sm gv__k--crew">{G.crewed}</span> : null}</th>
                        <td className="mono">{x.p || '—'}</td>
                        <td>{x.o || '—'}</td>
                        <td className="txt">{x.cc ? countryLabel(lang, x.cc) : '—'}</td>
                        <td className="r mono">{x.k || '—'}</td>
                      </tr>
                    ); })}
                  </tbody>
                </table>
              </div>
            </>
          ) : <p className="ca__lead">{G.payNone}</p>}
          </section>
        )}
        {dest.length ? (
          <section className="rec__sec" aria-labelledby="wh-h">
            <div className="sec__head"><h2 id="wh-h" className="sec__title">{C.whereT}</h2></div>
            <ul className="sb__links gv__links">{dest.map((at) => <li key={at}><Place lang={lang} L={L} at={at} />{missed.has(at) ? <span className="plm__parts">{missed.get(at)}</span> : null}</li>)}</ul>
          </section>
        ) : null}
        {tj.length ? (
          <section className="rec__sec" aria-labelledby="tj-h">
            <div className="sec__head"><h2 id="tj-h" className="sec__title">{L.tj.craftTitle}</h2></div>
            <p className="ca__lead">{L.tj.craftLead}</p>
            <CraftTrajectories lang={lang} scenes={tj} S={tjStrings(L.tj)} pick={C.whereT} />
            <p className="note">{L.tj.src(date(lang, TJ_RETRIEVED))}</p>
          </section>
        ) : null}
        <p className="note">{G.src(date(lang, MS_RETRIEVED), date(lang, MS_GCAT))}</p>
        {crew.length ? <p className="note">{AS.src(date(lang, AS_RETRIEVED))}</p> : null}
      </main>
      <Footer lang={lang} />
    </>
  );
}
