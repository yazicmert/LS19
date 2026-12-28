// Gezegen küresi: ölçülmüş doku (public/tex/), IAU basıklığı ve gerçek oranda normal haritası, eksen eğikliği JPL değeriyle, ters dönenler ters yönde. Güneş'in geldiği enlem bugünün
// mevsimi. Satürn'de halka (km ile yerinde) ve karşılıklı gölgeler.
//   const k = gezegenKutusu(oge, { cisim, r, gorunumler, halka, gunes, on, egiklik, ters, egimEnAz, durum }); k.goster(1); k.tekrar(); k.kapat();
//   gorunumler: [{ tex, normal, hi }] (lib/planets.js layersOf); gunes: Güneş yönü örnekleri; on: izleyiciye bakan boylam; durum(ad): 'loading' | 'ready' | 'error'
// Çizim, model kutularının ortak WebGL bağlamındadır (model3b/izleyici.js): görünmeyen kutu çizilmez, bağlam kaybından döner, azaltılmış harekette durur; Three.js inmez.
// Önce 640 piksellik küçük doku, inince tamı; küçük ekrana 2048'lik kopya. Sınama: test_gezegen3b.mjs.
import { modelKutusu } from '../model3b/izleyici.js';
import { carp, yerlestir } from '../model3b/sahne.js';
import { modelYukle } from '../model3b/yukle.js';
import { dokuMB } from '../model3b/glb.js';
import { earthSunLat, ringOf, shapeOf, spinAxis, sunDir, sunLat, texFor } from './hesap.js';
import { KOSE, PARCA } from './yuzey.js';

const D2R = Math.PI / 180, TUR = 2 * Math.PI, ACI = Math.tan(14 * D2R), HIZ = 0.25, TUS = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0] };
const ISIK = [-0.733, 0.293, 0.611];                                         // ışığın istenen yönü: soldan, önden
const yol = (f) => (f.startsWith('/') ? f : `/tex/${f}`), kucuk = (f) => (f.startsWith('/') ? null : `/mini/${f.replace(/\.\w+$/, '.webp')}`);      // tam yol: uydu dokuları (/gok/tex/), küçüğü yok
const cevir = (eksen, a) => yerlestir(undefined, [...[0, 1, 2].map((i) => (i === eksen ? Math.sin(a / 2) : 0)), Math.cos(a / 2)]);

// Kürenin GPU'daki dokuları: { prog, D: { renk, dik, halka }, tam, MB, birak }. Kurulduktan sonra değişmez; aynı dokuları gösteren kutular paylaşır.
// GPU'ya sığmayan doku 1024 genişliğe küçültülüp yeniden denenir; tam doku gelmezse küçüğü (yedek) kullanılır
async function kur(c, iptal, kare, { renk, dik, halka, tam, yedek }) {
  const { g } = c, aniz = g.getExtension('EXT_texture_filter_anisotropic'), T = [], K = { tam, MB: 0, birak: () => T.forEach((t) => g.deleteTexture(t)) };
  const resim = (x, boy) => createImageBitmap(x, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(boy && { resizeWidth: boy, resizeHeight: Math.max(1, Math.round(boy * x.height / x.width)), resizeQuality: 'high' }) });
  const koy = (b, renkli) => {
    const t = g.createTexture(); g.getError(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    g.texImage2D(g.TEXTURE_2D, 0, renkli ? g.SRGB8_ALPHA8 : g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, b); g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    if (g.getError()) { g.deleteTexture(t); return null; } T.push(t); K.MB += dokuMB(b.width, b.height); return t;
  };
  const al = async (f, renkli) => {
    if (!f) return null; let b = await modelYukle(f, { iptal, cozucu: (buf) => resim(new Blob([buf])) });
    try {
      iptal.throwIfAborted(); let t = b.width <= c.azami && koy(b, renkli);
      if (!t && !g.isContextLost()) { const k = await resim(b, 1024); b.close(); b = k; iptal.throwIfAborted(); t = koy(b, renkli); }
      if (!t) throw new Error('GPU: doku'); if (f === halka) g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); else if (aniz) g.texParameteri(g.TEXTURE_2D, aniz.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
    } finally { b.close(); }
  };
  // hepsi bitmeden bırakılmaz: biri başarısızsa sonradan inen doku GPU'da kalırdı
  const L = await Promise.allSettled([al(renk, true), al(dik, false), al(halka, true), c.program('gezegen', kare, ['', KOSE, PARCA])]), kotu = L.find((x) => x.status === 'rejected');
  if (kotu) { K.birak(); if (!yedek || iptal.aborted || g.isContextLost()) throw kotu.reason; return kur(c, iptal, kare, { renk: yedek, halka, tam: false }); }
  const [r, n, h, prog] = L.map((x) => x.value); return Object.assign(K, { prog, D: { renk: r, dik: n, halka: h } });
}

