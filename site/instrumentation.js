// sunucu açılışı: uydu kataloğu (~7 MB) belleğe ilk ziyaretçi beklemeden alınır. Yeniden başlatma belleği boşaltır; ilk okuma başarısız olursa
// ziyaretçi hata sayfası görürdü. Kendi ucumuz istenir: modülü burada içe aktarmak haftalık özeti (4 MB JSON) belleğe ikinci kez koyardı.
// Yalnız sürekli çalışan sunucuda (PORT) ve kopya okunabiliyorsa (jeton ya da LS19_DATA_RAW); derlemede ve sunucusuz ortamda çalışmaz.
const DELAYS = [2, 10, 20, 40, 60, 120, 300];                                   // saniye; başarılı olunca durur
export function register() {
  const E = process.env;
  if (E.NEXT_RUNTIME !== 'nodejs' || E.NODE_ENV !== 'production' || E.NEXT_PHASE === 'phase-production-build' || E.VERCEL || !E.PORT || !(E.LS19_VERI_TOKEN || E.LS19_DATA_RAW)) return;
  const url = `http://127.0.0.1:${E.PORT}/api/sat?find=25544`, next = (i) => { if (i < DELAYS.length) setTimeout(run, DELAYS[i] * 1000, i).unref(); };
  const run = async (i) => {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(60_000) }); await r.arrayBuffer(); if (r.ok) { console.log('lookstar19: uydu kataloğu hazır'); return; } } catch { /* sunucu henüz dinlemiyor */ }
    next(i + 1);
  };
  next(0);
}
