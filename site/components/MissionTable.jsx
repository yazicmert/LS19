// bir dünyaya ulaşan görevler (gezegen ve uydu sayfaları): türlere göre sayılar, on yıllara göre tablolar; her araç kendi sayfasına bağlanır.
// "Ne oldu" altında en yakın geçiş ya da son yörünge (GCAT lprcat; km, yüzeyden). Ülke: parçaların GCAT devletleri, görev dizininin o ülkeye süzülmüş haline bağlı.
import Link from 'next/link';
import { t, num, tblName } from '@/lib/i18n';
import { kindCounts, byDecade, craftId } from '@/lib/planets';
import { ccKeys } from '@/lib/country';
import CountryLinks from './CountryLinks';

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
                  {ms.map((m) => { const sf = m.landings.find((x) => x.dur != null && /^L/.test(x.status || '')); return (
                    <tr key={m.tag}>
                      <td className="mono">{m.launch}</td>
                      <th scope="row"><Link href={`/${lang}/planets/craft/${craftId(m)}`}>{m.name}</Link>{m.parts.length ? <span className="plm__parts">{m.parts.slice(0, 4).join(', ')}{m.parts.length > 4 ? '…' : ''}</span> : null}</th>
                      <td className="txt"><CountryLinks lang={lang} keys={ccKeys(m.state)} what="cr" sep=", " /></td>
                      <td>{m.owner.join(', ')}</td>
                      <td>
                        {m.kinds.map((k) => <span key={k} className={`flag flag--sm plm__k--${k}`}>{P.kinds[k]}</span>)}{m.inOrbit ? <span className="flag flag--sm flag--ink">{P.inOrbit}</span> : null}
                        {m.orb ? <span className="plm__orb mono">{C.orbit(num(lang, m.orb.peri, 0), num(lang, m.orb.apo, 0), num(lang, m.orb.inc, 1))}</span> : m.close != null ? <span className="plm__orb mono">{C.close(num(lang, m.close, 0))}</span> : null}
                      </td>
                      <td className="mono">{m.arrive || '—'}</td>
                      <td>{sf ? <>{sf.site ? `${sf.site} · ` : ''}{(sf.status === 'LC' ? P.surfActive : P.surfDays)(num(lang, sf.dur, sf.dur < 10 ? 1 : 0))}</> : '—'}</td>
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
