// Yüzey ayrıntısı (scene.js'ten ayrıldı; World'e karıştırılır): yakınlaştıkça gelen NASA parçalarının her karedeki güncellemesi, kalkışta rampa zeminiyle
// değişimi ve iniş arazisi yamasının yerleşimi. Katmanların kurulması surfacelayers.js, kaynak düğmesi ve durum iletisi surfacebadge.js (metinleri surfacecredit.js).
import * as THREE from 'three';
import * as E from './engine.js';
import { add, sub, norm, dot, mtv } from './vec3.js';
import { groundCovers } from './launchcam.js';
import { mixin } from './mixin.js';
import { SurfaceLayers } from './surfacelayers.js';
import { SurfaceBadge } from './surfacebadge.js';

export { EARTH_E2 } from './surfacelayers.js';
export { yuzeyMetni, havaMetni, kameraMetni } from './surfacecredit.js';

// iniş arazisi yamasının (60 km yarıçap) çizildiği en büyük kamera uzaklığı: ötesinde kürenin yüzey parçaları aynı görüntüyü en az onun kadar net gösterir
const TERRAIN_FAR_KM = 120;
const TERRAIN_GECE_KM = 30;              // bundan uzakta gece ya da tutulmada arazi yerine küre çizilir
const AY_EN_ALCAK = E.R_M - 10.1, AY_EN_YUKSEK = E.R_M + 11.05;                // km: LOLA kabartmasının sınırları
const ALCAK_KM = 30, KABUK_INDIR = 1 - 0.36 / E.R_E;                           // alçak kalkış kamerası; kabukların o sıradaki ölçeği (360 m aşağı)
const KATMANLAR = [['earthTiles', 'earth'], ['earthWeld', 'earth'], ['earthHls', 'earth'], ['moonTiles', 'moon'], ['moonTiles2', 'moon']];

// karenin yüzey bilgisi (her karede yeniden doldurulur): eyeE: kamera Dünya merkezine göre (km), H: görüntü yüksekliği (piksel), fov (rad),
// alcak: alçak kalkış kamerası, padGround: rampa zemini çizilecek; pending … drawn: katmanların toplam durumu
const K = { eyeE: [0, 0, 0], H: 0, fov: 0, alcak: false, padGround: false, pending: 0, failed: 0, loaded: 0, drawn: 0 };
const bakis = new THREE.Vector3(), gozC = new THREE.Vector3(), bakisC = new THREE.Vector3(), qTers = new THREE.Quaternion();

export class SurfaceView {
  // iniş arazisi yaması: yalnız yakınken çizilir; uzakta hem yama hem Ay küresindeki delik kapatılır (yarım milyon üçgen ve delik gölgelendirme işi kalmaz)
  // Ufuk ötesi: yama, kameradan bakışta Ay'ın ufkunun tamamen ötesindeyse görünemez (LLO'da yörüngenin çoğu): çizilmez. Görülebilen bir noktaya
  // giden doğru parçası (R_ay − 10,1) küresine giremez → Ay merkezinden açı ≤ acos(rMin/d) + acos(rMin/rMax); yamanın köşeleri (~85 km) için
  // 0,06 rad pay (köşeler 0,049 rad; gezegen3b/bodyband.js ile aynı sınır).
  // Arazi sahnenin ışığıyla (aracın tutulması ve ortam ışığı) boyanır, küre kendi gölgelendiricisiyle: uzaktan bakışta iniş yeri geceyse ya da araç
  // gölgedeyse arazi kara (ya da parlayan) bir daire olurdu; o durumda küre çizilir.
  placeTerrain(rm, Mme, eye, rel, sun) {
    const sp = add(rm, mtv(Mme, this.terrainSite)), ce = sub(eye, rm), sv = sub(sp, rm), dm = norm(ce);
    const ang = Math.acos(Math.max(-1, Math.min(1, dot(ce, sv) / (dm * norm(sv)))));
    const over = dm > AY_EN_ALCAK && ang > Math.acos(Math.min(1, AY_EN_ALCAK / dm)) + Math.acos(AY_EN_ALCAK / AY_EN_YUKSEK) + 0.06;
    const uz = norm(sub(sp, eye)), karanlik = uz > TERRAIN_GECE_KM && ((this.eclipse ?? 1) < 1 || dot(sub(sun, sp), sv) < 0);
    const near = uz < TERRAIN_FAR_KM && !over && !karanlik;
    rel(sp, this.terrain.position); this.terrain.quaternion.copy(this.moon.quaternion);
    if (this.terrain.visible !== near) { this.terrain.visible = near; this.moonU.holeCos.value = near ? this.holeCos0 : 2.0; }
    if (near) { this.siteImage.update(this.moonSite); this.siteImage.uniforms.siteYukari.value.set(...sv).normalize(); }
  }

