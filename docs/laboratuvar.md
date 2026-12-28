# Laboratuvar: deney merkezi, Ay görevi ve asteroit saptırma

Laboratuvar "ya şöyle olsaydı?" denemelerinin yeridir: bir şeyi ayarla, dene, sonucu gör. Başta yalnız asteroit saptırma buradaydı; Ay görevi üst çubukta ayrı bir dal olarak duruyor, Laboratuvar'daki "Ay görevi" kartı da kullanıcıyı Laboratuvar'dan çıkarıp o dala götürüyordu (aynı şey iki yerde). Ay görevinde profil, tarih, araç ve iniş güdümü seçilip Δv sonuçları karşılaştırıldığı için o da bir deneydir: artık Laboratuvar'ın içindedir ve üst çubuk iki dala indi. Bu belge yapıyı anlatır.

Eski saptırma sekmesinin sorunları (tek sayfada hedef, tarama, tablo, kütle, itki, tarih, yön alt alta; 368 px'lik panelde 5 sekmeli dar çubuk; "0 yakın geçiş" boş tablosu) §4'teki dört adımla çözüldü.

## 1. Gezinme ağacı

```
LS19
├─ Canlı Gökyüzü       gözlem: gerçek veri, gerçek saat (Takip · Uydular · Asteroitler · Fırlatmalar)
└─ Laboratuvar         deney: "ya şöyle olsaydı?"
    ├─ Görev tasarımı
    │   └─ Ay görevi            görev motoru: Görev → Araç ve güdüm → Uçuş → Sonuç
    ├─ Gezegen savunması
    │   ├─ Asteroit saptırma    gökyüzü motoru: Hedef → Yakın geçiş → İtki → Sonuç
    │   └─ Çarpma riski         gökyüzü motoru (yalnız panel): uyduların yeniden girişi · Sentry sanal çarpıcıları
    └─ Yörünge mekaniği
        └─ Lagrange noktaları   gökyüzü motoru (yalnız panel): Sistem → Enerji → Deney → Halo yörüngeleri
```

- İki dal üst çubukta eşit düğmelerdir (klavye: **M** ikisi arasında geçer; Laboratuvar'a dönünce açık deney korunur). Telefonda yalnız etkin düğmenin yazısı görünür.
- **Canlı Gökyüzü gözlem içindir** (gerçek veri, gerçek saat); **Laboratuvar deney içindir** (hedef seç, ayar değiştir, sonucu gör).
- **Varsayılan açılış Laboratuvar ana sayfasıdır** (deney listesi). Telefonda ilk açılışta deney paneli açık gelir (hangi deneyde olunduğu ve geri dönüş görünsün); panel düğmesiyle kapatılıp uçuş tam ekran izlenir.
- **Laboratuvar'ın gökyüzü deneyleri** (saptırma, çarpma riski, Lagrange) gökyüzü motorunu kullanır ama Canlı Gökyüzü'nün takip ve gözlemci etiketlerini çizmez; uydu bulutu yalnız Çarpma riski'nde görünür (konusu uydular). "Canlı göster" ayarına dokunulmaz: Canlı Gökyüzü'ne dönünce her şey eski hâlindedir. Son açılan alan ve deney sonraki ziyarette hatırlanmaz: simülatör hep Laboratuvar ana sayfasından başlar. Yenileme, geri düğmesi ve dil değişimi yeri korur.
- Deneyde başlığın solundaki **‹ Laboratuvar** düğmesi ya da **Esc** ana sayfaya döner (önce açık bilgi kartı ya da menü kapanır). **K** Ay görevinin Kontrol sekmesini açar.
- Açık bölüm görünen adrese yazılmaz; sekmenin geçmiş kaydında durur (`js/adres.js`). Aşağıdaki adresler bağlantı olarak çalışır (paylaşma düğmeleri bunları üretir), açıldıktan sonra çubukta kısalır.
- Adresler: `?mode=lab` (ana sayfa), `?mode=lab&exp=ay`, `?mode=lab&exp=saptirma`, `?mode=lab&exp=lagrange`, `?mode=sky`. Eski bağlantılar çalışır: `?mode=mission` ve Ay görevi sekmeleri (`?tab=gorev|kontrol|dv|grafik|yorunge|efemeris`) Laboratuvar › Ay görevi'ni, `?tab=saptirma` Asteroit saptırma'yı, Canlı Gökyüzü sekmeleri (`?tab=takip|uydular|asteroit|carpma`) Canlı Gökyüzü'nü açar. Çözüm saf bir işlevdedir (`labui.js` › `resolveView`), Node'da sınanır.

## 2. Mimari: iki motor, iki görünüm, deney kaydı

Görev motoru (fizik worker'ı, görev saati, görev efemerisi) ve gökyüzü motoru (gerçek saat, DE440 efemerisi, uydu/asteroit katmanları) birbirinden bağımsızdır; bu yapı **değişmedi**: fizik, tasarım, güdüm ve efemeris koduna dokunulmadı. Değişen yalnız hangi ekranda hangi motorun çalıştığıdır.

Eskiden görünümden motora eşleme sabitti (`view === 'mission' ? 'mission' : 'sky'`: Laboratuvar her zaman gökyüzü motorunu kullanıyordu). Şimdi **her deney kullandığı motoru kendisi bildirir** (`js/labui.js`):

```js
export const EXPERIMENTS = {
  ay:       { title: 'Ay görevi',         engine: 'mission', phoneOpen: false },
  saptirma: { title: 'Asteroit saptırma', engine: 'sky',     phoneOpen: true  },
};
engineFor(view, exp, cur)   // 'sky' → 'sky'; Laboratuvar'da deneyin motoru; ana sayfa (ya da bilinmeyen) → cur; ana sayfayı app.js merkezGokte() gökyüzü motoruna geçirir
```

- `app.js`'te `MODE` çalışan motoru (`mission` | `sky`), `VIEW` görünümü (`sky` | `lab`), `labui.page` açık deneyi tutar. `syncWorkspace()` motoru yalnız gerekince değiştirir (`switchEngine`); Laboratuvar ana sayfası ↔ Canlı Gökyüzü geçişi gökyüzü motorunu yeniden kurmaz.
- **Ana sayfa Canlı Gökyüzü'nün Dünya'sını gösterir** (`merkezde`, `merkezGokte`, `merkezKamera`): gerçek saat, aynı kamera, aynı günün bulutları. Görev motorunun ilk karesi yükleme örtüsünün altında çizilir, sonra gökyüzü motoruna geçilir. Uydu, asteroit ve fırlatma verisi ana sayfada inmez (`initSky` Canlı Gökyüzü'nde ya da gökyüzü deneylerinde kurulur). Gökyüzü kamerası başka bir şeye bakıyorsa (gözlemci, Ay, gezegen) ana sayfada varsayılan Dünya görünümü kullanılır, çıkınca eski kamera geri gelir.
- Görünürlük: `body[data-mode]` görünümü, `body[data-engine]` motoru, `body[data-exp]` deneyi taşır. Öğelerin `data-for` listesi (boşlukla ayrılmış) şunları alır: `sky`, `lab` (tüm Laboratuvar), `lab@mission` / `lab@sky` (Laboratuvar'da, o motor çalışırken). CSS'te üç kural vardır (`style.css`, "çalışma alanları"):

| Öğe | `data-for` | Ne zaman görünür |
|---|---|---|
| `#skyHud`, `#skyPanel` | `sky` | Canlı Gökyüzü |
| `#labPanel` | `lab` | Laboratuvar'ın her sayfası |
| `#hud`, `#manual`, `#controls` (görev çubuğu) | `lab@mission` | Ay görevi |
| `#skyControls` (kamera düğmesi; zaman denetimi yok, Canlı Gökyüzü hep gerçek zaman) | `sky lab@sky` | Canlı Gökyüzü ve gökyüzü motorundaki deneyler (saptırma, çarpma riski, Lagrange) |

- **Tek panel**: Ay görevi (eski `#panel`) Laboratuvar panelinin `#lab-ay` sayfasıdır (`.labpage.labtabs`: adım çubuğu sabit, sayfalar kendi içinde kayar). Başlık, geri düğmesi ve telefon davranışı her deneyde aynıdır. `ui.setTab` sekmeyi kendi grubunda değiştirir (sekme sayfasının ebeveyni: `#skyPanel`, `#lab-ay` ya da iç içe `#tab-ucus`); iç sayfa açılınca onu taşıyan adım da açılır. `ui.tab` görünen **yaprak** sayfadır (kare başına güncellenen Kontrol, Yörünge, Efemeris, Grafik buna bakar), saptırma adımlarıyla karışmaz.

| Dosya | İş |
|---|---|
| `js/labui.js` | Deney kaydı (`EXPERIMENTS`), `engineFor`, `resolveView` (saf), deney merkezi (ağaç), başlık/geri düğmesi |
| `js/app.js` | `setWorkspace(view, push, exp)` / `syncWorkspace()`: motor seçimi, `body` öznitelikleri, adres ve `localStorage` |
| `js/ui.js` | Ay görevi sayfaları (`missionform.js` yapılandırma, `missionlog.js` çizelge, `designinfo.js` tasarım ve Δv, `missioncharts.js` Grafik; Kontrol, Yörünge, Efemeris), HUD (`hud.js`), iç içe sekmeler; fizik worker'ıyla konuşma değişmedi |
| `js/ayui.js` | Ay görevi deneyinin dört adımı: adım özetleri, tamam/yeni işaretleri, sonuç kartı, adımlar arası düğmeler. Yalnız durumu okur; worker'a komut göndermez |
| `js/aymc.js` / `js/mcstats.js` / `js/mcwork.js` | Ay görevi dağılım denemesi: arayüz, saf özetler, iş parçacığı (`nominalrun.js` › `flyDispersed`) |
| `js/ayabort.js` / `js/abort.js` / `js/abortwork.js` | Görev iptali: Dünya'ya dönüş için en küçük Δv (tam kuvvet modeli), en iyi yakış anı |
| `js/moonsite.js` | Ay iniş yerleri: koordinat, yerel yarıçap, arazi kaynağı; `siteOf`, görüntülenen yer (`VIEW`) |
| `js/aytext.js` | Saf yardımcılar (DOM yok): adım özetleri, sonuç yargısı (temasın başarısı `mission.js` › `touchdown()` kararıdır, burada yeniden hesaplanmaz) |
| `js/deflectui.js` | Saptırma deneyi: 4 adım, grafikler, 3B yollar (hesap `deflectwork.js`'te, değişmedi) |
| `js/labtext.js` | Saf yardımcılar (DOM yok): düz dille biçim, itki zamanı seçenekleri, sonuç yargısı, adım özetleri, bağlantı ve geçmiş, belirsizlik metni |
| `js/intercept.js` / `js/lambert.js` | Önleme görevi: Lambert fırlatma penceresi (porkchop), C3 → çarpıcı kütlesi, B-düzlemi kayması |
| `js/keyhole.js` | Rezonans çemberleri (Valsecchi): karşılaşma geometrisi, geçiş sonrası a', çemberler |
| `js/uncert.js` | Saf belirsizlik hesabı: kütle/β modeli, JPL kovaryansı → B-düzlemi, çarpma olasılığı |
| `js/astui.js` | Yalnız asteroit kataloğu ve bilgi kartı; saptırmaya geçişi `openLab` ile yapar |
| `js/impact.js` + `js/impact*.js` | Yörünge bozunması: `impact.js` uydunun değerlendirmesi (`assessSat`) ve dışa açılan adlar; parçalar: Güneş etkinliği (`impactsolar`), atmosfer sütunu (`impactatmos`), sürükleme (`impactdrag`), Ay–Güneş çekimi (`impactlunar`), GP kaydı (`impactrecord`), ömür aralığı ve güven (`impactrange`), geçmiş analizi (`impacthistory`), liste ve Sentry (`impactlist`), biçim (`impactfmt`) |
| `js/lagrange.js` / `js/lagrangeui.js` | Lagrange noktaları: saf CR3BP hesabı (beş nokta, Jacobi, kararlılık, deney, halo özeti, bağlantı) ve arayüz (dört adım); harita `lagrangemap.js`, uzaklık grafiği `lagrangedist.js`, ortak çizim `lagrangedraw.js`, kart ve tablo yazıları `lagrangecard.js` |

## 3a. Görev brifingi: önce tasarla, sonra fırlat

Ay görevi artık hazır bir görevle park yörüngesinde açılmıyor. LS19 önce kullanıcıya görevi tasarlatıyor (`js/brifing.js`, saf mantık `js/brifingtext.js`).

- **Giriş:** sahnede yalnız Dünya var; araç, uçuş göstergeleri, deney paneli ve görev çubuğu gizli, üst çubuk duruyor. İki düğme: **Tasarlamaya başla** ve **Hazır görevi izle** (fragman).
- **Beş adım.** Her adımda LS19'un önerisi, gerekçesi ve bir **LS19 seçsin** düğmesi bulunur:
  1. **Nereye?** Altı Apollo iniş yeri. Kamera Ay'da seçilen yere döner ve yeri işaretler.
  2. **Ne zaman?** Hazır pencere (Ekim 2026), bugünden sonraki ilk pencere, Apollo 11 günü ya da başka bir gün.
  3. **Nasıl?** Altı profil. Süre ve Δv, hazır tasarımlardan gelir (`data/designs_default.json`). Sahnede Dünya–Ay sistemi ve Ay'ın yörüngesi görünür.
  4. **Neyle?** Roketler. Aracı Ay yoluna taşıyamayan roket seçilemez (`tliCapacity` iniş aracının kütlesinden küçükse). Araç ve iniş güdümü "Araç ve iniş güdümü" altında katlıdır. Tahmini tasarım süresi yazılır.
  5. **Brifing.** Görev burada bir kez tasarlanır (`startDesign`). Ardından özet gelir: iniş yeri, fırlatma ve iniş anı, süre, profil, roket, inişte Güneş, Δv bütçesi. Üç başlatma düğmesi vardır: **Rampadan fırlat** (kalkış canlandırması, sonra görev kendiliğinden sürer), **Yörüngeden başla** ve **Fragman olarak izle**. Tasarım başarısız olursa neden brifingde yazar ve seçimler değiştirilebilir.
- **Deneyler arası geçiş.** Deneye üç yerden aynı yoldan girilir (`app.js` › `enteredExp`):
  - merkezin listesi;
  - panel başlığının altındaki deney sekmeleri (`#labNav`; merkezde gizli);
  - brifing kartının tepesindeki seçici (`brifkabuk.js` › `BRIEF_NAV`; brifing açıkken panel gizli olduğundan geçiş buradan).

  Seçili deney adıyla geniş görünür, ötekiler simgeyle (adı üzerine gelince). Merkezden ya da seçiciden her girişte önce deneyin brifingi açılır; görüldüyse kısa "kaldığım yerden devam" kartıyla. Panel sekmesinin sonundaki **?** düğmesi (`#labBriefBtn`) bulunulan deneyin brifingini yeniden açar.
- **Araç ancak görev kurulunca görünür.** Açılışta arkada hazırlanan varsayılan görevin aracı (3B model, işaret, yörünge çizgisi, iz) ve uçuş göstergesi gizlidir (`HUB_HIDE`, `body.veh-off`); kamera Dünya'dadır. Araç şu durumlarda görünür (`setVehReady`): tasarım (Tasarla, roket ya da profil seçimi, brifing), Başlat, fragman, kalkış ya da Ay görevi bağlantısıyla gelmek. Merkezde araç her zaman gizlidir.
- **Gökyüzü motoruna ilk geçiş.** Gökyüzü o günün efemerisini indirirken kare çizilmez. Önceden görev motorunun son karesi (aracın yakın planı) tuvalde asılı kalıyordu ve brifing onun üstünde açılıyordu; artık tuval o süre boyunca temizlenir (`staleCleared`).
- **Ne zaman açılır** (`briefKind`): Laboratuvar'ın kendisi açılınca değil. Laboratuvar'da Ay görevinden başka deneyler de var, bu yüzden site deney merkezinde açılır. Merkezde görev göstergeleri, görev çubuğu ve yörüngedeki araç gizlidir. Brifing, merkezden **Ay görevi** seçilince açılır (sayfa başına bir kez).
  - Sayfa doğrudan Ay görevinde açılırsa (kayıtlı son deney ya da `?exp=ay`), K kısayolu ya da Lagrange deneyinden "bu profille uç" geçişi brifingi açmaz.
- **Kim görür:**
  - İlk kez gelen brifingle başlar.
  - Geri dönen, "Kaldığım yerden devam" ya da "Yeni görev tasarla" seçeneklerini görür (`localStorage` › `ls19.brifing`).
  - Bağlantıyla ya da ayarlı adresle gelen brifingi görmez: görev anahtarları (`date`, `profile`, `yer`, `roket`…), `tab`, `cine` ve `kurgu`. `?brifing=1` brifingi açar, `?brifing=0` kapatır.
  - Ay görevi panelinin Görev adımındaki **LS19 ile adım adım tasarla** düğmesi brifingi yeniden açar.
- **Kısayollar:** Esc bir adım geri gider; brifing açıkken uçuş kısayolları kapalıdır. Canlı Gökyüzü'ne ya da başka bir deneye geçince brifing kapanır.

### Aşama 2: Ay'da yer seçme, canlı tasarım, gerçek yol, gerekçeler

- **Ay'da yer seçme:**
  - Nereye adımında altı iniş yeri Ay'ın üstünde işaretlidir; işarete dokununca yer seçilir. Apollo 12 ile 14 yakın olduğu için Apollo 12'nin adı solda durur.
  - Görev tarihinde yer gecede olabilir (Ekim 2026'da yakın yüz hilal evresinde karanlıktır). Bu yüzden Ay bu adımlarda "stüdyo ışığıyla" aydınlatılır: ışık yerin batısından ~35° yükseklikten gelir, kabartma okunur. Her karede gerçek Güneş'e geri döner.
- **Canlı tasarım** (`app.js` › `briefDesign`):
  - Profil adımında altı profil seçilen iniş yeri, tarih, roket ve roketin rampasıyla iş parçacığında gerçekten tasarlanır. Önce seçili profil hesaplanır.
  - Kartlarda süre, Δv ve yakıt görünür: TLI ve iniş için gereken ve kademede olan. Kart durumları: sırada / hesaplanıyor… / bu pencerede yakınsamadı.
  - Sonuç ortak tasarım önbelleğine yazılır. Brifingin sonundaki "Görevi tasarla" aynı seçimle önbellekten gelir. Ölçüm: Hadley + Apollo, kurulum dahil 4,2 sn. Seçili profil hâlâ hesaplanıyorsa aynı hesap beklenir, iki kez hesaplanmaz.
  - Yer, tarih ya da roket değişince hesap baştan başlar; brifing kapanınca durur.
  - Ölçüm (yazılım çizimi, Hadley, 13 Ekim 2026): iki Apollo profili 15 sn içinde, NRHO 30 sn, L1 ~2 dk. Yükseltmeli ve L2 profilleri bu pencerede yakınsamaz (§3: bu iki birleşim bir sonraki pencereye kayar); kart bunu söyler ve son tasarım sonraki pencereyi dener.
- **Gerçek yol** (`designpath.js` › `missionPath`):
  - TLI yakışı ve Ay'a aktarma, tasarımın kendi kuvvet modeliyle (`flyTli` ile aynı) yeniden uçurulur. Halo profillerinde NRI'den sonra bir halo turu doğal hareketle (N-cisim) çizilir.
  - Yol Dünya–Ay dönen çerçevesinde örneklenir. Kartlarda üstten SVG olarak (çizime sığdırılır), sahnede 3B olarak; park ve Ay yörüngesi okunur olsun diye şematiktir.
  - Ay'a ulaşmayan yol çizilmez; yükseltmeli profilin TLI'ı ayrı yoldan gider, orada şematik çizim kalır.
  - Hazır (önbellekteki) tasarımın yolu ayrıca hesaplanır (`designwork.js` › `pathFor`).
- **Gerekçeler, sayılarla** (`brifingtext.js` › `reasons`):
  - enleme göre en küçük Ay yörüngesi eğimi;
  - en kısa ve en ucuz profile göre fark;
  - iniş yakıtı payı ya da "göreve göre boyutlandı";
  - roketin aracı kaç kat taşıdığı ve TLI yakıtı.
- **Görüntü kaydırma** (`setViewOffset`): cisim kartın arkasında kalmaz. Masaüstünde sağa, telefonda yukarı kayar; girişte başlık solda (masaüstü) ya da altta (telefon) kalır.
- **Telefon:** tutamak düğmesi listeyi tam ekrana büyütür ya da sahneyi gösterir.

### Video analizi (brifing baştan sona kaydedildi: masaüstü 1440×900, telefon 390×844)

Bulunan ve düzeltilen sorunlar:
- **Tasarımda tam ekran örtü:** tasarım sırasında siyah "Görev kuruluyor" örtüsü brifingin yerini alıyordu. Brifingdeyken örtü çıkmıyor; brifing kendi bekleme göstergesini gösteriyor.
- **Gereksiz arka plan hesabı:** öteki profillerin hesabı roket ve özet adımlarında da sürüyordu. Artık yalnız profil adımında hesaplanıyorlar, öteki adımlarda yalnız seçili profil hesaplanıyor. Profil adımına dönünce hesap kaldığı yerden sürüyor.
- **Roket adımında rastgele Dünya görüntüsü:** artık seçilen roketin rampası ortada ve işaretli ("Saturn V · KSC LC-39B"). Dünya, rampa gecede olabileceği için bu görünümde aydınlatılıyor.
- **Özette büyük boşluk:** yerine görev çizelgesi geldi: fırlatma, TLI, Ay yörüngesine (ya da halo yörüngesine) giriş, halodan ayrılış, iniş; T+ ve UTC ile.
- **Uzun durum metni:** "yakınsamadı" yazısı kartın başlığını sıkıştırıyordu. Kısa durum sağda, açıklama kart metninde.
- **İşaret çakışmaları:** Apollo 12 ↔ 14 ve 15 ↔ 17'nin adları üst üste biniyordu; batıdakinin adı sola alındı.
- **Telefonda cisimler sayfanın arkasında ya da kadraj dışında:** kamera dikey ekranda uzaklaşıyor (Dünya–Ay sistemi en çok 2,2 kat, cisim 1,75 kat), Dünya–Ay görünümü sola kayıyor.

### Aşama 4: Kendi aracımla (roket ve iniş aracı sayılarla, LS19 yolu ve yeri hesaplar)

Brifingin girişindeki **Kendi aracımla** düğmesi üç adımlık ayrı bir yol açar.

1. **Aracın.** İki form doldurulur:
   - Roketin üst kademesi: kuru kütle, yakıt kapasitesi, vakum itkisi, vakum Isp ve roketin yayımlanmış Ay'a (TLI) yük kapasitesi.
   - İniş aracı: kuru kütle, yakıt kapasitesi, itki, Isp.

   Alanlar gerçek bir roketin değerleriyle başlar (Başlangıç değerleri: Saturn V, SLS, Falcon 9, Falcon Heavy, Vulcan). LS19'un anında denetimi formun üstündedir:
   - dolu iniş aracı roketin taşıyabileceğine sığar mı;
   - dolu tankla Δv, Apollo profilinin gerektirdiğine (~2.876 m/s) yeter mi;
   - Ay'da itki/ağırlık yeterli mi.
2. **Nereye?** Altı iniş yeri bu araçla gerçekten, sırayla tasarlanır (Apollo profili, bugünden sonraki ilk pencere, iş parçacığında).
   - Sıra: önce en dar yakıt payı (iniş ya da TLI), sonra inişte Güneş'in 10°'ye yakınlığı (uzun gölgeler), sonra erken iniş.
   - Yetmeyen yer nedeniyle görünür: "iniş yakıtı eksik 50 kg" ya da "roket aracı Ay yoluna çıkaramaz".
   - Kullanıcı seçmediyse en iyi yer seçili kalır. Ay'daki işaretlerde her yerin inişteki Güneş yüksekliği yazar.
3. **Brifing.** Özet; iniş ve TLI yakıtı gereken / olan olarak verilir.

Bulgu: Ay yörüngesinin düzlemi iniş yerine göre seçildiği için Ay yörüngesine giriş (LOI) her yerde aynıdır (Ekim 2026: 827 m/s). Yakıt payları yerden yere eşit çıkar; fark tarihte ve ışıktadır. LS19 bunu gerekçesinde açıkça söyler.

Motor tarafı:
- **Kendi roketim (`rockets.js`).** Kimliği `OZEL`. Tanım `validCustom` ile doğrulanır, `setCustomRocket` ile kurulur. Park kütlesi öteki roketlerdeki gibi yayımlanmış yükten türetilir; kalkış canlandırması genel kademeninkidir, her rampadan fırlatılabilir.
- **Kullanıcının iniş aracı (`designconfig.js` › `validLander`).** Tankı doludur, dolu araç TLI'da taşınır. Gereken yakıt tanktan fazlaysa tasarım "İniş aracının yakıtı bu göreve yetmez: … (eksik … kg)" der. Araç tek kademe uçar: iki kademe modunda iniş kademesinin itkisi sabit olduğundan girilen itki kullanılmazdı.
- **Taşıma.** Yapılandırma (`cfg.ozel`, `cfg.lander`) önbellek anahtarına, panelin `getConfig`/`setConfig`'ine ve paylaşım bağlantısına (`ozel=kuru,tank,itki,Isp,yük`, `inis=kuru,tank,itki,Isp`) girer. Tasarım worker'ı roketi yapılandırmadan kurar.
- **Doğrulama (`test_ozelarac.js`).** SLS'in sayılarıyla tanımlanan roket, SLS'le kilogramına kadar aynı yakıtı verir (TLI 28.940 kg, gereken 7.510 kg). Fırlatma anı yalnız kalkış süresi kadar farklıdır.

### Kalkış ön yüklemesi (beklemesiz rampa görünümü)

Kalkış canlandırması önceden şunları bekliyordu: roket modeli (Saturn V GLB; SLS için ayrıca Mobile Launcher GLB), gökyüzü gölgelendiricisi, ardından rampa çevresinin uydu görüntüsü, kabartması ve OSM binaları. Ölçüm (yazılım çizimi): Saturn V ile "Kalkış" düğmesinden roketin rampada görünmesine **7,4 sn**.

Şimdi bunlar önceden, görünmez bir grupta hazırlanıyor (`ascentview.js` › `preloadAscent`):
- brifingin roket adımında, seçilen roket ve rampası için;
- her görev hazır olunca, boşta; veri tasarrufu açıksa yapılmaz.

`setAscent` aynı rampa için hazır grubu sahneye taşır; indirme ve çözme yapılmaz. Kalkış tanımı tek yerde üretilir (`ascentplay.js` › `ascentSpec`), böylece ön yükleme ile kalkış birebir eşleşir. Ölçüm: **0,07 sn**. Başka bir roket ya da rampa seçilince eski ön yükleme bırakılır.

Testler: `web/test/test_brifing.js`.

## 3. Ay görevi deneyi: dört adım

Saptırma deneyiyle aynı dil: numaralı adımlar, her adımın tek satırlık özeti, adımlar arası "Devam" düğmeleri. Farkı: Ay görevinde her zaman kurulu bir görev vardır (açılışta hazır tasarım yüklenir), bu yüzden adımlar kilitli değildir; adım çubuğu panelin üstünde sekme gibi durur ve uçuş aletleri büyük olduğu için akordeon yerine sayfa kullanılır. Etkin adım düğmesi genişler ki özeti okunsun; ötekilerin tam özeti üzerine gelince görünür.

| Adım | İçerik | Özet örneği |
|---|---|---|
| **1 Görev** | Profil, görev tarihi (Bugün / Apollo 11 / Ekim 2026), **Tasarla**, tasarım bilgisi; yörünge ayrıntıları (park ve Ay bekleme yörüngesi) "gelişmiş" altında katlı | `Apollo · 13 Eki 2026` |
| **2 Araç ve güdüm** | Araç kartları (İki kademe / Tek kademe; değişince görev önbellekteki tasarımla yeniden kurulur) ve iniş güdümü kartları (Optimal dengeli / serbest, ZEM/ZEV; uçuşta da değişir). Bunlar görev çubuğundaki **Uçuş ▾** menüsüyle aynı düğmelerdir (`data-vehicle`, `data-landing`): biri değişince öteki de değişir. Konik çözücü yüklenemezse not çıkar | `İki kademe · Optimal` |
| **3 Uçuş** | Alet sekmeleri: **Çizelge** (görev çizelgesi + olay günlüğü; olaya tıkla → atla), **Kontrol** (K), **Grafik**, **Yörünge**, **Efemeris**. Oynatma görev çubuğundadır (Başlat, zaman hızı, kamera, sinematik) | `Hazır: Başlat`, `T+1g 04:12`, `Uçuş bitti` |
| **4 Sonuç** | Sonuç kartı (İniş başarılı / Sert temas / Görev sona erdi; temas ölçüleri: iniş yerine uzaklık, dikey ve yatay hız, kalan yakıt, kullanılan Δv, nominale göre fark), **Başka profille dene**, **Güdümü değiştir**, **Baştan uçur**; altında Δv bütçesi ve profil karşılaştırması | `İniş ✓ · 304 kg yakıt` |

- İniş olunca 4. adımın numarası "yeni sonuç" diye işaretlenir; adım açılınca işaret kalkar.
- Sonuç kartındaki Δv toplamları Δv tablosuyla aynı tanımdır (yalnız nominali ve gerçekleşeni bilinen manevralar).
- Güvenli temas sınırları (dikey < 3 m/s, yatay < 1,22 m/s: Apollo LM iniş takımı tasarım sınırları 10 ft/s ve 4 ft/s) `mission.js`'tedir; `test_ayexp.js` metindeki sayıların oradakilerle aynı kaldığını denetler.
- Eski sekme kimlikleri korunur: `?tab=gorev` 1. adımı, `?tab=kontrol|grafik|yorunge|efemeris` Uçuş adımını o aletle, `?tab=dv` Sonuç adımını açar.

### İniş yeri seçimi

Görev adımındaki **İniş yeri**: Apollo 11 (Huzur Denizi), 12 (Fırtınalar Okyanusu), 14 (Fra Mauro), 15 (Hadley–Apennine), 16 (Descartes), 17 (Taurus–Littrow). Değiştirince Tasarla görevi o yere yeniden kurar: aydınlanma penceresi, LLO düzlemi (yerin enleminden küçük eğim olamaz), DOI/PDI, iniş güdümünün hedefi, temas.

- **Koordinatlar:** Wikipedia görev sayfalarının "Lunar lander › Landing site" satırı (LRO ölçümleri); Apollo 11'in koddaki değeri aynı kaynakla uyumlu.
- **Yerel yarıçap ve arazi:** Apollo 11 ölçülmüş 1735,47 km ve LOLA 16 ppd yaması (`data/site_dem.json`). Öteki yerlerde Ay küresinin çizildiği küresel LOLA dokusundan (`textures/moon_height.png`, 8 ppd) iniş noktasındaki yükseklik ve 0,125° adımlı arazi yaması (`data/site_dems.json`, `tools/ay_yerleri.py`; yalnız gerekince indirilir). Eşleme Apollo 11'in ölçülmüş yamasıyla doğrulanır (korelasyon 0,9986, ortalama fark 0,2 m, iniş noktasında 88 m): öteki yerlerin yarıçap hata payı ≈ ±0,1 km. Böylece fizik yüzeyi çizilen Ay'la tutarlıdır (ortalama yarıçap kullanılsaydı araç yayla yerlerinde km'lerce arazinin içine ya da üstüne inerdi).
- **Mimari:** yer tasarım nesnesinde (`MOONSITE`, yalnız varsayılan değilse; hazır tasarımlar ve önbellek anahtarları değişmez). Her `Mission` örneği yerini tasarımdan alır (`moonsite.js` › `siteOf`): görev worker'ı, nominal koşu ve Monte Carlo aynı yere iner. Ana iş parçacığı tek tutucudan (`VIEW`) okur; `app.js` görev hazır olunca günceller; sahne küredeki deliği, arazi yamasını ve işaretçiyi birlikte taşır, eski arazi yüklemelerini sıra numarasıyla atar. Kutup bölgeleri desteklenmez (|enlem| ≤ 30°).
- **Tüm profil × yer taraması** (13 Ekim 2026, 6 profil × 5 yer = 30): **24'ü doğrudan** tasarlanıp seçilen yere iner (0,0–0,1 m). 6'sında o aydınlanma penceresinde TLI tasarımı yakınsamadı; bir ve iki kameri ay sonraki pencerelerde yeniden denenince APOLLO11×A16, YUKSELTME×A15, NRHO×A14 ve L2×A15 yakınsadı (tarih geometrisi). Bu yüzden Apollo 11 dışındaki yerlerde **Tasarla** yakınsamayan pencereden sonra **en çok iki sonraki aydınlanma penceresini** dener (her denemede bağlam baştan kurulur, günlüğe yazılır; Görev adımı gerçek fırlatma tarihini gösterir). Gün/pencere taramaları ve profil karşılaştırması "bu tarih" içindir: yeniden denemez (`designMission(..., { retry })`). Apollo 11 dışında efemeris penceresi 200 gündür (`ephSpanDays`; varsayılan 120). **L2 halo × Apollo 12 ve × Apollo 17** ilk taramada üç ardışık pencerede yakınsamamış görünmüş ve bir süre kapatılmıştı; güncel kodla (her denemede bağlam baştan kurulur) yeniden denendi: 13 Ekim 2026 başlangıcıyla Apollo 12 bir sonraki pencerede (iniş 19 Aralık), Apollo 17 de bir sonraki pencerede (iniş 13 Ocak 2027) yakınsar ve seçilen yere 0,0 m iner. 15 Kasım ve 20 Aralık 2026, 20 Ocak, 1 Mart ve 1 Haziran 2027 ile 16 Temmuz 1969 başlangıçlarında ikisi de ilk denemede yakınsar. Kapalı kombinasyon yoktur: **30'un 30'u çalışır** (24'ü doğrudan, 6'sı bir ya da iki ay sonraki pencerede). Profil karşılaştırması, pencere taramaları ve ana tasarım seçili yeri kullanır.
- **Doğrulama** (`test/test_moonsite.js`): varsayılan yer bugünkü sabitlerle bit düzeyinde aynı (`test_nominalby` değişmedi); altı yerin hepsinde aydınlanma penceresi bulunur; Apollo 15 (26,1° K) tasarlanır, LLO'nun Ay ekvatoruna eğimi 27,2°, nominal uçuş seçilen yere 0,0 m, dağılımlı uçuş (TLI hatası + seyrüsefer) 0,3 m, Apollo 11 yerine 952 km; hiçbir modül yeri `mission.js`'in Apollo 11 sabitlerinden almaz.

### Paylaşılabilir bağlantı ve "Denemelerim" (Ay görevi)

Görev her kurulduğunda ayarları sekmenin geçmiş kaydına yazılır (yenilemede aynı görev); Sonuç adımındaki **Bağlantıyı kopyala** ayarları taşıyan adresi verir. Bağlantıyı açan kişide görev, tasarımdan önce aynı ayarlarla kurulur (`aytext.js` › `ayLinkFromState` / `ayStateFromLink`; `app.js` › `applyAyLink`). Bozuk ya da tanınmayan değerler atılır; anahtarlar saptırmanınkilerle çakışmaz (`test_ayexp.js` denetler) ve başka bir deneye geçilince adresten silinir.

| Parametre | Anlamı |
|---|---|
| `date` | **istenen** görev tarihi (YYYY-AA-GG). Tasarım sonraki aydınlanma penceresine kaydıysa açan tarafta da aynı kayma olur |
| `profile` | hazır profil (`APOLLO`, `APOLLO11`, `YUKSELTME`, `NRHO`, `L2`, `L1`) |
| `park`, `egim`, `ptur`, `ykn`, `yap`, `bekle`, `llo`, `lltur`, `halo`, `htur` | yalnız özel yörüngede (profil yoksa): park yüksekliği, eğimi, tur; yükseltme sayısı ve apojesi; Ay bekleme türü (`LLO`/`HALO`), LLO yüksekliği ve turu, halo türü ve turu |
| `yer` | iniş yeri (`A12`, `A14`, `A15`, `A16`, `A17`; yazılmazsa Apollo 11) |
| `roket`, `rampa` | fırlatma aracı (yazılmazsa genel kademe) ve rampa (LL2 kimliği; roket o rampadan fırlayamıyorsa atılır) |
| `arac`, `gudum` | `two`/`one` ve `opt`/`free`/`zem`; her zaman yazılır (açan kişinin kayıtlı tercihi farklı olabilir) |

Eski `?date=` ve `?profile=` bağlantıları eskisi gibi çalışır (yalnız profil uygulanır). Elle yapılan yakışlar, bozulmalar ve uçuşta atlanılan an bağlantıya girmez: bağlantı görevi kurar, uçuşu değil.

**Denemelerim**, bu tarayıcıda biten son 30 uçuşu (`localStorage` › `ls19.ayHist`) fırlatma tarihi, iniş yeri, düzen (profil, roket, araç, güdüm; elle inişse belirtilir), kalan yakıt, iniş yerine uzaklık ve sonuçla listeler; satıra dokununca görev o bağlantıyla yeniden tasarlanır. **CSV indir** temas hızlarını ve kullanılan Δv'yi de verir.

### Görev iptali: Dünya'ya dönüş (Apollo 13 sorusu)

Uçuş › Çizelge'deki **Dönüş Δv'sini hesapla**, aracın o anki durumunun kopyasıyla ayrı bir iş parçacığında (`abortwork.js` → `abort.js`) şu soruyu yanıtlar: şu an bir arıza olsa eve dönmek için en az ne kadar Δv gerekir?

- **Model:** tam kuvvet modeli (engine.js Propagator, N-cisim: Dünya + J2, Ay çekim alanı, Güneş). Ay yakınında Dünya merkezli iki cisimli Lambert yanlış sonuç verirdi; bunun yerine `designtransfer.js` › `shootImpulse`'daki gibi tam modelde hedefleme yapılır. **Hedef:** Ay'ın etki küresi dışında Dünya'ya dönüşte 40 km boşluk perijesi (Apollo giriş koridoru); atmosfer modellenmez, giriş arayüzü (120 km) anı kaydedilir.
- **Yöntem:** aday yönlerde (Ay'a ve Dünya'ya göre ileri/geri) büyüklük taraması (Ay'a bağlıysa kaçış eşiğinden başlar), ikiye bölme, sonra kısıt altında en küçük normlu Δv'ye yineleme (sayısal Jacobian). Ay'a bağlı kalan denemeler tümlenmeden elenir. **En iyi an:** bir yörünge periyodu (Ay'a bağlıysa; değilse 6 saat) boyunca 16 yakış anı, en iyisinin çevresi inceltilir.
- **Sonuç:** "Şimdi yakılırsa" ve "En iyi an" Δv'si, Dünya'ya giriş zamanı; aracın kalan Δv'si (roket denklemi, `telemetry.js` › `stageDvs`) ile karşılaştırılır: *Eve dönülebilir* / *Kalan Δv yetmez* / *Serbest dönüş*.
- **Doğrulama** (`test/test_abort.js`, Apollo profili): TLI'dan sonra 40,6 m/s, MCC-2'de 65,2 m/s; 110 km LLO'da şimdi olanaksız, en iyi an +39 dk'da **802 m/s** (4,9 günlük dönüş): kaçış alt sınırı 675 m/s ile Apollo 11 TEI'si 1.000,6 m/s (daha hızlı ~60 saatlik dönüş) arasında. Her çözümün 40 km perijesi bağımsız süzülmeyle denetlenir.
- **Sınırlar:** tek itkisel yakış (sonlu yakış kaybı yok), en çok 10 günlük doğrudan dönüş, giriş koridorunun yalnız perije koşulu; iniş sırasında (motorlu iniş) iptal değil, yörüngeden dönüş. **LLO ve çeviri yolculuğu için sınandı.** Halo/NRHO profillerinde (NRHO durumunda tek yakışlık en iyi dönüş ~804 m/s bulundu) en ucuz yol iki yakışlı, Ay yakın geçişinde güçlendirilmiş geçiş (Artemis) olabilir; arama bunu kapsamaz ve arayüz bunu "Kapsam" satırında söyler. NRHO apolünü etki küresinin dışına çıkabildiği için Ay'a bağlılık, Ay'a göre özgül enerjiyle (1,5 × etki küresine dek) belirlenir; pencere bir oskülatör periyottur (en çok 8 gün).

### Dağılım denemesi (Monte Carlo)

Sonuç adımındaki **Dağılım denemesi**, aynı görevi (tarih, tasarım, araç, iniş güdümü) tohumlu hatalarla 20/50/100 kez uçurur. Tek bir uçuşun başarısı şans olabilir; bu deneme güdümün ve aracın ne kadar güvenilir olduğunu ölçer.

- **Hata modeli** (`nominalrun.js` › `flyDispersed`): TLI kesme hatası (1σ, m/s; `mission.js` › `tliDisp`, varsayılan 1 m/s) rota düzeltmelerini (MCC) değiştirir; **seyrüsefer** "Gerçekçi" ise iniş güdümü gerçek durumu değil kendi kestirimini kullanır (`landnav.js`: PDI'da yer izleme hatası, IMU sapması ve gürültüsü, iniş radarı, arazi göreli seyrüsefer TRN, makullük sınaması). **Arıza** seçenekleri landnav.js'in arıza modelidir: TRN yok (Apollo gibi), altimetre 3 km altında susar, hız ölçer 2 km altında susar.
- **Koşu:** `mcwork.js` iş parçacıkları (en çok 4) tohumları paylaşır; her koşu ayrı mesajla döner, sonuç uçuş uçuş güncellenir. Görev worker'ına dokunulmaz: canlı uçuş etkilenmez. Aynı tohum bit düzeyinde aynı uçuştur (`test/test_aymc.js`).
- **Sonuç** (`mcstats.js`, saf): başarı oranı ve **Wilson %95 güven aralığı** (20/20 başarı "%100" değil, "≥ %84" demektir; yeşil: alt sınır ≥ %90), kalan yakıt (medyan, %90 aralığı, en az), MCC toplamı, iniş yerine uzaklık, temas hızları, toplam Δv, başarısızlık nedenleri; iniş noktaları ve 10-7-4 güvenli temas zarfıyla temas hızları grafiği. **Dağılım denemelerim** güdüm/araç/hata modeli birleşimlerini yan yana karşılaştırır (`localStorage` › `ls19.mcHist`).
- **Üç güdümü karşılaştır:** aynı tohum listesi (aynı TLI kesme hatası, aynı seyrüsefer hataları) Optimal (dengeli), Optimal (serbest) ve ZEM/ZEV ile uçurulur (`mcwork.js` › `landings`; `mcstats.js` › `compareGuidance`). Tablo her güdümün başarısını (Wilson aralığı), kalan yakıtını, ıskasını, temas yatay hızını ve **aynı tohum çiftlerinde ZEM/ZEV'e göre yakıt farkını** (medyan, %90 aralığı) verir: eşleştirme, farkı tohum gürültüsünden arındırır. Grafikte güdümler ayrı renktedir. Ölçü (Apollo, iki kademe, tohum 1–3): serbest optimal güdüm ZEM/ZEV'den ~34 kg fazla yakıt bırakır ama temas yatay hızı daha yüksektir (0,08–0,39 / 0,02–0,05 m/s); TRN kapalıyken iki güdüm de farklı tohumlarda hız zarfını aşar.
- Ölçü (Node, Apollo profili, optimal güdüm, iki kademe): bir uçuş ~3,5 s. Gerçekçi seyrüseferle iniş yerine uzaklık ~1 m; **TRN kapalıyken ~450–530 m** ve yatay hız zarfı aşılabilir (Apollo inişlerinin yüzlerce metrelik ıskalarıyla aynı büyüklük).

## 4. Saptırma deneyi: dört adım

Her adım katlanabilir bir kutudur: tamamlanınca tek satırlık **özete** iner ("99942 Apophis · Ø 340 m"), yalnız etkin adım açıktır, sonraki adımlar önceki bitene dek kilitlidir. Önceki adıma dönmek için başlığa tıklanır; üstteki bir adımı değiştirmek aşağıdakileri sıfırlar ya da "eski" diye işaretler.

| Adım | Kullanıcı ne yapar | Arayüz ne yapar |
|---|---|---|
| **1 Hedef** | Hızlı seçim çipi (Apophis, Bennu, Didymos, 2024 YR4: her biri neden ilginç olduğunu ipucu olarak taşır) ya da arama | Hedef kartı: sınıf, çap, MOID, Sentry olasılığı. MOID > 0,05 AB ise "yakın geçiş bulunamayabilir; Apophis gibi daha yakın bir hedef deneyin" uyarısı (önceden). Seçilince tarama kendiliğinden başlar |
| **2 Yakın geçiş** | Taranan geçişlerden birini seçer (en yakını önceden seçili ve "en yakın" rozetli) | Her geçiş bir kart: tarih, mesafe, "Ay uzaklığının 0,099 katı", v∞, JPL kataloğuyla uyum (✓). **Boş durum:** "Bu hedef taranan aralıkta Dünya'ya yaklaşmıyor" + **Taramayı 120 yıla uzat** ve **Başka hedef seç** düğmeleri. Tarama aralığı "Tarama aralığı" altında katlı |
| **3 İtki** | Yöntem (Kinetik çarpıcı / Sürekli itki), araç kütlesi ve hız (ya da kuvvet ve süre), **ne zaman** (geçişten 5 yıl / 2 yıl / 1 yıl / 3 ay önce çipleri), senaryo | İtki tarihi yerine "geçişten ne kadar önce" sorulur; tarama başlangıcından önceye düşen seçenekler hiç sunulmaz. **Senaryo:** *Gerçek yörünge* (itki nominal geçişi nasıl değiştirir?) ya da *Çarpacak olsaydı* (B = 0: bu itki Dünya'yı kurtarmaya yeter mi?). Çap, yoğunluk, β, yön, tarih "Gelişmiş"te. Hatalar hesaptan önce düz dille söylenir ("İtki süresi yakın geçişe kadar bitmeli") |
| **4 Sonuç** | Okur; "3B'de göster", "İtkiyi değiştir" | Karar kartı (yeşil/kırmızı/mavi), ölçek çubuğu (çarpacak olsaydı), **"ne kadar gerekir?" cümlesi** ("≈ 260.000 kg'lık bir çarpıcı"), B-düzlemi grafiği, tüm ayrıntılar katlı (tablo, önceden uyarı eğrisi, fizik notu, DART doğrulaması). Ayarlar sonradan değişirse sonuç "eski" olarak işaretlenir ve **Yeniden hesapla** önerilir |

### Saptırma brifingi: LS19 denemeyi adım adım kurdurur

Deney merkezinden **Asteroit saptırma** seçilince önce brifing açılır (`js/brifsaptirma.js`, saf mantık `js/brifsaptirmatext.js`; ortak kabuk `js/brifkabuk.js`). Hesabın tamamı deneyin kendi motorundadır: brifing DeflectUI'nin arayüzünü sürer (hedef, tarama, geçiş, yöntem, önleme çözümü, hesap), panel aynı durumu gösterir. Brifing kapanınca deney panelde sürer. Giriş kartındaki **Paneli kendim kullanayım** brifingi atlar.

1. **Hangi asteroit?** Hızlı hedefler (Apophis, Bennu, Didymos, 2024 YR4) çap ve MOID'leriyle listelenir. Arkada Güneş sistemi görünür ve hedefler işaretlidir; işarete dokununca seçilir. Katalogda arama da var. Seçilince 50 yıllık tarama kendiliğinden başlar.
2. **Ne zaman?** Taranan yakın geçişler listelenir.
   - LS19, çarpıcı fırlatmaya yetecek zamanı (en az 1 yıl) olan en yakın geçişi önerir.
   - Gerekçeler sayılarla gelir: uzaklık (Dünya yarıçapı ve Ay uzaklığı olarak), göreli hız, kalan süre, yakalama yarıçapı.
   - Sahne Dünya yakınıdır: geçişin gerçek yolu (iş parçacığında tam tümleme, ±4 gün), yer eşzamanlı kuşak ve Ay'ın yörüngesi.
   - Senaryo da bu adımda seçilir: gerçekte çarpmayan geçişte varsayılan "çarpacak olsaydı"dır.
3. **Nasıl?** Üç yöntemin hız değişimi karşılaştırılır.
   - Kinetik çarpıcının değeri varsayılan DART kütlesinden değil, bugün uçan roketlerin en iyi önleme çözümünden gelir: fırlatma penceresi geçiş seçilince arka planda hesaplanır.
   - Apophis 2029'da SLS ile 9,8 mm/s'e karşılık 1 N sürekli itkiyle 0,59 mm/s.
4. **Neyle?** Kinetik çarpıcıda tüm roketler için önleme çözümü tek örgüden gelir. Lambert örgüsü bir kez çözülür, roketler yalnız taşıdıkları kütleyle ayrışır (`intercept.js`, `caps`).
   - Her roket için fırlatma günü, çarpıcı kütlesi, çarpma hızı ve kayma gösterilir; kayma yakalama yarıçapına oranla verilir.
   - LS19 yalnız bugün uçan roketlerden öneri yapar. Saturn V karşılaştırma için listede kalır ve "tarihî" diye işaretlidir.
   - Öteki yöntemlerde bu adım itki zamanını sorar (yakın geçişten 10 yıl … 3 ay önce).
5. **Brifing.** Saptırma hesaplanır. Ardından karar kartı (kurtarır / yetmez), özet, çizelge (fırlatma → çarpma → yakın geçiş), belirsizlik ve "ne kadar gerekir?" cümlesi gelir.
   - **3B'de yolu izle:** nominal ve saptırılmış yollar Dünya yakınında çizilir.
   - **Ayrıntılar panelde:** B-düzlemi, önceden uyarı eğrisi ve tablo panelde açılır.

Örnek: Apophis, 13 Nisan 2029, çarpacak olsaydı. SLS ile 2027 Ağustos'ta fırlatılan 9.434 kg'lık çarpıcı geçiş noktasını 572 km kaydırır. Gereken 13.773 km'dir (%4). Sonuç **Bu itki yetmez**: 2,4 yıllık uyarı süresi bu kütle için çok kısa.

### Sonuç nasıl okunur

| Senaryo | Durum | Karar |
|---|---|---|
| Çarpacak olsaydı | kayma ≥ yakalama yarıçapı (bE) | **Dünya kurtulur**: "… farkla ıskalar" |
| Çarpacak olsaydı | kayma < bE | **Bu itki yetmez**: "%42 sağlandı; daha erken ya da daha güçlü deneyin" |
| Gerçek yörünge | nominal çarpıyor, saptırılmış ıskalıyor | **Çarpma önlendi** |
| Gerçek yörünge | nominal ıskalıyor, saptırılmış çarpıyor | **Saptırma çarpmaya yol açtı** |
| Gerçek yörünge | ikisi de çarpıyor | **Yine çarpar** |
| Gerçek yörünge | ikisi de ıskalıyor | **Dünya'yı ıskalamaya devam eder** (mesafe önce → sonra) |

Çarpma riski deneyindeki sanal çarpıcılar (Sentry) için "Laboratuvarda dene" düğmesi senaryoyu **Çarpacak olsaydı** olarak önceden seçer. Kuvvet modeli: Güneş, gezegenler, Ay, Plüton (DE440s), Güneş 1PN, yakın geçişte Dünya J2 ve JPL çözümünün kütleçekimsel olmayan parametreleri (Yarkovsky A2; hedef kartında gösterilir, katalog öğeleriyle çalışan hedeflerde yoktur). Güneş 1PN terimi Güneş merkezli hızla yazılır; tümleyici toleransı 1e-13 / 1e-5 km / 1e-12 km/s'dir (gevşek değerlerle taramayı 1905'ten başlatmak 2029 mesafesini 19.400 km oynatıyordu, şimdi ~100 km; 1980'den başlatınca 0,7 km). `test_deflect.js`: Apophis 2029 JPL CAD ile 0,2 km, 2051 JPL'in 1σ'sının 0,13 katı içinde (10.600 km; 2029 geçişi 0,1 km'lik model farkını ~75.000 kat büyütür), bağımsız bir tümleyiciyle (SciPy DOP853 + jplephem) 0,05 km içinde.

**Sürekli itki ve çekim traktörü:** kaymanın birim Δv'ye oranı itki süresince ∫S(t)·u(t)dt ile bulunur (S(t) en çok 4 günde bir örneklenir); "ne kadar gerekir?" cümlesindeki kuvvet ve araç kütlesi buradan gelir: uygulanınca kayma tam bir yakalama yarıçapıdır. "En etkili yön" itki boyunca yeniden hesaplanır (u ∝ S(t)ᵀb̂).

### Sonraki geçişler ve anahtar delikleri

Büyük bir yakın geçiş (Apophis 2029: 38.000 km) asteroidin yörüngesini değiştirir; itki o geçişi kurtarıp asteroidi yıllar sonraki bir çarpmaya götürebilir. Gerçek yörünge senaryosunda worker, yakın geçişten sonra nominal ve saptırılmış yörüngeyi 50 yıl (en çok 2149) tümler ve 0,05 AB'den yakın geçişleri listeler (**Sonraki yakın geçişler** tablosu). Yargı buna göre genişler: saptırılmış yörünge ileride çarpıyor, nominal çarpmıyorsa **"Saptırma ileride çarpmaya yol açar"** (kırmızı); nominaldeki ileriki bir çarpma kalkıyorsa **"İleriki çarpma önlendi"**.

B-düzlemi grafiğindeki mor çemberler **rezonans çemberleridir** (`keyhole.js`, Valsecchi vd. 2003): geçiş noktası geçiş sonrası yarı büyük ekseni belirler; a'^(3/2) = k/h olan noktalar ζ ekseni üzerinde merkezli bir çemberdir ve oradan geçen asteroit k yıl sonra Dünya'ya yeniden yaklaşır. Anahtar delikleri bu çemberlerin üzerindeki dar bölgelerdir; karar çemberlerden değil tam tümlemeden çıkar. Doğrulama (`test/test_keyhole.js`): Apophis'in 2029 sonrası a'sı Valsecchi ile 1,1034, tam tümlemeyle 1,1031 AB; 7:6 çemberine konan bir yörüngede a' 1,1079 AB (rezonans 1,1082) ve 7 yıl sonra Dünya'ya 3,7 milyon km'ye yaklaşır.

### Çekim traktörü ve parçalanma sınırı

- **Çekim traktörü** (üçüncü yöntem; Lu ve Love 2005): araç asteroidin yanında durur ve onu kütle çekimiyle çeker. Kuvvet serbest bir sayı değildir: F = G·M·m/d², d = k·R (araç kütlesi m, uzaklık yarıçapın k katı, en az 1,2). Asteroide verdiği ivme G·m/d² **asteroidin kütlesinden bağımsızdır**; bu yüzden belirsizlik kutusunda yalnız çap (uzaklık) belirsizliği vardır. Tümleme sürekli itki koluyla aynıdır (`deflectwork.js`); "ne kadar gerekir?" cümlesi gereken araç kütlesini verir: m = F_gereken·d²/(G·M). Örnek: 20 t, Apophis'in merkezinden 340 m → F ≈ 0,46 N.
- Eşik aşılınca karar kartı "Asteroit parçalanır" der (kayma ne olursa olsun "Dünya kurtulur" denmez), ıskalama olasılığı verilmez; brifing o roketi işaretler ve önermez (`labtext.js` › `verdictOf`, `brifsaptirmatext.js` › `recommendRocket`).
- **Parçalanma** (kinetik çarpma): çarpmanın özgül enerjisi Q = ½·m·U²/M, felaket boyutunda parçalanma eşiği Q*_D ile karşılaştırılır (Benz ve Asphaug 1999, bazalt, 5 km/s: Q*_D = 9,0×10⁷·(R/1 cm)^−0,36 + 0,5·ρ·(R/1 cm)^1,36 erg/g). Q ≥ %10·Q*_D "Parçalanma riski" (moloz yığınlarında eşik birkaç kat düşük olabilir, Jutzi vd. 2010), Q ≥ Q*_D "Asteroit parçalanır: saptırma modeli geçersiz". DART: Q = 2,5 J/kg, Q*_D ≈ 384 J/kg (%0,7). Ayrıntı tablosunda Q / Q*_D satırı vardır.

### Önleme görevi: çarpıcı hangi roketle, ne zaman?

Kinetik çarpıcının kütlesi, çarpma hızı ve yönü serbest sayılar değildir: Dünya'dan asteroide giden yörüngeden gelirler. İtki adımındaki **Önleme görevi** bölümü bunu hesaplar (`intercept.js`, `lambert.js`; worker'da `porkchop` komutu):

- **Örgü:** fırlatma günü × uçuş süresi (30–900 gün), ortak adımla (tarama aralığına göre 2+ gün, en çok ~25.000 hücre: 2,3 yılda 6, 36 yılda 22 gün; en iyi çözüm sonra birer güne dek sıklaştırılır, `sikistir`; varış = fırlatma + süre aynı örgüde). Her hücrede Güneş merkezli iki cisimli **Lambert** yörüngesi: Dünya'nın fırlatma günündeki konumundan asteroidin (N-cisim, Yarkovsky dahil) varış günündeki konumuna.
- **Kalkış:** v∞ = v₁ − v⊕, C3 = |v∞|². Roketin o C3'te taşıyabileceği kütle `rockets.js` › `c3Capacity`: park yörüngesindeki toplam kütleden (yayımlanmış TLI/GTO başarımı) üst kademenin roket denklemiyle, tank sınırıyla. Kaba kestirimdir; yayımlanmış gezegenlerarası başarım eğrisi değildir.
- **Varış:** çarpıcının asteroide göre hızı U = v₂ − v_ast. Momentum aktarımı başa baş çarpma kabulüyle Δv = β·m·U/(M + m), **yönü U'nun yönü** (yön seçiminde "Önleme yörüngesinden").
- **Etki:** yakın geçişte B-düzlemi kayması |S(t)·Δv|, S = J·Φ(CA, t) (durum geçiş matrisi; aynı önceden uyarı eğrisindeki gibi). Grafikte renk kayma/yakalama yarıçapı oranıdır; en iyi çözüm çemberle, kurtaran bölge beyaz sınırla işaretlenir. Kütle ya da β sonradan değişirse pencerenin eski olduğu yazılır. **Bu çözümü kullan** kütleyi, çarpma hızını, çarpma gününü ve yönü itki alanlarına yazar; **Hesapla** tam tümlemeyle sonucu verir.
- **Doğrulama** (`test/test_intercept.js`): DART (fırlatma 24 Kasım 2021, Didymos çarpması 26 Eylül 2022): Lambert çarpma hızı **6,167 km/s**, ölçülen 6,145 km/s (DART ara manevralar yaptı); C3 6,2 km²/s². Apophis 2029 örgüsünün en iyi hücresinde öngörülen kayma, Δv o anda uygulanıp yakın geçişe tam tümlenince aynı (149,5 / 149,5 km). C3 = −2'de kapasite TLI kapasitesine eşittir.
- **Sınırlar:** Dünya'nın çekim kuyusundan çıkış, fırlatma yerinin enlemine göre kalkış asimptotu sapması (DLA), çoklu tur, ara manevralar ve terminal güdüm modellenmez; β çarpma noktasının yüzey normalinin U boyunca olduğu kabulüyle uygulanır.

### Belirsizlik: olasılıklı sonuç

Karar kartı nominal çözümü söyler; altındaki **belirsizlik kutusu** aynı denemenin olasılığını verir (`uncert.js`, saf; `test/test_uncert.js`):

- **İtkinin belirsizliği:** hız değişimi Δv log-normal kabul edilir. Kinetik çarpmada Δv = β·m·U/(M+m) olduğundan iki kaynak vardır: momentum artış çarpanı β (1σ %28; DART'ta β 2,2–4,9, Dimorphos'un bilinmeyen yoğunluğuna göre: Cheng vd. 2023) ve asteroidin kütlesi. Kütlenin belirsizliği verinin türüne göre seçilir: ölçülmüş GM (SBDB σ'sı), ölçülmüş çap (SBDB σ'sı, yoksa %10) ile tahmini yoğunluk (1σ %35; ölçülmüşse %16), yalnız mutlak parlaklık (albedo bilinmiyor: çapta 1σ %42, kütlede ~×2,9). Sürekli itkide yalnız kütle.
- **Yörünge belirsizliği:** JPL SBDB kovaryansı (`cov=mat`: kuyrukluyıldız öğeleri e, q, tp, Ω, ω, i ve kestirilmişse A1, A2) Kartezyen duruma (sayısal Jacobian), kovaryans devrinden yakın geçişe durum geçiş matrisiyle, oradan B-düzlemine taşınır. A1/A2'nin yakın geçişteki duruma duyarlılığı merkezî farkla (±1σ, kovaryans devrinden tümlenerek) eklenir: Σ_B = G₈·C₈·G₈ᵀ, G₈ = [J·Φ·Jx | J·∂y/∂A1 | J·∂y/∂A2] (`uncert.js` › `nongravSens`, `bplaneCov8`).
  - **Gerçek JPL yanıtıyla doğrulama** (`test/fixtures/sbdb_99942_cov.json`, Apophis çözüm 220, kovaryans devri 2021-01-01): 2021 öğeleri 2026'ya taşınınca çözümün kendi 2026 öğelerinden 1,1 km farklı (birimler doğru). 2029 en yakın geçiş mesafesinin 1σ belirsizliği motorda **1,093 km**, JPL CAD'in 3σ aralığından (dist_max − dist_min)/6 = **1,093 km**.
  - **Bulgu:** A1/A2 atılıp yalnız öğelerle (6×6) taşınırsa aynı belirsizlik **17,3 km** çıkar (16 kat fazla): A1 öğelerle güçlü ilişkilidir, atılamaz. Worker bu yüzden tam kovaryansı kullanır.
  - Doğrusal taşıma ayrıca 150 örneklenmiş yörüngenin tam tümlemesiyle sınandı (yapay kovaryans; büyük eksen %5, açı 0,1° içinde).
- **Çarpma olasılığı:** geçiş noktası = nominal + yörünge hatası + k·kayma (k = Δv/Δv₀, log-normal) dağılımının yakalama dairesinde kalan kısmı, sayısal tümlevle (önceleri 4.000 örnekti: %0,025'in altı "%0" görünüyordu; Sentry olasılıklarının çoğu daha küçüktür). *Gerçek yörünge*: itkisiz ve itkili çarpma olasılığı; *çarpacak olsaydı*: ıskalama olasılığı ve **%95 güvenle** kurtarmak için gereken Δv ile çarpıcı kütlesi (Δv_req·e^{1,645σ}). Yeşil ≥ %95, sarı %50–95, kırmızı < %50.
- B-düzlemi grafiğinde turuncu kalın çizgi kaymanın %5–95 aralığı, elipsler yörünge belirsizliği (1σ ve 3σ). Kayma büyükse Dünya ve yakalama dairesi ayrı bir yakın planda çizilir; etiketler birbirine değmeyecek yere yazılır (`etiketYeri`).
- Süre eğrisi 100 günden uzakta 30 günde bir örneklenir: yalnız logaritmik 48 noktayla yörünge dönemindeki salınım kayboluyordu (Bennu, 4.194 gün: eğri 11,8 km, tam tümleme 2,1 km).
- 0,02 AB'den uzak geçişlerde B-düzlemi sayıları yaklaşıktır (Güneş'in çekimi hiperbolü geçiş boyunca değiştirir; Didymos 2123: tam 11,6 km, doğrusal 4,7 km); sonuç bunu yazar.

Kovaryans biçimi (`covFromSbdb`: `labels`, tam ya da alt üçgen `data`, `epoch`, `elements`) gerçek JPL yanıtıyla doğrulandı; yanıt kovaryans içermezse ya da bozuksa yalnız itkinin belirsizliği hesaplanır ve arayüz bunu söyler. Tarayıcı denemesi `cov=mat` isteğine gerçek yanıtın kovaryans bloğunu ekler.

### Paylaşılabilir bağlantı ve "Denemelerim"

Her hesap, deneyin tüm ayarlarını sekmenin geçmiş kaydına yazar; **Bağlantıyı kopyala** ayarları taşıyan adresi verir. Bağlantıyı açan kişide hedef kendiliğinden seçilir, aynı aralık taranır, aynı günün yakın geçişi ve aynı itki kurulur ve sonuç hesaplanır (katalog yüklenince). Parametreler (`labtext.js` › `linkFromState` / `stateFromLink`; bozuk ya da tanınmayan değerler atılır):

| Parametre | Anlamı |
|---|---|
| `hedef` | SBDB tanımı (`99942`, `2024 YR4`) |
| `bas`, `yil` | tarama başlangıcı (YYYY-AA-GG) ve süresi (1–120 yıl) |
| `gecis` | yakın geçişin günü (UTC) |
| `yontem` | `kin` (kinetik: `m`, `U`, `beta`), `sur` (sürekli: `F`, `gun`) ya da `cek` (çekim traktörü: araç kütlesi `m`, uzaklık/yarıçap `k`, süre `gun`) |
| `itki`, `yon`, `senaryo` | itki günü, yön (`along`, `anti`, `best`, `radial`, `normal`, ya da önleme yörüngesinden `vec`), `gercek` ya da `varsayim` (çarpacak olsaydı) |
| `yv` | yalnız `yon=vec`: önleme görevinin çarpma yönü (ICRF birim vektör, `x,y,z`) |
| `D`, `rho` | yalnız kullanıcı çapı/yoğunluğu değiştirdiyse |

Örnek: `?mode=lab&exp=saptirma&hedef=99942&gecis=2029-04-13&yontem=kin&m=5000&U=6.1&beta=3.6&itki=2027-04-13&yon=along&senaryo=varsayim`. Başka bir deneye geçilince bu parametreler adresten silinir (`app.js` › `syncWorkspace`).

**Denemelerim**, bu tarayıcıda hesaplanan son 30 denemeyi (`localStorage` › `ls19.dfHist`) hedef, geçiş, itki, önceden uyarı süresi, kayma / gereken kayma ve kararla listeler; satıra dokununca deneme yeniden kurulup hesaplanır. **CSV indir** tabloyu (bağlantılarıyla) tablolama programlarına verir.

## 5. Lagrange noktaları deneyi

İki cismin (Dünya–Ay, Güneş–Dünya ya da kütle oranı serbest varsayımsal bir sistem) çekimiyle dönen çerçevenin merkezkaç etkisinin dengelendiği beş nokta. Soru: **bir aracı noktaya küçük bir hatayla bırakırsak orada kalır mı?** Model dairesel kısıtlı üç cisim problemidir (CR3BP; dönen çerçeve, boyutsuz birimler: uzunluk iki cisim arası, zaman 1/n, μ = m₂/(m₁+m₂)). Hesap `lagrange.js`'te (saf), tümleyici ve halo aileleri mevcut `cr3bp.js` / `halo.js`'ten; bu modüllere dokunulmadı (Ay görevinin hazır tasarımları bit düzeyinde aynı). Deney paneldedir: panelin üstündeki **dönen çerçeve çizimi** kaydırırken yerinde kalır ve açık adıma göre değişir; 3B sahnede çizim yoktur (sahneler eylemsiz çerçevededir). Motor gökyüzüdür: görev çubuğu gizlenir, zaman/kamera çubuğu kalır.

| Adım | İçerik |
|---|---|
| **1 Sistem** | Dünya–Ay (μ = 0,01215), Güneş–Dünya (μ = 3,04·10⁻⁶; Dünya–Ay kütle merkezi küçük cisim) ya da **Varsayımsal** (μ kaydırıcı, 10⁻⁷–0,5, Dünya–Ay ölçeğinde). Beş noktanın küçük cisme uzaklığı, Jacobi sabiti ve kararlılığı: kararsızsa e-katlanma süresi, kararlıysa salınım periyodu (doğrusallaştırılmış dinamik, Szebehely 1967) |
| **2 Enerji** | Jacobi sabiti C (dönen çerçevede korunan enerji, C = 2Ω − v²) kaydırıcısı ve C(L1)…C(L4) düğmeleri; araç 2Ω < C bölgelerine giremez (gri). Hangi "kapının" açık olduğu düz dille: kapalı → L1 açık (iki cisim arası) → L2 açık (sistemden çıkış) → L3 açık → her yer (TLI'dan sonraki Apollo durumu C ≈ 1,7: C(L4) = 2,988'in altında, yani Ay'a giden araçlar için enerji kapıları zaten açıktır) |
| **3 Deney** | Nokta (L1–L5), konum hatası (km), hız hatası (m/s), yön (x: iki cismi birleştiren doğru, y: yörünge yönü, z: düzleme dik), süre. Tam tümleme (DOPRI5, Jacobi kayması 10⁻¹² mertebesi), cisme çarpma ya da kaçışta durur. Yargı kartı: **"L1 noktasında kalmaz"** (yakın sınırı: küçük cisme L1 uzaklığının yarısı, Dünya–Ay ≈ 29.000 km, Güneş–Dünya ≈ 750.000 km), **"L4 noktası çevresinde kalır"** (yalnız kararlı noktada; kararsız noktada süre kısa geldiyse **"L3 noktasından henüz ayrılmadı"**), "Ay'a düşer", "Sistemden kaçar", başlangıç cismin içinde ya da sistemin dışındaysa bunu söyler; doğrusal kuramın e-katlanma süresi ile tümlemeden ölçülen (hatanın 10 katından 100 katına büyüme süresi) yan yana; noktaya uzaklık–zaman grafiği (logaritmik, kesikli çizgi doğrusal kuram). Sayı alanları ondalık virgülü de noktayı da okur |
| **3 › Düzenli düzeltme** | "Düzenli düzeltme yap" açıkken (yalnız L1, L2, L3; Güneş–Dünya L3'ünde hata onlarca yılda büyüdüğünden yok) girilen konum ve hız hatası her ölçümün 1σ hatasıdır; araç seçilen aralıkla ölçülür ve hatanın kararsız kipe düşen payını sıfırlayan en küçük yakışla düzeltilir (`lagrange.js` › `runKept`). Yargı: **"L2 noktasında tutulur / tutulamaz"**; düzeltme sayısı, yılda gereken Δv (tümleme ve kapalı biçim), en az yakıt isteyen aralık (e-katlanmanın 1,11 katı) |
| **4 Halo yörüngeleri** | Yalnız Dünya–Ay: L1 kuzey ve L2 güney aileleri (düzleme dik genlik Az), NRHO 9:2 (Gateway istasyonu için seçilmişti; NASA istasyonu Mart 2026'da durdurdu). Periyot, Ay'a en yakın/uzak, kararlılık indeksi ν, bir periyot sonra kapanma; üç izdüşüm. Üye Ay görevinin bir profiliyle aynıysa (L1 Az 10.000, L2 Az 13.000, NRHO) **"Ay görevinde bu bekleme yörüngesiyle uç"** Ay görevini o profille tasarlar |

**Bağlantı:** `sistem` (`em`/`se`/`ozel`), `kutle` (yalnız varsayımsal μ), `nokta`, `sapma` (km), `hata` (m/s), `yonu` (`x`/`y`/`z`), `sure` (gün), `enerji` (C), `aile` (`1`/`2`/`nrho`), `genlik` (km), `duzeltme` (düzeltme aralığı, gün; varsa düzeltme açık). Bağlantıyla gelince deney kendiliğinden koşar. Anahtarlar saptırma ve Ay görevininkilerle çakışmaz, deneyden çıkınca adresten silinir.

**Doğrulama** (`test/test_lagrange.js`, analitik ve yayımlanmış değerler, ağ yok):
- beş noktada potansiyelin eğimi < 10⁻¹² (üç sistemde); L4/L5 (½ − μ, ±√3/2); L1/L2 `cr3bp.js` › `xL` ile aynı;
- Jacobi: C(L4) = 3 − μ(1−μ), C1 > C2 > C3 > C4; Dünya–Ay 3,18834 / 3,17216 / 3,01215 / 2,98800 (yayımlanmış değerler, 5 basamak);
- Dünya–Ay L1 Ay'dan 58.071 km, L2 64.573 km; Güneş–Dünya L2 Dünya'dan 1,51 milyon km; μ → 0'da L1/L2 uzaklığı Hill yarıçapına (μ/3)^(1/3) yaklaşır;
- Routh ölçütü: μ_R = 0,03852; sınırın %2 altında L4 kararlı, %2 üstünde kararsız;
- e-katlanma: Dünya–Ay L1 1,48 gün, Güneş–Dünya L2 23,4 gün; tümlemede ölçülen büyüme doğrusal kuramla %3 içinde; kuramın çıkış süresi τ·ln(yakın / (k·hata)), k ilk hatanın kararsız kipe düşen payı (`unstableShare`; x yönünde L1 0,66, L2 0,79, L3 16; z yönünde 0), Dünya–Ay L1, L2, L3'te tümlemeyle %3 içinde;
- deney: ayrılış, çarpma ve kaçış anları bağımsız 128 bitlik Taylor tümlemesiyle aynı (424 deney, medyan fark 2·10⁻¹⁰ gün; en büyük fark yakın geçişlerden sonraki kaotik yolda 0,07 gün); L4'e 100 km hatayla bırakılan araç bir yıl < 5.000 km içinde salınır, μ = 0,05'te aynı deneyde ayrılır;
- noktada kalma: yıllık Δv kapalı biçimle %5 içinde, √(2/π)·s·√(1 + e^(2λΔ))/√(1 + σ²)/Δ (s: ölçüm hatasının kararsız kipteki payı, Δ: aralık); 1 km ve 1 mm/s hatayla Güneş–Dünya L2'de 26 günde bir 0,042 m/s/yıl; 1 km ve 1 cm/s hatayla Dünya–Ay L1'de 1,6 günde bir 7,8 m/s/yıl, 10 günde bir düzeltilirse araç ayrılır;
- halo: genlik aralığının uçlarında (L1 2.000 ve 26.000 km, L2 2.000 ve 34.000 km) üyeler yakınsar ve bir periyot sonra < 1 cm kapanır; NRHO periyodu kameri ayın 2/9'u (6,562 gün), Ay'a 3.228 km (yayımlanan ≈ 3.233 km), ν ≈ 1,32.

**Başarım:** halo üyesi ayrı iş parçacığında hesaplanır (`lagrangework.js`; eski yanıtlar sıra numarasıyla atılır, iş parçacığı deney açılınca kurulur; bir istek yoldayken gelenlerden yalnız sonuncusu gönderilir). 100 boyutsuz süreden (Dünya–Ay 435 gün) uzun deney de orada tümlenir. Bütün çizimler kare başında yapılır (rAF) ve yasak bölge `fillRect` dizileriyle çizilir: rAF dışındaki 2D tuval çizimi arkadaki WebGL sahnesinin GPU işini bekletiyordu (ayrıntı `docs/performans.md` §13).

**Hüküm ve gösterim:** kararlı noktada en uzun salınım (Dünya–Ay 91,6 gün, Güneş–Dünya 220,7 yıl) bitmeden "kalır" denmez, hüküm açık bırakılır. Dünya–Ay L4/L5'te kartta Güneş'in modelde olmadığı yazılır: dairesel bir Güneş eklenince hatasız araç sekiz başlangıç evresinin çoğunda 13–160 günde 29.000 km sınırını aşar. Deneyden sonra harita noktaya ve yola yaklaşır ("Nokta ve yol"; yol büyütülmez, altta yuvarlak bir ölçek çubuğu var), düzleme dik hatada yandan bakar. Sayı alanlarında "1.000" (İngilizcede "1,000") bindir; iki türlü okunabilen, okunamayan ya da sınıra çekilen değer alanın altında söylenir (`girdi.js` › `sayiOku`).

**Sınırlar:** dairesel kısıtlı model (Ay'ın yörünge dışmerkezliği, Güneş'in Dünya–Ay sistemindeki etkisi ve gezegenler yok: Ay görevi ise tam N-cisim modelinde uçar); halo genliği halo kodunun Richardson başlangıcıyla yakınsadığı aralıkla sınırlı (aile boyunca süreklilik yok); Güneş–Dünya ve varsayımsal sistemlerde halo hesaplanmaz; noktada kalma denemesinde yalnız ölçüm hatası vardır (Güneş ışığının itmesi, yakış hatası yok; James Webb için ayrılan ~2,4 m/s/yıl bu yüzden çok daha büyüktür) ve düzeltme noktanın çevresinde yapılır, halo yörüngesinde değil. Ay görevindeki gibi bir "Denemelerim" listesi ve 3B çizim yok.

### Lagrange brifingi

Deney merkezinden **Lagrange noktaları** seçilince önce brifing açılır (`js/briflagrange.js`, saf mantık `js/briflagrangetext.js`). Adımlar:

1. **Hangi sistem?** Dünya–Ay ya da Güneş–Dünya. Varsayımsal sistem panelde kalır.
2. **Hangi nokta?** Beş nokta kararlılıkları, e-katlanma ya da salınım süreleri ve küçük cisme uzaklıklarıyla listelenir. Sahnedeki noktalara dokunarak da seçilir.
   - LS19, Dünya–Ay'da en hızlı kararsız noktayı (L1, e-katlanma 1,5 gün), Güneş–Dünya'da L2'yi (JWST) önerir.
   - Gerekçelerde noktanın bilinen sakinleri de var (ARTEMIS, Queqiao, SOHO, JWST, Euclid, Dünya'nın Truva asteroitleri).
3. **Ne kadar hata?** 0,1–100 km konum hatası seçilir. Her seçenekte kuramın öngördüğü çıkış süresi yazar: τ·ln(yakın / (k·hata)).
   - İzleme süresi önerisi: kararsız noktada öngörülen çıkışın en az 1,5 katı, kararlı noktada en uzun salınımın 1,5 katı.
   - Deney hemen tümlenir. Kart, kuramla tümlemeyi yan yana gösterir: L1'de 10 km için kuram 12,5 gün, tümleme 12,2 gün.
4. **Brifing.** Karar, özet ve bir ders. Başlatma düğmeleri:
   - **Panelde incele:** `LagrangeUI.applyBrief` deneyi panelde aynı seçimlerle kurar ve koşar.
   - **Halo yörüngelerine geç:** yalnız Dünya–Ay L1/L2 için.
   - **Ay görevinde NRHO ile uç.**

Sahne gerçek andadır. Noktalar, deney yolu ve küçük cismin yörüngesi dönen çerçeveden gerçek konumlarına taşınır:
- Dünya–Ay: x ekseni Dünya→Ay, z ekseni Ay'ın yörünge normali.
- Güneş–Dünya: x ekseni Güneş→Dünya, z ekseni ekliptik kutbu.

L1 ve L2'de kamera, nokta ile küçük cismin ortasına bakar; ikisi birlikte kadrajdadır.

### Çarpma riski brifingi

Deney merkezinden **Çarpma riski** seçilince önce brifing açılır (`js/brifcarpma.js`, saf mantık `js/brifcarpmatext.js`). Adımlar:

1. **Ne düşebilir?** Uydular (boş roket gövdelerinin ve enkazın çoğu katalogda yoktur) ya da asteroitler.
2. **Hangisi?**
   - Uydular: LS19, panelin varsayılan süzgecindeki (kontrolsüz olabilecek, ≥ 10 yıllık) cisimlerden güveni yüksek ya da orta olan en yakın yeniden girişi seçer. İlk altısı listelenir.
   - Asteroitler: Sentry'de çarpma olasılığı en yüksek olanı seçer.
   - Gerekçeler: yörünge, tahmini tarih ve güven, sürüklenme kaynağı. Asteroitte ayrıca olası yıllar, olasılık, çap, hız, çarpsaydı açığa çıkacak enerji (½·m·v², JPL'in yoğunluk varsayımı 2.600 kg/m³ ile) ve Palermo ölçeği.
3. **Brifing.** Başlatma düğmeleri:
   - Uydu: **Kamerayla izle** ve **Panelde ayrıntılar**.
   - Asteroit: **Saptırma deneyinde dene** ("çarpacak olsaydı" senaryosuyla), **Haritada izle** ve **Panelde ayrıntılar**.

Hesap deneyin kendisindedir: ImpactUI hesabı bitince `sats` olayını gönderir; `topSats` ve `topAsts` listeleri verir. Uydu bozunma hesabı (16.915 cisim) ayrı bir iş parçacığında koşar (`js/decaywork.js`); ana iş parçacığı ve çizim serbest kalır, brifing bu sürede ilerlemeyi gösterir. İş parçacığı deney açılınca kurulur: modüller ve geçmiş verisi uydu kataloğu gelmeden hazır olur. İş parçacığı kurulamazsa ya da çökerse eski yol (ana iş parçacığında 12 ms'lik dilimler) kullanılır. Ölçümler için bkz. `docs/performans.md` §19.

## 6. Telefon düzeni

Ana sayfa, saptırma ya da Lagrange noktaları açılınca panel kendiliğinden açılır (deney ana içeriktir; Lagrange çizimi telefonda 210 px yüksekliğindedir); Ay görevinde açılmaz (3B uçuş ana içeriktir; görev çubuğundaki panel düğmesi açar/kapar, deney ağaçtan seçilirse panel açık kalır). Saptırmada "3B'de göster" paneli kapatır ki 3B görünüm örtülmesin; zaman/kamera çubuğundaki panel düğmesi geri açar. Adımlar tam genişlik, yatay taşma yoktur (tarayıcı denemesinde denetlenir).

## 7. Doğrulama

- `node test/test_ayexp.js` — Ay görevi deneyi: adım özetleri, sonuç yargısı (başarılı, sert temas, atmosfere giriş), güvenli temas sınırlarının `mission.js` ile aynılığı, arayüz sözleşmesi (dört adım ve aletler, eski sekme kimlikleri, panel ↔ menü araç/güdüm düğmeleri, `ayui.js` worker'a komut göndermez).
- `node test/test_lab.js` — saf yardımcılar (itki zamanı seçenekleri, sonuç yargısı her senaryo için, metinler) ve arayüz sözleşmesi (JS'nin başvurduğu her kimlik index.html'de var, iki alan, deney kaydı ↔ ağaç ↔ sayfa uyumu, `data-for` kuralları, görünüm → motor eşlemesi, eski/yeni adresler, simgeler, erişilebilirlik öznitelikleri).
- `node test/test_uncert.js` — saptırma belirsizliği: kütle/β modeli, çarpma olasılıkları (kapalı biçim ve 200.000 örnekle), kovaryans ayrıştırma, doğrusal kovaryans taşıması ↔ 150 örneklenmiş yörüngenin tam tümlemesi (Apophis 2029).
- `node test/test_intercept.js` — önleme görevi: DART çarpma hızı (Lambert ↔ ölçüm), C3 kapasitesi, Apophis örgüsünün en iyi hücresi ↔ tam tümleme.
- `node test/test_abort.js` — görev iptali: çeviri yolculuğu ve LLO'dan dönüş Δv'si, yamalı konik sınırları, 40 km perije bağımsız süzülmeyle.
- `node test/test_keyhole.js` — rezonans çemberleri: Valsecchi ↔ tam tümleme, 7:6 rezonanslı dönüş; sonraki geçiş yargısı.
- `node test/test_moonsite.js` — iniş yeri: varsayılan bit düzeyinde aynı, aydınlanma pencereleri, Apollo 15'e nominal ve dağılımlı iniş, yarıçapların veri dosyasına kilidi, modül sözleşmesi.
- `node test/test_lagrange.js` — Lagrange noktaları: analitik konumlar ve Jacobi sabitleri, Routh ölçütü, e-katlanma (kuram ↔ tümleme), halo kapanması ve NRHO periyodu, bağlantı, deney kaydı (§5).
- `node test/test_aymc.js` — Ay görevi dağılım denemesi: yüzdelik, Wilson aralığı, özet; aynı tohum aynı uçuş, farklı tohum farklı TLI hatası, hatasız koşu = nominal; arayüz sözleşmesi.
- `node tools/lab_deneme.mjs` — başsız Chromium'da tam akış: iki dallı gezinme, deney → motor geçişleri (ana sayfa gökyüzü motorunu kullanır; Ay görevi görev motorunu, saptırma gökyüzü motorunu açar), Ay görevinin dört adımı (Devam düğmeleri, panelden güdüm seçimi menüyle eşlenir, Uçuş aletleri, K, inişe atlayıp sonuç kartı, Baştan uçur, `?tab=dv`), Esc/M/K kısayolları, Betulia boş durumu, Apophis 2029 (4 yakın geçiş, ilki 13 Nisan 2029, 38.013 km), itki, "çarpacak olsaydı", 3B yollar, çapraz bağlantılar, eski/yeni adres parametreleri (`?mode=mission`, `?tab=kontrol`), telefon (390×844; varsayılan açılışta panel kapalı). `api/*` istekleri gerçek bulut işlevleriyle `web/test/fixtures` yanıtlarından karşılanır: internet gerekmez.

**Sınırlar:** tarayıcı denemesi yazılım çizimiyle (SwiftShader) ve sahte kaynak verisiyle yapıldı; ayrıntı (tam duyarlıklı JPL çözümü) yalnız Apophis için var, öteki hedefler katalog öğeleriyle çalışır. Gerçek JPL sunucusuyla, gerçek GPU'yla ve gerçek bir telefonda denenmedi.

## 8. Yeni deney eklemek

1. `index.html`'de `#labPanel` içine `<div id="lab-<ad>" class="labpage" hidden>…</div>` ekleyin (sekmeli bir deneyse `class="labpage labtabs"`, içinde `nav.tabs` ve `.tabpage`'ler).
2. Merkez ağacına (`#lab-home`) bir dal ekleyin: `<button class="exp" data-exp="<ad>">`. Kısayol dalı yok: her dal Laboratuvar'da açılan bir sayfadır (Çarpma riski de 2026 Kasım'da Canlı Gökyüzü sekmesinden buraya taşındı; eski `?tab=carpma` bağlantıları onu açar).
3. `labui.js`'te `EXPERIMENTS`'e `<ad>: { title, engine: 'mission' | 'sky', phoneOpen }` ekleyin. Motor değişimi, adres (`?mode=lab&exp=<ad>`), görünürlük ve telefon davranışı buradan gelir; `app.js`'e dokunmak gerekmez.
4. Yalnız bu deneyde görünmesi gereken bir çubuk ya da gösterge varsa `data-for="lab@<motor>"` verin.
5. Karar/biçim mantığını `labtext.js`'e (Node'da sınanır), arayüzü ayrı bir modüle koyun; `node test/test_preload.js --print` ile `modulepreload` listesini yenileyin; `test_lab.js` kayıt/ağaç/sayfa tutarlılığını kendiliğinden denetler.

6. Deneyin bir brifingi olacaksa (önerilen: LS19 önce deneyi adım adım kurdurur) `BriefShell`'den (`js/brifkabuk.js`) bir alt sınıf yazın ve `app.js`'te `briefs.<ad> = new …` ile kaydedin. Kabuk deneyden bağımsızdır:
   - Hazır gelenler: kart (giriş, adımlar, gezinme, telefonda büyüyen sayfa), "LS19 önerisi" ve "Bu seçim" kutuları, seçenek listeleri, iki-üç seçenekli düğme grubu, bekleme ve hata kutusu, sondaki başlatma düğmeleri, sahnedeki işaretler, kameranın adıma göre yumuşak geçişi, görüntü kaydırma (cisim kartın arkasında kalmasın), Esc ile geri.
   - Alt sınıfın doldurdukları: `introCard`, `renderStep`, `nextLabel`, `recommendFor`, `reasonsFor`, `aim` (kamera bakışı ve işaretler), gerekirse `frameExtra`, `onOpen`, `onClosing`.
   - Açılma kuralı her deney için aynıdır (`briefKind`): merkezden deney seçilince, sayfa başına bir kez; `?brifing=1` açık deneyin brifingini açar. Açık brifing yalnız kendi deneyinin motorundayken kare alır; başka deneye geçince kapanır.

Lagrange noktaları bu yolla eklendi (§5). Ay görevi brifingi (§3a) ortak kabuğun ilk alt sınıfıdır (`js/brifing.js`). İkincisi Asteroit saptırma brifingidir (§4, `js/brifsaptirma.js`). Lagrange ve Çarpma riski brifingleri §5'tedir. İniş güdümü karşılaştırması Ay görevinin Sonuç adımındadır (Dağılım denemesi › Üç güdümü karşılaştır).
