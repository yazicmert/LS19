// Apollo profili (Ay bekleme = LLO; görev tasarımı, design.js):
//   1) aydınlanma penceresi: iniş yerinde Güneş ~12° yükselirken iniş -> t_L
//   2) varış: t_L'de iniş yerini içeren LLO düzleminde (β ile döndürülmüş, J2 düğüm kaymasıyla geri alınmış) periselen; geriye yayınımla Dünya
//      perijesine (h_park, i hedefi) Newton (uP, β)
//   3) TLI sonlu yakış (designtli.js)   4) fırlatma fazlaması -> t_P kaydırması (designphase.js)
import * as E from './engine.js';
import { fmt } from './format.js';
import { SUN_EL_TARGET, apolloArrival, findLandingWindow, periselVel } from './designmoon.js';
import { scanBack, solveBack } from './designback.js';
import { designAt } from './designtli.js';
import { launchRecord, phaseToLaunch, tliRecord } from './designphase.js';
import { raiseOutput } from './designraise.js';
import { doiDv, pdiDv, sizeLander } from './designvehicle.js';

const GRID = [];                                 // (uP, β) başlangıç tahminleri, derece
for (const b of [-25, -10, 0, 10, 25]) for (let u = 0; u < 360; u += 15) GRID.push([u, b]);

// ızgaranın en iyi beş adayından Newton'la çözülenler, sırayla (üretecin her adımı bir çözüm ya da null)
function* arrivalGuesses(K, tP, inc) {
  const cands = scanBack(K, tP, inc, GRID); yield null;
  for (const c of cands.slice(0, 5)) yield solveBack(K, tP, c.x, inc);
}
// tP'de Dünya'ya geri bağlanan ilk varış: eğimler sırayla denenir -> { x0, incT } ya da null
function* findArrival(K, tP, log) {
  for (const inc of K.incList) {
    for (const sb of arrivalGuesses(K, tP, inc)) { yield; if (sb) return { x0: sb.x, incT: inc }; }
    log(`  i=${inc}° ile çözüm yok, eğim artırılıyor`, 0.1);
  }
  return null;
}
// İlk varış anı çözümsüzse (geri yörünge perijeye oturmuyor ya da aktarma 180°'ye çok yakın: TLI hedeflemesi takılıyor) varış birkaç saat geciktirilir
// (Güneş saatte 0,5° yükselir)
function* firstDesign(K, tP0, log) {
  let arr = null, sol = null, tP = tP0;
  for (const dh of [0, 4, 8, 12, 16]) {
    tP = tP0 + dh * 3600;
    if (dh) { log(`  varış ${dh} saat geciktiriliyor`, 0.12); yield; }
    arr = yield* findArrival(K, tP, log);
    if (!arr) continue;
    sol = designAt(K, tP, arr.x0, arr.incT, (m) => log(m, 0.2)); yield;
    if (sol) break;
  }
  if (!arr) throw new Error('Varış geometrisi çözülemedi');
  log(`Geri çözüm: uP=${fmt(arr.x0[0], 2)}°, β=${fmt(arr.x0[1], 2)}°, eğim ${arr.incT}°`, 0.15); yield;
  if (!sol) throw new Error('TLI tasarımı yakınsamadı');
  return { ...arr, sol, t: tP };
}

export function* designApollo(K, tFrom, log) {
  K.arrState = (tP, x) => apolloArrival(K, tP, x[0], x[1]);
  const vp = periselVel(K), loiDv = vp - Math.sqrt(E.MU_M / K.R_LLO);
  sizeLander(K, loiDv, log);
  const landAfter = 4.35 * 86400 + (K.N_REV - 2) * K.P_LLO, tL = findLandingWindow(tFrom + landAfter, K.moonSite);
  log(`Aydınlanma penceresi: iniş ~${E.utcString(tL)} (Güneş ${SUN_EL_TARGET}° yükseklikte)`, 0.05); yield;
  const first = yield* firstDesign(K, tL - 700 - (K.N_REV + 0.5) * K.P_LLO, log);
  const { sol, opt, chain } = yield* phaseToLaunch(K, log, {
    ...first, sayRaise: true,
    frac: (it) => Math.min(0.85, 0.2 + it * 0.07),
    window: () => [-3 * 3600, Infinity],
    *rescan(t, x0, say) {                        // kaydırmadan sonra eski başlangıç tahmini yakınsamayabilir
      for (const sb of arrivalGuesses(K, t, first.incT)) {
        yield;
        const s = sb && designAt(K, t, sb.x, first.incT, say);
        if (s) return { sol: s, x0 };
      }
      return { sol: null, x0 };
    },
    report: (it, o) => `Fazlama ${it + 1}: fırlatma ${E.utcString(o.t_launch)}, azimut ${fmt(o.az, 1)}°, kaydırma ${fmt(o.delta / 60, 2)} dk`,
  });
  return {
    profile: 'APOLLO',
    TLI: tliRecord(sol),
    ARRIVAL: { t_P: sol.t_P, rP: sol.rP, vP: sol.vP, uP: sol.xArr[0], beta: sol.xArr[1], vp, kind: 'peri' },
    LAUNCH: launchRecord(K, opt),
    t_L: K.tLof(sol.t_P), inc: first.incT, label: E.utcString(opt.t_launch),
    DV: { ...(chain ? { RAISE: chain.dv * 1000 } : {}), TLI: sol.dvTli * 1000, LOI: loiDv * 1000, DOI: doiDv(K) * 1000, PDI: pdiDv(K) * 1000 },
    ...(chain ? raiseOutput(K, chain, opt.t_ins) : {}),
  };
}
