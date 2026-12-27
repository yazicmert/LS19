// Asteroit saptırma: yakın geçişin 3B yolları (DeflectUI'ye karıştırılır): nominal ve saptırılmış yol, adları (Dünya merkezli).
import { cizgiYap, cizgiDolu } from './cizgi.js';
import { placeScreenLabel } from './screenlabel.js';
import { $, mk } from './uiutil.js';

const narrow = () => window.matchMedia && matchMedia('(max-width: 760px)').matches;
function enYakinNokta(arr) {
  let p = null, bd = Infinity;
  for (let k = 0; k < arr.length / 3; k++) { const q = arr.slice(3 * k, 3 * k + 3), d = Math.hypot(...q); if (d < bd) { bd = d; p = q; } }
  return p;
}
// yol bir kez yazılır; userData.yakin: adın duracağı, Dünya'ya en yakın nokta
function yoluYaz(l, arr) {
  l.userData.yakin = enYakinNokta(arr);
  l.geometry.attributes.position.array.set(arr); cizgiDolu(l, arr.length / 3); l.userData.arr = arr;
}

export class DeflectPaths {
  yollariKur() {
    const sahne = this.world.scene;
    this.pathN = cizgiYap(sahne, 260, 0xd8dde6, { opak: 0.8, gorunur: false }); this.pathD = cizgiYap(sahne, 260, 0xff8a3d, { opak: 0.95, gorunur: false });
    this.lblN = mk('div', 'lbl lbl-df', 'nominal'); this.lblD = mk('div', 'lbl lbl-df2', 'saptırılmış');
    for (const l of [this.lblN, this.lblD]) { l.style.display = 'none'; $('#labels').appendChild(l); }
  }
  show3d() {
    const r = this.result; if (!r) return;
    this.paths = { N: r.pathN, D: r.pathD }; this.lblN.textContent = this.lastP && this.lastP.hypo ? 'gerçek yörünge' : 'nominal';
    const cdist = r.after ? Math.min(r.ca.dist, r.after.dist) : r.ca.dist;
    this.setCam('EARTH'); Object.assign(this.world.cam, { dist: Math.max(4 * cdist, 50000), el: 0.5 });
    if (narrow()) $('#labPanel').classList.remove('open');                  // telefonda panel 3B görünümü kapatmasın
  }
  hide3d() { this.paths = null; }
  update(eye) {
    const P = this.paths, vis = !!eye && !!P && document.body.dataset.exp === 'saptirma' && this.world.cam.mode !== 'SOLAR' && this.world.cam.mode !== 'OBS';
    this.pathN.visible = this.pathD.visible = vis;
    if (!vis) { this.lblN.style.display = this.lblD.style.display = 'none'; return; }
    // yollar Dünya merkezli bir kez yazılır, her karede yalnız çizginin yeri değişir; ad yolun Dünya'ya en yakın noktasında
    for (const [l, arr, lbl, dy] of [[this.pathN, P.N, this.lblN, 10], [this.pathD, P.D, this.lblD, -22]]) {
      if (l.userData.arr !== arr) yoluYaz(l, arr);
      l.position.set(-eye[0], -eye[1], -eye[2]); placeScreenLabel(lbl, l.userData.yakin, eye, this.world.camera, this.world.canvas, dy);
    }
  }
}
