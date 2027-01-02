// Fizik iş parçacığının yaşam döngüsü (app.js): kurar, iletileri yönlendirir, yüklenemezse bırakır; sonraki görev kurulumu yenisini açar.
// Dosya inmezse tarayıcı yalnız 'error' olayı verir, worker.js'in kendi {type:'error'} iletisi gelmez: dinlenmezse görev ekranı sonsuza dek bekler.
//   ac()       → yeni Worker
//   ileti(e)   ← iş parçacığının iletileri
//   sorun(m)   ← görev gönderilmiş iş parçacığı yüklenemedi (bırakıldı) ya da yakalanmamış hata verdi
// Sessiz ölüm (tarayıcı iş parçacığını olay vermeden kapatır): sağlam iş parçacığı duraklatılmışken bile yarım saniyede bir durum bildirir. Kendiliğinden yoklanmaz (uzun atlama
// ve meşgul ana iş parçacığı yanlış alarm verirdi); yalnız kullanıcı görevi kurar ya da baştan başlatırken bakılır: o an yenisini açmak sağlam olanda da zararsızdır.
const SESSIZ_MS = 10000;                                               // bu süre ileti gelmediyse iş parçacığı ölmüş sayılır

export class FizikIsci {
  constructor({ ac, ileti, sorun, saat = () => performance.now() }) { this.saat = saat; this.son = 0; this.gorevi = null; this.ac = ac; this.ileti = ileti; this.sorun = sorun; this.w = null; this.canli = false; this.kuruldu = false; this.kur(); }
  // kuruldu: bu iş parçacığına görev (init) gönderildi mi; canli: ondan en az bir ileti geldi mi (dosya yüklendi)
  kur() {
    this.canli = false; this.kuruldu = false;
    let w; try { w = this.ac(); } catch (e) { this.w = null; this.sorun(String((e && e.message) || e)); return; }
    this.w = w;
    w.onmessage = (e) => { if (this.w === w) { this.canli = true; this.son = this.saat(); this.ileti(e); } };
    w.onerror = w.onmessageerror = (e) => {
      if (this.w !== w) return;
      const m = (e && e.message) || 'fizik motoru yüklenemedi', bekleyen = this.kuruldu;
      if (!this.canli) this.birak();                                      // hiç ileti gelmedi: dosya inmedi ya da açılırken düştü
      if (bekleyen) this.sorun(m);                                        // görev gönderilmediyse bekleyen yok: sonraki gorev() yeni iş parçacığı kurar
    };
  }
  birak() { if (this.w) this.w.terminate(); this.w = null; this.canli = false; this.kuruldu = false; }
  sessiz() { return this.canli && this.saat() - this.son > SESSIZ_MS; }
  // baştan başlat: iş parçacığı sessizse görev yenisinde kurulur (ek: o günden beri değişen seçimler)
  bastan(ek) {
    if (this.gorevi && (!this.w || this.sessiz())) this.gorev({ ...this.gorevi, ...ek }); else this.gonder({ cmd: 'restart' });
  }
  // görevi kur: ilk seferinde (ya da iş parçacığı yenilendiyse) 'init', sonrakilerde 'design'
  gorev(m) {
    this.gorevi = m;
    if (this.sessiz()) this.birak();
    if (!this.w) this.kur();
    if (!this.w) return;
    const cmd = this.kuruldu ? 'design' : 'init'; this.kuruldu = true; this.w.postMessage({ cmd, ...m });
  }
  // öbür komutlar: iş parçacığı yoksa yok sayılır (yeni görev kurulunca geçerli durum yeniden gönderilir)
  gonder(m) { if (this.w) this.w.postMessage(m); }
}
