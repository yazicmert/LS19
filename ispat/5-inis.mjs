// 5) Ay'a iniş: (a) bir iniş, motorun kaydettiği itkiyle bağımsız kodda yeniden uçurulur; (b) aynı görev tohumlu hatalarla defalarca uçurulur (Monte Carlo).
import { parentPort, isMainThread } from 'node:worker_threads';
import { makeLive } from '../web/js/live.js';
import { BODIES } from '../web/js/ephem.js';
import { Mission } from '../web/js/mission.js';
import { flyDispersed } from '../web/js/nominalrun.js';
import { summarize, mcText } from '../web/js/mcstats.js';
import { baslik, satir, bitir, say, sec, hizli, jpl, json, boy, topla, ayCekimi, ayDonus, paylas, cekirdek } from './ortak.mjs';

const J = jpl(), hazir = json('designs_default.json'), TASARIM = hazir.profiles.APOLLO.design, kur = () => makeLive(J.spk, J.pck, J.eo, hazir.tStart);

// PDI'dan (motorlu inişin başı) temasa: her adımda motorun itkisi (kN), yönü ve kütle alınır; konum ve hız burada yeniden hesaplanır
function yenidenUcur() {
  const K = kur(), M = new Mission({ design: TASARIM, nav: { seed: 1 } }), P = M.P, GM = Object.fromEntries(BODIES.map((b) => [b.id, b.gm])), adim = []; P.tLimit = Infinity;
  while (!M.events.some((e) => e.key === 'PDI')) M.adim();
  const T0 = P.s.t, bas = P.s.seleno().flat(), arac = M.veh.active, yakit0 = arac.prop, once = { m: M.veh.mass() };
  P.onStep = (Q, h, gaz) => { adim.push({ h, F: gaz * arac.T, u: [...Q.lastU], m: once.m }); once.m = M.veh.mass(); once.s = [P.s.t, ...P.s.seleno().flat()]; };
  while (M.adim() !== 'DONE' && !M.events.some((e) => e.key === 'ENGINE_STOP'));                 // motor kesmeye dek (sonrası ayakların yere değişi)
  const [T1, ...son] = once.s, akis = 1 / (arac.isp * 9.80665e-3), topF = adim.reduce((s, a) => s + a.F * a.h * akis, 0);
  const ivme = (t, r, { F, u, m }, dt) => {
    const et = K.et0 + t - hazir.tStart, ay = ayDonus(K.pck.angles(et)[0]), a = ay.ters(ayCekimi(ay.duz(r), GM[301], 60)), A = K.spk.ssb(301, et)[0];
    for (const id of [399, 10]) { const R = topla(K.spk.ssb(id, et)[0], A, -1), d = topla(R, r, -1), k = GM[id] / boy(d) ** 3, q = GM[id] / boy(R) ** 3; for (let j = 0; j < 3; j++) a[j] += k * d[j] - q * R[j]; }
    return topla(a, u, F / (m - F * akis * dt));
  };
  let t = T0, r = bas.slice(0, 3), v = bas.slice(3);                                             // klasik 4. mertebe Runge–Kutta, motorun adımlarıyla
  for (const a of adim) {
    const h = a.h, k1 = ivme(t, r, a, 0), k2 = ivme(t + h / 2, topla(r, v, h / 2), a, h / 2), k3 = ivme(t + h / 2, topla(topla(r, v, h / 2), k1, h * h / 4), a, h / 2), k4 = ivme(t + h, topla(topla(r, v, h), k2, h * h / 2), a, h);
    r = r.map((x, j) => x + h * v[j] + h * h / 6 * (k1[j] + k2[j] + k3[j])); v = v.map((x, j) => x + h / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])); t += h;
  }
  return { sure: T1 - T0, n: adim.length, zaman: Math.abs(t - T1), dr: boy(topla(r, son, -1)) * 1000, dv: boy(topla(v, son.slice(3), -1)) * 1000, yakit: yakit0 - arac.prop, topF };
}

if (!isMainThread) parentPort.on('message', (seed) => { kur(); parentPort.postMessage(flyDispersed(TASARIM, 'zem', { seed, tliSigma: 1, nav: true })); });
else {
  const n = sec(0, 100, 1000);
  baslik("5) Ay'a iniş", 'motorlu inişin hareket denklemi doğrudur ve iniş, seyrüsefer ile motor kesme hatalarına dayanır.',
    `aynı itki kaydı ayrı yazılmış Ay çekimiyle yeniden uçurulur${n ? `; sonra ${n} görev, her biri başka hatalarla, park yörüngesinden temasa dek uçurulur. ${cekirdek} çekirdek` : ''}.`);
  const Y = yenidenUcur(); console.log(`Yeniden uçurma: ${say(Y.sure, 0)} s motorlu iniş, ${Y.n} adım`);
  satir('Motor kesmede konum farkı', `${say(Y.dr)} m`, '1 m', Y.dr < 1 && Y.zaman < 1e-3);
  satir('Motor kesmede hız farkı', `${say(Y.dv)} m/s`, '0,01 m/s', Y.dv < 0.01);
  satir('Yakıt: tank / itkinin toplamından', `${say(Y.yakit, 1)} / ${say(Y.topF, 1)} kg`, 'fark 0,1 kg', Math.abs(Y.yakit - Y.topF) < 0.1);
  if (!hizli) {
    const S = summarize(await paylas(import.meta.url, Array.from({ length: n }, (_, k) => k + 1))), T = mcText(S, { tliSigma: 1, nav: true });
    console.log(`${T.title}`); T.rows.forEach(([a, b]) => console.log(`  ${a}: ${[].concat(b).join(' · ')}`));
    satir(`${n} iniş: başarı oranının %95 alt sınırı`, `%${say(100 * S.ci[0], 1)} (${S.ok}/${S.n})`, 'en az %90', S.ci[0] >= 0.9);
  }
  console.log(''); bitir();
}
