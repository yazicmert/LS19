# Kendi uydum

Yapımcı masasının **Uydum** sekmesi, kullanıcının kendi uydusunun 3B modelini ya da CAD çiziminin dışa aktarımını fragmana ekler. Uydu, fragmanın açılışından hemen sonra gelen "Uydum" bölümünde park yörüngesinde araçtan ayrılır, kamera da ona döner.

## Akış

1. **Kullanım şartı:** onay kutusu işaretlenmeden dosya düğmesi ve bırakma alanı kapalıdır. Onay (sürüm, zaman, metnin SHA-256 özeti) modelle birlikte saklanır.
2. **Dosya:** STEP (`.step`, `.stp`), IGES (`.iges`, `.igs`), STL, OBJ ya da GLB; en çok 40 MB ve 1,5 milyon üçgen. Birden çok dosya zip'lenebilir (en çok 120 MB). Görsel (PNG, JPEG) kabul edilmez.
   - **Önerilen biçim STEP:** CATIA, SolidWorks, Fusion 360, FreeCAD gibi programlarda File › Save As › STEP. Montajın tamamı tek dosyada gelir; parça ve yüz renkleri korunur.
   - **STEP/IGES nasıl açılır:** dosya ayrı bir iş parçacığında (`web/js/stepworker.js`) occt-import-js (OpenCascade, WebAssembly) ile üçgenlenir. İnceltme sınır kutusuna göre yapılır; süre sınırı 3 dakika. Dönüştürücü (7,6 MB) yalnız bir STEP/IGES açılınca indirilir. Bütün parçalar renk başına tek ağda birleşir; ağ modelle birlikte saklanır, sonraki fragman ve önizlemelerde dönüştürücü çalışmaz.
   - **STL/OBJ** de iş parçacığında okunur (`agwork.js`): büyük dosya sayfayı dondurmaz. Sonlu olmayan ve alansız üçgenler atılır.
   - **GLB sınırları:** dış adres, döngülü ya da 1000 kattan derin düğüm ağacı, 20 000'den fazla ayrı parça, 8192 pikselden büyük doku reddedilir. Modelin ışığı ve kamerası sahneye alınmaz.
   - **Zip:** merkezi dizin okunur; `__MACOSX` ve `._` dosyaları atlanır. En uygun biçimin en büyük dosyası açılır (sıra: STEP › IGES › GLB › STL › OBJ). Açılan boyut akış sırasında da sınırlanır (zip bombası). Şifreli ve ZIP64 zip'ler desteklenmez.
   - **CATIA'nın kendi dosyaları** (`.CATPart`, `.CATProduct`, ya da yalnız bunları içeren bir zip): kapalı biçim olduğu için okunamaz. Kullanıcıya CATIA'da STEP'e nasıl aktaracağı söylenir.
   - Model birimi önemli değildir: model, girilen gerçek boya (en uzun kenar, 0,1–120 m) ölçeklenir.
   - STL'de yüz normalleri geometriden yeniden hesaplanır, çünkü CAD çıktılarında çoğu zaman sıfır ya da yanlıştır.
   - Renksiz modeller (STL, OBJ, renksiz STEP) çift yüzlü, mat bir malzemeyle çizilir; renk listeden seçilir.
3. **Ayarlar:** ad (bölüm kartında büyük harfle), boy, renk, "Fragmanda göster", modeli değiştir, kaldır. Sekmede modelin dönen bir önizlemesi vardır; yalnız sekme görünürken çalışır, gizlenince ekran kartı belleği bırakılır.

## Fragmanda

- **Çekim** (`cineshots.js`, `sat-deploy`): yörüngeye girişten +180 s ile +600 s arasındaki park yörüngesi süresini kapsar. Uydu +215 s'de ayrılır; park yörüngesi çekimi ondan sonra başlar. Uydu yoksa çekim listesi değişmez.
- **Ayrılmadan önce:** uydu aracın gövde x ekseni yönünde, yanına bağlıdır.
- **Ayrılınca:** 0,35 m/s'lik yan itişle uzaklaşır. Konumu, aracın yörünge çerçevesinde (LVLH) Clohessy–Wiltshire göreli hareketiyle hesaplanır. Böylece iki cismin ortak bozucuları (J2 vb.) birbirini götürür ve uydu araca göre doğru süzülür. Ay'a transfer yakışından sonra uydu çizilmez.
- **Kamera** (`RIG.sat`): uydunun yörünge çerçevesinde döner. Temel yön, yörünge normali ile Güneş yönünün ortasıdır, yani uydu aydınlık taraftan görülür. Uzaklık uydu boyuna göre ayarlanır. Bu bölümde kurgu kamerası seçilemez.
- **Konum hesabı:** kamera ve sahne, konumu aynı karenin araç durumundan hesaplar. Böylece hızlandırılmış zamanda bir kare gecikme olmaz.

## Saklama, arşiv ve paylaşım

- **Saklama:** model ve onay kullanıcının tarayıcısında, IndexedDB'de (`ls19-uydum`) durur. Ayrı pencerede açılan masa ile LS19 sekmesi değişiklikleri BroadcastChannel ile duyurur.
- **Arşive yükleme:** iki durumda olur: fragman üretildiğinde (video dışa aktarımı) ya da uydulu bir paylaşım bağlantısı oluşturulduğunda. Kullanım şartı bu ikisini kapsar.
  - Tarayıcı model dosyasını ve bir `meta.json` kaydını (ad, boy, renk, biçim, onay, kurgu) `arsiv/<model özeti>/` altına Vercel Blob'a doğrudan yükler (40 MB'a dek).
  - `api/arsiv.js` yalnız kısa ömürlü yükleme anahtarı verir. Kurallar: yol kalıbı, güncel şart sürümü, biçime göre içerik türü ve boyut, rastgele sonek (üzerine yazılamaz), aynı köken.
