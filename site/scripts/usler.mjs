// lookstar19 fırlatma üsleri: 1957'den bu yana her yörünge/derin uzay fırlatmasının (GCAT launch.tsv, LaunchCode O/D) yapıldığı üs,
//   rampa, araç, görev, ulaşılan yörünge eğimi, yük sayısı ve sonuç; üs ve rampa koordinatları GCAT sites.tsv ve lp.tsv'den, eğim ve yükler satcat.tsv'den.
// GCAT aynı üssü dönemine ya da işletmecisine göre ayrı kodlarla tutar (Baykonur: NIIP-5, GIK-5; Plesetsk: NIIP-53, GIK-1, GNIIPV …):
//   kısa adı (ShortName) aynı olanlar tek üs sayılır; ayrıca BIRLES'teki ad değişiklikleri birleştirilir, AYIR'dakiler ayrılır. Ülke, üssün bugün
//   bulunduğu ülkedir (ISO 3166).
// GCAT listesinde yerden hiç ayrılmamış kayıtlar da vardır (LaunchCode ikinci harfi E: rampada patlama, A: ateşleme sonrası iptal; "no launch
//   occurred, but included for completeness"). Bunlar fırlatma sayılmaz: üssün "aborts" listesine ayrı yazılır.
// Kaynak: GCAT, J. McDowell (planet4589.org), CC BY 4.0. Kullanım (depo kökünden): node site/scripts/usler.mjs [--yerel klasör] [--rapor rapor.md]
//   --yerel: launch.tsv, sites.tsv, lp.tsv, satcat.tsv, satcat100k.tsv, orgs.tsv önceden indirilmişse o klasörden okunur (vekilli ortamlar)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gcatDate } from '../lib/sat.js';
import { ccKeys } from '../lib/country.js';
import { gcatOku, oncekiSatir, gcatGuncel } from './gcat.mjs';
import { rocketSlug } from '../lib/rockets-match.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'site/data/sites.json');
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), YEREL = arg('--yerel'), RAPOR = arg('--rapor');
const num = (v) => { const s = String(v ?? '').trim().replace(/[?~]$/, ''); return s && s !== '-' && Number.isFinite(+s) ? +s : null; };
const txt = (v) => { const s = String(v ?? '').trim(); return s && s !== '-' ? s : null; };

// satcat100k: 100.000 üstü NORAD numaralı (son aylarda kataloglanan) nesneler; ana katalog bunları içermez
const { text, rows, gcatRows } = await gcatOku(['launch/launch.tsv', 'tables/sites.tsv', 'tables/lp.tsv', 'cat/satcat.tsv', 'cat/satcat100k.tsv', 'tables/orgs.tsv'], { yerel: YEREL, onceki: oncekiSatir(OUT) });
const orgs = new Map(rows['orgs.tsv'].map((r) => [r.Code, r]));
const updated = gcatGuncel(text['launch.tsv']);
const launches = rows['launch.tsv'], sites = new Map(rows['sites.tsv'].map((r) => [r.Site, r]));
const pads = new Map(rows['lp.tsv'].map((r) => [`${r.Site}|${r.Code}`, r]));
// ulaşılan eğim: fırlatma kaydında (Inc) yoksa o fırlatmanın katalogdaki ilk roket gövdesinin (üst kademe: fırlatma yörüngesinde kalır) eğimi;
// o da yoksa ilk yükün. Yükün sonraki eğimi fırlatmayı değil kendi manevrasını gösterebilir (yer eşzamanlı uydular ~0°), bu yüzden son seçenek.
// Yük sayısı: katalogda Type'ı P ile başlayan nesneler.
const sat = [...rows['satcat.tsv'], ...rows['satcat100k.tsv']], byTag = new Map();
for (const o of sat) {
  const tag = txt(o.Launch_Tag), ty = String(o.Type || '').trim(), inc = num(o.Inc); if (!tag) continue;
  const r = byTag.get(tag) || { incR: null, incP: null, np: 0 };
  if (/^R/.test(ty) && r.incR == null && inc != null) r.incR = inc;
  if (/^P/.test(ty)) { r.np++; if (r.incP == null && inc != null) r.incP = inc; }
  byTag.set(tag, r);
}

