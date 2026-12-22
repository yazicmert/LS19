// Cloudflare Pages Functions: çalışma ortamı. Bütün yapılandırma bağlamalardan (env) gelir; Node'a özgü API (process.env, Buffer) yok.
//
//   LS19_VERI_TOKEN    (şifreli sır) özel yazicmert/LS19-data deposunun CelesTrak kopyası için salt okunur jeton. Yalnız sunucu tarafında,
//                      yalnız raw.githubusercontent.com'a giden isteğin Authorization başlığında kullanılır; hiçbir yanıta ve günlüğe yazılmaz.
//   LS19_DATA_RAW      kopyanın kökü (varsayılan: özel deponun "data" dalı)
//   LS19_CF_VERI       hazır veri kümelerinin (JPL, fırlatma) kökü (varsayılan: bu deponun "cf-veri" GitHub Release'i; .github/workflows/cf-veri.yml)
//   LS19_ARSIV         "1": "Kendi uydum" arşivi açık (R2 bağlaması ARSIV da gerekir; ikisi yoksa arşiv kapalı, tarayıcı modeli kendinde saklar)
//   LS19_TEST_UPSTREAM YALNIZ yerel testler: bütün dış kaynak istekleri bu adrese (sahte kaynak sunucusu) yönlendirilir. Üretimde tanımlanmaz;
//                      /api/durum tanımlıysa bunu açıkça gösterir.
import { DATA_RAW_DEFAULT } from '../../../api/_ortak.js';

export const CF_VERI_DEFAULT = 'https://github.com/yazicmert/LS19/releases/download/cf-veri/';

export function ortam(env = {}) {
  const slash = (u) => (u.endsWith('/') ? u : u + '/');
  const test = String(env.LS19_TEST_UPSTREAM || '').trim();
  return {
    dataRaw: slash(String(env.LS19_DATA_RAW || DATA_RAW_DEFAULT).trim()),
    cfVeri: slash(String(env.LS19_CF_VERI || CF_VERI_DEFAULT).trim()),
    token: String(env.LS19_VERI_TOKEN || '').trim(),
    arsivBayrak: /^(1|true|evet)$/i.test(String(env.LS19_ARSIV || '').trim().replace(/^["']|["']$/g, '')),
    arsivDepo: env.ARSIV && typeof env.ARSIV.put === 'function' ? env.ARSIV : null,
    varlik: env.ASSETS && typeof env.ASSETS.fetch === 'function' ? env.ASSETS : null,      // Pages'in durağan dosyaları (hazır veri yedeği: /hazir/)
    test: test ? slash(test) : '',
    // kaynak hatasından sonra bekleme (sn, onbellek.js): olağan arıza, 403/429; yayim: GitHub'ın 429'u paylaşımlı IP'den gelir, kısa sürer. Testte hepsi 2 sn
    bekle: test ? { hata: 2, ret: 2 } : { hata: 60, ret: 1800 }, yayimBekle: test ? { hata: 2, ret: 2 } : { hata: 60, ret: 300 },
  };
}

// dış kaynak adresi: testte sahte sunucuya (https://celestrak.org/a?b → <test>/celestrak.org/a?b), üretimde olduğu gibi
export function kaynakAdresi(o, url) {
  if (!o.test) return url;
  const u = new URL(url);
  return o.test + u.host + u.pathname + u.search;
}
