// Yer arama (gözlemci konumu): Open-Meteo'nun yer adı servisi (GeoNames; anahtarsız, istek ziyaretçinin tarayıcısından gider) ve yazılan koordinat.
import { isEn } from './i18n.js';

const API = 'https://geocoding-api.open-meteo.com/v1/search?';
// "41.01, 28.97" · "41,01 28,97" · "-33.9;18.4" → { lat, lon } ya da null (enlem ±90, boylam ±180)
export function koordinatOku(q) {
  const m = /^\s*([-−+]?\d{1,2}(?:[.,]\d+)?)°?\s*(?:[;,]\s*|\s+)([-−+]?\d{1,3}(?:[.,]\d+)?)°?\s*$/.exec(q); if (!m) return null;
  const [lat, lon] = [m[1], m[2]].map((x) => +x.replace('−', '-').replace(',', '.'));
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
// Dönüş: [{ name, lat, lon, h (km ya da null), tz, ek: "il, ülke" }]
export async function yerBul(q, { fetchFn = (u) => fetch(u) } = {}) {
  const k = koordinatOku(q); if (k) return [{ name: 'Özel konum', ...k, h: null }];
  const r = await fetchFn(API + new URLSearchParams({ name: q, count: '6', language: isEn ? 'en' : 'tr', format: 'json' })); if (!r.ok) throw new Error('HTTP ' + r.status);
  const sade = (x) => x.trim().toLocaleLowerCase('tr'), tam = (y) => (sade(y.name) === sade(q) ? 0 : 1);          // "Kars" yazınca Karşıyaka değil Kars önce gelsin
  return ((await r.json()).results || []).map((y) => ({ name: y.name, lat: y.latitude, lon: y.longitude, h: Number.isFinite(y.elevation) ? y.elevation / 1000 : null, tz: y.timezone, ek: [y.admin1, y.country].filter((x) => x && x !== y.name).join(', ') })).sort((a, b) => tam(a) - tam(b));
}
