// /api/asteroids?set=neo|mb — JPL SBDB: Dünya'ya yakın asteroitler / ana kuşak (H<13,5) + Jüpiter Truvalıları (H<13), sütunlu
import { sorgu, sun, fail, getJson, compactSbdb, jplTam, sbdbSetQueries, asteroidBody, PERIODS } from './_lib.js';
export const config = { maxDuration: 60 };
export async function GET(req) {
  const set = new URL(req.url).searchParams.get('set') || 'neo';
  if (!['neo', 'mb'].includes(set)) return fail('bilinmeyen küme', 400);
  const g = sorgu(req, ['set'], set); if (g.yanit) return g.yanit;
  return sun('asteroids:' + set, { ttl: PERIODS[set], swr: 7 * PERIODS[set], hata: 'JPL SBDB verisi alınamadı', loader: async () => {
    const parts = [], bitis = Date.now() + 55000;                                                       // iki sorgu aynı süreyi paylaşır
    for (const u of sbdbSetQueries(set)) parts.push(jplTam(await getJson(u, { timeoutMs: 55000, bitis })));     // JPL: sırayla
    const cols = compactSbdb(parts);
    if (cols.a.length < 100) throw new Error('SBDB yanıtı eksik');
    return { body: asteroidBody(set, cols) };
  } });
}
