// astronotlar ve insanlı uçuşlar (data/insanli.json; scripts/insanli.mjs, The Space Devs Launch Library 2). Yalnız sunucuda.
// Uçuşun görev kaydı (data/gorevler.json): LL2 fırlatma kimliği (ll) üzerinden.
import DATA from '../data/insanli.json';
import { MISSIONS, atmMissions } from './gorevler.js';
import { buildCrew, STATUS_GROUP, bioText, ALIAS } from './astronotKural.js';
import { reachedSpace, below100 } from './gorevKural.js';

export { STATUS_GROUP, bioText };

// Sayım kuralı, uçuşlardan hesaplanan süreler ve LL2'nin yanlışlarının düzeltmeleri: lib/astronotKural.js
const B = buildCrew(DATA);
export const ASTRONAUTS = B.astronauts, AS_RETRIEVED = DATA.retrieved;
const BY_SLUG = new Map(ASTRONAUTS.map((a) => [a.slug, a])), FLIGHT = new Map(B.flights.map((f) => [f.ll, f]));
const MS_OF = new Map([...MISSIONS, ...atmMissions].filter((m) => m.ll).map((m) => [m.ll, m]));
export const astronautBySlug = (s) => BY_SLUG.get(ALIAS[s] || String(s || '')) || null;
// bir astronotun uçuşları: [{ f (LL2 uçuşu), m (görev kaydı ya da null), role, space (uzaya çıktı mı), dur (kişinin süresi), now (dönmemişti) }]
export function flightsOf(a) {
  return a.flights.map((ll) => { const f = FLIGHT.get(ll), m = MS_OF.get(ll) || null; return f ? { f, m, role: (f.crew.find((c) => c[0] === a.slug) || [])[1] || null, ...B.rides.get(`${a.slug}|${ll}`) } : null; }).filter(Boolean);
}
// uzaya çıkmış kişi sayısı ve bunlardan yalnız 80–100 km arasına çıkanlar (liste sayfasındaki tanım notu)
const FLOWN = ASTRONAUTS.filter((a) => a.nf);
export const PEOPLE = { flown: FLOWN.length, below100: FLOWN.filter((a) => a.flights.map((ll) => FLIGHT.get(ll)).filter(reachedSpace).every(below100)).length };
// görev sayfasındaki ekip: [{ a (astronot ya da null), slug, role, landed }]
export function crewOf(m) {
  if (!m.crew) return [];
  const f = FLIGHT.get(m.ll);
  return m.crew.map(([slug, role]) => ({ a: BY_SLUG.get(slug) || null, slug, role, landed: f ? f.land.includes(slug) : true }));
}
// liste satırı (istemciye giden düz veri); no: uçtu ama uzaya çıkmadı
export const astroRow = (a) => ({ s: a.slug, n: a.name, cc: a.cc, ag: a.ag, st: STATUS_GROUP(a.status), ty: a.type, nf: a.nf, now: a.now ? 1 : 0, no: !a.nf && a.flights.length ? 1 : 0, tis: a.tis || 0, eva: a.eva || 0, ne: a.nEva, f: a.first, l: a.last });
