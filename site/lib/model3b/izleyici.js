// Model kutusu: bir öğeye 3B model koyar, sürükleme ve ok tuşlarıyla döndürür. Bütün kutular tek WebGL bağlamını paylaşır (cizer.js): kutu ortak tuvale çizilir,
// görüntü kutunun kendi 2B tuvaline geçer. Yalnız görünen ve değişen kutu çizilir; görünmeyen kutunun modeli bellek bütçesi dolunca bırakılır.
//  - Telefonda hep bir şey görünür: dokular bütçeye göre küçülür, GPU'ya sığmazsa dörtte birine, o da olmazsa dokusuz çizilir. Olmazsa durum('error').
//  - Bağlam giderse kutu son görüntüsünü korur; bağlam dönünce (ya da dört saniyede dönmezse yeni bağlamla) model yeniden kurulur. Yarım dakika içinde dört kez
//    giderse aygıt bu yükü kaldırmıyordur: durum('error'), ziyaretçi isterse yeniden dener.
// Kullanan: components/ModelViewer.jsx. Sınama: test_model3b.mjs.
import { orbitDrag } from '../orbitDrag.js';
import { Cizer } from './cizer.js';
import { carp, yerlestir } from './sahne.js';
import { coz, modelYukle } from './yukle.js';
import { kapat } from './glb.js';

const EGIM = 0.35, HIZ = 0.22, BEKLE = 1.2, ACI = 28 * Math.PI / 180, TUS = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] };
const kare = () => new Promise((r) => { const z = setTimeout(r, 100); requestAnimationFrame(() => { clearTimeout(z); r(); }); });
// az bellekli aygıt (dokunmatik ya da 4 GB ve altı): model başına ve toplam doku yeri. Masaüstünde bütün modeller tam boy dokuyla sığar (en büyüğü 104 MB)
const kucuk = () => matchMedia('(pointer: coarse)').matches || navigator.deviceMemory <= 4;
let BUTCE = null; export const butce = () => (BUTCE ||= kucuk() ? { model: 32, toplam: 64, aralik: 0.028 } : { model: 128, toplam: 256, aralik: 0.012 });

let C = null, dongu = 0, son = 0, acele = 0, kayip = []; const kutular = new Set(), modeller = new Map();
function cizer() {
  if (C) return C; const c = C = new Cizer();
  c.tuval.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (C !== c) return; modeller.clear(); setTimeout(() => yenile(c), 4000); });
  c.tuval.addEventListener('webglcontextrestored', () => yenile(c)); return c;
}
function yenile(c) {
  if (C !== c) return; C = null; modeller.clear(); if (!c.g.isContextLost()) c.g.getExtension('WEBGL_lose_context')?.loseContext();      // dönen eski bağlam boşta kalmasın
  const t = performance.now(); kayip = [...kayip.filter((k) => t - k < 30e3), t];
  for (const k of kutular) k.tazele(kayip.length < 4);
}

