// Uydu aileleri: gerçek bir 3B modeli yayımlanmamış uydular için ad ve yörüngeye göre temsili model ailesi (saf veri; tarayıcı ve Node).
// Modeller tools/uydu_aileleri.py ile Blender'da üretilir (web/models/fam/<anahtar>.glb); boyutlar yayımlanmış yaklaşık değerlerdir.
// Gerçek (NASA) modeli olan uydular satcatalog.js'tedir; orada olmayan her uydu bir aileye düşer.
// kadir: yayımlanmış ortalama (1000 km'ye indirgenmiş) · olcu: gövde ve paneller, en uzun boyut (m) — parlaklik.js; ikisi de yoksa boyut bilinmiyor
// kod: model dosyası yok (Tiangong'u satinstancer.js kodla kurar; ISS gerçek modeli inene dek genel gövdeyle çizilir) · cizilmez: ana parçanın içinde, ayrıca çizilmez
export const FAMILIES = {
  starlink_v1: { title: 'Starlink v1/v1.5', note: 'düz panel gövde, tek güneş dizisi (~2,8 × 1,4 m gövde, ~8 m dizi)', kadir: 7.2 },
  starlink_v2: { title: 'Starlink v2 mini', note: 'büyük düz panel gövde, iki güneş dizisi (~4 × 2,7 m gövde, ~30 m açıklık)', kadir: 7.2 },
  oneweb:      { title: 'OneWeb', note: 'küp gövde ve iki güneş paneli (~1 m gövde)', kadir: 7.05 },
  kuiper:      { title: 'Amazon Kuiper', note: 'düz gövde ve tek güneş dizisi', kadir: 6.9 },
  flatsat:     { title: 'Düz panelli megakonstelasyon uydusu', note: 'Qianfan / Guowang / Hulianwang sınıfı, temsili' },
  iridium:     { title: 'Iridium NEXT', note: 'üçgen kesitli gövde, üç ana anten, iki panel', olcu: 9 },
  globalstar:  { title: 'Globalstar', note: 'kutu gövde ve iki panel', olcu: 11 },
  gnss:        { title: 'Seyrüsefer uydusu', note: 'GPS / Galileo / BeiDou / GLONASS sınıfı: dikdörtgen gövde, iki uzun dizi, nadir L-bant dizisi', olcu: 17 },
  geo:         { title: 'Yer eşzamanlı haberleşme uydusu', note: 'kutu gövde, iki uzun dizi, iki reflektör', olcu: 30 },
  cubesat:     { title: 'CubeSat (3U)', note: '10 × 10 × 34 cm ve açılmış paneller', olcu: 0.8 },
  microsat:    { title: 'Küçük uydu', note: '~100–300 kg sınıfı', olcu: 3 },
  bus:         { title: 'Genel uydu gövdesi', note: 'yer gözlem / bilimsel / askerî uydular için temsili gövde ve iki panel' },
  tiangong:    { title: 'Tiangong', note: 'üç modül: Tianhe çekirdeği ve yanlarda Wentian ile Mengtian, T biçiminde; ~55 m açıklık', olcu: 55, kod: true },
  iss:         { title: 'Uluslararası Uzay İstasyonu', note: 'gerçek modeli yakında çizilir', olcu: 109, kod: true },
  modul:       { title: 'Uzay istasyonu modülü', note: 'istasyonun parçası; istasyonla birlikte çizilir', olcu: 55, cizilmez: true },
};
export const FAMILY_KEYS = Object.keys(FAMILIES);
export const FAMILY_DIR = 'models/fam/';

// seyrüsefer uyduları yalnız adla seçilir (aynı yükseklikte Etalon küreleri ve haberleşme uyduları da vardır) · yer eşzamanlı: günde bir tur, dairesel
const GNSS = /NAVSTAR|GPS|GLONASS|GALILEO|GSAT0[12]\d\d|BEIDOU|QZS|IRNSS|NAVIC/;
const geoMu = (o) => { const mm = +o.MEAN_MOTION; return mm > 0.95 && mm < 1.05 && +o.ECCENTRICITY < 0.05; };
const BY_NAME = [
  [/^CSS \(TIANHE/, 'tiangong'], [/^ISS \(ZARYA/, 'iss'], [/^(CSS|ISS) \(/, 'modul'],
  [/^STARLINK-(\d+)/, (m) => (+m[1] >= 10000 ? 'starlink_v2' : 'starlink_v1')],         // 11xxx (telefona doğrudan, DTC) ve 30000'den sonrası: v2 mini
  [/^STARLINK/, () => 'starlink_v2'],                                       // STARLINK-DTC vb.
  [/^ONEWEB/, 'oneweb'],
  [/^KUIPER/, 'kuiper'],
  [/^(QIANFAN|HULIANWANG|GUOWANG|SPACESAIL)/, 'flatsat'],
  [/^IRIDIUM/, 'iridium'],
  [/^GLOBALSTAR/, 'globalstar'],
  [GNSS, 'gnss'],
  [/^(FLOCK|LEMUR|DOVE|SWARM|KINEIS|CENTISPACE|ASTROCAST|HAWK|CUBE|TEVEL|BRO-|SPIRE|ARKYD|NAYIF|ELFIN|LIGHTSAIL)/, 'cubesat'],
  [/^(ORBCOMM|ICEYE|SKYSAT|NUSAT|GEESAT|SITRO|TIANQI|CONNECTA|TIANMU|SDA_|PRAETORIAN|YAM-|STRIX|SPACEMOBILE|QPS|AETHER|APRIZESAT|TOMORROW)/, 'microsat'],
];

// o: CelesTrak GP kaydı (OBJECT_NAME, MEAN_MOTION, ECCENTRICITY) -> aile anahtarı
export function familyOf(o) {
  const n = o.OBJECT_NAME || '';
  for (const [re, k] of BY_NAME) { const m = re.exec(n); if (m) return typeof k === 'function' ? k(m) : k; }
  return geoMu(o) ? 'geo' : 'bus';
}
// grup: 0 istasyon modülleri, 1 Starlink, 2 OneWeb, 3 GNSS, 4 yer eşzamanlı (GEO), 5 diğer
// İstasyondan bırakılan küp uydular ve parçalar (ISS OBJECT YM, ISS DEB) istasyon değildir
export function grupOf(o) {
  const n = o.OBJECT_NAME || '';
  if (/^(ISS|CSS) \(/.test(n)) return 0;
  if (/^STARLINK/.test(n)) return 1;
  if (/^ONEWEB/.test(n)) return 2;
  return GNSS.test(n) ? 3 : geoMu(o) ? 4 : 5;
}
