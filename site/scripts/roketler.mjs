// lookstar19 roket verisi: 2020'den bu yana yörüngeye ya da derin uzaya fırlatma yapmış her araç (GCAT LV_Type) için
//   ölçüler: GCAT lv.tsv (boy, çap, kütle, taşıma kapasitesi, kalkış itkisi) ve lvs.tsv + stages.tsv (kademeler: boy, çap, çokluk = yan itici sayısı)
//   kademe ayrıntısı: stages.tsv (dolu kütle t, kuru kütle kg, vakum ve deniz seviyesi itkisi kN, yanma süresi s) ve engines.tsv (oksitleyici,
//   yakıt, motor itkisi, Isp, yanma süresi, yanma odası sayısı; katılarda dolu kütle). GCAT'in "?" işaretli değerleri q listesinde belirtilir.
//   Elle derlenen ayrıntı (tank düzeni, parçalar, üretici kaynakları) ayrı dosyada: data/rocket-detail.json; bu betik ona dokunmaz.
//   tarihçe: GCAT launch.tsv'deki bütün yörünge/derin uzay fırlatmaları (tarih, uçuş, görev, yer, sonuç)
// Kaynak: GCAT, J. McDowell (planet4589.org), CC BY 4.0. Füzeler ve sondaj roketleri (LaunchCode O/D dışı) alınmaz.
// Model çizimi bu ölçülerden yapılır (components/RocketModel.jsx): "ölçülerden çizim", gerçek bir 3B model değil.
// Kullanım (depo kökünden): node site/scripts/roketler.mjs [--yerel klasör] [--rapor rapor.md]
//   --yerel: launch, lv, lvs, stages, orgs, sites, engines .tsv önceden indirilmişse o klasörden okunur (vekilli ortamlar)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gcatDate } from '../lib/sat.js';
import { gcatOku, oncekiSatir, gcatGuncel } from './gcat.mjs';
import { rocketSlug } from '../lib/rockets-match.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'site/data/rockets.json');
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), YEREL = arg('--yerel'), RAPOR = arg('--rapor');
const SINCE = '2020';
const num = (v) => { const s = String(v ?? '').trim().replace(/[?~]$/, ''); return s && s !== '-' && Number.isFinite(+s) ? +s : null; };
const txt = (v) => { const s = String(v ?? '').trim(); return s && s !== '-' ? s : null; };
const unsure = (v, flag) => /\?/.test(String(v ?? '')) || /\?/.test(String(flag ?? ''));
// GCAT değeri ve belirsizlik işareti: { alan: sayı } ve "?" ise q'ya alan adı
// GCAT'te 0 "bilinmiyor" yerine de kullanılır (Isp 0, kuru kütle 0): sıfır alınmaz
const pick = (o, q, k, v, flag) => { const n = num(v); if (n == null || n === 0) return; o[k] = n; if (unsure(v, flag)) q.push(k); };

// lv/lvs: araç ve kademe bileşimi; stages, engines: kademe ve motor kaydı. Her tablo tam indiyse kullanılır (scripts/gcat.mjs)
const { text, rows, gcatRows } = await gcatOku(['launch/launch.tsv', 'tables/lv.tsv', 'tables/lvs.tsv', 'tables/stages.tsv', 'tables/orgs.tsv', 'tables/sites.tsv', 'tables/engines.tsv'], { yerel: YEREL, onceki: oncekiSatir(OUT) });
const updated = gcatGuncel(text['launch.tsv']);
const launches = rows['launch.tsv'], lv = rows['lv.tsv'], lvs = rows['lvs.tsv'], stages = new Map(rows['stages.tsv'].map((r) => [r.Stage_Name, r]));
const orgs = new Map(rows['orgs.tsv'].map((r) => [r.Code, r])), sites = new Map(rows['sites.tsv'].map((r) => [r.Site, r]));
const engines = new Map(rows['engines.tsv'].map((r) => [String(r.Name || '').trim(), r]));
// motor kaydı (engines.tsv): itki kN (tipik; varsa vakum), Isp s (varsa vakum; IspFlag "s" deniz seviyesi), süre s, oda sayısı, katılarda dolu kütle kg
const engineRec = (name) => {
  const e = engines.get(txt(name) || ''); if (!e) return null;
  const q = [], o = { ox: txt(e.Oxidizer)?.replace(/\?$/, '') || null, fuel: txt(e.Fuel)?.replace(/\?$/, '') || null, group: txt(e.Group) };
  if (unsure(e.Oxidizer) || unsure(e.Fuel)) q.push('prop');
  pick(o, q, 'thrust', e.Thrust, e.TFlag); pick(o, q, 'isp', e.Isp, e.IspFlag && e.IspFlag.trim() !== 's' ? e.IspFlag : ''); pick(o, q, 'dur', e.Duration, e.DurFlag);
  pick(o, q, 'mass', e.Mass, e.MFlag); pick(o, q, 'impulse', e.Impulse, e.ImpFlag);
  if (String(e.IspFlag || '').trim() === 's' && o.isp != null) o.ispSL = true;
  o.chambers = num(e.Chambers) || 1;
  const mk = txt(e.Manufacturer); if (mk && !unsure(mk)) o.mk = mk;                    // kurum kodu; adı lib/motor.js'te
  if (q.length) o.q = q;
  return o;
};

