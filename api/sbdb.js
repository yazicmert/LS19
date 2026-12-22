// /api/sbdb?des=99942 — tek cisim: tam duyarlıklı öğeler, fiziksel özellikler, keşif, Dünya yakın geçişleri, Sentry sanal çarpıcıları
import { sorgu, sun, fail, getText, sbdbOneUrl, sbdbGecerli, DES_OK } from './_lib.js';
export async function GET(req) {
  const g = sorgu(req, ['des']); if (g.yanit) return g.yanit;
  const des = (g.q.get('des') || '').trim();
  if (!DES_OK.test(des)) return fail('geçersiz tanım', 400);
  return sun('sbdb:' + des, { ttl: 86400, swr: 7 * 86400, hata: 'SBDB verisi alınamadı: ', loader: async () => {
    const txt = await getText(sbdbOneUrl(des));
    if (!sbdbGecerli(txt)) throw new Error('beklenmeyen yanıt');                                         // bakım sayfası bir gün boyunca JSON diye sunulmasın
    return { body: txt };
  } });
}
