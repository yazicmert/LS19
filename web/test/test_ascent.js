// Kalkış canlandırması (Node): cd web && node test/test_ascent.js
// ascent.js'in kinematik yolu gerçek bir tasarımın yörüngeye giriş durumuyla: rampada başlar (WGS-84 yüzeyi, Dünya ile döner), girişte konum ve hızla birleşir,
// irtifa tekdüze artar ve tipik çıkışa yakındır; kademe ayrılmaları gerçek zamanlardan ölçeklenir; arayüz sözleşmesi.
import fs from 'fs';
import * as E from '../js/engine.js';
import { makeLive } from '../js/live.js';
import { Mission } from '../js/mission.js';
import { buildAscent, scaleEvents } from '../js/ascent.js';
import { solveAscent, sampleAt, atmosphere } from '../js/ascentsim.js';
import { ROCKETS, ROCKET_IDS } from '../js/rockets.js';
import { LEGACY_SITE } from '../js/pads.js';
import { sceneSrc, playSrc, viewSrc } from './scenesrc.js';
import { register } from 'node:module';
import { appSrc } from './appsrc.js';

register('./importmap_loader.mjs', import.meta.url);
const { AscentPlayer } = await import('../js/ascentplay.js');          // rampa ve bulut verisi kalkis3b'den gelir (three)

