// Arayüz kabuğu (Node 20+): cd web && node test/test_kabuk.js
//  1) açılış bekçisi (index.html): modüller çalışamazsa neden ve "Sayfayı yenile"; betik gerçekten koşulur   2) importmap ilk modül isteğinden önce
//  3) dil düğmesi: # taşıyan adreste ve depolama kapalıyken de değişir (i18n.js)   4) kısaltma kutusu ve açılır menüde klavye
//  5) çizgi grafiği kesirli ekran ölçeğinde tuvali yeniden ayırmaz   6) brifing işaretleri kare başına yerleşim ölçtürmez
import { uiSrc } from './scenesrc.js';
import fs from 'node:fs';
import vm from 'node:vm';
import { El, sahteSayfa } from './sahte_dom.js';
import { appSrc } from './appsrc.js';
let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const oku = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = oku('index.html'), app = appSrc();

// 1) açılış bekçisi
const bekciKod = /<script id="acilisBekcisi">([\s\S]*?)<\/script>/.exec(html)[1];
function bekci({ dil = 'tr', protocol = 'https:' } = {}) {
  const og = {}, din = {}, sayac = []; let yenileme = 0;
  for (const id of ['loading', 'loadMsg', 'loadBack']) { og[id] = new El('div'); og[id].style = {}; og[id].hidden = id === 'loadBack'; }
  const window = { LS19_LANG: dil, addEventListener: (t, f) => { din[t] = f; } };
  vm.runInNewContext(bekciKod, { window, document: { getElementById: (id) => og[id], documentElement: new El('html'), addEventListener() {} }, location: { protocol, origin: 'https://ls19.example', reload: () => { yenileme++; } },
    setTimeout: (f) => sayac.push(f), clearTimeout: () => { sayac.length = 0; } });
  return { og, window, ver: (t, e) => din[t]({ target: window, ...e }), gecikme: () => sayac.forEach((f) => f()), metin: () => og.loadMsg.textContent, yenileme: () => yenileme };
}
{ const a = bekci(); a.ver('error', { target: { tagName: 'SCRIPT' } });
  const b = bekci({ dil: 'en' }); b.ver('error', { target: { tagName: 'SCRIPT' } });
  a.og.loadBack.onclick();
  check('modül inmezse iki dilde ileti ve çalışan "Sayfayı yenile" düğmesi', /dosyalarının bir bölümü inmedi/.test(a.metin()) && a.og.loadBack.textContent === 'Sayfayı yenile' && !a.og.loadBack.hidden && a.yenileme() === 1
    && /could not be downloaded/.test(b.metin()) && b.og.loadBack.textContent === 'Reload page'); }
{ const a = bekci(), F = 'https://ls19.example/js/scene.js'; a.ver('error', { error: new Error('Error creating WebGL context.'), filename: F });
  const b = bekci(); b.ver('error', { error: new SyntaxError('Unexpected token'), filename: F });
  const c = bekci({ protocol: 'file:' }); c.ver('error', { target: { tagName: 'SCRIPT' } });
  check('WebGL yoksa, modül bozuksa ve dosyadan açılınca nedeni söylenir', /WebGL 2/.test(a.metin()) && /başlatılamadı.*Unexpected token/.test(b.metin()) && /baslat\.command/.test(c.metin())); }
{ const a = bekci(); a.ver('error', { error: new Error('eklenti'), filename: 'chrome-extension://x/y.js' }); a.ver('error', { target: { tagName: 'IMG' } }); const once = a.metin();
  a.gecikme(); const yavas = a.metin(); a.window.LS19_ACILIS.hazir(); a.ver('error', { error: new Error('sonradan'), filename: 'https://ls19.example/js/a.js' }); a.ver('unhandledrejection', { reason: new Error('sonradan') });
  check('eklenti ve resim hataları açılışı kesmez; yavaş bağlantı uyarısı uygulama açılınca kalkar, sonraki hatalar örtüyü geri getirmez', once === '' && /hâlâ iniyor/.test(yavas) && a.og.loadBack.hidden && !/sonradan/.test(a.metin()));
  a.window.LS19_ACILIS.hata('veri', 'efemeris 404'); check('açılış verisi inmezse (app.js boot) ileti ve düğme yine çıkar', /Açılış verileri inmedi.*efemeris 404/.test(a.metin()) && !a.og.loadBack.hidden); }
