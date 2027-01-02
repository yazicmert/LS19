// Saptırma iş parçacığının ana isteği (deflect; deflectwork.js): seçilen yakın geçiş için itki senaryosu → doğrusal (STM) ve tam tümlenmiş kayma,
// önceden uyarı süresi eğrisi, sonraki geçişler, yörünge belirsizliği ve 3B yollar.
import { AU, BAGLI_GECIS, DAY, ET_MAX, YEAR, etFromJd, keplerHelio, orbitChange } from './deflect.js';
import { S23, addV, sub3 } from './deflectmath.js';
import { secilenGecis } from './deflectstate.js';
import { itkiKur } from './deflectthrust.js';
import { sureEgrisi } from './deflectsweep.js';
import { encounter } from './keyhole.js';
import { bplaneCov, bplaneCov8, cometaryToKepler, nongravSens, stateJacobian } from './uncert.js';

// itki süresince eşit aralıklı S(t) örnekleri (≤ 4 gün); kinetik çarpmada yok
function itkiDuraklari(kin, days, etA, tEnd) {
  const n = kin ? 0 : Math.max(8, Math.ceil(days / 4));
  return Array.from({ length: n }, (_, k) => etA + (tEnd - etA) * (k + 1) / n);
}
// Geçiş bağlamı G: itki anındaki durum (yA; Güneş merkezli rh, vh), durum geçiş kayıtları, geçişin B-düzlemi b0 ve duyarlılığı S (km / (km/s)). İptal edildiyse null
function gecisBaglami(H, is, p) {
  const ca = secilenGecis(H, p.ca), etA = p.etApply, kin = p.method === 'kinetic';
  if (!(etA < ca.et - 3600)) throw new Error('itki, yakın geçişten önce olmalı');
  is.ilerle('Nominal yörünge ve durum geçiş matrisi…', 0.1);
  const yA = H.stateAt(etA), tEnd = kin ? etA : etA + p.days * DAY;
  if (!kin && !(tEnd < ca.et - 3600)) throw new Error('itki süresi yakın geçişe kadar bitmeli');
  const recs = H.eng.stm(etA, yA, ca.et, itkiDuraklari(kin, p.days, etA, tEnd), { stopped: is.stopped });
  if (is.stopped()) return null;
  const { b0, J } = H.eng.bplanePartials(ca), [rh, vh] = H.helioRV(etA, yA);
  return { p, ca, kin, etA, tEnd, yA, recs, b0, J, S: S23(J, recs[recs.length - 1].Phi), rh, vh };
}

// sonraki geçişler: itki bu geçişi kurtarıp yıllar sonraki bir çarpmaya yol açabilir (anahtar deliği). Dönüş: taramanın sonu (ET) ya da null (taranmaz)
function sonrakiTaramaSonu({ p, ca }) {
  if (p.hypo || p.afterYears === 0 || !ca.y) return null;                // çarpacak olsaydı senaryosunda anlamsız (nominal varsayımsal)
  const etEnd = Math.min(ET_MAX, ca.et + (p.afterYears || 50) * YEAR);
  return etEnd > ca.et + 60 * DAY ? etEnd : null;
}
// yörünge geçişten sonra tümlenir. c0: geçiş, b0: B-düzlemi
function sonrakiGecisler(H, c0, b0, etEnd, stopped) {
  if (!c0 || !c0.y || (b0 && b0.impact)) return null;                    // bu geçişte Dünya'ya çarpan yörüngenin sonrası yoktur
  const t1 = c0.et + 20 * DAY, y1 = H.eng.integrate(c0.et, c0.y, t1).y;
  const L = H.eng.scan(t1, y1, etEnd, { maxDist: 0.05 * AU, stopped }).list.map((c) => {
    const b = H.eng.bplaneAt(c);
    return { et: c.et, dist: c.dist, b: b && b.b, bE: b && b.bE, rp: b && b.rp, impact: !!(b && b.impact) };
  });
  const carpma = L.findIndex((x) => x.impact);
  return carpma < 0 ? L : L.slice(0, carpma + 1);                        // çarpmadan sonraki geçişler de yoktur
}

// yörünge belirsizliği: JPL kovaryansı (kovaryans devrinde) → Kartezyen → Φ(CA, devir) → B-düzlemi (uncert.js). Dönüş: 2×2 (km²) ya da null
function yorungeBelirsizligi(H, { ca, J }, stopped) {
  const { eng } = H, cv = H.T.cov, etC = etFromJd(cv.epoch), helio = (e) => keplerHelio(cometaryToKepler(e, cv.epoch), etC);
  const yC = H.ssbState(etC, helio(cv.el)), PhiC = eng.stm(etC, yC, ca.et, [], { stopped })[0].Phi;
  if (stopped()) return null;
  // A1/A2 kestirilmişse onların duyarlılığı da taşınır (atılırsa Apophis'te belirsizlik 16 kat abartılır; uncert.js)
  const full = cv.labels && cv.labels.length > 6 && eng.ng;
  const SB = full ? bplaneCov8(J, PhiC, stateJacobian(cv.el, helio), nongravSens(eng, etC, yC, ca.et, cv.labels, cv.C), cv.C)
    : bplaneCov(J, PhiC, stateJacobian(cv.el, helio), cv.C.length > 6 ? cv.C.slice(0, 6).map((r) => r.slice(0, 6)) : cv.C);
  return SB.every((row) => row.every(Number.isFinite)) && SB[0][0] >= 0 && SB[1][1] >= 0 ? SB : null;
}

