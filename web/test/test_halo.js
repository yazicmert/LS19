// Halo yörüngeleri (js/halo.js): CR3BP üyesinin özellikleri ve gerçek efemerise taşınan başvuru. Başvurunun doğruluğu tam uçuş modelinde
// istasyon tutmasız yayılımla sınanır: referanstan sapma günlerce kilometre mertebesinde kalmalı.
import * as E from '../js/engine.js';
import * as H from '../js/halo.js';
import { canli } from './gorevucus.js';
import { check, enCok, bitir, okuJson, uzunluk, fark } from './denetim.js';

const def = okuJson('../data/design_default.json'), tDep = def.design.t_L - 86400;
canli(def.tStart);
const icinde = (x, [a, b]) => x >= a && x <= b;
//   periyot (gün), perilün, apolün (km), kararlılık indisi ν (NRHO ~1,3; L1/L2 halo yüzlerce), sapma sınırı 1/3/6/10 gün (km)
const BEK = { NRHO92: { P: [6.55, 6.57], rp: [3150, 3400], ra: [70500, 72000], nu: [1, 2], s: [1, 2, 5, 5], kp: 1500 },
  L2S13: { P: [14.7, 14.9], rp: [49000, 51500], ra: [74000, 76000], nu: [400, 700], s: [0.1, 0.1, 0.1, 0.5], kp: 6000 },
  L1N10: { P: [11.85, 12.05], rp: [49500, 52000], ra: [63000, 65000], nu: [800, 1300], s: [0.1, 0.1, 0.2, 2], kp: 6000 } };
for (const [key, b] of Object.entries(BEK)) {
  const orb = H.haloMember(H.HALO_PRESETS[key]), s = orb.stats, atis = [];
  check(`${key}: periyot ${s.periodDays.toFixed(3)} gün, Ay'a ${s.rpKm.toFixed(0)}–${s.raKm.toFixed(0)} km, ν ${orb.stability.toFixed(1)}`, icinde(s.periodDays, b.P) && icinde(s.rpKm, b.rp) && icinde(s.raKm, b.ra) && icinde(orb.stability, b.nu));
  const ref = H.ephemerisHalo(orb, tDep, 2, { log: (m) => atis.push(m) }), son = /süreksizliği ([\d.e+-]+) km, hız ([\d.e+-]+)/.exec(atis[atis.length - 1] || '');
  check(`${key}: çoklu atış yakınsar (${atis.length} yineleme, son süreksizlik ${son ? son[1] : '-'} km)`, !!son && +son[1] < 1e-2 && +son[2] < 1e-2);
  const p = ref.perilune(tDep - 0.3 * orb.T * 375000, tDep + 0.3 * orb.T * 375000);
  check(`${key}: kalkış perilünü hedeften ${((p.t - tDep) / 60).toFixed(0)} dk, ${p.r.toFixed(0)} km`, Math.abs(p.t - tDep) < 2 * 3600 && Math.abs(p.r - s.rpKm) < b.kp);
  const t = ref.tNri, [r0, v0] = ref.state(t), P = new E.Propagator(new E.State(t, r0, v0, 'M'), E.dummyVehicle(), 1800);
  [1, 3, 6, 10].forEach((g, i) => { P.runUntil(t + g * 86400); enCok(`${key}: tam modelde ${g} gün sonra referanstan sapma`, uzunluk(fark(P.s.seleno()[0], ref.state(t + g * 86400)[0])), b.s[i], 'km'); });
}
bitir('test_halo', 21);