check('app.js bekçiye bağlı; geri gelmeyen grafik bağlamı da bildirilir', app.indexOf('LS19_ACILIS.hazir()') > app.indexOf('new World(') && /boot\(\)\.catch\(.*LS19_ACILIS\.hata/.test(app) && /webglcontextlost'.*isContextLost\(\)/.test(app));

// 2) importmap
{ const im = html.indexOf('<script type="importmap">'), ilk = Math.min(...['m.rel = \'modulepreload\'', 'rel="modulepreload"', 'type="module"'].map((s) => html.indexOf(s)).filter((i) => i >= 0));
  check('importmap ilk modül isteğinden önce (sonra gelirse Firefox ve eski Chrome yok sayar, "three" çözülemez)', im > 0 && im < ilk); }

// 3) dil düğmesi
sahteSayfa({ html: true });
const { setLang } = await import('../js/i18n.js');
{ const dene = (href, depo) => {
    const L = { href, yenile: 0, reload() { this.yenile++; } }, durum = { based: 1 }; let kalan = null;
    globalThis.location = L; globalThis.history = { state: durum, replaceState(s, _, u) { L.href = u; kalan = s; } };
    const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (!depo) throw new Error('kapalı'); m.set(k, v); } };
    setLang('en'); return { L, m, kalan, durum };
  };
  const a = dene('https://x.test/?mode=sky#kurgu=abc', true), b = dene('https://x.test/?lang=tr&mode=lab', true), c = dene('https://x.test/?mode=lab', false);
  check('# taşıyan adreste de sayfa yenilenir, # kısmı korunur', a.L.yenile === 1 && a.L.href === 'https://x.test/?mode=sky#kurgu=abc' && a.m.get('ls19.lang') === 'en');
  check('?lang= adresten kalkar, geçmiş kaydının durumu korunur', b.L.yenile === 1 && b.L.href === 'https://x.test/?mode=lab' && b.kalan === b.durum);
  check('depolama kapalıysa dil adreste taşınır', c.L.yenile === 1 && c.L.href === 'https://x.test/?mode=lab&lang=en'); }

// 4) klavye
sahteSayfa({ html: true }); globalThis.innerWidth = 1200;
{ const d = globalThis.document, { installGlossary } = await import('../js/glossary.js'); void installGlossary;
  const ab = new El('abbr'); ab.className = 'gl'; ab.dataset.gl = 'LOI'; ab.matches = (s) => s === 'abbr.gl'; ab.closest = () => ab;
  const tus = (key) => { let on = false, dur = false; d.olay('keydown', { key, target: ab, preventDefault() { on = true; }, stopPropagation() { dur = true; } }); return { on, dur }; };
  const kapali = tus('Escape'), bosluk = tus(' '), tip = d.body.children.find((e) => e.className === 'glosstip'), acik = tip && !tip.hidden, esc = tus('Escape');
  check('kısaltmada Boşluk tanımı açar ve uygulama kısayoluna (duraklat) gitmez', bosluk.on && bosluk.dur && acik);
  check('Esc kutu açıkken yalnız onu kapatır; kapalıyken uygulamaya kalır', esc.on && tip.hidden && !kapali.on); }
{ const d = globalThis.document, { initTreeMenus } = await import('../js/treemenu.js');
  const kok = new El(); kok.innerHTML = '<div class="tm"><button class="tm-btn"></button><div class="tm-pop"><details><button class="oge"></button></details></div></div>'; kok.querySelector('details').open = true;
  const btn = kok.querySelector('.tm-btn'), pop = kok.querySelector('.tm-pop'), oge = kok.querySelector('.oge'); pop.hidden = true; initTreeMenus(kok);
  btn.olay('keydown', { key: 'ArrowDown' }); const icerde = d.activeElement === oge; oge.click(); await new Promise((r) => setTimeout(r, 5));
  const donus = d.activeElement === btn; btn.click(); d.activeElement = d.body; oge.click(); await new Promise((r) => setTimeout(r, 5));
  check('menüden klavyeyle seçince odak menü düğmesine döner; odak dışarıdaysa (dokunma) taşınmaz', icerde && donus && pop.hidden && d.activeElement === d.body); }

