// Kalkışta ayrılan kademe ve parçalar (ascentview.js'ten ayrıldı; World'e karıştırılır): her parça roketin iki düzlemle kesilmiş bir kopyasıdır; uzakta parıltı olarak izlenir.
// Parçaların balistiği ascentstep.js'te.
import * as THREE from 'three';
import { makeGlow } from './etki3b/index.js';
import { kesikKopya } from './ascentrocket.js';

// yeni parçanın modeli: etiketli parça (d.part) yalnız kendisi, kademe ise o ana dek atılmış parçalar (d.hidden) olmadan
function yalnizParca(model, { part, hidden }) {
  model.traverse((x) => { if (x.isMesh) x.visible = !part; });
  model.traverse((x) => {
    const p = x.userData.part;
    if (!p) return;
    if (!part) { if (hidden.includes(p)) x.visible = false; }
    else if (p === part) x.traverse((y) => { y.visible = true; });
  });
}
// kesme düzlemleri parçanın alt (lo) ve üst (hi) sınırında (roket ekseni boyunca, m); etiketli parça kesilmez
function duzlemleriKur({ inner, planes }, { part, lo, hi }) {
  const alt = inner.localToWorld(new THREE.Vector3(0, part ? -1e4 : lo, 0)), ust = inner.localToWorld(new THREE.Vector3(0, part ? 1e4 : hi, 0));
  const n = ust.clone().sub(alt).normalize();
  planes[0].setFromNormalAndCoplanarPoint(n, alt); planes[1].setFromNormalAndCoplanarPoint(n.clone().negate(), ust);
}

export class AscentDebris {
  parcalariYerlestir(A, o, rel, tele) {
    const seen = new Set();
    for (const d of o.debris || []) {
      const e = A.debris.get(d.id) || this.parcaKur(A, d);
      rel(d.r, e.root.position); e.root.quaternion.set(...d.q); e.root.updateMatrixWorld(true);
      duzlemleriKur(e, d);
      this.parcaPariltisi(e, d, tele, (o.sunUp ?? 1) > -0.12);
      seen.add(d.id);
    }
    for (const [id, e] of A.debris) if (!seen.has(id)) this.parcaAt(A, id, e);
  }
  parcaKur(A, d) {
    const e = kesikKopya(A.template, 2);
    e.inner.rotation.y = A.roll || 0;
    yalnizParca(e.model, d);
    e.glint = makeGlow(new THREE.Color(1.5, 1.45, 1.35), 1); e.glint.renderOrder = 4;
    A.world.add(e.root, e.glint); A.debris.set(d.id, e);
    return e;
  }
  // tele kameralarda (yer izleme, takip uçağı) ayrılan parça gövdesi birkaç pikselin altına inince Güneş'te parlayan nokta olarak izlenir (gerçek izleme
  // görüntülerindeki gibi): yer kamerasında kademe "kaybolup" uçak kamerasında yeniden belirmez, iki çekimde de aynı parça görünür
  parcaPariltisi({ glint, root }, d, tele, gunesli) {
    const dKm = root.position.length(), Hpx = this.canvas.clientHeight || 800, pxKm = dKm * 2 * Math.tan((this.camera.fov * Math.PI / 180) / 2) / Hpx;
    const bodyPx = (d.part ? 12 : Math.max(8, d.hi - d.lo)) / 1000 / Math.max(1e-12, pxKm), kG = tele ? Math.min(1, Math.max(0, (7 - bodyPx) / 4)) : 0;
    glint.visible = kG > 0.01 && gunesli;
    if (!glint.visible) return;
    const boy = pxKm * (d.part ? 5 : 7);
    glint.position.copy(root.position); glint.scale.set(boy, boy, 1); glint.material.opacity = kG;
  }
  parcaAt(A, id, e) {
    A.world.remove(e.root, e.glint);
    e.model.traverse((x) => { for (const m of [].concat(x.material || [])) m.dispose(); });
    e.glint.material.dispose(); A.debris.delete(id);
  }
}
