// "Tarihte bugün" gün dizini: yılın her günü (AA-GG) → görevler, olaylar, doğumlar. Yalnız sunucuda (gorevler.js ve insanli.js büyük);
// sayfa istek anında "bugün"ü UTC'den alır, ana sayfaya yalnız küçük bir düz dizin gider.
import { MISSIONS, featured, nameOf } from './gorevler.js';
import { ASTRONAUTS } from './insanli.js';

// AA-GG → { launches: [görev], events: [{ m, d, en, tr }], born: [astronot] } (bir kez kurulur)
const IDX = new Map();
const slot = (md) => { let s = IDX.get(md); if (!s) IDX.set(md, s = { launches: [], events: [], born: [] }); return s; };
for (const m of MISSIONS) {
  if (m.nl) continue;                                                      // kalkmamış fırlatma o günün fırlatması değil
  slot(m.d.slice(5)).launches.push(m);
  const f = m.fe && featured(m);
  if (f) for (const [d, en, tr] of f.e || []) if (d !== m.d) slot(d.slice(5)).events.push({ m, d, en, tr });
}
// LL2 yalnız yılı bilinen doğum tarihini 1 Ocak yazar (o günde 28 kişi): 1 Ocak'ta yalnız gerçekten o gün doğduğu bilinenler gösterilir
const JAN1 = new Set(['sergei-avdeyev', 'abdul-ahad-mohmand', 'gennadi-sarafanov', 'vladimir-georgiyevich-titov']);
for (const a of ASTRONAUTS) if (a.born && (a.born.slice(5, 10) !== '01-01' || JAN1.has(a.slug))) slot(a.born.slice(5, 10)).born.push(a);
const EMPTY = { launches: [], events: [], born: [] };
export function dayData(md) {
  const s = IDX.get(md) || EMPTY;
  const byNewest = (x, y) => (x.d < y.d ? 1 : -1);
  return {
    landmark: s.launches.filter((m) => m.fe).sort(byNewest),
    launches: s.launches.filter((m) => !m.fe).sort(byNewest),
    events: [...s.events].sort(byNewest),
    born: [...s.born].sort((a, b) => (b.nf || 0) - (a.nf || 0) || (a.born < b.born ? 1 : -1)),
  };
}
// ana sayfa için: her gün en çok 3 öğe [yıl, metin, adres] (öne çıkan fırlatma, olay, insanlı uçuş, doğum, diğer; uzak hedefler önce)
const RANK = { moon: 0, planet: 0, deep: 1, crew: 2, sat: 3 };
export function homeIndex(lang) {
  const out = {};
  for (const md of IDX.keys()) {
    const D = dayData(md), L = `/${lang}`, it = [];
    for (const m of D.landmark) it.push([+m.d.slice(0, 4), nameOf(m, lang), `${L}/missions/${m.id}`]);
    for (const e of D.events) it.push([+e.d.slice(0, 4), `${e[lang === 'tr' ? 'tr' : 'en']} · ${nameOf(e.m, lang)}`, `${L}/missions/${e.m.id}`]);
    for (const m of D.launches.filter((x) => x.kind === 'crew')) it.push([+m.d.slice(0, 4), m.n, `${L}/missions/${m.id}`]);
    for (const a of D.born.filter((x) => x.nf).slice(0, 2)) it.push([+a.born.slice(0, 4), a.name, `${L}/astronauts/${a.slug}`]);
    for (const m of D.launches.filter((x) => x.kind !== 'crew').sort((a, b) => RANK[a.kind] - RANK[b.kind])) it.push([+m.d.slice(0, 4), m.n, `${L}/missions/${m.id}`]);
    if (it.length) out[md] = it.slice(0, 3);
  }
  return out;
}
