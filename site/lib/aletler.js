// Uyduların taşıdığı aletler: data/uydu-alet.json (222 kayıt; her kaydın kaynağı yazılı, kaynağı bulunamayan uydu yok). ids: NORAD numaraları;
// fleet: aynı anahtarlı amaç kaydının (data/uydu-amac.json) uyduları, haftalık katalogla kendiliğinden genişler; offcat: etkin katalogda olmayan araç, görev sayfasında.
// a: k kısa ad, en/tr [ad, ne yaptığı], r çözünürlük, w gördüğü genişlik, d durum (bozulma, kapanma); note: kaydın sınırı
import DATA from '../data/uydu-alet.json' with { type: 'json' };
import { amacOf } from './amac.js';
import { num } from './i18n.js';

export const ALETLER = DATA;
const BY = new Map(DATA.flatMap((x) => (x.ids || []).map((i) => [i, x]))), FLEET = new Map(DATA.filter((x) => x.fleet).map((x) => [x.key, x]));
export const aletOf = (s) => BY.get(+(s.norad ?? s.id)) || FLEET.get(amacOf(s)?.key) || null;
export const offCatalog = (norad) => { const x = BY.get(+norad); return x && x.offcat ? x : null; };
// "0.5–2 km" → "0,5–2 km"; açısal değer (uzay teleskobu) ayrı adlandırılır
export const olcu = (lang, v) => v.replace(/\d+(?:\.(\d+))?/g, (n, f) => num(lang, +n, f ? f.length : 0)).replace('deg²', lang === 'tr' ? 'derece kare' : 'square degrees');
export const acisal = (v) => /[′″]|deg²/.test(v);
