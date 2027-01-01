// yansıma spektrumu (sunucuda SVG): tek seri, tek renk (kobalt); eksik dalga boylarında çizgi kesilir, her noktanın üzerine gelince
// değeri (title); belirsizliği bilinen noktalarda (s.err) dikey hata çubuğu. Normalleştirme dalga boyu kesik çizgiyle işaretlenir (orada değer 1).
import { num } from '@/lib/i18n';

const W = 720, H = 260, PL = 44, PR = 10, PB = 34, PT = 12, X0 = 0.4, X1 = 2.5;
export default function Spectrum({ lang, s, label, xLabel, yLabel }) {
  // dikey eksen en az 0,4 genişlikte: düz spektrumlar (C, B tipleri) düz görünsün, küçük farklar büyümesin
  const err = s.err || [], vals = s.r.flatMap((v, k) => (v == null ? [] : [v - (err[k] || 0), v + (err[k] || 0)])), vMin = Math.min(...vals), vMax = Math.max(...vals), pad = Math.max(0.03, (0.4 - (vMax - vMin)) / 2);
  const lo = Math.floor((vMin - pad) * 10 + 1e-9) / 10, hi = Math.ceil((vMax + pad) * 10 - 1e-9) / 10;
  const step = hi - lo > 1.2 ? 0.4 : hi - lo > 0.6 ? 0.2 : 0.1, yt = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) yt.push(Math.round(v * 10) / 10);
  const sx = (w) => PL + ((w - X0) / (X1 - X0)) * (W - PL - PR), sy = (v) => PT + ((hi - v) / (hi - lo)) * (H - PB - PT);
  // eksik noktada kesilen parçalar
  const segs = []; let cur = [];
  s.w.forEach((w, k) => { const v = s.r[k]; if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([sx(w), sy(v)]); });
  if (cur.length) segs.push(cur);
  // normalleştirme yazısı üstte; eğri oradan geçiyorsa altta
  const nx = sx(s.norm) + 5, ny = segs.flat().some(([x, y]) => x > nx - 10 && x < nx + 110 && y < PT + 18) ? H - PB - 8 : PT + 10;
  const fx = (w) => num(lang, w, (String(w).split('.')[1] || '').length);
  return (
    <figure className="chart spec"><div className="chart__sc" role="region" aria-label={label} tabIndex={0}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {yt.map((v) => <g key={v}><line x1={PL} x2={W - PR} y1={sy(v)} y2={sy(v)} className="chart__grid" /><text x={PL - 6} y={sy(v) + 4} textAnchor="end" className="chart__ax">{num(lang, v, 1)}</text></g>)}
        {[0.5, 1, 1.5, 2, 2.5].map((w) => <text key={w} x={sx(w)} y={H - PB + 16} textAnchor="middle" className="chart__ax">{num(lang, w, 1)}</text>)}
        <text x={(PL + W - PR) / 2} y={H - 3} textAnchor="middle" className="chart__ax">{xLabel}</text>
        <text x={12} y={(PT + H - PB) / 2} textAnchor="middle" className="chart__ax" transform={`rotate(-90 12 ${(PT + H - PB) / 2})`}>{yLabel}</text>
        <line x1={sx(s.norm)} x2={sx(s.norm)} y1={PT} y2={H - PB} className="chart__mark" />
        <text x={nx} y={ny} className="chart__ml">{`${num(lang, s.norm, 2)} µm = 1`}</text>
        {err.map((e, k) => (e == null ? null : <line key={s.w[k]} x1={sx(s.w[k])} x2={sx(s.w[k])} y1={sy(s.r[k] - e)} y2={sy(s.r[k] + e)} className="spec__err" />))}
        {segs.map((p, k) => <polyline key={k} points={p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} className="spec__line" />)}
        {s.w.map((w, k) => (s.r[k] == null ? null : <circle key={w} cx={sx(w)} cy={sy(s.r[k])} r={2.2} className="spec__pt"><title>{`${fx(w)} µm: ${num(lang, s.r[k], 3)}${err[k] ? ` ± ${num(lang, err[k], 3)}` : ''}`}</title></circle>))}
      </svg></div>
    </figure>
  );
}
