'use client';
// çalışma anı hatası (ör. sunucu yeniden başladı ve sayfanın verisi henüz inmedi, kaynak yanıt vermedi). Önce "veriler güncelleniyor" yazar ve sayfayı
// kendiliğinden yeniden ister (süreler bölüme göre: lib/bekle.js); denemeler bitince bölümün hata iletisi ve düğmesi kalır. Dil ve bölüm yoldan okunur
// (lib/errorSection.js). retry sayfayı sunucudan yeniden ister (reset yalnız eldeki hatalı yanıtı yeniden çizerdi, kaynak düzelse de hata kalırdı).
// Bütün sözlük yalnız hata olunca iner (her sayfanın paketinde durmaz): inene dek, ya da inemezse, genel ileti
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LANGS } from '@/lib/config';
import { kabuk } from '@/lib/i18nKabuk';
import { errorSection } from '@/lib/errorSection';
import { waitCounter } from '@/lib/bekle';

const sonraki = waitCounter();

export default function Error({ retry }) {
  const yol = usePathname() || '', p = yol.split('/'), lang = LANGS.includes(p[1]) ? p[1] : 'en', sec = errorSection(p[2] || '');
  const [wait, setWait] = useState(true), [dict, setDict] = useState(null), C = dict ? sec.text(dict.t(lang)) : kabuk(lang).errAny;
  const T = wait ? kabuk(lang).errWait : C, dene = useRef(retry); dene.current = retry;
  useEffect(() => {
    const sn = sonraki(yol, Date.now()); setWait(sn != null);
    let on = true; import('@/lib/i18n').then((m) => { if (on) setDict(m); }, () => {});
    const git = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', git); dene.current(); };      // arka plandaki sekme öne gelince dener
    const tm = sn == null ? 0 : setTimeout(() => { document.addEventListener('visibilitychange', git); git(); }, sn * 1000);
    return () => { on = false; clearTimeout(tm); document.removeEventListener('visibilitychange', git); };
  }, [yol]);
  return (
    <main id="main" className="wrap page nf">
      <div role="status">
        <h1 className="page__title">{T.errTitle}</h1>
        <p className="page__lead">{T.errBody}</p>
      </div>
      <p className="nf__links">
        <button type="button" className="btn btn--ink" onClick={() => retry()}>{C.retry}</button>
        <Link className="lnk" href={`/${lang}${dict ? sec.href : ''}`}>{C.back}</Link>
      </p>
    </main>
  );
}
