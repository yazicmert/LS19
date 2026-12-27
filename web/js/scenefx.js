// Parçacık efektleri (scene.js'ten ayrıldı; World'e karıştırılır): ayrılma parlaması/pufları ve iniş motorunun kaldırdığı Ay tozu. Yalnız görüntü.
import * as THREE from 'three';
import * as E from './engine.js';
import { VIEW } from './moonsite.js';
import { SUN_I } from './scenegeom.js';

const { add, sub, scale, dot, cross, unit } = E;
const KM = 0.001;                        // m -> km
const AY_G = [0, 0, -1.62];              // m/s², iniş yerinin yerel çerçevesinde
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export class SceneFx {
  // f: World.kare
  updateFx(f) {
    const H = this.renderer.domElement.height || 800, pr = this.renderer.getPixelRatio(), fov = this.camera.fov;
    this.dust.setView(H, fov, pr); this.puffs.setView(H, fov, pr);                        // nokta boyu çizim tamponunun pikseliyle ölçülür
    const deb = f.extra.debris || [];
    if (this._nDeb !== undefined && deb.length > this._nDeb) this.spawnSeparation(deb[deb.length - 1]);
    this._nDeb = deb.length;
    f.rel(f.vehPos, this.puffs.group.position); this.puffs.update(f.dtFx);
    if (f.central === 'M') this.updateDust(f);
    else if (this.dust.n) this.dust.update(f.dtFx, AY_G, 0);           // yer çerçevesi yok: mevcut parçacıklar kendi ömrüyle söner
  }
  // yeni ayrılan kademe → parlama + pufları (ayrılma düzleminde halka)
  spawnSeparation(d) {
    const zSep = d.kind === 'orb' ? -3.05 : -(3.05 + (this.nStages > 2 ? this.place.orb.len : 0));
    const eksen = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(this.attQ);
    const ax = eksen(0, 0, 1), bx = eksen(1, 0, 0), by = eksen(0, 1, 0), c = ax.clone().multiplyScalar(zSep);
    this.puffs.spawn(c.x, c.y, c.z, 0, 0, 0, 9, 0.42, 1.0);                                  // parlama
    const r = new THREE.Vector3(), p = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < 70; i++) {
      const th = Math.random() * Math.PI * 2, hiz = 1.5 + Math.random() * 7.5, eksenel = (Math.random() - 0.5) * 3, r0 = 1.4 + Math.random() * 0.6;
      r.copy(bx).multiplyScalar(Math.cos(th)).addScaledVector(by, Math.sin(th));           // halkada dışa bakan yön
      p.copy(c).addScaledVector(r, r0); v.copy(r).multiplyScalar(hiz).addScaledVector(ax, eksenel);
      this.puffs.spawn(p.x, p.y, p.z, v.x, v.y, v.z, 0.45 + Math.random() * 0.8, 0.9 + Math.random() * 1.1, 0.55 + Math.random() * 0.3);
    }
  }
  // Ay tozu: son kademe (iniş aracı) motoru yere yakınken yüzeye çarpan plümün radyal savurduğu toz; yerel çerçeve: iniş yerinde (x: yaklaşma ekseni, z: dikey), Ay'la döner
  updateDust(f) {
    const dg = this.dust, site = VIEW.site.icrf(f.t), up = unit(site), sitePt = add(f.rm, site);
    const axA = f.info.drAxis || unit(cross([0, 0, 1], up)), xx = unit(sub(axA, scale(up, dot(axA, up)))), yy = cross(up, xx);
    this._m4 = this._m4 || new THREE.Matrix4(); this._m4.makeBasis(V3(xx), V3(yy), V3(up));
    dg.group.quaternion.setFromRotationMatrix(this._m4); f.rel(sitePt, dg.group.position);
    if (f.k === this.nStages - 1 && f.thr > 0.02) this.spawnDust(f, sitePt, up, xx, yy);
    dg.update(f.dtFx, AY_G, 0);
  }
  spawnDust(f, sitePt, up, xx, yy) {
    const zA = f.info.axis, eng = add(f.vehPos, scale(zA, this.place.lander.exitZ * KM)), h = dot(sub(eng, sitePt), up) * 1000, cosT = dot(zA, up);
    // toz başlangıç yüksekliği itkiyle ölçeklenir (touchdown.js dustOnset: SCALPSS/Blue Ghost ~15 m @ ~1 kN, h ∝ √T); itki = itki ivmesi (worker forces) × kütle
    const x = f.x, itki = x.forces && x.forces.thrust ? x.forces.thrust * x.m : 0, hOn = 15 * Math.sqrt(Math.max(0, itki) / 1000);
    if (!(h > 0.4 && h < hOn && cosT > 0.5)) return;
    const carpma = sub(add(eng, scale(zA, -(h / cosT) * KM)), sitePt), px = dot(carpma, xx) * 1000, py = dot(carpma, yy) * 1000;
    const yakin = 1 - Math.min(1, Math.max(0, (h - 0.125 * hOn) / (0.875 * hOn)));
    this.spawnDustSheet(px, py, h, f.thr, 4200 * Math.min(1, f.thr * 1.4) * yakin * f.dtFx + Math.random());
    const sinE = Math.max(0, dot(unit(sub(f.sun, sitePt)), up));
    this.dust.mat.uniforms.uLit.value = 0.1 + SUN_I * 0.62 * sinE * f.lit;
  }
  // ince parçacıklar, yere yakın radyal tabaka (vakumda sürtünme/bulut yok): yatay hız baskın, dikey küçük. (px, py): plümün çarptığı yer, h: çanın yüksekliği (m)
  spawnDustSheet(px, py, h, thr, adet) {
    for (let i = 0; i < Math.floor(adet); i++) {
      const th = Math.random() * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
      const hiz = (7 + Math.random() * 46) * (0.55 + 0.7 * Math.min(1, thr)), r0 = 0.5 + h * 0.1 * Math.random();
      this.dust.spawn(px + ct * r0, py + st * r0, 0.05, ct * hiz, st * hiz, 0.15 + Math.random() * 1.9 * Math.min(1, 12 / (h + 2)),
        0.22 + Math.random() * 0.6, 3 + Math.random() * 3, 0.26 + Math.random() * 0.22);
    }
  }
}
