// lookstar19 görev yolları: gezegen ve büyük uydu sahnelerinde uzay araçlarının yolları (3B, zamanla çizilen).
//   Gerçek yol: JPL Horizons vektörleri (cismin merkezine göre, cismin ekvator düzleminde: REF_PLANE='BODY EQUATOR'; km). Horizons'ta
//   COSPAR kimliğiyle eşleşen araçlar için iki kesit: varış (yakın geçişte en yakın nokta çevresi, yörüngeye girişte ilk yakalanma
//   yörüngeleri ya da iniş) ve görev uzunsa son kayıtlı bilim yörüngesinden birkaç tur. Her kesit 1500 örnekle alınır, ölçeğe duyarlı
//   Douglas–Peucker ile sadeleştirilir (hata, noktanın merkeze uzaklığıyla orantılı: yakında sık, uzakta seyrek).
//   Şematik yol: Horizons'ta olmayanlar için GCAT'in yakın nokta, uzak nokta (hiperbolde eksi) ve eğim değerleri; biçim ve boyut gerçek,
//   yönelim (düğüm, yakın nokta açısı) temsilîdir.
//   Uydular: gezegen sahnelerinde büyük uyduların oskülatör yörünge öğeleri (Horizons, gezegenin ekvator düzleminde, 2010-01-01).
// Çıktı: site/public/yol/<araç>__<yer>.json (kesitler) ve site/data/yollar.json (sahneler: yer → yollar, uydular).
// Önce: site/data/craft.json ve planets.json (gezegenler.mjs). Kullanım (depo kökünden): node site/scripts/yollar.mjs [--rapor dosya]
//   Var olan gerçek yol dosyaları yeniden alınmaz; yalnız süren görevler (son olayı açık), yeni araçlar ve cismin içinden geçen (seyrek örneklenmiş)
//   yollar sorgulanır (--hepsi: hepsi).
//   --elde: ağa çıkılmaz; sahneler eldeki yol dosyaları ve yeni craft.json ile kurulur (adlar, sonuçlar, şematik yollar), uydu ve yönelim kayıtları kalır
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { horizons, hasTable, soeRows, vecRows, losses } from './horizons.mjs';
import { DAY, closedEvents, period, flybyWindow, chordShare, KIRIS, kirisAt, siklastir, broken, wide, early, closestPass, schematic, finiteSun } from './yolkesit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), SITE = path.join(ROOT, 'site');
const OUTDIR = path.join(SITE, 'public/yol'), INDEX = path.join(SITE, 'data/yollar.json');
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), RAPOR = arg('--rapor'), ALL = process.argv.includes('--hepsi'), ELDE = process.argv.includes('--elde');
const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };
const hz = horizons({ fetch, headers: UA });
// önceki çıktı: bir cisim ya da uydu bu kez alınamazsa kaydı buradan korunur
const OLD = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : null;
const CRAFT = JSON.parse(fs.readFileSync(path.join(SITE, 'data/craft.json'), 'utf8')).craft;
const PLANETS = JSON.parse(fs.readFileSync(path.join(SITE, 'data/planets.json'), 'utf8')).bodies;
const G = 6.6743e-20;                                                          // km³/(kg·s²)
// Horizons cisim kodları (yer: gezegen ya da "gezegen/uydu")
const CODE = { mercury: 199, venus: 299, moon: 301, mars: 499, jupiter: 599, saturn: 699, uranus: 799, neptune: 899, pluto: 999,
  'mars/phobos': 401, 'mars/deimos': 402, 'jupiter/io': 501, 'jupiter/europa': 502, 'jupiter/ganymede': 503, 'jupiter/callisto': 504,
  'saturn/mimas': 601, 'saturn/enceladus': 602, 'saturn/tethys': 603, 'saturn/dione': 604, 'saturn/rhea': 605, 'saturn/titan': 606, 'saturn/hyperion': 607,
  'saturn/iapetus': 608, 'uranus/ariel': 701, 'uranus/umbriel': 702, 'uranus/titania': 703, 'uranus/oberon': 704, 'uranus/miranda': 705,
  'neptune/triton': 801, 'neptune/proteus': 808, 'pluto/charon': 901 };
