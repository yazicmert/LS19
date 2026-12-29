// Ayrılan kademeler: her biri kendi modeliyle (TLI kademesi ya da Ay yörünge kademesi), kendi yörüngesinde ve ayrıldığı andaki eylemsiz yönelimiyle çizilir; görev boyunca kalır.
import * as THREE from 'three';

const KM = 0.001;                        // m -> km
// ekrandaki en büyük dönme hızı (rad/s gerçek zaman): 0,2 rad/s ≈ 11°/s (bir tur ~31 s); ×1 ve düşük hızlarda fizikteki dönme bunun çok altındadır
const DEBRIS_SPIN_MAX = 0.2;
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _eksen = new THREE.Vector3();

// yönelim: fizikteki kuaterniyon. Yüksek zaman hızında denetimsiz kademenin yavaş taklası (0,36°/s) saniyede onlarca tur gibi görünür (×1000'de 360°/s) ve hata
// izlenimi verir: ekrandaki dönme hızı DEBRIS_SPIN_MAX ile sınırlanır (kare başına gerçek dönme, sınırı aşarsa aynı eksende sınır kadar uygulanır).
function dondur(m, q, dt) {
  const qn = _q1, dq = _q2, u = m.userData;
  qn.set(q[0], q[1], q[2], q[3]);
  if (!u.qTrue) { u.qTrue = qn.clone(); m.quaternion.copy(qn); return; }
  dq.copy(u.qTrue).invert().premultiply(qn);                                    // dq = qn · qTrue⁻¹ (eylemsiz çerçevede kare dönmesi)
  if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
  const ang = 2 * Math.acos(Math.min(1, dq.w)), lim = DEBRIS_SPIN_MAX * Math.max(1e-3, dt);
  if (ang <= lim) m.quaternion.copy(qn);                                        // yavaş: fizikle birebir
  else {
    const sn = Math.sqrt(Math.max(1e-12, 1 - dq.w * dq.w));
    dq.setFromAxisAngle(_eksen.set(dq.x / sn, dq.y / sn, dq.z / sn), lim);
    m.quaternion.premultiply(dq).normalize();
  }
  u.qTrue.copy(qn);
}

export class Enkaz {
  constructor(scene) { this.scene = scene; this.parcalar = new Map(); }          // kademe kimliği → model
  // liste: fizikteki ayrılan kademeler { id, kind, r, q }; sablon(kind): modelin şablonu; q: aracın yönelimi (yönelimsiz kademeye); yorungeBoyu: üç kademeli araçta Ay
  // yörünge kademesinin boyu (m), yoksa 0
  guncelle(liste, { sablon, q, yorungeBoyu, rel, dt }) {
    const seen = new Set();
    for (const d of liste) {
      const orb = d.kind === 'orb';
      let m = this.parcalar.get(d.id);
      if (!m) { m = sablon(d.kind).clone(true); this.scene.add(m); this.parcalar.set(d.id, m); }
      m.visible = true; rel(d.r, m.position);
      if (d.q) dondur(m, d.q, dt); else m.quaternion.copy(q);
      // ayrıldığı yığın konumundan (araç referans noktasının −z'sinde: TLI kademesi üstü 0,15 m, üç kademeli araçta Ay yörünge kademesinin altında) kopar: ayrılırken sıçrama olmaz
      const off = orb ? 0.15 : 0.15 + yorungeBoyu;
      m.position.add(_eksen.set(0, 0, -off * KM).applyQuaternion(m.quaternion));
      seen.add(d.id);
    }
    for (const [id, m] of this.parcalar) if (!seen.has(id)) m.visible = false;
  }
  gizle() { for (const m of this.parcalar.values()) m.visible = false; }
  // şablon değişti: parçalar yeni modelle yeniden kopyalanır
  bosalt() {
    for (const m of this.parcalar.values()) this.scene.remove(m);
    this.parcalar.clear();
  }
}
