// Gezegenlerin kurulması (scene.js'ten ayrıldı; World'e karıştırılır): Güneş sistemi görünümünün işaretçileri, güneş merkezli anlık yörünge çizgileri,
// gezegen küreleri, atmosferleri ve Satürn'ün halkası. Konumları ve ayrıntı düzeyini skyview.js ayarlar.
import * as THREE from 'three';
import { BODIES } from './ephem.js';
import { sphereGeometry } from './scenegeom.js';
import { PLANETS, PLANET_VIS, poleVec, planetMaterial, atmosphereMesh, ringMaterial } from './planets.js';

const EMB = 3;                           // Dünya–Ay kütle merkezi (efemeris numarası)
const RENK = { 1: 0xb1a79a, 2: 0xe8cf94, 3: 0x5fb0ff, 5: 0xe0764a, 6: 0xd8b98d, 7: 0xe6d49a, 8: 0x9fe0e6, 9: 0x6f8fff, 10: 0xb0a090 };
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
// u ekseni yarıçap boyunca olan düz halka
function halkaAgi([ic, dis]) {
  const rg = new THREE.RingGeometry(ic, dis, 256, 8), pos = rg.attributes.position, uv = rg.attributes.uv;
  for (let k = 0; k < pos.count; k++) uv.setXY(k, (Math.hypot(pos.getX(k), pos.getY(k)) - ic) / (dis - ic), 0.5);
  return rg;
}

export class PlanetBuild {
  buildPlanets() {
    this.planets = [];
    for (const i of Object.keys(RENK).map(Number)) {
      const m = this.makeMarker(RENK[i], i === EMB ? 0.012 : 0.009), o = this.makeLine(361, RENK[i], 0.55);
      const pl = { i, m, o, d: this.addLabel('lbl', i === EMB ? 'Dünya–Ay' : BODIES[i].name) };
      if (PLANETS[i]) this.buildPlanet(pl, PLANETS[i], PLANET_VIS[i]);
      this.planets.push(pl);
    }
  }
  buildPlanet(pl, info, vis) {
    const kutup = poleVec(info.pole);
    pl.vis = vis;
    pl.mesh = new THREE.Mesh(sphereGeometry(info.R, 256, 128, this.earthGeo[1]), planetMaterial(info, vis, kutup));
    pl.mesh.frustumCulled = false; pl.mesh.visible = false; this.scene.add(pl.mesh);
    pl.atm = atmosphereMesh(info, vis, sphereGeometry, pl.mesh.material.uniforms.sunDir);
    if (pl.atm) { pl.atm.renderOrder = 3; this.scene.add(pl.atm); }
    if (info.ring) this.buildRing(pl, info, kutup);
  }
  buildRing(pl, info, kutup) {
    const tex = halkaDokusu(info.ring), u = pl.mesh.material.uniforms;
    pl.ring = new THREE.Mesh(halkaAgi(info.ring), ringMaterial(info, kutup));
    pl.ring.material.uniforms.ringMap.value = tex; pl.ring.renderOrder = 4;   // gerçek doku inince değişir
    u.ringMap.value = tex; u.ringOn.value = 1;
    pl.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), poleVec(info.pole));
    pl.ring.frustumCulled = false; pl.ring.visible = false; this.scene.add(pl.ring);
  }
}