// aynı yerin farklı kısa adları (GCAT kısa adı → üs). Point Arguello 1964'te Vandenberg'e katıldı; Kagoshima Uzay Merkezi 2003'ten beri Uchinoura.
const BIRLES = { 'Wallops I': 'Wallops', 'Wallops MARS': 'Wallops', Kagoshima: 'Uchinoura', 'Spaceport Florida': 'Canaveral', 'Pt Arguello': 'Vandenberg' };
// GCAT'in aynı kısa adla andığı ayrı yerler (üs kodu → üs): Sohae batı kıyısında, Tonghae (Musudan-ri) 430 km doğuda
const AYIR = { SOHAE: 'Sohae' };
// üssün bugün bulunduğu ülke (ISO 3166-1 alfa-2; GCAT'in devlet kodu tarihseldir: SU, J, GUF …). Deniz bölgeleri: işletmecinin ülkesi, deniz=true
const ULKE = {
  Plesetsk: 'RU', 'Kapustin Yar': 'RU', Vostochniy: 'RU', Svobodniy: 'RU', Yasniy: 'RU', 'Barents Sea': 'RU', Baykonur: 'KZ',
  Canaveral: 'US', Kennedy: 'US', Vandenberg: 'US', Wallops: 'US', Kodiak: 'US', Starbase: 'US', 'China Lake': 'US', 'Edwards AFB': 'US', Mojave: 'US', Kauai: 'US',
  Kourou: 'GF', Jiuquan: 'CN', Xichang: 'CN', Taiyuan: 'CN', Wenchang: 'CN', 'Hainan CLS': 'CN', 'Huang Hai': 'CN', Yangjiang: 'CN', 'East China Sea': 'CN',
  Sriharikota: 'IN', Tanegashima: 'JP', Uchinoura: 'JP', Kii: 'JP', Mahia: 'NZ', Kirimati: 'KI', Semnan: 'IR', Shahroud: 'IR', Palmachim: 'IL', Kwajalein: 'MH',
  'San Marco': 'KE', Naro: 'KR', Jeju: 'KR', Tonghae: 'KP', Sohae: 'KP', Woomera: 'AU', Bowen: 'AU', Hammaguir: 'DZ', Alcantara: 'BR', Andoya: 'NO', Gando: 'ES', Newquay: 'GB',
};
const DENIZ = new Set(['Kirimati', 'Barents Sea', 'East China Sea', 'Huang Hai', 'Yangjiang', 'Jeju']);
// üssün bilinen ve resmî adı: { en, tr (iki dilde ayrıysa), full }. GCAT kısa adları Rusça/Çince çeviriyazıdır, uzun adları da çoğu kez eski dönemindir
const AD = {
  Plesetsk: { full: 'Plesetsk Cosmodrome, Arkhangelsk Oblast, Russia' }, Baykonur: { en: 'Baikonur', tr: 'Baykonur', full: 'Baikonur Cosmodrome, Kazakhstan' },
  Canaveral: { en: 'Cape Canaveral', full: 'Cape Canaveral Space Force Station, Florida' }, Kennedy: { en: 'Kennedy Space Center', tr: 'Kennedy Uzay Merkezi', full: 'NASA John F. Kennedy Space Center, Florida' },
  Vandenberg: { full: 'Vandenberg Space Force Base, California' }, Kourou: { full: 'Guiana Space Centre (CSG), Kourou, French Guiana' }, Jiuquan: { full: 'Jiuquan Satellite Launch Center, Inner Mongolia, China' },
  Xichang: { full: 'Xichang Satellite Launch Center, Sichuan, China' }, Taiyuan: { full: 'Taiyuan Satellite Launch Center, Shanxi, China' }, Wenchang: { full: 'Wenchang Space Launch Site, Hainan, China' },
  'Hainan CLS': { en: 'Hainan Commercial', tr: 'Hainan Ticari', full: 'Hainan Commercial Space Launch Site, Wenchang, China' }, Sriharikota: { full: 'Satish Dhawan Space Centre, Sriharikota, Andhra Pradesh, India' },
  'Kapustin Yar': { full: 'Kapustin Yar, Astrakhan Oblast, Russia' }, Tanegashima: { full: 'Tanegashima Space Center, Kagoshima Prefecture, Japan' },
  Uchinoura: { full: 'Uchinoura Space Center, Kagoshima Prefecture, Japan (Kagoshima Space Center until 2003)' }, Kii: { en: 'Spaceport Kii', full: 'Spaceport Kii, Kushimoto, Wakayama Prefecture, Japan' },
  Vostochniy: { en: 'Vostochny', tr: 'Vostoçnıy', full: 'Vostochny Cosmodrome, Amur Oblast, Russia' }, Svobodniy: { en: 'Svobodny', tr: 'Svobodnıy', full: 'Svobodny Cosmodrome, Amur Oblast, Russia' }, Yasniy: { en: 'Yasny', tr: 'Yasnıy', full: 'Dombarovsky Air Base, Yasny, Orenburg Oblast, Russia' },
  Kirimati: { en: 'Sea Launch (Pacific)', tr: 'Sea Launch (Pasifik)', full: 'Sea Launch zone on the equator at 154° W, near Kiritimati, Pacific Ocean' }, 'Huang Hai': { en: 'Yellow Sea', tr: 'Sarı Deniz', full: 'Sea launch zones in the Yellow Sea, China' },
  'East China Sea': { tr: 'Doğu Çin Denizi' }, 'Barents Sea': { tr: 'Barents Denizi', full: 'Submarine launch area, Barents Sea' }, Kodiak: { full: 'Pacific Spaceport Complex – Alaska, Kodiak Island (Kodiak Launch Complex until 2016)' },
  Tonghae: { full: 'Tonghae Satellite Launching Ground, Musudan-ri, North Korea' }, Sohae: { full: 'Sohae Satellite Launching Station, Tongchang-ri, North Korea' }, Naro: { full: 'Naro Space Center, Goheung, South Korea' },
  Alcantara: { en: 'Alcântara', full: 'Alcântara Launch Center, Maranhão, Brazil' }, Andoya: { en: 'Andøya', full: 'Andøya Spaceport, Nordland, Norway' },
};
// GCAT üst kuruluşu üssün kuruluşundaki kurumdur ve sonradan güncellenmez; bugünkü işletmeci (orgs.tsv kodu): JAXA 2003'te NASDA ile ISAS'ı
// birleştirdi, Baykonur ve Vostoçnıy Roskosmos'undur
const ISLETMECI = { Tanegashima: 'JAXA', Uchinoura: 'JAXA', Baykonur: 'ROSK', Vostochniy: 'ROSK' }, KURUM = { ROSK: 'State Space Corporation Roscosmos', VMF: 'Soviet and Russian Navy' };
const outcome = (code) => { const c = String(code || '').trim()[1]; return c === 'S' ? 'S' : c === 'F' ? 'F' : c === 'E' ? 'E' : c === 'A' ? 'A' : 'U'; };
const slugOf = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const orbital = launches.filter((l) => /^[OD]/.test(l.LaunchCode || ''));
const groups = new Map(), unknown = [];
for (const l of orbital) {
  let code = txt(l.Launch_Site); if (code === 'TYSC?') code = 'TYSC';                      // GCAT'te kuşkulu işaretli tek kayıt: Taiyuan
  const s = sites.get(code); if (!s) { unknown.push(l.Launch_Tag); continue; }
  const short = txt(s.ShortName) || code, key = AYIR[code] || BIRLES[short] || short;
  const g = groups.get(key) || { key, codes: new Set(), names: new Set(), site: s, rows: [] };
  g.codes.add(code); g.names.add(txt(s.Name)); g.rows.push({ l, s, code }); groups.set(key, g);
}
const out = [];
for (const g of groups.values()) {
  const padStat = new Map(), lvStat = new Map(), byYear = {};
  // rampa kaydı: GCAT rampayı üssün tek bir dönem koduyla yazar, fırlatmalar ise kendi döneminin koduyla (SLC4E: rampa VS, fırlatma VSFBS); fırlatmanın
  // kodunda yoksa üssün öteki kodlarına bakılır. Kuşku işareti ("LC43/4?") rampanın adı değildir
  const padOf = (code, pc) => { const c = pc.replace(/\s*\?$/, ''); for (const k of [code, ...g.codes]) { const p = pads.get(`${k}|${c}`); if (p) return p; } return null; };
  const all = g.rows.map(({ l, code }) => {
    const d = gcatDate(l.Launch_Date), pc = txt(l.Launch_Pad), lv = txt(l.LV_Type);
    const air = txt(l.Platform) && !/^(MLP|LUT|ML)/.test(l.Platform.trim()) ? txt(l.Platform) : null;  // uçak, gemi, platform (seyyar kule değil)
    const tg = txt(l.Launch_Tag), c = byTag.get(tg) || {}, inc = num(l.Inc) ?? c.incR ?? c.incP ?? null;
    return { code, tag: tg, d: d && d.iso, t: d && d.time, ...(d && d.time && d.uncertain ? { u: 1 } : {}), lv, v: txt(l.Variant), m: txt(l.Mission) || txt(l.Flight), pad: pc && pc.replace(/\s+/g, ' ').replace(/ \?$/, '?'), inc, np: c.np || 0, o: outcome(l.LaunchCode), deep: /^D/.test(l.LaunchCode), air };
  }).filter((x) => x.d).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : String(a.t).localeCompare(String(b.t))));
  const L = [], aborts = [];
  for (const { code, ...x } of all) {
    if (x.o === 'E' || x.o === 'A') { aborts.push({ tag: x.tag, d: x.d, t: x.t, lv: x.lv, m: x.m, pad: x.pad, o: x.o }); continue; }
    L.push(x); lvStat.set(x.lv, (lvStat.get(x.lv) || 0) + 1); byYear[x.d.slice(0, 4)] = (byYear[x.d.slice(0, 4)] || 0) + 1;
    const p = x.pad ? padOf(code, x.pad) : null; if (!p) continue;
    const pk = `${p.Site}|${p.Code}`, ps = padStat.get(pk) || { code: txt(p.Code), name: txt(p.ShortName) || txt(p.Name) || x.pad, lat: num(p.Latitude), lon: num(p.Longitude), n: 0, first: x.d, last: x.d };
    ps.n++; ps.last = x.d; padStat.set(pk, ps);
  }
  if (!L.length) continue;
  // üs konumu: fırlatma sayısıyla ağırlıklı rampa ortalaması (rampa koordinatı yoksa GCAT üs koordinatı)
  const P = [...padStat.values()].filter((p) => p.lat != null && p.lon != null), w = P.reduce((n, p) => n + p.n, 0);
  const lat = w ? P.reduce((s, p) => s + p.lat * p.n, 0) / w : num(g.site.Latitude), lon = w ? P.reduce((s, p) => s + p.lon * p.n, 0) / w : num(g.site.Longitude);
  const name = g.key, ok = L.filter((x) => x.o === 'S').length, bad = L.filter((x) => x.o === 'F').length;
  // işletmeci: en son fırlatma yapılan GCAT kodunun üst kuruluşu (Parent → orgs.tsv; İngilizce adı, sınıfı B ticari / C sivil / D savunma);
  // üst kuruluş bir devletse (Type CY) işletmeci yazılmaz. Kullanımda: kodların en erken TStart'ı ile ilk fırlatma yılının küçüğü
  const lastCode = all[all.length - 1].code, par = ISLETMECI[g.key] || txt(sites.get(lastCode).Parent), og = par ? orgs.get(par) : null;
  const operator = og && !/^CY/.test(String(og.Type || '').trim()) ? { short: txt(og.ShortName) || par, name: KURUM[par] || txt(og.EName) || txt(og.Name) || null, code: par, cls: /^[BCD]$/.test(String(og.Class || '').trim()) ? og.Class.trim() : null } : null;
  const ys = [...g.codes].map((c) => +(String(sites.get(c).TStart || '').match(/^\d{4}/) || [0])[0]).filter((y) => y > 1900);
  out.push({
    slug: slugOf(name), name, ...(AD[name]?.en ? { en: AD[name].en } : {}), ...(AD[name]?.tr ? { tr: AD[name].tr } : {}), full: AD[name]?.full || [...g.names].filter(Boolean)[0] || name, gcat: [...g.codes].sort(), cc: ULKE[name] || null, sea: DENIZ.has(name),
    operator, established: Math.min(...ys, +L[0].d.slice(0, 4)),
    lat: lat == null ? null : +lat.toFixed(4), lon: lon == null ? null : +lon.toFixed(4),
    stats: { total: L.length, success: ok, failure: bad, deep: L.filter((x) => x.deep).length, first: L[0].d, last: L[L.length - 1].d },
    byYear, rockets: [...lvStat.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => ({ name: n, n: c, slug: rocketSlug(n) })),
    pads: [...padStat.values()].sort((a, b) => b.n - a.n).map((p) => ({ ...p, lat: p.lat == null ? null : +p.lat.toFixed(4), lon: p.lon == null ? null : +p.lon.toFixed(4) })),
    launches: L, ...(aborts.length ? { aborts } : {}),
  });
}
out.sort((a, b) => b.stats.total - a.stats.total || a.name.localeCompare(b.name));

