// Fizik iş parçacığının yaşam döngüsü (app.js): kurar, iletileri yönlendirir, yüklenemezse bırakır; sonraki görev kurulumu yenisini açar.
// Dosya inmezse tarayıcı yalnız 'error' olayı verir, worker.js'in kendi {type:'error'} iletisi gelmez: dinlenmezse görev ekranı sonsuza dek bekler.
//   ac()       → yeni Worker
//   ileti(e)   ← iş parçacığının iletileri
//   sorun(m)   ← görev gönderilmiş iş parçacığı yüklenemedi (bırakıldı) ya da yakalanmamış hata verdi
export class FizikIsci {
  constructor({ ac, ileti, sorun }) { this.ac = ac; this.ileti = ileti; this.sorun = sorun; this.w = null; this.canli = false; this.kuruldu = false; this.kur(); }
  // kuruldu: bu iş parçacığına görev (init) gönderildi mi; canli: ondan en az bir ileti geldi mi (dosya yüklendi)
  kur() {
    this.canli = false; this.kuruldu = false;
    let w; try { w = this.ac(); } catch (e) { this.w = null; this.sorun(String((e && e.message) || e)); return; }
    this.w = w;
    w.onmessage = (e) => { if (this.w === w) { this.canli = true; this.ileti(e); } };
    w.onerror = w.onmessageerror = (e) => {
      if (this.w !== w) return;
      const m = (e && e.message) || 'fizik motoru yüklenemedi', bekleyen = this.kuruldu;
      if (!this.canli) this.birak();                                      // hiç ileti gelmedi: dosya inmedi ya da açılırken düştü
      if (bekleyen) this.sorun(m);                                        // görev gönderilmediyse bekleyen yok: sonraki gorev() yeni iş parçacığı kurar
    };
  }
  birak() { if (this.w) this.w.terminate(); this.w = null; this.canli = false; this.kuruldu = false; }
  // görevi kur: ilk seferinde (ya da iş parçacığı yenilendiyse) 'init', sonrakilerde 'design'
  gorev(m) {
    if (!this.w) this.kur();
    if (!this.w) return;
    const cmd = this.kuruldu ? 'design' : 'init'; this.kuruldu = true; this.w.postMessage({ cmd, ...m });
  }
  // öbür komutlar: iş parçacığı yoksa yok sayılır (yeni görev kurulunca geçerli durum yeniden gönderilir)
  gonder(m) { if (this.w) this.w.postMessage(m); }
}
