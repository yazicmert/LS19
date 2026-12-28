// Gezegen küresinin hesabı (saf; sunucuda ve Node'da da çalışır): basıklık, halkanın yeri, eksen ve dönüş yönü, Güneş'in mevsimlik enlemi, ışığın yönü.
import { YARICAP as ORTAK } from './olcu.js';

const D2R = Math.PI / 180;
export const YARICAP = { ...ORTAK, earth: [6371.0084, 6378.1366, 6356.7519] };
// halka şeridinin (saturn_ring.webp) iç ve dış kenarı, km: tools/model/gezegen_doku.py HALKA ile aynı
export const RING_KM = [74000, 141000];
// ortalama yarıçapı 1 olan ölçekte ekvator ve kutup yarıçapı (görev yolları da ortalama yarıçap biriminde)
export const shapeOf = (slug, rMean) => { const s = YARICAP[slug]; return s ? { eq: s[1] / rMean, pol: s[2] / rMean, flat: 1 - s[2] / s[1] } : { eq: 1, pol: 1, flat: 0 }; };
export const ringOf = (rMean) => RING_KM.map((x) => x / rMean);

// Eksen eğikliği iki yoldan verilebilir: ε > 90° dönüşün ters olduğunu zaten söyler (Venüs 177,4°); ikisi birden uygulanırsa gezegen düz döner ve kuzeyi alta gelir.
// Burada bir kez uygulanır: eksen haritanın kuzeyine (IAU: ekliptiğin kuzeyinde kalan kutup) göre ε − 180°, dönüş ters. Eğikliği verilmemiş ya da 90°'den küçük
// cisimde eğiklik aynen, yön retro bilgisinden.
export const spinAxis = (tilt = 0, retro = false) => (tilt > 90 ? { tilt: tilt - 180, spin: -1 } : { tilt, spin: retro ? -1 : 1 });

// Güneş'in gezegende dik geldiği enlem (derece): sun = [ms, x, y, z] örnekleri (data/yollar.json, JPL Horizons), arası doğrusal
export function sunLat(sun, t) {
  if (!sun || !sun.length) return null;
  let k = 0; while (k < sun.length - 2 && sun[k + 1][0] <= t) k++;
  const a = sun[k], b = sun[Math.min(k + 1, sun.length - 1)], u = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0, v = [1, 2, 3].map((i) => a[i] + u * (b[i] - a[i]));
  return Math.asin(v[2] / (Math.hypot(...v) || 1)) / D2R;
}
// Dünya: aynı açı Güneş'in ortalama öğelerinden (Astronomical Almanac düşük duyarlık formülü, ~0,01°)
export function earthSunLat(t) {
  const n = (t - Date.UTC(2000, 0, 1, 12)) / 86400000, g = (357.528 + 0.9856003 * n) * D2R, L = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
  return Math.asin(Math.sin(23.439 * D2R) * Math.sin(L)) / D2R;
}
// ışığın yönü: eksenle açısı enlemden (mevsim gerçek), eksen çevresindeki yönü sahne için seçilir (gezegenin önünü solundan aydınlatan)
export function sunDir(axis, lat, want) {
  const dot = axis.reduce((s, x, i) => s + x * want[i], 0), p = want.map((x, i) => x - dot * axis[i]), l = Math.hypot(...p) || 1, c = Math.cos(lat * D2R), s = Math.sin(lat * D2R);
  return p.map((x, i) => (x / l) * c + axis[i] * s);
}
// küçük ekranda (küre ~900 pikselden dar) 2048 genişlikli kopya: yarım kürede ~1024 piksel, ekrana yeter; indirme ve bellek dörtte bir
export const texFor = (name, px, hi) => (hi && px < 900 ? name.replace(/\.webp$/, '_2k.webp') : name);
