// Nokta bulutlarının (uydu, asteroit) konumu iş parçacığında ne zaman ve hangi an için hesaplansın. İki hesap arasında gölgelendirici konumu hız ve yerçekimi ivmesiyle
// (2. derece) ilerletir; hata aralığın küpüyle büyür. Hesap anı bu yüzden "şimdi" değil sıradaki aralığın ortasıdır: en uzun ilerletme yarıya, hata sekizde bire iner.
//   yari   aralığın yarısı (benzetim sn): bundan uzak konum yeniden istenir
//   araMs  iki istek arasında en az gerçek süre (hızlandırılmış zaman)
//   atla   bundan büyük sıçramada (tarih değişti) beklemeden istenir
// Saf mantık: test/test_karehizi.js
export class KonumPlani {
  constructor({ yari, araMs, atla }) { this.yari = yari; this.araMs = araMs; this.atla = atla; this.t = null; this.now = 0; this.hiz = 0; this.son = -1e12; }
  // t: şimdiki benzetim zamanı, tHesap: elimizdeki konumların anı (yoksa null), bekliyor: yanıt yolda → hesaplanacak an ya da null
  iste(t, now, tHesap, bekliyor) {
    if (this.t !== null && now > this.now) this.hiz = Math.abs(t - this.t) > this.atla ? 0 : (t - this.t) / (now - this.now) * 1000;       // benzetim sn / gerçek sn
    this.t = t; this.now = now;
    if (bekliyor) return null;
    const f = tHesap === null ? Infinity : Math.abs(t - tHesap);
    if (!(f > this.atla || (f > this.yari && now - this.son > this.araMs))) return null;
    this.son = now;
    return this.hiz ? t + Math.sign(this.hiz) * Math.max(0.96 * this.yari, Math.abs(this.hiz) * this.araMs / 1600) : t;
  }
}
