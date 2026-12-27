// Sinematik gösterimin çekim listesi (cinema.js'ten ayrıldı): görev planındaki olaylardan (INS, TLI, SEP, MCC, LOI, DOI, SEP2, PDI, INDI) çekimler.
// Çekim: { id, dur (gerçek süre, s), T(P) → [[τ, benzetim zamanı], …], wmin/wmax (zaman hızı sınırı), wf(x, c) (durum güdümlü zaman hızı), until(x, c) + minT (erken bitiş),
//   rig ya da rigs [{ to, rig }] (cinerig.js), chapter/card (kartlar), shake, lines/osc/syn/beacon/tags (sahne bayrakları), dip (kararmayla başlar), closing (kapanış) }
//   P: olay anahtarı → benzetim zamanı (s); x: worker durumu; c: { tau, shotT, burnT, sinceLand }
import * as E from './engine.js';
import { LOC } from './i18n.js';
import { clamp, lerp, smooth, fmt } from './cinemath.js';
import { lightCam, limbCam } from './cinerig.js';

const { sub, dot, norm } = E;
export const isBurn = (x) => (x.thr || 0) > 0.01;
export const cekimBasi = (s, P) => s.T(P)[0][1];
// çekimin gerçek süresi: istenen zaman hızı sınırı aşılmasın diye (span: benzetim süresi) gerekirse uzar
export const etkinSure = (s, span) => Math.max(s.dur, span / ((s.wmax || 20000) * 0.85));

// kullanıcının uydusu: çekim başı, ayrılma, çekim sonu (yörüngeye girişten sonra, s)
export const SAT_T = { t0: 180, ayr: 215, son: 600 };

// ateşleme çekiminin zaman hızı: ateşlemeye (tAtes) kalan süreyle yavaşlar, ilk saniyeler (yavasS) yavas, sonra sonra(x)
const atesleme = (tAtes, enAz, enCok, yavasS, yavas, sonra) => (x, c) => {
  if (c.burnT < 0) return clamp((tAtes() - x.t) / 2.2, enAz, enCok);
  return c.burnT < yavasS ? yavas : sonra(x);
};

// ---------------------------------------------------------------- açılış ve park yörüngesi
// kalkış açılışı oynandıysa (ascent) LS19 kartı kalkışta gösterilmiştir: açılış çekimi yörüngeye girişin bölüm kartını taşır
const YORUNGEDE = { chapter: { short: 'Yörünge', title: 'YÖRÜNGEDE', sub: (c) => `Park yörüngesi · ${fmt(c.alt, 0)} km · ${fmt(norm(c.x.v), 2)} km/s`, at: 0.8, hold: 3.8 } };
const BASLIK = { card: { kind: 'open', at: 0.9, hold: 4.4, title: 'LS19', sub: "Dünya'dan Ay'a · gerçek efemeris · N-cisim fiziği" } };
const acilis = (P, ascent) => ({
  id: 'open', dur: 6.5, wmax: 80, T: () => [[0, P.INS], [1, P.INS + 180]],
  ...(ascent ? YORUNGEDE : BASLIK),
  rig: {
    type: 'wide', cam: (c, e) => limbCam(c.x, lerp(26000, 19500, e), lerp(1.12, 1.0, e)),
    tilt: (c, e, cam) => Math.asin(Math.min(0.99, E.R_E / cam.dist)) + 0.11, fov: 42,
  },
  beacon: true, noStrip: true, dip: false,
});
// kullanıcının uydusu (us = { ad }; usersat.js): araca bağlı görünür, SAT_T.ayr'da ayrılıp yörüngede süzülür; kamera uyduya bakar (araç arkada)
const uyduBirakma = (P, us) => {
  const u0 = P.INS + SAT_T.t0;
  return {
    id: 'sat-deploy', dur: 9, wmax: 120, T: () => [[0, u0], [0.3, P.INS + SAT_T.ayr + 25], [1, P.INS + SAT_T.son]],
    chapter: { short: 'Uydum', title: String(us.ad || 'Uydum').toLocaleUpperCase(LOC), user: !!us.ad, sub: (c) => `Yörüngeye bırakılıyor · ${fmt(c.alt, 0)} km`, at: 1.0, hold: 3.8 },
    rig: { type: 'sat', az: [-0.4, 0.35], el: [0.22, 0.08], k: [6.5, 3.2], min: [0.016, 0.009], fov: [36, 30] },
    dip: true,
  };
};
// geniş zaman atlaması, sonra araca yaklaşma
const park = (P, us) => [{
  id: 'park-wide', dur: 5.5, wmax: 5000,
  T: () => [[0, P.INS + (us ? SAT_T.son : 180)], [1, Math.max(P.INS + (us ? SAT_T.son + 220 : 400), P.TLI - 420)]],
  chapter: { short: 'Park', title: 'PARK YÖRÜNGESİ', sub: (c) => `Dünya çevresinde ${fmt(c.alt, 0)} km irtifada`, at: 0.2, hold: 3.6 },
  rig: { type: 'wide', cam: (c, e) => lightCam(c.x, lerp(17500, 13800, e), 0.85, 0.35, lerp(-0.35, 0.45, e), lerp(0.2, 0.05, e)), fov: 42 },
  lines: true, osc: true, beacon: true, dip: true,
}, {
  id: 'park-close', dur: 5.5, wmax: 400, T: () => [[0, P.TLI - 420], [0.62, P.TLI - 70], [1, P.TLI - 7]],
  rig: { type: 'lvlh', az: [2.35, 3.05], el: [0.24, 0.13], dist: [0.075, 0.048], fov: [34, 30], look: 'mid' },
  dip: true,
}];

