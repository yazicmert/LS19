// Bir gezegenin 3B gövdesi: küre (ayrıntı düzeyiyle), atmosfer, halka ve yaklaşınca inen dokular. Yeri ve Güneş'in yönü dışarıdan verilir (skyplanets.js).
import * as THREE from 'three';
import { israrla } from '../israr.js';
import { PLANETS, PLANET_VIS, planetQuaternion, poleVec } from './veri.js';
import { Kure, kirisHatasi, sphereGeometry } from './kure.js';
import { atmosphereMaterial, loadPlanetTextures, planetMaterial, ringMaterial } from './yuzey.js';

const DILIM = [256, 128, 64, 32];                                    // boylam dilimleri: inceden kabaya
const DOKU_PX = 6, ATM_PX = 3;                                       // görünen yarıçap (piksel): doku iner, atmosfer çizilir
// halka yoğunluğu: dış yarıçapa (km) kadar geçerli saydamlık (C, B, Cassini boşluğu, A, Encke, dış A)
const HALKA = [[92000, 0.25], [117580, 0.85], [122170, 0.08], [136780, 0.6], [139800, 0.03], [Infinity, 0.3]];

// inene dek kullanılan halka dokusu: yarıçap boyunca 512 piksel
function halkaDokusu([ic, dis]) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1;
  const g = cv.getContext('2d');
  for (let x = 0; x < 512; x++) {
    const r = ic + (dis - ic) * x / 511;
    g.fillStyle = `rgba(222,205,165,${HALKA.find(([sinir]) => r < sinir)[1]})`; g.fillRect(x, 0, 1, 1);
  }
  return new THREE.CanvasTexture(cv);
}
const ekle = (scene, m, sira) => { m.renderOrder = sira; m.frustumCulled = false; m.visible = false; scene.add(m); return m; };

export class Gezegen {
  // i: efemeris numarası; ortak: aynı ızgaralı (256×128) bir küre, doku koordinatı ve dizini paylaşılır
  constructor(scene, i, ortak = null) {
    const info = this.info = PLANETS[i], vis = this.vis = PLANET_VIS[i], kutup = poleVec(info.pole), malzeme = planetMaterial(info, vis, kutup), u = this.u = malzeme.uniforms;
    this.kure = new Kure({ aglar: (k) => sphereGeometry(info.R, DILIM[k], DILIM[k] / 2, ortak), sapma: kirisHatasi(info.R, DILIM), R: info.R, malzeme, duzey: DILIM.length - 1 });
    this.mesh = ekle(scene, this.kure.mesh, 0);
    this.atm = vis.atm ? ekle(scene, new THREE.Mesh(sphereGeometry(info.R * (1 + vis.atm[3]), 128, 64), atmosphereMaterial(vis.atm, u.sunDir)), 3) : null;
    this.halka = info.ring ? ekle(scene, new THREE.Mesh(new THREE.RingGeometry(...info.ring, 256, 8), ringMaterial(u, this.mesh.position)), 4) : null;
    if (this.halka) { u.ringMap.value = halkaDokusu(info.ring); u.ringOn.value = 1; this.halka.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), kutup); }
    this.istendi = false;
  }
  // her kare. yer: kameraya göre (THREE.Vector3, km); gunes: gezegenden Güneş'e birim yön; et: J2000'den saniye; bakis: { fov, aspect, height } (kure.js);
  // px: ekrandaki yarıçap; base: dokuların kökü (null: indirme yok)
  ciz({ yer, gunes, et, bakis, px, base }) {
    for (const m of [this.mesh, this.atm, this.halka]) if (m) m.position.copy(yer);
    this.kure.duzeyle(bakis); this.u.sunDir.value.copy(gunes);
    planetQuaternion(this.info, this.vis, et, this.mesh.quaternion);           // IAU dönme fazı: dokudaki özellikler gerçek yerinde
    if (!this.istendi && px >= DOKU_PX && base != null) { this.istendi = true; israrla(() => loadPlanetTextures(base, this.vis).then((d) => this.dokuTak(d))); }
  }
  goster(acik, px = 0) {
    this.mesh.visible = acik; if (this.halka) this.halka.visible = acik;
    if (this.atm) this.atm.visible = acik && px >= ATM_PX;
  }
  dokuTak({ map, ring, tam }) {
    const u = this.u; if (map) { u.map.value = map; u.hasMap.value = 1; }
    if (ring && u.ringMap.value !== ring) { u.ringMap.value.dispose(); u.ringMap.value = ring; }
    return tam;
  }
}
