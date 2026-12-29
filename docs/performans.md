# Performans denetimi: veri senkronizasyonu, veri görüntüleme, çizim ve açılış

Bu belge, "tüm kodu incele; veri senkronizasyonu ve veri görüntüleme yavaşlığa sebep olmasın" isteğiyle yapılan denetimin bulgularını, düzeltmelerini ve **ölçülen** etkilerini toplar. Görünüm ve fizik davranışı değişmeden kalmalıydı: her düzeltme ya birebir aynı çıktıyı üretir (testle kanıtlı) ya da görüntüyü ekran görüntüsüyle karşılaştırılarak doğrulandı (§6).

## 1. Yöntem ve sınırlar

- Ölçümler Playwright + başsız Chromium ile yapıldı (GPU yok: SwiftShader yazılım çizimi). Bu ortamda **ana iş parçacığının JS süreleri, DOM yazımları, çizim çağrısı ve üçgen sayıları, görev (long task) süreleri güvenilirdir; GPU süreleri değildir.** Gerçek bir ekran kartında GPU işi (doku yükleme, gölgelendirici, doldurma oranı) ayrıca gelir; burada ölçülen kazançlar GPU'nun işini azaltan değişiklikler için "yapılan iş" (çağrı, üçgen) olarak verilir.
- Üç ölçüm türü: (1) **kare başına JS** — ısınmış JIT ile `world.update`, `ui.hud` ve satır işlevleri sıkı döngüde çağrılıp süre ölçüldü (özet tablo profilleyicisiz; işlev bazlı dökümler CDP `Profiler` ile, bu yüzden toplamlara birebir uymaz); (2) **çizim yükü** — `renderer.info` (çağrı, üçgen, geometri, program); (3) **açılış** — `PerformanceObserver('longtask')`, yükleme çubuğu iletileri, kaynak zamanlaması.
- Önce/sonra aynı betiklerle, birbirinin yanında iki statik sunucudan (önceki ağaç ve çalışma ağacı) alındı. Aşağıdaki sayılar tek makinede tek koşudur; büyüklük sırası ve yön için okunmalıdır.

## 2. Veri akışı (worker ↔ arayüz): bulgular

| Konu | Bulgu | Karar |
|---|---|---|
| Durum iletisi | Fizik worker'ı 60 Hz `setInterval` ile ~1,3–2,3 KB'lık `state` iletisi gönderir; iz noktaları ve olaylar aynı iletide gruplanır. Ana iş parçacığı **kendi** `LiveEphemeris`ini aynı çekirdeklerle kurar (deterministik): efemeris iletiyle taşınmaz, ileti küçük kalır | Mimari doğru; değişmedi |
| İleti işleyicisi | Her iletide `$('#chkNbody')` DOM sorgusu (saniyede ~60 kez) | Öğe bir kez alınır |
| Arka plan sekmesi | Fizik worker'ı gizli sekmede de tam hızda (otomatik zaman hızında ~%70 bir çekirdek) koşuyordu; kimse izlemiyor | Sekme gizlenince görev duraklar, dönünce sürer (kullanıcı kendisi duraklattıysa dokunulmaz); `?bg=1` ile kapatılır |
| Optimal iniş yeniden planı | İniş başına ~45 SOCP çözümü (her biri ~50 ms) worker'da; çözüm eşzamanlıdır | **Değiştirilmedi**: belirleyicilik için eşzamanlı olması şart (aynı girdi → aynı yol); ana iş parçacığını etkilemez, yalnız o anki ileti ~50 ms gecikir |
| Nominal Δv | Varsayılan açılış (optimal iniş + iki kademe) her seferinde ~5 sn CPU'luk ayrı bir worker'ı yeniden uçuruyordu (46 MB efemeris + tam görev + SOCP) | Tüm profiller × tüm güdüm/araç birleşimleri önceden hesaplandı (§5.3) |
| Çekirdekleri worker'lara paylaştırmak | Worker'lar DE440 dosyalarını (46 MB) kendileri alır (HTTP önbelleğinden) | **Yapılmadı**: iş zaten worker iş parçacığında (ana iş parçacığını tutmaz) ve önbellekten gelir; `SharedArrayBuffer` çapraz kökenli yalıtım başlıkları ister (statik barındırmada yok); kopya + aktarım bellekte kazandırmaz |

## 3. Veri görüntüleme (DOM, sayı biçimleme, grafik)

Arayüz her 100 ms'de onlarca değeri yeniden yazıyordu; ölçülen darboğazlar:

| Bulgu | Düzeltme | Ölçüm (önce → sonra) |
|---|---|---|
| `Number.prototype.toLocaleString('tr-TR', {…})` her çağrıda yeni `Intl.NumberFormat` kurar | `js/format.js`: basamak sayısı başına önbellekli biçimleyici; HUD, kontrol paneli, gökyüzü ve asteroit arayüzleri ve telemetri kullanır | tek biçimleme **27 µs → 0,6 µs** (`test_format.js`: ≥ 5× şartı, ölçülen 44×; metin `toLocaleString` ile aynı) |
| Aynı metni yeniden atamak bile (`textContent = aynı`) düzeni geçersiz kılar; HUD her güncellemede onlarca düğümü yazıp hemen ardından `clientWidth` gibi okumalarla **zorlanan düzen** üretiyordu | `setText/setWidth` (öncekiyle aynıysa yazma), HUD öğeleri bir kez alınır, rozetler yalnız değişince `innerHTML` | `ui.hud`: park **0,52 → 0,06 ms**, LLO 0,20 → 0,02, iniş 0,37 → 0,02; ayrıca eski sürümde HUD yazımları ardından gelen okumalarla 0,17–0,26 ms'lik zorlanan düzen üretiyordu (CPU örnekleyicili ölçüm), şimdi 0 |
| Kontrol paneli ~250 değeri her güncellemede biçimleyip yazıyordu; Δv bütçe tablosu her seferinde yeniden kuruluyordu | Değerler `setText/setW/setBig` ile yalnız değişince yazılır; tablo yalnız JSON imzası değişince kurulur; tuval renkleri 1 sn önbelleklenir | `controlpanel.update` **2,78 → 0,38 ms** |
| Plan listesi (olaylar) her güncellemede baştan kuruluyordu | Artımlı: öğeler bir kez kurulur, yalnız durum sınıfı/metni değişince yazılır; "yapıldı" haritası olay sürümü değişince | `renderPlan` **0,50 → 0,004 ms** |
| Yörünge/efemeris/kuvvet tabloları her güncellemede `replaceChildren` ile yeniden kuruluyordu | Yerinde satır güncelleyici (`fillRows`); kuvvet satırları bir kez kurulur, metin/çubuk genişliği güncellenir | `ephTab` **0,74 → 0,15**, `orbitTab` **0,15 → 0,018 ms** |
| Grafik her karede (işaretçi hareketinde de) yeniden çiziliyordu | Çizim imzası (`n:son nokta:boyut:dpr:imleç:renk`) değişmediyse atlanır; işaretçi çizimleri rAF'a toplanır; tema renkleri 1 sn önbellekte | `LineChart.draw` **0,54 → 0,19 ms** (değişmeyen karede ~0) |
| Gökyüzü: `Tracker` her karede etiket metnini yeniden yazıyordu; 3 günlük geçiş taraması (uydu başına ~90 ms) tek uzun görevdi, veri her geldiğinde zorlanıyordu | Metin yalnız değişince; tarama bir üretece (`findPassesIter`) çevrildi ve ≤ 8 ms'lik dilimlerle çalışır (aralarda tarayıcıya dönülür, yeni hesap eskisini iptal eder) | uzun görev yok: 33 dilim, en uzun 2 ms; sonuç tek seferlikle aynı (`test_passes.js`) |

## 4. Çizim (CPU ve GPU işi)

| Bulgu | Düzeltme | Ölçüm (önce → sonra) |
|---|---|---|
| Dünya ve Ay ağları (her biri ~1 milyon üçgen) `frustumCulled = false`: görünmeseler de her karede köşe işlemeye giriyordu | Frustum culling açıldı; Ay'ın sınır küresi LOLA yer değiştirmesi (±11 km) için +15 km genişletildi; iniş arazisi (524 bin üçgen) kamera 25.000 km'den uzaktayken gizlenir ve Ay küresindeki delik de kapatılır | araç kamerası: **191 → 28 çizim çağrısı, 2,77 M → 78 bin üçgen**; Dünya kamerası 2,69 M → 1,12 M; Ay 2,69 M → 1,57 M (arazi dahil) |
| NASA modelleri Maya'dan gelir: iniş aracı **157 küçük ağ**, S-IVB 8 (her biri ayrı çizim çağrısı, gölge geçişinde ikinci kez) | `js/arac3b/birlestir.js`: aynı malzemeli statik ağlar tek geometride birleşir (dönüşümler köşelere işlenir; yansıtmalı düğümlerde üçgen sırası çevrilir) | iniş aracı **157 → 12 ağ**, S-IVB 8 → 5; sahnede geometri 188 → ~51 |
| İz çizgileri: her karede 40.000 noktalık dizi-dizisi (`[x,y,z]` × 80 bin) gezilip tüm tampon GPU'ya yükleniyordu; görünmeyen izler de | `js/pointstore.js` düz `Float64Array`; iz yalnız görünürken doldurulur; yalnız dolu aralık yüklenir (`addUpdateRange`); osküle yörünge noktaları ara dizi kurmadan doğrudan tampona yazılır; Ay yolu yalnız görünürken | `world.update`: Dünya kamerası 0,65–0,75 → 0,17–0,24 ms; Ay kamerası 0,50–1,01 → 0,15–0,22 ms; araç kamerası 0,68–1,07 → 0,31–0,35 ms (iz, osküle yörünge, tile ve culling işi dahil) |
| Tile katmanı: her karede düğüm anahtarı olarak metin kurma, kuadağaç gezisi (kamera yüzeyden çok uzaktayken bile), tüm tile'lar için görünürlük döngüsü | Sayısal düğüm anahtarı; uzakta (`baseTexelKm`) gezi atlanır; artımlı görünürlük kümesi; `promote` yalnız hazır doku varken; kapalı katman bir kez gizlenir | tile işi (araç kamerası): park 0,48 → **0,08**, LLO 0,74 → 0,28, iniş 0,50 → 0,35 ms (Ay yakınında kuadağaç gerçekten inceltilir) |
| `sphereGeometry`: 3,1 milyon elemanlı JS dizisine `push`, her köşe için `cos/sin` | Doğrudan tipli dizi (dizin sayısı kesin bilinir), boylam `cos/sin` tablosu | Dünya + atmosfer + Ay ağları **~250 → ~60 ms**, çıktı bayt bayt aynı |
| Tile dokuları: çözülmüş `ImageBitmap` (~1 MB) GPU'ya yüklendikten sonra da bellekte kalıyordu (en çok ~770 parça) | GPU yüklemesinden sonra (`onUpdate`) ve atılırken `close()` | tarayıcı belleğinde parça başına 0,25–1 MB serbest |

## 5. Açılış ve yükleme

Eski akış: 9 büyük harita (8192×4096) `<img>` olarak iner, **ilk çizim karesinde** tek seferde GPU'ya gider (`texImage2D` + mip üretimi, ≈1 GB); aynı karede gölgelendiriciler derlenir; ayrıca arazi ana iş parçacığında üretilir (0,85 sn), 4 worker başlar ve nominal koşu 5 sn CPU yakar. Yükleme çubuğu "Görev kuruluyor" üstünde ~12 sn **donuk** kalıyordu (tek ~9,8 sn'lik görev).

### 5.1 Doku hattı (`js/temel3b/doku.js`, plan: `js/temel3b/dokuplani.js`)

