// fırlatıldıktan sonra yörüngedeki nesneler (yalnız sunucuda): CelesTrak GP "active" grubu, LS19'un 2 saatte bir güncellenen kopyasından
// (özel veri deposu yazicmert/LS19-data, "data" dalı; salt okunur jeton LS19_VERI_TOKEN). CelesTrak bulut sağlayıcıların IP'lerini engelleyebildiği için doğrudan sorulmaz.
// Dosya ~7 MB: Next veri önbelleğinin 2 MB sınırını aştığı için fetch yerine node:https ile okunur; yalnız fırlatılmış (uluslararası
// tanıtıcısı olan) bir fırlatmanın sayfası üretilirken çağrılır ve sayfa ISR ile 30 dakika önbellekte kalır. Hata olursa null (blok "alınamadı" der).
import https from 'node:https';
import { launchObjects } from './launch-detail.js';

const BASE = process.env.LS19_DATA_RAW?.replace(/\/$/, '') || 'https://raw.githubusercontent.com/yazicmert/LS19-data/data';
export const GP_COPY_URL = `${BASE}/gp_active.json`;
const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };

// metin indir: timeout TOPLAM süredir (bağlantı + gövde). Gövde yarıda kesilirse (sunucu soketi kapatır) akış yinelemesi hata atar: söz hiç asılı kalmaz
export async function getText(url, timeout = 30_000, { get = https.get, max = 40e6 } = {}) {
  const headers = { ...UA, ...(process.env.LS19_VERI_TOKEN ? { Authorization: 'token ' + process.env.LS19_VERI_TOKEN } : {}) };
  const res = await new Promise((resolve, reject) => { get(url, { headers, signal: AbortSignal.timeout(timeout) }, resolve).on('error', reject); });
  if (res.statusCode !== 200) { res.destroy(); throw new Error(`HTTP ${res.statusCode}`); }
  res.setEncoding('utf8');
  let d = '';
  for await (const c of res) { d += c; if (d.length > max) throw new Error('too large'); }      // döngüden çıkış akışı kapatır
  if (!res.complete) throw new Error('yanıt yarıda kesildi');
  return d;
}
// { objects, copied } | null
export async function objectsForLaunch(designator) {
  if (!/^\d{4}-\d{3}$/.test(String(designator || ''))) return null;
  try {
    const [gp, meta] = await Promise.all([getText(GP_COPY_URL).then(JSON.parse), getText(`${BASE}/meta.json`, 8000).then(JSON.parse).catch(() => null)]);
    return { objects: launchObjects(gp, designator), copied: meta && Number.isFinite(meta.t) ? new Date(meta.t).toISOString() : null };
  } catch (e) {
    console.warn(`lookstar19: CelesTrak GP kopyası alınamadı (${String((e && e.message) || e).slice(0, 60)})`);
    return null;
  }
}
