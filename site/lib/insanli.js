// astronotlar ve insanlı uçuşlar (data/insanli.json; scripts/insanli.mjs, The Space Devs Launch Library 2). Yalnız sunucuda.
// Uçuşun görev kaydı (data/gorevler.json): LL2 fırlatma kimliği (ll) üzerinden.
import DATA from '../data/insanli.json';
import { MISSIONS } from './gorevler.js';

// LL2 Laika'nın uzayda kalma süresini bugüne dek sayıyor (iniş yok): Laika uçuşun ilk saatlerinde öldü, kesin süre kaynakta yok; gösterilmez
const FIX = { laika: { tis: 0 } };
export const ASTRONAUTS = DATA.astronauts.map((a) => (FIX[a.slug] ? { ...a, ...FIX[a.slug] } : a)), AS_RETRIEVED = DATA.retrieved;
const BY_SLUG = new Map(ASTRONAUTS.map((a) => [a.slug, a])), FLIGHT = new Map(DATA.flights.map((f) => [f.ll, f]));
const MS_OF = new Map(MISSIONS.filter((m) => m.ll).map((m) => [m.ll, m]));
export const astronautBySlug = (s) => BY_SLUG.get(String(s || '')) || null;
// bir astronotun uçuşları: [{ f (LL2 uçuşu), m (görev kaydı ya da null), role }]
export function flightsOf(a) {
  return a.flights.map((ll) => { const f = FLIGHT.get(ll), m = MS_OF.get(ll) || null; return f ? { f, m, role: (f.crew.find((c) => c[0] === a.slug) || [])[1] || null } : null; }).filter(Boolean);
}
// görev sayfasındaki ekip: [{ a (astronot ya da null), slug, role, landed }]
export function crewOf(m) {
  if (!m.crew) return [];
  const f = FLIGHT.get(m.ll);
  return m.crew.map(([slug, role]) => ({ a: BY_SLUG.get(slug) || null, slug, role, landed: f ? f.land.includes(slug) : true }));
}
// durum grupları (süzgeç): uçmuş/eğitimde/kayıp; LL2 durum adları
export const STATUS_GROUP = (s) => (/^Lost|Died/.test(s || '') ? 'lost' : s === 'Active' ? 'active' : s === 'In-Training' ? 'training' : s === 'Deceased' ? 'deceased' : s === 'Occasional Spaceflight' ? 'occasional' : 'retired');
// liste satırı (istemciye giden düz veri)
export const astroRow = (a) => ({ s: a.slug, n: a.name, cc: a.cc, ag: a.ag, st: STATUS_GROUP(a.status), ty: a.type, nf: a.nf, tis: a.tis || 0, eva: a.eva || 0, ne: a.nEva, f: a.first, l: a.last });
