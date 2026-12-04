// lookstar19 gezegenler: 8 gezegen, Ay ve Plüton — fiziksel ve yörünge verisi ile o cisme giden bütün uzay araçları.
//   Fizik: JPL SSD "Planetary Physical Parameters" (ssd.jpl.nasa.gov/planets/phys_par.html; gezegen ve cüce gezegen tabloları)
//   Yörünge: JPL "Approximate Positions of the Planets" Tablo 1 (J2000, 1800–2050); Plüton: JPL SBDB (134340); Ay: Horizons 301
//   Eksen eğikliği, ortalama sıcaklık, atmosfer basıncı: JPL Horizons gövde başlıkları; uydu sayısı: JPL "Planetary Satellite
//   Discovery Circumstances" (IAU'nun tanıdıkları)
//   Görevler: GCAT (J. McDowell, CC BY 4.0) "lprcat" (başka bir cismin etki alanına giren her nesnenin olayları: yakın geçiş, yörüngeye
//   giriş, ayrılma, iniş, çarpma…) ve "landercat" (iniş ve çarpmalar: tür, sonuç, yer, yüzeyde çalışma süresi)
// Kullanım (depo kökünden): node site/scripts/gezegenler.mjs [--yerel klasör] [--rapor rapor.md]
//   --yerel: phys.html, approx.html, h199…h899/h999/h301.txt, disc.html, pluto.json, lprcat.tsv, landercat.tsv, orgs.tsv o klasörden okunur
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTsv, gcatDate } from '../lib/sat.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'site/data/planets.json');
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), YEREL = arg('--yerel'), RAPOR = arg('--rapor');
const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };
const JPL_UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; https://lookstar19.org; Muzaffer Mert <info@lookstar19.org>)' };   // JPL: kimlik ve iletişim
const isJpl = (url) => /^https:\/\/[^/]*\.jpl\.nasa\.gov\//.test(url);
const JPL = 'https://ssd.jpl.nasa.gov', GCAT = 'https://planet4589.org/space/gcat/tsv';
async function get(url, local) {
  if (YEREL) return fs.readFileSync(path.join(YEREL, local), 'utf8');
  for (let k = 1; ; k++) {
    try { const r = await fetch(url, { headers: isJpl(url) ? JPL_UA : UA, signal: AbortSignal.timeout(120_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.text(); }
    catch (e) { if (k >= 3) throw new Error(`${url}: ${e.message}`); await new Promise((res) => setTimeout(res, 3000 * k)); }
  }
}
const txt = (v) => { const s = String(v ?? '').trim(); return s && s !== '-' ? s : null; };
const plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&times;/g, '×').replace(/&plusmn;/g, '±').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ');

// cisimler: anahtar (kaynaklardaki ad), adres, Horizons kimliği, GCAT dünya adı
const BODIES = [
  { key: 'Mercury', slug: 'mercury', hz: 199, world: 'Mercury' }, { key: 'Venus', slug: 'venus', hz: 299, world: 'Venus' },
  { key: 'Earth', slug: 'earth', hz: 399, world: null }, { key: 'Moon', slug: 'moon', hz: 301, world: 'Luna' },
  { key: 'Mars', slug: 'mars', hz: 499, world: 'Mars' }, { key: 'Jupiter', slug: 'jupiter', hz: 599, world: 'Jupiter' },
  { key: 'Saturn', slug: 'saturn', hz: 699, world: 'Saturn' }, { key: 'Uranus', slug: 'uranus', hz: 799, world: 'Uranus' },
  { key: 'Neptune', slug: 'neptune', hz: 899, world: 'Neptune' }, { key: 'Pluto', slug: 'pluto', hz: 999, world: 'Pluto' },
];
// GCAT birlikte, JPL sırayla (aynı anda tek istek)
const gcatP = Promise.all([get(`${GCAT}/cat/lprcat.tsv`, 'lprcat.tsv'), get(`${GCAT}/cat/landercat.tsv`, 'landercat.tsv'), get(`${GCAT}/tables/orgs.tsv`, 'orgs.tsv')]);
const jplT = [];
for (const [u, f] of [[`${JPL}/planets/phys_par.html`, 'phys.html'], [`${JPL}/planets/approx_pos.html`, 'approx.html'], [`${JPL}/sats/discovery.html`, 'disc.html'], [`${JPL}/sats/phys_par/`, 'sphys.html'],
  [`${JPL}/sats/elem/`, 'selem.html'], ['https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=134340&full-prec=1', 'pluto.json'],
  ...BODIES.map((b) => [`${JPL}/api/horizons.api?format=text&COMMAND=%27${b.hz}%27&MAKE_EPHEM=NO&OBJ_DATA=YES`, `h${b.hz}.txt`])]) jplT.push(await get(u, f));
const [physH, approxH, discH, sphysH, selemH, plutoJ, ...hz] = jplT, [lprT, landT, orgT] = await gcatP;
const HZ = Object.fromEntries(BODIES.map((b, k) => [b.key, hz[k]]));

// 1) fiziksel tablo: adın ardından 10 değer (± belirsizlikler atlanır): ekv. yarıçap, ort. yarıçap, kütle, yoğunluk, dönme (g; eksi = ters),
//    yörünge dönemi (y), V(1,0), albedo, ekv. çekim (m/s²), kaçış hızı (km/s). Gezegen tablosunda kütle ×10^24 kg, cüce tabloda ×10^18 kg
const phys = plain(physH), dwarfAt = phys.indexOf('Dwarf Planet');
function physRow(name, dwarf) {
  const from = phys.indexOf(` ${name} `, dwarf ? dwarfAt : 0); if (from < 0) return null;
  const seg = phys.slice(from + name.length + 2, from + 600), vals = [];
  for (const m of seg.matchAll(/(±)?\s?(-?\d+(?:\.\d+)?)/g)) { if (!m[1]) vals.push(+m[2]); if (vals.length === 10) break; }
  if (vals.length < 10) return null;
  const [rEq, r, mass, rho, rot, per, , alb, g, vesc] = vals;
  return { rEq, r, mass: mass * (dwarf ? 1e18 : 1e24), rho, rot, perY: per, albedo: alb, g, vesc };
}
// 2) Kepler elemanları (Tablo 1): ilk satır değerler, ikinci satır yüzyıllık değişimleri. el: a (au), e, I, L, ϖ, Ω (derece); rt: aynıları / yüzyıl
//    (J2000'den Julian yüzyılı). /planets'teki bugünkü konumlar bunlardan (lib/orbits.js); 1800–2050 arası geçerli
const approx = plain(approxH), t1 = approx.slice(approx.indexOf('Table 1'));
function kepler(name) {
  const i = t1.indexOf(` ${name === 'Earth' ? 'EM Bary' : name} `); if (i < 0) return null;
  const v = [...t1.slice(i, i + 320).matchAll(/-?\d+\.\d+/g)].map((m) => +m[0]).slice(0, 12);
  if (v.length < 12) throw new Error(`${name}: Tablo 1'de 12 sayı yok`);
  return { a: v[0], e: v[1], i: v[2], el: v.slice(0, 6), rt: v.slice(6, 12) };
}
// 3) Horizons: eksen eğikliği (° ya da ′), ortalama ya da 1 bar sıcaklığı (K), atmosfer basıncı (bar)
function horizons(t) {
  const ob = /Obliquity to orbit[^=]*=\s*([\d.]+)\s*(deg|')?/i.exec(t);
  const tm = /Mean (?:surface )?temp(?:erature)?[^=]*=\s*([\d.]+)/i.exec(t) || /Atmos\. temp\. \(1 bar\)\s*=\s*([\d.]+)/i.exec(t);
  const pr = /Atmos\. pressure \(bar\)\s*=\s*([\d.]+)/i.exec(t);
  return { obliquity: ob ? (ob[2] === "'" ? +ob[1] / 60 : +ob[1]) : null, temp: tm ? +tm[1] : null, tempAt1bar: !!(tm && /1 bar/.test(tm[0])), pressure: pr ? +pr[1] : null };
}
// 4) uydu sayısı (IAU'nun tanıdıkları; JPL)
const disc = plain(discH), moons = (name) => { const m = new RegExp(`${name}: (\\d+) I `).exec(disc); return m ? +m[1] : 0; };

// 5) görevler (GCAT): lprcat olayları ve landercat inişleri, fırlatmaya (Launch_Tag) göre
const orgs = new Map(parseTsv(orgT).map((r) => [r.Code, r])), orgName = (codes) => (txt(codes) || '').split('/').map((c) => { const o = orgs.get(c.trim().replace(/\?$/, '')); return o ? txt(o.ShortEName) || txt(o.ShortName) || c : c; }).filter(Boolean);
const lpr = parseTsv(lprT), land = parseTsv(landT);
const iso = (s) => { const d = gcatDate(s); return d ? d.iso : null; };
const STAGE_OK = new Set(['L', 'LC']);
// GCAT sayıları: yükseklikler km ("-", "Inf" ya da boş → null; eksi uzak nokta = hiperbolik yörünge)
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[?~]/g, '')); return Number.isFinite(n) ? n : null; };
const km = (v) => (/inf/i.test(String(v)) ? null : num(v));
// cisimdeki en yakın geçiş (EN: tek geçiş, yakın nokta yüksekliği) ve ana aracın yörüngesi (O/EO/OX evreleri; son kapalı yörünge)
function encounter(events, main) {
  const fly = events.filter((e) => e.s === 'EN' && e.peri != null), close = fly.length ? Math.min(...fly.map((e) => e.peri)) : null;
  const closed = (e) => /^(O|EO|OX)$/.test(e.s) && e.apo > 0, o = events.filter((e) => e.who === main && closed(e)).pop() || events.filter(closed).pop();   // son kayıtlı (bilim) yörünge
  return { close, orb: o ? { peri: o.peri, apo: o.apo, inc: o.inc } : null };
}
// fırlatmanın parçaları aynı uluslararası tanıtıcı tabanını taşır: '2020-052A' → '2020-052'; eski biçim '1962 A RHO 1' → '1962 A RHO' (sondaki parça no.)
const pieceBase = (p) => { const s = String(p || '').trim(), m = /^\d{4}-\d{3}/.exec(s); if (m) return m[0]; const t = s.split(/\s+/); if (t.length > 2 && /^\d+$/.test(t[t.length - 1])) t.pop(); return t.join(' ') || null; };
// GCAT'in kısaltmaları görünür ad olarak: Deep Impact'in geçiş aracı "DIF"
const ALIAS_NAME = { DIF: 'Deep Impact' };
function missionsFor(world, byMass = false) {   // byMass: ana araç en ağır parça (küçük cisimlerde iniş aracı ve küp uydular küçük)
  if (!world) return [];
  const byTag = new Map(), ownerOf = new Map();
  for (const r of lpr) {
    if (txt(r.Primary) !== world || !/^P/.test(String(r.Type || '').trim())) continue;
    const tag = pieceBase(r.Piece) || txt(r.JCAT), m = byTag.get(tag) || { tag, launch: iso(r.LDate), parts: new Map(), events: [], landings: [] };
    const sub = String(r.Type || '').trim()[1] === 'X', name = txt(r.Name);
    if (!m.parts.has(name)) m.parts.set(name, { name, sub, jcat: txt(r.JCAT), piece: txt(r.Piece), mass: num(r.Mass) || 0 });
    const d = iso(r.SDate); if (d) m.events.push({ d, s: txt(r.Status), who: name, end: iso(r.DDate), peri: km(r.Perigee), apo: km(r.Apogee), inc: num(r.Inc) });
    ownerOf.set(tag, ownerOf.get(tag) || txt(r.Owner)); byTag.set(tag, m);
  }
  for (const l of land) {
    if (txt(l.World) !== world) continue;
    const jc = txt(l.JCAT), base = pieceBase(l.Piece), m = byTag.get(base) || [...byTag.values()].find((x) => [...x.parts.values()].some((p) => p.jcat === jc));
    const rec = { name: txt(l.Name), type: txt(l.LType), status: txt(l.Status), landed: iso(l.LandDate), off: iso(l.OffDate), dur: +l.Dur || null, site: txt(l.LSite), lat: +l.Lat, lon: +l.Lon, note: txt(l.Comment) };
    if (m) m.landings.push(rec);
    else if (!/^(C|R|AV)$/.test(rec.type || '')) { const tag = base || `L:${jc}`; byTag.set(tag, { tag, launch: iso(l.LaunchDate), parts: new Map([[rec.name, { name: rec.name, sub: false, jcat: jc }]]), events: [], landings: [rec] }); ownerOf.set(tag, txt(l.Owner)); }
  }
  // not: Ay'dan kalkan yükselme araçları (Chang'e-5/6 Shangsheng Qi) farklı tanıtıcı taşır; ayrı görev olarak listelenmez
  return [...byTag.values()].map((m) => {
    const S = new Set(m.events.map((e) => e.s)), parts = [...m.parts.values()];
    // ana araç (puanla): iniş aracı +3, yörüngeye giren +2, ana yük +1; iniş kapsülü, ısı kalkanı, seyir kademesi ve eşlikçi küp uydu −5
    // iniş aracı yalnız başarılıysa öne çıkar (Mars Express + düşen Beagle 2: görevin adı Mars Express)
    const landerN = new Set(m.landings.filter((x) => /^(L|LA|LP|LI|LR|RO)$/.test(x.type || '') && STAGE_OK.has(x.status)).map((x) => x.name)), orbN = new Set(m.events.filter((e) => e.s === 'O' || e.s === 'OI').map((e) => e.who));
    const score = (p) => (landerN.has(p.name) ? 3 : 0) + (orbN.has(p.name) ? 2 : 0) + (p.sub ? 0 : 1) - (/^(SA |Spuskaemiy|Teplozashch|MarCO)|Capsule|Cruise|Stage|cap$|Aft Cover|despin|Deceleration/i.test(p.name) ? 5 : 0);
    const main = [...parts].sort((a, b) => (byMass ? b.mass - a.mass : 0) || score(b) - score(a))[0];
    const L = m.landings.filter((x) => !/^R$/.test(x.type || '') && x.type !== 'C' && x.type !== 'AV');   // roket kademeleri ve kargo ayrı
    const kinds = [];                                                                                    // ne oldu (GCAT olaylarından)
    if (S.has('O') || S.has('OI') || m.events.some((e) => e.s === 'EO' && e.apo > 0)) kinds.push('orbit');   // EO + kapalı yörünge: bir süre dolandı, sonra ayrıldı (Rosetta 67P'de)
    if (L.some((x) => STAGE_OK.has(x.status) && /^(RO|LR)$/.test(x.type))) kinds.push('rover');
    if (L.some((x) => STAGE_OK.has(x.status) && !/^(RO|LR|AX|P|I|O|LO)$/.test(x.type))) kinds.push('landed');
    // GCAT'te "I" ve "R" (yok oldu) hem hedefli çarpmayı hem inişte düşmeyi kapsar: aracın türüne göre ayrılır
    const LANDER = /^(L|LA|LP|LI|LR|RO)$/, gone = (x) => x.status && /^[IR]/.test(x.status), orbited = kinds.includes('orbit');
    if (L.some((x) => gone(x) && (x.type === 'I' || (/^(O|LO)$/.test(x.type || '') && orbited)))) kinds.push('impact');            // hedefli ya da görev sonu çarpması
    if (L.some((x) => /^(P|AX)$/.test(x.type || '') && x.status !== 'F')) kinds.push('probe');
    if (L.some((x) => gone(x) && LANDER.test(x.type || ''))) kinds.push('landFail');                                                  // vardı, inişte düştü
    if (L.some((x) => gone(x) && x.type === 'O') && !orbited) kinds.push('lost');                                                     // yörüngeye giremeden yok oldu
    if (L.some((x) => x.status && x.status[0] === 'O')) kinds.push('missed');                                                         // yanından geçti, inemedi/çarpamadı
    if (!kinds.length && L.length && L.every((x) => x.status && x.status[0] === 'F')) kinds.push('failed');                          // hedefin yakınına ulaşamadı
    if (!kinds.length && (S.has('R') || S.has('D'))) kinds.push('lost');
    if (!kinds.length) kinds.push('flyby');
    const ev = m.events.sort((a, b) => (a.d < b.d ? -1 : 1)), arrive = ev.length ? ev[0].d : (m.landings[0] && m.landings[0].landed) || null;
    const inOrbit = m.events.some((e) => e.s === 'O' && !e.end);
    return {
      tag: m.tag, tags: [m.tag], name: (ALIAS_NAME[main.name] || main.name).replace(/^AMS /, ''),   // AMS: Sovyet "otomatik istasyon" öneki
      ...encounter(m.events, main.name),
      parts: [...m.parts.values()].filter((p) => p.name !== main.name).map((p) => p.name).slice(0, 12), owner: orgName(ownerOf.get(m.tag)), launch: m.launch, arrive, kinds, inOrbit,
      // parçalar (ısı kalkanı, roket kademesi) sayfada kullanılmaz; atılır ki 12 sınırı ana aracı kesmesin
      landings: m.landings.filter((x) => !/^(C|R)$/.test(x.type || '')).map(({ lat, lon, ...x }) => ({ ...x, lat: Number.isFinite(lat) ? lat : null, lon: Number.isFinite(lon) ? lon : null })).slice(0, 12),
    };
  }).filter((m) => m.launch && !/Shangsheng Qi|ascent stage/i.test(m.name)).reduce((acc, m) => {
    const o = acc.find((x) => x.name === m.name);                     // aynı adlı ikinci grup (Ay'dan kalkış: yeni tanıtıcı) birincisine katılır
    if (!o) return [...acc, m];
    o.parts = [...new Set([...o.parts, ...m.parts])]; o.tags = [...o.tags, m.tag]; o.landings = [...o.landings, ...m.landings].slice(0, 12); o.inOrbit = o.inOrbit || m.inOrbit;
    return acc;
  }, []).sort((a, b) => (a.launch < b.launch ? -1 : a.launch > b.launch ? 1 : 0));
}