// GPU'daki modeller: anahtar → { soz, sayi: kullanan kutu, an: son kullanım }. Kimsenin kullanmadığı en eski modeller bütçe aşılınca bırakılır
function al(anahtar, yukle) {
  let e = modeller.get(anahtar); if (!e) { e = { sayi: 0, iptal: new AbortController(), K: null }; e.soz = yukle(e.iptal.signal); e.soz.then((K) => { if (e.iptal.signal.aborted) K.birak(); else e.K = K; }, () => { if (modeller.get(anahtar) === e) modeller.delete(anahtar); }); modeller.set(anahtar, e); }
  e.sayi++; let bitti = false;
  return { soz: e.soz, birak() { if (bitti) return; bitti = true; e.an = performance.now(); if (--e.sayi === 0 && !e.K) { e.iptal.abort(new Error('kutu kapandı')); if (modeller.get(anahtar) === e) modeller.delete(anahtar); } ayikla(); } };
}
function ayikla() {
  let top = 0; for (const e of modeller.values()) if (e.K) top += e.K.MB;
  for (const [k, e] of [...modeller].filter(([, e]) => e.K && e.sayi === 0).sort((a, b) => a[1].an - b[1].an)) { if (top <= butce().toplam) return; top -= e.K.MB; e.K.birak(); modeller.delete(k); }
}
async function getir({ yol, sekil, kaya, alet, cizim }, iptal) {
  if (cizim) return cizim.kur(cizer(), iptal, kare);
  const B = butce(), yuzey = alet ? (await import('../alet3b/malzeme.js')).aletYuzeyi(alet) : null, A = kaya || sekil ? await import('../asteroit3b/index.js') : null; let hata;
  for (const butceMB of [B.model, B.model / 4, 0]) {
    const c = cizer(), m = await modelYukle(yol, { iptal, secenek: { butceMB, azami: c.azami }, cozucu: sekil ? A.sekilCoz(sekil) : coz });
    try { return await c.modelKur(m, { kaya: kaya ? A.KAYA : null, yuzey }, kare); } catch (e) { hata = e; if (!e.gpu || c.g.isContextLost()) throw e; } finally { kapat(m); }
  }
  throw hata;
}

function don(an) {
  dongu = 0; const dt = Math.min(0.05, (an - son) / 1000);
  if (dt < (an < acele ? 0.012 : butce().aralik)) { uyandir(); return; }       // en çok saniyede 60 çizim (120 Hz ekranda da); telefonda kendi kendine ağır dönerken 30: ısınmasın
  son = an; let surer = false; for (const k of kutular) if (k.kare(dt)) surer = true; if (surer) uyandir();
}
const uyandir = () => { dongu ||= requestAnimationFrame(don); };

