// /api/sat: tüm uydular kataloğunun sunucu ucu (tarayıcı dış kaynağa gitmez: içerik güvenliği politikası yalnız aynı kaynağa izin verir).
//   ?find=iss            → site araması (en çok 8: tam NORAD, sonra başlayan, sonra içeren)
//   ?q=starlink&regime=LEO&country=US&owner=SPXS&maker=SSTL&prog=Starlink&sso=1&model=1&sort=alt&dir=desc&page=2&f=1 → sayfalı liste (50); f=1 süzgeç seçenekleri
//   (country: lib/country.js anahtarı; state: GCAT kodu, eski bağlantılar; lang: ülke sütununa göre sıralamanın dili)
// Parametreler beyaz listeden (lib/satcat.js parseCatQuery); süzme ve sıralama sunucu belleğindeki dizinde. Yanıtlar CDN'de yarım saat tutulur
// (GP kopyası 2 saatte bir yenilenir).
import { liveCatalog, liveFindSat } from '@/lib/satcat-live';

const CACHE = { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400' };
export async function GET(req) {
  const u = new URL(req.url), sp = u.searchParams;
  try {
    if (sp.has('find')) return Response.json({ rows: await liveFindSat(sp.get('find')) }, { headers: CACHE });
    return Response.json(await liveCatalog((k) => sp.get(k), sp.get('f') === '1'), { headers: CACHE });
  } catch (e) {
    const neden = [e?.message || String(e), e?.cause?.code].filter(Boolean).join(' · ').slice(0, 120);      // "fetch failed" tek başına nedeni söylemez
    console.warn(`lookstar19: uydu kataloğu okunamadı (${neden})`);
    return Response.json({ error: neden }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
