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
// Parçalar: yolcisim.mjs (cisimler), yolsorgu.mjs (Horizons sorguları), yolalma.mjs (gerçek yol), yolkesit.mjs (kesit denetimleri, şematik yol),
//   yolyonelim.mjs (uydular, dönüş, Güneş yönü).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { horizons, losses } from './horizons.mjs';
import { DAY, closedEvents, broken, wide, early, schematic } from './yolkesit.mjs';
import { bodyTable } from './yolcisim.mjs';
import { queries, idsFor } from './yolsorgu.mjs';
import { realTrack } from './yolalma.mjs';
import { moonOrbits, orientation } from './yolyonelim.mjs';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUTDIR = path.join(SITE, 'public/yol'), INDEX = path.join(SITE, 'data/yollar.json');
const has = (k) => process.argv.includes(k), RAPOR = has('--rapor') ? process.argv[process.argv.indexOf('--rapor') + 1] : null, ALL = has('--hepsi'), ELDE = has('--elde');
const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null), writeJson = (file, x) => fs.writeFileSync(file, JSON.stringify(x) + '\n');
const OLD = readJson(INDEX);                                                   // önceki çıktı: bu kez alınamayan cisim ya da uydunun kaydı buradan korunur
const { craft: CRAFT, retrieved } = readJson(path.join(SITE, 'data/craft.json')), table = bodyTable(readJson(path.join(SITE, 'data/planets.json')));
const hz = horizons({ fetch, headers: { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' } });
const Q = queries(hz, table), SC = ELDE ? new Map() : await Q.spacecraft(), log = { real: 0, schem: 0, none: 0, fetched: 0 };

const placeOf = (a) => (a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug);
// Horizons'tan yeni yol: { hz, part, seg } ya da null. Yalnız "bu aralıkta ya da merkezde yok" (null) sıradaki kimliği denetir; sorgu hata verirse
// öteki kimliğe geçilmez (o başka bir parçadır, asıl yolun yerini almasın): önceki dosya kalır
async function fetchTrack(c, place, ids, { R, GM, landedAt, closeKm, onlyPass }) {
  const refuse = (why) => { console.warn(`${c.name} @ ${place}: ${why}`); return null; }, small = table.isSmall(place);
  for (const { id, name } of ids) {
    // merkezi tanımsız küçük cisimde yalnız yakın geçişler Güneş merkezli farkla alınır
    const diff = small && !closedEvents(c.events, place, c.main).length ? table.smallCmd(place) : null, ask = (t0, t1, n) => Q.vectors(id, place, t0, t1, n, diff);
    let seg;
    try { seg = await realTrack(c, place, { ask, body: { R, GM, small }, landedAt, closeKm, now: Date.parse(retrieved) }); log.fetched++; }
    catch (e) { return refuse(e.message); }
    if (!seg) continue;
    // yol olayı göstermeli: Horizons'un yolu kayıtlı en yakın geçişten çok uzaksa (Nozomi–Mars) çizilmez, şematik kalır
    if (onlyPass && wide(seg, R, closeKm)) return refuse(`Horizons yolu kayıtlı en yakın geçişi (${closeKm} km) göstermiyor; kullanılmadı`);
    if (broken(seg)) return refuse('alınan yol cismin içinden geçiyor (seyrek örnek); kullanılmadı');
    return { hz: id, part: name, seg };
  }
  return null;
}
// aracın bir yerdeki sahne kaydı: gerçek yol (dosyası) ya da şematik öğeler; ikisi de yoksa null
async function sceneEntry(c, place) {
  const { R, GM } = table.sizeOf(place), at = c.at.find((a) => placeOf(a) === place), file = `${c.id}__${place.replace('/', '-')}.json`, yol = path.join(OUTDIR, file);
  const land = c.landings.find((l) => l.at === place && l.lat != null && /^L/.test(l.status || '')) || null, first = closedEvents(c.events, place, c.main)[0], onlyPass = !first && !land;
  const entry = { id: c.id, name: c.name, kinds: at.kinds, arrive: at.arrive, land: land && { lat: land.lat, lon: land.lon, name: land.site || land.name } };
  // eldeki dosyanın olayı gösteren kesitleri (yakalanmadan biten varış ve en yakın geçişten uzak yol sayılmaz). Eksik, cismin içinden geçen ya da
  // süren görevin yolu yeniden alınır; alınana dek kalan kesit ya da şematik
  const old = readJson(yol), kept = old ? old.seg.filter((s) => !(s.kind === 'arrive' && first && early(s, R, first.apo))) : [];
  const usable = kept.length > 0 && !(onlyPass && wide(kept, R, at.close)), sound = usable && !broken(kept), whole = sound && kept.length === old.seg.length;
  const ids = idsFor(c, place, SC), open = c.events.some((e) => e.at === place && !e.end);
  // GCAT inişi gün olarak verir: pencere günün sonuna kadar
  const fresh = ALL || open || !whole ? await fetchTrack(c, place, ids, { R, GM, onlyPass, closeKm: at.close ?? null, landedAt: land && land.landed ? Date.parse(land.landed) + DAY : null }) : null;
  if (fresh) writeJson(yol, { id: c.id, place, ...fresh });
  else if (usable && kept.length < old.seg.length) writeJson(yol, { ...old, seg: kept });
  if (fresh || (usable && ELDE) || (sound && ids.length)) {
    const { part } = fresh || old; log.real++;
    return { ...entry, name: part && part !== c.main ? part : c.name, file };  // yol iniş aracınınsa (Huygens Titan'da) onun adı
  }
  const el = schematic(c.events, place, R, c.main); log[el ? 'schem' : 'none']++;
  return el && { ...entry, el };
}
// yolun zaman aralıkları (ms): dosyadaki kesitler ya da şematik yolun ilk 3 günü
function windowsOf({ file, el, arrive }) {
  if (file) return readJson(path.join(OUTDIR, file)).seg.map(({ t0, t }) => [t[0], t[t.length - 1]].map((m) => Date.parse(t0) + m * 60000));
  const t = Date.parse(el.t || arrive || ''); return t ? [[t, t + 3 * DAY]] : [];
}

fs.mkdirSync(OUTDIR, { recursive: true });
const scenes = {};
for (const c of CRAFT) for (const place of new Set(c.at.map(placeOf))) {
  const entry = table.CODE[place] ? await sceneEntry(c, place) : null;
  if (entry) (scenes[place] ||= []).push(entry);
}
const moons = ELDE ? OLD.moons : await moonOrbits(hz, table, OLD), bodies = ELDE ? OLD.bodies : {};
if (!ELDE) for (const place of Object.keys(scenes)) {
  const b = await orientation(place, { hz, sunFrom: Q.sunFrom, table, windows: scenes[place].flatMap(windowsOf), old: OLD?.bodies[place] });
  if (b) bodies[place] = b;
}

const nScenes = Object.keys(scenes).length, refuse = (why) => { console.error(`yollar yazılmadı: ${why}`); process.exit(1); };
const complete = scenes.saturn && moons.saturn?.some((x) => x.slug === 'titan') && bodies.mars?.w && (bodies.mars.sun || []).length > 60;
if (log.real < 40 || nScenes < 15 || !complete) refuse(`gerçek ${log.real}, sahne ${nScenes}`);
const lost = losses({ scenes, moons, bodies }, OLD);
if (lost.length) refuse(`önceki dosyaya göre veri yitiyor: ${lost.slice(0, 12).join('; ')}`);
for (const v of Object.values(scenes)) v.sort((a, b) => (a.arrive || '9') < (b.arrive || '9') ? -1 : 1);
writeJson(INDEX, { retrieved: ELDE ? OLD.retrieved : new Date().toISOString().slice(0, 10), scenes, moons, bodies });
const summary = `${nScenes} sahne; ${log.real} gerçek yol (Horizons; bu çalıştırmada ${log.fetched} sorgu), ${log.schem} şematik (GCAT), ${log.none} veri yok.`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Görev yolları\n\n${summary}\n`);
