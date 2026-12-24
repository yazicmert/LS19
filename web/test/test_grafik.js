// Bütün 2B grafikler kayıt tutan sahte tuvale çizdirilir (tuval_kayit.js) ve çizilen şey geri okunur (Node 20+): cd web && node test/test_grafik.js
//  1) her grafik, dar ve geniş panelde, iki dilde, sıradan ve uç verilerle: sonlu olmayan sayı, taşan / çakışan / küçük / soluk yazı ve yanlış çözünürlük yok
//  2) doğruluk: çizilen noktalar verinin kendisidir (eksen etiketlerinden kurulan ölçekle geri okunur); boşlukta uydurma çizgi yok
import fs from 'fs';
import { register } from 'node:module';
import { sahteSayfa } from './sahte_dom.js';
import { tuval, kusurlar } from './tuval_kayit.js';
import { sahneler } from './grafik_sahneleri.js';
register('./importmap_loader.mjs', import.meta.url);
let fail = 0;
const check = (n, ok, d = '') => { if (!ok) fail++; console.log(`${ok ? '✓' : '✗ HATA'} ${n}${d ? ' — ' + d : ''}`); };
sahteSayfa();
const css = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8'), degisken = (k) => (new RegExp(`${k}:\\s*([^;]+);`).exec(css) || [])[1];
globalThis.getComputedStyle = () => ({ getPropertyValue: (k) => degisken(k) || '' });
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
const I18 = await import('../js/i18n.js'), EN = (await import('../js/i18n/en.js')).default;
const { LineChart } = await import('../js/linechart.js'), { AyMC } = await import('../js/aymc.js'), { ControlPanel } = await import('../js/controlpanel.js');
const { DeflectUI } = await import('../js/deflectui.js'), { ImpactUI } = await import('../js/impactui.js'), { LagrangeUI } = await import('../js/lagrangeui.js'), { SkyUI } = await import('../js/skyui.js');
const G = await import('../js/lagrange.js');

const CIZIM = sahneler({ LineChart, AyMC, ControlPanel, DeflectUI, ImpactUI, LagrangeUI, SkyUI, G });

// ---------------------------------------------------------------- 1) görünüş
const YAZI = { tr: new Set(), en: new Set() };
for (const dil of ['tr', 'en']) {
  I18.useDictionary(dil === 'en' ? EN : null);
  for (const [ad, H0, D] of CIZIM) {
    const bul = new Map();
    for (const W of ad === 'geçişin gökyüzü yolu' ? [200, 236] : [264, 340, 560]) for (const dpr of [1, 2.625]) for (const [durum, ciz] of Object.entries(D)) {
      const H = H0 || W, cv = tuval(W, H, { dpr, cevir: I18.translateText }); let k;
      try { ciz(cv); k = kusurlar(cv, W, H).filter((q) => cv.kayit.olcek || !q.startsWith('çöz')); } catch (e) { k = ['hata: ' + (e.stack || e).split('\n').slice(0, 2).join(' ')]; }
      for (const z of cv.kayit.yazi) YAZI[dil].add(z.t);
      for (const q of k) { const s = `[${durum}] ${q}`; if (!bul.has(s)) bul.set(s, `${W}px`); }
    }
    check(`${ad} (${dil}): yazılar tuvalde, okunur, üst üste değil; sayılar sonlu`, !bul.size, [...bul].slice(0, process.env.HEPSI ? 99 : 4).map(([s, w]) => `${w} ${s}`).join(process.env.HEPSI ? '\n     ' : ' | ') + (bul.size > 4 ? ` … ${bul.size}` : ''));
  }
}
I18.useDictionary(null);
{ const ayni = [...YAZI.en].filter((s) => YAZI.tr.has(s) && /\p{L}{4,}/u.test(s) && !/^nominal$/.test(s)); check('İngilizcede çevrilmemiş grafik yazısı yok', !ayni.length, ayni.slice(0, 5).join(' | ')); }

