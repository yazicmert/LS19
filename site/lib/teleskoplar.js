// uzay teleskoplarının dizini (site araması): bu bilgiyi taşıyan kayıtlardan derlenir, ayrı liste tutulmaz (yalnız sunucuda). Kaynaklar:
//   data/teleskop.json (çıktıları gösterilenler), lib/teleskopmodel.js (görev sayfasında modeli olanlar), amaç metni "telescope" diyen uydular (lib/amac.js)
import DATA from '../data/teleskop.json';
import CAT from '../data/satcat.json';
import { AMAC, TEK } from './amac.js';
import { featured, missionById, missionIdOfNorad, nameOf } from './gorevler.js';
import { satById } from './satellites.js';
import { TELESKOP_DEGIL, TEL_MODELS } from './teleskopmodel.js';

const NAME = CAT.cols.indexOf('Name'), GCAT = new Map(CAT.sats.map((r) => [r[0], r[NAME]]));
const adaylar = () => [
  ...DATA.telescopes.map((x) => ({ id: x.key, k: x.norad, m: x.missions?.[0] })),
  ...Object.entries(TEL_MODELS).filter(([, x]) => !TELESKOP_DEGIL.includes(x.key)).map(([m, x]) => ({ id: x.key, m, ad: x.name })),
  ...[...TEK, ...AMAC].filter((x) => /telescope/i.test(x.en)).flatMap((x) => (x.ids || []).map((k) => ({ id: x.key || String(k), k }))),
];
// ad: modelli uydunun başlığı; yükü tek olan öne çıkan görevin iki dildeki adı; yoksa araç adı
function adlar(x, m) {
  const s = satById(String(x.k)); if (s) return s.title;
  if (m?.p.length === 1 && featured(m)?.n) return { en: nameOf(m, 'en'), tr: nameOf(m, 'tr') };
  const ad = x.ad || m?.p.find((p) => p.k === x.k)?.n || GCAT.get(x.k) || m?.n;
  return ad ? { en: ad, tr: ad } : null;
}
// sayfa: modelli uydu kaydı, katalogdaki uydu (/sat), yoksa görev
function yol(x, m) {
  if (satById(String(x.k))) return `/satellites/${x.k}`;
  return GCAT.has(x.k) || !m ? `/sat/${x.k}` : `/missions/${m.id}`;
}
function derle() {
  const gorulen = new Set(), out = [];
  for (const x of adaylar()) {
    const m = missionById(x.m || missionIdOfNorad(x.k)), anahtar = m?.id || x.k, ad = adlar(x, m);
    if (!ad || gorulen.has(anahtar)) continue;
    gorulen.add(anahtar); out.push({ id: x.id, en: ad.en, tr: ad.tr, p: yol(x, m) });
  }
  return out;
}
export const TELESKOPLAR = derle();
