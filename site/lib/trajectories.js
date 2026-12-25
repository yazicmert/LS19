// görev yolları sahneleri (data/yollar.json; scripts/yollar.mjs): yer ("mars", "saturn/titan") → yollar; gezegen sahnelerinin uyduları.
// Sahne bileşenine giden her şey düz veri (istemci bileşeni; işlev geçmez).
import DATA from '../data/yollar.json';
import { META, MOON_META, miniTex } from './planets';
import { smallBySlug, smallModel } from './smallbodies';

export const TJ_RETRIEVED = DATA.retrieved;
export const sceneTracks = (place) => DATA.scenes[place] || [];
// cismin dokusu: gezegen (public/tex) ya da büyük uydu (public/gok/tex; şekil modeli olanlar dokusuz küre); küçük cisimde 3B şekil modeli
export function sceneBody(place) {
  const [p, m] = place.split('/');
  const B = (DATA.bodies || {})[place] || {}, rot = B.wd != null && B.w ? { wd: B.wd, w: B.w } : null, sun = B.sun || null;   // yönelim ve Güneş yönü
  if (p === 'sb') { const sb = smallBySlug(m); return { tex: null, ring: null, model: sb ? smallModel(sb) : null, rot, sun }; }   // küçük cisim: şekil modeli
  if (!m) return { tex: `/tex/${META[p].tex}`, ring: META[p].ring ? `/tex/${META[p].ring}` : null, rot, sun };
  const mm = MOON_META[m] || {}; return { tex: mm.tex ? `/gok/tex/${mm.tex}` : null, ring: null, rot, sun };
}
// gezegen sahnesindeki uydular (uydu sahnelerinde yok); sahnede küçücük küreler: küçük doku yeter (Satürn'de tam dokular 3 MB)
export const sceneMoons = (place) => (place.includes('/') ? [] : (DATA.moons[place] || []).map((m) => ({ ...m, tex: MOON_META[m.slug] && MOON_META[m.slug].tex ? miniTex(MOON_META[m.slug].tex) : null })));
// bir aracın sahneleri: gittiği yerlerden yolu olanlar (gerçek önce)
export function craftScenes(id) {
  const out = [];
  for (const [place, ts] of Object.entries(DATA.scenes)) { const t = ts.find((x) => x.id === id); if (t) out.push({ place, track: t }); }
  return out.sort((a, b) => (!!b.track.file - !!a.track.file) || ((a.track.arrive || '') < (b.track.arrive || '') ? -1 : 1));
}
