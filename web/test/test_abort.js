// Görev iptali (abort.js, aytext.js › abortSummary): Apollo profili görevinin çeşitli anlarından Dünya'ya dönüş için en küçük tek yakış.
//   1) çeviri yolculuğu (TLI'dan sonra): dönüş birkaç on m/s; çözüm hedef perijeyi (40 km) tutturur
//   2) Ay yörüngesi (LLO 110 km): şimdi yakmak çoğu zaman olanaksız; bir yörünge periyodunda en iyi an bulunur ve Δv yamalı konik sınırlar içindedir:
//      Ay'dan kaçış alt sınırı (v_kaçış − v_dairesel ≈ 680 m/s) < Δv < Apollo 11 TEI'si (1.000,6 m/s, daha hızlı ~60 saatlik dönüş için)
//   3) metin: yeter / yetmez / serbest dönüş
import fs from 'fs';
import * as EO from '../js/earth.js';
import * as E from '../js/engine.js';
import { makeLive } from '../js/live.js';
import { Mission, twoStageDesign } from '../js/mission.js';
import { returnPerigee, solveReturn, solveReturnWindow, dvLeftMps } from '../js/abort.js';
import { abortSummary } from '../js/aytext.js';
import { makeRef, integrate } from './nbody_ref.js';

let ok = true;
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); ok = ok && !!c; };
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url));
const ab = (f) => { const b = rd(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const defs = JSON.parse(rd('data/designs_default.json')), SPK = ab('data/de440s.bsp'), PCK = ab('data/moon_pa_de440_200625.bpc'), eo = JSON.parse(rd('data/earth_orient.json'));
EO.loadEarthOrientation(eo); const { L } = makeLive(SPK, PCK, eo, defs.tStart); E.setMoonZone(E.SOI_M);
// görevi uçur, anları kaydet
const M = new Mission({ design: twoStageDesign(defs.profiles.APOLLO.design), landing: 'zem' }); M.P.tLimit = Infinity;
const snap = {}, seen = new Set();
for (;;) { const r = M.gen.next(); if (r.done) break; for (const e of M.events) if (!seen.has(e)) { seen.add(e); const s = M.P.s.toFrame('N'); snap[e.key] ||= { t: s.t, r: s.r, v: s.v }; } if (snap.LOI_END && snap['SEP-EOM'] && snap['MCC-2']) break; }
// çözümden bağımsız perije: ayrı yazılmış N-cisim referansı (nbody_ref.js) girişten hemen önceye kadar tümlenir, oradaki oskülatör perije (km)
const REF = makeRef(L);
const hpRef = (t, r, v, tEntry) => {
  const { y, v: w } = integrate(REF, t, r, v, tEntry - 900, { atol: 1e-6, rtol: 1e-11, hmax: 3600 }), n = E.norm(y), en = E.dot(w, w) / 2 - E.MU_E / n, h2 = E.norm(E.cross(y, w)) ** 2;
  return h2 / E.MU_E / (1 + Math.sqrt(1 + (2 * en * h2) / E.MU_E ** 2)) - E.R_E;
};

// 1) çeviri yolculuğu
for (const k of ['SEP-EOM', 'MCC-2']) {
  const s = snap[k], t0 = performance.now(), sol = solveReturn(s.t, s.r, s.v), chk = hpRef(s.t, s.r, s.v.map((x, i) => x + sol.dv[i]), sol.tEntry);
  console.log(`  ${k}: Δv ${sol.dvMag.toFixed(1)} m/s, perije ${sol.hp.toFixed(1)} km (referans ${chk.toFixed(1)}), giriş ${((sol.tEntry - s.t) / 86400).toFixed(2)} gün sonra (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  check(sol.ok && !sol.free && sol.dvMag > 1 && sol.dvMag < 200 && Math.abs(chk - 40) < 5 && sol.tEntry > s.t + 86400, `${k}: çeviri yolculuğundan dönüş birkaç on m/s, 40 km boşluk perijesi ayrı yazılmış N-cisim referansıyla doğrulanır`);
}
// 1b) en küçük çözüm: 60 yönlü küre ızgarasında bağımsız tarama (yalnız returnPerigee ile) daha ucuz bir yakış bulamamalı.
// TLI'dan 0,3 gün sonra iki yerel çözüm vardır: doğrudan geri dönüş (~109 m/s) ve Ay'ı dolanan dönüş (~13 m/s); arama eskiden birincisine oturuyordu.
{
  const s0 = snap['SEP-EOM'], Q = new E.Propagator(new E.State(s0.t, s0.r, s0.v, 'N'), E.dummyVehicle(), 60, 1, { nbody: true }); Q.runUntil(s0.t + 0.3 * 86400);
  const s = { t: Q.s.t, r: Q.s.r.slice(), v: Q.s.v.slice() }, sol = solveReturn(s.t, s.r, s.v), chk = hpRef(s.t, s.r, s.v.map((x, i) => x + sol.dv[i]), sol.tEntry);
  let best = Infinity;
  for (let i = 0; i < 60; i++) {
    const z = 1 - 2 * (i + 0.5) / 60, p = i * 2.399963, q = Math.sqrt(1 - z * z), d = [q * Math.cos(p), q * Math.sin(p), z];
    for (let m = 0.003; m < Math.min(best, 0.12); m *= 1.25) if (returnPerigee(s.t, s.r, s.v.map((x, k) => x + m * d[k])).rp <= E.R_E + 40) { best = m; break; }
  }
  check(sol.ok && sol.dvMag < 20 && sol.dvMag <= best * 1000 * 1.001 && Math.abs(chk - 40) < 10, `TLI + 0,3 gün: en küçük Δv ${sol.dvMag.toFixed(1)} m/s; bağımsız yön taramasının en iyisi ${(best * 1000).toFixed(1)} m/s (perije, N-cisim referansı: ${chk.toFixed(1)} km)`);
}
// 2) Ay yörüngesi
{
  const s = snap.LOI_END, rs = E.sub(s.r, E.moonPos(s.t)), vs = E.sub(s.v, E.moonVel(s.t)), rn = E.norm(rs), vc = Math.sqrt(E.MU_M / rn), vesc = Math.sqrt(2 * E.MU_M / rn);
  const t0 = performance.now(), w = solveReturnWindow(s.t, s.r, s.v), [rB, vB] = (() => { const P = new E.Propagator(new E.State(s.t, s.r, s.v, 'N'), E.dummyVehicle(), 60, 1, { nbody: true }); P.runUntil(w.tBurn); return [P.s.r, P.s.v.map((x, i) => x + w.dv[i])]; })(), chk = hpRef(w.tBurn, rB, vB, w.tEntry);
  console.log(`  LLO (${(rn - E.R_M).toFixed(0)} km, |v| ${E.norm(vs).toFixed(3)} km/s): en iyi an +${((w.tBurn - s.t) / 60).toFixed(0)} dk / periyot ${(w.period / 60).toFixed(0)} dk, Δv ${w.dvMag.toFixed(1)} m/s, giriş ${((w.tEntry - w.tBurn) / 86400).toFixed(2)} gün sonra (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  check(w.ok && w.period > 100 * 60 && w.period < 130 * 60 && w.tBurn >= s.t && w.tBurn <= s.t + w.period, 'LLO: bir yörünge periyodu (~2 saat) içinde yakış anı bulunur');
  check(w.dvMag > (vesc - vc) * 1000 && w.dvMag < 1000.6, `LLO: Δv kaçış alt sınırının (${((vesc - vc) * 1000).toFixed(0)} m/s) üstünde, Apollo 11 TEI'sinin (1.000,6 m/s) altında`);
  check(Math.abs(chk - 40) < 5, `LLO dönüşü 40 km boşluk perijesini tutturur (N-cisim referansı: ${chk.toFixed(1)} km)`);
}
// kalan Δv birimi (m/s): park yörüngesinde TLI + Ay yörünge + iniş kademeleri, roket denklemiyle
{
  const d = twoStageDesign(defs.profiles.APOLLO.design), st = d.STAGES, m = st.reduce((a, x) => a + x.dry + x.prop, 0), v = dvLeftMps(st, 0, m, st[0].prop);
  const ref = st.reduce((a, x, j) => { let pl = 0; for (let i = j + 1; i < st.length; i++) pl += st[i].dry + st[i].prop; const m0 = x.dry + x.prop + pl; return a + x.isp * 9.80665 * Math.log(m0 / (m0 - x.prop)); }, 0);
  check(Math.abs(v - ref) < 1e-6 && v > 5000 && v < 9000, `kalan Δv m/s cinsinden (${v.toFixed(0)} m/s = Σ Isp·g0·ln(m0/m1))`);
}
// 3) metin
{
  const utc = (t) => `T${t}`, base = { t: 0, utc };
  const good = abortSummary({ ...base, now: { ok: true, dvMag: 40, tEntry: 8e5, tBurn: 0 }, win: { ok: true, dvMag: 35, tEntry: 9e5, tBurn: 600, period: 21600 }, dvLeft: 2500 });
  const bad = abortSummary({ ...base, now: { ok: false }, win: { ok: true, dvMag: 802, tEntry: 5e5, tBurn: 2340, period: 7140 }, dvLeft: 300 });
  const free = abortSummary({ ...base, now: { ok: true, free: true, hp: 13, tEntry: 7e5 }, dvLeft: 100 });
  check(good.kind === 'good' && /35 m\/s gerekli/.test(good.title) && good.rows.length === 3 && /\+10 dk/.test(good.rows[1][1]), 'yeter: en küçük (en iyi an) Δv ile karşılaştırılır');
  check(bad.kind === 'bad' && /yetmez/.test(bad.title) && /tek yakışla dönüş yok/.test(bad.rows[0][1]), 'yetmez; şimdi olanaksızsa söylenir');
  check(free.kind === 'good' && /Serbest dönüş/.test(free.title), 'serbest dönüş: yakış gerekmez');
  const halo = abortSummary({ ...base, now: { ok: true, dvMag: 945, tEntry: 8e5, tBurn: 0 }, win: null, dvLeft: 2000, halo: true });
  check(halo.rows.some(([k, v]) => k === 'Kapsam' && /tek yakışlık/.test(v)), 'halo/NRHO: okumanın kapsamı (yalnız tek yakış) açıkça yazılır');
}
{ // yakıtı LOI'de biten uçuş hemen sonlanır: LOI-2 beklenmez (0,05 s'lik ~30.000 adım)
  const Y = new Mission({ design: structuredClone(defs.profiles.APOLLO.design) }); Y.P.tLimit = Infinity; Y.veh.stages[Y.veh.stages.length - 1].prop *= 0.1;
  let n = 0; while (!Y.done && !Y.gen.next().done) n++;
  check(Y.result && Y.result.stranded && Y.fuelOut.length === 1 && n < 15000, `yakıtı LOI'de biten uçuş LOI-2'yi beklemeden sonlanır (${n} adım)`);
}
console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
