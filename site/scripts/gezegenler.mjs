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
const JPL = 'https://ssd.jpl.nasa.gov', GCAT = 'https://planet4589.org/space/gcat/tsv';
async function get(url, local) {
  if (YEREL) return fs.readFileSync(path.join(YEREL, local), 'utf8');
  for (let k = 1; ; k++) {
    try { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(120_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.text(); }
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
const [physH, approxH, discH, plutoJ, lprT, landT, orgT, ...hz] = await Promise.all([
  get(`${JPL}/planets/phys_par.html`, 'phys.html'), get(`${JPL}/planets/approx_pos.html`, 'approx.html'), get(`${JPL}/sats/discovery.html`, 'disc.html'),
  get('https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=134340&full-prec=1', 'pluto.json'), get(`${GCAT}/cat/lprcat.tsv`, 'lprcat.tsv'), get(`${GCAT}/cat/landercat.tsv`, 'landercat.tsv'), get(`${GCAT}/tables/orgs.tsv`, 'orgs.tsv'),
  ...BODIES.map((b) => get(`${JPL}/api/horizons.api?format=text&COMMAND=%27${b.hz}%27&MAKE_EPHEM=NO&OBJ_DATA=YES`, `h${b.hz}.txt`)),
]);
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
// 2) Kepler elemanları (Tablo 1; ilk satır değerler)
const approx = plain(approxH), t1 = approx.slice(approx.indexOf('Table 1'));
function kepler(name) {
  const i = t1.indexOf(` ${name === 'Earth' ? 'EM Bary' : name} `); if (i < 0) return null;
  const v = [...t1.slice(i, i + 200).matchAll(/-?\d+\.\d+/g)].map((m) => +m[0]);
  return { a: v[0], e: v[1], i: v[2] };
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
// fırlatmanın parçaları aynı uluslararası tanıtıcı tabanını taşır: '2020-052A' → '2020-052'; eski biçim '1962 A RHO 1' → '1962 A RHO' (sondaki parça no.)
const pieceBase = (p) => { const s = String(p || '').trim(), m = /^\d{4}-\d{3}/.exec(s); if (m) return m[0]; const t = s.split(/\s+/); if (t.length > 2 && /^\d+$/.test(t[t.length - 1])) t.pop(); return t.join(' ') || null; };
function missionsFor(world) {
  if (!world) return [];
  const byTag = new Map(), ownerOf = new Map();
  for (const r of lpr) {
    if (txt(r.Primary) !== world || !/^P/.test(String(r.Type || '').trim())) continue;
    const tag = pieceBase(r.Piece) || txt(r.JCAT), m = byTag.get(tag) || { tag, launch: iso(r.LDate), parts: new Map(), events: [], landings: [] };
    const sub = String(r.Type || '').trim()[1] === 'X', name = txt(r.Name);
    if (!m.parts.has(name)) m.parts.set(name, { name, sub, jcat: txt(r.JCAT) });
    const d = iso(r.SDate); if (d) m.events.push({ d, s: txt(r.Status), who: name, end: iso(r.DDate) });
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
    const landerN = new Set(m.landings.filter((x) => /^(L|LA|LP|LI|LR|RO)$/.test(x.type || '')).map((x) => x.name)), orbN = new Set(m.events.filter((e) => e.s === 'O' || e.s === 'OI').map((e) => e.who));
    const score = (p) => (landerN.has(p.name) ? 3 : 0) + (orbN.has(p.name) ? 2 : 0) + (p.sub ? 0 : 1) - (/^(SA |Spuskaemiy|Teplozashch|MarCO)|Capsule|Cruise|Stage|cap$|Aft Cover|despin|Deceleration/i.test(p.name) ? 5 : 0);
    const main = [...parts].sort((a, b) => score(b) - score(a))[0];
    const L = m.landings.filter((x) => !/^R$/.test(x.type || '') && x.type !== 'C' && x.type !== 'AV');   // roket kademeleri ve kargo ayrı
    const kinds = [];                                                                                    // ne oldu (GCAT olaylarından)
    if (S.has('O') || S.has('OI')) kinds.push('orbit');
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
      tag: m.tag, name: main.name.replace(/^AMS /, ''),   // AMS: Sovyet "otomatik istasyon" öneki
      parts: [...m.parts.values()].filter((p) => p.name !== main.name).map((p) => p.name).slice(0, 12), owner: orgName(ownerOf.get(m.tag)), launch: m.launch, arrive, kinds, inOrbit,
      // parçalar (ısı kalkanı, roket kademesi) sayfada kullanılmaz; atılır ki 12 sınırı ana aracı kesmesin
      landings: m.landings.filter((x) => !/^(C|R)$/.test(x.type || '')).map(({ lat, lon, ...x }) => ({ ...x, lat: Number.isFinite(lat) ? lat : null, lon: Number.isFinite(lon) ? lon : null })).slice(0, 12),
    };
  }).filter((m) => m.launch && !/Shangsheng Qi|ascent stage/i.test(m.name)).reduce((acc, m) => {
    const o = acc.find((x) => x.name === m.name);                     // aynı adlı ikinci grup (Ay'dan kalkış: yeni tanıtıcı) birincisine katılır
    if (!o) return [...acc, m];
    o.parts = [...new Set([...o.parts, ...m.parts])]; o.landings = [...o.landings, ...m.landings].slice(0, 12); o.inOrbit = o.inOrbit || m.inOrbit;
    return acc;
  }, []).sort((a, b) => (a.launch < b.launch ? -1 : a.launch > b.launch ? 1 : 0));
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
  return { slug: b.slug, key: b.key, horizons: b.hz, phys: P, orbit: O, ...H, moons: b.key === 'Moon' || b.key === 'Earth' ? (b.key === 'Earth' ? 1 : 0) : moons(b.key), missions: missionsFor(b.world) };
});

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
if (errors.length) { console.error(`veri yazılmadı:\n${errors.map((x) => `  - ${x}`).join('\n')}`); process.exit(1); }
const updated = (/# Updated (\d{4} \w{3} +\d{1,2})/.exec(lprT) || [])[1] || null;
fs.writeFileSync(OUT, JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), gcatUpdated: updated, missionCount: nM, bodies: out }) + '\n');
const summary = `${out.length} cisim; ${nM} görev (${out.map((b) => `${b.key} ${b.missions.length}`).join(', ')}). GCAT ${updated}.`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Gezegenler\n\n${summary}\n`);
