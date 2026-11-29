// küçük cisimler (asteroit, kuyrukluyıldız, Kuiper kuşağı cismi) ve onlara giden görevler (data/planets.json small; scripts/gezegenler.mjs):
// JPL SBDB fiziksel ve yörünge verisi, GCAT görev kayıtları. 3B şekil: asteroit kataloğundaki model (public/models/ast) ya da NASA Eyes
// şekil modeli (public/gok/sekil).
import DATA from '../data/planets.json';

export const SMALL = DATA.small || [];
export const smallBySlug = (slug) => SMALL.find((s) => s.slug === slug) || null;
export const smallModel = (s) => (s.ast ? `/models/ast/${s.ast}.glb` : s.shape ? `/gok/sekil/${s.shape}` : null);
// bir aracın küçük cisim adresi "sb/<slug>"
export const SB_RE = /^sb\/([a-z0-9-]+)$/;
// kısa ad: numaralı asteroitte numarasız ("101955 Bennu" → "Bennu"); kuyrukluyıldızda tam ad ("67P/Churyumov-Gerasimenko")
export const smallName = (s) => (s.kind === 'comet' ? s.name : s.name.replace(/^\d+\s+/, ''));
// GM (km³/s²) → kütle (kg)
export const smallMass = (s) => (s.gm ? s.gm / 6.6743e-20 : null);
// ilk ziyaret (varış tarihi en erken görev)
export const firstVisit = (s) => s.missions.map((m) => m.arrive).filter(Boolean).sort()[0] || null;
