# Araç modelleri: NASA 3D Resources'taki resmî Apollo modelleri

Aracın üç görsel modeli (iniş aracı, Ay yörünge kademesi, TLI kademesi) önceden bu projede betikle üretilmiş **temsili** gövdelerdi. Artık NASA'nın yayımladığı **resmî Apollo modellerinden** türetilir:
[NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) (NASA'nın 3B model deposu). Dönüştürme betiği `tools/apollo_modelleri.mjs`; çıktılar `web/models/lander.glb`, `orb.glb`, `stage.glb`.
Kod: `web/js/scene.js` (`prepModel`, yığın yerleşimi, alev ve RCS konumları).

## 1. Kaynaklar ve lisans

| Dosya | Kademe | NASA modeli | Ne yapıldı |
|---|---|---|---|
| `lander.glb` | iniş aracı | *Apollo Lunar Module* (LM) | Draco açıldı, ağlar birleştirildi, 97.588 → 60.835 üçgene sadeleştirildi, dokular WebP ≤ 1024 px, meshopt + niceleme (589 kB); ayak tabanı y = −2,9 m, ayaktan tepeye 4 m |
| `orb.glb` | Ay yörünge kademesi | *Apollo Soyuz* modelindeki Apollo komuta/hizmet modülünün **hizmet modülü** (SPS motor çanı, RCS blokları, yakıt tankı bölmeleri) | komuta modülü ve Soyuz/yerleştirme modülü düzlemle kesilip atıldı, kesit **kapakla** kapatıldı; 12.874 üçgen, 71 kB |
| `stage.glb` | TLI kademesi | *Saturn V* modelindeki **S-IVB** ve araç aygıt birimi (IU) | S-IVB çevresi düzlemle iki yerden kesilip kapatıldı; 6.622 üçgen, 45 kB |

- **Lisans:** NASA 3D Resources içeriği telifsizdir (NASA yapımı içerik, kamu malı). Yalnız **NASA logosu ve amblemi** (ve benzeri işaretler) NASA'nın kullanım kurallarına tabidir; modellerin dokularında ABD bayrağı ve yazılar gibi
  işaretler bulunur, bunlar projede NASA'nın onayı ya da bağlılık anlamı taşımaz. Kaynak modeller depoya eklenmedi (yalnız türetilmiş, küçültülmüş GLB'ler var). Aynı kaynak uydu modelleri için de kullanılır (`web/models/sats/`, `tools/uydu_modelleri.mjs`).
