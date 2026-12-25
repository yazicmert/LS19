// Görev iptali: o anki durumdan (ya da sonraki bir andan) tek itkisel yakışla Dünya'ya dönüş için gereken en küçük Δv.
// Tam kuvvet modeli (engine.js Propagator, N-cisim: Dünya + J2, Ay çekim alanı, Güneş): Ay yakınında Dünya merkezli iki cisimli Lambert yanlış olur
// (Ay'ın çekimi baskın). Hedef: Ay'ın etki küresi dışında, Dünya'ya dönüşte boşluk perijesi R⊕ + hp (Apollo giriş koridoru için ~40 km boşluk perijesi).
//   g(Δv) = dönüşteki en küçük Dünya uzaklığı (Ay'ın etki küresi dışında; atmosfere giriş arayüzünde durur).
//   1) Başlangıçlar: birkaç aday yönde (Ay'a ve Dünya'ya göre ileri/geri, perijeyi en hızlı düşüren) büyüklük taraması, g hedefin altına inen en küçük büyüklük.
//   2) En küçük normlu çözüm: g(Δv) = hedef kısıtı altında |Δv| en küçük; doğrusallaştırılmış kısıtla yinelenir: Δv ← Jᵀ·(hedef − g + J·Δv)/(J·Jᵀ).
// Saf hesap (DOM yok); çağıran canlı efemerisi kurar (makeLive). abortwork.js iş parçacığında koşar; Node'da sınanır (test/test_abort.js).
// Kapsam: tek itkisel yakış ve en çok 10 günlük doğrudan dönüş. Alçak Ay yörüngesi (LLO) ve çeviri yolculuğu için sınandı. Halo/NRHO'da en ucuz yol
// iki yakışlı (ayrılış + Ay yakın geçişinde güçlendirilmiş geçiş, Artemis) olabilir: bu arama onu kapsamaz; okuma yalnız tek yakışlık dönüşü verir.
import * as E from './engine.js';
import { add, sub, scale, dot, cross, norm, unit } from './vec3.js';
import { stageDvs } from './telemetry.js';

// aracın kalan Δv'si (m/s): etkin ve sonraki kademeler, roket denklemi (telemetry.js › stageDvs km/s verir)
export function dvLeftMps(stages, k, m, prop) {
  const dvs = stageDvs(stages, k, m, prop); return 1000 * dvs.reduce((a, x) => a + (x ? x.dv : 0), 0);
}

export const ABORT = { HP: 40, ENTRY_H: 120, TMAX: 10 * 86400, DVMAX: 3.5, H: 1800 };

// t anındaki N çerçevesi durumundan itkisiz süzülme: Dünya'ya dönüşteki boşluk perijesi (km; atmosfer modellenmez, perijeye dek sürülür),
// atmosfere giriş arayüzünü (R⊕ + 120 km) geçtiği an tEI; dönmezse sonundaki uzaklık. Ay'a bağlı kalan durum (Ay'a göre özgül enerji < 0) tümlenmeden elenir.
export function returnPerigee(t, r, v, tMax = ABORT.TMAX) {
  const rs = sub(r, E.moonPos(t)), vs = sub(v, E.moonVel(t)), rsn = norm(rs);
  if (rsn < E.SOI_M && 0.5 * dot(vs, vs) - E.MU_M / rsn < 0) return { rp: norm(r), tp: null, tEI: null, hp: norm(r) - E.R_E, bound: true };
  const P = new E.Propagator(new E.State(t, r, v, 'N'), E.dummyVehicle(), ABORT.H, 1.0, { nbody: true });
  const rEntry = E.R_E + ABORT.ENTRY_H, soi = E.SOI_M;
  let best = Infinity, tBest = null, tEI = null, prevRv = null, out = false;
  const stop = (Q) => {
    const rr = Q.s.r, vv = Q.s.v, rn = norm(rr), rm = norm(sub(rr, E.moonPos(Q.s.t)));
    if (rm < E.R_M + 5) { best = Infinity; return true; }                      // Ay'a çarptı
    if (rm > soi) {
      out = true;
      if (rn < best) { best = rn; tBest = Q.s.t; }
      if (tEI == null && rn < rEntry) tEI = Q.s.t;
      if (rn < 2000) return true;                                               // Dünya'nın derinine iniyor: perije bundan da alçak
      const rv = dot(rr, vv); if (prevRv != null && prevRv < 0 && rv >= 0) return true;   // perije geçti
      prevRv = rv;
    } else prevRv = null;
    return false;
  };
  P.runUntil(t + tMax, null, stop);
  if (!out) best = norm(P.s.r);
  return { rp: best, tp: tBest, tEI, hp: best - E.R_E };
}
// t anında Δv (km/s) uygulanırsa dönüş perijesi (km)
const gOf = (t, r, v, dv, tMax) => returnPerigee(t, r, add(v, dv), tMax).rp;

