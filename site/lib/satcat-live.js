// Tüm uydular kataloğu, sunucu tarafı: yörüngeler özel veri deposundaki (yazicmert/LS19-data, "data" dalı) CelesTrak GP kopyasından
// (etkin uydular, 2 saatte bir yenilenir; salt okunur jeton LS19_VERI_TOKEN ortam değişkeninde; kopya herkese açık dağıtılmaz), uydu ve fırlatma bilgisi haftalık GCAT özetinden (data/satcat.json).
// GP dosyası ~7 MB: Next veri önbelleğine sığmaz (2 MB sınırı), bu yüzden süreç belleğinde tutulur (bir saat; yenilenemezse eskisi
// sunulur). Sayfalar ve /api/sat yanıtları ayrıca ISR ve CDN önbelleğinde kalır. Tarayıcı bu modülü hiç almaz.
import { satType } from './sattype.js';
import CAT from '../data/satcat.json';
import { SATS } from './satellites.js';
import { gcatDate } from './sat.js';
import { buildIndex, satRecordOf, queryCat, catFacets, findCat, parseCatQuery } from './satcat.js';

export const GP_BASE = process.env.LS19_DATA_RAW?.replace(/\/$/, '') || 'https://raw.githubusercontent.com/yazicmert/LS19-data/data';
export const CAT_INFO = { retrieved: CAT.retrieved, gp: CAT.gp, gcat: CAT.gcat };
export const GCAT_DAY = gcatDate(CAT.gcat.updated)?.iso || CAT.retrieved;     // "2026 Nov 27" → ISO (sayfada dile göre yazılır)
const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };
const TTL = 3600_000, WAIT = 10_000, RETRY = [1000, 3000], RETRY_MAX = 12_000, MODEL_IDS = new Set(SATS.map((s) => s.id));
// sayfası olan uydular başlıktaki adlarıyla da aranır ("Hubble Uzay Teleskobu"; CelesTrak'ta yalnız "HST"); istasyonun modülü adında istasyon demez
const ADLAR = new Map(SATS.map((s) => [s.id, [s.title.en, s.title.tr, ...(s.id === '25544' ? ['International Space Station', 'Uluslararası Uzay İstasyonu', 'UUİ'] : [])]]));
// cur: bellekteki dizin, inflight: süren okuma, fail: son başarısız okuma { t, e }. Next bu dosyayı sayfa ve rota paketlerine ayrı ayrı kopyalar:
// durum globalThis'te durur, yoksa her paket 7 MB'lık dosyayı ayrıca indirip kendi dizinini kurar (256 MB yığınlı sunucuda ~70 MB)
const S = (globalThis[Symbol.for('ls19.gp')] ||= { cur: null, inflight: null, fail: null });

async function getJson(url, timeout) {
  const r = await fetch(url, { headers: { ...UA, ...(process.env.LS19_VERI_TOKEN ? { Authorization: 'token ' + process.env.LS19_VERI_TOKEN } : {}) }, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(`GP ${r.status}`);
  return r.json();
}
// ana dosya: kısa kesintide (bağlantı koptu, 5xx) 1 ve 3 saniye sonra yeniden istenir; uzun süren okuma (12 sn) yinelenmez, ziyaretçi bekletilmez
async function getGp() {
  const t0 = Date.now();
  for (let i = 0; ; i++) {
    try { return await getJson(`${GP_BASE}/gp_active.json`, 30_000); } catch (e) {
      if (i >= RETRY.length || Date.now() - t0 > RETRY_MAX) throw e;
      await new Promise((z) => setTimeout(z, RETRY[i]));
    }
  }
}
async function load() {
  const [gp, meta] = await Promise.all([getGp(), getJson(`${GP_BASE}/meta.json`, 10_000).catch(() => null)]);
  if (!Array.isArray(gp) || gp.length < 5000) throw new Error('GP verisi beklenmeyen biçimde');
  return { t: Date.now(), copied: meta && Number.isFinite(meta.t) ? new Date(meta.t).toISOString() : null, index: buildIndex(gp, CAT, MODEL_IDS, ADLAR, satType) };
}
// başarısız okumadan sonra on saniye yeniden denenmez: aynı anda gelen her ziyaretçi 7 MB'lık dosyayı yeniden istemesin
const refresh = () => {
  if (!S.inflight && S.fail && Date.now() - S.fail.t < WAIT) return Promise.reject(S.fail.e);
  return (S.inflight ||= load().then((x) => { S.cur = x; S.fail = null; return x; }, (e) => { S.fail = { t: Date.now(), e }; throw e; }).finally(() => { S.inflight = null; }));
};
// dizin: taze kopya bellekteyse o; eskimişse eskisi hemen sunulur, arkada yenilenir; hiç yoksa beklenir (hata yukarı gider)
export async function gpIndex() {
  if (S.cur && Date.now() - S.cur.t < TTL) return S.cur;
  if (S.cur) { refresh().catch(() => {}); return S.cur; }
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
  try { const x = await gpIndex(); return { count: x.index.rows.length, models: x.index.rows.filter((r) => r.M).length, cizim: x.index.rows.filter((r) => r.T).length, copied: x.copied }; } catch { return { count: CAT.gp.count, models: SATS.length, cizim: null, copied: null, day: CAT.retrieved }; }
}
