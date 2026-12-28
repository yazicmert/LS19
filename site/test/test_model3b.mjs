// 3B model kutuları (lib/model3b): node site/test/test_model3b.mjs. Çözücü ve yükleyicinin sınaması web/test/test_model3b.js'te (dosyalar ortak); burada
// sahne hesabı ve kutuların yaşamı: tek WebGL bağlamı, görünmeyen kutu çizilmez, hata ve yeniden deneme, bağlam kaybı, bellek bütçesi.
import fs from 'node:fs';
let hata = 0; const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ok || !ek ? '' : ` → ${ek}`}`); if (!ok) hata++; };
const oku = (f) => fs.readFileSync(new URL('../' + f, import.meta.url)), an = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// --- sahte tarayıcı: çizim komutlarını sayan WebGL, elle sürülen görünürlük ve kare
const S = { baglam: [], cizim: 0, kayip: false, bozuk: false, doku: 0 };
const glYap = (tuval) => { const g = new Proxy({}, { get: (_, k) => (k === 'isContextLost' ? () => tuval.kayip : k === 'getExtension' ? () => null : k === 'getProgramParameter' ? (p, q) => (q === 'ACTIVE_UNIFORMS' ? 0 : true) : k === 'getError' ? () => (S.bozuk ? 1285 : 0) : k === 'getParameter' ? () => 4096
  : k === 'drawElements' ? () => { S.cizim++; } : k === 'texImage2D' ? () => { S.doku++; } : k === 'texStorage3D' ? () => { S.dizi = (S.dizi || 0) + 1; } : k === 'texSubImage3D' ? (...a) => { (S.karo ||= []).push(a[4]); } : /^[A-Z0-9_]+$/.test(String(k)) ? String(k) : /^create/.test(String(k)) ? () => ({}) : () => 0) }); return g; };
const oge = (ad = 'div') => { const L = {}, o = { ad, dataset: {}, width: 0, height: 0, clientWidth: 300, clientHeight: 300, cocuk: [], kayip: false, setAttribute() {}, prepend(c) { o.cocuk.unshift(c); }, remove() {}, addEventListener(n, f) { (L[n] ||= []).push(f); }, removeEventListener(n, f) { L[n] = (L[n] || []).filter((x) => x !== f); }, olay(n, e = {}) { (L[n] || []).forEach((f) => f({ preventDefault() {}, ...e })); },
  getContext(t) { if (t === '2d') return { drawImage() {} }; if (S.gpusuz) return null; S.baglam.push(o); return glYap(o); } }; return o; };
let kuyruk = []; const KARE = async (n = 1) => { for (let i = 0; i < n; i++) { const k = kuyruk; kuyruk = []; KARE.t += 16; k.forEach((f) => f(KARE.t)); await an(); } }; KARE.t = 1000;
const gozler = []; class Goz { constructor(f, s) { this.f = f; this.pay = !!(s && s.rootMargin); gozler.push(this); } observe(o) { this.o = o; } disconnect() { this.o = null; } }
const gorunur = (o, ekran, yakin = ekran) => { for (const g of gozler) if (g.o === o) g.f([{ isIntersecting: g.pay ? yakin : ekran }]); };
Object.assign(globalThis, { document: { createElement: oge }, matchMedia: (q) => ({ matches: /reduced/.test(q) ? !!S.az : !!S.telefon, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame: (f) => kuyruk.push(f), IntersectionObserver: Goz, ResizeObserver: class { constructor(f) { this.f = f; } observe() { this.f(); } disconnect() {} }, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} });
let ag = 200, istek = 0; globalThis.fetch = async (u) => { istek++; return ag === 200 ? new Response(oku('public' + u)) : new Response('x', { status: ag }); };

const { parcalar, sinir, carp, yerlestir } = await import('../lib/model3b/sahne.js'), { sekilModel } = await import('../lib/asteroit3b/index.js'), { modelKutusu, butce } = await import('../lib/model3b/izleyici.js'), { glbCoz } = await import('../lib/model3b/glb.js'), { AYAR } = await import('../lib/model3b/yukle.js'); AYAR.aralik = [];
const ALET = fs.readdirSync(new URL('../public/alet/', import.meta.url)).filter((f) => f.endsWith('.glb')).map((f) => `/alet/${f}`);

{
  const M = carp(yerlestir([1, 2, 3], [0, Math.SQRT1_2, 0, Math.SQRT1_2]), yerlestir([1, 0, 0], undefined, [2, 2, 2]));
  check('matris: öteleme, dönme ve ölçek sırayla', [M[12], M[13], M[14]].every((v, k) => Math.abs(v - [1, 2, 2][k]) < 1e-12) && Math.abs(M[2] + 2) < 1e-12);
  const m = await glbCoz(new Uint8Array(oku('public/alet/lorri.glb')).buffer), L = parcalar(m), K = sinir(m, L);
  check('sahne: her parça ve sınır kutusu bulunur', L.length > 0 && K.boy.every((v) => v > 0 && v < 100) && K.orta.every(Number.isFinite), JSON.stringify(K));
  const s = sekilModel({ pos: Float32Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1, -1, -1, -1), index: Uint16Array.of(0, 1, 2, 0, 3, 1, 1, 3, 2, 2, 3, 0) }), n = new Float32Array(s.B[1].buffer), b = sinir(s, parcalar(s));
  check('ışık eğrisi şekli: normaller dışa bakar, kutu doğru', n[0] > 0 && n[4] > 0 && n[8] > 0 && n[9] < 0 && b.boy.join() === '2,2,2');
}
const kutu = (yol, alet) => { const o = oge(), durum = [], k = modelKutusu(o, { yol, kaya: false, alet, durum: (a) => durum.push(a) }); return { o, durum, ...k }; };
{
  const A = ALET.slice(0, 4).map(kutu); await an(30); check('uzaktaki kutu bir şey indirmez, bağlam açmaz', istek === 0 && !S.baglam.length);
  A.forEach((k) => gorunur(k.o, true)); await an(60); await KARE(3);
  check('dört kutu tek WebGL bağlamı kullanır', S.baglam.length === 1 && A.every((k) => k.durum.at(-1) === 'ready'), `${S.baglam.length}; ${A.map((k) => k.durum)}`);
  A.slice(1).forEach((k) => gorunur(k.o, false, true)); await KARE(80); const c = S.cizim; await KARE(10); const biri = S.cizim - c; gorunur(A[0].o, false, true); await KARE(2); const d = S.cizim; await KARE(5);
  check('yalnız görünen kutu çizilir; hiçbiri görünmüyorsa döngü durur', biri > 0 && S.cizim === d && !kuyruk.length, `${biri}, ${S.cizim - d}, ${kuyruk.length}`);
  S.baglam[0].kayip = true; S.baglam[0].olay('webglcontextlost'); gorunur(A[0].o, true); await KARE(2); S.baglam[0].olay('webglcontextrestored'); await an(60); await KARE(3);
  check('bağlam kaybı: yeni bağlamla yeniden kurulur, kutu hata göstermez', S.baglam.length === 2 && S.cizim > d && !A[0].durum.includes('error'), `${S.baglam.length}, ${A[0].durum}`);
  for (let i = 0; i < 3; i++) { const t = S.baglam.at(-1); t.kayip = true; t.olay('webglcontextlost'); t.olay('webglcontextrestored'); await an(60); await KARE(2); }
  check('bağlam art arda giderse durulur ve "yeniden dene" sunulur (sonsuz döngü yok)', A[0].durum.at(-1) === 'error'); A[0].tekrar(); await an(60); await KARE(2); check('… düğme modeli geri getirir', A[0].durum.at(-1) === 'ready', A[0].durum.join());
  A.forEach((k) => k.kapat());
}
{
  ag = 503; const k = kutu(ALET[5]); gorunur(k.o, true); await an(30); const ilk = k.durum.join(); ag = 200; k.tekrar(); await an(60); await KARE(2);
  check('inmeyen model hata gösterir, "yeniden dene" yükler', ilk === 'loading,error' && k.durum.join() === 'loading,error,loading,ready', k.durum.join()); k.kapat();
  S.bozuk = true; istek = 0; const g = kutu(ALET[6]); gorunur(g.o, true); await an(80); S.bozuk = false;
  check('GPU belleği yetmezse küçük dokuyla, sonra dokusuz denenir; o da olmazsa hata', istek === 3 && g.durum.at(-1) === 'error', `${istek}, ${g.durum}`); g.kapat();
}
{
  const B = butce(), eski = B.toplam; istek = 0; const k = kutu(ALET[7]); gorunur(k.o, true); await an(40); gorunur(k.o, false); gorunur(k.o, true); await an(20); const ayni = istek; B.toplam = 0; gorunur(k.o, false); gorunur(k.o, true); await an(40);
  check('bütçe: bırakılan model yer varken bellekte kalır, yer dolunca atılıp yeniden iner', ayni === 1 && istek === 2, `${ayni}, ${istek}`); B.toplam = eski; k.kapat();
}
{
  const once = S.dizi, A = [kutu('/alet/ralph.glb', 'ralph'), kutu('/alet/lorri.glb', 'lorri')]; gorunur(A[0].o, true); await an(400); await KARE(3); const ilk = [...S.karo]; gorunur(A[1].o, true); await an(400); await KARE(3);
  check('alet yüzeyleri: ilk alette tek doku dizisi açılır, her desen bir kez üretilir, ikinci alet yalnız eksiğini ekler', !once && S.dizi === 1 && A.every((k) => k.durum.at(-1) === 'ready') && ilk.length > 1 && S.karo.length > ilk.length && new Set(S.karo).size === S.karo.length, `${once} ${S.dizi} ${ilk} | ${S.karo} ${A.map((k) => k.durum)}`);
  A.forEach((k) => k.kapat());
}
{
  // iptal indirmeyi keser; o anda GPU'ya konmakta olan model de bırakılmalı, yoksa kutu kapandıktan sonra bellekte kalır
  const { Cizer } = await import('../lib/model3b/cizer.js'), asil = Cizer.prototype.modelKur; let birakilan = 0, kurulan = 0, sal; const kapi = new Promise((r) => { sal = r; });
  Cizer.prototype.modelKur = async function (...a) { const K = await asil.apply(this, a), b = K.birak; K.birak = () => { birakilan++; b(); }; kurulan++; await kapi; return K; };
  const k = kutu(ALET[8]); gorunur(k.o, true); await an(60); k.kapat(); sal(); await an(10); Cizer.prototype.modelKur = asil;
  check('model GPU\'ya konurken kapanan kutu belleği geri verir', kurulan === 1 && birakilan === 1, `${kurulan}, ${birakilan}`);
}
{
  const V = oku('components/ModelViewer.jsx').toString(), hepsi = fs.readdirSync(new URL('../components/', import.meta.url)).map((f) => [f, oku(`components/${f}`).toString()]);
  check('model kutusu three yüklemez; GLTFLoader sitede kalmadı', !/three/.test(V) && hepsi.every(([, t]) => !/GLTFLoader|MeshoptDecoder/.test(t)));
  check('hata iletisi iki dilde "yeniden dene" düğmesiyle', /Try again/.test(V) && /Yeniden dene/.test(V) && /tekrar\(\)/.test(V));
  const acan = hepsi.filter(([, t]) => /new THREE\.WebGLRenderer/.test(t)), kotu = acan.filter(([, t]) => !/closeRenderer\(/.test(t)).map(([f]) => f);
  check('three sahnesi açan her bileşen kapanınca bağlamını geri verir', acan.map(([f]) => f).sort().join() === 'LaunchGlobe.jsx,MissionOrbit.jsx,RocketStage3D.jsx,SiteGlobe.jsx,trajectoryScene3d.js' && !kotu.length, `${acan.map(([f]) => f).join()} · kapatmayan: ${kotu.join()}`);
}
console.log(hata ? `\n${hata} HATA` : '\nTümü geçti'); process.exit(hata ? 1 : 0);
