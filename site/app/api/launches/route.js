// /api/launches?find=starlink&lang=tr → site araması: yaklaşan fırlatmalar (en çok 5; Launch Library 2, sayfalarla aynı 30 dakikalık kopya).
// Kaynak yanıt vermezse 502 (saklanmaz)
import { firlatmaBul } from '@/lib/firlatmaAra';

const CACHE = { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' };
export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  try {
    return Response.json({ rows: await firlatmaBul(sp.get('find'), sp.get('lang') === 'tr' ? 'tr' : 'en') }, { headers: CACHE });
  } catch (e) {
    return Response.json({ error: String(e?.message || e).slice(0, 120) }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
