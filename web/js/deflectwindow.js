// Saptırma iş parçacığının fırlatma penceresi isteği (porkchop; deflectwork.js): önleme görevinin kalkış × uçuş süresi örgüsü (intercept.js), ortak adımlı (varış = kalkış + süre aynı örgüde).
import { DAY, matInv6, matMul6 } from './deflect.js';
import { S23, araDuyarlilik } from './deflectmath.js';
import { secilenGecis } from './deflectstate.js';
import { porkchop, sikistir } from './intercept.js';
import { c3Capacity } from './rockets.js';

const BIRIM6 = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => +(i === j)));

// Örgü: K kalkış ve varış anları (s), h adım, nL × nT hücre, j0: en kısa uçuş süresinin (30 gün) adım sayısı.
// Adım: en çok ~25.000 hücre (2,3 yılda 5–6 gün, 50 yılda 26 gün); en iyi çözüm sonra birer güne dek sıklaştırılır (sikistir)
function orgu(et0, etEnd, tofMaxDays) {
  const span = etEnd - et0;
  if (!(span > 40 * DAY)) throw new Error('yakın geçişe fırlatma için çok az zaman var');
  const sureEn = Math.min(tofMaxDays || 900, span / DAY), h = Math.max(2, Math.ceil(Math.sqrt(span / DAY * sureEn / 25000))) * DAY, nK = Math.floor(span / h) + 1;
  const j0 = Math.ceil(30 * DAY / h), tofMax = sureEn * DAY;
  return { K: Array.from({ length: nK }, (_, k) => et0 + k * h), h, nK, j0, tofMax, nT: Math.max(1, Math.floor(tofMax / h) - j0 + 1), nL: Math.max(1, nK - j0) };
}

// ara gün → [Güneş merkezli durum, duyarlılık]: en yakın örgü kaydından tümlenir
function araGun(H, { K, h, nK }, recs, J) {
  const PhiCa = recs[recs.length - 1].Phi, bak = new Map();
  const hesapla = (et) => {
    const rc = recs[Math.max(0, Math.min(nK - 1, Math.round((et - K[0]) / h)))], q = Math.abs(et - rc.et) < 1e-3 ? null : H.eng.stm(rc.et, rc.y, et)[0];
    return [H.helioRV(et, q ? q.y : rc.y), S23(J, matMul6(matMul6(PhiCa, matInv6(rc.Phi)), q ? matInv6(q.Phi) : BIRIM6))];
  };
  return (et) => {
    if (!bak.has(et)) bak.set(et, hesapla(et));
    return bak.get(et);
  };
}

// p: { ca, rocket, rockets?, beta, M, c3Max?, tofMaxDays? }
export function firlatmaPenceresi(H, is, p) {
  const ca = secilenGecis(H, p.ca), O = orgu(H.T.et0, ca.et - DAY, p.tofMaxDays), { K, h, nK, j0, nT, nL } = O;
  is.ilerle('Asteroidin yolu ve duyarlılığı (durum geçiş matrisi)…', 0.1);
  const etS = K[0] - 1, recs = H.eng.stm(etS, H.stateAt(etS), ca.et, K.slice(), { stopped: is.stopped });
  if (is.stopped()) return;
  const PhiCa = recs[recs.length - 1].Phi, { b0, J } = H.eng.bplanePartials(ca), duraklar = recs.slice(0, nK);
  const duyarlilik = duraklar.map((rc) => araDuyarlilik(J, PhiCa, rc.Phi)), asteroit = duraklar.map((rc) => H.helioRV(rc.et, rc.y));

  is.ilerle('Fırlatma penceresi taranıyor (Lambert)…', 0.6);
  const L = K.slice(0, nL), dunya = L.map(H.earthRV), kapasite = (roket) => (c3) => c3Capacity(roket, c3), ortak = { beta: p.beta, M: p.M, c3Max: p.c3Max || 100 };
  const pc = porkchop({ L, K, nT, kOf: (i, j) => i + j0 + j, earth: (i) => dunya[i], ast: (k) => asteroit[k], S: (k) => duyarlilik[k], cap: kapasite(p.rocket), ...ortak,
    ...(p.rockets ? { caps: p.rockets.map((rk) => [rk, kapasite(rk)]) } : {}) });          // brifing: tüm roketlerin en iyi çözümü tek örgüden

  const ara = araGun(H, O, recs, J);
  const sinirlar = { etMin: K[0], etMax: K[nK - 1], tofMin: j0 * h, tofMax: O.tofMax };
  // örgü hücresini güne dek sıklaştırır; i, j: çizimdeki yeri (kesirli hücre)
  const kesin = (roket, hucre) => {
    if (!hucre) return hucre;
    const b = { ...hucre, ...sikistir({ earthAt: H.earthRV, astAt: (et) => ara(et)[0], SAt: (et) => ara(et)[1], cap: kapasite(roket), ...ortak, ...sinirlar }, hucre, h / DAY / 2) };
    return { ...b, i: (b.etL - K[0]) / h, j: (b.etA - b.etL) / h - j0 };
  };
  const bests = pc.bests && Object.fromEntries(Object.entries(pc.bests).map(([rk, b]) => [rk, kesin(rk, b)]));
  is.yolla('porkchop', { r: { L0: K[0], h, nL, nT, j0, shift: Float32Array.from(pc.shift), C3: Float32Array.from(pc.C3), best: (bests && bests[p.rocket]) || kesin(p.rocket, pc.best), bE: b0.bE, caEt: ca.et,
    ...(bests ? { bests, rocket: p.rocket } : {}) } });
}
