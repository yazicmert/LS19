// Çizim hızı planı: sahne neredeyse durağanken her ekran karesinde çizmek yalnız ekran kartını ısıtır (120 Hz ekranda saniyede 120 tam ekran çizim). Kare hızı,
// ekranda gerçekten hareket eden şeye göre seçilir; çözünürlük, doku ve hesap değişmez. Saf mantık (DOM ve THREE yok): test/test_karehizi.js.
//   dokunma  kullanıcı sürüklüyor, yakınlaştırıyor ya da bir şeye bastı: DOKUNMA_MS boyunca ekranın kendi hızı (120 Hz ekranda 120)
//   tam      hareketli sahne: uçuş, kalkış, film, hızlandırılmış zaman, akan yüzey parçaları → 60
//   sakin    yavaş hareket: yakından izlenen uydu, brifingin ağır dönen kamerası, inmiş araç → 30
//   dingin   duraklatılmış görev, ana sayfa, uzaktan gerçek hızda gökyüzü: iki kare arasında hiçbir şey bir piksel bile oynamaz → 15
// Seyreltme ekran yenilemesinin tam katıdır (60 Hz'de her 2. ya da 4. kare): aralıklar eşit kalır, titreme olmaz.
export const HIZ = { tam: 60, sakin: 30, dingin: 15 };
const DOKUNMA_MS = 1500, PENCERE = 9;

export class KareHizi {
  constructor() { this.son = 0; this.araliklar = []; this.bekleyen = 0; this.dokunma = -1e12; this.n = 1; this.hal = 'tam'; }
  dokun(now) { this.dokunma = now; }
  // her ekran karesinde bir kez: bu kare çizilsin mi
  ciz(now, hal) {
    if (this.son && now > this.son) { this.araliklar.push(now - this.son); if (this.araliklar.length > PENCERE) this.araliklar.shift(); }
    this.son = now; this.hal = now - this.dokunma < DOKUNMA_MS ? 'dokunma' : hal;
    this.n = this.hal === 'dokunma' ? 1 : this.bolen(HIZ[hal] || HIZ.tam);
    if (++this.bekleyen < this.n) return false;
    this.bekleyen = 0; return true;
  }
  // ekran yenileme hızının hedefe bölümü (aşağı yuvarlanır: hedefin altına belirgin inilmez; 144 Hz'de 60 → 72). Ekran kartı yetişemiyorsa aralık uzundur, bölen 1 kalır
  bolen(hedef) {
    if (this.araliklar.length < 3) return 1;
    const s = [...this.araliklar].sort((a, b) => a - b), T = s[s.length >> 1];
    return Math.max(1, Math.floor(1000 / T / hedef * 1.1));
  }
  // bilerek seyreltilmiş kare: uyarlanır çözünürlük (perfgov.js) bu aralıkları yavaşlık sanmasın
  get seyrek() { return this.n > 1 && this.hal !== 'tam'; }
}

// sahnenin hâli → 'tam' | 'sakin' | 'dingin'. d: { akiyor (yüzey parçaları, kamera geçişi, bulutların belirmesi, açılış, dışa aktarım, film, kalkış), kart (roket kartı sahneyi örtüyor), brifing, gorev (görev motoru mu),
// ucuyor (görev oynuyor), bitti (araç indi, saat işliyor), merkez (ana sayfa), kamera, uzaklik (km),
// yerde (gözlemci geniş açıyla seçtiği yere bakıyor: ağır sahne, gökyüzü saniyede birkaç piksel kayar) }
const UZAK = { EARTH: 12000, MOON: 4000, SYSTEM: 0, EMB: 9000, SOLAR: 0 };          // km: bu uzaklıktan ötede gerçek hızda uydular ve yüzey saniyede birkaç pikselden az kayar
export function sahneHali(d) {
  if (d.akiyor) return 'tam';
  if (d.kart) return 'dingin';
  if (d.brifing) return d.gorev && d.ucuyor ? 'tam' : 'sakin';
  if (d.gorev) return !d.ucuyor ? 'dingin' : d.bitti ? 'sakin' : 'tam';
  if (d.merkez) return 'dingin';
  return d.yerde || d.kamera in UZAK && d.uzaklik >= UZAK[d.kamera] ? 'dingin' : 'sakin';
}
