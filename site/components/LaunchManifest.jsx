// Fırlatma kaydındaki kademeler, uzay araçları, mürettebat ve yükler.
import ElementBlock from './ElementBlock';
import { t, num, date, ll2tr, tblName } from '@/lib/i18n';
import { launchDuration } from '@/lib/launch-detail';

export default function LaunchManifest({ lang, stages, spacecraft, payloads }) {
  const L = t(lang).launch, SC = L.stageCols, F = L.f, en = lang === 'tr' ? 'en' : undefined;
  const notes = stages.map((s) => s.landing?.description).filter(Boolean);
  const landingText = (l) => {
    if (!l) return '—';
    if (l.attempt === false) return L.landingNone;
    const kind = l.abbrev ? ll2tr(lang, 'landing', l.abbrev, l.type) : l.type;
    return [kind, l.locAbbrev && l.location ? `${l.location} (${l.locAbbrev})` : l.location, l.downrange ? L.downrange(num(lang, l.downrange, l.downrange < 10 ? 1 : 0)) : null].filter(Boolean).join(' · ');
  };
  return (
    <>
      {stages.length ? (
        <div className="lcd__sub">
          <h3 className="lcd__h3">{L.sec.stages}</h3>
          <div className="tbl" role="region" aria-label={tblName(lang, L.sec.stages)} tabIndex={0}>
            <table>
              <thead><tr><th scope="col">{SC.type}</th><th scope="col">{SC.serial}</th><th scope="col">{SC.flight}</th><th scope="col">{SC.prev}</th><th scope="col">{SC.turn}</th><th scope="col">{SC.landing}</th></tr></thead>
              <tbody>
                {stages.map((s, k) => (
                  <tr key={k}>
                    <td className="txt">{s.type ? ll2tr(lang, 'stage', s.type) : '—'}</td>
                    <th scope="row">{s.serial || <span className="lcd__muted">{L.stageUnknown}</span>}</th>
                    <td>{s.flight ? (s.flight === 1 ? L.firstFlight : L.flightN(s.flight)) : '—'}</td>
                    <td className="txt">{s.prevDate ? <>{date(lang, s.prevDate)}{s.prevName ? <span className="lcd__muted"> · {s.prevName}</span> : null}</> : '—'}</td>
                    <td>{launchDuration(lang, s.turnaround) || '—'}</td>
                    <td className="txt">{landingText(s.landing)}{s.landing && s.landing.attempt ? <span className="flag flag--sm">{L.landingRes[String(s.landing.success)]}</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {notes.length ? <ul className="lcd__notes" lang={en}>{notes.map((note, k) => <li key={k}>{note}</li>)}</ul> : null}
        </div>
      ) : null}
      {spacecraft.length ? (
        <div className="lcd__sub">
          <h3 className="lcd__h3">{L.sec.craft}</h3>
          {spacecraft.map((s, k) => (
            <div key={k} className="lcd__craft">
              <ElementBlock rows={[
                ['i:tag', F.scName, s.name, null, 'text'],
                s.serial ? ['i:tag', F.serial, s.serial, null] : null,
                s.config ? ['i:box', F.scConfig, s.config, null, 'text'] : null,
                s.type ? ['i:box', F.scKind, s.type, null, 'text'] : null,
                s.agency ? ['i:flag', F.scAgency, s.agency, null, 'text'] : null,
                s.destination ? ['i:orbit', F.dest, s.destination, null, 'text'] : null,
                s.humanRated != null ? ['i:person', F.humanRated, s.humanRated ? F.yes : F.no, null, 'text'] : null,
                s.crewCapacity ? ['i:users', F.crewCap, num(lang, s.crewCapacity, 0), null] : null,
                s.landing ? ['i:landing', F.landing, landingText(s.landing), null, 'text'] : null,
              ]} />
              {s.crew.length ? (
                <div className="tbl" role="region" aria-label={tblName(lang, L.crewOf(s.crew.length))} tabIndex={0}>
                  <table>
                    <caption className="lcd__cap">{L.crewOf(s.crew.length)}</caption>
                    <thead><tr><th scope="col">{L.crewCols.name}</th><th scope="col">{L.crewCols.role}</th><th scope="col">{L.crewCols.agency}</th><th scope="col">{L.crewCols.nat}</th></tr></thead>
                    <tbody>{s.crew.map((x) => <tr key={x.name}><th scope="row" className="txt">{x.name}</th><td className="txt">{x.role ? ll2tr(lang, 'role', x.role) : '—'}</td><td>{x.agency || '—'}</td><td>{x.nationality.join(', ') || '—'}</td></tr>)}</tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {payloads.length ? (
        <div className="lcd__sub">
          <h3 className="lcd__h3">{L.sec.payloads}</h3>
          <div className="tbl" role="region" aria-label={tblName(lang, L.sec.payloads)} tabIndex={0}>
            <table>
              <thead><tr><th scope="col">{L.payCols.name}</th><th scope="col">{L.payCols.type}</th><th scope="col">{L.payCols.operator}</th><th scope="col">{L.payCols.maker}</th><th scope="col" className="r">{L.payCols.mass}</th><th scope="col">{L.payCols.dest}</th></tr></thead>
              <tbody>{payloads.map((x, k) => <tr key={k}><th scope="row" className="txt">{x.name}{x.amount > 1 ? ` × ${x.amount}` : ''}</th><td className="txt">{x.type || '—'}</td><td className="txt">{x.operator || '—'}</td><td className="txt">{x.manufacturer || '—'}</td><td className="r">{x.mass != null ? num(lang, x.mass, 0) : '—'}</td><td className="txt">{x.destination || '—'}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      ) : null}
    </>
  );
}
