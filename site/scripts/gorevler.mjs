// lookstar19 görevler: 1957'den bu yana her yörünge ve derin uzay fırlatması bir görev kaydı (GCAT launch.tsv, LaunchCode O/D):
//   tarih, roket, üs ve rampa, görev adı, sonuç, hedeflenen yörünge sınıfı, fırlatan kuruluş, taşınan yükler (satcat.tsv ve satcat100k.tsv, Type P*: ad, sahibi,
//   devleti, NORAD numarası) ve bunlardan türeyen tür (insanlı, Ay, gezegen/küçük cisim, derin uzay, Dünya yörüngesi) ile ülkeler.
//   Bağlantılar: üs (data/sites.json), roket (data/rockets.json), gezegen aracı (data/craft.json), etkin uydu (data/satcat.json, satellites.json).
// Çıktı: site/data/gorevler.json. Kaynak: GCAT, J. McDowell (planet4589.org), CC BY 4.0.
// Kullanım (depo kökünden): node site/scripts/gorevler.mjs [--yerel klasör] [--rapor rapor.md]
//   --yerel: launch.tsv, satcat.tsv, satcat100k.tsv, orgs.tsv önceden indirilmişse o klasörden okunur (vekilli ortamlar)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gcatDate } from '../lib/sat.js';
import { gcatOku, oncekiSatir, gcatGuncel } from './gcat.mjs';
import { ccKeys } from '../lib/country.js';
import { missionId } from '../lib/missionId.js';
import { outcomeOf, cleanName, NAMES, KIND_OF, UNCREWED, atmospheric, flightTime, fixDesc } from '../lib/gorevKural.js';
import { buildCrew } from '../lib/astronotKural.js';
import { ll2Site } from '../lib/iliskiKural.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), SITE = path.join(ROOT, 'site'), OUT = path.join(SITE, 'data/gorevler.json');
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), YEREL = arg('--yerel'), RAPOR = arg('--rapor');
const txt = (v) => { const s = String(v ?? '').trim(); return s && s !== '-' ? s : null; };
const num = (v) => { const s = String(v ?? '').trim().replace(/[?~]$/, ''); return s && s !== '-' && Number.isFinite(+s) ? +s : null; };
const read = (f) => JSON.parse(fs.readFileSync(path.join(SITE, 'data', f), 'utf8'));

// satcat100k: 100.000 ve üstü NORAD numaralı (2026 yazından beri kataloglanan) nesneler; ana katalog bunları içermez
const { text, rows, gcatRows } = await gcatOku(['launch/launch.tsv', 'cat/satcat.tsv', 'cat/satcat100k.tsv', 'tables/orgs.tsv'], { yerel: YEREL, onceki: oncekiSatir(OUT) });
const updated = gcatGuncel(text['launch.tsv']);
const orgs = new Map(rows['orgs.tsv'].map((r) => [txt(r.Code), r]));
const launches = rows['launch.tsv'].filter((l) => /^[OD]/.test(String(l.LaunchCode || '').trim()));
const sat = [...rows['satcat.tsv'], ...rows['satcat100k.tsv']];
if (launches.length < 7000) throw new Error('GCAT tabloları eksik');

// sitenin öteki verileri: bağlantılar için
const SITES = read('sites.json').sites, siteOf = new Map();
for (const s of SITES) for (const l of [...s.launches, ...(s.aborts || [])]) siteOf.set(l.tag, s.slug);
const ROCKETS = new Map(read('rockets.json').vehicles.map((v) => [v.name, v.slug]));
const CRAFT = read('craft.json').craft, craftOf = new Map();
for (const c of CRAFT) for (const t of c.tags || []) craftOf.set(t, c);
const ACTIVE = new Set(read('satcat.json').sats.map((r) => r[0])), RICH = new Set(read('satellites.json').objects.map((s) => s.norad));

