// Saptırma iş parçacığı: DeflectEngine'i (deflect.js) arayüzden bağımsız koşturur.
//   target  : asteroidin öğeleri -> başlangıç durumu, yakın geçiş taraması (Dünya'ya < 0,05 AB)
//             (yanıttaki "iz", bu durumun kopyasıdır: iş parçacığı kapatılıp yeniden kurulursa istekle geri verilir; dfisci.js)
//   deflect : seçilen yakın geçiş için itki senaryosu -> doğrusal (STM) + doğrusal olmayan sonuç, önceden uyarı süresi eğrisi, 3B yollar
import * as D from './deflect.js';
import { cometaryToKepler, stateJacobian, bplaneCov, bplaneCov8, nongravSens } from './uncert.js';
import { porkchop, sikistir } from './intercept.js';
import { encounter } from './keyhole.js';
import { c3Capacity } from './rockets.js';
import { EphStore } from './ephstore.js';

// JPL çekirdeği parçalı depodan (ephstore.js): yalnız tarama aralığının yılları iner (60 yıllık tarama ≈ 7 MB; eskiden her zaman 32,7 MB'lık dosyanın tamamı).
// Katsayılar tam dosyayla bit düzeyinde aynıdır (test/test_ephstore.js); aralık dışı bir kayda erişim sessizce yanlış değil, hata verir.
let eng = null, store = null, T = null, busy = 0;
// inmezse hata arayüze gider ve sonraki istekte yeniden denenir (reddedilen söz saklanmaz)
let readyP = null;
const ready = () => readyP || (readyP = EphStore.open(new URL('../data/eph/v1/', import.meta.url).href).then((s) => { store = s; eng = new D.DeflectEngine(s.spk); })
  .catch((e) => { readyP = null; const m = String(e.message || e); throw new Error(/^Efemeris/.test(m) ? m : 'Efemeris parçası indirilemedi: ' + m); }));
