// fırlatıldıktan sonra yörüngedeki nesneler (yalnız sunucuda): CelesTrak GP "active" grubu, LS19'un 2 saatte bir güncellenen kopyasından
// (özel veri deposu yazicmert/LS19-data, "data" dalı; salt okunur jeton LS19_VERI_TOKEN). CelesTrak bulut sağlayıcıların IP'lerini engelleyebildiği için doğrudan sorulmaz.
// Dosya ~7 MB: uydu kataloğunun süreç belleğindeki kopyası kullanılır (satcat-live.js gpIndex; saatte bir yenilenir), her fırlatma sayfası için
// yeniden indirilmez. Yalnız fırlatılmış (uluslararası tanıtıcısı olan) bir fırlatmanın sayfası üretilirken çağrılır; sayfa ISR ile 30 dakika
// önbellekte kalır. Hata olursa null (blok "alınamadı" der).
import https from 'node:https';
import { launchObjects } from './launch-detail.js';
import { gpIndex } from './satcat-live.js';

const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };

// büyük metni node:https ile indirme (şimdi yalnız web/test/test_sitehata.js denetiminde). timeout TOPLAM süredir (bağlantı + gövde). Gövde yarıda kesilirse (sunucu soketi kapatır) akış yinelemesi hata atar: söz hiç asılı kalmaz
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
    const x = await gpIndex();
    return { objects: launchObjects([...x.index.raw.values()], designator), copied: x.copied };
  } catch (e) {
    console.warn(`lookstar19: CelesTrak GP kopyası alınamadı (${String((e && e.message) || e).slice(0, 60)})`);
    return null;
  }
}