// 6) doğal uydular (JPL SSD): ortalama yörünge elemanları (sats/elem; Laplace düzlemi > ekvator > ekliptik), fiziksel parametreler
//    (sats/phys_par: GM, ortalama yarıçap, yoğunluk; 46 uydu) ve keşif bilgisi (sats/discovery: IAU numarası, geçici adı, yıl, keşfeden)
const cellsOf = (row) => [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => plain(m[1]).trim());
const rowsOf = (h, k = 0) => { const t = [...h.matchAll(/<table[\s\S]*?<\/table>/g)][k]; return t ? [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/g)].map((m) => cellsOf(m[0])) : []; };
const first = (c) => { const m = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/i.exec(c || ''); return m ? +m[0] : null; };
const FRAME = { Laplace: 3, equatorial: 2, ecliptic: 1 }, ELEM = new Map();
// eşleştirme anahtarı: büyük harf + rakam (S2020_S_44 = S/2020 S 44 = S/2020 S44); JPL eleman tablosundaki iki yazım hatası düzeltilir
const ALIAS = { Magaclite: 'Megaclite', Philophrosyn: 'Philophrosyne' }, canon = (n) => String(ALIAS[n] || n).toUpperCase().replace(/[^A-Z0-9]/g, '');
const pretty = (n) => String(ALIAS[n] || n).replace(/^S(\d{4})_([A-Z])_?(\d+)$/, 'S/$1 $2 $3').replace(/^S\/(\d{4}) ([A-Z])(\d+)$/, 'S/$1 $2 $3');
for (const c of rowsOf(selemH).slice(1)) {
  if (c.length < 15 || !c[2]) continue;
  const key = `${c[1]}|${canon(c[2])}`, o = ELEM.get(key);
  if (o && FRAME[o.frame] >= (FRAME[c[5]] || 0)) continue;
  ELEM.set(key, { planet: c[1], name: pretty(c[2]), code: +c[3] || null, frame: c[5], a: first(c[7]), e: first(c[8]), i: first(c[11]), P: first(c[13]) });
}
const SPHYS = new Map(rowsOf(sphysH).slice(1).filter((c) => c.length >= 6 && c[1]).map((c) => [`${c[0]}|${canon(c[1])}`, { gm: first(c[3]), r: first(c[4]), rho: first(c[5]) }]));
const DISC = new Map(); { let planet = null;
  for (const c of rowsOf(discH)) {
    const h = /Satellites of (?:Dwarf Planet )?(\w+)/.exec(c[0] || ''); if (h) { planet = h[1]; continue; }
    if (!planet || c.length < 5 || !(c[1] || c[2])) continue;
    const rec = { n: c[0] || null, name: c[1] || null, des: c[2] ? pretty(c[2].split('=')[0].trim()) : null, year: +(/\d{4}/.exec(c[3] || '') || [])[0] || null, by: c[4] || null };
    for (const nm of [c[1], ...(c[2] || '').split('=')].map((x) => x && x.trim()).filter(Boolean)) DISC.set(`${planet}|${canon(nm)}`, rec);
  } }