// ULKE'de olmayan yeni üs: ülke GCAT'in devlet kodundan (yeni üslerde bugünkü ülkedir); bütün haftalık veri bu yüzden durmaz, raporda yazılır
const yeni = [];
for (const s of out) if (!s.cc) { const c = ccKeys([txt(sites.get(s.gcat[0]).StateCode)])[0]; if (/^[A-Z]{2}$/.test(c || '') && c !== 'SU') { s.cc = c; yeni.push(`${s.name} (${c})`); } }
// doğrulama: tekil adres, koordinat, ülke, toplam; tutmazsa yazılmaz
const errors = [], seen = new Set(), total = out.reduce((n, s) => n + s.stats.total, 0);
for (const s of out) {
  if (seen.has(s.slug)) errors.push(`${s.name}: adres çakışması`); seen.add(s.slug);
  if (!(Math.abs(s.lat) <= 90 && Math.abs(s.lon) <= 180)) errors.push(`${s.name}: koordinat yok`);
  if (s.stats.success + s.stats.failure + s.launches.filter((x) => x.o === 'U').length !== s.stats.total) errors.push(`${s.name}: sonuçlar toplamı tutmuyor`);
  if (!s.cc) errors.push(`${s.name}: ülke eşlemesi yok (ULKE'ye ekleyin)`);
}
if (unknown.length > 5) errors.push(`üs kodu bulunamayan ${unknown.length} fırlatma`);
if (out.length < 40 || total < 7000) errors.push(`beklenenden az: ${out.length} üs, ${total} fırlatma`);
let prev = null; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch { /* ilk çalıştırma */ }
if (prev && total < prev.total) errors.push(`fırlatma sayısı azaldı: ${prev.total} → ${total}`);
// yük ve rampa bağları ayrı tablolardan gelir: toplam fırlatma tutsa da onlar eksilebilir
const nP = (S) => S.reduce((n, s) => n + s.launches.reduce((a, l) => a + (l.np || 0), 0), 0), nR = (S) => S.reduce((n, s) => n + s.pads.length, 0);
if (prev && (nP(out) < nP(prev.sites) * 0.998 || nR(out) < nR(prev.sites) - 5)) errors.push(`yük ya da rampa azaldı: ${nP(prev.sites)} yük, ${nR(prev.sites)} rampa → ${nP(out)}, ${nR(out)}`);
if (errors.length) { console.error(`veri yazılmadı:\n${errors.map((x) => `  - ${x}`).join('\n')}`); process.exit(1); }
fs.writeFileSync(OUT, JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), source: 'GCAT, J. McDowell, planet4589.org (CC BY 4.0)', updated, gcatRows, total, sites: out }) + '\n');
const summary = `${out.length} fırlatma üssü, ${total} yörünge/derin uzay fırlatması (1957–); GCAT ${updated}.${prev ? ` Önceki: ${prev.total}.` : ''}${yeni.length ? ` YENİ ÜS, adı ve ülkesi denetlenmeli (usler.mjs ULKE, AD): ${yeni.join(', ')}.` : ''}`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Fırlatma üsleri\n\n${summary}\n`);
