// Kayıt tutan sahte 2B tuval: grafikler Node'da çizdirilir, çizilen her yazı ve yol CSS pikseliyle geri okunur (test_grafik.js).
// Yazı genişliği yaklaşıktır (karakter sınıfına göre, gerçek yazı tipinden biraz geniş): taşma ve çakışma sınaması güvenli yanda kalır.
import { El } from './sahte_dom.js';
const GEN = (c) => (/[.,:;'|!ilıIİ·()[\]]/.test(c) ? 0.31 : c === ' ' ? 0.28 : /[mwMW%@—]/.test(c) ? 0.86 : /[A-ZÇĞÖŞÜ0-9←→↑↓≈±−+×/]/.test(c) ? 0.62 : 0.55);
export const yaziGenisligi = (t, font) => { const px = +(/([\d.]+)px/.exec(font) || [0, 10])[1]; return /mono/i.test(font) ? 0.6 * px * [...String(t)].length : px * [...String(t)].reduce((s, c) => s + GEN(c), 0); };

export function tuval(W, H, { dpr = 1, W0 = W, cevir = (t) => t } = {}) {
  const cv = new El('canvas'), K = { yazi: [], yol: [], kotu: [], ekran: [] };
  cv.clientWidth = W0; cv.clientHeight = H; cv.width = 300; cv.height = 150; cv.kayit = K; globalThis.devicePixelRatio = dpr;
  let S = { font: '10px sans-serif', fillStyle: '#000000', strokeStyle: '#000000', textAlign: 'start', lineWidth: 1, globalAlpha: 1, kes: null, kesik: false }, yig = [], P = [];
  const say = (ad, a) => { if (a.some((x) => typeof x === 'number' && !Number.isFinite(x))) K.kotu.push(`${ad}(${a.join(', ')})`); };
  const nokta = (x, y) => { P.push([x, y]); };
  const kapat = (tur) => { if (P.length) K.yol.push({ tur, p: P.slice(), renk: tur === 'dolgu' ? S.fillStyle : S.strokeStyle, kes: S.kes, kesik: S.kesik, kalin: S.lineWidth }); };
  const kutu = (tur) => (x, y, w, h) => { say(tur, [x, y, w, h]); K.yol.push({ tur, p: [[x, y], [x + w, y + h]], renk: tur === 'dolgu' ? S.fillStyle : S.strokeStyle, kes: S.kes, kutu: true }); };
  const F = {
    save() { yig.push({ ...S }); }, restore() { S = yig.pop() || S; }, setTransform(...a) { say('setTransform', a); K.olcek = a[0]; }, setLineDash(d) { S.kesik = d.length > 0; },
    beginPath() { P = []; }, closePath() {}, clearRect() { K.yazi.length = K.yol.length = 0; },
    moveTo(x, y) { say('moveTo', [x, y]); nokta(x, y); P[P.length - 1].bas = true; }, lineTo(x, y) { say('lineTo', [x, y]); nokta(x, y); },
    arc(x, y, r, ...q) { say('arc', [x, y, r, ...q]); if (r < 0) K.kotu.push(`arc r=${r}`); P.push(Object.assign([x, y], { r, bas: true })); }, ellipse(x, y, a, b, ...q) { say('ellipse', [x, y, a, b, ...q]); if (a < 0 || b < 0) K.kotu.push('ellipse r<0'); P.push(Object.assign([x, y], { r: Math.max(a, b), bas: true })); },
    rect(x, y, w, h) { say('rect', [x, y, w, h]); P.push(Object.assign([x, y], { bas: true, w, h })); },
    clip() { const q = P[P.length - 1]; S.kes = q && q.w != null ? [q[0], q[1], q[0] + q.w, q[1] + q.h] : S.kes; }, fill() { kapat('dolgu'); }, stroke() { kapat('cizgi'); }, fillRect: kutu('dolgu'), strokeRect: kutu('cizgi'),
    measureText: (t) => ({ width: yaziGenisligi(cevir(t), S.font) }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    fillText(t, x, y) { t = cevir(String(t)); say(`fillText "${t}"`, [x, y]); if (/NaN|undefined|Infinity|null/.test(t)) K.kotu.push(`yazı "${t}"`);
      const w = yaziGenisligi(t, S.font), px = +(/([\d.]+)px/.exec(S.font) || [0, 10])[1], sol = S.textAlign === 'center' ? x - w / 2 : S.textAlign === 'right' || S.textAlign === 'end' ? x - w : x;
      K.yazi.push({ t: String(t), x0: sol, x1: sol + w, y0: y - 0.72 * px, y1: y + 0.05 * px, px, renk: S.fillStyle, kes: S.kes }); },
  };
  cv.getContext = () => cv.g || (cv.g = new Proxy(F, { get: (_, k) => (k in F ? F[k] : k in S ? S[k] : () => {}), set: (_, k, v) => { S[k] = v; return true; } }));
  return cv;
}

// renk karşıtlığı (WCAG): rgba yarı saydamsa zemine karıştırılır
export const renk = (s) => { let m = /^#([0-9a-f]{6})$/i.exec(s); if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)); m = /^rgba?\(([^)]+)\)/.exec(s); if (!m) return null; return m[1].split(/[ ,/]+/).filter(Boolean).map(Number); };
const L = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const karsitlik = (on, zemin) => { let a = renk(on); const b = renk(zemin); if (!a) return NaN; const k = a[3] ?? 1; a = [0, 1, 2].map((i) => a[i] * k + b[i] * (1 - k)); const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// bir çizimin kusurları: sonlu olmayan sayı, tuvalden taşan yazı, birbirini örten yazılar, küçük ya da soluk yazı, yanlış çözünürlük
export function kusurlar(cv, W, H, { zemin = '#101219', enKucuk = 10, karsit = 4.5 } = {}) {
  const K = cv.kayit, { devicePixelRatio } = globalThis, out = K.kotu.map((k) => 'sonsuz/NaN: ' + k);
  const kes = (z) => (z.kes ? { ...z, x0: Math.max(z.x0, z.kes[0]), x1: Math.min(z.x1, z.kes[2]) } : z), Y = K.yazi.map(kes).filter((z) => z.x1 > z.x0);
  if (Math.abs(cv.width - W * devicePixelRatio) > 1 || Math.abs(cv.height - H * devicePixelRatio) > 1) out.push(`çözünürlük ${cv.width}×${cv.height}, beklenen ${W * devicePixelRatio}×${H * devicePixelRatio}`);
  for (const z of Y) {
    if (z.x0 < -0.5 || z.x1 > W + 0.5 || z.y0 < -0.5 || z.y1 > H + 0.5) out.push(`taşan yazı "${z.t}" x ${z.x0.toFixed(0)}…${z.x1.toFixed(0)} / ${W}, y ${z.y0.toFixed(0)}…${z.y1.toFixed(0)} / ${H}`);
    if (z.px < enKucuk) out.push(`küçük yazı ${z.px}px "${z.t}"`);
    const k = karsitlik(z.renk, zemin); if (!(k >= karsit)) out.push(`soluk yazı ${k.toFixed(1)}:1 "${z.t}" (${z.renk})`);
  }
  for (let i = 0; i < Y.length; i++) for (let j = i + 1; j < Y.length; j++) { const a = Y[i], b = Y[j], ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (ox > 1.5 && oy > 1.5) out.push(`çakışan yazı "${a.t}" ile "${b.t}"`); }
  return out;
}
