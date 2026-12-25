'use client';
// verinin kaynaktan alındığı an. Sayfalar ISR ile yenilenir: uzun süre ziyaret edilmeyen sayfanın ilk ziyaretçisine eski kopya gider ve yenisi
// arka planda üretilir. Kopya iki yenileme süresinden eskiyse bu açıkça yazılır ve sayfa birkaç saniye sonra kendini yeniler (yeni kopya
// sunucunun önbelleğinden gelir; kaynağa ek istek gitmez).
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const STALE_MS = 75 * 60_000, RETRY_MS = [5000, 20_000];
export default function Freshness({ fetched, label, stale, className = 'note' }) {
  const router = useRouter(), [old, setOld] = useState(false);
  useEffect(() => {
    const age = Date.now() - Date.parse(fetched), o = age > STALE_MS; setOld(o);
    const k = o ? RETRY_MS.map((ms) => setTimeout(() => router.refresh(), ms)) : [];
    return () => k.forEach(clearTimeout);
  }, [fetched, router]);
  return <p className={className}>{label}{old ? <b role="status"> {stale}</b> : null}</p>;
}
