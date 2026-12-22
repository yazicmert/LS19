// Saptırma iş parçacığının (deflectwork.js) istek yöneticisi. Aynı anda tek istek sürer; yenisi süreni iptal eder.
// İş parçacığı eşzamanlı tümleme yaparken ileti okuyamaz: uzun istek ancak iş parçacığı kapatılarak durur. Taranan hedefin durumu (T) bu yüzden burada
// da saklanır ("iz"): yeni kurulan iş parçacığına sonraki istekle birlikte verilir, hedef yeniden taranmaz ve sonuç aynı kalır (test/test_deflectui.js).
// Her istek kendi geri çağrılarını taşır; iptal edilen isteğin yanıtı hiçbir yere yazılmaz.
//   cb: { ilerleme(metin), bitti(ileti), hata(metin), iptal() } — bitti/hata/iptal'den tam biri, bir kez çağrılır

const KOMUT = { scan: 'target', deflect: 'deflect', porkchop: 'porkchop', path: 'path' };

// 'error' olayının metni. Modül dosyası inmediğinde tarayıcı ileti vermez: nedeni ve yapılacağı söyleyen tam cümle kullanılır
export const isciHatasi = (e) => (e && e.message ? 'Hesap iş parçacığı hatası: ' + e.message : 'Hesap iş parçacığı yüklenemedi: bağlantını denetleyip yeniden dene.');

export class DfIsci {
  // kur(): yeni Worker (deflectui.js; Node sınamasında taklidi)
  constructor(kur) { this.kur = kur; this.w = null; this.yuklu = false; this.iz = null; this.istek = null; this.no = 0; }

  get kind() { return this.istek ? this.istek.kind : ''; }

  iste(kind, veri, cb = {}) {
    this.iptal();
    if (kind === 'scan') this.iz = null;                                     // yeni hedef: eskisinin durumu geçersiz
    const q = this.istek = { no: ++this.no, kind, cb };
    try {
      if (!this.w) this.ac();
      this.w.postMessage({ cmd: KOMUT[kind], id: q.no, ...veri, ...(kind !== 'scan' && !this.yuklu && this.iz ? { iz: this.iz } : {}) });
    } catch (e) { this.kapat(); this.bitir(q, 'hata', String((e && e.message) || e)); }
    return q.no;
  }

  // süren isteği bırak. Yakın geçiş yolu (path) kısadır: iş parçacığı kapatılmaz, yanıtı atılır
  iptal() {
    const q = this.istek; if (!q) return;
    if (q.kind !== 'path') this.kapat();
    this.bitir(q, 'iptal');
  }

  ac() {
    const w = this.w = this.kur(); this.yuklu = false;
    w.onmessage = (e) => { if (this.w === w) this.yanit(e.data); };
    w.onerror = (e) => {                                                     // modül inmedi ya da çöktü: ölü iş parçacığı tutulmaz, sonraki istek yenisini kurar
      if (this.w !== w) return;
      this.kapat(); if (this.istek) this.bitir(this.istek, 'hata', isciHatasi(e));
    };
  }
  kapat() { const w = this.w; this.w = null; this.yuklu = false; if (w) { w.onmessage = w.onerror = null; w.terminate(); } }

  yanit(d) {
    const q = this.istek; if (!q || d.id !== q.no) return;
    if (d.type === 'progress') { if (q.cb.ilerleme) q.cb.ilerleme(d.msg); return; }
    if (d.type === 'error') { this.bitir(q, 'hata', d.msg); return; }
    this.yuklu = true; if (d.type === 'target') this.iz = d.iz;
    this.bitir(q, 'bitti', d);
  }
  bitir(q, ne, veri) { if (this.istek !== q) return; this.istek = null; if (q.cb[ne]) q.cb[ne](veri); }
}