// yükler: fırlatma etiketine göre (Type P*: yük; PH insanlı araç). Kırıntı ve roket gövdeleri alınmaz
const pay = new Map();
for (const o of sat) {
  const tag = txt(o.Launch_Tag), ty = String(o.Type || '').trim(); if (!tag || !/^P/.test(ty)) continue;
  const k = num(o.Satcat), list = pay.get(tag) || [];
  list.push({
    p: txt(o.Piece), n: txt(o.Name) || txt(o.PLName) || '?', ...(/^PH/.test(ty) ? { h: 1 } : {}), o: txt(o.Owner), cc: ccKeys([txt(o.State)])[0] || null,
    ...(k ? { k } : {}), ...(k && RICH.has(k) ? { L: 's' } : k && ACTIVE.has(k) ? { L: 'c' } : {}),
    ...(txt(o.Dest) ? { to: txt(o.Dest) } : {}),
  });
  pay.set(tag, list);
}
// yörünge sınıfı: Category'nin ikinci sözcüğü. GCAT'te HEDEFLENEN yörüngedir, başarısız fırlatmada da yazılıdır (LEO, SSO, GTO, ISS, LSS öteki
// uzay istasyonları, MOL Molniya, HEO çok basık, GEO, EEO kaçış, DSO uzak noktası 150 000 km'nin ötesinde)
const orbitOf = (cat) => (String(cat || '').split(/\s+/)[1] || null);
const PLANETS = /^(mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|sb)\b/;