const orbital = launches.filter((l) => /^[OD]/.test(l.LaunchCode || ''));
const active = new Set(orbital.filter((l) => (l.Launch_Date || '') >= SINCE).map((l) => l.LV_Type));
const orgName = (codes) => (txt(codes) ? codes.split('/').map((c) => { const o = orgs.get(c.trim()); return o ? txt(o.ShortName) || txt(o.Name) || c : c; }) : []);
// üreticilerin devleti (GCAT orgs StateCode; "?" atılır): roketin ülkesi bundan (lib/country.js, lib/rockets.js rocketCountries)
const makerState = (codes) => [...new Set((txt(codes) || '').split('/').map((c) => { const o = orgs.get(c.trim()); return o && txt(o.StateCode) ? o.StateCode.replace(/[?*\s]/g, '') : null; }).filter(Boolean))];
const outcome = (code) => { const c = String(code || '').trim()[1]; return c === 'S' ? 'S' : c === 'F' ? 'F' : c === 'E' ? 'E' : 'U'; };

// GCAT Falcon Heavy'ye 2010'daki ilk Falcon 9'un kademelerini (Merlin 1C) bağlar; uçan araç Merlin 1D'li (en.wikipedia.org/wiki/Falcon_Heavy).
// Kademe kaydı GCAT'in kendi güncel Falcon 9 satırından okunur
const KADEME = { 'Falcon Heavy': { 'Falcon 9 St 1': 'Falcon 9 St 1/1D-5', 'Falcon 9 St 2': 'Falcon 9 St 2/1D-5' } };
const vehicles = [];
for (const name of active) {
  const hist = orbital.filter((l) => l.LV_Type === name).sort((a, b) => num(a.Launch_JD) - num(b.Launch_JD));
  // çizim için varyant: son iki yılda en sık uçan (yoksa son uçuşunki); lv.tsv'de o varyantın satırı yoksa adın ilk satırı
  const recent = hist.slice(-Math.max(5, Math.ceil(hist.length / 4))), freq = new Map();
  for (const l of recent) { const v = txt(l.Variant) || '-'; freq.set(v, (freq.get(v) || 0) + 1); }
  const variant = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const rows = lv.filter((r) => r.LV_Name === name), row = rows.find((r) => (txt(r.LV_Variant) || '-') === variant) || rows.find((r) => !txt(r.LV_Variant)) || rows[0];
  if (!row) continue;
  const stRows = lvs.filter((r) => r.LV_Name === name && (txt(r.LV_Variant) || '-') === (txt(row.LV_Variant) || '-'));
  const st = stRows.filter((r) => r.Dummy !== 'D' && r.Dummy !== 'Y').map((r) => {
    const ad = KADEME[name]?.[txt(r.Stage_Name)] || r.Stage_Name, s = stages.get(ad) || {};
    const o = { no: String(r.Stage_No).trim(), name: txt(ad), mult: num(r.Multiplicity) || 1, length: num(s.Length), diameter: num(s.Diameter),
      mass: num(s.Launch_Mass), thrust: num(s.Thrust), engine: txt(s.Engine), neng: num(s.NEng) };
    if (!/^[0-9]$/.test(o.no)) return o;                                // kaporta, uçak, ara parça: ayrıntı yok
    const q = [];
    pick(o, q, 'dry', s.Dry_Mass, s.Dry_Mass_Flag); pick(o, q, 'thrustSL', s.ThrustSL, s.ThrustSL_Flag); pick(o, q, 'dur', s.Duration);
    for (const [k, f] of [['length', s.Length_Flag], ['diameter', s.Diameter_Flag], ['mass', s.Launch_Mass_Flag], ['thrust', s.Thrust_Flag]]) if (o[k] != null && unsure('', f)) q.push(k);
    if (q.length) o.q = q;
    const e = engineRec(s.Engine); if (e) o.eng = e;
    return o;
  });
  const site = (code) => { const s = sites.get(txt(code)); return s ? txt(s.ShortName) || txt(s.Name) : txt(code); };
  const L = hist.map((l) => {
    const d = gcatDate(l.Launch_Date);
    return { tag: txt(l.Launch_Tag), date: d && d.iso, time: d && d.time, variant: txt(l.Variant), flight: txt(l.Flight_ID), mission: txt(l.Mission) || txt(l.Flight), site: site(l.Launch_Site), pad: txt(l.Launch_Pad), outcome: outcome(l.LaunchCode) };
  }).filter((l) => l.date);
  const ok = L.filter((l) => l.outcome === 'S').length, bad = L.filter((l) => l.outcome === 'F').length;
  vehicles.push({
    slug: rocketSlug(name), name, family: txt(row.LV_Family), manufacturer: orgName(row.LV_Manufacturer), state: makerState(row.LV_Manufacturer), variant: txt(row.LV_Variant),
    spec: { length: num(row.Length), diameter: num(row.Diameter), launchMass: num(row.Launch_Mass), leo: num(row.LEO_Capacity), gto: num(row.GTO_Capacity), thrust: num(row.TO_Thrust),
      minStage: num(row.LV_Min_Stage), maxStage: num(row.LV_Max_Stage), stages: st },
    stats: { total: L.length, success: ok, failure: bad, first: L[0] && L[0].date, last: L[L.length - 1] && L[L.length - 1].date },
    launches: L,
  });
}
vehicles.sort((a, b) => b.stats.total - a.stats.total || a.name.localeCompare(b.name));
// doğrulama: tekil adres, ölçüler, kademeler; tutmazsa yazılmaz
const errors = [], slugs = new Set();
for (const v of vehicles) {
  if (slugs.has(v.slug)) errors.push(`${v.name}: adres çakışması (${v.slug})`); slugs.add(v.slug);
  if (!(v.spec.length > 0 && v.spec.diameter > 0)) errors.push(`${v.name}: boy/çap yok`);
  if (!v.spec.stages.some((s) => /^[1-9]$/.test(s.no))) errors.push(`${v.name}: kademe yok`);
  for (const s of v.spec.stages.filter((x) => /^[0-9]$/.test(x.no))) if (s.dry != null && s.mass != null && s.dry > s.mass * 1000) errors.push(`${v.name} ${s.name}: kuru kütle dolu kütleden büyük`);
  if (!(v.stats.total > 0)) errors.push(`${v.name}: uçuş yok`);
  if (!v.state.length) errors.push(`${v.name}: üretici ülkesi yok`);
}
const drop = vehicles.filter((v) => !(v.spec.length > 0 && v.spec.diameter > 0) || !v.spec.stages.some((s) => /^[1-9]$/.test(s.no)));
const keep = vehicles.filter((v) => !drop.includes(v));
// önceki dosyayla: SINCE sabit olduğu için araç ve fırlatma sayısı yalnız artar; belirgin azalma kaynağın bozuk olduğunu gösterir
let prev = null; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* ilk çalıştırma */ }
const nFl = (x) => x.reduce((n, v) => n + v.stats.total, 0);
if (prev && (keep.length < prev.vehicles.length - 2 || nFl(keep) < nFl(prev.vehicles) - 5)) errors.push(`kayıt azaldı: ${prev.vehicles.length} araç, ${nFl(prev.vehicles)} fırlatma → ${keep.length}, ${nFl(keep)}`);
if (keep.length < 60 || errors.filter((e) => /çakışma|uçuş yok|azaldı/.test(e)).length) { console.error(`veri yazılmadı:\n${errors.map((x) => `  - ${x}`).join('\n')}`); process.exit(1); }
const next = { retrieved: new Date().toISOString().slice(0, 10), source: 'GCAT, J. McDowell, planet4589.org (CC BY 4.0)', updated, since: SINCE, gcatRows, vehicles: keep };
fs.writeFileSync(OUT, JSON.stringify(next) + '\n');
const stN = keep.flatMap((v) => v.spec.stages.filter((x) => /^[0-9]$/.test(x.no))), engN = stN.filter((x) => x.eng && (x.eng.fuel || x.eng.ox)).length;
const summary = `${keep.length} roket (${SINCE}'den bu yana yörünge fırlatması yapmış); ${keep.reduce((n, v) => n + v.stats.total, 0)} fırlatma; GCAT motor kaydı olan kademe ${engN}/${stN.length}; ölçüsü eksik olduğu için çizilmeyen ${drop.length}: ${drop.map((v) => v.name).join(', ') || '—'}. GCAT ${updated}.`;
console.log(`${summary}\n→ ${path.relative(ROOT, OUT)}`);
if (RAPOR) fs.writeFileSync(RAPOR, `${summary}\n`);
