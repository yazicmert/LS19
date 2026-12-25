// lookstar19 insanlı uçuşlar ve astronotlar: The Space Devs, Launch Library 2 (LL2) — her insanlı fırlatma (alt yörünge dahil; Ay'dan
//   kalkışlar ayrı uçuş sayılmaz), ekibi ve görevleri, süresi; her astronot (uyruğu, kurumu, durumu, uzayda ve uzay yürüyüşünde geçen süre,
//   uçuşları, İngilizce özgeçmişi ve Vikipedi bağlantısı). Yörünge uçuşları görev kayıtlarına (data/gorevler.json) scripts/gorevler.mjs'de
//   bağlanır (fırlatma kimliği ya da tarih); alt yörünge uçuşları orada ayrı insanlı görev olarak eklenir.
// Çıktı: site/data/insanli.json. LL2 ücretsiz katmanı IP başına saatte 15 istek: 5 + 9 sayfa (100'lük), istekler arası bekleme; sınıra
// takılırsa bekleyip yeniden dener. Uyruk: LL2 Sovyet kozmonotlarını Rusya diye yazar; yalnız 1991 öncesi uçmuşlar Sovyetler Birliği.
// Kullanım (depo kökünden): node site/scripts/insanli.mjs [--yerel klasör] [--rapor rapor.md]
//   --yerel: crew_<offset>.json ve astro_<offset>.json sayfaları önceden indirilmişse o klasörden
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'site/data/insanli.json');
const LL2 = 'https://ll.thespacedevs.com/2.3.0', UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), YEREL = arg('--yerel'), RAPOR = arg('--rapor');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const URLS = {
  crew: (o) => `${LL2}/launches/previous/?is_crewed=true&include_suborbital=true&limit=100&offset=${o}&mode=detailed&ordering=net`,
  astro: (o) => `${LL2}/astronauts/?limit=100&offset=${o}&mode=detailed&ordering=id`,
};
async function page(kind, o) {
  if (YEREL) return JSON.parse(fs.readFileSync(path.join(YEREL, `${kind}_${o}.json`), 'utf8'));
  for (let k = 1; ; k++) {
    const r = await fetch(URLS[kind](o), { headers: UA, signal: AbortSignal.timeout(120_000) }).catch((e) => ({ ok: false, status: e.message }));
    if (r.ok) { await sleep(4000); return r.json(); }
    if (k >= 4) throw new Error(`LL2 ${kind} ${o}: ${r.status}`);
    await sleep(r.status === 429 ? 15 * 60_000 : 10_000 * k);                     // sınır: çeyrek saat bekle
  }
}
async function all(kind) { const first = await page(kind, 0), out = [...first.results]; for (let o = 100; o < first.count; o += 100) out.push(...(await page(kind, o)).results); if (out.length < first.count || new Set(out.map((x) => x.id)).size !== out.length) throw new Error(`LL2 ${kind}: sayfalar tutmuyor (${out.length} / ${first.count})`); return out; }
const L = await all('crew'), A = await all('astro');
if (L.length < 400 || A.length < 700) throw new Error(`LL2 eksik: ${L.length} uçuş, ${A.length} astronot`);

// ISO 8601 süre (P5DT20H50M29S) → saniye
const secs = (s) => { const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/.exec(String(s || '')); return m ? Math.round((+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0)) : null; };
const slugify = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// LL2 metinlerinin bir kısmı UTF-8'in Windows-1252 diye okunmuş hâli ("VladimÃ­r", "â€”"): o diziler baytlarına çevrilip UTF-8 olarak yeniden çözülür
const CP1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
const MOJI = /[\u00C2-\u00F4](?:[\u0080-\u00BF]|[€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]){1,3}/g;
const demoji = (s) => s.replace(MOJI, (m) => { const b = Buffer.from([...m].map((c) => CP1252[c] ?? c.charCodeAt(0))), u = b.toString('utf8'); return u.includes('\uFFFD') ? m : u; });
const txt = (v) => { const s = demoji(String(v ?? '').trim()); return s && !/^\(?(unknown|tbd|n\/a|none|placeholder)\)?$/i.test(s) ? s : null; };
const SOVIET_END = '1991-12-26';

// uçuşlar: Dünya'dan kalkanlar (Ay'dan kalkışlar Apollo uçuşunun parçası)
const flights = L.filter((r) => ((r.pad && r.pad.location && r.pad.location.celestial_body) || {}).name !== 'Moon').map((r) => {
  const ss = r.rocket.spacecraft_stage || [], crew = [], land = new Set();
  for (const s of ss) { for (const c of s.launch_crew || []) if (!crew.some((x) => x[0] === c.astronaut.id)) crew.push([c.astronaut.id, c.role.role]); for (const c of s.landing_crew || []) land.add(c.astronaut.id); }
  const s0 = ss[0] || {}, mis = r.mission || {}, net = r.net || '';
  return {
    ll: r.id, name: txt(String(r.name).split(' | ')[1]) || txt(mis.name) || r.name, d: net.slice(0, 10), t: net.slice(11, 16) || null,
    tag: txt(r.launch_designator), sub: ((mis.orbit || {}).abbrev === 'Sub') ? 1 : 0, lv: txt(((r.rocket || {}).configuration || {}).full_name || ((r.rocket || {}).configuration || {}).name),
    lsp: txt((r.launch_service_provider || {}).name), pad: txt((r.pad || {}).name), loc: txt(((r.pad || {}).location || {}).name),
    ok: ((r.status || {}).abbrev || '').toLowerCase(), sc: txt((s0.spacecraft || {}).name), scType: txt(((s0.spacecraft || {}).spacecraft_config || {}).name),
    dest: txt(s0.destination), end: txt(s0.mission_end), dur: secs(s0.duration), orbit: txt((mis.orbit || {}).name), type: txt(mis.type), desc: txt(mis.description),
    crew, land: [...land],
  };
}).filter((f) => f.crew.length);
const flown = new Map(); for (const f of flights) for (const [a] of f.crew) { if (!flown.has(a)) flown.set(a, []); flown.get(a).push(f); }

