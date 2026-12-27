// arama sonucu metinleri ve yapılandırılmış veri (düz Node): node site/test/test_seo.mjs
// başlık ve tanım uzunlukları, iki dilde aynı alanlar, sayıların veriden geldiği, JSON-LD'nin geçerli olduğu, sayfa yolunun tek bileşende kurulduğu.
import fs from 'node:fs';
import { register } from 'node:module';

// kaynak JSON'u öznitelik yazmadan içe aktarır (Next böyle okur): Node'a burada öğretilir
register(`data:text/javascript,${encodeURIComponent(`export const load = (u, c, n) => u.endsWith('.json') ? n(u, { ...c, importAttributes: { type: 'json' } }) : n(u, c);`)}`);
const { t } = await import('../lib/i18n.js'), { COUNTS, roundCounts } = await import('../lib/ozet.js'), Seo = await import('../lib/seo.js');
const { LANGS, SITE_URL } = await import('../lib/config.js');

let bad = 0;
const check = (ad, ok, not = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${ad}${ok || !not ? '' : ` — ${not}`}`); };
const kok = new URL('../', import.meta.url), src = (f) => fs.readFileSync(new URL(f, kok), 'utf8');
const BASLIK = 60, TANIM = 160, MARKA = ' · lookstar19';

// bölüm sayfaları: sayfaların pageMeta'ya verdiği metinler
const bolumler = (L) => ({
  asteroids: [L.nav.asteroids, L.cat.description], planets: [L.pl.title, L.pl.description], craft: [L.cc.title, L.cc.description(999)], small: [L.sb.title, L.sb.description],
  missions: [L.gv.title, L.gv.description], today: [L.gvt.title, L.gvt.description], programs: [L.gvp.title, L.gvp.description], msStats: [L.gvs.title, L.gvs.description],
  satellites: [L.nav.satellites, L.satcat.description], satStats: [L.sst.title, L.sst.description], rockets: [L.rk.title, L.rk.description(999)], launches: [L.launch.title, L.launch.description],
  sites: [L.ls.title, L.ls.description], companies: [L.co.title, L.co.description], astronauts: [L.as.title, L.as.description], sources: [L.src.title, L.src.description],
});
for (const lang of LANGS) {
  const L = t(lang), H = L.home, n = roundCounts(lang), tanim = H.description(n);
  check(`${lang}: ana sayfa başlığı ve tanımı sığar`, H.title.length <= BASLIK && tanim.length <= TANIM && tanim.length >= 120, `${H.title.length}, ${tanim.length}`);
  check(`${lang}: sayılar tanımda ve görünen metinde`, Object.values(n).every((x) => tanim.includes(x) && H.sub(n).includes(x)) && !/undefined|NaN|null/.test(tanim + H.sub(n)));
  const B = Object.entries({ ...bolumler(L), home: [H.title.replace(MARKA, ''), tanim] });
  const uzun = B.filter(([, [a, d]]) => (a + MARKA).length > BASLIK || d.length > TANIM || d.length < 80);
  check(`${lang}: bölüm başlıkları ve tanımları sığar`, !uzun.length, uzun.map(([k, [a, d]]) => `${k} ${a.length} ${d.length}`).join('; '));
  check(`${lang}: başlık ve tanımlar tekil`, [0, 1].every((i) => new Set(B.map(([, x]) => x[i])).size === B.length));
}
const [en, tr] = LANGS.map((l) => ({ ...bolumler(t(l)), home: [t(l).home.title, t(l).home.description(roundCounts(l))] }));
check('iki dilde aynı alanlar, farklı metinler', Object.keys(en).every((k) => en[k][1] !== tr[k][1]));
check('sayılar aşağı yuvarlanır', COUNTS.missions > 7000 && Object.entries(roundCounts('en')).every(([k, x]) => { const v = +x.replace(/,/g, ''); return v > 0 && v <= COUNTS[k] && v > COUNTS[k] * 0.9; }));

const site = JSON.parse(Seo.ldJson(Seo.siteLd()));
check('WebSite: ad, adres, diller', site['@context'] === 'https://schema.org' && site['@type'] === 'WebSite' && site.name === 'lookstar19' && site.url === `${SITE_URL}/` && site.inLanguage.join() === LANGS.join());
const kotu = '</script><b>', ld = Seo.ldJson(Seo.crumbLd('tr', t('tr').nav, [['/missions', 'Tüm görevler'], ['/missions?kind=crew', 'İnsanlı']], kotu)), yol = JSON.parse(ld).itemListElement;
check('JSON-LD "<" taşımaz, geri okununca aynı', !ld.includes('<') && yol.at(-1).name === kotu);
check('sayfa yolu: bölüm adı menüdeki, süzülmüş liste düşer, son öğe bulunulan sayfa', yol.length === 2 && yol[0].name === 'Görevler' && yol[0].item === `${SITE_URL}/tr/missions` && !yol[1].item && yol.every((x, i) => x.position === i + 1));
const ay = Seo.crumbLd('en', t('en').nav, [['/planets', 'All planets'], ['/planets/saturn#mo-h', 'Saturn']], 'Titan').itemListElement;
check('ara sayfa korunur, parça adresi atılır', ay.map((x) => x.name).join() === 'Planets,Saturn,Titan' && ay[1].item === `${SITE_URL}/en/planets/saturn`);

const dosyalar = ['app', 'components'].flatMap((d) => fs.readdirSync(new URL(d, kok), { recursive: true }).filter((f) => f.endsWith('.jsx')).map((f) => `${d}/${f}`));
const elle = dosyalar.filter((f) => f !== 'components/Crumb.jsx' && src(f).includes('className="crumb"'));
check('sayfa yolu yalnız ortak bileşenden', !elle.length && dosyalar.filter((f) => src(f).includes('<Crumb ')).length >= 20, elle.join());
check('ana sayfa WebSite verisini ve veriden sayılan metni yazar', /<JsonLd data=\{siteLd\(\)\}/.test(src('app/[lang]/page.jsx')) && /description\(roundCounts\(lang\)\)/.test(src('app/[lang]/page.jsx')));
if (bad) { console.error(`${bad} hata`); process.exit(1); }
