// görev sayfasının parçaları: fırlatma satırları, 3B model, ulaşılan yörünge, ilgili sayfalar ve bölümler. Verisi olmayan parça çizilmez.
// Parçalar missionView'un nesnesini (x) alır: { lang, L, G, m, site, stName, craft }
import Link from 'next/link';
import CountryLinks from './CountryLinks';
import CraftModels from './CraftModels';
import CraftTrajectories from './CraftTrajectories';
import MissionOrbit from './MissionOrbit';
import ModelViewer from './ModelViewer';
import { Kodlar } from './Iliski';
import { AsteroidVisits, Place, placeName, tjStrings } from './Place';
import { t, num, date, dateText, tblName } from '@/lib/i18n';
import { trOf } from '@/lib/ceviri';
import { countryLabel } from '@/lib/country';
import { craftById, modelsOf } from '@/lib/craft';
import { fmtDur } from '@/lib/duration';
import { reachedOrbit, HA_MAX } from '@/lib/gorevKural';
import { neighbours, nameOf, siteLabel } from '@/lib/gorevler';
import { zoomHint } from '@/lib/modelzoom';
import { programOfMission } from '@/lib/programStats';
import { SATS } from '@/lib/satellites';
import { SITES } from '@/lib/sites';
import { visitsOf } from '@/lib/ziyaret';
import { telModel } from '@/lib/teleskopmodel';
import { craftScenes, sceneBody, sceneMoons, TJ_RETRIEVED } from '@/lib/trajectories';