- **Arşiv kapalıyken:** kayıt tarayıcıda bekler ve sonraki açılışta yeniden denenir. Uydum sekmesi durumu gösterir: arşivde (arşiv kimliğiyle), bekliyor ya da henüz gerekmedi.
- **Paylaşım:** bağlantı `#…&uydu=<base64url JSON>` taşır: model adresi, ad, boy, renk, biçim. Bağlantıyı açan tarayıcı modeli bu adresten indirir.
  - Adres yalnız `https://<depo>.public.blob.vercel-storage.com/arsiv/<16 onaltılık>/model….<uzantı>` olabilir; boyut sınırı 40 MB, indirirken denetlenir. Model 60 s'de inmezse fragman uydusuz başlar.
  - Arşiv kapalıysa bağlantı uydusuz gider ve masa bunu söyler.
- **Arşivden kaldırma:** kullanıcı `github.com/yazicmert/LS19/issues` adresinde arşiv kimliğini yazar. Dosyalar Vercel panelinde, Storage › Blob › `arsiv/<kimlik>/` altında silinir.

### Arşivi açmak (bir kez)

1. Vercel › proje (ls19web) › **Storage** › **Create** › **Blob**: erişimi **Public** seçerek oluştur ve depoyu projeye bağla (Production ve Preview). Vercel depoya göre `BLOB_STORE_ID` (OIDC) ya da `BLOB_READ_WRITE_TOKEN` ekler; ikisi de çalışır. Private depo olmaz: paylaşım bağlantısı modeli herkese açık adresten indirir. Erişim sonradan değiştirilemez; yanlış seçildiyse depo silinip yeniden oluşturulur.
2. Vercel › proje › **Settings** › **Environment Variables**: `LS19_ARSIV` = `1` (Production).
3. Yeniden dağıt: Deployments › son Production dağıtımı › **Redeploy**. Ortam değişkenleri yalnız bağlandıktan sonraki dağıtıma girer.
4. `https://ls19web.vercel.app/api/arsiv` adresi `"acik":true` döndürmeli. Döndürmüyorsa `denetim` alanı nedeni söyler:
   - `LS19_ARSIV: false`: değişken yok, Production'a eklenmemiş ya da değeri 1 değil.
   - `anahtar: "yok"`: depo bu dağıtımda bağlı değil; yeniden dağıt.
   - `anahtar: "oidc"`: depo okuma-yazma anahtarı vermeden (yalnız `BLOB_STORE_ID`) bağlanmış. Yeni depolar böyle gelir ve desteklenir (`kip: "oidc"`): işlev Vercel'in OIDC kimliğiyle her yükleme için 15 dakikalık imzalı adres üretir (`issueSignedToken`), tarayıcı `uploadPresigned` ile yükler.
   - `ortam`: yanıtın hangi dağıtımdan geldiği (production / preview).

Yerel sunucuda (`web/sunucu.py`) arşiv yoktur: `/api/arsiv` her zaman kapalıdır.

> Kullanım şartı metni (`web/js/usersart.js`, `SART_METNI`) bir taslaktır. Yayına almadan önce bir hukukçuya okutulması önerilir. Metin değişirse `SART_SURUM` artırılır. Arşiv yalnız güncel sürümle onaylanmış modelleri kabul eder; eski onaylı modellerde şartın yeniden onaylanması gerekir.

## Dosyalar

| Dosya | İş |
| --- | --- |
| `web/js/usersart.js` | şart metni ve sürümü, biçimler, arşiv yolu ve adres denetimi (tarayıcı ve sunucu ortak) |
| `web/js/usersat.js` | IndexedDB kaydı, süzgeç, arşive yükleme, paylaşım bağlantısı, Clohessy–Wiltshire ve LVLH (three.js içe aktarmaz) |
| `api/arsiv.js` | arşiv ucu: yükleme anahtarı ve kurallar (Vercel Blob, `@vercel/blob`) |
| `web/lib/vercel-blob-client.esm.js` | tarayıcı yükleme istemcisi (`tools/blob_paketle.mjs` üretir) |
| `web/js/usermodel.js` | GLB çözme ve denetimi, ölçekleme, boyama, sahnedeki uydu (three.js) |
| `web/js/agcoz.js`, `agwork.js` | STL/OBJ → üçgen ağ (saf hesap) ve iş parçacığı |
| `web/js/usersatui.js` | masanın Uydum sekmesi |
| `web/lib/addons/loaders/STLLoader.js`, `OBJLoader.js` | three.js r170 yükleyicileri (MIT): yalnız testte karşılaştırma için |
| `web/js/stepworker.js` | STEP/IGES → üçgen ağ (iş parçacığı) |
| `web/lib/occt/` | occt-import-js 0.0.23 (LGPL-2.1): git'e girmez; `npm ci` sonrası `tools/occt_kopyala.mjs` kopyalar (Vercel derlemesi dahil). Docker imajında STEP için önce yerelde `npm ci` çalıştırılmalı. |

Testler: `web/test/test_uydum.js` (model okuma, düşmanca dosyalar, STEP, saklama, ayrılma) ve `web/test/test_producer.js` (9. bölüm).
