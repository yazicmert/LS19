'use client';
// gezegenlerin bugünkü konumları, ekliptiğin kuzeyinden (üstten) bakış. Konumlar JPL yaklaşık Kepler elemanlarından (lib/orbits.js), tarayıcının
// saatine göre. Uzaklıklar karekök ölçeğinde (Merkür'den Neptün'e 0,4–30 au tek çizimde okunsun diye; açıklamada yazılı), açılar gerçek.
// Zaman düğmeyle ileri akar (gün/saniye seçilir); azaltılmış hareket tercihinde kendiliğinden başlamaz, görünmezken durur.
import { useEffect, useRef, useState } from 'react';
import { position, orbitPath } from '@/lib/orbits';
import { t as tr, num } from '@/lib/i18n';

const C = 300, RMAX = 282, AMAX = 30.4, SPEEDS = [1, 10, 100];
const sc = (x, y) => { const r = Math.hypot(x, y), k = r ? (RMAX * Math.sqrt(r / AMAX)) / r : 0; return [C + x * k, C - y * k]; };   // ekliptik y yukarı
const DAY = 86400000;
// ad yerleşimi: önce Güneş'ten dışarı, sonra iki yana (yörünge boyunca), en son içeri; başka bir ada ya da gezegen noktasına binmeyen ilk yer.
// Kutu genişliği harf sayısından tahmin (fs: yazı boyu, çizim biriminde)
function placeLabels(pts, names, fs) {
  const boxes = [], dots = pts.map(([x, y]) => [x - 6, y - 6, x + 6, y + 6]), hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  return pts.map(([x, y], k) => {
    const n = Math.hypot(x - C, y - C) || 1, ux = (x - C) / n, uy = (y - C) / n, w = names[k].length * fs * 0.58, h = fs;
    let best = null;
    for (const [dx, dy] of [[ux, uy], [-uy, ux], [uy, -ux], [-ux, -uy]]) {
      const g = 7 + Math.abs(dx) * w / 2 + Math.abs(dy) * h / 2, cx = x + dx * g, cy = y + dy * g, b = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
      const c = { cx, cy, b };
      if (!best) best = c;
      if (!boxes.some((o) => hit(o, b)) && !dots.some((o, j) => j !== k && hit(o, b))) { best = c; break; }
    }
    boxes.push(best.b);
    return best;
  });
}
export default function SolarSystem({ bodies, lang, now0 }) {
  const L = tr(lang).pl;
  const [fs, setFs] = useState(12), [t, setT] = useState(now0), [play, setPlay] = useState(false), [speed, setSpeed] = useState(10), [orbT, setOrbT] = useState(now0);
  const fig = useRef(null), raf = useRef(0), seen = useRef(true), base = useRef(null);
  // açılışta gerçek saat; azaltılmış hareket yoksa kendiliğinden (yavaş) akar
  useEffect(() => {
    const n = Date.now(); setT(n); setOrbT(n);
    const mq = window.matchMedia('(max-width: 600px)'), f = () => setFs(mq.matches ? 19 : 12); f(); mq.addEventListener('change', f);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setSpeed(1); setPlay(true); }
    const io = new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; }); if (fig.current) io.observe(fig.current);
    return () => { io.disconnect(); mq.removeEventListener('change', f); };
  }, []);
  useEffect(() => {
    if (!play) return undefined;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (seen.current) setT((x) => x + dt * speed * DAY);
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [play, speed]);
  // yörünge çizgileri yavaş değişir: yılda bir yeniden hesaplanır
  useEffect(() => { if (Math.abs(t - orbT) > 365 * DAY) setOrbT(t); }, [t, orbT]);
  if (!base.current || base.current.t !== orbT) base.current = { t: orbT, paths: bodies.map((b) => orbitPath(b.el, b.rt, orbT).map(([x, y]) => sc(x, y))) };
  const d = new Date(t), ds = d.toISOString().slice(0, 10), pos = bodies.map((b) => position(b.el, b.rt, t)), xy = pos.map((p) => sc(p[0], p[1])), lab = placeLabels(xy, bodies.map((b) => b.name), fs);
  return (
    <figure className="sol" ref={fig}>
      <svg viewBox="-80 -14 760 628" role="img" aria-label={L.ssAria(ds)}>
        {[1, 5, 10, 20, 30].map((au) => <circle key={au} cx={C} cy={C} r={RMAX * Math.sqrt(au / AMAX)} className="sol__ring" />)}
        {[5, 10, 20, 30].map((au) => <text key={au} x={C + 4} y={C - RMAX * Math.sqrt(au / AMAX) - 3} className="sol__au">{`${au} au`}</text>)}
        <line x1={C} y1={C} x2={C + RMAX + 8} y2={C} className="sol__eq" />
        <text x={C + RMAX + 10} y={C + 4} className="sol__au">♈︎<title>{L.ssEq}</title></text>
        {base.current.paths.map((p, k) => <polygon key={bodies[k].slug} points={p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} className="sol__orb" />)}
        <circle cx={C} cy={C} r={6} className="sol__sun"><title>{L.ssSun}</title></circle>
        {pos.map((p, k) => {
          const b = bodies[k], [x, y] = xy[k], r = Math.hypot(p[0], p[1], p[2]), earth = b.slug === 'earth';
          return (
            <g key={b.slug} className={earth ? 'sol__p sol__p--earth' : 'sol__p'}>
              <circle cx={x} cy={y} r={earth ? 5.5 : 4.5}><title>{`${b.name}: ${num(lang, r, 2)} au`}</title></circle>
              <text x={lab[k].cx} y={lab[k].cy + fs * 0.36} textAnchor="middle" style={{ fontSize: fs }}>{b.name}</text>
            </g>
          );
        })}
      </svg>
      <div className="sol__bar">
        <p className="sol__date mono" aria-live="off">{ds}</p>
        <button type="button" className="sol__btn" aria-pressed={play} onClick={() => setPlay((v) => !v)}>{play ? L.ssPause : L.ssPlay}</button>
        <label className="sol__speed">{L.ssSpeed}{' '}
          <select value={speed} onChange={(e) => setSpeed(+e.target.value)}>{SPEEDS.map((s) => <option key={s} value={s}>{L.ssPerSec(s)}</option>)}</select>
        </label>
        <button type="button" className="sol__btn" onClick={() => { const n = Date.now(); setT(n); setOrbT(n); }}>{L.ssToday}</button>
      </div>
      <figcaption className="note">{L.ssNote}</figcaption>
    </figure>
  );
}