// secenek: { yol, sekil (ışık eğrisi modeli: asteroidin gösterimi), kaya (asteroit: kendi rengi kullanılmaz, lib/asteroit3b), alet (uzay aracı aletinin adı: yüzey deseni, lib/alet3b), dolgu, yaw, yakin (yakınlaştırma), durum(ad, boy) }
// cizim: model dosyası yerine başka bir kitaplığın çizimi (gezegen3b): { ad: GPU'ya konanı belirleyen her şey (aynı adlı kutular tek kopyayı paylaşır), surukle (orbitDrag seçenekleri),
// kur(cizer, iptal, kare) → { MB, birak }, don(dt), ciz(cizer, K, w, h, görünüm) }. ciz 3 ve 4 numaralı doku birimlerine bağlama yapmaz (cizer.js'in kalıcı dokuları)
// durum: 'loading' | 'ready' (boy: en uzun kenar) | 'error'. Dönen: { tekrar, degis, kapat }; degis: cizim.ad değişti, yenisi inene dek eskisi görünür (→ geldi mi)
export function modelKutusu(oge, secenek) {
  const { yaw = 0, yakin = 1, dolgu = false, durum, cizim } = secenek, tuval = document.createElement('canvas'), x = tuval.getContext('2d'), az = matchMedia('(prefers-reduced-motion: reduce)'), anahtar = () => cizim ? cizim.ad : JSON.stringify([secenek.yol, secenek.sekil, secenek.kaya, secenek.alet]);
  tuval.setAttribute('aria-hidden', 'true'); oge.prepend(tuval);
  let K = null, tut = null, yeni = null, gorunur = false, kirli = true, bos = 0, hatali = false, acik = true;
  const dokun = () => { bos = 0; kirli = true; acele = performance.now() + 1500; uyandir(); }, B = orbitDrag(oge, { yaw, pitch: EGIM, keys: TUS, ...cizim?.surukle, onStart: dokun, onChange: dokun });
  const boyla = () => { const o = Math.min(2, devicePixelRatio || 1), w = Math.round(oge.clientWidth * o), h = Math.round(oge.clientHeight * o); if (!w || !h || (tuval.width === w && tuval.height === h)) return; tuval.width = w; tuval.height = h; kirli = true; kutu.kare(0); };
  const birak = () => { tut?.birak(); yeni?.birak(); tut = yeni = K = null; }, yukle = () => al(anahtar(), (iptal) => getir(secenek, iptal));
  const dustu = () => { hatali = true; durum('error'); };
  const iste = () => {
    if (tut || !acik) return; if (hatali || !tuval.dataset.cizildi) durum('loading'); hatali = false; const t = tut = yukle();
    t.soz.then((k) => { if (tut !== t) return; K = k; kirli = true; durum('ready', k.boy && Math.max(...k.boy)); uyandir(); }, () => { if (tut !== t) return; birak(); if (!C || !C.g.isContextLost()) dustu(); });
  };
  const model = (w, h) => {
    const r = Math.hypot(...K.boy) / 2, f = 1 / Math.tan(ACI / 2), uz = r * f * 1.18 / yakin, n = r / 100 / yakin, s = uz + r * 10, d = (a) => [Math.sin(a / 2), Math.cos(a / 2)];
    const P = [f * h / w, 0, 0, 0, 0, f, 0, 0, 0, 0, (s + n) / (n - s), -1, 0, 0, 2 * s * n / (n - s), 0], [ps, pc] = d(B.pitch), [ys, yc] = d(B.yaw);
    C.ciz(K, w, h, P, carp(carp(yerlestir([0, 0, -uz], [ps, 0, 0, pc]), yerlestir(undefined, [0, ys, 0, yc])), yerlestir(K.orta.map((v) => -v))), dolgu);
  };
  const kutu = {
    tazele(yeniden) { birak(); if (!yeniden) dustu(); else if (gorunur) iste(); },
    kare(dt) {                                                                 // dönen: sonraki karede yine çizilecek mi
      if (!K || !gorunur || !tuval.width || C.g.isContextLost()) return false;
      bos += dt; const doner = !B.drag && !az.matches; if (doner && bos > BEKLE) { if (cizim) cizim.don(dt); else B.yaw += dt * HIZ; kirli = true; }
      if (kirli) {
        kirli = false; const w = tuval.width, h = tuval.height; if (cizim) cizim.ciz(C, K, w, h, B); else model(w, h);
        x.globalCompositeOperation = 'copy'; x.drawImage(C.tuval, 0, C.tuval.height - h, w, h, 0, 0, w, h); tuval.dataset.cizildi = 1;
      }
      return doner;
    },
  };
  // yaklaşan kutu yüklenir (200 px kala), uzaklaşanın modeli bırakılabilir; çizim yalnız kutu ekrandayken
  const yakinda = new IntersectionObserver(([e]) => { if (e.isIntersecting) { if (!hatali) iste(); } else if (K || tut) birak(); }, { rootMargin: '200px' });
  const ekranda = new IntersectionObserver(([e]) => { gorunur = e.isIntersecting; if (gorunur) { kirli = true; if (!hatali) iste(); uyandir(); } });
  const boy = new ResizeObserver(boyla), agGeldi = () => { if (hatali) iste(); };
  kutular.add(kutu); yakinda.observe(oge); ekranda.observe(oge); boy.observe(oge); addEventListener('online', agGeldi); az.addEventListener('change', uyandir);
  return {
    tekrar: iste,
    async degis() {
      if (!K) { if (tut || hatali) { birak(); iste(); } return false; }
      yeni?.birak(); const t = yeni = yukle(), k = await t.soz.catch(() => null); if (yeni !== t) return false;
      yeni = null; if (!k) { t.birak(); return false; } tut.birak(); tut = t; K = k; kirli = true; uyandir(); return true;
    },
    kapat() { acik = false; birak(); kutular.delete(kutu); yakinda.disconnect(); ekranda.disconnect(); boy.disconnect(); removeEventListener('online', agGeldi); az.removeEventListener('change', uyandir); B.dispose(); tuval.width = tuval.height = 0; tuval.remove(); },
  };
}