  // her kare: yüksek çözünürlüklü yüzey parçaları, kaynak künyesi ve durum iletisi
  updateTiles() {
    const mode = this.earthDetailMode();
    if (this.earthWeld) { this.earthWeld.userOn = mode === 'weld'; this.earthHls.userOn = mode === 'hls'; }
    this.beginTileFrame();
    if (this.moon.position.length() < 40 * E.R_M) this.loadMoonGain();                     // Ay dokularının tam çözünürlük eşiği (scene.js)
    this.showPadGround(K.padGround);
    let busy = false;
    for (const [ad, cisim] of KATMANLAR) if (this[ad] && this.updateTileLayer(this[ad], this[cisim])) busy = true;
    this.tilesBusy = busy;                                                                  // parça GPU yüklemesi/geçişi sürüyor: app.js uyarlanır çözünürlüğe bildirir
    this.updateTileBadge(K, mode);
    this.updateTileStatus(K);
  }
  beginTileFrame() {
    const cam = this.camera, e = this.earth.position, kalkis = !!this.cam && this.cam.mode === 'LAUNCH';
    cam.updateMatrixWorld(true); cam.getWorldDirection(bakis);
    K.fov = cam.fov * Math.PI / 180; K.H = this.canvas.clientHeight || 800;
    K.eyeE[0] = -e.x; K.eyeE[1] = -e.y; K.eyeE[2] = -e.z;                                   // sahne kameraya göre
    K.alcak = kalkis && Math.hypot(e.x, e.y, e.z) < E.R_E + ALCAK_KM;
    K.padGround = kalkis && this.padGroundCovers(K.eyeE);
    K.pending = K.failed = K.loaded = K.drawn = 0;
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
  // Dönen: katman GPU'ya yüklüyor ya da geçiş yapıyor mu
  updateTileLayer(layer, body) {
    if (!body.visible || layer.userOn === false || (K.padGround && body === this.earth)) { layer.setEnabled(false); return false; }
    const { fov, H } = K;
    this[body === this.moon ? 'moonU' : 'earthU'].pikselAci.value = 2 * Math.tan(fov / 2) / H;
    // rampa zemini yokken (iniyor ya da alınamadı) alçak kalkış kamerası: ince parçaların kabuğu (~400 m, tilegrid.js shellLift) rampayı örtmesin, 360 m alçaltılır
    if (layer.shells) layer.group.scale.setScalar(K.alcak ? KABUK_INDIR : 1);
    // kamera cisim sabit çerçevesinde
    qTers.copy(body.quaternion).invert();
    layer.update(gozC.copy(body.position).negate().applyQuaternion(qTers), bakisC.copy(bakis).applyQuaternion(qTers), fov, this.camera.aspect, H);
    const s = layer.stats;
    K.pending += s.pending; K.failed += s.failed; K.loaded += s.loaded; K.drawn += s.drawn;
    return layer.busy;
  }
}
mixin(SurfaceView, SurfaceLayers, SurfaceBadge);