// büyük uydular: kendi sayfası olanlar (doku ya da şekil modeli lib/planets.js'te); GCAT'te görev olayları bu adlarla
const MAJOR = { Mars: ['Phobos', 'Deimos'], Jupiter: ['Io', 'Europa', 'Ganymede', 'Callisto'], Saturn: ['Mimas', 'Enceladus', 'Tethys', 'Dione', 'Rhea', 'Titan', 'Hyperion', 'Iapetus'],
  Uranus: ['Miranda', 'Ariel', 'Umbriel', 'Titania', 'Oberon'], Neptune: ['Triton', 'Proteus'], Pluto: ['Charon'] };
const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function moonsOf(planet) {
  const list = [...ELEM.values()].filter((m) => m.planet === planet).map((m) => {
    const d = DISC.get(`${planet}|${canon(m.name)}`) || {}, ph = SPHYS.get(`${planet}|${canon(m.name)}`) || {};
    const major = (MAJOR[planet] || []).includes(d.name || m.name);
    const name = d.name || m.name;
    return { name, slug: major ? slugOf(name) : null, n: d.n || null, des: d.des && d.des !== name ? d.des : null, year: d.year || null, by: d.by || null,
      a: m.a, e: m.e, i: m.i, P: m.P, frame: m.frame, r: ph.r ?? null, gm: ph.gm ?? null, rho: ph.rho ?? null, missions: major ? missionsFor(name) : undefined };
  });
  return list.sort((x, y) => x.a - y.a);
}