let ok = true;
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); ok = ok && !!c; };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ab = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const DEF = JSON.parse(read('data/design_default.json')), D = DEF.design;
makeLive(ab(new URL('../data/de440s.bsp', import.meta.url)), ab(new URL('../data/moon_pa_de440_200625.bpc', import.meta.url)), JSON.parse(read('data/earth_orient.json')), DEF.tStart);
const M = new Mission({ design: D }), ins = { t: M.P.s.t, r: M.P.s.r.slice(), v: M.P.s.v.slice() };
const site = { lat: D.LAUNCH.lat ?? LEGACY_SITE.lat, lon: D.LAUNCH.lon ?? LEGACY_SITE.lon };
const P = buildAscent({ site, tLaunch: D.LAUNCH.t_launch, ins, icrfToItrf: E.earthIcrfToItrf, rE: E.R_E });
const norm = (a) => Math.hypot(...a), sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// jeodezik irtifa (WGS-84) — telemetrinin kullandığı
const geodH = (rIcrf, t) => {
  const M3 = E.earthIcrfToItrf(t), x = [0, 1, 2].map((i) => M3[i][0] * rIcrf[0] + M3[i][1] * rIcrf[1] + M3[i][2] * rIcrf[2]);
  const a = 6378.137, f = 1 / 298.257223563, e2 = f * (2 - f), p = Math.hypot(x[0], x[1]); let la = Math.atan2(x[2], p * (1 - e2)), h = 0;
  for (let k = 0; k < 8; k++) { const N = a / Math.sqrt(1 - e2 * Math.sin(la) ** 2); h = p / Math.cos(la) - N; la = Math.atan2(x[2], p * (1 - e2 * N / (N + h))); }
  return h;
};
check(Math.abs(P.T - (ins.t - D.LAUNCH.t_launch)) < 1e-6 && P.T > 500 && P.T < 700, `canlandırma süresi = giriş − fırlatma = ${P.T.toFixed(0)} s (tasarımın çıkış süresi)`);
const s0 = P.at(D.LAUNCH.t_launch - 10), s00 = P.at(D.LAUNCH.t_launch);
check(Math.abs(geodH(s0.r, D.LAUNCH.t_launch - 10)) < 0.01 && Math.abs(geodH(s00.r, D.LAUNCH.t_launch)) < 0.01, `rampada jeodezik irtifa ${(geodH(s0.r, D.LAUNCH.t_launch - 10) * 1000).toFixed(1)} m (WGS-84 yüzeyi)`);
const vRot = norm(s0.v);
check(Math.abs(vRot - 0.4651 * Math.cos(28.627 * Math.PI / 180)) < 0.003, `rampa Dünya ile döner: eylemsiz hız ${(vRot * 1000).toFixed(0)} m/s (ω·R·cos φ)`);
const s1 = P.at(ins.t - 1e-3);
check(norm(sub(s1.r, ins.r)) < 0.05, `girişte konum birleşir (fark ${(norm(sub(s1.r, ins.r)) * 1000).toFixed(1)} m)`);
const vr = dot(s1.v, ins.r) / norm(ins.r), dv = norm(sub(s1.v, ins.v));
check(Math.abs(vr) < 0.02 && Math.abs(norm(s1.v) - norm(ins.v)) / norm(ins.v) < 0.01 && dv < 0.15, `girişte hız: dikey ${(vr * 1000).toFixed(1)} m/s, büyüklük farkı %${(Math.abs(norm(s1.v) - norm(ins.v)) / norm(ins.v) * 100).toFixed(2)}, vektör farkı ${(dv * 1000).toFixed(0)} m/s`);
let mono = true, prev = -1; for (let k = 0; k <= 200; k++) { const h = P.at(D.LAUNCH.t_launch + P.T * k / 200).h; if (h < prev - 1e-9) mono = false; prev = h; }
const hMeco = P.at(D.LAUNCH.t_launch + 0.3 * P.T).h, h10 = P.at(D.LAUNCH.t_launch + 0.1 * P.T).h;
check(mono && hMeco > 40 && hMeco < 100 && h10 < 30, `irtifa tekdüze artar; τ=0,1'de ${h10.toFixed(0)} km, birinci kademe ayrılmasında (τ≈0,3) ${hMeco.toFixed(0)} km (tipik ~70 km)`);
const up = P.at(D.LAUNCH.t_launch + 2);
check(dot(up.dir, up.up) > 0.98, 'kalkışta itki yönü yerel düşeye yakın (dikey yükseliş)');
for (const id of ROCKET_IDS) {
  const A = ROCKETS[id].ascent, ev = scaleEvents(A.events, A.tIns, P.T);
  check(A && A.lv && A.tIns > 400 && ev.every((e, i) => e.tScaled > 0 && e.tScaled <= P.T + 1e-9 && (!i || e.t >= A.events[i - 1].t) && (e.cut != null || e.part)) && (A.approx || A.src),
    `${id}: kalkış modeli "${A.lv}", ${A.events.length} olay (gerçek giriş T+${Math.floor(A.tIns / 60)}:${String(A.tIns % 60).padStart(2, '0')} → ${P.T.toFixed(0)} s'ye ölçekli)${A.approx ? ', yaklaşık' : ''}`);
}
// ---------------------------------------------------------------- fiziksel çıkış (ascentsim.js)
console.log('fiziksel çıkış');
const atm0 = atmosphere(0), atm11 = atmosphere(11), atm50 = atmosphere(50);
check(Math.abs(atm0.p - 101325) < 1 && Math.abs(atm0.rho - 1.225) < 0.002 && Math.abs(atm11.p - 22700) < 300 && Math.abs(atm50.p - 79.8) < 2, `U.S. Standard Atmosphere 1976: 0 km ${atm0.rho.toFixed(3)} kg/m³, 11 km ${atm11.p.toFixed(0)} Pa, 50 km ${atm50.p.toFixed(1)} Pa`);
// Apollo 11 (NASA SP-4029 Apollo 11 Ascent Phase): S-IC kesme T+161,63 s 35,7 nmi (66,1 km), Dünya'ya göre 7.852 ft/s (2,393 km/s);
// S-II kesme T+548,22 s 101,1 nmi (187,2 km), 21.368 ft/s (6,513 km/s); giriş T+709,33 s
const SV = ROCKETS.SATURN_V.ascent, Ssv = solveAscent(SV.veh, { r0: 6373.2, r1: 6378.137 + 185, v1: 7.793, inc: 28.7, tEnd: SV.tIns });
const a1 = sampleAt(Ssv.samples, 161.6), a2 = sampleAt(Ssv.samples, 548.2);
check(Ssv.ok && Math.abs(a1.h - 66.1) / 66.1 < 0.1 && Math.abs(a1.vrel - 2.393) / 2.393 < 0.08, `Saturn V S-IC kesme: ${a1.h.toFixed(1)} km, ${a1.vrel.toFixed(3)} km/s (Apollo 11: 66,1 km, 2,393 km/s)`);
check(Math.abs(a2.h - 187.2) / 187.2 < 0.1 && Math.abs(a2.vrel - 6.513) / 6.513 < 0.03, `Saturn V S-II kesme: ${a2.h.toFixed(1)} km, ${a2.vrel.toFixed(3)} km/s (Apollo 11: 187,2 km, 6,513 km/s)`);
// gösterge (sim): çizilen yolun yayı görevin giriş noktasına sıkışsa da hız ve menzil benzetimin gerçek değerleridir. Apollo 11 (SP-4029): S-IC kesme menzili 50,529 nmi
// (93,6 km), S-II kesme 873,886 nmi (1.618 km); hız S-II kesmede 6,513 km/s (eskiden bantta 3,5 km/s ve 807 km görünüyordu)
{
  const Q = buildAscent({ site, tLaunch: ins.t - SV.tIns, ins, icrfToItrf: E.earthIcrfToItrf, rE: E.R_E, veh: SV.veh, tInsReal: SV.tIns, inc: 28.7 }), g = (t) => Q.at(Q.tLaunch + t).sim, b1 = g(161.6), b2 = g(548.2);
  check(Math.abs(b1.v / 2.393 - 1) < 0.05 && Math.abs(b2.v / 6.513 - 1) < 0.02 && Math.abs(b1.down / 93.6 - 1) < 0.2 && Math.abs(b2.down / 1618.4 - 1) < 0.08,
    `gösterge, Saturn V: S-IC kesme ${b1.v.toFixed(3)} km/s, ${b1.down.toFixed(0)} km; S-II kesme ${b2.v.toFixed(3)} km/s, ${b2.down.toFixed(0)} km (Apollo 11: 2,393 / 94; 6,513 / 1.618)`);
  const son = g(SV.tIns - 1e-3), wr = [-7.2921150e-5 * ins.r[1], 7.2921150e-5 * ins.r[0], 0]; let sicra = 0; for (let t = 1; t < SV.tIns; t++) sicra = Math.max(sicra, Math.abs(g(t).v - g(t - 1).v));
  check(g(0).v < 0.01 && Math.abs(g(0).vi - vRot) < 0.002 && Math.abs(son.vi - norm(ins.v)) < 1e-3 && Math.abs(son.v - norm(sub(ins.v, wr))) < 1e-3 && sicra < 0.06, `gösterge rampada 0 / ${(g(0).vi * 1000).toFixed(0)} m/s, girişte görevin hızı; 1 s'de en çok ${(sicra * 1000).toFixed(0)} m/s değişir`);
}
for (const id of ROCKET_IDS) {
  const A = ROCKETS[id].ascent, S = solveAscent(A.veh, { r0: 6373.2, r1: 6378.137 + 185, v1: 7.793, inc: 28.7, tEnd: A.tIns }), mq = S.maxQ;
  check(S.ok && Math.abs(S.h1 - A.veh.hSep) < 0.5 && mq.t > 40 && mq.t < 100 && mq.h > 8 && mq.h < 16 && mq.q > 20e3 && mq.q < 80e3, `${id}: güdüm hedefe varır (giriş ${A.tIns} s), birinci kademe ${S.h1.toFixed(1)} km'de ayrılır (gerçek ${A.veh.hSep}), max-Q T+${mq.t.toFixed(0)} s, ${mq.h.toFixed(1)} km, ${(mq.q / 1000).toFixed(0)} kPa (tipik 10–15 km)`);
}
const PP = buildAscent({ site, tLaunch: D.LAUNCH.t_launch, ins, icrfToItrf: E.earthIcrfToItrf, rE: E.R_E, veh: SV.veh, tInsReal: SV.tIns, inc: D.inc });
const e1 = PP.at(ins.t - 1e-3), e0 = PP.at(D.LAUNCH.t_launch + 0.3);
check(PP.physical && norm(sub(e1.r, ins.r)) < 0.05 && norm(sub(e1.v, ins.v)) < 0.005 && Math.abs(geodH(e0.r, D.LAUNCH.t_launch + 0.3)) < 0.05, `fiziksel yol görevin giriş durumuna oturur: konum farkı ${(norm(sub(e1.r, ins.r)) * 1000).toFixed(1)} m, hız farkı ${(norm(sub(e1.v, ins.v)) * 1000).toFixed(2)} m/s`);
check(dot(PP.at(D.LAUNCH.t_launch + 5).dir, PP.at(D.LAUNCH.t_launch + 5).up) > 0.999, 'fiziksel yol: dikey yükselişle başlar');
// kalkışta roket Dünya ile dönen rampanın üstünde dikey yükselir (yol ölçeği ve düzleme dik dönüş bileşeni yana kaydırmaz; önce T+13 s'de ~1,5 km)
for (const id of ['SATURN_V', 'SLS1', 'GENEL']) {
  const A = ROCKETS[id].ascent, Q = buildAscent({ site, tLaunch: D.LAUNCH.t_launch, ins, icrfToItrf: E.earthIcrfToItrf, rE: E.R_E, veh: A.veh, tInsReal: A.tIns, inc: D.inc });
  const off = (dt) => { const t = D.LAUNCH.t_launch + dt * Q.T / A.tIns, s = Q.at(t), pu = Q.padAt(t), d = sub(s.r, pu.map((c) => c * Q.R0)), up = dot(d, pu); return { h: up * 1000, side: norm(d.map((c, i) => c - up * pu[i])) * 1000, vRel: norm(s.vRel) * 1000 }; };
  const a = off(13), b = off(2), e1 = Q.at(ins.t - 1e-3);
  check(a.side < 10 && a.h > 150 && b.vRel < 30 && norm(sub(e1.r, ins.r)) < 0.05, `${id}: T+13 s'de ${a.h.toFixed(0)} m irtifada rampadan yana ${a.side.toFixed(1)} m (dikey kalkış); T+2 s yere göre hız ${b.vRel.toFixed(1)} m/s; girişte konum farkı ${(norm(sub(e1.r, ins.r)) * 1000).toFixed(1)} m`);
}
const html = read('index.html'), app = appSrc(), scene = sceneSrc(), rm = read('js/arac3b/roket.js');
check(/id="btnAscent"/.test(html) && /id="ascBar"/.test(html) && /data-asc="end"/.test(html), 'Uçuş adımında "Kalkışı izle"; oynatma çubuğu (hız, yörüngeye atla)');
check(/ascent\.tick\(dt\)/.test(app) && /cmd: 'seek', t: ui\.t0/.test(app) && /insState/.test(app), 'oynatma ana iş parçacığında; bitince görev girişten sürer');
check(/async kur\(spec\)/.test(scene) && /clippingPlanes/.test(scene) && /localClippingEnabled/.test(scene), 'sahne: tam roket, kademe ayrılması kesme düzlemiyle');
check(['booster', 'fairing', 'las'].every((k) => new RegExp(`part = '${k}'`).test(rm)) && /key === 'generic'/.test(rm.slice(rm.indexOf('export function makeLaunchVehicle'))), 'ayrılabilir parçalar etiketli (iticiler, kaporta, LAS); genel roketin de modeli var');
const ap = playSrc();
const pg = read('js/kalkis3b/zemin.js');
check(/new PadGround\(/.test(scene) && /USGSImageryOnly\/MapServer\/tile/.test(pg) && /s2cloudless_3857/.test(pg) && /CC BY 4\.0/.test(pg) && !/arcgisonline/.test(pg) && /elevation-tiles-prod\/terrarium/.test(pg) && /credit\(\)/.test(pg)
  && /models\/rockets\/ml\.glb/.test(scene) && fs.existsSync(new URL('../models/rockets/ml.glb', import.meta.url)),
  'rampa: NASA Mobile Launcher (SLS); çevresi çok çözünürlüklü açık lisanslı görüntü (Sentinel-2 cloudless 2016, CC BY 4.0; ABD rampalarında yakın plan USGS, kamu malı) ve Terrarium kabartması, atıflı (kalkis3b/zemin.js)');
check(/PLUME_COL/.test(scene) && /pAmb/.test(scene) && /diamonds\.value = 0\.32 \* pr/.test(scene) && ['saturnv', 'sls', 'vulcan'].every((lv) => Object.values(ROCKETS).some((r) => r.ascent.lv === lv && r.ascent.props.length === r.ascent.veh.stages.length)),
  'alev: ortam basıncıyla genişler, şok elmasları alçakta; renk o anki kademenin yakıtına göre (her kademenin yakıtı tanımlı)');
check(/A\.sky/.test(scene) && /Math\.sqrt\(2 \* 6378/.test(scene) && /skyFade/.test(scene) && /logdepthbuf_vertex/.test(scene) && !/depthTest: false/.test(scene.slice(scene.indexOf('async skyMaterial'), scene.indexOf('durum(o)'))),
  'gökyüzü: Preetham (three Sky), Güneş konumuna göre renk, irtifayla sönüm; ufkun ötesinde derinlik testli kubbe (log derinlik)');
check(/propagate\(d, dt\)/.test(ap) && /atmosphere\(alt\)\.rho/.test(ap) && /debris\.push/.test(ap) && /this\.kalkis\.yerlestir\(rel\)/.test(scene), 'ayrılan kademeler: ayrılma anındaki durumdan balistik (çekim + sürüklenme), takla atarak düşer');
// ayrılan kademe kalkıştan sonra yeniden belirmez: parça kimlikleri tekil (silinen parçanın kimliği yeni ayrılmaya geçmez) ve parçalar gerçek zaman ölçeğinde uçar
// (canlandırma süresi T gerçek giriş süresinden farklı olsa da: SLS 496 s / tasarım T) — kademe aracın altında kalır, tepesinden sonra düşer, bir daha yükselmez
check(/id: \+\+this\.debId/.test(ap) && !/id: this\.debris\.length/.test(ap) && /propagate\(d, dts \* k0\)/.test(ap) && /c \/ k0 \+ back\[k\]/.test(ap), 'ayrılan parçalar: tekil artan kimlik, gerçek zaman ölçeğinde balistik');
for (const id of ['GENEL', 'SATURN_V', 'F9', 'VULCAN']) {
  const A = ROCKETS[id].ascent, Q = buildAscent({ site, tLaunch: D.LAUNCH.t_launch, ins, icrfToItrf: E.earthIcrfToItrf, rE: E.R_E, veh: A.veh, tInsReal: A.tIns, inc: D.inc });
  const k0 = A.tIns / Q.T, ev = scaleEvents(A.events, A.tIns, Q.T).find((e) => e.cut != null), me = { path: Q }, prop = AscentPlayer.prototype.propagate;
  let t = Q.tLaunch + ev.tScaled; const s0 = Q.at(t), d = { r: s0.r.slice(), v: s0.v.map((c, k) => c / k0 - 0.004 * s0.dir[k]) };
  // sürüklenmesiz (iki cisim) uçuşun tepesi: gerçek parça bunun altında, ama yakınında kalmalı
  const GM = 398600.4418, r0 = norm(d.r), h0 = r0 - Q.R0, vr = d.r.reduce((a, x, k) => a + x * d.v[k], 0) / r0, L2 = r0 * r0 * (norm(d.v) ** 2 - vr * vr), en = norm(d.v) ** 2 / 2 - GM / r0, e2 = Math.sqrt(Math.max(0, 1 + (2 * en * L2) / (GM * GM)));
  const hVak = vr <= 0 ? h0 : (-GM / (2 * en)) * (1 + e2) - Q.R0, t00 = t; let omur = Infinity;
  let above = 0, hMax = -1, fell = false, rose = false, hPrev = -1; const dt = 0.25;
  while (t < Q.tIns - 1 && !d.gone) {
    prop.call(me, d, dt * k0); t += dt; if (d.gone) omur = (t - t00) * k0;
    const h = norm(d.r) - Q.R0, hr = norm(Q.at(t).r) - Q.R0;
    if (h > hr + 0.5) above++;
    if (hPrev >= 0 && h < hPrev - 1e-6) fell = true; else if (fell && h > hPrev + 1e-3) rose = true;
    hMax = Math.max(hMax, h); hPrev = h;
  }
  check(above === 0 && !rose, `${id}: ayrılan kademe (T ${Q.T.toFixed(0)} s, gerçek ${A.tIns} s) hiç aracın üstüne çıkmaz, tepesi ${hMax.toFixed(0)} km, düşerken yeniden yükselmez${d.gone ? ', yere iner' : ''}`);
  check(hMax > h0 && hMax <= hVak + 0.5 && hMax - h0 > 0.5 * Math.min(hVak - h0, 1e9) && omur > 10, `${id}: ayrılan kademe balistik uçar: ${h0.toFixed(0)} km'den ${hMax.toFixed(0)} km'ye (havasız ${hVak.toFixed(0)} km)`);
}
// "Kalkışı izle" yeniden basılınca çift başlamaz: oynatıcı yüklenirken ikinci başlatmayı, sahne de yerini yeni çağrı alan kurulumu yok sayar; beklemeler sahneye dokunmadan önce
{
  const av = viewSrc(), iGen = av.indexOf('if (gen !== this.cagri) return false;'), iAdd = av.indexOf('this.arac.roketTak(L.root)'), body = av.slice(iGen, av.indexOf('  hava(c)'));
  check(/this\.active \|\| this\.starting/.test(ap) && /finally \{ this\.starting = null;/.test(ap) && iGen > 0 && iAdd > iGen && !/\bawait\b/.test(body) && /delete this\.onbellek\[k\]/.test(av) && /btn\.disabled = true/.test(app),
    'kalkış kurulumu: çift başlatma korumalı (oynatıcı + sahne çağrı kimliği + düğme), yüklenemeyen model önbellekte kalmaz, Saturn V modeli gelmezse genel roket');
}
console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
