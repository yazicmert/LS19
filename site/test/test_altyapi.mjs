// altyapı denetimleri: GCAT okuyucusu yarım dosyayı reddeder, betikler onu kullanır; canlı kaynak kapıları (LL2, GP) hatada durur, eksik yanıtı
// saklamaz; tarayıcı paketine bütün sözlük girmez; JPL sayfaları önceden yüklenmez. Çalıştırma: node site/test/test_altyapi.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), oku = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
let hata = 0;
const check = (ad, ok, not = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${not ? ` — ${not}` : ''}`); if (!ok) hata++; };
const hatali = async (p) => { try { await (typeof p === 'function' ? p() : p); return null; } catch (e) { return e.message || String(e); } };

// 1) GCAT okuyucusu
const G = await import('../scripts/gcat.mjs');
const N = G.TABAN['sites.tsv'] + 10, tablo = `#Site\tCode\tName\n# Updated 2026 Dec 23 2238:27\n${Array.from({ length: N }, (_, k) => `S${k}\tC${k}\tUzun bir üs adı ${k}`).join('\n')}\n`;
const kes = (oran) => tablo.slice(0, Math.floor(tablo.length * oran)), satirda = (n) => `${tablo.split('\n').slice(0, n).join('\n')}\n`;
const kos = async (yanitlar, onceki = {}) => { let n = 0; const e = await hatali(async () => { const r = await G.gcatOku(['tables/sites.tsv'], { onceki, bekle: 0, fetchImpl: async () => new Response(yanitlar[Math.min(n++, yanitlar.length - 1)]) }); if (r.gcatRows['sites.tsv'] !== N || r.rows['sites.tsv'].length !== N) throw new Error('sayı'); }); return { e, n }; };
{
  const iyi = await kos([tablo]), yarim = await kos([kes(0.97)]), sonra = await kos([kes(0.5), tablo]), satir = await kos([satirda(N - 100)]), az = await kos([tablo], { 'sites.tsv': N * 1.1 }), html = await kos(['<html>bakım</html>\n']);
  check('GCAT: tam tablo okunur; satır ortasında kesilen, satır sonunda kesilen, öncekinden az satırlı ve tablo olmayan yanıt hata', !iyi.e && /eksik/.test(yarim.e) && yarim.n === 3 && /satır/.test(satir.e) && /bekleniyordu/.test(az.e) && /başlık/.test(html.e), [yarim.e, satir.e, az.e, html.e].join(' | '));
  check('GCAT: yarım gelen dosya yeniden istenir', !sonra.e && sonra.n === 2);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gcat-')); fs.writeFileSync(path.join(d, 'sites.tsv'), kes(0.9));
  check('GCAT: --yerel klasördeki yarım dosya da reddedilir', /eksik/.test(await hatali(G.gcatOku(['tables/sites.tsv'], { yerel: d }))));
  fs.writeFileSync(path.join(d, 'x.json'), '{"gcatRows":{"sites.tsv":700}}');
  check('GCAT: önceki satır sayısı çıktı dosyasından; --azaldi ile ve dosya yokken boş', G.oncekiSatir(path.join(d, 'x.json'), [])['sites.tsv'] === 700 && !Object.keys(G.oncekiSatir(path.join(d, 'x.json'), ['--azaldi'])).length && !Object.keys(G.oncekiSatir(path.join(d, 'yok.json'), [])).length);
  fs.rmSync(d, { recursive: true });
}
const betik = ['roketler', 'usler', 'uydular', 'uydu_istatistik', 'gorevler', 'gezegenler'];
check('GCAT okuyan her haftalık betik ortak okuyucuyu ve önceki satır sayılarını kullanır', betik.every((b) => { const s = oku(`scripts/${b}.mjs`); return /gcatOku\(/.test(s) && /onceki: oncekiSatir\(OUT\)/.test(s) && /gcatRows/.test(s) && !/planet4589\.org\/space/.test(s); }));
check('görevler, üsler, istatistik ve uydular 100 000 üstü NORAD numaralarını da okur', ['gorevler', 'usler', 'uydu_istatistik', 'uydular'].every((b) => /cat\/satcat100k\.tsv/.test(oku(`scripts/${b}.mjs`))));
{
  const M = JSON.parse(oku('data/gorevler.json')), S = JSON.parse(oku('data/satstats.json')), son = M.missions.filter((m) => m.d >= '2026-08-01' && !m.sub && m.ok === 'S'), bos = son.filter((m) => !m.p.length).length;
  const y = M.missions.reduce((n, m) => n + m.p.length, 0);
  check('görev kayıtları son aylarda da yüklerini taşır; toplam yük, uydu istatistiğiyle tutar', son.length > 50 && bos <= son.length * 0.1 && Math.abs(y - S.total) <= S.total * 0.005, `${bos}/${son.length} yüksüz; ${y} / ${S.total}`);
}
check('astronot verisi: LL2 sayfaları eksikse ya da yinelenirse yazılmaz', /out\.length < first\.count \|\| new Set\(/.test(oku('scripts/insanli.mjs')) && /kayıt azaldı/.test(oku('scripts/insanli.mjs')));

// 2) canlı kaynak kapıları
{
  const { ll2Ask } = await import('../lib/ll2.js'), U = 'https://ll2.sinama/launches/upcoming/?x', T = 'https://ll2.sinama/launches/1/'; let n = 0, saat = 1e12, yanit;
  const o = { now: () => saat, fetchImpl: async () => { n++; return yanit(); } }, J = (b, s = 200) => new Response(JSON.stringify(b), { status: s });
  yanit = () => J({ results: [{ id: 'a' }] }); const [a, b] = await Promise.all([ll2Ask(U, o), ll2Ask(U, o)]); const tek = n;
  yanit = () => new Response('{"results":[{"id":"a'); n = 0; const e1 = await hatali(ll2Ask(U, o)), e2 = await hatali(ll2Ask(U, o)), n1 = n; saat += 61_000;
  yanit = () => J({}, 429); n = 0; const e3 = await hatali(ll2Ask(U, o)); saat += 200_000; const e4 = await hatali(ll2Ask(U, o)), n2 = n; saat += 101_000;
  yanit = () => J({ detail: 'yok' }, 404); const e5 = await hatali(ll2Ask(U, o)); saat += 61_000; const yok = await ll2Ask(T, o);
  check('LL2: aynı anda tek uçuş; yarım yanıt hatadır; hatadan sonra 1 dk (429\'da 5 dk) yeniden sorulmaz; olmayan fırlatma geçerli yanıt', a === b && tek === 1 && /shape/.test(e1) && e1 === e2 && n1 === 1 && e3 === 'HTTP 429' && e3 === e4 && n2 === 1 && e5 === 'HTTP 404' && yok.status === 404);
}
check('GP kopyası: durum süreç genelinde tek (globalThis); fırlatma sayfası dosyayı ayrıca indirmez', /globalThis\[Symbol\.for\('ls19\.gp'\)\]/.test(oku('lib/satcat-live.js')) && /gpIndex\(\)/.test(oku('lib/launch-objects.js')) && !/gp_active/.test(oku('lib/launch-objects.js')));

// 3) sayfa ağırlığı
{
  const { kabuk } = await import('../lib/i18nKabuk.js'), { t } = await import('../lib/i18n.js');
  check('kabuk metinleri sözlükle aynı kaynaktan, iki dilde', ['en', 'tr'].every((l) => { const k = kabuk(l), L = t(l); return L.theme === k.theme && L.nf === k.nf && L.err.any === k.errAny && L.skip === k.skip && Object.keys(k.search).every((x) => k.search[x] && L.search[x] === k.search[x]); }));
  const kab = ['components/SiteSearch.jsx', 'components/AramaKutusu.jsx', 'components/useSiteAra.js', 'components/Lookup.jsx', 'lib/siteAra.js', 'lib/aramaTur.js', 'lib/canliAra.js', 'components/ThemeToggle.jsx', 'components/NotFoundBody.jsx', 'app/[lang]/error.jsx', 'components/LaunchRows.jsx'];
  check('her sayfada yüklenen bileşenler bütün sözlüğü pakete almaz (yalnız isteyince)', kab.every((f) => !/^import .*(lib|\.)\/(i18n|country)(\.js)?'/m.test(oku(f))));
  check('istekle üretilen JPL sayfalarına bağlantılar önceden yüklenmez', [...oku('components/CatalogBrowser.jsx').matchAll(/<Link href=\{href\(r\.des\)\}( prefetch=\{false\})?/g)].every((m) => m[1]) && /<Link href=\{href\(v\.des\)\} prefetch=\{false\}/.test(oku('components/AsteroidPrimer.jsx')));
}
console.log(hata ? `\n${hata} HATA` : '\nTüm altyapı denetimleri geçti');
process.exit(hata ? 1 : 0);
