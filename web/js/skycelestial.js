// Gök cisimlerinin ortak çizimleri (skyview.js'ten ayrıldı; World'e karıştırılır; görev ve Canlı Gökyüzü ortak): Dünya–Ay kütle merkezi, halo yolu ve
// L1/L2, dönüş eksenleri, Güneş'in yeri (çizimi gezegen3b/gunes.js). Gezegenler skyplanets.js.
import * as E from './engine.js';
import * as CR from './cr3bp.js';
import { K_EMB } from './camerarig.js';
import { cizgiYaz } from './temel3b/index.js';
import { gezegenOdagi } from './skyplanets.js';
import { sub, scale, norm } from './vec3.js';

const GUN = 86400, ORIJIN = [0, 0, 0];
const EMB_NOKTA = 400;                                                         // kütle merkezi çevresindeki yolun nokta sayısı (28 gün)
const yerlestir = (o, p, eye) => o.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
const uzakta = (c, R, eye) => norm(sub(c, eye)) > 6 * R;

export class SkyCelestial {
  updateCelestial(t, rm, eye) {
    const mode = this.cam.mode, embMode = mode === 'EMB' || mode === 'SYSTEM';
    this.updateEmb(t, rm, eye, embMode);
    this.updateHaloPath(rm, eye);
    this.updateLagrange(rm, eye, embMode);
    this.updateAxes(t, rm, eye, embMode);
    this.full = mode === 'SOLAR' || gezegenOdagi(this.cam);                     // Güneş sistemi çiziliyor
    this.updatePlanets(t, eye);
    // Güneş gerçek konumunda; etiketi diskin üstünde
    const sg = E.sunPos(t), sunR = this.placeSun(t, sg, rm, eye);
    this.placeLabel('sun', sg, mode === 'SOLAR' || (this.full && this.cam.focus.kind === 'planet'), 12 + Math.min(sunR, 400));
  }
  // Dünya ve Ay'ın kütle merkezi etrafındaki yolları (±14 gün, canlı efemeris)
  updateEmb(t, rm, eye, acik) {
    const emb = scale(rm, K_EMB);
    this.embEarth.visible = this.embMoon.visible = this.embMarker.visible = acik;
    if (acik) {
      if (!this.embT || Math.abs(t - this.embT) > 3 * 3600) this.sampleEmb(t);
      cizgiYaz(this.embEarth, this.embPts.map((q) => scale(q, -K_EMB)), emb, eye);
      cizgiYaz(this.embMoon, this.embPts.map((q) => scale(q, 1 - K_EMB)), emb, eye);
      yerlestir(this.embMarker, emb, eye);
    }
    this.placeLabel('emb', emb, acik && this.canvas.clientWidth > 700, -26);                // işaretin altında: Dünya'nın adı üstte, uzaktan ikisi aynı yerde; telefonda sığmaz
  }
  sampleEmb(t) {
    this.embT = t; this.embPts = [];
    for (let i = 0; i < EMB_NOKTA; i++) this.embPts.push(E.moonPos(t - 14 * GUN + (i * 28 * GUN) / (EMB_NOKTA - 1)));
  }
  // halo yolu: Ay'a göre (Ay'la birlikte taşınır)
  updateHaloPath(rm, eye) {
    const acik = !this.skyMode && !!this.haloPts && this.cam.mode !== 'SOLAR' && norm(sub(rm, eye)) > 12000;
    this.haloPath.visible = acik;
    if (acik) cizgiYaz(this.haloPath, this.haloPts, rm, eye);
  }
  updateLagrange(rm, eye, embMode) {
    const acik = !this.skyMode && (embMode || !!this.haloPts) && this.cam.mode !== 'SOLAR' && norm(sub(rm, eye)) > 30000;
    const l1 = scale(rm, CR.xL(1) + CR.MU), l2 = scale(rm, CR.xL(2) + CR.MU);
    this.lMarkers.forEach((m, i) => { m.visible = acik; yerlestir(m, i ? l2 : l1, eye); });
    this.placeLabel('lp', l1, acik, 8); this.placeLabel('lp2', l2, acik, 8);
  }
  // dönüş eksenleri (+ başlangıç meridyeni işareti)
  updateAxes(t, rm, eye, embMode) {
    const mode = this.cam.mode, cizilir = (odak, c, R) => mode !== 'OBS' && (mode === odak || embMode || (mode !== 'SOLAR' && uzakta(c, R, eye)));
    const dunya = cizilir('EARTH', ORIJIN, E.R_E), ay = cizilir('MOON', rm, E.R_M);
    this.earthAxis.visible = this.earthMer.visible = dunya;
    this.moonAxis.visible = this.moonMer.visible = ay;
    if (dunya) { const M = E.earthIcrfToItrf(t); this.drawAxis(this.earthAxis, this.earthMer, M[2], M[0], E.R_E, 1.3, ORIJIN, eye); }
    if (ay) this.drawAxis(this.moonAxis, this.moonMer, E.moonIcrfToPa(t)[2], E.moonIcrfToMe(t)[0], E.R_M, 1.35, rm, eye);
  }
  // kutup: dönme ekseni, mer: başlangıç meridyeninin ekvatordaki yönü; işaret yüzeyden merBoy · R uzaklığa dek
  drawAxis(eksen, isaret, kutup, mer, R, merBoy, c, eye) {
    cizgiYaz(eksen, [scale(kutup, -1.35 * R), scale(kutup, 1.35 * R)], c, eye);
    cizgiYaz(isaret, [scale(mer, R), scale(mer, merBoy * R)], c, eye);
  }
}