ready().catch(() => {});                              // önceden insin
// [a, b] (ET) aralığının kayıtları: tümleyicinin adım taşması ve yakın geçiş aramasının +40 günü için pay
const need = (a, b) => store.ensure(a - 2 * D.DAY, b + 60 * D.DAY);
const post = (m) => postMessage(m);
const BIRIM6 = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => +(i === j)));

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function addV(y, dv) { const z = Float64Array.from(y); z[3] += dv[0]; z[4] += dv[1]; z[5] += dv[2]; return z; }
function stateAt(et) {                              // T.y0 (T.et0) -> et
  if (Math.abs(et - T.et0) < 1e-6) return Float64Array.from(T.y0);
  return eng.integrate(T.et0, T.y0, et).y;
}
function helioRV(et, y) { const [ps, vs] = eng.sun(et); return [[y[0] - ps[0], y[1] - ps[1], y[2] - ps[2]], [y[3] - vs[0], y[4] - vs[1], y[5] - vs[2]]]; }
// en büyük tekil değerin sağ tekil vektörü (SᵀS'in baskın özvektörü, kuvvet yöntemi)
function bestDir(S) {
  const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => S[0][i] * S[0][j] + S[1][i] * S[1][j]));
  let x = [1, 0.3, 0.2];
  for (let k = 0; k < 200; k++) { const y = [0, 1, 2].map((i) => A[i][0] * x[0] + A[i][1] * x[1] + A[i][2] * x[2]); const n = Math.hypot(...y); x = y.map((v) => v / n); }
  return x;
}
// Sürekli itki: [etA, tEnd] boyunca S(t) = J·Φ(CA, t) örneklerinden (recs: stm kayıtları, sonuncusu yakın geçişte) her andaki itki yönü ve birim ivmenin kayması.
//   yön 'best': itki yıllarca sürerken asteroit Güneş'in çevresinde döner; ilk andaki en iyi yön uzayda sabit tutulursa itki kendini götürür (Apophis, 365 gün: 27 kat az kayma).
//   Kayma ∫S(t)·u(t)dt'dir: B-düzleminde seçilen b̂ yönünde en büyüğünü u(t) = S(t)ᵀb̂/|S(t)ᵀb̂| verir; b̂, ∫|S(t)ᵀb̂|dt'yi en büyük yapan yöndür (yarım turda taranır).
//   isaret(b̂) < 0 ise yön ters çevrilir. Dönüş: { u(et) → birim vektör, g: ∫S·u dt / süre (km kayma / (km/s) toplam Δv) }
function itkiYayi(etA, tEnd, yA, recs, S0, J, yonAt, isaret) {
  const PhiCa = recs[recs.length - 1].Phi, T = [etA], Y = [yA], SS = [S0];
  for (const rc of recs.slice(0, -1)) { T.push(rc.et); Y.push(rc.y); SS.push(S23(J, D.matMul6(PhiCa, D.matInv6(rc.Phi)))); }
  const n = T.length, w = T.map((t, k) => 0.5 * ((k < n - 1 ? T[k + 1] - t : 0) + (k ? t - T[k - 1] : 0)) / (tEnd - etA));
  const geri = (S, b) => [0, 1, 2].map((c) => S[0][c] * b[0] + S[1][c] * b[1]);
  let U;
  if (yonAt) U = T.map((t, k) => yonAt(...helioRV(t, Y[k])));
  else {
    let en = -1, b = [1, 0];
    for (let q = 0; q < 180; q++) { const a = Math.PI * q / 180, x = [Math.cos(a), Math.sin(a)], v = SS.reduce((s, S, k) => s + w[k] * Math.hypot(...geri(S, x)), 0); if (v > en) { en = v; b = x; } }
    U = SS.map((S) => { const g = geri(S, b), m = Math.hypot(...g) || 1; return g.map((x) => x / m); });
    if (isaret(b, U[0]) < 0) U = U.map((x) => x.map((q) => -q));
  }
  const g = SS.reduce((s, S, k) => { const d = apply(S, U[k]); return [s[0] + w[k] * d[0], s[1] + w[k] * d[1]]; }, [0, 0]);
  const u = (et) => {
    const x = Math.max(0, Math.min(n - 1.000001, (et - etA) / (tEnd - etA) * (n - 1))), k = Math.floor(x), f = x - k, v = [0, 1, 2].map((c) => U[k][c] * (1 - f) + U[k + 1][c] * f), m = Math.hypot(...v);
    return m > 0 ? v.map((q) => q / m) : U[k];
  };
  return { u, u0: U[0], g };
}
const S23 = (J, Phi) => [0, 1].map((r) => [0, 1, 2].map((c) => J[r].reduce((s, jk, k) => s + jk * Phi[k][3 + c], 0)));
const apply = (S, d) => [S[0][0] * d[0] + S[0][1] * d[1] + S[0][2] * d[2], S[1][0] * d[0] + S[1][1] * d[1] + S[1][2] * d[2]];

// yakın geçişi bul: nominal CA zamanına en yakın yerel minimum
function findCa(et0, y0, caEt, opt = {}) {
  const sc = eng.scan(et0, y0, caEt + 40 * D.DAY, { maxDist: 0.2 * D.AU, ...opt });
  if (!sc.list.length) return null;
  return sc.list.reduce((a, b) => (Math.abs(a.et - caEt) < Math.abs(b.et - caEt) ? a : b));
}
// Dünya merkezli yol: yakın geçişten ±4 gün, n nokta (tek sayı: ortadaki tam yakın geçişte). Aralık geçişte saniyelere iner, uçlarda saatlere çıkar:
// eşit aralıkta (48 dk) komşu noktalar ~20.000 km uzaktı, Dünya'nın hemen yanındaki kıvrım tek köşe olarak çiziliyordu
function geoPath(et0, y0, etCa, n, thrust, cuts) {
  const out = [], W = 4 * D.DAY;
  let et = et0, y = y0;
  for (let k = 0; k < n; k++) {
    const q = 2 * k / (n - 1) - 1, s = etCa + W * q * q * q;
    if (s < et) continue;                                                // yol tarama ya da itki anından önce başlamaz
    const r = eng.integrateSegments(et, y, s, { thrust, cuts }); if (r) { et = r.et; y = r.y; }
    const [pE] = eng.earth(et); out.push(y[0] - pE[0], y[1] - pE[1], y[2] - pE[2]);
  }
  return out;
}

