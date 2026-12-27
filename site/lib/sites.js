// fırlatma üsleri verisi (data/sites.json, scripts/usler.mjs ile GCAT'ten) ve sayfaların ortak yardımcıları
import DATA from '../data/sites.json';
import ROCKETS from '../data/rockets.json';
import { num } from './i18n.js';
import { countryName } from './country.js';
import { gcatDay } from './sat.js';

export const SITES = DATA.sites, SITES_RETRIEVED = DATA.retrieved, SITES_UPDATED = gcatDay(DATA.updated, DATA.retrieved), SITES_TOTAL = DATA.total;
export const siteBySlug = (slug) => SITES.find((s) => s.slug === slug) || null;
// üssün dile göre adı (scripts/usler.mjs AD); GCAT'in kısa adı (name) yalnız ikisi de yoksa
export const siteName = (lang, s) => (lang === 'tr' && s.tr) || s.en || s.name;
// uydunun kalktığı üs, sitenin adı ve ülkesiyle ("Baykonur, Kazakistan"); GCAT'in karışık dilli resmî adı ("GIK-5, Baykonur, Kazakstan") yalnız üs
// listede yoksa. Ld: lib/sat.js mapGcat'in launch alanı (kısa ad: modelli uyduların haftalık dosyasında GCAT kodu yok; Kagoshima bugün Uchinoura)
export const siteOfLaunch = (Ld) => SITES.find((x) => x.gcat.includes(Ld.siteCode)) || SITES.find((x) => x.name === (Ld.siteShort === 'Kagoshima' ? 'Uchinoura' : Ld.siteShort)) || null;
export function satSite(lang, Ld) {
  const s = siteOfLaunch(Ld);
  return s ? [siteName(lang, s), s.sea ? null : countryName(lang, s.cc)].filter(Boolean).join(', ') : Ld.site;
}
const RK = new Set(ROCKETS.vehicles.map((v) => v.slug));
export const rocketHref = (lang, slug) => (RK.has(slug) ? `/${lang}/rockets/${slug}` : null);
// ülke adı: tarayıcı/Node'un kendi listesinden (ISO 3166), dile göre (lib/country.js; uydu, roket ve görev ülkeleriyle ortak)
export { countryName };
const HEM = { tr: ['K', 'G', 'D', 'B'], en: ['N', 'S', 'E', 'W'] };
export const fmtLat = (lang, lat) => `${num(lang, Math.abs(lat), 2)}° ${HEM[lang === 'tr' ? 'tr' : 'en'][lat >= 0 ? 0 : 1]}`;
export const fmtLon = (lang, lon) => `${num(lang, Math.abs(lon), 2)}° ${HEM[lang === 'tr' ? 'tr' : 'en'][lon >= 0 ? 2 : 3]}`;
// küre için ince liste (istemciye yalnız bu gider)
export const globeSites = (lang, L) => SITES.filter((s) => s.lat != null).map((s) => ({
  slug: s.slug, name: siteName(lang, s), lat: s.lat, lon: s.lon, total: s.stats.total, totalLabel: L.launchesN(num(lang, s.stats.total, 0)),
  country: countryName(lang, s.cc), years: s.stats.first.slice(0, 4) === s.stats.last.slice(0, 4) ? s.stats.first.slice(0, 4) : `${s.stats.first.slice(0, 4)}–${s.stats.last.slice(0, 4)}`,
  href: `/${lang}/launches/sites/${s.slug}`,
}));
