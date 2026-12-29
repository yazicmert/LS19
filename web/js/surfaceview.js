// Yüzey ayrıntısı (World'e karıştırılır): yakınlaştıkça gelen NASA parçalarını (yuzey3b) her karede günceller, kalkışta rampa zeminiyle değiştirir.
// Kaynak düğmesi ve durum iletisi surfacebadge.js (metinleri surfacecredit.js).
import * as E from './engine.js';
import { groundCovers } from './launchcam.js';
import { mixin } from './mixin.js';
import { SurfaceBadge } from './surfacebadge.js';

export { yuzeyMetni, havaMetni, kameraMetni } from './surfacecredit.js';

const ALCAK_KM = 30;                     // alçak kalkış kamerası
// karenin yüzey bilgisi: eyeE: kamera Dünya merkezine göre (km), fov (rad), padGround: rampa zemini çizilecek
const K = { eyeE: [0, 0, 0], fov: 0, padGround: false };

export class SurfaceView {
  // her kare: yüksek çözünürlüklü yüzey parçaları, kaynak künyesi ve durum iletisi
  updateTiles() {
    const secili = this.earthDetailMode(), e = this.earth.position, kalkis = !!this.cam && this.cam.mode === 'LAUNCH';
    K.fov = this.camera.fov * Math.PI / 180;
    K.eyeE[0] = -e.x; K.eyeE[1] = -e.y; K.eyeE[2] = -e.z;                                   // sahne kameraya göre
    K.padGround = kalkis && this.padGroundCovers(K.eyeE);
    this.showPadGround(K.padGround);
    this.yuzey.guncelle({ camera: this.camera, H: this.canvas.clientHeight || 800, secili, dunyaKapali: K.padGround,
      alcak: kalkis && Math.hypot(e.x, e.y, e.z) < E.R_E + ALCAK_KM });
    this.tilesBusy = this.yuzey.mesgul;                                                     // app.js uyarlanır çözünürlüğe bildirir
    this.updateTileBadge(K, secili);
    this.updateTileStatus(K);
  }
  // kalkış canlandırmasında rampa çevresini kalkis3b/zemin.js çizer (ufka dek, kabartmalı): Dünya parçaları onun üstüne binmesin. Taban küre de gizlenir: zemin ağı
  // ~1650 km'ye dek uzanır; küre köşeleri zemine 0,25 m yaklaştığından derinlikte çakışırdı. Ama yalnız kameranın gördüğü yer (altındaki nokta + ufuk) bu
  // karenin içindeyken: kamera uzaklaşınca ya da roket karenin kıyısına varınca zemin gizlenir, gerçek küre ve yüzey parçaları çizilir (yoksa uzaktan
  // bakışta kara bir küre üstünde süzülen bir kare görünürdü). launchcam.js groundCovers
  padGroundCovers(eyeE) {
    const A = this.asc, padP = A && A.state && A.state.pad;
    return !!(padP && A.ground && A.ground.ready && groundCovers(eyeE, padP.pos, E.R_E));
  }
  showPadGround(padGround) {
    const AG = this.asc && this.asc.ground, em = this.earth.material[0];                    // tek elemanlı malzeme dizisi (ufuk yamaları: gezegen3b/kure.js)
    if (AG && AG.ready && AG.mesh.visible !== padGround) AG.mesh.visible = padGround;
    if (em.visible === padGround) em.visible = !padGround;
  }
}
mixin(SurfaceView, SurfaceBadge);
