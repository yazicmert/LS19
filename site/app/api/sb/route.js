// /api/sb: katalog sorgularının sunucu ucu (tarayıcı JPL'e doğrudan gitmez: içerik güvenliği politikası yalnız aynı kaynağa izin verir).
//   ?find=apo            → ön ekle arama (en çok 30)
//   ?group=neo&cls=APO&h=22&d=1&sort=H&dir=asc&page=0 → sayfalı liste (50)
//   ?m3d=1&q=…           → 3B şekil modeli olanlar (yerel veri, aynı süzgeçler)
// m3d: ışık eğrisi modeli olan satır işaretlenir. Parametreler beyaz listeden; yanıtlar CDN'de ve Next veri önbelleğinde bir gün tutulur. JPL yanıt vermezse 502 (saklanmaz).
import { liveList, liveFind } from '@/lib/sbdb-live';
import { shapeList } from '@/lib/shape-list';
import { hasDamit } from '@/lib/damit-katalog';

const CACHE = { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' }, NOSTORE = { 'Cache-Control': 'no-store' };
const mark = (o) => ({ ...o, rows: o.rows.map((r) => (hasDamit(r.des) ? { ...r, m3d: true } : r)) });
export async function GET(req) {
  const u = new URL(req.url), g = (k) => u.searchParams.get(k) || '';
  try {
    if (u.searchParams.has('find')) { const f = await liveFind(g('find')); return Response.json(mark(f), { headers: f.partial ? NOSTORE : CACHE }); }   // eksik sonuç saklanmaz
    const st = { group: g('group'), cls: g('cls'), h: g('h'), d: g('d') === '1', sort: g('sort') || 'num', dir: g('dir') === 'desc' ? 'desc' : 'asc', page: +g('page') || 0 };
    const out = g('m3d') === '1' ? shapeList({ ...st, q: g('q') }) : mark(await liveList(st));
    return Response.json(out, { headers: CACHE });
  } catch (e) {
    return Response.json({ error: String((e && e.message) || e).slice(0, 120) }, { status: 502, headers: NOSTORE });
  }
}
