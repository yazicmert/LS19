// fiziksel değişken şemaları (gezegen, uydu, uzay aracı, roket, fırlatma üssü): viz.jsx ile aynı görsel dil ve 300 × 150 kutu. Her biri kaydın
// gerçek değeriyle ölçekli çizilir; karşılaştırma başvurusu (Dünya = 1, Ay, insan, Özgürlük Anıtı…) etiketlidir. Saf işlevler, sunucuda çalışır.
// Renkler yalnız globals.css'teki vz-* sınıflarından (belirteçler); şema aria-hidden, anlamı açıklama cümlesi (i18n "vz2") taşır.
import { num } from '@/lib/i18n';
import { Svg, Lab, Val, Keys, arc, f, T, H, D2R } from '@/components/viz';

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
// 10'un kuvveti: 0,001–1000 arası düz sayı, dışı üslü (10⁻⁸)
export const pow10 = (lang, e) => (e >= -3 && e <= 3 ? num(lang, 10 ** e, Math.max(0, -e)) : `10${e < 0 ? '⁻' : ''}${String(Math.abs(e)).split('').map((c) => SUP[c]).join('')}`);
const pct = (lang, x) => { const v = num(lang, 100 * x, x < 0.1 ? 1 : 0); return lang === 'tr' ? `%${v}` : `${v}%`; };

