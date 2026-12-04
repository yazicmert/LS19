// lookstar19 görevler: 1957'den bu yana her yörünge ve derin uzay fırlatması bir görev kaydı (GCAT launch.tsv, LaunchCode O/D):
//   tarih, roket, üs ve rampa, görev adı, sonuç, ulaşılan yörünge sınıfı, fırlatan kuruluş, taşınan yükler (satcat.tsv, Type P*: ad, sahibi,
//   devleti, NORAD numarası) ve bunlardan türeyen tür (insanlı, Ay, gezegen/küçük cisim, derin uzay, Dünya yörüngesi) ile ülkeler.
//   Bağlantılar: üs (data/sites.json), roket (data/rockets.json), gezegen aracı (data/craft.json), etkin uydu (data/satcat.json, satellites.json).
// Çıktı: site/data/gorevler.json. Kaynak: GCAT, J. McDowell (planet4589.org), CC BY 4.0.
// Kullanım (depo kökünden): node site/scripts/gorevler.mjs [--yerel klasör] [--rapor rapor.md]
//   --yerel: launch.tsv, satcat.tsv, orgs.tsv önceden indirilmişse o klasörden okunur (vekilli ortamlar)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTsv, gcatDate } from '../lib/sat.js';
import { ccKeys } from '../lib/country.js';
import { missionId } from '../lib/missionId.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), SITE = path.join(ROOT, 'site'), OUT = path.join(SITE, 'data/gorevler.json');
const GCAT = 'https://planet4589.org/space/gcat/tsv', UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), YEREL = arg('--yerel'), RAPOR = arg('--rapor');
const txt = (v) => { const s = String(v ?? '').trim(); return s && s !== '-' ? s : null; };
const num = (v) => { const s = String(v ?? '').trim().replace(/[?~]$/, ''); return s && s !== '-' && Number.isFinite(+s) ? +s : null; };
const read = (f) => JSON.parse(fs.readFileSync(path.join(SITE, 'data', f), 'utf8'));

