'use client';
// çalışma anı hatası (ör. sayfa ilk kez üretilirken veri kaynağı yanıt vermedi): dil ve bölüm yoldan (lib/errorSection.js), iletiyi ve geri bağlantısını
// bölüm belirler. Yeniden dene: retry sayfayı sunucudan yeniden ister (reset yalnız eldeki hatalı yanıtı yeniden çizerdi, kaynak düzelse de hata kalırdı). Bütün sözlük yalnız hata olunca iner (her sayfanın paketinde durmaz): inene dek, ya da inemezse, genel ileti
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LANGS } from '@/lib/config';
import { kabuk } from '@/lib/i18nKabuk';
import { errorSection } from '@/lib/errorSection';

export default function Error({ retry }) {
  const [at, setAt] = useState({ lang: 'en', sec: errorSection('') }), [dict, setDict] = useState(null), { lang, sec } = at, C = dict ? sec.text(dict.t(lang)) : kabuk(lang).errAny;
  useEffect(() => {
    const p = window.location.pathname.split('/'); setAt({ lang: LANGS.includes(p[1]) ? p[1] : 'en', sec: errorSection(p[2] || '') });
    let on = true; import('@/lib/i18n').then((m) => { if (on) setDict(m); }, () => {}); return () => { on = false; };
  }, []);
  return (
    <main id="main" className="wrap page nf">
      <h1 className="page__title">{C.errTitle}</h1>
      <p className="page__lead">{C.errBody}</p>
      <p className="nf__links">
        <button type="button" className="btn btn--ink" onClick={() => retry()}>{C.retry}</button>
        <Link className="lnk" href={`/${lang}${dict ? sec.href : ''}`}>{C.back}</Link>
      </p>
    </main>
  );
}