// ---------------------------------------------------------------- TLI: ateşleme (motor yakın planı) → yakış. Yakış süresi tasarıma bağlı: zaman hızı yakış durumundan (itki, geçen süre) gelir, çekim yakış bitince kapanır
const tli = (P, yakisS) => [{
  id: 'tli-ignite', dur: 7, wmax: 60, T: () => [[0, P.TLI - 7], [1, P.TLI + 40]],
  wf: atesleme(() => P.TLI, 1, 20, 2.2, 1, () => 5), until: (x, c) => c.burnT > 4.2, minT: 3, shake: 0.7,
  chapter: { short: 'TLI', title: "AY'A TRANSFER YAKIŞI", sub: (c) => `TLI · ${fmt(norm(c.x.v), 2)} km/s'den hızlanıyor`, at: 1.0, hold: 3.8 },
  rig: { type: 'body', ref: 'engine', eye: [[7, -3.5, -17], [12, -2, -24]], tgt: [[0, 0, 4], [0, 0, 2]], fov: [30, 36], up: 'body' },
}, {
  id: 'tli-burn', dur: 9, wmax: 90, T: () => [[0, P.TLI + 40], [1, P.TLI + yakisS]],
  wf: (x) => (isBurn(x) ? 28 : 4), until: (x, c) => c.burnT >= 0 && !isBurn(x), minT: 3, shake: 0.5,
  rig: { type: 'lvlh', az: [2.55, 3.55], el: [0.18, 0.34], dist: [0.055, 0.075], fov: [30, 36], look: 'mid' },
}];

