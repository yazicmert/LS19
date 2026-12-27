// site aramasının sonuç kümeleri (saf; istemcide components/SiteSearch.jsx ve ana sayfadaki Lookup.jsx, sınamada Node). Yerel kümeler /search.json
// dizininden, canlı kümeler sunucu uçlarından (lib/canliAra.js) gelir. Satır: { href, name, meta, num }.
// c (bağlam): { lang, q, data, live, L, clsName, countryLabel, countryNames, num, gezegenler } — sözlük istemciye ilk odakta indiği için dışarıdan verilir
import { closeness, norm, rank } from './search.js';
import { turOf } from './aramaTur.js';

export const sayfalar = (L) => [
  ['/', L.home.title.split(' — ')[0]], ['/asteroids', L.nav.asteroids], ['/planets', L.pl.title], ['/missions', L.gv.title], ['/missions/today', L.gvt.title], ['/missions/programs', L.gvp.title], ['/astronauts', L.as.title], ['/planets/small-bodies', L.sb.title], ['/satellites', L.nav.satellites], ['/rockets', L.rk.title], ['/companies', L.co.title], ['/launches', L.launch.title], ['/launches/sites', L.ls.title], ['/sources', L.src.title], ['/satellites/stats', L.sst.title], ['/missions/stats', L.gvs.title], ['/planets/craft', L.cc.title],
];
// sıralı eşleme (lib/search.js rank); hiç yoksa sorgunun bütün sözcüklerini taşıyanlar ("hubble telescope" → Hubble Space Telescope)
export function ara(list, q, keys) {
  const r = rank(list, q, keys), sozler = String(q).trim().split(/\s+/).map(norm).filter(Boolean);
  if (r.length || sozler.length < 2) return r;
  return list.filter((o) => { const metin = keys(o).map(norm).join(' '); return sozler.every((s) => metin.includes(s)); });
}
const nokta = (...a) => a.filter(Boolean).join(' · ');
// ülke: süzülmüş listelere bağlantılar (uydular, roketler, gezegen görevleri); ad iki dilde aranır
const ULKE_YOL = [['sat', '/satellites'], ['rk', '/rockets'], ['cr', '/planets/craft']];
function ulkeSatirlari(x, c) {
  const CC = c.L.cc, ad = c.countryLabel(c.lang, x.k);
  return ULKE_YOL.map(([w, yol], i) => ({ p: `${yol}?country=${encodeURIComponent(x.k)}`, name: `${ad} · ${CC.searchWhat[w]}`, n: x.n[i], num: c.num(c.lang, x.n[i], 0), aka: c.countryNames(x.k) })).filter((r) => r.n);
}

