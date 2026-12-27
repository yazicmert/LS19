// site aramasında tür sözcükleri ("telescope", "roketler", "ay"): sözcük iki dilde de tanınır, sonuçta o türün dizin sayfası ve öne çıkan kayıtları gelir.
// g: sonuç kümesi (lib/siteAra.js), yol: dizin sayfası (olmayan türde yok), sozler: tekil biçimler (çoğul ekleri turOf ayırır; iki sözcüklüler boşluksuz karşılaştırılır)
import { norm } from './search.js';

export const TURLER = [
  { g: 'te', sozler: ['telescope', 'space telescope', 'observatory', 'observatories', 'teleskop', 'uzay teleskobu', 'gözlemevi'] },
  { g: 'ast', yol: '/asteroids', sozler: ['asteroid', 'asteroit', 'minor planet', 'küçük gezegen'] },
  { g: 'ms', yol: '/missions', sozler: ['mission', 'space mission', 'görev', 'uzay görevi'] },
  { g: 'pr', yol: '/missions/programs', sozler: ['program', 'programme', 'mission programme', 'görev programı'] },
  { g: 'as', yol: '/astronauts', sozler: ['astronaut', 'cosmonaut', 'taikonaut', 'astronot', 'kozmonot', 'taykonot'] },
  { g: 'sat', yol: '/satellites', sozler: ['satellite', 'uydu', 'yapay uydu'] },
  { g: 'al', sozler: ['instrument', 'alet', 'enstrüman'] },
  { g: 'pl', yol: '/planets', sozler: ['planet', 'gezegen'] },
  { g: 'mo', sozler: ['moon', 'natural satellite', 'ay', 'doğal uydu'] },
  { g: 'sb', yol: '/planets/small-bodies', sozler: ['small body', 'small bodies', 'comet', 'küçük cisim', 'kuyruklu yıldız'] },
  { g: 'cr', yol: '/planets/craft', sozler: ['spacecraft', 'probe', 'space probe', 'rover', 'lander', 'uzay aracı', 'uzay araçları', 'sonda', 'gezgin', 'iniş aracı'] },
  { g: 'rk', yol: '/rockets', sozler: ['rocket', 'launch vehicle', 'roket', 'fırlatma aracı'] },
  { g: 'co', yol: '/companies', sozler: ['company', 'companies', 'manufacturer', 'şirket', 'firma', 'üretici'] },
  { g: 'ls', yol: '/launches/sites', sozler: ['launch site', 'spaceport', 'cosmodrome', 'fırlatma üssü', 'fırlatma üsleri', 'uzay üssü', 'uzay limanı', 'kozmodrom'] },
  { g: 'lc', yol: '/launches', sozler: ['launch', 'launches', 'fırlatma'] },
  { g: 'cc', sozler: ['country', 'countries', 'ülke'] },
];
const EKLER = ['', 's', 'ler', 'lar', 'leri', 'ları'].map(norm), EN_AZ = 4;             // yarım yazılan sözcük dört harften sonra tanınır ("tele")
const DUZ = TURLER.flatMap((t) => t.sozler.map((s) => ({ t, s: norm(s) })));
// sorgunun türü: { g, yol, tam } ya da null; tam: sözcük bitmiş ("roketler"), değilse yazılıyor ("roke")
export function turOf(q) {
  const k = norm(q), tam = DUZ.find(({ s }) => EKLER.some((e) => s + e === k)), yarim = k.length >= EN_AZ && DUZ.find(({ s }) => s.startsWith(k));
  const bulunan = tam || yarim;
  return bulunan ? { g: bulunan.t.g, yol: bulunan.t.yol || null, tam: !!tam } : null;
}
