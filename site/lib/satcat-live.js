// Tüm uydular kataloğu, sunucu tarafı: yörüngeler özel veri deposundaki (yazicmert/LS19-data, "data" dalı) CelesTrak GP kopyasından
// (etkin uydular, 2 saatte bir yenilenir; salt okunur jeton LS19_VERI_TOKEN ortam değişkeninde; kopya herkese açık dağıtılmaz), uydu ve fırlatma bilgisi haftalık GCAT özetinden (data/satcat.json).
// GP dosyası ~7 MB: Next veri önbelleğine sığmaz (2 MB sınırı), bu yüzden süreç belleğinde tutulur (bir saat; yenilenemezse eskisi
// sunulur). Sayfalar ve /api/sat yanıtları ayrıca ISR ve CDN önbelleğinde kalır. Tarayıcı bu modülü hiç almaz.
import CAT from '../data/satcat.json';
import { SATS } from './satellites.js';
import { gcatDate } from './sat.js';
import { buildIndex, satRecordOf, queryCat, catFacets, findCat, parseCatQuery } from './satcat.js';

export const GP_BASE = process.env.LS19_DATA_RAW?.replace(/\/$/, '') || 'https://raw.githubusercontent.com/yazicmert/LS19-data/data';
export const CAT_INFO = { retrieved: CAT.retrieved, gp: CAT.gp, gcat: CAT.gcat };
export const GCAT_DAY = gcatDate(CAT.gcat.updated)?.iso || CAT.retrieved;     // "2026 Nov 27" → ISO (sayfada dile göre yazılır)
const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };
const TTL = 3600_000, WAIT = 60_000, MODEL_IDS = new Set(SATS.map((s) => s.id));
let cur = null, inflight = null, fail = null;                                // fail: son başarısız okuma { t, e }

async function getJson(url, timeout) {
  const r = await fetch(url, { headers: { ...UA, ...(process.env.LS19_VERI_TOKEN ? { Authorization: 'token ' + process.env.LS19_VERI_TOKEN } : {}) }, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(`GP ${r.status}`);
  return r.json();
}
async function load() {
  const [gp, meta] = await Promise.all([getJson(`${GP_BASE}/gp_active.json`, 30_000), getJson(`${GP_BASE}/meta.json`, 10_000).catch(() => null)]);
  if (!Array.isArray(gp) || gp.length < 5000) throw new Error('GP verisi beklenmeyen biçimde');
  return { t: Date.now(), copied: meta && Number.isFinite(meta.t) ? new Date(meta.t).toISOString() : null, index: buildIndex(gp, CAT, MODEL_IDS) };
}
// başarısız okumadan sonra bir dakika yeniden denenmez: her ziyaretçi 7 MB'lık dosyayı yeniden istemesin ve 30 saniye beklemesin
const refresh = () => {
  if (!inflight && fail && Date.now() - fail.t < WAIT) return Promise.reject(fail.e);
  return (inflight ||= load().then((x) => { cur = x; fail = null; return x; }, (e) => { fail = { t: Date.now(), e }; throw e; }).finally(() => { inflight = null; }));
};
// dizin: taze kopya bellekteyse o; eskimişse eskisi hemen sunulur, arkada yenilenir; hiç yoksa beklenir (hata yukarı gider)
export async function gpIndex() {
  if (cur && Date.now() - cur.t < TTL) return cur;
  if (cur) { refresh().catch(() => {}); return cur; }
  return refresh();
}
// tek uydu (etkin kümede yoksa null)
export async function liveSat(norad) {
  const x = await gpIndex(), s = satRecordOf(x.index, norad);
  return s ? { s, copied: x.copied } : null;
}
// modelli uydunun (data/satellites.json) güncel yörüngesi: GP kopyasındaki son elementlerle. status: 'live'; 'gone' (kopya okundu, uydu artık
// etkin kümede değil: emekli ya da düşmüş); 'copy' (kopya 10 saniyede okunamadı). Son ikisinde haftalık dosyadaki elementler kalır, sayfa bunu yazar
export async function liveModelSat(s) {
  let tm;
  try {
    const x = await Promise.race([gpIndex(), new Promise((_, no) => { tm = setTimeout(() => no(new Error('zaman aşımı')), 10_000); })]), r = satRecordOf(x.index, s.id);
    return r ? { s: { ...s, epoch: r.epoch, elements: r.elements, derived: r.derived }, copied: x.copied, status: 'live' } : { s, copied: x.copied, status: 'gone' };
  } catch { return { s, copied: null, status: 'copy' }; } finally { clearTimeout(tm); }
}
// katalog sorgusu (adres parametreleri beyaz listeden); facets: süzgeç seçenekleri de istenirse
export async function liveCatalog(get, facets = false) {
  const x = await gpIndex();
  return { ...queryCat(x.index, parseCatQuery(get)), copied: x.copied, ...(facets ? { facets: catFacets(x.index) } : {}) };
}
export async function liveFindSat(q) { return findCat((await gpIndex()).index, q, 8); }
// etkin uydu ve modelli uydu sayısı, kopya zamanı; kopya okunamazsa haftalık özetteki sayılar ve onun tarihi (day)
export async function satCount() {
  try { const x = await gpIndex(); return { count: x.index.rows.length, models: x.index.rows.filter((r) => r.M).length, copied: x.copied }; } catch { return { count: CAT.gp.count, models: SATS.length, copied: null, day: CAT.retrieved }; }
}
