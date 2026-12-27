// bir dünyaya ulaşan görevler (gezegen ve uydu sayfaları): türlere göre sayılar, on yıllara göre tablolar; her araç kendi sayfasına bağlanır.
// "Ne oldu" altında en yakın geçiş ya da son yörünge (GCAT lprcat; km, yüzeyden). Ülke: parçaların GCAT devletleri, görev dizininin o ülkeye süzülmüş haline bağlı.
import Link from 'next/link';
import { t, num, tblName } from '@/lib/i18n';
import { kindCounts, byDecade, craftId } from '@/lib/planets';
import { ccKeys } from '@/lib/country';
import CountryLinks from './CountryLinks';
import PlanetKinds, { orbitLines } from './PlanetKinds';

// yüzey sütunu: hâlâ çalışan, yoksa en uzun dayanan araç (Spirit'te 1 günlük iniş platformu değil 2277 günlük gezici)
const longest = (ls) => ls.find((x) => x.active) || ls.filter((x) => x.dur != null && !x.idle && /^L/.test(x.status || '')).sort((a, b) => b.dur - a.dur)[0];
export default function MissionTable({ lang, missions, label }) {
  const L = t(lang), P = L.pl, C = L.cr, K = kindCounts(missions), groups = byDecade(missions);
  return (
    <>
      <p className="plm__kinds">{K.map(([k, n]) => <span key={k} className={`flag plm__k plm__k--${k}`}>{P.kinds[k]} <span className="mono">{num(lang, n, 0)}</span></span>)}</p>
      <div className="yrs">
        {groups.map(([dec, ms], gi) => (
          <details key={dec} className="yrs__y" open={groups.length <= 3 || gi >= groups.length - 2}>
            <summary><span className="mono">{dec}</span><span className="yrs__n">{P.missionsN(ms.length)}</span></summary>
            <div className="tbl" role="region" aria-label={tblName(lang, `${label} ${dec}`)} tabIndex={0}>
              <table className="tbl--text">
                <thead><tr><th scope="col">{P.cols.launch}</th><th scope="col">{P.cols.name}</th><th scope="col">{L.cc.label}</th><th scope="col">{P.cols.owner}</th><th scope="col">{P.cols.what}</th><th scope="col">{P.cols.arrive}</th><th scope="col">{P.cols.surface}</th></tr></thead>
                <tbody>
                  {ms.map((m) => { const sf = longest(m.landings); return (
                    <tr key={m.tag}>
                      <td className="mono">{m.launch}</td>
                      <th scope="row"><Link href={`/${lang}/planets/craft/${craftId(m)}`}>{m.name}</Link>{m.parts.length ? <span className="plm__parts">{m.parts.slice(0, 4).join(', ')}{m.parts.length > 4 ? '…' : ''}</span> : null}</th>
                      <td className="txt"><CountryLinks lang={lang} keys={ccKeys(m.state)} what="cr" sep=", " /></td>
                      <td>{m.owner.join(', ')}</td>
                      <td>
                        <PlanetKinds P={P} kinds={m.kinds} who={m.who} />{m.inOrbit ? <span className="flag flag--sm flag--ink">{P.inOrbit}</span> : null}
                        {m.orb ? orbitLines(lang, C, m).map((x) => <span key={x} className="plm__orb mono">{x}</span>) : m.close != null ? <span className="plm__orb mono">{C.close(num(lang, m.close, m.close < 1 ? 2 : 0))}</span> : null}
                      </td>
                      <td className="mono">{m.arrive || '—'}</td>
                      <td>{sf ? <>{sf.site ? `${sf.site} · ` : ''}{(sf.active ? P.surfActive : P.surfDays)(num(lang, sf.dur, sf.dur < 10 ? 1 : 0))}</> : '—'}</td>
                    </tr>
                  ); })}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      </div>
    </>
  );
}
