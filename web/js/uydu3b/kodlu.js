// Kodla kurulan uydu modelleri (tur.js kod: true). Eksenler ailelerle aynı: Y başucu, Z uçuş yönü, X yörünge normali;
// ölçüler metre, yayımlanmış yaklaşık değerler.
import * as THREE from 'three';

const BEYAZ = [0.80, 0.80, 0.78], GRI = [0.42, 0.43, 0.45], PANEL = [0.045, 0.07, 0.17], ALTIN = [0.55, 0.38, 0.12];

// köşe dizilerinden geometri; oge: rengin öğe sayısı (0: renksiz)
export function geometri(konum, normal, renk, oge) {
  const g = new THREE.BufferGeometry();
  for (const [ad, dizi, boy] of [['position', konum, 3], ['normal', normal, 3], ['color', renk, oge]]) if (boy) g.setAttribute(ad, new THREE.Float32BufferAttribute(dizi, boy));
  g.computeBoundingBox();
  return g;
}
// parçaları köşe renkli tek geometride toplar; her parça merkezinin yeriyle verilir
class Toplayici {
  constructor() { this.P = []; this.N = []; this.C = []; }
  ekle(g, renk, m) {
    const { position, normal } = g.toNonIndexed().applyMatrix4(m).attributes;
    this.P.push(...position.array); this.N.push(...normal.array);
    for (let i = 0; i < position.count; i++) this.C.push(...renk);
  }
  kure(r, renk) { this.ekle(new THREE.SphereGeometry(r, 20, 14), renk, new THREE.Matrix4()); }
  kutu(a, b, c, x, y, z, renk) { this.ekle(new THREE.BoxGeometry(a, b, c), renk, new THREE.Matrix4().makeTranslation(x, y, z)); }
  // uçuş ekseninde (Z) ve yanlamasına (X) silindir; r, r2: iki ucunun yarıçapı
  silindirZ(r, r2, boy, z, renk) { this.silindir(r, r2, boy, new THREE.Matrix4().makeRotationX(Math.PI / 2), 0, z, renk); }
  silindirX(r, boy, x, renk) { this.silindir(r, r, boy, new THREE.Matrix4().makeRotationZ(Math.PI / 2), x, 0, renk); }
  silindir(r, r2, boy, donme, x, z, renk) { this.ekle(new THREE.CylinderGeometry(r, r2, boy, 20), renk, new THREE.Matrix4().makeTranslation(x, 0, z).multiply(donme)); }
}

// Tianhe: düğüm (önde), dar çalışma bölümü, geniş bölüm, arka kapı
function tianhe(T) {
  T.kure(1.5, BEYAZ);
  T.silindirZ(1.4, 1.4, 5.6, -3.6, BEYAZ); T.silindirZ(1.4, 2.1, 1.2, -7, GRI); T.silindirZ(2.1, 2.1, 6.6, -10.9, BEYAZ);
  T.silindirZ(1.2, 1.2, 1, -14.7, GRI); T.silindirZ(0.75, 0.75, 1.4, 1.9, GRI);
}
// düğümün bir yanı (s: ±1): Tianhe'nin kendi kanadı, laboratuvar modülü ve ucundaki dönel bağda esnek kanat çifti
function laboratuvar(T, s) {
  T.kutu(9, 0.06, 2.6, s * 6.2, 0.4, -5, PANEL); T.kutu(9, 0.09, 0.12, s * 6.2, 0.4, -5, ALTIN);
  T.silindirX(0.8, 1.2, s * 1.8, GRI); T.silindirX(2.1, 9.5, s * 7, BEYAZ); T.silindirX(1.4, 6.6, s * 15, BEYAZ); T.kutu(3, 0.5, 0.5, s * 19.6, 0, 0, GRI);
  for (const d of [-1, 1]) { T.kutu(3.6, 0.06, 26, s * 25, 0, d * 14.2, PANEL); T.kutu(0.14, 0.12, 26, s * 25, 0, d * 14.2, ALTIN); }
  T.kutu(6, 0.35, 0.35, s * 23.5, 0, 0, GRI);
}
// Tiangong: Tianhe çekirdeği (16,6 m) uçuş ekseninde, laboratuvar modülleri (17,9 m) düğümün iki yanında; uçlarında ~27 m'lik esnek güneş kanatları
function tiangong() {
  const T = new Toplayici();
  tianhe(T); laboratuvar(T, -1); laboratuvar(T, 1);
  return geometri(T.P, T.N, T.C, 3);
}
// aile anahtarı → geometriyi kuran işlev
export const KODLU = { tiangong };

// hiçbir aile modeli yokken kullanılan gri gövde
export function kutuGeometrisi() {
  const g = new THREE.BoxGeometry(2, 2, 3);
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.6), 3));
  return g;
}