// sayısal sonuç: nominal ve saptırılmış geçiş, kayma, gereken Δv ve kuvvet, yörüngenin değişimi
function sayilar({ p, ca, kin, b0, rh, vh }, { dir, dvKms, g0, Fn }, dv, ca2, b2) {
  const lin = g0.map((x) => x * dvKms), sens = Math.hypot(...g0), dvReqMps = b0.bE / sens * 1000, oc = orbitChange(rh, vh, dv);   // sens: km kayma / (km/s)
  return {
    ca: { et: ca.et, dist: ca.dist, vrel: ca.vrel }, b0: { xi: b0.xi, zeta: b0.zeta, b: b0.b, bE: b0.bE, rp: b0.rp, vinf: b0.vinf, impact: b0.impact },
    after: b2 ? { et: ca2.et, dist: ca2.dist, xi: b2.xi, zeta: b2.zeta, b: b2.b, rp: b2.rp, impact: b2.impact } : null,
    dXi: b2 ? b2.xi - b0.xi : lin[0], dZeta: b2 ? b2.zeta - b0.zeta : lin[1], lin: { dXi: lin[0], dZeta: lin[1] }, dvMps: dvKms * 1000, dir, M: p.M, Fn, dtCa: ca2 ? ca2.et - ca.et : null,
    sensKmPerMps: sens / 1000, dvReqMps, dvReqHypoMps: dvReqMps,
    FreqN: !kin ? p.M * dvReqMps / (p.days * DAY) : null,
    orbit: { da: oc.da, dP: oc.dP, de: oc.de, di: oc.di, a0: oc.before.a, P0: oc.before.P },
  };
}

// saptırılmış geçişin B-düzlemi; geçiş kalmadıysa null
function gecisDuzlemi(eng, ca2) {
  const b2 = ca2 && eng.bplaneAt(ca2);
  if (ca2 && !b2) throw new Error(BAGLI_GECIS);
  return b2;
}

// p: { ca, method, dir, dirVec?, hypo?, etApply, M; kinetik: m, U, beta; sürekli: F, days; afterYears? }
export async function saptir(H, is, p) {
  const { eng } = H, { stopped } = is, G = gecisBaglami(H, is, p);
  if (!G) return;
  const { ca, etA, yA, b0 } = G, itki = itkiKur(H, G), { thrust, cuts } = itki, dv = itki.dir.map((x) => x * itki.dvKms);

  is.ilerle('Saptırılmış yörünge tümleniyor…', 0.35);
  const yD = G.kin ? addV(yA, dv) : yA, ca2 = H.findCa(etA, yD, ca.et, { thrust, cuts, stopped });
  if (stopped()) return;
  const b2 = gecisDuzlemi(eng, ca2);

  is.ilerle('Önceden uyarı süresi eğrisi…', 0.6);
  const sweep = sureEgrisi(H, G, itki, stopped);
  if (stopped()) return;

  let later = null;
  const etEnd = sonrakiTaramaSonu(G);
  if (etEnd !== null) {
    is.ilerle('Sonraki geçişler (anahtar delikleri)…', 0.7);
    await H.need(ca.et, etEnd);
    if (stopped()) return;
    later = { N: sonrakiGecisler(H, ca, b0, etEnd, stopped), D: sonrakiGecisler(H, ca2, b2, etEnd, stopped), etEnd };
  }
  const [, vE] = eng.earth(ca.et), [, vS] = eng.sun(ca.et), enc = encounter(b0.S, b0.vinf, sub3(vE, vS));

  is.ilerle('Yollar çiziliyor…', 0.85);                                  // 3B: yakın geçiş çevresinde Dünya merkezli yollar (±4 gün)
  const pathN = H.geoPath(etA, yA, ca.et, 241, null, []), pathD = H.geoPath(etA, yD, (ca2 || ca).et, 241, thrust, cuts);

  if (H.T.cov) is.ilerle('Yörünge belirsizliği taşınıyor…', 0.92);
  const SB = H.T.cov ? yorungeBelirsizligi(H, G, stopped) : null;
  if (stopped()) return;
  is.yolla('deflect', { r: { ...sayilar(G, itki, dv, ca2, b2), sweep, pathN, pathD, leadDays: (ca.et - etA) / DAY, SB, later, enc } });
}
