// NASA modeli olmayan uydular için temsili 3B model seçimi (/sat/[norad]). Modeller tools/uydu_tipleri.py ile Blender'da üretilir
// (web/models/tip/<anahtar>.glb, 'tip' paketi → public/models/tip). Seçim GCAT gövde (bus) adı, biçim, boyut ve kütleyle yapılır; saf işlev (sunucu ve test).
//   kind 'type':  uydunun kendi tasarımı ya da takımyıldızı bilinir (ör. Starlink v2 mini, Galileo); model o tasarımın temsili çizimidir
//   kind 'class': tasarım bilinmez; model yalnız GCAT'taki biçim sınıfını gösterir (ör. "kutu gövde, iki panel")
// Biçimi de bilinmeyen uyduya model verilmez (null): sayfada yalnız yörünge çizimi kalır.
import { DESIGNS } from './uydu/index.js';

export const TYPES = {
  starlink_v1: { en: 'Starlink v1 / v1.5', tr: 'Starlink v1 / v1.5' },
  starlink_v2: { en: 'Starlink v2 mini', tr: 'Starlink v2 mini' },
  starlink_dtc: { en: 'Starlink v2 mini, direct to cell', tr: 'Starlink v2 mini, doğrudan telefona' },
  starlink_v3: { en: 'Starlink v3', tr: 'Starlink v3' },
  oneweb: { en: 'OneWeb', tr: 'OneWeb' },
  kuiper: { en: 'Amazon Kuiper (Leo)', tr: 'Amazon Kuiper (Leo)' },
  qianfan: { en: 'Qianfan', tr: 'Qianfan' },
  guowang: { en: 'Xingwang (Guowang)', tr: 'Xingwang (Guowang)' },
  iridium_next: { en: 'Iridium NEXT', tr: 'Iridium NEXT' },
  globalstar2: { en: 'Globalstar, second generation', tr: 'Globalstar, ikinci kuşak' },
  bluebird: { en: 'BlueWalker 3 / BlueBird Block 1', tr: 'BlueWalker 3 / BlueBird Block 1' },
  gps: { en: 'GPS (drawn as Block III)', tr: 'GPS (Block III olarak çizildi)' },
  galileo: { en: 'Galileo', tr: 'Galileo' },
  glonass: { en: 'GLONASS-M', tr: 'GLONASS-M' },
  beidou: { en: 'BeiDou-3 (medium orbit)', tr: 'BeiDou-3 (orta yörünge)' },
  strela: { en: 'Strela-3 / Gonets-M', tr: 'Strela-3 / Gonets-M' },
  sar_panel: { en: 'Small radar satellite, flat antenna', tr: 'Düz antenli küçük radar uydusu' },
  sar_dish: { en: 'Small radar satellite, dish antenna', tr: 'Çanak antenli küçük radar uydusu' },
  soyuz: { en: 'Soyuz MS', tr: 'Soyuz MS' },
  progress: { en: 'Progress MS', tr: 'Progress MS' },
  shenzhou: { en: 'Shenzhou', tr: 'Shenzhou' },
  tianzhou: { en: 'Tianzhou', tr: 'Tianzhou' },
  dragon: { en: 'Dragon 2', tr: 'Dragon 2' },
  tiangong: { en: 'Tiangong space station, assembled', tr: 'Tiangong uzay istasyonu, birleşik' },
  cubesat_1u: { en: '1U CubeSat', tr: '1U küpsat' },
  cubesat_2u: { en: '2U CubeSat', tr: '2U küpsat' },
  cubesat_3u: { en: '3U CubeSat', tr: '3U küpsat' },
  cubesat_3u_p: { en: '3U CubeSat with panels', tr: 'Panelli 3U küpsat' },
  cubesat_6u: { en: '6U CubeSat', tr: '6U küpsat' },
  cubesat_6u_p: { en: '6U CubeSat with panels', tr: 'Panelli 6U küpsat' },
  cubesat_12u: { en: '8U to 12U CubeSat', tr: '8U–12U küpsat' },
  cubesat_12u_p: { en: '8U to 12U CubeSat with panels', tr: 'Panelli 8U–12U küpsat' },
  cubesat_16u: { en: '16U CubeSat', tr: '16U küpsat' },
  cubesat_16u_p: { en: '16U CubeSat with panels', tr: 'Panelli 16U küpsat' },
  geo_comsat: { en: 'Geostationary communications satellite', tr: 'Yer eşzamanlı haberleşme uydusu' },
  geo_mesh: { en: 'Geostationary satellite with a large mesh antenna', tr: 'Büyük ağ antenli yer eşzamanlı uydu' },
  spinner: { en: 'Cylindrical body without panels', tr: 'Panelsiz silindir gövde' },
  smallsat: { en: 'Box body without deployed panels', tr: 'Açılır paneli olmayan kutu gövde' },
  smallsat_p1: { en: 'Small satellite, one panel', tr: 'Tek panelli küçük uydu' },
  smallsat_p2: { en: 'Small satellite, two panels', tr: 'İki panelli küçük uydu' },
  smallsat_p4: { en: 'Small satellite, four panels', tr: 'Dört panelli küçük uydu' },
  bus_p1: { en: 'Box body, one panel', tr: 'Kutu gövde, tek panel' },
  bus_p2: { en: 'Box body, two panels', tr: 'Kutu gövde, iki panel' },
  bus_dish: { en: 'Box body, two panels and a dish', tr: 'Kutu gövde, iki panel ve çanak' },
  hex_p3: { en: 'Six-sided body, three panels', tr: 'Altıgen gövde, üç panel' },
  cyl_p2: { en: 'Cylindrical body, two panels', tr: 'Silindir gövde, iki panel' },
  cyl_ant: { en: 'Cylindrical body covered in solar cells', tr: 'Güneş hücresi kaplı silindir gövde' },
  kalibrasyon: { en: 'Passive sphere', tr: 'Edilgen küre' },
  yelken: { en: 'Small satellite with a sail', tr: 'Yelkenli küçük uydu' },
  roket_kademesi: { en: 'Rocket upper stage', tr: 'Roket üst kademesi' },
};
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
for (const d of DESIGNS) { if (TYPES[d.key]) throw new Error(`aynı anahtar iki kez: ${d.key}`); TYPES[d.key] = { en: d.en, tr: d.tr }; if (d.ref) REFS[d.key] = d.ref; }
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
  [/^ARROW$/, 'oneweb', (s) => /^ONEWEB/.test(s.name)], [/^Kuiper$/, 'kuiper'], [/^Qianfan/, 'qianfan'], [/^Xingwang/, 'guowang'], [/^EliteBus$/, 'iridium_next', (s) => /^IRIDIUM/.test(s.name)],
  [/^BW3/, 'bluebird'], [/^GalileoSat/, 'galileo'], [/^Uragan$/, 'glonass'], [/^BD-3M/, 'beidou'], [/^Strela-3/, 'strela'],
  [/^(ICEYE|StriX)/, 'sar_panel'], [/^(Acadia|QSAT|Whitney)/, 'sar_dish'],
  [/^7K-S/, 'soyuz'], [/^7K-TGM/, 'progress'], [/^Shenzhou$/, 'shenzhou'], [/^Tianzhou/, 'tianzhou'], [/^Dragon/, 'dragon'], [/^Tianhe/, 'tiangong'],
];
const NAME = [
  [/^GLOBALSTAR/, 'globalstar2', (g) => /trap/i.test(g.shape || '')], [/^(GPS |NAVSTAR)/, 'gps'],
];
// adıyla tanınan ama GCAT kaydı henüz olmayan yeni uydular (sürüm bilinmiyorsa model verilmez)
const NO_GCAT = [[/^ONEWEB/, 'oneweb'], [/^KUIPER/, 'kuiper'], [/^QIANFAN/, 'qianfan'], [/^(HULIANWANG|GUOWANG)/, 'guowang'], [/^STARLINK-3\d{4}/, 'starlink_v2']];

