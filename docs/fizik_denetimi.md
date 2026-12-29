# Fizik denetimi: Laboratuvar ve Canlı Gökyüzü

Sitede koşamayacak kadar ağır doğrulama hesaplarını kendi bilgisayarında çalıştırmak için: [ispat/README.md](../ispat/README.md).

Laboratuvarın fizik altyapısındaki formüller ve sabitler birincil kaynaklarla ve mantık denetimleriyle (türetme, birim, süreklilik, büyüklük sırası) karşılaştırıldı. Üç sorun bulundu ve düzeltildi; geri kalan her şey kaynaklarla uyumlu çıktı.

## 1. Düzeltilenler

| # | Sorun | Kanıt | Düzeltme | Etki |
|---|---|---|---|---|
| 1 | **Ay PA → ME dönüşümü ters işaretle uygulanıyordu** (`engine.js` `meMatrix`, `loadEphemeris`; `scripts/rocsim_mission_engine.py`) | NAIF `moon_de440_*.tf`: TKFRAME açıları (3,2,1; 67,8526″ 78,6944″ 0,2785″) ME'den PA'ya dönüşümü tanımlar; PA → ME bunun tersidir. Doğru yönle açısal fark 0,02886° ≈ 875 m (NAIF'in verdiği değer). Skyfield aynı yönle Ay yüzeyindeki noktayı HORIZONS'a 101 m içinde uydurur; ters yön 1,75 km verirdi | ME = R1(−0,2785″)·R2(−78,6944″)·R3(−67,8526″)·PA | ME çerçevesi 0,0577° (Ay yüzeyinde **1,75 km**) yanlıştı: Apollo 11 iniş yeri gerçek yerinden ~1,66 km kayıktı; ME enlem/boylamı (telemetri, Ay dokusu yerleşimi) aynı kadar hatalıydı. Çekim PA çerçevesinde hesaplandığı için doğruydu. Hazır tasarımlar (`designs_default.json`, `design_default.json`) ve Python başvuru matrisleri (`ref_engine.json`) yeniden üretildi |
| 2 | **Vallado üstel atmosfer tablosunda 350 km yoğunluğu 9,158e-12** (`impact.js`) | 300 km satırından (2,418e-11, H = 53,628 km) 350 km'ye: 9,517e-12. 350 km satırından (H = 53,298 km) 400 km'ye ancak 9,518e-12 ile tablodaki 3,725e-12'ye bağlanır. arXiv:1610.02156 (Vallado tablosu): 9,518e-12 | 9,518e-12 (rakam yer değiştirmesi) | 350–400 km'de yoğunluk %3,8 düşüktü ve 400 km'de süreksizdi; ör. 400 km, B* = 1e-4 ömür 3,6 → 3,5 yıl |
| 3 | **İniş aracı yatay temas sınırı 1,5 m/s** (`mission.js` `touchdown`, `telemetry.js`, `aytext.js`) | Apollo LM iniş takımı (NASA TN D-6850, Rogers): tasarım başlangıç koşulları dikey 10 ft/s (3,05 m/s), yatay 5 ft/s; yatay sınır sonra **4 ft/s (1,22 m/s)** olarak güncellendi. 1,5 m/s eski 5 ft/s'ye denk düşer | yatay < 1,22 m/s (dikey < 3 m/s aynı) | Başarı ölçütü gerçek araca uydu; nominal inişler (yatay ~0,01 m/s) etkilenmez |

Ek tutarlılık düzeltmesi (yeniden üretim sırasında testle bulundu): nominal koşu (`nominalrun.js` → `nominal.js` worker'ı ve `make_designs.js`) canlı görevin ayarladığı "Ay çevresi" yarıçapını (halo profillerinde 1,25 × apolün; `Mission.prograde` kullanır) ayarlamıyordu; halo profillerinde hazır nominal Δv canlı uçuştan 0,1–0,2 m/s sapıyordu. Artık aynı.

İniş yeri doğru yere taşınınca dengeli optimal güdümün ZEM/ZEV'e göre yakıt kazancı varsayılan profilde 8 → 4 kg oldu (yörünge yükseltmeli profilde eskiden de 5 kg idi); `test_pdg.js`'teki keyfi "≥ 5 kg" payı, aynı dosyadaki profil denetimleri gibi "dengeli > ZEM" yapıldı. *Sonradan (2026-12-22):* bu fark ZEM/ZEV'in yerçekimini iki kez çıkarmasından geliyordu; düzeltilince ikisi aynı düzeyde kaldı (200 ve 199 kg) ve denetim "serbest en az, dengeli ile ZEM/ZEV 5 kg içinde" oldu ([optimal_inis.md §5](optimal_inis.md)).

Doğrulama testi: `test/test_moonframe.js` (PA → ME matrisi Skyfield'ın SPICE TKFRAME uygulamasıyla bit düzeyinde aynı; 875 m; eski uygulamanın 1.750 m sapması; motorun ICRF → ME zinciri).

## 2. Kaynaklarla uyumlu bulunanlar

| Alan | Denetim | Sonuç |
|---|---|---|
| GM değerleri (Güneş, Merkür … Plüton, Dünya, Ay) | JPL Astrodynamic Parameters (DE440) | Aynı |
| Güneş 1PN düzeltmesi: a = GM/(c²r³)[(4GM/r − v²) r + 4(r·v) v] | Moyer; Montenbruck & Gill | Aynı |
| Dünya J2 (gerçek kutupla), Ay J2 + C22 (PA çerçevesi) | Potansiyelin gradyanı | Doğru; C22 terimi 3μR²C22(x²−y²)/r⁵'in türevi |
| Ay çekim alanı: GRAIL GRGM1200A (NASA PDS, `gggrx_1200a_sha.tab`), varsayılan 60. derece (veri 100. dereceye kadar), PA çerçevesi; normalleştirilmiş Cunningham V/W özyinelemesi (`js/moongrav.js`) | Bağımsız Legendre toplamı; potansiyelin sayısal gradyanı; 2. derecede kapalı biçimli J2/C22 (`test/test_moongrav.js`) | Potansiyel 3e-14, ivme 1e-8, 2. derece 5e-5 göreli (C21/S22 ≈ 0 ve sabitlerin küçük farkı). 100 km'de 3–60. derecenin katkısı ~0,2–0,35 mm/s²; 60. derecenin 100. dereceye göre rms farkı 100 km'de 0,013, 15 km'de 0,40 mm/s². 30 km altında ivme 1 km × 0,1° ızgarasından üç doğrusal aradeğerlenir (iniş ~35× hızlı); aradeğerleme hatası en çok 0,002 mm/s² |
| Üçüncü cisim (dolaylı terimli), değişken kütleli itki (aşama kütlesi m − ṁcᵢh) | Standart | Doğru |
| DOPRI5 katsayıları ve hata tahmini (b5 − b4), adım denetimi (üs 1/5) | Dormand–Prince tablosu | Tam eşit (elle hesap) |
| Kepler çözümü, öğe → durum, ekliptik eğikliği 84381,448″ | Standart | Doğru |
| B-düzlemi: Ŝ = ê/e + √(1−1/e²)(ĥ×ê), B = b(Ŝ×ĥ), ζ ekseni, bE = R√(1+2μ/(Rv∞²)), r_p | Öpik/Valsecchi; türetme | Doğru |
| Apophis 2029 yakın geçişi | JPL CAD | 38.013,3 km (JPL 38.011,5; fark 1,8 km); v∞ 5,84 km/s |
| Doğrusal STM ↔ doğrusal olmayan çözüm | — | Δξ 57,4 / 57,6 km, Δζ 2.276,6 / 2.276,5 km |
| Büyüklük sırası: 1 cm/s, 2,3 yıl önce | ≈ 3·Δv·t ≈ 2.180 km | Δζ 2.277 km |
| Kinetik çarpıcı Δv = βmU/(M+m), DART | Thomas vd. 2023 (ΔP = −33,0 ± 1,0 dk) | Model ΔP 32,8 dk |
| H → çap: D = 1329/√p · 10^(−H/5); Ay uzaklığı 384.399 km | Standart | Doğru |
| SGP4 B* yoğunluğu ((q0−s)/(r−s))⁴, s kuralı (156/98 km), da/dt = −Kρ√(μa), ṅ (TLE'de ṅ/2) dönüşümü | Hoots & Roehrich (SPACETRACK #3) | Doğru |
| Yakıt-optimal iniş: z = ln m, σ gevşetmesi, Taylor itki sınırları, dönen çerçeve terimleri | Açıkmeşe & Ploen 2007; Açıkmeşe vd. 2013 | Uyumlu |
| CR3BP denklemleri ve Hessian, μ = 0,01215; Euler denklemleri; kuaterniyon kinematiği | Standart | Doğru |
| Telemetri: Bowring jeodezik, hiperbolik/eliptik zaman, durma yüksekliği v²/2(a−g), askıda kalma gazı, Tsiolkovsky, disk örtülmesi | Standart; Montenbruck & Gill §3.4.2 | Doğru |

## 3. Sınırlar

- NAIF, NTRS ve ALSJ belgeleri bu oturumda doğrudan açılamadı (ağ izni); 1 ve 3 numaralı bulgular arama özetleri, Skyfield kaynak kodu ve HORIZONS'a dayalı testi, sayısal tutarlılık (875 m) ve ikincil kaynaklarla doğrulandı.
- DART'ın β ≈ 3,61 ve Δv_T = 2,70 mm/s değerleri kaynakta doğrulanamadı; yalnız ölçülen periyot değişimi (Thomas vd. 2023) doğrulandı.
- Öteki asteroitlerin (Ceres, Vesta…) çekimi ve Ay için B-düzleminde ikinci cisim modelde yoktur (belgelenmiş varsayımlar). Yarkovsky etkisi (JPL'in A1/A2/A3 kütleçekimsel olmayan modeli, `model_pars`) ve yakın geçişte Dünya J2'si Kasım 2026'dan beri modeldedir (aşağıda).

## 4. Canlı Gökyüzü

Canlı Gökyüzü'nün fiziği (Dünya yönelimi, canlı N-cisim efemerisi ve Ay dönmesi, uydular ve geçiş tahmini, gözlemci görünümü, asteroitler, gezegenlerin dönmesi) aynı yöntemle denetlendi.

### 4.1 Düzeltilenler

| # | Sorun | Kanıt | Düzeltme | Etki |
|---|---|---|---|---|
| 4 | **Gözlemci kamerası gözlemciyi elipsoid yerine küre üstüne koyuyordu** (`app.js` `obsPose` → `tracker.obsIcrf`: aynı jeodezik enlemle R = 6378 km'lik küre, dikey = radyal) | Küre ile WGS-84 noktası arası 41° enlemde 23 km (20°: 14 km, 60°: 24,5 km); 580 km'deki ISS'te ≈ 2,3° yön hatası. Geçiş tablosu (`passes.lookAngles`) gerçek elipsoidi kullandığından ekrandaki uydu tablodaki az/el'den sapıyordu; ISS'in 67° geçişinde ölçülen en büyük sapma **1,91°** | `passes.observerFrame`: WGS-84 noktası + jeodezik dikey (elipsoid normali), `earth.js` Dünya yönelimiyle ICRF'ye; `tracker.obsTrue`. Gözlemci kipinde Dünya küresi çizilmediği için görsel yan etkisi yoktur; küre üstündeki işaret (`obsIcrf`) Dünya görünümünde kalır | Kameradan görülen yükseklik geçiş tablosuyla aynı (fark 2e-14°) |
| 5 | **Takip listesi ve "Gökte izle", TEME'yi tarihin gerçek ekvatoru sayıyordu** (`tracker.icrfOf`, `ecfToIcrf`: ekinoks denklemi atlanıyordu) | Vallado: r_TOD = R3(−Eq)·r_TEME; uydu worker'ı (`sats.js`) bunu yapıyordu, takip katmanı yapmıyordu (≤ 1,2″ tutarsızlık) | Dönüşüm `earth.temeToIcrf`'te tek yerde; worker, takip listesi ve "Gökte izle" aynısını kullanır | İki katman aynı çerçevede |
| 6 | `passes.js` açıklaması "nütasyon/kutup hareketi ihmal, < 50 m" diyordu | TEME → PEF için GMST, Vallado'nun SGP4 için önerdiği standart dönüşümdür (nütasyon TEME'nin içinde); gerçek ihmaller UT1 yerine UTC (≤ 0,9 s) ve kutup hareketidir | Açıklama düzeltildi; ihmallerin büyüklüğü yazıldı | Yalnız belge |

Çapraz denetim (`test/test_passes.js`): TEME → ICRF → ITRF (IAU 2006/2000A + ΔT tablosu) ile TEME → PEF (GMST) aynı yer noktasını 44,5 m içinde verir; beklenen değer UT1−UTC ihmalidir: 0,088 s × 465 m/s × (r/R) ≈ 43 m.

### 4.2 Kaynaklarla uyumlu bulunanlar

| Alan | Denetim | Sonuç |
|---|---|---|
| Fukushima–Williams presesyon açıları, IAU 2006 eğikliği, nut06a J2 uyarlaması (0,4697e-6, −2,7774e-6 t) | ERFA `pfw06`, `obl06`, `nut06a` | Katsayılar aynı |
| ERA, GMST06, ekinoks denklemi (en büyük iki tamamlayıcı terim), Ay düğümü Ω | ERFA `era00`, `gmst06`, `ee06a`; IERS 2003 | Aynı (tamamlayıcı terimlerin geri kalanı µas mertebesinde) |
| ΔT tablosu | IERS (UT1−UTC: 2020 −0,18 s, 2024 ≈ 0, 2026 ≈ +0,09 s) | Uyumlu |
| Canlı efemeris: N-cisim + 1PN (EIH; Güneş, Dünya, Ay), Dünya J2 ↔ Ay (tepkili), Ay J2/C22 ↔ Dünya, MacCullagh torku N = 3GM s×(I s)/r⁵ | Standart; DE440 | Doğru. Aralık 2026'ya dek yalnız Güneş'in Schwarzschild terimi vardı ve Ay 35 günde DE440'tan 334 m ayrılıyordu; tam EIH ile 0,16 m (`test_ephem.js`) |
| Ay eylemsizlik momentleri: A = C − J2 − 2C22, B = A + 4C22 (C/MR² = 0,393112) | J2 = (C − (A+B)/2)/MR², C22 = (B − A)/4MR² | Doğru |
| 3-1-3 Euler açı hızlarından gövde ω'sı; PA açılarının geri çıkarılması (`paEuler`) | Türetme | Doğru |
| Beşinci derece Hermite ara değeri ve türevleri | Temel fonksiyonlar | Doğru |
| SGP4 → TEME → GCRS (`sats.js`) | Vallado | Doğru |
| Geçiş tahmini: WGS-84, ENU bakış açıları, kapsama açısı λ = acos(R cos e/(R+h)) − e, Almanak Güneş formülü, görünürlük (uydu aydınlık, Güneş < −6°) | Skyfield (7/7 geçiş, 0,6 s, 0,007°) | Uyumlu |
| Asteroitler: SBDB öğelerinden Kepler çözümü, ekliptik → ICRF, GPU'da kısa süreli ileri taşıma r + v·dt − ½GM r/r³ dt²; dönemi 1 yıldan eski NEO'lar önce N-cisim ile bugüne taşınır (§4.4) | Standart | Doğru |
| Ay yörüngesindeki uydular: HORIZONS vektörleri (Ay merkezli, ICRF, TDB), Hermite ara değeri, vis-viva periyodu | HORIZONS API parametreleri | Doğru |
| Gezegen kutupları ve dönme fazları (W₀, Ẇ), yarıçaplar | IAU WGCCRE | Aynı |
| Yeniden giriş tahmini (B*, Vallado yoğunluğu) | Bkz. §1 #2 | Düzeltildi |

### 4.2a Yeniden giriş tahmini (`impact.js`): ikinci denetim

Çarpma riski deneyinin (eskiden Çarpma sekmesi) yörünge bozunması modeli bağımsız referanslarla sınandı (aynı fizik ayrıca yazılıp hareket denklemleri doğrudan ya da 4.000–20.000 noktalı ortalamayla tümlendi). Dört kusur bulundu ve düzeltildi:

| Sorun | Kanıt | Düzeltme |
|---|---|---|
| **`MEAN_MOTION_DOT`'tan sürüklenme genliği dairesel formülle bulunup perije değeri sayılıyordu** | Modelin kendi bozunmasından üretilen ṅ geri verildiğinde B*/ṅ oranı 300 × 2000 km'de 7,95, 250 × 6000 km'de 11,3 (1 olmalı); B* yokken ömür sonsuz çıkıyordu | Genlik, geçmiş eğimiyle aynı yoldan (modelin yörünge ortalamalı da/dt'siyle ölçekleme) bulunur; oran 1,000 / 1,000 / 0,998 |
| **Eksantrik yörüngede sabit 24 noktalı toplama perijedeki sürüklenme tepesini kaçırıyordu** | da/dt yakınsak değerin 250 × 20.000 km'de 0,52'si, GTO'da 0,20'si, 200 × 35.786 km'de 0,14'ü | Nokta sayısı tepenin genişliğine (√(H/ae)) göre seçilir; 400 × 420 km'den 130 × 35.786 km'ye sekiz yörüngede referansla fark ≤ %0,25 |
| **Tümleme (a, e) ile ilerliyordu**: perijeye adım başına −Δa·Δe ikinci derece hatası ekleniyor, adım yalnız perije hızına göre seçiliyordu | 200 × 35.786 km, B* = 10⁻³: model 1.662 gün, ince adımlı referans 6.208 gün (perije 60 km fazla alçalıyordu; gerçek alçalma Δa'nın ~2·10⁻⁴'ü) | Durum (a, perije) olarak ilerletilir; adım a'nın değişimini de sınırlar. Aynı durumda 6.217 gün (%0,14); dört yörüngede fark ≤ %1,2 |
| **15 yıla kadar tahmin "yüksek" güven alabiliyordu** | Geçmiş eğimi zaten yalnız B*'la uyuşan cisimlerde kullanıldığından uyum bağımsız doğrulama değildir; gerçek kayıtta da geçmiş kalibrasyonlu tahminler ötekilerden daha isabetli çıkmadı (§4.2b) | Yüksek: iki kaynak uyumlu ve < 60 gün; orta: uyumlu ve < 25 yıl; gerisi düşük |

Kartezyen denetim (`test/test_impact.js`): iki cisim + sürüklenme ivmesi −½Kρ|v|v, RK4 10 s, 300 × 2000 km, 3 gün: Δa 36,55 km ↔ model 36,12 km, Δe 4,195·10⁻³ ↔ 4,147·10⁻³.

### 4.2b Gerçek yeniden girişler, Güneş çevrimi, Ay–Güneş çekimi

> Bu bölümdeki Güneş çevrimi ve derin uzay sonuçları §4.2c'de gerçek F10.7 verisi ve gerçek derin uzay yeniden girişleriyle yenilendi; aşağıdaki sayılar o düzeltmelerden öncedir.

**Gerçek kayıtla karşılaştırma.** Halka açık CelesTrak etkin kataloğunun git geçmişinden (github.com/jtmiclat/celestrak-historical; Tem 2025 – Kas 2026, ~4,5 günde bir, 96 anlık görüntü) etkin listeden çıkmış, son TLE perijesi 120–260 km olan 322 cisim seçildi (Starlink/OneWeb/Kuiper ve istasyon araçları hariç; Jilin, ICEYE, Astrocast, Lemur, NuSat ve küp uydular). "Gerçek" yeniden giriş anı = son TLE çağı + modelin o TLE'den kalan süresi (medyan 2,2 gün, %90'ı < 4,2 gün). Her cismin önceki TLE'lerinden tahmin / gerçek kalan süre oranı:

| Yeniden girişe kalan | n | Medyan | %68 aralığı | 2 kat içinde |
|---|---|---|---|---|
| ~45 gün | 315 | 1,05 | 0,84–1,37 | %96 |
| ~150 gün | 237 | 0,95 | 0,75–1,38 | %97 |
| ~330 gün | 130 | 1,30 | 0,77–1,48 | %95 |
| "yüksek" güven verilenler | 255 | 0,99 | 0,82–1,17 | %99 |

Cisim başına birer girdili bu örnek `web/test/fixtures/reentry_real.json`'dadır (`tools/yeniden_giris_ornegi.mjs` üretir) ve `test_impact.js` her koşuda sınar. Tüm TLE'lerle (12.650 tahmin) medyan 0,89–1,05, %96–97'si 2 kat içinde. 330 gün kala medyan 1,30'dur: tahminlerin yapıldığı Ağu–Ara 2025'ten sonra yoğunluk beklenmedik biçimde arttı (aşağıda), cisimler tahminden erken indi.

**Güneş çevrimi.** Sabit atmosfer yerine F10.7'nin 11 yıllık ortalama biçimi (en az 70, en çok 160 sfu; 25. çevrim en az Aralık 2019) yoğunluğu ölçekler: ln ρ(h, F) = ln ρ_Vallado(h) − (1/T(F) − 1/T(140))·(h − 175)·m(h), T = 900 + 2,5(F − 70) + 1,5·Ap, m = 27 − 0,012(h − 200). Çarpan 400 km'de 0,38–1,83, 600 km'de 0,20–2,81. Denetim: edilgen 509 cismin (480–560 km) B*'ı SGP4'ün atmosferi sabit olduğundan gerçek yoğunluğu izler; Ağu 2025 → Kas 2026 gözlenen yoğunluk oranı 0,88, modelinki 0,74 (580–680 km: 0,76 ↔ 0,69). Arada Eki 2025 – Şub 2026'da yoğunluk 1,3–1,7 katına çıktı; çevrim modeli böyle aylık dalgalanmaları öngöremez. 16 aylık gerçek veride çevrim modeli sabit atmosferden daha iyi çıkmadı (medyan |ln hata| 0,216 ↔ 0,208); etkisi yıllar ölçeğindedir (450 km, B* = 1,5·10⁻⁴: en çok aktivitede başlayan tahmin 7,7 yıl, sabit 4,5, en azda başlayan 2,8) ve o ölçek gerçek kayıtla sınanamadı.

**Geçmiş eğimi.** Theil–Sen eğimi dilimin ortasındaki bozunma hızıdır; bugünkü yörüngenin hızı sayılınca genlik küçük çıkıyor, gerçek veride 60–120 gün kala ömür %40 uzun tahmin ediliyordu. Eğim artık dilim ortasındaki yörüngeye ve o günün aktivitesine bağlanır (modelin kendi ürettiği 301 günlük seriden kalan ömür 677 ↔ 662 gün) ve B* ile geometrik ortalaması kullanılır: gerçek veride yalnız eğim 60–120 / 120–240 / 240–480 gün kala medyan |ln hata| 0,16 / 0,31 / 0,36, yalnız B* 0,19 / 0,20 / 0,26, ikisi birlikte 0,12 / 0,21 / 0,27.

**Ay–Güneş çekimi.** Periyodu ≥ 225 dk olan alçak perijeli yörüngelerde (GTO, Molniya) dış merkezlik ve açısal momentum vektörleri için dörtkutup yaklaşımında yörünge ortalamalı denklemler (Tremaine, Touma & Namouni 2009; Güneş tek, Ay çift ortalama) ve J2'nin düğüm/perije dönmesi sürüklenmeyle birlikte tümlenir (4 günlük adım, 100 yıl ufuk). Doğrudan Kartezyen tümlemeyle (Dünya nokta kütle + J2, Güneş, eğik dairesel yörüngede dolanan Ay; RK4) karşılaştırma: 600 × 35.786 km, i = 28,5°, 1 yıl: perije 58 km oynarken en büyük fark 2,6 km; 900 × 39.400 km, i = 63,4°, 545 gün: perije 900 → 448 km, fark 1,2 km. Örnek: GTO 250 × 35.786 km, B* = 10⁻³: yalnız sürüklenme 70,6 yıl, Ay–Güneş dahil 32,5 yıl.

**Sınırlar.** Birkaç yıldan uzun tahminler gerçek kayıtla sınanamadı (veri 16 ay). Derin uzay yörüngeleri için gerçek yeniden giriş kaydı yok (etkin katalogda bu türden inen cisim bulunmadı); Ay–Güneş modeli ortalamadır (rezonanslar, kısa periyotlu terimler yok) ve bu yörüngeler başlangıç koşullarına çok duyarlıdır: güvenleri hep düşüktür. "Gerçek" yeniden giriş anı son TLE'den modelle tamamlandığı için birkaç günlük bir belirsizlik taşır.

### 4.2c Açık kalan sınırlar için kaynaklar ve sonuçları

> Gerçek yeniden giriş anları ve çok yıllık sınama §4.2d'de GCAT ile yenilendi; buradaki LEO sayıları (321 cisim, modelle tamamlanan anlar) o düzeltmeden öncedir.

§4.2b'de üç sınır kalmıştı: birkaç yıldan uzun tahminler sınanamıyordu, derin uzay yörüngelerinde gerçek yeniden giriş kaydı yoktu ve "gerçek" yeniden giriş anı son TLE'den modelle tamamlanıyordu. Bunlar için kaynak arandı; bulunan ve kullanılabilen kaynaklarla aşağıdakiler yapıldı.

**Gerçek Güneş aktivitesi (F10.7).** Modeldeki ortalama çevrimin genliği yanlıştı: 25. çevrimin düzleştirilmiş F10.7 tepesi Eylül 2024'te 203,6 sfu ([STCE](https://www.stce.be/content/sc25-tracking)); modelde 160 yazıyordu. Gözlenen değerler için kaynak CelesTrak'ın uzay havası dosyası `SW-All.txt` (1957'den bugüne günlük F10.7 ve Ap, ayrıca ~16 yıllık aylık tahmin; lisans yok, yalnız kaynak belirtilsin, en sık 3 saatte bir indirilsin). Bu oturumdan celestrak.org'a erişilemediği için, dosyanın 20 Temmuz 2025'e kadar gözlem içeren bir kopyası PyPI'daki `spaceweather` 0.4.2 paketinden alındı. Kesim tarihi tam olarak sınama penceresinin başı olduğundan sınama adildir: model o gün elde olacak gözlem + tahminle çalışır. `tools/uzay_havasi.mjs` dosyadan aylık tablo (`web/data/f107.json`, 5,6 kB) üretir; uygulama tabloyu `gecmis.json` ile birlikte yükler; yoksa ortalama çevrime (en çok 185 sfu: son dört çevrimin en yüksek yıllık ortalamalarının ortalaması) düşer. Haftalık iş akışı (`gecmis.yml`) tabloyu CelesTrak'tan yeniler.

| | 1 yıllık irtifa düşüşü, tahmin / gözlenen (366 uzun ömürlü cisim) | Gerçek yeniden girişler (681 tahmin), medyan \|ln hata\| | 330 gün kala medyan |
|---|---|---|---|
| F10.7 tablosu | 1,04 (%68: 0,86–1,22) | 0,143 | 1,02 |
| Ortalama çevrim | 0,75 (0,64–0,88) | 0,200 | 1,38 |
| Sabit atmosfer | 0,88 (0,74–1,03) | 0,208 | 1,19 |

Uzun ömürlü cisim örneği (`fixtures/decay_1yil.json`): 350–700 km, dairesel, manevrasız edilgen cisimlerin ilk TLE'si ve ~1 yıl sonra gözlenen yarı büyük eksen düşüşü. Bu, birkaç yıllık tahminin dayandığı bozunma hızını bir yıllık ölçekte sınar (ömür medyanı ~9 yıl). Gerçek yeniden girişlerle tablo modeli: 45 / 150 / 330 gün kala %68 aralığı 0,85–1,35 / 0,78–1,21 / 0,80–1,24, %97'si 2 kat içinde.

**Derin uzay gerçek yeniden girişleri.** CelesTrak geçmişinde ESA'nın Cluster II uyduları bulundu (a ≈ 72.000 km, e ≈ 0,85; ESA'nın "hedefli doğal bozunma" ile indirdiği uydular; son evrede itki yok, perijeyi Ay–Güneş çekimi bir yılda ~4.600 km'den indirdi). Yeniden giriş anları ESA'dan: Rumba 22 Eki 2025 ([ESA](https://blogs.esa.int/rocketscience/2025/10/10/rumba-expected-to-reenter-on-22-october)), Samba 31 Ağu 2026 21:39:38 UTC ([ESA](https://www.esa.int/articles/samba-s-fiery-farewell-recorded)), Tango 1 Eyl 2026 21:30:31 UTC ([ESA](https://www.esa.int/articles/observing-samba-and-tango-s-reentries)). Bu sınama üç hata buldu:

| Sorun | Kanıt | Düzeltme |
|---|---|---|
| Perijesi 1400 km'nin üstündeki derin uzay cisimleri hesaplanmadan "yüksek yörünge" sayılıyordu | Samba 200 gün kala (perije 2.065 km): "> 100 yıl" | Ay–Güneş yörüngelerinde (periyot ≥ 225 dk, e > 0,1) erken çıkış yok; sürüklenme verisi yoksa da tümlenir |
| Derin uzay TLE'sindeki `MEAN_MOTION_DOT` sürüklenme sayılıyordu | SDP4'te ṅ Ay–Güneş etkisini taşır; perije 1.500 km'ye inince saçma büyük sürüklenme apojeyi bir günde çökertti (tahmin 224 gün, gerçek 397) | Derin uzayda ṅ sürüklenme kaynağı değil |
| Yeniden giriş 120 km ortalama perijede sayılıyordu | Çok eksantrik yörüngede tek geçiş cismi yakalamaz; TLE'nin ortalama perijesi −36 km gösterirken Samba 16 gün daha uçtu | Bu yörüngelerde eşik 80 km (40–120 km denendi; daha alçak eşikler biraz daha iyi ama yalnız 3 cisme uydurmamak için 80) |

Düzeltmelerden sonra Samba ve Tango için 60–397 gün kala 30 tahminin medyanı gerçeğin 1,04 katı (0,59–1,24); Ay–Güneş çekimi olmadan bunların hiçbiri yeniden girmez görünür. Ortalama model, aynı başlangıçtan doğrudan Kartezyen tümlemeyle (Güneş, Montenbruck & Gill düşük duyarlıklı Ay, J2) her başlangıçta %8 içinde aynı sonucu verir; yani kalan fark ortalamadan değil fizikten ve TLE ortalama elemanlarından gelir. Rumba (25–88 gün kala) tahminleri kısa kalır (0,41–0,77): son haftalarda ortalama elemanlar fiziksel perijeyi göstermez. Örnek: `fixtures/reentry_deep.json`.

**Kalan sınırlar ve onları çözebilecek kaynaklar** (bu oturumdan erişilemeyenler; ağ izni ya da hesap gerekir):

| Sınır | Kaynak | Durum |
|---|---|---|
| ~~Birkaç yıldan uzun tahminler gerçek kayıtla sınanamadı~~ (§4.2d: McDowell arşivi + GCAT ile sınandı) | Space-Track `gp_history` (1957'den bugüne tüm TLE'ler; ücretsiz hesap; yeniden dağıtım kısıtlı, yalnız türetilmiş sonuç depolanabilir); toplu indirme aracı [tl3](https://pypi.org/project/tl3) (~28 GB). CelesTrak'ın [geçmiş GP arşivi](https://celestrak.org/NORAD/archives/request.php) (istekle). J. McDowell'in [tarihsel TLE arşivi](https://planet4589.org/space/ele.html) (cisim başına dosya) | Hesap / ağ izni gerekir |
| ~~"Gerçek" yeniden giriş anı son TLE'den tamamlanıyor~~ (§4.2d: GCAT DDate) | [GCAT](https://planet4589.org/space/gcat/) `satcat.tsv` yeniden giriş tarihleri (CC-BY); Space-Track `decay` / TIP; Aerospace [CORDS](https://aerospace.org/reentries) (2000 sonrası, 2 yıldan eskiler CSV) | GCAT en uygun (CC-BY); planet4589.org ağ izni gerekir |
| Jeomanyetik fırtınalar (Ap) yok; aylık F10.7 kısa dalgalanmaları düzler | Aynı `SW-All.txt` günlük Ap ve günlük F10.7 içerir | §4.2d: aylık Ap eklendi; günlük çözünürlük yok |
| GTO roket gövdeleri gibi B*'ı güvenilmez çok eksantrik cisimler | Gondelach, Armellin & Lidtke 2017 ([doi:10.1155/2017/7309637](https://doi.org/10.1155/2017/7309637)): 101 GTO roket gövdesiyle TLE'den balistik katsayı kestirimi ve yeniden giriş tahmini sınaması | Yöntem kaynağı; veri Space-Track'ten |
| Güneş çevriminin gelecek genliği | NOAA SWPC [tahmini](https://www.swpc.noaa.gov/products/solar-cycle-progression) (`predicted-solar-cycle.json`, aralıklı); CelesTrak aylık tahmini zaten tabloda | Tablo kullanılıyor; NOAA aralıkları belirsizlik bandı için kullanılabilir |

### 4.2d GCAT ve tarihsel TLE arşiviyle çok yıllık sınama

planet4589.org'a erişim açılınca iki kaynak kullanıldı (ikisi de J. McDowell): [GCAT](https://planet4589.org/space/gcat/) nesne kataloğu (`satcat.tsv`, CC-BY; 69.436 kayıt, her yeniden girişin tarihi) ve [tarihsel TLE arşivi](https://planet4589.org/space/ele.html) (nesne başına dosya; site, ABD hükümeti kaynaklı TLE'lerin yeniden dağıtımı kısıtlamayan kaynaklardan alındığını belirtir).

**Güncel örneğin gerçek anları.** 2025–26 LEO örneğinde "gerçek" an artık GCAT'teki DDate. Modelle tamamlanan anlar GCAT'le medyan 0,01 gün, %90'ı ±1,1 gün içinde uyuşuyordu; ama 6 satırın cismi aslında yeniden girmemişti (GCAT'e göre 3'ü yörüngede, 3'ü istasyona kenetli) ve 71 cismin GCAT tarihi yoktu. Örnek yalnız GCAT'in yeniden girdi dediği 249 cisimle (533 tahmin) yeniden üretildi (`tools/yeniden_giris_ornegi.mjs --gcat`).

**Tarihsel örnek.** `tools/tarihsel_ornek.mjs`: GCAT'ten 1965–2016 arasında yeniden girmiş, ömrü ≥ 1,5 yıl, perije 150–900 km cisimler (9.090 aday), on yıl başına tohumlu rastgele en çok 160; arşivden yeniden girişten ~1 ay ile ~8 yıl önceki TLE'ler ("est/guess" etiketli uydurulmuş elemanlar atılır). Sonuç: 758 cisim, 3.169 tahmin (`fixtures/reentry_hist.json`). Bu dönem için F10.7 ve Ap gözlenmiş olduğundan bu sınama fiziği sınar; ortalama çevrimli koşu, Güneş tahmininin olmadığı durumu temsil eder.

**Bulunan iki kusur ve düzeltmeleri:**

| Sorun | Kanıt | Düzeltme |
|---|---|---|
| Yoğunluğun Güneş aktivitesine duyarlılığı zayıftı | Gözlenen F10.7 ile bile düzgün +%15–20 "fazla uzun" eğilim; aktivite artarken 1,32, azalırken 1,07; 400 km'de en az–en çok yoğunluk oranı modelde ~4,8 (ölçülmüş modellerde ~10) | Aktivite terimine 1,4 katsayısı (on yılların iki yarısında ayrı ayrı en iyi 1,4–1,5; fiziksel olarak 400 km'de ~8,6 kat) |
| B* ile ṅ 3 kattan çok uyuşmadığında yalnız B* kullanılıyordu | 44 tahminde medyan 130 kat fazla uzun: eski TLE'lerde B* çoğu kez anlamsız küçük | Uyuşmazlıkta gözlenen bozunma (ṅ); geçmiş eğimi varsa o öncelikli |

Ayrıca F10.7 tablosuna aylık ortalama Ap eklendi (gözlenen aylar; tahmin aylarında son 12 ayın ortalaması). Etkisi küçük ama tutarlı (1,5–10 yıl kala medyan |ln hata| 0,339 → 0,328).

**Sonuç** (gözlenen F10.7 + Ap; tahmin / gerçek kalan süre):

| Yeniden girişe kalan | n | Medyan | %68 aralığı | 2 kat içinde | Ortalama çevrimle 2× içinde | Sabit atmosferle 2× içinde |
|---|---|---|---|---|---|---|
| < 2 ay | 532 | 1,05 | 0,83–1,40 | %94 | %95 | %95 |
| 2 ay – 1,5 yıl | 1.644 | 1,10 | 0,78–1,71 | %86 | %83 | %75 |
| 1,5–3 yıl | 489 | 1,07 | 0,74–1,75 | %84 | %80 | %45 |
| 3–12 yıl | 504 | 1,00 | 0,70–2,41 | %72 | %62 | %34 |
| "yüksek" güven verilenler | 318 | — | — | %98 | — | — |

1,5–12 yıl kala medyan |ln hata|: gözlenen F10.7 ile 0,250, ortalama çevrimle 0,416, sabit atmosferle 0,938. Yani çok yıllık tahminin hatasının büyük kısmı Güneş aktivitesinin bilinmemesinden gelir; aktivite biliniyorsa model 3–12 yıl kala da yansız (medyan 1,00).

**Güncel veride etkisi** (Temmuz 2025'te bilinen tahminle, adil): 249 cismin 533 tahmini medyan 0,99 (%68: 0,82–1,33), %95'i 2 kat içinde; medyan |ln hata| 0,150 (ortalama çevrimle 0,216, sabit atmosferle 0,218). İstisna: 366 uzun ömürlü cismin 2025–26 bir yıllık düşüşü 1,16 kat fazla tahmin ediliyor (önce 1,04); sabit atmosfer burada 0,88 ile biraz daha iyi. Nedeni Temmuz 2025 CelesTrak tahmininin Ekim–Kasım 2025 aktivitesini yüksek öngörmesi (~162'ye karşı gözlenen ~140 sfu; [Lumara](https://lumara-space.app/solar-cycle-25.html)): daha duyarlı model, tahmin hatasını da büyütür. Bu, gerçek kullanımdaki koşuldur ve testte açıkça sınanır.

**Kalan sınırlar.** Gelecek Güneş çevrimlerinin genliği (kaynak: NOAA SWPC aralıklı çevrim tahmini; bir belirsizlik bandı olarak eklenebilir). Aylık Ap kısa fırtınaları düzler (günlük Ap aynı dosyada). Tarihsel TLE'lerin kalitesi dönemden döneme değişir; 2016 sonrası arşivde seyrek. GTO roket gövdeleri ve çok eksantrik yörüngelerin son haftaları (§4.2c).

### 4.2e Kalan sınırların kapatılması

§4.2d sonunda dört sınır kalmıştı. Hepsi gerçek kayıtla incelendi.

**1. GTO/HEO roket gövdeleri.** Space-Track gerekmeden, GCAT ve McDowell arşivinden 1975–2016 arasında yeniden girmiş 464 roket gövdesi ve yük (apoje ≥ 15.000 km; 1.678 tahmin; `fixtures/reentry_heo.json`, `tools/tarihsel_ornek.mjs --heo`). Sonuç (tahmin / gerçek):

| Kalan süre | n | Medyan | %68 | 2 kat içinde | Yalnız sürüklenmeyle 2 kat içinde |
|---|---|---|---|---|---|
| 0,7–10 yıl | 1.096 | 0,95 | 0,72–1,03 | %86 | %8 |
| 2 ay – 0,7 yıl | 453 | 0,79 | — | %81 | %5 |
| < 2 ay | 129 | 1,03 | — | %74 | %5 |

Ay–Güneş modeli bu cisimlerde çok yıllık ölçekte yansız. 2 ay – 0,7 yıl kala tahminler ~%20 kısa kalıyor (bilinen sınır).

**2. Çok eksantrik yörüngelerin son haftaları.** Yeniden giriş eşiği (ortalama perije), Cluster'ın 3 cismine göre seçilmiş 80 km yerine 464 cismin iki yarısında ayrı ayrı sınandı. İki yarıda da en iyisi 50–60 km çıktı, 60 seçildi. Son 2 ay kala 2 kat içinde kalma %53'ten %74'e çıktı; medyan 0,94'ten 1,03'e. Uzun vadeli sonuçlar değişmedi; Cluster Samba/Tango medyan 1,04 (0,63–1,24).

SDP4 ile her perije geçişini izleyip ilk alçak geçişte yeniden giriş saymak da denendi. Ortalama modelden belirgin kötü çıktı (2 ay kala 2 kat içinde %42–47, ortalama modelle %74) ve kullanılmadı.

**3. Gelecek Güneş çevrimi.** Bu belirsizlik giderilemez, ama artık sayısal olarak gösteriliyor. Her tahmine gerçek kayıtla ayarlanmış %68 olası aralık eşlik eder (`lifeRange`, `fmtRange`; ör. "~2031 (4,9 yıl sonra; olası aralık 2029–2034)"). Aralık, gerçek / tahmin oranının %16 ve %84 dilimleridir: LEO için 758 tarihsel cismin tahminleri Güneş aktivitesi bilinmiyormuş gibi (ortalama çevrimle) hesaplanarak, GTO/HEO için 464 cisimden. Dilimler gerçek kalan süreye göre kurulur. Tahmin edilen süreye göre kurulsaydı seçim yanlılığı olurdu: örnek gerçek süreye göre seçildiğinden "uzun tahmin edilip gerçekleşmiş" cisimler zorunlu olarak erken inenlerdir. Uygulamada dilim tahmin edilen süreye göre aranır.

Kapsama:
- LEO çapraz (cisimlerin iki yarısı): %69 / %69.
- Gerçek süre dilimlerinde %67–79.
- 2025–26 gerçek yeniden girişlerinde, uygulamanın tahmin koşulunda: %86 (aralık temkinli).
- GTO/HEO: %67 (son ay diliminde %44).

12 yıldan uzun sürelerde aralık sınanmamıştır ve metinde böyle yazar.

**4. Aylık Ap.** Günlük F10.7 ve Ap ile aylık ortalamalar karşılaştırıldı (1957–2025, `SW-All.txt`). Yoğunluğun Ap ve F10.7'ye bağlılığı doğrusal olmadığından aylık ortalama, ortalama yoğunluğu biraz düşük verir:

| İrtifa | Medyan sapma | Ayların %95'inde en çok | En kötü ay |
|---|---|---|---|
| 300 km | %0,5 | %2 | — |
| 400 km | %2 | %11 | %59 (büyük fırtına ayı) |
| 600 km | %7 | %45 | — |

Bu, olası aralığın (±%30–50) yanında küçüktür. Gelecekteki fırtınalar zaten öngörülemez; etkileri gerçek kayıttan türetilen aralığın içindedir. Günlük çözünürlük eklenmedi.

**Hâlâ kalanlar.**
- GTO/HEO'da 2 ay – 0,7 yıl kala ~%20 kısa tahmin.
- Çok eksantrik yörüngelerde son ay; aralık kapsaması %44.
- 12 yıldan uzun tahminlerin aralığı sınanmadı.
- 2016 sonrası tarihsel TLE arşivi seyrek.

### 4.2f Kalan sınırların yayımlanmış modellere dayandırılması

§4.2d'deki 1,4 ayar katsayısı ve §4.2e'deki üç sınır, her biri yayımlanmış bir modele dayanan değişikliklerle yeniden ele alındı. Ayarlanmış katsayı kalmadı.

**1. Atmosfer: NRL MSIS 2.1.** Vallado'nun tek ortalama tablosu ve yaklaşık Güneş bağıntısı yerine NRL MSIS 2.1 kullanılıyor (Emmert vd. 2021, *Earth and Space Science* 8, e2020EA001321; NRLMSISE-00'ın halefi). Tablo `pymsis` ile üretildi (`tools/msis_tablo.py`). Ln ρ(h; F10.7, Ap), 60–1.000 km, 8 F10.7 × 5 Ap düzeyi için; enlem (alan ağırlıklı), yerel saat ve dört mevsim üzerinden küresel ortalama alındı, çünkü yörünge ortalamalı bozunma bunların hepsini süpürür. Tablo aradeğerlemesi doğrudan MSIS'ten en çok %4,4 farklı (test).

MSIS, veriyle bulunan duyarlılık sorununu bağımsız olarak doğruluyor: 400 km'de Güneş en az–en çok (F10.7 80 → 250) yoğunluk oranı 12 kat. Eski bağıntı 4,8 kat veriyordu, 1,4 katsayısıyla 8,6 kat. Katsayı kaldırıldı ve doğruluk korundu (tarihsel 1,5–3 / 3–12 yıl, medyan |ln hata| 0,248 / 0,255; ayarlı modelde 0,234 / 0,270).

**2. B* → bozunma hızı: SGP4 C₁.** MSIS'le de kalan ~%10 "fazla uzun" eğilim dış merkezlikle büyüyordu (e < 0,003: 1,06; 0,02–0,3: 1,21). Nedeni şu: B*, SGP4'ün kendi yoğunluk yasasıyla uydurulmuş bir değer (ρ ∝ ((q₀−s)/(r−s))⁴). Bu yasanın ölçek yüksekliği 400 km'de ~80 km, MSIS'te 55–70 km. Eksantrik yörüngede ortalama sürüklenme ∝ ρₚ√(H/ae) olduğundan, B*'ı perijedeki yoğunluğa çevirmek bozunmayı küçük gösteriyordu.

Artık SGP4'ün B*'tan öngördüğü bozunma hızı korunuyor: a(t) = a₀(1 − C₁t − …)², yani çağda da/dt = −2a₀C₁ (Hoots & Roehrich 1980; Vallado vd. 2006, AIAA 2006-6753). Uygulama `satellite.js`'in `cc1` değeriyle 5·10⁻⁸ içinde aynı. Sonuç:

| Tarihsel (gözlenen F10.7) | Önce (ayarlı) | Şimdi |
|---|---|---|
| 0,15–1,5 yıl, 2 kat içinde | %86 | %89 |
| 1,5–3 yıl, medyan / 2 kat içinde | 1,07 / %84 | 1,05 / %87 |
| 3–12 yıl, medyan / 2 kat içinde | 1,00 / %72 | 1,05 / %75 |
| Dış merkezlik dilimleri (medyan) | 1,06 / 1,14 / 1,21 | 1,02 / 1,03 / 1,11 |

Güncel 2025–26 örneği değişmedi (%68: 0,81–1,33). 2025–26 bir yıllık düşüş sınaması 1,16'da kaldı. Bu sınama Temmuz 2025 tahminini kullanıyor; o tahmin Ağu–Ara 2025 aktivitesini ~160 sfu öngörmüştü, gerçek ~140'tı, ve MSIS'te 500 km'de bu fark yoğunluğu ~1,5 kat değiştirir.

**3. GTO/HEO orta vade: Dünya basıklığı.**
- *Teşhis:* 2 ay – 0,7 yıl kala tahminler ~%20 kısa kalıyordu. SGP4 C₁ eşlemesinden sonra apoje düşüşü gözlemle uyuştu (model/gözlem 1,72 → 1,05), ama kısa tahminlerin çoğu yüksek eğimli (Molniya türü) cisimlerdi: 60–120° eğimde medyan 0,77, düşük eğimde 0,93. 12 saatlik rezonans neden değildi; rezonans dışı yüksek eğimliler de 0,75.
- *Neden:* Bu yörüngelerde perije yüksek enlemde (ω ≈ 270° iken ~63° güney), ve basık Dünya'da yüzey orada ekvatordan R_e·f·sin²φ ≈ 17 km daha yakın. Model irtifayı r − R_e ile ölçtüğünden perijeyi alçak sayıyordu.
- *Düzeltme:* Ay–Güneş modelinde zaten izlenen perije birim vektörünün z bileşeni sin φ'dir; irtifaya R_e·f·sin²φ eklendi (f = 1/298,257). Eşik ayarı yapılmadı; iki yarıda en iyisi yine 60–70 km.
- *Sonuç:* 2 ay – 0,7 yıl kala medyan 0,82 → 0,90 (yüksek eğimde 0,77 → 0,88), medyan |ln hata| 0,228 / 0,337 → 0,171 / 0,232; 0,7 yıldan uzun kala 2 kat içinde %88.

Reddedilen iki hipotez de kayıtlı:
- *Gözlenen a(t) eğiminden ya da Gondelach vd. (2017) yöntemiyle uydurulmuş balistik katsayı:* düzeltmedi. Sorun genlikte değildi.
- *J3:* J3'ün dış merkezlik terimi (1 − 5/4 sin²i) cos ω çarpanı taşır. Molniya'da (i ≈ 63,4°, ω ≈ 270°) iki çarpan da ~0'dır.

**4. Olası aralık: sağdan sansürlü Kaplan–Meier.** Önceki aralık yalnız yeniden girmiş cisimlerden kuruluyordu. Bu seçim gerçek süreyi ≤ 9,6 yılla sınırladığı için uzun kuyruğu kesiyordu. Doğru yöntem şöyle uygulandı:

- *Örnek:* Pasif LEO cisimleri (roket gövdesi, enkaz, parça) sonuca bakmadan seçildi; cisim başına rastgele iki TLE çağı (1965–2015) alındı. GCAT'e göre hâlâ yörüngede olanlar sağdan sansürlü gözlemdir. Ön süzgeç (bugünkü perije ≤ 900 km, apoje ≤ 3.000 km), pasif cisimde ikisi de yalnız azaldığından çağdaki koşulu yanlılıksız kapsar.
- *Tahmin vekili:* Çağa kadar gözlenen F10.7/Ap, sonrası son bilinen çevrim minimumuna (SILSO 13 aylık düzleştirilmiş minimumları: 1964, 1976, 1986, 1996, 2008, 2019) göre evrelenmiş ortalama genlikli çevrim. Gelecek çevrimin belirsizliği aralığın içindedir. Sabit 2019 evresiyle geriye uzatılan ortalama çevrim adil değildi: çevrim süreleri 9–14 yıl arasında değiştiği için evre kayıyor ve çok yıllık tahmini ~1,3 kat uzatıyordu.
- *Kestirim:* Gerçek / tahmin oranının dağılımı, tahmin edilen ömür dilimlerinde Kaplan–Meier çarpım-limit kestiricisiyle (Kaplan & Meier 1958, *JASA* 53:457) bulundu.

Tahmin vekiliyle medyan 60 yıla kadar 0,85–1,06: model uzun vadede de yansız. %68 aralığı (1.551 cisim, 3.102 tahmin; iki yarıda kararlı):

| Tahmin edilen ömür | Aralık (gerçek / tahmin) |
|---|---|
| < 30 gün | 0,73–1,36 |
| 30–120 gün | 0,39–1,31 |
| 120 gün – 1 yıl | 0,58–1,84 |
| 1–5 yıl | 0,57–3,63 |
| 5–25 yıl | 0,52–1,82 |
| 25–60 yıl | ≥ 0,49 (üst sınır belirlenemez) |
| > 60 yıl | sınanamaz |

- *Bağımsız sınama:* Farklı tohumla seçilmiş ikinci örnekte (1.550 cisim, 744 sansürlü; `fixtures/reentry_km.json`) Kaplan–Meier kapsaması her dilimde %65–72; 25–60 yılda alt sınırın F değeri 0,14 (hedef 0,16).
- *Log-normal AFT olmaz:* Sansürlü en çok olabilirlikle denendi. KM'nin tam belirlendiği dilimlerde bile uyuşmadı (ör. < 30 gün kala %16 dilimi 0,51'e karşı 0,73), bu yüzden üst sınırı dışdeğerlemek için kullanılmadı.
- *GTO/HEO:* Bu yörüngelerde perije Ay–Güneş etkisiyle iki yönde değiştiğinden monoton bir ön süzgeç, dolayısıyla sonuçtan bağımsız sansürlü örnek kurulamıyor. Aralık yeniden girmiş 464 cisimden gerçek süreye göre kuruldu (çapraz kapsama %64–69); 25 yılı aşan tahminler sınanamaz.

**Kalanlar.**
- GTO/HEO son 2 ay: 2 kat içinde %74.
- Molniya'da orta vade: 0,88.
- 60 yılı aşan LEO tahminleri sınanamaz; 1965'ten bu yana geçen süre bunu sınırlıyor.
- Sürüklenme verisi olmayan kayıtlar (B* ≤ 0 ve ṅ ≤ 0) için tahmin verilmiyor; tarihsel örnekte bunların 53'ü sonradan yeniden girdi.

### 4.2g Birleştirme sonrası denetim: gözlenen 2025–26 uzay havası

#37 birleştirildikten sonra haftalık iş akışı (`gecmis.yml`) CelesTrak'tan 12 Kasım 2026'ya kadar gözlenmiş F10.7 ve Ap'yi aldı. İki sonuç çıktı.

**1. Testlerin canlı tabloya bağlı olması bir kusurdu.** 2025–26 sınamaları canlı `f107.json`'u okuyordu; tablo güncellenince "o günkü tahminle adil sınama" anlamını yitiriyordu. İş akışının test adımı başarısız oldu ve veri güncellemesi durdu; güvenlik önlemi doğru çalıştı, `main`'e bir şey yazılmadı. Sınamalar artık tablonun 20 Temmuz 2025'te dondurulmuş kopyasını kullanıyor (`fixtures/f107_2025-07-20.json`); canlı tablo yalnız yapısal olarak denetleniyor. İş akışı dalda yeniden çalıştırıldı ve geçti.

**2. Gözlenen uzay havasıyla 2025–26:**

| | Temmuz 2025 tahmini | Gözlenen, aylık | Gözlenen, günlük F81 + Ap |
|---|---|---|---|
| Tüm yeniden girişler, medyan \|ln hata\| | 0,150 | 0,206 | 0,173 |
| ~330 gün kala, medyan | 0,95 | 1,27 | 1,18 |
| 1 yıllık düşüş, tahmin/gözlenen | 1,16 | 0,75 | 0,80 |

*Günlük çözünürlük.* `uzay_havasi.mjs` artık son ~3 yılın günlük 81 günlük ortalama F10.7'sini ve günlük Ap'sini yazıyor; MSIS'in iki girdisi ayrı ayrı (taban sıcaklık ve fırtına ısınması). Model bu gözlenen aralıkta günlük değeri kullanıyor; açığın ~%20'sini kapatıyor.

*Kalanın nedeni.* B*'tan bağımsız bir ölçütle bulundu: 1.303 serbest bozunan edilgen cismin (400–650 km) 4 haftalık pencerelerde gözlenen da/dt'sinin, gözlenen uzay havasıyla MSIS'ten hesaplanan yoğunluğa oranı (cismin kendi ortancasına göre). Oran aydan aya 0,69–1,31 arasında dalgalanıyor; sistematik bir eğilim yok. Bu, MSIS'in yayımlanmış aylık doğruluğuyla tutarlıdır (yaklaşık ±%15–30). Ağustos 2025 bu dalgalanmanın dibinde (0,62–0,71): gerçek yoğunluk MSIS'in ~%35 altındaydı. 1 yıllık sınamanın cisimleri tam bu ayda B* ile bağlandığı için model bu geçici sapmayı bir yıl taşıyor ve bozunmayı eksik tahmin ediyor. 1965–2016 sınamalarında başlangıç ayları rastgele dağıldığından bu etki ortalamada siliniyor ve model yansız çıkıyor (§4.2f).

Edilgen cisimlerin B*'ından yapılan "yoğunluk" ölçümü bu dönemde yanıltıcıydı (haftalık serisi iki anlık görüntü grubu arasında 0,86–2,65 salınıyor); a(t)'ye dayalı ölçüt esas alındı.

*Uygulamadaki karşılığı.* Geçmiş a(t) eğimi olan serbest bozunan uydularda sürüklenme genliği aylar boyu ortalanır (`calibHist`); başlangıç ayının sapması büyük ölçüde silinir. Yalnız B*'a dayanan tahminler bu ±%30'luk aylık belirsizliği taşır; olası aralık (§4.2f) bunu kapsar, çünkü rastgele başlangıç aylarından kurulmuştur.

*İleriki adım* (§4.2h'de sınandı: sapmanın kalıcı kısmı MSIS'in mevsim değişimiydi; anlık düzeltme haftalık veriyle yararsız): yoğunluk sapmasının o anki değeri, edilgen cisimlerin gözlenen bozunmasından haftalık kestirilip başlangıç bağlamasından çıkarılabilir. Bu, operasyonel HASDM'in (Storz vd. 2005) yaptığı dinamik kalibrasyonun basit bir biçimidir. Sapmanın kalıcılık süresi önce tarihsel veriden ölçülmelidir.

**3. Veri tutarlılığı.** GTO/HEO son 2 aydaki aykırı değerlerin bir bölümü "gerçek" tarihin hatası çıktı: GCAT'teki yeniden giriş tarihinden yıllar sonra da arşivde TLE'si olan cisimler (çapraz etiketleme ya da tarih hatası). İki bağımsız kaynağın tutarlılığı artık denetleniyor: yeniden giriş tarihinden 10 günden sonra TLE'si olan cisimler örneklerden çıkarılıyor. Çıkarılanlar LEO tarihsel örnekte 13, GTO/HEO'da 28 ve sansürlü örnekte 19. GTO/HEO son 2 ayda 2 kat içinde kalma %74'ten %78'e çıktı. Sansürlü örnekteki Kaplan–Meier kapsaması her dilimde %62–71.

### 4.2h Açık kalan dört konu: yoğunluk sapması, GTO/HEO'nun son ayları, sürüklenme verisi olmayan kayıtlar, ufuk

§4.2g sonunda dört konu kalmıştı. Her biri bağımsız veriyle sınandı; değişiklik yalnız sınama verisinde ölçülebilir iyileşme verdiyse alındı. Sınama verileri: McDowell tarihsel TLE arşivi + GCAT (1965–2016; `reentry_hist`, `reentry_km`, `reentry_heo`) ve CelesTrak anlık görüntüleri (Tem 2025 – Kas 2026, 139 görüntü, ~3 günde bir). Bir cismin verisi hem kestirimde hem sınamada kullanılmadı.

**1. Yoğunluk sapması (HASDM benzeri düzeltme)**

*Yöntem.* Sapma, gözlenen bozunmanın MSIS'e oranıdır. Hesap şöyle yapıldı:
- 290 edilgen LEO cisminin (`reentry_km` cisimleri; `reentry_hist` cisimleri hariç) aylık pencerelerinde a(t)'nin Theil–Sen eğimi alındı.
- Bu eğim, MSIS'ten aynı yörünge için hesaplanan da/dt'ye (K = 1) bölündü.
- Cismin kendi medyanı çıkarıldı (bu, K'yı yok eder); aylık medyan alındı.
- Seri 1970–2013 arasında 416 ay kapsıyor.
- Gürültü, cisimlerin iki yarısı arasındaki ilintiyle ayrıldı (Spearman–Brown); bu yöntem Emmert (2009, *JGR* 114, A06315) ile aynı ilkeye dayanır.

*Bulgu: sapmanın kalıcı kısmı mevsimseldi.* Mevcut tablo dört mevsim tarihinin ortalamasıydı ve termosferin yarı yıllık değişimini siliyordu:

| | Std (gürültüsüz) | Özilinti: 1 / 3 / 6 / 12 ay | Takvim ayı medyanı (Nis / Tem / Eki / Oca) |
|---|---|---|---|
| Mevsimsiz tablo | 0,255 | 0,42 / −0,36 / 0,17 / 0,48 | +0,20 / −0,30 / +0,20 / −0,12 |
| MSIS 2.1'in kendi mevsim değişimiyle | 0,178 | 0,21 / −0,05 / −0,02 / 0,01 | hepsi \|·\| ≤ 0,06 |

MSIS 2.1, 400 km'de ve F10.7 = 140'ta aynı biçimi kendisi veriyor: Nisan +0,19, Temmuz −0,29, Ekim +0,14 (ln ρ, yıllık ortalamaya göre). Bu, yarı yıllık termosfer değişimidir (Paetzold & Zschörner 1961; JB2008'de ayrı bir terim, Bowman vd. 2008). 2025–26 verisinde de aynı sonuç çıktı. 1.461 cismin aylık oranı mevsimsiz 0,69–1,45 arasında dalgalanıyordu, mevsimle 0,78–1,19. Ağustos 2025'teki 0,69 "sapma" büyük ölçüde Temmuz çukuruydu (§4.2g).

*Alınan: `msis_mevsim.js`.* MSIS 2.1'den ln ρ(yılın günü) − ln ρ(dört tarih ortalaması) hesaplandı:
- Aynı küresel ortalama, Ap = 15; Ap'ye bağlılığı ≤ 0,03.
- Izgara: 8 F10.7 düzeyi × 24 yarım ay × 60–1.000 km (20 km).
- Üretici: `tools/msis_tablo.py --mevsim`. Uydurulmuş katsayı yok; modelin silinmiş parçası geri kondu.
- Tablo, tarihle birlikte doğrudan pymsis'ten en çok %2,4 farklı (mevsimsiz tabloda %36).

Sonuçlar (medyan |ln(tahmin/gerçek)|):

| Sınama | Önce | Sonra |
|---|---|---|
| Tarihsel 1965–2016, gözlenen F10.7 (3.108) | 0,217 | 0,202 (0,15–1,5 yıl: 0,240 → 0,213; 2× %89 → %91) |
| Tarihsel, Güneş tahmin vekiliyle (gerçek kullanım koşulu) | 0,279 | 0,250 (her dilimde daha iyi: 0,176/0,285/0,300/0,425 → 0,173/0,247/0,267/0,411) |
| 2025–26 yeniden girişler, gözlenen uzay havası | 0,183 | 0,168 (~330 gün kala medyan 1,21 → 0,85) |
| 2025–26 bir yıllık düşüş, gözlenen uzay havası | medyan 0,80 | 1,20 (\|ln\| 0,22 → 0,18) |
| 2025–26, 7 başlangıç ayı, ilk genlik gözlenen eğimden (B* gürültüsü yok) | ort. \|ln medyan\| 0,236 | 0,157 |
| Kaplan–Meier kapsaması (dilimler) | %69/62/66/70/70 | %69/66/72/71/72 |

Bir sınama kötüleşti: Temmuz 2025 tahminiyle (dondurulmuş tablo) 2025–26. Sayılar:
- Tüm yeniden girişler: 0,150 → 0,208.
- ~330 gün kala: medyan 0,98 → 0,73.
- Bir yıllık düşüş: 1,16 → 1,70.

Nedeni şu: o günkü CelesTrak tahmini Ağu 2025 – 2026 aktivitesini ~%15 yüksek öngördü. Bu hata eskiden Temmuz çukurunda bağlanan küçük genlikle birbirini götürüyordu. Gözlenen uzay havasıyla aynı örnekler iyileşiyor; 50 yıllık tahmin vekili sınaması da her dilimde iyileşiyor. Bu yüzden değişiklik alındı. Testler iki koşulu ayrı sınıyor; gözlenen uzay havası 12 Kasım 2026'da `fixtures/f107_2026-11-12.json` olarak donduruldu.

*Reddedilen: o anki sapmanın kestirilip çıkarılması (DCA; Storz vd. 2005, Tobiska vd. 2021).* Her tarihsel tahmin çağı için sapma lnA₀, test dışı 274 cismin çağdan önceki penceredeki eğiminden kestirildi. Tahmin şöyle düzeltildi: kr(t) = kr₀·exp(lnA₀(e^(−t/τ) − 1)). τ erken yarıda (1990 öncesi) seçildi, geç yarıda sınandı.

| Sapma kestirimi | Düzeltmesiz → düzeltmeli |
|---|---|
| 28 günlük pencere | 0,197 → 0,204 (kötü) |
| 14 gün | 0,193 → 0,185 |
| 7 gün, B* ile eşzamanlı | 0,189 → 0,163 (geç yarı 0,197 → 0,160, τ = 40 g) |
| 7 gün, 3 gün eski | 0,190 → 0,187 |
| 7 gün, 7 gün eski | 0,194 → 0,225 (kötü) |
| 7 gün, 14 gün eski | 0,192 → 0,226 (kötü) |
| Eşzamanlı, edilgen cisimlerin B*'ından | 0,191 → 0,197 (kötü) |

Sonuç: düzeltmenin yararlandığı sapma birkaç günde kayboluyor. Yalnız B*'ın uydurulduğu günlerle aynı günlerden kestirilirse işe yarıyor. Haftalık veri akışında (`gecmis.yml`, 7 günde bir görüntü) sapma 0–7+ gün eski olur ve tahmini kötüleştirir. Bu yüzden alınmadı. Operasyonel HASDM'in saatlik/günlük güncellemesi bu yüzden gereklidir. Mevsim düzeltmesinden sonra aylık sapmanın 2 ay ve ötesinde kalıcılığı yok (özilinti ≈ 0); olası aralık (§4.2f) rastgele başlangıç aylarından kurulduğu için bu ±%18'i zaten kapsıyor.

**2. GTO/HEO son 2 ay (önce: 2 kat içinde %78)**

114 tahmin (hepsi ~30 gün kala) tek tek incelendi. Üç neden ayrıldı:

- *B* ≤ 0 kayıtlar (15).* Model bunlarda yalnız Ay–Güneş çekimini tümlüyordu (2 kat içinde %60, medyan 1,94). Madde 3'teki roket gövdesi öncül B*'ıyla:
  - son 2 ay: %60 → %87;
  - 2 ay – 0,7 yıl (51): %75 → %78;
  - 0,7 yıl üstü (306): %87 → %91.
  Alındı. Sonuç: son 2 ayda 2 kat içinde **%78 → %82** (|ln| 0,323 → 0,296); 2 ay – 0,7 yılda %84 → %85; 0,7 yıl üstünde %89 → %90.
- *Son haftalarda B*'ın gecikmesi.* Örnek 15808 (Molniya): 27 gün kala B* 1,4·10⁻⁴, ama apoje günde ~600 km düşüyor. B* gerçek bozunmanın birkaç katı küçük. Önceki TLE'lerin a(t) eğimi denendi (20 günlük pencere, B* ile geometrik ortalama). |ln| 0,296 → 0,252 oldu, ama 2 kat içinde kalma değişmedi (%82 → %81). Ayrıca uygulamanın haftalık geçmiş özeti derin uzay cisimlerini içermiyor ve 7 günde bir örnekleniyor. Alınmadı.
  Bu sınama bir kusur buldu ve kusur düzeltildi: eğim dilim ortasındaki yörüngeye bağlanırken a·e sabit tutuluyordu. Bu, çok eksantrik yörüngede perijeyi Δa kadar yükseltiyordu ve ömür ~0 çıkıyordu. Artık e > 0,1'de perije korunuyor; test: 160 × 9.000 km'de kalan ömür 116 ↔ 110 gün.
- *Veri çelişkisi (1).* 39121'in son TLE'si GCAT tarihinden 2 gün önce 289 × 33.961 km. O hâlden 2 günde inemez; tarih ya da etiket hatalı.

Kısa periyotlu J2 terimlerinin perije yüksekliğine katkısı J2·R²/p ≈ 3 km'dir. Bu, gözlenen B* hatalarının (3–10 kat) yanında küçüktür. Ay–Güneş evresinin etkisi bu örnekte ayrıca çözülemedi: başarısız tahminlerin ω'sı tipik GTO değerleriydi (186–297°).

**3. Sürüklenme verisi olmayan kayıtlar (B* ≤ 0, ṅ ≤ 0)**

B* ∝ C_D·A/m cismin kendi özelliğidir. Bu yüzden sınıfının tipik B*'ı ile kaba bir tahmin verilir. Öncül şöyle kuruldu:
- *Kaynak:* `reentry_hist` + `reentry_km` cisimlerinin çift NORAD numaralılarının B* > 0 TLE'leri (perije 150–900 km, cisim başına en çok 5).
- *Sınıflar (GCAT türü), %16 / %50 / %84:*
  - roket gövdesi 4,2·10⁻⁵ / 4,8·10⁻⁴ / 1,0·10⁻³ (n = 460);
  - enkaz 2,6·10⁻⁴ / 1,16·10⁻³ / 5,5·10⁻³ (n = 3.866);
  - yük 8,4·10⁻⁵ / 3,1·10⁻⁴ / 1,5·10⁻³ (n = 87; az).
- *Sınama:* tek numaralı cisimlerin 312 B* ≤ 0 kaydı; 243'ü yeniden girdi, gerisi sansürlü (`fixtures/reentry_nodrag.json`).
- *Sonuç:*
  - medyan tahmin/gerçek 0,95; 2 kat içinde %52; Kaplan–Meier F(0,5) = 0,20, F(2) = 0,65;
  - %84–%16 B*'tan kurulan ömür aralığının kapsaması %66–68 (hedef %68). Aralık bu yüzden BAND'le çarpılmadan B* dağılımından kurulur.
  - Tüm sınıflar tek havuzda kapsamayı değiştirmedi (%69).

Uygulamada sınıf adından ya da OBJECT_TYPE'tan bulunur (R/B, DEB). Bu kayıtlar önce hiç tahmin almıyordu. Şimdi "sürüklenme verisi yok (B* ≤ 0): sınıfının tipik B*'ı ile kaba tahmin" notuyla, güven "düşük" ve olası aralıkla gösterilir. GTO/HEO'da da aynı öncül kullanılır (madde 2).

**4. 60 yıl ufku**

Kaplan–Meier sansürlü örnekte (`reentry_km`) 60 yıldan uzun tahmin edilen 305 kayıt var; medyan tahmin 108 yıl. Bunların izleme süresi en çok 50 yıl, yeniden giren 16. Sonuçlar:
- Gözlenebilen en büyük gerçek/tahmin oranı 0,72; F(0,49) = 0,08. %16 dilimine bile ulaşılamıyor, yani tahminin ne alt ne üst %68 sınırı belirlenebiliyor.
- 25–60 yıl diliminde alt sınır belirlenebiliyor (F(0,49) = 0,16), üst sınır belirlenemiyor (gözlenebilen en çok F 0,22).

Bu ölçekte hata kaynaklarının çoğu modelde değil:
- *Gelecek Güneş çevrimleri:* 60 yıl beş-altı çevrimdir; genlikleri önceden bilinemez.
- *Termosferin uzun dönem soğuması:* Emmert (2015, *JGR Space Physics* 120) 1967–2005 yörünge sürüklenmesinden 400 km'de on yılda yaklaşık −%2 buldu (Güneş en azında daha büyük). MSIS bu eğilimi içermez; bu, yarım yüzyılda ömrü sistematik uzatan bir etkendir.
- *A/m değişimi:* tutum ve parçalanma.

*Karar.* 60 yılı (derin uzayda 25 yılı; §4.2f) aşan tahminde tarih verilmez:
- Durum `long`, `beyond`; ekranda "> 60 yıl (tarih sınanamaz; en erken olası ~YYYY)".
- En erken olası tarih, tahminin 0,49'udur: sınamada bu cisimlerin ~%92'si bundan sonra yeniden girdi.
- Liste görünümleri bu cisimleri yeniden girecekler arasında saymaz. Model 300 yıla kadar yine tümlenir; alt sınır bunun için gerekir.

**Kalanlar.**
- Sapmanın gün ölçeğindeki kısmı yalnız günlük veri akışıyla kullanılabilir.
- GTO/HEO son haftalarında B* gecikmesi: derin uzay cisimleri için geçmiş özeti ve günlük örnekleme gerekir.
- Yük sınıfı öncülü küçük bir örnekten (87 TLE) çıktı.
- Temmuz 2025 Güneş tahmininin hatası, 2025–26 tahmin koşulu sınamalarında açıkta.

### 4.2i Alan adı geçişinden önceki denetim: sınıf, güven, ileriye dönük sınama

**Bağımsız başvurular.**
- *Atmosfer:* pymsis 0.13 (MSIS 2.1), 260 nokta, 110–900 km: medyan fark −%1,6, %95'i %4,3 içinde, en büyük %6,3.
- *SGP4 C₁:* Python `sgp4` ile 3.000 gerçek uyduda en büyük göreli fark 3,6·10⁻⁷.
- *Dairesel yörünge ömrü (180–500 km):* yerel MSIS ile yörünge boyunca tümlemenin 0,98–1,10 katı. Eksantrik yörüngelerde 0,92–1,43.

**Düzeltilen: inmek üzere olan uydular "yörüngesini koruyor" sayılıyordu.** `histRow` beklenen alçalmayı dilimin sonundaki (en alçak) yörüngeden, gözleneni ise dilim ortalamasından alıyordu; alçalma hızlandıkça oran küçülüyor ve cisim listeden çıkıyordu. Beklenen hız artık dilim boyunca geriye tümlenerek bulunur (`expectedOverSegment`).
- Yalnız o gün bilinen veriyle sınama (haftalık CelesTrak geçmişi, GCAT sonuçları): 7 Kasım 2026'da, sonraki 43 günde kendiliğinden inen 19 uydudan 18'i "korunuyor" sayılıyordu; şimdi 2.
- ≥ 10 yaşındaki cisimlerden varsayılan listede atlananlar: Ocak 2026'da 4/12 → 0, Haziran'da 3/8 → 0.
- Yörüngesi gerçekten korunan 80 uydunun 78'i yine "korunuyor" (`fixtures/gecmis_sinif.json`).

**Güven.** Yörüngesini koruyan uyduda manevrasız tahmin gerçeğin 2 katı içinde yalnız %2–6 kaldı. Güven bu cisimlerde "düşük", geçmişi belirsiz olanlarda bir basamak aşağıdır (`confWithHistory`).

**Olası aralığın ileriye dönük kapsaması (hedef %68).** Ekim 2025 – Ekim 2026 arasında 13 aylık tarih, takımyıldız dışı, yörüngesini korumayan cisimler. Aylık tarihler aynı cisimleri yineler, örnekler bağımsız değildir.

| Tahmin edilen süre | Temmuz 2025 F10.7 tahminiyle | Gözlenen F10.7 ile |
|---|---|---|
| 0–30 gün | %76 (n = 361) | %84 (n = 322) |
| 30–120 gün | **%47** (n = 1.134) | %76 (n = 903) |
| 120–365 gün | %68 (n = 2.535) | %87 (n = 1.904) |

30–120 gün diliminde eksik, Güneş tahmininin fazla yüksek olmasından gelir (tahminler erken). Uygulama Güneş tahminini haftalık yeniler; %47 bu yüzden kötümser bir durumdur. Dilimin sınırları değiştirilmedi.

**Ay–Güneş modelinin geçerlilik sınırı.** Temmuz 2025 TLE'lerinden Aralık 2026 perijesi (17 ay) 36 uyduda karşılaştırıldı. Başvuru: J2 + Ay + Güneş (DE440s) tam sayısal tümleme.
- a ≤ 67.000 km, manevrasız: ortalama model gerçekten en çok ~60 km saptı.
- Chandra (a = 80.800 km): ortalama model +584 km, tam sayısal −33 km. MMS 1–4 (97.500 km): −723…−754 km, tam sayısal −27…−57 km.
- Ortalama model MMS'e 3,7, Chandra'ya 6,0 yıl sonra yeniden giriş veriyordu; tam sayısal çözümde 12 yılda perije 380 ve 470 km'nin altına inmiyor.
- Daha alçak yörüngelerde ikisi uyuşuyor: PROBA-3 2,86/2,80, SJ-31 6,06/6,06, SMILE 6,25/6,80, Meridian 9 11,23/11,26 yıl.

*Karar.* a > 75.000 km'de tarih verilmez (durum `uzak`).

**Sentry.** Palermo ölçeğinden geri hesaplanan kütleler (tek çarpıcılı 467 kayıt) 2.600 kg/m³ yoğunlukla uyuşuyor (medyan fark −0,013; 2.000 ile +0,078). Enerji hesabı buna geçti.

### 4.3 Sınırlar

- Uydu gölgesi silindirik kabul edilir (yarı gölge yok); geçişlerin doğuş/batışı geometrik ufka göredir (kırılma yok: ufukta ≈ 0,57°, birkaç saniye).
- Kutup hareketi ihmal edilir (≤ 15 m).

### 4.4 Asteroitler: NASA (JPL) ve ESA verileriyle karşılaştırma

Kaynaklar 2026-11-13'te alındı: JPL SSD API'leri ([Sentry](https://ssd-api.jpl.nasa.gov/doc/sentry.html), [CAD](https://ssd-api.jpl.nasa.gov/doc/cad.html), [SBDB](https://ssd-api.jpl.nasa.gov/doc/sbdb.html), [SBDB Query](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html), [Horizons](https://ssd-api.jpl.nasa.gov/doc/horizons.html)) ve [ESA NEOCC](https://neo.ssa.esa.int/) risk listesi, özel risk listesi ve yakın geçiş listesi.

- **Sanal çarpıcılar (Sentry ve ESA risk listesi):** JPL'de 2.247, ESA'da 2.210 cisim var, 1.979'u ortak. Ortak cisimlerde log₁₀(IP_JPL/IP_ESA) medyanı 0,08 (%16–84: −0,20…0,76); 300 cisimde fark 10 katı aşıyor (az gözlenmiş, kısa yaylı cisimler; ör. 2023 VD3, 2025 OB, 2017 LD ve 2023 TB2'de ESA ~10 kat yüksek, 2022 PX1'de JPL yüksek). Yalnız bir listede olanlar var: 2010 RF12 (JPL, 2095 için IP ≈ 0,10) ESA listesinde yok. Uygulama Sentry'yi doğrudan JPL'den aldığından bu fark iki kurumun yörünge çözümleri arasındadır, uygulamada bir hata değildir.
- **Yakın geçişler (`deflect.js` ↔ JPL CAD):** 2028–2051 arasındaki 60 PHA geçişi (en yakın 30 ve rastgele 30) SBDB öğelerinden (`full-prec=1`) tümlendi. 60/60 bulundu; uzaklık farkı medyan ~%0,000, en kötü %0,03; zaman farkı medyan 0 dk; 59/60 geçiş JPL'in 3σ aralığında (Apophis 2029: JPL 38.011 km, motor 38.013 km). Dışarıda kalan tek geçiş, 162162'nin 21,7 yıllık taşımasında Yarkovsky etkisinden (A2; o sırada modellenmiyordu) gelen 250 km'lik farktır.
- **Önleme görevi ve belirsizlik (Kasım 2026):** iki cisimli Lambert (Curtis §5.3; `lambert.js`, Ay görevi tasarımıyla ortak) DART aktarımında çarpma hızını 6,167 km/s verir (ölçülen 6,1449 km/s, %0,4). B-düzlemi kovaryansının doğrusal taşıması (J·Φ·Jx) 150 örneklenmiş yörüngenin tam tümlemesiyle Apophis 2029'da büyük eksende %5, açıda 0,1° uyumlu (`test_uncert.js`). Gerçek JPL kovaryansıyla (çözüm 220, A1/A2 dahil 8×8) 2029 yakın geçiş mesafesinin 1σ belirsizliği 1,093 km, JPL CAD 3σ aralığından 1,093 km; A1/A2 atılırsa 17,3 km (16 kat fazla) olduğundan A1/A2 duyarlılığı taşınır.
- **Yarkovsky ve Dünya J2 (Kasım 2026):** `deflect.js` JPL SBDB'nin `model_pars` değerlerini (A1 radyal, A2 teğetsel, A3 normal; g(r) = ALN·(r/R0)^−NM·(1+(r/R0)^NN)^−NK) Güneş merkezli r̂, t̂ = n̂×r̂, n̂ yönlerinde uygular; Dünya'ya 0,01 AB'den yakınken Dünya J2'si (IAU 1976 presesyonlu kutup) eklenir ve durum geçiş matrisine gradyanı (sayısal) katılır. Kütleçekimsel olmayan terimin STM'ye katkısı (hıza bağlı, ~10⁻¹³ km/s² düzeyi) ihmal edilir. Apophis (JPL çözümü 220, A2 = −2,90×10⁻¹⁴ AB/gün²): 2029 geçişi 38.013,3 → **38.011,5 km** (JPL 38.011,5); 2051 geçişi 6.082.252 km / −4 sa 14 dk → **6.207.704 km / +1 dk** (JPL 6.206.849 km, fark %0,014); 2102 geçişi 3.669.894 km / −8 sa 28 dk → 3.498.814 km / +2 dk (JPL 3.499.720 km); 2116 geçişi (JPL 2.627.073 km) yalnız Yarkovsky ile bulunur (2.580.179 km, +37 dk: üç yakın geçiş sonrası kaotik bölge). **Aralık 2026:** 2051'deki 855 km'lik uyum rastlantıydı: gevşek tümleme toleransının 2029'daki 0,16 km'lik hatası model farkını götürüyordu. Tolerans 1e-13'e sıkılaştırıldı ve 1PN terimi Güneş merkezli hızla yazıldı (2021 → 2026 taşıması JPL'in 2026 çözümünden 1,1 km yerine 0,1 km farklı). Şimdi 2029: 38.011,3 km (JPL −0,1), 2051: +10.600 km (JPL 1σ'sının 0,13 katı); bağımsız SciPy/jplephem tümlemesiyle 2029'da fark 0,05 km altında. `test/test_deflect.js` bunları ve 1980'den başlatılan taramanın yakınsamasını denetler.
- **Canlı katman (iki cisim Kepler) ↔ Horizons:** Dönemi yakın (≲200 gün) 69 cisimde bugünkü konum farkı medyan 8.600 km (Dünya'dan 0,002°), +1 yılda medyan 0,02°, +10 yılda 0,5°. Ancak SBDB'deki 43.060 NEO'nun 11.519'unun dönemi 1 yıldan, 7.245'inin 5 yıldan eski (%99,6'sı U = 8–9 kayıp cisimler, ama Bennu gibi iyi belirlenmiş 19 cisim de var). Rastgele 30 eski dönemli cisimde iki cisim Kepler'in Horizons'tan farkı medyan 2,2 milyon km (0,41°), %90'lık dilimde 9,7°, en kötü 22,5°; Bennu'da (JPL dönemi 2011) 6,4 milyon km (1,1°). Ayrıca çarpmadan önce keşfedilen ve Dünya'ya çarpmış cisimler (2008 TC3, 2024 XA1…) katmanda hâlâ yörüngedeymiş gibi görünüyordu.

**Düzeltme (`tools/neo_epok.mjs`, haftalık iş akışı → `web/data/neo_epok.json`):** Dönemi 1 yıldan eski her NEO, SBDB öğelerinden saptırma motorunun tümleyicisiyle (DE440s, Güneş + gezegenler + Ay + Plüton + 1PN genel görelilik) bugüne taşınır ve yeni oskülatör öğeleri yazılır (`oscElements`, `keplerHelio`'nun tersi; gidiş-dönüş farkı < 1 mm). Eski dönemli 31 cisimde Horizons'tan fark en çok 284 km (0,00005°); Bennu'da 6,4 milyon km'den 172 km'ye iner. İstemci yeni öğeleri yalnız JPL çözümü değişmemişse (aynı dönem ve a) kullanır; JPL yeni gözlemle güncellediyse onun öğeleri kalır. Kartta özgün JPL döneminin yaşı ve taşındığı yazılır. Yerçekimsel olmayan kuvvetler yok; bunlar bilinen cisimlerde yüzlerce km'lik farka yol açar ve görüntü için önemsizdir.

**Çarpmış cisimler:** Aynı tümleme sırasında Dünya'nın R⊕ + 100 km'sine giren yörüngeler çarpmış sayılır ve katmandan çıkarılır. MOID'i < 0,002 AB olan tüm NEO'lar dönem yaşından bağımsız denetlenir. Sonuç: çarpmadan önce keşfedilmiş bilinen 13 cismin 13'ü bulundu (2008 TC3, 2014 AA, 2018 LA, 2019 MO, 2022 EB5, 2022 WJ1, 2023 CX1, 2024 BX1, 2024 RW1, 2024 UQ, 2024 XA1, 2026 JN4, 2026 RW1), yanlış alarm yok. En yakın geçiş anları bildirilen atmosfere giriş anlarıyla birkaç dakika içinde uyuşuyor (2024 XA1: 7 dk). Çalışma süresi 14.160 cisim için ~3 dk.

**Belirsizlik notu:** Bilgi kartı U parametresini MPC tanımıyla açıklar: 10 yılda ortalama anomali belirsizliği ([MPC, "Uncertainty Parameter U"](https://minorplanetcenter.net/iau/info/UValue.html); U = 8: 9,2°–41°, U = 9: > 41°). U ≥ 7 olan cisimlerde gösterilen konumun JPL nominal yörüngesi olduğu, gerçek konumun derecelerce farklı olabileceği yazılır.

Sınama: `web/test/test_neoepok.js` (fikstür `neo_epok_ref.json`: Bennu ve 2011 BG10 için SBDB öğeleri ve Horizons konumu, 2024 XA1 öğeleri).

## 5. Gerçek 3B modeller: asteroitler ve araçlar

### 5.1 Asteroit şekil modelleri (NASA Eyes, dokulu)

Uzay aracıyla görüntülenmiş sekiz asteroit artık NASA Eyes'ın renk ve normal dokulu modelleriyle çizilir (`tools/asteroit_eyes.mjs`): Bennu, Ryugu, Itokawa, Eros, Vesta, Didymos, Psyche ve Gaspra. Modeller önceki PDS modelleriyle aynı sözleşmeye çevrilir: hacim merkezi orijinde, birim hacim-eşdeğeri yarıçap, dönme ekseni glTF +Y. Hacim ve merkez imzalı dörtyüzlülerle hesaplanır.

| Denetim | Sonuç |
|---|---|
| Dönme ekseni, PDS (Gaskell) modeliyle karşılaştırma (24 eksen dönüşü, ortalama en yakın nokta uzaklığı) | Itokawa, Bennu ve Vesta: +Y. Eros'un Eyes modelinde kutup +Z'de (0,027 req uzaklıkla eşleşir); araç çevirir. |
| En büyük eylemsizlik ekseni ile +Y arasındaki açı (∫xxᵀdV, Jacobi) | Bennu 2,4°, Ryugu 0,7°, Itokawa 1,0°, Eros 0,3°, Vesta 0,5°, Didymos 2,5°, Psyche 6,4°, Gaspra 10,7° |
| Normalize boyutlar, PDS ile | Eros 3,884/1,412 (PDS 3,876/1,419), Itokawa 3,472/1,501 (3,469/1,503), Vesta 2,192/1,770 (2,154/1,784) |
| Modelin kendi ölçeği | Bennu 243 m, Didymos 388 m, Itokawa 154 m, Eros 8,39 km, Gaspra 6,08 km, Vesta 261,5 km: literatürle uyumlu |

Yarıçap her zaman katalogdan gelir. Değiştirilen cisimler PDS modelinden hesaplanmış değeri korur. Yeni cisimlerin yarıçapları literatürden alınır: Ryugu 0,448 km (Watanabe vd. 2019), Didymos 0,3805 km (Daly vd. 2023), Psyche 111 km (Shepard vd. 2021), Gaspra 6,1 km (Thomas vd. 1994).

İki model kullanılmadı ya da kapsam dışında kaldı:

- **Apophis.** Eyes modeli gövde çerçevesinde değil: en büyük eylemsizlik ekseni +Y'ye 89,6° açılı ve PDS modeliyle eşleşmiyor. Bu yüzden Brozović vd. 2018 radar modeli kaldı.
- **Psyche.** Henüz ziyaret edilmediği için yüzey dokusu temsilî; şekil radar ve uyarlamalı optikten geliyor.

Psyche ve Gaspra artık katalogda olduğundan DAMIT dizininden çıkarıldı.

Gölgelendirici, normal haritası için teğet çerçevesini türevlerden kurar (three.js getTangentFrame). Türev teğetlerle glTF normal haritasının y bileşeni ters çevrilir; GLTFLoader da aynı işlemi yapar. Işık, asteroitten Güneş'e doğru olan yönden gelir.

### 5.2 Araç (roket) modelleri

Ay görevi araçları zaten resmî NASA 3D Resources modelleridir (`tools/apollo_modelleri.mjs`):

- Apollo LM: iniş aracı.
- Apollo CSM'nin hizmet modülü: Ay yörünge kademesi.
- Saturn V S-IVB ve IU: TLI kademesi.

Diğer resmî kaynaklar araştırıldı:

| Kaynak | Bulunan | Kullanım |
|---|---|---|
| Smithsonian 3D (CC0) | Apollo 11 komuta modülü, Shuttle Discovery | Kullanılan kademelerin taraması yok |
| NASA Science 3D | 3D Resources ile aynı dosyalar | Yeni bir şey yok |
| NASA Eyes | Fırlatma aracı modeli yok | — |
| NASA 3D Resources "SLS Block 1" (.blend, 3,3 M üçgen) | Fırlatma düzeni | Kullanılamaz (aşağıya bakın) |

SLS Block 1 modeli fırlatma düzeninde: ICPS, LVSA kabuğunun; Orion hizmet modülü de panellerin altında. Modelde yalnız dış yüzeyler var, bu yüzden uzayda ayrı kademe olarak kullanılamaz.

### 5.3 Ay görevinde roket seçimi (`web/js/rockets.js`)

Simülasyon Dünya park yörüngesinde başlar. Roket seçimi, Ay'a aktarma yakışını (TLI) yapan **üst kademeyi** belirler: kuru kütle, vakum itkisi, Isp ve park yörüngesinde kalan yakıt.

Park yörüngesindeki yakıt, roketin yayımlanmış başarımından roket denklemiyle türetilir. Park yörüngesine konan toplam kütle alt kademelerce belirlenir; yük hafifse fark üst kademede yakıt olarak kalır:

- M_park = (m_kuru + P_ref) · exp(Δv_ref / (Isp·g0))
- yakıt = min(tank, M_park − m_kuru − yük)
- Δv_ref 200 km dairesel yörüngeden hesaplanır: TLI (C3 = −2 km²/s²) için 3,133 km/s, GTO için 2,455 km/s.

| Roket | TLI kademesi | Kaynak başarım | Türetilen TLI kapasitesi | 3,6 t araçla TLI yakışı |
|---|---|---|---|---|
| Saturn V (tarihî) | S-IVB + IU, J-2 1033 kN, Isp 421 s | Apollo 17 TLI yükü 46,8 t (NASA PDS: CSM + LM) | 46,8 t | ~4,5 dk |
| SLS Block 1 | ICPS, RL10B-2 110 kN, Isp 462 s | NASA: > 27 t TLI | 25,2 t (ICPS tankı sınırlar) | ~12,5 dk |
| Falcon 9 Block 5 | 2. kademe, MVac 981 kN, Isp 348 s | GTO 5,5 t (kurtarmalı) | 3,8 t | ~41 s (kesmede ~13 g) |
| Falcon Heavy | aynı 2. kademe | GTO ~8 t (yan iticiler kurtarılır) | 5,8 t | ~51 s |
| Vulcan Centaur VC2S | Centaur V, 2 × RL10C 204 kN, Isp 453,8 s | VC2 TLI 6,2 t | 6,2 t | ~5 dk |

**Denetimler.**

- Apollo 17 yüküyle S-IVB park yörüngesinde ~71 t yakıtla kalıyor ve TLI'da tükeniyor. Gerçekte ~70 t idi.
- Yayımlanan TLI yükleri park kütlesinden geri elde ediliyor (`test_rockets.js`).
- Denenen birleşimlerin hepsi Ay'a güvenle iniyor: beş roket Apollo profilinde; SLS, Vulcan ve Falcon Heavy NRHO'da; Falcon 9, Falcon Heavy, Saturn V ve SLS yörünge yükseltmeli profilde. Tek istisna Falcon 9 + NRHO: iniş aracı ~4,2 t, Falcon 9'un türetilmiş kapasitesi ~3,8 t. Tasarım bunu anlaşılır bir hatayla söylüyor ve arayüz önceki rokete dönüyor.

**İki düzeltme.**

- **TLI kesme hatası.** Görev, kesmede 0,05 s'lik bir zamanlama hatası modelliyordu. Bu hata 13 g'lik kademede ~6 m/s'lik Δv hatasına dönüşür ve MCC-1 49 m/s çıkar. Gerçek üst kademeler hıza göre kestiği için hata Δv eşdeğerine ölçeklendi: her kademede genel kademeyle aynı Δv hatası (MCC-1 5–10 m/s). Genel kademede davranış değişmedi.
- **Uzun yakışta park eğimi.** ICPS'in ~13 dakikalık yakışında çözülen park düzlemi biraz dönüyor. Eğim KSC enleminin (28,57°) altına inince rampa düzlemden geçmiyor. Gerçek roket seçiliyse tasarım bir sonraki eğimle (30°) yeniden deneniyor.

**Belirsizlikler.**

- SpaceX ve ULA kademe kuru kütlelerini yayımlamıyor: Falcon ikinci kademesi 4,0 t ve Centaur V 7,1 t ikincil kaynaklardan. 1 t'luk hata park yakıtını ~1 t değiştirir.
- Rampalar Florida'da ve birbirine ~10 km uzaklıkta. Tasarım LC-39B koordinatlarını kullanıyor.

**3B modeller.** S-IVB resmî NASA modeli. ICPS, Falcon ikinci kademesi ve Centaur V'nin kamu malı resmî modeli yok; bunlar yayımlanmış ölçülerden dönel yüzeylerle çizildi (`arac3b/roket.js`): çap, boy, çan çıkış çapı ve boyu, motor sayısı. Hidrolox alevleri soluk mavi, kerolox alevi turuncu.

### 5.4 Roket bilgi kartları (`rocketinfo.js`, `rocketsheet.js`)

Ay görevinin 2. adımındaki her gerçek roketin kartında bir ⓘ düğmesi var. Düğme bir bilgi kartı açar. Kartın içeriği:

- 3B görünüm (sürükle: döndür, tekerlek ya da iki parmak: yakınlaş; ölçek için 1,8 m'lik insan).
- Teknik özellikler.
- Kademeler ve yakıtlar.
- Tarihçe.
- Ay ve derin uzay görevleri.
- Simülasyondaki TLI kademesinin verisi.
- Numaralı kaynaklar.

Her bilgi bir kaynak numarasına bağlı; `test_rocketinfo.js` her numaranın geçerli olduğunu ve her kaynağın en az bir bilgiye bağlandığını denetliyor. Görev listeleri 3 Kasım 2026 itibarıyla güncel. Örnekler: Artemis II (1 Nisan 2026, Ay yakın geçişi), Vulcan'ın Şubat 2026 itici anomalisinden sonraki duraklaması, Griffin Mission One (planlanıyor).

**3B modeller.**

| Roket | Model | Kaynak |
|---|---|---|
| Saturn V | Resmî NASA 3D Resources modeli, 110,6 m'ye ölçeklenmiş, 227 kB | `tools/roket_modelleri.mjs` |
| SLS Block 1 | Yayımlanmış ölçülerden çizim | NASA 3D Resources'taki `.blend` dosyası tank kabuklarını içermiyor (yalnız besleme boruları, bağlantılar, motorlar ve üst kısım); parça yükseklikleri o modelden alındı |
| Falcon 9, Falcon Heavy, Vulcan | Yayımlanmış ölçülerden çizim | Kamu malı resmî model yok |

Görüntüleyici tembel yükleniyor: kart açılınca ayrı bir WebGL bağlamı oluşuyor, kapanınca serbest bırakılıyor. Böylece ilk açılış yavaşlamıyor.

Saturn V'nin TLI başarımı NASA PDS kaydına göre düzeltildi: Apollo 17'de CSM 30.320 kg + LM 16.448 kg = 46,8 t (önce 48,6 t kullanılıyordu). Park yörüngesindeki S-IVB yakıtı ~71 t çıkıyor; gerçekte ~70 t idi.

## 6. Fırlatma rampası, kalkış maliyeti, pencereler ve hava durumu

### 6.1 Rampalar (`web/data/pads.json`, `web/js/pads.js`)

The Space Devs Launch Library 2'den en az bir yörüngesel fırlatma denemesi olan **182 rampa** derlendi (`tools/rampa_derle.mjs`; `ordering=id` ile kararlı sayfalama). Rampa Ay görevinin 1. adımında seçiliyor ve görev tasarımı KSC yerine seçilen rampanın koordinatlarıyla çalışıyor: fırlatma fırsatı, rampanın hedef yörünge düzleminden geçtiği an.

Gerçek roketler yalnız gerçekte kullandıkları rampalardan seçilebiliyor:

| Roket | Rampalar |
|---|---|
| Saturn V | LC-39A, LC-39B |
| SLS | LC-39B |
| Falcon 9 | SLC-40, LC-39A, SLC-4E |
| Falcon Heavy | LC-39A |
| Vulcan | SLC-41 |

Genel kademe her rampadan fırlayabiliyor. Roket değişince rampa gerekirse roketin ilk gerçek rampasına geçiyor.

### 6.2 Kalkış fiziği

- **Eğim–azimut ilişkisi:** cos i = cos φ · sin A. Doğrudan fırlatmada eğim enlemden küçük olamaz (i ≥ |φ|). Köpek bacağı manevrası modellenmiyor.
- **Dünya dönüşünün katkısı:** rampanın eylemsiz hızının yörünge yönündeki bileşeni ω R cos φ sin A = **V_EQ · cos i** (V_EQ = 465,1 m/s). Katkı enlemden bağımsız, yalnız eğime bağlı.
- **Eğim cezası:** başvuru eğimine (Florida, 28,5°) göre ek Δv = V_EQ (cos 28,5° − cos i). Örnekler: 51,6° → +119,8 m/s; Baykonur 46° → +85,7 m/s; Kourou 5,3° → −54 m/s (kazanç). Gerçek roketlerde bu ek Δv'yi üst kademe karşılıyor sayılıyor ve park yörüngesine ulaşan kütle exp(−Δv / Isp g0) ile azalıyor. Bu birinci derece bir yaklaşım: çıkış kayıpları aynı kabul ediliyor.
- **Menzil güvenliği:** kaynağı olan menzillerde izinli fırlatma azimutları uygulanıyor; izin dışındaki fırsatlar atılıyor ve park eğimi bu aralığa çekiliyor.

| Menzil | İzinli azimut | Kaynak | Park eğimi aralığı |
|---|---|---|---|
| Doğu Menzili (Cape Canaveral / KSC) | 35°–120° | Firefly CCSFS; Wikipedia "Eastern Range" (bazı kaynaklar 37°–114°) | 28,6°–59,7° |
| Batı Menzili (Vandenberg) | 140°–260° | Firefly VSFB | ≥ 58,1° (güneye fırlatma) |
| Kourou | −10,5°–93,5° | İkincil kaynak | ≥ 5,3° |
| Diğer rampalar | Veri yok | — | Yalnız enlem sınırı |

- **Uzun yakış:** eğim KSC enleminin altına inince fırlatma fırsatı bulunamıyor. Bu durumda tasarım bir sonraki park eğimiyle yeniden deniyor (§5.3); bu artık seçili rampada da geçerli.

**Denetimler** (`test_pads.js`):

- Baykonur (46,0°, azimut 86,8°), Kourou ELA-4 (azimut 61,7°) ve Vandenberg SLC-4E (60,1°, azimut 142,6°): cos i = cos φ sin A ilişkisi 0,1° içinde tutuyor ve Ay'a güvenli iniş sağlanıyor.
- Falcon 9 Baykonur'dan seçilince tasarım anlaşılır bir hatayla duruyor.

**Varsayılan rampa düzeltildi:** Eski varsayılan "KSC LC-39B" noktası (28,5729° K, 80,6490° B) gerçek LC-39B'den (LL2: 28,6271° K, 80,6210° B) ~6 km güneydeydi. Varsayılan artık gerçek koordinat; doğrudan fırlatmada en küçük park eğimi 28,7°. Profillerin varsayılan eğimi 28,6° → 28,7° oldu. Hazır tasarımlar (`designs_default.json`; APOLLO kopyası `design_default.json`) `test/make_designs.js` ile yeniden üretildi. Altı profilin hepsi Ay'a iniyor; pencereler aynı kaldı, fırlatma anları birkaç dakika kaydı. Listedeki LC-39B (LL2 4) varsayılanın kendisi olduğu için ayrıca listelenmiyor.

### 6.3 Fırlatma pencereleri tarayıcısı

Sonraki dört pencere tasarlanıyor; her biri bir öncekinin fırlatmasından bir gün sonrasından aranıyor. İniş yerinde uygun güneş açısı gerektiği için pencereler yaklaşık ayda bir.

Tabloda her pencere için şunlar var:

- Fırlatma anı, azimut, eğim, toplam Δv.
- Gereken yakıt: iniş aracı + TLI, tasarım tabanları olmadan; böylece pencereler arasındaki gerçek fark görünüyor.
- En ucuz pencereye göre fark.
- Gerçek roketlerde TLI yakıt payı.
- Hava durumu.

Tarama sırasında ana iş parçacığının efemeris kaynağı değişiyor; sonunda geri yükleniyor.

### 6.4 Hava durumu (`web/js/weather.js`)

Veri Open-Meteo'dan geliyor: 16 güne kadar tahmin, 92 güne kadar geçmiş. İstek ziyaretçinin tarayıcısından gidiyor (anahtarsız, CORS açık); böylece her ziyaretçinin kendi günlük kotası oluyor. Bu bulut ortamının paylaşılan IP'si kotayı doldurduğu için testler örnek yanıtla yapıldı.

Kurallar NASA'nın Artemis I hava kriterleri bilgi notundan ve 45. Hava Filosu fırlatma tahminlerinden. Saatlik model verisiyle **yaklaşık göstergeler**:

| Ölçüt | Uygun değil | Riskli | Not |
|---|---|---|---|
| Yağış | ≥ 0,2 mm/sa | Olasılık ≥ %40 | |
| Yıldırım | WMO 95–99, ±1 saat | CAPE ≥ 1000 J/kg | |
| Kalkış rüzgârı | 10 m esintisi ≥ 29 kt ya da 120 m ortalaması ≥ 34 kt | ≥ 25 kt | Artemis I tepe rüzgârı: 132,5 ft'te 29 kt, 457,5 ft'te 39 kt |
| Kalın bulut | — | ≥ %90 | Katman kalınlığı modelde yok |
| 250 hPa rüzgârı | — | ≥ 100 kt | |
| Sıcaklık | — | < 5,2°C | 41,4°F, kriyojenik yakıt doldurma |

Open-Meteo'da yağış, yağış olasılığı ve esinti önceki saatin değeridir; bunlar kalkış anını içeren saatten, öbürleri en yakın saatten alınıyor. Kota dolunca (HTTP 429) istek, sınırın açılacağı ana dek yinelenmiyor.

Hiç veri yoksa sonuç "veri yok" oluyor; yanıltıcı "uygun" ya da "uygun değil" yazılmıyor. Resmî kurallardaki elektrik alanı, anvil ve debris bulutu mesafeleri modelde yok.

### 6.5 Kalkış canlandırması (`ascent.js`, `ascentplay.js`)

Uçuş adımındaki **▶ Kalkışı izle** düğmesi, seçili roketi seçili rampada tam boyuyla gösterir ve yörüngeye girişe kadar oynatır. Bitince görev girişten sürer.

Bu bir **kinematik canlandırma**. Görev fiziği ve Δv hesapları değişmiyor; fizik yine yörüngeye girişte başlıyor.

**Yol:**

- Fırlatma anındaki rampa noktasından giriş noktasına, ikisinin büyük çember düzleminde ilerliyor.
- Açı θ(τ) = θ₁ τⁿ. n, varışta yatay hızın giriş hızına eşit olacağı biçimde seçiliyor; böylece yol dikey yükselişle başlıyor.
- İrtifa h(τ) = h₁ (1 − (1 − τ^1,3)^2,2). Varışta dikey hız 0; birinci kademe ayrılmasında (τ ≈ 0,3) ~76 km (tipik ~70 km).
- Rampa WGS-84 elipsoidinde; rampadayken Dünya ile dönüyor (≈ 408 m/s).
- Sahnede Dünya küre olarak çizildiği için çizim konumu alçak irtifada küre yüzeyine yaslanıyor (20 km'de söner). Telemetri gerçek konumu kullanıyor.

**Denetimler** (`test_ascent.js`, varsayılan tasarımla):

- Rampada jeodezik irtifa 0.
- Girişte konum 8 m içinde birleşiyor; hız büyüklüğü %0,07 içinde.
- Hız yönünde ~0,6° (85 m/s) fark kalıyor: canlandırmadan fiziğe geçerken hız vektörü bu kadar sıçrıyor.

**Kademe ayrılmaları** roketlerin gerçek uçuş zamanlarında oluyor: tasarım fırlatmadan girişe süreyi seçili roketin gerçek giriş zamanından alıyor (`design.js` `ascentTime`: Saturn V 709 s, SLS 496 s, Falcon 9 520 s, Falcon Heavy 510 s, Vulcan 690 s; genel kademe 600 s, hazır tasarımlar değişmez). Canlandırma gerçek zamanlı; görev saati ile roketin uçuş saati aynı (önce her roket 600 s'ye ölçekleniyordu, SLS'te saat %21 kayıyordu):

| Roket | Olaylar | Kaynak |
|---|---|---|
| Saturn V | S-IC T+2:42, S-II T+9:09, giriş T+11:49 | Apollo 11 uçuş günlüğü |
| SLS | SRB T+2:12, LAS T+3:15, çekirdek kademe T+8:16 | Artemis I basın kiti |
| Falcon 9, Falcon Heavy, Vulcan | — | Tipik/yaklaşık zaman çizelgeleri |

Ayrılma, modelde bir kesme düzlemiyle (alt kısım çizilmiyor) ve etiketli parçaların gizlenmesiyle gösteriliyor: iticiler, kaporta, LAS.

Alev rengi birinci kademenin yakıtına göre: gazyağı turuncu, katı yakıt beyaz-sarı. Atmosfer etkileri ve düşen kademeler çizilmiyor.

### 6.6 Günlük fırlatma penceresi ve hava

Ay görevlerinde fırlatma günü kaydırılamıyor: bir günlük erteleme inişi de ~1,3 gün kaydırıyor ve iniş anında Güneş 15,7°'den 32,1°'ye çıkıyor (ölçüm: varsayılan Apollo görevi). Bu, Apollo'nun aydınlatma sınırlarının dışında. Apollo da bu yüzden ertelemede iniş yerini değiştiriyordu.

Gerçek **günlük pencere** fırlatma azimutunun değişmesiyle oluşuyor: aynı gün farklı park eğimleriyle farklı saatlerde fırsat açılıyor, iniş aynı gün kalıyor. Apollo'da azimut 72°–108° arasında değişiyor ve birkaç saatlik bir pencere oluşuyordu.

Ölçüm (13 Ekim 2026, LC-39B, Apollo profili):

| Eğim | Fırlatma (UTC) | Azimut | İniş Güneşi |
|---|---|---|---|
| 28,7° | 12:36 | 88° | 15,7° |
| 30° | 12:00 | 81° | 15,8° |
| 35° | 11:47 | 69° | 17,9° |
| 40° | 03:54 | 61° | 10,6° |
| 45° | 02:59 | 54° | 11,1° |
| 50° | 02:18 | 47° | 12,1° |

Toplam Δv tüm fırsatlarda ~5.910 m/s, birkaç m/s farkla. Gerçek roketlerde fark eğim cezasıyla (§6.2) kalan yakıta yansıyor.

**Günlük fırlatma penceresi (1. adım):**

- Menzilin izin verdiği aralıkta aday eğimler tasarlanıyor: en küçük eğim + 0; 1,3; 3,8; 6,3; 11,3; 16,3; 21,3°.
- ±10 dk içinde aynı fırsata düşenlerden yalnız en az yakıtlısı kalıyor.
- Her fırsatın fırlatma anındaki hava değerlendiriliyor (§6.4).
- **Önerilen fırsat** (`weather.js pickLaunch`): hava "uygun" olanlar arasında en az yakıtlı. Uygun yoksa riskli olanlar arasında en az yakıtlı. Hepsi "uygun değil" ise öneri yapılmıyor ("sonraki pencereyi deneyin"). Hava verisi yoksa en az yakıtlı.
- Satıra tıklayınca görev o eğimle kuruluyor.
- Mevcut görevin havası uygun değilse hava kutusunda günün diğer fırsatlarına geçiş düğmesi çıkıyor.

Örnek hava verisiyle tarayıcı denetimi: 11–13 UTC arası fırtına, 02 UTC'de 40 kt esinti. Önerilen 02:59 (45°) oldu; seçilince görev o fırsatla kuruldu.

### 6.7 Kalkışın fiziksel modeli ve görselliği (§6.5'in yerine)

**Çıkış benzetimi** (`ascentsim.js`):

- Düzlemde nokta kütle; ters kare çekim.
- U.S. Standard Atmosphere 1976 (NASA TM-X-74335); Dünya ile dönen hava; sürüklenme (kütleyle değişen balistik katsayı).
- Kademeler: gerçek yanma süreleri, itki/ağırlık ve kütle oranları. Birinci kademenin itkisi basınç düştükçe artıyor (F-1: 6.770 → 7.770 kN).
- Güdüm:
  - Dikey yükseliş, kısa eğilme, sonra hücum açısı sıfır yerçekimi dönüşü.
  - Üst kademelerde kapalı döngü uç güdüm: a_r = 6 (r₁ − r − v_r τ)/τ² + 2 v_r/τ. Bu, PEG/E-güdümünün düşey kanalı.
- Çözüm: eğilme açısı, birinci kademe ayrılma irtifasına uyacak şekilde; itki ölçeği, giriş hızına uyacak şekilde seçiliyor. İkisi sönümlü Newton ile birlikte çözülüyor; yakınsamazsa (SLS: ayrılma 47 yerine 37,7 km'de kalıyordu) itki ölçeği taranıp eğilme açısı ikiye bölmeyle bulunuyor.
- Kaynaklar: Wikipedia "Gravity turn"; arXiv 2008.13239; NASA NTRS 20180002035.

**Apollo 11 karşılaştırması** (NASA SP-4029):

| Olay | Model | Gerçek |
|---|---|---|
| S-IC kesme | 66,1 km (kalibre), 2,325 km/s | 66,1 km, 2,393 km/s (−%3) |
| S-II kesme | 198 km, 6,508 km/s | 187,2 km, 6,513 km/s (+%6, −%0,1) |
| Max-Q | T+79 s, 11 km | ~T+83 s |

Altı roketin hepsinde max-Q 53–79 s'de ve 11 km civarında (tipik 10–15 km).

Canlandırmada yol bu benzetimden geliyor: zaman gerçek (tasarımın çıkış süresi roketin giriş zamanı), yay açısı ve irtifa görevin giriş noktasına oturtuluyor.

**Göstergelerin kaynağı.** Yay açısı tasarımın sabit giriş noktasına (16°) sıkıştığından çizilen yolun türevi hızı olduğundan küçük verir (Saturn V, S-II kesmesinde 3,51 km/s ve 807 km). Hız, Mach, eylemsiz hız ve menzil bu yüzden doğrudan benzetimden okunuyor: 6,51 km/s ve 1526 km (SP-4029: 6,513 km/s ve 1618 km). Çizilen giriş noktası gerçekten yakındır (1.400 km yerine Saturn V'de ~2.600 km olmalı).

**Dikey kalkış (düzeltme).** Yol eylemsiz düzlemde çizildiği ve yay açısı giriş noktasına ölçeklendiği (ör. ×0,76) için Dünya dönüşünden gelen yatay hız da ölçekleniyordu; düzleme dik dönüş bileşeni de yoktu. Rampa ise Dünya ile 408 m/s döner: roket rampadan ~100 m/s geri kalıyor, T+13 s'de 290 m irtifadayken rampanın 1,3 km batısında görünüyordu (merdiven çıkar gibi eğik yükseliş). Düzeltme (`ascent.js`): yola c(t) = Δv₀ · t · (1 − s(τ)) eklenir; Δv₀ rampanın hızı ile yolun kalkıştaki yatay hızı arasındaki fark, s düzgün basamak. Kalkışta roket rampanın tam hızını taşır, girişte c = 0 ve c′ = 0 olur, yol görevin giriş durumuna yine oturur. Çizimin hızı bu yolun türevidir (yere göre hız kalkışta 0'dan başlar). Ölçüm (`test_ascent.js`): T+13 s'de rampadan yana 1,8–2,2 m (Saturn V, SLS, genel); girişte konum farkı < 7 m. Son %8'de hız görevin giriş hızıyla yumuşakça birleşiyor; fiziğe geçişte hız sıçraması yok (önce 85 m/s idi).

**Görsellik:**

- **Rampa:** SLS'te NASA 3D Resources **Mobile Launcher** modeli (116 m, platform 48 m; roket ekseni modelin orijini: SRB destek ayakları ve alev açıklığı ona göre bakışımlı; ayaklar zeminde, kule kuzeyde, roket 15,3 m yükseklikteki destek ayaklarında, yan iticiler doğu–batı, ekip erişim kolu geri çekilmiş). Diğer roketlerde beton platform ve yıldırım direkleri.
- **Yer (`kalkis3b/zemin.js`):** rampa çevresinden ufka dek tek ağ: rampa çerçevesinde Dünya eğriliğini izleyen kare ızgara (193 × 193 köşe; köşe aralığı rampada ~1 m, 1650 km'deki kenarda ~200 km, üstel). Görüntü çalışma anında yalnız açık lisanslı kaynaklardan (atıf ekranda): iç içe yedi seviye z18, 16, 14, 11, 9, 7, 5 (her biri 6 × 6 karo; ufukta ≈ 4 km/piksel). Her yerde **EOX Sentinel-2 cloudless 2016** (CC BY 4.0, z ≤ 15, ≈ 10 m/piksel); ABD rampalarında z14 ve z16 **USGS The National Map** ortofotosu (USDA NAIP, kamu malı, ≈ 1 m/piksel), kaba seviyeler EOX. z18 boş kalır (iki kaynakta da yok). Gölgelendirici her noktada eldeki en ince seviyeyi seçer, seviye kenarlarında yumuşak geçiş yapar. "Veri yok" yer tutucusu (düz açık gri karo) içerikten tanınıp saydam bırakılır; USGS'nin verisiz yerleri (deniz) siyah gelir, bu pikseller de saydam olur; orada kaba seviye görünür. Kabartma **AWS Terrain Tiles**'tan (Terrarium; z14/11/8/5, 3 × 3 karo). Rampa çevresi (~400 m) düz tutulur, 1,4 km'ye dek yumuşakça gerçek yüksekliğe geçer. Rampadan alçak yerler rampa düzeyine kırpılır, çünkü fizik rampayı küre yüzeyine koyar. Dağlık rampalarda (Xichang 1857 m, Vandenberg) yer kameraları zeminin üstüne kaldırılır. Hava perspektifi: pus alçak katmanda (H ≈ 2 km) yoğun; ışının deniz düzeyi eşdeğeri yolu H·(1 − e^(−h/H))/sin(görüş açısı), sönüm uzunluğu ~22 km. Gece alevin ışığı rampa çevresini aydınlatır. Kalkış sırasında küre parçaları ve taban Dünya küresi gizlenir; zemin 185 km irtifadaki ufka dek uzanır. Kameranın gördüğü yer zeminin dışına taşınca (uzaklaştırılmış görünüm, yüksek irtifada araç üstü) zemin gizlenir, Dünya küresi görünür (`launchcam.js` `groundCovers`): uzaktan kara küre üstünde yüzen kare görünmez. Sınır: düz görüntü çok yatık bakışta (≲ 1°, yerden tele objektif) şeritlenir.
- **Alev:**
  - Ortam basıncı düştükçe genişliyor ve uzuyor; şok elmasları alçakta belirgin.
  - Rengi o anda yanan kademenin yakıtına göre: gazyağı turuncu, katı yakıt beyaz-sarı, hidrolox soluk mavi, metan mavi-mor. Örneğin Saturn V'de S-IC turuncu, S-II mavi.
- **Gökyüzü:** kameranın bulunduğu yerden (irtifası ve oradaki Güneş yüksekliği): yer kamerası roket 150 km'deyken de gündüz gökyüzü görür, takip uçağı (18 km) lacivert, araç üstü kamera irtifada siyah. Ölçek yüksekliğiyle (~7,5 km) sönüyor. Ufkun ötesinde, derinlik testli kubbe. 2–25 km arasında griye değil laciverde döner (Preetham modeli gözlemciyi yerde varsayar). Tele izleme kameraları parlak alevi ölçer (pozlama 0,16): ufka yakın gökyüzü beyaza doymaz, uzaktaki alev seçilir.
- **Kalkış bulutu:** parçacıklar kameraya dönük küre gibi gölgelenir (gündüz Güneş'e bakan yüz aydınlık); aleve yakın sıcak parçacıklar gölgelenmez. Egzoz sütunu, karede roketin aldığı yol boyunca dağıtılır ve doğduğu ana göre yaşlandırılır: düşük kare hızında ya da hızlandırılmış zamanda iz kesik kesik olmaz.
- **Geri sayım çekimi:** ~2,7 km'den, 120 m yükseklikten yavaşça kayan alçak hava çekimi: roket, gerçek rampa kompleksi ve kıyı birlikte görünür.
- **Ayrılan kademeler:** ayrılma anındaki durumdan balistik düşüyor (çekim, dönen havada sürüklenme β ≈ 2000 kg/m², 4 m/s geriye ayrılma itişi, yavaş takla). Kesme düzlemleri ya da etiketli parçalarla çiziliyor.

**Sınırlar:**

- Kademe kütle oranları ve itki/ağırlık değerleri yaklaşık; itki ölçeği 0,89–1,17 arasında çıkıyor.
- Model yükü gerçek görevden hafif (örneğin SLS'te 3,6 t'luk iniş aracı, Orion 26 t).
- Hava yoğunluğu 86 km üstünde üstel.
- Yer görüntüsü ve kabartma Chromium'da (yazılımsal WebGL) gerçek uydu görüntüsü ve Terrarium karolarıyla denendi (o sırada Esri; şimdi EOX + USGS): KSC LC-39B (gündüz/gece, yerden, alçak hava çekimi, 11–88 km araç üstü ve takip) ve Xichang (dağlık).

#### 6.7.1 Kalkış kamerası

Kullanıcı kalkışın "yatay gibi" göründüğünü bildirdi. Ölçüm: rampada roket ekseni ile yerel dikey arası **0,0°**; eğilme Apollo 11'e uygun (Saturn V dikeyden T+60 s'de 17°, T+120 s'de 52°). Sorun kameradaydı.

- Kamera roketin 320 m yanına kilitliydi ve onunla birlikte yükseliyordu. Rampa ve ufuk ilk saniyede kadrajdan çıkıyordu; canlandırma ×10 başladığından yunuslama hemen geliyordu.
- Görev yörüngesi çizgileri (anlık yörünge elipsi, turuncu görev izi) roketin içinden yatay geçiyordu.

Düzeltme (`scene.js` `LAUNCH` kipi, `ascentplay.js`):

1. **Yer kamerası.** Rampanın yanında, uçuş yönüne dik, 1,4 km uzakta ve 12 m yükseklikte durur; tele objektifle izler. Kadraj roketin tepesinden rampaya kadar uzanır; roket yükseldikçe en çok 2,5 roket boyu aşağısını kapsar. Dikey kalkış rampaya ve ufka göre görünür, yunuslama yandan izlenir (uçuş yönü kadrajın sağına akar).
2. **Yerden ayrılmaz.** Yer kamerası roketi ufkun altına inene dek yerden izler. Önceki sürümde 1,5–4,5 km irtifada roketin arkasındaki sanal bir takip kamerasına geçiyordu; bu kaldırıldı, yerine gerçek kameralar geldi (6.7.2).
3. **Hız.** Kalkış ×1 hızda başlar; T+20 s'den sonra ×10 olur (kullanıcı hız seçtiyse dokunulmaz).
4. **Kalkışta gizlenenler.** Yörünge çizgileri, "Araç" işareti ve iniş ayağı ofseti (2,9 m) kalkışta yok; roket rampaya oturur.
5. **İrtifa göstergesi.** Rampada 11,6 m gösteriyordu (yaklaşık elipsoid formülü); artık canlandırmanın WGS-84 irtifasını gösterir.

Doğrulama: başsız Chromium'da açılar ölçüldü. T+8 s'de ekran dikeyi ile yerel dikey arası 3°; geçiş sonrası ufuk kadrajda. Gölgelendirici hatası görülmedi.

#### 6.7.2 Yayın kalitesinde kalkış

Hedef: NASA ve SpaceX canlı yayınlarının çekim dili ve ekran düzeni. Yayını "gerçek" gösteren şeylerin çoğu kamera ve grafik dilidir; tam fotoğraf gerçekçiliği (hacimsel duman, küresel aydınlatma) gerçek zamanlı web için hedeflenmedi.

**Kamera kurgusu** (`js/launchcam.js`, saf, `test_launchcam.js` ile sınanır):

| Zaman | Çekim |
|---|---|
| T−10 → T−3 | Geniş rampa çekimi (helikopter): ~2,7 km'den, 120 m yükseklikten, yavaşça kayar |
| T−3 → T+7 | Rampa kamerası: 160 m'den, yerden 3 m; motorlara ve aleve bakar; kalkışın ses basıncıyla sarsılır |
| T+7 → roket 50 km uzaklaşana dek | Yer izleme (tele): rampanın 1,4 km yanında, yerden 12 m; en dar 1° (~2000 mm sınıfı); operatör gecikmesi 0,35 s |
| roket 900 km uzaklaşana dek | Takip uçağı: 18,3 km irtifada, uçuş yönünde 70 km ileride, 40 km yanda; dengeli tele kamera, en dar 0,4° |
| Max-Q, her ayrılma, uzak kameralar roketi göremeyince | Araç üstü kamera: gövdenin yanından aşağı bakar, ayrılan kademe görünür |

Her kamera gerçek bir yerde durur (rampa çerçevesinde sabit, roketle sürüklenmez) ve roketi yalnız görebildiği sürece gösterir: görüş çizgisi Dünya küresine karşı denetlenir (`launchcam.js` `lineOfSight`, ufuk). Kullanıcı Yer ya da Uçak seçtiyse ve o kamera roketi ufukta kaybettiyse araç üstüne geçilir; bantta "yer kamerası aracı ufukta kaybetti" notu görünür. Uzaktaki roket tele kamerada gerçekte olduğu gibi küçük, parlak bir alev noktasıdır (en az 10 piksel). İzleme hatası görüş açısının %18'iyle sınırlıdır: dar açıda ve hızlandırılmış zamanda roket kadrajdan çıkmaz.

- Ayrılmalarda kamera üst kademeye geçer (kesme + 12 m).
- Kalkış ×1 hızda başlar, ayrılmalar ×2 yavaş çekim, arada ×10. Kullanıcı hızı ya da kamerayı seçerse kurgu ona uyar (Kurgu / Yer / Uçak / Araç üstü).
- Sarsıntı deterministiktir (sinüs toplamı). Yer kameralarında kalkıştaki ses basıncı uzaklıkla azalır ve sönümlenir; araç üstünde dinamik basınca bağlıdır.

**Sinematik görünüm (varsayılan):** kalkış açılınca görev panelleri, üst gezinme, alt denetimler ve ekran işaretleri söner; ekranda sahne, alt yayın bandı ve olay alt yazıları kalır (yeni olay ya da Max-Q bandın üstünde ~4 s; açılışta roket ve rampa). Hız ve kamera düğmeleri üstte ince bir şerittir: fare kıpırdayınca ya da tuşa basınca belirir, ~3 s sonra söner. Görüntü atfı lisans gereği sol altta küçük ve hep görünür. "Paneller" düğmesi panelleri geri getirir.

**Telemetri bandı:** aşama, yere göre hız (km/sa), irtifa, T± saati, o anki kamera ve olay zaman çizgisi (Max-Q, ayrılmalar, yörünge). Yayındaki alt şerit gibidir ve ~11 Hz'de güncellenir. T± sol üst göstergedeki görev saatiyle aynıdır; bant kontrol çubuğunun üstünde durur (çubuk atıfla iki satıra sarınca yükselir), olay etiketleri çizginin altında iki sırada, uçlardakiler bandın içine hizalı.

**Gösterge (sol üst):** kalkışta görev aracının değil roketin değerleri: yere göre hız (bantla aynı), yaklaşık kütle (kalkış kütlesi × modelin kütle oranı, `ascentsim.js` `massState`), yanan kademenin kalan yakıtı, itki; Δv kalkışta gösterilmez. UTC başlıkta bir kez yazılır.

**Gökyüzü:** three.js r170'in resmî `Sky` eklentisi (Preetham analitik gün ışığı modeli, Rayleigh + Mie; `lib/addons/objects/Sky.js`, MIT). Sahnenin logaritmik derinliğine uyarlandı:
- Kubbe ufuk uzaklığında kalır; yıldızları örter, Dünya'yı örtmez.
- İrtifayla saydamlaşır: 15 km'de koyu mavi, ~60 km üstünde siyah.
- Güneş'in araca göre yönü güncel efemeristen alınır.

**Alevin ışığı:** nokta ışık alevin altında durur, yakıt rengindedir ve itkiye göre yanar. Gövdeyi, rampayı ve bulutu aydınlatır; gece güçlenir.

**Kalkış bulutu** (`js/etki3b/duman.js`): örneklenmiş, kameraya dönük dörtgenlerle tek çizim çağrısı, en çok 900 parçacık, uzaktan yakına sıralı. Üç kaynak:
- Alev çukurundan iki yana fışkıran sıcak duman
- T−8 s'den itibaren su püskürtme buharı
- Roketin alçakta bıraktığı egzoz sütunu (3 km üstünde incelir)

Renk Güneş yüksekliğine göre gri-beyazdır, aleve yakın kısım turuncudur.

**Değerlendirilen kütüphaneler:**

| Kütüphane | Karar | Neden |
|---|---|---|
| three.js resmî eklentileri (Sky, EffectComposer/UnrealBloom) | Kullanıldı | Sürümle uyumlu, bakımlı, MIT |
| three.quarks (MIT, parçacık sistemi, ~200 KB) | Kullanılmadı | Tek bir bulut etkisi için gereksiz; aynı teknik doğrudan yazıldı |
| pmndrs/postprocessing | Kullanılmadı | Mevcut sinematik hat (`etki3b/film.js`, resmî eklentiler) yetiyor; ikinci bir son işlem zinciri boyut ve bakım yükü getirirdi |

**Bilinen sınırlar:**
- Duman hacimsel değildir (ışığı kırmaz).
- Rampa yapıları basittir; LC-39 kulesi yok, SLS'te Mobile Launcher var.
- Uzaktaki yer, uydu görüntüsünün çözünürlüğündedir.

## 7. Ay'a yolculuk: DEP → LLO düzeltmeleri ve LOI doğruluğu (`mission.js`)

**DEP → LLO rota düzeltmeleri (halo profilleri).** Halo'dan ayrılış (DEP) yakışından LLO girişine (~3,5 gün) kadar hiç düzeltme yoktu: DEP'ten 1 sa sonra 0,7 m/s hata perilünü 56–144 km'ye (hedef 100), 1,5 m/s 7,5 km'ye götürüyor, 2,5 m/s Ay'a çarptırıyordu. Artık **TCM-1** (DEP + 12 sa), **TCM-2** (LLO − 12 sa) ve **TCM-3** (LLO − 5 sa) var (birbirine 6 sa'ten yakın olan düşer); üçü de DEP gibi LLO varış noktasını (konum + zaman) hedefler. Gereken Δv eşiğin (0,05 / 0,05 / 0,1 m/s, v) altındaysa yakılmaz: Artemis II ilk dış yol düzeltmesini rota zaten doğru olduğu için iptal etti ([NASA, 3 Nisan 2026](https://www.nasa.gov/blogs/missions/2026/04/03/artemis-ii-flight-day-3-outbound-trajectory-correction-burn-update/)). Plan girdileri "Transfer düzeltmesi 1–3"; Δv tablosunda DEP satırı düzeltmeleri de toplar. NRHO'da DEP + 1 sa'te 0,7 / 1,5 / 2,5 m/s (6 yön, 18 koşu): TCM-1 0,66–3,08 m/s yakar, TCM-2/3 gerekmez, LLO girişinde periselen 99,7–99,8 km, 18 inişin hepsi başarılı (kalan yakıt 59–60 kg). Bozulmasız uçuşta üçü de atlanır (Δv değişmez).

**LOI doğruluğu: LOI-1 + LOI-2.** Eski LOI "bulunduğu yarıçapta dairesel" hızı hedefliyordu; yakış periselenden tb/2 önce (~7 km yukarıda) başlayıp radyal hızı erken söndürdüğü için yörünge hedefin üstünde bitiyordu. Apollo 11'de olduğu gibi iki yakışa bölündü (Apollo 11: LOI-1, sonra uzak yüzde perilün yakınında ters yönlü LOI-2, sonuç ~54 × 66 deniz mili; [Apollo Flight Journal, LOI-2](https://www.nasa.gov/history/afj/ap11fj/12day4-loi2.html)):
- **LOI-1** kapalı döngü yörünge hedeflemesidir (kazanılacak hız güdümü: bulunulan noktadan geçen hedef yörüngenin hızı). Ateşleme anı ve hedef, kopya üzerinde uçulan yakışla öngörülür: varış periseleni hedefteyse (Apollo, NRHO) periselende ortalı yakışın osküle periselen hedefi, hedefin altındaysa (L1/L2 halo → LLO transferi hedef noktayı eğik keser: varış periseleni 87–90 km) ateşleme anı düzeltilir.
- **LOI-2**, bir tur içindeki en yakın noktada kısa düzeltme yakışıdır: hız doğrultusundaki anlık Δv Gauss–Newton ile, sonraki turdaki gerçek yükseklik 24 örnekte hedefe en yakın olacak biçimde (en küçük kareler) çözülür; araç zaten hıza ters hizalı süzüldüğünden yakış için dönmez. Hedef zaten 0,2 km içindeyse ya da LLO tek turluksa yakılmaz. DOI zamanlaması LOI-1'in sonundan sayılır (iniş zamanı değişmez).
- **Neden gerçek yükseklik:** Ay'ın J2/C22 alanında osküle periselen/aposelen tur boyunca ~1,5 km oynar (110 km'de gerçek uzaklığı 109,98–110,03 km olan yörüngenin osküle aposeleni 110,5–111,4 km okunur). Bu yüzden `LOI_END` iletisindeki periselen/aposelen, yayınımla öngörülen bir turdaki en yakın/en uzak gerçek yüksekliktir (LOI-2'den önceki değerler osküle değil, yine gerçek yüksekliktir).

| profil (hedef) | önce: LOI sonu | sonra: LOI-1 sonu → LOI sonu (gerçek yükseklik) | LOI-2 Δv | kalan yakıt (tek kademe, ZEM) |
|---|---|---|---|---|
| Apollo (110 km) | 114,7 × 116,5 km | 110,0 × 111,6 → 109,9 × 110,1 km | 0,36 m/s | 190,3 → 193,0 kg (LOI 832,1 → 829,0 m/s) |
| NRHO (100 km) | 102,0 × 103,7 km | 100,1 × 100,6 → 99,9 × 100,2 km | 0,15 m/s | 60,1 → 61,4 kg |
| L2 · L1 (100 km) | — | 100,0 × 100,6 → 100,0 × 100,0 · 100,0 × 100,7 → 100,0 × 100,1 km | 0,13 · 0,16 m/s | 68,6 · 69,6 kg |
| Apollo 11 · yükseltmeli (110 km) | — | 109,9 × 110,1 · 109,9 × 110,1 km | 0,35 · 0,37 m/s | 193,0 · 192,3 kg |

**Sınırlar:** bu bölümdeki sayılar yalnız J2/C22 alanıyla ölçüldü; motor artık GRAIL alanını (60. derece, maskonlar içinde) kullanır. Gerçek Apollo 11 LOI-2 tam dairesel değil, öngörülen bozulmalar (maskonlar) yörüngeyi zamanla dairesele çeksin diye hedeflenmişti (aynı kaynak). Eşikler ve düzeltme zamanları model değeridir (v).

## 8. Ay'a gidiş ve iniş: bağımsız doğrulama (Aralık 2026)

Yayınlayıcı, yörünge çözücüleri ve iniş güdümü, motordan ayrı yazılmış başvurularla karşılaştırıldı (başvuru: DOP853, dar toleranslı).

| Denetim | Sonuç |
|---|---|
| DOPRI5 katsayıları ↔ SciPy `RK45` | en büyük fark 1,4e-17 |
| Yakınsama derecesi (iki cisim, adım yarılanarak) | 4,73 · 4,99 · 5,04 · 5,07 (beklenen 5) |
| Arenstorf yörüngesinin kapanması (tolerans 1e-8 · 1e-10 · 1e-12) | 9e-7 · 1,4e-8 · 1,6e-10 (boyutsuz) |
| Motor ↔ başvuru, Ay'a göre konum: LLO 2,7 sa · MCC-2 → LOI · MCC-1 → LOI | 0,01 m · 1,06 m · 13,1 m |
| Halo yörüngesinin bir turda kapanması (CR3BP) | ≤ 0,003 m |
| Lambert çözücüsü, Curtis örnek 5.2 | uyumlu |
| Canlı Ay konumu ↔ DE440, 35 gün | 334 m → 0,16 m (tam 1PN, §4.2) |

**Gerçek uçuşla büyüklük karşılaştırması (Apollo 11).** TLI 3156 m/s (uçuşta 3182). LOI 829 m/s (uçuşta LOI-1 889): fark uçuş süresinden gelir; iki cisim hesabı 95 saatlik yolda 836, 73 saatlikte 915 m/s verir. DOI 22,4 m/s (planlanan 22,6). Motorlu iniş 1898 m/s (uçuşta ~2055; oradaki süre elle uçuşu ve askıda kalmayı da içerir).

**Araçta bulunmayan kuvvetler.** Uçuş boyunca birikimli konum etkisi, düzeltme yakışı yapılmazsa, LOI'ye varışta:

| Terim | TLI'dan | MCC-1'den | MCC-2'den |
|---|---|---|---|
| Dünya J3/J4 | 4,4 km | 0,02 m | 0 |
| Güneş ışınımı (varsayılan 1,6e-8 m/s²) | 2,0 km | 1,4 km | 108 m |
| Genel görelilik (1PN) | 528 m | 21 m | 2,6 m |
| Ay çekiminin 61–100. dereceleri | 0 | 0 | 0 (LLO'da 2,7 saatte 8,9 m) |

Düzeltme yakışları bu farkları kapatır; eklenmeleri uçulan göreve görünür bir şey katmaz. Güneş ışınımının değeri aracın alan/kütle oranına bağlıdır, burada varsayımdır. Park yörüngesindeki atmosfer sürüklenmesi de modelde yoktur, etkisi ölçülmedi.

**Halo görevlerinin tasarımı.** Tam 1PN'den sonra L2 profili varsayılan tarihte tasarlanamadı; altından iki eski açık çıktı, ikisi de giderildi:
- *Park eğimi:* Dünya'dan Ay'a aktarma 180°'ye yakınken TLI hedeflemesi park düzlemini eğiyor, istenen 28,7° yerine 24,2° çıkıyordu (28,6° enlemdeki rampadan o düzleme fırlatılamaz). Sapma 0,5°'yi aşınca eğim, konumla birlikte hedeflenir (`designtli.js` › `aimAtMoon`). Öteki hazır tasarımlarda sapma ≤ 0,02°'dir, hesapları değişmez.
- *İniş aracının yakıtı:* halo girişi (NRI) Δv'si fazlamadan önceki kaba değerle bütçeleniyordu. Fazlama varışı kaydırınca 1001 m/s 1266 oldu ve tek kademeli araç inişte yakıtı bitirip 30 m/s ile çarptı. NRI 50 m/s'den çok artarsa araç yeniden boyutlandırılır (`designhalo.js`). NRHO, L1 ve L2, yedi tarih–profil birleşiminde tasarlanıp uçuruldu, hepsi indi; `test_profiles.js` artık L2'yi de uçurur.

**Çizelgedeki Ay'a giriş anı.** Ateşleme, yakışın yarı süresi kadar önce yazılır. Bu süre 84 s'den Δv ile orantılı alınıyordu; oysa halo görevinde araç o ana dek yakıtının çoğunu harcamış ve hafiflemiştir. Artık aracın kütlesinden ve itkisinden hesaplanır (`moonsite.js` › `yarimLoi`): Apollo 81,8 s (uçulan 81,7), NRHO 57,1 s (uçulan 57,0; eskiden 66,5). NRHO'da plan ile uçulan arasındaki fark 24 s'den 15 s'ye iner; kalanı, aracın hedef yüksekliğe en yakın noktadan birkaç saniye önce ya da sonra varmasındandır.

**ZEM/ZEV'in çerçevesi (bilinen sınır).** `localState` irtifayı aracın altından, hızı ve çekimi ise iniş yerinin düzleminde verir. İkisi iniş yerinde aynıdır, ateşlemede (menzil ~276 km) ayrılır: dikey hız +269 m/s okunur. Yasa yine kapıya varır, ama ilk dakikalarda gereğinden hızlı alçalır ve altı profilde 12,6–15 m/s fazla harcar. Tek çerçeveli sürüm denendi: nominal inişte 5–7 kg kazandırıyor, aynı menzilde devralma payı genelde artıyor. Alınmadı, çünkü araç sabit bir irtifadan iniş yerine çok daha yakın geçiyor; 6 ve 9 km'de 20 s motorsuz düşüşten sonra kalan yakıt 283 → 148 ve 308 → 198 kg oluyor, testlerin sınırlarının altına iniyor.

**Kaynaklar.** Tam metin okunan: SciPy kaynak kodu (katsayılar). Yalnız arama özeti görülen: Klumpp, *Apollo Lunar-Descent Guidance* (MIT R-695); Guo, Hawkins ve Wie (ZEM/ZEV); arXiv:2003.02182; DE430/431 raporu; Açıkmeşe ve Ploen 2007. Apollo 11 sayıları NASA belgelerinin özetlerindendir. Kayıpsız dışbükeyleştirmenin itki sınırı makaleden değil, cebirle denetlendi.
