// sitenin özet sayıları (ana sayfa tanımı ve arama sonucu metni): veriden sayılır, aşağı yuvarlanır ki "en az" anlamıyla doğru kalsın.
// Yalnız sunucuda (görev ve uydu dosyaları büyük)
import CAT from '../data/satcat.json';
import { OBJECTS } from './asteroids.js';
import { DAMIT_INFO } from './damit-katalog.js';
import { missionStats } from './gorevler.js';
import { num } from './i18n.js';

export const COUNTS = { sats: CAT.gp.count, missions: missionStats().total, shapes: OBJECTS.length + DAMIT_INFO.count };
const STEP = { sats: 1000, missions: 100, shapes: 100 };
// → { sats: '17,000', missions: '7500', shapes: '2100' }
export const roundCounts = (lang, counts = COUNTS) => Object.fromEntries(Object.entries(counts).map(([k, n]) => [k, num(lang, Math.floor(n / STEP[k]) * STEP[k], 0)]));
