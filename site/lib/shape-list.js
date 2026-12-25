// "3B şekil modeli olan" süzgeci (sunucuda, /api/sb?m3d=1): radar ve uzay aracı modelli 33 cisim + doğrulanmış ışık eğrisi modelleri. JPL'ye sorulmaz;
// arama, süzgeç ve sıralama katalogdakiyle aynı. Yörünge değerleri data dosyalarının alındığı güne aittir.
import { OBJECTS } from './asteroids.js';
import { damitRows } from './damit-katalog.js';

const shapeRow = (o) => ({
  spk: o.number ?? 1e9, des: o.des, name: o.name && o.name !== o.des ? o.name : null, full: o.fullname, number: o.number ?? null, neo: !!o.neo, pha: !!o.pha,
  cls: o.orbitClass.code, H: o.phys.H ?? null, D: o.phys.diameter ?? null, a: o.elements.a ?? null, e: o.elements.e ?? null, i: o.elements.i ?? null, moid: o.moid ?? null, first: (o.solution && o.solution.first) || null, m3d: true,
});
let all = null;
const norm = (x) => String(x || '').toLowerCase(), PAGE = 50;
export function shapeList({ q = '', group = '', cls = '', h = '', d = false, sort = 'num', dir = 'asc', page = 0 } = {}) {
  all ||= [...OBJECTS.map(shapeRow), ...damitRows()];
  const s = norm(q).trim().slice(0, 30), H = h === '' || !Number.isFinite(+h) ? null : +h, key = { num: 'spk', H: 'H', D: 'D', a: 'a', e: 'e', i: 'i', moid: 'moid', first: 'first' }[sort] || 'spk';
  const out = all.filter((r) => (!s || [r.name, r.des, r.full].some((x) => norm(x).startsWith(s) || norm(x).includes(` ${s}`) || norm(x).includes(`(${s}`)))
    && (group !== 'neo' || r.neo) && (group !== 'pha' || r.pha) && (!cls || r.cls === cls) && (H == null || (r.H != null && r.H <= H)) && (!d || r.D != null));
  const k = dir === 'desc' ? -1 : 1, p = Math.max(0, Math.floor(+page) || 0);
  out.sort((a, b) => (a[key] == null) - (b[key] == null) || (a[key] < b[key] ? -k : a[key] > b[key] ? k : a.spk - b.spk));
  return { count: out.length, rows: out.slice(p * PAGE, (p + 1) * PAGE) };
}
