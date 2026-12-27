// NASA modeli olmayan uydular için temsili 3B model seçimi (/sat/[norad]). Modeller tools/uydu_tipleri.py ile Blender'da üretilir
// (web/models/tip/<anahtar>.glb, 'tip' paketi → public/models/tip). Seçim GCAT gövde (bus) adı, biçim, boyut ve kütleyle yapılır; saf işlev (sunucu ve test).
// Yalnız uyduya özgü çizimler gösterilir: bilinen takımyıldız ve araç tasarımları (Starlink, Galileo, Soyuz…) ile resmine bakılarak çizilenler (img).
// Resmi bulunamayan tasarımlar (img yok) ve katalogdaki genel biçimden (küre, kutu + panel, küpsat, roket kademesi) türetilen modeller GÖSTERİLMEZ (null):
// sayfada yalnız yörünge çizimi kalır. Modelleri 'tip' paketinde durur; tasarıma img eklenince görünür.
//   kind 'type':  uydunun kendi tasarımı;  'class': GCAT gövde adından emin değil ya da resim yakın bir uydunun
import { DESIGNS } from './uydu/index.js';

export const TYPES = {
  starlink_v1: { en: 'Starlink v1 / v1.5', tr: 'Starlink v1 / v1.5' },
  starlink_v2: { en: 'Starlink v2 mini', tr: 'Starlink v2 mini' },
  starlink_dtc: { en: 'Starlink v2 mini, direct to cell', tr: 'Starlink v2 mini, doğrudan telefona' },
  oneweb: { en: 'OneWeb', tr: 'OneWeb' },
  iridium_next: { en: 'Iridium NEXT', tr: 'Iridium NEXT' },
  globalstar2: { en: 'Globalstar, second generation', tr: 'Globalstar, ikinci kuşak' },
  bluebird: { en: 'BlueWalker 3 / BlueBird Block 1', tr: 'BlueWalker 3 / BlueBird Block 1' },
  gps: { en: 'GPS Block III', tr: 'GPS Block III' },
  galileo: { en: 'Galileo', tr: 'Galileo' },
  glonass: { en: 'GLONASS-M', tr: 'GLONASS-M' },
  qianfan: { en: 'Qianfan (Thousand Sails) internet satellite', tr: 'Qianfan (Bin Yelken) internet uydusu' },
  sar_dish: { en: 'QPS-SAR radar satellite', tr: 'QPS-SAR radar uydusu' },
  soyuz: { en: 'Soyuz MS', tr: 'Soyuz MS' },
  progress: { en: 'Progress MS', tr: 'Progress MS' },
  shenzhou: { en: 'Shenzhou', tr: 'Shenzhou' },
  tianzhou: { en: 'Tianzhou', tr: 'Tianzhou' },
  dragon: { en: 'Dragon 2', tr: 'Dragon 2' },
  tiangong: { en: 'Tiangong space station, assembled', tr: 'Tiangong uzay istasyonu, birleşik' },
};
// bilinen tasarımlardan resmi bulunmayan (Guowang, Kuiper, Starlink v3, BeiDou-3) ya da çizimi resmine benzemeyenler (Strela-3, ICEYE/StriX, Capella)
// TYPES'ta yoktur: satType onları tanır ama null verir. Doğru çizilince buraya anahtarı ve SEE'ye resmin bağlantısı eklenir.
const EO = (ad, yol) => [`eoPortal, ${ad}`, `https://www.eoportal.org/satellite-missions/${yol}`], RSW = (ad, yol) => [`RussianSpaceWeb, ${ad}`, `https://www.russianspaceweb.com/${yol}.html`], WP = (ad, yol) => [`Wikipedia, ${ad}`, `https://en.wikipedia.org/wiki/${yol}`];
// uydunun gerçeğini gösteren sayfa (3B'nin altındaki notta; çizim buna bakılarak yapıldı demek DEĞİLDİR, karşılaştırmak içindir)
export const SEE = {
  starlink_v1: EO('Starlink', 'starlink'), starlink_v2: EO('Starlink', 'starlink'), starlink_dtc: EO('Starlink', 'starlink'), oneweb: EO('OneWeb', 'oneweb'), iridium_next: EO('Iridium NEXT', 'iridium-next'),
  globalstar2: RSW('Globalstar-2', 'globalstar2'), bluebird: WP('AST SpaceMobile', 'AST_SpaceMobile'), gps: EO('GPS', 'gps'), galileo: EO('Galileo FOC', 'galileo-foc'), glonass: RSW('GLONASS', 'uragan'), sar_dish: EO('QPS-SAR', 'qps-sar'),
  soyuz: RSW('Soyuz MS', 'soyuz-ms'), progress: RSW('Progress MS', 'progress-ms'), shenzhou: WP('Shenzhou', 'Shenzhou_(spacecraft)'), tianzhou: WP('Tianzhou', 'Tianzhou_(spacecraft)'), dragon: WP('Dragon 2', 'SpaceX_Dragon_2'), tiangong: WP('Tiangong', 'Tiangong_space_station'),
};
// burada tanınan tasarımlardan resmine bakılarak çizilen: sayfada lib/uydu/ modelleri gibi "takribi" yazılır, bakılan resim bağlanır
export const IMG = { qianfan: ['Mallama et al. 2024, Fig. 5', 'https://arxiv.org/abs/2409.20432'] };
// gövde ölçülerinin alındığı ya da karşılaştırıldığı belgeler (öbür tiplerde ölçü yalnız GCAT'tan)
export const REFS = {
  starlink_v2: ['Spaceflight Now', 'https://spaceflightnow.com/2023/02/26/spacex-unveils-first-batch-of-larger-upgraded-starlink-satellites/'],
  iridium_next: ['Spaceflight101', 'https://spaceflight101.com/spacecraft/?p=3137'],
  bluebird: ['AST SpaceMobile, SEC 8-K', 'https://www.sec.gov/Archives/edgar/data/0001780312/000119312526216946/asts-ex99_2.htm'],
  gps: ['US Space Force, GPS III fact sheet', 'https://www.losangeles.spaceforce.mil/About-Us/Fact-Sheets/Display/Article/343728/gps-iii/'],
  galileo: ['OHB System, Galileo FOC', 'https://www.ohb-system.de/files/images/mediathek/downloads/190603_OHB-System_Galileo_FOC-Satellites_2019-05.pdf'],
  glonass: ['ESA Navipedia', 'https://gssc.esa.int/navipedia/index.php/GLONASS_Space_Segment'],
  dragon: ['SpaceX', 'https://www.spacex.com/vehicles/dragon'],
};
for (const d of DESIGNS) { if (!d.img) continue; if (TYPES[d.key]) throw new Error(`aynı anahtar iki kez: ${d.key}`); TYPES[d.key] = { en: d.en, tr: d.tr }; if (d.ref) REFS[d.key] = d.ref; }
export const TYPE_KEYS = Object.keys(TYPES);
// tek tek çizilen tasarımlar (lib/uydu/<grup>.js): önce NORAD numarası, sonra ad (varsa gövdeyle birlikte), sonra yalnız gövde
const BY_ID = new Map(), BY_NAME = [], BY_BUS = new Map();
for (const d of DESIGNS) { (d.ids || []).forEach((i) => BY_ID.set(i, d)); if (d.name) BY_NAME.push(d); else (d.bus || []).forEach((b) => BY_BUS.set(b, d)); }
function design(s, bus) {
  const id = +(s.norad || s.id || 0), name = String(s.name || '');
  return BY_ID.get(id) || BY_NAME.find((d) => d.name.test(name) && (!d.bus || d.bus.includes(bus))) || BY_BUS.get(bus) || null;
}

