// /api/sentry — JPL Sentry çarpma riski izleme listesi (özet)
import { send, fail, getJson, compactSentry, sentryBody, SENTRY_URL, PERIODS } from './_lib.js';
export async function GET() {
  try { return send(sentryBody(compactSentry(await getJson(SENTRY_URL))), { sMaxAge: PERIODS.sentry, swr: 7 * PERIODS.sentry }); }
  catch (e) { return fail('Sentry verisi alınamadı: ' + String(e.message || e).slice(0, 160)); }
}
