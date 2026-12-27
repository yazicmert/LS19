// Beklenmedik uçuşlar ve onları kuran arayüz sürücüleri (Node 20+): cd web && node test/test_ucuselle.js
//  1) Yakıtı LOI'de biten Ay yörünge kademesi ayrılır, LOI ve DOI iniş kademesiyle hedefe tamamlanır
//  2) Elle uçuş: erken kademe ayırma, inişte devralma (optimal ve ZEM/ZEV), temas ışığından sonra tırmanma, süzülerek çarpma, uzak iniş, yakıtsız yörüngede kalma
//  3) Ayrılan kademe yüzeyde durur; worker'da birbirini geçen kurulumlar karışmaz
//  4) Fırlatma penceresi taraması ve profil karşılaştırması: hata görünür, durdurma çalışır, başkasının efemeris kaynağına dokunulmaz
import { sade } from './sade.js';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as E from '../js/engine.js';
import * as EO from '../js/earth.js';
import { makeLive } from '../js/live.js';
import { zemLeg, Mission, twoStageDesign } from '../js/mission.js';
import { Dyn6 } from '../js/attctl.js';
import { initConic } from '../js/conic.js';
import { verdict, sumSonuc } from '../js/aytext.js';
import { parca } from './parca.js';

let fail = 0, nCheck = 0; const check = (ok, name, detail = '') => { nCheck++; console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
await initConic();
const ab = (f) => { const b = fs.readFileSync(new URL(f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const SPK = ab('../data/de440s.bsp'), PCK = ab('../data/moon_pa_de440_200625.bpc'), eo = JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url)));
EO.loadEarthOrientation(eo);
const ALL = JSON.parse(fs.readFileSync(new URL('../data/designs_default.json', import.meta.url))), APOLLO = twoStageDesign(ALL.profiles.APOLLO.design);
const mk = (landing = 'zem', opts = {}) => { E.setMoonZone(E.SOI_M); makeLive(SPK, PCK, eo, ALL.tStart); const M = new Mission({ design: APOLLO, landing, ...opts }); M.attachHistory(); return M; };
const go = (M, t, ctl = null) => { while (M.P.s.t < t - 1e-9 && !M.done) if (M.advance(t, 1e9, ctl) === 'DONE') break; };
const has = (M, key) => M.events.some((e) => e.key === key), ev = (M, key) => M.events.find((e) => e.key === key) || { msg: '' };
const goTo = (M, key) => { while (!has(M, key) && !M.done) go(M, M.P.s.t + 5); };
const alt = (M) => E.norm(M.P.s.seleno()[0]) - M.site.r, num = (s, re) => +((sade(s).match(re) || [])[1] ?? NaN);
// elle kumanda: dikey hızı vz(), yatay hızı sıfıra götürür
const hover = (M, vz) => () => {
  const { v, Rf } = M.localState(), r = M.P.s.seleno()[0], z = E.unit(r), a = [-0.2 * v[0], -0.2 * v[1], E.MU_M / E.dot(r, r) + 1.0 * (vz() - v[2])];
  const u = [0, 1, 2].map((i) => Rf[0][i] * a[0] + Rf[1][i] * a[1] + z[i] * a[2]); return [Math.min(1, (E.norm(u) * M.veh.mass()) / M.veh.active.T), E.unit(u)];
};
const P = parca({ yakit: 9, elle: 8, opt: 10, zem: 12, temas: 8, worker: 12, tarama: 3, kacik: 10, dusus: 14, serbest: 12 });

if (P('yakit')) {
  console.log('yakıtı yakış ortasında biten kademe');
  const M = mk('opt', { tliDisp: { sigma: 10.6, seed: 3 }, nav: { seed: 3 * 7919 } }); M.P.tLimit = Infinity; while (!M.gen.next().done);
  const pLoi = num(ev(M, 'LOI_END').msg, /aposelen ([\d.]+)/), pDoi = num(ev(M, 'DOI_END').msg, /periselen ([\d.]+)/), hPdi = num(ev(M, 'PDI').msg, /irtifa ([\d.]+)/);
  check(has(M, 'STAGE_OUT') && M.debris.length === 2 && ev(M, 'SEP2').t < ev(M, 'DOI').t, 'boş yörünge kademesi LOI sırasında fark edilip ayrılır', ev(M, 'STAGE_OUT').msg);
  check(pLoi < 125 && pDoi < 16 && pDoi > 13 && hPdi < 16, 'LOI ve DOI iniş kademesiyle hedefe varır (eskiden aposelen 180+ km, PDI 110+ km)', `aposelen ${pLoi}, DOI periseleni ${pDoi}, PDI ${hPdi} km`);
  check(M.result.ok && M.result.prop > 240, 'iniş başarılı', `kalan ${M.result.prop.toFixed(0)} kg`);
}

if (P('elle')) {
  console.log('elle uçuş: erken ayırma, çarpma, uzak iniş, yörüngede kalma');
  { const M = mk(); goTo(M, 'TLI_CUT'); go(M, M.P.s.t + 60); M.setAuto(false, M.P.s.t); M.manualSeparate(M.P.s.t); M.setAuto(true, M.P.s.t); const tS = M.t_sep;
    goTo(M, 'MCC-1');
    check(M.veh.k === 1 && M.debris.length === 1 && M.veh.active.prop > 800, 'TLI kademesi elle ayrıldıysa otopilot yörünge kademesini atmaz', `kademe ${M.veh.k}, ${M.veh.active.prop.toFixed(0)} kg`);
    check(Math.abs(ev(M, 'SEP-EOM').t - tS) > 60 && M.stage.rot && !M.separateStage(0) && M.veh.k === 1, 'ayrılan kademenin işleri elle ayırma anına göre yürür; separateStage(0) başka kademe atmaz');
    // aynı uçuştan süzülerek çarpma: alçak yörüngede elle geri yakış
    const t = M.P.s.t, rs = E.scale(E.unit([1, 0.3, 0.2]), E.R_M + 40), h = E.unit(E.cross(rs, [0, 0, 1])), vs = E.scale(h, 1.45);
    M.setAuto(false, t); M.P.s = new E.State(t, E.add(rs, E.moonPos(t)), E.add(vs, E.moonVel(t)), 'N'); M.P.h = 60; M.P.hMaxCoast = 60; M.hist.length = 0; M.pushHist();
    const Q = new E.Propagator(M.P.s.copy(), E.dummyVehicle(), 0.25, 1, { nbody: true }); Q.runUntil(t + 5000, null, (p) => E.norm(p.s.seleno()[0]) <= M.site.r);
    const [r, v] = Q.s.seleno(), vz = (E.dot(v, r) / E.norm(r)) * 1000;
    while (!M.done && M.P.s.t < t + 5000) go(M, M.P.s.t + 60, () => [0, M.manualDir('RETRO')]);
    const a = M.surf ? M.hist.find((x) => Math.abs(x.t - M.surf.t0) < 1e-6) : null, d = a ? (E.norm(E.sub(a.r, E.moonPos(a.t))) - M.site.r) * 1000 : NaN;
    check(M.done && Math.abs(d) < 5 && Math.abs(M.surf.t0 - Q.s.t) < 0.5 && Math.abs(M.result.v_mps[2] - vz) < 1, '60 s adımlarla süzülürken çarpma anı bulunur (kayıt yüzeyde, hız ince adımlı başvuruyla aynı)', `yükseklik ${d.toFixed(1)} m, dikey hız ${M.result.v_mps[2].toFixed(1)} / ${vz.toFixed(1)} m/s`); }
  { const M = mk(); M.setAuto(false, M.P.s.t); while (M.veh.k < 2) M.manualSeparate(M.P.s.t);
    const t = M.P.s.t, s = E.unit(M.site.icrf(t)), e = E.unit(E.cross(s, [0, 0, 1])), th = 400 / M.site.r, up = E.add(E.scale(s, Math.cos(th)), E.scale(e, Math.sin(th))), rs = E.scale(up, M.site.r + 0.001), vs = E.add(E.cross(E.omegaMoon(t), rs), E.scale(up, -0.001));
    M.P.s = new E.State(t, E.add(rs, E.moonPos(t)), E.add(vs, E.moonVel(t)), 'N'); M.P.h = 0.02; M.P.att = new Dyn6(up, e); M.hist.length = 0; M.pushHist();
    const hold = M.holdDir(); for (let q = t; !M.done && q < t + 20;) { q += 1 / 30; go(M, q, () => [0, up]); }
    const R = M.result; check(R && R.tilt_deg < 0.5 && Math.hypot(R.v_mps[0], R.v_mps[1]) < 0.02 && R.grade === 'ok' && Math.hypot(...R.posErr_m) > 3e5, 'iniş yerinden 400 km uzakta dik ve yumuşak temas öyle kaydedilir (eskiden 13° eğik, 0,5 m/s yatay)', R && `eğim ${R.tilt_deg.toFixed(2)}°, yatay ${Math.hypot(R.v_mps[0], R.v_mps[1]).toFixed(3)} m/s`);
    check(E.dot(hold, up) > 1 - 1e-9 && E.dot(M.manualDir('PRO'), up) < 0.9999, "'sabit' yön aracın o an baktığı yöndür"); }
  { const M = mk('zem'); M.setAuto(false, M.P.s.t); while (M.veh.k < 2) M.manualSeparate(M.P.s.t); const t = M.P.s.t, rs = [E.R_M + 100, 0, 0], vs = [0, Math.sqrt(E.MU_M / rs[0]), 0];
    M.P.s = new E.State(t, E.add(rs, E.moonPos(t)), E.add(vs, E.moonVel(t)), 'N'); M.veh.active.prop = 0; M.setAuto(true, t);
    check(M.stranded() && M.done && verdict(M.result).title === 'Yakıt bitti' && sumSonuc({ done: true, result: M.result }) === 'Yörüngede kaldı', 'yakıtsız yörüngede kalan araç "temas" sayılmaz'); }
}

const takeover = (land, h, wait) => {
  const M = mk(land); goTo(M, 'DOI_END'); while (alt(M) > h && !M.done) go(M, M.P.s.t + 1); while (!has(M, 'PDI')) go(M, M.P.s.t + 1); while (alt(M) > h && !M.done) go(M, M.P.s.t + 0.5);
  const t0 = M.P.s.t; M.setAuto(false, t0); go(M, t0 + wait, hover(M, () => 0)); const at = alt(M); M.setAuto(true, M.P.s.t); go(M, M.P.s.t + 900); return { M, at };
};
if (P('opt')) {
  console.log('inişte devralma: optimal güdüm');
  const { M, at } = takeover('opt', 2, 60), g = num(ev(M, 'GATE').msg, /irtifa ([\d.]+)/), R = M.result;
  check(has(M, 'REPLAN') && g < 245 && at > 1.2, 'süresi geçmiş plan o anki durumdan yeniden kurulur; son iniş yasası kapıda devreye girer', `devralma ${at.toFixed(2)} km, kapı ${g} m`);
  check(R.ok && Math.hypot(...R.posErr_m) < 50, 'iniş yerine yumuşak iner (eskiden 1,3 km uzağa 21 m/s yatay hızla çarpıyordu)', `${Math.hypot(...R.posErr_m).toFixed(1)} m, ${R.prop.toFixed(0)} kg`);
}
if (P('zem')) {
  console.log('inişte devralma: ZEM/ZEV');
  { // evre yasası tek başına: son 3 s'ye (yuvarlamayla 3,00…01 s'de) girince komut sıçramaz ve hedefe varır. Eskiden 2,95 s kala 3 s varmış gibi çözülüp gaz 0,58 → 0,75 sıçrıyordu
    const yasa = zemLeg(), pf = [-0.7, 0, 1.5], vf = [0.045, 0, -0.035], p = [-1.16, 0.01, 1.76], v = [0.09, -0.002, -0.028], h = 0.05; let once = null, adim = 0;
    for (let k = 0; k < 160; k++) { const a = yasa(8.0000001 - k * h, p, v, pf, vf); if (once) adim = Math.max(adim, E.norm(E.sub(a, once))); once = a; for (let i = 0; i < 3; i++) { p[i] += v[i] * h + 0.5 * a[i] * h * h; v[i] += a[i] * h; } }
    check(adim < 1.5e-4 && E.norm(E.sub(p, pf)) < 1e-3 && E.norm(E.sub(v, vf)) < 1e-3, 'ZEM/ZEV komutu son 3 saniyeye girerken sürekli, araç kapıya varır', `en büyük adım ${(adim * 1e3).toFixed(3)} m/s², ıska ${(E.norm(E.sub(p, pf)) * 1e3).toFixed(2)} m`); }
  for (const [h, w] of [[4, 60], [6, 20], [9, 40]]) { const { M, at } = takeover('zem', h, w), R = M.result; check(R.ok && Math.hypot(...R.posErr_m) < 50, `${h} km'de ${w} s elle uçuştan sonra iner`, `devralma ${at.toFixed(1)} km, hata ${Math.hypot(...R.posErr_m).toFixed(1)} m, yatay ${Math.hypot(R.v_mps[0], R.v_mps[1]).toFixed(2)} m/s, ${R.prop.toFixed(0)} kg`); }
}
// devralma güç durumda: yakıt da irtifa da boşa gitmeden inmeli. bos(): motorsuz düşüş; yana(): alçakta iniş yerinden uzağa kayıp durmak
const izle = (M) => { const h0 = alt(M); let top = 0; const t0 = M.P.s.t; while (!M.done && M.P.s.t - t0 < 1500) { go(M, M.P.s.t + 10); top = Math.max(top, alt(M) - h0); } const R = M.result || { v_mps: [9, 9, 9], posErr_m: [9e9] }; return { R, top, hata: Math.hypot(...R.posErr_m), oz: `${R.prop && R.prop.toFixed(0)} kg, yatay ${Math.hypot(R.v_mps[0], R.v_mps[1]).toFixed(2)} m/s, tepe +${Math.max(0, top).toFixed(2)} km` }; };
const inise = (land, h) => { E.setMoonZone(E.SOI_M); makeLive(SPK, PCK, eo, ALL.tStart); const M = new Mission({ design: APOLLO, landing: land }); M.attachHistory(); goTo(M, 'PDI'); while (alt(M) > h) go(M, M.P.s.t + 0.25); M.setAuto(false, M.P.s.t); return M; };
const bos = (land, h, s) => { const M = inise(land, h); go(M, M.P.s.t + s, () => [0, M.P.att.axis()]); M.setAuto(true, M.P.s.t); return izle(M); };
if (P('dusus')) {
  console.log('motorsuz düşüşten sonra devralma: ZEM/ZEV');
  for (const [h, s, kg] of [[5, 1, 280], [4.8, 5, 280], [3, 1, 280], [9, 20, 280], [6, 20, 200]]) { const r = bos('zem', h, s); check(r.R.ok && r.hata < 50 && r.R.prop > kg && r.top < 1, `${h} km'de ${s} s: iner, tırmanmaz, yakıt kalır`, r.oz); }
}
if (P('serbest')) {
  console.log('motorsuz düşüşten sonra devralma: serbest güdüm');
  for (const h of [5, 0.6]) { const r = bos('free', h, 1); check(r.R.ok && r.hata < 50, `${h} km'de 1 s: kapıya yatık varıp yana kaymaz`, r.oz); }
}
if (P('kacik')) {
  console.log('alçakta iniş yerinden uzakta devralma');
  for (const [land, h] of [['opt', 0.15], ['zem', 0.05]]) {
    const M = inise(land, h), t0 = M.P.s.t, sinir = (x, m) => Math.max(-m, Math.min(m, x));
    go(M, t0 + 60, () => { const { p, v, Rf } = M.localState(), r = M.P.s.seleno()[0], z = E.unit(r), vt = M.P.s.t - t0 > 35 ? 0 : 0.02, a = [sinir(0.1 * (vt - v[0]), 4e-4), sinir(-0.1 * v[1], 4e-4), E.MU_M / E.dot(r, r) + 0.8 * (sinir(0.1 * (h - p[2]), 0.01) - v[2])];
      const u = [0, 1, 2].map((i) => Rf[0][i] * a[0] + Rf[1][i] * a[1] + z[i] * a[2]); return [Math.min(1, (E.norm(u) * M.veh.mass()) / M.veh.active.T), E.unit(u)]; });
    const L = M.localState(), uzak = Math.hypot(L.p[0], L.p[1]) * 1000; M.setAuto(true, M.P.s.t); const r = izle(M);
    check(uzak > 400 && r.R.ok && r.hata < 50, `${land}: ${(h * 1000).toFixed(0)} m yukarıda ${uzak.toFixed(0)} m yandan iniş yerine döner (eskiden 35–49 m/s yatay hızla çarpıyordu)`, r.oz);
  }
}
if (P('temas')) {
  console.log('temas ışığından sonra tırmanma');
  const M = mk('opt'); goTo(M, 'PDI'); while (alt(M) > 0.16) go(M, M.P.s.t + 0.5);
  M.setAuto(false, M.P.s.t); let dip = false; const c = hover(M, () => (dip ? 0.004 : -Math.max(0.0006, 0.08 * alt(M)))), t0 = M.P.s.t;
  while (!M.done && M.P.s.t - t0 < 200 && !(dip && M.padAlt() > 40)) { go(M, M.P.s.t + 0.1, c); if (M.contact) dip = true; }
  check(dip && !M.contact && M.padAlt() > 40, 'araç yeniden yükselince temas ışığı söner');
  M.setAuto(true, M.P.s.t); const n = M.events.length; go(M, M.P.s.t + 200); const stop = M.events.slice(n).find((e) => e.key === 'ENGINE_STOP'), h = stop ? num(stop.msg, /araç ([\d.]+) m/) : NaN;
  check(h < 2.05 && M.result.ok, 'otopilot motoru yalnız sondalar yerdeyken durdurur (eskiden 60 m yukarıda)', `${h} m, dikey ${M.result.v_mps[2].toFixed(2)} m/s`);
}

if (P('worker')) {
  console.log('ayrılan kademe ve worker');
  { const M = mk(); go(M, M.P.s.t + 1); const t = M.P.s.t, rs = [0, E.R_M + 30, 0], vs = [1.4, 0, 0], S = M.prop(new E.State(t, E.add(rs, E.moonPos(t)), E.add(vs, E.moonVel(t)), 'E'), E.dummyVehicle(), 60);
    const Q = new E.Propagator(S.s.copy(), E.dummyVehicle(), 0.5, 1, { nbody: true }); Q.runUntil(t + 6000, null, (p) => E.norm(p.s.seleno()[0]) <= E.R_M);
    M.debris.push({ id: 0, kind: 'orb', name: 'Kademe', P: S, q: [0, 0, 0, 1], rot: null, t });
    M.log('gelecek', 'X'); M.events.at(-1).t = t + 90000; const h = (x, tt) => E.norm(E.sub(x.r, E.moonPos(tt))) - E.R_M;
    const a = M.debrisAt(t + 600), b = M.debrisAt(t + 86400), end = ev(M, 'DEBRIS_END');
    check(a.length === 1 && b.length === 1 && Math.abs(h(b[0], t + 86400)) < 1e-6 && Math.abs(end.t - Q.s.t) < 2, 'yüzeye varan kademe çarpma noktasında kalır (Ay\'ın içinden geçmez)', `çarpma ${(end.t - t).toFixed(0)} s, başvuru ${(Q.s.t - t).toFixed(0)} s`);
    check(M.events.every((e, i) => !i || e.t >= M.events[i - 1].t) && /Ay yüzeyine çarptı/.test(end.msg) && 'q' in b[0] && b[0].kind === 'orb', 'çarpma günlüğe zaman sırasıyla yazılır'); }
  const out = [], wait = []; let slow = false;
  globalThis.fetch = async (u) => { const p = fileURLToPath(String(u)); if (!fs.existsSync(p)) return new Response('', { status: 404 }); const b = fs.readFileSync(p); if (slow && /y\d+\.bin/.test(p)) await new Promise((r) => setTimeout(r, 500)); return new Response(b); };
  globalThis.self = globalThis; globalThis.onmessage = null; globalThis.postMessage = (m) => { out.push(m); for (const w of wait.splice(0)) if (w.f(m)) w.r(m); else wait.push(w); };
  const until = (f) => new Promise((r, j) => { wait.push({ f, r }); setTimeout(() => j(new Error('worker yanıt vermedi')), 15000).unref(); });
  await import('../js/worker.js'); const send = (data) => globalThis.onmessage({ data }), D = ALL.profiles.APOLLO.design, Y = 365 * 86400;
  send({ cmd: 'init', startMs: ALL.startMs, tStart: ALL.tStart, design: D, landing: 'zem' }); await until((m) => m.type === 'ready' || m.type === 'error');
  out.length = 0; slow = true;
  send({ cmd: 'design', startMs: ALL.startMs + Y * 1000, tStart: ALL.tStart + Y, design: { ...D, label: 'A' }, landing: 'opt' }); await new Promise((r) => setTimeout(r, 20));
  send({ cmd: 'design', startMs: ALL.startMs, tStart: ALL.tStart, design: { ...D, label: 'B' }, landing: 'zem' }); await new Promise((r) => setTimeout(r, 2500));
  const rd = out.filter((m) => m.type === 'ready' || m.type === 'error');
  { // iz: çarpmadan sonrası ve geri sarılan gelecek gönderilmez
    slow = false; let n = 0; const iz = []; send({ cmd: 'clock', manual: true });
    const adim = async (k = 1) => { let s; for (let i = 0; i < k; i++) { const p = until((m) => m.type === 'state' && m.step === n); send({ cmd: 'step', dt: 1, n }); s = await p; n++; if (s.trailReset) iz.length = 0; iz.push(...s.trail); } return s; };
    const ol = (k) => rd[0].plan.find((q) => q.key === k).t, kur = (t) => { send({ cmd: 'seek', t }); send({ cmd: 'pause', on: false }); send({ cmd: 'autoWarp', on: false }); send({ cmd: 'warp', value: 100 }); };
    kur(ol('MCC-1') + 7200); await adim(5); send({ cmd: 'auto', on: false }); send({ cmd: 'manual', mode: 'NML' }); send({ cmd: 'warp', value: 10 }); await adim(4); send({ cmd: 'manual', throttle: 1 }); await adim(12); send({ cmd: 'manual', throttle: 0 }); send({ cmd: 'warp', value: 100 }); await adim(20);
    check(iz.length > 3 && iz.every((x, i) => !i || x.t > iz[i - 1].t), 'elle uçuşa geçince geri sarılan fiziğin gelecekteki iz noktaları atılır (iz zamanı hep ileri)', iz.length + ' nokta');
    kur(ol('LOI-2') + 4000); send({ cmd: 'auto', on: false }); send({ cmd: 'warp', value: 10 }); send({ cmd: 'manual', mode: 'RETRO' }); await adim(4); send({ cmd: 'manual', throttle: 1 }); await adim(8); send({ cmd: 'manual', throttle: 0 }); send({ cmd: 'warp', value: 1000 });
    let s; do s = await adim(); while (!s.done && n < 400); await adim(4); const tc = s.result && s.result.t, son = iz.at(-1), h = (x) => (E.norm(E.sub(x.r, E.moonPos(x.t))) - Math.hypot(...E.sub(s.r, E.moonPos(s.t)))) * 1000;
    check(s.done && Math.abs(son.t - tc) < 1e-6 && iz.every((x) => h(x) > -30), 'çarpmada iz temas anında ve yüzeyde biter (eskiden 38 s sonrasına, 4,7 km derine uzanıyordu)', `son nokta çarpma ${(son.t - tc).toFixed(1)} s, ${h(son).toFixed(0)} m`);
  }
  { // iletilerin davranışı: duraklat, sınırlı hızlandırma, elle saat, elle itki
    let son = null; const yaz = globalThis.postMessage, uyu = (ms) => new Promise((r) => setTimeout(r, ms)); globalThis.postMessage = (m) => { if (m.type === 'state') son = m; yaz(m); };
    send({ cmd: 'design', startMs: ALL.startMs, tStart: ALL.tStart, design: D, landing: 'zem' }); const t0 = (await until((m) => m.type === 'ready')).t0;
    send({ cmd: 'clock', manual: false }); send({ cmd: 'autoWarp', on: false }); send({ cmd: 'warp', value: 100 }); send({ cmd: 'pause', on: false }); await uyu(500); const t1 = son.t;
    send({ cmd: 'pause', on: true }); await uyu(150); const t2 = son.t; await uyu(400);
    check(t1 > t0 + 5 && son.t === t2, 'worker: oynatınca saat ilerler, duraklatınca durur', `${(t1 - t0).toFixed(0)} s, sonra ${(son.t - t2).toFixed(1)} s`);
    const U = son.t + 120; send({ cmd: 'warp', value: 1000, until: U }); send({ cmd: 'pause', on: false }); await uyu(900);
    check(son.t <= U + 1e-6 && son.t > t2 + 60, 'worker: hızlandırma verilen anı geçmez', `sınıra ${(U - son.t).toFixed(1)} s`);
    send({ cmd: 'pause', on: true }); send({ cmd: 'warp', value: 10 }); send({ cmd: 'clock', manual: true }); send({ cmd: 'pause', on: false }); const t3 = son.t; send({ cmd: 'step', dt: 1, n: 1 }); const dt = son.t - t3;
    send({ cmd: 'auto', on: false }); const dv0 = son.dv; send({ cmd: 'manual', mode: 'PRO', throttle: 1 }); for (let i = 0; i < 20; i++) send({ cmd: 'step', dt: 1, n: 2 + i });
    check(Math.abs(dt - 10) < 1e-6 && son.dv > dv0 + 0.01, 'worker: elle saatte 1 sn × 10 = 10 s; elle itki Δv harcar', `${dt.toFixed(3)} s, ${((son.dv - dv0) * 1000).toFixed(0)} m/s`);
    // 'sabit' seçiliyken otopilot açılıp kapanınca araç o anki yönünü tutar (eskiden hız yönüne dönüyordu)
    const eks = (q) => [2 * (q[0] * q[2] + q[3] * q[1]), 2 * (q[1] * q[2] - q[3] * q[0]), 1 - 2 * (q[0] ** 2 + q[1] ** 2)], aci = (a, b) => Math.acos(Math.max(-1, Math.min(1, E.dot(E.unit(a), E.unit(b))))) * 180 / Math.PI, kos = (k, dt = 1) => { for (let i = 0; i < k; i++) send({ cmd: 'step', dt, n: 100 + i }); };
    send({ cmd: 'manual', throttle: 0, mode: 'RADOUT' }); kos(60); send({ cmd: 'manual', mode: 'HOLD' }); kos(1); const h0 = eks(son.q); send({ cmd: 'auto', on: true }); kos(1, 0.1); send({ cmd: 'auto', on: false }); kos(60);
    check(son.manual.mode === 'HOLD' && aci(eks(son.q), h0) < 5 && aci(h0, son.v) > 15, "worker: otopilot aç/kapa sonrası 'sabit' kip yönü korur", `yön değişimi ${aci(eks(son.q), h0).toFixed(1)}°, hız yönüne ${aci(h0, son.v).toFixed(0)}°`);
    // iniş başladıktan sonra seçilen güdüm uçulan güdüm diye bildirilmez; baştan uçurunca geçerli olur
    const tP = D.t_L - 2015; send({ cmd: 'seek', t: tP + 60 }); kos(1); const g0 = son.landing; send({ cmd: 'landing', mode: 'opt' }); kos(1); const g1 = son.landing; send({ cmd: 'restart' }); kos(1);
    check(g0 === 'zem' && g1 === 'zem' && son.landing === 'opt', 'worker: inişte değişen seçim uçulan güdümü değiştirmez, yeni uçuşta geçerlidir', [g0, g1, son.landing].join(' → '));
    send({ cmd: 'manual', throttle: 0 }); send({ cmd: 'pause', on: true }); globalThis.postMessage = yaz; }
  check(rd.length === 1 && rd[0].design.label === 'B' && rd[0].tStart === ALL.tStart && rd[0].landing === 'zem', 'geç gelen eski kurulum son kurulumun üstüne yazmaz', rd.map((m) => m.type + ' ' + (m.design ? m.design.label : m.msg)).join(', '));
}

if (P('tarama')) {
  console.log('fırlatma penceresi taraması ve profil karşılaştırması');
  makeLive(SPK, PCK, eo, ALL.tStart); globalThis.location ??= { search: '' };
  const { S } = await import('../js/appstate.js'), { WindowScanner } = await import('../js/windowscan.js'), { ProfileCompare } = await import('../js/profilecompare.js');
  let last = null; const launch = { setDay: (rows, msg, busy, pick) => { last = { rows: rows.map((r) => ({ ...r })), msg, busy: !!busy, pick }; }, setScan: (rows, msg, busy) => { last = { rows: rows.map((r) => ({ ...r })), msg, busy: !!busy }; } };
  const D = { LAUNCH: { t_launch: ALL.tStart + 86400, lat: 28, lon: -80 }, STAGES: [{ prop: 1 }, { prop: 2 }], DV: {} };
  const scanner = () => { const w = new WindowScanner({ ui: { getConfig: () => ({ earth: { inc: 30 }, moon: {} }) }, launch, siteIncl: () => null, tOfUtcMs: (m) => m / 1000 - 1.79e9, missionEtWindow: () => [0, 1], dateStr: () => '2026-10-13' }); w.job = { run: async () => D, drop() {} }; return w; };
  S.designing = false; S.DESIGN = D; S.K = { eph: { ensure: async () => {} } }; globalThis.fetch = async () => { throw new Error('ağ yok'); };
  let w = scanner(); w.job.run = async () => { throw new Error('Falcon 9 bu yükü gönderemez'); }; await w.day();
  check(!last.busy && !w.scanning && /Fırsat bulunamadı: Falcon 9/.test(last.msg), 'hiç fırsat yoksa nedeni yazılır', last.msg);
  w = scanner(); w.noWorker = true; S.K.eph.ensure = async () => { throw new Error('2026.bin yüklenemedi'); }; await w.day(); S.K.eph.ensure = async () => {};
  check(!last.busy && /2026\.bin/.test(last.msg), 'efemeris indirilemezse tarama "sürüyor" kalmaz ve hatayı gösterir', last.msg);
  w = scanner(); let n = 0; w.job.run = async () => { if (n++) { w.cancel(); return null; } return D; }; await w.scan(4);
  check(last.rows.length === 1 && last.rows.every((r) => !r.busy) && last.msg === 'Tarama durduruldu.', 'durdurulan taramada yarım satır kalmaz');
  { const own = E.getProvider(), other = { ...own }; globalThis.fetch = () => new Promise(() => {}); w = scanner(); const p = w.day(); await new Promise((r) => setTimeout(r, 50)); E.setProvider(other); w.cancel(); const t0 = Date.now(); await p;
    check(Date.now() - t0 < 1000 && E.getProvider() === other, 'hava yanıtı beklenirken durdurulabilir ve sonradan kurulan efemeris kaynağı değişmez'); E.setProvider(own); }
  { const own = E.getProvider(), other = { ...own }; let ac; w = scanner(); w.noWorker = true; S.K.eph.ensure = () => new Promise((c) => { ac = c; }); const p = w.day(); await new Promise((r) => setTimeout(r, 20));
    w.cancel(); E.setProvider(other); ac(); await p; S.K.eph.ensure = async () => {};
    check(E.getProvider() === other, 'efemeris inerken durdurulan yedek tarama yeni görevin kaynağını ezmez'); E.setProvider(own); }
  const shown = []; let rocket = 'GENEL'; S.START_MS = ALL.startMs; const cache = new Map();
  const c = new ProfileCompare({ ui: { get rocket() { return rocket; }, getConfig: () => ({}), setCompare: (r) => shown.push(r.map((x) => ({ ...x }))) }, cachedDesign: (ms, cfg) => cache.get(ms + cfg.rocket + cfg.n) || null, designCache: cache, cacheKey: (ms, cfg) => ms + '|' + JSON.stringify(cfg), tOfUtcMs: () => 1e6, missionEtWindow: () => [0, 1] });
  c.job = { run: async () => { throw new Error('iniş aracı yakıtı yetmiyor'); }, drop() {} }; await c.run();
  check(shown.at(-1).every((r) => /yakıtı yetmiyor/.test(r.err)), 'karşılaştırma bitince başarısız profillerin nedeni tabloda kalır');
  rocket = 'F9'; c.refresh(); check(shown.at(-1).every((r) => !r.err), 'roket değişince eski neden görünmez');
  { // satır, tıklanınca kurulacak görevin aynısıdır: kullanıcının roketi (tanımıyla), iniş aracı, rampa, iniş yeri; süren hesap baştaki seçimle biter
    const sec = { ozel: { dry: 5000, tank: 90000, T: 900, isp: 450, P: 30000 }, lander: { dry: 900, tank: 2600, T: 30, isp: 320 }, site: { id: 87, name: 'LC-39A', lat: 28.608, lon: -80.604 }, moonSite: 'A15' }, gelen = [];
    let ui = sec; rocket = 'OZEL'; c.ui.getConfig = () => ui; c.job = { run: async (j) => { gelen.push(j.cfg); ui = { moonSite: 'A17' }; return { D: 1 }; }, drop() {} }; await c.run();
    check(gelen.length === 6 && gelen.every((g) => g.rocket === 'OZEL' && g.ozel === sec.ozel && g.lander === sec.lander && g.site === sec.site && g.moonSite === 'A15'), 'karşılaştırma seçili roketi, iniş aracını, rampayı ve iniş yerini kullanır; hesap sürerken değişen seçim karışmaz', gelen.length + ' profil');
  }
}
if (!P.bitir(nCheck)) fail++;
console.log(fail ? `HATA: ${fail}` : 'TAMAM'); process.exit(fail ? 1 : 0);
