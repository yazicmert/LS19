# LS19-data (özel depo)

CelesTrak GP verisinin 2 saatlik kopyası. LS19'un bulut vekilleri (`api/_lib.js`) ve lookstar19 sitesi (`site/lib/satcat-live.js`,
`site/lib/launch-objects.js`, `site/scripts/uydular.mjs`) CelesTrak'a ulaşamadığında bu kopyayı okur. Kopya **özel** depodadır:
CelesTrak verisi herkese açık bir ayna olarak yeniden dağıtılmaz.

- İş akışı: bu klasördeki `celestrak-data.yml`, `yazicmert/LS19-data` deposunda `.github/workflows/celestrak-data.yml` olarak çalışır
  (kendi `GITHUB_TOKEN`'ıyla `data` dalına yazar; geçmişsiz).
- Okuma: salt okunur, yalnız bu depoya erişen ince ayarlı jeton (Contents: Read-only) → `LS19_VERI_TOKEN`
  - Vercel: simülatör projesi ve site projesi (Environment Variables)
  - GitHub: `yazicmert/LS19` → Settings → Secrets and variables → Actions (`site-veri.yml` kullanır)
- Adres değiştirmek için: `LS19_DATA_RAW` (varsayılan `https://raw.githubusercontent.com/yazicmert/LS19-data/data/`).
