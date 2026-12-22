'use client';
// çalışma anı hatası (ör. sayfa ilk kez üretilirken veri kaynağı yanıt vermedi): dil ve bölüm yoldan (lib/errorSection.js), iletiyi ve geri bağlantısını
// bölüm belirler; yeniden dene düğmesi
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { isLang, t } from '@/lib/i18n';
import { errorSection } from '@/lib/errorSection';

export default function Error({ reset }) {
  const [at, setAt] = useState({ lang: 'en', sec: errorSection('') }), { lang, sec } = at, C = sec.text(t(lang));
  useEffect(() => { const p = window.location.pathname.split('/'); setAt({ lang: isLang(p[1]) ? p[1] : 'en', sec: errorSection(p[2] || '') }); }, []);
  return (
    <main id="main" className="wrap page nf">
      <h1 className="page__title">{C.errTitle}</h1>
      <p className="page__lead">{C.errBody}</p>
      <p className="nf__links">
        <button type="button" className="btn btn--ink" onClick={() => reset()}>{C.retry}</button>
        <Link className="lnk" href={`/${lang}${sec.href}`}>{C.back}</Link>
      </p>
    </main>
  );
}
