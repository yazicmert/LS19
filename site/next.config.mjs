// lookstar19 (Next.js). Kök adres varsayılan dile (İngilizce) yönlenir; dil yolları /en ve /tr.
// Güvenlik başlıkları her yanıtta. İçerik güvenliği politikası (CSP): her şey aynı kaynaktan; dış bağlantılar yalnız gezinme (yayınlar,
// JPL, LS19). Next statik sayfalara satır içi betik koyduğu için script-src 'unsafe-inline' (nonce her sayfayı dinamik yapardı);
// meshopt çözücüsü WebAssembly olduğundan 'wasm-unsafe-eval'; GLB içindeki dokular blob: adresinden okunur. Geliştirme sunucusu eval ister.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dev = process.env.NODE_ENV !== 'production';
export const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' blob: data:${dev ? ' ws:' : ''}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ['upgrade-insecure-requests']),
].join('; ');
export const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

// Kendi sunucumuzda (Azure VM, deploy/azure/) çalıştırmak için bağımsız çıktı: LS19_STANDALONE=1 ile derlenince .next/standalone/
// yalnız sunucunun gerçekten okuduğu node_modules dosyalarını taşır (~486 MB yerine birkaç MB). Değişken yoksa (Vercel, denetim.yml)
// yapılandırma eskisiyle aynı. Bellek önbelleği (ISR/veri önbelleğinin bellekteki LRU kopyası; diskteki kopya ayrıca durur) 1 GiB
// RAM'li sunucu için LS19_CACHE_MEM_MB ile küçültülebilir (varsayılan Next değeri 50 MB).
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const STANDALONE = process.env.LS19_STANDALONE === '1';
const CACHE_MEM_MB = Number(process.env.LS19_CACHE_MEM_MB);

/** @type {import('next').NextConfig} */
const config = {
  turbopack: { root: ROOT },                                                 // site/ kendi kökü (depoda ikinci bir package-lock var)
  // sharp (görüntü iyileştirme, /_next/image) glibc x64 ikilileriyle kalır; sunucu Ubuntu x64 olduğundan musl ve wasm32 eşleri (~28 MB) taşınmaz
  // sıkıştırma önündeki nginx'te (C, yanıt başına bir kez; deploy/azure/nginx): Node süreci CPU harcamaz
  ...(STANDALONE ? {
    output: 'standalone', outputFileTracingRoot: ROOT, compress: false,
    outputFileTracingExcludes: { '*': ['node_modules/@img/sharp-libvips-linuxmusl-x64/**', 'node_modules/@img/sharp-linuxmusl-x64/**', 'node_modules/@img/sharp-wasm32/**'] },
  } : {}),
  ...(STANDALONE && Number.isFinite(CACHE_MEM_MB) && CACHE_MEM_MB >= 0 ? { cacheMaxMemorySize: Math.round(CACHE_MEM_MB * 1024 * 1024) } : {}),
  // CDN'de saklanan veri adreslerine eklenen sürüm (lib/config.js SURUM): dağıtım CDN kopyalarını silmez, adres değişince yenisi alınır
  env: { LS19_SURUM: (process.env.GITHUB_SHA || process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 10) },
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: { globalNotFound: true },                                   // app/global-not-found.jsx: eşleşmeyen adreslerde sitenin 404'ü
  async redirects() {
    return [
      { source: '/', destination: '/en', permanent: false },
      // katalog ve kütüphane tek listede birleşti: eski adresler (sorgu korunur) ana sayfaya
      { source: '/:lang(en|tr)/asteroids/all', destination: '/:lang/asteroids', permanent: true },
      { source: '/:lang(en|tr)/satellites/all', destination: '/:lang/satellites', permanent: true },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: SECURITY_HEADERS },
      // tarihte bugün istek anında üretilir (searchParams); CDN'de kısa süre tutulur ki gün dönümünden birkaç dakika sonra yeni gün gelsin
      { source: '/:lang(en|tr)/missions/today', headers: [{ key: 'Cache-Control', value: 'public, s-maxage=300, stale-while-revalidate=600' }] },
      // modeller, dokular, diskler ve gök haritaları sabit adlı (anahtar.glb); değişirse en geç bir gün içinde yenisi gelir
      ...['models', 'tex', 'gok', 'disk'].map((d) => ({ source: `/${d}/:path*`, headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=2592000' }] })),
      // görev yolları, kıyı çizgisi, küçük gezegen görselleri: haftalık veriyle ya da sürümle değişir (deploy/azure nginx'iyle aynı süre)
      ...['yol', 'geo', 'mini', 'gozlem'].map((d) => ({ source: `/${d}/:path*`, headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' }] })),
    ];
  },
};
export default config;