async function get(f) {
  if (YEREL) return fs.readFileSync(path.join(YEREL, path.basename(f)), 'utf8');
  for (let k = 1; ; k++) {
    try { const r = await fetch(`${GCAT}/${f}`, { headers: UA, signal: AbortSignal.timeout(180_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.text(); }
    catch (e) { if (k >= 3) throw new Error(`${f}: ${e.message}`); await new Promise((res) => setTimeout(res, 3000 * k)); }
  }
}
// yükler dört katalogdan: satcat (kataloglanmış nesneler), ftocat (yörüngeye ulaşamayanlar: başarısız fırlatmaların yükleri), auxcat (kataloğa
// girmemiş nesneler) ve tmpcat (henüz satcat'e girmemiş yeni nesneler)
const [launchTxt, satTxt, orgsTxt, ftoTxt, auxTxt, tmpTxt] = await Promise.all(['launch/launch.tsv', 'cat/satcat.tsv', 'tables/orgs.tsv', 'cat/ftocat.tsv', 'cat/auxcat.tsv', 'cat/tmpcat.tsv'].map(get));
const updated = (/# Updated (\d{4} \w{3} +\d{1,2})/.exec(launchTxt) || [])[1] || null;
const orgs = new Map(parseTsv(orgsTxt).map((r) => [txt(r.Code), r]));
const launches = parseTsv(launchTxt).filter((l) => /^[OD]/.test(String(l.LaunchCode || '').trim()));
const sat = parseTsv(satTxt), extra = [ftoTxt, auxTxt, tmpTxt].flatMap((x) => parseTsv(x));
if (launches.length < 7000 || sat.length < 60000 || orgs.size < 1000) throw new Error('GCAT tabloları eksik');

// sitenin öteki verileri: bağlantılar için
const SITES = read('sites.json').sites, siteOf = new Map();
for (const s of SITES) for (const l of s.launches) siteOf.set(l.tag, s.slug);
const ROCKETS = new Map(read('rockets.json').vehicles.map((v) => [v.name, v.slug]));
const CRAFT = read('craft.json').craft, craftOf = new Map();
for (const c of CRAFT) for (const t of c.tags || []) craftOf.set(t, c);
const ACTIVE = new Set(read('satcat.json').sats.map((r) => r[0])), RICH = new Set(read('satellites.json').objects.map((s) => s.norad));

// yükler: fırlatma etiketine göre (Type P*: yük; PH insanlı araç). Kırıntı ve roket gövdeleri alınmaz
const pay = new Map(), seen = new Set();
for (const o of [...sat, ...extra]) {
  const tag = txt(o.Launch_Tag), ty = String(o.Type || '').trim(); if (!tag || !/^P/.test(ty)) continue;
  // aynı nesne birden çok katalogda olabilir (tmpcat → satcat geçişi): ilk görülen (satcat) geçerli
  const id = txt(o.JCAT) || `${tag}/${txt(o.Piece)}`; if (seen.has(id)) continue; seen.add(id);
  const k = num(o.Satcat), list = pay.get(tag) || [];
  list.push({
    p: txt(o.Piece), n: txt(o.Name) || txt(o.PLName) || '?', ...(/^PH/.test(ty) ? { h: 1 } : {}), o: txt(o.Owner), cc: ccKeys([txt(o.State)])[0] || null,
    ...(k ? { k } : {}), ...(k && RICH.has(k) ? { L: 's' } : k && ACTIVE.has(k) ? { L: 'c' } : {}),
    ...(txt(o.Dest) ? { to: txt(o.Dest) } : {}),
  });
  pay.set(tag, list);
}
// yörünge sınıfı: Category'nin ikinci sözcüğü (GCAT: LEO, SSO, GTO, ISS, MOL Molniya, GEO, EEO kaçış, DSO derin uzay, LSS alçak/eğik…)
const orbitOf = (cat) => (String(cat || '').split(/\s+/)[1] || null);
const outcome = (code) => { const c = String(code || '').trim()[1]; return c === 'S' ? 'S' : c === 'F' ? 'F' : 'P'; };
const PLANETS = /^(mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|sb)\b/;

// satcat'in kapsadığı son yük fırlatması: sonraki fırlatmalarda yük kaydı yoksa "henüz kataloglanmadı" (pq), sıfır değil
const satTags = new Set(sat.filter((o) => /^P/.test(String(o.Type || '').trim())).map((o) => txt(o.Launch_Tag)));
let lastCat = '';
for (const l of launches) { const tg = txt(l.Launch_Tag), D = gcatDate(l.Launch_Date); if (tg && D && D.iso && satTags.has(tg) && D.iso > lastCat) lastCat = D.iso; }
const out = [];
for (const l of launches) {
  const tag = txt(l.Launch_Tag), D = gcatDate(l.Launch_Date); if (!tag || !D || !D.iso) continue;
  const P = pay.get(tag) || [], craft = craftOf.get(tag), places = craft ? craft.at.map((a) => (a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug)) : [];
  const deep = /^D/.test(String(l.LaunchCode).trim()) || ['EEO', 'DSO'].includes(orbitOf(l.Category));
  const kind = P.some((x) => x.h) ? 'crew' : places.some((p) => PLANETS.test(p)) ? 'planet' : places.some((p) => p === 'moon' || p.startsWith('earth/') || p === 'earth/moon') ? 'moon' : deep ? 'deep' : 'sat';
  const ag = String(l.Agency || '').split('/').map(txt).filter(Boolean), agState = ag.map((a) => (orgs.get(a) ? txt(orgs.get(a).StateCode) : null)).filter(Boolean);
  const cc = ccKeys(P.map((x) => x.cc)), lcc = ccKeys(agState);
  // görevin adı: GCAT'in uçuş adı ("Apollo 11", "Dragon Crew-7"); yoksa yükün (görev) adı. Donanım adı (Mission: "Apollo CM-107") ikinci satırda
  const hw = txt(l.Mission), name = txt(l.Flight) || hw || (P[0] && P[0].n) || tag;
  out.push({
    id: missionId(tag), tag, d: D.iso, ...(D.time ? { t: D.time } : {}), ...(D.uncertain ? { u: 1 } : {}),
    n: name, ...(hw && hw !== name ? { hw } : {}), ...(txt(l.Flight_ID) && txt(l.Flight_ID) !== name ? { f: txt(l.Flight_ID) } : {}),
    lv: txt(l.LV_Type), ...(txt(l.Variant) ? { lvv: txt(l.Variant) } : {}), ...(ROCKETS.has(txt(l.LV_Type)) ? { lvs: ROCKETS.get(txt(l.LV_Type)) } : {}),
    st: txt(l.Launch_Site), ...(siteOf.get(tag) ? { ss: siteOf.get(tag) } : {}), ...(txt(l.Launch_Pad) ? { pad: txt(l.Launch_Pad) } : {}),
    ok: outcome(l.LaunchCode), orb: orbitOf(l.Category), kind, ag, cc: cc.length ? cc : lcc, ...(lcc.join() !== (cc.length ? cc : lcc).join() ? { lcc } : {}),
    ...(num(l.Perigee) != null ? { hp: num(l.Perigee) } : {}), ...(num(l.Apogee) != null ? { ha: num(l.Apogee) } : {}), ...(num(l.Inc) != null ? { i: num(l.Inc) } : {}),
    ...(craft ? { cr: craft.id, to: [...new Set(places)] } : {}), p: P, ...(!P.length && D.iso > lastCat ? { pq: 1 } : {}),
  });
}
// insanlı uçuşlar (data/insanli.json; scripts/insanli.mjs, Launch Library 2): yörünge uçuşlarının ekibi görev kaydına (fırlatma kimliği,
// yoksa aynı gün kalkan insanlı fırlatma); alt yörünge uçuşları (Mercury-Redstone, X-15, New Shepard…) ayrı insanlı görev olarak eklenir
const INS = fs.existsSync(path.join(SITE, 'data/insanli.json')) ? read('insanli.json') : { flights: [], astronauts: [] };
const astroCc = new Map(INS.astronauts.map((a) => [a.slug, a.cc]));
const crewOf = (f) => ({ crew: f.crew, ...(f.dur ? { dur: f.dur } : {}), ...(f.end ? { end: f.end } : {}), ...(f.sc ? { sc: f.sc } : {}), ...(f.desc ? { desc: f.desc } : {}), ll: f.ll });
const OKOF = { success: 'S', failure: 'F' }, used = new Set(out.map((m) => m.id)), unmatched = [];
for (const f of INS.flights) {
  if (f.sub) {
    let id = missionId(f.name); if (used.has(id)) id = `${id}-${f.d.slice(0, 4)}`; used.add(id);
    out.push({ id, tag: null, d: f.d, ...(f.t ? { t: f.t } : {}), n: f.name, lv: f.lv, st: f.loc, ...(f.pad ? { pad: f.pad } : {}), ok: OKOF[f.ok] || 'P', orb: 'SUB', kind: 'crew', sub: 1,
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
if (!sputnik || sputnik.d !== '1957-10-04' || !sputnik.cc.includes('SU')) bad.push('Sputnik');
if (!vostok || vostok.kind !== 'crew') bad.push('Vostok 1 insanlı değil');
if (!apollo11 || apollo11.kind !== 'crew' || !apollo11.cc.includes('US')) bad.push('Apollo 11');
if (out.filter((m) => m.kind === 'crew').length < 300) bad.push('insanlı fırlatma az');
if (INS.flights.length && (!apollo11.crew || apollo11.crew.length !== 3 || !vostok.crew || unmatched.length > 15)) bad.push(`ekip bağlantısı (${unmatched.length} bağlanamadı)`);
if (new Set(out.map((m) => m.id)).size !== out.length) bad.push('kimlik çakışması');
if (out.filter((m) => m.tag && m.ok === 'F' && m.p.length).length < 200) bad.push('başarısız fırlatmaların yükleri (ftocat) okunmadı');
if (bad.length) { console.error(`gorevler yazılmadı: ${bad.join(', ')}`); process.exit(1); }
fs.writeFileSync(OUT, JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), source: 'GCAT, J. McDowell, planet4589.org (CC BY 4.0)', updated, missions: out }) + '\n');
const cnt = (f) => out.filter(f).length, kinds = ['crew', 'moon', 'planet', 'deep', 'sat'].map((k) => `${k} ${cnt((m) => m.kind === k)}`).join(', ');
const summary = `${out.length} görev (${kinds}; ekipli ${cnt((m) => m.crew)}, alt yörünge ${cnt((m) => m.sub)}); başarısız ${cnt((m) => m.ok === 'F')}; ${out.reduce((s, m) => s + m.p.length, 0)} yük; üs bağlı ${cnt((m) => m.ss)}, roket bağlı ${cnt((m) => m.lvs)}, araç bağlı ${cnt((m) => m.cr)}. GCAT ${updated}.`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Görevler\n\n${summary}\n`);