// en küçük dönüş Δv'si: { dv (km/s vektör), dvMag (m/s), hp (km), tEntry, ok } ya da { ok: false }
// fast: kaba büyüklük, en küçük norm inceltmesi yok; Ay'a bağlıysa yalnız Ay'a göre ileri yön (yakış anı taraması için)
export function solveReturn(t, r, v, { hp = ABORT.HP, tMax = ABORT.TMAX, dvMax = ABORT.DVMAX, fast = false } = {}) {
  const target = E.R_E + hp, g0 = gOf(t, r, v, [0, 0, 0], tMax);
  if (g0 <= target) { const p = returnPerigee(t, r, v, tMax); return { ok: true, dv: [0, 0, 0], dvMag: 0, hp: p.hp, tEntry: p.tEI ?? p.tp, free: true }; }
  // 1) aday yönler ve büyüklük taraması. Kısıtın birden çok yerel çözümü vardır (ör. çevrim yolunda: doğrudan geri dönüş ya da Ay'ı dolanıp serbest dönüş); tek başlangıç
  // yanlışına oturabilir (TLI'dan 0,3 gün sonra 109 m/s, oysa 13 m/s yeter). En ucuz birkaç başlangıç ayrı ayrı inceltilir, en küçüğü alınır.
  const vs = sub(v, E.moonVel(t)), rs = sub(r, E.moonPos(t)), rsn = norm(rs), inside = rsn < E.SOI_M;
  const bound = inside && 0.5 * dot(vs, vs) - E.MU_M / rsn < 0, pro = unit(vs);
  const dirs = [pro, scale(pro, -1), unit(v), scale(unit(v), -1)];
  if (!fast) {
    if (bound) {                                                              // kaçış yönü: ileri yönden 25° ve 50° sapan (dışa/içe, yörünge düzleminin iki yanı)
      const nh = unit(cross(rs, vs)), rad = cross(pro, nh);
      for (const a of [25, 50]) for (const x of [rad, scale(rad, -1), nh, scale(nh, -1)]) dirs.push(add(scale(pro, Math.cos(a * Math.PI / 180)), scale(x, Math.sin(a * Math.PI / 180))));
    } else {                                                                  // perijeyi en hızlı düşüren yön
      const h = 2e-4, J0 = [0, 1, 2].map((k) => { const e = [0, 0, 0]; e[k] = h; return (gOf(t, r, v, e, tMax) - g0) / h; });
      if (J0.every(Number.isFinite) && norm(J0) > 0) dirs.push(scale(unit(J0), -1));
    }
  }
  const starts = [];
  for (const d of (fast && bound ? dirs.slice(0, 1) : dirs)) {                // Ay'a bağlıyken kaçış Ay'a göre ileri yönde en ucuzdur
    // Ay'a bağlıysa tarama kaçış eşiğinden başlar: |vs + m·d|² = 2μ/r çözümü (daha küçük Δv Ay'dan çıkamaz)
    let m0 = 0.05;
    if (inside) { const b = dot(vs, d), c = dot(vs, vs) - 2 * E.MU_M / rsn, disc = b * b - c; if (c < 0) { if (!(disc >= 0)) continue; m0 = Math.max(m0, -b + Math.sqrt(disc)); } }
    const top = Math.min(dvMax, starts.length ? 2 * Math.min(...starts.map(norm)) : dvMax);        // en iyinin iki katından pahalı yön inceltmeye değmez
    // çeviri yolunda hedefi tutturan aralık dar olabilir (birkaç m/s): 50 m/s'nin altı geometrik basamaklarla taranır (hızlı taramada yalnız Dünya'ya göre ileri yön)
    let lo = Math.max(0, m0 - 0.05), hi = null;
    if (m0 === 0.05 && (!fast || d === dirs[2])) for (let m = 0.002; m < 0.05; m *= 1.4) { if (gOf(t, r, v, scale(d, m), tMax) <= target) { hi = m; break; } lo = m; }
    if (hi == null) for (let m = m0; m <= top + 1e-9; m += 0.05) { if (gOf(t, r, v, scale(d, m), tMax) <= target) { hi = m; break; } lo = m; }
    if (hi == null) continue;
    for (let k = 0; k < (fast ? 10 : 12); k++) { const mid = 0.5 * (lo + hi); if (gOf(t, r, v, scale(d, mid), tMax) <= target) hi = mid; else lo = mid; }
    starts.push(scale(d, hi));
  }
  if (!starts.length) return { ok: false };
  starts.sort((a, b) => norm(a) - norm(b));
  if (fast) return { ok: true, dv: starts[0], dvMag: norm(starts[0]) * 1000, fast: true };
  let best = null;
  for (const start of starts.slice(0, 3)) {
    const c = refineReturn(t, r, v, start, target, tMax);
    if (!best || (c.ok && !best.ok) || (c.ok === best.ok && norm(c.dv) < norm(best.dv))) best = c;
  }
  return { ok: best.ok, dv: best.dv, dvMag: norm(best.dv) * 1000, hp: best.p.hp, tEntry: best.p.tEI ?? best.p.tp, free: false };
}

