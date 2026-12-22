// ZEM/ZEV iniş yasası (Node 20+): cd web && node test/test_inisyasasi.js
//  1) Yasa tek başına: itki = zemAccel − g, araç yerçekiminde bağımsız RK4 ile sürülür → kapıya istenen konum ve hızla varır (yerçekimi bir kez sayılır)
//  2) Tam görev (Apollo, tek ve iki kademe): yaklaşma ve son iniş kapılarında konum ve hız hedefte (ateşleme hizası: test_attitude.js, test_dynamics6.js)
import { Mission, zemAccel, twoStageDesign, GATE_HI, GATE_LO } from '../js/mission.js';
import { canli } from './gorevucus.js';
import { check, enCok, bitir, okuJson } from './denetim.js';

// ---------------------------------------------------------------- 1) yasa
{
  const g = [0.0002, 0, -0.00162], pf = [-0.7, 0, 1.5], vf = [0.045, 0, -0.035];                       // km, km/s
  for (const [ad, p0, v0, T] of [['frenleme', [-60, 0.4, 9], [0.9, -0.004, -0.02], 120], ['kısa yol', [-3, -0.1, 2.4], [0.11, 0.002, -0.05], 35]]) {
    let p = p0.slice(), v = v0.slice(); const dt = 0.01, son = 0.5, n = Math.round((T - son) / dt);
    const ek = (a, b, k) => a.map((x, i) => x + b[i] * k);
    const f = (t, q, w) => { const itki = ek(zemAccel(q, w, pf, vf, T - t), g, -1); return ek(itki, g, 1); };   // araca etkiyen: itki + yerçekimi
    for (let i = 0; i < n; i++) {
      const t = i * dt, a1 = f(t, p, v), v2 = ek(v, a1, dt / 2), p2 = ek(p, v, dt / 2), a2 = f(t + dt / 2, p2, v2), v3 = ek(v, a2, dt / 2), p3 = ek(p, v2, dt / 2),
        a3 = f(t + dt / 2, p3, v3), v4 = ek(v, a3, dt), p4 = ek(p, v3, dt), a4 = f(t + dt, p4, v4);
      p = p.map((x, k) => x + (dt / 6) * (v[k] + 2 * v2[k] + 2 * v3[k] + v4[k])); v = v.map((x, k) => x + (dt / 6) * (a1[k] + 2 * a2[k] + 2 * a3[k] + a4[k]));
    }
    // kapıya 0,5 s kala durum, doğrusal ivmeli yolun aynı andaki kapalı çözümüyle (sondan geriye) karşılaştırılır
    const a0 = zemAccel(p0, v0, pf, vf, T), j = a0.map((x, k) => (2 * (vf[k] - v0[k] - x * T)) / (T * T)), aT = a0.map((x, k) => x + j[k] * T);
    const pB = pf.map((x, k) => x - vf[k] * son + 0.5 * aT[k] * son ** 2 - (j[k] * son ** 3) / 6), vB = vf.map((x, k) => x - aT[k] * son + 0.5 * j[k] * son ** 2);
    enCok(`${ad}: kapıya varış konumu`, 1000 * Math.hypot(...p.map((x, k) => x - pB[k])), 0.01, 'm');
    enCok(`${ad}: kapıya varış hızı`, 1000 * Math.hypot(...v.map((x, k) => x - vB[k])), 0.01, 'm/s');
  }
}

// ---------------------------------------------------------------- 2) tam görev
const D0 = okuJson('../data/designs_default.json'), APOLLO = D0.profiles.APOLLO.design;
for (const [ad, design] of [['tek kademe', APOLLO], ['iki kademe', twoStageDesign(APOLLO)]]) {
  canli(D0.tStart);
  const M = new Mission({ design, landing: 'zem' }), kapi = {}; M.P.tLimit = Infinity;
  while (!M.done && !M.gen.next().done) { const f = M.P.phase; if ((f === 'YAKLASMA' || f === 'SON_INIS') && !kapi[f]) kapi[f] = M.localNav(); }
  const hiz = (K, G) => Math.hypot(K.v[0] - G.vx, K.v[1], K.v[2] - G.vz) * 1000, yer = (K, G) => Math.hypot(K.p[0] - G.x, K.p[1], K.p[2] - G.z) * 1000;
  enCok(`${ad}: yaklaşma kapısında hız hatası`, hiz(kapi.YAKLASMA, GATE_HI), 2, 'm/s'); enCok(`${ad}: yaklaşma kapısında konum hatası`, yer(kapi.YAKLASMA, GATE_HI), 10, 'm');
  enCok(`${ad}: son iniş kapısında hız hatası`, hiz(kapi.SON_INIS, GATE_LO), 1, 'm/s'); enCok(`${ad}: son iniş kapısında konum hatası`, yer(kapi.SON_INIS, GATE_LO), 5, 'm');
  check(`${ad}: iniş yumuşak`, M.result?.ok === true && M.result.grade === 'ok');
}
bitir('test_inisyasasi', 14);
