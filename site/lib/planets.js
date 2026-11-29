// gezegenler (data/planets.json; scripts/gezegenler.mjs ile JPL ve GCAT'ten): cisim tanımları, türetilmiş değerler, görev özetleri
import DATA from '../data/planets.json';

const AU = 149597870.7;
// sıra, tür ve doku (public/tex/; modeller.mjs). halka: Satürn'ün halka dokusu
export const META = {
  mercury: { cls: 'rocky', tex: 'mercury.jpg' }, venus: { cls: 'rocky', tex: 'venus.jpg' }, earth: { cls: 'rocky', tex: 'earth_day_lo.webp' },
  moon: { cls: 'moon', tex: 'moon_color_lo.webp' }, mars: { cls: 'rocky', tex: 'mars.jpg' }, jupiter: { cls: 'gas', tex: 'jupiter.jpg' },
  saturn: { cls: 'gas', tex: 'saturn.jpg', ring: 'saturn_ring.png' }, uranus: { cls: 'ice', tex: 'uranus.jpg' }, neptune: { cls: 'ice', tex: 'neptune.jpg' },
  pluto: { cls: 'dwarf', tex: 'pluto.jpg' },
};
export const BODIES = DATA.bodies, PL_RETRIEVED = DATA.retrieved, PL_GCAT = DATA.gcatUpdated;
export const bodyBySlug = (slug) => BODIES.find((b) => b.slug === slug) || null;
const earth = BODIES.find((b) => b.key === 'Earth');
// türetilmiş: Dünya'ya oranlar, günberi/günöte, gün cinsinden dönem, °C
export function derived(b) {
  const P = b.phys, O = b.orbit;
  return {
    rRel: P.r / earth.phys.r, mRel: P.mass / earth.phys.mass, gRel: P.g / earth.phys.g,
    q: O.a != null ? O.a * (1 - O.e) : null, Q: O.a != null ? O.a * (1 + O.e) : null, aMkm: O.a != null ? (O.a * AU) / 1e6 : O.aKm / 1e6,
    perD: P.perY * 365.25, rotH: Math.abs(P.rot) * 24, retro: P.rot < 0, tempC: b.temp != null ? b.temp - 273.15 : null,
  };
}
export const KINDS = ['orbit', 'landed', 'rover', 'probe', 'impact', 'flyby', 'landFail', 'missed', 'lost', 'failed'];
export function kindCounts(missions) {
  const c = Object.fromEntries(KINDS.map((k) => [k, 0]));
  for (const m of missions) for (const k of m.kinds) c[k]++;
  return KINDS.filter((k) => c[k]).map((k) => [k, c[k]]);
}
// on yıllara göre (eskiden yeniye)
export function byDecade(missions) {
  const g = new Map();
  for (const m of missions) { const d = `${m.launch.slice(0, 3)}0`; if (!g.has(d)) g.set(d, []); g.get(d).push(m); }
  return [...g.entries()];
}