// 2) bir başlangıçtan en küçük normlu çözüme yinele (sayısal Jacobian), ardından kısıtı tam karşıla
function refineReturn(t, r, v, start, target, tMax) {
  let dv = start, best = start;                                              // best: kısıtı sağlayan en küçük Δv
  for (let it = 0; it < 12; it++) {
    const g = gOf(t, r, v, dv, tMax), h = 2e-4, J = [0, 1, 2].map((k) => { const e = dv.slice(); e[k] += h; return (gOf(t, r, v, e, tMax) - g) / h; });
    const jj = dot(J, J); if (!(jj > 0) || !Number.isFinite(jj) || !Number.isFinite(g)) break;
    const lam = (target - g + dot(J, dv)) / jj, nxt = scale(J, lam);
    // adım sınırı: doğrusallık bozulmasın
    let step = sub(nxt, dv); const sn = norm(step), smax = Math.max(0.005, Math.min(0.2, 0.5 * norm(dv))); if (sn > smax) step = scale(step, smax / sn);
    let cand = add(dv, step), gc = gOf(t, r, v, cand, tMax);
    for (let k = 0; k < 5 && !(gc <= target + 2000); k++) { step = scale(step, 0.5); cand = add(dv, step); gc = gOf(t, r, v, cand, tMax); }      // taşarsa adım yarılanır
    if (!(gc <= target + 2000)) break;
    dv = cand;
    if (gc <= target && norm(dv) < norm(best)) best = dv;
    if (norm(step) < 1e-4 && Math.abs(gc - target) < 5) break;
  }
  // kısıtı tam karşıla: yön sabit, büyüklükte ikiye bölme. Alt uç, kısıtı SAĞLAMAYAN en yakın büyüklüktür (g büyüklükte tekdüze değildir)
  const close = (d0) => {
    const u = unit(d0), n = norm(d0); let hi = null, lo = 0;
    for (const f of [1, 1.0005, 1.005, 1.03, 1.1, 1.2]) if (gOf(t, r, v, scale(u, n * f), tMax) <= target) { hi = n * f; break; }
    if (hi == null) return null;
    for (const f of [0.9995, 0.995, 0.97, 0.9, 0.7]) if (gOf(t, r, v, scale(u, n * f), tMax) > target) { lo = n * f; break; }
    for (let k = 0; k < 24; k++) { const mid = 0.5 * (lo + hi); if (gOf(t, r, v, scale(u, mid), tMax) <= target) hi = mid; else lo = mid; }
    return scale(u, hi);
  };
  const a = close(dv), b = close(best), c = [a, b].filter(Boolean).sort((x, y) => norm(x) - norm(y))[0] || best, p = returnPerigee(t, r, add(v, c), tMax);
  return { ok: Math.abs(p.rp - target) < 50, dv: c, p };
}

