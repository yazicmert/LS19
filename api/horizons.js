// /api/horizons?cmd=-85&start=2026-10-10&stop=2026-10-20&step=10m — JPL Horizons, Ay merkezli ICRF durum vektörleri
// Girdi denetimi, sorgu ve çözümleme _ortak.js'te (Cloudflare işleviyle aynı): vekil keyfî Horizons sorgusu taşımaz (HZ_TARGETS, HZ_SATIR).
import { sorgu, sun, fail, getJson, HZ_TARGETS, horizonsGirdi, horizonsQuery } from './_lib.js';
export { HZ_TARGETS };
export async function GET(req) {
  const g = sorgu(req, ['cmd', 'start', 'stop', 'step']); if (g.yanit) return g.yanit;
  const cmd = g.q.get('cmd') || '', step = g.q.get('step') || '10m', start = g.q.get('start') || '', stop = g.q.get('stop') || '';
  const h = horizonsGirdi(cmd, start, stop, step); if (h) return fail(h, 400);
  return sun(`hz:${cmd}|${start}|${stop}|${step}`, { ttl: 43200, swr: 86400, hata: 'Horizons verisi alınamadı: ', loader: async () => {
    const bitis = Date.now() + 45000;                                                                    // aralık daraltma denemeleri aynı süreyi paylaşır
    return { body: await horizonsQuery(cmd, start, stop, step, (u) => getJson(u, { bitis })) };
  } });
}
