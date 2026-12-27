// sayfalar arası ilişkiler: kaynağın yazdığı kurum kodu ya da adı → şirket sayfası, fırlatma yeri → üs sayfası. Eşleme data/sirketler.json'da
// (own, built, ag: GCAT kodları; ll2: Launch Library 2 adları). Eşleşmeyen kurum bağlanmaz, adı düz metin kalır. Yalnız sunucuda.
import DATA from '../data/sirketler.json';
import CAT from '../data/satcat.json';
import { yapanSirket } from './aletler.js';
import { orgOfCode } from './gorevler.js';
import { ll2Site } from './iliskiKural.js';
import { SITES } from './sites.js';

const duz = (x) => String(x || '').replace(/ \(\?\)$/, '').replace(/\?$/, '').trim();
const KOD = new Map(), AD = new Map(), LL2 = new Map(), iki = new Set();
// bir ad iki şirketin kodlarında geçiyorsa hangisi olduğu bilinmez: bağlanmaz
const adEkle = (ad, slug) => { if (!ad) return; if (AD.has(ad) && AD.get(ad) !== slug) iki.add(ad); AD.set(ad, slug); };
for (const c of DATA.companies) {
  for (const k of [...(c.own || []), ...(c.built || []), ...(c.ag || [])].map(duz)) {
    if (!KOD.has(k)) KOD.set(k, c.slug);
    for (const ad of [...(CAT.orgs[k] || []), orgOfCode(k)]) adEkle(ad, c.slug);
  }
  for (const ad of c.ll2 || []) LL2.set(ad, c.slug);
}
for (const ad of iki) AD.delete(ad);
export const companyOfCode = (code) => KOD.get(duz(code)) || null;
export const companyOfName = (name) => AD.get(duz(name)) || LL2.get(duz(name)) || yapanSirket(duz(name));
export const companyOfLL2 = (name) => LL2.get(name) || null;
const SLUG = new Set(SITES.map((s) => s.slug));
export const siteOfLL2 = (location, pad) => { const s = ll2Site(location, pad); return SLUG.has(s) ? s : null; };