const out = [];
for (const l of launches) {
  const tag = txt(l.Launch_Tag), D = gcatDate(l.Launch_Date); if (!tag || !D || !D.iso) continue;
  const P = (pay.get(tag) || []).map((x) => { if (!UNCREWED.has(tag)) return x; const { h: _h, ...y } = x; return y; }), craft = craftOf.get(tag), places = craft ? craft.at.map((a) => (a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug)) : [];
  const deep = /^D/.test(String(l.LaunchCode).trim()) || ['EEO', 'DSO'].includes(orbitOf(l.Category));
  const kind = P.some((x) => x.h) ? 'crew' : KIND_OF.has(tag) ? KIND_OF.get(tag) : places.some((p) => PLANETS.test(p)) ? 'planet' : places.some((p) => p === 'moon' || p.startsWith('earth/') || p === 'earth/moon') ? 'moon' : deep ? 'deep' : 'sat';
  const ag = String(l.Agency || '').split('/').map(txt).filter(Boolean), agState = ag.map((a) => (orgs.get(a) ? txt(orgs.get(a).StateCode) : null)).filter(Boolean);
  const cc = ccKeys(P.map((x) => x.cc)), lcc = ccKeys(agState);
  // görevin adı: GCAT'in uçuş adı ("Apollo 11", "Dragon Crew-7"); yoksa yükün (görev) adı. Donanım adı (Mission: "Apollo CM-107") ikinci satırda
  const hw = txt(l.Mission), name = NAMES[tag] || cleanName(l.Flight) || cleanName(hw) || (P[0] && P[0].n) || tag;
  // uzak nokta: kaçış yolunda eksi (hiperbol) ya da kayıt yanlışı (yakın noktadan alçak) olabiliyor; bunlar yazılmaz
  const hp = num(l.Perigee), ha = num(l.Apogee), haOk = ha != null && ha >= 0 && !(hp != null && hp > ha);
  out.push({
    id: missionId(tag), tag, d: D.iso, ...(D.time ? { t: D.time } : {}), ...(D.uncertain ? { u: 1 } : {}),
    n: name, ...(hw && hw !== name ? { hw } : {}), ...(txt(l.Flight_ID) && txt(l.Flight_ID) !== name ? { f: txt(l.Flight_ID) } : {}),
    lv: txt(l.LV_Type), ...(txt(l.Variant) ? { lvv: txt(l.Variant) } : {}), ...(ROCKETS.has(txt(l.LV_Type)) ? { lvs: ROCKETS.get(txt(l.LV_Type)) } : {}),
    st: txt(l.Launch_Site), ...(siteOf.get(tag) ? { ss: siteOf.get(tag) } : {}), ...(txt(l.Launch_Pad) ? { pad: txt(l.Launch_Pad) } : {}),
    ...outcomeOf(l.LaunchCode), orb: orbitOf(l.Category), kind, ag, cc: cc.length ? cc : lcc, ...(lcc.join() !== (cc.length ? cc : lcc).join() ? { lcc } : {}),
    ...(hp != null ? { hp } : {}), ...(haOk ? { ha } : {}), ...(num(l.Inc) != null ? { i: num(l.Inc) } : {}),
    ...(craft ? { cr: craft.id, to: [...new Set(places)] } : {}), p: P,
  });
}
// insanlı uçuşlar (data/insanli.json; scripts/insanli.mjs, Launch Library 2): yörünge uçuşlarının ekibi görev kaydına (fırlatma kimliği,
// yoksa aynı gün kalkan insanlı fırlatma); alt yörünge uçuşları (Mercury-Redstone, X-15, New Shepard…) ayrı insanlı görev olarak eklenir
// LL2'de olmayan SpaceShipOne uçuşları ve düzeltmeler lib/astronotKural.js'te
const INS = fs.existsSync(path.join(SITE, 'data/insanli.json')) ? buildCrew(read('insanli.json')) : { flights: [], astronauts: [] };
const astroCc = new Map(INS.astronauts.map((a) => [a.slug, a.cc]));
const crewOf = (f) => ({ crew: f.crew, ...flightTime(f), ...(f.sc ? { sc: f.sc } : {}), ...(f.desc ? { desc: fixDesc(f.tag, f.desc) } : {}), ll: f.ll });
const OKOF = { success: 'S', failure: 'F' }, used = new Set(out.map((m) => m.id)), unmatched = [];
for (const f of INS.flights) {
  if (f.sub) {
    let id = missionId(f.name); if (used.has(id)) id = `${id}-${f.d.slice(0, 4)}`; used.add(id);
    out.push({ id, tag: null, d: f.d, ...(f.t ? { t: f.t } : {}), n: f.name, lv: f.lv, st: f.loc, ...(ll2Site(f.loc, f.pad) ? { ss: ll2Site(f.loc, f.pad) } : {}), ...(f.pad ? { pad: f.pad } : {}), ok: OKOF[f.ok] || 'P', orb: 'SUB', kind: 'crew', sub: 1, ...(atmospheric(f) ? { atm: 1 } : {}),
      ag: f.lsp ? [f.lsp] : [], cc: ccKeys(f.crew.flatMap(([a]) => astroCc.get(a) || [])), p: [], ...crewOf(f) });
    continue;
  }
  // fırlatma kimliğiyle (türü ne olursa olsun: GCAT başarısız fırlatmada ve bazı yeni araçlarda yükü insanlı diye işaretlemez), yoksa aynı
  // gün kalkan ve roketi adıyla tutan fırlatma; bağlanan görev insanlıdır
  const w = (x) => String(x || '').toLowerCase().split(/[\s-]/)[0];
  const m = (f.tag && out.find((x) => x.tag === f.tag)) || out.find((x) => x.d === f.d && x.kind === 'crew' && !x.crew) || out.find((x) => x.d === f.d && !x.crew && w(x.lv) === w(f.lv));
  // ad: insanlı uçuşun bilinen adı LL2'den ("STS-51-C", "Vostok 1"); GCAT'in adı (çoğu yükün adı) ikinci satıra
  if (m) { Object.assign(m, crewOf(f)); m.kind = 'crew'; if (f.name && f.name !== m.n) { if (!m.hw || m.hw === f.name) m.hw = m.n; m.n = f.name; } } else unmatched.push(`${f.name} ${f.d}`);
}
if (unmatched.length) console.warn(`ekibi bağlanamayan uçuş: ${unmatched.join(', ')}`);
out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.tag || a.id) < (b.tag || b.id) ? -1 : 1));
// öne çıkan görevler (data/gorevler-ozel.json, elle derlenmiş açıklama ve olaylar): işaret ve bilinen ad ("PS-1" → "Sputnik 1")
const OZEL = fs.existsSync(path.join(SITE, 'data/gorevler-ozel.json')) ? read('gorevler-ozel.json').missions : {};
for (const m of out) { const o = OZEL[m.id]; if (!o) continue; m.fe = 1; if (o.n && o.n.en !== m.n) { if (!m.hw) m.hw = m.n; m.n = o.n.en; } }
if (Object.keys(OZEL).some((k) => !out.some((m) => m.id === k))) { console.error('gorevler-ozel.json: kaydı olmayan görev'); process.exit(1); }
// denetim: bilinen görevler
const by = (tag) => out.find((m) => m.tag === tag);
const sputnik = by('1957 ALP'), vostok = by('1961 MU'), apollo11 = by('1969-059');
const bad = [];
// kullanılan kurum kodlarının adları (lib/sat.js orgLong kuralı): sayfalar "SPX" yerine adı yazar
const orgs2 = {}, kodlar = new Set(out.flatMap((m) => (m.sub ? [] : [...m.ag, ...m.p.flatMap((x) => String(x.o || '').split('/'))])).map((c) => c.trim().replace(/\?$/, '')).filter(Boolean));
for (const c of [...kodlar].sort()) { const o = orgs.get(c), ad = o && (txt(o.EName) || txt(o.Name)); if (ad) orgs2[c] = ad; }
if (Object.keys(orgs2).length < kodlar.size * 0.95) bad.push(`adsız kurum kodu çok: ${kodlar.size - Object.keys(orgs2).length}`);
if (!sputnik || sputnik.d !== '1957-10-04' || !sputnik.cc.includes('SU')) bad.push('Sputnik');
if (!vostok || vostok.kind !== 'crew') bad.push('Vostok 1 insanlı değil');
if (!apollo11 || apollo11.kind !== 'crew' || !apollo11.cc.includes('US')) bad.push('Apollo 11');
if (out.filter((m) => m.kind === 'crew').length < 300) bad.push('insanlı fırlatma az');
if (INS.flights.length && (!apollo11.crew || apollo11.crew.length !== 3 || !vostok.crew || unmatched.length > 15)) bad.push(`ekip bağlantısı (${unmatched.length} bağlanamadı)`);
if (new Set(out.map((m) => m.id)).size !== out.length) bad.push('kimlik çakışması');
// önceki dosyayla: görev, yük ve ekip sayısı yalnız artar (GCAT tek tük kaydı yeniden sınıflayabilir)
let prev = null; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* ilk çalıştırma */ }
const say = (M) => [M.length, M.reduce((n, m) => n + m.p.length, 0), M.filter((m) => m.crew).length];
if (prev) { const [m0, p0, c0] = say(prev.missions), [m1, p1, c1] = say(out); if (m1 < m0 - 3 || p1 < p0 * 0.998 || c1 < c0 - 1) bad.push(`kayıt azaldı: ${m0} görev, ${p0} yük, ${c0} ekipli → ${m1}, ${p1}, ${c1}`); }
if (bad.length) { console.error(`gorevler yazılmadı: ${bad.join(', ')}`); process.exit(1); }
fs.writeFileSync(OUT, JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), source: 'GCAT, J. McDowell, planet4589.org (CC BY 4.0)', updated, gcatRows, orgs: orgs2, missions: out }) + '\n');
const cnt = (f) => out.filter(f).length, kinds = ['crew', 'moon', 'planet', 'deep', 'sat'].map((k) => `${k} ${cnt((m) => m.kind === k)}`).join(', ');
const summary = `${out.length} görev (${kinds}; ekipli ${cnt((m) => m.crew)}, alt yörünge ${cnt((m) => m.sub)}); başarısız ${cnt((m) => m.ok === 'F')}; ${out.reduce((s, m) => s + m.p.length, 0)} yük; üs bağlı ${cnt((m) => m.ss)}, roket bağlı ${cnt((m) => m.lvs)}, araç bağlı ${cnt((m) => m.cr)}. GCAT ${updated}.`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Görevler\n\n${summary}\n`);
