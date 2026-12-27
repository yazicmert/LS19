// Uyduların taşıdığı aletler: data/uydu-alet.json (242 kayıt; her kaydın kaynağı yazılı, kaynağı bulunamayan uydu yok). ids: NORAD numaraları;
// fleet: aynı anahtarlı amaç kaydının (data/uydu-amac.json) uyduları, haftalık katalogla kendiliğinden genişler; offcat: etkin katalogda olmayan araç, görev ve gezegen aracı sayfasında.
// m: yapan kurum: t 'b' yaptı, 'd' geliştirdi, 's' sağladı (kaynağın sözü; ad kaynaktaki dönemin adıdır), w adlar, n yalnız bu parçası/koşulu. Kaynağı
// üreticiyi açıkça yazmayan alette m yoktur
// p: aynı bilgi parça parça ve ayrıntılı: [{ n hangi iş/parça, w kurumlar, s kaynağı }]; varsa m yerine gösterilir. g: 3B modeli (public/alet; nasıl yapıldığı docs/varliklar.md)
// o: ölçme yöntemi (components/ilkeSahneleri.jsx şeması, metni i18n alt.how.kind)
// a: k kısa ad, en/tr [ad, ne yaptığı], r çözünürlük, w gördüğü genişlik, d durum (bozulma, kapanma); note: kaydın sınırı
import DATA from '../data/uydu-alet.json' with { type: 'json' };
import { amacOf } from './amac.js';
import { num } from './i18n.js';

export const ALETLER = DATA;
const BY = new Map(DATA.flatMap((x) => (x.ids || []).map((i) => [i, x]))), FLEET = new Map(DATA.filter((x) => x.fleet).map((x) => [x.key, x]));
export const aletOf = (s) => BY.get(+(s.norad ?? s.id)) || FLEET.get(amacOf(s)?.key) || null;
// kaydın kaynak listesindeki adı (p ve g yalnız adresini yazar)
export const kaynakAdi = (src, u) => src.find((x) => x[1] === u)?.[0] || null;
export const offCatalog = (norad) => { const x = BY.get(+norad); return x && x.offcat ? x : null; };
// yapan kurumun sitede şirket sayfası varsa kimliği (data/sirketler.json); eski ad bugünkü şirkete gider
const SIRKET = [[/^(Airbus|EADS|Astrium)/, 'airbus'], [/^(Thales Alenia|Alcatel Space)/, 'thales-alenia'], [/^China Academy of Space Technology/, 'casc'], [/^Lockheed Martin/, 'lockheed-martin'], [/^Northrop Grumman/, 'northrop-grumman'],
  [/^Orbital Sciences/, 'northrop-grumman'], [/^Boeing/, 'boeing'], [/^SpaceX$/, 'spacex'], [/^(Eutelsat )?OneWeb$/, 'oneweb'], [/^OHB|\(OHB\)$/, 'ohb'], [/\(SSTL\)$/, 'sstl'], [/^Mitsubishi Electric$/, 'mitsubishi-electric'], [/^Planet Labs$/, 'planet'], [/^Unseenlabs$/, 'unseenlabs']];
export const yapanSirket = (ad) => SIRKET.find(([re]) => re.test(ad))?.[1] || null;
// "0.5–2 km" → "0,5–2 km"; açısal değer (uzay teleskobu) ayrı adlandırılır
export const olcu = (lang, v) => v.replace(/\d+(?:\.(\d+))?/g, (n, f) => num(lang, +n, f ? f.length : 0)).replace('deg²', lang === 'tr' ? 'derece kare' : 'square degrees');
export const acisal = (v) => /[′″]|deg²/.test(v);
