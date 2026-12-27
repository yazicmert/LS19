// /api/instruments?find=nircam&lang=tr → site araması: uyduların, teleskopların ve gezegen araçlarının aletleri (en çok 6; lib/aletAra.js).
// Veri derlemede gelir: yanıtlar CDN'de bir gün tutulur, istemci adrese sürümü ekler
import { aletBul } from '@/lib/aletAra';

const CACHE = { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' };
export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  return Response.json({ rows: aletBul(sp.get('find'), sp.get('lang') === 'tr' ? 'tr' : 'en') }, { headers: CACHE });
}
