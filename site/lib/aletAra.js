// alet araması (/api/instruments): uydu ve teleskop aletleri (data/uydu-alet.json) ile gezegen araçlarının aletleri (data/craft.json, NSSDCA adları).
// Kaydı olan gezegen aracı ilk dosyadan okunur ve araç sayfasına gider. Yalnız sunucuda. Satır: { n ad, of taşıyan araç, by yapan kurum, p sayfası }
import { ALETLER, offCatalog } from './aletler.js';
import { FILO } from './amac.js';
import { CRAFT, craftById } from './craft.js';
import { missionById, missionIdOfNorad, nameOf } from './gorevler.js';
import { satById } from './satellites.js';
import CAT from '../data/satcat.json';
import { ara } from './siteAra.js';
import { turOf } from './aramaTur.js';

const S = Object.fromEntries(CAT.cols.map((c, i) => [c, i])), GCAT = new Map(CAT.sats.map((r) => [r[0], r]));
const SUTUN = { program: 'Program', name: 'Name', category: 'Category' };
// filo kaydının (Starlink, Galileo…) katalogdaki ilk uydusu: aletlerin yazdığı sayfa
const filoUyesi = (key) => { const f = FILO.find((x) => x.key === key); return f ? CAT.sats.find((r) => f.re.every(([k, re]) => re.test(r[S[SUTUN[k]]] || '')))?.[0] : null; };
// aletleri taşıyan araç: { ad: { en, tr }, p }; sayfası bulunamayan kayıt aranmaz
function tasiyan(x) {
  const k = x.fleet ? filoUyesi(x.key) : x.ids?.[0], s = satById(String(k)), g = GCAT.get(k), m = missionById(missionIdOfNorad(k));
  if (s) return { ad: s.title, p: `/satellites/${k}` };
  if (g && !x.offcat) return { ad: { en: g[S.Name], tr: g[S.Name] }, p: `/sat/${k}` };
  return m ? { ad: { en: nameOf(m, 'en'), tr: nameOf(m, 'tr') }, p: craftById(m.id) ? `/planets/craft/${m.id}` : `/missions/${m.id}` } : null;
}
const yapan = (a) => [...new Set([a.m, ...(a.p || [])].flatMap((m) => m?.w || []))];
const uydudan = (x) => { const t = tasiyan(x); return t ? x.a.map((a) => ({ k: a.k, en: a.en[0], tr: a.tr[0], of: t.ad, by: yapan(a), key: x.key, p: t.p })) : []; };
const aractan = (c) => (c.instr || []).map((i) => ({ k: '', en: i.n, tr: i.n, of: { en: c.name, tr: c.name }, by: [], key: '', p: `/planets/craft/${c.id}` }));
const kayitli = (c) => (missionById(c.id)?.p || []).some((p) => offCatalog(p.k));
const IDX = [...ALETLER.flatMap(uydudan), ...CRAFT.filter((c) => !kayitli(c)).flatMap(aractan)];

const adi = (a, lang) => (a.k && a.k !== a[lang] ? `${a.k}: ${a[lang]}` : a[lang]);
export function aletBul(q, lang = 'en', n = 6) {
  if (!String(q || '').trim() || q.length > 40) return [];
  // önce kısa ad ve ad ("NIRCam"), sonra yapan kurum ("Ball Aerospace")
  const adla = ara(IDX, q, (a) => [a.k, a.en, a.tr]), hepsi = [...adla, ...ara(IDX, q, (a) => a.by)];
  const bulunan = hepsi.length || turOf(q)?.g !== 'al' ? hepsi : IDX, sayfa = new Set();
  return bulunan.filter((a) => !sayfa.has(a.p) && sayfa.add(a.p)).slice(0, n).map((a) => ({ n: adi(a, lang), of: a.of[lang], by: a.by.join(', '), p: a.p }));
}
