# Fizik ispatları: kendi bilgisayarında çalıştır

*[English](README.en.md)*

LS19'un fiziği tarayıcıda koşar. Buradaki beş hesap tarayıcı için fazla ağırdır; siteyi yavaşlatmasın diye ayrı tutulur ve kendi bilgisayarında çalışır. Betikler fiziği kopyalamaz: sitede koşan modülleri (`web/js/`) içe aktarır ve onları ayrı yazılmış bir çözümle, kapalı biçimli bir kuramla ya da uçuş kaydıyla karşılaştırır.

"İspat" burada sayısal doğrulama demektir, matematiksel ispat değil: kodun denenen durumlarda doğru sonuç verdiğini gösterir, her durumda vereceğini göstermez.

| Betik | Soru | Süre\* | Veri |
|---|---|---|---|
| `1-cozucu.mjs` | Yörünge çözücüsü ne kadar hata yapar? | 1 sn | gerekmez |
| `2-nbody.mjs` | Ay yolu, bağımsız bir çözümle kaç metre ayrılır? | 8 sn | JPL |
| `3-alcak-yorunge.mjs` | Alçak Ay yörüngesi neden yere düşer, kaç günde? | 40 sn | JPL |
| `4-lagrange.mjs` | Lagrange noktasında kalmak ne kadar yakıt ister? | 40 sn | gerekmez |
| `5-inis.mjs` | İnişin denklemleri doğru mu, iniş hatalara dayanır mı? | 80 sn | JPL |

\* 2 çekirdekle ölçüldü, ölçüm sırasında makinede başka işler de vardı. 3, 4 ve 5 bütün çekirdekleri kullanır; çekirdek arttıkça süre kısalır.

## Kurulum

Gereken: Node.js 20 ya da yenisi (sınamalar Node 22 ile koşar), JPL verisi için 44 MB indirme. Python ve `npm ci` gerekmez.

### 1. Node.js'i kur

