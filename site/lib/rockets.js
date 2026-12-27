// roket verisi (scripts/roketler.mjs üretir): GCAT ölçüleri, kademeleri ve fırlatma kaydı
import data from '../data/rockets.json';
import detail from '../data/rocket-detail.json';
import { matchRocket, westName } from './rockets-match.js';
import { mergeVehicle } from './rocket-detail.js';
import { rocketCountries } from './country.js';
import { reachOf } from './roketYorunge.js';

export const RK_RETRIEVED = data.retrieved;
export const RK_UPDATED = data.updated;                                   // GCAT biçimi: "2026 Nov 27"
export const RK_UPDATED_ISO = new Date(`${data.updated} UTC`).toISOString().slice(0, 10);
export const RK_SINCE = data.since;
// GCAT kaydı + yayımlanmış değerler + tutarlılık süzgeci (lib/rocket-detail.js mergeVehicle)
export const ROCKETS = data.vehicles.map((v) => ({ ...mergeVehicle(v, detail, data.vehicles), aka: westName(v.name) }));
const NAMES = ROCKETS.map((v) => v.name);
export const rocketBySlug = (slug) => ROCKETS.find((v) => v.slug === slug) || null;
// Launch Library 2 araç adından roket sayfası (yoksa null)
export const rocketForLL2 = (name) => { const n = matchRocket(name, NAMES); return n ? ROCKETS.find((v) => v.name === n) : null; };
export const rate = (v) => (v.stats.total ? v.stats.success / v.stats.total : null);
// roketin ülkeleri: lib/country.js (üreticinin devleti; Ariane ve Vega ayrıca Avrupa (ESA))
export { rocketCountries };
// dizin tablosu için ince kayıt (fırlatma listesi gitmez); orb: kanıtlanan en yüksek yörünge (lib/roketYorunge.js; görevleri sayfa verir, 4 MB'lık
// gorevler.json roket verisini kullanan her sayfaya girmesin)
export const rocketRecord = (v, missions) => ({ slug: v.slug, name: v.name, aka: v.aka, family: v.family, maker: v.manufacturer, cc: rocketCountries(v), length: v.spec.length, leo: v.spec.leo, orb: reachOf(v, missions)?.tier || null, total: v.stats.total, success: v.stats.success, failure: v.stats.failure, pad: v.stats.pad, first: v.stats.first, last: v.stats.last });
