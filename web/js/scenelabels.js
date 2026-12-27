// Ekran işaretçileri ve yazılı etiketler (scene.js'ten ayrıldı; World'e karıştırılır): araç, iniş yeri, ayrılan kademeler, Dünya ve Ay.
import * as THREE from 'three';
import * as E from './engine.js';
import { VIEW } from './moonsite.js';

const { add, sub, norm } = E;
const KM = 0.001;                        // m -> km
const ORIJIN = [0, 0, 0];
const gizle = (d) => { d.style.display = 'none'; };
const gizli = (d) => d.style.display === 'none';
// etiketin genişliği yalnız metin değişince ölçülür (her karede yerleşim hesabı olmasın)
function genislik(d) {
  if (d.wT !== d.textContent) { d.wT = d.textContent; d.w = d.offsetWidth; }
  return d.w;
}

export class SceneLabels {
  // işaretçiler (uzakta sabit ekran boyu); f: World.kare
  updateMarkers(f) {
    const { x, rm, eye, rel, dCam } = f, isaret = this.cine.on && !!this.cine.beacon;
    this.vehMarker.visible = !this.asc && dCam > 1.5; rel(x.r, this.vehMarker.position);          // kalkışta (yer kamerası uzakta) işaret halkası yok
    this.beacon.visible = isaret && dCam > 0.8; rel(x.r, this.beacon.position);
    // geniş çekimlerde Dünya ve Ay çok küçükse (< ~9 piksel yarıçap) ışıltı işaretleri: yer imi gibi, cisimler büyütülmez
    this.beaconE.visible = isaret && this.pixelRadius(E.R_E, ORIJIN, eye) < 9; rel(ORIJIN, this.beaconE.position);
    this.beaconM.visible = isaret && this.pixelRadius(E.R_M, rm, eye) < 9; rel(rm, this.beaconM.position);
    f.siteG = add(rm, VIEW.site.icrf(f.t)); rel(f.siteG, this.siteMarker.position);
    this.siteMarker.visible = norm(sub(f.siteG, eye)) > 25 && norm(sub(rm, eye)) < 60000;
  }
  // c merkezli R yarıçaplı cismin ekrandaki yarıçapı (CSS pikseli)
  pixelRadius(R, c, eye) { return (R / norm(sub(c, eye))) * (this.canvas.clientHeight / 2) / Math.tan(this.camera.fov * Math.PI / 360); }

  updateLabels(f) {
    const { x, rm, eye } = f, solarV = this.cam.mode === 'SOLAR';                 // Güneş sistemi görünümünde gezegen etiketleri yeterli
    this.placeLabel('earth', [0, 0, E.R_E * 1.08], norm(eye) > 30000 && !solarV, 0);
    this.placeLabel('moon', add(rm, [0, 0, E.R_M * 1.12]), norm(sub(rm, eye)) > 9000 && !solarV, 0);
    this.placeLabel('veh', x.r, f.dCam > 1.5 && !solarV && !this.asc, 14); this.labelGive('earth', 'veh');
    this.updateStageTag(f);
    this.updateDebrisTags(f);
    this.placeLabel('site', f.siteG, this.siteMarker.visible, 12);
  }
  // yakın planda (araç görünümü) TLI kademesinin etiketi: kademe takılıyken, kademenin ortasında
  updateStageTag(f) {
    const d = this.labels.stagetag; if (!d) return;
    if (!this.stackStage.visible || f.dCam >= 0.6 || this.cine.on || !d.textContent) { gizle(d); return; }
    const off = new THREE.Vector3(0, 0, this.stackStage.position.z - this.place.stage.len * KM * 0.5).applyQuaternion(this.attQ);
    this.placeLabel('stagetag', add(f.x.r, [off.x, off.y, off.z]), true, -10);
  }
  // ayrılan kademelerin işaretçileri ve etiketleri: her biri kendi adıyla (TLI kademesi, Ay yörünge kademesi); yakındayken (model görünür) işaretçi çizilmez
  updateDebrisTags(f) {
    const seen = new Set();
    for (const d of f.extra.debris || []) {
      const e = this.debrisMarkers.get(d.id) || this.addDebrisTag(d), far = norm(sub(d.r, f.eye)) > 1.5;
      e.mk.visible = far; f.rel(d.r, e.mk.position); this.placeLabel(e.key, d.r, far, 12); seen.add(d.id);
    }
    for (const [id, e] of this.debrisMarkers) if (!seen.has(id)) { e.mk.visible = false; gizle(this.labels[e.key]); }
  }
  addDebrisTag(d) {
    const key = 'deb' + d.id, el = this.addLabel('lbl lbl-stage', d.name || 'Kademe'), e = { mk: this.makeMarker(0x9aa3b5, 0.014), key };
    this.labels[key] = el; this.debrisMarkers.set(d.id, e);
    return e;
  }
  // araç Dünya'nın yanındayken iki yazı üst üste biner: Dünya'nınki çekilir (Dünya ekranda zaten görünür)
  labelGive(k, over) {
    const a = this.labels[k], b = this.labels[over];
    if (!a || !b || gizli(a) || gizli(b) || !a.pos || !b.pos) return;
    const dx = Math.abs(a.pos[0] - b.pos[0]), dy = Math.abs(a.pos[1] - b.pos[1]);
    if (dx < (genislik(a) + genislik(b)) / 2 + 4 && dy < 20) gizle(a);
  }
  // etiketi p noktasının (km) ekrandaki yerine koy, dy piksel yukarıda; görüş dışındaysa gizle
  placeLabel(k, p, vis, dy) {
    const d = this.labels[k]; if (!d) return;
    if (!vis) { gizle(d); return; }
    const e = this.eye, v = new THREE.Vector3(p[0] - e[0], p[1] - e[1], p[2] - e[2]).project(this.camera);
    if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { gizle(d); return; }
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, X = d.pos = [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h - dy];
    if (k === 'stagetag' && w > 310) X[0] = Math.max(150, Math.min(w - 150, X[0]));          // uzun açıklama (en çok 280 px) ekranın kenarında kesilmesin
    d.style.display = 'block'; d.style.transform = `translate(${X[0]}px, ${X[1]}px) translate(-50%, -100%)`;
  }
}