// 5) çizgi grafiği
{ const { LineChart } = await import('../js/linechart.js'); globalThis.devicePixelRatio = 1.25; globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#fff' });
  const c = new El('canvas'); c.clientWidth = 333; c.clientHeight = 151; let ayir = 0, w = 300, h = 150;
  Object.defineProperties(c, { width: { get: () => w, set: (v) => { w = Math.trunc(v); ayir++; } }, height: { get: () => h, set: (v) => { h = Math.trunc(v); } } });
  const g = new LineChart(c, 'Hız', 'km/s', false); for (let i = 1; i <= 20; i++) { g.set(Array.from({ length: i }, (_, k) => k), Array.from({ length: i }, (_, k) => k)); g.draw(); }
  // merkez cisim değişimi: çizgi, ad ve kesilen eğri; doğrusal eksende yuvarlak bölmeler
  const yaz = [], cag = [], ctx = new Proxy({}, { get: (o, k) => (k === 'measureText' ? (s) => ({ width: s.length * 6 }) : k === 'fillText' ? (s) => yaz.push(s) : k in o ? o[k] : (...a) => cag.push([k, ...a])), set: (o, k, v) => { o[k] = v; return true; } });
  const c2 = new El('canvas'); c2.clientWidth = 400; c2.clientHeight = 151; c2.getContext = () => ctx; const g2 = new LineChart(c2, 'Hız', 'km/s', false);
  g2.set([0, 10, 20, 30, 40], [10.9, 5, 2, 1, 2.4], [{ x: 20, ad: "Ay'a göre" }]); g2.draw(); const parca = Math.max(...cag.map((q, i) => (q[0] === 'beginPath' ? cag.slice(i + 1, cag.findIndex((r, j) => j > i && r[0] === 'stroke')).filter((r) => r[0] === 'moveTo').length : 0)));
  check("grafikte merkez cisim değişimi çizgi ve adla gösterilir, eğri orada kesilir; hız ekseni yuvarlak bölmeli (0, 5, 10)", yaz.includes("Ay'a göre") && parca === 2 && ['0', '5', '10'].every((q) => yaz.includes(q)) && !yaz.some((q) => /^(2,9|5,9|8,8|11,8)/.test(q)), yaz.join(' | '));
  check('kesirli ekran ölçeğinde (%125) 20 çizimde tuval bir kez ayrılır', ayir === 1 && w === 416 && h === 189, `${ayir} ayırma, ${w}×${h}`); }

// 6) brifing işaretleri
{ const { BriefShell } = await import('../js/brifkabuk.js'); let olcum = 0;
  const canvas = { get clientWidth() { olcum++; return 1000; }, get clientHeight() { return 800; }, getBoundingClientRect() { olcum++; return { width: 1000, height: 800, top: 0 }; } };
  const v = (x, y) => ({ set(a, b) { return v(a, b); }, x, y, z: 0, project() { return this; } });
  const S = new BriefShell({ world: { canvas, eye: [0, 0, 0], camera: { position: { clone: () => v(0, 0) } } }, latest: () => null, root: globalThis.document.body }, { id: 't', label: 't', steps: [], scenes: {} });
  const yap = () => { S.placePin('E', [0.1, 0, 1], 'Dünya'); S.placePin('M', [0.98, 0, 1], 'Ay'); };
  yap(); const b = S.pins.M.querySelector('b'); let gen = 0; for (const k in S.pins) Object.defineProperty(S.pins[k].querySelector('b'), 'offsetWidth', { get: () => { gen++; return 60; } });
  S.pins.E.adW = S.pins.M.adW = 0; olcum = 0; for (let i = 0; i < 100; i++) yap();
  check('100 karede ad genişliği işaret başına bir kez, tuval hiç ölçülmez', gen === 2 && olcum === 0, `${gen} + ${olcum} ölçüm`);
  check('kenara düşen ad işaretin soluna geçer, ortadaki sağda kalır', S.pins.M.classList.contains('left') && !S.pins.E.classList.contains('left'));
  S.placePin('M', [0.98, 0, 1], 'Ay yüzeyi'); check('ad değişince yeniden ölçülür', gen === 3 && b.textContent === 'Ay yüzeyi'); }

