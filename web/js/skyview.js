// Canlı Gökyüzü (scene.js'ten ayrıldı; World'e karıştırılır): araçsız, gerçek saatle çizim kipi, odak cismi.
// Kütle merkezi, eksenler ve Güneş skycelestial.js; gezegenler skyplanets.js; yerden bakış gozlemci.js.
import * as E from './engine.js';
import { mixin } from './mixin.js';
import { SkyCelestial } from './skycelestial.js';
import { SkyPlanets } from './skyplanets.js';
import { SUN_I } from './scenegeom.js';
import { yerCiz } from './gozlemci.js';
import { add, sub, dot, norm, unit } from './vec3.js';

const YILDIZ = 0.55;                                                           // yıldızların gece parlaklığı
const kis = (x) => Math.max(0, Math.min(1, x));

export class SkyView {
  focusPos(t) {
    const f = this.cam.focus;
    if (!f) return null;
    if (f.kind === 'planet') return this.live ? this.planetGeo(f.i, t) : null;
    return f.fn ? f.fn(t) : null;
  }
  setSkyMode(on) {
    this.skyMode = on;
    this.haloPath.visible = false;
    if (on) { this.gorevGizle(); this.siteMarker.visible = false; if (this.labels.site) this.labels.site.style.display = 'none'; }
    else for (const o of [this.vehicle, this.vehMarker, this.siteMarker, this.osc, this.trailLineE, this.trailLineM, ...this.lMarkers]) o.visible = true;
    yerCiz(this, null);
  }
  // her kare
  updateSky(t) {
    if (!this.ready) return;
    if (!this.skyMode) this.setSkyMode(true);
    const rm = E.moonPos(t), sun = E.sunPos(t), Mme = E.moonIcrfToMe(t), Mitrf = E.earthIcrfToItrf(t), mode = this.cam.mode;
    const info = { rm, central: 'E', vehPos: [0, 0, 0] };
    if (mode !== 'OBS' && mode !== 'SITE' && this.camera.fov !== 50 && !this.cam.userFov) { this.camera.fov = 50; this.camera.updateProjectionMatrix(); }
    const pose = this.kadrajla(this.cameraPose({ t, r: [0, 0, E.R_E * 3], v: [1, 0, 0] }, info));
    const { eye, sd } = this.placeFrame(pose, sun, rm, Mitrf, Mme);
    this.skyLight(sd);
    this.drawMoonPath(t, eye, ['EARTH', 'MOON', 'FOCUS'].includes(mode) && norm(eye) > 60000);           // Ay'ın yolu (±4 gün)
    const obs = mode === 'OBS' && this.obsPose ? this.obsPose(t) : null;
    const se = yerCiz(this, obs, sun);                                           // yerden bakış: zemin, ufuk, yönler, gökyüzü
    this.starLight(obs ? YILDIZ * (1 - kis((se + 12) / 12)) : YILDIZ);
    this.updateSkyLabels(rm, eye, obs);
    this.updateCelestial(t, rm, eye);
    this.central = 'E'; this.info = info;
  }
  // Güneş ışığı ve pozlama; görev motorundan ya da fragmandan kalanlar gökyüzüne taşınmaz: aracın ortam ışığı, kamera ışığı, uzak çekim işaretleri
  skyLight(sd) {
    this.sunLight.intensity = Math.PI * SUN_I; this.sunLight.castShadow = false; this.ambient.intensity = 0.02; this.eclipse = 1;
    this.scene.environmentIntensity = 0; this.cineFill.intensity = 0; this.beacon.visible = this.beaconE.visible = this.beaconM.visible = false;
    this.expCur = 1; this.expEye = null; this.renderer.toneMappingExposure = this.expBase || 1;          // gökyüzü görünümünde pozlama uyarlaması yok (meterFrame)
    this.sunLight.target.position.set(0, 0, 0); this.sunLight.position.copy(sd);
  }
  updateSkyLabels(rm, eye, obs) {
    const dAy = sub(rm, eye);
    this.placeLabel('earth', [0, 0, E.R_E * 1.08], norm(eye) > 30000 && this.cam.mode !== 'SOLAR' && !this.full && !obs, 0);
    const gorunur = obs ? dot(unit(dAy), obs.up) > 0 : norm(dAy) > 9000 && !this.full;                    // gözlemcide: ufkun üstündeyse
    this.placeLabel('moon', add(rm, [0, 0, E.R_M * 1.12]), gorunur, 0);
  }
}
mixin(SkyView, SkyCelestial, SkyPlanets);