const pj = JSON.parse(plutoJ), pel = Object.fromEntries(pj.orbit.elements.map((e) => [e.name, +e.value]));
const out = BODIES.map((b) => {
  const H = horizons(HZ[b.key]);
  let P = b.key === 'Moon' ? null : physRow(b.key, b.key === 'Pluto'), O = b.key === 'Pluto' ? { a: pel.a, e: pel.e, i: pel.i } : b.key === 'Moon' ? null : kepler(b.key);
  if (b.key === 'Moon') {                                                                     // Ay: Horizons 301
    const t = HZ.Moon, n = (re) => { const m = re.exec(t); return m ? +m[1] : null; };
    const r = n(/Radius \(IAU\), km\s*=\s*([\d.]+)/), gm = n(/GM, km\^3\/s\^2\s*=\s*([\d.]+)/);
    P = { rEq: r, r, mass: n(/Mass, x10\^22 kg\s*=\s*([\d.]+)/) * 1e22, rho: n(/Density, g\/cm\^3\s*=\s*([\d.]+)/), rot: n(/Orbit period\s*=\s*([\d.]+)/), perY: n(/Orbit period\s*=\s*([\d.]+)/) / 365.25,
      albedo: n(/Geometric Albedo\s*=\s*([\d.]+)/), g: n(/Surface accel\., m\/s\^2\s*=\s*([\d.]+)/), vesc: gm && r ? +Math.sqrt((2 * gm) / r).toFixed(2) : null, vescDerived: true };
    O = { aKm: n(/Semi-major axis, a\s*=\s*([\d.]+)/), e: n(/Eccentricity\s*=\s*([\d.]+)/), i: n(/Inclination\s*=\s*([\d.]+)/), around: 'Earth' };
  }
  return { slug: b.slug, key: b.key, horizons: b.hz, phys: P, orbit: O, ...H, moons: b.key === 'Moon' || b.key === 'Earth' ? (b.key === 'Earth' ? 1 : 0) : moons(b.key), moonList: b.key === 'Moon' || b.key === 'Earth' ? [] : moonsOf(b.key), missions: missionsFor(b.world) };
});


