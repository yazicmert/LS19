// Siteyle gönderilen veri dosyalarının sağlığı (web/data, web/models/ast): biçim, olanaksız değer, dosyalar arası kimlik eşleşmesi, kaynak bildirimi.
// Ağa çıkmaz. Tek dosyanın kendi sınamaları kendi testindedir (test_launchdb, test_payloads, test_pads, test_neoepok, test_damit, test_ephstore …);
// burası onların bakmadığı ortak kurallardır. Verinin bugünkü yaşı yalnız yazılır, hata sayılmaz: takvim ilerledi diye test düşmesin.
import fs from 'node:fs';
import { check, bitir, okuJson } from './denetim.js';
import { MODELS } from '../js/satcatalog.js';
import { OTO } from '../js/satcatalog_oto.js';
import { LUNAR_SITES } from '../js/moonsite.js';
import { appSrc } from './appsrc.js';

const WEB = new URL('../', import.meta.url), oku = (p) => fs.readFileSync(new URL(p, WEB), 'utf8'), GUN = 864e5;
const arada = (x, a, b) => Number.isFinite(x) && x >= a && x <= b, ilk = (L, n = 5) => (L.length ? ': ' + L.slice(0, n).map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' · ') : '');

// ---------------------------------------------------------------- bütün JSON dosyaları
const jsonlar = []; const gez = (d) => { for (const e of fs.readdirSync(new URL(d, WEB), { withFileTypes: true })) if (e.isDirectory()) { if (e.name !== 'cache') gez(d + e.name + '/'); } else if (/\.json$/.test(e.name)) jsonlar.push(d + e.name); };
gez('data/'); gez('models/');
{ const kotu = [], tara = (v, yol) => { if (typeof v === 'number') { if (!Number.isFinite(v)) kotu.push(yol); } else if (typeof v === 'string') { if (v === 'NaN' || v === 'undefined' || v === 'null' || v.includes('\ufffd')) kotu.push(`${yol} "${v}"`); } else if (v) for (const k in v) tara(v[k], yol + '/' + k); };
  for (const f of jsonlar) { try { tara(JSON.parse(oku(f)), f); } catch (e) { kotu.push(`${f}: ${e.message}`); } }
  check(`${jsonlar.length} JSON dosyası çözülür; sonsuz sayı, "NaN"/"undefined" metni ve bozuk karakter yok${ilk(kotu)}`, jsonlar.length > 80 && !kotu.length); }
{ const kunye = fs.readFileSync(new URL('../LICENSE', WEB), 'utf8') + fs.readFileSync(new URL('../README.md', WEB), 'utf8');
  const URETILEN = new Set(['design_default.json', 'designs_default.json', 'cache', 'rocsim_eph_2026Q4.json']);                 // projenin kendi hesabı (make_designs.js) ve test başvurusu
  const yok = fs.readdirSync(new URL('data/', WEB)).filter((f) => !URETILEN.has(f) && !kunye.includes('data/' + f)); for (const f of ['msis_data.js', 'moongrav_data.js']) if (!kunye.includes('js/' + f)) yok.push(f);
  check(`her üçüncü taraf veri dosyasının kaynağı LICENSE ya da README'de yazar${ilk(yok)}`, !yok.length); }

// ---------------------------------------------------------------- fırlatmalar ve yükler
const db = okuJson('../data/launchdb.json'), c = db.c, n = c.t.length, yukler = [];
for (const f of jsonlar.filter((x) => x.startsWith('data/payloads/'))) { const j = JSON.parse(oku(f)); for (const [tag, L] of Object.entries(j.L)) for (const p of L) yukler.push({ tag, p }); }
{ // COSPAR sayıları her yıl 1'den başlayıp atlamadan gider: eksik kalan fırlatma burada görünür (son yılın son 10 numarası dışında: GCAT yeniyi geç yazabilir)
  const yil = new Map(), kotu = [], yilSon = +c.tag[n - 1].slice(0, 4); for (const t of c.tag) { const m = /^(\d{4})-(\d{3})$/.exec(t); if (m) { if (!yil.has(m[1])) yil.set(m[1], new Set()); yil.get(m[1]).add(+m[2]); } }
  for (const [y, s] of yil) for (let i = 1, son = Math.max(...s) - (+y === yilSon ? 10 : 0); i <= son; i++) if (!s.has(i)) kotu.push(`${y}-${String(i).padStart(3, '0')}`);
  check(`COSPAR sıra numaraları ${yil.size} yılda da kesintisiz, etiketler tekil${ilk(kotu)}`, yil.size >= 64 && !kotu.length && new Set(c.tag).size === n); }
{ const kotu = []; for (let i = 0; i < n; i++) { const s = db.site[c.site[i]];
    if (new Date(c.t[i] * 1000).getUTCFullYear() !== +c.tag[i].slice(0, 4) || (c.kg[i] !== null && !arada(c.kg[i], 0, 150e3)) || (c.fr[i] !== null && !arada(c.fr[i], 0, 100)) || (c.inc[i] !== null && !arada(c.inc[i], 0, 180)) || (s[2] !== null && !arada(s[2], -90, 90)) || (s[3] !== null && !arada(s[3], -180, 180))) kotu.push(c.tag[i]); }
  check(`${n} fırlatma: tarih etiketin yılında, kütle, başarı oranı, eğim ve fırlatma yeri olası sınırlarda${ilk(kotu)}`, !kotu.length);
  const bos = c.kg.filter((k) => k === null).length; check(`kütlesi yazılmayan fırlatma ${bos} (kaynağın toplamı tek bir yükten küçük; %1'den az)`, bos < 0.01 * n); }
