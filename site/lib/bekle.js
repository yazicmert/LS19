// verisi henüz hazır olmayan sayfa kendiliğinden yeniden denenir: bölüme göre bekleme süreleri (saniye). Bitince hata iletisi kalır (saf; saat dışarıdan).
// Uydu verisi sunucuda on saniyede bir, Launch Library 2 sunucunun kendi arasında (lib/ll2.js) yeniden istenir: sık sormak kaynağa yük bindirmez.
// JPL sayfaları her denemede JPL'ye gider: seyrek ve az denenir. Öteki sayfalarda beklenen bir veri yok: bir kez.
const GP = [4, 8, 12, 20, 30, 45], LL = [10, 30, 60], JPL = [20, 60], ANY = [5], UNUT = 300_000;
const BY = { sat: GP, satellites: GP, launches: LL, sb: JPL, asteroids: JPL };
export const waitPlan = (seg) => (Object.hasOwn(BY, seg) ? BY[seg] : ANY);
// hata sayfası her denemede yeniden kurulur: kaçıncı deneme olduğu burada, adrese göre durur. Beş dakika hata görülmeyen adres baştan başlar
export function waitCounter() {
  const M = new Map();
  return (path, now) => {
    const plan = waitPlan(path.split('/')[2] || ''), o = M.get(path), n = o && now - o.t < UNUT ? o.n : 0;
    M.set(path, { n: n + 1, t: now }); return n < plan.length ? plan[n] : null;
  };
}
