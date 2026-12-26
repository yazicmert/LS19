'use client';
// 404 gövdesi: bu sitede olmayan adres (bilinmeyen cisim, yanlış yol). 404 sayfası tek statik dosya (her adreste aynı, İngilizce);
// dil açıldıktan sonra yoldan okunur (/tr/… → Türkçe) ve belgenin lang'ına yazılır, böylece hidrasyon farkı olmaz;
// künye bandı iç sayfalarla aynı, sayı satırı yok. app/global-not-found.jsx ve app/[lang]/not-found.jsx kullanır
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LANGS } from '@/lib/config';
import { kabuk } from '@/lib/i18nKabuk';
import { ArrowRight } from '@/components/Icon';
import Mark from '@/components/Mark';

export default function NotFoundBody({ title = false }) {
  const [lang, setLang] = useState('en'), L = kabuk(lang), other = lang === 'tr' ? 'en' : 'tr';
  useEffect(() => { const seg = window.location.pathname.split('/')[1]; if (LANGS.includes(seg)) setLang(seg); }, []);
  useEffect(() => { document.documentElement.lang = lang; document.title = `${L.nf.title} · lookstar19`; }, [lang, L]);
  return (
    <>
      {title ? <title>{`${L.nf.title} · lookstar19`}</title> : null}
      <header className="mast mast--compact">
        <a className="skip" href="#main">{L.skip}</a>
        <div className="wrap mast__in">
          <div className="mast__top"><Link href={`/${lang}`} className="mast__mark" aria-label="lookstar19"><Mark />lookstar19</Link></div>
        </div>
      </header>
      <main id="main" className="wrap page nf">
        <h1 className="page__title">{L.nf.title}</h1>
        <p className="page__lead">{L.nf.body}</p>
        <p className="nf__links">
          <Link className="btn btn--ink" href={`/${lang}`}>{L.nf.home}<ArrowRight /></Link>
          <Link className="lnk" href={`/${lang}/satellites`}>{L.nf.index}<ArrowRight /></Link>
          <button type="button" className="lnk nf__lang" lang={other} onClick={() => setLang(other)}>{other === 'tr' ? 'Türkçe' : 'English'}</button>
        </p>
      </main>
    </>
  );
}