// GCAT gövde adı → tasarım (sondaki "?": GCAT emin değil; model aynı, ama kind 'class')
const BUS = [
  [/^Starlink V3/, 'starlink_v3'], [/^Starlink V2MD/, 'starlink_dtc'], [/^Starlink V2/, 'starlink_v2'], [/^Starlink$/, 'starlink_v1'],
  [/^ARROW$/, 'oneweb', (s) => /^ONEWEB/.test(s.name)], [/^Kuiper$/, 'kuiper'], [/^Qianfan/, 'qianfan', (s) => /^QIANFAN(?! DTC)/i.test(s.name)], [/^Xingwang/, 'guowang'], [/^EliteBus$/, 'iridium_next', (s) => /^IRIDIUM/.test(s.name)],
  [/^BW3/, 'bluebird'], [/^GalileoSat/, 'galileo'], [/^Uragan$/, 'glonass'], [/^BD-3M/, 'beidou'], [/^Strela-3/, 'strela'],
  [/^(ICEYE|StriX)/, 'sar_panel'], [/^QSAT/, 'sar_dish'], [/^(Acadia|Whitney)/, 'capella'],
  [/^7K-S/, 'soyuz'], [/^7K-TGM/, 'progress'], [/^Shenzhou$/, 'shenzhou'], [/^Tianzhou/, 'tianzhou'], [/^Dragon/, 'dragon'], [/^Tianhe/, 'tiangong'],
];
const NAME = [
  [/^GLOBALSTAR/, 'globalstar2', (g) => /trap/i.test(g.shape || '')], [/^(GPS |NAVSTAR)/, 'gps', (g) => /^A2100/.test(g.bus || '')],   // yalnız Block III; eski kuşakların (IIR, IIF) çizimi yok
];
// adıyla tanınan ama GCAT kaydı henüz olmayan yeni uydular (sürüm bilinmiyorsa model verilmez)
const NO_GCAT = [[/^ONEWEB/, 'oneweb'], [/^KUIPER/, 'kuiper'], [/^QIANFAN(?! DTC)/, 'qianfan'], [/^(HULIANWANG|GUOWANG)/, 'guowang'], [/^STARLINK-3\d{4}/, 'starlink_v2']];

