// Kalkışta rampanın çevresi, her kare (ascentview.js'ten ayrıldı; World'e karıştırılır): zeminin ışığı ve pusu, OSM binaları, su ve bitkiler, temsilî rampa yapılarının
// gizlenmesi, NASA modellerinin zemine oturması ve görüntü atfı. Kurulum ascentview.js'te (cevreyiKur).
import * as THREE from 'three';
import { OsmNature } from './osmnature.js';
import { R_M } from './padground.js';
import { alevRengi } from './ascentrocket.js';

// OSM çatıları zemin görüntüsünden boyanır; kabartma geldiyse binalar ona oturur
function binalariBoya({ osm, ground }, kabartma) {
  osm.recolor((la, lo) => ground.sample(la, lo), kabartma ? (e, s) => ground.groundAt(e, s) : null);
}

export class AscentGround {
  // base: roket tabanı (kameraya göre, km) · camH: kameranın irtifası (km; pus)
  zeminKaresi(A, o, base, camH) {
    const isima = alevRengi(o.prop)[2], parlak = Math.max(isima.r, isima.g, isima.b);
    A.ground.frame({ sunDir: o.sunDir, sunUp: o.sunUp, h: camH, plumeW: base, thr: o.thr, plumeCol: isima.clone().multiplyScalar(1 / parlak) });
    const ince = A.ground.u.L0 && A.ground.u.L0.value.w > 0;                          // uydu görüntüsünün en ince seviyesi geldi
    this.binalariOturt(A, ince);
    if (A.nature) this.dogaKaresi(A, o, camH);
    this.temsiliYapilar(A, ince);
    if (!A.kscDem && A.ground.hasDem) this.kscOturt(A);
    this.atfiYenile(A);
  }
  // doğal unsurlar (osmnature.js): zemin tamamlanınca (görüntü + kabartma) kurulur; kabartma sonradan gelirse binalar ve doğa yeniden oturtulur
  binalariOturt(A, ince) {
    const { ground, osm } = A;
    if (osm.ready && !A.osmColored && (ince || ground.done)) { A.osmColored = true; binalariBoya(A, ground.heightAt); }
    if (osm.ready && A.osmColored && !A.nature && (ground.done || ground.hasDem)) this.dogayiKur(A);
    if (A.nature && !A.natureDem && ground.hasDem) { A.natureDem = true; A.nature.build(ground); binalariBoya(A, true); }
  }
  dogayiKur(A) {
    A.nature = new OsmNature(THREE, A.pad, A.spec.site);
    if (A.osm.nature) A.nature.setData(A.osm.nature); else A.nature.addTiles(A.osm.tiles);
    A.nature.build(A.ground); A.natureDem = A.ground.hasDem;
  }
  dogaKaresi(A, o, camH) {
    const now = performance.now(), dt = Math.min(0.1, (now - (A.natT || now)) / 1000);
    A.nature.frame({ pad: A.pad, sunDir: o.sunDir, day: A.ground.u.day.value, dt, camH, camera: this.camera, Hpx: this.renderer.domElement.height });
    A.natT = now;
  }
  // görünürlük: prosedürel kuleler yalnız OSM'de rampa yapıları yoksa (osmPad); prosedürel rampa zemini ve hendek ince görüntü gelene dek (gerçekleri görüntüde)
  temsiliYapilar(A, ince) {
    for (const p of A.padProps) {
      const tur = p.userData.kind, v = !(A.osmPad && tur === 'struct') && !(ince && tur === 'base');
      if (p.visible !== v) p.visible = v;
    }
  }
  // NASA modelleri: kabartma gelince zemine oturur
  kscOturt(A) {
    A.kscDem = true;
    for (const k of A.ksc) {
      const [x, z] = k.userData.xz;
      k.position.y = A.ground.groundAt(x, z) - 0.5 - (x * x + z * z) / (2 * R_M);
    }
  }
  // atıf: zemin görüntüsü + OSM binaları (saniyede bir)
  atfiYenile(A) {
    const now = performance.now();
    if (A.creditT && now - A.creditT <= 1000) return;
    A.creditT = now;
    A.credit = [A.ground.credit(), A.osm.credit()].filter(Boolean).join(' · ');
  }
}