// yerel kümeler: n en çok satır, ara aranan metinler, satir sonuç (p: dilsiz yol), one tür sözcüğünde öne çıkan kimlikler (yoksa dizindeki ilk kayıtlar), hepsi: dizin sayfası olmayan türün bütün kayıtları
export const YEREL = {
  te: { n: 5, hepsi: true, ara: (x) => [x.en, x.tr, x.id], satir: (x, c) => ({ p: x.p, name: x[c.lang] }) },
  ast: { n: 5, one: ['apophis', 'bennu', 'ryugu', 'didymos', 'eros', 'itokawa'], ara: (o) => [o.n, o.d, o.f, o.k != null ? String(o.k) : ''], satir: (o, c) => ({ p: `/asteroids/${o.id}`, name: o.n, meta: c.clsName(c.lang, { code: o.c, name: o.cn }), num: o.k }) },
  pr: { n: 3, one: ['apollo', 'shuttle', 'artemis', 'voyager', 'iss'], ara: (x) => [x.en, x.tr], satir: (x, c) => ({ p: `/missions/programs/${x.id}`, name: x[c.lang], meta: c.L.gvp.title }) },
  as: { n: 4, one: ['yuri-gagarin', 'valentina-tereshkova', 'neil-armstrong', 'sally-ride', 'alper-gezeravci'], ara: (a) => [a.n], satir: (a) => ({ p: `/astronauts/${a.id}`, name: a.n, meta: nokta(a.ag, a.y) }) },
  sat: { n: 5, one: ['25544', '20580', '25867', '41866', '43013', '54754'], ara: (s) => [s.en, s.tr, s.g, String(s.k), s.c, ...s.o], satir: (s, c) => ({ p: `/satellites/${s.id}`, name: s[c.lang], meta: s.r, num: s.k, aka: [s.en, s.tr, s.g] }) },
  pl: { n: 4, ara: (s, c) => c.gezegenler(s), satir: (s, c) => ({ p: `/planets/${s}`, name: c.L.pl.names[s], aka: c.gezegenler(s) }) },
  sb: { n: 4, ara: (s) => [s.n, s.f, ...s.m], satir: (s, c) => ({ p: `/planets/small-bodies/${s.id}`, name: s.n, meta: nokta(c.L.sb.kinds[s.k], s.m.join(', ')) }) },
  mo: { n: 4, one: ['europa', 'titan', 'io', 'ganymede', 'enceladus', 'triton'], ara: (m) => [m.n], satir: (m, c) => ({ p: `/planets/${m.p}/${m.id}`, name: m.n, meta: c.L.pl.names[m.p] }) },
  cr: { n: 5, one: ['1977-084', '1997-061', '2011-070', '2020-052', '2006-001'], ara: (x) => [x.n, ...x.x, ...x.o], satir: (x) => ({ p: `/planets/craft/${x.id}`, name: x.n, meta: nokta(x.o.join('/'), x.y) }) },
  rk: { n: 5, one: ['falcon9', 'electron', 'atlasv401', 'pslv', 'vega'], ara: (v) => [v.n, v.f, ...v.m], satir: (v) => ({ p: `/rockets/${v.id}`, name: v.n, meta: v.m.join('/') }) },
  co: { n: 3, ara: (x) => [x.n, ...x.f], satir: (x, c) => ({ p: `/companies/${x.id}`, name: x.n, meta: c.countryLabel(c.lang, x.c) }) },
  ls: { n: 4, ara: (x) => [x.en, x.tr, x.n, x.f], satir: (x, c) => ({ p: `/launches/sites/${x.id}`, name: x[c.lang], meta: x.f === x[c.lang] ? '' : x.f, num: c.num(c.lang, x.k, 0) }) },
  cc: { n: 2, ara: (x, c) => c.countryNames(x.k), satir: ulkeSatirlari },
};
// canlı kümeler: uc sunucu ucu (lib/canliAra.js), satir null dönerse kayıt dizinde zaten var
const CANLI = {
  jpl: { n: 6, uc: 'sb', satir: (r, c) => (c.data.ast.some((o) => o.d === r.des) ? null : { p: `/sb/${String(r.des).replace(/ /g, '_')}`, name: r.full }) },
  ms: { n: 6, uc: 'missions', satir: (r, c) => ({ p: `/missions/${r.id}`, name: r.n, meta: nokta(r.d.slice(0, 4), c.L.gv.kinds[r.kind]) }) },
  satcat: { n: 6, uc: 'sat', satir: (r, c) => (c.data.sat.some((s) => s.id === String(r.k)) ? null : { p: r.M ? `/satellites/${r.k}` : `/sat/${r.k}`, name: r.n, meta: r.r, num: r.k }) },
  al: { n: 6, uc: 'instruments', satir: (r) => ({ p: r.p, name: r.n, meta: nokta(r.of, r.by) }) },
  lc: { n: 5, uc: 'launches', satir: (r) => ({ p: `/launches/${r.id}`, name: r.n, meta: r.d }) },
};
// kümelerin sırası; aynı sayfa iki kümede çıkarsa ilkinde kalır (Hubble: Teleskoplar)
export const SIRA = ['te', 'ast', 'jpl', 'sat', 'ms', 'pr', 'as', 'satcat', 'al', 'pl', 'sb', 'mo', 'cr', 'rk', 'co', 'ls', 'lc', 'cc', 'page'];

