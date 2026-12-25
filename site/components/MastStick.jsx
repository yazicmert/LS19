'use client';
// kayınca başlık: yalnız menü satırı ekranın üstünde kalır. Başlık yapışkandır (globals.css .mast[data-stick]); üstü, menü satırının başlık içindeki
// yeri kadar ekran dışına çıkar (--mast-top). Boyu değişmez, sayfa zıplamaz. data-stuck: küçük işaret ve tarih menü satırında görünür.
// --mast-h (kalan çubuğun boyu) <html>'e yazılır: bölüm bağlantıları ve yapışkan sütunlar çubuğun altında durur. Betiksiz başlık eskisi gibi kayar.
import { useEffect } from 'react';

export default function MastStick() {
  useEffect(() => {
    const el = document.querySelector('.mast'), nav = el?.querySelector('.mast__nav'), tools = el?.querySelector('.mast__tools'), box = el?.querySelector('.mast__in');
    if (!nav || !tools) return undefined;
    const root = document.documentElement;
    let off = 0;
    const mark = () => el.toggleAttribute('data-stuck', window.scrollY > Math.max(off, 8));
    const measure = () => {
      const t0 = el.getBoundingClientRect().top, n = nav.getBoundingClientRect(), k = tools.getBoundingClientRect();
      const same = k.top < n.bottom && k.bottom > n.top, pad = parseFloat(getComputedStyle(box).paddingBottom);
      // araçlar menüyle aynı satırdaysa ikisinin üstü; üst satırdaysa o satırın ucu görünmesin diye boşluk aradaki aralığı geçmez
      off = Math.max(0, Math.ceil((same ? Math.min(n.top, k.top) - pad : n.top - Math.min(pad, n.top - k.bottom)) - t0));
      el.style.setProperty('--mast-top', `${-off}px`);
      root.style.setProperty('--mast-h', `${Math.round(el.offsetHeight - off)}px`);
      mark();
    };
    el.setAttribute('data-stick', '');
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('scroll', mark); window.removeEventListener('resize', measure); root.style.removeProperty('--mast-h'); };
  }, []);
  return null;
}
