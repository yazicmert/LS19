'use client';
// telefon menüsü: çubuktaki işarete basınca teleskop aşağı eğilir, altında bölümler ve araçlar (arama, tema, dil) açılır. Sayfa kayınca, Esc ile,
// dışarı ya da bir bağlantıya basınca kapanır. Panel yalnız açıkken çizilir; geniş ekranda düğme görünmez (globals.css).
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import Mark from './Mark';
import SiteSearch from './SiteSearch';
import ThemeToggle from './ThemeToggle';
import LangLink from './LangLink';

const PAY = 24;                                                                    // px: bundan az kayma (parmak titremesi) menüyü kapatmaz

export default function MastMenu({ lang, items, label, close, ls19, altHref, altLang, altName }) {
  const [open, setOpen] = useState(false), box = useRef(null), btn = useRef(null), id = useId();
  useEffect(() => {
    if (!open) return undefined;
    const y0 = window.scrollY, shut = () => setOpen(false);
    // aramaya yazarken ekran klavyesi sayfayı kaydırabilir: o sırada kapanmaz
    const scroll = () => { if (Math.abs(window.scrollY - y0) > PAY && document.activeElement?.tagName !== 'INPUT') shut(); };
    const down = (e) => { if (!box.current?.contains(e.target)) shut(); };
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { shut(); btn.current?.focus(); } };
    const wide = window.matchMedia('(min-width: 601px)');
    window.addEventListener('scroll', scroll, { passive: true }); document.addEventListener('pointerdown', down); document.addEventListener('keydown', key); wide.addEventListener('change', shut); window.addEventListener('ls19:query', shut);
    return () => { window.removeEventListener('scroll', scroll); document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); wide.removeEventListener('change', shut); window.removeEventListener('ls19:query', shut); };
  }, [open]);
  return (
    <div className="mast__menu" ref={box} onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button type="button" ref={btn} className="mast__eye" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={open ? close : label} onClick={() => setOpen((v) => !v)}><Mark /></button>
      {open ? (
        <div className="mast__panel" id={id}>
          <nav aria-label={label}>
            <ul onClick={(e) => { if (e.target.closest('a')) setOpen(false); }}>
              {items.map(([k, name, href, cur]) => <li key={k}><Link href={href} aria-current={cur || undefined}>{name}</Link></li>)}
              <li><a href={ls19[1]} rel="noopener">{ls19[0]} ↗</a></li>
            </ul>
          </nav>
          <div className="mast__ptools"><SiteSearch lang={lang} /><ThemeToggle lang={lang} /><LangLink href={altHref} lang={altLang}>{altName}</LangLink></div>
        </div>
      ) : null}
    </div>
  );
}
