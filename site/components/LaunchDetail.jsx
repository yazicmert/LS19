// fırlatma ayrıntısı: başlık (görev ya da "yük açıklanmadı"), görev / pencere / durum element blokları ve kobalt fırlatma bloğu (geri
// sayım, yayınlar); sonra bölümler (launchSections.jsx). Metinler ve satırlar launchRows.jsx'te. Her blok kaynağını yazar;
// kaynağın vermediği değer gösterilmez, çıkarım "çıkarım" diye işaretlenir.
import Link from 'next/link';
import ElementBlock from './ElementBlock';
import Countdown from './Countdown';
import Freshness from './Freshness';
import { Play } from './Icon';
import { netLabel, dateTime } from '@/lib/i18n';
import Doubt from './Doubt';
import { Ll2Kurum, Ll2Us } from './Iliski';
import { isAbbr } from '@/lib/orbit-shapes';
import { launchView, missionRows, statusRows } from './launchRows';
import { windowRows } from '@/lib/launchTimes';
import { Ll2, Agencies, Orbit, Vehicle, GcatFlights, Pad, Programs, Updates, CountdownTimeline, Links, Sources } from './launchSections';

const Notice = ({ children }) => <p className="lcd__notice" role="note">{children}</p>;
function Head({ x }) {
  const { lang, L, d, m, v, unknown, typeName, statusText } = x;
  return (
    <header className="rec__head">
      <h1 className="rec__title lcd__title">{x.title}</h1>
      <p className="rec__des">
        <Doubt L={L} mission={m} className="flag flag--ink" />
        <span className={d.status.abbrev === 'Failure' ? 'flag flag--ink' : 'flag'}>{statusText}</span>
        {unknown ? <span className="flag flag--ink">{L.unknownPayload}</span> : null}
        {typeName ? <span>{typeName}</span> : null}
        {m.orbit && isAbbr(m.orbit.abbrev) ? <span className="flag">{m.orbit.abbrev}</span> : null}
        <span>{[v.name, d.provider && d.provider.name].filter(Boolean).join(' · ')}</span>
        <span className="mono">{netLabel(lang, d.net, d.precision)}</span>
      </p>
    </header>
  );
}
function StreamLink({ L, vid }) {
  const stream = vid.find((y) => y.official) || vid[0];
  if (!stream) return <p className="nl__msg nl__msg--quiet">{L.noStream}</p>;
  return <a className="btn btn--paper" href={stream.url} rel="noopener noreferrer" target="_blank"><Play />{stream.official ? L.watch : L.watchOther}</a>;
}
// kobalt blok: durum, geri sayım (saati belli ve bekleyen fırlatmada), araç, rampa, yayın
function LaunchBlock({ x }) {
  const { lang, L, tr, d, m, v, p, rocket, loc, live, exact, fetched } = x;
  return (
    <div className="nl lcd__block">
      <h2 className="nl__h">{x.statusText}{d.live ? <span className="nl__live">{L.live}</span> : null}</h2>
      {live && exact ? <Countdown net={d.net} label={L.countdownLabel} dayUnit={tr ? 'gün' : 'd'} hourUnit={tr ? 'sa' : 'h'} res={d.precision.kind === 'hour' ? 'hour' : 'sec'} /> : null}
      <p className="nl__name">{x.title}</p>
      <Doubt L={L} mission={m} className="nl__upd" />
      <dl className="nl__el">
        <div><dt>{L.vehicle}</dt><dd>{rocket ? <Link className="nl__rk" href={`/${lang}/rockets/${rocket.slug}`}>{v.name}</Link> : x.vehicleName}</dd></div>
        {d.provider ? <div><dt>{L.provider}</dt><dd><Ll2Kurum lang={lang} name={d.provider.name} className="nl__rk" /></dd></div> : null}
        <div><dt>{L.pad}</dt><dd>{p.name}{p.name && loc ? ', ' : ''}{loc ? <Ll2Us lang={lang} pad={p} className="nl__rk">{loc}</Ll2Us> : null}</dd></div>
        <div><dt>{x.netTerm}</dt><dd className="mono">{netLabel(lang, d.net, d.precision)}</dd></div>
      </dl>
      <StreamLink L={L} vid={d.links.vid} />
      {fetched ? <Freshness className="nl__upd" fetched={fetched} label={L.fetched(dateTime(lang, fetched))} stale={L.stale} /> : null}
    </div>
  );
}

export default function LaunchDetail(props) {
  const x = launchView(props), { lang, T, L, d, m, en } = x;
  return (
    <main id="main" className="wrap rec lcd">
      <nav className="crumb" aria-label={T.nav.crumb}><Link href={`/${lang}/launches`}>{L.all}</Link></nav>
      <Head x={x} />
      {x.flown ? <Notice>{L.flown}</Notice> : null}
      {x.unknown ? <Notice>{L.unknownNote(x.vehShort, d.provider && d.provider.name)}</Notice> : null}

      <div className="rec__grid">
        <div className="rec__data">
          <ElementBlock caption={L.sec.mission} rows={missionRows(x)} />
          {m.description ? <p className="lcd__desc" lang={en}>{m.description}</p> : null}
          <ElementBlock caption={L.sec.window} rows={windowRows(x)} />
          <ElementBlock caption={L.sec.status} rows={statusRows(x)} />
          <Ll2 L={L} />
        </div>
        <div className="rec__model"><LaunchBlock x={x} /></div>
      </div>

      <Agencies x={x} />
      <Orbit x={x} />
      <Vehicle x={x} />
      <GcatFlights x={x} />
      <Pad x={x} />
      <Programs x={x} />
      <Updates x={x} />
      <CountdownTimeline x={x} />
      <Links x={x} />
      <Sources x={x} />
    </main>
  );
}
