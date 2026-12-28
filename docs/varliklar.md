# Ağır varlıklar: git dışında, GitHub Release'te

Dokular, efemeris parçaları, 3B modeller ve tam JPL çekirdekleri git deposunda tutulmaz. Bunlar `varliklar` etiketli GitHub Release'te birkaç `.tar` paketi olarak durur. Depoda yalnız bildirim kalır: `varliklar.json`, her paketin adını ve içindeki her dosyanın SHA-256 özetini yazar. Araç: `tools/varliklar.mjs` (bağımlılık yok; Node ≥ 20 ve `tar`).

## Neden

İkili dosyalar git geçmişinde sonsuza kadar kalır: bir dokunun her yeni sürümü ve her yeni model, depoyu ve her klonu kalıcı olarak büyütür. Release'teki paketler geçmişe yazılmaz. Depoya giren tek şey birkaç kilobaytlık bildirim değişikliğidir. 3B model otomasyonu için ön koşul budur: her yeni model yeni bir paket ve bildirimde birkaç satır olur.

Not: Taşımadan önceki git geçmişi olduğu gibi kalır (GitHub'daki depo boyutu küçülmez). Geçmişi yeniden yazmak (`main`'de zorla gönderme) kazancına göre çok yıkıcıdır. Amaç büyümeyi durdurmaktır.

## Paketler

| Paket | İçerik | Siteye gider |
| --- | --- | --- |
| `doku` | `web/textures/**` (WebP, KTX2, JPG/PNG yedekleri) | evet |
| `efemeris` | `web/data/eph/v1/*.bin` (`index.json` git'te) | evet |
| `uydu` | `web/models/sats/*.glb.gz` | evet |
| `asteroit` | `web/models/ast/*.glb`, `web/models/ast/damit/*.bin.gz` (katalog JSON'ları git'te) | evet |
| `veri` | `web/data/gecmis.json`, `neo_epok.json`, `f107.json` (haftalık yenilenir, `gecmis.yml`) | evet |
| `gok` | `web/gok/tex/*.webp` (büyük uyduların dokuları), `web/gok/gezegen/*.webp` (gezegen küreleri; `_2k`: küçük ekran kopyası, `_normal`: ölçülmüş kabartma), `web/gok/sekil/*.glb` (küçük uyduların şekil modelleri); lookstar19 uydu sayfaları | evet |
| `arac` | `web/models/craft/*.glb` (gezegen görevlerinin uzay aracı modelleri); lookstar19 araç sayfaları | evet |
| `tip` | `web/models/tip/*.glb` (NASA modeli olmayan uyduların temsili modelleri, `docs/modeller.md` §6) | LS19'a hayır; lookstar19 derlemesi (`site/scripts/modeller.mjs`) indirir |
| `cekirdek` | `web/data/de440s.bsp`, `web/data/moon_pa_de440_200625.bpc` | hayır (testler ve araçlar) |

Paket adı içerikten türetilir (`doku-c2696adccfe6.tar`). Bir kez yüklenen paket değişmez; içerik değişince yeni adla yeni paket yüklenir.

`gok` ve `arac` dosyaları kaynaktan belirlenimci olarak üretilir (`tools/model/kup_esdik.py`: NASA Eyes küp haritaları → eşdikdörtgen; `tools/model/gezegen_doku.py`: NASA/USGS mozaikleri, yükseklik modelleri ve Photojournal görüntüleri → gezegen küreleri, ~3,3 GB indirir; `tools/model/arac.mjs`: NASA Eyes, NASA 3D Resources ve science.nasa.gov modelleri, sabit sürümlü gltf-transform ile). Bu yüzden dosyalar hiç git'e girmeden yayımlanır: `.github/workflows/gezegen-varliklari.yml` onları GitHub'da yeniden üretir, `varliklar.json`'daki özetlerle karşılaştırır ve Release'te olmayan paketi yükler.

Uydu modelleri gzip'li saklanır ve sunulur (`.glb.gz`). Meshopt verisi gzip ile yaklaşık %60 küçülür; örneğin TDRS 1,7 MB'tan 0,7 MB'a iner. Tarayıcı dosyayı `DecompressionStream` ile açar (`js/veriindir.js gzIndir`). Sunucu dosyayı kendisi açıp gönderirse ilk iki bayt `1f 8b` olmaz ve gövde doğrudan GLB olarak okunur. Dokulu asteroit modellerinde gzip kazancı yok (%2); onlar `.glb` kalır.

## Kim indirir

- **Cloudflare derlemesi:** `node tools/varliklar.mjs indir --site`, sonra `deploy/cloudflare/build.mjs`.
- **CI:** `denetim.yml` ve `gecmis.yml` testlerden önce bütün paketleri indirir (`cekirdek` dahil).
- **Fizik ispatları (`ispat/`):** yalnız JPL çekirdekleri: `node tools/varliklar.mjs indir --grup cekirdek`.
- **Yerel geliştirme:** `npm run varliklar`. `npm test` varlıklar eksikse bunu söyleyip durur.
- **Yalnız Python ile çalıştırma:** `sunucu.py` ilk açılışta siteye giden paketleri indirir. Docker imajı bunları derleme sırasında indirir (`sunucu.py --varliklar`).

Önce `https://github.com/<depo>/releases/download/varliklar/<paket>` denenir. Olmazsa GitHub API'sinin varlık adresi kullanılır (`GITHUB_TOKEN` varsa onunla). Açılan her dosya bildirimdeki özetle doğrulanır.

## Haftalık veri

`gecmis.yml` her pazartesi veriyi yeniler. Değişiklik varsa `paketle` yeni bir `veri-<özet>.tar` üretir, `yukle` onu Release'e koyar ve depoya yalnız `varliklar.json` işlenir. Önceden her hafta yaklaşık 0,5 MB sıkıştırılmış JSON git geçmişine giriyordu; artık birkaç satır giriyor. `paketle`, bildirimde olup yerelde bulunmayan bir grubu sessizce düşürmez, hata verir.

## Model boyut sınırı

Uydu modeli `.glb.gz` en çok 1,2 MB, asteroit modeli `.glb` en çok 600 KB olabilir (`test_varliklar.js`). Otomasyonun ekleyeceği modeller de bu sınıra uyar.

## Yeni ya da değişen varlık

```bash
# 1) dosyaları yerine koy (ör. tools/uydu_modelleri.mjs çıktısı web/models/sats/<anahtar>.glb)
node tools/varliklar.mjs paketle                     # .glb → .glb.gz, bildirimi yazar, paketleri .varliklar/ içine üretir
GITHUB_TOKEN=… node tools/varliklar.mjs yukle         # Release'te olmayan paketleri yükler
git add varliklar.json && git commit                  # depoya yalnız bildirim girer
```

`.github/workflows/varliklar.yml` bildirim değişince çalışır. Paketleri Release'e yükler; dosyalar git'te değilse yalnız denetler. Ardından siteye giden paketleri Release'ten indirip doğrular.