// ---------------------------------------------------------------- kademe ayrılması ve Ay'a yolculuk
// ayrılma, sonra kademenin CCAM'i (SEP + 100…370 s: dönüş, hidrazin itişi; alt yazılar) — kamera geri çekilir, iniş aracı ve uzaklaşan kademe birlikte
const ayrilma = (P, tliYakisS) => ({
  id: 'sep', dur: 12, wmax: 5000,
  T: () => [[0, Math.max(P.TLI + (tliYakisS + 40), P.SEP - 2400)], [0.32, P.SEP - 50], [0.43, P.SEP - 3], [0.68, P.SEP + 32], [1, P.SEP + 400]],
  chapter: { short: 'Ayrılma', title: 'KADEME AYRILMASI', sub: 'TLI kademesi atılır', at: 4.6, hold: 3.4 }, flashOnSep: true,
  rigs: [
    { to: 0.32, rig: { type: 'ots', body: 'E', dist: [70, 95], side: [34, 22], lift: [14, 18], aim: 0.06, fov: [32, 36], look: 'mid' } },
    { to: 0.68, rig: { type: 'lvlh', az: [1.15, 1.95], el: [0.1, 0.2], dist: [0.07, 0.095], fov: [34, 38], look: -7 } },
    { to: 1, rig: { type: 'lvlh', az: [1.95, 2.45], el: [0.2, 0.32], dist: [0.095, 0.32], fov: [38, 34], look: -7 } },
  ],
});
// yolculuğun dört çekimi; sınırlar liste kurulurken belirlenir (LOI anı sonradan kesinleşse de değişmez)
function yolculuk(P) {
  const bas = P.SEP + 400, son = (P.LOI != null ? P.LOI : P.SEP + 300000) - 1200, span = Math.max(4000, son - bas);
  const a = Math.min(span * 0.18, 90000), b = Math.min(span * 0.12, 40000), orta = bas + a + (son - b - bas - a) * 0.5;
  return [{                                                                         // yakın takip: araç ön planda büyük, Dünya arkada küçülür
    id: 'coast-a', dur: 4.5, wmax: 30000, T: () => [[0, bas], [1, bas + a]],
    chapter: { short: 'Yolculuk', title: "AY'A YOLCULUK", sub: (c) => `Dünya'dan ${fmt(c.alt, 0)} km uzakta`, at: 0.3, hold: 3.4 },
    rig: { type: 'ots', body: 'E', dist: [30, 44], side: [13, 19], lift: [5, 8], aim: 0.04, fov: [40, 44], look: 'mid' },
    dip: true,
  }, {                                                                              // Ay'la dönen çerçeve, yörünge düzlemine yukarıdan: Dünya solda, Ay sağda, gidiş yolu S biçiminde
    id: 'coast-b', dur: 5, wmax: 40000, T: () => [[0, bas + a], [1, orta]],
    rig: { type: 'wide', cam: { mode: 'SYSTEM', az: [-1.75, -1.55], el: [0.8, 0.62], dist: [620000, 540000] }, fov: 40, yaw: -0.17 },
    lines: true, syn: true, tags: true, beacon: true, dip: true,
  }, {                                                                              // aracın arkasından hedefe: Ay önde büyür (yakın plan; iz çizgisi aracın içinden geçmesin diye yok)
    id: 'coast-b2', dur: 5.5, wmax: 40000, T: () => [[0, orta], [1, son - b]],
    rig: { type: 'sunChase', body: 'M', sun: 1.1, az: [-0.25, 0.2], dist: [36, 27], aim: 0.12, fov: [42, 38], look: 'mid' },
    dip: true,
  }, {
    id: 'coast-c', dur: 4.5, wmax: 20000, T: () => [[0, son - b], [1, son]],
    rig: { type: 'wide', cam: (c, e) => ({ mode: 'MOON', az: lerp(0.9, 1.5, e), el: 0.32, dist: lerp(90000, 9000, smooth(e)) }), fov: 40 },
    lines: true, beacon: true, dip: false,
  }];
}