// ---------------------------------------------------------------- 2) doğruluk: ölçek yalnız yazılan eksen etiketlerinden kurulur, çizilen noktalar veriyle karşılaştırılır
const { document } = globalThis, sayi = (t) => { const m = /^−?[\d.,]+/.exec(t); return m ? +m[0].replace(/\./g, '').replace(',', '.') : NaN; };
const olcek = (Y, yon, log) => { const p = Y.map((z) => [log ? Math.log10(sayi(z.t)) : sayi(z.t), yon === 'x' ? (z.x0 + z.x1) / 2 : z.y1 - 0.05 * z.px - 4]).filter((q) => Number.isFinite(q[0])), [a, b] = [p[0], p[p.length - (yon === 'x' ? 2 : 1)]]; return (px) => a[0] + ((px - a[1]) / (b[1] - a[1])) * (b[0] - a[0]); };
{
  const n = 3000, x = Array.from({ length: n }, (_, i) => (96 * i) / (n - 1)), y = x.map((t, i) => (i === 1234 ? 9e4 : 200 + 150 * Math.sin(t))), cv = tuval(400, 170, { dpr: 2 }), c = new LineChart(cv, 'İrtifa', 'km', true);
  c.set(x, y); c.draw();
  const K = cv.kayit, yf = olcek(K.yazi.filter((z) => z.x1 < 70 && /^[\d.,]+$/.test(z.t)), 'y', true), xf = olcek(K.yazi.filter((z) => / sa$/.test(z.t)), 'x'), P = K.yol.filter((q) => q.tur === 'cizgi' && q.kalin === 2).flatMap((q) => q.p);
  let ey = 0; for (const [px, py] of P) { const t = xf(px), k = Math.round((t / 96) * (n - 1)); let en = Infinity; for (let i = Math.max(0, k - 12); i <= Math.min(n - 1, k + 12); i++) en = Math.min(en, Math.abs(Math.log10(y[i]) - yf(py))); ey = Math.max(ey, en); }
  check('görev grafiği: çizilen her nokta verinin bir örneğidir (eksen etiketleriyle geri okunur)', ey < 0.02, `${P.length} nokta, en büyük fark ${ey.toFixed(4)} onluk`);
  check('görev grafiği: piksel sütunu başına en çok 4 nokta; tek örneklik doruk kaybolmaz', P.length <= 4 * 400 && P.some(([, py]) => Math.abs(yf(py) - Math.log10(9e4)) < 0.02), `${n} örnek → ${P.length} nokta`);
  y[1500] = NaN; c.set([...x], y); c._sig = null; c.draw(); const Q = K.yol.filter((q) => q.tur === 'cizgi' && q.kalin === 2)[0].p;
  check('görev grafiği: örnek olmayan yerde çizgi kesilir', Q.filter((p) => p.bas).length === 2);
  // imleç: en yakın örnek ve değeri
  c.set([0, 1, 10], [5, 50, 500]); c._sig = null; c.draw(); const X2 = K.yol.filter((q) => q.kalin === 2)[0].p.map((p) => p[0]); c.hover = X2[2] - 20; c.draw();
  check('görev grafiği: imleç en yakın örneğin değerini gösterir', K.yazi.some((z) => z.t === '500 km') && K.yazi.some((z) => z.t === 'T+10,00 sa'), K.yazi.slice(-2).map((z) => z.t).join(' · '));
  cv.clientHeight = 260; c.draw(); check('görev grafiği: yalnız yükseklik değişince de tuval yeniden boyutlanır', cv.height === 520 && cv.width === 800, `${cv.width}×${cv.height}`);
}
{
  const cv = tuval(400, 170), sweep = Array.from({ length: 80 }, (_, i) => ({ lead: 10 ** (0.2 + 0.042 * i), shift: i === 40 ? 0 : 10 ** (0.5 + 0.05 * i) }));
  document.querySelector = (s) => (s === '#dfSweep' ? cv : null); Object.assign(Object.create(DeflectUI.prototype), { lastP: { method: 'kinetic' }, result: { dvMps: 0.01, leadDays: 100, dXi: 3, dZeta: 40, b0: { bE: 9000 }, sweep } }).drawSweep();
  const us = { '⁴': 4, '⁵': 5, '⁶': 6 }, E = cv.kayit.yazi.filter((z) => / km$/.test(z.t) && z.x0 < 5).map((z) => [/^10[⁴⁵⁶]/.test(z.t) ? us[z.t[2]] : Math.log10(sayi(z.t)), z.y1 - 0.55 - 4]), A = E[0], B = E[E.length - 1], f = (py) => A[0] + ((py - A[1]) / (B[1] - A[1])) * (B[0] - A[0]);
  const L = cv.kayit.yol.find((q) => q.renk === '#ffb36b'), S = sweep.filter((q) => q.shift > 0), e = Math.max(...L.p.map((p, i) => Math.abs(f(p[1]) - Math.log10(S[i].shift))));
  check('saptırma süresi eğrisi: noktalar eksen etiketlerine göre verinin kendisi; sıfır kaymada çizgi kesilir', L.p.length === 79 && e < 0.01 && L.p.filter((p) => p.bas).length === 2, `79 nokta, en büyük fark ${e.toFixed(4)} onluk`);
}
{
  const cv = tuval(340, 120), eksen = Array.from({ length: 60 }, (_, i) => 7 * i), ser = eksen.map((_, i) => (i > 20 && i < 45 ? null : 6928 - 0.3 * i)); Object.create(ImpactUI.prototype).drawHist(cv, ser, { slopeKmDay: -0.3 / 7, segDays: 98 }, { eksen, adimGun: 7, t0Gun: 20000 });
  const K = cv.kayit, V = K.yol.find((q) => q.renk === '#ffd166' && q.tur === 'cizgi'), M = K.yol.find((q) => q.renk === '#5ee7ff'), xs = V.p.map((p) => p[0]), W = Math.max(...xs) - Math.min(...xs);
  check('geçmiş yörünge: 25 haftalık boşluk çizgiyle doldurulmaz', V.p.filter((p) => p.bas).length === 2 && V.p.length === 36);
  check('geçmiş yörünge: eğim çizgisi yalnız hesaplandığı son 98 günü kaplar ve veriyle çakışır', Math.abs((M.p[1][0] - M.p[0][0]) / W - 98 / 413) < 0.01 && Math.abs(M.p[1][1] - V.p[35][1]) < 0.5, `${(((M.p[1][0] - M.p[0][0]) / W) * 413).toFixed(0)} gün`);
}
{
  const cv = tuval(236, 236), t0 = Date.UTC(2026, 0, 5, 18), path = Array.from({ length: 61 }, (_, i) => ({ ms: t0 + 1e4 * i, az: (300 + 2 * i) % 360, el: 50 * Math.sin((Math.PI * i) / 60), vis: i > 20 && i < 40, sunlit: i < 40 }));
  Object.assign(Object.create(SkyUI.prototype), { tracker: { observer: { tz: 'UTC' } } }).drawSky({ visible: true, path, rise: { ms: t0 }, set: { ms: t0 + 6e5 }, max: { ms: t0 + 3e5, el: 50 } }, cv);
  const P = cv.kayit.yol.filter((q) => q.kalin >= 1.75).flatMap((q) => q.p.slice(q === cv.kayit.yol.find((w) => w.kalin >= 1.75) ? 0 : 1)), R = 100;
  let e = 0; P.forEach(([x, y], i) => { const dx = x - 118, dy = 118 - y, el = 90 - (90 * Math.hypot(dx, dy)) / R, az = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360, da = Math.abs(((az - path[i].az + 540) % 360) - 180); e = Math.max(e, Math.abs(el - path[i].el), da * Math.cos((path[i].el * Math.PI) / 180)); });
  check('gökyüzü çizimi: yol noktaları verilen azimut ve yüksekliktedir (kuzey yukarı, doğu sağda)', P.length === 61 && e < 1e-6, `61 nokta, en büyük fark ${e.toExponential(1)}°`);
  check('gökyüzü çizimi: gölge, gündüz ve görünür kısım yalnız renkle ayrılmaz (gölge noktalı, görünür kalın)', new Set(cv.kayit.yol.filter((q) => q.kalin >= 1.75).map((q) => `${q.kalin}${q.kesik}`)).size === 3);
}
{
  const cv = tuval(340, 170), oge = {}; document.querySelector = (s) => (s === '#mcScatter' ? cv : (oge[s] ||= { hidden: false, textContent: '' }));
  const ok = Array.from({ length: 10 }, (_, i) => ({ ok: true, pos: [i, -i], vh: 0.1 * i, vz: -0.5 })), kotu = { ok: false, pos: [5000, 0], vh: 300, vz: -1600 };
  Object.assign(Object.create(AyMC.prototype), { runs: [...ok, kotu], opts: {} }).draw(); const K = cv.kayit, N = K.yol.filter((q) => q.tur === 'dolgu').map((q) => q.p[0]), X = K.yol.filter((q) => q.renk === '#f87171' && q.kalin === 2);
  check('dağılım denemesi: tek çakılma ölçeği ezmez; kenarda çarpıyla çizilir ve ölçek dışında olduğu yazılır', X.length === 2 && /^1 uçuş/.test(oge['#mcDis'].textContent) && Math.max(...N.slice(0, 10).map((p) => p[0])) - Math.min(...N.slice(0, 10).map((p) => p[0])) > 20, `başarılı inişler ${(Math.max(...N.slice(0, 10).map((p) => p[0])) - Math.min(...N.slice(0, 10).map((p) => p[0]))).toFixed(0)} px'e yayılır`);
}

console.log(fail ? `\n${fail} HATA` : '\nTÜM KONTROLLER GEÇTİ');
process.exit(fail ? 1 : 0);