**Windows:** [nodejs.org](https://nodejs.org) adresinden "LTS" kurucusunu indirip çalıştır ya da PowerShell'de:

```bash
winget install OpenJS.NodeJS.LTS
```

**macOS:** [nodejs.org](https://nodejs.org) kurucusu ya da Homebrew varsa:

```bash
brew install node
```

**Linux:** [nodejs.org/en/download](https://nodejs.org/en/download) sayfası dağıtımına uygun komutları verir. Dağıtımın kendi `nodejs` paketi 20'den eski olabilir.

Sonra yeni bir terminal aç (Windows'ta PowerShell, macOS'ta Terminal) ve sürüme bak. `v20` ya da daha büyük bir sayı görmelisin:

```bash
node -v
```

### 2. Kodu indir

Git varsa:

```bash
git clone --depth 1 https://github.com/yazicmert/LS19.git
```

```bash
cd LS19
```

Git yoksa: [ZIP dosyasını indir](https://github.com/yazicmert/LS19/archive/refs/heads/main.zip) (yaklaşık 30 MB), aç ve terminalde açılan klasöre gir. Klasörün adı `LS19-main` olur:

```bash
cd LS19-main
```

Bundan sonraki bütün komutlar bu klasörde çalıştırılır.

### 3. İlk hesabı çalıştır

Bu betik veri istemez; kurulumun doğru olduğunu da gösterir. Son satır `TAMAM` ile başlamalı:

```bash
node ispat/1-cozucu.mjs
```

### 4. JPL verisini indir

2, 3 ve 5 için gezegen ve Ay konumları (`de440s.bsp`) ile Ay'ın dönüşü (`moon_pa_de440_200625.bpc`) gerekir. Tek komut ikisini indirir, özetlerini denetler ve yerine koyar:

```bash
node tools/varliklar.mjs indir --grup cekirdek
```

`npm run varliklar` da olur, ama sitenin dokularını ve modellerini de indirir (yaklaşık 300 MB); burada gerekmez.

## Çıktı nasıl okunur

Her betik önce ne iddia edildiğini ve nasıl denendiğini yazar, sonra bir tablo basar: ölçülen değer, kabul sınırı, sonuç. Sınırın dışına çıkan satır `UYMUYOR` diye işaretlenir ve betik 1 çıkış koduyla biter. Rastgele sayılar sabit tohumludur: aynı Node sürümünde hep aynı sayılar çıkar; başka sürümde son basamaklar oynayabilir.

Seçenekler: `--uzun` daha çok örnekle koşar, `--hizli` birkaç saniyelik deneme yapar. Hepsini art arda çalıştırmak için:

```bash
npm run ispat
```

## 1. Sayısal çözücü

```bash
node ispat/1-cozucu.mjs
```

Çözücü, cevabı önceden bilinen üç problemde denenir: iki cisim yörüngesi, yayımlanmış Arenstorf yörüngesi (iki cismin çevresinde halkalar çizip başladığı yere döner) ve basık Dünya çevresinde alçak yörünge.

```text
| Sınanan                                        | Ölçülen  | Kabul sınırı | Sonuç |
|------------------------------------------------|----------|--------------|-------|
| Mertebe (Kepler, adım yarılama)                | 5,18     | 4,8 – 5,2    | UYGUN |
| Arenstorf yörüngesi: bir tur sonra açıklık     | 0,02 m   | 1 m          | UYGUN |
| Alçak yörünge, 3 saat: bağımsız çözücüyle fark | 0,29 m   | 1 m          | UYGUN |
| Alçak yörünge, 1 gün: bağımsız çözücüyle fark  | 29,36 m  | 100 m        | UYGUN |
| Alçak yörünge, 5 gün: bağımsız çözücüyle fark  | 770,98 m | 2500 m       | UYGUN |
```

Mertebe 5: adım yarıya inince hata 2⁵ = 32 kat küçülür. Son üç satır çözücünün sınırını gösterir. Her adımda küçük bir enerji hatası birikir ve konum farkı sürenin karesiyle büyür. Görev, alçak Dünya yörüngesinde birkaç saat kalır; bu sürede hata metrenin altındadır.

**Kanıtlamaz:** çözücünün günlerce süren alçak Dünya yörüngesinde metre doğruluğunda olduğunu. Değildir.

## 2. Dünya–Ay–Güneş N-cisim yolu

```bash
node ispat/2-nbody.mjs
```

200 rastgele Ay yolu iki kez hesaplanır. Motor, Dünya merkezli çerçevede çalışır ve gök cisimlerini kendisi tümler. Bağımsız kod Dünya'yı merkeze almaz, 16. mertebeden başka bir yöntemle çözer ve gök cisimlerinin yerini doğrudan JPL DE440 dosyasından okur.

```text
| Sınanan                                  | Ölçülen         | Kabul sınırı   | Sonuç |
|------------------------------------------|-----------------|----------------|-------|
| 1. gün: medyan / en büyük fark           | 1,74 / 2,02 m   | en büyük 5 m   | UYGUN |
| 3. gün: medyan / en büyük fark           | 9,01 / 10,22 m  | en büyük 20 m  | UYGUN |
| Ay'a varış: medyan / en büyük fark       | 17,06 / 39,56 m | en büyük 100 m | UYGUN |
| 3. gün, motor adımı en çok 20 s (10 yol) | 0,63 / 0,99 m   | en büyük 2 m   | UYGUN |
```

Son satır farkın kaynağını ayırır: motorun adımı kısalınca 9 m'lik fark 1 m'nin altına iner. Demek ki fark kuvvetlerden değil, adım boyundan gelir.

**Kanıtlamaz:** gerçek bir aracın bu yolda gideceğini. Güneş ışığı basıncı, motor sızıntısı ve yakış hataları iki hesapta da yoktur. İki kod cisimlerin kütlelerini, Dünya'nın kutup yönünü, JPL dosyası okuyucusunu ve GRAIL katsayı tablosunu ortak kullanır; oradaki bir hata burada görünmez (bunların ayrı sınamaları `web/test/` klasöründedir).

## 3. Alçak Ay yörüngesinin ömrü

```bash
node ispat/3-alcak-yorunge.mjs
```

Ay'ın içi düzgün değildir; bazı bölgeler daha yoğundur ve alçaktan geçen aracı daha çok çeker. Bu çekim yörüngenin şeklini haftalar içinde değiştirir: tur aynı enerjide kalır ama en alçak noktası alçalır. Betik aynı yörüngeleri motorla ve ayrı yazılmış Ay çekimiyle uçurur, sonra Apollo 15 ve 16'nın bıraktığı iki küçük uyduyu dener.

```text
| Sınanan                                      | Ölçülen                     | Kabul sınırı                             | Sonuç |
|----------------------------------------------|-----------------------------|------------------------------------------|-------|
| 30 km: motor / bağımsız konum farkı, 1. gün  | 3,1 m                       | 100 m                                    | UYGUN |
| 30 km: ömür, motor / bağımsız                | 3,15 gün / 3,15 gün         | fark 15 dk                               | UYGUN |
| 50 km: motor / bağımsız konum farkı, 1. gün  | 0,3 m                       | 100 m                                    | UYGUN |
| 50 km: ömür, motor / bağımsız                | 4,78 gün / 4,78 gün         | fark 15 dk                               | UYGUN |
| 100 km: motor / bağımsız konum farkı, 1. gün | 2,3 m                       | 100 m                                    | UYGUN |
| 100 km: ömür, motor / bağımsız               | 12,02 gün / 12,02 gün       | fark 15 dk                               | UYGUN |
| 30 km, pürüzsüz Ay (yalnız basıklık), 30 gün | çarpmaz, en az 28,5 km      | çarpmaz                                  | UYGUN |
| Apollo 16 uydusu (eğim 169°), 4 deneme: ömür | 29,6 – 47,7 gün             | hepsi 60 günde çarpar                    | UYGUN |
| … çarpma yeri kayda en yakın deneme          | 36,1 gün; 10,5° K, 114,4° D | kayıt 35,0 gün; 10,2° K, 112° D (±5 gün) | UYGUN |
| Apollo 15 uydusu (eğim 151°), 60 gün         | çarpmaz, en az 65 km        | çarpmaz (kayıt: 6 ay veri yolladı)       | UYGUN |
```

Nedeni 30 km satırları gösterir: gerçek Ay'da 3 günde çarpan yörünge, yoğunluk farkları kapatılınca (yalnız basıklık) 30 gün boyunca alçalmaz. Yörüngenin kendisi de önemlidir: Apollo 16'nın uydusu düştü, daha yüksekten ve başka bir eğimle uçan Apollo 15'inki düşmedi.

Apollo 16 uydusunun başlangıç yüksekliği ve eğimi bilinir (96 × 122 km, 169,28°), ama düğüm boylamı elimizdeki kaynaklarda yoktur. Betik onu tarar ve NASA'nın yazdığı çarpma yerine en yakın düşen denemeyi seçer; ömür seçimde kullanılmaz. `--uzun` 24 başlangıç dener ve Apollo 15 uydusunu iki başlangıçla bir yıl uçurur: çarpmaz ama en alçak noktası 7 km'ye iner. O uydunun da düğüm boylamı bilinmediği için bu tek başına kesin bir sonuç değildir.

Kaynaklar: NASA'nın [Apollo 16](https://science.nasa.gov/mission/apollo-16-subsatellite/) (çarpma zamanı ve yeri) ve [Apollo 15](https://science.nasa.gov/mission/apollo-15-subsatellite/) (veri süresi) uydu sayfaları, [NASA SP-4029](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_18-36_Lunar_Subsatellite.htm) (yörüngeler; bu sayfayı açamadık, yükseklik ve eğim değerleri arama özetindendir). NASA'nın Apollo 16 uydu sayfası eğimi yuvarlak 10° verir: uydu Ay'ın dönüşüne ters gittiğinden aynı eğim 169° diye de yazılır.

**Kanıtlamaz:** bu uyduların günü gününe yolunu. Başlangıç bilgisi eksiktir ve model 60. dereceden sonrasını atar. Yüzey de düz küre sayılır (1737,4 km); dağlar çarpma anını öne çeker.

## 4. Lagrange noktasında kalmanın yakıtı

```bash
node ispat/4-lagrange.mjs
```

L1 ve L2 kararsızdır: araç yerini tam ölçemediği için her düzeltmede küçük bir hata kalır ve büyür. Sitede bir deneme koşar; burada üç nokta için 4.000'er deneme koşar. Kuram, sitedeki formül kullanılmadan yeniden çıkarılır.

```text
| Sınanan                                               | Ölçülen                 | Kabul sınırı   | Sonuç |
|-------------------------------------------------------|-------------------------|----------------|-------|
| Güneş–Dünya L2: ortalama Δv, tümleme / bağımsız kuram | 0,0437 / 0,0436 m/s/yıl | fark %2        | UYGUN |
| Güneş–Dünya L2: yayılma (1σ), tümleme / kuram         | %6,21 / %6,33           | oran 0,8 – 1,2 | UYGUN |
| Güneş–Dünya L2: sitedeki formül / bağımsız kuram      | 1,000000                | 1 ± 1e-5       | UYGUN |
| Dünya–Ay L1: ortalama Δv, tümleme / bağımsız kuram    | 7,8382 / 7,8196 m/s/yıl | fark %2        | UYGUN |
| Dünya–Ay L1: yayılma (1σ), tümleme / kuram            | %5,22 / %5,27           | oran 0,8 – 1,2 | UYGUN |
| Dünya–Ay L1: sitedeki formül / bağımsız kuram         | 1,000000                | 1 ± 1e-5       | UYGUN |
| Dünya–Ay L2: ortalama Δv, tümleme / bağımsız kuram    | 5,7639 / 5,7529 m/s/yıl | fark %2        | UYGUN |
| Dünya–Ay L2: yayılma (1σ), tümleme / kuram            | %5,40 / %5,45           | oran 0,8 – 1,2 | UYGUN |
| Dünya–Ay L2: sitedeki formül / bağımsız kuram         | 1,000000                | 1 ± 1e-5       | UYGUN |
```

Yayılma, tek denemenin ortalamadan ne kadar sapabileceğidir: bu düzeltme sayılarında (170–240) kuramdan %5–10 ayrılan tek bir deneme olağandır, hata değildir. Daha kısa denemede sapma büyür.

**Kanıtlamaz:** gerçek bir teleskobun yakıtını. Model iki cismin dairesel hareketidir; Güneş ışığı basıncı, Ay yörüngesinin basıklığı ve yakış hataları yoktur. Ölçüm hatası da (1 km; 1 ya da 10 mm/s) varsayımdır.

## 5. Ay'a iniş

```bash
node ispat/5-inis.mjs
```

Önce tek bir inişin itki kaydı alınır (394 saniye, 7.911 adım) ve aracın yolu ayrı yazılmış denklemlerle baştan hesaplanır. Sonra 100 görev, her biri başka motor kesme ve seyrüsefer hatalarıyla, Dünya çevresindeki park yörüngesinden Ay'a dek uçurulur.

```text
| Sınanan                                  | Ölçülen            | Kabul sınırı | Sonuç |
|------------------------------------------|--------------------|--------------|-------|
| Motor kesmede konum farkı                | 0,01 m             | 1 m          | UYGUN |
| Motor kesmede hız farkı                  | 7,8e-5 m/s         | 0,01 m/s     | UYGUN |
| Yakıt: tank / itkinin toplamından        | 1243,8 / 1243,8 kg | fark 0,1 kg  | UYGUN |
| 100 iniş: başarı oranının %95 alt sınırı | %96,3 (100/100)    | en az %90    | UYGUN |
```

100 başarılı iniş "%100 güvenli" demek değildir; bu kadar denemeyle ancak "başarı en az %96" denebilir. `--uzun` 1.000 görev uçurur.

**Kanıtlamaz:** gerçek bir aracın ineceğini. Hata modeli (motor kesmede 1 m/s, seyrüsefer hataları) varsayımdır; motor arızası, engebe ve yakıt çalkantısı yoktur. İtki yönünü ve gücünü sitenin güdümü seçer; burada sınanan, o itkiyle aracın nereye gideceğidir.

## Uzun koşular

Örnek:

```bash
node ispat/3-alcak-yorunge.mjs --uzun
```

| Betik | `--uzun` ne yapar | Süre (2 çekirdek) | Sonuç |
|---|---|---|---|
| 2 | 3.000 Ay yolu | 1,5 dk | varışta en büyük fark 44,44 m |
| 3 | Apollo 16 uydusu için 24 başlangıç, Apollo 15 uydusu için 1 yıl | 3 dk | 24'ü de 13,9–51,4 günde çarpar |
| 4 | nokta başına 40.000 deneme | 6 dk | kuramla fark en çok %0,24 |
| 5 | 1.000 görev | 11 dk | 1000/1000 iniş, alt sınır %99,6 |

`1-cozucu.mjs` için uzun kip yoktur.

## Sorun çıkarsa

- **`node` bulunamadı / is not recognized:** Node.js kurulu değil ya da terminal kurulumdan önce açılmış. Yeni terminal aç, `node -v` dene.
- **`Cannot find module … ispat/1-cozucu.mjs`:** yanlış klasördesin. `cd LS19` (ZIP ile indirdiysen `cd LS19-main`) yap.
- **`JPL verisi yok`:** 4. adımdaki indirme komutunu çalıştır.
- **`cekirdek-….tar indirilemedi`:** bağlantı GitHub'a ulaşamıyor. Şirket ya da okul ağında vekil sunucu varsa Node 22.21 ve sonrasında `NODE_USE_ENV_PROXY=1` ortam değişkenini tanımla; olmazsa başka bir ağ dene.
- **Bilgisayar yavaşlıyor:** `LS19_CEKIRDEK` ortam değişkeni çekirdek sayısını sınırlar. macOS ve Linux'ta:

  ```bash
  LS19_CEKIRDEK=2 node ispat/5-inis.mjs
  ```

  PowerShell'de:

  ```powershell
  $env:LS19_CEKIRDEK=2; node ispat/5-inis.mjs
  ```

- **Bir satır `UYMUYOR` diyor:** Node sürümünü ve betiğin tam çıktısını yazarak [sorun kaydı aç](https://github.com/yazicmert/LS19/issues).

## Daha fazlası

Sitenin bütün sınamaları (100'den fazla dosya) ayrıdır ve bütün varlıkları ister: önce `npm ci` ve `npm run varliklar`, sonra `npm test`. Formüllerin ve sabitlerin kaynakları: [docs/fizik_denetimi.md](../docs/fizik_denetimi.md); iniş güdümü: [docs/optimal_inis.md](../docs/optimal_inis.md).
