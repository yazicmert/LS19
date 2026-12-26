// gezegenler (data/planets.json; scripts/gezegenler.mjs ile JPL ve GCAT'ten): cisim tanımları, türetilmiş değerler, görev özetleri
import DATA from '../data/planets.json';
import { gcatDay } from './sat.js';

const AU = 149597870.7;
// sıra, tür ve doku (public/tex/; modeller.mjs, tools/model/gezegen_doku.py). normal: ölçülmüş yükseklikten normal haritası (gerçek oranda);
// hi: 4096 genişlikli, küçük ekrana _2k kopyası iner; layers: kürede seçilen görünümler (ilki açılışta); ring: Satürn'ün halka şeridi; view: küre açılırken öne
// gelen boylam (Ay'ın yakın yüzü, Jüpiter'in Büyük Kırmızı Lekesi, Satürn ve Neptün'ün görüntülenen yüzü)
export const META = {
  mercury: { cls: 'rocky', tex: 'mercury.webp', normal: 'mercury_normal.webp', hi: true },
  venus: { cls: 'rocky', tex: 'venus.jpg', layers: [{ k: 'cloud', tex: 'venus.jpg' }, { k: 'radar', tex: 'venus_radar.webp', hi: true }] },
  earth: { cls: 'rocky', tex: 'earth_day_lo.webp', layers: [{ k: 'day', tex: 'earth_viirs.webp', hi: true }, { k: 'clear', tex: 'earth_bluemarble.webp', hi: true }], view: 10 },
  moon: { cls: 'moon', tex: 'moon_color_lo.webp', normal: 'moon_normal.webp', view: 0 }, mars: { cls: 'rocky', tex: 'mars.webp', normal: 'mars_normal.webp', hi: true, view: -70 },
  jupiter: { cls: 'gas', tex: 'jupiter.webp', hi: true, view: -50 }, saturn: { cls: 'gas', tex: 'saturn.webp', hi: true, ring: 'saturn_ring.webp', view: 0 },
  uranus: { cls: 'ice', tex: 'uranus.webp' }, neptune: { cls: 'ice', tex: 'neptune.webp', view: -30 },
  pluto: { cls: 'dwarf', tex: 'pluto.webp', partial: true, face: 180, view: 180, pitchMin: -0.2 },   // bütün küre (NASA Eyes, New Horizons); partial: görüntülenmemiş güney gri; face: dizindeki diskin ortasındaki boylam (kalp)
};
export const layersOf = (slug) => META[slug].layers || [{ k: null, tex: META[slug].tex, normal: META[slug].normal || null, hi: !!META[slug].hi }];
// kart ve ölçek şeridindeki küçük diskler: dokunun görünen yarıküresi, gösterildiği boyda (public/disk/; derlemede scripts/diskler.mjs üretir)
export const diskTex = (tex) => `/disk/${tex.replace(/\.\w+$/, '.webp')}`;
// bütün dokunun 640 piksellik kopyası (public/mini/): kürenin ilk görüntüsü ve yol sahnesindeki küçücük küreler
export const miniTex = (tex) => `/mini/${tex.replace(/\.\w+$/, '.webp')}`;
export const BODIES = DATA.bodies, PL_RETRIEVED = DATA.retrieved, PL_GCAT = gcatDay(DATA.gcatUpdated, DATA.retrieved);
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
export const KINDS = ['orbit', 'landed', 'rover', 'probe', 'impact', 'flyby', 'landFail', 'missed', 'noOrbit', 'silent', 'lost', 'failed'];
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

// büyük uydular: doku (public/gok/tex/; NASA Eyes küp haritalarından eşdikdörtgene) ya da şekil modeli (public/gok/sekil/). partial: uzay
// araçlarının görüntülemediği bölgeler haritada gri (Voyager 2 yalnız güney yarıları gördü); surface: Titan'ın pusun altındaki yüzeyi (Cassini)
export const MOON_META = {
  phobos: { shape: 'phobos.glb' }, deimos: { shape: 'deimos.glb' },
  io: { tex: 'io.webp' }, europa: { tex: 'europa.webp' }, ganymede: { tex: 'ganymede.webp' }, callisto: { tex: 'callisto.webp' },
  mimas: { shape: 'mimas.glb' }, enceladus: { tex: 'enceladus.webp' }, tethys: { tex: 'tethys.webp' }, dione: { tex: 'dione.webp' }, rhea: { tex: 'rhea.webp' },
  titan: { tex: 'titan.webp', surface: true }, hyperion: { shape: 'hyperion.glb' }, iapetus: { tex: 'iapetus.webp' },
  miranda: { tex: 'miranda.webp', partial: true }, ariel: { tex: 'ariel.webp', partial: true }, umbriel: { tex: 'umbriel.webp', partial: true },
  titania: { tex: 'titania.webp', partial: true }, oberon: { tex: 'oberon.webp', partial: true },
  triton: { tex: 'triton.webp', partial: true }, proteus: { shape: 'proteus.glb' }, charon: { tex: 'charon.webp', partial: true },
};
const G = 6.6743e-11, MOON_R = 1737.4;
export const moonList = (b) => b.moonList || [];
export const majorMoons = (b) => moonList(b).filter((m) => m.slug);
export const MOON_PAGES = BODIES.flatMap((b) => majorMoons(b).map((m) => ({ slug: b.slug, moon: m.slug })));
export function moonBySlug(slug, moon) { const b = bodyBySlug(slug); return b ? { body: b, m: majorMoons(b).find((x) => x.slug === moon) || null } : { body: null, m: null }; }
// GM'den kütle, yüzey çekimi, kaçış hızı; Ay'a (Dünya'nın) oran; i > 90°: ters yönde dolanır
export function moonDerived(m) {
  const gm = m.gm != null ? m.gm * 1e9 : null, r = m.r != null ? m.r * 1e3 : null;
  return { mass: gm != null ? gm / G : null, g: gm && r ? gm / (r * r) : null, vesc: gm && r ? Math.sqrt((2 * gm) / r) / 1e3 : null, rRel: m.r != null ? m.r / MOON_R : null, retro: m.i != null && m.i > 90 };
}
// görev → araç sayfası (data/craft.json kimliği: ilk uluslararası tanıtıcının küçük harfli hali)
export const craftId = (m) => String(m.tags ? m.tags[0] : m.tag).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
