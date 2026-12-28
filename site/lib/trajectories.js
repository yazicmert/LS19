// görev yolları sahneleri (data/yollar.json; scripts/yollar.mjs): yer ("mars", "saturn/titan") → yollar; gezegen sahnelerinin uyduları.
// Sahne bileşenine giden her şey düz veri (istemci bileşeni; işlev geçmez).
import DATA from '../data/yollar.json';
import { META, MOON_META, miniTex, bodyBySlug } from './planets';
import { shapeOf, ringOf } from './gezegen3b/hesap.js';
import { smallBySlug, smallModel } from './smallbodies';

export const TJ_RETRIEVED = DATA.retrieved;
export const sceneTracks = (place) => DATA.scenes[place] || [];
// cismin dokusu: gezegen (public/tex) ya da büyük uydu (public/gok/tex; şekil modeli olanlar dokusuz küre); küçük cisimde 3B şekil modeli
export function sceneBody(place) {
  const [p, m] = place.split('/');
  const B = (DATA.bodies || {})[place] || {}, rot = B.wd != null && B.w ? { wd: B.wd, w: B.w } : null, sun = B.sun || null;   // yönelim ve Güneş yönü
  if (p === 'sb') { const sb = smallBySlug(m); return { tex: null, ring: null, model: sb ? smallModel(sb) : null, rot, sun }; }   // küçük cisim: şekil modeli
  if (!m) return { tex: `/tex/${META[p].hi ? META[p].tex.replace('.webp', '_2k.webp') : META[p].tex}`, ring: META[p].ring ? `/tex/${META[p].ring}` : null, shape: shapeOf(p, bodyBySlug(p).phys.r), ringR: META[p].ring ? ringOf(bodyBySlug(p).phys.r) : null, rot, sun };   // sahnede küre küçük: 2048'lik kopya
  const mm = MOON_META[m] || {}; return { tex: mm.tex ? `/gok/tex/${mm.tex}` : null, ring: null, rot, sun };
}
// Güneş yönünün bugünü saran örnekleri (gezegen küresinin mevsimi; istemciye bütün dizi gitmesin): bir yıl öncesinden beş yıl sonrasına
export function sunWindow(slug, now = Date.now()) {
  const s = ((DATA.bodies || {})[slug] || {}).sun; if (!s) return null;
  const Y = 365.25 * 86400000, i = Math.max(0, s.findIndex((x) => x[0] > now - Y) - 1), j = s.findIndex((x) => x[0] > now + 5 * Y);
  return s.slice(i, j < 0 ? s.length : j + 1);
}
// gezegen sahnesindeki uydular (uydu sahnelerinde yok); sahnede küçücük küreler: küçük doku yeter (Satürn'de tam dokular 3 MB)
export const sceneMoons = (place) => (place.includes('/') ? [] : (DATA.moons[place] || []).map((m) => ({ ...m, tex: MOON_META[m.slug] && MOON_META[m.slug].tex ? miniTex(MOON_META[m.slug].tex) : null })));
// bir aracın sahneleri: gittiği yerlerden yolu olanlar (gerçek önce)
export function craftScenes(id) {
  const out = [];
  for (const [place, ts] of Object.entries(DATA.scenes)) { const t = ts.find((x) => x.id === id); if (t) out.push({ place, track: t }); }
  return out.sort((a, b) => (!!b.track.file - !!a.track.file) || ((a.track.arrive || '') < (b.track.arrive || '') ? -1 : 1));
}