// astronotlar: kısa ad adresi (çakışırsa LL2 kimliğiyle)
const seen = new Set();
const astronauts = A.map((a) => {
  let slug = slugify(a.name) || `a-${a.id}`; if (seen.has(slug)) slug = `${slug}-${a.id}`; seen.add(slug);
  const fs_ = (flown.get(a.id) || []).sort((x, y) => (x.d < y.d ? -1 : 1)), first = fs_[0] ? fs_[0].d : (a.first_flight || '').slice(0, 10) || null;
  const nat = (a.nationality || []).map((n) => n.alpha_2_code).filter((c) => /^[A-Z]{2}$/.test(c));
  // Sovyet dönemi: 1991 öncesi uçmuş Rus/Ukraynalı… kozmonotun ilk uyruğu Sovyetler Birliği (sonra da uçtuysa ikisi)
  const cc = nat.includes('RU') && first && first < SOVIET_END ? [...new Set(['SU', ...(fs_.some((f) => f.d >= SOVIET_END) ? ['RU'] : []), ...nat.filter((c) => c !== 'RU')])] : nat;
  // kurum: LL2 Sovyet dönemi kozmonotlarına sonradan kurulan Roscosmos'u yazar; yalnız 1992 öncesi uçmuşlarda kurum gösterilmez
  const sovietOnly = cc.includes('SU') && !cc.includes('RU') && txt((a.agency || {}).abbrev) === 'RFSA';
  return {
    id: a.id, slug, name: a.name, cc, ag: sovietOnly ? null : txt((a.agency || {}).abbrev), agName: sovietOnly ? null : txt((a.agency || {}).name), status: txt((a.status || {}).name), type: txt((a.type || {}).name),
    born: txt(a.date_of_birth), died: txt(a.date_of_death), tis: secs(a.time_in_space), eva: secs(a.eva_time), nf: fs_.length, nEva: a.spacewalks_count || 0,
    first, last: fs_.length ? fs_[fs_.length - 1].d : (a.last_flight || '').slice(0, 10) || null, flights: fs_.map((f) => f.ll), bio: txt(a.bio), wiki: txt(a.wiki),
  };
});
const slugOf = new Map(astronauts.map((a) => [a.id, a.slug]));
for (const f of flights) { f.crew = f.crew.map(([a, role]) => [slugOf.get(a) || `a-${a}`, role]); f.land = f.land.map((a) => slugOf.get(a) || `a-${a}`); }
for (const a of astronauts) delete a.id;

// denetim
const fl = (n) => flights.find((f) => f.name === n), as = (s) => astronauts.find((a) => a.slug === s);
const bad = [];
if (!fl('Vostok 1') || fl('Vostok 1').crew[0][0] !== 'yuri-gagarin') bad.push('Vostok 1');
if (!fl('Apollo 11') || fl('Apollo 11').crew.length !== 3 || fl('Apollo 11').tag !== '1969-059') bad.push('Apollo 11');
if (!as('yuri-gagarin') || !as('yuri-gagarin').cc.includes('SU')) bad.push('Gagarin uyruğu');
if (!as('neil-armstrong') || as('neil-armstrong').nf !== 2) bad.push('Armstrong uçuşları');
if (flights.filter((f) => f.sub).length < 80) bad.push('alt yörünge az');
if (bad.length) { console.error(`insanli yazılmadı: ${bad.join(', ')}`); process.exit(1); }
// önceki dosyayla: uçuş ve astronot sayısı yalnız artar (LL2 tek tük yinelenen kaydı silebilir)
if (fs.existsSync(OUT)) { const e = JSON.parse(fs.readFileSync(OUT, 'utf8')); if (flights.length < e.flights.length - 2 || astronauts.length < e.astronauts.length - 5) { console.error(`insanli yazılmadı: kayıt azaldı (${e.flights.length} uçuş, ${e.astronauts.length} astronot → ${flights.length}, ${astronauts.length})`); process.exit(1); } }
fs.writeFileSync(OUT, JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), source: 'The Space Devs, Launch Library 2 (ll.thespacedevs.com)', flights, astronauts }) + '\n');
const summary = `${flights.length} insanlı uçuş (${flights.filter((f) => f.sub).length} alt yörünge), ${astronauts.length} astronot (${astronauts.filter((a) => a.nf).length} uçmuş).`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### İnsanlı uçuşlar\n\n${summary}\n`);
