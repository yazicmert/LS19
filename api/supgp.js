// /api/supgp?file=iss — CelesTrak Supplemental GP (operatörlerin kendi yörünge çözümleri: ISS, Starlink, OneWeb, GPS…).
// Normal GP'den daha doğru (manevralar daha hızlı yansır). CelesTrak kuralı gereği 2 sa önbellek; engellenirse özel veri deposundaki kopya (_lib.js).
import { sorgu, sun, fail, celestrakOrMirror, celestrakSupUrl, SUP_FILES, PERIODS } from './_lib.js';
export async function GET(req) {
  const g = sorgu(req, ['file'], 'gp'); if (g.yanit) return g.yanit;
  const f = g.q.get('file') || '';
  if (!SUP_FILES.has(f)) return fail('bilinmeyen dosya', 400);
  return sun('sup:' + f, { ttl: PERIODS.gp, swr: 6 * PERIODS.gp, hata: 'SupGP verisi alınamadı: ', loader: async () => {
    const r = await celestrakOrMirror(celestrakSupUrl(f), `sup_${f}.json`);
    return { body: r.txt, headers: { 'X-LS19-Kaynak': encodeURIComponent('SupGP · ' + r.kaynak), 'X-LS19-Yas': String(r.yas) } };
  } });
}
