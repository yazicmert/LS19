// görevler (data/gorevler.json; scripts/gorevler.mjs): 1957'den bu yana her yörünge ve derin uzay fırlatması. Yalnız sunucuda (dosya ~4 MB):
// sayfalar ve /api/missions ucu kullanır. Süzme, sıralama ve sayfalama burada (istemci yalnız bir sayfa satır alır).
import DATA from '../data/gorevler.json';
import OZEL from '../data/gorevler-ozel.json';
import { norm, norms } from './search.js';
import { validCc } from './country.js';
import { gcatDay } from './sat.js';
import { t } from './i18n.js';
import { siteBySlug, siteName } from './sites.js';

// kalkmamış fırlatmaların (nl: rampada patlama ya da iptal) sonucu "N"; atmosferden çıkmayan SpaceShipTwo denemeleri (atm) uzay uçuşu değildir:
// sayfaları durur, listeye ve sayılara girmez
const ALL = DATA.missions.map((m) => (m.nl ? { ...m, ok: 'N' } : m));
export const MISSIONS = ALL.filter((m) => !m.atm), MS_RETRIEVED = DATA.retrieved, MS_GCAT = gcatDay(DATA.updated, DATA.retrieved);
export const atmMissions = ALL.filter((m) => m.atm);
const BY_ID = new Map(ALL.map((m) => [m.id, m])), BY_TAG = new Map(MISSIONS.map((m) => [m.tag, m]));
export const missionById = (id) => BY_ID.get(String(id || '')) || null;
// yükün NORAD numarasından fırlatmasının kaydı: etkin kümeden düşmüş uydunun (/sat/[norad]) bağlantısı 404 yerine göreve gider
const BY_NORAD = new Map(MISSIONS.flatMap((m) => m.p.filter((x) => x.k).map((x) => [x.k, m.id])));
export const missionIdOfNorad = (n) => BY_NORAD.get(+n) || null;
// öne çıkan görevin elle derlenmiş açıklaması, olayları ve kaynakları (yoksa null); dile göre ad
export const featured = (m) => OZEL.missions[m.id] || null;
export const nameOf = (m, lang) => { const o = OZEL.missions[m.id]; return (o && o.n && o.n[lang === 'tr' ? 'tr' : 'en']) || m.n; };
// kurum kodunun adı (GCAT orgs); "CAST?" → "… (?)"; tabloda yoksa null (alt yörünge uçuşlarında kurum zaten adıyla yazılı)
export const orgOfCode = (k) => { const ad = DATA.orgs[String(k).replace(/\?$/, '')]; return ad ? `${ad}${/\?$/.test(k) ? ' (?)' : ''}` : null; };
export const FEATURED = MISSIONS.filter((m) => m.fe);
// fırlatma etiketinden (GCAT Launch_Tag; uydu ve araç kayıtlarında) görev kimliği
export const missionIdOfTag = (tag) => { const m = BY_TAG.get(String(tag || '').trim()); return m ? m.id : null; };
export const KINDS = ['crew', 'moon', 'planet', 'deep', 'sat'];
export const OUTCOMES = ['S', 'F', 'P'];                                    // fırlatmanın sonucu (istatistik)
const OK_FILTER = [...OUTCOMES, 'N'];                                       // süzgeçte ayrıca "kalkmadı"
export const MS_PAGE = 50;
// fırlatan ülke grupları (istatistik grafiğiyle aynı): roketin ülkesi; Fransa ve ESA Avrupa, kalanlar "o" (diğer)
export const LAUNCH_GROUPS = ['US', 'SU', 'RU', 'CN', 'EU', 'JP', 'IN'];
export const groupOf = (m) => { const k = (m.lcc || m.cc || [])[0]; return k === 'FR' || k === 'I-ESA' ? 'EU' : LAUNCH_GROUPS.includes(k) ? k : 'o'; };
const LGS = [...LAUNCH_GROUPS, 'o'];
// arama anahtarları (bir kez): ad (öne çıkanlarda iki dildeki adı da: "James Webb Uzay Teleskobu"), donanım adı, uçuş kimliği, etiket, roket, yüklerin adları
const adlar = (m) => [...new Set([m.n, nameOf(m, 'en'), nameOf(m, 'tr')])];
const IDX = MISSIONS.map((m) => ({ m, ad: adlar(m).filter(Boolean).map(norm), key: [...adlar(m), m.hw, m.f, m.tag, m.lv, ...m.p.map((x) => x.n)].filter(Boolean).map(norm), y: +m.d.slice(0, 4) }));
const coll = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }), collTr = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
// tarih anahtarı düz dizgi olarak karşılaştırılır (sayı duyarlı harmanlayıcı "04" ile "0412:30"u sayı sayıp ayın başına atıyordu); saati bilinmeyen gün başına
export const MS_SORTS = { date: (r) => `${r.m.d}T${r.m.t || '00:00'}`, name: (r, lang) => nameOf(r.m, lang), lv: (r) => r.m.lv, site: (r) => r.m.st, n: (r) => r.m.p.length };
const DEC = /^(19[5-9]|20[0-3])0$/, YEAR = /^(19[5-9]\d|20[0-3]\d)$/;
const LVS = new Set(MISSIONS.map((m) => m.lv));                            // roket süzgeci verideki adlarla doğrulanır ("Delta 4M+(4,2)")
export function parseMsQuery(get) {
  const g = (k) => String(get(k) || '').trim();
  return {
    q: g('q').slice(0, 40), kind: KINDS.includes(g('kind')) ? g('kind') : '', country: validCc(g('country')) ? g('country') : '',
    decade: DEC.test(g('decade')) ? g('decade') : '', year: YEAR.test(g('year')) ? g('year') : '', lg: LGS.includes(g('lg')) ? g('lg') : '', orb: g('orb') === '1', fe: g('fe') === '1', ok: OK_FILTER.includes(g('ok')) ? g('ok') : '', lv: LVS.has(g('lv')) ? g('lv') : '',
    sort: Object.hasOwn(MS_SORTS, g('sort')) ? g('sort') : 'date', dir: g('dir') === 'asc' ? 'asc' : 'desc', lang: g('lang') === 'tr' ? 'tr' : 'en',
    page: Math.max(0, Math.min(Number.parseInt(g('page'), 10) || 0, 10000)),
  };
}
// liste satırı (yalnız tablonun gerekeni)
// kalkış yeri: sitenin üs adı; Launch Library'nin yer tutucusu ("Air launch to Suborbital flight") üs değildir, taşıyıcı uçaktan bırakılmıştır
export function siteLabel(m, lang) {
  const s = m.ss ? siteBySlug(m.ss) : null;
  return s ? siteName(lang, s) : /^Air launch/.test(m.st || '') ? t(lang).gv.air : m.st || null;
}
const pub = (m, lang) => ({ id: m.id, d: m.d, n: nameOf(m, lang), fe: m.fe || 0, hw: m.hw || null, lv: m.lv, lvs: m.lvs || null, st: siteLabel(m, lang), ss: m.ss || null, ok: m.ok, kind: m.kind, cc: m.cc, np: m.p.length, orb: m.orb });
function filter(Q) {
  const K = norms(Q.q), dec = Q.decade ? +Q.decade : null, yr = Q.year ? +Q.year : null;
  return IDX.filter((r) => (!Q.kind || r.m.kind === Q.kind) && (!Q.country || r.m.cc.includes(Q.country) || (r.m.lcc || []).includes(Q.country))
    && (!dec || (r.y >= dec && r.y < dec + 10)) && (!yr || r.y === yr) && (!Q.lg || groupOf(r.m) === Q.lg) && (!Q.orb || !r.m.sub) && (!Q.orb || !r.m.nl) && (!Q.ok || r.m.ok === Q.ok) && (!Q.fe || r.m.fe) && (!Q.lv || r.m.lv === Q.lv) && (!K.length || r.key.some((x) => K.some((k) => x.includes(k)))));
}
export function queryMissions(Q) {
  const rows = filter(Q), K = norms(Q.q), get = MS_SORTS[Q.sort] || MS_SORTS.date, sgn = Q.dir === 'asc' ? 1 : -1, C = Q.lang === 'tr' ? collTr : coll;
  // metin aramasında tarih sıralamasıysa: adı arananla başlayanlar önce
  const pre = (r) => (K.length && Q.sort === 'date' && r.ad.some((x) => K.some((k) => x.startsWith(k))) ? 0 : 1);
  const cmp = (x, y) => (typeof x !== 'string' ? x - y : Q.sort === 'date' ? (x < y ? -1 : x > y ? 1 : 0) : C.compare(x, y));
  const newest = (a, b) => (a.m.d !== b.m.d ? (a.m.d < b.m.d ? 1 : -1) : a.m.id < b.m.id ? -1 : 1);   // eşitlikte yeni olan önce, sonra kimlik
  rows.sort((a, b) => {
    const p = pre(a) - pre(b); if (p) return p;
    const x = get(a, Q.lang), y = get(b, Q.lang);
    if (x == null || y == null) return x == null && y == null ? newest(a, b) : x == null ? 1 : -1;
    return sgn * cmp(x, y) || newest(a, b);
  });
  const pages = Math.max(1, Math.ceil(rows.length / MS_PAGE)), page = Math.min(Q.page, pages - 1);
  return { count: rows.length, total: MISSIONS.length, page, rows: rows.slice(page * MS_PAGE, (page + 1) * MS_PAGE).map((r) => pub(r.m, Q.lang)) };
}
// süzgeç seçenekleri (bütün küme üzerinden sayılar): tür, ülke (görevin ve fırlatanın), on yıl, yıl, fırlatan ülke grubu, sonuç, roket (en az 10 fırlatma)
export function missionFacets() {
  const cnt = (f) => { const m = new Map(); for (const r of IDX) for (const v of new Set([].concat(f(r.m) || []))) m.set(v, (m.get(v) || 0) + 1); return m; };
  const desc = (m, min = 1) => [...m.entries()].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1] || coll.compare(String(a[0]), String(b[0])));
  return {
    kinds: KINDS.map((x) => [x, MISSIONS.filter((m) => m.kind === x).length]),
    countries: desc(cnt((m) => [...m.cc, ...(m.lcc || [])])),
    decades: [...cnt((m) => `${Math.floor(+m.d.slice(0, 4) / 10) * 10}`).entries()].sort((a, b) => b[0] - a[0]),
    years: [...cnt((m) => m.d.slice(0, 4)).entries()].sort((a, b) => b[0] - a[0]),
    lgs: LGS.map((x) => [x, MISSIONS.filter((m) => groupOf(m) === x).length]),
    outcomes: OK_FILTER.map((x) => [x, MISSIONS.filter((m) => m.ok === x).length]),
    lvs: desc(cnt((m) => m.lv), 10),
  };
}
// site araması: en çok n görev (adı başlayan önce, sonra en yeni)
export function findMissions(q, lang = 'en', n = 6) {
  const k = norm(q); if (!k || k.length > 40) return [];
  return queryMissions({ q, kind: '', country: '', decade: '', year: '', lg: '', orb: false, fe: false, ok: '', lv: '', sort: 'date', dir: 'desc', lang, page: 0 }).rows.slice(0, n).map((r) => ({ id: r.id, n: r.n, d: r.d, kind: r.kind }));
}
// özet sayılar (dizin sayfası): türlere ve on yıllara göre, ilk ve son görev
export function missionStats() {
  const by = (f) => { const m = new Map(); for (const x of MISSIONS) m.set(f(x), (m.get(f(x)) || 0) + 1); return m; };
  const flown = MISSIONS.filter((m) => !m.nl);
  return { total: flown.length, held: MISSIONS.length - flown.length, fail: MISSIONS.filter((m) => m.ok === 'F').length, kinds: by((m) => m.kind), first: MISSIONS[0], last: MISSIONS[MISSIONS.length - 1], payloads: MISSIONS.reduce((s, m) => s + m.p.length, 0) };
}
// aynı roketle ya da aynı adla önceki/sonraki görev (ayrıntı sayfasında gezinme)
export function neighbours(m) {
  const at = MISSIONS.indexOf(m);
  // listede olmayan kayıt (atmosfer içi deneme): tarihçe komşuları
  if (at < 0) { const k = MISSIONS.findIndex((x) => x.d >= m.d); return { prev: k > 0 ? MISSIONS[k - 1] : null, next: k >= 0 ? MISSIONS[k] : null }; }
  const i = at; return { prev: i > 0 ? MISSIONS[i - 1] : null, next: i < MISSIONS.length - 1 ? MISSIONS[i + 1] : null };
}