// küreler: cisim ve başvurular aynı ölçekte, aynı zemin çizgisinde; altlarında ad ve oran
export function Globes({ items }) {
  const n = items.length, slot = 280 / n, maxR = Math.max(...items.map((x) => x.r)), s = Math.min(100, slot - 12) / (2 * maxR), y = 112;
  return (
    <Svg>
      <line x1="10" y1={y} x2="290" y2={y} className="vz-ref" />
      {items.map((it, k) => {
        const cx = 10 + slot * (k + 0.5), r = Math.max(it.r * s, 1.5);
        return (
          <g key={k}>
            <circle cx={f(cx)} cy={f(y - r)} r={f(r)} className={it.obj ? 'vz-objfill' : 'vz-moonfill'} />
            <Lab x={cx} y={y + 16} a="middle" obj={it.obj}>{it.label}</Lab>
            {it.sub ? <Lab x={cx} y={y + 29} a="middle" size={9}>{it.sub}</Lab> : null}
          </g>
        );
      })}
    </Svg>
  );
}
// log ekseni: on yıllık çentikler, başvuru cisimleri (iki sıra etiket) ve değer; caption sağ altta (birim)
export function LogAxis({ v, lo, hi, refs = [], label, caption, lang }) {
  const x0 = 20, L = 260, y = 92, X = (x) => x0 + ((Math.log10(Math.min(Math.max(x, 10 ** lo), 10 ** hi)) - lo) / (hi - lo)) * L, step = hi - lo > 7 ? 2 : 1;
  const exps = []; for (let e = lo; e <= hi; e++) exps.push(e);
  const rs = [...refs].sort((a, b) => a[0] - b[0]);
  return (
    <Svg>
      <line x1={x0} y1={y} x2={x0 + L} y2={y} className="vz-ref" />
      {exps.map((e) => <g key={e}><line x1={f(X(10 ** e))} y1={y - 3} x2={f(X(10 ** e))} y2={y + 3} className="vz-ref" />{(e - lo) % step === 0 ? <Lab x={X(10 ** e)} y={y + 16} a="middle" size={9}>{pow10(lang, e)}</Lab> : null}</g>)}
      {rs.map(([rv, t], k) => <g key={t}><circle cx={f(X(rv))} cy={y} r="3" className="vz-moon" /><Lab x={X(rv)} y={y - 9 - (k % 2) * 12} a="middle" size={9}>{t}</Lab></g>)}
      <line x1={f(X(v))} y1={y - 46} x2={f(X(v))} y2={y} className="vz-mark" /><circle cx={f(X(v))} cy={y} r="4" className="vz-dot" />
      <Val>{label}</Val>
      {caption ? <Lab x={x0 + L} y={H - 8} a="end" size={9}>{caption}</Lab> : null}
    </Svg>
  );
}
// çubuklar: [değer, etiket, nesne mi] aynı ölçekte; foot: altta bir satır not
export function Bars({ rows, foot = null }) {
  const max = Math.max(...rows.map((r) => r[0])), L = 260;
  return (
    <Svg>
      {rows.map(([v, t, obj], k) => <g key={k}><rect x="20" y={30 + k * 34} width={f(Math.max((v / max) * L, 1.5))} height="12" className={obj ? 'vz-fill' : 'vz-bar'} /><Lab x="20" y={24 + k * 34} obj={obj}>{t}</Lab></g>)}
      {foot ? <Lab x="20" y={H - 8} size={9}>{foot}</Lab> : null}
    </Svg>
  );
}
// eksen eğikliği: yörünge düzlemi (yatay), ona dik çizgi (kesikli), dönme ekseni ve ekvator gerçek açıyla
export function Tilt({ deg, lang }) {
  const cx = 150, cy = 66, r = 36, Lx = 50;
  return (
    <Svg>
      <line x1={cx - 120} y1={cy} x2={cx + 120} y2={cy} className="vz-ref" />
      <line x1={cx} y1={cy - Lx} x2={cx} y2={cy + Lx} className="vz-ref vz-dash" />
      <circle cx={cx} cy={cy} r={r} className="vz-earth" />
      <g transform={`rotate(${f(deg)} ${cx} ${cy})`}>
        <ellipse cx={cx} cy={cy} rx={r} ry={f(r * 0.22)} className="vz-mark vz-mark--ink" />
        <line x1={cx} y1={cy + Lx} x2={cx} y2={cy - Lx} className="vz-obj" />
        <path d={`M${cx - 4},${cy - Lx + 7}L${cx},${cy - Lx}L${cx + 4},${cy - Lx + 7}`} className="vz-obj" />
      </g>
      {deg > 0.5 ? <path d={arc(cx, cy, 22, 90, 90 - deg)} className="vz-mark" /> : null}
      <Val>{num(lang, deg, deg < 1 ? 3 : 2)}°</Val>
      <Keys y={H - 20} items={[['ref', T(lang, 'orbital plane', 'yörünge düzlemi')], ['dash', T(lang, 'perpendicular to it', 'ona dik')]]} />
      <Keys items={[['obj', T(lang, 'spin axis', 'dönme ekseni')], ['ref', T(lang, 'equator', 'ekvator')]]} />
    </Svg>
  );
}
// dönme: solda dönüş yönü (yörüngenin kuzeyinden bakışla; ters yönde saat yönünde), sağda Dünya'nın yıldız günüyle karşılaştırma
// (kısa günler çubukla; uzun günler her biri bir Dünya dönüşü olan karelerle)
const EARTH_ROT_H = 23.9345;
export function Rotation({ h, retro, lang }) {
  const cx = 48, cy = 70, r = 22, R = r + 8, a0 = retro ? 300 : 30, a1 = retro ? 30 : 300, n = h / EARTH_ROT_H;
  const th = a1 * D2R, end = [cx + R * Math.cos(th), cy - R * Math.sin(th)], dir = retro ? [Math.sin(th), Math.cos(th)] : [-Math.sin(th), -Math.cos(th)];
  const head = `M${f(end[0] - 7 * dir[0] + 4 * dir[1])},${f(end[1] - 7 * dir[1] - 4 * dir[0])}L${f(end[0])},${f(end[1])}L${f(end[0] - 7 * dir[0] - 4 * dir[1])},${f(end[1] - 7 * dir[1] + 4 * dir[0])}`;
  const x0 = 110, Wd = 178, N = Math.ceil(n - 1e-9), cols = Math.ceil(Math.sqrt((N * Wd) / 72)), rows = Math.ceil(N / cols), c = Math.min(Wd / cols, 72 / rows);
  return (
    <Svg>
      <circle cx={cx} cy={cy} r={r} className="vz-earth" />
      <path d={arc(cx, cy, R, a0, a1)} className="vz-obj" /><path d={head} className="vz-obj" />
      <Lab x={cx} y={cy + 46} a="middle" obj>{retro ? T(lang, 'retrograde', 'ters yönde') : T(lang, 'prograde', 'düz yönde')}</Lab>
      <Lab x={cx} y={cy + 58} a="middle" size={8}>{T(lang, 'seen from north', 'kuzeyden bakış')}</Lab>
      <Val>T = {num(lang, h, h < 100 ? 2 : 0)} h · {num(lang, n, n < 10 ? 2 : 1)} × {T(lang, 'Earth', 'Dünya')}</Val>
      {n <= 2 ? (
        <>
          {[[EARTH_ROT_H, `${T(lang, 'Earth', 'Dünya')} = 1 · ${num(lang, EARTH_ROT_H, 2)} h`, false], [h, `${num(lang, h, 2)} h`, true]].map(([v, t, obj], k) => (
            <g key={k}><rect x={x0} y={56 + k * 36} width={f(Math.max((v / Math.max(h, EARTH_ROT_H)) * Wd, 1.5))} height="12" className={obj ? 'vz-fill' : 'vz-bar'} /><Lab x={x0} y={50 + k * 36} obj={obj}>{t}</Lab></g>
          ))}
        </>
      ) : (
        <>
          {Array.from({ length: N }, (_, k) => { const fill = Math.min(1, n - k); return (
            <g key={k}>
              <rect x={f(x0 + (k % cols) * c + 0.5)} y={f(36 + Math.floor(k / cols) * c + 0.5)} width={f(Math.max(c - 1, 0.6))} height={f(Math.max(c - 1, 0.6))} className="vz-bar" />
              <rect x={f(x0 + (k % cols) * c + 0.5)} y={f(36 + Math.floor(k / cols) * c + 0.5)} width={f(Math.max((c - 1) * fill, 0.4))} height={f(Math.max(c - 1, 0.6))} className="vz-fill" />
            </g>
          ); })}
          <Lab x={x0} y={H - 10} size={9}>{T(lang, `each square: one Earth turn, ${num(lang, EARTH_ROT_H, 2)} h`, `her kare bir Dünya dönüşü, ${num(lang, EARTH_ROT_H, 2)} sa`)}</Lab>
        </>
      )}
    </Svg>
  );
}
// uydu sayısı: her nokta bir uydu; dolu (büyük) noktalar kendi sayfası olan büyük uydular
export function MoonDots({ n, big, lang }) {
  if (!n) return <Svg h={60}><Lab x={150} y={36} a="middle" obj size={14}>0</Lab></Svg>;
  const cols = Math.ceil(Math.sqrt(n * 2.8)), rows = Math.ceil(n / cols), st = Math.min(270 / cols, 100 / rows, 22), r = Math.max(st * 0.32, 1.2);
  return (
    <Svg>
      {Array.from({ length: n }, (_, k) => <circle key={k} cx={f(15 + (k % cols) * st + st / 2)} cy={f(14 + Math.floor(k / cols) * st + st / 2)} r={f(k < big ? Math.max(r * 1.5, 2.4) : r)} className={k < big ? 'vz-dot' : 'vz-grain'} />)}
      <Lab x={290} y={H - 6} a="end" obj>{num(lang, n, 0)}{big ? ` · ${big} ${T(lang, 'with their own page', 'kendi sayfasıyla')}` : ''}</Lab>
    </Svg>
  );
}
// eğiklik (uydular): başvuru düzlemi (adıyla), gezegen, yörünge düzlemi ve dolanma yönü oku (90°'nin üstünde ters yönde)
export function PlaneTilt({ i, refLabel, axis = false, lang }) {
  const cx = 150, cy = 70, t = i * D2R, Lm = Math.min(116, 46 / Math.max(Math.abs(Math.sin(t)), 1e-6)), ex = cx + Lm * Math.cos(t), ey = cy - Lm * Math.sin(t);
  const d = [Math.cos(t), -Math.sin(t)], head = `M${f(ex - 8 * d[0] + 4 * d[1])},${f(ey - 8 * d[1] - 4 * d[0])}L${f(ex)},${f(ey)}L${f(ex - 8 * d[0] - 4 * d[1])},${f(ey - 8 * d[1] + 4 * d[0])}`;
  return (
    <Svg>
      <line x1={cx - 128} y1={cy} x2={cx + 128} y2={cy} className="vz-ref" />
      {axis ? <line x1={cx} y1={cy - 50} x2={cx} y2={cy + 50} className="vz-ref vz-dash" /> : null}
      <circle cx={cx} cy={cy} r="14" className="vz-earth" />
      <line x1={f(cx - Lm * Math.cos(t))} y1={f(cy + Lm * Math.sin(t))} x2={f(ex)} y2={f(ey)} className="vz-obj" /><path d={head} className="vz-obj" />
      {i > 0.3 ? <path d={arc(cx, cy, 28, 0, i)} className="vz-mark" /> : null}
      <Val>i = {num(lang, i, 2)}°{i > 90 ? ` · ${T(lang, 'retrograde', 'ters yönde')}` : ''}</Val>
      <Keys y={H - 20} items={[['ref', refLabel]]} />
      <Keys items={[['obj', T(lang, 'orbital plane, arrow = direction of motion', 'yörünge düzlemi, ok = dolanma yönü')]]} />
    </Svg>
  );
}
// kuru kütle: fırlatma kütlesi çubuğu; dolu kısım kuru kütle, açık kısım itki yakıtı
export function FuelSplit({ wet, dry, lang }) {
  const x0 = 20, L = 260, y = 50, w = (dry / wet) * L;
  return (
    <Svg>
      <rect x={x0} y={y} width={L} height="22" className="vz-bar" />
      <rect x={x0} y={y} width={f(Math.max(w, 1.5))} height="22" className="vz-fill" />
      <Val>{T(lang, 'launch mass', 'fırlatma kütlesi')} {num(lang, wet, 0)} kg</Val>
      <Lab x={x0} y={y + 44} obj>{T(lang, 'dry', 'kuru')} {num(lang, dry, 0)} kg · {pct(lang, dry / wet)}</Lab>
      <Lab x={x0} y={y + 60}>{T(lang, 'propellant', 'itki yakıtı')} {num(lang, wet - dry, 0)} kg · {pct(lang, 1 - dry / wet)}</Lab>
    </Svg>
  );
}
// boyutlar (uzay aracı): uzunluk, çap, açıklık (işaretli olan kobalt) ve 1,8 m insan, 12 m otobüs; aynı ölçekte çubuklar
export function SizeBars({ dims, lang }) {
  const rows = [...dims, [1.8, T(lang, 'person 1.8 m', 'insan 1,8 m'), false, true], [12, T(lang, 'city bus 12 m', 'otobüs 12 m'), false, true]];
  const max = Math.max(...rows.map((r) => r[0])), x0 = 118, L = 166;
  return (
    <Svg>
      {rows.map(([v, t, mark, ref], k) => (
        <g key={k}>
          <Lab x={10} y={22 + k * 25} obj={mark} size={10}>{t}</Lab>
          <rect x={x0} y={14 + k * 25} width={f(Math.max((v / max) * L, 1.5))} height="9" className={mark ? 'vz-fill' : ref ? 'vz-bar' : 'vz-objbox'} />
        </g>
      ))}
    </Svg>
  );
}
// en yakın geçiş: cisim ölçekli (büyükse yalnız kenarı görünür), geçiş yolu düz çizgi; yüzeyden yükseklik işaretli
export function Flyby({ r, alt, name, lang }) {
  const cy = 132, s = 96 / (r + alt), rr = Math.max(r * s, 1.5), py = cy - (r + alt) * s, cx = 150, yb = H - 2;
  // büyük cisim kutunun altından taşmasın: altta kesilmiş daire (kiriş y = yb); .vz taşmayı gizlemez
  const dx = rr > yb - cy ? Math.sqrt(rr * rr - (yb - cy) ** 2) : 0;
  return (
    <Svg>
      {dx ? <path d={`M${f(cx - dx)},${yb}A${f(rr)},${f(rr)} 0 1 1 ${f(cx + dx)},${yb}Z`} className="vz-earth" /> : <circle cx={cx} cy={cy} r={f(rr)} className="vz-earth" />}
      <line x1="20" y1={f(py)} x2="280" y2={f(py)} className="vz-obj" />
      <path d={`M272,${f(py - 4)}L280,${f(py)}L272,${f(py + 4)}`} className="vz-obj" />
      <line x1={cx} y1={f(cy - rr)} x2={cx} y2={f(py)} className="vz-mark" /><circle cx={cx} cy={f(py)} r="3.5" className="vz-dot" />
      <Val>{num(lang, alt, 0)} km {T(lang, 'above the surface', 'yüzeyin üstünde')}</Val>
      <Val line={1}>{T(lang, `${name}: radius ${num(lang, r, 0)} km, to scale`, `${name}: yarıçap ${num(lang, r, 0)} km, ölçekli`)}</Val>
    </Svg>
  );
}
// roket boyu: gövde boy × çap gerçek oranla, Özgürlük Anıtı (meşaleye 93 m) ve 1,8 m insan aynı ölçekte
export function RocketSide({ h, d, lang }) {
  const y = 136, s = 112 / Math.max(h, 93), rw = Math.max(d * s, 2), sh = 93 * s;
  return (
    <Svg>
      <line x1="10" y1={y} x2="290" y2={y} className="vz-ref" />
      <rect x={f(120 - rw / 2)} y={f(y - h * s)} width={f(rw)} height={f(h * s)} className="vz-objfill" />
      <rect x="196" y={f(y - sh)} width="10" height={f(sh)} className="vz-bar" />
      <Lab x={201} y={f(y - sh - 6)} a="middle" size={9}>{T(lang, 'Statue of Liberty 93 m', 'Özgürlük Anıtı 93 m')}</Lab>
      <line x1="256" y1={y} x2="256" y2={f(y - Math.max(1.8 * s, 1))} className="vz-mark vz-mark--ink" />
      <Lab x={256} y={f(y - Math.max(1.8 * s, 1) - 5)} a="middle" size={9}>{T(lang, '1.8 m', '1,8 m')}</Lab>
      <Val>{num(lang, h, 1)} m</Val>
    </Svg>
  );
}
// roket çapı: kesit dairesi ve 1,8 m insan aynı zeminde
export function Cross({ d, lang }) {
  const y = 132, s = 100 / Math.max(d, 1.8), r = (d * s) / 2;
  return (
    <Svg>
      <line x1="10" y1={y} x2="290" y2={y} className="vz-ref" />
      <circle cx="120" cy={f(y - r)} r={f(Math.max(r, 1.5))} className="vz-objbox" />
      <line x1={f(120 - r)} y1={f(y - r)} x2={f(120 + r)} y2={f(y - r)} className="vz-mark" />
      <line x1="230" y1={y} x2="230" y2={f(y - 1.8 * s)} className="vz-mark vz-mark--ink" /><circle cx="230" cy={f(y - 1.8 * s - 4)} r="3" className="vz-moon" />
      <Lab x={240} y={f(y - 0.9 * s)} size={9}>{T(lang, '1.8 m', '1,8 m')}</Lab>
      <Val>d = {num(lang, d, 2)} m</Val>
    </Svg>
  );
}
// pay: bütün (çubuk) ve içindeki kısım (kobalt); faydalı yük / fırlatma kütlesi, başarı oranı
export function Share({ part, whole, label, sub, lang }) {
  const x0 = 20, L = 260, y = 62, w = (part / whole) * L;
  return (
    <Svg>
      <rect x={x0} y={y} width={L} height="22" className="vz-bar" />
      <rect x={x0} y={y} width={f(Math.max(w, 1.5))} height="22" className="vz-fill" />
      <line x1={f(x0 + Math.max(w, 1.5))} y1={y - 12} x2={f(x0 + Math.max(w, 1.5))} y2={y} className="vz-mark" />
      <Val>{label}</Val>
      {sub ? <Lab x={x0} y={y + 44}>{sub}</Lab> : null}
      <Lab x={x0} y={H - 10} size={9}>0</Lab><Lab x={x0 + L} y={H - 10} a="end" size={9}>{pct(lang, 1)}</Lab>
    </Svg>
  );
}
// yerin doğuya hızı: solda Dünya kesiti (enlem çizgisi, üs), sağda ekvatorla karşılaştırma
export function GroundSpeed({ lat, v, veq, lang }) {
  const cx = 64, cy = 74, r = 46, t = lat * D2R, sx = cx + r * Math.cos(t), sy = cy - r * Math.sin(t), x0 = 132, L = 150;
  return (
    <Svg>
      <circle cx={cx} cy={cy} r={r} className="vz-earth" />
      <line x1={cx - r - 6} y1={cy} x2={cx + r + 6} y2={cy} className="vz-ref" />
      <line x1={cx} y1={cy - r - 8} x2={cx} y2={cy + r + 8} className="vz-ref vz-dash" />
      <line x1={f(cx - r * Math.cos(t))} y1={f(sy)} x2={f(sx)} y2={f(sy)} className="vz-mark" />
      <circle cx={f(sx)} cy={f(sy)} r="3.5" className="vz-dot" />
      {[[veq, `${T(lang, 'equator', 'ekvator')} ${num(lang, veq, 0)} m/s`, false], [v, `${num(lang, Math.abs(lat), 1)}° · ${num(lang, v, 0)} m/s`, true]].map(([x, tx, obj], k) => (
        <g key={k}><rect x={x0} y={56 + k * 38} width={f(Math.max((x / veq) * L, 1.5))} height="12" className={obj ? 'vz-fill' : 'vz-bar'} /><Lab x={x0} y={50 + k * 38} obj={obj}>{tx}</Lab></g>
      ))}
      <Lab x={x0} y={30} size={9}>v = 465 m/s × cos φ</Lab>
    </Svg>
  );
}
// en düşük eğim: Dünya kesiti; tam doğuya fırlatılan yörüngenin düzlemi üsten (enlem φ) ve merkezden geçer, eğim = |φ|
export function MinInc({ lat, lang }) {
  const cx = 150, cy = 70, r = 46, t = lat * D2R, Lm = 118;
  return (
    <Svg>
      <line x1={cx - 128} y1={cy} x2={cx + 128} y2={cy} className="vz-ref" />
      <circle cx={cx} cy={cy} r={r} className="vz-earth" />
      <line x1={f(cx - Lm * Math.cos(t))} y1={f(cy + Lm * Math.sin(t))} x2={f(cx + Lm * Math.cos(t))} y2={f(cy - Lm * Math.sin(t))} className="vz-obj" />
      {Math.abs(lat) > 0.5 ? <path d={arc(cx, cy, 24, lat < 0 ? lat : 0, lat < 0 ? 0 : lat)} className="vz-mark" /> : null}
      <circle cx={f(cx + r * Math.cos(t))} cy={f(cy - r * Math.sin(t))} r="4" className="vz-dot" />
      <Val>i ≥ {num(lang, Math.abs(lat), 1)}°</Val>
      <Keys y={H - 20} items={[['ref', T(lang, 'equatorial plane', 'ekvator düzlemi')], ['dot', T(lang, 'launch site', 'üs')]]} />
      <Keys items={[['obj', T(lang, 'orbital plane, launched due east', 'tam doğuya fırlatmada yörünge düzlemi')]]} />
    </Svg>
  );
}
// izinli fırlatma yönleri: pusula (kuzey yukarı, azimut saat yönünde), izinli yay kobalt dilim; tam doğu kesikli
export function Azimuth({ az0, az1, inc, lang }) {
  const cx = 82, cy = 74, r = 50, p = (a) => [cx + r * Math.sin(a * D2R), cy - r * Math.cos(a * D2R)], [x0, y0] = p(az0), [x1, y1] = p(az1);
  return (
    <Svg>
      <circle cx={cx} cy={cy} r={r} className="vz-ref" />
      <path d={`M${cx},${cy}L${f(x0)},${f(y0)}A${r},${r} 0 ${az1 - az0 > 180 ? 1 : 0} 1 ${f(x1)},${f(y1)}Z`} className="vz-sector" />
      <line x1={cx} y1={cy} x2={cx + r + 10} y2={cy} className="vz-ref vz-dash" />
      {[[0, T(lang, 'N', 'K')], [90, T(lang, 'E', 'D')], [180, T(lang, 'S', 'G')], [270, T(lang, 'W', 'B')]].map(([a, t]) => { const [x, y] = [cx + (r + 12) * Math.sin(a * D2R), cy - (r + 12) * Math.cos(a * D2R) + 3]; return <Lab key={a} x={x} y={y} a="middle" size={9}>{t}</Lab>; })}
      <Lab x={160} y={64} obj size={14}>{num(lang, az0, 1)}°–{num(lang, az1, 1)}°</Lab>
      <Lab x={160} y={84}>{T(lang, 'azimuth from north', 'kuzeyden azimut')}</Lab>
      {inc ? <Lab x={160} y={104}>→ i {num(lang, inc[0], 1)}°–{num(lang, inc[1], 1)}°</Lab> : null}
    </Svg>
  );
}
