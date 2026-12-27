// Gölgelendirici programlarını ilk çizimden önce hazırlama (scene.js'ten ayrıldı; World'e karıştırılır): açılışta bütün sahne (precompile),
// gizli nesnelerin ilk çizimi (primeHidden) ve sonradan eklenen katmanlar (warm).
import * as THREE from 'three';

const enCok10sn = (p) => Promise.race([p, new Promise((res) => setTimeout(res, 10000))]);          // takılırsa ilk çizimde derlenir
// nesnenin yerine geçen geçici çizim: aynı geometri, malzeme ve gölge durumu (program aynı olsun); çizgi, sprite ve grup için null
function vekil(o) {
  if (o.isInstancedMesh) return new THREE.InstancedMesh(o.geometry, o.material, 1);
  if (o.isPoints) return new THREE.Points(o.geometry, o.material);
  return o.isMesh ? new THREE.Mesh(o.geometry, o.material) : null;
}
const gorunmezMesh = (mat) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1e-6, 1e-6), mat); o.frustumCulled = false; return o; };
const golgeAl = (p, o) => { p.receiveShadow = o.receiveShadow; p.castShadow = o.castShadow; return p; };

export class SceneWarm {
  // Programları (gölgelendirici bağlama) ilk çizimden önce derle: KHR_parallel_shader_compile varsa ana iş parçacığını tutmadan.
  // Eşzamanlı hata denetimi paralel derlemeyi engeller: derleme sırasında kapatılır, sonra bağlama durumu toplu denetlenir.
  // Program anahtarı görünür nokta ışığı sayısını taşır: araç (iniş motorunun ışığı) gizliyken sayı 1'den 0'a düşer, açılışta derlenen programlar kullanılmaz ve
  // ilk karede yeniden derlenirdi (performans.md §22). Görünen nokta ışığı yoksa yerine parlaklığı sıfır yedek ışık sayılır: sayı hep 1, görüntü aynı.
  isikDengele() {
    const gorunur = (o) => {
      for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === this.scene) return true; }
      return false;
    };
    this.yedekIsik.visible = !(gorunur(this.engineLight) || (this.asc && this.asc.plumeLight && gorunur(this.asc.plumeLight)));
  }
  async precompile() {
    this.isikDengele();
    const r = this.renderer, gl = r.getContext(), was = r.debug.checkShaderErrors;
    // bindirme parçalarının (WELD/HLS, Kaguya) saydam geçiş programları da: derleme boyunca sahnede görünmez boyutta bir mesh; malzeme atılmaz (program önbellekte kalır)
    const warm = [this.earthWeld, this.earthHls, this.moonTiles2].filter((L) => L && L.overlay).map((L) => gorunmezMesh(L.warmMaterial()));
    for (const o of warm) this.scene.add(o);
    this.warmMats = warm.map((o) => o.material);
    try {
      r.debug.checkShaderErrors = false;
      if (r.extensions.has('KHR_parallel_shader_compile')) await enCok10sn(r.compileAsync(this.scene, this.camera));
      else r.compile(this.scene, this.camera);            // eklenti yok: eşzamanlı derle (yine de ilk çizim karesinden önce, yükleme ekranındayken); compileAsync uyarı basardı
    } catch (e) { /* ilk çizimde derlenir */ } finally { r.debug.checkShaderErrors = was;
      for (const o of warm) { this.scene.remove(o); o.geometry.dispose(); }
    }
    for (const p of r.info.programs || []) {
      if (p.program && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error('Gölgelendirici bağlanamadı:', gl.getProgramInfoLog(p.program));
    }
  }
  // O ana kadar çizilmemiş (gizli) nesnelerin ilk çizimi yükleme örtüsü altında (app.js › reveal, ilk gerçek kareden hemen sonra): motor alevleri ve ışıma
  // sprite'ları ilk kez TLI yanmasında görünür; derlenmiş programın ilk kullanımı (three'nin eşzamanlı hata/uniform sorgusu, bazı sürücülerde ertelenmiş derleme)
  // uçuşun ortasında 0,5–0,8 sn kilitliyordu (performans.md §18). Vekiller asıl malzemeyle, asıl sahnenin ışıklarıyla (program anahtarı aynı) tuvale 1×1 makasla
  // çizilir; sahnenin geri kalanı o an gizlenir.
  // Kapsam yalnız araç (alevler, RCS, ışımalar) ve parçacıklar: sahnenin geri kalanındaki gizli katmanların dokuları ertelenmiş kalır (§15–§17).
  primeHidden() {
    const S = this.scene, prox = [];
    const hidden = (o) => { for (let p = o; p && p !== S; p = p.parent) if (!p.visible) return true; return false; };
    const gizliyiEkle = (o) => {
      if (!o.material || !hidden(o) || o.isSkinnedMesh) return;
      const p = o.isSprite ? new THREE.Sprite(o.material) : vekil(o);
      if (p) { golgeAl(p, o).frustumCulled = false; prox.push(p); }
    };
    for (const root of [this.vehicle, this.dust && this.dust.group, this.puffs && this.puffs.group]) if (root) root.traverse(gizliyiEkle);
    if (prox.length) this.drawOnePixel(prox);
    return prox.length;
  }
  // yalnız verilen nesneleri (ve ışıkları) tuvalin tek pikseline çiz
  drawOnePixel(prox) {
    const r = this.renderer, S = this.scene, hid = S.children.filter((c) => !c.isLight && c.visible);
    for (const c of hid) c.visible = false;
    S.add(...prox);
    try {
      r.setScissorTest(true); r.setScissor(0, 0, 1, 1); r.render(S, this.camera);
    } catch (e) { /* ilk görünüşte çizilir */ } finally {
      r.setScissorTest(false); S.remove(...prox);
      for (const c of hid) c.visible = true;
      for (const p of prox) if (p.isInstancedMesh) p.dispose();
    }
  }
  // Sonradan eklenen katmanların (gökyüzü noktaları, uydu aile modelleri) programlarını ilk çizimlerinden önce derle; yoksa veri gelince ilk karede derlenip
  // ana iş parçacığını tutuyordu (docs/performans.md §17). Aynı geometri ve malzemeyle vekiller geçici bir sahneye konur ve yalnız onlar derlenir; ışıklar ve sis
  // asıl sahneden gelir (three r170: compile(nesneSahnesi, kamera, hedefSahne)). Bütün sahne derlenseydi bu görünümde hiç çizilmeyen nesnelerin programları da
  // derlenirdi (gökyüzüyle açılışta 16 fazla program). Paralel derleme varsa ana iş parçacığı tutulmaz.
  async warm(objs) {
    this.isikDengele();
    const r = this.renderer, tmp = new THREE.Scene();
    const ekle = (o) => { const p = o.material && o.geometry ? vekil(o) : null; if (p) tmp.add(golgeAl(p, o)); };
    for (const root of objs) if (root) root.traverse(ekle);
    if (!tmp.children.length) return;
    // ışık durumu program anahtarına girer: kare çizileceği ışıklarla çağrılmalı (app.js › skyFrame). Hata denetimi ilk kullanımda yapılır (checkShaderErrors).
    try {
      if (r.extensions.has('KHR_parallel_shader_compile')) await enCok10sn(r.compileAsync(tmp, this.camera, this.scene));
      else r.compile(tmp, this.camera, this.scene);                     // r170: nesneler 1. sahneden, ışık/sis hedef sahneden
    } catch (e) { /* ilk çizimde derlenir */ }
  }
}