// s: { name, derived: { regime }, gcat: { bus, shape, type, mass, length, diameter, span } } → { key, kind, title } | null
export function satType(kayit) {
  const s = kayit && { ...kayit, name: String(kayit.name || '').toUpperCase() };   // adlar büyük harfle tanınır (CelesTrak böyle yazar)
  const out = (key, kind) => (TYPES[key] ? { key, kind, title: TYPES[key], ref: kind === 'type' ? REFS[key] || null : null, img: IMG[key] || null, see: SEE[key] || null, drawn: !!IMG[key], approx: !!IMG[key] } : null), g = s && s.gcat, name = String((s && s.name) || '');
  if (!g) { const h = NO_GCAT.find(([re]) => re.test(name)); return h ? out(h[1], 'type') : null; }
  const raw = String(g.bus || ''), bus = raw.replace(/\?$/, '').trim(), sure = !/\?$/.test(raw);
  if (/^[CD]/.test(g.type || '')) return null;                                   // parça, kapak, enkaz: modeli yok
  if (/^R/.test(g.type || '')) { const d = design(s, bus); if (!d) return null; }
  for (const [re, k, ok] of BUS) if (re.test(bus) && (!ok || ok(s))) return out(k, sure ? 'type' : 'class');
  for (const [re, k, ok] of NAME) if (re.test(name) && (!ok || ok(g))) return out(k, 'type');
  if (/MU/.test(g.type || '')) return null;                                      // istasyona bağlı modül (ISS): tek başına uydu gibi çizilmez
  const ds = design(s, bus); if (!ds || !ds.img) return null;                    // resmi yoksa çizim de yok (genel biçime düşülmez)
  return { ...out(ds.key, (sure || BY_ID.get(+(s.norad || s.id || 0)) === ds) && !ds.approx ? 'type' : 'class'), ref: ds.ref || null, img: ds.img, drawn: true, approx: !!ds.approx };
}
