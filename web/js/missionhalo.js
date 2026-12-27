// Görev otopilotu: halo yörüngesi (mission.js'ten ayrıldı; Mission'a karıştırılır): giriş, istasyon tutma, ayrılış, transfer düzeltmeleri.
import * as E from './engine.js';
import { burnTime, closeGap } from './missionmath.js';
import { fmt } from './format.js';
const { add, sub, scale, norm, unit } = E;

export class MissionHalo {
  haloRefGeo(t) { const [r, v] = this.halo.state(t); return [add(r, E.moonPos(t)), add(v, E.moonVel(t))]; }
  skTimes() {
    const H = this.D.HALO, nrho = H.preset === 'NRHO92' || (H.stats && H.stats.rpKm < 20000);
    const dt = nrho ? H.T : H.T / 4, out = [];
    for (let t = H.tNri + (nrho ? 0.5 : 0.25) * H.T; t < this.D.DEP.t - 0.2 * dt; t += dt) out.push({ t, tTgt: Math.min(t + dt, this.D.DEP.t) });
    return out;
  }
  // hedef hız: halo referansının hızı (t0–t1 boyunca doğrusal ara değer)
  haloVel(t0, t1) {
    const v0 = this.halo.state(t0)[1], v1 = this.halo.state(t1)[1];
    return (t) => { const s = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))); return add(scale(v0, 1 - s), scale(v1, s)); };
  }
  // halo girişi: hıza hedef halo hızı; yönelim ateşlemeden önce hız açığına göre hizalanır
  *nri() {
    const P = this.P, { ARRIVAL, DV } = this.D;
    const tb = burnTime(this.veh, DV && DV.NRI ? DV.NRI / 1000 : 0.3), tIgn = ARRIVAL.t_P - tb / 2;
    P.phase = 'SUZULME'; this.tNext = tIgn; P.hMaxCoast = 600;
    yield* this.until(tIgn - 300);
    P.hMaxCoast = 20;
    const vAim = this.haloVel(tIgn, tIgn + 1.5 * tb + 60);
    yield* this.approach(tIgn, (Pp) => unit(sub(vAim(Pp.s.t), Pp.s.seleno()[1])));
    const t0 = P.s.t, t1 = t0 + 1.5 * tb + 60, vT = this.haloVel(t0, t1), gap = (Pp) => sub(vT(Pp.s.t), Pp.s.seleno()[1]);
    P.phase = 'NRI'; P.hMaxBurn = 0.2;
    this.log(`NRI ateşleme: halo yörüngesine giriş (${this.D.HALO.name})`, 'NRI');
    const met = yield* this.burn('NRI', t1, (Pp) => closeGap(gap(Pp), this.veh), (Pp) => norm(gap(Pp)) < 0.0004);
    this.attMode = null;
    const [rs] = P.s.seleno(), rr = this.halo.state(P.s.t)[0];
    this.log(met ? `NRI tamam: referansa uzaklık ${fmt(norm(sub(rs, rr)), 2)} km` : `NRI yarım kaldı: referansa uzaklık ${fmt(norm(sub(rs, rr)), 2)} km`, 'NRI_END');
    P.phase = 'HALO'; P.hMaxCoast = 1800;
  }
  *haloOps() {
    const D = this.D, refFn = (t) => this.haloRefGeo(t);
    const sks = this.skTimes();
    for (let i = 0; i < sks.length; i++) {
      yield* this.mcc({ name: 'SK-' + (i + 1), tBurn: sks[i].t, tTarget: sks[i].tTgt, ref: refFn, minDv: 0.01, coast: 'HALO' });
    }
    // ayrılış: LLO varış noktasını hedefle (sonlu yakış, tasarımın Δv'si başlangıç tahmini)
    const dv0 = D.DEP.dv, tb = burnTime(this.veh, norm(dv0)), tTarget = D.LLO.tP;
    const ref = () => [add(D.DEP.rP2, E.moonPos(tTarget)), add(D.DEP.vP2, E.moonVel(tTarget))];
    yield* this.mcc({ name: 'DEP', tBurn: D.DEP.t - tb / 2, tTarget, ref, coast: 'TRANSFER', dv0 });
    // DEP → LLO transferinde rota düzeltmeleri (TCM): ayrılış yakışının hatası (ör. 0,7 m/s) 3,5 günde perilünü ±50 km kaydırır, 2,5 m/s Ay'a çarptırır.
    // Her biri aynı LLO varış noktasını (konum + zaman) hedefler; gereken Δv eşiğin altındaysa yakılmaz (Artemis II ilk dış yol düzeltmesini rota zaten doğru olduğu için iptal etti).
    for (const c of this.tcmTimes()) yield* this.mcc({ name: c.key, tBurn: c.t, tTarget, ref, minDv: c.min, coast: 'TRANSFER' });
  }
  // DEP → LLO düzeltme zamanları: DEP + 12 sa, LLO − 12 sa, LLO − 5 sa; eşikler 0,05 / 0,05 / 0,1 m/s (v). Kısa transferde birbirine 6 sa'ten yakın olanlar düşer.
  tcmTimes() {
    const D = this.D; if (!this.halo || !D.DEP || !D.LLO) return [];
    const H = 3600, t0 = D.DEP.t, t1 = D.LLO.tP, out = [];
    for (const [t, min] of [[t0 + 12 * H, 0.05], [t1 - 12 * H, 0.05], [t1 - 5 * H, 0.1]]) {
      if (t < t0 + 2 * H || t > t1 - 3 * H || (out.length && t < out[out.length - 1].t + 6 * H)) continue;
      out.push({ t, min });
    }
    return out.map((c, i) => ({ ...c, key: 'TCM-' + (i + 1) }));
  }
}