- İndirme + çözme ana iş parçacığı dışında (`fetch` → `createImageBitmap`; `imageOrientation: 'flipY'`, alfa/renk dönüşümü kapalı: WebGL bu ayarları `ImageBitmap`te yok sayar). Tarayıcı `flipY` seçeneğini uygulamıyorsa (bazı tarayıcılar sessizce yok sayar) bir kez yoklanır ve eski `<img>` yoluna düşülür; yakınlaştıkça gelen NASA parçaları (`yuzey3b/karo.js`) aynı yoklamayı kullanır (eskiden `flipY`'yi yok sayan tarayıcıda parçalar ters çıkabilirdi).
- **GPU yüklemesi yükleme ekranındayken**, doku başına ayrı görevde, aralarına bir boyama girerek (`renderer.initTexture`); yükleme çubuğu akar, ilk çizim kare donmaz. Çözülmüş bitmap yüklendikten sonra kapatılır.
- Bulut ve özyansıma haritaları **tek kanallı (R8)**: gölgelendirici yalnız `.r` okur (testle doğrulanır). GPU belleği 1,06 GB → **0,91 GB**.
- **Düşük bellek katmanı**: `navigator.deviceMemory ≤ 4` ya da mobil kullanıcı aracısında 8192×4096 haritalar 4096×2048'e (ve Ay normal haritası yarıya) küçültülür → **0,28 GB**. `?lowmem=1/0` ile zorlanır. Yakınlaştıkça gelen NASA parçaları ayrıntıyı yine verir. Katman **üç yolda** çalışır: `createImageBitmap(resize…)` ile çözme sırasında; tarayıcı resize seçeneğini yok sayarsa tuvalde küçültme; `<img>` yedek yolunda tuvalde küçültme (bu yol tam da iOS Safari gibi bellek darken kullanılabilir; ilk sürümde katman orada sessizce devre dışıydı, §11).
- Gölgelendiriciler yükleme sırasında önceden derlenir (`compileAsync`; `KHR_parallel_shader_compile` varsa ana iş parçacığını tutmadan). Eşzamanlı hata denetimi paralel derlemeyi engellediğinden derleme sırasında kapatılır, ardından bağlama durumu toplu denetlenir (hata yine konsola düşer). Eklenti yoksa (SwiftShader, bazı tarayıcılar) eşzamanlı `compile` ile yine ilk çizim karesinden önce, yükleme ekranındayken derlenir. Gizli nesnelerin programları da derlendiğinden program sayısı 12 → ~22: ilk kullanımdaki takılma yükleme anına kaydı (bunun maliyeti gerçek GPU'da, paralel derlemeyle, ana iş parçacığını tutmadan ödenir).
- R8 yüklemesi GL hatası verirse (sürücü/tarayıcı `ImageBitmap` → `RED` dönüşümünü reddederse) doku atılıp RGBA olarak yeniden yüklenir: bulut ve okyanus parıltısı sessizce kaybolmaz.
- Bağlam kaybı (`webglcontextlost/restored`): bitmap'ler bırakıldığından yeniden yükleme mümkün değildir; bağlam dönünce sayfa **bir kez** yenilenir. 30 sn içinde ikinci kayıpta döngüye girmez; yükleme katmanı "Grafik bağlamı tekrar kayboldu … Sayfayı yenileyin" iletisi ve **Sayfayı yenile** düğmesiyle kullanıcıya bildirir (sessizce siyah gezegen yerine).

### 5.2 İniş arazisi (`js/yuzey3b/araziuret.js`, `js/yuzey3b/araziwork.js`)

Arazi üretimi (263 bin köşe, ~0,85 sn) saf sayısal koda (DOM/THREE yok) ayrıldı ve Web Worker'da çalışır; ana iş parçacığı yalnız `BufferGeometry` kurar. Gelene dek aynı öznitelik/malzeme kümesiyle bir **yer tutucu ağ** durur (program önceden derlenir, Ay küresinde delik açılmaz); hazır olunca geometri ve ayrıntı normal haritası yerine geçer. Çıktı eski uygulamayla **bit düzeyinde aynı** (`test_terrain.js` eski kodu referans olarak tutar). Worker açılamazsa aynı kod ana iş parçacığında çalışır.

**Gerçek görüntü** (`js/yuzey3b/arazigoruntu.js`): yama 120 km'den yakında çizilir (ötesinde kürenin yüzey parçaları aynı görüntüyü gösterir) ve üstüne Kaguya TC mozaiği serilir: ±62 km ≈84 m/piksel, ±30 km ≈42 m, ±12 km ≈21 m. Parçalar yüzey katmanıyla aynı önbelleği kullanır (yer başına 114–141 parça). Tek kanallı üç doku GPU'da mip dahil ~12 MB; telefonda ara düzey atlanır. Ton ve parlaklık FS_MOON ile aynı haritadan. Rastgele üretilen kraterlerden yalnız görüntünün seçemediği boylar (yarıçap < ~30 m) kaldı; uydurma büyük kraterler çıkarıldı (`test_terrain.js` referansı da aynı biçimde güncellendi). Sınama: `test_siteimage.js`.

### 5.3 Hazır nominal Δv ve ertelenen gökyüzü

- `data/designs_default.json` artık her profil için `nominalBy` taşır (`zem+2`, `opt`, `opt+2`, `free`, `free+2`; tek kademe + ZEM zaten `nominal`). Aynı koşu işlevi (`js/nominalrun.js`) hem tarayıcıdaki `nominal.js`'te hem üretici betikte (`node test/make_designs.js --nominal-by`, tasarımlara dokunmaz) kullanılır; test iki birleşimi yeniden uçurup dosyadakiyle bit düzeyinde karşılaştırır. Varsayılan açılış (opt + iki kademe) artık nominal worker'ı çalıştırmaz; önbellek hazır tasarımları da tutar (başka güdüme geçince tekrar hesap yok).
- **Canlı Gökyüzü katmanları** (uydu SGP4 worker'ı + 3B modeller, asteroit kataloğu/DAMIT/worker, takip/asteroit/çarpma arayüzleri, veri güncelleyici ve indirmeleri) yalnız gökyüzü motoru ilk kez açılınca kurulur: Canlı Gökyüzü, Laboratuvar › Asteroit saptırma ya da Lagrange noktaları (`?prefetch=1`: görev hazır olur olmaz). Ay görevinde hiç kurulmaz; orada uydu/asteroit zaten çizilmez (§15).
- `<link rel="modulepreload">`: 57 modül (ana grafik + yalnız worker'ın kullandıkları) düz liste olarak HTML ayrıştırılırken paralel inmeye başlar (içe aktarma zinciri tek tek keşfedilince her seviye bir ağ gidiş-dönüşüdür). Liste `test_preload.js` ile modül grafiğinden doğrulanır (`--print` yeniden üretir).

### 5.4 Açılış ölçümü (SwiftShader; yön için)

| Ölçüt | Önce | Sonra |
|---|---|---|
| En uzun ana iş parçacığı görevi | 9,76 sn (ilk çizim karesi) | 3,5 sn (en büyük doku yükleme/derleme parçası) — gerçek GPU'da hepsi çok daha kısa |
| Yükleme ekranı | ~12 sn "Görev kuruluyor" üstünde donuk | doku başına ilerler ("earth_day.jpg (GPU)" …) |
| İlk çizim kareleri arası | 1,25–1,57 sn (bir kare 2,4 sn) | **0,63–0,80 sn** (daha az çizim işi) |
| Açılışta başlayan worker'lar | 4 (fizik, uydu, asteroit, nominal) | 2 (fizik, arazi); uydu/asteroit boşta ya da gökyüzü açılınca |
| Nominal koşu (~5 sn CPU, 46 MB) | her açılışta | yok (hazır) |
| Arazi üretimi (ana iş parçacığı) | ~0,85 sn | 0 (worker) |
| Ağ ve yükleme süresi | 14,9 sn | 14,8 sn (bu ortamda GPU işi baskın; gerçek GPU'da doku yükleme ve derleme kısalır) |

## 6. Doğrulama ve yakalanan hata

- **Testler:** 26 mevcut testin hepsi geçer; yedi yeni test: `test_format.js`, `test_meshmerge.js`, `test_terrain.js`, `test_texplan.js`, `test_nominalby.js`, `test_perfgov.js`, `test_preload.js` (ve `test_passes.js` genişletildi).
- **Görsel gerileme:** sekiz sabit görünüm (park, TLI, Güneş sistemi, Ay, Ay yakın, iniş, yüzey, güneş) önce/sonra ekran görüntüsüyle piksel düzeyinde karşılaştırıldı: dört görünüm **bire bir aynı**, kalanlar yalnızca benzetim zamanı sapmasından (≤ %0,1 piksel).
- **Yakalanan hata (düzeltildi):** ilk mesh birleştirme uygulamasında GLB köşeleri nicelemeli olduğundan (Int16/Int8 *normalized*, ara dizili) matris uygulaması değerleri [−1, 1]'e kırpıp iniş aracını ve S-IVB'yi ezmişti; kaba ekran farkı (%0,35) bunu gizledi, iniş karesinde araca bakınca fark edildi. Düzeltme: öznitelikler önce Float32'ye açılır (`floatGeometry`). Aynı hatayı yakalayacak `test_meshmerge.js` eklendi: yapay sahne + gerçek üç GLB'de birleştirme öncesi/sonrası **dünya uzayı büyüklüklerini** (alan, işaretli hacim/sarım, ağırlık merkezi, ikinci moment, normal–yüz uyumu, sınır kutusu) karşılaştırır; eski uygulamayla çalıştırılınca 5 denetim kırmızıya döner. Modeller ayrıca ayrı bir sahnede sabit kamera/ışıkla çizilip önce/sonra kıyaslandı (≤ 6 piksel fark).

## 7. Çalışma zamanı denetleyicileri ve adres parametreleri

- **Uyarlanır çözünürlük** (`js/perfgov.js`): kare süresinin medyanı (40 karelik pencere) sürekli > 24 ms ise piksel oranı 0,25'lik kademelerle (en düşük 1) düşer. Kare süresi GPU maliyetini değil ekranın ritmini de yansıttığı ve darboğaz piksel olmayabileceği için üç korumalı: (1) **düşüşün faydası ölçülür**: sonraki pencerede kare süresi ≥ %5 iyileşmediyse darboğaz piksel değildir (yavaş CPU, köşe işi, iOS Düşük Güç Modu'nun 30 Hz sınırı) → eski oran geri verilir ve 5 dk daha düşürülmez; (2) **geri çıkış**: kare süresi ekran ritmine yakınsa bir kademe denenir, deneme yavaşlatırsa o seviye 30 dk "tavan" sayılır, tavan seviyesinde kare süresi ≥ %15 düşerse (hafif sahne, güç tasarrufu kalktı) tavan kalkar; tabanda takılı kalmaz ve salınmaz; (3) 250 ms'den uzun kareler de (çok yavaş cihaz) ölçülür, yalnız > 1,5 sn'lik duraklamalar ölçümü sıfırlar, birkaç kare sıçraması medyanı bozmaz. Nokta katmanlarının (uydu/asteroit) boyutu ekranda sabit kalır. Kapalı: `?adapt=0`, otomasyon (`navigator.webdriver`), sinematik kip (kendi kalitesini yönetir), tasarım ve gizli sekme. **Taban** (`floorRatio`): yüksek yoğunluklu ekranda oran en çok %25 düşer (2× → 1,5×; 1,5× → 1,25×): 1×'e inmek metin ve kenarlarda belirgin pikselleşme yapıyordu. **Akış sırasında ölçüm yok** (`busy`): yakınlaşırken parçalar GPU'ya yüklenip yumuşak geçiş yaparken (`world.tilesBusy`, yüklemeden sonra 400 ms) kısa takılmalar sahnenin kalıcı yükü sayılmaz; aksi halde yüzey tam netleşirken çözünürlük düşerdi.
- **Ay parçalarının kesintisizliği** (`js/gezegen3b/bodyshaders.js` FS_MOON, `data/moon_gain.webp`): parça parlaklığı tabana, parçanın kendi mip ortalamasıyla değil bütün Ay için tek haritayla oturtulur (mip parça kenarında kesildiğinden komşular arasında basamak kalıyordu). Ay'a yaklaşınca bir kez 879 KB iner, GPU'da ~2,7 MB; parça başına ek indirme, doku ya da çizim çağrısı yok. Hadley üstünde 60 km'de kenar basamağı ortalama %4,8 → %2,5 (parça içindeki doğal fark %2,3), yazılım çiziminde kare süresi iki ölçümde aynı aralıkta (333–367 → 333 ms). Sınama: `test_aykazanc.js`.
- **Parça akışı akıcılığı** (`js/yuzey3b/karo.js`): (1) **yumuşak geçiş**: yeni parça, yerinde önceden çizilen kaba görüntüden (en yakın hazır ata parça; yoksa taban 8K doku) 450 ms'de karışarak gelir — gölgelendiricide iki örnek (`parentMap`, `pXf` uv dönüşümü, `tileFade`) karışır, ek çizim ya da derinlik çatışması yok; Landsat/HLS/Kaguya kaplamaları atası yoksa saydamlıkla belirir. Ata, geçiş bitene dek bellekten atılmaz. (2) **kardeşler birlikte**: aynı atanın hazır dört parçası aynı karede açılır (bütçe en çok 3 aşılır), dörtlünün biri net biri bulanık yamalı görüntü kalmaz. (3) **bakılan yer önce**: istek önceliği uzaklık × (1 + 1,5 · ekran merkezinden açı / yarı köşegen). Sınama: `test_tiles.js` (uv dönüşümü 2400 noktada < 1e-15, kardeş açma, busy, taban, bağlantılar); başsız Chromium'da sahte parçalarla geçiş sayıları ve gölgelendirici derlemesi (hata yok).
- Parametreler: `?kare=tam` (çizim hızı planını kapat: her ekran karesinde çiz, §23), `?lowmem=1|0` (düşük bellek dokuları), `?adapt=0` (uyarlanır çözünürlüğü kapat), `?bg=1` (arka planda da sürsün), `?prefetch=1` (gökyüzü katmanlarını hemen kur), `?olcum=1` (cihazda başarım okuması, §13), `?bant=0` (tam çözünürlüğe yükseltmede bantlı doku yüklemesini kapat, §13).

## 8. Yapılmayanlar ve nedenleri

| Konu | Neden |
|---|---|
| SOCP yeniden planlarını asenkron/ayrı iş parçacığına bölmek | Belirleyicilik: çözümün zamanlaması yola girer; ana iş parçacığını zaten etkilemiyor |
| Dokuları sıkıştırılmış biçime (KTX2/Basis) çevirmek | GPU belleğini ¼–⅙ düşürür ama araç zinciri (kodlayıcı) ve lisans/yeniden üretim yükü ekler; R8 + düşük bellek katmanı bugünkü ihtiyacı karşılıyor |
| Çekirdekleri worker'larla paylaşmak | §2: kazanç küçük, `SharedArrayBuffer` başlık ister |
| "Tasarla"yı iş parçacığına taşımak | Telefon taklidinde (CPU ×4) Apollo × Apollo 15 13 sn (en uzun görev 5,3 sn), NRHO × Apollo 15 132 sn (129 sn uzun görev) ölçüldü; ama bekleme tam ekran yükleme katmanının altında (etkileşim yok, yalnız ilerleme çubuğu takılır) ve `app.js`'teki kayda göre bazı tarayıcılarda iş parçacıkları düşük öncelikle koşup birkaç kat yavaşlıyor (bu ortamda sınanamaz). Canlı sayfadaki tasarımlar (profil karşılaştırması) iş parçacığına taşındı: §13 |
| İniş yeri başına hazır tasarım dosyası (Apollo 11 dışındaki yerler) | Varsayılan tarihte Tasarla'yı 13–132 sn'den dosya yüklemesine indirirdi (5 yer × 6 profil ≈ 64 KB gzip; `web/test/make_designs.js`). Bu PR'a alınmadı: yalnız varsayılan tarihe yarar, 30 tasarımın 6'sı sonraki pencereye kayar (karşılaştırma kullanamaz), her fizik değişikliğinde yeniden üretilmesi gerekir. Sıradaki aday |
| `SatInstancer` (14 bin uydu) kare başına döngüsü | Kod incelemesine göre tahminen ~1–2 ms ve yalnız Canlı Gökyüzü'nde (bu ortamda uydu verisi indirilemediği için ölçülemedi); seçim her karede yenilenmezse model "zıplar" |
| `world.update` içindeki küçük nesne ayırmaları | Kare başına yığın artışı ölçümde ±10 KB (GC payı ~%1–4); okunabilirlik pahasına değmez |

## 9. Kare başına ana iş parçacığı JS süresi (özet)

`node tools/perf_olcum.mjs kare` (ısınmış JIT, `world.update` + `ui.hud`, profilleyicisiz), ms/kare, önce → sonra:

| Senaryo | Araç yakın kamera | Dünya kamerası | Ay kamerası |
|---|---|---|---|
| Park yörüngesi | 1,59 → **0,37** | 0,76 → 0,20 | 0,70 → 0,22 |
| LLO | 0,88 → **0,37** | 0,66 → 0,17 | 1,01 → 0,18 |
| Motorlu iniş | 1,26 → **0,35** | 0,69 → 0,24 | 0,51 → 0,16 |

Yani kare başına JS 2,4–5,7× azaldı ve 16,7 ms'lik kare bütçesinin ~%2'sine indi. Kalan süre ağırlıkla Ay yakınındaki tile güncellemesi, osküle yörünge noktaları ve `world.update` içindeki konum/yönelim işidir. Gerçek kazanç GPU tarafındadır (çizim çağrısı ve üçgen sayısı, §4) ve doldurma oranına bağlı sahnelerde uyarlanır çözünürlük devreye girer (§7).

## 10. Yeniden üretme

```bash
cd web && python3 sunucu.py &                       # ya da: python3 -m http.server 8765
node tools/perf_olcum.mjs yukleme   # açılış zaman çizelgesi, uzun görevler, ilk çizim kareleri
node tools/perf_olcum.mjs cizim     # kamera kiplerine göre çizim çağrısı / üçgen / geometri / program
node tools/perf_olcum.mjs kare      # kare başına JS (world.update + ui.hud)
node tools/cihaz_emulasyonu.mjs     # telefon / Safari benzeri yedek yollar / R8 reddi / bağlam kaybı / uyarlanır çözünürlük emülasyonu (§11)
```

Betik Playwright + Chromium ister (`npm i -g playwright-core`; tarayıcı yolu `CHROME=` ile verilir) ve varsayılan olarak yazılım çizimiyle (SwiftShader) çalışır, `--gpu` gerçek GPU kullanır. Önce/sonra karşılaştırması için iki ağacı iki kapıdan sunup komutu iki adresle çalıştırın. Testler: `cd web && for t in test/test_*.js; do node $t; done` (34 dosya; `test_profiles.js` ve `test_twostage.js` birkaç dakika sürer).

## 11. Gerçek cihaz yerine emülasyon denetimi ve bulunan zayıflıklar

§1'deki sınır geçerliydi: ölçümler yazılım çizimiyle yapılmıştı ve uyarlanır çözünürlük ile düşük bellek katmanı **gerçek bir ekran kartında ve telefonda denenmemişti**. Bu ortamda gerçek GPU ya da telefon yok. Bu yüzden gerçek cihazlarda karşılaşılabilecek bozulma biçimleri başsız Chromium'da **taklit edildi** (`tools/cihaz_emulasyonu.mjs`) ve mekanizmalar bu koşullarda sınandı. Bu, gerçek cihaz denemesinin yerine geçmez; ne sınandığı (§11.1), emülasyonda ne bulunup düzeltildiği (§11.2) ve neyin hâlâ sınanamadığı (§11.3) ayrı ayrı yazılıdır.

### 11.1 Senaryolar (`node tools/cihaz_emulasyonu.mjs`)

| Senaryo | Taklit edilen | Denetlenen |
|---|---|---|
| `telefon` | Pixel 7 kullanıcı aracısı, 412×915 CSS pikseli, DPR 2,625, dokunmatik, `deviceMemory = 4` | düşük bellek katmanı adres parametresi olmadan açılır; ana haritalar 4096×2048, Ay normal haritası 2880×1440, LOLA yükseklik haritası dokunulmaz; çizim tamponu = CSS × min(DPR, 2) = 824×1830; park görünümü ve panel ekran görüntüsünde gözle denetlendi (Dünya düz, bulut ve parıltı yerinde, panel ekrana sığıyor) |
| `iphone` | iPhone Safari kullanıcı aracısı, 390×844, DPR 3 (`deviceMemory` yok: kullanıcı aracından) | aynı denetimler (780×1688 tampon) |
| `resize-yok` | `createImageBitmap` resize seçeneklerini sessizce yok sayar | düşük bellek katmanı yine etkin (tuvalde küçültme, 4096×2048); görüntü tarayıcının kendi küçültmesiyle aynı |
| `safari` | `imageOrientation: 'flipY'` yok sayılır (yoklama başarısız → `<img>` yolu) | doku ters değil, bulut RGBA, düşük bellek katmanı yine etkin; görüntü bitmap yoluyla aynı |
| `r8-red` | R8 (`RED`) yüklemesi GL hatası verir (sürücü reddi) | doku RGBA olarak yeniden yüklenir; bulut ve okyanus parıltısı yerinde |
| `baglam-kaybi` | `WEBGL_lose_context` ile kayıp + dönüş | ilk kayıpta bir kez yenileme; 30 sn içinde ikinci kayıpta döngü yok, kullanıcıya düğmeli ileti |
| `uyarlanir`, `uyarlanir-2` | SwiftShader = çok yavaş GPU (araç yakın kamerası, 150–250 ms/kare); `navigator.webdriver` gizlenir (denetleyici otomasyonda kapalı) | oran [1, en çok] içinde; tampon = CSS × oran; salınım yok; yarar sağlamayan düşüş geri alınır |

Görüntü denetimleri aynı görünümün (park yörüngesi, aydınlık Dünya yüzü) ekran görüntülerinin piksel farkıyla yapılır; eşikler ortalama |fark| < 3 ve farkı > 24 olan piksel oranı < %3 (R8 senaryosunda < 1).

### 11.2 Emülasyonda bulunan zayıflıklar ve düzeltmeleri

"Önce" = `b613108` (performans denetimi sürümü), aynı senaryolar.

| # | Bulgu | Önce | Düzeltme | Sonra |
|---|---|---|---|---|
| 1 | Düşük bellek katmanı, `createImageBitmap` resize seçeneğini yok sayan tarayıcıda **sessizce devre dışıydı** | `lowMem = true` ama haritalar 8192×4096 (≈0,9 GB) | çözülen bitmap beklenen boyutta değilse tuvalde küçültülür | 4096×2048 / 2880×1440; görüntü başvuruyla aynı (ort. fark 0,14) |
| 2 | Aynı katman `<img>` yedek yolunda hiç çalışmıyordu (bu yol tam da iOS Safari gibi bellek darken kullanılan yol) | `HTMLImageElement` 8192×4096 | tuvalde küçültme (`imageSmoothingQuality = 'high'`) | `HTMLCanvasElement` 4096×2048; görüntü bitmap yoluyla aynı (ort. fark 0,19) |
| 3 | R8 yüklemesi GL hatası verirse (`INVALID_VALUE`) bulut ve okyanus parıltısı **sessizce** kayboluyordu | başvuruya göre piksellerin %4,24'ü farklı | `gl.getError()` denetimi; hata varsa doku atılıp RGBA yüklenir | piksellerin %0,03'ü farklı (gürültü düzeyi) |
| 4 | Bağlam 30 sn içinde ikinci kez kaybolursa (yenileme döngüsünü önlemek için sayfa yenilenmez) kullanıcıya hiçbir şey söylenmiyordu: siyah gezegen | ileti yok | yükleme katmanında "Grafik bağlamı tekrar kayboldu … Sayfayı yenileyin" iletisi ve **Sayfayı yenile** düğmesi | ileti ve düğme görünür; döngü yok |
| 5 | Uyarlanır çözünürlük, darboğaz piksel değilken (CPU/köşe işi, 30 Hz sınırı) kaliteyi **boşuna** düşürüyordu | 150 ms'lik, çözünürlükten bağımsız karelerde 2 → 1,75; kare süresi değişmedi (150 ms), hiç geri dönmedi | düşüşün yararı ölçülür: sonraki pencerede ≥ %5 iyileşme yoksa eski oran geri verilir ve 5 dk daha düşürülmez | 320×240 (DPR 2): 3 dk'da 2 / 1,75 / 1,5 arasında 4 değişiklik, kare süresi hep 150–200 ms, **sonda 2**; ilk koşuda 43. sn'de 1,75, 49. sn'de yarar yok → 2'ye döndü ve değişmedi |
| 6 | Kısmen doldurma oranına bağlı sahnede (1280×720 tampon) düşüş, yarar varsa sürmeli | (yeni denetim) | — | Bir koşuda 2 → 1,75 → 1,5 → 1,25 → 1; kare süresi 233–250 → 167 ms (−%33); tabanda takılı kalıp salınmadı. Aynı senaryonun öteki koşusunda yarar çıkmadı: 2 → 1,75 → 2 geri alındı. SwiftShader'ın darboğazı iki durumun arasında olduğundan sonuç koşudan koşuya değişir; ikisi de tasarlanan davranıştır |
| 7 | 250 ms'den uzun her kare ölçüm penceresini sıfırlıyordu: çok yavaş cihazda pencere hiç dolmayabilirdi | kod incelemesi | yalnız > 1,5 sn'lik duraklamalar sıfırlar | `test_perfgov.js`: 150 ms/piksel² sahnede en düşük orana iner |
| 8 | Geri çıkış kararı doldurma oranını varsayıyordu (süre ≈ oran²); CPU'ya bağlı sahnede yanlış çıkar, hafif sahneye geçince de tavan 30 dk kilitli kalırdı | kod incelemesi + birim testi | deneme yükseltmesi ve geri alma; tavan seviyesinde kare süresi ≥ %15 düşerse tavan kalkar | `test_perfgov.js`: hafif sahneye geçince ~2 dk içinde en yükseğe döner; 25 dk'da ≤ 4 oran değişikliği |
| 9 | `yuzey3b/karo.js` (yakınlaştıkça gelen NASA parçaları) `flipY` yoklamasını kullanmıyordu: seçeneği yok sayan tarayıcıda parçalar ters çıkabilirdi | kod incelemesi | `texload.bitmapSupported()` yoklaması paylaşıldı; başarısızsa `<img>` yolu | `test_texplan.js` sözleşme denetimi |

Not (5. ve 6. satırlar): karelerin 16,7 ms'nin katlarına (vsync) sıçradığı, %10 gürültülü bu aşırı yavaş rejimde (≈6 kare/sn) ≥ %5 yarar şartı tesadüfen de sağlanabilir; bu yüzden geçici bir 1,5'e iniş görülebilir, ama geri alınır ve oran dalgalanması sınırlıdır (`test_perfgov.js`: CPU'ya bağlı 40 ms'lik sahnede 20 dk'da ≤ 10 değişiklik).

### 11.3 Hâlâ sınanamayanlar (gerçek cihaz gerekir)

- **Gerçek GPU kare süreleri, doldurma oranı ve ısıl kısılma.** SwiftShader CPU'da çizer; uyarlanır çözünürlüğün eşikleri (24 ms, 0,25 kademe, ≥ %5 yarar şartı, 40 karelik pencere) mantık olarak sınandı, gerçek GPU'larda **ayarlanmadı**. Bir telefonda uzun oturumda (ısınma) nasıl davrandığı bilinmiyor.
- **Gerçek bellek baskısı.** 4096×2048 katmanın ≈0,28 GB'lık GPU belleği doku boyutlarından **hesaplanmış** değerdir; iOS Safari'nin sekmeyi bellek yüzünden yeniden yüklemesi ya da Android'in sekmeyi öldürmesi bu ortamda görülemez. Bağlam kaybı yalnız `WEBGL_lose_context` ile taklit edildi.
- **R8 `ImageBitmap` yükleme maliyeti.** SwiftShader'da R8 85 ms, RGBA 206 ms ölçüldü; gerçek sürücülerde `ImageBitmap → RED` dönüşümü CPU'ya geri okuma gerektirebilir. Hata verirse RGBA'ya düşülür (§11.2/3), ama **yavaşlık** gerçek cihazda ölçülmeli.
- **Safari ve Firefox'un kendisi.** Yalnız Chromium'da "seçenek yok sayıldı" ve "`<img>` yedek yolu" taklit edildi; Safari'nin `createImageBitmap` seçenek desteği, WebGL bellek sınırı ve `KHR_parallel_shader_compile` yolu (SwiftShader'da eklenti yok, eşzamanlı yol sınandı) gerçek tarayıcıda görülmeli.
- **Düşük bellek buluşsallığı.** `deviceMemory` Safari/Firefox'ta yoktur; iPadOS'un "Macintosh" kullanıcı aracısı mobil sayılmaz ve sekme otomatik düşük bellek katmanına girmez (elle `?lowmem=1`). `deviceMemory` değeri de yuvarlak ve üst sınırlıdır (≤ 4 eşiği iyi bir telefonu da kapsayabilir).
- **iOS Düşük Güç Modu (30 Hz) ve dokunmatik kullanım.** 30 Hz tavanı birim testinde simüle edildi (oran düşmez, düşerse geri alınır); gerçek telefonda parmakla kullanım, düzenin gerçek yoğunlukta okunabilirliği ve sanal klavye gözle denetlenmedi.

### 11.4 Gerçek cihazda nasıl denenir

1. Sayfayı açıp konsoldan (uzaktan hata ayıklama ya da masaüstü tarayıcıda cihaz kipi) şunlara bakın: `LS19.world.lowMem` (düşük bellek katmanı açık mı), `LS19.world.renderer.getPixelRatio()` (uyarlanır oran), `LS19.world.earthU.dayMap.value.userData.size` (Dünya haritası boyutu), `LS19.world.canvas.width/height`.
2. Karşılaştırma için aynı sayfayı `?lowmem=0` ve `?lowmem=1`, ayrıca `?adapt=0` ile açın; uzaktan bakışta bir telefon ekranında fark beklenmez (görülürse not edin); yakınlaştıkça NASA parçaları ayrıntıyı yine verir.
3. Araç yakın kamerasında (iniş kademesi) birkaç dakika bekleyip oranın kademeli düşüp düşmediğini ve **kare akışının gerçekten iyileşip iyileşmediğini** izleyin; iyileşmiyorsa oran geri verilmelidir (§7).
4. Bulutlar ve okyanus parıltısı görünüyor mu, Dünya düz mü (ters değil mi), panel ekrana sığıyor mu, kontrol edin.

## 12. Ağ yükü: parçalı efemeris, WebP dokular, erken indirme ve önbellek

İlk ziyarette en büyük maliyet koddan değil veriden geliyordu: açılışta iki tam JPL çekirdeği (de440s.bsp 32,7 MB + moon_pa_de440_200625.bpc 12,9 MB) ve dokuz ana doku (44,5 MB JPG/PNG) iniyordu. Telefon da aynı 8192×4096 dosyaları indirip cihazda küçültüyordu.

### 12.1 Parçalı JPL çekirdekleri (`js/ephstore.js`, üretici `tools/efemeris_parcala.mjs`)

- Canlı efemeris DE440'ı yalnız **başlangıç anında** okur (N-cisim tümlemesinin girdisi, `ephem.js`); Efemeris sekmesi görev süresince karşılaştırma için okur. Bir görev oturumu bu yüzden 1–2 yılın kaydına ihtiyaç duyar.
- `web/data/eph/v1/`: `index.json` (segment düzeni, yıllık ızgara E0 + k·365,25 gün), `head.bin` (DAF dosya ve özet kayıtları, segment kuyrukları; 6,6 KB), `y0.bin … y300.bin` (o yıla değen Chebyshev kayıtları, ortalama 121 KB). Kayıtlar özgün dosyadaki **yerlerine** yazılır: `SPKKernel`/`PCKKernel` ve `ChebSegment` aynı tamponu okur, katsayılar **bayt bayt aynıdır**.
- Yüklenmemiş bir kayda erişim sessizce sıfır okumaz: `ChebSegment.loaded` denetimi hata atar. Canlı Gökyüzü saati inmemiş bir yıla atlarsa kayıt indirilir ve o arada gökyüzü karesi atlanır.
- Kullananlar: ana iş parçacığı (açılışta görev tarihinin ve bugünün yılı; `startDesign` başka tarihlerde), fizik worker'ı, nominal worker'ı, saptırma worker'ı (yalnız tarama aralığının yılları: 60 yıllık tarama ≈ 7 MB; eskiden her zaman 32,7 MB). Tam dosyalar yalnız Node testleri ve araçlar içindir; dağıtıma girmez (`deploy/cloudflare/build.mjs`).
- `test/test_ephstore.js`: 10.545 durum (14 gövde + Ay yönelimi, 1850–2150, parça sınırları dahil) parçalı depo = tam çekirdek, **fark 0**; `LiveEphemeris` başlangıç durumu iki kaynaktan bayt bayt aynı; yüklenmemiş kayıtta hata.

### 12.2 WebP dokular ve önceden küçültülmüş düşük bellek dosyaları (`tools/doku_webp.py`, `js/temel3b/dokuplani.js`)

| Doku | Özgün | WebP | Yöntem | Düşük bellek (`_lo`) |
|---|---|---|---|---|
| earth_clouds | 11,3 MB | 6,3 MB | gri (tek kanal; özgünde R = G = B), kalite 80, PSNR 37,2 dB (kalite 90'da 9,9 MB, 42,2 dB) | 1,8 MB (4096×2048) |
| moon_height | 8,8 MB | 5,3 MB | **kayıpsız** (çözülen pikseller özgünle aynı) | 1,4 MB (1440×720; 16 bit yükseklik alanında 2×2 ortalama, kayıpsız) |
| moon_color | 7,4 MB | 6,1 MB | kalite 90, PSNR 42,1 dB | 1,5 MB |
| earth_day | 4,5 MB | 2,2 MB | kalite 90, PSNR 41,4 dB | 0,7 MB |
| moon_normal | 4,3 MB | 3,4 MB | kalite 92, PSNR 40,2 dB | 1,2 MB (2880×1440) |
| earth_night | 3,1 MB | 1,1 MB | kalite 90, PSNR 41,1 dB | 0,4 MB |
| earth_normal | 2,0 MB | 1,4 MB | **kayıpsız** | — |
| stars | 1,9 MB | 0,5 MB | kalite 90, PSNR 50,7 dB | 0,2 MB |
| earth_spec | 0,25 MB | 0,1 MB | **kayıpsız** | — |
| **Toplam** | **44,5 MB** | **27,3 MB** | | **8,9 MB** |

- Veri haritaları (yükseklik, normal, özyansıma) kayıpsızdır: gölgelendiricinin okuduğu değerler değişmez. Fotoğraf dokularında PSNR ≥ 40 dB (gözle ayırt edilmez; betik eşiği denetler).
- **Bulut haritası kalite 80 (2026-11):** kalite 90'da tek başına tüm doku indirmesinin ~%40'ıydı (9,9 MB + `_lo` 2,7 MB). Kalite 80'de 6,3 MB + 1,8 MB, PSNR 37,2 dB (eşik 36). Bulut yarı saydam ve yumuşak; Dünya'nın gündüz yüzünde orta mesafeden ekran farkı 44,9 dB, yakın planda büyütülmüş kesitte gözle fark yok. KTX2'deki renk dokuları da benzer düzeyde (35–38 dB).
- Düşük bellekli cihaz (`?lowmem`, `deviceMemory ≤ 4`, mobil UA) artık önceden küçültülmüş dosyayı indirir; cihazda yeniden küçültme yapılmaz.
- **Aşamalı yükleme:** ilk yüklemede **her cihaz** `_lo` dosyalarını alır (9,8 MB; ilk görüntü masaüstünde 29 MB yerine bununla gelir). Masaüstü tam çözünürlüğü sonra, düşük öncelikle ve tek tek çözerek indirir (`scene.js upgradeTextures`): Dünya ve yıldızlar ilk görüntüden 1,5 sn sonra, **Ay dokuları kamera Ay'a ~40 Ay yarıçapı yaklaşınca** (Ay'a hiç gitmeyen ziyaretçi 14,5 MB indirmez). Eski doku, kullanan her malzemede ve uniform'da yenisiyle değiştirilip atılır (iniş arazisi Ay renk dokusunu `map` olarak kullanır). Düşük bellekli cihazda ve veri tasarrufu (`Save-Data`) açıkken yükseltme yapılmaz. Yükseltmenin GPU yüklemesi tarayıcı boştayken yapılır (`requestIdleCallback`, en çok 2 sn bekler).
- **Eşzamanlı `gl.getError` yalnız bir kez:** R8 (tek kanal) desteği eskiden her doku yüklemesinde `getError` ile denetleniyordu. Bu çağrı GPU kuyruğunun bitmesini bekler: 8192'lik dokunun yüklemesi ve mip üretimi süresince ana iş parçacığı donar (yazılım GL ölçümünde yükseltme sırasında 4,5 sn). Artık yalnız ilk R8 dokusunda bir kez denetlenir; R8 reddedilirse sonraki R8 dokular baştan RGBA yüklenir. Yükseklik haritası yedek yolda cihazda küçültülmez (paketli 16 bit değeri bayt ortalaması bozar).
- WebP çözülemezse (eski tarayıcı) ya da bellek darken eşzamanlı çözme düşerse: önce aynı dosya, önceki dokular GPU'ya geçtikten sonra bir kez daha çözülür; yine olmazsa özgün JPG/PNG indirilir (gerekirse cihazda küçültülür). Doku sessizce eksik kalmaz.

### 12.2.1 KTX2 (Basis Universal): ekran kartında sıkıştırılmış dokular (`tools/doku_ktx2.mjs`, `js/temel3b/doku.js`)

WebP indirmeyi küçültür ama ekran kartında doku yine açılmış RGBA8 olarak durur: 8192×4096'lık bir harita mip'leriyle 171 MB. Masaüstünde tam katmanda dokular ~870 MB, telefonda ~250 MB ekran kartı belleği tutuyordu; ayrıca her dokunun mip'leri GPU'da üretiliyordu. KTX2 (Basis Universal, ETC1S) dosyası tarayıcıda bir web işçisinde ekran kartının kendi sıkıştırılmış biçimine çevrilir (masaüstü BC7, telefon ETC2/ETC1) ve öyle kalır; mip'ler dosyadadır.

| Doku | WebP | KTX2 | PSNR (ETC1S / BC1) | `_lo` WebP → KTX2, PSNR | Ekran kartı (mip dahil) |
|---|---|---|---|---|---|
| earth_day | 2,2 MB | 2,7 MB | 34,9 / 34,3 dB | 0,7 → 0,8 MB, 34,7 dB | 171 → 43 MB (BC7) / 21 MB (BC1, ETC1) |
| earth_night | 1,1 MB | 1,1 MB | 37,7 / 37,2 dB | 0,4 → 0,4 MB, 38,3 dB | 171 → 43 / 21 MB |
| moon_color | 6,0 MB | 5,8 MB | 36,9 / 36,6 dB | 1,4 → 1,5 MB, 36,8 dB | 171 → 43 / 21 MB |
| stars | 0,5 MB | 0,9 MB | 46,0 / 44,3 dB | 0,2 → 0,3 MB, 46,3 dB | 171 → 43 / 21 MB |
| earth_normal (4096×2048) | 1,4 MB | 0,2 MB | 42,7 / 42,2 dB | — | 43 → 11 / 5 MB |

PSNR, sitenin kullandığı çeviriciyle (three r170 `basis_transcoder`) çözülen düzey 0'ın kaynakla karşılaştırmasıdır; WebP dokular 41–51 dB'dir (§12.2). Toplam (`test/test_ktx2.js`): ekran kartı belleği masaüstü tam katmanda **871 → 327 MB** (BC7 varsayımıyla; BC7'siz masaüstünde BC1 ile daha az), telefonda **252 → 65 MB**. İndirme hemen hemen aynı: ilk yükleme 9,8 → 8,8 MB, tam katman 30,8 → 30,3 MB (bulut kalite 80'den sonra: ilk yükleme 7,9 MB, tam katman 26,8 MB).

**KTX2'ye geçmeyenler (ölçüme göre):**
- Bulut ve özyansıma (tek kanal, R8): masaüstünde BC7 de 8 bit/piksel, yani bellek kazancı yok; bulut haritası ETC1S'te 28,8 dB'e düşüyor (ince bulut dokusu). WebP R8 kalır.
- Ay normal haritası: ETC1S'te 31,5 dB (`_lo`) / 34,5 dB; Ay'a yakın planda krater gölgelerinde 4×4 blok izi açıkça görünüyor (üç yollu ekran görüntüsü karşılaştırması: tümü WebP / yalnız Ay rengi KTX2 / renk + normal KTX2; blok izi yalnız normal KTX2 olunca çıkıyor). UASTC denendi: 3,5 kat büyük dosyada 37 dB. WebP kalır.
- Ay yükseklik haritası: 16 bit paketli veri, kayıpsız olmalı.

**Yükleme hattı:** `temel3b/doku.js` WebGL bağlamından desteği okur (`KTX2Loader.detectSupport`) ve `temel3b/dokuplani.js` `ktxConfig` ile süzer: renk dokuları sRGB olduğundan seçilen biçimin sRGB türü olmalı (ASTC, BC7, ETC2'de var; BC1/BC3 için `WEBGL_compressed_texture_s3tc_srgb` gerekir; ETC1 ve PVRTC kapatılır). Uygun biçim yoksa, `?ktx=0` verilmişse ya da bir dosya inmez/çözülemezse o doku WebP yolundan yüklenir (sessizce eksik kalmaz). Çevirici işçileri bir `loadTextures` çağrısı boyunca yaşar, sonra atılır (işçinin WASM belleği 8192'lik dokuda ~100 MB'a büyür ve geri verilmez); yükseltmede yenisi kurulur, çevirici HTTP önbelleğinden gelir. Çevirici (0,6 MB) yükleyici kurulunca hemen iner; `<link rel=preload>` kullanılmadı (§12.3'teki büyük preload yanıtı sorunu). GPU'ya yüklendikten sonra çevrilmiş bloklar bırakılır (bitmap'lerdeki gibi). Erken indirme listesi (`index.html`) KTX2 dosyalarını ister.

**Üretim (`node tools/doku_ktx2.mjs`):** Basis Universal'ın resmî, hazır derlenmiş komut satırı aracı (`basisu_st.wasm`, WASI) sabit bir sürümden indirilir, SHA-256 ile denetlenir ve Node'un WASI korumalı alanında çalışır (yalnız doku klasörünü ve geçici klasörü görür). JS kodlayıcı API'si 12 milyon pikselden büyük görüntüyü reddettiği için komut satırı aracı kullanıldı. Karşılaşılan iki sorun: Node 22'nin WASI'si hızlı API çağrısı içinde çöp toplama tetiklenince çöküyor (SIGSEGV); araç kendini `--no-turbo-fast-api-calls` ile yeniden başlatır. 32 bit WASM'ın 4 GB sınırı yıldız haritasını efor 6'da aşıyor; yıldızlar efor 4 ile kodlanır (araç bellek yetmezse bir kez düşük eforla yeniden dener). Her dosya yazılmadan önce başlığı (boyut, tam mip, sRGB bayrağı) ve PSNR eşiği denetlenir. `test/test_ktx2.js` dosyaları, başlıkları, yönelimi (gece haritası çözülür: şehir ışıkları kuzeyde), `ktxConfig` doğruluk tablosunu, boyut/bellek karşılaştırmasını ve yükleme hattı sözleşmelerini denetler.

**Tarayıcı doğrulaması (başsız Chromium, SwiftShader):** KTX2 yolunda beş doku BC7 olarak yüklenir, masaüstü yükseltmesi (Dünya 8192×4096, Ay rengi 8192×4096) çalışır, konsolda uyarı yok; `?ktx=0` WebP yolu değişmeden çalışır. Dünya görünümleri iki yolda gözle ayırt edilemiyor; Ay yakın planı Ay rengi KTX2 iken WebP'ye çok yakın (ekran PSNR 32,9 dB, blok izi yok).

**Sınırlar:** Gerçek ekran kartlarında (özellikle telefonlarda) sınanmadı; SwiftShader yazılım GL'dir. ETC1S kalitesi WebP'nin altındadır (gündüz haritası 34,9 dB'e karşı 41,4 dB); uzaktan ve orta mesafeden fark görülmedi, Dünya'ya yakında zaten yüzey karoları devreye girer. Çevirici ilk açılışa ~0,6 MB ve işçide çevirme süresi ekler.

### 12.2.2 Uydu listesi sütunlu (`api/gp?group=active&fmt=col`, `js/gpdata.js` `ommFromColumns`)

> Kaldırıldı (Aralık 2026, §27): yalnız yerel sunucu üretiyordu, yayında hiç kullanılmadı; liste artık satır satır çözülerek geldikçe gösteriliyor.

Etkin uydu listesi (CelesTrak OMM JSON, ~16.900 uydu, her biri 17 alanlı nesne) her açılışta iniyordu: ham 7,1 MB, gzip 1,09 MB; tarayıcı 7 MB'lık metni ana iş parçacığında ayrıştırıyordu. Vekil artık `&fmt=col` ile sütunlu verir (`{ n, cols: { ALAN: [değerler] } }`, alan adları bir kez): ham **2,7 MB**, aktarım **0,75 MB** (yerel ölçüm, gerçek liste; −%31). İstemci (`satlayer.js`) sütunları OMM nesnelerine geri açar; GitHub kopyası, doğrudan CelesTrak ve SupGP dizi olarak kalır. Varsayılan biçim değişmedi: dağıtım sırasında açık kalan eski sekmeler `fmt` göndermez ve dizi alır. Sütunlu biçimi yerelde `sunucu.py` `omm_columns` üretir (aynı ham veri için bir kez çevrilir, bellekte tutulur); Cloudflare işlevi 10 ms CPU sınırı yüzünden ham diziyi verir, tarayıcı ikisini de açar. Testler: gidiş-dönüş kayıpsız (alan sırası dahil), eksik alan, bozuk biçim; vekil sütunlu yanıtı diziyle aynı açılır, gzip en az %20 küçük, GitHub kopyasına düşüşte de sütunlu; `sunucu.py` ile birebir aynı çıktı (`test_gpdata.js`, `test_api.js`).

### 12.2.3 Yayında JS/CSS küçültme (`tools/kucult.mjs`) ve parçalı testler

**Küçültme:** uygulama kodu Türkçe açıklamalarla dolu ve küçültülmeden sunuluyordu (three.module.js zaten küçük). Yayın sırasında esbuild her dosyayı ayrı küçültür (paketleme yok; modül yapısı, sözdizimi ve lisans yorumları korunur, dosya başına kaynak haritası). Ölçüm: 129 JS + 2 CSS dosyası ham 1,77 → 1,10 MB, gzip 638 → 447 KB (−%30); açılıştaki modül grafiğinde aktarım ~190 KB azalır, tarayıcı da daha az metin ayrıştırır.
- Kaynağı metin olarak işçiye gönderen kütüphaneler (`Function.toString` + `Blob`: KTX2Loader, meshopt) ve Emscripten çeviricisi küçültülmez.
- Güvenlik ağı: her JS dosyasında dışa aktarılan adlar ve içe aktarılan modüller (dinamik `import()` ve işçi yolları dahil) önce/sonra karşılaştırılır; fark ya da ayrıştırma hatası yayını durdurur. Çıktı klasörü `web/` olamaz (depodaki kaynak okunur kalsın).
- Doğrulama: küçültülmüş kopya başsız Chromium'da açıldı. Uydular (16.872), KTX2 dokuları ve tam çözünürlüğe yükseltme çalıştı, konsol temiz. Laboratuvar arayüzü denemesi (`tools/lab_deneme.mjs`) de koşturuldu.
- Çeviri sistemi ekrandaki metin üzerinde çalıştığı için küçültmeden etkilenmez (metin değerleri değişmez).

**Parçalı testler:** `npm test` toplam süreyi en uzun iki testin tek süreçte koşmasıyla belirliyordu (`test_twostage` 136 sn, `test_pdg` 85 sn). İkisi bağımsız birimlere ayrıldı (görev profilleri, bozulma bölümü, çözücü denetimleri); `test/parca.js` birimleri ölçülen sürelerine göre parçalara dengeli dağıtır, `tools/testler.mjs` twostage'i 4, pdg'yi 3 parça hâlinde paralel koşturur (en uzun parça ~37 sn). Parçaların denetimleri birlikte tam testle aynıdır (twostage 26, pdg 49 denetim); parçada hiç birim ya da denetim yoksa süreç başarısız sayılır. Argümansız çalıştırma (`npm run test:seq`, elle) her şeyi koşar.

### 12.3 Erken indirme, yazı tipi ve önbellek

- `index.html` başındaki küçük betik (`#earlyFetch`), modül grafiği inerken ana dokuları **doğrudan `fetch` ile** (`priority: 'low'`: önce JS) indirmeye başlar ve sözleri `window.LS19_EARLY`'de saklar; `temel3b/doku.js` aynı sözü kullanır (tek istek). İlk sürüm `<link rel=preload as=fetch>` kullanıyordu: Chromium büyük bir preload yanıtını sonraki `fetch()` ile eşlerken ara sıra "Failed to fetch" verdi ve 11,6 MB'lık yedek JPG gereksiz indi (5 ölçümden 2'sinde); bu yüzden dokular için preload bırakıldı, yalnız küçük efemeris dizini (`index.json`, `head.bin`) preload ile gelir. Başarısız bir doku indirmesi bir kez yeniden denenir. Liste ve düşük bellek kuralı `temel3b/dokuplani.js` ile aynıdır; `test_texplan.js` 40 durumda (?lowmem, ?ktx=0, deviceMemory, mobil UA) aynı dosyaların istendiğini denetler.
- Google Fonts stil sayfası artık boyamayı bekletmez (`media=print` → yüklenince `all`; `display=swap`).
- Yayın başlıkları (`deploy/cloudflare/build.mjs`): `/data/eph/*` bir yıl `immutable` (içerik değişirse klasör adı `v1` değişir). Dokular ve modeller 1 gün taze + 30 gün `stale-while-revalidate` (adları sürümsüz: eskiden 30 gün `immutable` idi, bir doku güncellenince ziyaretçi eskisini bir ay görebilirdi).
- `/lib/*` (three.js ve eklentileri, KTX2 çeviricisi, Clarabel) 1 gün taze + 7 gün `stale-while-revalidate` (2026-11): eski varsayılan `max-age=0, must-revalidate` idi, yani her ziyarette ~30 kütüphane dosyası sunucuya yeniden sorulur, KTX2 çeviricisi aynı ziyarette iki kez istenirdi (ilk yükleme ve tam çözünürlüğe yükseltme ayrı yükleyici kurar). Uygulama kodu (`/js/`) bilerek kuralsız: eski ve yeni modüller karışırsa sayfa bozulabilir. Kütüphane sürümü yükseltilirken yol değiştirilmeli (ör. `lib/three-r180/`), yoksa ziyaretçi bir güne kadar eski dosyayı görebilir.

### 12.4 Ölçüm (yerel sunucu, başsız Chromium; ilk ziyaret, `?sats=0&ast=0`)

| | Önce | Sonra |
|---|---|---|
| Açılışta inen JPL verisi | 45,6 MB (iki tam dosya; ayrıca fizik worker'ı aynısını ayrı ister) | ~0,5 MB (2 yıllık parça + dizin) |
| Açılışta inen ana dokular, masaüstü | 44,5 MB | 30,8 MB |
| Açılışta inen ana dokular, telefon | 44,5 MB (cihazda küçültülür) | 13,8 MB |
| Toplam açılış (masaüstü / telefon) | ~92 MB / ~92 MB | 35,3 MB / 18,3 MB |
| Saptırma deneyi (60 yıllık tarama) | +32,7 MB | +~7 MB |

**Aşamalı yüklemeden sonra (2026-11):** ilk görüntüden önce inen doku masaüstünde 29,3 → 9,3 MB (yerel ölçümde hazır olma 2,5 sn); ilk 20 saniyede toplam 31,3 → 24,7 MB (Dünya'nın tam çözünürlüğü dahil); Ay'ın tam çözünürlüğü (14,5 MB) yalnız Ay'a yaklaşınca. Telefonda ilk açılış 15,1 → 11,3 MB (Ay yükseklik haritasının `_lo` sürümüyle).

Sınır: ölçüm yerel sunucuda, ağ gecikmesi ve bant genişliği taklit edilmeden yapıldı; gerçek bağlantıda süre kazancı indirilen baytla orantılıdır (ör. 50 Mbit/sn'de ~92 MB ≈ 15 sn → 35 MB ≈ 6 sn masaüstü, 18 MB ≈ 3 sn telefon).

## 13. Kasım 2026: alt ajanlarla başarım turu (web ve telefon)

Ölçümler başsız Chromium'da yazılım çizimiyle (SwiftShader) yapıldı; telefon Pixel 7 profili (412×915, DPR 2,625, `deviceMemory` 4) ve CDP ile 4 kat yavaşlatılmış işlemciyle taklit edildi (bu yavaşlatma iş parçacıklarına ve GPU sürecine uygulanmaz). Dört ölçüm hattı ayrı yürütüldü; her tarayıcı açılışı tek bir kilitten geçti (aynı anda iki ölçüm işlemciyi paylaşmasın). Her düzeltme ikinci bir turda aynı betiklerle, düzeltilmiş dal ile temel dal karşılaştırılarak doğrulandı.

| Bulgu | Ölçülen | Yapılan | Doğrulama |
|---|---|---|---|
| Dünya küresi kabartmasız (`useHeight` 0) ama her uzaklıkta 1024×512 (1,05 M üçgen) çiziliyordu | EARTH 1,12 M, SYSTEM 2,24 M, SOLAR 2,76 M üçgen | Uzaklığa bağlı ayrıntı düzeyi: kaba ağın (256×128) en kötü ekran kiriş hatası (sagitta s = R(1 − cos(√2·π/256)) ≈ 0,96 km, görüntü köşesi büyümesiyle) 0,2 pikselin altındayken kaba ağ, 0,3'ü aşınca ince ağ (histerezis). Park yörüngesi her zaman ince ağda | EARTH 134 bin, SYSTEM 1,26 M, SOLAR 1,78 M; piksel farkı en kötü %0,032 (> 24/255), park yörüngesinde 0; gökyüzü görünümü ve telefon tamponu dahil |
| Gökyüzü katmanları kurulunca (`initSky`) sahneye üçüncü bir yönlü ışık ekleniyor, iniş aracının 4 programı hazır olduktan sonra yeniden derleniyordu | +180–400 ms bağlama beklemesi; telefonda bir koşuda 2,9 sn'lik uzun görev | Uydu dolgu ışığı sahne kurulurken eklenir (`scene.js` `satFill`), `uydu3b/yakin.js` onu kullanır | `initSky`'dan sonra yeni program 0, bağlama beklemesi 0 ms (masaüstü ve telefon) |
| Lagrange haritası 2D tuvale `requestAnimationFrame` dışında çiziliyordu; görev sonunda Chrome tuval karesini arkadaki WebGL'in GPU işini bekleterek kapatıyor (`SharedContextRateLimiter`), maske piksel yazımı GPU sürecini tutuyordu | Telefon taklidinde 43–55 sn'lik ana iş parçacığı beklemesi, ardından GPU sürecinde 12,7 sn'lik piksel yazımı (yazılım çizimi; gerçek GPU'da birkaç kare beklenir) | Bütün Lagrange çizimleri kare başında (rAF, kare başına tek çizim); yasak bölge `fillRect` dizileriyle (piksel yazımı yok); halo hesabı ayrı iş parçacığında (`lagrangework.js`) | Halo istekleri 55 sn → 0,16–0,36 sn; ana iş parçacığında > 300 ms görev yok; piksel yazımı 0 |
| Masaüstü tam çözünürlüğe yükseltme: dört 8192×4096 doku, her biri tek çağrıda | Çağrı başına 1,3–5,4 sn (yazılım çizimi), yükseltme boyunca 0,6–1,0 kare/sn | Varsayılan (kapatmak: `?bant=0`): 2 MB'tan büyük sıkıştırılmış seviyeler ~2 MB'lık satır bantlarıyla, kare başına en çok 4 bant / 4 ms; hata denetimi GPU çiti geçilince | Görüntü birebir aynı; en uzun sıkıştırılmış çağrı ≤ 3 ms; yükseltme sırasında 1,08–1,19 kare/sn (gürültünün az üstünde) ama yükseltme 12–20 sn yerine ~60 sn sürer; R8 bulut dokusu hâlâ tek parça (1,7–3,4 sn). İlk sürüm (kare başına tek bant) bu yüzden kapalıydı. Kare payıyla iki 8192×4096 doku 2,2 sn (tek parça 2,5 sn), beş yakınlıkta görüntü özeti birebir aynı; gerçek sayfada 120 ms'yi aşan doku çağrısı kalmadı |
| Telefon katmanı KTX2 kullanıyor mu? | Evet (`_lo.ktx2`; SwiftShader'da BC7, gerçek Android'de ETC2 beklenir); hazırdan sonra yalnız iki küçük model dokusu (20–34 ms) | — | Telefonun hazırdan sonraki tek bir ölçümünde görülen 2,6–3,0 sn'lik doku yüklemesi o tur yeniden üretilemedi; sonradan açıklandı (§15) |
| Ay görevindeyken gizli gökyüzü katmanları | Yüklendikten sonra iş parçacığı trafiği 0, kare başına ~6 µs (telefonda ~30 µs); başlangıçta `initSky` 37–121 ms, veri yükleme kuyruğu telefonda tam katalogla ~2 sn takılma, gizliyken güncelleyici yeniden yüklemeleri (uydular 2 saatte bir) | Değiştirilmedi: `initSky`'ı ertelemek Canlı Gökyüzü'nün ilk açılışını masaüstünde ~1,5 sn, telefonda ~5 sn yavaşlatır (kullanıcı kararı) | — |
| Gölgelendirici hata denetimini kapatmak | Bekleme kaybolmuyor, `getProgramParameter`'a kayıyor; hazırdan sonra yeni program derlenmiyor | Yapılmadı | — |
| Laboratuvar/gökyüzü/sinema modüllerini tembel yüklemek | Açılıştaki 717 KB (gzip, yayın) JS'in 108 KB'ı | Yapılmadı (en küçük kazanç, `app.js` çakışma noktası) | — |

**Cihazda okuma (`?olcum=1`):** sol altta kutu: son 5 sn'nin kare aralıkları (medyan, %95, en uzun, 50 ms'den uzun kare sayısı), açılıştan beri en uzun kare aralığı ve zamanı, son karenin üçgen ve çizim çağrısı sayısı, çizim oranı ve tampon boyutu, doku katmanı (KTX2/WebP, düşük bellek, Dünya haritası boyutu), uzun görevler (tarayıcı destekliyorsa; Safari'de yok), cihaz bilgisi; **Kopyala** JSON verir. Yalnız bu parametreyle tembel yüklenir.

**Hâlâ gerçek cihaz isteyenler:** bantlı yüklemenin gerçek GPU'daki etkisi (`?bant=0` ile karşılaştırılır); bulut (R8) yüklemesi; telefonda ısınma ve Safari bellek sınırı.

## 14. Kasım 2026, ikinci tur: kayıpsız köşe azaltma ve canlı sayfa tasarımları

Plan ve türetmeler advisor'dan; uygulama, ölçüm ve doğrulama burada. Sayılar **çizilen üçgen sayısıdır** (kare süresi değil: gerçek GPU yok); telefon taklit edildi (Pixel 7 profili, CPU ×4; iş parçacıklarına uygulanmaz). Her görüntü değişikliği sayfa içi A/B ile denetlendi: aynı durum, özellik açık ve kapalı, piksel farkı; sınır %0,1 piksel > 24/255.

| Değişiklik | Önce → sonra (üçgen) | Görüntü |
|---|---|---|
| **Ufuk bandı** (`gezegen3b/bodyband.js`): Dünya ve Ay ince ağında yalnız görülebilen enlem satırları çizilir (`setDrawRange`). Görülebilen bir noktaya giden doğru parçası rMin küresine giremez: kameranın altındaki noktaya açı ψ ≤ acos(rMin/d) + acos(rMin/rMax). Dünya [R⊕ − 0,07, R⊕] (kiriş), Ay LOLA −10…+11 km; kamera kabartma kabuğunun içindeyken de geçerli. `test_bodyband.js` kaba kuvvetle sınar | Park yörüngesi (araç) 1,19 M → 321 bin; LLO 1,12 M → 434 bin; iniş 1,64 M → 769 bin | Park (4 bakış), LLO, iniş, uzak, gökyüzü (ekvatordaki gözlemci dahil) piksel piksel aynı. Kalkışta Dünya küresi ekrana piksel düşürmüyor (yalnız-Dünya çizimi siyah): orada kanıt 58 km anındaki tam sahne A/B'si |
| **Uzak Ay LOD'u**: kaba ağ (256×128) köşeleri ince ağın alt kümesi; hata ≤ kaba kiriş (0,26 km) + kaba hücre içindeki en büyük yükseklik farkı. Bu fark yükseklik haritalarından ölçüldü: 8,93 km (`tools/ay_lod.py`; sabit 9,5 km, araç altına düşerse hata verir). Dünya'yla aynı 0,2/0,3 piksel eşiği | Ay 45–90 bin km'den 1,13 M → 147 bin; SYSTEM 964 bin → 277 bin | Eşiğin hemen ötesinde en kötü %0,0028 (DPR 2'de %0,0008) |
| **İniş arazisi yaması**: iniş yeri Ay'ın ufkunun ötesindeyken (aynı sınır + 0,06 rad köşe payı) yama ve küredeki delik kapatılır | LLO'da Ay kamerası 1,36 M → 831 bin | Altı LLO anı ve iniş piksel piksel aynı |
| **Gezegen LOD'u**: 32/64/128/256 dilim, aynı ölçüt | Güneş sistemi 2,24 M → 211 bin; Satürn yakından 544 bin → 47 bin | Satürn (halka gölgesiyle) ve Jüpiter eşiklerin hemen ötesinde en kötü %0,021 |
| **Canlı sayfadaki tasarımlar iş parçacığında** (`designwork.js`, `designjob.js`): profil karşılaştırması, günlük pencere ve pencere taraması. Sonuç ana iş parçacığıyla birebir aynı (Apollo ve NRHO × Apollo 15, JSON); yeni tasarım başlayınca açıkça iptal edilir | Telefon taklidinde karşılaştırma sırasında 90 sn'de 89 sn uzun görev (en uzun 5,3 sn) → 0; pencere taraması 36 sn → 0 | — |
| **Gökyüzü verisi yükleme kuyruğu**: uydu ailesi ve modeli iş parçacığında (16.600 uyduda sonuç aynı); asteroit kataloğu NEO, ana kuşak ve epok için üç kez değil bir kez kurulur (son gelişten 800 ms sonra), `concat` ve doğrudan döngülerle | Telefon taklidinde uydu `loaded` işleyicisi 225 → 105 ms; asteroit kurulumu toplam 802 → 342 ms (sentetik büyütülmüş katalog) | İlk açılışta asteroitler en çok ~1 sn geç görünür |

**Bilerek değiştirilmeyen:** "Tasarla" ana iş parçacığında kalır (§8). Telefon taklidinde Apollo × Apollo 15 13 sn (en uzun görev 5,3 sn), NRHO × Apollo 15 132 sn ölçüldü; bekleme tam ekran yükleme katmanının altında ve bazı tarayıcılarda iş parçacıkları yavaş (bu ortamda sınanamaz). İş parçacığına taşınan karşılaştırma ve taramalar sayfayı dondurmuyor ama tasarımlar aynı sürer; yavaş iş parçacıklı tarayıcılarda daha uzun sürebilirler.

**Açık kalanlar:** iniş yeri başına hazır tasarım dosyası (§8). Gökyüzü katmanlarının ertelenmesi ve telefondaki 2,6–3,0 sn'lik doku yüklemesi: §15.


## 15. Kasım 2026, üçüncü tur: gökyüzü katmanları ertelendi, telefondaki 2,6–3,0 sn'lik doku yüklemesi açıklandı

Ölçüm: §13'teki telefon taklidi (Pixel 7 profili, CPU ×4, `deviceMemory` 4, `?sats=0&ast=0`, dış sunucular açık, `/api/` 503), sayfaya her WebGL çağrısını süreyle, yığınla ve önceki çağrılarla kaydeden bir sonda; koşul başına çoğunlukla iki koşu (GIBS kesik ve yavaşlatmasız koşular birer kez). Sayılar yazılım çiziminde (SwiftShader) ölçüldüğünden **maliyetin türü** raporlanır, saniyesi değil; gerçek süre için cihazda `?olcum=1` okuması gerekir (§11.4).

**Gökyüzü katmanları ertelendi.** Önceden görev hazır olup arayüz boşa çıkınca (en geç 8 sn) kuruluyordu; artık yalnız gökyüzü motoru ilk kez açılınca (Canlı Gökyüzü, Asteroit saptırma, Lagrange noktaları). Varsayılan açılış Laboratuvar › Ay görevi olduğundan (adreste ve kayıtta seçim yoksa) kazanç çoğu ziyarette geçerli: bu taklitte açılışta 22 yerel istek (gökyüzü modülleri, iş parçacıkları, uydu modelleri) ve 2 fırlatma takvimi isteği eksildi; normal ziyarette uydu ve asteroit kataloglarının indirilmesi de Ay görevinde artık yok. Bedeli ilk gökyüzü açılışında ödenir: saptırma kataloğu gelene dek durumu yazılır ("bekleniyor", "Katalog yükleniyor…"), hızlı seçim çipleri kapalıdır; masaüstü taklidinde (yerel fikstür kataloğu) ilk saptırma açılışından katalog hazır olana dek 1,8–4,3 sn (üç koşu). Lagrange deneyi de gökyüzü motorunu kullandığından katmanları kurar (`skyFrame` uydu, asteroit ve takip katmanlarını koşulsuz çizer; bölünmedi).

**Doku yüklemesinin nedeni.** Yavaş çağrının kendisi bir 512×512 NASA GIBS Dünya parçasıydı (ImageBitmap, çizim sırasında ilk yükleme):

| Deney | Sonuç | Çıkarım |
|---|---|---|
| Aynı senaryo, iki koşu | 2,46 sn / 0,61 sn | yeniden üretildi |
| Gökyüzü katmanları kapalı (dört koşu) | 0,36–1,64 sn | katmanlardan değil |
| GIBS parçaları kesik | yavaş yükleme yok | kaynak Dünya parçaları |
| CPU yavaşlatması yok | 1,01 sn | işlemci yavaşlatmasıyla ölçeklenmiyor: GPU sürecinde |
| DPR 1 (7 kat az piksel) | 0,76–1,23 sn | çizim tamponunun boyutu değil |
| Aynı yükleme yalıtılmış sayfada (`readPixels` ile GPU'nun bitmesi beklenerek) | parça başına 12–25 ms (sRGB mipmap dahil) | yüklemenin kendi maliyeti küçük |
| Uygulamada parça yüklemesinden hemen önce `readPixels` eşitlemesi | bekleme eşitlemeye taşındı (11–13 sn); 37 parça yüklemesi toplam ~300 ms | parça, GPU sürecinde birikmiş işi ödüyor |

Yani 2,6–3,0 sn, yazılım çiziminin GPU sürecinde biriktirdiği işti: ilk eşzamanlı yükleme onu bekliyordu. Birikimin içeriği ayrıştırılmadı. Gerçek ekran kartında bu birikimin olmaması beklenir; bunu ancak cihazda `?olcum=1` okuması doğrular. (Chromium'da `gl.finish()` beklemez; eşitleme sınamasında 1×1 `readPixels` kullanıldı, 4096×2048 sRGB mipmap'in 333 ms'lik GPU maliyeti onunla görüldü.)

**Gerçek olan parça: geç derlenen gölgelendirici.** Aynı pencerede program sayısı 18'den 19'a çıkıyordu (17'si açılış derlemesinde, 18. gölge derinlik programı) ve o karede derleme çağrıları sürüyordu (`shaderSource` 0,6–2,1 sn, `getProgramInfoLog` 0,7–1,4 sn; yazılım çiziminde). Yeni program Dünya gölgelendiricisinin (`VS_BODY`/`FS_EARTH`) saydam kopyasıydı. Bindirme katmanının (varsayılan Landsat WELD) parçası, ata parçası yokken solarken `transparent = true` olur (`yuzey3b/karo.js`); bu three'nin program anahtarındaki `opaque` bitini değiştirir. Bu kopya açılış derlemesinde yoktu, ilk bindirme parçası solarken çizim karesinde derleniyordu; bu gerçek cihazda da olur (büyük gövde gölgelendiricisi). Düzeltme: `TileLayer.warmMaterial()` her bindirme katmanının (WELD, HLS, Kaguya) saydam malzemesini verir, `World.precompile` bunları derleme boyunca sahneye koyar, sonra çıkarır. Malzemeler atılmaz (`warmMats`), program önbellekte kalır. Sonra açılışta 17 yerine 19 program derleniyor (Dünya ve Ay saydam kopyaları); sonrasında yalnız gölge derinlik programı ekleniyor (20), parçalar solarken derleme çağrısı yok. `lab_deneme.mjs` üç malzemenin programının bağlandığını denetler. Taklitteki 2,9–3,2 sn'lik uzun görevler düzeltmeden sonra da sürer: içlerinde yukarıdaki parça yükleme beklemeleri vardır (yazılım çizimine özgü).

**O tur açıklanmayan:** hazırdan ~1–2 sn sonraki 4,7–5,5 sn'lik kare boşluğu; §16'da açıklandı ve düzeltildi. **İlk gökyüzü açılışı (telefon taklidi, iki koşu):** `setWorkspace('sky')` çağrısı (`initSky` dahil) 194–210 ms; hemen ardından 2,4–2,6 sn'lik bir uzun görev ve bir yeni program (20 → 21). Uzun görev `initSky` çağrısının dışında, gökyüzü motorunun ilk karelerinde; katmanlar önceden kurulu olsa da büyük ölçüde ödenmesi beklenir, ama önceki düzenin ilk açılışı ölçülmedi. Ertelemenin ilk açılışa kesin eklediği: `initSky`'ın ~0,2 sn'si ve katalog indirme süresi.

**Kalan (bilinçli):** gölge haritasının derinlik programı ilk gölge karesinde derlenir (`compileAsync` gölge malzemelerini kapsamaz); §16'dan sonra bu kare örtünün altında çizilir (hazırdan sonraki ilk karede program sayısı zaten 20). GIBS parça yüklemeleri kare başına sınırlı kalır (`MAX_PROMOTE`).

## 16. Kasım 2026, dördüncü tur: hazırdan sonraki 4,7–5,5 sn'lik kare boşluğu

§15'teki telefon taklidi; bu kez sayfaya **sonda yok** (profilci ve GL sarmalayıcı zamanlamayı kaydırıyordu), yalnız rAF aralıkları, uzun görevler ve her karede durum (çizim oranı, tampon, LOD, üçgen, çağrı, geometri/doku/program sayısı, kamera, CSS animasyonları) kaydedildi. Ölçüt: hazırdan sonraki en uzun kare aralığı; kol başına 5 koşu. Saniyeler yazılım çizimine (SwiftShader) ait; gerçek cihaz için `?olcum=1` okuması gerekir (§11.4).

**Elemeler.** Boşluğun iki yanında çizim oranı, tampon boyutu ve CSS animasyonu sayısı aynı (uyarlanır çözünürlük ve CSS değil). WebGL çizimi durdurulunca boşluk kayboluyor (en uzun 0,2–0,3 sn): WebGL. GIBS parçaları kesilince de sürüyor (1,8–4,9 sn), ama parçalar açıkken ondan ayrı ikinci bir ana iş parçacığı uzun görevi çıkıyor. Yani iki ayrı neden:

**A. Konumlanmamış ilk kare (gerçek, her cihazda).** Her çizimden sonra 1×1 `readPixels` ile kare GPU'da bitirilince maliyet tek kareye toplandı: yükleme örtüsü kalktıktan sonraki ilk kare, bazı açılışlarda görev durumunun ilk iletisi gelmeden çiziliyordu (bir yarış: eşitlemeli 7 koşunun 3'ünde). Sahne konumlanmamış olduğundan Dünya ve Ay ince ağları ufuk bandı ve LOD olmadan çiziliyordu: 66 çağrı, **2,25 M üçgen** (sonraki kareler 31 çağrı, 316 bin). Durum önce gelse bile ilk gerçek kare düzenli karenin ~3 katı sürüyor; nedeninin gölgelendiricilerin ve dokuların ilk kullanımı olduğu varsayımdır, ayrıca sınanmadı. Düzeltme (`app.js`): görev motorunda ilk durum gelmeden `world.render` çağrılmaz; 'ready'de örtü hemen kalkmaz, ilk gerçek kare çizilip 1×1 okumayla GPU'da bitince kalkar (durum 1,5 sn içinde gelmezse beklemeden). Kapsam o turda görev motoruydu; gökyüzüyle açılış §17'de ölçüldü ve aynı koşul oraya da uygulandı. Karolar kesik, 5 koşu medyanı:

| | Önce | Sonra |
|---|---|---|
| İlk gerçek karenin bittiği an (açılıştan) | 9,96 sn | 6,64 sn |
| Hazırdan sonraki en uzun boşluk | 4,7 sn | 1,3 sn (bir düzenli kare) |

"Hazır" (örtünün kalkması) artık ilk karenin GPU işini de içerdiğinden daha geç: GIBS açık, yalnız A ile medyan 4,1 → 6,8 sn. Karşılaştırılabilir ölçüt ilk gerçek karenin bittiği andır. Cihazda `?olcum=1` okurken "açılıştan beri en uzun kare aralığı" artık yükleme evresini ve örtü karesinin eşitlemesini de içerir; örtü kalktıktan sonraki değer için yanındaki saniyeye ya da son 5 sn satırına bakın.

**B. Toplu parça açılışı (büyüklüğü taklide özgü).** Yavaş karede kare başına en çok 24 parça açılıyor (`dt / 6`); dokular çizim sırasında tembel yüklendiğinden her biri o karenin önceki çizimlerini bekleyerek arka arkaya diziliyordu (tek karede 13–20 parça). Düzeltme (`yuzey3b/karo.js`): bu karede istenen yaprakların dokusu açılırken `renderer.initTexture` ile hemen yüklenir; öne bakan ve ata parçalar çizilirlerse tembel yüklenir. Hepsini önceden yüklemek doku sayısını 52–53'ten 55–60'a çıkarıyordu (~4–9 MB GPU belleği); seçici yüklemede değişmedi. Denenip bırakılan: paylaşılan süre bütçesi (kare başına 10 ms). Kuyruk 9,5 sn'de boşalıyordu (iki kat yavaş), tepe önceden yüklemeden iyi değildi ve gerçek GPU'da nadiren devreye girerdi.

GIBS açık, 5 koşu medyanı, pencere hazırdan sonraki 11 sn:

| | En uzun boşluk | Toplam uzun görev | En uzun uzun görev | Parça kuyruğunun boşalması |
|---|---|---|---|---|
| Önceki kod | 5,16 sn | 5,0 sn | 4,4 sn | — |
| A | 3,25 sn | 4,3 sn | 3,3 sn | 4,6 sn |
| A + B | 1,97 sn | 2,4 sn | 1,5 sn | 3,8 sn |

Sağlam karşılaştırma önceki koddan A + B'ye olandır (5,16 → 1,97 sn; 1,5–4,3 sn aralık). A ile B'nin ayrı payı göstergedir: ayrı 5'erli gruplar ve bir koşu (4,3 sn) A'nın aralığında. Kalan boşlukların içinde parça yüklemeleri var; §15’teki eşitleme deneyine göre bunlar yazılım çiziminde GPU birikimini bekliyor. Gerçek ekran kartında parça başına birkaç ms beklenir (cihazda doğrulanmadı).

## 17. Kasım 2026, beşinci tur: Canlı Gökyüzü ile açılış

§16'daki sondasız telefon taklidi, adres `?mode=sky` (kayıtlı seçimle açılış da aynı `applyUrlParams` yolundan geçer). İki senaryo:

- **Veri kapalı:** `sats=0&ast=0`.
- **Tam veri:** gerçek bulut işleyicileri yerel fikstürlerle beslenir ve satırlar çoğaltılır: 16.600 uydu; 38.000 NEO, 15.000 ana kuşak ve 2.000 Truva asteroiti; kimlikler benzersiz. Uydu kopyalarının adları değiştirildi: 3B modelli uydu sayısı özgün 400 kayıtlık fikstürle aynı (82). Fikstür 2 saatten eski göründüğünden uygulama arka planda CelesTrak'ı doğrudan dener (`celestrakDirect` → `setGp`, profilde görüldü); dış isteğin yetiştiği koşularda gerçek katalog (16.886 uydu, 219 modelli) fikstürün yerini aldı. SupGP'nin GitHub kopyası da kesildi, ama asıl değişkenlik buydu.

Pencere: veri tam yüklendikten 5 sn sonrasına dek. Karşılaştırmalar aynı ölçüm betiğiyle, eski sürümler ayrı kapılardan sunularak yapıldı; kol başına 5 koşu.

**Bulgu 1: konumlanmamış kare (önlem).** Gökyüzüyle açılışta ilk kare hafif (8 çağrı, 134 bin üçgen); görev açılışındaki 2,25 M üçgenlik kare burada yok. Açılışta yüklenen efemeris (şimdi ± 2 gün) gökyüzünün istediği aralığı kapsadığından gökyüzü kaynağı hep hazır. Yine de görev motorundaki koşul gökyüzüne de uygulandı: ilk `skyFrame` çalışmadan çizim ve örtü kaldırma yok (`skyPlaced`). Veri kapalı, 5 koşu medyanı:

| | A'dan önce (fb5a067) | Şimdi |
|---|---|---|
| İlk gerçek karenin bittiği an | 6,78 sn | 6,22 sn |
| Hazırdan sonraki en uzun boşluk | 1,34 sn | 0,72 sn |

**Bulgu 2: gökyüzü katmanlarının geç derlenen programları (gerçek, her cihazda).** Tam veride uydu ve asteroit nokta katmanlarının ve uydu aile modellerinin (InstancedMesh) programları veri gelince, ilk çizimde derleniyordu (eski kodda o görev 1,2–1,7 sn). Düzeltme:

- `World.warm(nesneler)` aynı geometri ve malzemeyle vekiller kurar ve yalnız onları derler. three r170'te `compile(nesneSahnesi, kamera, hedefSahne)` nesneleri ilk sahneden (görünürlüğe bakmadan), ışıkları ve sisi hedef sahneden alır. Bütün sahneyi derlemek gökyüzüyle açılışta 16 fazla program üretiyordu.
- Isıtma ilk gökyüzü karesinde, `updateSky` ışıkları kurduktan sonra yapılır. Işık ve gölge sayısı `lights: false` malzemelerin program anahtarına da girer: `initSky` sırasında görev ışıklarıyla (gölge açık) ısıtılan asteroit programı gökyüzünde kullanılmıyor, yenisi derleniyordu.
- Aile modelleri yüklenince (`SatInstancer.onReady`) grup da sıraya eklenir.

Sonuçta program sayısı hazırda 26, aile modelleri yüklenince 27 ve sonra sabit; eskiden veri gelince +4,8–5,8 sn'de bir derleme daha vardı. Tam veri, 5 koşu medyanı:

| | Önce (HEAD) | Sonra |
|---|---|---|
| En uzun boşluk | 1,32 sn | 1,00 sn |
| En uzun uzun görev | 1,32 sn | 0,88 sn |
| Toplam uzun görev | 3,0 sn | 2,6 sn |

Yeni kodun bir koşusunda gerçek CelesTrak kataloğu fikstürün yerini aldı (16.886 uydu; doğrudan CelesTrak kesilmemişti); o koşu aykırı (4,2 sn toplam).

**Kalan (taklide özgü).** Veri gelişindeki 0,85–1,25 sn'lik görevde derleme yok. Profile göre (iki koşu) zamanın ~%95'i ısıtılmış programın ilk kullanımında three'nin eşzamanlı durum sorgusunda: `getUniforms` → `getProgramInfoLog` + `getShaderInfoLog`. Önceki turlardaki gibi GPU sürecindeki birikimi bekleyen bir eşitleme. Gerçek cihazda program veri gelmeden saniyeler önce paralel derlenmiş olacağından bu sorgunun hemen dönmesi beklenir; cihazda `?olcum=1` ile doğrulanmalı. `checkShaderErrors` kapatılmadı: ilk kullanımda uniform listesi yine eşzamanlı sorgulanır, bekleme oraya kayar. Hazırdan ~1–1,5 sn sonraki 0,2–0,45 sn'lik iki görev ve +3 sn'deki 0,25–0,35 sn'lik görev atfedilmedi; ana iş parçacığı JS'idir ve telefonda sayılır (iş parçacıkları taklitte yavaşlatılmaz).

## 18. Kasım 2026, altıncı tur: telefonda gezinme ve Ay görevi uçuşundaki takılma

**Ölçüm.** Telefon taklidi (390×844), 4× CPU yavaşlatma, Ay görevi "Başlat"tan sonraki 40 sn, CPU profili ve uzun görevler. Ana iş parçacığı zamanın %81'inde boşta, sürekli tekrarlayan JS maliyeti yok (en büyük kalemler: işçi iletisi 0,7 %, `updateFx` 0,6 %, karo blob'u 0,5 %). Tek büyük takılma TLI yanmasının başında, 0,45–0,79 sn'lik tek görevdi. Profile göre bu sürenin tamamı `render › renderBufferDirect › getUniforms › getShaderInfoLog/getProgramInfoLog` zincirindeydi.

**Neden.** Motor alevleri (plüm `ShaderMaterial`) ve çıkış ışıma sprite'ları uçuşta ilk kez TLI'da görünür. Programları yüklemede derlenmişti (`precompile`), ancak ilk kullanımda three eşzamanlı hata ve uniform sorgusu yapar. Bazı sürücüler de derlemeyi ilk çizime erteler. Bu ilk çizim uçuşun ortasına düşüyordu.

**Düzeltme.** Değişiklikler `scene.js › primeHidden` ve `app.js › reveal` içinde. Yükleme örtüsü kalkmadan, ilk gerçek kare çizildikten hemen sonra, aracın (alevler, RCS, ışıma sprite'ları) ve parçacıkların (ayrılma pufları, Ay tozu) o ana kadar çizilmemiş (gizli) nesneleri bir kez çizilir. Kapsam bilerek dar tutulur: sahnenin tamamı alınınca 78 vekil, 239 ms ve 5 ek doku yüklemesi oluyordu, ertelenmiş katmanlar açılışa geri taşınıyordu (§15–§17). Dar kapsamla 44 vekil, 48 ms (4× yavaşlatma, `gl.finish` dahil) ve 1 doku (ışıma) kalır. Tetik, ilk görev karesidir (`app.js › frame`); bu sayede Canlı Gökyüzü ile açılıp sonra Ay görevine geçince de çalışır:
- Vekiller asıl malzemeyle ve asıl sahnenin ışıklarıyla oluşturulur, böylece program anahtarı aynı kalır.
- Çizim tuvale 1×1 makasla yapılır; sahnenin geri kalanı o an gizlenir.
- Maliyet, örtünün zaten beklediği 1×1 okumaya katılır.

`precompile` sırasında yapılamazdı: alevler o anda görünür durumdadır, ilk karede gizlenirler.

Sonuç (aynı koşul, üç koşu): TLI'daki 454–785 ms'lik uzun görev kayboldu; koşulardaki en uzun görev 141, 87 ve 80 ms. Sonraki evreler (LOI, iniş) `seek` ile bu taklitte ölçülemedi: araç ve parçacık malzemelerinin hepsi kapsamda olduğundan aynı ilk kullanım takılmasının orada da önlendiği varsayılıyor. Gerçek GPU'daki süre `?olcum=1` ile doğrulanmalı.

**Telefonda gezinme.**
- İki parmak hareketi:
  - Tuvalde kameraya gider (işaretçi olaylarıyla yakınlaştırma).
  - Sayfanın geri kalanında `html, body { touch-action: pan-x pan-y }` ile sayfa büyütmesi kapatıldı; iOS için `gesturestart` engellendi.
  - Taklitte sayfa büyütme hiç oluşmadığından (denetim sayfasında `touch-action: auto` iken de `visualViewport.scale` 1 kalıyor) bu kural yalnız cihazda doğrulanabilir.
- Diğer düzenlemeler: güvenli alan boşlukları, `100dvh`, yazı alanlarında 16 px, dokunmatikte üzerine gelme biçimlerinin kapatılması, tarayıcı geri tuşunun deney geçmişinde gezinmesi.
- Alttan açılan panel:
  - Tutamaçla sürüklenir: yukarı çekilince tam ekran, aşağı çekilince kapanır.
  - Yazı alanına girilince tam yüksekliğe çıkar; klavye açıkken yarım sayfa çok daralıyordu.
- Telefonda cam bulanıklığı (`backdrop-filter`) kapalı: sürekli yeniden çizilen tuvalin üstünde pahalıdır.

## 19. Kasım 2026, yedinci tur: uydu bozunma hesabı iş parçacığında; kare başına iş nerede

**Bulgu: Çarpma riski açılınca ana iş parçacığı onlarca saniye doluyordu.** 16.915 uydunun yeniden giriş tahmini (`decayOf` → `assessSat`) ana iş parçacığında 12 ms'lik dilimlerle koşuyordu. Saf hesap ~18 sn; çizim kareleriyle yarıştığı için yazılım çiziminde liste 300 sn'de de hazır olmuyordu.

Düzeltmeler:

- `js/decaywork.js`: hesap iş parçacığında, kesintisiz koşar. 500 cisimde bir ilerleme bildirir ve `setTimeout(0)` ile yeni iletiye fırsat verir (`await 0` iş parçacığında ileti kuyruğuna dönmüyor). Yeni katalog eski hesabı bırakır. Sonuç GP sırasıyla döner; GP kayıtları geri taşınmaz.
- İş parçacığı deney açılınca kurulur ve ısıtılır (`{cmd:'warm'}`). İlk kurulumda modül yüklemesi meşgul ana iş parçacığı yüzünden ~70 sn sürüyordu; katalog gelmeden hazır olunca bu süre gizlenir.
- `decayhist.js` veri adreslerini modülün yerine göre çözer: aynı kod ana iş parçacığında ve iş parçacığında çalışır.
- Yedek: iş parçacığı kurulamazsa ya da `onerror` verirse eski dilimli yol.
- `impact.js` (parçaları `impactsolar.js`, `impactatmos.js`), sonucu değiştirmeyen iki hızlandırma:
  - `solarAp`/`solarF107` tablonun ilk ayını her çağrıda `toISOString()` ile ayrıştırıyordu; ilk ay artık tablo yüklenirken bir kez alınır.
  - `doyOf` son yılın sınırlarını önbellekte tutar; tümleyici aynı yıl içinde binlerce kez sorar.

Ölçümler. Node: 16.915 cisim, çıktılar önceki sürümle bayt bayt aynı. Tarayıcı: SwiftShader, Canlı Gökyüzü verisiyle.

| | Önce | Sonra |
|---|---|---|
| Saf hesap (Node, tüm katalog) | 17,96 sn | **8,36 sn** |
| Liste hazır (deney açıldıktan sonra, tarayıcı) | > 300 sn | **33 sn** (katalog ~13–28 sn'de gelir; iş parçacığı ~19 sn) |
| Hesap sırasında ana iş parçacığı | dolu (12 ms'lik dilimler) | serbest; sonucun alınması 0,2–0,5 sn |

Sınama: `test_decaywork.js`.

- Sözleşme, iş parçacığı ortamı taklit edilerek: sonuç ana iş parçacığındaki `decayOf` ile aynı; ilerleme iletileri geliyor; yeni istek eskisini bırakıyor.
- F10.7 aradeğerlemesi eski ISO ayrıştırmasıyla 6.522 tarihte birebir aynı.
- Yılın günü önbelleği yıl sınırında, artık yılda ve geri sırada aynı sonucu veriyor.

**Kare başına iş nerede (CPU örnekleyici, 0,5 ms aralık, 10 sn pencere; SwiftShader 1280×800):**

| Kip | JS payı | GC | Çizim çağrısı | Bellek (geometri/doku/program) |
|---|---|---|---|---|
| Deney merkezi (görev motoru) | %1,6 | %0,0 | 41 | 77 / 63 / 31 |
| Ay görevi uçuşu (×5) | %1,2 | %0,1 | 32 | 84 / 64 / 31 |
| Canlı Gökyüzü | %0,9 | %0,0 | 29 | 101 / 66 / 36 |
| Saptırma brifingi (Güneş sistemi, 55 bin asteroit) | %0,8 | %0,0 | 28 | 141 / 93 / 39 |
| Çarpma riski (uydu bulutu) | %1,0 | %0,0 | 22 | 141 / 93 / 40 |

Sonuç: bütün kiplerde kare başına JS %2'nin altında; geri kalanı çizim. En büyük JS kalemi `SatInstancer.update` (%0,3–0,4); Ay görevinde doku yükleme (`compressedTexSubImage2D`, %1). §8'deki "SatInstancer ölçülemedi" notu böylece kapanmış oldu: ölçülen pay küçük. Dünya ve Ay'ın 1 milyon üçgenlik ağları zaten kuşak çizimiyle (`bodyBand`, yalnız ufkun berisindeki satırlar) ve LOD ile sınırlı. Bu ortamda GPU süresi ölçülemiyor (yazılım çizimi); kare hızı yön göstermekten öte bir şey söylemez.

Sıradaki adaylar (yapılmadı):

- **Asteroit bozunma/Sentry listeleri.** Benzer büyüklükte değiller; gerek görülmedi.

**Ek: uydu kataloğu iş parçacığına sütunlu gidiyor.** Önceden 16.915 GP kaydı (17 alanlı nesneler) yapılandırılmış kopyayla gönderiliyordu. Şimdi yalnız hesabın okuduğu 12 alan gidiyor (`impact.js` `SAT_FIELDS`), sütun sütun. Bütün değerleri sayı olan sütunlar Float64Array'dir ve kopyalanmadan aktarılır (`gpdata.js` `packOmm`/`unpackOmm`). Değerler birebir korunur: null null kalır, eksik alan eksik kalır; `+null` 0, `+undefined` NaN verdiği için bu fark sonucu değiştirirdi.

Tarayıcıda gerçek katalogla ölçüldü (16.915 kayıt, 7 koşu medyanı; SwiftShader):

| | Nesneler | Sütunlu (paketleme dahil) |
|---|---|---|
| Ana iş parçacığında gönderim | 11,3 ms | **8,6 ms** |

Kazanç küçük: gönderim zaten hesabın (~8,3 sn, iş parçacığında) yanında önemsizdi. Önceki ölçümde 0,2–0,5 sn görülen bekleme, ileti kuyruğunda meşgul çizim karelerini bekleme süresiydi; kopyalama değil.

Sonucun dönüşü (17 bin `{h, r}`, ~5 MB) sütunlu yapılmadı. Node'da kopyası ~21 ms; ana iş parçacığı yine nesne istediği için sütunlardan nesne kurmak bu kazancın çoğunu geri alır.

Sınama: `test_decaywork.js`.

- Sütunlu aktarımla sonuç, tam GP kaydıyla hesaplananla aynı.
- Paketleme null, eksik alan, −0 ve NaN değerlerini birebir korur.
- `SAT_FIELDS` impact.js ve decayhist.js'in okuduğu her alanı kapsar: yeni bir alan listeye yazılmazsa sınama düşer.

**Ek 2: atmosfer hesabı hızlandı; sonuç artık hesap sırasından bağımsız.** Ölçüm: 16.915 cisim, Node, aynı makinede main ile ardışık çalıştırma. Süre 7,6–8,6 sn'den **4,7–6,3 sn**'ye indi (~%35). Profil: 10,8 M dairesel ve 0,85 M eksantrik türev çağrısı (uydu başına ~690 tümleme adımı). Süre en çok eksantrik yörüngelerin yörünge ortalamasında (23 M yoğunluk örneği) ve adım başına atmosfer sütunu aramasında gidiyordu.

Sonucu bit bit koruyan değişiklikler:

- Aylık F10.7/Ap tablosunda ayın sırası, ay başları dizisinden bulunur (önce son bulunan ay denenir). Eskiden her çağrıda `new Date` ve `Date.UTC` vardı.
- Orta nokta ızgarasının kosinüsleri N başına bir kez hesaplanır.
- Son istenen sütun akılda tutulur: büyük sayı anahtarlı iki Map araması atlanır.

Sonucu kayan nokta yuvarlaması düzeyinde değiştiren değişiklik: eksantrik yörünge ortalamasında yalnız perijeden apojeye yarım ızgara toplanır, çünkü E ile 2π − E aynı yüksekliktedir. Yoğunluk perijedekinin e⁻⁴⁵'ine (~3·10⁻²⁰) inince kalan örnekler atlanır. Tam katalogda hiçbir cismin durumu, güveni ya da yöntemi değişmedi. Ömürdeki en büyük göreli fark 6·10⁻¹⁴, en büyük mutlak fark 0,1 sn'nin altında.

Önceden de var olan bir hata bulundu: **sonuç, ondan önce hangi cisimlerin hesaplandığına bağlıydı.**

- Atmosfer sütunu önbelleği F10.7'yi ve Ap'yi 0,25'lik kovalara ayırıyordu, ama her kovanın sütununu o kovaya ilk düşen tam değerden kuruyordu.
- Aynı uydu, önceden başka cisimler hesaplanmışsa ömürde 10⁻³'e varan farkla çıkabiliyordu: 400 cisimlik sınamada 5,3·10⁻³.
- Bu hesap iş parçacığına taşındığından beri, uydu bilgi kartı (ana iş parçacığı) ile Çarpma riski listesi (iş parçacığı) aynı uydu için biraz farklı tarih gösterebilir hale gelmişti.
- Düzeltme: sütun kovanın kendi ızgara değerinden kurulur, böylece önbellek yalnız anahtara bağlıdır.

Düzeltmenin eski sonuçlara etkisi (tam katalog):

| Göreli ömür farkı | Değer |
|---|---|
| Medyan | 3,4·10⁻⁴ |
| %95 | 1,0·10⁻³ |
| %99 | 1,4·10⁻³ |
| En çok | 6,8·10⁻³ |

- Bu, kova genişliğinin (0,25 sfu) yarattığı ve eski kodun da zaten taşıdığı belirsizlik düzeyi. Modelin kendi belirsizliği (%10'lar) bunun çok üstünde.
- İki cismin güven etiketi eşikte değişti: biri 60,0 günde "yüksek"ten "orta"ya, biri ~9.130 günde "düşük"ten "orta"ya.
- `test_impact.js` (gerçek yeniden girişler ve pymsis karşılaştırmaları) değişmeden geçiyor.

Sınama: `test_decaywork.js`.

- Sıra bağımsızlığı iki ayrı süreçte sınanır: biri yalnız hesaplar, öteki önbellekleri önce başka Güneş tablosuyla doldurur. 400 cisim bit bit aynı olmalı. Eski kodda bu sınama düşer.
- 400 cisimlik başvuru dosyası (`fixtures/decay_ref400.json`) o günkü geçmiş satırlarını da taşır: durum, güven ve yöntem aynı, ömür 10⁻¹² oranı içinde.
- Ap aylık değeri eski yıl–ay hesabıyla 3.000 tarihte aynı.

**Ek 3: Çarpma riski brifingi her karede 17.000 cisimlik süzgeci yeniden koşuyordu.** Bulgu, laboratuvar deneylerinin tarayıcıda baştan sona yürütüldüğü CPU profilinden geliyor. Brifingin sahne kodu (`brifcarpma.js` `aim`) seçili uydunun adını göstermek için her karede `ctx()` çağırıyordu. `ctx()` da her seferinde `ImpactUI.topSats` (tam `selectSats` süzgeci) ve `topAsts` (Sentry satırları ve sıralama) hesaplıyordu.

Düzeltme: iki liste saklanır.

- Uydu listesi yeni hesapta (`res` ya da grup haritası yeni nesne) ya da 1 dakika sonra yenilenir. Süzgeç yalnız "şimdi"ye göre geçmişte kalanları ayıklar; bu, dakikalar içinde değişmez.
- Sentry listesi yeni liste gelince yenilenir (`asteroids.js` yeni Map kurar).

Tarayıcıda, 16.915 uyduyla, `ctx()` medyanı: **7,3 ms → ~0 ms** kare başına. Kare bütçesi 16,7 ms; telefonda ~3–4 kat yavaş olduğundan bu tek başına kare düşürüyordu. Liste aynı.

Sınama: `test_briflagrange.js`. İkinci istek aynı nesneyi döndürür, sonuç süzgecin kendisiyle aynıdır, 1 dakika sonra, yeni hesapta ve yeni Sentry listesinde yenilenir. Eski kodda düşer.
**Ek 4: görev gününün gerçek bulutları gelince durağan bulut dokusunun tam çözünürlüklüsü indirilmiyor.**

Bulgu:

- Açılıştaki ~24 MB'lık indirmenin en büyük dosyası `earth_clouds.webp` (8192×4096, 6,5 MB). Önce küçültülmüşü (4096×2048, 1,8 MB) iniyor, 1,5 sn sonra doku yükseltmesiyle tam çözünürlüklüsü.
- Gerçek bulut mozaiği (GIBS, tasarım hazır olunca, ~5 sn'de istenir) gelince bulut ondan okunuyor. Durağan doku yalnız veri boşluğunda ve kar/buzda kullanılıyor (`gezegen3b/bodyshaders.js` `cloudAt`).

Düzeltme (`scene.js` `upgradeTextures`):

- Bulut yükseltmenin sonuna alındı ve gerçek bulutların sonucu bekleniyor (`realCloudsSettled`). Aynı gün ikinci istek hemen döndüğü için sürmekte olan indirme de bekleniyor (`realBusy`).
- Mozaik gelirse tam doku indirilmez (`texUp.cloudsSkipped`).
- Mozaik gelmezse eskisi gibi indirilir: `bulut=0`, ağ hatası ya da 20 sn içinde istek yoksa (gökyüzüyle açılış).

Ölçüm: tarayıcıda, eski (main) ve yeni sürüm yan yana sunuldu.

| | İndirilen bulut dosyaları |
|---|---|
| main | `earth_clouds_lo.webp` + `earth_clouds.webp` |
| Yeni | yalnız `earth_clouds_lo.webp` (**−6,5 MB**) |
| Yeni, `bulut=0` | ikisi de (eskisi gibi) |

Ayrıca:

- 8k görüntünün çözülmesine (geçici ~128 MB RGBA) gerek kalmaz.
- GPU'da R8 bulut dokusu ~43 MB'tan ~11 MB'a iner (mip'ler dahil).

Görüntü farkı, gerçek bulutlar geldikten sonra aynı kamera konumlarında, piksel başına en büyük kanal farkı (0–255):

| Görünüm | En çok | 8'den büyük farklı piksel |
|---|---|---|
| Bütün Dünya (güney kutbu, kuzey, ekvator; 30.000 km) | 1–2 | %0 |
| Grönland (9.500 km) | 12 | %0 |
| Antarktika (9.500 km) | 16 | %0,01 |

Antarktika yakın planı gece yüzüne düştü; gündüz yüzünde buzul yakın planı bu ortamda ayrıca sınanamadı.

Sınama: `test_texplan.js`. Sahte `this` ile dört durum denetlenir: gerçek bulut gelir, gelmez, sonradan istenip gelir, hiç istenmez. Ayrıca yükseltme denetimleri ayrılan `applyUpgrade`'i de kapsayacak biçimde genişletildi.

**Ek 5: Ay dokuları ilk görüntüyü beklemiyor.**

Bulgu: yükleme örtüsü kalkmadan inen 13,5 MB'ın 4,3 MB'ı (%32) Ay'ın önceden küçültülmüş dokularıydı: renk 4096×2048, normal 2880×1440, yükseklik 1440×720. Laboratuvar ve gökyüzü açılışında kamera Dünya yanında; Ay ekranda ~8 piksel.

Düzeltme:

- **Açılış adresine göre ayrım** (`temel3b/dokuplani.js` `moonFirst`). Ay'a yakın açılabilen adreslerde (`seek`, `cine`, `cam=moon`) Ay dokuları eskisi gibi ilk yüklemede iner. Öbür adreslerde erken indirmeden (`index.html` `#earlyFetch`) ve ilk yüklemeden çıkarılır.
- **Yer tutucuyla kurulum.** Sahne yer tutucularla kurulur. İniş arazisi malzemesi map'li yer tutucuyla aynı programla derlenir.
- **Sonradan indirme** (`startMoonLo`). Dokular yükleme örtüsü kalkınca düşük öncelikle iner. Gelince `applyUpgrade` ile Ay küresine ve iniş arazisine geçer; kabartma (`useHeight`) o zaman açılır.
- **Tam çözünürlükle yarış.** Tam çözünürlük (`upgradeTextures('moon')`) önce başladıysa küçük dosyalar atılır.
- **Ay'a yakın açılış.** Kamera Ay dokuları gelmeden Ay'a yakınsa (< 40 Ay yarıçapı) indirme hemen başlar ve yükleme örtüsü onları bekler (en çok 15 sn).

Ölçüm: başsız Chromium, ağ hızı sınırlı (60 ms gecikme), önbellek kapalı. Eski sürüm (`claude/bulut-dokusu`) ve yeni sürüm yan yana sunuldu.

| Bağlantı | Örtü kalkıyor (önce → sonra) | O ana dek inen | Ay dokuları hazır (sonra) |
|---|---|---|---|
| 20 Mbit/s | 11,8 → **10,1 sn** | 13,5 → 9,2 MB | 24,5 sn |
| 5 Mbit/s | 26,9 → **20,3 sn** | 13,5 → 9,2 MB | 50,4 sn |
| 20 Mbit/s, `cam=moon` | 12,8 sn (Ay baştan) | 13,5 MB | — |

İlk denemede Ay indirmesi sahne hazır olur olmaz başlıyordu. Yükleme örtüsünden önce efemeris ve görev durumuyla bant genişliği paylaştığından kazanç 1,8–2,6 sn'de kalıyordu. İndirme örtü kalkınca başlayacak biçimde değiştirildi.

Görüntü: Ay yakın planları (6.000–7.000 km), iki sürümde de küçük dokularla.

- Kutup görünümünde fark 0.
- Ekvator görünümünde Ay aynı. Kalan fark iki çekim arasındaki zaman farkıyla kayan yıldız alanı ve yörünge çizgileri.
- Konsolda WebGL hatası yok.

Sınama: `test_texplan.js`.

- Erken indirmenin texload ile aynı listeyi indirmesi 88 durumda sınanır: Ay'a yakın açılış adresleri dahil.
- `moonFirst` kuralı.
- Yer tutucudan gerçek dokuya geçiş: Ay küresi, arazi map'i, `useHeight`, `hSize`.
- Yükleme örtüsünün yalnız Ay yakınken beklemesi ve indirmenin o anda başlaması.

**Ek 6: araç modelleri ilk görüntüyü beklemiyor.** İniş aracı, S-IVB ve Ay yörünge kademesi modelleri (0,72 MB) yükleme örtüsü kalkmadan iniyordu. Oysa Laboratuvar açılışında araç, kullanıcı görev kurana dek gizli (`app.js` `vehHidden`).

Düzeltme:

- `temel3b/dokuplani.js` `vehicleFirst`: aracın açılışta görünebildiği adreslerde (Ay'a yakın açılışlar, `play`, `cam=vehicle`) modeller eskisi gibi baştan iner. Öbür adreslerde sahne yer tutucularla kurulur.
- Alevler, iticiler ve motor ışığı modellerin yerleşim sayılarıyla kurulur (`MODEL_PLACE`). Sayılar glTF extras'ıyla aynıdır; `test_texplan.js` dosyalarla karşılaştırır.
- Modeller yükleme örtüsü kalkınca iner (`startModels`). Gelince şablonda ve yığındaki kopyalarda yalnız model bölümü (`modelSlot`) değişir; alevler grupta kalır.
  - Enkaz kopyaları yenilenir.
  - Yeni malzemelerin programları çizimden önce derlenir (`warm`).
  - Ay yörünge kademesi modeli inmezse eskisi gibi çizimle kurulur.
- Araç görünür durumdayken modeller yoldaysa yükleme örtüsü bekler ve indirme o anda başlar (`modelWait`, en çok 15 sn).

Ölçüm: ağ sınırlı, önbellek kapalı; önceki sürüm (`claude/ay-dokusu-ertele`) ile yan yana, birer koşu.

| Bağlantı | Örtü kalkıyor (önce → sonra) | O ana dek inen |
|---|---|---|
| 20 Mbit/s | 9,8 → **8,8 sn** | 9,2 → 8,5 MB |
| 5 Mbit/s | 19,8 → **18,2 sn** | 9,2 → 8,5 MB |
| 20 Mbit/s, `play=1` | 9,3 sn (modeller baştan) | 9,2 MB |

Görüntü: model geldikten sonra araç yakın planı iki sürümde de aynı Apollo modeli (araçta 62 ağ). Konsolda hata yok.

**Ek 7: Dünya ve Ay küreleri ortak ızgara kullanıyor; JS kopyaları yüklenince bırakılıyor.**

Bulgu (Laboratuvar açılışında yığın dökümü):

- 167 MB'lık JS belleğinin 144 MB'ı ikili dizilerdeydi.
- Dünya ve Ay kürelerinin (1024×512) her biri ~23 MB tutuyordu: dizin 12,6 MB, konum 6,3 MB, uv 4,2 MB.
- İki kürenin dizini ve uv'si birebir aynıydı (yarıçaptan bağımsız), ama iki kez tutuluyordu.
- Diziler ekran kartına yüklendikten sonra JS'te bir daha okunmuyordu.

Düzeltme:

- `gezegen3b/kure.js` `sphereGeometry(R, nLon, nLat, like)`: aynı ızgaralı kürenin uv ve dizin özniteliklerini paylaşır, yalnız konumları hesaplar. three arabelleği öznitelik nesnesine göre tuttuğundan ekran kartında da tek kopya olur.
- `releaseAfterUpload`: yükleme sonrası (`onUpload`) dizileri bırakır. Sayılar ve sınır küresi kurulurken hesaplandığından korunur. Bağlam kaybında sayfa zaten yenilenir. Dünya/Ay küre dizilerini okuyan başka kod yok (tarandı).

Ölçüm: tarayıcıda, önceki sürümle (`claude/arac-modeli-ertele`) yan yana.

| | Önce | Sonra |
|---|---|---|
| JS belleği (`usedJSHeapSize`, GC sonrası) | 167 MB | **116 MB** (−51 MB) |
| Ekran kartında küre arabellekleri | 2 × (dizin + uv) | 1 × (−16,8 MB) |

Görüntü: dört görünümde fark en çok 2/255; tek fark o an ekranda olan "Yüzey ayrıntısı yükleniyor" rozeti.

- Dünya 30.000 km
- Dünya 400.000 km (düşük ayrıntı düzeyi)
- Ay yakın planı
- Dünya yakın planı

Konsolda hata yok. Ayrıntı düzeyi geçişi (1024 ↔ 256) sonrası dört geometrinin dizileri de bırakılmış.

Sınama: `test_texplan.js`.

- Paylaşılan uv ve dizin aynı nesne; sonuç ayrı kurulan küreyle bit bit aynı; farklı ızgarada paylaşılmaz.
- Yüklemede diziler null olur; sayılar ve sınır küresi korunur; paylaşılan öznitelik bir kez kaydedilir.
- İlk sürümde `BufferAttribute.userData` kullanıldığı için sayfa açılmıyordu. Bu hatayı yakalayan sınama da bu turda eklendi.

**Ek 8: kalkış rampası çevresi her açılışta önceden indirilmiyor.**

Bulgu:

- Varsayılan görev tasarımı açılışta arka planda hazırlanıyor. Hazır olunca kalkış sahnesi de önceden hazırlanıyordu (`ascent.preloadDesign`).
- Bu hazırlık rampa çevresinin yükseklik (AWS) ve uydu görüntüsü (Esri) paftalarını, OSM binalarını ve KSC modellerini indiriyordu. Laboratuvar ve Canlı Gökyüzü'nün her açılışında oluyordu; kullanıcı kalkışa hiç gelmese de.

Düzeltme (`app.js` `preloadLaunch`): ön hazırlık yalnız şu durumlarda yapılır:

- Kullanıcı görevi kurunca (`vehReady`): tasarım, Başlat, fragman ya da bağlantı.
- Ay görevi sayfasına girilince: Kalkış düğmesi orada.

Veri tasarrufunda yine yapılmaz. Sürmekte olan tasarım varsa onun sonucu beklenir.

Ölçüm: tarayıcıda, önbellek kapalı, önceki sürümle yan yana. OSM sunucusu bu ortamda engelli; yayında açılışta inen daha da fazlaydı.

| | Önce | Sonra |
|---|---|---|
| Açılıştan sonraki 60 sn: rampa paftaları + KSC modelleri | 75 istek, 2,48 MB | **0** |
| Başlat'a basınca | (zaten inmişti) | 88 istek, 2,97 MB |
| Ay görevi sayfasına girince | (zaten inmişti) | 87 istek, 2,96 MB |

Kalkış ön hazırlık olmadan da açılır (`ascent.start` modelleri ve zemini kendisi yükler). Sınama: `test_brifing.js`.

**Ek 9: kalkış rampası zemini ~8 kat hızlı geliyor (paftalar iş parçacığında, seviyeler birlikte).**

Bulgu (kalkış sahnesi, ön hazırlıksız, Cache Storage boş):

- Rampa çevresinin uydu görüntüsü 7 ayrıntı seviyesinden (× 36 pafta), kabartması 4 seviyeden (× 9 pafta) oluşuyor.
- İki şey yavaşlatıyordu:
  - Seviyeler sırayla iniyordu: bir seviyenin bütün paftaları bitmeden sonrakine geçilmiyordu.
  - Her pafta indikten sonra çözme, büyük tuvale çizme ve piksel okuma ana iş parçacığında yapılıyordu. Her adım bir sonraki kareyi bekliyordu; sınırlı kuyruktaki yuvalar ağ yerine ana iş parçacığını beklerken dolu kalıyordu.
- Tek pafta isteği ortalama 0,2 sn sürdüğü halde zemin 240 sn'de bitmiyordu.
- JS işi ve çizim yükü küçüktü (birkaç yüz ms; 11 çizim çağrısı, 269 bin üçgen); yük ağda ve ana iş parçacığındaki beklemelerdeydi.

Düzeltme (`kalkis3b/zemin.js`, yeni `kalkis3b/zeminwork.js`):

- En kaba seviye önce iner (kaynak denetimi; hemen bir zemin görünür). Sonra öbür seviyeler birlikte ortak sınırlı kuyruğa girer (`limiter`; görüntü 12, kabartma 8 eşzamanlı). Kaba seviyeler önce kuyruğa girdiği için önce iner; her seviye hazır olunca zemine eklenir. Kabartma seviyeleri de birlikte iner.
- İndirme (Cache Storage önbelleğiyle), çözme, birleştirme ve yer tutucu ayıklama paylaşılan bir iş parçacığında yapılır. Ana iş parçacığı yalnız gelen piksellerden dokuyu kurar (`DataTexture`, tuval dokusuyla aynı yön ve süzgeç).
- Çatı ve ağaç rengi örneklemesi (`sample`) her binada tuvalden okumak yerine aynı piksel dizisinden okur.
- İş parçacığı kurulamazsa aynı işlevlerle (`composeLevel`, `demGrid`) ana iş parçacığında çalışır.

Ölçüm (kalkış başladıktan sonra, aynı makinede önceki sürümle yan yana):

| | Önce | Sonra |
|---|---|---|
| İlk zemin görüntüsü | 45,5 sn | **17,0 sn** |
| Kabartma | 68,5 sn | **20,1 sn** |
| 4 görüntü seviyesi | 188 sn | **24,7 sn** |
| 7 seviyenin hepsi | > 250 sn (bitmedi) | **32,2 sn** |
| Binalar renklendi, ağaçlar kuruldu | > 250 sn | **32,2 sn** |
| Uzun görevlerin toplamı (çoğu yazılım çizimi) | 265 sn (331 görev) | 63 sn (41 görev) |

Bu ortamda çizim yazılımla yapıldığından süreler gerçek cihazdakinden uzun. Oran ise sıralı beklemenin ve ana iş parçacığı beklemelerinin kalkmasından geliyor.

Doğruluk:

- İş parçacığının ürettiği seviye görüntüsü ana iş parçacığı yoluyla z18, z11 ve z5'te bayt bayt aynı (3 × 9,4 MB, 0 fark).
- Kabartma geliyor; konsolda hata yok.
- OSM binaları bu ortamda engelli olduğundan sınamada KSC karosu (fikstür) her karo için sunuldu.

Sınama: `test_padground.js`.

- Sınırlı kuyruk (en çok N iş, giriş sırası).
- `load()` önce en kaba seviyeyi, sonra kalanları birlikte başlatır; ilk kaynak gelmezse ikinciye geçer.
- İş parçacığı sözleşmesi.

**Ek 10 (görünüş): ölçüsü bilinmeyen rampalarda kule uydurulmuyor.** Rampa yapıları (`kalkis3b/rampa.js`) yalnız dört rampa için kaynaklı ölçülerle tanımlı: LC-39A, LC-39B, SLC-40, SLC-41. `pads.json`'daki öbür 189 rampada "genel rampa" çiziliyordu ve buna gerçekte orada olmayan iki adet 90 m direk dahildi (Baikonur, Plesetsk, Vandenberg, Kourou, Çin rampaları …).

Artık bu rampalarda yalnız rampa zemini ve alev hendeği çiziliyor. Yapılar o rampanın gerçek verisinden gelir: OSM binaları (yükseklikleriyle; ince kuleler kafes olarak).

Kaynaklı rampalarda da OSM'de rampa çevresinde gerçek yapılar varsa (`nearPad() ≥ 3`) çizilen yapılar gizlenir. Gerçek KSC OSM karosuyla denendi: LC-39B'de 11 temsilî yapının hepsi gizlendi; OSM'deki üç gerçek kule (147 m, rampaya 138–150 m) ve öbür rampa yapıları görünüyor. Sınama: `test_padground.js`.

**Ek 11: rampa çevresinin OSM binaları ve doğası iş parçacığında kuruluyor.** Kalkış sahnesi tamamlanırken ana iş parçacığında OSM için ~1,6 sn iş yapılıyordu: karoların çözülmesi, bina çokgenleri, doğa alanları ve ağaç yerleştirme, bina geometrisinin iki kez kurulması (renklendirme ve kabartma sonrası). Ölçümde ilk üç kalem `addTiles` 807 ms (bunun `scatter` 700 ms, `inPolygon` 476 ms), bina geometrisi `build` 569 ms.

Düzeltme: `kalkis3b/osmwork.js` (yeni), `kalkis3b/bina.js`, `kalkis3b/doga.js`.

- Karoların indirilmesi ve çözülmesi (`fetchOsm`), bina çokgenleri, doğa alanları ve bitki yerleşimi iş parçacığında yapılır.
- Bina geometrisi de iş parçacığında kurulur: duvar, çatı üçgenlemesi ve normaller (`buildingArrays`). Ana iş parçacığı yalnız gelen dizilerden ağı kurar.
- Zemin yüksekliği ve uydu görüntüsünden çatı rengi ana iş parçacığında kalır (kabartma ve görüntü orada); bina başına değer olarak gönderilir.
- Yeniden renklendirmede eski ağ yenisi gelene dek kalır, arada binalar kaybolmaz.
- Bitkiler paketlenip aktarılır (`packPlants`). `build`'in sınırları aynı sırayla uygulanır; konumlar Float32 yuvarlamasıyla aynı.
- Özel `fetchFn` verilmişse (sınamalar) ya da iş parçacığı yoksa bütün iş ana iş parçacığında aynı işlevlerle yapılır. İş parçacığı çökerse geometri ana iş parçacığında kurulur.

Ölçüm: tarayıcıda, kalkış sahnesi, main ile yan yana. OSM sunucusu bu ortamda engelli olduğundan KSC karosu (fikstür) her karo için sunuldu.

| | Önce | Sonra |
|---|---|---|
| Ana iş parçacığında OSM ile ilgili JS | ~1,6 sn (`addTiles` 807, `build` 569 ms …) | **~0,25 sn** (doğa örneklerinin kurulması 148 ms) |
| Bina köşesi / bina / bitki / su köşesi / Crawler | 366.279 / 2.645 / 22.163 / 212.814 / 2 | aynı |
| En uzun görev (çoğu yazılım çizimi) | 5,9 sn | 4,8 sn |

Görüntü iki sürümde aynı. Sınama: `test_padground.js`.

- `fetchOsm`, `polygonsFromLayer` ile aynı sonucu verir.
- `buildingArrays` belirlenimci.
- Bitki paketleme gidiş-dönüşü.
- İş parçacığı sözleşmesi.

**Ek 12: uydu aile modelleri: uzak sürüm ve yalnız görünen uydulara model.** Canlı Gökyüzü'nde kameraya en yakın 1.500 uydu, ailesinin 3B modeliyle (`uydu3b/ornek.js`, `models/fam/*.glb`, 72–380 üçgen) çizilir; uzaktakiler ekranda 13 piksel kalacak kadar büyütülür. Dünya görünümünde (36.000 km) bu modeller ~370 bin üçgen ediyordu: sahnedeki üçgenlerin ~%75'i. Modeller kapatılınca kare hızı 1,3'ten 3,0'a çıkıyordu. Ayrıca seçim yalnız uzaklığa göreydi: bir uyduyu 60 km'den izlerken 1.500 modelin yalnız %2–20'si ekrandaydı, önümüzdeki uydular nokta kalıyordu.

Düzeltme: `uydu3b/ornek.js`.

- **Uzak sürüm (`farGeometry`):** modeller yüklenirken aile başına üretilir; model kutu, silindir/çanak ve ince panel kaburgalarından oluşur (`tools/uydu_aileleri.py`).
  - Her boyutu modelin %4'ünden küçük parça atılır.
  - Kutu olduğu gibi kalır.
  - Silindir ve çanak kendi kutusuna iner.
  - Kaburga, oturduğu panel yüzünün rengine alan oranında karışır. Açık renkli kaburgalar uzaktan panele açık bir ton veriyor; atılınca paneller koyulaşıyordu, ayrı çizilince kazanç yarıya iniyordu.
  - Toplam 2.612 → 728 üçgen (aile başına 48–84). Cubesat'ta kazanç az, asıl model kalır.
  - İki sürüm aynı malzemeyi ve aynı renk özniteliği boyunu kullanır: ek gölgelendirici programı yok.
- **Hangi sürüm:** PX'e büyütülen uydu (gerçek boyutu 13 pikselden küçük) uzak sürümle, daha büyük görünen asıl modelle çizilir.
- **Seçim (`seen`):** model, uzaklıktan önce görüş alanı (ekrandaki model boyu kadar payla) ve Dünya'nın örtmesi denetlenerek yalnız görünen uydulara verilir.
  - Nokta gizleme uzaklığı (`hideRadius`) görünen uydulara göre çıkar; görünmeyen uydunun noktası zaten ekranda değil.
  - Gerçek (NASA) modeli olan yakın uydular ekran dışındayken de `realNear`'a girer: dönünce yüklenmiş olur.

Ölçüm: tarayıcıda (yazılımla çizim), main ile yan yana.

| | Önce | Sonra |
|---|---|---|
| Dünya görünümü: model üçgeni / sahne üçgeni | 364.488 / 498.514 | **80.304 / 214.330** |
| Dünya görünümü: kare/sn | 1,17 | **1,84** |
| Dünya görünümü: ekrandaki model | 1.338 / 1.500 | 1.500 / 1.500 |
| Tiangong takibi (60 km): model üçgeni | 352.868 | **18.688** |
| Tiangong takibi: ekrandaki model / nokta gizleme | 126 / 1.500 · 3.891 km | **353 / 363 · 60.000 km** |

Aynı karede (saat durdurulmuş) uzak sürüm ile asıl model karşılaştırıldı: ortalama parlaklık %3 içinde, 400×400 kesitte belirgin fark gösteren piksel %0,3. Fark panellerde: asıl modelde piksel altı kaburgalar seyrek kırık çizgiler (titreşen desen) çiziyor, uzak sürümde panel düz ve ortalama tonunda.

Sınama: `test_satinstancer.js`.

- Her ailenin uzak sürümü kaynağın kutusu içinde, boyu ve öznitelikleri korunur.
- Yapay modelde kutu kalır, kaburga ve küçük parça düşer, silindir kutuya iner, kaburganın rengi yalnız oturduğu yüze alan oranında karışır.
- `seen`: görüş alanı, kenar payı, Dünya'nın arkası, ufkun hemen üstü ve altı.
- `update`: yalnız görünen uydular model alır; 30.000 km'dekiler uzak, yakındaki asıl modelle; nokta gizleme uzaklığı doğru.

**Ek 13: Dünya, atmosfer ve Ay kürelerine kaba ayrıntı düzeyleri.** Bu üç küre ekranda kaç piksel görünürse görünsün en az 256×128 ağla (65.536'şar üçgen) çiziliyordu. Saptırma ve Lagrange görünümlerinde küreler 0–4 pikseldi; üçü çizdirilmeyince kare hızı 3,5 → 8,8 (Saptırma) ve 3,4 → 11,8 (Lagrange) çıkıyordu.

Düzeltme: `scene.js`, `gezegen3b/kure.js` (`pickLod`), `tools/ay_lod.py`.

- **Düzeyler:** `EARTH_SEG` 1024×512 ve 256×128'e ek olarak 64×32 (4.096 üçgen) ve 32×16 (1.024 üçgen).
- **Seçim:** aynı ölçüt, ekrandaki en kötü kiriş hatası ≤ 0,2 piksel (kalmak için 0,3; histerezis). Gezegenlerin ayrıntı düzeyiyle aynı. `pickLod` eşiğin altında kalan en kaba düzeyi seçer.
- **Atmosfer:** artık ayrıntı düzeyi var. En ince düzeyi 256×128 (içeriden ve yakından); kaba düzeyleri Dünya ızgarasının uv ve dizinini paylaşır.
- **Ay:** kabartma payı düzey başına. `tools/ay_lod.py` hücre içi en büyük yükseklik farkını üç hücre boyunda ölçer: 4×4 hücrede 8,93 km, 16×16'da 12,39 km, 32×32'de 14,20 km. `MOON_RELIEF` = 9,5 / 13 / 15 km; araç, sabit ölçülenden küçükse hata verir.

Ölçüm: tarayıcıda (yazılımla çizim), main ile yan yana.

| | Önce: sahne üçgeni · kare/sn | Sonra: sahne üçgeni · kare/sn |
|---|---|---|
| Saptırma paneli | 210.826 · 4,89 | **18.634 · 8,94** |
| Lagrange paneli | 199.042 · 3,33 | **6.850 · 11,7** |
| Deney merkezi, Ay görevi, Canlı Gökyüzü (Dünya büyük) | değişmedi | değişmedi |

Aynı karede (saat durdurulmuş) kaba düzey ile eski 256×128 karşılaştırıldı. Saptırma, Lagrange ve Canlı Gökyüzü sistem görünümünde, üç küre de 32×16 iken, en büyük piksel farkı 0.

Sınama: `test_kurelod.js`.

- `pickLod`: eşik, histerezis, sonsuz/NaN hata.
- Kiriş hatası formülü gerçek ağda üst sınır (32×16, 64×32, 256×128).
- Sahne sözleşmesi ve Ay kabartma payları.
- Örnek uzaklıklarda seçilen düzey.

Kalan bir gözlem: Canlı Gökyüzü'nün Ay görünümünde (9.000 km) Ay 1024×512 ağda (~1 milyon üçgen) çiziliyor. Bu ölçütün sonucu: 256×128'in en kötü hatası kabartma payı (9,5 km) yüzünden ~2 piksel. Payı hücre başına (yerel) hesaplamak bunu düşürebilir.

**Ek 14: ince küre ağında yalnız görülebilen yamalar.** Dünya ve Ay'ın ince ağında (1024×512, ~1 milyon üçgen) "ufuk bandı" yalnız enlem satırlarını kırpıyordu (tek `setDrawRange`). Ay'a ya da Dünya'ya ekvatordan bakınca görülebilen başlık bütün enlemleri kapsıyor, ağın tamamı çiziliyordu. Kameranın arkasındaki yarı da buna dahildi: Ay'a 9.000 km'den bakınca 1.000.322 üçgen.

Düzeltme: `gezegen3b/bodyband.js`, `gezegen3b/kure.js`, `scene.js`, `surfaceview.js`.

- **Dizin sırası:** ince ağın dizini 32 satır × 32 sütunluk yamalar halinde sıralanır (`patchIndex`; 16 × 32 = 512 yama). Üçgenler aynı, yalnız sırası farklı.
- **Yama tablosu (`patchTable`):** her yamanın dizindeki aralığı ve birim yön konisi (merkez, köşelerin en büyük açısı). Ay, Dünya'nın dizinini ve tablosunu paylaşır.
- **Seçim (`patchRanges`):** her karede, konisi kameranın altındaki noktaya ψ + yarıçap açısından uzak olan yama atlanır. ψ önceki ufuk bandıyla aynı sınır (kabartma dahil). Dizinde art arda gelen görünür yamalar tek aralıkta birleşir.
- **Çizim:** aralıklar `geometry.groups` olarak verilir; her biri bir çizim çağrısı. three.js grupları yalnız malzeme dizisiyle çizdiği için Dünya ve Ay'ın malzemesi tek elemanlı dizi; kaba düzeyler tek grup.
- Önceki `bandRange` kaldırıldı.

Ölçüm: tarayıcıda (yazılımla çizim), main ile yan yana.

| | Önce: üçgen · kare/sn | Sonra: üçgen · kare/sn |
|---|---|---|
| Canlı Gökyüzü, Ay 9.000 km | 1.000.322 · 1,17 | **584.322 · 1,35** |
| Canlı Gökyüzü, Ay 3.000 km | 759.986 · 1,53 | **290.514 · 1,97** |
| Canlı Gökyüzü, Dünya 9.000 km | 625.850 · 1,19 | **287.034 · 1,34** |
| Deney merkezi (Dünya, 184 km) | 246.904 · 1,15 | **99.840 · 1,22** (burada maliyetin çoğu piksel gölgelendiricisinde) |

Çizim çağrıları 8–39'dan 23–48'e çıktı. Aynı karede (saat durdurulmuş) yamalı ağ ile tam ağ karşılaştırıldı: dört görünümde de, arayüz panelleri dışında, piksel farkı 0.

Sınama: `test_bodyband.js`.

- Yama dizini, satır sıralı ağın 1.046.528 üçgeninin aynısı; her yamanın üçgenleri kendi hücrelerinde.
- Rastgele 3.000 kamera konumunda (kabartma kabuğunun içi dahil) kameradan görülebilen ~20.000 yüzey noktasının hepsi çizilen yamalarda.
- Ay'a ekvatordan 9.000 km: ağın %59'u (16 çağrı); 185 km park yörüngesinde Dünya: %2,3 (4 çağrı).
- `test_kurelod.js`: yama paylaşımı ve sahne sözleşmesi.

**Ek 15: kalkış sahnesinin bitkileri: görüş alanı ve uzak biçim.** Rampa çevresindeki 22.163 bitki üç örneklenmiş ağla, hepsi tam biçimde çiziliyordu:
- yapraklı ağaç 4.464 × 130 üçgen;
- iğne yapraklı 3.699 × 34 üçgen;
- çalı 14.000 × 40 üçgen.

Toplam ~1,27 milyon üçgen, sahnenin (1,61 milyon) %79'u. Örneklenmiş ağ örnek başına görüş alanı denetimi yapmaz. Geri sayımdaki helikopter çekimi 2,7 km'den 4,5°'lik bir tele objektif; bitkilerin çoğu kadraj dışındayken yine de işleniyordu. Geniş kamerada ise uzaktaki bitkiler 1–5 piksel boyunda.

Düzeltme: `kalkis3b/doga.js`, `kalkis3b/kalkis.js`.

- **Kümeler (`splitByPx`):** her bitki üç kümeden birine girer. Görüş alanı dışı (çizilmez); ekranda 8 pikselden (`FAR_PX`) kısa (uzak biçim); öbürleri tam biçim.
  - Görüş alanı denetimi payla yapılır: taç yarıçapı (0,8 boy) + 5 m yer değiştirme + görüş açısının %10'u (en az 0,01 rad) dönme. Kadraj kenarında bitki kaybolmaz.
  - Yeniden dağıtım yalnız kamera 5 m'den çok yer değiştirince, payın yarısından çok dönünce ya da görüş açısı/çözünürlük %2'den çok değişince yapılır. Kümesi değişen bitki yoksa ekran kartına yükleme yok. 22.000 bitki için ortanca 0,6 ms, en çok 4,1 ms.
- **Uzak biçimler (`farTreeGeo`):** iğne yapraklıda dört yüzlü piramit (4 üçgen); yapraklı ağaç ve çalıda tek yirmiyüzlü yumru (20 üçgen). Yandan görünen alan ve gölge tonu (altı koyu, üstü açık) tam biçime göre ayarlı.
  - İlk denemede sekizyüzlü (8 üçgen) kullanıldı. Aynı karede karşılaştırınca uzak çalılar köşeli baklava gibi göründü; yirmiyüzlüye geçildi.
- Her tür iki örneklenmiş ağ (yakın + uzak), aynı malzeme; ek gölgelendirici programı yok.

Ölçüm: tarayıcıda (yazılımla çizim), main ile yan yana.

| | Önce: üçgen · kare/sn | Sonra: üçgen · kare/sn |
|---|---|---|
| Geri sayım (tele helikopter, 4,5°) | 1.607.599 · 0,46 | **472.743 · 0,52** |
| Kalkış, rampa kamerası (46°) | 1.610.277 · 0,62 | **517.903 · 0,87** |

Geri sayımdaki kazanç az, çünkü bu çekimde maliyetin çoğu zeminin piksel gölgelendiricisinde.

Görüntü, aynı JS adımında iki kez çizilerek karşılaştırıldı (iki çizim arası fark 0):
- Görüş alanı kırpmanın etkisi 0 piksel.
- Uzak biçimin etkisi: 1.024.000 pikselin %0,9'u 24 düzeyden fazla farklı. Fark uzak çalılarda; iki yumru yerine tek yumru.

Yer izleme ve sonraki tele çekimler gökyüzüne baktığı için bitki çizilmiyor.

Sınama: `test_bitkilod.js`.

- Uzak biçimler: üçgen sayısı, dışa bakan yüzler, boy, öznitelikler.
- `splitByPx`: boy eşiği, görüş alanı dışı ve payları, değişmeyince 0.
- `OsmNature`: kurulum ve lod; geniş ve tele kamerada kümeler; ağlara doğru yazım; kamera kıpırdamazsa yeniden dağıtılmaz.

## 20. Aralık 2026: Cloudflare Pages üzerinde ölçüm; uydu döngüsü ve ilk açılışın indirme sırası

**Yöntem.** Teslim süreleri canlı adresten (`ls19.pages.dev`, HTTP/2, ABD'deki ölçüm makinesi). Açılış, yayın paketinin aynısını veren yerel HTTP/2 sunucusundan (`_headers` kuralları, brotli, ETag), Chromium'da ağ kısıtlamasıyla:
"4G" 20 Mbit/s ve 60 ms, "yavaş" 5 Mbit/s ve 150 ms. Çizim yazılımla (SwiftShader) yapılır: "hazır" sürelerinin ~2–3 sn'si bu yüzdendir ve gerçek ekran kartında kısadır. Kare hızı burada ölçülemez; JavaScript süreleri ölçülebilir.

### 20.1 Cloudflare darboğaz değil

| | Canlı ölçüm |
|---|---|
| 170 JS modülünün tamamı, tek bağlantı | 0,23–0,43 sn |
| `/api/gp` (16.957 uydu, 1,3 MB aktarım) | 0,45–0,56 sn |
| `/api/asteroids` neo · mb | 0,23–0,42 · 0,19–0,26 sn |
| Sentry, fırlatmalar, sürüm | 0,10–0,17 sn |

- Yeniden ziyarette aktarım ~0,01 MB: her şey tarayıcı önbelleğinden, modüller yalnız ETag ile doğrulanır.
- **Modülleri paketlemek kazandırmaz (ölçüldü, yapılmadı):** 170 ayrı dosya 826 kB, esbuild paketi 873 kB (brotli).
- 6,5 MB'lık tam bulut dokusu yalnız NASA GIBS'e ulaşılamayınca iner (§5.1); bu ortamda ulaşılamadığı için ölçümlerde görünür.

### 20.2 Bulunan darboğazlar ve düzeltmeler

| Bulgu | Düzeltme |
|---|---|
| `SatInstancer.update` ~17.000 uyduyu her karede gezer: Canlı Gökyüzü'nde kare başına JS'in yarısından çoğu (§8 ve §19'daki "küçük" değerlendirmesi, uydu listesi ve modeller tam yüklüyken geçerli değil) | `Math.hypot` yerine karekök, uzaklık elemesi önce; en yakın 1.500 için tam sıralama yerine hızlı seçim; örnek matrisi kuaterniyona uğramadan doğrudan diziye |
| İlk görüntü `earth_clouds_lo.webp`'yi (1,8 MB; beklenen ~5 MB'ın üçte birinden çoğu) bekliyordu | `laterKeys`: doku sahne kurulunca iner, gelince ~1 sn'de belirir (`cloudOn`). Sinematik ve zamanda ileri açılışlarda eskisi gibi baştan |
| Uydu listesi asteroit kümeleri ve tam çözünürlüklü dokularla aynı anda iniyordu, yavaş ağda en sona kalıyordu | `Updater` (`once`, `geri`): önce uydu listesi, sonra asteroitler. `World.netTurn`: büyük dokular ve modeller örtü kalkıp uydu listesi inince. Takılmaya karşı üst sınır 15 sn |

| Ölçüt | Önce | Sonra |
|---|---|---|
| `SatInstancer.update`, 16.957 gerçek uydu, 1.500 model (Node) | 5,5 ms | **1,9 ms** |
| Canlı Gökyüzü, kare başına JS (tarayıcı, medyan · p95) | 10,2 · 21,4 ms | **5,5 · 9,3 ms** |
| Yavaş ağ, ilk ziyaret: ekran hazır | 12,9 sn | **10,5 sn** |
| Yavaş ağ, ilk ziyaret: uydular | 30,3 sn | **14,2 sn** |
| 4G, ilk ziyaret (2 ölçüm): ekran hazır | 5,8–6,1 sn | 5,6–5,7 sn |
| 4G, ilk ziyaret (2 ölçüm): uydular | 11,3–11,6 sn | **8,2–8,3 sn** |

Bedeli: 4G'de asteroitler ~2 sn sonra gelir (10,6–11,1 → 12,5–12,7 sn; yavaş ağda fark yok) ve bulutlar ekran hazır olduktan ~1,5–2 sn sonra belirir. Son görüntü aynıdır.

Uydu döngüsünün eski ve yeni sürümü 60 kamera görünümünde karşılaştırıldı: 1,1 milyon matris elemanının hepsi aynı. Sınama: `test_satinstancer.js`, `test_texplan.js`, `test_yenileme.js`.

### 20.3 Kalanlar

- Uydu listesinin çözülmesi ve Dünya–Ay ağlarının üretimi ana iş parçacığındaydı: §21'de taşındı.
- Gerçek ekran kartında kare hızı ölçülmedi: `?olcum=1` göstergesiyle kullanıcı cihazından alınmalı.

## 21. Aralık 2026: telefonda açılış takılmaları; veri çözme ve küre ağları iş parçacığında

**Yöntem.** Yayın paketi yerel HTTP/2 sunucusundan, Chromium'da telefon taklidi (390×760, işlemci 4 kat yavaş). Çizim ve doku yükleme çağrıları boşa bağlandı: yazılımsal ekran kartı ölçümü bozmasın, kalan süre JavaScript'in olsun.
"Takılma": 50 ms'yi aşan görevlerin aşan kısmının toplamı. Gerçek telefon ölçümü değildir.

| Canlı Gökyüzü ile açılış (3'er ölçüm, en az – en çok) | Önce | Sonra |
|---|---|---|
| Asteroitler gelene kadar toplam takılma | 3.027–3.206 ms | **1.987–2.191 ms** |
| Ekran hazır olmadan en uzun takılma | 986–1.186 ms | **507–637 ms** |
| Ekran hazır | 3,2–3,4 sn | **2,8–2,9 sn** |
| Uydular | 5,1–5,4 sn | **4,1–4,6 sn** |
| Asteroitler | 7,1–7,3 sn | **5,6–5,9 sn** |

| İş | Önce | Sonra |
|---|---|---|
| Uydu listesi (7 MB) ve SupGP (~6 MB) | ana iş parçacığında çözülür, doğrulanır, birleştirilir; 17 bin nesne iki kez iş parçacığına kopyalanır | `satveri.js` (iş parçacığı) indirir ve birleştirir; ana tarafa sütunlu tablo gelir (`OmmTablo`), kayıt istenince kurulur |
| Asteroit kümeleri (9 MB) ve taşınmış öğeler (1,4 MB) | ana iş parçacığında çözülür ve birleştirilir | `astveri.js` (iş parçacığı); ana taraftaki kurulum 91 → 13 ms (Node, masaüstü) |
| Dünya ve Ay'ın 1024×512 ağları | sahne kurulurken | `kurework.js`: dokular inerken. İş parçacığı yoksa ya da 4 sn'de yetişmezse sahne eskisi gibi kendisi kurar |
| Gezegen küreleri | her biri kendi doku koordinatı ve dizinini üretir | Dünya'nın 256×128 ızgarasını paylaşır |

- Takip listesinin geçişleri artık yalnız liste kurulunca hesaplanır (yükleme başına 4 yerine 2 kez).
- İş parçacığı kurulamazsa yükleme hata verip biter; CelesTrak'a doğrudan istek gitmez (`iscisoru.js`). İstek sayısı ve sırası, önbellek ve CelesTrak kuralları değişmedi.

Gerçek veriyle eski ve yeni yol karşılaştırıldı: 16.957 uydu kaydı (12.427'si operatör verisi) ve 55.991 asteroitin bütün sütunları birebir, küre ağları bit bit aynı. Sınama: `test_satveri.js`, `test_astveri.js`, `test_kurelod.js`.

**Kalan takılmalar** tek bir işe ait değil: görev kurulumu ve ilk efemeris adımları, ortam ışığı (`makeSpaceEnv`), gölgelendirici bağlama ve model birleştirme.

## 22. Aralık 2026: ilk karedeki yeniden derleme ve yüksek çözünürlüklü dokuların donması

**Nokta ışığı sayısı.** Three.js program anahtarı görünür nokta ışığı sayısını taşır. Açılışta araç gizliyken sayı 1'den 0'a düşüyor, önceden derlenen programlar kullanılmıyor ve ilk karede yeniden derleniyordu. `World.isikDengele`: görünen nokta ışığı yoksa parlaklığı sıfır yedek ışık sayılır; sayı hep 1, görüntü aynı.

**Açılıştan ~17 sn sonraki donma.** Yazılımsal çizimle (SwiftShader, başsız Chromium, 700 ms'yi aşan ana iş parçacığı boşlukları) ölçüldü.

| Deneme | Hazırdan sonraki donmalar |
|---|---|
| Eski hâl | 18,2. sn'de tek parça **2,0 sn** |
| Yüksek çözünürlüklü gündüz, gece ve yıldız dosyaları engellenmiş | yok |
| Yalnız bulut dosyası engellenmiş | sürüyor |
| Her doku ayrı karede devreye girer (2 ölçüm) | üç ayrı, **0,82–0,87 sn** ve **0,82–1,11 sn** |

- O anda JavaScript'in payı ~5 ms. Tarayıcı izi, beklemenin ekran kartı sürecinde olduğunu gösteriyor: üç doku aynı karede devreye giriyor, ilk çizim üçünün aktarımını birden bekliyordu.
- `temel3b/doku.js` `loadTextures({ hazir })`: her doku ekran kartına geçince haber verir, iki kare bekler, sonrakine geçer. `scene.js` `texGetir` tam çözünürlükte dokuları böyle uygular. İndirme sırası ve dosyalar değişmedi.
- Toplam bekleme azalmadı, bölündü. Yazılımsal çizim sıkıştırılmış dokuyu işlemcide açar; gerçek ekran kartının süresi **ölçülmedi**, cihazda bakılmalı.

## 23. Aralık 2026: ısınma ve kasma; boşta duran sayfanın yükü

**Yöntem.** Gerçek veriyle (16.935 uydu, 55.991 asteroit, tarihleri bugüne kaydırıldı) başsız Chromium, 1280×800, 60 Hz. Çizim çağrıları boşa bağlandı; her iş parçacığının işlemci süresi `/proc`'tan okundu.
Ekran kartının yükü burada ölçülemez; onu saniyedeki kare sayısı temsil eder: aynı görüntüde ekran kartı işi kare sayısıyla doğru orantılıdır.

**Bulgu.** Kare başına JavaScript 1,2–1,4 ms (Canlı Gökyüzü'nde 3,7 ms) idi: işlemci darboğaz değildi. Isıtan, hiçbir şey hareket etmezken de ekranın kendi hızında (120 Hz ekranda saniyede 120) tam ekran çizmekti. Duraklatılmış fizik iş parçacığı da saniyede 60 durum iletisi gönderiyor, ana sayfada, Canlı Gökyüzü'nde ve gizli sekmede bile iki iş parçacığını uyandırıyordu.

| Durum | Kare/sn, önce → sonra | İşlemci (bir çekirdeğin %'si), önce → sonra |
|---|---|---|
| Laboratuvar ana sayfası | 46 → **15** | 29 → **13** |
| Ay görevi, başlamadı | 36–49 → **13** | 27–29 → **12** |
| Ay görevi, duraklatıldı | 34–38 → **12** | 24–30 → **12** |
| Ay görevi, uçuyor | 35–37 → 37 | 27–39 → 38 (değişmedi) |
| Canlı Gökyüzü, gerçek hız | 36 → **15** | 43 → **26** |
| Canlı Gökyüzü, ×1000 | 36 → 35 | 68 → **52** |
| Güneş sistemi görünümü | 37 → **12** | 29 → **13** |
| Asteroit saptırma, boşta | 47 → **14** | 33 → **13** |

(Önceki sayılar bu ortamda 60'ın altında: yazılımsal sunum. Gerçek 60 Hz ekranda önce 60, 120 Hz ekranda 120'ydi.)

| Değişiklik | Nerede |
|---|---|
| **Çizim hızı planı.** Hareketli sahne 60, yavaş sahne 30, durağan sahne 15 kare/sn; kullanıcı dokununca aynı karede ekranın kendi hızına çıkar, 1,5 sn sonra geri iner. Çözünürlük, doku ve hesap değişmez. Film, kalkış, açılış, yüzey parçalarının akışı ve video dışa aktarımı seyreltilmez | `karehizi.js`, `app.js` `kareHali` |
| **Duraklatılmış fizik saati** saniyede 60 yerine 2; komuttan sonra durum beklemeden bildirilir | `worker.js` `saat`, `komutSonrasi` |
| **Uydu konumları** gerçek hızda saniyede bir yerine 5 sn'de bir; **asteroitler** 30 sn yerine bir saatte bir (benzetim zamanı). Hesap anı aralığın ortası | `temel3b/konumplani.js` |
| **Monte Carlo** çekirdeklerin en çok yarısını kullanır (4 çekirdekte 3 yerine 2 iş parçacığı; 8 çekirdekte yine 4). 4 çekirdekte deneme ~1,5 kat uzar | `aymc.js` |
| Uydu modelleri peş peşe değil ayrı görevlerde hazırlanır; roket ve "uydum" önizlemeleri kendi kendine dönerken 30 kare/sn | `uydu3b/ornek.js`, `arac3b/roketkutusu.js`, `usersatui.js` |

**Doğruluk.** İki hesap arasında konum hız ve yerçekimiyle (2. derece) ilerletilir. 4.234 gerçek uyduda SGP4'e göre hata: 1 sn'de en çok 0,8 m, 2,5 sn'de ortanca 0,1 m ve en çok 2,3 m (GP verisinin kendi doğruluğu ~1 km; seçili ve yakındaki uydular zaten her karede tam hesaplanır). ×1000 hızda en uzun ilerletme ~170 sn'den ~90 sn'ye indi: 150 sn'de hata 6 km, 75 sn'de 0,8 km.

**Veri inerken.** İndirme, çözme ve birleştirme zaten iş parçacıklarında (§21). İşlemci 4 kat yavaşlatıldığında Canlı Gökyüzü'ne girişte en uzun ana iş parçacığı görevi 207 ms (asteroit dizinlerinin kurulumu), Ay görevini başlatırken 317 ms (ilk çizim).

Kalan: gerçek ekran kartında sıcaklık ve güç ölçülmedi. `?olcum=1` göstergesi artık planın hâlini de yazar (ör. "dingin 1/4").

## 24. Aralık 2026: 3B gösterimde tek kaynak

3B katmanlar farklı zamanlarda yazıldığı için aynı iş birkaç dosyada ayrı ayrı duruyordu. Birleştirilenler:

| Ortak iş | Tek yeri | Önceki yerleri |
|---|---|---|
| Nokta bulutu: gölgelendirici, konumların istenmesi ve ilerletilmesi, fareyle seçim, seçili cismin halkası, etiketi, çizgisi | `temel3b/nokta.js` | `satlayer.js`, `asteroids.js` |
| Halka işareti ve HTML etiketi | `temel3b/isaret.js` | `scene.js`, `satlayer.js`, `asteroids.js`, `tracker.js` |
| glTF yükleyici (indir + malzeme ayarı) | `temel3b/model.js` `modelci`, `modelIndir` (§29) | altı dosya |
| Ay yükseklik haritasını okuyan GLSL | `gezegen3b/bodyshaders.js` `GLSL_YUKSEKLIK` | köşe ve parça gölgelendiricisinde ayrı kopya |
| Brifinglerin rampa bakışı | `rampabakis.js` | `brifing.js`, `brifsaptirma.js` |

Hiçbir yerden çağrılmayan on işlev silindi. Yeni bir nokta katmanı (ör. enkaz) `NoktaBulutu`'ndan türetilir; yalnız kendi boy ve görünürlük kuralını yazar.

**Görüntü denetimi.** Eski ve yeni sürüm aynı anda, aynı veriyle çizildi; 11 sahne piksel piksel karşılaştırıldı: altı gök sahnesi (Dünya, seçili ISS, yakın, Güneş sistemi, Eros, yerden bakış)
ile Ay, yakın Ay, araç, kalkış ve rampa brifingi. Fark 256 basamaklı renkte en çok 1; denenen 260 ekran noktasında tıklanan uydu ve asteroit aynı. Brifingin kamera geçişi zamana bağlıdır: eski sürüm kendi iki çekiminde de ayrışır,
aynı ana denk gelen çekimlerde fark sıfırdır.

## 25. Aralık 2026: yedi ayrı incelemenin bulguları

3B kodu yedi salt okur incelemeye bölündü (kalkış ve rampa, laboratuvar ve film, sahne çekirdeği, yüzey, gök katmanları, dosyalar arası ilişki, ölü kod); her bulgu düzeltilmeden önce kodda doğrulandı.

**Kasma ve bellek**

| Sorun | Düzeltme | Nerede |
|---|---|---|
| Uzaklaşınca ince yüzey dokuları bellekte kalıyordu (hesapla Dünya'da ~336 MB'a, Ay'da ~160 MB'a dek) | Uzak katman hemen gizlenir, uzakta kalırsa dokularını bırakır; yaklaşınca tarayıcı önbelleğinden döner | `yuzey3b/karo.js` `update`, `setEnabled` |
| Film kapandıktan sonra ara hedefler duruyordu (1000 × 640'ta 48 MB; ekran büyüdükçe artar) | Kapanınca 0, açılınca tam boy | `scene.js` `resize` |
| Canlı Gökyüzü açıkken uçan görev saniyede 66 kez hesaplanıyordu | 17 kez; görev aynı hızda ilerler, dönünce yine tam hız | `worker.js` `arka` |
| Roket kartı sahneyi örterken arkadaki sahne tam hızda çiziliyordu | Arkadaki sahne durağan sayılır | `karehizi.js`, `app.js` |
| Film kamerası 30 ms'lik basamaklarla ilerliyordu | Denetim adımları arasındaki süre eklenir (video dışa aktarımında da) | `cinema.js` `pose` |
| Uydu modellerinin dönüşüm tamponu her karede bütünüyle yollanıyordu | Yalnız çizilen bölüm | `uydu3b/ornek.js` |
| "Uydum" önizlemesi kesirli ekran yoğunluğunda her karede tuvalini yeniden kuruyordu | Boyut yalnız değişince | `usersatui.js` |
| Görünmeyen asteroit yörüngesi, Ay yolu, kütle merkezi yolları ve değişmeyen saptırma yolları her karede hesaplanıyordu | Yalnız görünürken ya da değişince | `asteroids.js`, `scene.js`, `skyview.js`, `deflectui.js`, `satlayer.js` |

**Tek kaynak**

| Ortak iş | Tek yeri | Önceki yerleri |
|---|---|---|
| Sahne çizgisi kurma ve yazma | `temel3b/cizgi.js` | dokuz dosya |
| Harita karosu indirme ve önbellek sınırı | `karobellek.js` | `yuzey3b/karo.js`, `kalkis3b/zemin.js` |
| Yoksa ana iş parçacığına düşen iş parçacığı | `iscisoru.js` `yedekliIsci` | `kalkis3b/zemin.js`, `kalkis3b/bina.js` |
| Ay görevinin nesnelerini gizleme | `scene.js` `gorevGizle` | `app.js`, `scene.js`, `skyview.js` |

Hiç çağrılmayan işlevler, okunmayan alanlar, beslenip kullanılmayan gölgelendirici değişkenleri ve karşılığı olmayan stiller silindi.

**Görüntü denetimi.** §24'teki yöntemle 21 sahne: çizgi ağırlıklı on sahne eklendi (Ay uyduları, kütle merkezi, yer izi, saptırma yolları, Lagrange, brifingler, Dünya–Ay görünümü, görev izi). İki fark var: Ay uydularının izi 45 sn'lik
sabit noktalardan çizilir (aynı eğri, kenarda birkaç yüz piksel); yüzey sunucusuna erişilemediğinde çıkan uyarı, yüzey ayrıntısı gerekmeyen uzaklıkta artık görünmez.

**Bilerek birleştirilmeyenler.** Farklı yerçekimi sabitleri ve yarıçaplar; sıcak döngülerdeki konum ilerletme; gezegen yörüngelerinin işlemcide çift duyarlıkla çıkarılması; güvenlik için ayrı duran kullanıcı modeli yükleyicisi.

**Google 3B katmanı silindi.** Herkese açık sitede hiç açılmıyordu (`G3D_ENABLED = false`): `google3d.js`, `g3dpanel.js`, ayar paneli, 3d-tiles-renderer ile Draco kütüphaneleri, `LS19_GOOGLE_3D_KEY` ve yalnız onun için duran `/api/yapilandirma` ucu kaldırıldı. Kalkış sahnesi eski sürümle aynı (0 piksel fark; açık harita sunucuları bu denemede kapalıydı).

## 26. Aralık 2026: uydu ve asteroit verisinin, 3B modellerin yolu

Altı ayrı inceleme: uydu verisi, asteroit verisi, uydu modelleri, asteroit şekilleri, sunucu uçları, dosyalar arası yineleme. Her bulgu kodda doğrulandıktan sonra ele alındı.

**İndirme ve bellek**

| Sorun | Düzeltme | Nerede |
|---|---|---|
| Asteroit saptırma ve Lagrange deneyleri, çizmedikleri 16.935 uyduyu indirip hesaplıyordu | Uydular ilk gerektiğinde (Çarpma riski, Canlı Gökyüzü) iner. Deney açılışında 24 yerine 4 istek | `app.js` `uyduYukle`, `updater.js` `ekle` |
| Yenilemede uydu listesi iki kez kuruluyordu (önce toplu liste, sonra operatör verisiyle) | Bir kez kurulur; ekranda uydu varken operatör verisi en çok 20 sn beklenir | `satlayer.js` `load` |
| Asteroit şekil dizinleri açılışta, seçilen her asteroidin şekli de uzaktayken iniyordu | Dizinler ilk seçimde; şekil ancak yaklaşınca. Başka asteroit seçilince eskisi bellekten atılır | `asteroids.js` |
| Bir kez inen uydu modeli sayfa kapanana dek bellekteydi | Uydular bir dakika çizilmezse bırakılır | `uydu3b/yakin.js` `hideAll` |
| Gizli sekmede 10 dakikada bir sürüm soruluyordu | Yalnız geçiş bildirimi açıksa sorulur | `updater.js` |
| Bazı indirmelerin süre sınırı yoktu: takılan istek katmanı bekletiyordu | Hepsi `indir` üzerinden, süreli | `veriindir.js` |

**Tek kaynak**

| Ortak iş | Tek yeri | Önceki yerleri |
|---|---|---|
| Süreli indirme, vekil hata metni, gzip açma | `veriindir.js` | altı dosya |
| CelesTrak'tan doğrudan indirme (2 saat sınırı, geri çekilme) | `satlayer.js` `celestrak` | iki işlev |
| Modeli bellekten bırakma | `temel3b/model.js` `modelBirak` | beş dosya |
| Asteroide güneşli yandan bakış | `asteroids.js` `gunesliBakis` | üç dosya |
| Uydunun ICRF konumu | `satlayer.js` `icrfOf` | üç işlev |
| Vekilde yukarı akış isteği, kenar önbelleği, yanıt başlıkları | `deploy/cloudflare/src/kaynak.js`, `onbellek.js`, `yanit.js` | uç başına ayrı |
| Uydu modeli dönüşümü | `tools/model/cevir.mjs` | `uydu_modelleri.mjs`, `model/uydu.mjs` (eski kopyada eksik dokular griye dönüyor, güneş hücreleri siliniyordu) |

**Bulunan hatalar**

- Küçük asteroitlerde (Bennu, Apophis) "Kamerayla izle" kamerayı 30 km'de tutuyordu, cisim nokta kalıyordu: artık yarıçapın 8 katına yaklaşır.
- Asteroitler kendi eksenlerinde dönerken eksen de yalpalıyordu: dönme sırası düzeltildi (`XZY`).
- YAMAL haberleşme uyduları adı benzediği için küçük uydu (YAM) modeliyle çiziliyordu.
- Yarım gelen Horizons tablosu yerel sunucuda 12 saat önbellekte kalıyordu: artık hata sayılır (bulutla aynı).
- 10 m'den küçük cisimlerin boyu sıfıra yuvarlanıyordu; 9,96×10¹⁰ gibi sayılar "10,0×10¹⁰" yazılıyordu.

Canlı Gökyüzü saatinin duraklatma, hızlandırma ve kaydırma kodu silindi: arayüzde karşılığı yoktu, saat her zaman gerçek zamandır.

**Görüntü denetimi.** Eski ve yeni sürüm aynı veriyle çizildi: Dünya, ISS, yakın görünüm, Güneş sistemi, uzaktan Eros ve yerden bakış sahneleri piksel piksel aynı; denenen 260 ekran noktasında tıklanan cisim aynı.
Yalnız yakından bakılan asteroitler değişti (dönme ve izleme uzaklığı düzeltmesi). Model dönüşümü altı uyduda, iki ayrı üçgen sınırıyla eski betikle bayt bayt aynı dosyayı üretir.

**Bilerek birleştirilmeyenler.** Farklı kaynaklı yerçekimi sabitleri ve yarıçaplar, sıcak döngüdeki konum ilerletme kopyaları, kullanıcının yüklediği modelin ayrı yükleyicisi (güvenlik), kaynakların istek sınırları.

## 27. Aralık 2026: Canlı Gökyüzü'nde uydular neden geç geliyordu

**Neden.** Uydu iş parçacığı ancak dokular inip gökyüzü kurulunca açılıyor, liste `/api/surum` yanıtından sonra isteniyordu. 7 MB'lık dosya bütün olarak bekleniyor, konumlar ayrı bir gidiş dönüşle geliyor, operatör verisi
katılınca ilk konumlar atılıp liste baştan kuruluyordu. Her ziyarette hepsi yeniden iniyordu.

**Şimdi**

| Ne | Nerede |
|---|---|
| Liste inerken satır satır çözülür; gelen uydular konumlarıyla hemen çizilir | `satveri.js` `satirlar`, `sats.js` `yolla` |
| Son liste tarayıcıda saklanır (en çok 3 gün gösterilir). Sonraki ziyarette hemen çizilir; 2 saatten yeniyse yeniden indirilmez, eskiyse yaşı yazılır ve yenisi iner | `satveri.js` `sakliListe`, `sakla`; `satlayer.js` `basla`, `eski` |
| İş parçacığı açılışta kurulur: modülleri ana iş parçacığı üzerinden yüklenir, o da ilk çizimde saniyelerce meşguldür | `app.js` `boot` |
| Bir kez kurulan yörünge kaydı (SGP4) operatör verisi katılınca yeniden kurulmaz | `sats.js` `satrecOf` |

**Cihaza göre ne değişir** (sonuç hepsinde aynı tam liste, aynı konumlar)

- *Bağlantı:* sayfanın kendi dosyalarının iniş hızı ölçülür (`veriindir.js` `olculenHiz`). 5 Mbit/s üstünde liste dokularla birlikte, altında dokulardan sonra istenir: birlikte istenince 1,6 Mbit/s'de örtü 4–5 sn geç kalkıyordu.
  `navigator.connection.downlink` kullanılmaz: 1,6 ile 50 Mbit/s arasında hep ~10 yazdı.
- *İşlemci:* ara liste, önceki ara kurulumun bu cihazda ölçülen süresinin 4 katı geçince yenilenir (`satveri.js` `araVakti`).

Liste tamamlanmadan `byId`, `omm`, `gp` boştur: geçişler, Çarpma riski ve arama eksik listeyle "yok" demez.

**Ölçüm** (yerel h2 sunucu, başsız Chromium, yazılımla çizim; 16.994 uydu; eski ve yeni sırayla, 3'er koşu, ortanca, sn). Bağlantı hızı her ziyaretten önce ölçülüp doğrulandı. Sınırlar: işlemci yavaşlatması iş parçacığını
etkilemez; tarayıcının HTTP önbelleği kapalıydı, yani "tekrar"da dokular yeniden indi.

| Profil | Ziyaret | Örtü kalkar | İlk uydular | Bütün uydular |
|---|---|---|---|---|
| Masaüstü, 50 Mbit/s | ilk | 4,1 → 4,7 | 5,8 → 4,7 | 5,8 → 4,7 |
| | tekrar | 4,1 → 4,3 | 5,7 → 4,3 | 5,7 → 4,3 |
| Telefon, 9 Mbit/s, işlemci 4× yavaş | ilk | 8,9 → 9,7 | 12,8 → 9,7 | 12,8 → 9,7 |
| | tekrar | 8,5 → 9,6 | 11,8 → 9,6 | 11,8 → 9,6 |
| Aynı telefon, Laboratuvar'dan geçiş (tıklamadan sonra) | ilk | – | 8,5 → 1,7 | 8,5 → 7,5 |
| | tekrar | – | 8,7 → 1,5 | 8,7 → 1,6 |
| Yavaş telefon, 1,6 Mbit/s, işlemci 6× yavaş | ilk | 29,0 → 30,3 | 41,9 → 30,3 | 41,9 → 37,3 |
| | tekrar | 29,5 → 29,2 | 42,3 → 29,2 | 42,3 → 29,2 |

**Bedeli:** uyduların ilk çizimi artık örtünün altında yapılır; örtü bu yüzden 1,3 sn'ye kadar geç kalkar. 3B uydu modelleri masaüstünde 0,3–1,1 sn, telefonda (doğrudan açılış) 0,4–0,9 sn geç gelir.

## 28. Aralık 2026: gözlemcinin seçtiği yer

Gözlemci görünümü artık boş bir ufuk değil: seçilen yerin arazisi (AWS Terrain Tiles), uydu görüntüsü (Sentinel-2 cloudless 2016, EOX), binaları ve bitki örtüsü (OpenStreetMap, OpenFreeMap) ile o anki havası (Open-Meteo). Zemin, bina, ağaç ve bulut kodu fırlatma rampası sahnesinin aynısıdır; `kalkis3b/gozlem.js` onları kutupsal bir ağla (göz önünde 1,5 m, ufukta 300 km) gözlemcinin çevresine kurar.

**Yükü sınırlayanlar**

- Yer yalnız Gözlemci açılınca iner; görünümden çıkınca 60 sn sonra bellekten silinir.
- Uzaktaki alçak binalar elenir (Galata: 182.221 → 16.420 bina).
- Zemin gölgelendiricisi en ince görüntüden başlar, nokta dolunca kaba katmanları okumaz. Resim aynı: iki sürüm arasında ortalama fark 255'te 0,1. Rampa sahnesi de aynı kodu kullanır.
- Yatık bakış süzgeci 16 yerine 8 örnek (telefonda 4).
- Geniş açıda ve dokunulmuyorken 15 kare/sn (`karehizi.js`); dokununca ekranın kendi hızı.
- Hava 15 dakikada bir sorulur, konum ~1 km'ye yuvarlanır.

**Ölçüm** (Galata, 1280×720, başsız Chromium, ekran kartı yok, yazılımla çizim; kare süresi, ms): Dünya görünümü 267; eski gözlemci 462; seçilen yer 1.226 → 1.153. Aynı sahnede süzgeç 16 → 4 örnek: 1.224 → 925.
Yazılımla çizim piksel başına işi olduğundan pahalı gösterir. Gerçek ekran kartında ve telefonda ölçülmedi.

**Temsilî olanlar:** bulutların biçimi (miktarı ve katmanı gerçek), ağaçların tek tek yeri, gece yanan pencereler. Yağmur çizilmez, yalnız yazıyla bildirilir. Uydu görüntüsü 2016 yılına aittir. 84° enlemin ötesinde görüntü olmadığından eski sade ufuk kalır.

## 29. Aralık 2026: 3B modeller için kendi kitaplığımız

Sitede her model kutusu kendi Three.js sahnesini kuruyordu; simülatör de modelleri `GLTFLoader` ile açıyordu. Yerlerine `model3b/` geldi (dosyaları ve sınırları: [modeller.md](modeller.md)).

**Yeniden üretilen sorunlar** (başsız Chromium, telefon öykünmesi)

| Sorun | Önce | Sonra |
|---|---|---|
| Her kutu ayrı WebGL bağlamı açıyordu; telefonda sınır 8 | tek sayfada 8 bağlam | 2 (biri yörünge sahnesi) |
| Sayfa değişince küre ve yörünge sahneleri bağlamını geri vermiyordu | 18 geçişte 8 (telefon, sınırda), 13 (masaüstü) | en çok 3 |
| Bir kez 503 ya da kopan bağlantı kalıcı hataydı | düğme yok | iki kez yeniden denenir; olmazsa "Yeniden dene" düğmesi |
| Yanıt vermeyen sunucu | 60 sn sonra hâlâ "yükleniyor" | 20 sn'de kesilir, yeniden denenir (22 sn'de hazır) |
| Simülatörde `lander.glb` yanıtsız kalınca örtü | 150 sn'de kalkmadı | 25 sn |
| Bağlam kaybolup dönmezse kutu | boş kalıyordu | 4 sn sonra yeni bağlamla döner |
| Görünmeyen kutu | tam hızda çiziliyordu | çizilmez |

**Site, ilk modelin görünmesi** (önce → sonra; telefon: 9 Mbit/s, işlemci 4× yavaş)

| Model | Masaüstü (ms) | Telefon (ms) | Telefonda en uzun iş (ms) | Telefonda doku (MB) |
|---|---|---|---|---|
| Hubble | 596 → 530 | 2230 → 1689 | 301 → 209 | 12,6 → 12,6 |
| GPM | 581 → 578 | 2524 → 2147 | 305 → 185 | 0 |
| Bennu | 569 → 611 | 2473 → 2093 | 318 → 230 | 18,2 → 18,2 |
| New Horizons | 922 → 864 | 2688 → 2035 | 546 → 280 | 41,9 → 12,6 |
| Perseverance | 2436 → 958 | 5203 → 3063 | 2102 → 306 | 77,1 → 22,7 |
| Odyssey | 974 → 958 | 3449 → 2698 | 804 → 222 | 103,5 → 28,0 |

Model sayfası 196 kB daha az JavaScript indirir. Telefonda kendi kendine dönen model saniyede en çok 30 kez çizilir (dokununca 60).

**Simülatör.** Çalışırken istenen sekiz uydu modeli: masaüstünde 3,2–16,7 → 0,7–4,1 sn, telefonda 3,6–18,3 → 2,0–4,6 sn; telefonda doku artışı 319 → 152 MB.
Açılış süresi değişmedi (masaüstü ~4,4, telefon ~13 sn; ölçümler arası oynama 1 sn): o süre gezegen dokularının, arazinin ve gölgelendiricilerindir; modeller 18 MB'ın 0,7 MB'ıdır.

**Görüntü denetimi.** Sitedeki 515 ve simülatördeki 1097 model eski ve yeni yolla çizilip piksel piksel karşılaştırıldı: ortanca fark 0. En büyüğü sitede Ingenuity (ortalama 255'te 1,85; kadife parlaklığı yok). Telefonda küçülen dokularla fark en çok 1.

**Ölçülmeyenler.** Gerçek telefon, Safari ve gerçek ekran kartı. Ekran kartı yazılımla öykünüldü: çizim hızı ve ısınma için kesin sayı değildir.
