// Ekranı kaplayan katmanların (kalkış izleme 'asc', sinematik gösterim 'cine') geçmiş kaydı: telefonda geri hareketi önce katmanı kapatır, görünüm aynı kalır.
//   ac(k):       kayıt, kullanıcı tıklamasında, beklemeden önce eklenir (etkileşimsiz eklenen kaydı tarayıcı geri düğmesinde atlar)
//   kapat(k):    katman kendiliğinden bitti: kaydı bir tur sonra geri alınır. Bu arada aynı katman yeniden açılırsa (fragman "Baştan oynat") geri alma iptal edilir,
//                başka katman açılırsa (alttaki kapansın ya da kapanmasın: ekranı tek katman kaplar) kayıt ona devredilir; yoksa gecikmiş geri alma yeni açılan katmanı kapatırdı
//   geriGeldi(): popstate başında çağrılır → şu anki katman (ya da null). Kendi geri almamız sürerken yeniden açılan katmanın kaydı burada geri konur.
// Geçmiş nesnesi, adres ve zamanlayıcı dışarıdan verilir (test/test_katman.js).
export class Katmanlar {
  constructor(gecmis, { adres = () => location.href, sonra = (f) => setTimeout(f, 0) } = {}) {
    this.g = gecmis; this.adres = adres; this.sonra = sonra;
    this.bekleyen = null;                                                          // geri alınması bekleyen katman
    this.geriAlinan = false; this.yeniden = null;                                  // history.back() çağrıldı, popstate henüz gelmedi; bu arada açılan katman
  }
  get ust() { return (this.g.state && this.g.state.layer) || null; }
  ekle(k) { this.g.pushState({ ...(this.g.state || {}), layer: k }, '', this.adres()); }
  ac(k) {
    this.bekleyen = null;
    if (this.geriAlinan) { this.yeniden = k; return; }
    if (this.ust === k) return;
    if (this.ust) this.g.replaceState({ ...(this.g.state || {}), layer: k }, '', this.adres());
    else this.ekle(k);
  }
  kapat(k) {
    if (this.geriAlinan && this.yeniden === k) { this.yeniden = null; return; }
    this.bekleyen = k;
    this.sonra(() => {                                                             // katman, alan geçişiyle kapandıysa yeni kayıt zaten üstte: geri alınmaz
      if (this.bekleyen !== k) return; this.bekleyen = null;
      if (this.ust === k) { this.geriAlinan = true; this.g.back(); }
    });
  }
  geriGeldi() {
    if (this.geriAlinan) { this.geriAlinan = false; const k = this.yeniden; this.yeniden = null; if (k && this.ust !== k) this.ekle(k); }
    return this.ust;
  }
}