// ---------------------------------------------------------------- LOI ve Ay yörüngesi
const loi = (P, yakisS) => [{
  id: 'loi-approach', dur: 4.5, wmax: 800, T: () => [[0, P.LOI - 1200], [1, P.LOI - 15]],
  rig: { type: 'ots', body: 'M', dist: [80, 70], side: [-36, -28], lift: [10, 6], aim: 0.08, fov: [34, 38], look: 'mid' },
  dip: true,
}, {
  id: 'loi-burn', dur: 9, wmax: 90, T: () => [[0, P.LOI - 15], [1, P.LOI + yakisS]],
  wf: atesleme(() => P.LOI, 1.5, 40, 2.5, 1, () => 18), until: (x, c) => c.burnT >= 2.5 && !isBurn(x), minT: 3, shake: 0.5,
  chapter: { short: 'LOI', title: 'AY YÖRÜNGESİNE GİRİŞ', sub: (c) => `LOI · Ay'a göre ${fmt(c.vrel * 1000, 0)} m/s`, at: 0.8, hold: 3.6 },
  rigs: [
    { to: 0.3, rig: { type: 'body', ref: 'engine', eye: [[9, -3.5, -12], [11, -2.5, -16]], tgt: [[0, 0, 4], [0, 0, 3]], fov: [32, 36], up: 'body' } },
    { to: 1, rig: { type: 'lvlh', az: [2.6, 3.7], el: [0.2, 0.3], dist: [0.05, 0.07], fov: [32, 36], look: 'mid' } },
  ],
}];
// Ay yörüngesi çekiminin en geç biteceği an: ayrılmanın ya da motorlu inişin öncesi (ikisi de yoksa undefined)
export function ayYorungesiSonu(P) {
  if (P.SEP2 != null) return P.SEP2 - 110;
  return P.PDI != null ? P.PDI - 400 : undefined;
}
// zaman atlaması: en çok ~2,7 tur gösterilir; kalanı sonraki çekimin başında kararma altında geçilir
function ayYorungesi(P, loiYakisS) {
  const t0 = P.LOI + (loiYakisS + 40), t1 = Math.min(ayYorungesiSonu(P) ?? t0 + 12000, t0 + 18000);
  return {
    id: 'llo', dur: 8, wmax: 2600, T: () => [[0, t0], [1, Math.max(t0 + 600, t1)]],
    chapter: { short: 'Ay yörüngesi', title: 'AY YÖRÜNGESİ', sub: (c) => `Ay çevresinde ${fmt(c.alt, 0)} km irtifada`, at: 0.25, hold: 3.4 },
    rig: {                                                                          // Güneş'in aydınlattığı yüz (gece yüzü değil); Ay kadrajın sağında (kart solda)
      type: 'wide', fov: 42, yaw: [0.34, 0.24],
      cam: (c, e) => lightCam(c.x, lerp(6400, 4300, e), 0.9, 0.3, lerp(0.95, 0.45, e), lerp(0.32, 0.2, e), 'MOON', E.moonPos(c.x.t)),
    },
    lines: true, osc: true, beacon: true, dip: true,
  };
}
const inisKademesi = (P) => ({
  id: 'sep2', dur: 7.5, wmax: 400, T: () => [[0, P.SEP2 - 110], [0.35, P.SEP2 - 6], [0.45, P.SEP2], [1, P.SEP2 + 70]],
  chapter: { short: 'Kademe', title: 'İNİŞ KADEMESİ AYRILIR', sub: 'Ay yörünge kademesi geride kalır', at: 0.9, hold: 3.6 }, flashOnSep: true,
  rig: { type: 'lvlh', az: [1.5, 2.3], el: [0.12, 0.2], dist: [0.05, 0.04], fov: [30, 28], look: 'mid' },
  dip: true,
});

