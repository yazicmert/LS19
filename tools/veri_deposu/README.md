# LS19-data (özel depo)

CelesTrak GP verisinin 2 saatlik kopyası. LS19'un bulut vekili (`deploy/cloudflare/src/`) ve lookstar19 sitesi (`site/lib/satcat-live.js`,
`site/lib/launch-objects.js`, `site/scripts/uydular.mjs`) CelesTrak'a ulaşamadığında bu kopyayı okur. Kopya **özel** depodadır:
CelesTrak verisi herkese açık bir ayna olarak yeniden dağıtılmaz.

- İş akışı: bu klasördeki `celestrak-data.yml`, `yazicmert/LS19-data` deposunda `.github/workflows/celestrak-data.yml` olarak çalışır
  (kendi `GITHUB_TOKEN`'ıyla `data` dalına yazar; geçmişsiz). İşi yapan `celestrak_kopya.py` o deponun kökünde durur: ikisi birlikte
  güncellenir. Önceki kopya okunamazsa ya da denenen hiçbir dosya yenilenmezse dal olduğu gibi kalır ve iş başarısız görünür.
- Zamanlama saatte birdir, ama son indirmesinin üstünden 2 saat geçmemiş dosya sorulmaz (CelesTrak kuralı): GitHub bir koşuyu atlarsa bir sonraki saat telafi eder.
- `meta.json`: `t` = `gp_active.json`'un indiği an, `indirme` = dosya başına son başarılı indirme anı (ms).
- Okuma: salt okunur, yalnız bu depoya erişen ince ayarlı jeton (Contents: Read-only) → `LS19_VERI_TOKEN`
  - Simülatör: Cloudflare Pages projesi `ls19` (Variables and Secrets) · site: Azure sunucusu (`/etc/lookstar19/lookstar19.env`)
  - GitHub: `yazicmert/LS19` → Settings → Secrets and variables → Actions (`site-veri.yml` kullanır)
- Adres değiştirmek için: `LS19_DATA_RAW` (varsayılan `https://raw.githubusercontent.com/yazicmert/LS19-data/data/`).
