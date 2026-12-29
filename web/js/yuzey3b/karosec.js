// Bu bakışta hangi yüzey parçaları gerekli (yuzey3b/karo.js'ten ayrıldı; TileLayer'a karıştırılır): kuadağacı kameradan görünen ve ekranda yeterli
// ayrıntıyı veren yapraklara dek gezer; her yaprak için çizilecek parçayı (kendisi ya da en yakın hazır atası) seçer, eksikleri ister.
import * as THREE from 'three';

export const LOOKAHEAD = 0.5;                           // öne bakışta piksel boyu çarpanı: bir ince seviye
const LOOK_MS = 3000;
const YUZEYDE = 1.0005;                                 // kamera merkeze R'nin bu katından yakınsa yüzeydedir: parça aranmaz
const aci = (c) => Math.acos(Math.min(1, Math.max(-1, c)));

export class TileSelect {
  // karenin bakışı: tarama boyunca okunan ortak değerler (her karede aynı nesne). d: merkeze uzaklık (km), tf: 1 km uzakta pikselin boyu (km),
  // halfDiag: görüntü köşesinin açısı; dist, ang: gorunur()'un son baktığı düğümün en yakın noktasının uzaklığı (km) ve merkezinin bakışla açısı
  bakisKur(cam, fwd, fov, aspect, viewH) {
    const B = this.bakis || (this.bakis = { cam, fwd, d: 0, tf: 0, halfDiag: 0, horizon: 0, dist: 0, ang: 0, camDir: new THREE.Vector3(), v: new THREE.Vector3() });
    B.cam = cam; B.fwd = fwd; B.d = cam.length();
    B.tf = 2 * Math.tan(fov / 2) / viewH;
    B.halfDiag = Math.atan(Math.tan(fov / 2) * Math.hypot(1, aspect));
    B.horizon = Math.acos(Math.min(1, this.R / B.d));
    B.camDir.copy(cam).divideScalar(B.d);
    return B;
  }
  yuzeyUstunde(B) { return B.d > this.R * YUZEYDE; }
  // en yakın nokta bile taban dokudan ince ayrıntı gerektirmeyecek kadar uzak mı
  uzakta(B) { return this.yuzeyUstunde(B) && this.baseTexelKm <= Math.max(0.03, B.d - this.R) * B.tf * 0.9; }

  // düğüm ufkun berisinde, kapsam içinde ve görüntüde mi; uzaklığı ve açısı B.dist, B.ang'a yazılır
  gorunur(n, B) {
    if (aci(n.c.dot(B.camDir)) > B.horizon + n.rad) return false;                                          // ufkun ardında
    if (this.latLimit && n.lat0 * n.lat1 > 0 && Math.min(Math.abs(n.lat0), Math.abs(n.lat1)) > this.latLimit) return false;   // kapsam dışı enlem (yalnız ilgili katman)
    const v = B.v.copy(n.c).multiplyScalar(this.R).sub(B.cam), dc = v.length();
    B.dist = Math.max(0.03, dc - n.radKm);
    B.ang = aci(v.divideScalar(dc).dot(B.fwd));
    return !(dc > n.radKm && B.ang > B.halfDiag + Math.asin(n.radKm / dc) + 0.05);                         // görüntü dışı (kamera sınır küresinin içindeyse elenmez)
  }
  // k: piksel boyu çarpanı (1: şimdi, <1: yaklaşırken ihtiyaç duyulacak daha ince seviye) · out: yaprak listesi
  gez(n, k, out, B) {
    if (!this.gorunur(n, B)) return;
    const { dist, ang } = B, pf = dist * B.tf * k;                                                         // piksel başına km (düğümün en yakın noktasında)
    if (this.baseTexelKm <= pf * 0.9) return;                                                              // taban doku yeter
    const bolunur = n.z < this.maxZ && (n.z < this.minZ || n.texelKm > pf * this.lodBias);
    if (!bolunur) { n.dist = dist; n.ang = ang; out.push(n); return; }
    const z = n.z + 1, sutun = this.S.cols(z), satir = this.S.rows(z);
    for (let y = n.y * 2; y < n.y * 2 + 2 && y < satir; y++) {
      for (let x = n.x * 2; x < n.x * 2 + 2 && x < sutun; x++) this.gez(this.node(z, x, y), k, out, B);
    }
  }
  tara(k, B) {
    const z = this.rootZ, out = [];
    for (let y = 0; y < this.S.rows(z); y++) for (let x = 0; x < this.S.cols(z); x++) this.gez(this.node(z, x, y), k, out, B);
    return out;
  }
  // boşta bant genişliği varken: kamera yaklaşırsa gerekecek bir sonraki seviye önceden istenir. Yalnız yaklaşırken (son LOOK_MS içinde): duran ya da
  // yörüngede ilerleyen kamerada bir sonraki seviye hiç gerekmez, iki–dört kat veri boşa inerdi
  onceden(leaves, B, now) {
    if (this.lastD && B.d - this.R < (this.lastD - this.R) * (1 - 1e-4)) this.closing = now;
    return leaves.length > 0 && now - (this.closing ?? -1e9) < LOOK_MS && this.cache.size < this.maxTextures * 0.8 && this.queue.length + this.loading.size < 4;
  }

  hazir(n) { const e = this.cache.get(n.key); return !!(e && e.tex); }
  // n'nin kendisi ya da dokusu hazır en yakın atası; yoksa null
  hazirAta(n) {
    while (n && !this.hazir(n)) n = this.up(n);
    return n;
  }
  // her yaprak için dokusu hazırsa kendisi, değilse en yakın hazır atası çizilir; hazır olmayan istenir. Dönen: anahtar → düğüm
  cizilecekler(leaves, halfDiag) {
    const draw = new Map();
    for (const n of leaves) n.pri = n.dist * (1 + 1.5 * Math.min(1, (n.ang || 0) / halfDiag));             // ekran merkezine yakın olan önce (bakılan yer önce netleşir)
    leaves.sort((a, b) => a.pri - b.pri);
    for (const n of leaves) {
      const a = this.hazirAta(n);
      if (a !== n) this.eksigiIste(n);
      if (a) draw.set(a.key, a);
    }
    return draw;
  }
  // yaprak ve iki seviye üst atası: kaba ata önce gelir (önce bulanık, sonra net)
  eksigiIste(n) {
    this.request(n, n.pri);
    if (this.noBoost) return;
    const p = this.up(n), g = p && this.up(p);
    if (g && !this.hazir(g)) this.request(g, n.pri * 0.15);
  }
}
