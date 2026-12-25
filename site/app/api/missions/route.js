// /api/missions: görevler dizininin sunucu ucu (1957'den bu yana her yörünge ve derin uzay fırlatması; data/gorevler.json).
//   ?find=apollo&lang=tr → site araması (en çok 6; ad dile göre)
//   ?q=apollo&kind=crew&country=US&decade=1960&ok=S&lv=Saturn%20V&sort=date&dir=desc&page=2&f=1 → sayfalı liste (50); f=1 süzgeç seçenekleri
// Parametreler beyaz listeden (lib/gorevler.js parseMsQuery). Veri derlemede gelir: yanıtlar CDN'de bir gün tutulur;
// istemci adrese sürümü ekler (v=, lib/config.js SURUM): yeni sürüm yayınlanınca eski kopya kullanılmaz.
import { queryMissions, parseMsQuery, missionFacets, findMissions } from '@/lib/gorevler';

const CACHE = { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' };
export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  if (sp.has('find')) return Response.json({ rows: findMissions(sp.get('find'), sp.get('lang') === 'tr' ? 'tr' : 'en') }, { headers: CACHE });
  const res = queryMissions(parseMsQuery((k) => sp.get(k)));
  return Response.json(sp.get('f') === '1' ? { ...res, facets: missionFacets() } : res, { headers: CACHE });
}
