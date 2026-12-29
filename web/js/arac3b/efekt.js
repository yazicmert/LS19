// Aracın parçacıkları: kademe ayrılmasının parlaması ve pufları, iniş motorunun kaldırdığı Ay tozu. Yalnız görüntü.
import * as THREE from 'three';
import { add, sub, scale, dot, cross, unit } from '../vec3.js';
import { Particles } from '../etki3b/index.js';

const KM = 0.001;                        // m -> km
const AY_G = [0, 0, -1.62];              // m/s², iniş yerinin yerel çerçevesinde
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const _m4 = new THREE.Matrix4();

export class AracEfekt {
  // gunesI: Güneş aydınlığı (sahnenin ışığıyla aynı). Toz iniş yerine bağlı çerçevede, normal harmanla; puflar aracı izleyen eylemsiz çerçevede, toplamalı
  constructor(scene, gunesI) {
    this.gunesI = gunesI;
    this.toz = new Particles(2800, { color: [0.52, 0.48, 0.43] });
    this.puf = new Particles(500, { additive: true, color: [1.0, 0.92, 0.78] }); this.puf.mat.uniforms.uLit.value = 3.0;
    scene.add(this.toz.group, this.puf.group);
  }
  // f: World.kare; ekran: { h (çizim tamponu, piksel), fov, pr }; arac: { son (iniş aracı mı etkin), exitZ (çanı, m), zSep(kademe) }
  guncelle(f, ekran, arac) {
    for (const p of [this.toz, this.puf]) p.setView(ekran.h, ekran.fov, ekran.pr);         // nokta boyu çizim tamponunun pikseliyle ölçülür
    const deb = f.extra.debris || [];
    if (this.ayrilan !== undefined && deb.length > this.ayrilan) this.ayrilma(arac.zSep(deb[deb.length - 1]), f.q);
    this.ayrilan = deb.length;
    f.rel(f.vehPos, this.puf.group.position); this.puf.update(f.dtFx);
    if (f.central === 'M') this.ayTozu(f, arac);
    else if (this.toz.n) this.toz.update(f.dtFx, AY_G, 0);             // yer çerçevesi yok: mevcut parçacıklar kendi ömrüyle söner
  }
  sifirla() {
    this.ayrilan = undefined;
    for (const p of [this.toz, this.puf]) { p.n = 0; p.group.visible = false; }
  }
  // ayrılan kademe → parlama + pufları (zSep, m: ayrılma düzlemi, halka orada; q: aracın yönelimi)
  ayrilma(zSep, q) {
    const eksen = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q);
    const ax = eksen(0, 0, 1), bx = eksen(1, 0, 0), by = eksen(0, 1, 0), c = ax.clone().multiplyScalar(zSep);
    this.puf.spawn(c.x, c.y, c.z, 0, 0, 0, 9, 0.42, 1.0);                                  // parlama
    const r = new THREE.Vector3(), p = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < 70; i++) {
      const th = Math.random() * Math.PI * 2, hiz = 1.5 + Math.random() * 7.5, eksenel = (Math.random() - 0.5) * 3, r0 = 1.4 + Math.random() * 0.6;
      r.copy(bx).multiplyScalar(Math.cos(th)).addScaledVector(by, Math.sin(th));           // halkada dışa bakan yön
      p.copy(c).addScaledVector(r, r0); v.copy(r).multiplyScalar(hiz).addScaledVector(ax, eksenel);
      this.puf.spawn(p.x, p.y, p.z, v.x, v.y, v.z, 0.45 + Math.random() * 0.8, 0.9 + Math.random() * 1.1, 0.55 + Math.random() * 0.3);
    }
  }
  // Ay tozu: son kademe (iniş aracı) motoru yere yakınken yüzeye çarpan plümün radyal savurduğu toz; f.site: iniş yeri (Ay merkezinden, ICRF); yerel çerçeve: iniş yerinde (x: yaklaşma ekseni, z: dikey), Ay'la döner
  ayTozu(f, { son, exitZ }) {
    const dg = this.toz, { site } = f, up = unit(site), sitePt = add(f.rm, site);
    const axA = f.info.drAxis || unit(cross([0, 0, 1], up)), xx = unit(sub(axA, scale(up, dot(axA, up)))), yy = cross(up, xx);
    dg.group.quaternion.setFromRotationMatrix(_m4.makeBasis(V3(xx), V3(yy), V3(up))); f.rel(sitePt, dg.group.position);
    if (son && f.thr > 0.02) this.tozKaldir(f, exitZ, sitePt, up, xx, yy);
    dg.update(f.dtFx, AY_G, 0);
  }
  tozKaldir(f, exitZ, sitePt, up, xx, yy) {
    const zA = f.info.axis, eng = add(f.vehPos, scale(zA, exitZ * KM)), h = dot(sub(eng, sitePt), up) * 1000, cosT = dot(zA, up);
    // toz başlangıç yüksekliği itkiyle ölçeklenir (touchdown.js dustOnset: SCALPSS/Blue Ghost ~15 m @ ~1 kN, h ∝ √T); itki = itki ivmesi (worker forces) × kütle
    const x = f.x, itki = x.forces && x.forces.thrust ? x.forces.thrust * x.m : 0, hOn = 15 * Math.sqrt(Math.max(0, itki) / 1000);
    if (!(h > 0.4 && h < hOn && cosT > 0.5)) return;
    const carpma = sub(add(eng, scale(zA, -(h / cosT) * KM)), sitePt), px = dot(carpma, xx) * 1000, py = dot(carpma, yy) * 1000;
    const yakin = 1 - Math.min(1, Math.max(0, (h - 0.125 * hOn) / (0.875 * hOn)));
    this.tozTabakasi(px, py, h, f.thr, 4200 * Math.min(1, f.thr * 1.4) * yakin * f.dtFx + Math.random());
    const sinE = Math.max(0, dot(unit(sub(f.sun, sitePt)), up));
    this.toz.mat.uniforms.uLit.value = 0.1 + this.gunesI * 0.62 * sinE * f.lit;
  }
  // ince parçacıklar, yere yakın radyal tabaka (vakumda sürtünme/bulut yok): yatay hız baskın, dikey küçük. (px, py): plümün çarptığı yer, h: çanın yüksekliği (m)
  tozTabakasi(px, py, h, thr, adet) {
    for (let i = 0; i < Math.floor(adet); i++) {
      const th = Math.random() * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
      const hiz = (7 + Math.random() * 46) * (0.55 + 0.7 * Math.min(1, thr)), r0 = 0.5 + h * 0.1 * Math.random();
      this.toz.spawn(px + ct * r0, py + st * r0, 0.05, ct * hiz, st * hiz, 0.15 + Math.random() * 1.9 * Math.min(1, 12 / (h + 2)),
        0.22 + Math.random() * 0.6, 3 + Math.random() * 3, 0.26 + Math.random() * 0.22);
    }
  }
}
