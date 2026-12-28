# LS19 (Look Star 19) — Canlı Uzay Simülasyonu

Dünya park yörüngesinden Apollo 11 iniş bölgesine kadar tüm görev tarayıcıda, gerçek zamanlı çalışan fizik motoruyla uçar.
Güneş sistemi de canlı hesaplanır: Dünya ve Ay kendi eksenleri etrafında döner, ortak kütle merkezleri etrafında dolanır.
Görev modülerdir: Dünya park yörüngesi ve Ay'daki bekleme yörüngesi (alçak dairesel LLO ya da halo/NRHO) seçilebilir,
tasarım her seçim için en az Δv'li yörüngeyi kurar. Dünya ve Ay çevresindeki gerçek uydular ve ~53.000 asteroit canlı gösterilir;
saptırma laboratuvarı bir asteroide uygulanan itkinin Dünya yakın geçişini ne kadar değiştirdiğini fizik motoruyla hesaplar.

## Açma
- `baslat.command` dosyasına çift tıkla (ilk seferde macOS "tanımlanmamış geliştirici" uyarısı verirse: sağ tık → Aç).
  Bu, `sunucu.py`'yi başlatır: sitenin dosyaları + canlı veri (CelesTrak, JPL Horizons, JPL SBDB, Sentry, fırlatma takvimi) için yerel vekil ve önbellek.
