'use client';
// üst menü: bölüm bağlantıları ve alt bölümler. Alt bölümü olan maddenin yanında ayrı bir aç/kapa düğmesi var (açılır gezinme kalıbı:
// bağlantı sayfaya gider, düğme listeyi açar). Klavye: Tab ile düğmeye, Enter/Boşluk açar, Esc kapatır ve odağı düğmeye döndürür,
// odak menüden çıkınca kapanır. Dokunmatik: düğmeye dokunmak açar, dışarı dokunmak kapatır. Fareyle (hover destekli ekran) üzerine gelince
// de açılır. Liste <ul>'nin dışında çizilir: telefonda menü satırı yatay kayar ve kenarları maskelenir, içerideki açılır kutu kırpılırdı.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowOut, ChevronDown } from './Icon';

export default function MastNav({ items, current, sec, ls19 }) {
  const [open, setOpen] = useState(null), [x, setX] = useState(0), nav = useRef(null), timer = useRef(null), via = useRef(null), path = usePathname();
  const close = (focusBtn) => { setOpen(null); via.current = null; if (focusBtn) { const b = nav.current?.querySelector(`[aria-controls="mast-sub-${focusBtn}"]`); if (b) b.focus(); } };
  const show = (k, how) => { clearTimeout(timer.current); via.current = how; setOpen(k); };
  const hover = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  useEffect(() => { setOpen(null); }, [path]);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (nav.current && !nav.current.contains(e.target)) setOpen(null); };
    const ul = nav.current?.querySelector('ul'), sc = () => setOpen(null);
    document.addEventListener('pointerdown', out); if (ul) ul.addEventListener('scroll', sc, { passive: true }); window.addEventListener('resize', sc);
    return () => { document.removeEventListener('pointerdown', out); if (ul) ul.removeEventListener('scroll', sc); window.removeEventListener('resize', sc); };
  }, [open]);
  // açılan listenin yeri: maddenin sol kenarı, menü alanından taşmayacak biçimde
  useLayoutEffect(() => {
    if (!open || !nav.current) return;
    const li = nav.current.querySelector(`[data-k="${open}"]`), panel = document.getElementById(`mast-sub-${open}`);
    if (!li || !panel) return;
    const n = nav.current.getBoundingClientRect(), l = li.getBoundingClientRect().left - n.left, max = Math.max(0, document.documentElement.clientWidth - n.left - panel.offsetWidth - 12);
    setX(Math.max(0, Math.min(l, max)));
  }, [open]);
  return (
    <nav className="mast__nav" aria-label="lookstar19" ref={nav}
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === 'Escape') { e.preventDefault(); close(open); return; }
        if (e.key !== 'Tab') return;
        // liste DOM'da menü satırının ardında: Tab sırası düğme → liste bağlantıları → sonraki madde olacak biçimde yönlendirilir
        const btn = nav.current.querySelector(`[aria-controls="mast-sub-${open}"]`), links = [...document.querySelectorAll(`#mast-sub-${open} a`)];
        const next = nav.current.querySelector(`[data-k="${open}"]`)?.nextElementSibling?.querySelector('a'), a = document.activeElement;
        let to = null;
        if (a === btn && !e.shiftKey) to = links[0];
        else if (a === links[0] && e.shiftKey) to = btn;
        else if (a === links[links.length - 1] && !e.shiftKey) { to = next; setOpen(null); }
        if (to) { e.preventDefault(); to.focus(); }
      }}
      onBlur={(e) => { if (open && !nav.current.contains(e.relatedTarget)) setOpen(null); }}
      onMouseLeave={() => { if (via.current === 'hover') { clearTimeout(timer.current); timer.current = setTimeout(() => close(), 220); } }}>
      <ul>
        {items.map((it) => (
          <li key={it.k} data-k={it.k} className={it.sub ? 'mast__has' : undefined}
            onMouseEnter={() => { if (!hover()) return; if (it.sub) show(it.k, 'hover'); else if (via.current === 'hover') close(); }}>
            <Link href={it.href} aria-current={current === it.k ? 'page' : sec === it.k ? 'true' : undefined}>{it.label}</Link>
            {it.sub ? (
              <button type="button" className="mast__sub-btn" aria-expanded={open === it.k} aria-controls={`mast-sub-${it.k}`} aria-label={it.menu}
                onClick={() => { if (open === it.k && via.current !== 'hover') close(); else show(it.k, 'click'); }}><ChevronDown /></button>
            ) : null}
          </li>
        ))}
        <li className="mast__ls19-li"><a href={ls19.href} rel="noopener">{ls19.label}<ArrowOut size={12} /></a></li>
      </ul>
      {items.filter((it) => it.sub).map((it) => (
        <div key={it.k} id={`mast-sub-${it.k}`} className="mast__sub" hidden={open !== it.k} style={open === it.k ? { left: x } : undefined}
          onMouseEnter={() => clearTimeout(timer.current)}>
          <ul aria-label={it.label}>
            {/* sorgulu bağlantı (?model=1) tam sayfa yüklenir: aynı sayfadaysa süzgeç durumu adresten yeniden okunsun */}
            {it.sub.map((s) => <li key={s.href}>{s.href.includes('?')
              ? <a href={s.href}>{s.label}</a>
              : <Link href={s.href} aria-current={path === s.href ? 'page' : undefined} onClick={() => setOpen(null)}>{s.label}</Link>}</li>)}
          </ul>
        </div>
      ))}
    </nav>
  );
}
