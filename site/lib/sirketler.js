// şirket sayfaları (/companies): roketler ve fırlatmalar GCAT kaydından (data/rockets.json, data/gorevler.json), etkin uydular haftalık GCAT özetinden
// (data/satcat.json). data/sirketler.json yalnız eşlemeyi ve künyeyi tutar: makers = rockets.json yapımcı adları, own/built = GCAT kurum kodları (işletmeci,
// üretici); kuruluş yılı, merkez ve adres Wikidata'dan (wd), kuşkulu ya da bulunamayan değer yazılmaz. Sayfada yalnız sayılan kayıt gösterilir.
import DATA from '../data/sirketler.json';
import CAT from '../data/satcat.json';
import { ROCKETS } from './rockets.js';
import { MISSIONS } from './gorevler.js';
import { progGroup } from './satcat.js';

export const CO_RETRIEVED = DATA.retrieved, CO_SAT_DAY = CAT.retrieved;
const ix = Object.fromEntries(CAT.cols.map((c, i) => [c, i])), codes = (v) => String(v || '').split('/').map((c) => c.trim()).filter(Boolean);
const uydu = (r) => ({ k: r[0], n: r[ix.Name], tag: r[ix.Launch_Tag], p: progGroup(r[ix.Program]) });
// kod → uydular (bir kez): işletmeci ve üretici. Kataloğun roket parçaları (GCAT türü P değil: üst kademe, kaporta, bağdaştırıcı) sayılmaz
const by = (col) => { const m = new Map(); for (const r of CAT.sats) if (String(r[ix.Type]).startsWith('P')) for (const c of new Set(codes(r[ix[col]]))) { if (!m.has(c)) m.set(c, []); m.get(c).push(r); } return m; };
const OWN = by('Owner'), BUILT = by('Manufacturer');
const topla = (m, list = []) => [...new Map(list.flatMap((c) => m.get(c) || []).map((r) => [r[0], r])).values()];
const sonlar = (l, n) => [...l].sort((a, b) => String(b[ix.Launch_Tag]).localeCompare(String(a[ix.Launch_Tag])) || b[0] - a[0]).slice(0, n).map(uydu);
// program satırı: okunur adlar (GCAT'in "YG", "IntIS" gibi kısaltmaları ve şirketin kendi adının başı değil)
const okunur = (g, ad) => /^[A-Z][a-z]{3,}$/.test(g || '') && !ad.toLowerCase().startsWith(g.toLowerCase());
const orgAd = (c) => { const o = CAT.orgs[c.replace(/\?$/, '')]; return o ? o[2] || o[0] : c; };

export const COMPANIES = DATA.companies.map((c) => {
  const rockets = ROCKETS.filter((v) => v.manufacturer.some((m) => (c.makers || []).includes(m))).sort((a, b) => b.stats.last.localeCompare(a.stats.last));
  const own = topla(OWN, c.own), built = topla(BUILT, c.built), sum = (k) => rockets.reduce((a, v) => a + (v.stats[k] || 0), 0);
  // ağırlığı neredeyse orada durur: roketi olan fırlatma, uydularının çoğunu kendi işleten işletmeci, ötekiler üretici
  const group = rockets.length ? 'launch' : own.length && own.length * 2 >= built.length ? 'sat' : 'build';
  return {
    ...c, rockets, own: own.length, built: built.length, group, total: sum('total'), success: sum('success'),
    ownCodes: (c.own || []).map((k) => [k, orgAd(k), (OWN.get(k) || []).length]).filter((x) => x[2]).sort((a, b) => b[2] - a[2]),
    builtCodes: (c.built || []).map((k) => [k, orgAd(k), (BUILT.get(k) || []).length]).filter((x) => x[2]).sort((a, b) => b[2] - a[2]),
    recentSats: sonlar(own.length ? own : built, 8),
    progs: Object.entries((own.length ? own : built).reduce((o, r) => { const g = progGroup(r[ix.Program]); if (okunur(g, c.name)) o[g] = (o[g] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4),
  };
}).filter((c) => c.rockets.length || c.own || c.built);
export const CO_GROUPS = ['launch', 'sat', 'build'];
const size = (c) => (c.group === 'launch' ? c.total : c.group === 'sat' ? c.own : c.built);
export const companyGroups = () => CO_GROUPS.map((g) => ({ g, items: COMPANIES.filter((c) => c.group === g).sort((a, b) => size(b) - size(a)) }));
export const companyBySlug = (slug) => COMPANIES.find((c) => c.slug === slug) || null;
// roketin yapımcı adı → şirket (roket sayfasındaki bağlantı); şirketi listede olmayan kurumda null
export const companyOfMaker = (m) => COMPANIES.find((c) => (c.makers || []).includes(m)) || null;
// şirketin roketleriyle yapılan son fırlatmalar (görev kaydına bağlı)
export function companyLaunches(c, n = 10) {
  const s = new Set(c.rockets.map((v) => v.slug));
  return s.size ? MISSIONS.filter((m) => s.has(m.lvs)).sort((a, b) => `${b.d}${b.t || ''}`.localeCompare(`${a.d}${a.t || ''}`)).slice(0, n) : [];
}
