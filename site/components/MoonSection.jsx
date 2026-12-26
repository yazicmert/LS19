// gezegen sayfasında "Uydular": büyük uyduların kartları (kendi sayfalarına), bütün uyduların yörünge çizelgesi (uzaklık–eğim; ters yönde
// dolananlar 90°'nin üstünde) ve tam tablo (JPL). Renkler yalnız belirteçlerden (globals.css: .mm__*).
import Link from 'next/link';
import { t, num, sig, date, tblName } from '@/lib/i18n';
import { MOON_META, PL_RETRIEVED, moonList, majorMoons, moonDerived, diskTex } from '@/lib/planets';

const W = 720, H = 280, PL = 46, PR = 14, PT = 14, PB = 40;
// ad etiketleri: soldan sağa, noktanın üstünde dört sıradan çakışmayan ilkine (yaklaşık genişlik: harf başına 6,4 birim)
function labels(list, fx, fy) {
  const rows = [-8, -21, -34, 18], end = rows.map(() => -Infinity), out = [];
  for (const m of [...list].sort((a, b) => fx(a) - fx(b))) {
    const x = fx(m) - 4, w = m.name.length * 6.4 + 6, k = Math.max(0, rows.findIndex((_, i) => end[i] < x));
    end[k] = x + w; out.push({ m, x, y: fy(m) + rows[k] });
  }
  return out;
}
function MoonMap({ lang, b, name }) {
  const M = t(lang).mo, ms = moonList(b).filter((m) => m.a > 0 && m.i != null), Rp = b.phys.rEq || b.phys.r;
  const lx = (m) => Math.log10(m.a / Rp), xs = ms.map(lx), x0 = Math.floor(Math.min(...xs) * 2) / 2, x1 = Math.ceil(Math.max(...xs) * 2) / 2;
  const X = (v) => PL + ((v - x0) / (x1 - x0 || 1)) * (W - PL - PR), Y = (i) => PT + (1 - i / 180) * (H - PT - PB);
  const ticks = []; for (let v = Math.ceil(x0); v <= x1; v++) ticks.push(v);
  const rad = (m) => (m.r != null ? Math.max(2.6, Math.min(9, 1.6 * Math.log10(m.r + 1) + 1.2)) : 1.9);
  const sorted = [...ms].sort((p, q) => (p.r || 0) - (q.r || 0));
  return (
    <figure className="mm"><div className="mm__sc" role="region" aria-label={M.mapT} tabIndex={0}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={M.mapAria(name, num(lang, ms.length, 0))}>
        <line x1={PL} x2={W - PR} y1={Y(90)} y2={Y(90)} className="mm__mid" />
        {[0, 45, 90, 135, 180].map((i) => <text key={i} x={PL - 6} y={Y(i) + 3} textAnchor="end" className="mm__t">{i}°</text>)}
        {ticks.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={PT} y2={H - PB} className="mm__g" /><text x={X(v)} y={H - PB + 14} textAnchor="middle" className="mm__t">{num(lang, 10 ** v, 0)}</text></g>)}
        <text x={(PL + W - PR) / 2} y={H - 6} textAnchor="middle" className="mm__ax">{M.axisA}</text>
        <text x={PL + 4} y={PT + 6} className="mm__ax">{M.axisI}</text>
        <text x={W - PR} y={Y(90) - 5} textAnchor="end" className="mm__t">{M.retro} ↑ · {M.progr} ↓</text>
        {sorted.map((m) => (
          <circle key={m.name} cx={X(lx(m))} cy={Y(m.i)} r={rad(m)} className={`mm__d${m.i > 90 ? ' mm__d--r' : ''}${m.slug ? ' mm__d--m' : ''}`}>
            <title>{`${m.name}: ${num(lang, m.a, 0)} km, ${num(lang, m.i, 1)}°${m.r != null ? `, r ${num(lang, m.r, 0)} km` : ''}`}</title>
          </circle>
        ))}
        {labels(ms.filter((m) => m.slug), (m) => X(lx(m)), (m) => Y(m.i)).map(({ m, x, y }) => <text key={m.slug} x={x} y={y} className="mm__n">{m.name}</text>)}
      </svg></div>
      <figcaption className="note">{M.mapNote}</figcaption>
    </figure>
  );
}

