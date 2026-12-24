// görev ve astronot istatistiği (/missions/stats): data/gorevler.json ve data/insanli.json'dan türetilen sayılar. Saf ve sunucu tarafı;
// sayfa sonuçları düz veri olarak grafik bileşenine verir. Yörüngeye ya da derin uzaya giden fırlatmalar sayılır (sub = 1 olan insanlı
// yörünge altı uçuşlar fırlatma sayımlarının dışında, insanlı uçuş grafiğinde ayrı seri). Kalkmamış fırlatmalar (nl) hiçbir sayıma girmez.
import { MISSIONS, KINDS, OUTCOMES, LAUNCH_GROUPS, groupOf } from './gorevler.js';
import { ASTRONAUTS } from './insanli.js';

// fırlatma ülkesi grupları (lib/gorevler.js; görev listesinin "fırlatan ülke" süzgeciyle aynı): renk yuvası 7 + "Diğer"; Fransa ve ESA aynı seride
export { LAUNCH_GROUPS, groupOf };
const year = (m) => +m.d.slice(0, 4);
export const YEAR_MIN = Math.min(...MISSIONS.map(year)), YEAR_MAX = Math.max(...MISSIONS.map(year));
const LAUNCHES = MISSIONS.filter((m) => !m.sub && !m.nl);
// uzaya çıkmış kişi: en az bir uçuşu görev kaydına bağlı. LL2'nin uçuş saydığı Apollo 1 (rampadaki yangın) ve atmosfer içi denemeler sayılmaz
const FLIGHTS = new Set(MISSIONS.filter((m) => m.crew).map((m) => m.ll)), FLOWN = ASTRONAUTS.filter((a) => a.nf && a.flights.some((ll) => FLIGHTS.has(ll)));

const range = (a, b, st = 1) => { const r = []; for (let v = a; v <= b; v += st) r.push(v); return r; };
// kovalı yığılmış sayım: bucketOf(m) → kova, serOf(m) → seri anahtarı
function stack(list, buckets, series, bucketOf, serOf) {
  const idx = new Map(buckets.map((b, i) => [b, i])), vals = buckets.map(() => series.map(() => 0));
  for (const m of list) { const i = idx.get(bucketOf(m)), j = series.indexOf(serOf(m)); if (i != null && j >= 0) vals[i][j]++; }
  return buckets.map((b, i) => ({ key: b, vals: vals[i], total: vals[i].reduce((s, v) => s + v, 0) }));
}
const DECADES = range(Math.floor(YEAR_MIN / 10) * 10, Math.floor(YEAR_MAX / 10) * 10, 10);
const dec = (m) => Math.floor(year(m) / 10) * 10;
export const launchesPerYear = () => ({ series: [...LAUNCH_GROUPS, 'o'], buckets: stack(LAUNCHES, range(YEAR_MIN, YEAR_MAX), [...LAUNCH_GROUPS, 'o'], year, groupOf) });
export const outcomePerDecade = () => ({ series: OUTCOMES, buckets: stack(LAUNCHES, DECADES, OUTCOMES, dec, (m) => m.ok) });
export const kindPerDecade = () => ({ series: KINDS, buckets: stack(LAUNCHES, DECADES, KINDS, dec, (m) => m.kind) });
export const crewedPerYear = () => {
  const crewed = MISSIONS.filter((m) => m.crew), from = Math.min(...crewed.map(year));
  return { series: ['orb', 'sub'], buckets: stack(crewed, range(from, YEAR_MAX), ['orb', 'sub'], year, (m) => (m.sub ? 'sub' : 'orb')) };
};
export const headline = () => {
  const crewed = MISSIONS.filter((m) => m.crew);
  return { launches: LAUNCHES.length, crewed: crewed.length, crewedSub: crewed.filter((m) => m.sub).length, people: FLOWN.length, yFrom: YEAR_MIN, yTo: YEAR_MAX };
};
// sıralamalar yalnız uçmuş insanları sayar (nf > 0): LL2'nin insan olmayan kayıtları (Laika, Starman, mankenler) dışarıda
export const topTime = (n = 15) => ASTRONAUTS.filter((a) => a.nf && a.tis > 0).sort((a, b) => b.tis - a.tis || b.nf - a.nf).slice(0, n).map((a) => ({ s: a.slug, n: a.name, v: a.tis, cc: a.cc[0] || '', x: a.nf }));
export const topEva = (n = 15) => ASTRONAUTS.filter((a) => a.nf && a.eva > 0).sort((a, b) => b.eva - a.eva || b.nEva - a.nEva).slice(0, n).map((a) => ({ s: a.slug, n: a.name, v: a.eva, cc: a.cc[0] || '', x: a.nEva }));
export const peopleByCountry = (n = 12) => {
  const m = new Map();
  for (const a of FLOWN) for (const c of new Set(a.cc)) m.set(c, (m.get(c) || 0) + 1);
  return [...m.entries()].map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v || a.k.localeCompare(b.k)).slice(0, n);
};