// küçük cisimler (gezegenler.mjs, JPL SBDB): Horizons merkez kimliği SPK numarası; ekvator çerçevesi tanımlı değil, yollar ekliptikte
const SMALL = JSON.parse(fs.readFileSync(path.join(SITE, 'data/planets.json'), 'utf8')).small || [];
// Horizons merkezi 7 haneli biçim ister (SBDB 20101955 → 2101955); Didymos'ta sistemin kütle merkezi. Merkez olarak tanımlı olmayan cisimlerde
// yakın geçişler Güneş merkezli iki vektörün farkından (araç − cisim; binlerce km'lik geçişlerde yörünge hataları önemsiz); yakın çalışma
// (Ryugu, Itokawa) şematik kalır: cismin yörünge hatası onun boyutunu aşabilir
const HZ_CENTER = { didymos: 920065803 };
for (const sb of SMALL) if (sb.spk) CODE[`sb/${sb.slug}`] = HZ_CENTER[sb.slug] || (sb.spk >= 20000000 ? sb.spk - 18000000 : sb.spk);
const isSmall = (place) => place.startsWith('sb/'), PLANE = (place) => (isSmall(place) ? "'ECLIPTIC'" : "'BODY EQUATOR'");
// cismin yarıçapı (km) ve GM (km³/s²); küçük cisimde GM yoksa 2 g/cm³ yoğunlukla
function bodyOf(place) {
  if (isSmall(place)) { const sb = SMALL.find((x) => `sb/${x.slug}` === place), R = (sb.D || 1) / 2; return { R, GM: sb.gm ?? G * (4 / 3) * Math.PI * (R * 1e3) ** 3 * 2000 }; }
  const [p, m] = place.split('/'), b = PLANETS.find((x) => x.slug === p);
  if (!m) return { R: b.phys.r, GM: G * b.phys.mass };
  const mo = (b.moonList || []).find((x) => x.slug === m);
  return { R: mo.r, GM: mo.gm };
}