{ const A = 'https://ls19.lookstar19.org/', al = (re) => (re.exec(html) || [])[1], g = al(/og:image" content="([^"]+)"/);
  check('paylaşım: og:image tam adres ve dosya var; canonical ile og:url aynı', g === A + 'og-image.jpg' && fs.existsSync(new URL('../og-image.jpg', import.meta.url)) && al(/rel="canonical" href="([^"]+)"/) === A && al(/og:url" content="([^"]+)"/) === A); }
check('kare başına biçem: style.css body üstünde :has() kullanmaz (gösterge her yenilendiğinde bütün sayfa eşleştirilirdi, kare başına 1,2–1,5 ms); yerine sınıflar',
  !/body[^{,]*:has\(/.test(oku('css/style.css').replace(/\/\*[\s\S]*?\*\//g, '')) && /classList\.toggle\('elle-kumanda', !autoPilot\)/.test(app) && /classList\.toggle\('acik-kart'/.test(app));
check('elle kumandada kademe ayırma düğmesi var (B tuşunun dokunmatik karşılığı)', /id="btnSeparate"/.test(html) && /#btnSeparate'\)\.addEventListener\('click', \(\) => send\(\{ cmd: 'separate' \}\)\)/.test(app));
check('her saniye yenilenen takip listesi ekran okuyucuya duyurulmaz (aria-live yok)', /<ul id="watchList"(?![^>]*aria-live)/.test(html));
check('uydu ve asteroit grubu kutularının adı var (dokunma alanı ve ekran okuyucu)', /et = document\.createElement\('label'\); et\.append\(cb, sw, nm\)/.test(oku('js/satpanel.js')) && /et = mk\('label'\); et\.append\(cb, sw,/.test(oku('js/astui.js')));
{ Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get() { throw new Error('SecurityError'); } });
  const U = await import('../js/usersat.js'); let m = 'hata'; try { m = await U.hazirla(); } catch (e) { m = e.message; }
  check('depolamaya erişim hata atarsa sayfa yine açılır; grafik bağlamı yeniden yükleme döngüsüne girmez', m === null && /let last = Date\.now\(\); try \{ last = \+sessionStorage/.test(oku('js/scene.js'))); }
{ const { olayAni } = await import('../js/format.js'), u = uiSrc();
  check('görev çizelgesi: önce gün, ay adı, başlıkta UTC; kestirim "≈" (eskiden "~10-13 15:32")', /^13 (Eki|Oct) 15:32$/.test(olayAni('2026-10-13 15:32:05.0 UTC')) && /^3 (Kas|Nov) 05:02:09$/.test(olayAni('2026-11-03 05:02:09.4 UTC', 19)) && !/'~'|slice\(5, 1[69]\)/.test(u) && /Görev çizelgesi <small>\(UTC\)/.test(html)); }
check('yatay telefon: panel üstten başlar, başlıkla deney çubuğu tek satır; adım adı dairesiyle aynı hizada', /@media \(max-height: 430px\) and \(min-width: 761px\) \{\s*#modebar \{ left:[^}]*\}\s*#labPanel, #skyPanel \{ top: calc\(8px/.test(oku('css/style.css')) && /\.ays \.sn \{ grid-row: 1; /.test(oku('css/style.css')) && /\.ays \.ss \{ grid-column: 1 \/ -1;/.test(oku('css/style.css')));
{ const { KAYNAKLAR } = await import('../js/kaynaklar.js'), hepsi = KAYNAKLAR.flatMap((g) => g[1]), metin = JSON.stringify(hepsi);
  check('kaynaklar ve lisanslar: iki yerden açılır, içerik açılınca yüklenir, bağlar https; LICENSE\'taki atıflı kaynaklar var', (html.match(/data-kaynaklar/g) || []).length === 2 && !/^import .*kaynaklar/m.test(app) && /import\('\.\/kaynaklar\.js'\)/.test(app) && !/kaynaklar\.js/.test(html)
    && hepsi.every((r) => r.length === 4 && r[0] && /^https:\/\//.test(r[1])) && ['Solar System Scope', 'GCAT', 'DAMIT', 'OpenStreetMap', 'Sentinel-2', 'JAXA/SELENE', 'CelesTrak', 'Horizons', 'Launch Library 2', 'Open-Meteo', 'GIBS', 'three.js', 'Clarabel', 'Open CASCADE'].every((k) => metin.includes(k))
    && /Solar System Scope[^\]]*CC BY 4\.0/.test(metin) && /OpenStreetMap[^\]]*ODbL/.test(metin)); }
console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti'); process.exit(fail ? 1 : 0);