globalThis.onmessage = async (ev) => {
  const d = ev.data;
  const id = d.id; let my = 0; const stopped = () => my !== busy;
  try {
    await ready(); my = ++busy;                       // sayaç efemeris inince artar: yükleme sırasında gelen istekler de sırayla yanıtlanır
    if (d.iz) {                                                          // yeniden kurulan iş parçacığı: taranmış hedefin durumu
      await need(...d.iz.aralik); if (stopped()) return;
      T = d.iz.T; eng.ng = d.iz.ng;
    }
    if (d.cmd === 'target') {
      const el = d.el, etEp = D.etFromJd(el.epoch);
      if (!(d.etStart > D.ET_MIN && d.etStart < D.ET_MAX)) throw new Error('başlangıç tarihi 1850–2149 dışında');
      const et1 = Math.min(D.ET_MAX, d.etStart + d.years * D.YEAR);
      eng.ng = d.ng || null;                                             // Yarkovsky (JPL model_pars); katalog öğelerinde yok
      post({ type: 'progress', id, msg: 'Efemeris yükleniyor…', f: 0.01 });
      const etCov = d.cov ? D.etFromJd(d.cov.epoch) : etEp;
      const aralik = [Math.min(etEp, etCov, d.etStart), Math.max(etEp, et1)];
      await need(...aralik);
      if (stopped()) return;
      const [r, v] = D.keplerHelio(el, etEp), [ps, vs] = eng.sun(etEp);
      const yEp = [r[0] + ps[0], r[1] + ps[1], r[2] + ps[2], v[0] + vs[0], v[1] + vs[1], v[2] + vs[2]];
      post({ type: 'progress', id, msg: 'Başlangıç anına taşınıyor…', f: 0.02 });
      const y0 = eng.integrate(etEp, yEp, d.etStart).y;
      const T0 = performance.now();
      const sc = eng.scan(d.etStart, y0, et1, { maxDist: 0.05 * D.AU, stopped,
        onProgress: (f) => post({ type: 'progress', id, msg: `Yakın geçişler taranıyor… %${Math.round(100 * f)}`, f }) });
      if (stopped()) return;
      T = { el, et0: d.etStart, y0, name: d.name, cas: sc.list, cov: d.cov || null };
      const cas = sc.list.map((c) => { const b = eng.bplaneAt(c); return { et: c.et, dist: c.dist, vrel: c.vrel, bp: b && { xi: b.xi, zeta: b.zeta, b: b.b, bE: b.bE, rp: b.rp, vinf: b.vinf, impact: b.impact } }; });
      post({ type: 'target', id, cas, et0: d.etStart, et1, ms: performance.now() - T0, steps: sc.steps, iz: { T, ng: eng.ng, aralik } });
      return;
    }
    if (d.cmd === 'path') {
      // brifing: seçilen yakın geçişin çevresinde nominal yol (Dünya merkezli, ±4 gün; tam tümleme, sonuçtaki "nominal" yolla aynı)
      if (!T) throw new Error('önce hedef seçin');
      const ca = T.cas[d.p.ca]; if (!ca) throw new Error('yakın geçiş yok');
      const etA = Math.max(T.et0, ca.et - 4 * D.DAY);
      post({ type: 'path', id, ca: d.p.ca, path: geoPath(etA, stateAt(etA), ca.et, 161, null, []) });
      return;
    }
    if (d.cmd === 'porkchop') {
      // önleme görevinin fırlatma penceresi (intercept.js): kalkış × uçuş süresi örgüsü, ortak adımlı (varış = kalkış + süre aynı örgüde)
      if (!T) throw new Error('önce hedef seçin');
      const p = d.p, ca = T.cas[p.ca]; if (!ca) throw new Error('yakın geçiş yok');
      const etEnd = ca.et - D.DAY, span = etEnd - T.et0;
      if (!(span > 40 * D.DAY)) throw new Error('yakın geçişe fırlatma için çok az zaman var');
      // örgü adımı: en çok ~25.000 hücre (2,3 yılda 5–6 gün, 50 yılda 26 gün); en iyi çözüm sonra birer güne dek sıklaştırılır (sikistir)
      const sureEn = Math.min(p.tofMaxDays || 900, span / D.DAY), h = Math.max(2, Math.ceil(Math.sqrt(span / D.DAY * sureEn / 25000))) * D.DAY, nK = Math.floor(span / h) + 1, K = Array.from({ length: nK }, (_, k) => T.et0 + k * h);
      const j0 = Math.ceil(30 * D.DAY / h), tofMax = sureEn * D.DAY, nT = Math.max(1, Math.floor(tofMax / h) - j0 + 1), nL = Math.max(1, nK - j0);
      post({ type: 'progress', id, msg: 'Asteroidin yolu ve duyarlılığı (durum geçiş matrisi)…', f: 0.1 });
      const etS = K[0] - 1, recs = eng.stm(etS, stateAt(etS), ca.et, K.slice(), { stopped });
      if (stopped()) return;
      const PhiCa = recs[recs.length - 1].Phi, { b0, J } = eng.bplanePartials(ca);
      const Ssens = new Array(nK), AST = new Array(nK);
      for (let k = 0; k < nK; k++) {
        const rc = recs[k]; Ssens[k] = S23(J, D.matMul6(PhiCa, D.matInv6(rc.Phi))); AST[k] = helioRV(rc.et, rc.y);
      }
      post({ type: 'progress', id, msg: 'Fırlatma penceresi taranıyor (Lambert)…', f: 0.6 });
      const L = K.slice(0, nL), EARTH = L.map((et) => { const [pE, vE] = eng.earth(et), [ps, vs] = eng.sun(et); return [[pE[0] - ps[0], pE[1] - ps[1], pE[2] - ps[2]], [vE[0] - vs[0], vE[1] - vs[1], vE[2] - vs[2]]]; });
      const pc = porkchop({ L, K, nT, kOf: (i, j) => i + j0 + j, earth: (i) => EARTH[i], ast: (k) => AST[k], S: (k) => Ssens[k],
        cap: (c3) => c3Capacity(p.rocket, c3), beta: p.beta, M: p.M, c3Max: p.c3Max || 100,
        ...(p.rockets ? { caps: p.rockets.map((rk) => [rk, (c3) => c3Capacity(rk, c3)]) } : {}) });          // brifing: tüm roketlerin en iyi çözümü tek örgüden
      const bak = new Map(), ara = (et) => {                                // ara gün: en yakın örgü kaydından tümlenir (durum ve duyarlılık)
        if (!bak.has(et)) {
          const rc = recs[Math.max(0, Math.min(nK - 1, Math.round((et - K[0]) / h)))], q = Math.abs(et - rc.et) < 1e-3 ? null : eng.stm(rc.et, rc.y, et)[0];
          bak.set(et, [helioRV(et, q ? q.y : rc.y), S23(J, D.matMul6(D.matMul6(PhiCa, D.matInv6(rc.Phi)), q ? D.matInv6(q.Phi) : BIRIM6))]);
        }
        return bak.get(et);
      };
      const sik = (rk, b) => b && { ...b, ...sikistir({ earthAt: (et) => { const [pE, vE] = eng.earth(et), [ps, vs] = eng.sun(et); return [sub3(pE, ps), sub3(vE, vs)]; }, astAt: (et) => ara(et)[0], SAt: (et) => ara(et)[1],
        cap: (c3) => c3Capacity(rk, c3), beta: p.beta, M: p.M, c3Max: p.c3Max || 100, etMin: K[0], etMax: K[nK - 1], tofMin: j0 * h, tofMax }, b, h / D.DAY / 2) };
      const yer = (b) => b && { ...b, i: (b.etL - K[0]) / h, j: (b.etA - b.etL) / h - j0 };                  // çizimdeki yeri (kesirli hücre)
      const bests = pc.bests && Object.fromEntries(Object.entries(pc.bests).map(([rk, b]) => [rk, yer(sik(rk, b))]));
      post({ type: 'porkchop', id, r: { L0: K[0], h, nL, nT, j0, shift: Float32Array.from(pc.shift), C3: Float32Array.from(pc.C3), best: (bests && bests[p.rocket]) || yer(sik(p.rocket, pc.best)), bE: b0.bE, caEt: ca.et, ...(bests ? { bests, rocket: p.rocket } : {}) } });
      return;
    }
    if (d.cmd === 'deflect') {
      if (!T) throw new Error('önce hedef seçin');
      const p = d.p, ca = T.cas[p.ca]; if (!ca) throw new Error('yakın geçiş yok');
      const M = p.M, etA = p.etApply;
      if (!(etA < ca.et - 3600)) throw new Error('itki, yakın geçişten önce olmalı');
      post({ type: 'progress', id, msg: 'Nominal yörünge ve durum geçiş matrisi…', f: 0.1 });
      const yA = stateAt(etA);
      const kin = p.method === 'kinetic', tEnd = kin ? etA : etA + p.days * D.DAY;
      if (!kin && !(tEnd < ca.et - 3600)) throw new Error('itki süresi yakın geçişe kadar bitmeli');
      const nY = kin ? 0 : Math.max(8, Math.ceil(p.days / 4)), duraklar = Array.from({ length: nY }, (_, k) => etA + (tEnd - etA) * (k + 1) / nY);       // itki süresince eşit aralıklı S(t) örnekleri (≤ 4 gün)
      const recs0 = eng.stm(etA, yA, ca.et, duraklar, { stopped });
      if (stopped()) return;
      const Phi = recs0[recs0.length - 1].Phi, { b0, J } = eng.bplanePartials(ca), S = S23(J, Phi);           // km / (km/s)
      const [rh, vh] = helioRV(etA, yA);
      // itki yönü: 'best' gerçek yörüngede geçişi uzaklaştıracak, "çarpacak olsaydı"da harekete yakın işareti alır
      const isaret = (g, u) => (!p.hypo ? g[0] * b0.xi + g[1] * b0.zeta : u[0] * vh[0] + u[1] * vh[1] + u[2] * vh[2]);
      let dir;
      if (p.dir === 'best') { dir = bestDir(S); if (isaret(apply(S, dir), dir) < 0) dir = dir.map((x) => -x); }
      else if (p.dir === 'vec' && Array.isArray(p.dirVec) && p.dirVec.every(Number.isFinite)) dir = D.dirVector('custom', rh, vh, p.dirVec);   // önleme görevi: çarpma hızının yönü
      else dir = D.dirVector(p.dir, rh, vh);
      // büyüklük; birim Δv'nin kayması g (km / (km/s)): kinetikte S·u, sürekli itkide süre boyunca ortalama (gereken kuvvet ve Δv buradan)
      let dvKms, thrust = null, cuts = [], Fn = 0, g0 = apply(S, dir);
      if (kin) dvKms = D.kineticDv(p.m, p.U, p.beta, M) / 1000;
      else {
        const aKms = p.F / M / 1000; Fn = p.F; dvKms = aKms * (tEnd - etA); cuts = [etA, tEnd];
        const yay = itkiYayi(etA, tEnd, yA, recs0, S, J, p.dir === 'best' ? null : (r2, v2) => D.dirVector(p.dir, r2, v2), isaret);
        g0 = yay.g; dir = yay.u0;
        thrust = (et, y) => {
          if (et < etA || et > tEnd) return null;
          const u = p.dir === 'best' ? yay.u(et) : D.dirVector(p.dir, ...helioRV(et, y)); return [u[0] * aKms, u[1] * aKms, u[2] * aKms];
        };
      }
      const dv = dir.map((x) => x * dvKms), lin = g0.map((x) => x * dvKms);
      // doğrusal olmayan: saptırılmış yörüngeyle yeni yakın geçiş
      post({ type: 'progress', id, msg: 'Saptırılmış yörünge tümleniyor…', f: 0.35 });
      const yD = kin ? addV(yA, dv) : yA;
      const ca2 = findCa(etA, yD, ca.et, { thrust, cuts, stopped });
      if (stopped()) return;
      const b2 = ca2 && eng.bplaneAt(ca2);
      const dXi = b2 ? b2.xi - b0.xi : lin[0], dZeta = b2 ? b2.zeta - b0.zeta : lin[1];
      const sens = Math.hypot(...g0);                                       // km kayma / (km/s)
      // önceden uyarı süresi eğrisi: aynı Δv, farklı itki anları (STM)
      post({ type: 'progress', id, msg: 'Önceden uyarı süresi eğrisi…', f: 0.6 });
      const leadMax = Math.min(ca.et - T.et0, 30 * D.YEAR), grid = [];
      for (let k = 0; k < 48; k++) grid.push(ca.et - Math.exp(Math.log(D.DAY) + (Math.log(leadMax) - Math.log(D.DAY)) * k / 47));
      // eğri yörünge döneminde salınır: 100 günden uzakta en çok 30 günde bir nokta (yalnız logaritmik örneklemede son aralıklar 5 yılı bulur, olmayan "en iyi an"lar çizilirdi); hesaplanan an da eğrinin üstünde
      for (let q = 100 * D.DAY; q < leadMax; q += 30 * D.DAY) grid.push(ca.et - q);
      if (ca.et - etA > D.DAY && ca.et - etA < leadMax) grid.push(etA);
      grid.sort((a, b) => a - b);
      const etS = grid[0] - 1, yS = stateAt(etS);
      const recs = eng.stm(etS, yS, ca.et, grid, { stopped });
      if (stopped()) return;
      const PhiCa = recs[recs.length - 1].Phi, sweep = [];
      // önleme yörüngesinin yönü: başka anlarda da yörüngeye göre aynı bileşenlerle (radyal, teğet, normal) uygulanır; eğri böylece hesaplanan noktadan geçer
      const eks = (r3, v3) => ['radial', 'trans', 'normal'].map((k) => D.dirVector(k, r3, v3)), bil = eks(rh, vh).map((e) => e[0] * dir[0] + e[1] * dir[1] + e[2] * dir[2]);
      const yerel = (r3, v3) => { const e = eks(r3, v3); return [0, 1, 2].map((c) => bil[0] * e[0][c] + bil[1] * e[1][c] + bil[2] * e[2][c]); };
      for (const rc of recs.slice(0, -1)) {
        const Pk = D.matMul6(PhiCa, D.matInv6(rc.Phi)), Sk = S23(J, Pk);
        const [r3, v3] = helioRV(rc.et, rc.y);
        const dk = p.dir === 'best' ? bestDir(Sk) : p.dir === 'vec' ? yerel(r3, v3) : D.dirVector(p.dir, r3, v3);
        const g = apply(Sk, dk);
        sweep.push({ lead: (ca.et - rc.et) / D.DAY, shift: Math.hypot(...g) * dvKms, dvReq: b0.bE / Math.hypot(...g) * 1000 });
      }
      // sonraki geçişler: itki bu geçişi kurtarıp yıllar sonraki bir çarpmaya yol açabilir (anahtar deliği). Nominal ve saptırılmış yörünge geçişten sonra tümlenir.
      let later = null;
      if (!p.hypo && p.afterYears !== 0 && ca.y) {                         // çarpacak olsaydı senaryosunda anlamsız (nominal varsayımsal)
        const etEnd = Math.min(D.ET_MAX, ca.et + (p.afterYears || 50) * D.YEAR);
        if (etEnd > ca.et + 60 * D.DAY) {
          post({ type: 'progress', id, msg: 'Sonraki geçişler (anahtar delikleri)…', f: 0.7 });
          await need(ca.et, etEnd);
          if (stopped()) return;
          const passes = (c0, b0c) => {
            if (!c0 || !c0.y || (b0c && b0c.impact)) return null;               // bu geçişte Dünya'ya çarpan yörüngenin sonrası yoktur
            const t1 = c0.et + 20 * D.DAY, y1 = eng.integrate(c0.et, c0.y, t1).y;
            return eng.scan(t1, y1, etEnd, { maxDist: 0.05 * D.AU, stopped }).list.map((c) => { const b = eng.bplaneAt(c); return { et: c.et, dist: c.dist, b: b && b.b, bE: b && b.bE, rp: b && b.rp, impact: !!(b && b.impact) }; })
              .filter((c, k, L) => !L.slice(0, k).some((x) => x.impact));       // çarpmadan sonraki geçişler de yoktur
          };
          later = { N: passes(ca, b0), D: passes(ca2, b2), etEnd };
          if (stopped()) return;
        }
      }
      const [, vEc] = eng.earth(ca.et), [, vSc] = eng.sun(ca.et), enc = encounter(b0.S, b0.vinf, sub3(vEc, vSc));
      // 3B: yakın geçiş çevresinde Dünya merkezli yollar (±4 gün)
      post({ type: 'progress', id, msg: 'Yollar çiziliyor…', f: 0.85 });
      const pathN = geoPath(etA, yA, ca.et, 241, null, []), pathD = geoPath(etA, yD, (ca2 || ca).et, 241, thrust, cuts);
      const oc = D.orbitChange(rh, vh, dv);
      // yörünge belirsizliği: JPL kovaryansı (kovaryans devrinde) → Kartezyen → Φ(CA, devir) → B-düzlemi (uncert.js)
      let SB = null;
      if (T.cov) {
        post({ type: 'progress', id, msg: 'Yörünge belirsizliği taşınıyor…', f: 0.92 });
        const cv = T.cov, etC = D.etFromJd(cv.epoch), helio = (e) => D.keplerHelio(cometaryToKepler(e, cv.epoch), etC);
        const [r0, v0] = helio(cv.el), [ps, vs] = eng.sun(etC), yC = [r0[0] + ps[0], r0[1] + ps[1], r0[2] + ps[2], v0[0] + vs[0], v0[1] + vs[1], v0[2] + vs[2]];
        const PhiC = eng.stm(etC, yC, ca.et, [], { stopped })[0].Phi;
        if (stopped()) return;
        // A1/A2 kestirilmişse onların duyarlılığı da taşınır (atılırsa Apophis'te belirsizlik 16 kat abartılır; uncert.js)
        const full = cv.labels && cv.labels.length > 6 && eng.ng;
        const S2 = full ? bplaneCov8(J, PhiC, stateJacobian(cv.el, helio), nongravSens(eng, etC, yC, ca.et, cv.labels, cv.C), cv.C)
          : bplaneCov(J, PhiC, stateJacobian(cv.el, helio), cv.C.length > 6 ? cv.C.slice(0, 6).map((r) => r.slice(0, 6)) : cv.C);
        if (S2.every((row) => row.every(Number.isFinite)) && S2[0][0] >= 0 && S2[1][1] >= 0) SB = S2;
      }
      post({ type: 'deflect', id, r: {
        ca: { et: ca.et, dist: ca.dist, vrel: ca.vrel }, b0: { xi: b0.xi, zeta: b0.zeta, b: b0.b, bE: b0.bE, rp: b0.rp, vinf: b0.vinf, impact: b0.impact },
        after: b2 ? { et: ca2.et, dist: ca2.dist, xi: b2.xi, zeta: b2.zeta, b: b2.b, rp: b2.rp, impact: b2.impact } : null,
        dXi, dZeta, lin: { dXi: lin[0], dZeta: lin[1] }, dvMps: dvKms * 1000, dir, M, Fn, dtCa: ca2 ? ca2.et - ca.et : null,
        sensKmPerMps: sens / 1000, dvReqMps: b0.bE / sens * 1000, dvReqHypoMps: b0.bE / sens * 1000,
        FreqN: !kin ? M * (b0.bE / sens * 1000) / (p.days * D.DAY) : null,
        orbit: { da: oc.da, dP: oc.dP, de: oc.de, di: oc.di, a0: oc.before.a, P0: oc.before.P },
        sweep, pathN, pathD, leadDays: (ca.et - etA) / D.DAY, SB, later, enc } });
      return;
    }
  } catch (err) {
    post({ type: 'error', id, msg: String(err.message || err) });
  }
};
