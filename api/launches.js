// /api/launches — fırlatma kataloğu: yaklaşan 30 ve son 20 fırlatma (küçük biçim: web/js/launchdata.js; yerel karşılığı sunucu.py).
// Kaynak The Space Devs Launch Library 2 (ücretsiz, anahtarsız; IP başına saatte 15 istek): CDN ve örnek belleği yanıtı 30 dk tutar.
// LL2 alınamazsa: elde 2 saatten yeni LL2 kataloğu varsa o sunulur (30 + 20 kayıt); yoksa RocketLaunch.Live'ın ücretsiz akışı (sonraki 5 fırlatma).
// Tarayıcı yedek durumda LL2'yi kendisi de dener (CORS açık).
import { sorgu, sun, getJson, PERIODS } from './_lib.js';
import { LL2_UPCOMING, LL2_PREVIOUS, RLL_NEXT, launchCatalogOf } from '../web/js/launchdata.js';

export async function GET(req) {
  const g = sorgu(req, [], 'launch'); if (g.yanit) return g.yanit;
  return sun('launches', { ttl: PERIODS.launch, swr: 2 * PERIODS.launch, hata: 'Fırlatma verisi alınamadı', loader: async (son) => {
    const [up, prev] = await Promise.allSettled([LL2_UPCOMING, LL2_PREVIOUS].map((u) => getJson(u, { tries: 1, timeoutMs: 20000 })));
    const y = await launchCatalogOf({ up: up.value, prev: prev.value, son: son && son.ek, rll: () => getJson(RLL_NEXT, { tries: 2, timeoutMs: 15000 }) });
    return { body: y.cat, veriT: y.cat.t, ttl: y.tam ? undefined : 600, ek: y.cat.kod === 'll2' ? y.cat : undefined, headers: { 'X-LS19-Kaynak': encodeURIComponent(y.cat.kaynak) } };      // eksik katalog: 10 dk sonra yeniden dene
  } });
}
