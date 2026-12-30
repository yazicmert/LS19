// Görev sahnesinin aydınlığı (scene.js'ten ayrıldı; World'e karıştırılır): tutulma, gölge haritası, sinematik dolgu ışığı, Dünya ve Ay'dan yansıyan
// dolaylı ışık, pozlama uyarlaması ve Güneş mercek parlaması.
import * as THREE from 'three';
import * as E from './engine.js';
import { SUN_I } from './scenegeom.js';
import { ENV_HALF_DEG } from './etki3b/index.js';
import { meter, adapt, sunVisible } from './pozlama.js';

const { sub, dot, norm, unit } = E;
const ORIJIN = [0, 0, 0];
const GUNES_ACI = 0.00465;               // Güneş'in açısal yarıçapı (rad)
const LEKE = Math.sin(ENV_HALF_DEG * Math.PI / 180) ** 2;
const GOLGE = 0.035;                     // gölge haritasının yarı genişliği (km)
const sinirla = (v, a, b) => Math.max(a, Math.min(b, v));
const cisimler = (rm) => [[ORIJIN, E.R_E], [rm, E.R_M]];

// p noktasından görünen Güneş kesri (0..1): Dünya ya da Ay gölgesinde doğrudan ışık yok, yarı gölge Güneş'in açısal yarıçapıyla
function gunesKesri(p, sun, rm) {
  const sv = unit(sub(sun, p));
  let lit = 1;
  for (const [c, R] of cisimler(rm)) {
    const b = sub(c, p), bn = norm(b); if (dot(b, sv) <= 0) continue;
    const sep = Math.acos(sinirla(dot(b, sv) / bn, -1, 1)), bAng = Math.asin(Math.min(1, R / bn));
    lit = Math.min(lit, sinirla((sep - (bAng - GUNES_ACI)) / (2 * GUNES_ACI), 0, 1));
  }
  return lit;
}
// Ay'ın ölçümdeki ağırlığı: albedo ve dolunay parlaması (FS_MOON ile aynı)
function ayAgirligi(eye, sun, rm) {
  const cg = sinirla(dot(unit(sub(sun, rm)), unit(sub(eye, rm))), -1, 1), tg = Math.sqrt((1 - cg) / Math.max(1 + cg, 1e-4));
  return 0.55 * (1 + 1 / (1 + tg / 0.06)) / (1 + 1 / (1 + 1 / 0.06));
}

export class SceneLight {
  // tutulma ve ondan türeyen her şey; f: World.kare
  updateLight(f) {
    f.lit = this.eclipse = gunesKesri(f.x.r, f.sun, f.rm);
    this.sunLight.intensity = Math.PI * SUN_I * f.lit;
    this.ambient.intensity = 0.014 + (f.central === 'E' && f.lit < 1 ? 0.02 : 0);
    this.meterFrame(f.eye, f.target, f.sun, f.rm, f.vehPos, f.lit, f.dt);
    this.updateEnv(f.vehPos, f.sun, f.rm, f.lit);
  }
  // gölge: araç kendi üstüne ve yüzeye gölge atar; kamera uzaktaysa (>1 km) gölge haritası yenilenmez
  updateShadow(f) {
    this.sunLight.castShadow = true; this.renderer.shadowMap.autoUpdate = f.dCam < 1.0;
    const lt = f.rel(f.vehPos), sc = this.sunLight.shadow.camera;
    this.sunLight.target.position.copy(lt); this.sunLight.position.copy(lt).addScaledVector(f.sd, 0.1);
    if (this.cine.on) this.placeCineFill(lt); else this.cineFill.intensity = 0;
    sc.left = -GOLGE; sc.right = GOLGE; sc.top = GOLGE; sc.bottom = -GOLGE; sc.near = 0.03; sc.far = 0.17; sc.updateProjectionMatrix();
  }
  // dolgu: kamera tarafından, hafif yukarıdan ve sağdan; Güneş doğrudan ışığı baskın kalır
  placeCineFill(lt) {
    const cq = this.camera.quaternion, eksen = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(cq);
    this.cineFill.target.position.copy(lt);
    this.cineFill.position.copy(lt).addScaledVector(eksen(0, 0, -1), -0.1).addScaledVector(eksen(1, 0, 0), 0.04).addScaledVector(eksen(0, 1, 0), 0.03);
    this.cineFill.intensity = Math.PI * (0.085 + 0.07 * (1 - Math.min(1, this.eclipse ?? 1)));              // tutulmada biraz daha güçlü: gövde silüete dönmesin
  }

