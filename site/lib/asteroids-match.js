import { rank } from './search.js';

// tablo ve listedeki kısa ad: numara ayrı sütunda; adsız cisimde geçici gösterim parantezsiz
export const shortName = (o) => (o.number != null && o.name.startsWith(String(o.number)) ? o.name.replace(/^\d+\s*/, '').replace(/^\((.*)\)$/, '$1') : o.name);
// arama: ad, numara ya da geçici gösterim; büyük/küçük harf (Türkçe İ/ı dahil), aksan, boşluk ve parantez duyarsız (istemci + sunucu)
export const matchObjects = (list, q) => rank(list, q, (o) => [o.name, o.des, o.number != null ? String(o.number) : '']);
