// fırlatma ayrıntısının bölümleri: her biri launchView'un nesnesini (x) alır, kaynağını yazar; verisi olmayan bölüm hiç çizilmez
import Link from 'next/link';
import ElementBlock from './ElementBlock';
import { ArrowOut, ArrowRight } from './Icon';
import { num, date, dateTime, ll2tr, wikiName, tblName } from '@/lib/i18n';
import { flightId } from '@/lib/launch-detail';
import { countryName } from '@/lib/country';
import { withViz } from './viz';
import { rocketViz, minIncViz } from './vizRows';
import { dur, tOffset } from '@/lib/launchTimes';
import { Bag, Ll2Kurum, Us } from './Iliski';
import { missionById } from '@/lib/gorevler';
import { missionId } from '@/lib/missionId';
import { recordHref, int, countryOf, gcatSite, orbitRows, vehicleRows, recordRows, padRows, countRows, craftRows, landingText, agencyCards, inferences } from './launchRows';

const Ext = ({ href, children, className = 'lnk' }) => <a className={className} href={href} rel="noopener noreferrer" target="_blank">{children}<ArrowOut size={11} /></a>;
const Src = ({ children }) => <p className="el__note lcd__src">{children}</p>;
function Sec({ id, title, children, className = '' }) {
  return (
    <section className={`rec__sec ${className}`} aria-labelledby={id}>
      <div className="sec__head"><h2 id={id} className="sec__title">{title}</h2></div>
      {children}
    </section>
  );
}
export const Ll2 = ({ L, children }) => <Src>{L.src.line} Launch Library 2{children}</Src>;
// kaynağın boş bıraktığı hücre
const Blank = ({ x }) => <span className="lcd__muted">{x.L.blank}</span>;
const Fact = ({ label, children }) => <div><dt>{label}</dt><dd className="mono">{children}</dd></div>;
const More = ({ x, text }) => (text ? <details className="lcd__more"><summary>{x.L.descLabel}</summary><p lang={x.en}>{text}</p></details> : null);
const RocketLink = ({ x }) => <Link className="lnk" href={`/${x.lang}/rockets/${x.rocket.slug}`}>{x.L.links.rocket(x.rocket.name)}<ArrowRight size={12} /></Link>;
// kurumun ya da programın kendi sitesi ve Vikipedi sayfası
const OwnLinks = ({ x, of, name }) => (of.info || of.wiki ? (
  <p className="lcd__alinks">
    {of.info ? <Ext href={of.info}>{x.L.links.site(name)}</Ext> : null}
    {of.wiki ? <Ext href={of.wiki}>{wikiName(x.lang, of.wiki)}</Ext> : null}
  </p>
) : null);
// tablo: sütun başlığı metin ya da [metin, 'r'] (sağa dayalı)
function Table({ x, name, cols, caption, children }) {
  return (
    <div className="tbl" role="region" aria-label={tblName(x.lang, name)} tabIndex={0}>
      <table>
        {caption ? <caption className="lcd__cap">{caption}</caption> : null}
        <thead><tr>{cols.map((c) => (Array.isArray(c) ? <th key={c[0]} scope="col" className={c[1]}>{c[0]}</th> : <th key={c} scope="col">{c}</th>))}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
const Sub = ({ title, children }) => <div className="lcd__sub"><h3 className="lcd__h3">{title}</h3>{children}</div>;

function AgencyCard({ x, a, roles }) {
  const { lang, L, F } = x, N = L.agencyFacts;
  return (
    <li className="ms__item">
      <h3 className="ms__name"><Ll2Kurum lang={lang} name={a.name} /></h3>
      <p className="ms__tags">
        {roles.map((r) => <span key={r} className="flag flag--ink">{r}</span>)}
        {a.type ? <span className="flag">{ll2tr(lang, 'agency', a.type)}</span> : null}
        {a.countries.map((c) => <span key={c.code || c.name} className="flag" title={countryOf(lang, c) || undefined}>{c.code || c.name}</span>)}
      </p>
      <dl className="ms__facts">
        {a.abbrev ? <Fact label={F.abbrev}>{a.abbrev}</Fact> : null}
        {a.founded ? <Fact label={N.founded}>{a.founded}</Fact> : null}
        {a.total ? <Fact label={N.launches}>{int(lang, a.total)}</Fact> : null}
        {a.total ? <Fact label={N.success}>{int(lang, a.success)}</Fact> : null}
        {a.failed ? <Fact label={N.failed}>{int(lang, a.failed)}</Fact> : null}
        {a.pending ? <Fact label={N.pending}>{int(lang, a.pending)}</Fact> : null}
      </dl>
      <More x={x} text={a.description} />
      <OwnLinks x={x} of={a} name={a.abbrev || a.name} />
    </li>
  );
}
export function Agencies({ x }) {
  const { L, m, unknown } = x;
  return (
    <Sec id="lcd-ag" title={L.sec.agencies}>
      {!m.agencies.length ? <p className="ca__lead">{unknown ? L.noCustomerUnknown : L.noCustomer}</p> : null}
      <ul className="ms">{agencyCards(x).map(({ roles, a }) => <AgencyCard key={a.name} x={x} a={a} roles={roles} />)}</ul>
      <Ll2 L={L} />
    </Sec>
  );
}

function Inferences({ x }) {
  const { L, en } = x, list = inferences(x);
  if (!list.length) return null;
  return (
    <div className="lcd__infer">
      <p className="el__cap">{L.sec.infer}</p>
      <p className="lcd__inferlead">{L.infer.lead}</p>
      <ul>
        {list.map(({ text, src, inferred, quoted }) => (
          <li key={text}>{inferred ? <span className="flag flag--sm lcd__iflag">{L.infer.flag}</span> : null}<span lang={quoted ? en : undefined}>{text}</span> <span className="lcd__isrc">{src}</span></li>
        ))}
      </ul>
    </div>
  );
}
function OrbitObjects({ x }) {
  const { lang, L, objects } = x, C = L.objCols, list = objects ? objects.objects : null;
  return (
    <Sub title={L.sec.objects}>
      {!list ? <p className="ca__lead">{L.objUnavailable}</p> : null}
      {list && !list.length ? <p className="ca__lead">{L.objNone}</p> : null}
      {list && list.length ? (
        <>
          <p className="ca__lead">{L.objLead(list.length)}</p>
          <Table x={x} name={L.sec.objects} cols={[C.name, [C.norad, 'r'], C.cospar, [C.alt, 'r'], [C.i, 'r'], [C.period, 'r']]}>
            {list.map((o) => (
              <tr key={o.norad}>
                <th scope="row" className="txt"><Bag href={`/${lang}/sat/${o.norad}`}>{o.name}</Bag>{o.sso ? <span className="flag flag--sm">SSO</span> : null}</th>
                <td className="r">{o.norad}</td><td>{o.cospar}</td>
                <td className="r">{num(lang, o.perigee, 0)} × {num(lang, o.apogee, 0)}</td><td className="r">{num(lang, o.i, 2)}</td><td className="r">{num(lang, o.period, 1)}</td>
              </tr>
            ))}
          </Table>
        </>
      ) : null}
      {objects && objects.copied ? <Src>{L.src.gp(dateTime(lang, objects.copied))}</Src> : null}
    </Sub>
  );
}
export function Orbit({ x }) {
  const { lang, L, F, d, p, minInc } = x;
  return (
    <Sec id="lcd-orb" title={L.sec.orbit}>
      <div className="lcd__cols">
        <div>
          <ElementBlock rows={withViz(orbitRows(x), { [F.minInc]: minInc != null ? minIncViz(lang, p.lat) : null })} />
          <Ll2 L={L}>{minInc != null ? ` · ${F.minInc}: ${L.infer.flag}` : ''}</Ll2>
        </div>
        <Inferences x={x} />
      </div>
      {d.designator ? <OrbitObjects x={x} /> : null}
    </Sec>
  );
}

// ilk uçuşunda kademenin önceki uçuşu yoktur; ötekilerde kaynak yazmamıştır
const NoPrev = ({ x, s }) => (s.flight === 1 ? x.L.noPrev : <Blank x={x} />);
function Stages({ x }) {
  const { lang, L, d, en } = x, C = L.stageCols, notes = d.stages.filter((s) => s.landing && s.landing.description);
  if (!d.stages.length) return null;
  return (
    <Sub title={L.sec.stages}>
      <Table x={x} name={L.sec.stages} cols={[C.type, C.serial, C.flight, C.prev, C.turn, C.landing]}>
        {d.stages.map((s, k) => (
          <tr key={k}>
            <td className="txt">{s.type ? ll2tr(lang, 'stage', s.type) : <Blank x={x} />}</td>
            <th scope="row">{s.serial || <span className="lcd__muted">{L.stageUnknown}</span>}</th>
            <td>{s.flight ? (s.flight === 1 ? L.firstFlight : L.flightN(s.flight)) : <Blank x={x} />}</td>
            <td className="txt">{s.prevDate ? <>{date(lang, s.prevDate)}{s.prevName ? <span className="lcd__muted"> · {s.prevName}</span> : null}</> : <NoPrev x={x} s={s} />}</td>
            <td>{dur(lang, s.turnaround) || <NoPrev x={x} s={s} />}</td>
            <td className="txt">{landingText(x, s.landing)}{s.landing && s.landing.attempt ? <span className="flag flag--sm">{L.landingRes[String(s.landing.success)]}</span> : null}</td>
          </tr>
        ))}
      </Table>
      {notes.length ? <ul className="lcd__notes" lang={en}>{notes.map((s, k) => <li key={k}>{s.landing.description}</li>)}</ul> : null}
    </Sub>
  );
}
function Crew({ x, crew }) {
  const { lang, T, L } = x, C = L.crewCols, R = T.as.roles;
  if (!crew.length) return null;
  const role = (r) => R[r] || R[r.replace(/ \d+$/, '')] || r;                // "Mission Specialist 2" → görevin adı
  return (
    <Table x={x} name={L.crewOf(crew.length)} caption={L.crewOf(crew.length)} cols={[C.name, C.role, C.agency, C.nat]}>
      {crew.map((c) => (
        <tr key={c.name}>
          <th scope="row" className="txt">{c.name}</th>
          <td className="txt">{c.role ? role(c.role) : <Blank x={x} />}</td>
          <td>{c.agency || <Blank x={x} />}</td>
          <td>{c.nationality.map((k) => countryName(lang, k)).join(', ') || <Blank x={x} />}</td>
        </tr>
      ))}
    </Table>
  );
}
function Spacecraft({ x }) {
  if (!x.d.spacecraft.length) return null;
  return (
    <Sub title={x.L.sec.craft}>
      {x.d.spacecraft.map((s, k) => <div key={k} className="lcd__craft"><ElementBlock rows={craftRows(x, s)} /><Crew x={x} crew={s.crew} /></div>)}
    </Sub>
  );
}
function Payloads({ x }) {
  const { lang, L, d } = x, C = L.payCols;
  if (!d.payloads.length) return null;
  return (
    <Sub title={L.sec.payloads}>
      <Table x={x} name={L.sec.payloads} cols={[C.name, C.type, C.operator, C.maker, [C.mass, 'r'], C.dest]}>
        {d.payloads.map((y, k) => (
          <tr key={k}>
            <th scope="row" className="txt">{y.name}{y.amount > 1 ? ` × ${y.amount}` : ''}</th>
            <td className="txt">{ll2tr(lang, 'type', y.type) || <Blank x={x} />}</td>
            <td className="txt">{y.operator ? <Ll2Kurum lang={lang} name={y.operator} /> : <Blank x={x} />}</td>
            <td className="txt">{y.manufacturer ? <Ll2Kurum lang={lang} name={y.manufacturer} /> : <Blank x={x} />}</td>
            <td className="r">{y.mass != null ? num(lang, y.mass, 0) : <Blank x={x} />}</td>
            <td className="txt">{ll2tr(lang, 'dest', y.destination) || <Blank x={x} />}</td>
          </tr>
        ))}
      </Table>
    </Sub>
  );
}
export function Vehicle({ x }) {
  const { lang, T, L, F, v, rocket } = x, { length, diameter, thrust, leo, sso, gto } = v;
  return (
    <Sec id="lcd-veh" title={L.sec.vehicle}>
      <div className="lcd__cols">
        <div><ElementBlock rows={withViz(vehicleRows(x), rocketViz(lang, { length, diameter, massT: v.launchMass, thrust, leo, sso, gto }, F))} /></div>
        <div><ElementBlock caption={T.rk.record} rows={recordRows(x)} />{rocket ? <p className="lcd__alinks"><RocketLink x={x} /></p> : null}</div>
      </div>
      <More x={x} text={v.description} />
      <Stages x={x} />
      <Spacecraft x={x} />
      <Payloads x={x} />
      <Ll2 L={L} />
    </Sec>
  );
}

// GCAT: fırlatmanın kendi kaydı (varsa), yoksa aracın önceki uçuşları
export function GcatFlights({ x }) {
  const { lang, L, gcat, gcatUpdated } = x, C = L.gcatCols;
  if (!gcat.record && !gcat.recent.length) return null;
  return (
    <Sec id="lcd-gcat" title={gcat.record ? L.sec.gcatRec : L.sec.gcat}>
      <p className="ca__lead">{gcat.record ? L.gcatRecLead : L.gcatLead(gcat.vehicle, gcat.recent.length)}</p>
      <Table x={x} name={L.sec.gcat} cols={[C.date, C.flight, C.mission, C.site, C.outcome]}>
        {(gcat.record ? [gcat.record] : gcat.recent).map((l) => (
          <tr key={l.tag}>
            <td>{l.date}{l.time ? ` ${l.time}` : ''}</td><td>{flightId(l.flight) || <Blank x={x} />}</td><th scope="row" className="txt"><Bag href={recordHref(lang, l.tag)}>{l.mission || l.tag}</Bag></th>
            <td className="txt">{l.site ? <Us lang={lang} slug={missionById(missionId(l.tag))?.ss}>{gcatSite(lang, l.site)}</Us> : <Blank x={x} />}{l.pad ? ` · ${l.pad}` : ''}</td>
            <td className="txt">{l.outcome === 'S' ? L.out.S : <span className={l.outcome === 'F' ? 'flag flag--ink' : 'flag'}>{L.out[l.outcome] || l.outcome}</span>}</td>
          </tr>
        ))}
      </Table>
      <Src>{L.src.gcat(gcatUpdated)}</Src>
    </Sec>
  );
}

export function Pad({ x }) {
  const { L, p, loc } = x, counts = countRows(x);
  return (
    <Sec id="lcd-pad" title={L.sec.pad}>
      <div className="lcd__cols">
        <div><ElementBlock rows={padRows(x)} /></div>
        <div>
          {counts.some(Boolean) ? <ElementBlock rows={counts} /> : null}
          {p.map || p.wiki || p.info ? (
            <p className="lcd__alinks">
              {p.map ? <Ext href={p.map}>{L.links.map}</Ext> : null}
              {p.wiki ? <Ext href={p.wiki}>{L.links.wiki(p.name || loc)}</Ext> : null}
              {p.info ? <Ext href={p.info}>{L.links.site(p.name)}</Ext> : null}
            </p>
          ) : null}
        </div>
      </div>
      <Ll2 L={L} />
    </Sec>
  );
}

export function Programs({ x }) {
  const { lang, L, d } = x;
  if (!d.programs.length) return null;
  return (
    <Sec id="lcd-prog" title={L.sec.programs}>
      <ul className="ms">
        {d.programs.map((g) => (
          <li key={g.name} className="ms__item">
            <h3 className="ms__name">{g.name}</h3>
            <p className="ms__tags">
              {g.type ? <span className="flag">{ll2tr(lang, 'type', g.type)}</span> : null}
              {g.start ? <span className="flag">{g.start.slice(0, 4)}{g.end ? `–${g.end.slice(0, 4)}` : '–'}</span> : null}
            </p>
            {g.agencies.length ? <p className="ms__desc">{g.agencies.join(', ')}</p> : null}
            <More x={x} text={g.description} />
            <OwnLinks x={x} of={g} name={g.name} />
          </li>
        ))}
      </ul>
      <Ll2 L={L} />
    </Sec>
  );
}

export function Updates({ x }) {
  const { lang, L, d, en } = x;
  if (!d.updates.length) return null;
  return (
    <Sec id="lcd-upd" title={L.sec.updates}>
      <p className="ca__lead">{L.updLead}</p>
      <ol className="tl lcd__tl">
        {d.updates.map((u, k) => (
          <li key={k} className="tl__ev tl__ev--data">
            <span className="tl__date mono">{date(lang, u.on)}</span>
            <span className="tl__mark" aria-hidden="true" />
            <span className="tl__body">
              <span className="tl__text" lang={en}>{u.comment}</span>
              <span className="tl__src">{u.by ? L.updBy(u.by) : ''}{u.url ? <> · <Ext href={u.url} className="lcd__srcl">{L.updSrc}</Ext></> : null}</span>
            </span>
          </li>
        ))}
      </ol>
    </Sec>
  );
}

export function CountdownTimeline({ x }) {
  const { lang, L, d, en } = x, C = L.tlCols;
  if (!d.timeline.length) return null;
  return (
    <Sec id="lcd-tl" title={L.sec.timeline}>
      <p className="ca__lead">{L.tlLead}</p>
      <Table x={x} name={L.sec.timeline} cols={[C.t, C.event, C.desc]}>
        {d.timeline.map((e, k) => (
          <tr key={k}><td>{tOffset(e.t, lang)}</td><th scope="row" className="txt" lang={en}>{e.label}</th><td className="txt lcd__wrap" lang={e.description ? en : undefined}>{e.description || <Blank x={x} />}</td></tr>
        ))}
      </Table>
    </Sec>
  );
}

// yayınlar (başlama saatiyle) ya da bilgi sayfaları
function LinkList({ x, title, list, withStart }) {
  if (!list.length) return null;
  return (
    <div><p className="el__cap">{title}</p><ul className="lcd__links">
      {list.map((y) => (
        <li key={y.url}>
          <Ext href={y.url}>{y.title || y.source || y.url}</Ext>
          {y.official ? <span className="flag flag--sm">{x.L.links.official}</span> : null}
          {y.source ? <span className="lcd__muted"> · {y.source}</span> : null}
          {withStart && y.start ? <span className="lcd__muted mono"> · {dateTime(x.lang, y.start)}</span> : null}
        </li>
      ))}
    </ul></div>
  );
}
export function Links({ x }) {
  const { L, d, v, rocket, vehShort } = x, K = L.links, { vid, info, flightclub, infographic } = d.links;
  const more = [[flightclub, K.flightclub], [infographic, K.infographic], [v.info, K.site(vehShort)], [v.wiki, K.wiki(vehShort)]].filter(([href]) => href);
  return (
    <Sec id="lcd-links" title={L.sec.links}>
      {!vid.length && !info.length && !flightclub ? <p className="ca__lead">{L.noLinks}</p> : null}
      <div className="lcd__linkcols">
        <LinkList x={x} title={K.watch} list={vid} withStart />
        <LinkList x={x} title={K.info} list={info} />
        <div><p className="el__cap">{K.more}</p><ul className="lcd__links">
          {more.map(([href, text]) => <li key={text}><Ext href={href}>{text}</Ext></li>)}
          {rocket ? <li><RocketLink x={x} /></li> : null}
        </ul></div>
      </div>
    </Sec>
  );
}

export function Sources({ x }) {
  const { lang, T, L, d, gcat, gcatUpdated, objects } = x;
  return (
    <section className="rec__src" aria-labelledby="lcd-src">
      <h2 id="lcd-src" className="rec__srch">{T.ast.sources}</h2>
      <ul>
        <li>{L.src.ll2(d.updated ? dateTime(lang, d.updated) : x.L.blank)} <Ext href="https://thespacedevs.com/llapi" className={null}>The Space Devs</Ext></li>
        {gcat.record || gcat.recent.length ? <li>{L.src.gcat(gcatUpdated)} <Ext href="https://planet4589.org/space/gcat/" className={null}>GCAT</Ext></li> : null}
        {objects && objects.copied ? <li>{L.src.gp(dateTime(lang, objects.copied))} <Ext href="https://celestrak.org/NORAD/elements/" className={null}>CelesTrak</Ext></li> : null}
      </ul>
    </section>
  );
}