// t'den sonraki 'span' saniye içinde yakış anı taraması: her an için süzülüp hızlı çözüm, en iyi anın çevresi inceltilir, orada tam çözüm.
// Ay yörüngesinde (LLO) dönüş yakışı yörüngenin belli bir noktasında yapılmalıdır (Apollo TEI); şimdi yakmak çoğu zaman olanaksızdır.
export function solveReturnWindow(t, r, v, { span = null, n = 16, onProgress = null, ...o } = {}) {
  const rs = sub(r, E.moonPos(t)), vs = sub(v, E.moonVel(t)), rsn = norm(rs), en = 0.5 * dot(vs, vs) - E.MU_M / rsn;
  // Ay'a bağlıysa (Ay'a göre özgül enerji < 0; NRHO'nun apolünü etki küresinin dışında kalabilir, bu yüzden uzaklık sınırı 1,5 × etki küresi)
  // bir oskülatör yörünge periyodu (en çok 8 gün), değilse 6 saat
  const bound = en < 0 && rsn < 1.5 * E.SOI_M, per = bound ? Math.min(8 * 86400, 2 * Math.PI * Math.sqrt((-E.MU_M / (2 * en)) ** 3 / E.MU_M)) : 6 * 3600;
  const T = span || per, P = new E.Propagator(new E.State(t, r, v, 'N'), E.dummyVehicle(), 60, 1.0, { nbody: true });
  const pts = [];
  for (let k = 0; k < n; k++) {
    const tb = t + T * k / n; P.runUntil(tb);
    const st = { t: tb, r: P.s.r.slice(), v: P.s.v.slice() }, f = solveReturn(st.t, st.r, st.v, { ...o, fast: true });
    pts.push({ ...st, dvMag: f.ok ? f.dvMag : Infinity });
    if (onProgress) onProgress((k + 1) / (n + 4));
  }
  let bi = pts.reduce((b, p, k) => (p.dvMag < pts[b].dvMag ? k : b), 0);
  if (!Number.isFinite(pts[bi].dvMag)) return { ok: false, period: per };
  // incelt: komşu iki aralığın ortaları
  const Q = new E.Propagator(new E.State(pts[bi].t, pts[bi].r, pts[bi].v, 'N'), E.dummyVehicle(), 60, 1.0, { nbody: true });
  for (const fr of [0.25, 0.5]) {
    Q.runUntil(pts[bi].t + fr * T / n);
    const f = solveReturn(Q.s.t, Q.s.r, Q.s.v, { ...o, fast: true });
    if (f.ok && f.dvMag < pts[bi].dvMag) pts.push({ t: Q.s.t, r: Q.s.r.slice(), v: Q.s.v.slice(), dvMag: f.dvMag });
  }
  bi = pts.reduce((b, p, k) => (p.dvMag < pts[b].dvMag ? k : b), 0);
  const b = pts[bi], full = solveReturn(b.t, b.r, b.v, o);
  if (onProgress) onProgress(1);
  return { ...full, tBurn: b.t, period: per, samples: pts.map((p) => ({ t: p.t, dvMag: p.dvMag })) };
}