const norad = new Map(), cift = [];
{ const kotu = []; for (const { tag, p } of yukler) {
    if ((p.kg != null && !arada(p.kg, 0.01, 150e3)) || (p.inc != null && !arada(p.inc, 0, 180)) || (p.pe != null && !(p.pe >= -6800)) || (p.n != null && !(Number.isInteger(p.n) && p.n > 0 && p.n < 1e6))) kotu.push(`${tag} ${p.ad}`);
    if (p.n) { if (norad.has(p.n) && norad.get(p.n) !== tag) cift.push(`${p.n} ${norad.get(p.n)}/${tag}`); norad.set(p.n, tag); } }
  check(`${yukler.length} yük: kütle, eğim, perije ve NORAD numarası olası sınırlarda${ilk(kotu)}`, yukler.length > 30000 && !kotu.length);
  // GCAT'in yazım hataları (23205, 101555) üretici araçta ayıklanır (tools/firlatma_db.mjs sahip)
  check(`bir NORAD numarası iki ayrı fırlatmada geçmez${ilk(cift)}`, !cift.length); }
{ // uydu modelleri: NORAD numarası gerçek bir yüke gider, model o yükten önce fırlatılmamış başka bir cisme bağlanmaz
  const src = oku('js/satcatalog.js'), blok = src.slice(src.indexOf('const BY_ID'), src.indexOf('const BY_NAME')), id = new Map([...blok.matchAll(/(\d{4,6}): (?:\[)?'(\w+)'/g)].map((m) => [+m[1], m[2]]));
  for (const [k, v] of Object.entries(OTO.byId)) id.set(+k, v);
  const kotu = [...id].filter(([k, v]) => !norad.has(k) || !(MODELS[v] || OTO.models[v])).map(([k, v]) => `${k} ${v}`);
  check(`model kataloğundaki ${id.size} NORAD numarasının hepsi yük veritabanında ve modeli var${ilk(kotu)}`, id.size > 40 && !kotu.length); }

// ---------------------------------------------------------------- uydu geçmişi ve Güneş aktivitesi
{ const g = okuJson('../data/gecmis.json'), M = g.meta, A = M.alanlar, S = Object.entries(g.sats), i = (ad) => A.findIndex((x) => x.startsWith(ad)), son = Date.parse(M.son) / GUN;
  const kotu = S.filter(([, r]) => r.length !== A.length || !r.every(Number.isFinite) || !arada(r[i('son a')], 6450, 8000) || !arada(r[i('örnek')], 1, M.ornek) || r[i('son epoch')] > son + 2 || r[i('son manevra')] > son + 2 || r[i('manevrasız')] > r[i('kapsanan')] + 0.05).map((x) => x[0]);
  check(`yörünge geçmişi: ${S.length} uydu, sütunlar tam, yarı büyük eksen ve günler olası sınırlarda${ilk(kotu)}`, S.length > 10000 && !kotu.length);
  const ks = Object.entries(g.seri).filter(([k, r]) => !g.sats[k] || r.length !== M.ornek || !r.every((x) => x === null || arada(x, 6450, 8000)) || !r.some((x) => x !== null)).map((x) => x[0]);
  check(`… ${Object.keys(g.seri).length} uydunun zaman serisi eksenle aynı uzunlukta, eksen artan${ilk(ks)}`, !ks.length && M.eksen.length === M.ornek && M.eksen.every((x, k) => !k || x > M.eksen[k - 1])); }
{ const f = okuJson('../data/f107.json'), [y0, a0] = f.ilkAy.split('-').map(Number), ay = (y, m) => f.f[(y - y0) * 12 + m - a0], son = new Date(Date.parse(f.gunluk.ilkGun) + GUN * (f.gunluk.f81.length - 1)).toISOString().slice(0, 10);
  // yayımlanmış aylık ortalama gözlenen F10.7 (NOAA SWPC / Penticton): çevrim dipleri ve tepeleri
  const bilinen = [[2008, 12, 69.2], [2014, 2, 170.1], [2019, 12, 70.8], [2024, 8, 246.2]].filter(([y, m, v]) => !(Math.abs(ay(y, m) - v) < 2.5));
  check(`F10.7: ${f.f.length} ay 60–400 sfu arasında, bilinen aylar yayımlanmış değerde, günlük dizi son gözlem gününde biter${ilk(bilinen)}`, f.f.every((x) => arada(x, 60, 400)) && f.ap.length === f.gozlenenAy && !bilinen.length && son === f.sonGozlem && f.gunluk.ap.length === f.gunluk.f81.length); }

// ---------------------------------------------------------------- asteroitler
{ const e = okuJson('../data/neo_epok.json'), carp = new Set(e.carpan.map((x) => x.des)), L = Object.entries(e.o);
  const kotu = L.filter(([des, [ep0, a0, a, ex, i, om, w, ma]]) => carp.has(des) || !(e.epok - ep0 > e.esikGun) || !(a0 > 0) || !arada(a, 0.4, 500) || !arada(ex, 0, 0.9999) || !(a * (1 - ex) < 1.5) || !arada(i, 0, 180) || ![om, w, ma].every((x) => arada(x, 0, 360))).map((x) => x[0]);
  check(`taşınmış NEO öğeleri: ${L.length} cisim olası sınırlarda, eşikten eski, günberi 1,5 AB'den küçük, çarpanlar ayrı${ilk(kotu)}`, L.length > 5000 && !kotu.length); }
{ const k = okuJson('../models/ast/katalog.json'), d = okuJson('../models/ast/damit/damit.json'), parca = new Set(Object.values(d.m).map((x) => x[0]));
  const yok = Object.values(k).filter((x) => !fs.existsSync(new URL(`models/ast/${x.key}.glb`, WEB)) || !x.kaynak || !(x.req_km > 0)).map((x) => x.key), yokP = [...parca].filter((p) => !fs.existsSync(new URL(`models/ast/damit/damit_${String(p).padStart(3, '0')}.bin.gz`, WEB)));
  check(`asteroit şekilleri: ${Object.keys(k).length} katalog ve ${parca.size} DAMIT parça dosyası yerinde, kaynak ve boyut yazılı${ilk([...yok, ...yokP.map(String)])}`, !yok.length && !yokP.length); }

// ---------------------------------------------------------------- görev verisi
{ const D = okuJson('../data/designs_default.json'), d = okuJson('../data/design_default.json'), P = okuJson('../data/pads.json').pads.find((p) => p.id === 4), app = /const DEFAULT_DATE = '([\d-]+)'/.exec(appSrc())[1];
  const L = Object.entries(D.profiles), J = JSON.stringify, kotu = L.filter(([, x]) => Math.hypot(x.design.LAUNCH.lat - P.lat, x.design.LAUNCH.lon - P.lon) > 0.01 || !arada(x.nominal.PDI, 1500, 2300)
    || !Object.values(x.nominalBy).every((b) => b && (b.nominal || b)) || x.design.STAGES.some((s) => !(s.dry > 0 && s.prop > 0 && s.isp > 200 && s.isp < 470))).map((x) => x[0]);
  check(`hazır tasarımlar: ${L.length} profil açılış tarihiyle (${app}) aynı, rampa LL2'deki LC-39B, APOLLO kopyası aynı${ilk(kotu)}`, L.length === 6 && !kotu.length && D.date === app && D.startMs === Date.parse(app + 'T00:00:00Z') && J(d.design) === J(D.profiles.APOLLO.design) && J(d.nominal) === J(D.profiles.APOLLO.nominal)); }
{ const tek = okuJson('../data/site_dem.json'), cok = okuJson('../data/site_dems.json').sites, kotu = [];
  for (const [id, s] of Object.entries(LUNAR_SITES)) { const m = s.dem === 'site_dem.json' ? tek : cok[id], h = m && m.h.flat(); if (!m || h.length !== m.rows * m.cols || !h.every((x) => arada(x, -9.2, 10.8))) { kotu.push(id); continue; }      // LOLA uç değerleri: −9,1 ve +10,8 km
    // iniş yeri yamanın içinde; oradaki yükseklik modelin kullandığı yarıçapla ≤ 0,3 km
    const r = (m.lat_top - s.lat) / m.step_deg, k = (s.lon - m.lon_left) / m.step_deg, z = r >= 0 && k >= 0 && r < m.rows && k < m.cols ? h[Math.floor(r) * m.cols + Math.floor(k)] : NaN; if (!(Math.abs(1737.4 + z - s.r) < 0.3)) kotu.push(`${id} ${(1737.4 + z - s.r).toFixed(2)} km`); }
  check(`Ay arazi yamaları: ${Object.keys(LUNAR_SITES).length} iniş yeri yamanın içinde, yükseklik yerel yarıçapla uyumlu${ilk(kotu)}`, !kotu.length); }
{ // ΔT (TT − UT1): IERS/USNO değerleri; artık saniyeler 1972–2017: 27 tane, artan
  const e = okuJson('../data/earth_orient.json'), dt = (jd) => { const x = (jd - e.dt_jd0) / e.dt_step, i = Math.floor(x); return e.dt[i] + (x - i) * (e.dt[i + 1] - e.dt[i]); };
  const sapan = [[2441317.5, 42.23], [2451544.5, 63.83], [2455197.5, 66.07], [2458849.5, 69.36], [2460676.5, 69.14]].filter(([jd, v]) => !(Math.abs(dt(jd) - v) < 0.1));
  check(`Dünya yönelimi: ΔT 1972, 2000, 2010, 2020, 2025'te yayımlanmış değerde (±0,1 s), 27 artık saniye${ilk(sapan)}`, !sapan.length && e.leap_jd.length === 27 && e.leap_jd[0] === 2441499.5 && e.leap_jd.at(-1) === 2457754.5 && e.leap_jd.every((x, i) => !i || x > e.leap_jd[i - 1])); }

{ const yas = (t) => `${Math.round((Date.now() - t) / GUN)} gün`, g = okuJson('../data/gecmis.json').meta, d = Date.parse;
  console.log(`  bilgi   veri yaşı: fırlatma ve yük veritabanı ${yas(d(db.meta.derlendi))} (son fırlatma ${yas(1000 * c.t[n - 1])}), rampalar ${yas(d(okuJson('../data/pads.json').derlendi))}, uydu geçmişi ${yas(d(g.son))}, F10.7 ${yas(d(okuJson('../data/f107.json').sonGozlem))}, NEO dönemleri ${yas(okuJson('../data/neo_epok.json').t)}`); }
// ---------------------------------------------------------------- kaynak bildirimi: pencere (js/kaynaklar.js), LICENSE ve README aynı şeyi söyler
{ const { KAYNAKLAR } = await import('../js/kaynaklar.js'), S = KAYNAKLAR.flatMap((g) => g[1]), duz = (f) => fs.readFileSync(new URL(f, WEB), 'utf8').replace(/\s+/g, ' '), L = duz('../LICENSE'), R = duz('../README.md');
  const AD = { 'Jonathan McDowell, GCAT': 'GCAT', Vikipedi: 'Wikipedia|Vikipedi', 'Exo, Roboto Mono': 'Exo and Roboto Mono|Exo ve Roboto Mono', 'Skyfield / ERFA (IERS)': 'Skyfield' }, var_ = (m, s) => new RegExp(AD[s[0]] || s[0].split(/[ ,(]/)[0]).test(m);
  const eksik = S.flatMap((s) => [var_(L, s) ? null : `${s[0]}: LICENSE`, var_(R, s) ? null : `${s[0]}: README`]).filter(Boolean);
  // atıf isteyen lisans pencerede ve LICENSE'ta aynı adla
  for (const [ad, lis] of [['Solar System Scope', 'CC BY 4.0'], ['GCAT', 'CC BY 4.0|CC-BY-4.0'], ['DAMIT', 'CC BY 4.0|Commons Attribution 4.0'], ['Mahlke', 'CC BY 4.0'], ['Open-Meteo', 'CC BY 4.0'], ['Sentinel-2', 'CC BY 4.0'], ['OpenStreetMap', 'ODbL'], ['Roboto Mono', 'OFL|Open Font License']]) {
    const s = S.find((x) => x[0].includes(ad)); if (!s || !new RegExp(lis).test(s[2]) || !new RegExp(`${ad}.{0,220}?(${lis})`).test(L)) eksik.push(`${ad}: ${lis}`); }
  const kutup = fs.readdirSync(new URL('lib/', WEB)).filter((f) => /\.LICENSE\.md$/.test(f)).map((f) => f.split('.')[0]).filter((k) => !new RegExp(k.replace(/^vercel-blob.*/, '@vercel/blob').replace(/-/g, '-?'), 'i').test(S.map((x) => x[0]).join('|')));
  check(`kaynaklar penceresi, LICENSE ve README birbirini tutar (${S.length} kaynak); her kütüphane pencerede${ilk([...eksik, ...kutup])}`, S.length >= 30 && !eksik.length && !kutup.length); }

// ---------------------------------------------------------------- aynı fizik sabiti her modülde aynı değerde
{ const KURAL = [['AB', /\b1?49[ _]?597[ _]?870[\d.]*/g, ['149597870.7']], ['GM Dünya', /\b39860\d\.\d+/g, ['398600.435507', '398600.4418', '398600.8']],                 // DE440 (TDB); EGM/WGS-84 (jeodezi, yük kartı); WGS-72 (SGP4)
    ['GM Ay', /\b490[23]\.\d+/g, ['4902.800118', '4902.800066', '4902.800']], ['GM Güneş', /\b1327124400\d+[\d.]*/g, ['132712440041.279419', '132712440041.279']],
    ['Dünya yarıçapı', /\b6378\.\d+/g, ['6378.1363', '6378.137', '6378.135', '6378.0']], ['ışık hızı', /\b2997\d\d\.\d+/g, ['299792.458']], ['g₀', /\b9\.8\d+/g, ['9.80665']], ['Güneş yarıçapı', /\b69[56]\d00\b/g, ['695700']]];
  const kotu = [], sayi = {}; for (const f of fs.readdirSync(new URL('js/', WEB)).filter((x) => /\.js$/.test(x) && !/_data\.js$/.test(x))) { const s = oku('js/' + f).replace(/\/\/.*$/gm, ''); for (const [ad, re, iyi] of KURAL) for (const m of s.match(re) || []) { sayi[ad] = (sayi[ad] || 0) + 1; if (!iyi.includes(m)) kotu.push(`${f} ${ad} ${m}`); } }
  check(`fizik sabitleri bütün modüllerde aynı (${Object.values(sayi).reduce((a, b) => a + b, 0)} geçiş)${ilk(kotu)}`, KURAL.every((k) => sayi[k[0]] > 0) && !kotu.length); }
// ---------------------------------------------------------------- aynı aracın sayıları: uçuş motoru, hazır tasarımlar, roket listesi, brifing; belgede yazılan sayı = dosyadaki
{ const { STAGES } = await import('../js/mission.js'), { ROCKETS } = await import('../js/rockets.js'), { DEFAULT_LANDER } = await import('../js/brifingtext.js'), P = okuJson('../data/designs_default.json').profiles, kotu = [];
  const ayni = (ad, x, y) => { for (const k of ['dry', 'T', 'isp']) if (x[k] !== y[k]) kotu.push(`${ad}.${k} ${x[k]}≠${y[k]}`); };
  ayni('roket listesi', ROCKETS.GENEL.stage, STAGES[0]); ayni('brifing', DEFAULT_LANDER, STAGES[1]); for (const [k, p] of Object.entries(P)) p.design.STAGES.forEach((s, i) => ayni(k, s, STAGES[i]));
  const nD = Object.keys(okuJson('../models/ast/damit/damit.json').m).length, yazan = 1000 * (/\*\*([\d.]+) asteroit\*\*/.exec(fs.readFileSync(new URL('../README.md', WEB), 'utf8')) || [])[1]; if (!(Math.abs(yazan / nD - 1) < 0.1)) kotu.push(`README DAMIT sayısı ${yazan}, dosyada ${nD}`);     // paket ayda bir yenilenir: %10 pay
  check(`varsayılan aracın kuru kütlesi, itkisi ve Isp'si dört yerde aynı; README'deki şekil sayısı dosyadaki${ilk(kotu)}`, !kotu.length); }
// ---------------------------------------------------------------- eski veri her panelde aynı kuralla uyarı rengine geçer
{ const { eskiMi } = await import('../js/format.js'), an = (sa) => Date.now() - sa * 3600e3, P = ['satpanel.js', 'skyui.js', 'astui.js', 'impactui.js', 'launchpanel.js'].filter((f) => !/veri-eski/.test(oku('js/' + f)) || !/eskiMi|ESKI_MS/.test(oku('js/' + f)));
  check(`eski veri: 24 sa (günlük JPL listeleri 48 sa) sonra uyarı; bilinmeyen an eski sayılmaz; beş panel aynı kuralı kullanır${ilk(P)}`, !P.length && eskiMi(an(25)) && !eskiMi(an(23)) && !eskiMi(an(47), true) && eskiMi(an(49), true) && !eskiMi(null) && !eskiMi(NaN) && !eskiMi(0)); }

bitir('test_veri', 20);