// Horizons'un uzay aracı listesi: COSPAR parça kimliği → Horizons kimliği
async function spacecraftList() {
  const t = await hz({ COMMAND: "'MB'", MAKE_EPHEM: 'NO' }, { table: false }), map = new Map();
  for (const l of t.split('\n')) { const id = /^\s*(-\d+)\s+(.*?)\s{2,}/.exec(l), p = /(\d{4}-\d{3}[A-Z]+)/.exec(l); if (id && p && !map.has(p[1])) map.set(p[1], { id: id[1], name: id[2] }); }
  if (map.size < 50) throw new Error(`Horizons uzay aracı listesi okunamadı (${map.size} satır)`);
  return map;
}
const MON = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
const hzDate = (s) => { const m = /(\d{4})-([A-Z]{3})-(\d{2}) (\d{2}):(\d{2})/.exec(s); return m ? Date.UTC(+m[1], +MON[m[2]] - 1, +m[3], +m[4], +m[5]) : null; };
const fmt = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
// vektörler: [{t (ms), x, y, z (km)}]; kapsama dışına taşan aralık Horizons'un bildirdiği sınıra kırpılır. Yanıt bozuksa hata (çağıran önceki
// dosyayı korur); null yalnız "bu aralıkta/merkezde yok" demektir
async function vectors(id, center, t0, t1, n = 1500, plane = "'BODY EQUATOR'", opts = {}) {
  const ask = (cmd, cen) => hz({ COMMAND: `'${cmd}'`, CENTER: `'500@${cen}'`, EPHEM_TYPE: 'VECTORS', VEC_TABLE: "'1'", CSV_FORMAT: 'YES', OUT_UNITS: "'KM-S'",
    REF_PLANE: plane, START_TIME: `'${fmt(t0)}'`, STOP_TIME: `'${fmt(t1)}'`, STEP_SIZE: `'${n}'` });
  for (let k = 0; k < 3; k++) {
    if (!(t1 > t0)) return null;
    const res = await ask(id, center);
    const before = /No ephemeris for target .* prior to A\.D\. (\S+ \S+)/.exec(res), after = /No ephemeris for target .* after A\.D\. (\S+ \S+)/.exec(res);
    if (before) { t0 = hzDate(before[1]) + 60_000; continue; }
    if (after) { t1 = hzDate(after[1]) - 60_000; continue; }
    if (/Cannot find central body/.test(res)) {
      if (!opts.diff) return null;
      const a = await ask(id, 10), b = await ask(opts.diff, 10); if (!hasTable(a) || !hasTable(b)) return null;
      const A = vecRows(a), B = vecRows(b); if (A.length !== B.length) return null;
      const out = A.map((q, i) => ({ t: q.t, x: q.x - B[i].x, y: q.y - B[i].y, z: q.z - B[i].z }));
      out.diff = true; return out;                                     // Güneş merkezli fark: en yakın nokta sonra GCAT'e göre düzeltilir
    }
    return hasTable(res) ? vecRows(res) : null;
  }
  return null;
}
// ölçeğe duyarlı Douglas–Peucker (3B): izin verilen sapma, uçlardan merkeze yakın olanın uzaklığının k katı
function simplify(pts, k = 0.004) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const r = (p) => Math.hypot(p.x, p.y, p.z);
  // en yakın nokta her zaman kalır: düz geçen yolda sadeleştirme onu atar, köşelerden ölçülen en yakın mesafe ve an kayardı
  let jm = 0; pts.forEach((p, i) => { if (r(p) < r(pts[jm])) jm = i; }); keep[jm] = 1;
  const stack = jm > 0 && jm < pts.length - 1 ? [[0, jm], [jm, pts.length - 1]] : [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), A = pts[a], B = pts[b], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, L2 = dx * dx + dy * dy + dz * dz;
    let worst = -1, wi = -1;
    for (let i = a + 1; i < b; i++) {
      const P = pts[i]; let u = L2 ? ((P.x - A.x) * dx + (P.y - A.y) * dy + (P.z - A.z) * dz) / L2 : 0; u = Math.max(0, Math.min(1, u));
      const d = Math.hypot(P.x - A.x - u * dx, P.y - A.y - u * dy, P.z - A.z - u * dz); if (d > worst) { worst = d; wi = i; }
    }
    if (wi > 0 && (worst > k * Math.min(r(A), r(B)) || b - a > 120)) { keep[wi] = 1; stack.push([a, wi], [wi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const DAYMS = DAY;
// küçük cismin Horizons hedef komutu (merkez olarak tanımlı olmayabilir)
const smallCmd = (place) => { const sb = SMALL.find((x) => `sb/${x.slug}` === place); return sb.kind === 'comet' ? `DES=${sb.des}; CAP;` : `${sb.des};`; };
// bir aracın bir yerdeki kesitleri
// fark yöntemiyle bulunan geçişte en yakın mesafe cismin yörünge belirsizliği kadar şaşabilir (eski görevlerde yüzlerce km): yolun
// biçimi ve yaklaşma doğrultusu korunur, bütün yol öteleneerek en yakın nokta GCAT'in kaydettiği yüksekliğe (R + yakın nokta) getirilir
function anchorFlyby(pts, rTarget) {
  let mi = 0; pts.forEach((p, i) => { if (Math.hypot(p.x, p.y, p.z) < Math.hypot(pts[mi].x, pts[mi].y, pts[mi].z)) mi = i; });
  const a = pts[Math.max(0, mi - 1)], b = pts[Math.min(pts.length - 1, mi + 1)], v = [b.x - a.x, b.y - a.y, b.z - a.z], vl = Math.hypot(...v) || 1, u = v.map((x) => x / vl);
  const c = [pts[mi].x, pts[mi].y, pts[mi].z], cu = c[0] * u[0] + c[1] * u[1] + c[2] * u[2], perp = c.map((x, k) => x - cu * u[k]), pl = Math.hypot(...perp) || 1;
  const d = perp.map((x) => (x / pl) * rTarget - x);
  return Object.assign(pts.map((p) => ({ t: p.t, x: p.x + d[0], y: p.y + d[1], z: p.z + d[2] })), { anchored: true });
}
async function realTrack(id, place, c, R, GM, landedAt, closeKm = null) {
  const ev = c.events.filter((e) => e.at === place), now = Date.parse(CRAFT_DATE);
  if (!ev.length) return null;
  const pass = !closedEvents(c.events, place, c.main).length && !landedAt ? closestPass(ev, place) : null;   // çok geçişte (Galileo–Io, Cassini–Dione) en yakını
  if (pass) ev.splice(0, ev.length, pass);
  let t0 = Date.parse(ev[0].d), tEnd = Math.min(now, Math.max(...ev.map((e) => (e.end ? Date.parse(e.end) : now))));
  if (tEnd - t0 < 2 * DAY) { t0 -= 3 * DAY; tEnd = Math.min(now, tEnd + 3 * DAY); }   // GCAT geçişi gün olarak verir (başı ve sonu aynı gün): ±3 gün
  const closed = closedEvents(c.events, place, c.main), segs = [];
  if (!closed.length) {
    // yakın geçiş: etki alanı boyunca kaba tarama, en yakın noktanın çevresinde (r < 60 R) ince kesit
    const diff = isSmall(place) ? { diff: smallCmd(place) } : {};                   // küçük cisim: Güneş merkezli farkla
    const coarse = await vectors(id, CODE[place], t0, tEnd, 400, PLANE(place), diff); if (!coarse || coarse.length < 3) return null;
    let mi = 0; coarse.forEach((p, i) => { if (Math.hypot(p.x, p.y, p.z) < Math.hypot(coarse[mi].x, coarse[mi].y, coarse[mi].z)) mi = i; });
    // pencere: gezegen ve uydularda en az 200 000 km (çevredeki uydular görünsün); küçük cisimde en yakın mesafenin 8 katı
    const rMin = Math.hypot(coarse[mi].x, coarse[mi].y, coarse[mi].z);
    let a = mi, b = mi; const lim = isSmall(place) ? Math.max(60 * R, 8 * rMin) : Math.max(60 * R, 2e5);
    a = Math.max(0, mi - 2); b = Math.min(coarse.length - 1, mi + 2);                // en az iki örnek öncesi ve sonrası
    while (a > 0 && Math.hypot(coarse[a].x, coarse[a].y, coarse[a].z) < lim) a--;
    while (b < coarse.length - 1 && Math.hypot(coarse[b].x, coarse[b].y, coarse[b].z) < lim) b++;
    let s0 = coarse[a].t, s1 = coarse[b].t; if (landedAt) s1 = Math.min(s1, landedAt);
    [s0, s1] = flybyWindow(s0, s1, coarse[mi].t, Math.max(R, rMin), GM, { landed: landedAt && s1 === landedAt ? landedAt : null });
    let fine = await vectors(id, CODE[place], s0, s1, 1500, PLANE(place), diff);
    // kaba tarama en yakın noktayı uzak ölçmüşse pencere yine uzun kalabilir: yol cismin içinden geçiyorsa en yakın noktanın çevresine daralt
    for (let k = 0; fine && fine.length > 4 && k < 3 && chordShare(fine.flatMap((q) => [q.x / R, q.y / R, q.z / R])) > KIRIS; k++) {
      const j = fine.reduce((m, p, i) => (Math.hypot(p.x, p.y, p.z) < Math.hypot(fine[m].x, fine[m].y, fine[m].z) ? i : m), 0), yari = (s1 - s0) / 8, tm = fine[j].t;
      s0 = Math.max(s0, tm - yari); s1 = Math.min(s1, tm + yari); fine = await vectors(id, CODE[place], s0, s1, 1500, PLANE(place), diff);
    }
    // hızlı geçişte örnek aralığı en yakın noktayı atlayabilir (Rosetta–Steins: 8,6 km/s, 6 dakikada 3000 km): en yakın örneğin iki
    // komşusu arasını sık örnekle yeniden iste, aralık en yakın mesafenin %2'sinden küçülene dek (en çok 3 kez)
    for (let k = 0; fine && fine.length > 4 && k < 3; k++) {
      let j = 0; fine.forEach((p, i) => { if (Math.hypot(p.x, p.y, p.z) < Math.hypot(fine[j].x, fine[j].y, fine[j].z)) j = i; });
      const i0 = Math.max(0, j - 1), i1 = Math.min(fine.length - 1, j + 1), rj = Math.hypot(fine[j].x, fine[j].y, fine[j].z);
      const step = Math.hypot(fine[i1].x - fine[i0].x, fine[i1].y - fine[i0].y, fine[i1].z - fine[i0].z) / Math.max(1, i1 - i0);
      if (step < 0.02 * rj || fine[i1].t - fine[i0].t < 120000) break;
      const sub = await vectors(id, CODE[place], fine[i0].t, fine[i1].t, 300, PLANE(place), diff); if (!sub || sub.length < 3) break;
      const flag = fine.diff, lo = fine[i0].t, hi = fine[i1].t;
      fine = [...fine.slice(0, i0), ...sub.filter((q) => q.t >= lo && q.t <= hi), ...fine.slice(i1 + 1)].sort((p1, p2) => p1.t - p2.t)
        .filter((q, i, arr) => !i || q.t > arr[i - 1].t);                 // Horizons pencerenin dışına taşan örnek verirse sıra bozulmasın
      if (flag) fine.diff = true;
    }
    if (fine && fine.diff) { if (closeKm == null) return null; fine = anchorFlyby(fine, R + closeKm); }   // kayıtlı en yakın mesafe yoksa güvenilmez: şematiğe bırak
    if (fine && fine.length > 2) segs.push({ kind: 'arrive', pts: fine, anchored: !!fine.anchored });
  } else {
    const first = closed[0], last = closed[closed.length - 1];
    const P1 = period(R + first.peri, R + first.apo, GM) || DAY, P2 = period(R + last.peri, R + last.apo, GM) || DAY;
    const s0 = Math.max(t0, Date.parse(first.d) - Math.min(3 * DAY, P1)), s1 = Math.min(tEnd, landedAt || Infinity, Date.parse(first.d) + Math.min(400 * DAY, Math.max(2 * DAY, 3 * P1)));
    let a = await vectors(id, CODE[place], s0, s1, 1500, PLANE(place));
    // GCAT evresi etki alanına girişte başlar; pencere yakalanmadan önce bittiyse 3'er gün ileri uzatılır (2001 Mars Odyssey: giriş 20, yakalanma 24 Ekim)
    for (let k = 1; a && a.length > 2 && k <= 3 && !landedAt && early({ p: a.flatMap((q) => [q.x / R, q.y / R, q.z / R]) }, R, first.apo); k++) a = await vectors(id, CODE[place], s0, Math.min(tEnd, s1 + 3 * k * DAY), 1500, PLANE(place));
    const sik = (l) => siklastir(l, R, (u0, u1) => vectors(id, CODE[place], u0, u1, 60, PLANE(place)));
    if (a) a = await sik(a);
    // seyrek örnek alçak turlarda cismin içinden geçer: pencere ilk kirişten 3 gün sonrasına kısaltılıp yeniden alınır (örnek sıklaşır, yakalanmadan
    // sonraki ilk turlar görünür), kalan kiriş kesilir
    for (let k = 0, j; a && k < 2 && (j = kirisAt(a, R)) > 2; k++) {
      const son = a[j].t + 3 * DAY; if (son >= a[a.length - 1].t) break;
      const kisa = await vectors(id, CODE[place], s0, son, 1500, PLANE(place)); if (!kisa || kisa.length < 3) break; a = await sik(kisa);
    }
    if (a && kirisAt(a, R) >= 0) a = a.slice(0, kirisAt(a, R) + 1);
    if (a && a.length > 2) segs.push({ kind: 'arrive', pts: a });
    // bilim yörüngesi: dönem Horizons'tan (son 12 günde yakın nokta geçişleri arası); bulunamazsa GCAT'in son yörüngesinden
    // (GCAT bazı araçlarda yalnız ilk yakalanma yörüngesini tutar: MRO). Görevin sonundan geriye 2,2 tur
    let P = P2;
    const probe = await vectors(id, CODE[place], tEnd - 12 * DAY, tEnd, 600, PLANE(place));
    if (probe && probe.length > 5) {
      const r = probe.map((q) => Math.hypot(q.x, q.y, q.z)), mins = [];
      for (let i = 1; i < r.length - 1; i++) if (r[i] < r[i - 1] && r[i] <= r[i + 1]) mins.push(probe[i].t);
      if (mins.length >= 3) P = (mins[mins.length - 1] - mins[0]) / (mins.length - 1);
    }
    const end = probe && probe.length ? probe[probe.length - 1].t : tEnd, ls = end - 2.2 * P;
    if (ls - s1 > 5 * P && P < 300 * DAY) { const b = await vectors(id, CODE[place], ls, end, 900, PLANE(place)); if (b && b.length > 2) segs.push({ kind: 'science', pts: await sik(b) }); }
  }
  if (!segs.length) return null;
  return segs.map((s) => {
    const p = simplify(s.pts), base = p[0].t;
    return { kind: s.kind, ...(s.anchored ? { anchored: true } : {}), t0: new Date(base).toISOString(), t: p.map((q) => Math.round((q.t - base) / 60000)), p: p.flatMap((q) => [q.x, q.y, q.z].map((v) => Math.round((v / R) * 1000) / 1000)) };
  });
}
const CRAFT_DATE = JSON.parse(fs.readFileSync(path.join(SITE, 'data/craft.json'), 'utf8')).retrieved;

const SC = ELDE ? new Map() : await spacecraftList();
// Horizons kimlikleri, denenecek sırayla: yerdeki iniş aracının kendisi (ör. Huygens Titan'da; ana araçla aynı adlı olan önce), sonra ana
// araç, sonra öteki parçalar. Ad eşleşmesinde roket kademeleri dışarıda (MSL "Descent stage" adı "MSL Centaur Stage"e gitmesin)
const hzIdsOf = (c, place) => {
  const base = c.tags[0], out = [], add = (x, name = null) => { if (x && !out.some((o) => o.id === x)) out.push({ id: x, name }); };
  const lands = c.landings.filter((l) => l.at === place && /^(L|LA|LP|P|RO|LR)$/.test(l.type || '') && !/stage|centaur|booster/i.test(l.name || '')).sort((a, b) => (b.name === c.main) - (a.name === c.main));
  for (const l of lands) { const w = (l.name || '').toLowerCase().split(' ')[0]; const m = [...SC.entries()].find(([p, v]) => p.startsWith(base) && w.length > 2 && v.name.toLowerCase().includes(w) && !/stage|centaur|booster/i.test(v.name)); if (m) add(m[1].id, l.name); }
  for (const p of [...c.nssdc, ...c.parts.map((x) => x.piece)]) if (p && SC.has(p) && !/stage|centaur|booster/i.test(SC.get(p).name)) add(SC.get(p).id);
  return out;
};
fs.mkdirSync(OUTDIR, { recursive: true });
const scenes = {}, log = { real: 0, schem: 0, none: 0, fetched: 0 };
for (const c of CRAFT) {
  const key = (a) => (a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug);
  const places = [...new Set(c.at.map(key))].filter((p) => CODE[p]);
  for (const place of places) {
    const { R, GM } = bodyOf(place), at = c.at.find((a) => key(a) === place), file = `${c.id}__${place.replace('/', '-')}.json`;
    const land = c.landings.find((l) => l.at === place && l.lat != null && /^L/.test(l.status || ''));
    const entry = { id: c.id, name: c.name, kinds: at.kinds, arrive: at.arrive, land: land ? { lat: land.lat, lon: land.lon, name: land.site || land.name } : null };
    const ids = hzIdsOf(c, place), id = ids.length ? ids[0].id : null, open = c.events.some((e) => e.at === place && !e.end), yol = path.join(OUTDIR, file);
    // elde sağlam yol var mı; cismin içinden geçen eski dosya yok sayılır ve yeniden alınır (alınamazsa şematik)
    const eski = fs.existsSync(yol) ? JSON.parse(fs.readFileSync(yol, 'utf8')) : null, first = closedEvents(c.events, place, c.main)[0];
    // olayı göstermeyen yol da (en yakın geçişten uzak; yakalanmadan biten varış) yeniden alınır; alınana dek şematik ya da kalan kesit
    const kalan = eski ? eski.seg.filter((s) => !(s.kind === 'arrive' && first && early(s, R, first.apo))) : [];
    const usable = kalan.length > 0 && !(!first && !land && wide(kalan, R, at.close)), had = usable && !broken(kalan) && kalan.length === eski.seg.length;
    let segs = null;
    if (id && (ALL || open || !had)) {
      for (const { id: hid, name: part } of ids) {
        // GCAT inişi gün olarak verir: pencere günün sonuna kadar. Sorgu hata verirse öteki kimliğe geçilmez (o başka bir parçadır, asıl yolun yerini
        // almasın): önceki dosya kalır. Yalnız "bu aralıkta ya da merkezde yok" (null) sıradaki kimliği denetir
        try { segs = await realTrack(hid, place, c, R, GM, land && land.landed ? Date.parse(land.landed) + DAY : null, at.close ?? null); log.fetched++; }
        catch (e) { console.warn(`${c.name} @ ${place}: ${e.message}`); break; }
        // yeni alınan yol da olayı göstermeli: Horizons'un yolu kayıtlı en yakın geçişten çok uzaksa (Nozomi–Mars) çizilmez, şematik kalır
        if (segs && !first && !land && wide(segs, R, at.close)) { console.warn(`${c.name} @ ${place}: Horizons yolu kayıtlı en yakın geçişi (${at.close} km) göstermiyor; kullanılmadı`); segs = null; break; }
        if (segs && broken(segs)) { console.warn(`${c.name} @ ${place}: alınan yol cismin içinden geçiyor (seyrek örnek); kullanılmadı`); segs = null; break; }
        if (segs) { fs.writeFileSync(yol, JSON.stringify({ id: c.id, place, hz: hid, part, seg: segs }) + '\n'); break; }
      }
    }
    if (!segs && usable && kalan.length < eski.seg.length) fs.writeFileSync(yol, JSON.stringify({ ...eski, seg: kalan }) + '\n');
    if (segs || (usable && (ELDE || (id && !broken(kalan))))) {
      entry.file = file; log.real++;
      const part = JSON.parse(fs.readFileSync(yol, 'utf8')).part;
      if (part && part !== c.main) entry.name = part;          // yol iniş aracınınsa (Huygens Titan'da) onun adı
    } else { const el = schematic(c.events, place, R, c.main); if (el) { entry.el = el; log.schem++; } else { log.none++; continue; } }
    (scenes[place] ||= []).push(entry);
  }
}
// uydular: gezegen sahnelerinde büyük uyduların oskülatör öğeleri (2010-01-01, gezegenin ekvator düzlemi). n (derece/gün) ortalama dönemden:
// Horizons'un oskülatör N'si derece/saniyedir ve on yıllar içinde uyduyu yörüngede kaydırır
const moons = {};
if (ELDE) Object.assign(moons, OLD.moons);
else for (const [place, code] of Object.entries(CODE)) {
  if (!place.includes('/') || isSmall(place)) continue;
  const [p, m] = place.split('/');
  try {
    const res = await hz({ COMMAND: `'${code}'`, CENTER: `'500@${CODE[p]}'`, EPHEM_TYPE: 'ELEMENTS', CSV_FORMAT: 'YES', REF_PLANE: "'BODY EQUATOR'", START_TIME: "'2010-01-01'", STOP_TIME: "'2010-01-02'", STEP_SIZE: "'1'" });
    // JDTDB, Calendar, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR
    const row = soeRows(res, [2, 4, 5, 6, 8, 9, 11])[0];
    const { R } = bodyOf(p), mo = PLANETS.find((x) => x.slug === p).moonList.find((x) => x.slug === m);
    (moons[p] ||= []).push({ slug: m, name: mo.name, r: mo.r / R, e: +row[2], i: +row[4], om: +row[5], w: +row[6], n: 360 / Math.abs(mo.P), ma: +row[9], a: +row[11] / R, epoch: '2010-01-01' });
  } catch (e) {
    const eski = OLD && OLD.moons[p] && OLD.moons[p].find((x) => x.slug === m); if (eski) (moons[p] ||= []).push(eski);
    console.warn(`uydu ${place}: ${e.message}${eski ? ' (önceki kayıt korundu)' : ''}`);
  }
}
// cismin yönelimi ve Güneş'in yönü (sahnede kürenin dönüşü ve ışık): yıllık örnekler, 1958–2030. Dönme hızı IAU WGCCRE 2015'ten
// (Archinal ve ark. 2018; derece/gün), dönme açısının kendisi her örnekte Horizons'tan ölçülür: Güneş'ten bakışın cisim üstündeki noktası
// (gözlemci altı boylam; Horizons düz yönde dönenlerde batı, ters dönenlerde ve Ay'da doğu boylamı verir) ile Güneş'in ekvator
// çerçevesindeki açısından W = α☉ − λ☉. Böylece sallanma terimleri (Mimas, Tethys) de hesaba girer. Hyperion kaotik döner: yönelim yok.
const WD = { mercury: 6.1385108, venus: -1.4813688, moon: 13.17635815, mars: 350.89198226, jupiter: 870.536, saturn: 810.7939024, uranus: -501.1600928,
  neptune: 541.1397757, pluto: 56.3625225, 'mars/phobos': 1128.844585, 'mars/deimos': 285.161897, 'jupiter/io': 203.4889538, 'jupiter/europa': 101.3747235,
  'jupiter/ganymede': 50.3176081, 'jupiter/callisto': 21.5710715, 'saturn/mimas': 381.994555, 'saturn/enceladus': 262.7318996, 'saturn/tethys': 190.6979085,
  'saturn/dione': 131.5349316, 'saturn/rhea': 79.6900478, 'saturn/titan': 22.5769768, 'saturn/iapetus': 4.5379572, 'uranus/ariel': -142.8356681,
  'uranus/umbriel': -86.8688923, 'uranus/titania': -41.3514316, 'uranus/oberon': -26.7394932, 'uranus/miranda': -254.6906892, 'neptune/triton': -61.2572637,
  'neptune/proteus': 320.7654228, 'pluto/charon': 56.3625225 };
const bodies = {};
const unit = (q) => { const r = Math.hypot(q.x, q.y, q.z); return [q.t, ...[q.x, q.y, q.z].map((u) => Math.round((u / r) * 1e4) / 1e4)]; };
// Güneş'in cisme göre konumu. Horizons kimi cismi merkez olarak tanımaz: küçük cisimde cismin Güneş merkezli vektörünün tersi (aynı çerçeve: ekliptik),
// uyduda gezegenininki (fark milyarda birkaç)
async function sunFrom(place, span) {
  const q = (cmd, cen) => hz({ COMMAND: `'${cmd}'`, CENTER: `'500@${cen}'`, EPHEM_TYPE: 'VECTORS', VEC_TABLE: "'1'", CSV_FORMAT: 'YES', OUT_UNITS: "'KM-S'", REF_PLANE: PLANE(place), ...span });
  const v = await q(10, CODE[place]);
  if (!/Cannot find central body/.test(v)) return vecRows(v);
  if (isSmall(place)) return vecRows(await q(smallCmd(place), 10)).map((p) => ({ t: p.t, x: -p.x, y: -p.y, z: -p.z }));
  return vecRows(await q(10, CODE[place.split('/')[0]]));
}
if (ELDE) Object.assign(bodies, OLD.bodies);
else for (const place of Object.keys(scenes)) {
  const code = CODE[place], span = { START_TIME: "'1958-01-01'", STOP_TIME: "'2030-01-01'", STEP_SIZE: "'72'" }, eski = OLD && OLD.bodies[place], eskiSun = finiteSun(eski && eski.sun);
  let vr = null, sun = null;
  try {
    vr = await sunFrom(place, span); sun = vr.map(unit);
    // yıllık örnekler yalnız yavaş değişen yön için yeter: Merkür'ün yılı 88 gün, yakın-Dünya asteroitlerinin bir yıl kadar. Her yolun kendi
    // zaman aralığında sık örnek (en çok 4 günde bir, aralık başına ≤ 200) eklenir; sahne ışığı o anlarda doğru
    const wins = [];
    for (const t of scenes[place]) {
      if (t.file) { try { for (const sg of JSON.parse(fs.readFileSync(path.join(OUTDIR, t.file), 'utf8')).seg) { const b0 = Date.parse(sg.t0); wins.push([b0 + sg.t[0] * 60000, b0 + sg.t[sg.t.length - 1] * 60000]); } } catch { /* yol dosyası yok */ } }
      else if (t.el) { const b0 = Date.parse(t.el.t || t.arrive || ''); if (b0) wins.push([b0, b0 + 3 * DAYMS]); }
    }
    for (const [a0, b0] of wins) {
      if (!(b0 > a0)) continue;
      const n = Math.max(2, Math.min(200, Math.ceil((b0 - a0) / (4 * DAYMS))));
      try { for (const q of await sunFrom(place, { START_TIME: `'${fmt(a0)}'`, STOP_TIME: `'${fmt(b0 + 60000)}'`, STEP_SIZE: `'${n}'` })) sun.push(unit(q)); }
      catch (e) {                                                      // önceki dosyanın bu aralıktaki örnekleri kalır
        for (const q of eskiSun || []) if (q[0] >= a0 && q[0] <= b0 && !vr.some((y) => y.t === q[0])) sun.push(q);
        console.warn(`Güneş ${place}: ${e.message}`);
      }
    }
    sun.sort((p1, p2) => p1[0] - p2[0]); sun = finiteSun(sun);
  } catch (e) { sun = eskiSun; console.warn(`Güneş ${place}: ${e.message}${sun ? ' (önceki örnekler korundu)' : ' (ışık yönü yok)'}`); }
  // küçük cisimler: dönme dönemi SBDB'den (gerçek); ekseni ekliptiğin kuzeyi, başlangıç açısı temsilî (cismin kutbu ve evresi bilinmiyor sayılır)
  const sbr = isSmall(place) ? SMALL.find((x) => `sb/${x.slug}` === place) : null;
  if (sbr && sbr.rot > 0) { bodies[place] = { wd: Math.round((8640 / sbr.rot) * 1e4) / 1e4, w: [[Date.UTC(2000, 0, 1), 0]], sun, approx: true }; continue; }
  if (WD[place] == null) { bodies[place] = { wd: null, w: null, sun }; continue; }
  try {
    if (!vr) throw new Error('Güneş yönü alınamadı');
    const o = await hz({ COMMAND: `'${code}'`, CENTER: "'500@10'", EPHEM_TYPE: 'OBSERVER', QUANTITIES: "'14'", CSV_FORMAT: 'YES', ...span });
    // gözlemci tablosunda boş işaret sütunları var: dolu ikinci alan boylam
    const lons = soeRows(o, []).map((c) => +c.filter(Boolean)[1]);
    if (lons.length !== vr.length || !lons.every(Number.isFinite)) throw new Error('gözlemci altı boylam okunamadı');
    const east = WD[place] < 0 || place === 'moon';
    const w = vr.map((q, k) => {
      const lt = (Math.hypot(q.x, q.y, q.z) / 299792.458) * 1000, alpha = (Math.atan2(q.y, q.x) * 180) / Math.PI, lonE = east ? lons[k] : 360 - lons[k];
      return [Math.round(q.t - lt), Math.round((((alpha - lonE) % 360) + 360) % 360 * 100) / 100];
    });
    bodies[place] = { wd: WD[place], w, sun };
  } catch (e) {
    if (eski) bodies[place] = { ...eski, sun };
    console.warn(`yönelim ${place}: ${e.message}${eski ? ' (önceki kayıt korundu)' : ''}`);
  }
}
const nScenes = Object.keys(scenes).length;
if (log.real < 40 || nScenes < 15 || !scenes.saturn || !(moons.saturn || []).some((x) => x.slug === 'titan') || !(bodies.mars && bodies.mars.w && (bodies.mars.sun || []).length > 60)) { console.error(`yollar yazılmadı: gerçek ${log.real}, sahne ${nScenes}`); process.exit(1); }
const yiten = losses({ scenes, moons, bodies }, OLD);
if (yiten.length) { console.error(`yollar yazılmadı: önceki dosyaya göre veri yitiyor: ${yiten.slice(0, 12).join('; ')}`); process.exit(1); }
for (const v of Object.values(scenes)) v.sort((a, b) => (a.arrive || '9') < (b.arrive || '9') ? -1 : 1);
fs.writeFileSync(INDEX, JSON.stringify({ retrieved: ELDE ? OLD.retrieved : new Date().toISOString().slice(0, 10), scenes, moons, bodies }) + '\n');
const summary = `${nScenes} sahne; ${log.real} gerçek yol (Horizons; bu çalıştırmada ${log.fetched} sorgu), ${log.schem} şematik (GCAT), ${log.none} veri yok.`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Görev yolları\n\n${summary}\n`);
