// /api/sentry — JPL Sentry çarpma riski izleme listesi (özet)
import { sorgu, sun, getJson, compactSentry, sentryBody, SENTRY_URL, PERIODS } from './_lib.js';
export async function GET(req) {
  const g = sorgu(req, [], 'sentry'); if (g.yanit) return g.yanit;
  return sun('sentry', { ttl: PERIODS.sentry, swr: 7 * PERIODS.sentry, hata: 'Sentry verisi alınamadı: ', loader: async () => {
    const data = compactSentry(await getJson(SENTRY_URL));
    if (!data.length) throw new Error('boş liste');
    return { body: sentryBody(data) };
  } });
}
