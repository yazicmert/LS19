// Canlı Gökyüzü (scene.js'ten ayrıldı; World'e karıştırılır): araçsız, gerçek saatle çizim kipi, yerden bakışta gündüz göğü, odak cismi.
// Kütle merkezi, eksenler ve Güneş skycelestial.js; gezegenler skyplanets.js.
import * as THREE from 'three';
import * as E from './engine.js';
import { mixin } from './mixin.js';
import { SkyCelestial } from './skycelestial.js';
import { SkyPlanets } from './skyplanets.js';
import { SUN_I } from './scenegeom.js';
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
    if (this.skyDome) this.skyDome.visible = false;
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
    this.earthU.obsMode.value = obs ? 1 : 0;
    this.updateSkyDome(obs, sun);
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
  // yerden bakış: gündüz gökyüzü (Güneş'in gözlemciye göre yüksekliğine göre). obs: gözlemcinin pozu, yerden bakılmıyorsa null
  updateSkyDome(obs, sun) {
    if (!obs) {
      if (this.skyDome) this.skyDome.visible = false;
      this.starLight(YILDIZ);
      return;
    }
    if (!this.skyDome) this.buildSkyDome();
    const se = Math.asin(Math.max(-1, Math.min(1, dot(unit(sub(sun, obs.eye)), obs.up)))) * 180 / Math.PI, k = kis((se + 8) / 14);
    const kubbe = this.skyDome;
    kubbe.visible = k > 0; kubbe.material.opacity = 0.82 * k;
    kubbe.material.color.setRGB(0.08 + 0.15 * k, 0.16 + 0.27 * k, 0.32 + 0.37 * k);
    kubbe.position.set(0, 0, 0);
    this.starLight(YILDIZ * (1 - k));
  }
  buildSkyDome() {
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(9e6, 32, 16),
      new THREE.MeshBasicMaterial({ color: 0x3b6fb0, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }));
    this.skyDome.renderOrder = -9.5; this.skyDome.frustumCulled = false; this.scene.add(this.skyDome);
  }
  updateSkyLabels(rm, eye, obs) {
    const dAy = sub(rm, eye);
    this.placeLabel('earth', [0, 0, E.R_E * 1.08], norm(eye) > 30000 && this.cam.mode !== 'SOLAR' && !obs, 0);
    const gorunur = obs ? dot(unit(dAy), obs.up) > 0 : norm(dAy) > 9000 && !this.full;                    // gözlemcide: ufkun üstündeyse
    this.placeLabel('moon', add(rm, [0, 0, E.R_M * 1.12]), gorunur, 0);
  }
}
mixin(SkyView, SkyCelestial, SkyPlanets);
