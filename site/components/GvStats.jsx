// görev ve astronot istatistiği grafikleri (/missions/stats): sunucuda çizilen yığılmış çubuk grafiği ve yatay sıralama listesi.
// Uydu istatistiğinin (SatStats.jsx) sınıflarını ve seri renklerini (--series-*, ser--N) kullanır; renkler yalnız simgelerden.
// Her grafik bir <figure>: başlık, SVG'nin metin eşdeğeri (aria-label) ve altında açılır sayı tablosu. Dar ekranda grafik kendi kutusunda
// yatay kayar, sayfa kaymaz. SVG kendi genişliğinde çizilir (geniş ekranda büyütülmez: yazılar dev olmasın). Sunucu bileşeni (istemciye JS gitmez).
// link verilirse her renkli parça görev listesine bağlantıdır (SVG <a>, klavyeyle de seçilir): base + &<b>=<kova anahtarı>&<s>=<seri anahtarı>#list.
import { num, tblName } from '@/lib/i18n';

function niceStep(x) { const p = 10 ** Math.floor(Math.log10(Math.max(1, x))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }

// buckets: [{ key, label, vals[], total, tick }], series: [{ key, label, cls }]; norm: değerler kovanın yüzdesi olarak çizilir (y ekseni 0–100)
// link: { base, b, s, label(kova etiketi, seri etiketi, sayı) }; hint: grafiğin altında kısa yönerge
export function StackChart({ lang, id, title, lead, buckets, series, norm = false, aria, tableHead, minW, unit, link, hint }) {
  const n = buckets.length, H = 280, PL = 44, PR = 10, PT = 16, PB = 30, W = Math.max(minW, 0), plotW = W - PL - PR, plotH = H - PT - PB;
  const bw = plotW / n, barW = Math.min(46, bw * (bw > 20 ? 0.7 : 0.78));
  const max = norm ? 100 : Math.max(1, ...buckets.map((b) => b.total)), step = norm ? 25 : niceStep(max / 5), yMax = norm ? 100 : Math.ceil(max / step) * step;
  const y = (v) => PT + plotH * (1 - v / yMax);
  const paths = series.map(() => ''), segs = series.map(() => []);
  buckets.forEach((b, i) => {
    if (!b.total) return;
    const x = PL + i * bw + (bw - barW) / 2; let acc = 0;
    const top = b.vals.reduce((t, v, j) => (v ? j : t), -1);
    b.vals.forEach((v0, j) => {
      if (!v0) return;
      const v = norm ? (v0 / b.total) * 100 : v0, y0 = y(acc), y1 = y(acc + v); acc += v;
      const gap = barW >= 3 && j !== top && y0 - y1 > 3 ? 2 : 0, h = Math.max(0.6, y0 - y1 - gap);
      const d = `M${x.toFixed(2)} ${(y0 - h).toFixed(2)}h${barW.toFixed(2)}v${h.toFixed(2)}h${(-barW).toFixed(2)}z`;
      if (link) segs[j].push({ d, b, n: v0 }); else paths[j] += d;
    });
  });
  const yt = []; for (let v = 0; v <= yMax; v += step) yt.push(v);
  const f = (v) => num(lang, v, 0), pc = (v) => (lang === 'tr' ? `%${f(v)}` : `${f(v)}%`);
  return (
    <figure className="gvs-fig" aria-labelledby={`${id}-t`}>
      <figcaption>
        <h3 id={`${id}-t`} className="gvs-fig__t">{title}</h3>
        <p className="ca__lead">{lead}</p>
      </figcaption>
      <ul className="sst-leg" aria-label={tableHead.legend}>
        {series.map((s) => <li key={s.label}><span className={`sw ${s.cls}`} aria-hidden="true" />{s.label}</li>)}
      </ul>
      {/* parçalar bağlantıysa svg "group": "img" rolü içindeki bağlantıları ekran okuyucudan gizler */}
      <div className="gvs-scroll" role="region" aria-label={aria} tabIndex={0}>
        <svg className="gvs-svg" style={{ minWidth: W, maxWidth: W }} viewBox={`0 0 ${W} ${H}`} role={link ? 'group' : 'img'} aria-label={aria} focusable="false">
          {yt.map((v) => <g key={v}><line x1={PL} x2={PL + plotW} y1={y(v)} y2={y(v)} className={v ? 'chart__grid' : 'sst-chart__base'} /><text x={PL - 7} y={y(v) + 4} textAnchor="end" className="chart__ax">{norm ? pc(v) : f(v)}</text></g>)}
          {link ? segs.map((list, j) => (list.length ? (
            <g key={series[j].label} className={series[j].cls}>
              {list.map(({ d, b, n }) => { const t = link.label(b.label, series[j].label, f(n)); return (
                <a key={b.label} href={`${link.base}&${link.b}=${encodeURIComponent(b.key)}&${link.s}=${encodeURIComponent(series[j].key)}#list`} aria-label={t} className="gvs-seg"><title>{t}</title><path d={d} /></a>
              ); })}
            </g>
          ) : null)) : paths.map((d, j) => (d ? <g key={series[j].label} className={series[j].cls}><path d={d} /></g> : null))}
          {buckets.map((b, i) => (b.tick ? <g key={b.label}><line x1={PL + i * bw + bw / 2} x2={PL + i * bw + bw / 2} y1={PT + plotH} y2={PT + plotH + 4} className="sst-chart__base" /><text x={PL + i * bw + bw / 2} y={H - 10} textAnchor="middle" className="chart__ax">{b.label}</text></g> : null))}
          {bw > 40 ? buckets.map((b, i) => (b.total ? <text key={b.label} x={PL + i * bw + bw / 2} y={y(norm ? 100 : b.total) - 5} textAnchor="middle" className="sst-chart__dl">{norm ? pc(Math.round((b.vals[0] / b.total) * 100)) : f(b.total)}</text> : null)) : null}
        </svg>
      </div>
      {hint ? <p className="gvs-hint">{hint}</p> : null}
      <details className="gvs-det">
        <summary>{tableHead.show}</summary>
        <div className="tbl sst-ctab" role="region" aria-label={tblName(lang, title)} tabIndex={0}>
          <table>
            <caption className="sst-vh">{title}{unit ? ` (${unit})` : ''}</caption>
            <thead><tr><th scope="col">{tableHead.bucket}</th>{series.map((s) => <th key={s.label} scope="col" className="r"><span className={`sw ${s.cls}`} aria-hidden="true" />{s.label}</th>)}<th scope="col" className="r">{tableHead.total}</th></tr></thead>
            <tbody>
              {[...buckets].reverse().map((b) => (
                <tr key={b.label}><th scope="row" className="mono">{b.label}</th>{b.vals.map((v, j) => <td key={j} className="r">{f(v)}</td>)}<td className="r"><b>{f(b.total)}</b></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

// yatay sıralama: rows [{ k, name, href?, v, text, sub? }]; çubuk uzunluğu en büyüğe göre
export function RankList({ id, title, lead, rows, aria }) {
  const max = Math.max(1, ...rows.map((r) => r.v));
  return (
    <figure className="gvs-fig gvs-rank" aria-labelledby={`${id}-t`}>
      <figcaption>
        <h3 id={`${id}-t`} className="gvs-fig__t">{title}</h3>
        <p className="ca__lead">{lead}</p>
      </figcaption>
      <ol className="gvs-rank__list" aria-label={aria}>
        {rows.map((r) => (
          <li key={r.k} className="gvs-rank__row">
            <span className="gvs-rank__n">{r.href ? <a href={r.href}>{r.name}</a> : r.name}{r.sub ? <span className="gvs-rank__s">{r.sub}</span> : null}</span>
            <span className="gvs-rank__bar" aria-hidden="true"><span className="ser--1" style={{ width: `${Math.max(1.5, (r.v / max) * 100)}%` }} /></span>
            <span className="gvs-rank__v mono">{r.text}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