// 6b) küçük cisimler: GCAT'te kendi etki alanına uzay aracı giren asteroit, kuyruklu yıldız ve Kuiper kuşağı cisimleri. Fizik ve yörünge JPL SBDB'den
//     (çap, dönme, GM, a/e/i, sınıf); SBDB çap vermiyorsa H'den tahmin (yansıtma 0,14; işaretli). ast: sitedeki asteroit kaydı (şekil modeli),
//     shape: başka şekil modeli (NASA Eyes; gok paketi). GCAT dünya adları olduğu gibi (67P "67P/" diye kısaltılmış)
const SMALL = [
  { slug: 'ceres', world: 'Ceres', sstr: '1', ast: 'ceres' }, { slug: 'vesta', world: 'Vesta', sstr: '4', ast: 'vesta' },
  { slug: 'lutetia', world: 'Lutetia', sstr: '21', ast: 'lutetia' }, { slug: 'ida', world: '(243) Ida', sstr: '243' },
  { slug: 'mathilde', world: 'Mathilde', sstr: '253' }, { slug: 'eros', world: 'Eros', sstr: '433', ast: 'eros' },
  { slug: 'gaspra', world: '(951) Gaspra', sstr: '951', ast: 'gaspra' }, { slug: 'steins', world: 'Steins', sstr: '2867', ast: 'steins' },
  { slug: 'toutatis', world: 'Toutatis', sstr: '4179', ast: 'toutatis' }, { slug: 'braille', world: 'Braille', sstr: '9969' },
  { slug: 'itokawa', world: 'Itokawa', sstr: '25143', ast: 'itokawa' }, { slug: 'didymos', world: 'Didymos', sstr: '65803', ast: 'didymos' },
  { slug: 'bennu', world: 'Bennu', sstr: '101955', ast: 'bennu' }, { slug: 'ryugu', world: 'Ryugu', sstr: '162173', ast: 'ryugu' },
  { slug: 'arrokoth', world: 'Arrokoth', sstr: '486958', shape: 'arrokoth.glb' }, { slug: '67p', world: '67P/', sstr: '67P', shape: '67p.glb' },
  { slug: 'tempel-1', world: '9P/Tempel 1', sstr: '9P', shape: 'tempel1.glb' }, { slug: 'wild-2', world: '81P/Wild 2', sstr: '81P' },
];
async function sbdb(sstr) {
  if (YEREL && fs.existsSync(path.join(YEREL, `sbdb_${sstr}.json`))) return JSON.parse(fs.readFileSync(path.join(YEREL, `sbdb_${sstr}.json`), 'utf8'));
  for (let k = 1; ; k++) {
    try { const r = await fetch(`https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=${encodeURIComponent(sstr)}&phys-par=1`, { headers: JPL_UA, signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
    catch (e) { if (k >= 3) throw e; await new Promise((res) => setTimeout(res, 3000 * k)); }
  }
}
const small = [];
for (const S of SMALL) {
  const d = await sbdb(S.sstr), o = d.object || {}, P = Object.fromEntries((d.phys_par || []).map((x) => [x.name, x.value])), E = Object.fromEntries(((d.orbit || {}).elements || []).map((x) => [x.name, x.value]));
  const H = num(P.H), Dsb = num(P.diameter), Dest = Dsb == null && H != null ? 1329 / Math.sqrt(0.14) * 10 ** (-H / 5) : null;
  small.push({ slug: S.slug, world: S.world, name: (o.fullname || S.sstr).replace(/\s*\([^)]*\)\s*$/, ''), full: o.fullname || null, spk: +o.spkid || null, des: o.des || S.sstr,
    kind: o.kind && o.kind[0] === 'c' ? 'comet' : num(E.a) > 30 ? 'tno' : 'asteroid', cls: (o.orbit_class || {}).name || null,
    D: Dsb ?? (Dest != null ? Math.round(Dest * 100) / 100 : null), Dest: Dsb == null && Dest != null, rot: num(P.rot_per), gm: num(P.GM), H,
    a: num(E.a), e: num(E.e), i: num(E.i), per: num(E.per), ast: S.ast || null, shape: S.shape || null, missions: missionsFor(S.world, true) });
}
// 7) araç kaydı (data/craft.json): gezegen ve büyük uydu görevlerinin her biri için bütün parçalar (GCAT: üretici, platform, motor, kütle,
//    boyut, biçim), bütün olaylar (her cisimde: yakın geçiş, yörünge, iniş…; yükseklikler km) ve inişler; aletler NSSDCA'dan (önbellek)
const GONE = /Shangsheng Qi|ascent stage/i;
const allMissions = new Map();                                        // ilk tanıtıcı → { m, at: [{ slug, moon }] }
for (const b of out) {
  const add = (m, at) => { const k = m.tags[0], o = allMissions.get(k) || { m, at: [] }; o.at.push({ ...at, kinds: m.kinds, arrive: m.arrive, close: m.close, orb: m.orb }); allMissions.set(k, o); };
  for (const m of b.missions) add(m, { slug: b.slug });
  for (const mo of b.moonList || []) for (const m of mo.missions || []) add(m, { slug: b.slug, moon: mo.slug });
}
for (const sb of small) for (const m of sb.missions) { const k = m.tags[0], o = allMissions.get(k) || { m, at: [] }; o.at.push({ sb: sb.slug, kinds: m.kinds, arrive: m.arrive, close: m.close, orb: m.orb }); allMissions.set(k, o); }
const WORLD = Object.fromEntries([...BODIES.filter((b) => b.world).map((b) => [b.world, b.slug]), ['Earth', 'earth']]);
for (const [pl, ms] of Object.entries(MAJOR)) for (const n of ms) WORLD[n] = `${pl.toLowerCase()}/${slugOf(n)}`;
for (const sb of SMALL) WORLD[sb.world] = `sb/${sb.slug}`;
// NSSDCA kimliği: yeni biçim parça tanıtıcısı (2011-070A); 1963 öncesi eski biçim (1962 A RHO 1) elle eşlenir
const OLD_ID = { '1961 GAM': '1961-003A', '1962 A RHO': '1962-041A', '1959 MU': '1959-012A', '1959 NU': '1959-013A', '1959 XI': '1959-014A', '1959 THE': '1959-008A',
  '1962 ALP': '1962-001A', '1962 MU': '1962-012A', '1962 B ETA': '1962-055A', '1962 B NU': '1962-061A' };
const nssdcId = (piece, tag) => (/^\d{4}-\d{3}[A-Z]{1,3}$/.test(piece || '') ? piece : OLD_ID[tag] || null);
const PAY = path.join(ROOT, 'site/data/payloads.json');
let pay = { items: {} }; try { pay = JSON.parse(fs.readFileSync(PAY, 'utf8')); } catch { /* ilk */ }
async function nssdc(id) {                                             // { name, x: [[alet, baş araştırmacı], …] }; ağ hatasında atar
  const base = 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft', get_ = async (u) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
  // alet listesi ayrı sayfada (araç sayfası bazı kayıtlarda sunucu hatası verir; ad oradan, yoksa boş)
  const ex = await get_(`${base}/displayExperiment.action?spacecraftId=${id}`);
  const x = [...ex.matchAll(/<tr><td><a href="\/nmc\/experiment\/display\.action\?id=[^"]+">([\s\S]*?)<\/a><\/td><td>[\s\S]*?<\/td><td>([\s\S]*?)<\/td><\/tr>/g)]
    .map((m) => [plain(m[1]).trim(), plain(m[2].replace(/<br\s*\/?>/g, '; ')).replace(/;\s*$/, '').trim() || null]);
  const sc = await get_(`${base}/display.action?id=${id}`).catch(() => '');
  return { name: plain((/<h1>([\s\S]*?)<\/h1>/.exec(sc) || [])[1] || '').trim() || null, x };
}
// görevin ülkeleri: bütün yük parçalarının (lprcat P…) ve iniş kayıtlarının (landercat) GCAT State'i, ana aracınki önce
// (Cassini: ABD + ESA, Huygens; Hayabusa 2: Japonya + Almanya, MASCOT). Ülke adı ve süzgeç: lib/country.js
const stClean = (v) => { const s = String(v ?? '').replace(/[?*\s]/g, ''); return s && s !== '-' ? s : null; };
function missionState(tags, mainName) {
  const T = new Set(tags), list = [];
  for (const r of lpr) if (T.has(pieceBase(r.Piece)) && /^P/.test(String(r.Type || '').trim()) && !GONE.test(r.Name || '')) list.push([String(txt(r.Name) || '').replace(/^AMS /, ''), stClean(r.State)]);
  for (const l of land) if (T.has(pieceBase(l.Piece)) && !/^(C|R)$/.test(txt(l.LType) || '')) list.push([txt(l.Name), stClean(l.State)]);
  const main = list.filter(([n]) => n === mainName || ALIAS_NAME[n] === mainName);
  return [...new Set([...main, ...list].map(([, x]) => x).filter(Boolean))];
}
const craft = [];
for (const [, { m, at }] of allMissions) {
  const tags = new Set(m.tags), rows = lpr.filter((r) => tags.has(pieceBase(r.Piece)) && !GONE.test(r.Name || ''));
  const parts = new Map();
  for (const r of rows) {
    if (!/^P/.test(String(r.Type || '').trim())) continue;
    const name = txt(r.Name); if (parts.has(name)) continue;
    parts.set(name, { name: name.replace(/^AMS /, ''), pl: txt(r.PLName), piece: txt(r.Piece), mfr: orgName(r.Manufacturer), bus: txt(r.Bus), motor: txt(r.Motor),
      mass: num(r.Mass), dry: num(r.DryMass), tot: num(r.TotMass), len: num(r.Length), dia: num(r.Diameter), span: num(r.Span), shape: txt(r.Shape) });
  }
  const main = [...parts.values()].find((p) => p.name === m.name || ALIAS_NAME[p.name] === m.name) || [...parts.values()][0];
  const events = rows.filter((r) => /^P/.test(String(r.Type || '').trim()) && iso(r.SDate)).map((r) => ({ who: txt(r.Name).replace(/^AMS /, ''), d: iso(r.SDate), end: iso(r.DDate),
    at: WORLD[txt(r.Primary)] || txt(r.Primary), s: txt(r.Status), dest: WORLD[txt(r.Dest)] || txt(r.Dest), peri: km(r.Perigee), apo: km(r.Apogee), inc: num(r.Inc) }))
    .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const landings = land.filter((l) => tags.has(pieceBase(l.Piece)) && !/^(C|R)$/.test(txt(l.LType) || '')).map((l) => ({ name: txt(l.Name), at: WORLD[txt(l.World)] || txt(l.World),
    type: txt(l.LType), status: txt(l.Status), landed: iso(l.LandDate), off: iso(l.OffDate), dur: +l.Dur || null, site: txt(l.LSite), lat: num(l.Lat), lon: num(l.Lon) }));
  // NSSDCA: ana araç ve kendi parça kimliği olan iniş aracı/sonda/gezici
  const ids = [...new Set([nssdcId(main && main.piece, m.tag), ...landings.filter((l) => /^(L|LA|LP|P|RO|LR|AX)$/.test(l.type || '')).map((l) => nssdcId(([...parts.values()].find((p) => p.name === l.name) || {}).piece, null))].filter(Boolean))];
  craft.push({ id: slugOf(m.tag), tags: m.tags, name: m.name, owner: m.owner, state: missionState(m.tags, main ? main.name : m.name), launch: m.launch, at, main: main ? main.name : m.name, parts: [...parts.values()], events, landings, nssdc: ids });
}
// gezegen/uydu/küçük cisim sayfalarındaki görev satırlarına aynı ülkeler (sahibinin ardına)
const stateById = new Map(craft.map((c) => [c.id, c.state]));
const withState = (ms) => ms.map((m) => Object.fromEntries(Object.entries(m).flatMap(([k, v]) => (k === 'state' ? [] : k === 'owner' ? [[k, v], ['state', stateById.get(slugOf(m.tags[0])) || []]] : [[k, v]]))));
for (const b of out) { b.missions = withState(b.missions); for (const mo of b.moonList || []) if (mo.missions) mo.missions = withState(mo.missions); }
for (const sb of small) sb.missions = withState(sb.missions);
// NSSDCA önbelleği: yalnız eksik kimlikler sorgulanır (katalog nadiren değişir); --nssdc-yok: ağa çıkılmaz
const want = [...new Set(craft.flatMap((c) => c.nssdc))].filter((id) => !pay.items[id]);
if (want.length && !process.argv.includes('--nssdc-yok')) {
  let got = 0;
  for (let k = 0; k < want.length; k += 4) {
    await Promise.all(want.slice(k, k + 4).map(async (id) => { try { pay.items[id] = await nssdc(id); got++; } catch (e) { console.warn(`NSSDCA ${id}: ${e.message}`); } }));
  }
  pay.retrieved = new Date().toISOString().slice(0, 10);
  console.log(`NSSDCA: ${got}/${want.length} yeni kayıt`);
}
for (const c of craft) c.instr = c.nssdc.flatMap((id) => (pay.items[id] ? pay.items[id].x.map(([n, pi]) => ({ n, pi, id })) : []));
// NSSDCA'da alet kaydı olmayanlar: ajansların görev sayfalarından elle derlenen liste (data/payloads-extra.json; kaynağıyla)
const EXTRA = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/payloads-extra.json'), 'utf8')).items;
for (const c of craft) if (!c.instr.length && EXTRA[c.id]) { c.instr = EXTRA[c.id].x.map((n) => ({ n, pi: null })); c.instrSrc = EXTRA[c.id].src; }

// doğrulama: her cisimde yarıçap, kütle, yörünge; makul aralıklar; görev sayıları
const errors = [], by = Object.fromEntries(out.map((b) => [b.key, b]));
for (const b of out) {
  if (!(b.phys && b.phys.r > 1000 && b.phys.mass > 1e21 && b.phys.rho > 0.5 && b.phys.rho < 6)) errors.push(`${b.key}: fiziksel veri`);
  if (!(b.orbit && (b.orbit.a > 0.3 || b.orbit.aKm > 3e5) && b.orbit.e >= 0 && b.orbit.e < 0.3)) errors.push(`${b.key}: yörünge`);
}
if (Math.abs(by.Earth.phys.r - 6371) > 1 || Math.abs(by.Jupiter.phys.r - 69911) > 10 || Math.abs(by.Mars.orbit.a - 1.5237) > 0.001) errors.push('bilinen değerler tutmuyor');
if (by.Mars.missions.length < 30 || by.Moon.missions.length < 80 || by.Venus.missions.length < 25 || by.Neptune.missions.length < 1) errors.push('görev sayıları az');
let prev = null; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* ilk */ }
const nM = out.reduce((n, b) => n + b.missions.length, 0);
if (prev && nM < prev.missionCount) errors.push(`görev sayısı azaldı: ${prev.missionCount} → ${nM}`);
const nMoons = out.reduce((n, b) => n + (b.moonList || []).length, 0), io = (by.Jupiter.moonList || []).find((x) => x.name === 'Io'), titan = (by.Saturn.moonList || []).find((x) => x.name === 'Titan');
if (nMoons < 400 || !io || Math.abs(io.a - 421800) > 1000 || !titan || Math.abs(titan.r - 2575) > 5) errors.push(`uydular: ${nMoons}, Io/Titan değerleri`);
if (small.length !== SMALL.length || !small.find((x) => x.slug === 'bennu').missions.some((m) => /OSIRIS/.test(m.name)) || !small.find((x) => x.slug === '67p').missions.length) errors.push('küçük cisimler eksik');
if (craft.length < 180 || !craft.some((c) => c.name === 'Cassini' && c.events.length > 100)) errors.push(`araç kaydı eksik (${craft.length})`);
if (errors.length) { console.error(`veri yazılmadı:\n${errors.map((x) => `  - ${x}`).join('\n')}`); process.exit(1); }
const updated = (/# Updated (\d{4} \w{3} +\d{1,2})/.exec(lprT) || [])[1] || null;
fs.writeFileSync(OUT, JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), gcatUpdated: updated, missionCount: nM, bodies: out, small }) + '\n');
fs.writeFileSync(path.join(ROOT, 'site/data/craft.json'), JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), gcatUpdated: updated, craft }) + '\n');
fs.writeFileSync(PAY, JSON.stringify(pay) + '\n');
const summary = `${out.length} cisim; ${small.length} küçük cisim (${small.reduce((n, x) => n + x.missions.length, 0)} görev); ${nMoons} uydu; ${craft.length} araç (${craft.filter((c) => c.instr.length).length} tanesinde alet listesi); ${nM} görev (${out.map((b) => `${b.key} ${b.missions.length}`).join(', ')}). GCAT ${updated}.`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Gezegenler\n\n${summary}\n`);