// ---------------------------------------------------------------- motorlu iniş: zaman hızı irtifaya göre (planın tahmini temas anı gerçekten saparken de doğru yavaşlar); çekimler irtifa/evre koşullarıyla biter
const irtifa = (x) => (x.local ? x.local.p[2] : Infinity);
// irtifa (km) → hedef zaman hızı: log-doğrusal ara değerleme; son metrelerde yavaş çekim
const INIS_HIZI = [[12, 60], [4, 40], [1.6, 22], [0.6, 12], [0.25, 8], [0.08, 5.5], [0.025, 3.2], [0.008, 1.7], [0, 1.0]];
function inisHizi(x) {
  const a = Math.max(0, irtifa(x));
  if (!(a <= INIS_HIZI[0][0])) return INIS_HIZI[0][1];                              // yüksekte ya da yerel veri yokken
  let i = 1;
  while (a < INIS_HIZI[i][0]) i++;
  const [a0, w0] = INIS_HIZI[i - 1], [a1, w1] = INIS_HIZI[i], k = (a0 - a) / Math.max(1e-9, a0 - a1);
  return Math.exp(lerp(Math.log(w0), Math.log(w1), k));
}
const inis = (P, gudum) => [{
  id: 'pdi', dur: 10, wmax: 70, T: () => [[0, P.PDI - 14], [0.14, P.PDI], [1, P.PDI + 240]],
  wf: atesleme(() => P.PDI + 16, 1.5, 40, 2.4, 1.2, inisHizi), until: (x) => irtifa(x) < 1.3 && x.t > P.PDI + 60, minT: 4, shake: 0.35,
  chapter: { short: 'İniş', title: 'MOTORLU İNİŞ', sub: gudum, at: 1.0, hold: 3.6 },
  rigs: [
    { to: 0.2, rig: { type: 'body', ref: 'engine', eye: [[6, -2.5, -5], [7, -1.5, -8]], tgt: [[0, 0, 1.5], [0, 0, 1]], fov: [28, 32], up: 'body' } },
    { to: 1, rig: { type: 'lvlh', az: [2.1, 2.45], el: [0.12, 0.08], dist: [0.055, 0.04], fov: [34, 30], look: 'mid' } },
  ],
  dip: true,
}, {
  id: 'approach', dur: 8, wmax: 40, T: () => [[0, P.PDI + 200], [1, P.INDI]], wf: inisHizi, until: (x) => irtifa(x) < 0.034, minT: 3, shake: 0.3,
  rig: { type: 'lvlh', az: [2.9, 2.3], el: [0.05, 0.13], dist: [0.04, 0.032], fov: [32, 28], look: 'mid' },
}, {                                                                                // alçak, yakın yer kamerası inen aracı izler: temasta araç kadrajın ortasında ve büyük
  id: 'touchdown', dur: 14, wmin: 0.3, wmax: 20, T: () => [[0, P.INDI - 30], [1, P.INDI + 10]], wf: inisHizi,
  until: (x, c) => (x.phase === 'INDI' || x.done) && c.sinceLand > 4.5, minT: 4, shake: 0.25,
  chapter: { short: 'Temas', title: 'TEMAS', sub: (c) => c.touch, at: 'land', hold: 3.8 },
  rig: { type: 'ground', x: [-22, -19], y: [60, 54], h: [1.3, 1.15], frame: [10, 7], fovMin: 6, fovMax: 46, aimUp: [-0.8, -1.3] },
}, {                                                                                // yüzey evresi (temastan +7 s motor emniyeti, +18 s duruş raporu, +45 s tank tahliyesi, +89 s kalış kararı; alt yazılar) — ~×7
  id: 'outro', dur: 17, wmin: 1, wmax: 9, T: () => [[0, P.INDI + 5], [0.2, P.INDI + 10], [1, P.INDI + 96]], closing: true,
  rig: { type: 'lvlh', az: [-2.5, -1.7], el: [0.1, 0.3], dist: [0.03, 0.075], fov: [34, 30], look: -1.2, yaw: [0.2, 0.26] },
}];

// opts: { ascent (kalkış açılışı oynanır), userSat ({ ad }), landing ('zem' | 'opt'), tliBurn, loiBurn (yakış süreleri, s) }
export function buildShots(P, opts = {}) {
  const has = (k) => P[k] != null, tliBurn = opts.tliBurn || 275, loiBurn = opts.loiBurn || 170, us = opts.userSat;
  const S = [acilis(P, opts.ascent)];
  if (us) S.push(uyduBirakma(P, us));
  if (has('TLI')) S.push(...park(P, us), ...tli(P, tliBurn));
  if (has('SEP')) S.push(ayrilma(P, tliBurn), ...yolculuk(P));
  if (has('LOI')) S.push(...loi(P, loiBurn), ayYorungesi(P, loiBurn));
  if (has('SEP2')) S.push(inisKademesi(P));
  if (has('PDI') && has('INDI')) S.push(...inis(P, opts.landing === 'zem' ? 'ZEM/ZEV güdümü' : 'Yakıt-optimal güdüm'));
  return S;
}

// alçalan aracın Ay merkezinden R (km) uzaklığa inmesine kalan süre (s), iki cisim yayı; yay oraya inmiyorsa null
export function inisAni(x, R) {
  const r = sub(x.r, E.moonPos(x.t)), v = sub(x.v, E.moonVel(x.t)), rn = norm(r), { a, e, rp, ra } = E.elements(r, v, E.MU_M);
  if (!(e < 1 && e > 1e-6) || R < rp || R > ra || rn < R) return null;
  const disAnomali = (q) => Math.acos(clamp((1 - q / a) / e, -1, 1)), kepler = (u) => u - e * Math.sin(u);
  const simdi = dot(r, v) < 0 ? -disAnomali(rn) : disAnomali(rn) - 2 * Math.PI;      // alçalıyorsa enöteden sonra, yükseliyorsa bir sonraki alçalış
  return (kepler(-disAnomali(R)) - kepler(simdi)) / Math.sqrt(E.MU_M / a ** 3);
}