const kimlik = (o) => o.id ?? o;                                           // gezegenler dizinde yalnız kısa ad
const satirYap = (c, r) => ({ meta: '', num: null, ...r, href: `/${c.lang}${r.p === '/' ? '' : r.p}` });
const cevir = (c, K, liste) => liste.flatMap((o) => K.satir(o, c) || []).map((r) => satirYap(c, r));
const canli = (c, uc) => (c.live[uc]?.q === c.q ? c.live[uc].rows : []);
function oneCikan(K, liste) {
  if (K.one) return K.one.map((id) => liste.find((o) => kimlik(o) === id)).filter(Boolean);
  return K.hepsi ? liste : liste.slice(0, 6);
}

function kumeSatirlari(c, g) {
  if (g === 'page') return ara(sayfalar(c.L), c.q, (p) => [p[1]]).slice(0, 3).map(([p, name]) => satirYap(c, { p, name }));
  if (CANLI[g]) return cevir(c, CANLI[g], canli(c, CANLI[g].uc)).slice(0, CANLI[g].n);
  const K = YEREL[g], keys = (o) => K.ara(o, c);
  return cevir(c, K, ara(c.data[g] || [], c.q, keys).slice(0, K.n));
}
// tür sözcüğü: dizin sayfası ("Bütün roketler"), sonra öne çıkan kayıtlar, sonra adı eşleşenler
function turSatirlari(c, tur, satirlar) {
  const dizin = tur.yol ? [satirYap(c, { p: tur.yol, name: c.L.search.all(c.L.search.groups[tur.g]) })] : [], K = YEREL[tur.g];
  return [...dizin, ...(K ? cevir(c, K, oneCikan(K, c.data[tur.g] || [])) : []), ...satirlar];
}
// adı sorguya tam uyan sonucun kümesi önce: "Ay" yazan Ay'ı, "Çin" yazan ülkeyi görür, içinde "çin" geçen fırlatmayı değil (aka: satırın öteki adları; ülke satırında ülkenin adı).
// Tür sözcüğü tam uyan addan sonra, sözcükle başlayan addan önce gelir ("rocket": Roketler, sonra Rocket Lab)
const yakinlik = (q, rows) => Math.min(2, ...rows.flatMap((x) => (x.aka || [x.name.split(' · ')[0]]).map((n) => closeness(n, q))));

// sorgunun kümeleri: [[küme, satırlar], …]
export function kumeler(c) {
  const tur = turOf(c.q), gorulen = new Set(), once = (r) => r.filter((x) => !gorulen.has(x.href) && gorulen.add(x.href));
  const hepsi = SIRA.map((g) => {
    if (tur?.g !== g) { const rows = once(kumeSatirlari(c, g)); return { g, rows, yakin: yakinlik(c.q, rows) }; }
    const rows = once(turSatirlari(c, tur, kumeSatirlari(c, g)));
    return { g, rows, yakin: Math.min(yakinlik(c.q, rows), tur.tam ? 0.5 : 1.5) };
  });
  return hepsi.filter((x) => x.rows.length).sort((a, b) => a.yakin - b.yakin).map((x) => [x.g, x.rows]);
}
// ana sayfadaki kutu boşken: aramanın neleri kapsadığını gösteren altı örnek, her satırda türü
const ORNEK = [['te', 'hubble'], ['sat', '25544'], ['rk', 'falcon9'], ['cr', '1977-084'], ['as', 'neil-armstrong'], ['ast', 'apophis']];
export const ornekler = (c) => [['ornek', ORNEK.flatMap(([g, id]) => cevir(c, YEREL[g], c.data[g].filter((o) => kimlik(o) === id)).map((r) => ({ ...r, meta: c.L.search.groups[g], num: null })))]];
// son satırlar: sorguyla süzülmüş listeler (tür sözcüğünde ve sonuçsuz sorguda yok: boş listeye götürürdü)
export function listeler(c, gruplar) {
  if (!gruplar.length || turOf(c.q)?.tam) return [];
  const S = c.L.search, u = encodeURIComponent(c.q);
  return [['/asteroids', S.catalog], ['/satellites', c.L.satcat.searchAll], ['/launches', S.launches]].map(([p, ad]) => ({ ...satirYap(c, { p: `${p}?q=${u}`, name: ad(c.q) }), action: true }));
}