- Ya da Terminal'de bu klasörde: `python3 sunucu.py` ve tarayıcıda `http://localhost:8765`.
- Windows: `baslat.bat` dosyasına çift tıkla (Python 3 gerekir; python.org kurulumu). Linux: `bash baslat.command`.
- Docker: depo kökünde `docker compose up` (Python gerekmez; ayrıntı kökteki README'de).
- Dosyayı doğrudan (file://) açmak çalışmaz. Eski `python3 -m http.server` da site için yeterlidir ama uydular gelmez.
- En hızlı çalışma için Safari ya da Chrome önerilir.
- Arayüz dili: üst çubuktaki **EN / TR** düğmesi (seçim hatırlanır) ya da `?lang=en` / `?lang=tr`. Tarayıcı dili Türkçe değilse ilk açılış İngilizcedir. Ayrıntı: kökteki README › Özellikler.
- Adres parametreleri: `?lang=en|tr` (arayüz dili), `?date=1969-07-16`, `?profile=NRHO` (APOLLO, APOLLO11, NRHO, L2, L1), `?sats=0` (uyduları kapat), `?ast=0` (asteroitleri kapat), `?mode=lab&exp=ay` (Laboratuvar › Ay görevi; varsayılan açılış, eski `?mode=mission` da çalışır), `?mode=lab&exp=saptirma` (Laboratuvar › Asteroit saptırma; eski `?tab=saptirma` da çalışır), `?mode=sky` (Canlı Gökyüzü), `?lowmem=1` (düşük bellek dokuları; telefonda kendiliğinden), `?adapt=0` (uyarlanır çözünürlüğü kapat), `?bg=1` (sekme arka plandayken de oynat), `?prefetch=1` (gökyüzü katmanlarını hemen kur).
- Bulutta (Cloudflare Pages) aynı site `deploy/cloudflare/src/` işlevleriyle çalışır; kurulum için depo kökündeki README'ye bakın.

## İki çalışma alanı
- Üstteki anahtar (ya da **M**): **Canlı Gökyüzü** — gözlem: gerçek saat, uydular, asteroitler, çarpma/yeniden giriş;
  **Laboratuvar** — deney: "ya şöyle olsaydı?". Deneyler: **Ay görevi** dört adımda (Görev → Araç ve güdüm → Uçuş → Sonuç; değiştirilebilir,
  koşturulabilir fizik motoru ve görev saati; açılışta bu deney açılır) ve **Asteroit saptırma**; çarpma riski Canlı Gökyüzü'ne kısayoldur. **Esc** deneyden Laboratuvar ana sayfasına döner.
  Her deney kendi motorunu çalıştırır (Ay görevi: görev motoru; saptırma: gökyüzü motoru); iki motor ayrı saat, efemeris ve kamerayla çalışır.
  Görev arka planda sürer, uydu ve asteroitler görev motorunda çizilmez. Ayrıntı: `../docs/laboratuvar.md`.

## Canlı Gökyüzü
- Saat: **Şimdi** (N) gerçek zamana döner, **Boşluk** duraklatır, **, .** hızı değiştirir (×1–×3600), ±1 saat düğmeleri.
- Kamera (1–5): Dünya, **Gözlemci** (seçtiğin yerden gökyüzü ve o yerin arazisi, binaları, o anki havası; sürükle: bak, tekerlek: yakınlaştır), Dünya–Ay, Ay, Güneş sistemi.
- **Takip** sekmesi: gözlemci (şehir, yer araması, koordinat, Dünya'ya dokunma ya da "Konumumu kullan"), takip listesi (tarayıcıda saklanır; ISS, Tiangong, Hubble varsayılan),
  her uydu için irtifa, hız, yer izi noktası, Güneş/gölge, gökteki yeri; **İzle** (kamera), **Gökte** (gözlemci kamerası), **Yer izi**
  (yer izi + kapsama dairesi), **Kaldır**. Uydu kartında **Takibe al**.
- Yaklaşan geçişler (3 gün, en yüksek ≥ 10°): doğuş, en yüksek, yön, çıplak gözle görünürlük; satıra tıkla → ayrıntı ve gökyüzü çizimi,
  **Geçişe git ve gökte izle**. "Görünür geçişten 5 dk önce bildir" tarayıcı bildirimi ister (sayfa açıkken çalışır).
- ISS, Starlink, OneWeb, GPS, GLONASS, Planet, Intelsat, SES, Kuiper için operatör verisi (CelesTrak Supplemental GP), yalnız normal GP kaydından
  yeniyse kullanılır.
- **Fırlatma takvimi** (saatin altında): sıradaki 3 fırlatma, geri sayım ve durum. **Fırlatmalar** sekmesi: *Yaklaşan* (dokununca görev,
  roket ve itici istatistikleri, iniş, hava, canlı yayın), *Geçmiş* (1957'den bugüne 7.400'ü aşkın fırlatma: arama, yıl/ülke/sonuç/amaç süzgeci;
  GCAT — J. McDowell, CC BY 4.0; her fırlatmanın yükleri: amacı, neyi araştırdığı, sahibi, bugünkü durumu, Vikipedi özeti, yörünge çizimi,
  yörüngedekiler için **3B'de izle** — etkin listede olmayan uydu `/api/gp?catnr=` ile CelesTrak'tan alınır) ve *İstatistik* (yıllık sayılar,
  başarı oranı, en çok fırlatan roket/ülke/yer, amaçlara göre dağılım). Yaklaşan ve veritabanından yeni fırlatmalarda **Görev yükü** kartı görev
  adından çözümlenir: LL2'nin bildirdiği yük ve araç, aynı adlı önceki yüklerden aile bilgisi (`data/payload_families.json`), Wikidata/Vikipedi
  (tarih ya da COSPAR tutmalı) ve görevin resmî sayfası. Kaynak: The Space Devs Launch Library 2 (ücretsiz, anahtarsız; yerel
  sunucu `/api/launches` 30 dakikada bir yeniler), alınamazsa RocketLaunch.Live ücretsiz akışı (sonraki 5 fırlatma).

## Görev yapılandırması (Görev sekmesi)
- Profil: Apollo hızlı (LLO 2 tur) · Apollo 11 gibi (LLO 13 tur, park eğimi 32,5°) · Artemis NRHO 9:2 · L2 halo · L1 halo · Yörünge yükseltmeli (3 yakış, apoje 40.000 km) · Özel.
- Dünya park yörüngesi: irtifa (160–1000 km), eğim (28,6–90°), tur.
- Yörünge yükseltme: *Yükseltme yakışı* (0–4) ve *Son apoje* (1000–100.000 km). 0 ise park yörüngesinden doğrudan TLI; ≥ 1 ise park yörüngesinde
  perijede ortalı apoje yükseltme yakışlarıyla yüksek bir elipse çıkılır ve TLI o elipsin perijesinde yapılır (Chandrayaan / Artemis tarzı).
  Yakış süreleri ve zamanları tasarlanır; uçuşta her yakış aracın kendi perijesine göre ateşlenir ve hedef apojeye göre kesilir (Δv panelinde *Yörünge yükseltme* satırı).
- Ay bekleme yörüngesi: LLO (irtifa, tur) ya da halo (NRHO 9:2, L2 güney Az 13.000 km, L1 kuzey Az 10.000 km; en az tur);
  halo seçilince iniş, halo'dan LLO'ya iki yakışlı transferle yapılır (ayrılış anı, LLO düzlemi ve varış noktası en az Δv için aranır).
- Tarih seç, **Tasarla**. Varsayılan tarihte (13 Ekim 2026) tüm hazır profiller önceden hesaplanmıştır (anında açılır);
  başka tarihlerde Apollo birkaç saniye, halo profilleri 20–50 saniye sürer.
- Δv sekmesi: manevra bazında nominal/gerçekleşen Δv ve **profil karşılaştırması** (satıra tıkla: o profil yüklenir;
  "Bu tarih için hesapla" seçili tarihte tüm profilleri tasarlar).
- Araç boyutlandırma: iniş aracı ve TLI kademesinin yakıtı profilin Δv bütçesinden hesaplanır.

## Uydular (Uydular sekmesi)
- Dünya: CelesTrak "aktif uydular" (≈16.600), SGP4 ile ayrı iş parçacığında; gruplar (istasyonlar, Starlink, OneWeb, seyrüsefer, GEO, diğer)
  açılıp kapanabilir; ad ya da NORAD no ile ara, seçilen uydunun yörüngesi çizilir. Veri 2 saatte bir yenilenir.
  Uydu noktaları kameraya yaklaştıkça büyür (yakın plan görünümde kaybolmaz).
  Yörünge öğeleri çağından ±30 gün dışında (ör. 1969) gösterilmez.
- Gerçek 3B modeller (NASA 3D Resources ve NASA Eyes on the Earth): ISS, Hubble, Chandra, GOES, TDRS, SWOT, NISAR, PACE, SMAP, NuSTAR, IXPE, Landsat 9, NOAA-20/21… 46 model, ~70 uydu. Model yalnız kamera o uyduya
  yaklaşınca (büyüklüğüne göre ~1,5–16 km) indirilir ve çizilir, aynı anda en fazla 3 model; uzaklaşınca kaldırılır. Kartta
  "3B model" satırı ve **3B modeli yakından gör** düğmesi vardır; modeli olmayan uydular yakından temsili modelle gösterilir.
- Ay: LRO, Danuri (KPLO), Chandrayaan-2, ARTEMIS P1/P2, CAPSTONE — JPL Horizons vektörleri, yalnız verisi bulunan tarihlerde.
- Veriler `data/cache/` altında önbelleğe alınır; internet yoksa son kopya kullanılır.

## Otomatik güncelleme (10 dakika)
- Tarayıcı 10 dakikada bir `/api/surum`'u sorar; hangi kaynağın yeni sürümü varsa yalnız o katman yeniden yüklenir (sayfa yenilenmez).
- Yerel sunucu da arka planda 10 dakikada bir denetler ve süresi dolan veriyi önceden indirir.
- Kaynak kuralları korunur: CelesTrak aynı veriyi en sık 2 saatte bir verir (daha sık indireni engeller); JPL SBDB ve Sentry günde bir;
  Launch Library 2 saatte en çok 15 istek (yenileme 30 dakikada bir, 2 istek). Uydu verisi 2 saatten eskiyse (sunucu CelesTrak'a ulaşamadıysa)
  eldeki veri hemen gösterilir, tarayıcı CelesTrak'ı arka planda doğrudan dener ve tazesi gelirse onunla değiştirir.
  Uyduların ve asteroitlerin konumları ise sürekli (her karede) hesaplanır.

## Asteroitler (Asteroit sekmesi)
- JPL Small-Body Database: Dünya'ya yakın tüm asteroitler (~42.500), ana kuşak (H < 13,5) ve Jüpiter Truvalıları (H < 13).
- Gruplar: Sentry risk listesi, potansiyel tehlikeli (PHA), NEO, Truvalılar, ana kuşak — açılıp kapanabilir; ad/numara ile ara.
- Güneş sistemi kamerasında hepsi, diğer kameralarda yalnız Dünya'nın 0,05 AB yakınındakiler görünür.
- Tıkla: bilgi kartı (sınıf, çap, albedo, dönme, a/e/i, MOID, uzaklıklar, sonraki yakın geçiş, Sentry olasılığı, keşif);
  **Kamerayla izle** yakından temsili kaya modeli gösterir, **Laboratuvarda dene** saptırma deneyini bu asteroitle açar.

## Saptırma laboratuvarı (Laboratuvar › Asteroit saptırma)
Dört adım; tamamlanan adım tek satırlık özete iner, sonraki adımlar önceki bitene dek kilitlidir:
1. **Hedef** — hızlı seçim (Apophis, Bennu, Didymos, 2024 YR4) ya da arama; seçilince tarama kendiliğinden başlar.
2. **Yakın geçiş** — fizik motoru (Güneş, 8 gezegen, Ay, Plüton — JPL DE440 konumları — ve Güneş'in genel görelilik düzeltmesi, DOPRI5) Dünya'ya 0,05 AB'den
   yakın geçişleri bulur; her biri bir kart (tarih, mesafe, "Ay uzaklığının kaç katı", v∞; JPL CAD ile uyuşanlar ✓). Geçiş yoksa "Taramayı 120 yıla uzat" / "Başka hedef seç".
3. **İtki** — yöntem: **kinetik çarpıcı** (araç kütlesi, çarpma hızı; β "Gelişmiş"te → Δv = β·m·U/(M+m)) ya da **sürekli kuvvet** (N × gün); ne zaman: geçişten 5 yıl / 2 yıl / 1 yıl / 3 ay önce;
   senaryo: *Gerçek yörünge* ya da *Çarpacak olsaydı* (gerçek yörüngeyi Dünya merkezine gidiyormuş gibi kabul eder: bu itki çarpışmayı önler mi?).
4. **Sonuç** — karar kartı ("Dünya kurtulur", "Bu itki yetmez", "Çarpma önlendi"…), "ne kadar gerekir" cümlesi, B-düzlemi çizimi, 3B yollar;
   "Tüm ayrıntılar": Δv, yörünge değişimi (Δa, ΔP), B-düzleminde kayma (ξ, ζ), yakın geçiş mesafesi önce/sonra, yakalama yarıçapı (çekim odaklaması dahil), önceden uyarı süresi eğrisi.
- Doğrulama: Apophis 13 Nisan 2029 yakın geçişi JPL CAD'e göre ~2 km farkla; DART/Dimorphos periyot değişimi.

## Kontrol paneli (Kontrol sekmesi, **K**)
Laboratuvar › Ay görevi panelindeki **Kontrol** sekmesi aracın anlık durumunu canlı gösterir (saniyede ~10 güncelleme; zaman hızından ve duraklatmadan bağımsız doğru kalır).
- **Üstte:** evre, rozetler (motor, otopilot/elle, çözücü, zaman hızı), sıradaki olay ve kalan süre, varsa uyarılar; dört ana gösterge (irtifa, hız, dikey hız, yakıt) ve gaz çubuğu.
- **Δv bütçesi:** her kademe için *kalan Δv* (roket denklemi), *gerekli* (planlı manevraların kalanı) ve *pay*. Pay bozulmasız uçuşta (yönelimsiz modelde) sabittir; 6-DOF'ta RCS yakıtı kuru kütleden düştüğü için araç hafifler ve pay RCS tüketimiyle orantılı biraz artar (≈ +1 m/s / kg); bozulma, elle yakış ya da fazladan rota düzeltmesi onu azaltır (satırın üzerine gelince plan dışı harcama yazar).
- **İniş** (iniş evrelerinde ve 30 km altında): iniş yeri irtifası, dikey/yatay hız, menzil, motor kesilirse çarpmaya kalan süre, tam gazla durma yüksekliği ve payı, askıda kalma gazı, hız sıfırlama alt sınırı; grafikte dikey hız–√irtifa faz düzlemi (kırmızı bölgede dikey hız artık sıfırlanamaz, yeşil kutu temas sınırı).
- **Yönelim ve kontrol (6-DOF)** (varsayılan kapalı, başlığa tıklayınca açılır): kip (tutma / dinamik / denetimsiz), itki ekseni hatası, açısal hız (p·q·r), gimbal açısı ve doyma, tork, RCS görev oranı ve yakıtı, eylemsizlik, açısal ivme yetkisi, kütle merkezi–gimbal kolu. İtki ekseni hatası ≥ 10° olup ≥ 8 s düzelmezse, RCS yakıtı < %20 ya da denetimsiz dönme olursa uyarı çıkar.
- **Motor ve yakıt**, **Konum ve hız** (irtifa, enlem/boylam, eylemsiz ve yüzeye göre hız, uçuş yolu açısı, yön), **Yörünge (osküle)** (elemanlar, apsislere kalan süre, enerji, harita), **Ortam ve haberleşme** (Dünya/Ay/Güneş uzaklığı, ışık gecikmesi, görüş hattı, Güneş ışığı oranı). Bölüm başlıklarına tıklayınca katlanır.
- Her satırın üzerine gelince **tanım ve formül** görünür; *Fizik notları* varsayımları sıralar (baskın cisim, osküle konik, yüzeye göre hız, jeodezik irtifa, nokta kütle ve atmosfersiz model).
- **Koniğin geçerliliği:** üçüncü cisimlerin bozucu ivmesinin merkezi çekime oranı. Küçükse (yeşil) periapsis/apoapsis ve çarpma süresi güvenilirdir; transferde ve halo yörüngelerinde büyür (kırmızı) ve oskülatör periapsis yaklaşıktır.
- Hesap `js/telemetry.js` (DOM'suz, saf), çizim `js/controlpanel.js`; fizik testleri `node test/test_telemetry.js`.

## Kontroller
- **Boşluk**: başlat/duraklat · **. ,**: zaman hızı ×2 / ÷2 · "Otomatik hız" olaylara yaklaşırken yavaşlatır
- **G**: otopilot aç/kapa · **P**: 2 m/s rastgele bozulma (rota düzeltmeleri telafi eder) · **K**: Kontrol paneli
- **M**: Canlı Gökyüzü ↔ Laboratuvar · **C**: **Sinematik gösterim** (alt çubukta film simgesi; adreste `?cine=1`): görevi baştan, NASA fragmanı gibi ~2 dakikada oynatır — **Esc** çık, **Boşluk** duraklat, **→** sonraki çekim, **R** yeniden izle (ayrıntı: `docs/sinematik.md`) · **Fare**: uydu, asteroit ya da gezegene gel → ad; tıkla → bilgi kartı
- **Alt çubuk**: Başlat, zaman hızı (− ×N +) görünür; **Kamera ▾** ve **Uçuş ▾** (otopilot, otomatik hız, **N-cisim çözücü**, **Araç**, **İniş güdümü**, bozulma, baştan başlat) açılır ağaç menüdedir.
  *N-cisim çözücü* açıkken araç tek eylemsiz çerçevede Dünya + Ay + Güneş çekimiyle ilerler (etki küresi geçişi yok); kapalıyken iki merkez cisimli (etki küresi) çözücü kullanılır. Uçuş sırasında değiştirilebilir. **Yörünge** sekmesinde canlı kuvvet dökümü vardır.
  *Araç*: **İki kademe** (varsayılan) iniş aracını Ay yörünge kademesi (MCC, LOI/NRI, LLO, DOI) ve iniş kademesi (motorlu iniş) olarak böler; yörünge kademesi 15 km irtifada, motorlu inişten ~2–4 dk önce atılır ve ölü kütle inişe taşınmaz (kalan yakıt artar). **Tek kademe iniş aracı** eski tek kademeli araçtır. Seçim görevi yeniden kurar.
  *İniş güdümü*: **Optimal (dengeli)** ve **Optimal (serbest)** yakıt-optimal güdümle (kayıpsız dışbükeyleştirme + SOCP, Clarabel WebAssembly) PDI'dan temasa her 10 s'de yeniden planlar; **ZEM/ZEV** eski Apollo benzeri yasadır. Uçuş sırasında değiştirilebilir. Kontrol sekmesinin *İniş* bölümünde güdüm ve optimal plan (iniş süresi, yakıt tahmini, yeniden çözüm sayısı) görünür. Ayrıntı: `../docs/optimal_inis.md`.
  Canlı Gökyüzü'nde **Hız ▾** (×1…×3600, ±1 sa, ±1 gün) ve **Kamera ▾** (Yerden: Gözlemci · Uzaydan: Dünya, Dünya–Ay, Ay, Güneş sistemi).
  Menüler ok tuşlarıyla gezilir, Esc ya da dışarı tıklama kapatır.
- **1–8**: kamera (Otomatik, Araç, Dünya, Ay, Dünya–Ay, İniş yeri, Kütle merkezi, Güneş sistemi) · fare sürükle: döndür, tekerlek: yakınlaştır
- Otopilot kapalıyken: **W/S** ileri/geri, **A/D** normal/anti-normal, **Q/E** radyal dış/iç, **R** yüzeye göre geri, **H** sabit tut,
  **Shift/Ctrl** itki ±%10, **Z** tam itki, **X** kes, **B** kademe ayır (araç seçili yön moduna RCS ile döner, itkisiz de; itkili dönüşte gimbal ve RCS çalışır, itki gerçek yönelim ekseni boyunca uygulanır; hız sınırı kademeye göre 15°/s'ye kadar)
- Görev çizelgesindeki bir olaya tıkla: görev o ana kadar hızlıca (ekransız) koşulur ve oradan devam eder.
- **Fareyle üzerine gel**: uydu ya da gezegenin adı · **tıkla**: bilgi kartı · **Esc**: kartı kapat
  - Uydu kartı: grup, yörünge türü, irtifa, hız, yer izi, aydınlanma, periyot, eğim, perije/apoje, dış merkezlik, öğelerin yaşı;
    **Yörüngesini göster** ve **Kamerayla izle** (kamera uyduya kilitlenir; birkaç km'ye inince temsili 3B uydu modeli görünür).
  - Gezegen kartı: yarıçap, Güneş'e ve Dünya'ya uzaklık (ışık süresi), yörünge hızı, periyodu, yarı büyük eksen ve e; **Yakınlaş** kamerayı gezegene götürür (gerçek boyutlu küre, Jüpiter bantları, Satürn halkası).
  - Güneş sistemi görünümünde Dünya–Ay'a tıklamak Dünya–Ay kamerasına geçer.

## İçerik
- `js/cr3bp.js` — Dünya–Ay CR3BP: Richardson başlangıcı, diferansiyel düzeltme, halo/NRHO aileleri
- `js/halo.js` — halo yörüngesini tarihe taşıma (nabız atan dönen çerçeve) ve Dünya+Ay+Güneş+Ay J2/C22 modelinde çoklu atış
- `js/design.js` — modüler görev tasarımı: ana giriş; parçaları `js/design*.js` (yapılandırma, Apollo/LLO ve halo profilleri, TLI, KSC fazlaması, araç boyutlandırma; liste design.js'in başında)
- `js/mission.js` — otopilot (görev programı; evreler `missiontli`/`missionhalo`/`missionmcc`/`missionloi`/`missionlunar`/`missionzem`/`missionopt`/`missiontouch.js`, sabitler `missiondata.js`, iniş yasaları `descentlaw.js`; TLI, MCC, LOI ya da NRI + istasyon tutma + ayrılış + LLO girişi, DOI, PDI güdümü); tek ya da iki kademeli iniş aracı (`twoStageDesign`: yörünge kademesi + iniş kademesi, 15 km'de ayrılma)
- `js/ephem.js`, `js/earth.js`, `js/jplkernel.js` — canlı N-cisim efemerisi, Dünya yönelimi, JPL çekirdek okuyucu
- `js/engine.js` — fizik motoru (yayınım; efemeris ve zaman `engineeph.js`, kuvvetler `engineforce.js`, araç ve durum `enginestate.js`, itki `engineburn.js`, yönelim `engineturn.js`; N-cisim ve iki merkez cisimli çerçeve, değişken kütleli itki, kuvvet dökümü) · `js/worker.js` fizik iş parçacığı · `js/nominal.js` nominal Δv koşusu
- `js/rigidbody.js` — 6 serbestlik dereceli dinamiğin dönme yarısı: bileşen bazlı kütle özellikleri (kütle merkezi, eylemsizlik tensörü), Euler denklemleri, kuaterniyon kinematiği, kademe rolleri (RCS, gimbal, denetim parametreleri) · `js/attctl.js` — 6-DOF denetleyici ve aktüatörler (`Dyn6`: frenleme eğrili hız komutu, gimbal + RCS tahsisi, kırpma, yarı-durağan tutma); `../docs/6dof.md`
- `js/attitude.js` — kinematik yönelim modeli (hız sınırlı kuaterniyon durumu; `Mission({ attitude: 'kin' })`, çapraz kontrol) ve kuaterniyon yardımcıları; `../docs/yonelim.md`
- `js/pdg.js` — motorlu iniş güdümü: yakıt-optimal iniş, kayıpsız dışbükeyleştirme + SOCP, son zaman araması, sıcak başlangıçlı yeniden çözüm · `js/conic.js` — konik çözücü arayüzü · `lib/clarabel/` — Clarabel (WebAssembly, Apache-2.0); `../tools/clarabel_paketle.mjs` ile üretilir; `Uçuş ▾ → İniş güdümü` (Optimal dengeli / serbest / ZEM-ZEV)
- `js/telemetry.js` — canlı uçuş telemetrisi (jeodezik irtifa, yüzeye göre hız, osküle elemanlar, Kepler süreleri, Tsiolkovsky Δv ve bütçe, tutulma, görüş hattı, uyarılar) · `js/controlpanel.js` — Kontrol sekmesi
- `lib/motion.esm.js`, `lib/number-flow.esm.js`, `lib/torph.esm.js` (Motion, NumberFlow, torph; MIT) — hareket kütüphaneleri; `index.html`'deki importmap'te `motion`, `number-flow`, `torph` adlarıyla tanımlıdır (içe aktarılana kadar indirilmez, arayüz henüz kullanmıyor); `../tools/motion_paketle.mjs` ile üretilir, lisanslar `lib/*.LICENSE.md`
- `js/sats.js`, `js/satlayer.js`, `lib/satellite.esm.js` (satellite.js, MIT) — canlı uydular
- `js/uydu3b/` — uydu çizimi (`../docs/modeller.md`) · `models/sats/` — gerçek 3B uydu modelleri (NASA 3D Resources ve NASA Eyes on the Earth; kaynak her modelde `src`, kartta gösterilir) · `js/model3b/` — model yükleyicimiz (`../docs/modeller.md`)
- `js/treemenu.js` — alt çubuktaki açılır ağaç menüler
- `js/scene.js` Three.js görüntü (World: kare akışı; parçaları `scene*.js`, `vehicle*.js`, `siteterrain.js`, `earthlive.js`, `gozlemci.js`) · `js/gezegen3b/` gezegenlerin, Güneş'in, Dünya'nın ve Ay'ın çizimi (`../docs/modeller.md`) · `js/ui.js` arayüz (UI: sekmeler ve durum; parçaları `hud.js`, `missionform.js`, `designinfo.js`, `missionlog.js`, `missioncharts.js`) · `js/terrain.js` iniş bölgesi arazisi (geometri kurar) · `js/terraingen.js` + `js/terrainwork.js` arazi üretimi (saf kod, Web Worker'da)
- Performans (`../docs/performans.md`): `js/ephstore.js` parçalı JPL çekirdekleri (yalnız gereken yıllar iner; `data/eph/v1`) · `js/format.js` önbellekli sayı/tarih biçimleyiciler · `js/texload.js` + `js/texplan.js` ana doku hattı (ImageBitmap, R8, aşamalı GPU yükleme, düşük bellek katmanı) · `js/meshmerge.js` model ağlarını malzemeye göre birleştirir · `js/pointstore.js` iz noktaları için düz Float64 depo · `js/perfgov.js` uyarlanır çizim çözünürlüğü · `js/nominalrun.js` nominal Δv koşusu (tarayıcı worker'ı ve üretici betik ortak)
- `models/lander.glb`, `orb.glb`, `stage.glb` — araç modelleri: NASA 3D Resources'taki resmî Apollo modellerinden (LM, hizmet modülü, Saturn V S-IVB) türetilmiş, ~0,7 MB; yerleşim sayıları (motor çanı, RCS halkası, kademe boyu) dosyanın `extras` alanındadır; `../tools/apollo_modelleri.mjs` ile üretilir, ayrıntı ve lisans `../docs/modeller.md`
- `js/asteroids.js`, `js/astwork.js` — canlı asteroitler · `js/deflect.js` — saptırma fizik motoru · `js/deflectwork.js` — saptırma hesabı (iş parçacığı) · `js/labui.js`, `js/deflectui.js`, `js/labtext.js` — Laboratuvar arayüzü (deney merkezi, saptırma adımları, saf metin/karar mantığı) · `js/astui.js` — asteroit kataloğu
- `js/updater.js` — 10 dakikalık güncelleme denetimi
- `sunucu.py` — yerel sunucu + veri vekili · `../deploy/cloudflare/src/` — aynı vekilin bulut (Cloudflare) sürümü · `data/designs_default.json` — hazır tasarımlar
