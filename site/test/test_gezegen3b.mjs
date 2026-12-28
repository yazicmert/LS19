// Gezegen küresi (lib/gezegen3b): node site/test/test_gezegen3b.mjs. Sınır (three ve arayüz yok, tek WebGL bağlamı model3b'nin), ortak yarıçaplar, kutunun yaşamı: küçük sonra
// tam doku, görünüm değişimi (degis), hata, iptal, bağlam kaybı, GPU belleği. Hesap (basıklık, mevsim, halka) test_gezegen.mjs'te.
import fs from 'node:fs';
let hata = 0; const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ok || !ek ? '' : ` → ${ek}`}`); if (!ok) hata++; };
const oku = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), an = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// 1) sınır
const L = fs.readdirSync(new URL('../lib/gezegen3b/', import.meta.url)), alir = (f) => [...oku(f).matchAll(/(?:from|import\()\s*'([^']+)'/g)].map((m) => m[1]);
const dis = L.flatMap((f) => alir('lib/gezegen3b/' + f)).filter((y) => !y.startsWith('./') && !/^\.\.\/model3b\/\w+\.js$/.test(y));
check('kitaplık yalnız model3b’yi alır: three, React, sayfa verisi yok', L.length === 5 && !dis.length, dis.join());
const PG = oku('components/PlanetGlobe.jsx');
check('PlanetGlobe three almaz, kendi WebGL bağlamını açmaz; gölgelendirici ve doku bilmez', !/three|WebGL|getContext|shader|Texture/i.test(PG.replace(/^\/\/.*$/gm, '')) && /gezegenKutusu\(/.test(PG) && PG.split('\n').length < 40);
check('yarıçap dosyası simülatörünkiyle birebir aynı', oku('lib/gezegen3b/olcu.js') === oku('../web/js/gezegen3b/olcu.js'));
check('eski dosyalar kalmadı', !fs.existsSync(new URL('../lib/globe.js', import.meta.url)) && !fs.existsSync(new URL('../lib/spinAxis.js', import.meta.url)));
check('kürenin ön yüklemesi fetch ile aynı türde (dosya iki kez inmesin)', /cors \? \{ as: 'fetch'/.test(oku('components/TexPreload.jsx')));

// 2) sahte tarayıcı: dokuları sayan WebGL, elle yanıtlanan ağ
const S = { baglam: [], doku: new Set(), bozuk: 0, bag: [], cizim: 0, bm: 0 };
const glYap = (t) => { let birim = 0, hataK = 0; const g = new Proxy({}, { get: (_, k) => (k === 'isContextLost' ? () => t.kayip : k === 'getExtension' ? () => null : k === 'getProgramParameter' ? (p, q) => (q === 'ACTIVE_UNIFORMS' ? 0 : true) : k === 'getError' ? () => { const h = hataK; hataK = 0; return h; } : k === 'getParameter' ? () => 4096
  : k === 'createTexture' ? () => { const d = { t }; S.doku.add(d); return d; } : k === 'deleteTexture' ? (d) => { S.doku.delete(d); } : k === 'activeTexture' ? (u) => { birim = +String(u).slice(7) || (typeof u === 'number' ? u : 0); } : k === 'bindTexture' ? () => { S.bag.push(birim); }
  : k === 'texImage2D' ? (...a) => { if (S.bozuk && a.at(-1)?.width > S.bozuk) hataK = 1285; } : k === 'drawArrays' ? () => { S.cizim++; } : /^TEXTURE\d$/.test(String(k)) ? +String(k).slice(7) : /^[A-Z0-9_]+$/.test(String(k)) ? String(k) : /^create/.test(String(k)) ? () => ({}) : () => 0) }); return g; };
const oge = () => { const D = {}, o = { dataset: new Proxy({}, { set: (t, k, v) => { t[k] = String(v); return true; } }), width: 0, height: 0, clientWidth: 300, clientHeight: 300, setAttribute() {}, prepend() {}, remove() {}, kayip: false, addEventListener(n, f) { (D[n] ||= []).push(f); }, removeEventListener(n, f) { D[n] = (D[n] || []).filter((x) => x !== f); }, olay(n, e = {}) { (D[n] || []).forEach((f) => f({ preventDefault() {}, ...e })); },
  getContext(t) { if (t === '2d') return { drawImage() {} }; S.baglam.push(o); return (o.gl ||= glYap(o)); } }; return o; };
let kuyruk = []; const KARE = async (n = 2) => { for (let i = 0; i < n; i++) { const k = kuyruk; kuyruk = []; KARE.t += 16; k.forEach((f) => f(KARE.t)); await an(); } }; KARE.t = 1000;
const gozler = []; class Goz { constructor(f) { this.f = f; gozler.push(this); } observe(o) { this.o = o; } disconnect() { this.o = null; } }
const gorunur = (o, e) => gozler.filter((g) => g.o === o).forEach((g) => g.f([{ isIntersecting: e }]));
Object.assign(globalThis, { document: { createElement: oge }, matchMedia: (q) => ({ matches: /reduced/.test(q), addEventListener() {}, removeEventListener() {} }), requestAnimationFrame: (f) => kuyruk.push(f), IntersectionObserver: Goz, ResizeObserver: class { constructor(f) { this.f = f; } observe() { this.f(); } disconnect() {} }, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {},
  createImageBitmap: async (x, o) => { S.bm++; const w = o.resizeWidth || 2048; return { width: w, height: w / 2, close() { S.bm--; } }; } });
// ağ: tut[dosya] varsa yanıt sal(dosya) çağrılana dek bekler; yok: 404
const ag = { istek: [], tut: new Set(), yok: /^$/, bekleyen: [] }, sal = async (f) => { ag.tut.delete(f); ag.bekleyen.filter((x) => x.u.includes(f)).forEach((x) => x.ok()); await an(5); await KARE(); };
globalThis.fetch = async (u, { signal } = {}) => { ag.istek.push(u); if ([...ag.tut].some((f) => u.includes(f))) await new Promise((ok, no) => { ag.bekleyen.push({ u, ok }); signal?.addEventListener('abort', () => { ag.kesilen = (ag.kesilen || 0) + 1; no(signal.reason); }); }); return new Response('x', { status: ag.yok.test(u) ? 404 : 200 }); };
const { gezegenKutusu } = await import('../lib/gezegen3b/index.js'), { AYAR } = await import('../lib/model3b/yukle.js'); AYAR.aralik = [];
const G = [{ tex: 'a.webp', normal: 'an.webp', hi: true }, { tex: 'b.webp', hi: true }], ac = async (ek) => { const o = oge(), durum = [], k = gezegenKutusu(o, { cisim: 'earth', r: 6371, gorunumler: G, egiklik: 23.4, durum: (a) => durum.push(a), ...ek }); gorunur(o, true); await an(10); await KARE(3); await an(10); await KARE(); return { o, durum, ...k }; };
const taban = () => S.doku.size, bosalt = async (...K) => { K.forEach((k) => k.kapat()); await an(5); };
const { butce } = await import('../lib/model3b/izleyici.js'); butce().toplam = 0;                      // kimsenin kullanmadığı doku hemen silinir: sayım kesin olur
{
  ag.tut.add('/tex/a_2k'); const k = await ac(); const once = [k.durum.join(), k.o.dataset.full]; await sal('/tex/a_2k');
  check('önce küçük, sonra tam doku; küçük ekranda 2048’lik', once.join() === 'loading,ready,0' && k.o.dataset.full === '1' && ag.istek.join() === '/mini/a.webp,/tex/a_2k.webp,/tex/an_2k.webp' && k.durum.join() === 'loading,ready', `${once} ${ag.istek} ${k.durum}`);
  const n = taban(); S.bag = []; k.o.olay('keydown', { key: 'ArrowRight' }); await KARE(); check('çizim yalnız 0–2 numaralı doku birimlerini kullanır (3 ve 4 cizer.js’in)', S.cizim > 0 && S.bag.length === 3 && S.bag.every((b) => b < 3), S.bag.join());
  const c = S.cizim; await KARE(5); check('azaltılmış harekette kendiliğinden çizilmez', S.cizim === c);
  // 3) degis
  ag.tut.add('/mini/b'); k.goster(1); await an(5); k.goster(0); await an(10); await KARE(3); await an(5); await KARE(); const kes = ag.kesilen; ag.tut.clear();
  check('ikinci degis() birincisi gelmeden: yalnız sonuncu kazanır, birincinin isteği kesilir, dokusu kalmaz', k.o.dataset.full === '1' && taban() === n && kes === 1, `${k.o.dataset.full} ${taban()} ${n} ${kes}`);
  ag.yok = /b(_2k)?\.webp/; const s0 = S.cizim; k.goster(1); await an(15); await KARE(3); check('başarısız degis(): eski görüntü ve durum kalır, doku kalmaz', taban() === n && k.durum.join() === 'loading,ready' && k.o.dataset.full === '1' && S.cizim === s0, `${taban()} ${n} ${k.durum}`);
  ag.yok = /^$/; k.goster(1); await an(15); await KARE(3); await an(10); check('sonraki istek yeniden dener', taban() === n - 1 && ag.istek.at(-1) === '/tex/b_2k.webp', `${taban()} ${n}`);      // b'nin normal haritası yok
  ag.tut.add('/mini/a'); k.goster(0); await an(5); await bosalt(k); await sal('/mini/a'); check('degis() sürerken kapanan kutu doku ve resim bırakmaz', taban() === n - 2 && S.bm === 0, `${taban()} ${n} ${S.bm}`);
}
{
  const n = taban(), a = await ac(), b = await ac(); b.goster(1); await an(20); await KARE(3); await an(10); await KARE();
  check('aynı gezegenin iki kutusu ayrı görünümde: dokular ayrı, tek bağlam', taban() === n + 3 && S.baglam.length === 1 && a.o.dataset.full === '1' && b.o.dataset.full === '1', `${taban() - n} ${S.baglam.length}`);
  ag.istek = []; ag.tut.add('/mini/a'); b.goster(0); await an(10); check('öteki kutunun dokusu paylaşılır, yeniden inmez', !ag.istek.includes('/tex/a_2k.webp')); ag.tut.clear(); await sal('/mini/a'); await an(10); await bosalt(a, b);
}
{
  const k = await ac(); ag.tut.add('/mini/b'); k.goster(1); await an(5); const t = S.baglam.at(-1); t.kayip = true; t.olay('webglcontextlost'); t.olay('webglcontextrestored'); ag.tut.clear(); await sal('/mini/b'); await an(20); await KARE(3); await an(20); await KARE(3);
  check('degis() sürerken bağlam kaybı: istenen görünüm yeni bağlamda gelir, hata yok', S.baglam.length === 2 && ag.istek.at(-1) === '/tex/b_2k.webp' && k.o.dataset.full === '1' && !k.durum.includes('error') && [...S.doku].filter((d) => d.t === S.baglam.at(-1)).length >= 1, `${S.baglam.length} ${ag.istek.at(-1)} ${k.durum}`); await bosalt(k);
}
{
  ag.yok = /\/tex\//; const k = await ac({ halka: null }); check('tam doku inmezse küçük kalır, hata yok', k.durum.join() === 'loading,ready' && k.o.dataset.full === '0', `${k.durum} ${k.o.dataset.full}`); await bosalt(k);
  ag.yok = /./; const h = await ac(); const ilk = h.durum.join(); ag.yok = /^$/; h.tekrar(); await an(20); await KARE(3); await an(10); await KARE(); check('hiçbiri inmezse hata; "yeniden dene" getirir', ilk === 'loading,error' && h.durum.join() === 'loading,error,loading,ready' && h.o.dataset.full === '1', h.durum.join()); await bosalt(h);
  const n = taban(); ag.yok = /ring/; const s = await ac({ cisim: 'saturn', r: 58232, halka: 'ring.webp' }); check('halka inmezse hata ve GPU’da artık yok', s.durum.at(-1) === 'error' && taban() === n && S.bm === 0, `${s.durum} ${taban() - n}`); ag.yok = /^$/; await bosalt(s);
  S.bozuk = 1024; const m = await ac({ gorunumler: [{ tex: '/gok/tex/io.webp' }] }); check('GPU’ya sığmayan doku 1024’e küçülür (küçüğü olmayan uydularda da); resimler kapanır', m.durum.at(-1) === 'ready' && m.o.dataset.full === '1' && taban() === n + 1 && S.bm === 0, `${m.durum} ${taban() - n} ${S.bm}`); S.bozuk = 0; await bosalt(m);
  check('bütün kutular kapanınca kitaplığın dokusu kalmaz', taban() === n);
}
console.log(hata ? `\n${hata} hata` : '\nGezegen küresi denetimleri geçti'); process.exit(hata ? 1 : 0);
