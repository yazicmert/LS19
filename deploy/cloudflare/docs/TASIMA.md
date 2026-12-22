# `ls19.lookstar19.org`: Vercel → Cloudflare Pages taşıma planı

Durum: **hazırlık**. Buradaki hiçbir adım uygulanmadı; DNS, Cloudflare ve Vercel ayarlarına yalnız açık onayla dokunulur.
`lookstar19.org` (Azure + Tunnel) bu plandan etkilenmez: değişen tek DNS kaydı `ls19` adıdır.

Kaynak (2026-12-22): Cloudflare Pages *Custom domains* ve *Limits* sayfaları.

## 0. Önce bilinmesi gerekenler

- **Eski adres bugün açılıyor mu?** 2026-12-22'de geliştirme ortamından `ls19.lookstar19.org` bağlanamadı (`lookstar19.org` ve `ls19-test.lookstar19.org` açıldı). Nedeni oradan görülemiyor;
  bir telefon ya da bilgisayardan açıp not edin. Açılmıyorsa taşımanın kesinti riski yoktur, ama geri dönüş de çalışmaz.
- **Üretim dalı `main`'dir.** Alan adı üretim dağıtımına bağlanır; `main`'e alınmamış düzeltmeler yeni adreste görünmez.
- **"Kendi uydum" arşivi Cloudflare'de kapalıdır** (R2 açılmadı). Vercel'de açıksa taşımadan sonra yeni arşivleme durur; modeller tarayıcıda çalışmayı sürdürür. Açmak için ayrı onay gerekir ([R2.md](R2.md)).
- Adres aynı kaldığı için tarayıcıda saklanan ayarlar ve yüklenmiş uydular korunur.

## 1. Hazırlık (yayını etkilemez)

1. Cloudflare → `lookstar19.org` → DNS → Records: `ls19` kaydının **türünü, hedefini, proxy durumunu ve TTL'ini** yazın ya da ekran görüntüsünü alın. Geri dönüş bu bilgiyle yapılır.
2. Aynı sayfada `CAA` kaydı var mı bakın. Varsa `letsencrypt.org`, `pki.goog` ve `ssl.com` izinli olmalıdır; yoksa sertifika verilemez.
3. Caching → Cache Rules: *Hostname equals `ls19.lookstar19.org`* → *Browser TTL: Respect origin TTL*. Yapılmazsa yeni sürümden sonra tarayıcı 4 saate kadar eski modülleri kullanabilir.
4. Workers & Pages → ls19 → Settings → Variables and Secrets: `LS19_VERI_TOKEN` **Production** ortamında da kayıtlı olmalı.
5. Üretim dağıtımını denetleyin (aşağıdaki "Denetim", `H=ls19.pages.dev`) ve tarayıcıda Ay görevi, Canlı Gökyüzü ve dil değişimini deneyin.

## 2. Geçiş (açık onaydan sonra; birkaç dakikalık kesinti olabilir)

1. Workers & Pages → ls19 → **Custom domains → Set up a custom domain** → `ls19.lookstar19.org`.
2. Cloudflare yazacağı DNS kaydını gösterip onay ister: `CNAME ls19 → ls19.pages.dev` (Proxied). Belgede aynı adda kayıt varken ne olduğu yazmıyor; panel eskisini değiştiremezse `ls19` kaydını **düzenleyip** hedefini `ls19.pages.dev` yapın.
   Sırayı bozmayın: alan adını Pages'e eklemeden yalnız CNAME'i çevirmek 522 hatası verir.
3. Durum *Active* olana dek bekleyin, sonra "Denetim"i `H=ls19.lookstar19.org` ile çalıştırın.

Vercel projesine ve oradaki alan adı ayarına dokunmayın: geri dönüş yolu odur.

## 3. Denetim

```bash
H=ls19.lookstar19.org; curl -sI https://$H/js/app.js | grep -iE "^HTTP|^server|cache-control"
```

Beklenen: `200`, `server: cloudflare`, `max-age=0`.

```bash
H=ls19.lookstar19.org; curl -s https://$H/api/durum
```

Beklenen: `veri_jetonu: true`, `test_kaynagi: false`, dört `hazir_veri` kümesi.

```bash
H=ls19.lookstar19.org; curl -sI "https://$H/api/gp?group=active" | grep -iE "^HTTP|x-ls19-kaynak"
```

Beklenen: `200` ve kaynak olarak CelesTrak kopyası.

## 4. Geri dönüş

1. DNS → Records: `ls19` kaydını 1.1'de not edilen eski hâline (tür, hedef, proxy durumu) getirin.
2. Adresin Vercel'den açıldığını görün, sonra Pages → Custom domains → ⋯ → *Remove domain*.

Yalnız yeni bir sürüm bozuksa DNS'e dokunmak gerekmez: Deployments → önceki üretim dağıtımı → *Rollback to this deployment*.

Vercel'deki sertifika, ad başka yere baktığı sürece yenilenemeyebilir. Geri dönüş en güvenli olarak ilk haftalarda yapılır.

## 5. Geçişten sonraki ilk hafta

- Functions → Metrics: günlük istek (Free sınırı 100.000, hesaptaki bütün Workers ile ortak), hata oranı ve CPU süresi. Durağan dosyalar sınıra girmez.
- `/api/durum` yanıtındaki veri yaşları.
- Sorun çıkmazsa `ls19-test.lookstar19.org` kaldırılabilir. Vercel projesini kapatmak ayrı bir karardır.