  // dolaylı ışık: Dünya ve Ay'ın aracı aydınlatan yansıması (earthshine, moonshine). Harita +z'de bir ışık lekesi taşır; leke cisme doğru döndürülür, şiddeti
  //   albedo × Güneş aydınlığı × (araçtan görünen Güneş'in aydınlattığı kesir) × (açısal alanın haritadaki lekeye oranı, sin²) olur: LEO'da güçlü mavi dolgu, Ay mesafesinde ihmal edilebilir.
  updateEnv(vehPos, sun, rm, lit) {
    const sunU = unit(sub(sun, vehPos));
    let best = null;
    for (const [c, R, alb, tex] of [[ORIJIN, E.R_E, 0.30, this.env.earth], [rm, E.R_M, 0.12, this.env.moon]]) {
      const d = sub(c, vehPos), D = norm(d), yakin = 1 - sinirla((D / R - 1.0005) / 0.01, 0, 1); if (yakin === 1 && c === ORIJIN) continue;      // rampada ışığı kalkış sahnesi verir
      // uzaktan görülen kürenin aydınlık payı; yüzeyde ise yalnız çevredeki zemin görünür: Güneş'in yükseklik sinüsü (inen aracın gölgeli yüzü zeminden aydınlanır)
      const cs = dot(unit(sub(vehPos, c)), sunU), f = (0.5 + 0.5 * cs) * (1 - yakin) + Math.max(0, cs) * yakin, sa2 = Math.min(1, (R / D) ** 2);
      const I = alb * SUN_I * f * Math.min(1.15, sa2 / LEKE) * lit;
      if (!best || I > best.I) best = { I, d, tex };
    }
    if (!best) { this.scene.environmentIntensity = 0; return; }
    const ev = this._ev || (this._ev = { a: new THREE.Vector3(), z: new THREE.Vector3(0, 0, 1), q: new THREE.Quaternion() });
    ev.a.set(best.d[0], best.d[1], best.d[2]).normalize();
    ev.q.setFromUnitVectors(ev.a, ev.z);                          // ortam çevirimi örneklenen yönü döndürür: cisim yönü → harita +z
    this.scene.environment = best.tex; this.scene.environmentRotation.setFromQuaternion(ev.q);
    this.scene.environmentIntensity = best.I;
  }

  // pozlama uyarlaması ve Güneş mercek parlaması (pozlama.js): ölçüm sahne geometrisinden; kesmede (bakış 15°'den çok döner ya da göz hedefe uzaklığının
  // %25'inden çok sıçrar) beklemeden hedefe atlar. ?poz=0 kapatır (pozlama 1)
  meterFrame(eye, target, sun, rm, vehPos, lit, dt) {
    if (this.expOff === undefined) this.expOff = /[?&]poz=0\b/.test(location.search);
    const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion), dir = [fw.x, fw.y, fw.z];
    const m = meter({ eye, dir, fovY: this.camera.fov, aspect: this.camera.aspect, sun, veh: { p: vehPos, size: 0.012, lit },
      bodies: [{ c: ORIJIN, R: E.R_E, w: 1 }, { c: rm, R: E.R_M, w: ayAgirligi(eye, sun, rm) }] });
    const pe = this.expEye, cut = !pe || dot(dir, this.expDir) < Math.cos(0.26) || norm(sub(eye, pe)) > 0.25 * norm(sub(target, eye));
    this.expEye = eye.slice(); this.expDir = dir;
    if (this.expOff) this.expCur = 1; else this.expCur = cut ? m.target : adapt(this.expCur, m.target, dt);
    this.renderer.toneMappingExposure = (this.expBase || 1) * this.expCur;
    if (this.post) this.updateFlare(eye, sun, rm);
  }
  // mercek parlaması: Güneş kadrajın kenarından çıkarken söner, bir cismin ardında yok
  updateFlare(eye, sun, rm) {
    const v = new THREE.Vector3(...unit(sub(sun, eye))).multiplyScalar(1e6).project(this.camera);
    const x = (v.x + 1) / 2, y = (v.y + 1) / 2, on = v.z < 1 ? 1 - sinirla((Math.max(Math.abs(v.x), Math.abs(v.y)) - 1) / 0.35, 0, 1) : 0;
    this.post.setFlare(x, y, on > 0 ? on * sunVisible(eye, sun, cisimler(rm)) : 0);
  }
}
