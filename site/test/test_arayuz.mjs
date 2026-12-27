// arayüz denetimleri: yüzde ve tarih yardımcıları, arama harf eşlemesi, sözlüğün iki dili aynı anahtarlarla (yinelenen yok), "sen" hitabı,
// şemalarda en küçük yazı, yana kayan grafikler klavyeyle kayar, paylaşım görseli, site haritası. Çalıştırma: node site/test/test_arayuz.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), oku = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
let hata = 0;
const check = (ad, ok, not = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${not ? ` — ${not}` : ''}`); if (!ok) hata++; };
const I = await import('../lib/i18n.js'), { kabuk } = await import('../lib/i18nKabuk.js'), { norm, rank, closeness } = await import('../lib/search.js');

// 1) yüzde ve tarih
check('yüzde: Türkçede işaret önde, İngilizcede sonda; %100 ancak tam oranda', I.pct('tr', 0.996) === '%99,6' && I.pct('en', 0.996) === '99.6%' && I.pct('en', 1) === '100%' && I.pct('tr', 0) === '%0' && I.pct('en', 0.9999) === '99.9%' && I.pct('en', null) === null);
check('tarih metni: yıl, ay, gün ve saat kendi kesinliğinde', I.dateText('en', '1969') === '1969' && I.dateText('en', '1969-07') === 'Jul 1969' && I.dateText('tr', '1969-07-16') === I.date('tr', '1969-07-16') && /13:32 UTC$/.test(I.dateText('en', '1969-07-16 13:32')) && I.dateText('en', '') === null);

// 2) arama: Türkçe i, aksanlar
check('arama: İ/I/ı/i ve aksanlar aynı', norm('İTOKAWA') === norm('ıtokawa') && norm('Çin') === 'cin' && norm('Tromsø') === 'tromso' && norm('Łódź') === 'lodz' && norm('2024 YR4') === '2024yr4');
check('arama: başlayanlar önce', rank(['Yeni Ay', 'Ay'], 'ay', (x) => [x]).join() === 'Ay,Yeni Ay');
check('arama: ada tam uyan önce, tam sözcükle başlayan ikinci', closeness('Ay', 'AY') === 0 && closeness('Çin · Uydular', 'cin') === 1 && closeness('Falcon 9', 'falcon') === 1 && closeness('FalconEye 2', 'falcon') === 2 && closeness('Apollo 11 MSC', 'apollo 11') === 1);
check('arama: gezegen ve Ay sayfaları dizinde', /pl: BODIES\.map/.test(oku('app/search.json/route.js')) && /\n  pl: \{[^\n]*\/planets\/\$\{s\}/.test(oku('lib/siteAra.js')));

// 3) sözlük
const flat = (o, p = '', out = {}) => { for (const k in o) { const v = o[k], q = p ? `${p}.${k}` : k; if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, q, out); else out[q] = v; } return out; };
for (const [ad, f] of [['i18n', I.t], ['i18nKabuk', kabuk]]) {
  const E = flat(f('en')), R = flat(f('tr')), fark = [...Object.keys(E).filter((k) => !(k in R)), ...Object.keys(R).filter((k) => !(k in E)), ...Object.keys(E).filter((k) => k in R && (typeof E[k] !== typeof R[k] || (Array.isArray(E[k]) && E[k].length !== R[k].length)))];
  check(`${ad}: iki dilde aynı anahtarlar`, !fark.length, fark.slice(0, 5).join(' '));
  const metin = Object.entries(R).map(([k, v]) => [k, typeof v === 'function' ? String(v) : JSON.stringify(v)]);
  const siz = metin.filter(([, v]) => /(\bsiz\b|\bsizin\b|\bsize\b|\p{L}(?:ebilirsiniz|abilirsiniz|iyorsunuz|ıyorsunuz|ınız\b|iniz\b)|\b(?:deneyin|seçin|bakın|açın|yazın|yenileyin|kullanın|sürükleyin|dokunun|tıklayın)\b)/iu.test(v)).map(([k]) => k);
  check(`${ad}: Türkçe metin "sen" diye seslenir`, !siz.length, siz.join(' '));
  const yuzde = metin.filter(([, v]) => /\d ?%(?!\d)/.test(v)).map(([k]) => k);
  check(`${ad}: Türkçe yüzde işareti sayıdan önce`, !yuzde.length, yuzde.join(' '));
}
try {
  const espree = createRequire(import.meta.url)('espree'), cift = [];
  const gez = (n, f) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach((x) => gez(x, f)); return; } if (n.type === 'ObjectExpression') { const s = new Set(); for (const p of n.properties) { if (!p.key || p.computed) continue; const k = String(p.key.name ?? p.key.value); if (s.has(k)) cift.push(`${f}:${p.loc.start.line} ${k}`); s.add(k); } } for (const k in n) if (k !== 'loc') gez(n[k], f); };
  for (const f of ['lib/i18n.js', 'lib/i18nKabuk.js']) gez(espree.parse(oku(f), { ecmaVersion: 'latest', sourceType: 'module', loc: true }), f);
  check('sözlükte yinelenen anahtar yok', !cift.length, cift.join(', '));
} catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; console.log('ATLANDI yinelenen anahtar denetimi (espree kurulu değil)'); }

// 4) şema yazıları telefonda 10 px'ten küçük değil: açılır şema ~1:1 çizilir, geniş grafikler en az genişlikte kayar
const css = oku('app/globals.css'), enAz = (s) => +(new RegExp(`\\${s} svg \\{[^}]*min-width: (\\d+)px`).exec(css) || [])[1];
const kucuk = ['viz.jsx', 'vizBody.jsx', 'vizRows.jsx'].filter((f) => /size=\{\d(\.\d+)?\}/.test(oku(`components/${f}`)));
check('açılır şemalarda 10’dan küçük yazı yok', !kucuk.length, kucuk.join(' '));
check('geniş grafikler telefonda küçülmez, kayar', enAz('.chart') >= 655 && enAz('.mm') >= 720 && enAz('.pls') >= 680 && enAz('.pr__map') >= 720);
check('yana kayan grafikler klavyeyle odaklanır', [['SiteCharts.jsx', 'chart__sc', 2], ['Spectrum.jsx', 'chart__sc', 1], ['MoonSection.jsx', 'mm__sc', 1], ['AsteroidPrimer.jsx', 'pr__map', 1]].every(([f, c, n]) => (oku(`components/${f}`).match(new RegExp(`className="${c}" role="region" aria-label=\\{[^}]+\\} tabIndex=\\{0\\}`, 'g')) || []).length === n));

// 5) paylaşım görseli ve site haritası
const png = (f) => { const b = fs.readFileSync(path.join(SITE, 'public', f)); return [b.readUInt32BE(16), b.readUInt32BE(20)].join('x'); };
check('paylaşım görseli iki dilde 1200 × 630, bütün sayfaların üst verisinde', png('og-en.png') === '1200x630' && png('og-tr.png') === '1200x630' && /images: \[image\]/.test(oku('lib/seo.js')) && /summary_large_image/.test(oku('lib/seo.js')));
check('site haritası: gün bölümün verisinden, canlı sayfalarda yok', !/lastModified: RETRIEVED/.test(oku('app/sitemap.js')) && /SITES_RETRIEVED\]/.test(oku('app/sitemap.js')));

console.log(hata ? `${hata} hata` : 'hepsi tamam'); process.exit(hata ? 1 : 0);
