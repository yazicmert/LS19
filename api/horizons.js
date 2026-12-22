// /api/horizons?cmd=-85&start=2026-10-10&stop=2026-10-20&step=10m — JPL Horizons, Ay merkezli ICRF durum vektörleri
// Sorgu ve çözümleme _ortak.js'te (Cloudflare işleviyle aynı): vekil keyfî Horizons sorgusu taşımaz (HZ_TARGETS).
import { send, fail, getJson, HZ_TARGETS, HZ_DATE_OK, HZ_STEP_OK, horizonsQuery } from './_lib.js';
export { HZ_TARGETS };
export async function GET(req) {
  const p = new URL(req.url).searchParams, cmd = p.get('cmd') || '', step = p.get('step') || '10m';
  const start = p.get('start') || '', stop = p.get('stop') || '';
  if (!HZ_TARGETS.has(cmd)) return fail('geçersiz hedef', 400);
  if (!HZ_DATE_OK.test(start) || !HZ_DATE_OK.test(stop) || !HZ_STEP_OK.test(step)) return fail('geçersiz tarih/adım', 400);
  try { return send(await horizonsQuery(cmd, start, stop, step, (u) => getJson(u)), { sMaxAge: 43200, swr: 86400 }); }
  catch (e) { return fail('Horizons verisi alınamadı: ' + String(e.message || e).slice(0, 160)); }
}
