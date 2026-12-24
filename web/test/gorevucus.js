// Görev testlerinin ortak parçası: canlı efemerisi kurar, görevi sonuna kadar uçurur ve olay sırasını, düzeltmeleri, temasın sonucunu denetler.
import { sade } from './sade.js';
import { makeLive } from '../js/live.js';
import { Mission } from '../js/mission.js';
import { check, cekirdekler, okuJson } from './denetim.js';

let K = null;
export const canli = (tStart) => { K ||= { ...cekirdekler(), eo: okuJson('../data/earth_orient.json') }; return makeLive(K.spk, K.pck, K.eo, tStart); };
export function ucur(opt) { const M = new Mission(opt); M.P.tLimit = Infinity; while (!M.done && !M.gen.next().done); return M; }

// sira: beklenen evreler (olay günlüğünde bu sırayla geçmeli) · dv: toplam Δv aralığı (m/s) · mcc: rota düzeltmelerinin toplam sınırı (m/s)
export function denetleUcus(ad, M, { sira, dv, mcc = 10, loi = null }) {
  const evre = M.events.map((e) => e.phase || ''), r = M.result || {}, toplam = M.P.dvUsed * 1000;
  let i = -1; const eksik = sira.filter((s) => { const k = evre.findIndex((e, j) => j > i && e.startsWith(s)); if (k < 0) return true; i = k; return false; });
  check(`${ad}: evreler sırayla (${sira.join(' → ')})${eksik.length ? '; eksik: ' + eksik : ''}`, !eksik.length && M.events.every((e, k) => !k || e.t >= M.events[k - 1].t - 1e-6));
  check(`${ad}: indi, çarpma ve yakıt bitmesi yok (${r.grade})`, r.ok === true && r.grade === 'ok' && !M.events.some((e) => /ÇARPMA|yakıtı .* bitti/.test(e.msg)));
  check(`${ad}: temas ${r.v_mps ? r.v_mps.map((v) => v.toFixed(2)) : '-'} m/s, hedeften ${r.posErr_m ? Math.hypot(...r.posErr_m).toFixed(1) : '-'} m, eğim ${(r.tilt_deg ?? NaN).toFixed(1)}°, kalan yakıt ${(r.prop ?? NaN).toFixed(0)} kg`,
    !!r.v_mps && r.v_mps[2] < 0 && r.v_mps[2] > -2 && Math.hypot(r.v_mps[0], r.v_mps[1]) < 0.3 && Math.hypot(...r.posErr_m) < 20 && r.tilt_deg < 6 && r.prop > 50);
  check(`${ad}: toplam Δv ${toplam.toFixed(1)} m/s (${dv[0]}–${dv[1]})`, toplam >= dv[0] && toplam <= dv[1]);
  const duz = M.events.map((e) => /^(?:MCC|TCM|SK)-?\d*: Δv=([\d.]+)/.exec(sade(e.msg))).filter(Boolean).reduce((s, m) => s + +m[1], 0);
  check(`${ad}: rota düzeltmeleri toplam ${duz.toFixed(2)} m/s (en çok ${mcc})`, duz <= mcc);
  if (loi) {
    const m = M.events.map((e) => /^(?:LOI|LLO girişi) tamam: periselen ([\d.]+) km, aposelen ([\d.]+) km/.exec(sade(e.msg))).find(Boolean);
    check(`${ad}: Ay yörüngesi ${m ? m[1] + ' × ' + m[2] : '-'} km (hedef ${loi} km dairesel, ±3)`, !!m && Math.abs(m[1] - loi) < 3 && Math.abs(m[2] - loi) < 3);
  }
  return r;
}