// "Box + 2 Pan + Dish" → { body, pan, dish, sail, ant }
export function parseShape(shape) {
  const q = String(shape || '').toLowerCase().replace(/[?]/g, ' ').trim(); if (!q) return null;
  const m = /(\d+)?\s*(?:cruci\s*)?(?:pan(?:el)?s?|wings)\b/.exec(q), body = /spher|polyh|star/.test(q) && !/cyl|box|\+/.test(q) ? 'sphere' : /hex|oct|hept|pent|\bpoly/.test(q) && !/box/.test(q) ? 'prism' : /cyl|cone|disk/.test(q) && !/box/.test(q) ? 'cyl' : /box|cube|trap|prism|truss|plate|pyramid/.test(q) ? 'box' : null;
  return body ? { body, pan: m ? (m[1] ? +m[1] : /panels|wings/.test(m[0]) ? 2 : 1) : 0, dish: /di?sh/.test(q), sail: /sail/.test(q), ant: /ant/.test(q) } : null;
}
// s: { name, derived: { regime }, gcat: { bus, shape, type, mass, length, diameter, span } } → { key, kind, title } | null
export function satType(s) {
  const out = (key, kind) => ({ key, kind, title: TYPES[key], ref: kind === 'type' ? REFS[key] || null : null, img: null, drawn: false }), g = s && s.gcat, name = String((s && s.name) || '');
  if (!g) { const h = NO_GCAT.find(([re]) => re.test(name)); return h ? out(h[1], 'type') : null; }
  const raw = String(g.bus || ''), bus = raw.replace(/\?$/, '').trim(), sure = !/\?$/.test(raw);
  if (/^[CD]/.test(g.type || '')) return null;                                   // parça, kapak, enkaz: modeli yok
  if (/^R/.test(g.type || '')) { const d = design(s, bus); if (!d) return out('roket_kademesi', 'class'); }
  for (const [re, k, ok] of BUS) if (re.test(bus) && (!ok || ok(s))) return out(k, sure ? 'type' : 'class');
  for (const [re, k, ok] of NAME) if (re.test(name) && (!ok || ok(g))) return out(k, 'type');
  if (/MU/.test(g.type || '')) return null;                                      // istasyona bağlı modül (ISS): tek başına uydu gibi çizilmez
  const ds = design(s, bus); if (ds) return { ...out(ds.key, (sure || BY_ID.get(+(s.norad || s.id || 0)) === ds) && !ds.approx ? 'type' : 'class'), ref: ds.ref || null, img: ds.img || null, drawn: true, approx: !!ds.approx };
  if (/^BB Block/.test(bus)) return out('bluebird', 'class');                      // Block 2 yaklaşık üç kat büyük dizi: aynı biçim, başka tasarım
  const sh = parseShape(g.shape), cu = /^Cubesat\s+([\d.]+)U/i.exec(bus);
  if (sh && sh.sail) return out('yelken', 'class');
  if (cu) {
    const u = +cu[1], p = sh && sh.pan ? '_p' : '';
    return out(u < 1.5 ? 'cubesat_1u' : u < 2.5 ? 'cubesat_2u' : u < 5 ? `cubesat_3u${p}` : u < 7 ? `cubesat_6u${p}` : u < 14 ? `cubesat_12u${p}` : `cubesat_16u${p}`, 'class');
  }
  if (!sh) return null;
  const size = Math.max(g.length || 0, g.diameter || 0), small = g.mass != null && g.mass > 0 ? g.mass < 350 : size < 1.3, geo = s.derived && s.derived.regime === 'GEO';
  if (sh.body === 'sphere') return out('kalibrasyon', 'class');
  if (sh.body !== 'box') {
    if (sh.pan >= 3 && sh.body === 'prism') return out('hex_p3', 'class');
    if (sh.pan) return out('cyl_p2', 'class');
    return out(geo || size > 1.8 ? 'spinner' : 'cyl_ant', 'class');
  }
  if (geo && !small && sh.pan >= 2) return out(sh.dish && g.mass > 5000 ? 'geo_mesh' : 'geo_comsat', 'class');
  if (small) return out(sh.pan === 0 ? 'smallsat' : sh.pan === 1 ? 'smallsat_p1' : sh.pan === 2 ? 'smallsat_p2' : 'smallsat_p4', 'class');
  if (sh.pan === 0) return out('smallsat', 'class');
  return out(sh.pan === 1 ? 'bus_p1' : sh.dish ? 'bus_dish' : 'bus_p2', 'class');
}
