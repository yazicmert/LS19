'use client';
// ölçüm grafiği: bir ya da iki çizgi, 1σ kuşağı, veri olmayan yerde kesinti. Üzerine gelince, dokununca ya da ok tuşlarıyla en yakın ölçümün değeri okunur.
// İki çizgide kimlik renkle değil uçtaki adla verilir (kobalt ve mürekkep). Eksen işaretleri veriden önceden seçilmiştir (data/olcum.json).
import { useMemo, useRef, useState } from 'react';

const W = 720, H = 300, PL = 50, PB = 40, PT = 34;
const LOC = { tr: 'tr-TR', en: 'en-GB' };
const DAY0 = Date.UTC(2013, 0, 1);
export default function MeasureChart({ lang, label, xl, yl, c }) {
  const [at, setAt] = useState(null), svg = useRef(null), PR = c.s.length > 1 ? 92 : 24;
  const G = useMemo(() => {
    const all = c.s.flatMap((s) => s.p), e = (q) => q[2] || 0, f = c.log ? Math.log10 : (v) => v;
    const [x0, x1] = c.xr || [Math.min(...all.map((q) => q[0])), Math.max(...all.map((q) => q[0]))];
    const [y0, y1] = (c.yr || [Math.min(...all.map((q) => q[1] - e(q)), c.yt[0]), Math.max(...all.map((q) => q[1] + e(q)), c.yt.at(-1))]).map(f);
    const sx = (v) => PL + ((v - x0) / (x1 - x0)) * (W - PL - PR), sy = (v) => PT + ((y1 - f(v)) / (y1 - y0)) * (H - PT - PB);
    const pt = (x, y) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`;
    const lines = c.s.map((s) => {
      const segs = []; s.p.forEach((q, i) => { if (!i || q[0] - s.p[i - 1][0] > c.gap) segs.push([]); segs.at(-1).push(q); });
      return { d: segs.map((g) => `M${g.map((q) => pt(q[0], q[1])).join('L')}`).join(''), band: s.p[0].length > 2 ? segs.map((g) => `M${g.map((q) => pt(q[0], q[1] + q[2])).join('L')}L${[...g].reverse().map((q) => pt(q[0], q[1] - q[2])).join('L')}Z`).join('') : null };
    });
    return { sx, sy, lines, xs: c.s[0].p.map((q) => sx(q[0])) };
  }, [c, PR]);
  const nf = (v, d) => new Intl.NumberFormat(LOC[lang], { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const day = (v, o) => new Intl.DateTimeFormat(LOC[lang], { timeZone: 'UTC', ...o }).format(new Date(DAY0 + v * 864e5));
  const clock = (v) => { const n = Math.round(v * 60); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
  const xTick = (v) => (c.x === 'hour' ? clock(v) : c.x === 'day2013' ? day(v, { day: 'numeric', month: 'long' }) : c.x === 'year' ? String(v) : nf(v, c.x === 'um' ? 2 : 1));
  const xFull = (v) => (c.x === 'year' ? new Intl.DateTimeFormat(LOC[lang], { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(Math.floor(v), 0, 1) + (v % 1) * 365.25 * 864e5)) : c.x === 'um' ? `${nf(v, 2)} µm` : c.x === 'kev' ? `${nf(v, 3)} keV` : xTick(v));
  const cls = (v) => { const k = v >= 1e-4 ? 4 : v >= 1e-5 ? 5 : 6; return `${{ 4: 'X', 5: 'M', 6: 'C' }[k]}${nf(v * 10 ** k, 1)}`; };
  const yFull = (q) => (c.yn ? cls(q[1]) : `${nf(q[1], c.s.length > 1 ? 0 : 2)}${q[2] ? ` ± ${nf(q[2], c.s.length > 1 ? 0 : 2)}` : ''}`);
  const near = (e) => {
    const b = svg.current.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W; let i = 0;
    G.xs.forEach((v, k) => { if (Math.abs(v - x) < Math.abs(G.xs[i] - x)) i = k; }); setAt(i);
  };
  const key = (e) => {
    const n = G.xs.length, st = Math.max(1, Math.round(n / 60)), i = at ?? 0, to = { ArrowRight: i + st, ArrowLeft: i - st, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') setAt(null); else if (to != null) { e.preventDefault(); setAt(Math.max(0, Math.min(n - 1, to))); }
  };
  const X = at == null ? null : G.xs[at];
  const say = at == null ? '' : `${xFull(c.s[0].p[at][0])}: ${c.s.map((s) => `${s.n ? `${s.n} ` : ''}${yFull(s.p[at])}`).join(' · ')}`;
  // değer kutusu çizginin yanında, grafiğin dışına taşmaz; Fragment Mono 12 px'te harf başına 7,3
  const tw = say.length * 7.3 + 14, tx = X == null ? 0 : Math.max(0, Math.min(W - tw, X > W / 2 ? X - tw - 7 : X + 7));
  return (
    <figure className="chart"><div className="chart__sc" role="group" aria-label={label} tabIndex={0} onKeyDown={key} onBlur={() => setAt(null)}>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onPointerMove={near} onPointerDown={near} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }}>
        <rect width={W} height={H} className="olc__hit" />
        <text x={0} y={12} className="chart__ax">{yl}</text>
        {c.yt.map((v, k) => <g key={v}><line x1={PL} x2={W - PR} y1={G.sy(v)} y2={G.sy(v)} className="chart__grid" /><text x={PL - 6} y={G.sy(v) + 4} textAnchor="end" className="chart__ax">{c.yn ? c.yn[k] : nf(v, c.yd)}</text></g>)}
        {c.xt.map((v) => <text key={v} x={G.sx(v)} y={H - PB + 16} textAnchor="middle" className="chart__ax">{xTick(v)}</text>)}
        <text x={(PL + W - PR) / 2} y={H - 5} textAnchor="middle" className="chart__ax">{xl}</text>
        {c.m.map(([v, n]) => <g key={v}><line x1={G.sx(v)} x2={G.sx(v)} y1={PT - 4} y2={H - PB} className="olc__mark" /><text x={G.sx(v)} y={PT - 8} textAnchor="middle" className="chart__ml">{n}</text></g>)}
        {G.lines.map((l, k) => (l.band ? <path key={k} d={l.band} className={`olc__band olc__s${k}`} /> : null))}
        {G.lines.map((l, k) => <path key={k} d={l.d} className={`olc__line olc__s${k}`} />)}
        {c.s.map((s) => (s.n ? <text key={s.n} x={G.sx(s.p.at(-1)[0]) + 7} y={G.sy(s.p.at(-1)[1]) + 4} className="chart__ml">{s.n}</text> : null))}
        {at == null ? null : (
          <g pointerEvents="none">
            <line x1={X} x2={X} y1={PT} y2={H - PB} className="olc__cross" />
            {c.s.map((s, k) => <circle key={k} cx={X} cy={G.sy(s.p[at][1])} r={4.5} className={`olc__dot olc__s${k}`} />)}
            <rect x={tx} y={PT - 18} width={tw} height={18} className="olc__tip" />
            <text x={tx + 7} y={PT - 5} className="chart__ml">{say}</text>
          </g>
        )}
      </svg>
    </div><p className="sr-only" aria-live="polite">{say}</p></figure>
  );
}
