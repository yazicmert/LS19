// Fragman ve bölüm önizlemesinin başlatılması (app.js): açık gösterim kapanır, geçmiş kaydı tıklama anında eklenir, başlamazsa geri alınır.
// Yükleme sürerken yeni bir gösterim istenirse eskisinin sözü sonradan false döner: sıra numarası eskiyen çağrı hiçbir şeye dokunmaz, yoksa yenisini kapatırdı.
//   baslat(f): f() → başladı mı sözü. Dönüş: true başladı, false başlamadı ya da yüklenirken kapatıldı, null yerini yeni bir gösterim aldı
export class Gosterim {
  constructor({ cinema, ac, kapat }) { this.cinema = cinema; this.ac = ac; this.kapat = kapat; this.no = 0; }
  async baslat(f) {
    const n = ++this.no, C = this.cinema;
    if (C.on) C.stop();
    this.ac();
    let ok = false;
    try { ok = await f(); } catch (e) { console.error('Gösterim başlatılamadı', e); }
    if (n !== this.no) return null;
    if (!ok) { if (C.on) C.stop(); else this.kapat(); }
    return !!ok;
  }
}