export function missionView(lang, m) {
  const L = t(lang);
  return { lang, L, G: L.gv, m, site: m.ss ? SITES.find((s) => s.slug === m.ss) : null, stName: siteLabel(m, lang), craft: m.cr ? craftById(m.cr) : null };
}
function Sec({ id, title, children }) {
  return (
    <section className="rec__sec" aria-labelledby={id}>
      <div className="sec__head"><h2 id={id} className="sec__title">{title}</h2></div>
      {children}
    </section>
  );
}
function Table({ lang, name, cols, children }) {
  return (
    <div className="tbl" role="region" aria-label={tblName(lang, name)} tabIndex={0}>
      <table className="tbl--text">
        <thead><tr>{cols}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
const Col = ({ children, className }) => <th scope="col" className={className}>{children}</th>;
const LinkItem = ({ href, children }) => <li><Link className="lnk" href={href}>{children}</Link></li>;

// yükseklikler: yörüngeye ulaşan fırlatmada yakın × uzak nokta, ulaşamayanda (varsa) çıkılan en yüksek nokta
function altitudeRow({ lang, G, m }) {
  const R = G.rows, orbited = reachedOrbit(m), km = (v) => (v == null ? '—' : `${v === HA_MAX ? '> ' : ''}${num(lang, v, 0)}`);
  const pair = orbited ? m.hp != null || m.ha != null : !m.nl && m.hp != null && m.hp > -100;
  if (pair) return ['hₚ hₐ', R.peri, `${km(m.hp)} × ${km(m.ha)}`, 'km'];
  return !orbited && !m.nl && m.ha > 0 ? ['hₘₐₓ', R.apex, km(m.ha), 'km'] : null;
}
export function launchRows(x) {
  const { lang, L, G, m, site, stName } = x, R = G.rows;
  return [
    ['i:cal', R.date, dateText(lang, `${m.d}${m.t ? ` ${m.t}` : ''}`, { utc: false }), null, null, m.u ? G.uncertain : null],
    ['i:rocket', R.lv, m.lvs ? <Link href={`/${lang}/rockets/${m.lvs}`}>{m.lv}</Link> : m.lv || '—', null, 'text', m.lvv ? m.lvv : null],
    ['i:pin', R.site, site ? <Link href={`/${lang}/launches/sites/${site.slug}`}>{stName}</Link> : stName || '—', null, 'text', m.pad ? `${R.pad} ${m.pad}` : null],
    ['i:flag', R.agency, m.ag.length ? <Kodlar key="ag" lang={lang} codes={m.ag} sep=", " /> : '—', null, 'text'],
    ['i:globe', R.country, <CountryLinks key="cc" lang={lang} keys={m.cc} what="ms" sep=", " />, null, 'text', m.lcc ? m.lcc.map((k) => countryLabel(lang, k)).join(', ') : null],
    ['i:status', R.ok, G.ok[m.ok], null, 'text', m.nl ? G.held[m.nl] : null],
    G.orb[m.orb] ? ['i:orbit', m.sub ? R.path : R.orbit, m.atm ? G.atm : G.orb[m.orb], null, 'text'] : null,
    altitudeRow(x),
    m.i != null ? ['i', R.inc, num(lang, m.i, 1), '°'] : null,
    m.dur ? ['Δt', L.as.dur, fmtDur(lang, m.dur, 3), null, null, m.end ? `→ ${dateText(lang, m.end.slice(0, 16))}` : null] : null,
    m.sc ? ['i:person', L.as.sc, m.sc, null, 'text'] : null,
    m.tag ? ['i:tag', R.tag, m.tag, null] : null,
    m.f ? ['i:tag', R.flight, m.f, null] : null,
    m.hw ? ['i:box', R.hw, m.hw, null, 'text'] : null,
  ];
}

// 3B model: gezegen aracının modeli, yoksa teleskobunki (gezegen kaydında da etkin kümede de yok), yoksa yüklerden modeli olan uydununki
function craftModels({ L, m, craft }) {
  const C = L.cr, list = craft ? modelsOf(craft) : [];
  if (list.length) return list.map(({ src, part }) => ({ src, label: C.models[part || 'main'], aria: C.viewer(`${craft.name}${part ? ` — ${C.models[part]}` : ''}`), scale: '' }));
  const tm = telModel(m.id);
  return tm ? [{ src: tm.src, label: C.models.main, aria: C.viewer(tm.name), scale: '', yaw: tm.yaw }] : [];
}
export function MissionModel({ x }) {
  const { lang, L, m } = x, C = L.cr, models = craftModels(x);
  if (models.length) return <div className="gv__model"><CraftModels lang={lang} models={models} pick={C.modelPick} loading={C.loading} error={C.error} hint={C.hint} scaleLabel={C.scale} /><p className="note">{C.modelNote}</p></div>;
  const sat = m.p.map((p) => (p.L === 's' ? SATS.find((o) => o.norad === p.k) : null)).find((o) => o && o.model);
  if (!sat) return null;
  return <div className="gv__model"><ModelViewer src={`/models/sat/${sat.model.key}.glb`} keepMaterials label={C.viewer(sat.name)} loading={C.loading} error={C.error} hint={zoomHint(sat.model.key, C.hint, lang)} /></div>;
}

// ulaşılan Dünya yörüngesi; yörüngeye ulaşamayan fırlatmada, kaçış, derin uzay ve alt yörünge görevlerinde null.
// Yalnız bir nokta kayıtlıysa (GCAT'te çoğu kayıt) daire, istasyon yörüngesinde değer yoksa anma değerler (410 km, 51,6°); extra: sayfa notundaki açıklaması
function earthOrbit(m) {
  const closed = ['EEO', 'DSO', 'SUB'].includes(m.orb);
  if (closed || !reachedOrbit(m) || m.ha === HA_MAX) return null;
  if (m.orb === 'ISS' && m.ha == null && m.hp == null) return { ha: 410, hp: 410, inc: m.i ?? 51.6, extra: 'noteNom' };
  const ha = m.ha ?? m.hp, hp = m.hp ?? m.ha;
  if (ha == null || ha <= 0 || ha >= 600000) return null;
  return { ha, hp, inc: m.i ?? null, extra: m.hp == null || m.ha == null ? 'noteCirc' : null };
}
export function ReachedOrbit({ x }) {
  const { lang, L, m, site, stName } = x, O = L.gvo, orbit = earthOrbit(m);
  if (!orbit) return null;
  const { ha, hp, inc, extra } = orbit, molniya = m.orb === 'MOL', at = site && site.lat != null ? site : { lat: null, lon: null };
  const label = O.alt(num(lang, Math.min(hp, ha), 0), num(lang, Math.max(hp, ha), 0), inc != null ? num(lang, inc, 1) : null, site ? stName : null);
  return (
    <div className="gv__model">
      <MissionOrbit hp={hp} ha={ha} inc={inc} lat={at.lat} lon={at.lon} omega={molniya ? 270 : 0} label={label} loading={O.loading} error={O.error} hint={O.hint} />
      <p className="note">{O.note(inc != null)}{extra ? ` ${O[extra]}` : ''}{molniya ? ` ${O.noteMol}` : ''}</p>
    </div>
  );
}

export function RelatedPages({ x }) {
  const { lang, L, G, m, site, stName } = x, program = programOfMission(m), decade = Math.floor(+m.d.slice(0, 4) / 10) * 10, { prev, next } = neighbours(m);
  return (
    <section aria-labelledby="mr-h" className="gv__more">
      <h2 id="mr-h" className="el__cap">{G.moreT}</h2>
      <ul className="sb__links gv__links">
        {program ? <LinkItem href={`/${lang}/missions/programs/${program.slug}`}>{L.gvp.on(program.name[lang])}</LinkItem> : null}
        {m.cr ? <LinkItem href={`/${lang}/planets/craft/${m.cr}`}>{G.craft}</LinkItem> : null}
        {m.lvs ? <LinkItem href={`/${lang}/rockets/${m.lvs}`}>{G.rocketLink(m.lv)}</LinkItem> : null}
        {site ? <LinkItem href={`/${lang}/launches/sites/${site.slug}`}>{G.siteLink(stName)}</LinkItem> : null}
        <LinkItem href={`/${lang}/missions?decade=${decade}&kind=${m.kind}`}>{`${G.kinds[m.kind]} · ${G.decade(decade)}`}</LinkItem>
      </ul>
      <p className="gv__nav">
        {prev ? <Link href={`/${lang}/missions/${prev.id}`}>← {G.prevMs}: {nameOf(prev, lang)}</Link> : null}
        {next ? <Link href={`/${lang}/missions/${next.id}`}>{G.nextMs}: {nameOf(next, lang)} →</Link> : null}
      </p>
    </section>
  );
}

// öne çıkan görev (fe): açıklama, olaylar, kaynaklar
export function Summary({ x, fe }) {
  const { lang, G } = x;
  return (
    <Sec id="sm-h" title={G.sumT}>
      <p className="gv__sum">{fe.s[lang]}</p>
      <h3 className="el__cap">{G.evT}</h3>
      <ol className="gv__ev">{fe.e.map(([d, en, tr]) => <li key={d + en}><span className="mono">{d}</span><span>{lang === 'tr' ? tr : en}</span></li>)}</ol>
      <p className="note">{G.srcT}: {fe.src.flatMap((u, k) => [k ? ' · ' : null, <a key={u} className="lnk" href={u} rel="noopener noreferrer">{new URL(u).hostname.replace(/^www\./, '')}</a>])}</p>
    </Sec>
  );
}

// görev açıklaması. Türkçe sayfada makine çevirisi (varsa), özgün İngilizce açılır kutuda; ss1-: açıklamayı biz yazdık
function MissionText({ x }) {
  const { lang, L, m } = x, AS = L.as, tr = lang === 'tr' ? trOf(`ms:${m.id}`, m.desc) : null;
  const lic = <a className="lnk" href={AS.licUrl} rel="license noopener">{AS.lic}</a>;
  if (/^ss1-/.test(m.ll || '')) return <><p className="ca__lead">{tr || m.desc}</p><p className="note">{AS.ownNote}</p></>;
  if (tr) return <><p lang="tr" className="ca__lead">{tr}</p><p className="note">{AS.mtNote} {lic}</p><details className="as__orig"><summary>{AS.orig}</summary><p lang="en">{m.desc}</p></details></>;
  return <><p lang="en" className="ca__lead">{m.desc}</p>{AS.bioNote ? <p className="note">{AS.bioNote.replace('Özgeçmiş', 'Açıklama')} {lic}</p> : null}</>;
}
export function Crew({ x, crew }) {
  const { lang, L, m } = x, AS = L.as, C = AS.crewCols;
  const role = (r) => (r ? AS.roles[r] || AS.roles[r.replace(/ \d+$/, '')] || r : '—');   // "Mission Specialist 2" → görevin adı
  return (
    <Sec id="cw-h" title={AS.crewT}>
      <p className="ca__lead">{AS.crewLead(crew.length)}</p>
      <Table lang={lang} name={AS.crewT} cols={<><Col>{C.name}</Col><Col>{C.role}</Col><Col>{C.country}</Col></>}>
        {crew.map(({ slug, a, landed, role: r }) => (
          <tr key={slug}>
            <th scope="row">{a ? <Link href={`/${lang}/astronauts/${slug}`}>{a.name}</Link> : slug}{!landed ? <span className="plm__parts">{AS.notLanded}</span> : null}</th>
            <td>{role(r)}</td>
            <td className="txt">{a && a.cc.length ? a.cc.map((k) => countryLabel(lang, k)).join(', ') : '—'}</td>
          </tr>
        ))}
      </Table>
      {m.desc ? <><h3 className="el__cap gv__crew">{AS.about}</h3><MissionText x={x} /></> : null}
      <p><Link className="lnk" href={`/${lang}/astronauts`}>{AS.link}</Link></p>
    </Sec>
  );
}

function PayloadName({ x, p }) {
  const { lang, G } = x, href = { s: `/${lang}/satellites/${p.k}`, c: `/${lang}/sat/${p.k}` }[p.L];
  return <th scope="row">{href ? <Link href={href}>{p.n}</Link> : p.n}{p.h ? <span className="flag flag--sm gv__k--crew">{G.crewed}</span> : null}</th>;
}
export function Payloads({ x }) {
  const { lang, G, m } = x, C = G.payCols;
  if (!m.p.length) return <Sec id="py-h" title={G.payT}><p className="ca__lead">{G.payNone}</p></Sec>;
  return (
    <Sec id="py-h" title={G.payT}>
      <p className="ca__lead">{G.payLead(m.p.length)}</p>
      <Table lang={lang} name={G.payT} cols={<><Col>{C.name}</Col><Col>{C.piece}</Col><Col>{C.owner}</Col><Col>{C.country}</Col><Col className="r">{C.norad}</Col></>}>
        {m.p.map((p) => (
          <tr key={p.p || p.n}>
            <PayloadName x={x} p={p} />
            <td className="mono">{p.p || '—'}</td>
            <td className="txt">{p.o ? <Kodlar lang={lang} codes={p.o.split('/')} /> : '—'}</td>
            <td className="txt">{p.cc ? countryLabel(lang, p.cc) : '—'}</td>
            <td className="r mono">{p.k || '—'}</td>
          </tr>
        ))}
      </Table>
    </Sec>
  );
}

// gezegen aracının gittiği yerler. Ulaşılamayan hedefin yanına ne olduğu yazılır (yanından geçtiyse "ıskaladı")
const MISS = ['failed', 'lost', 'missed'], placeKey = (a) => (a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug);
function missedPlaces({ L, craft }) {
  const failed = (craft ? craft.at : []).filter((a) => a.kinds.length && a.kinds.every((k) => MISS.includes(k)));
  return new Map(failed.map((a) => [placeKey(a), L.pl.kinds[a.kinds[0] === 'failed' && a.close != null ? 'missed' : a.kinds[0]]]));
}
export function Destinations({ x }) {
  const { lang, L, m } = x, places = m.cr ? [...new Set(m.to || [])] : [], missed = missedPlaces(x);
  if (!places.length && !visitsOf(m.id).length) return null;
  return (
    <Sec id="wh-h" title={L.cr.whereT}>
      {places.length ? <ul className="sb__links gv__links">{places.map((at) => <li key={at}><Place lang={lang} L={L} at={at} />{missed.has(at) ? <span className="plm__parts">{missed.get(at)}</span> : null}</li>)}</ul> : null}
      <AsteroidVisits lang={lang} ms={m.id} />
    </Sec>
  );
}
// 3B yörünge sahneleri (uzay aracı sayfasıyla aynı bileşen)
export function Trajectories({ x }) {
  const { lang, L, m } = x, T = L.tj;
  const scenes = m.cr ? craftScenes(m.cr).map(({ place, track }) => ({ place, track, label: placeName(L, place), body: sceneBody(place), moons: sceneMoons(place) })) : [];
  if (!scenes.length) return null;
  return (
    <Sec id="tj-h" title={L.tj.craftTitle}>
      <p className="ca__lead">{T.craftLead}</p>
      <CraftTrajectories lang={lang} scenes={scenes} S={tjStrings(T)} pick={L.cr.whereT} />
      <p className="note">{T.src(date(lang, TJ_RETRIEVED))}</p>
    </Sec>
  );
}
