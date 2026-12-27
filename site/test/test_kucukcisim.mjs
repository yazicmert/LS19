// uzay araçlarının gittiği küçük cisimler (düz Node): node site/test/test_kucukcisim.mjs
// elle derlenen veri (data/kucuk-cisim.json) kaynaklı mı, planets.json ve craft.json'a işlenmiş mi, sayfa anahtarları iki dilde var mı
import fs from 'node:fs';
import { register } from 'node:module';
register(`data:text/javascript,${encodeURIComponent(`export const load = (u, c, n) => u.endsWith('.json') ? n(u, { ...c, importAttributes: { type: 'json' } }) : n(u, c);`)}`);
const { t } = await import('../lib/i18n.js');
const J = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const K = J('kucuk-cisim.json'), P = J('planets.json'), C = J('craft.json').craft, S = P.small, by = (s) => S.find((x) => x.slug === s);
let bad = 0;
const check = (ad, l) => { const kotu = Array.isArray(l) ? l : l ? [] : ['?']; if (kotu.length) bad++; console.log(`${kotu.length ? '✗' : '✓'} ${ad}${kotu.length ? ` — ${kotu.join('; ')}` : ''}`); };
const items = Object.entries(K.items), iso = /^\d{4}-\d\d-\d\d$/, src = (x) => K.src[x.src] && (x.src2 == null || K.src[x.src2]);

check('29 cisim; her birinin elle derlenen kaydı var', S.length >= 29 && S.every((s) => K.items[s.slug]) && items.every(([k]) => by(k)));
check('kaynakça: ad ve adres; kullanılmayan kaynak yok', Object.entries(K.src).filter(([k, [ad, u]]) => !ad || !/^https?:\/\/\S+$/.test(u) || !JSON.stringify(K.items).includes(`"${k}"`)).map(([k]) => k));
check('her değer, ziyaret, uydu, örnek ve bulgu kaynaklı', items.flatMap(([k, x]) => [...Object.values(x.phys || {}).filter(Boolean), ...(x.visits || []), ...(x.sats || []), ...(x.facts || []), ...(x.sample ? [x.sample] : [])].filter((y) => !src(y)).map(() => k)));
check('metinler iki dilde', items.flatMap(([k, x]) => [...(x.facts || []), ...(x.sats || []).map((y) => y.size), ...(x.sample ? [x.sample] : [])].filter((y) => !y.en || !y.tr).map(() => k)));
check('ziyaret: gün, tür, pozitif uzaklık ve hız, tarih sırası', items.flatMap(([k, x]) => (x.visits || []).filter((v, i, a) => !iso.test(v.d) || !t('en').sb.vk[v.k] || (v.km != null && !(v.km > 0)) || (v.v != null && !(v.v > 0 && v.v < 100)) || (i && a[i - 1].d > v.d)).map((v) => `${k} ${v.d}`)));
check('elle derlenen değerler ve ziyaretler planets.json\'da (betik çalıştırılmış)', items.flatMap(([k, x]) => [
  ...Object.entries(x.phys || {}).filter(([f, y]) => f !== 'disc' && JSON.stringify(by(k)[f] ?? null) !== JSON.stringify(y ? y.v : null)).map(([f]) => `${k}.${f}`),
  ...(x.visits || []).filter((v) => !by(k).missions.some((m) => m.tags.includes(v.tag))).map((v) => `${k} ${v.tag}`)]));
check('her görevin araç sayfası o cismi gösterir', S.flatMap((s) => s.missions.filter((m) => !C.some((c) => c.tags.includes(m.tag) && c.at.some((a) => a.sb === s.slug))).map((m) => `${s.slug} ${m.name}`)));
check('Halley\'e beş araç; Kamoʻoalewa\'dan örnek; Torifune geçişi 0,4 km', by('halley').missions.length === 5 && by('kamooalewa').missions[0].kinds.includes('landed') && by('torifune').missions[0].close === 0.4);
// hacim eşdeğeri çap boyutlarla, yoğunluk makul aralıkta (birim yanlışı: Dinkinesh 2400)
check('çap boyutların içinde; yoğunluk 0,1–6 g/cm³; albedo 0–1', S.filter((s) => (s.dims && (s.D > s.dims[0] || s.D < s.dims.at(-1))) || (s.rho != null && !(s.rho > 0.1 && s.rho < 6)) || (s.alb != null && !(s.alb > 0 && s.alb < 1))).map((s) => s.slug));
for (const lang of ['en', 'tr']) {
  const B = t(lang).sb;
  check(`${lang}: sınıf, tayf türü ve değer adları`, S.flatMap((s) => [B.cls[s.cls] ? null : `${s.slug} ${s.cls}`, s.tax && !B.tax[s.tax[0]] ? `${s.slug} ${s.tax}` : null, ...Object.keys(s.ov || {}).filter((k) => !B.ovName[k])]).filter(Boolean));
}
console.log(bad ? `${bad} hata` : 'hepsi geçti'); process.exit(bad ? 1 : 0);
