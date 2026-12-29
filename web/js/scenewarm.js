// Gölgelendirici programlarını ilk çizimden önce hazırlama (World'e karıştırılır): hangi nesneler, ne zaman. Derlemenin kendisi temel3b/derle.js'te.
import { sahneDerle, katmanDerle, gizliyiCiz } from './temel3b/index.js';

export class SceneWarm {
  // Program anahtarı görünür nokta ışığı sayısını taşır: araç (iniş motorunun ışığı) gizliyken sayı 1'den 0'a düşer, açılışta derlenen programlar kullanılmaz ve
  // ilk karede yeniden derlenirdi (performans.md §22). Görünen nokta ışığı yoksa yerine parlaklığı sıfır yedek ışık sayılır: sayı hep 1, görüntü aynı.
  isikDengele() {
    const gorunur = (o) => {
      for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === this.scene) return true; }
      return false;
    };
    this.yedekIsik.visible = !(gorunur(this.arac.isik) || (this.asc && this.asc.plumeLight && gorunur(this.asc.plumeLight)));
  }
  // açılışta bütün sahne; yüzey parçalarının (WELD/HLS, Kaguya) saydam geçiş programları da
  async precompile() {
    this.isikDengele();
    this.warmMats = this.yuzey.isinacak();                                         // atılmaz: program önbellekte kalır
    await sahneDerle(this.renderer, this.scene, this.camera, this.warmMats);
  }
  // O ana kadar çizilmemiş (gizli) nesnelerin ilk çizimi yükleme örtüsü altında (app.js › reveal, ilk gerçek kareden hemen sonra): motor alevleri ve ışıma
  // sprite'ları ilk kez TLI yanmasında görünür; derlenmiş programın ilk kullanımı (three'nin eşzamanlı hata/uniform sorgusu, bazı sürücülerde ertelenmiş derleme)
  // uçuşun ortasında 0,5–0,8 sn kilitliyordu (performans.md §18).
  // Kapsam yalnız araç (alevler, RCS, ışımalar) ve parçacıklar: sahnenin geri kalanındaki gizli katmanların dokuları ertelenmiş kalır (§15–§17).
  primeHidden() {
    const { grup, efekt } = this.arac;
    return gizliyiCiz(this.renderer, [grup, efekt.toz.group, efekt.puf.group], this.scene, this.camera);
  }
  // Sonradan eklenen katmanların (gökyüzü noktaları, uydu aile modelleri) programları; yoksa veri gelince ilk karede derlenip ana iş parçacığını tutuyordu
  // (docs/performans.md §17). Işık durumu program anahtarına girer: kare çizileceği ışıklarla çağrılmalı (app.js › skyFrame).
  async warm(objs) {
    this.isikDengele();
    await katmanDerle(this.renderer, objs, this.scene, this.camera);
  }
}