export function gezegenKutusu(oge, { cisim = null, r = 1, gorunumler, halka = null, gunes = null, on = -90, egiklik = 0, ters = false, egimEnAz = -1.2, durum }) {
  const { eq, pol } = shapeOf(cisim, r), { tilt, spin } = spinAxis(egiklik, ters), T = tilt * D2R, eksen = [Math.sin(T), Math.cos(T), 0];
  // ışık: Güneş'in bugün dik geldiği enlem (veri yoksa ekvator); eksen çevresindeki yönü soldan. Sahne çerçevesinden eksen çerçevesine
  const S = sunDir(eksen, (cisim === 'earth' ? earthSunLat(Date.now()) : sunLat(gunes, Date.now())) ?? 0, ISIK), L = [S[0] * Math.cos(T) - S[1] * Math.sin(T), S[0] * Math.sin(T) + S[1] * Math.cos(T), S[2]];
  const yaw = Math.atan2(ISIK[0], ISIK[2]) - Math.atan2(S[0], S[2]), R = halka ? ringOf(r) : [0, 0], genis = halka ? 2.45 : 1.25; let i = 0, tam = !kucuk(gorunumler[0].tex), son = 0, donus = (-90 - on) * D2R - yaw;      // yaw: ışık hep sol önden
  const dosyalar = () => {
    const y = gorunumler[i], px = Math.max(oge.clientWidth, oge.clientHeight) * Math.min(2, devicePixelRatio || 1);
    return { renk: tam ? yol(texFor(y.tex, px, y.hi)) : kucuk(y.tex), dik: tam && y.normal ? yol(texFor(y.normal, px, y.hi)) : null, halka: halka && yol(halka), tam, yedek: tam && kucuk(y.tex) };
  };
  // önce küçük, sonra tam doku; yeni doku inene dek eskisi kalır, inmezse de; son istenen görünüm kazanır
  const goster = async (k, sira = [false, true]) => {
    const no = ++son; i = k;
    for (const t of sira) if (t || kucuk(gorunumler[i].tex)) { tam = t; await kutu.degis(); if (no !== son) return; }
  };
  const bildir = (ad) => { durum(ad); if (ad === 'ready' && !tam) goster(i, [true]); };
  const kutu = modelKutusu(oge, { yaw, durum: bildir, cizim: {
    get ad() { return JSON.stringify(['gezegen', dosyalar()]); }, surukle: { pitch: 0.25, k: 0.01, min: egimEnAz, max: 1.2, keys: TUS }, don: (dt) => { donus += dt * HIZ * spin; },
    kur: (c, iptal, kare) => kur(c, iptal, kare, dosyalar()),
    ciz(c, { D, tam: tamMi, prog: { P, u } }, w, h, B) {
      oge.dataset.full = +tamMi; const { g } = c, M = carp(carp(cevir(0, B.pitch), cevir(1, B.yaw)), cevir(2, -T)), sat = (k, x) => [M[k] * x, M[4 + k] * x, M[8 + k] * x], uz = genis / ACI * Math.max(1, h / w) * 1.08, yari = eq / Math.sqrt(uz * uz - eq * eq) / ACI;      // yari: kürenin görünen yarıçapı / yarım yükseklik
      c.alan(w, h); g.useProgram(P); g.disable(g.CULL_FACE); g.bindVertexArray(null);
      g.uniformMatrix3fv(u.uBakis, false, [...sat(0, ACI * w / h), ...sat(1, ACI), ...sat(2, 1)]); g.uniform3fv(u.uGoz, sat(2, uz)); g.uniform3fv(u.uGunes, L);
      g.uniform2f(u.uYari, eq, pol); g.uniform2fv(u.uHalka, R); g.uniform1f(u.uDonus, donus / TUR % 1); g.uniform1i(u.uKabartma, D.dik ? 1 : 0);
      [['uRenkD', D.renk], ['uHalkaD', D.halka], ['uDikD', D.dik]].forEach(([ad, d], k) => { g.uniform1i(u[ad], k); g.activeTexture(g.TEXTURE0 + k); g.bindTexture(g.TEXTURE_2D, d || c.beyaz); });
      g.uniform1i(u.uYansit, 3);
      // önce bütün kutuda yalnız halka, sonra kürenin dikdörtgeninde ikisi birden
      for (const kure of D.halka ? [0, 1] : [1]) { g.uniform1i(u.uKure, kure); g.uniform2f(u.uKutu, kure ? Math.min(1, yari * h / w + 4 / w) : 1, kure ? Math.min(1, yari + 4 / h) : 1); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
      g.activeTexture(g.TEXTURE0);
    },
  } });
  return { ...kutu, goster: (k) => { goster(k); } };
}
