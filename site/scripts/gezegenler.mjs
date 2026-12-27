// lookstar19 gezegenler: 8 gezegen, Ay ve Plüton — fiziksel ve yörünge verisi ile o cisme giden bütün uzay araçları.
//   Fizik: JPL SSD "Planetary Physical Parameters" (ssd.jpl.nasa.gov/planets/phys_par.html; gezegen ve cüce gezegen tabloları)
//   Yörünge: JPL "Approximate Positions of the Planets" Tablo 1 (J2000, 1800–2050); Plüton: JPL SBDB (134340); Ay: Horizons 301
//   Eksen eğikliği, ortalama sıcaklık, atmosfer basıncı: JPL Horizons gövde başlıkları; uydu sayısı: JPL "Planetary Satellite
//   Discovery Circumstances" (IAU'nun tanıdıkları)
//   Görevler: GCAT (J. McDowell, CC BY 4.0) "lprcat" (başka bir cismin etki alanına giren her nesnenin olayları: yakın geçiş, yörüngeye
//   giriş, ayrılma, iniş, çarpma…) ve "landercat" (iniş ve çarpmalar: tür, sonuç, yer, yüzeyde çalışma süresi)
// Kullanım (depo kökünden): node site/scripts/gezegenler.mjs [--gcat [--sbdb]] [--yerel klasör] [--rapor rapor.md]
//   --gcat: yalnız GCAT yenilenir (görevler, araçlar); JPL değerleri ve alınma tarihi eldeki planets.json'dan kalır, JPL'e istek gitmez
//   --sbdb: --gcat ile birlikte: küçük cisimler SBDB'den yeniden okunur (gezegenlerin JPL değerleri kalır)
//   --yerel: phys.html, approx.html, h199…h899/h999/h301.txt, disc.html, pluto.json, sbdb_<sstr>.json, lprcat.tsv, landercat.tsv, orgs.tsv o klasörden okunur
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gcatDate } from '../lib/sat.js';
import { gcatOku, oncekiSatir, gcatGuncel } from './gcat.mjs';
import { gorevler, laterOrbit, txt, num, pieceBase, isPayload, cleanName, MISSION } from './gorevsonuc.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'site/data/planets.json');
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), YEREL = arg('--yerel'), RAPOR = arg('--rapor'), GCAT_ONLY = process.argv.includes('--gcat'), SBDB = !GCAT_ONLY || process.argv.includes('--sbdb');
const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };
const JPL_UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; https://lookstar19.org; Muzaffer Mert <info@lookstar19.org>)' };   // JPL: kimlik ve iletişim
const isJpl = (url) => /^https:\/\/[^/]*\.jpl\.nasa\.gov\//.test(url);
const JPL = 'https://ssd.jpl.nasa.gov';
async function get(url, local) {
  if (YEREL) return fs.readFileSync(path.join(YEREL, local), 'utf8');
  for (let k = 1; ; k++) {
    try { const r = await fetch(url, { headers: isJpl(url) ? JPL_UA : UA, signal: AbortSignal.timeout(120_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.text(); }
    catch (e) { if (k >= 3) throw new Error(`${url}: ${e.message}`); await new Promise((res) => setTimeout(res, 3000 * k)); }
  }
}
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
const gcatP = gcatOku(['cat/lprcat.tsv', 'cat/landercat.tsv', 'tables/orgs.tsv'], { yerel: YEREL, onceki: oncekiSatir(OUT) });
const jplT = [], ELDE = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
if (GCAT_ONLY && !ELDE) throw new Error('--gcat: data/planets.json yok');
if (!GCAT_ONLY) for (const [u, f] of [[`${JPL}/planets/phys_par.html`, 'phys.html'], [`${JPL}/planets/approx_pos.html`, 'approx.html'], [`${JPL}/sats/discovery.html`, 'disc.html'], [`${JPL}/sats/phys_par/`, 'sphys.html'],
  [`${JPL}/sats/elem/`, 'selem.html'], ['https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=134340&full-prec=1', 'pluto.json'],
  ...BODIES.map((b) => [`${JPL}/api/horizons.api?format=text&COMMAND=%27${b.hz}%27&MAKE_EPHEM=NO&OBJ_DATA=YES`, `h${b.hz}.txt`])]) jplT.push(await get(u, f));
const [physH = '', approxH = '', discH = '', sphysH = '', selemH = '', plutoJ, ...hz] = jplT, { text: gcatT, rows: gcatR, gcatRows } = await gcatP;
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
const orgs = new Map(gcatR['orgs.tsv'].map((r) => [r.Code, r])), orgName = (codes) => (txt(codes) || '').split('/').map((c) => { const o = orgs.get(c.trim().replace(/\?$/, '')); return o ? txt(o.ShortEName) || txt(o.ShortName) || c : c; }).filter(Boolean);
const lpr = gcatR['lprcat.tsv'], land = gcatR['landercat.tsv'];
const iso = (s) => { const d = gcatDate(s); return d ? d.iso : null; };
const updated = gcatGuncel(gcatT['lprcat.tsv']);
const { missionsFor, event, landing } = gorevler({ lpr, land, iso, orgName, updated: iso(updated) });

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

// Kaynakta yanlış ya da boş olan iki değer öteki JPL/IAU değerlerinden hesaplanır (sayfada "türetilmiş" yazar):
//   Charon'un yoğunluğu: JPL tablosu Plüton'unkini (1,853) yineliyor; GM ve yarıçaptan 1,70 (NSSDCA 1,70). Kural genel: büyük uyduda tablo GM/r ile %5'ten
//   çok çelişiyorsa (küçüklerde yarıçap ve GM ayrı çözümlerden, fark olağan)
//   Plüton'un eksen eğikliği: Horizons başlığında yok; IAU kutbu (α 132,993°, δ −6,163°; WGCCRE 2015) ile yörünge normali arasındaki açı (NSSDCA 119,51°)
const rhoOf = (gm, r) => (gm / 6.6743e-20 / ((4 / 3) * Math.PI * (r * 1e5) ** 3)) * 1e3;   // g/cm³
function plutoTilt() {
  const D = Math.PI / 180, eps = 23.4392911 * D, i = 17.14 * D, O = 110.3 * D, a = 132.993 * D, d = -6.163 * D;
  const n = [Math.sin(i) * Math.sin(O), -Math.sin(i) * Math.cos(O), Math.cos(i)], q = [n[0], n[1] * Math.cos(eps) - n[2] * Math.sin(eps), n[1] * Math.sin(eps) + n[2] * Math.cos(eps)];
  return Math.round((Math.acos(Math.cos(a) * Math.cos(d) * q[0] + Math.sin(a) * Math.cos(d) * q[1] + Math.sin(d) * q[2]) / D) * 10) / 10;
}
function complete(b) {
  if (b.key === 'Pluto' && b.obliquity == null) { b.obliquity = plutoTilt(); b.obliquityDerived = true; }
  for (const m of b.moonList) if (m.gm && m.r > 100 && m.rho) { const d = rhoOf(m.gm, m.r); if (Math.abs(m.rho / d - 1) > 0.05) { m.rho = Math.round(d * 1000) / 1000; m.rhoDerived = true; } }
  return b;
}
function jplBodies() {
const pj = JSON.parse(plutoJ), pel = Object.fromEntries(pj.orbit.elements.map((e) => [e.name, +e.value]));
return BODIES.map((b) => {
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
}
const out = (GCAT_ONLY ? BODIES.map((B) => { const b = ELDE.bodies.find((x) => x.key === B.key); return { ...b, moonList: b.moonList.map((m) => (m.missions ? { ...m, missions: missionsFor(m.name) } : m)), missions: missionsFor(B.world) }; }) : jplBodies()).map(complete);


// 6b) küçük cisimler: GCAT'te kendi etki alanına uzay aracı giren asteroit, kuyruklu yıldız ve Kuiper kuşağı cisimleri. Fizik ve yörünge JPL SBDB'den
//     (çap, dönme, GM, a/e/i, sınıf); SBDB çap vermiyorsa H'den tahmin (yansıtma 0,14; işaretli). ast: sitedeki asteroit kaydı (şekil modeli),
//     shape: başka şekil modeli (NASA Eyes; gok paketi). GCAT dünya adları olduğu gibi (67P "67P/" diye kısaltılmış); world yoksa GCAT o cisimdeki
//     geçişi kaydetmiyor (etki alanı çok küçük ya da geçiş uzak): ziyaretler data/kucuk-cisim.json'dan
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
  { slug: 'kamooalewa', world: "Kamo'oalewa", sstr: '469219' }, { slug: 'halley', sstr: '1P' }, { slug: 'giacobini-zinner', sstr: '21P' }, { slug: 'grigg-skjellerup', sstr: '26P' },
  { slug: 'borrelly', sstr: '19P' }, { slug: 'hartley-2', sstr: '103P' }, { slug: 'annefrank', sstr: '5535' }, { slug: 'apl', sstr: '132524' },
  { slug: 'dinkinesh', sstr: '152830' }, { slug: 'donaldjohanson', sstr: '52246' }, { slug: 'torifune', sstr: '98943' },
];
async function sbdb(sstr) {
  if (YEREL && fs.existsSync(path.join(YEREL, `sbdb_${sstr}.json`))) return JSON.parse(fs.readFileSync(path.join(YEREL, `sbdb_${sstr}.json`), 'utf8'));
  for (let k = 1; ; k++) {
    try { const r = await fetch(`https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=${encodeURIComponent(sstr)}&phys-par=1&full-prec=1`, { headers: JPL_UA, signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); }
    catch (e) { if (k >= 3) throw e; await new Promise((res) => setTimeout(res, 3000 * k)); }
  }
}
// elle derlenen, kaynaklı değerler ve ziyaretler (data/kucuk-cisim.json): SBDB değerinin yerine geçer; how: est kestirim, calc ölçülerden hesap
const KC = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/kucuk-cisim.json'), 'utf8')).items;
const MONTHS = 'JanFebMarAprMayJunJulAugSepOctNovDec', discDate = (d) => { const m = /^(\d{4})-([A-Z][a-z]{2})-(\d\d)$/.exec(d || ''); return m ? `${m[1]}-${String(MONTHS.indexOf(m[2]) / 3 + 1).padStart(2, '0')}-${m[3]}` : null; };
const yuvarla = (x, k = 2) => Math.round(x * 10 ** k) / 10 ** k;
const hane = (v) => (num(v) == null ? null : +num(v).toPrecision(5));   // SBDB onlarca basamak verir; sayfa dördünü yazar
async function smallPhys(S) {
  const d = await sbdb(S.sstr), o = d.object || {}, X = Object.fromEntries((d.phys_par || []).map((x) => [x.name, x])), P = (k) => (X[k] ? X[k].value : null), E = Object.fromEntries(((d.orbit || {}).elements || []).map((x) => [x.name, x.value]));
  const H = num(P('H')), Dsb = num(P('diameter')), Dest = Dsb == null && H != null ? 1329 / Math.sqrt(0.14) * 10 ** (-H / 5) : null, q = d.discovery || {}, rho = num(P('density')), dims = (P('extent') || '').split(/\s*x\s*/).map(num).filter((v) => v > 0).sort((a, b) => b - a);
  return { slug: S.slug, world: S.world || null, name: (o.fullname || S.sstr).replace(/\s*\([^)]*\)\s*$/, '').replace(/`/g, 'ʻ'), full: o.fullname ? o.fullname.replace(/`/g, 'ʻ') : null, spk: +o.spkid || null, des: o.des || S.sstr,
    kind: o.kind && o.kind[0] === 'c' ? 'comet' : num(E.a) > 30 ? 'tno' : 'asteroid', cls: ((o.orbit_class || {}).name || '').replace(/\*$/, '') || null,
    D: Dsb ?? (Dest != null ? yuvarla(Dest) : null), Dest: Dsb == null && Dest != null, rot: num(P('rot_per')), gm: num(P('GM')), H,
    a: hane(E.a), e: hane(E.e), i: hane(E.i), per: hane(E.per), dims: dims.length > 1 ? dims : null, rho: rho > 20 ? rho / 1000 : rho, alb: num(P('albedo')), tax: P('spec_B') || P('spec_T') || null,   // birkaç kayıtta yoğunluk kg/m³ (Dinkinesh 2400)
    disc: q.date ? { d: discDate(q.date), who: q.who || null, at: q.location && q.location !== 'HST' ? q.location.replace(/\s+/g, ' ') : null } : null, ast: S.ast || null, shape: S.shape || null };
}
// GCAT'in kaydetmediği geçiş: aracın öteki kayıtlarından (lprcat) görev satırı; tarih, tür ve uzaklık elle derlenen ziyaretten
const KIND = { flyby: 'flyby', orbit: 'orbit', landing: 'landed', sample: 'landed', impact: 'impact' }, yakin = (v) => v.kmS ?? v.km ?? null;
function extraMission(tag, vs) {
  const known = [...out.flatMap((b) => b.missions), ...out.flatMap((b) => (b.moonList || []).flatMap((m) => m.missions || [])), ...small.flatMap((s) => s.missions), ...SMALL.flatMap((S) => missionsFor(S.world, true))].find((m) => m.tags.includes(tag));
  const r = lpr.filter((x) => pieceBase(x.Piece) === tag && isPayload(x)).sort((a, b) => (num(b.Mass) || 0) - (num(a.Mass) || 0))[0];
  if (!known && !r) throw new Error(`kucuk-cisim.json: ${tag} GCAT lprcat'ta yok`);
  const main = known ? known.main : txt(r.Name), km = vs.map(yakin).filter((x) => x != null);
  return { tag: known ? known.tag : tag, tags: known ? known.tags : [tag], name: known ? known.name : (MISSION[tag] || {}).name || cleanName(main), main, close: km.length ? Math.min(...km) : null, orb: null, parts: [],
    owner: known ? known.owner : orgName(txt(r.Owner)), launch: known ? known.launch : iso(r.LDate), arrive: vs.map((v) => v.d).sort()[0], kinds: [...new Set(vs.map((v) => KIND[v.k]))], inOrbit: false, landings: [] };
}
const small = [];
for (const S of SMALL) {
  const eski = !SBDB && ELDE.small.find((x) => x.slug === S.slug), b = eski ? { ...eski } : await smallPhys(S), K = KC[S.slug] || {}, ph = K.phys || {};
  delete b.missions; delete b.ov;
  for (const [k, x] of Object.entries(ph)) b[k] = x == null ? null : k === 'disc' ? { ...b.disc, who: x.who, at: x.at } : x.v;
  if (ph.D) b.Dest = ph.D.how === 'est';
  const ov = Object.fromEntries(Object.entries(ph).filter(([, x]) => x).map(([k, x]) => [k, { src: x.src, ...(x.s ? { s: x.s } : {}), ...(x.how ? { how: x.how } : {}) }]));
  if (Object.keys(ov).length) b.ov = ov;
  // GCAT'in görevleri; yakın geçişte yayımlanan uzaklık GCAT'in yuvarlak yüksekliğinin yerine
  const byTag = Map.groupBy(K.visits || [], (v) => v.tag), ms = missionsFor(S.world, true);
  for (const m of ms) { const km = (byTag.get(m.tag) || []).filter((v) => v.k === 'flyby').map(yakin).filter((x) => x != null); if (km.length) m.close = Math.min(...km); }
  // örnek alma ya da iniş GCAT'in iniş dizinine henüz girmediyse (Tianwen-2) sonuca eklenir
  for (const m of ms) if ((byTag.get(m.tag) || []).some((v) => KIND[v.k] === 'landed') && !m.kinds.includes('landed')) m.kinds = [...m.kinds, 'landed'];
  for (const [tag, vs] of byTag) if (!ms.some((m) => m.tags.includes(tag))) ms.push(extraMission(tag, vs));
  small.push({ ...b, missions: ms.sort((x, y) => (x.launch < y.launch ? -1 : 1)) });
}
// görev yollarındaki konumlar cismin yarıçapı biriminde: çap değiştiyse eldeki yol dosyaları yeni yarıçapa ölçeklenir (yollar.mjs bu betikten sonra)
const yolOlcek = () => { for (const b of small) {
  const e = ELDE && ELDE.small.find((x) => x.slug === b.slug); if (!e || !e.D || !b.D || e.D === b.D) continue;
  const dir = path.join(ROOT, 'site/public/yol'), k = e.D / b.D;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(`__sb-${b.slug}.json`))) {
    const y = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const s of y.seg) s.p = s.p.map((x) => +(x * k).toPrecision(6));
    fs.writeFileSync(path.join(dir, f), JSON.stringify(y) + '\n'); console.log(`${f}: yarıçap ${e.D / 2} → ${b.D / 2} km, yol ölçeklendi`);
  }
} };
// 7) araç kaydı (data/craft.json): gezegen ve büyük uydu görevlerinin her biri için bütün parçalar (GCAT: üretici, platform, motor, kütle,
//    boyut, biçim), bütün olaylar (her cisimde: yakın geçiş, yörünge, iniş…; yükseklikler km) ve inişler; aletler NSSDCA'dan (önbellek)
const GONE = /Shangsheng Qi|ascent stage/i;
// sonraki yörünge: eldeki Horizons yolunun son kesitinden (yollar.mjs; bu betikten sonra çalışır, yani bir önceki çalıştırmanınki; tarihi yanında)
const laterAt = (m, place, R) => { const f = path.join(ROOT, 'site/public/yol', `${slugOf(m.tags[0])}__${place.replace('/', '-')}.json`); return m.orb && fs.existsSync(f) ? laterOrbit(JSON.parse(fs.readFileSync(f, 'utf8')).seg, R, m.orb) : null; };
const atOf = (m) => ({ kinds: m.kinds, ...(m.who ? { who: m.who } : {}), arrive: m.arrive, close: m.close, orb: m.orb, ...(m.later ? { later: m.later } : {}) });
const eachPlace = [...out.flatMap((b) => [[b.missions, b.slug, b.phys.r], ...(b.moonList || []).filter((mo) => mo.missions).map((mo) => [mo.missions, `${b.slug}/${mo.slug}`, mo.r])]), ...small.map((sb) => [sb.missions, `sb/${sb.slug}`, sb.D / 2])];
for (const [ms, place, R] of eachPlace) for (const m of ms) { const l = laterAt(m, place, R); if (l) m.later = l; }
const allMissions = new Map();                                        // ilk tanıtıcı → { m, at: [{ slug, moon }] }
for (const b of out) {
  const add = (m, at) => { const k = m.tags[0], o = allMissions.get(k) || { m, at: [] }; o.at.push({ ...at, ...atOf(m) }); allMissions.set(k, o); };
  for (const m of b.missions) add(m, { slug: b.slug });
  for (const mo of b.moonList || []) for (const m of mo.missions || []) add(m, { slug: b.slug, moon: mo.slug });
}
for (const sb of small) for (const m of sb.missions) { const k = m.tags[0], o = allMissions.get(k) || { m, at: [] }; o.at.push({ sb: sb.slug, ...atOf(m) }); allMissions.set(k, o); }
const WORLD = Object.fromEntries([...BODIES.filter((b) => b.world).map((b) => [b.world, b.slug]), ['Earth', 'earth']]);
for (const [pl, ms] of Object.entries(MAJOR)) for (const n of ms) WORLD[n] = `${pl.toLowerCase()}/${slugOf(n)}`;
for (const sb of SMALL) if (sb.world) WORLD[sb.world] = `sb/${sb.slug}`;
WORLD['(433) Eros'] = 'sb/eros'; WORLD.Lna = 'moon';                  // GCAT'te aynı cismin başka yazılışları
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
  const main = list.filter(([n]) => n === mainName);
  return [...new Set([...main, ...list].map(([, x]) => x).filter(Boolean))];
}
// olayın hedefi: dünya, Lagrange noktası ya da kenetlendiği araç (GCAT kimliği D01063 → adı)
const nameOf = new Map(lpr.map((r) => [txt(r.JCAT), txt(r.Name)])), destOf = (r) => { const d = txt(r.Dest); return d ? WORLD[d] || nameOf.get(d) || d : null; };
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
  const main = [...parts.values()].find((p) => p.name === m.main.replace(/^AMS /, '')) || [...parts.values()][0];
  const events = rows.filter(isPayload).map((r) => { const e = event(r); return e && { who: e.who.replace(/^AMS /, ''), d: e.d, end: e.end, at: WORLD[txt(r.Primary)] || txt(r.Primary), s: e.s, dest: destOf(r), peri: e.peri, apo: e.apo, inc: e.inc, ...(e.plan ? { plan: true } : {}) }; })
    .filter(Boolean).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const landings = land.filter((l) => tags.has(pieceBase(l.Piece)) && !/^(C|R)$/.test(txt(l.LType) || '')).map((l) => { const { note, ...x } = landing(l); return { ...x, at: WORLD[txt(l.World)] || txt(l.World) }; });
  // NSSDCA: ana araç ve kendi parça kimliği olan iniş aracı/sonda/gezici
  const ids = [...new Set([nssdcId(main && main.piece, m.tag), ...landings.filter((l) => /^(L|LA|LP|LI|P|RO|LR|AX)$/.test(l.type || '')).map((l) => nssdcId(([...parts.values()].find((p) => p.name === l.name) || {}).piece, null))].filter(Boolean))];
  craft.push({ id: slugOf(m.tag), tags: m.tags, name: m.name, owner: m.owner, state: missionState(m.tags, main ? main.name : m.name), launch: m.launch, at, main: main ? main.name : m.name, parts: [...parts.values()], events, landings, nssdc: ids });
}
// gezegen/uydu/küçük cisim sayfalarındaki görev satırlarına aynı ülkeler (sahibinin ardına)
const stateById = new Map(craft.map((c) => [c.id, c.state]));
const withState = (ms) => ms.map((m) => Object.fromEntries(Object.entries(m).flatMap(([k, v]) => (k === 'state' || k === 'main' ? [] : k === 'owner' ? [[k, v], ['state', stateById.get(slugOf(m.tags[0])) || []]] : [[k, v]]))));
for (const b of out) { b.missions = withState(b.missions); for (const mo of b.moonList || []) if (mo.missions) mo.missions = withState(mo.missions); }
for (const sb of small) sb.missions = withState(sb.missions);
// NSSDCA önbelleği: yalnız eksik kimlikler sorgulanır (katalog nadiren değişir); --nssdc-yok: ağa çıkılmaz
const want = [...new Set(craft.flatMap((c) => c.nssdc))].filter((id) => !pay.items[id]);
if (want.length && !process.argv.includes('--nssdc-yok')) {
  let got = 0;
  for (let k = 0; k < want.length; k += 4) {
    await Promise.all(want.slice(k, k + 4).map(async (id) => { try { pay.items[id] = { ...await nssdc(id), d: new Date().toISOString().slice(0, 10) }; got++; } catch (e) { console.warn(`NSSDCA ${id}: ${e.message}`); } }));
  }
  pay.retrieved ||= new Date().toISOString().slice(0, 10);   // günü yazılmamış eski kayıtların tarihi; yenilerin günü kendinde (d)
  console.log(`NSSDCA: ${got}/${want.length} yeni kayıt`);
}
for (const c of craft) c.instr = c.nssdc.flatMap((id) => (pay.items[id] ? pay.items[id].x.map(([n, pi]) => ({ n, pi, id })) : []));
// aletlerin alındığı gün: aracın kayıtlarının en eskisi (dosyanın üretildiği gün değil)
for (const c of craft) c.instrD = c.nssdc.filter((id) => pay.items[id]).map((id) => pay.items[id].d || pay.retrieved).sort()[0] || pay.retrieved;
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
const prev = ELDE;
const nM = out.reduce((n, b) => n + b.missions.length, 0);
// JPL sayfasının biçimi değişirse ayrıştırıcı boş döner: daha önce bilinen değer (eğiklik, sıcaklık, basınç, uydu sayısı) sessizce silinmesin
for (const b of out) { const e = prev && prev.bodies.find((x) => x.key === b.key); for (const k of ['obliquity', 'temp', 'pressure', 'moons']) if (e && e[k] && !b[k]) errors.push(`${b.key}: ${k} okunamadı`); }
if (prev && nM < prev.missionCount) errors.push(`görev sayısı azaldı: ${prev.missionCount} → ${nM}`);
const nMoons = out.reduce((n, b) => n + (b.moonList || []).length, 0), io = (by.Jupiter.moonList || []).find((x) => x.name === 'Io'), titan = (by.Saturn.moonList || []).find((x) => x.name === 'Titan');
if (nMoons < 400 || !io || Math.abs(io.a - 421800) > 1000 || !titan || Math.abs(titan.r - 2575) > 5) errors.push(`uydular: ${nMoons}, Io/Titan değerleri`);
if (small.length !== SMALL.length || !small.find((x) => x.slug === 'bennu').missions.some((m) => /OSIRIS/.test(m.name)) || !small.find((x) => x.slug === '67p').missions.length) errors.push('küçük cisimler eksik');
if (craft.length < 180 || !craft.some((c) => c.name === 'Cassini' && c.events.length > 100)) errors.push(`araç kaydı eksik (${craft.length})`);
// GCAT'te olup sitede sayfası olmayan dünyalar (yeni bir küçük cisim ziyareti SMALL'a elle eklenir)
const eksik = [...new Set(lpr.filter(isPayload).map((r) => txt(r.Primary)))].filter((w) => w && !WORLD[w] && !/^(S?EL|EML|HCO|SSB|SEL|D\d|S\d)/.test(w));
if (eksik.length) console.warn(`sayfası olmayan dünya: ${eksik.join(', ')}`);
if (errors.length) { console.error(`veri yazılmadı:\n${errors.map((x) => `  - ${x}`).join('\n')}`); process.exit(1); }
const today = new Date().toISOString().slice(0, 10);
// smallRetrieved yalnız --gcat koşusunda yazılır: tam koşuda retrieved ile aynıdır, haftalık karşılaştırma da yalnız retrieved'ı yok sayar
fs.writeFileSync(OUT, JSON.stringify({ retrieved: GCAT_ONLY ? ELDE.retrieved : today, ...(GCAT_ONLY ? { smallRetrieved: SBDB ? today : ELDE.smallRetrieved || ELDE.retrieved } : {}), gcatUpdated: updated, gcatRows, missionCount: nM, bodies: out, small }) + '\n');
fs.writeFileSync(path.join(ROOT, 'site/data/craft.json'), JSON.stringify({ retrieved: today, gcatUpdated: updated, craft }) + '\n');
yolOlcek();
fs.writeFileSync(PAY, JSON.stringify(pay) + '\n');
const summary = `${out.length} cisim; ${small.length} küçük cisim (${small.reduce((n, x) => n + x.missions.length, 0)} görev); ${nMoons} uydu; ${craft.length} araç (${craft.filter((c) => c.instr.length).length} tanesinde alet listesi); ${nM} görev (${out.map((b) => `${b.key} ${b.missions.length}`).join(', ')}). GCAT ${updated}.`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Gezegenler\n\n${summary}\n`);