- **Temsili kalan kısımlar (dürüstçe):**
  - S-IVB'nin kendi motoru (J-2) Saturn V modelinde yoktur; kademenin kıç ucuna aynı modelin **F-1 motor çanı ölçeklenerek** (≈ 1,8 m çap, 2,3 m boy) konuldu. J-2 değildir, yalnız bir motor çanı görünümü verir.
  - Yığın düzeni (üstten alta iniş aracı / Ay yörünge kademesi / TLI kademesi) fizik modelindeki rijit cisim yığınıdır ([6dof.md](6dof.md), `ROLES`); gerçek Apollo düzeni (komuta modülü, LM'in uzay aracı–LM adaptöründe taşınması) değildir.
  - Görsel boyutlar fizikteki kademe rollerinin boyutlarından ayrıdır: iniş aracı 4,0 m (fizik 4,0 m), hizmet modülü gövdesi ≈ 4,4 m (fizik 3,4 m), S-IVB gövdesi 7,5 m + motor çanı 1,5 m = 9 m (fizik 16 m). Eylemsizlik ve kütle merkezi fizik rollerinden hesaplanır; model yalnız görüntü ve alev/RCS yerleşimi içindir.
    Kademe kütleleri, itkileri ve Isp değerleri belirli bir aracın verisi değildir.
  - Atılan komuta modülünün ve Soyuz'un yeri boş bırakılmıştır; Ay yörünge kademesi yalnız hizmet modülüdür.

## 2. Dönüştürme (`tools/apollo_modelleri.mjs`)

Betik bağımsız bir Node programıdır (`@gltf-transform`, `meshoptimizer`, `sharp`; kullanım ve kurulum satırı dosyanın başındadır) ve kaynak GLB'lerden üç çıktıyı **bayt bayt aynı** yeniden üretir.

1. **Okuma:** Draco sıkıştırması açılır; düğüm dönüşümleri köşelere işlenir (`flatten` + `join` + `weld`), malzeme başına tek ağ kalır.
2. **Ağ kesme (`sliceDoc`):** eksen hizalı düzlemde üçgenler kesilir (köşe konumu, normal ve doku koordinatı kesişimde doğrusal ara değerlenir); kesilen yüzün çevresi 72 açı diliminde dıştan taranır,
   boş dilimler komşulardan ara değerlenir ve kesit eksenden bir üçgen yelpazesiyle **kapatılır** (kapak malzemesi çift yüzlüdür).
   Hizmet modülü için düzlem komuta modülünün altındadır, S-IVB için iki düzlem (alt ve üst).
3. **Yerleştirme:** düzgün ölçek ve ötelemeyle araç çerçevesine taşınır (glTF Y-yukarı; itki ekseni +Y, motor çanı −Y); her kademenin başlangıç noktası fizik modelindeki gibidir
   (iniş aracı: ayak tabanı −2,9 m; Ay yörünge kademesi ve TLI kademesi: üst yüz y = 0).
4. **Küçültme:** `meshoptimizer` ile sadeleştirme (sınır köşeleri kilitli), dokular WebP, `EXT_meshopt_compression` + niceleme. Sahnede kendi yükleyicimiz açar (`web/js/model3b/`).
5. **Yerleşim sayıları:** sahne düğümünün `extras` alanına yazılır, yükleyici bunu sahnenin `userData` alanına koyar: `exitZ`/`exitR` (motor çanı çıkışının z'si ve yarıçapı: alev buradan başlar), `rcsZ`/`rcsR` (RCS iticileri halkası),
   `len` (kademe boyu: altındaki kademe bu kadar aşağıya oturur). Modelin dosyasını değiştirmek yığın, alev ve RCS konumlarını da değiştirir; sahnede ayrıca kod değişikliği gerekmez. Dosyalar yüklenemezse sahne basit yedek geometri çizer
   (`prepModel`; yörünge kademesinde önceki betikle üretilmiş gövde).

## 3. Sahnede

- Yığın (üstten alta): LM / hizmet modülü / S-IVB. LM ile hizmet modülü arasındaki boşluk fizik modelindeki gibi 0,15 m'dir; TLI kademesi `3,05 m + len` (len = 4,55 m) aşağıya yerleşir. SPS çanı (6,19 m) `len`'den uzundur: ucu S-IVB'nin içine ~1,6 m girer (S-IVB'nin üst yüzü kapalıdır, çan görünmez).
- Motor plümü (`etki3b/alev.js`, vakumda genişleyen HDR kabuk) çıkış yarıçapından ve çıkış z'sinden başlar, gimbal açısıyla döner; RCS plümleri `rcsZ`/`rcsR` halkasından fizikteki görev oranıyla yanar. Gaz değişimi sahnede yumuşatılır (plümün boyu ve ışıması ani basamak yapmaz).
- **Görünüm:** kaynak modellerdeki Maya "blinn" malzemeleri metalik içermez; `scene.js` içindeki tabloyla malzeme adına göre metalik/pürüzlülük verilir (altın folyo, gri metal, beyaz boya…), dolaylı ışık (Dünya/Ay yansıması), her zaman açık kendi gölgesi, yeni motor plümü ve ayrılma/toz efektleri için bkz. [sinematik.md §5](sinematik.md).
- Ayrılan kademeler aynı modellerin kopyalarıdır ve ayrıldıkları yönelimle serbest dönerler ([6dof.md](6dof.md) §2.5).
- Model boyutları: toplam üçgen ~80 bin, indirme ~0,7 MB (ilk açılışta yüklenir; `scene.js` yükleme sayacında).

## 4. Yeniden üretme

```
mkdir m && cd m && npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions draco3dgltf meshoptimizer sharp
# NASA/NASA-3D-Resources deposundan ("3D Models/Apollo Lunar Module", "…/Apollo Soyuz", "…/Saturn V") GLB'leri raw_lm.glb, raw_apollosoyuz.glb, raw_saturnv.glb adıyla kopyalayın
cp <depo>/tools/apollo_modelleri.mjs . && node apollo_modelleri.mjs      # → out/lander.glb, out/orb.glb, out/stage.glb  (yalnız birini üretmek için: lm | orb | stage)
```

Betikteki sabitler (ölçekler, kesme düzlemlerinin yerleri, F-1 çanının boyutu) kaynak modellerin birimlerinden elle ölçülmüş değerlerdir; yorumlarında hangi model ölçüsüne dayandıkları yazılıdır.

## 5. Kennedy Uzay Merkezi yapıları (kalkış sahnesi)

NASA 3D Resources'taki rampa çevresi modelleri araştırıldı: *Vehicle Assembly Building (VAB)*, *Crawler* (paletli taşıyıcı), *Gantry* (Mekik dönemi LC-39 sabit/döner servis kulesi), *Mobile Launcher* (SLS ML-1; zaten `web/models/rockets/ml.glb`).
Kalkış sahnesine ikisi eklendi (`tools/ksc_modelleri.mjs` → `web/models/ksc/`; yerleşim `web/js/kalkis3b/ksc.js`):

| Dosya | NASA modeli | Ne yapıldı | Sahnede |
|---|---|---|---|
| `vab.glb` | *Vehicle Assembly Building (VAB)* | yalnız yüksek bölme gövdesi alındı (modeldeki temsili kontrol merkezi, tanklar ve su kulesi atıldı); 160 m × 157 m × 137 m'ye ölçeklendi, metalik = 0; 1.548 üçgen, 41 kB | gerçek yerinde (rampaya 12 km'den yakınsa: LC-39A/B, SLC-40/41): OSM'deki VAB yüksek bölme çokgenine oturur, kapılar doğu–batı; OSM'deki aynı bina çizilmez (alçak bölme ve kontrol merkezi OSM'den kalır) |
| `crawler.glb` | *Crawler* | 40 m boya ölçeklendi, kaba sadeleştirme (`simplifySloppy`, 279.800 → 38.864 üçgen), metalik = 0; 151 kB | LC-39B kalkışında (ve SLS'in rampasında) OSM'deki *Crawlerway*'in iki şeridinin ortasında, rampadan 900 m uzakta, yol yönünde park hâlinde |

- **Temsili kalan kısımlar (dürüstçe):** VAB modeli biçimlendirilmiştir; kısa kenarı gerçeğe oturması için tek eksende %27 genişletildi (o eksende kapı ve bayrak dokuları biraz geniş). Crawler'ın park yeri gerçek bir kalkıştaki konumu değil, güvenli uzaklıkta temsili bir yerdir.
- *Gantry* (Mekik dönemi servis yapısı) eklenmedi: LC-39A'nın bugünkü kulesi (FSS) prosedürel kafes kule ve OSM'den gelir, LC-39B'de 2011'den beri servis kulesi yoktur. *Mobile Launcher (pad only)* ise SLS'in ML-1'iyle aynı kaynaktır.
- Kabartma (yükselti) gelince zemine oturur.

```
# aynı paketlerle; NASA-3D-Resources'tan "Vehicle Assembly Building (VAB).glb" → raw_vab.glb, "Crawler.glb" → raw_crawler.glb
cp <depo>/tools/ksc_modelleri.mjs . && node ksc_modelleri.mjs      # → out/ksc/vab.glb, out/ksc/crawler.glb (bayt bayt aynı)
```

## 6. Temsili uydu tipleri (lookstar19 uydu sayfaları)

NASA modeli olmayan uydular için 943 model Blender'da betikle üretilir; sayfada (`/sat/[norad]`) yalnız uyduya özgü 354'ü gösterilir (~13 150 uydu). Uyduyu özgün olarak çizemiyorsak 3B hiç gösterilmez, yalnız yörünge çizimi kalır. Dosyalar git'te değil, `tip` paketindedir ([varliklar.md](varliklar.md)); LS19 bunları kullanmaz.

- `tools/uydu_tipleri.py`: ortak parçalar (gövde, panel, çanak, folyo…) ve 50 temel model (takımyıldızlar, küpsatlar, genel gövdeler).
- `tools/uydu/<grup>.py`: tek tek çizilen 893 tasarım (~2 900 uydu); eşleme ve kaynaklar `site/lib/uydu/<grup>.js`.
- `site/lib/sattype.js` her uyduya model seçer: önce takımyıldız, sonra resmine bakılarak çizilen tasarım (NORAD numarası → ad → GCAT gövde adı). Genel biçim modelleri (küre, kutu + panel, küpsat, roket kademesi), resmi olmayan tasarımlar, enkaz ve ISS modülleri gösterilmez.

Sayfada modelin neye dayandığı yazar:

- **resimden** (`img`, 336 tasarım, ~960 uydu): tasarımın yayımlanmış bir resmine bakılarak çizildi, sonra resimle yan yana karşılaştırıldı. Bağlantı sayfada. Resim yakın bir uydunun ise etikette yazar. Ölçüler GCAT'tan; belgede görülen ölçü varsa (`ref`) o esas alındı.
- **Qianfan**: çizimi yayımlanan iki animasyon karesine bakılarak yapıldı (arXiv 2409.20432, Şekil 5; `lib/sattype.js` `IMG`). Animasyonun iki üreticiden hangisinin uydusunu gösterdiği yazmadığı için sayfada yaklaşık diye geçer. **Kuiper** çizilmedi: Amazon'un yayımladığı görüntüler seçilemiyor, makaledeki şema (arXiv 2601.07708, Şekil 4) yazarların tahmini.
- **yalnız katalogdan** (557 tasarım): kullanılabilir resim bulunamadı, bu yüzden **gösterilmez**. Resim bulunursa model resme göre düzeltilir, `img` eklenir ve sayfada görünür.
- `approx: true`: tasarımın biçimi de kesin değil (resim varsa: sanatçı çizimi, yakın uydu ya da kısmi görünüm); sayfa bunu yazar.

Teknik çizimlerdeki parça renkleri (yeşil, mor, camgöbeği) gerçek kaplama sayılmaz; yerine folyo, siyah ya da metal kullanıldı. Resimler yalnız başvuru içindi, depoda ve modellerde yok. Temel 50 modelden yalnız GPS III, Galileo, Tiangong, Tianzhou, Dragon ve ayar küresi fotoğrafla karşılaştırıldı.

```
pip install bpy            # ya da: blender --background --python tools/uydu_tipleri.py -- /tmp/tip
python3 tools/uydu_tipleri.py -- /tmp/tip [anahtar …]      # GRUP=rus … yalnız o grup
npm ci --prefix tools/model && node tools/model/tip_sikistir.mjs /tmp/tip web/models/tip
node tools/varliklar.mjs paketle                           # yeni 'tip' paketi ve bildirim
```

## 3B sistem (`web/js/*3b/`)

Simülatörde görünen her 3B nesneyi kendi küçük kütüphanelerimiz kurar, çizer ve bellekten bırakır. Dışarıdaki kod yalnız üç şey söyler: kur, güncelle, bırak. Fizik, kamera, etiket metinleri, dil ve arayüz kütüphanelerin dışındadır.

| Kütüphane | Çizdiği | Dışarıdan kullanımı |
|---|---|---|
| `model3b/` | GLB çözme ve yükleme | `yukle.js`, `uc.js` (`temel3b` sarar) |
| `temel3b/` | çizici, sahne, ışıklar; çizgi, işaret, nokta, etiket; doku ve model yükleme; programları önceden derleme | `ciziciKur`, `isikKur`, `cizgiYap`, `loadTextures`, `sahneDerle` … |
| `etki3b/` | motor alevi, ışıma, parçacık, kalkış dumanı, yansıyan ışık; `film.js` sinematik son işlem | `motorAlevi`, `Particles`, `LaunchSmoke` … |
| `gezegen3b/` | yıldızlar, Güneş, Dünya ve atmosferi, Ay, gezegenler | `Dunya`, `Ay`, `Gunes`, `Gezegen` |
| `asteroit3b/`, `uydu3b/` | asteroitler; uydular ve modelleri | aşağıda |
| `arac3b/` | iniş aracı, kademeler, roketler, iticiler, ayrılan parçalar; roket kutusu, kullanıcının uydusu | `new Arac(…)`: `yukle`, `kur`, `guncelle`, `sifirla` |
| `yuzey3b/` | yakınlaştıkça gelen NASA parçaları, Ay iniş arazisi, Dünya'nın günlük bulutları ve mevsimi | `new Yuzey(…)`, `new InisArazisi(…)`, `new CanliDunya(…)` |
| `kalkis3b/` | rampa, yapılar, zemin, binalar, bitkiler, bulutlar, kalkan roket; yerden bakışta seçilen yer | `new Kalkis(…)`: `onYukle`, `kur`, `durum`, `yerlestir`; `new GozlemYeri(…)` |

Kurallar (`web/test/test_3bsistem.js` denetler):

- Kütüphane dışında 3B nesne kurulmaz. Dışarıda yalnız matematik kullanılır (vektör, dördey, matris, renk).
- Kütüphaneye `index.js` dosyasından girilir. Ayrı girişi olanlar testte yazılıdır: ancak kullanılınca inen parçalar (`film.js`, `roketkutusu.js`, `kullanici.js`) ve Three.js istemeyen saf veri (`uydu3b/tur.js`).
- Bağımlılık tablodaki sırayla, yukarıdan aşağıya tek yönlüdür: alttaki üsttekini kullanır, tersi olmaz.
- Kütüphane arayüzü, dili ve uygulama durumunu tanımaz. Gerekli değerler (yarıçap, iniş yeri, hava) dışarıdan verilir.

Yeni bir 3B nesne gerekince ilgili kütüphaneye eklenir, girişinden dışa verilir. Hiçbiri uymuyorsa yeni bir `…3b/` klasörü açılır ve testteki sıraya yazılır.

## Yükleyici ve çizici (`model3b/`)

Simülatör ve lookstar19.org modelleri aynı küçük kitaplıkla açar. Dışarıya bağımlılığı yoktur. Ortak dosyalar `web/js/model3b/` ve `site/lib/model3b/` klasörlerinde birebir aynı durur; `test_model3b.js` farkı yakalar.
Ortak dosyada değişiklik `web/` tarafında yapılır, sonra `cp web/js/model3b/*.js site/lib/model3b/`.

| Dosya | İşi |
|---|---|
| `yukle.js` | indirme sırası (en çok dört dosya, öncelikli), 20 sn susan bağlantıyı kesme, iki yeniden deneme, iptal |
| `isci.js`, `glb.js`, `cozucu.js` | iş parçacığında gzip, GLB, meshopt ve WebP çözme; dokuları bellek bütçesine küçültme |
| `onar.js` | keskin kenarda ortalanmış köşe normallerini ayırır: düz panel ve kapaklar kara-beyaz üçgenlere bölünmez (45°'den çok sapan köşe). Yer ve üçgen sayısı değişmez; iş parçacığında model başına en çok birkaç yüz ms, en çok ~1,4 MB köşe |
| `uc.js` | modeli Three.js ağacına çevirir (simülatör sahnesi, sitedeki yörünge sahnesi) |
| `sahne.js`, `cizer.js`, `cizim.js` (yalnız site) | Three.js'siz WebGL2 çizici; ışık hesabı Three.js'inkiyle aynı |
| `izleyici.js` (yalnız site) | sayfadaki bütün model kutuları tek WebGL bağlamında; görünmeyen kutu çizilmez, bağlam kaybından döner |

- Yalnız bizim dosyalarda geçen glTF özellikleri okunur: meshopt, niceleme, WebP, doku dönüşümü, kemikli ağ (duruş pozu), kopyalı ağ, `ior`/`specular`/`clearcoat`/`sheen`. Canlandırma ve Draco yoktur. Yeni bir model bunların dışına çıkarsa önce `tools/model/` dönüştürücüsünden geçirilir.
- Kadife parlaklığı (`sheen`; yalnız Ingenuity) ve ışık geçirgenliği (Artemis II, Perseverance) sitedeki çizicide yoktur; ortalama fark 255'te sırayla 1,85, 0,10 ve 0,07.
- Kullanıcının yüklediği model `GLTFLoader` ile açılır (`arac3b/kullanici.js`): dosyada ne olacağı bilinmez.

## Asteroid çizimi (`asteroit3b/`)

Asteroidlerin görünüşüyle ilgili her şey burada; veri, seçim ve kartlar değil (`asteroids.js`, `astui.js`). Simülatörde `web/js/asteroit3b/`, lookstar19.org'da `site/lib/asteroit3b/`.

```js
const g = new AsteroitGovde(scene); g.dizinIste();             // şekil dizinleri
const sh = g.sekil('433', capKm, olculmus);                    // gerçek şeklin kaydı ya da null
g.ciz({ sh, R, yer, gunes, et, donme });                       // her kare; model yaklaşınca iner, inene dek temsili kaya
g.birak('433');                                                // bundan başkasını bellekten at
```

| Dosya | İşi |
|---|---|
| `index.js` (simülatör) | şekli bulma, indirme, çizme, bellekten atma; DAMIT kutbu ve fazı; şekli bilinmeyenler için temsili kaya |
| `yuzey.js` (simülatör) | uzaktaki noktanın ve yakındaki yüzeyin gölgelendiricisi; dokulu ve düz yüzey aynı kaynaktan derlenir |
| `sekil.js` (ikisinde birebir aynı) | DAMIT şeklini okuma, köşe normalleri |
| `index.js` (site) | şekil dosyasının adresi ve biçimi, model kutusuna (`model3b`) verilen kaya görünüşü |

- Şeklin sırası: NASA PDS (uzay aracı, radar), sonra DAMIT (ışık eğrisi), ikisi de yoksa temsili kaya. Temsili kaya herkeste aynıdır; kartta gerçek şekil diye yazılmaz.
- `sekil.js` değişince: `cp web/js/asteroit3b/sekil.js site/lib/asteroit3b/`. Sınama: `test_asteroit3b.js`.

## Uydu çizimi (`web/js/uydu3b/`)

Her uydu nokta olarak başlar. Kameraya en yakın görünen 1500 uydu, ailesinin modeliyle çizilir; ekranda 13 pikselden küçük kalan uydu sade uzak sürümle ve 13 piksele büyütülerek gösterilir. Gerçek (NASA) modeli olan uyduya yaklaşınca o model iner ve aile modelinin yerini alır. Aynı anda en çok üç gerçek model çizilir, sekizi bellekte tutulur.

| Dosya | İşi |
|---|---|
| `index.js` | giriş: `UyduCizimi` (`listeKur`, `guncelle`) ve nokta bulutunun uydu ayarı (`noktaAyari`) |
| `tur.js` | giriş (Three.js istemez): aileler, gruplar, hangi uydunun hangi modeli alacağı |
| `katalog.js`, `katalog_oto.js` | gerçek modeller: boy, yönelim, kaynak; ikincisini `tools/model/uydu.mjs` yazar |
| `ornek.js` | aile modelleri (`InstancedMesh`), yakın/uzak sürüm seçimi |
| `yakin.js` | gerçek modellerin inmesi, çizilmesi, bellekten bırakılması |
| `uzakbicim.js` | aile modelinden uzak sürümün üretilmesi |
| `kodlu.js` | kodla kurulan modeller (Tiangong, yedek gövde) |
| `hesap.js` | kare başına hesap: konum, görünürlük, en yakınların seçimi, yönelim |

- `web/js` içinden yalnız `index.js` ve `tur.js` içe aktarılır. Yörünge hesabı, listenin indirilmesi, seçim ve kartlar `satlayer.js` ile `sat*.js` dosyalarındadır.
- Yeni aile `tur.js`'teki `FAMILIES`'e, yeni gerçek model `katalog.js`'e eklenir. Sınamalar: `test_uydu3b.js`, `test_satinstancer.js`, `test_satmodels.js`, `test_satfamilies.js`, `test_cizim.js`.
- lookstar19.org'da ayrı bir kopyası yoktur: orada uydu modeli genel kutuyla (`site/lib/model3b/`) çizilir.

## Gezegen çizimi (`gezegen3b/`)

Gezegenlerin görünüşü iki küçük kitaplıktadır; yer, zaman, seçim ve arayüz dışarıdadır.

- **Simülatör, `web/js/gezegen3b/`:** Three.js ile çizer. `Gezegen` küreyi, atmosferi ve halkayı, `Gunes` Güneş'i çizer. `Dunya` ve `Ay` küreleri gölgelendirici değişkenleriyle kurar. `Kure`, Dünya, Ay ve gezegenler için ağın ayrıntı düzeyini seçer; hata ekranda pikselin küçük bir kesrini geçmez. Dışarıdan yalnız `index.js` alınır.
- **Site, `site/lib/gezegen3b/`:** `gezegenKutusu()` küreyi model kutularının ortak WebGL bağlamında çizer, Three.js indirmez. Ağ yoktur: her pikselin ışını basık küreyle ve halka düzlemiyle kesiştirilir. Önce küçük doku, sonra tamı gösterilir. Doku GPU'ya sığmazsa küçültülür, bağlam kaybolursa küre kendiliğinden geri gelir.
- **Görev yolları:** `uc.js` aynı biçimin Three.js ağlarını verir.

Yarıçaplar `olcu.js` dosyasındadır ve iki klasörde birebir aynıdır. Değişince: `cp web/js/gezegen3b/olcu.js site/lib/gezegen3b/`. Dünya'nın yarıçapı sitede `hesap.js`'tedir; simülatör Dünya'yı WGS84 ile çizer. Halka kenarları iki tarafta farklıdır, çünkü iki ayrı doku kullanılır.

Sınama: `web/test/test_gezegen3b.js`, `test_gezegenler.js`, `test_gunes.js`, `test_kurelod.js`; `site/test/test_gezegen3b.mjs`, `test_gezegen.mjs`.

## Teleskopların modeli (görev sayfası)

Görev sayfasında hangi modelin duracağına yalnız `site/lib/gorevModel.js` karar verir. Sırayla: gezegen aracının modeli (`lib/craft.js`), teleskobunki (`lib/teleskopmodel.js` → `TEL_MODELS`),
yüklerden NASA modeli olan uydununki, son olarak göreve adını veren gözlemevinin kendi çizimimiz (§6; "bizim çizimimiz, gerçek görüntü değil" yazısıyla).
Eskiden model yalnız elle yazılan eşlemelerden gelirdi ve eşlemesi olmayan görevde kutu sessizce kaybolurdu (Solar Orbiter, Gaia, Roman…).

| Dosya | Görev | Kaynak | Yapan |
|---|---|---|---|
| `roman.glb` | Nancy Grace Roman (2026-199) | science.nasa.gov, *New Roman Model* (`RST_Model_V003.glb`) | NASA |
| `suzaku.glb` | Suzaku (2005-025) | NASA 3D Resources | NASA / Christopher R. Meaney |
| `rhessi.glb` | RHESSI (2002-004) | NASA 3D Resources | NASA / Christopher R. Meaney |
| `wire.glb` | WIRE (1999-011) | NASA 3D Resources | NASA / Christopher R. Meaney |
| `hete2.glb` | HETE-2 (2000-061); kaybolan HETE-1'e bağlanmaz | NASA 3D Resources | NASA / Christopher R. Meaney |
| `ibex.glb` | IBEX (2008-051) | NASA Eyes on the Solar System | NASA/JPL-Caltech |

ACRIMSAT'ın (1999-070) modeli `uydu` paketinde zaten vardı, yalnız bağlandı. Roman'ın siyah gövdesi ve kırmızı panel çizgileri NASA dosyasında da böyledir.

**Kullanılabilir modeli olmayanlar** `lib/teleskopmodel.js` → `MODELSIZ` listesindedir; sayfada nedeni yazar:
- **ESA'nın modeli var, koşulları izin vermiyor:** Solar Orbiter, Gaia, Herschel, Planck, INTEGRAL, ISO, LISA Pathfinder. Modeller [scifleet.esa.int](https://scifleet.esa.int)'te indirilebilir, ama
  [ESA'nın koşulları](https://www.esa.int/Services/Terms_and_conditions) kişisel ve ticari olmayan kullanımla sınırlıdır; yeniden dağıtma ve türev yapma yazılı izin ister. İzin alınana dek yalnız bağlantı verilir.
- **Yayımlanmış açık model bulunamadı:** WISE, Einstein Probe.

Başka aracın modeli ya da uydurma biçim onların yerine konmaz. Yeni teleskop eklenince `site/test/test_teleskop.mjs` modelini ya da `MODELSIZ` satırını ister; model bulununca satır silinir.

## Tek tek aletler (`site/public/alet/*.glb`)

Uzay teleskoplarının ve küçük cisimlere giden araçların tek tek aletleri; git'te durur (31 model, 1,6 MB). Hangi alete ait olduğu, ne göründüğü ve kaynağı `site/data/uydu-alet.json` içinde `g` alanındadır (`t`: `n` NASA'nın modeli, `c` bizim çizim).

- `tools/alet/kesim.py`: NASA 3D Resources'taki Hubble, SDO ve Fermi modellerinden aleti ayırır; biçime dokunmaz.
- `tools/alet/cizim.py`: yerleşimi yayımlanmış teleskop aletlerini çizer (ACIS, HRC, HETG, LAT, NIRSpec yarık düzlemi, Gaia, Euclid ve Roman odak düzlemleri). Parça sayısı, boyu ve aralığı kaynaktandır; taşıyıcı plakalar ve kalınlıklar temsilidir.
- `tools/alet/arac.py`: küçük cisimlere giden araçların aletleri: New Horizons (LORRI, Ralph, Alice, SWAP, PEPSSI, öğrenci toz sayacı), OSIRIS-REx (PolyCam, OVIRS, OTES, TAGSAM), Rosetta (ALICE, MIRO, ROSINA/DFMS), Stardust toz toplayıcısı, Hayabusa2 SCI. Hangi boyun yayımlandığı, hangisinin resimden ölçeklendiği her işlevin açıklamasında ve sayfadaki notta yazar.
- Ölçüsü ya da resmi bulunamayan alet çizilmez: LETG, COS dışındaki kapalı kutular, Solar Orbiter ve Planck aletleri; MapCam, SamCam, OLA, REXIS, TAGCAMS; Hayabusa, NEAR, Dawn, Deep Impact, Deep Space 1, DART/LICIACube, Hera ve Philae aletleri; Rosetta'nın ve Hayabusa2'nin öteki aletleri. Bunların yalnız adı ve işi yazılıdır.

```bash
python3 tools/alet/cizim.py /tmp/alet && python3 tools/alet/arac.py /tmp/alet && node tools/model/tip_sikistir.mjs /tmp/alet site/public/alet
```

### Aletlerin yüzeyi (`site/lib/alet3b/`)

Alet modellerinde yalnız düz renk vardır, UV yoktur. Yüzey desenini kendi kitaplığımız kodla üretir; resim inmez.

- `desen.js`: on desen (buruşuk folyo, takım izli metal, ince tane, karbon dokuma, algılayıcı pikselleri, kapakçık ızgarası, delikli plaka, kırınım çubukları, aerojel, devre kartı). Her biri 256 × 256 karo: eğim, açıklık, pürüzlülük. Karo ilk kullanılışında üretilir, hepsi tek doku dizisinde durur (≈ 3,5 MB). Ortalaması nötrdür: uzaktan bakınca malzemenin rengi değişmez.
- `malzeme.js`: `MALZEME` (desen, sıklık, kabartı, metaliklik, pürüz), renk adı → malzeme çizelgesi ve alet başına farklar (`ALET`). `aletYuzeyi(ad)` çizicinin beklediği nesneyi verir. Yeni alet eklenince `ALET` içine bir satır yazılır; genel çizelge yetiyorsa satır boş kalır. Sınama eksik satırda düşer.
- `model3b/cizer.js` `DESEN` programı: desen, modelin üç ekseninden yansıtılır. Program ve kitaplık (4,5 kB) yalnız alet kutusu açılınca iner ve derlenir. Ekran kartı olmayan makinede 700 × 700 kutu 14 ms yerine 33 ms sürüyor; gerçek telefonda ölçülmedi.
- COS'un NASA'dan gelen kendi dokusu vardır, ona dokunulmaz.

Malzemenin **türü** kaynaktan, desenin **biçimi ve sıklığı** temsilidir; sayfada böyle yazar. Kaynakta geçenler:

| Alet | Yazan | Kaynak |
|---|---|---|
| LORRI | ayna ve taşıyıcı silisyum karbür, perde tüpü K13C grafit | [0709.4278](https://arxiv.org/abs/0709.4278) |
| Ralph | ayna, gövde ve perdeler 6061-T6 alüminyumdan işlenmiş | [0709.4281](https://arxiv.org/abs/0709.4281) |
| Alice (New Horizons) | alüminyum gövde, iç yüzeyler alodin kaplı | [0709.4279](https://arxiv.org/abs/0709.4279) |
| SWAP | siyah bakır (Ebonol-C) dış plaka, siyah nikel kapak | [0709.4505](https://arxiv.org/abs/0709.4505) |
| OTES | alüminyum, optik çevresi siyah Z306 boya | [1704.02390](https://arxiv.org/abs/1704.02390) |
| OVIRS | optik kutusu çok katlı yalıtımla sarılı | [1703.10574](https://arxiv.org/abs/1703.10574) |
| PolyCam | iç yüzeyler siyah Z307 boya | [1704.04531](https://arxiv.org/abs/1704.04531) |
| HETG | polyimid üstünde koşut altın çubuklar, siyah krom kaplı Invar çerçeve | [astro-ph/0507035](https://arxiv.org/abs/astro-ph/0507035) |
| HRC | CsI kaplı mikrokanal plakalar | [HRC, Chandra POG](https://cxc.harvard.edu/proposer/POG/html/HRC.html) |
| LAT | kulelerin yan duvarı ve tepsileri karbon kompozit; dışı ısı ve mikrometeor örtüsüyle sarılı | [0902.1089](https://arxiv.org/abs/0902.1089) |
| NIRSpec | bölümler arasında titanyum plaka, gözlerin üstünde alüminyum ışık perdesi | [2202.03305](https://arxiv.org/abs/2202.03305) |
| VIS | CCD'leri taşıyan gri silisyum karbür çerçeve, alüminyum elektronik yapısı | [2405.13492](https://arxiv.org/abs/2405.13492) |
| ROSINA/DFMS | kabında titanyum parçalar | [2306.09645](https://arxiv.org/abs/2306.09645) |
| Stardust | göz duvarları alüminyum folyo sarılı, içi silika aerojel | [NTRS 20210016242](https://ntrs.nasa.gov/citations/20210016242) |
| SCI | bakır astar | [ISAS P2-114](https://www.isas.jaxa.jp/j/researchers/symp/sss14/paper/P2-114.pdf) |

Öteki aletlerin (ACIS, Gaia, NISP, WFI, PEPSSI, toz sayacı, TAGSAM, Rosetta ALICE, MIRO) ve NASA modellerinin (ACS, FGS, AIA, EVE, HMI, GBM) malzemesi parçanın renginden ve görevinden seçildi: kaynakta yüzeyi yazmıyor.


## Roket çizimleri (`site/lib/roketCizim/`)

Site roket sayfasının 3B çizimleri model dosyası değil, veridir: ülkelere göre `abd.js`, `avrupa.js`, `rusya.js`, `japonya.js`, `cin.js`, `hindistan.js`. Fotoğraf ve hazır model depoya konmaz; doku tarayıcıda, kayıttan boyanır (`site/lib/roketBoya.js`), dış parçaları `site/lib/roketEk.js` kurar.

- Kayıt: `slugs` (sayfa adresleri), `kaynak` (`[ad, adres]`; sayfada 3B görünümün altında yazılır), `alt` (ilk parçanın yerden yüksekliği), `govde` (alttan üste parçalar; `no`: kademe, `F`: kaporta), `yan` (yan iticiler). Parça: `l` boy, `p` kesit `[yarıçap, yükseklik]`, `zemin` renk, `boya` katmanlar, `ek` dış parçalar, `can` motor çanı, `ic` tankların sığdığı aralık. Ölçüler metre; açılar derece, 0 karşıdan bakan yüz, sağa doğru artar.
- Yeni roket: kaynağını bul, fotoğrafa bak, yazılı boya göre ölçekleyip kaydı yaz, `index.js`'e ekle. Görünmeyen ayrıntı uydurulmaz, düz bırakılır; şirket ve görev amblemi çizilmez.
- Denetim: `node site/test/test_roket_cizim.mjs` (kaynak, boy, çap, kademe ve yan itici sayısı, boya ve ek türleri, doku ve kayıt boyu).