export default function MoonSection({ lang, b }) {
  const L = t(lang), M = L.mo, P = L.pl, name = P.names[b.slug], all = moonList(b), major = majorMoons(b);
  return (
    <section className="rec__sec" aria-labelledby="mo-h">
      <div className="sec__head"><h2 id="mo-h" className="sec__title">{M.secT}</h2></div>
      <p className="ca__lead">{M.lead(b.moons, name, all.length, (n) => num(lang, n, 0), date(lang, PL_RETRIEVED))}</p>
      {major.length ? (
        <>
          <h3 className="pr__h">{M.majorT}</h3>
          <ul className="plc plc--moons">
            {major.map((m) => { const meta = MOON_META[m.slug] || {}; return (
              <li key={m.slug} className="plc__item">
                <Link href={`/${lang}/planets/${b.slug}/${m.slug}`} className="plc__a">
                  {meta.tex ? <img className="plc__ball" src={diskTex(meta.tex)} width="72" height="72" alt="" loading="lazy" decoding="async" /> : <span className="plc__ball plc__ball--shape" aria-hidden="true" />}
                  <span className="plc__name">{m.name}</span>
                  <span className="plc__cls">{m.n ? `${name} ${m.n}` : ''}</span>
                  <span className="plc__facts mono">{m.r != null ? `${num(lang, m.r, 0)} km` : '—'} · {num(lang, m.a, 0)} km{m.missions && m.missions.length ? ` · ${P.missionsN(m.missions.length)}` : ''}</span>
                </Link>
              </li>
            ); })}
          </ul>
        </>
      ) : null}
      {all.length > 2 ? <><h3 className="pr__h">{M.mapT}</h3><MoonMap lang={lang} b={b} name={name} /></> : null}
      <details className="yrs__y" open={all.length <= 30}>
        <summary><span>{M.allT(num(lang, all.length, 0))}</span></summary>
        <div className="tbl" role="region" aria-label={tblName(lang, M.allT(all.length))} tabIndex={0}>
          <table className="tbl--text">
            <thead><tr><th scope="col">{M.cols.name}</th><th scope="col">{M.cols.n}</th><th scope="col" className="r">{M.cols.a}</th><th scope="col" className="r">{M.cols.e}</th><th scope="col" className="r">{M.cols.i}</th><th scope="col" className="r">{M.cols.P}</th><th scope="col" className="r">{M.cols.r}</th><th scope="col" className="r">{M.cols.year}</th><th scope="col">{M.cols.by}</th></tr></thead>
            <tbody>
              {all.map((m) => (
                <tr key={m.name}>
                  <th scope="row">{m.slug ? <Link href={`/${lang}/planets/${b.slug}/${m.slug}`}>{m.name}</Link> : m.name}{m.des ? <span className="pr__des mono">{m.des}</span> : null}</th>
                  <td className="mono">{m.n || '—'}</td>
                  <td className="r">{num(lang, m.a, 0)}</td>
                  <td className="r">{m.e != null ? num(lang, m.e, 3) : '—'}</td>
                  <td className="r">{m.i != null ? num(lang, m.i, 1) : '—'}{moonDerived(m).retro ? <span className="mm__retro" title={M.retroNote}> ↺</span> : null}</td>
                  <td className="r">{m.P != null ? sig(lang, Math.abs(m.P), 4) : '—'}</td>
                  <td className="r">{m.r != null ? num(lang, m.r, m.r < 10 ? 1 : 0) : '—'}</td>
                  <td className="r">{m.year || '—'}</td>
                  <td className="txt pl__by">{(lang === 'tr' && m.by ? m.by.replace(/,? and /g, ' ve ') : m.by) || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="note">{M.srcShort}</p>
    </section>
  );
}
