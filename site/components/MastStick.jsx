'use client';
// kayınca başlık: yalnız menü satırı ekranın üstünde kalır. Başlık yapışkandır (globals.css .mast[data-stick]); üstü, menü satırının başlık içindeki
// yeri kadar ekran dışına çıkar (--mast-top). Boyu değişmez, sayfa zıplamaz. data-stuck: küçük işaret ve tarih menü satırında görünür.
// --mast-h (kalan çubuğun boyu) <html>'e yazılır: bölüm bağlantıları ve yapışkan sütunlar çubuğun altında durur. Betiksiz başlık eskisi gibi kayar.
import { useEffect } from 'react';

export default function MastStick() {
  useEffect(() => {
    const el = document.querySelector('.mast'), bar = el?.querySelector('.mast__bar'), tools = el?.querySelector('.mast__tools'), box = el?.querySelector('.mast__in');
    if (!bar || !tools) return undefined;
    const root = document.documentElement;
    let off = 0;
    const mark = () => el.toggleAttribute('data-stuck', window.scrollY > Math.max(off, 8));
    const measure = () => {
      const t0 = el.getBoundingClientRect().top, n = bar.getBoundingClientRect(), k = tools.getBoundingClientRect(), bs = getComputedStyle(bar);
      const nt = n.top + parseFloat(bs.borderTopWidth) + parseFloat(bs.paddingTop);                    // satırın içeriği (üst çizgisi dışarıda kalır)
      const same = !k.height || (k.top < n.bottom && k.bottom > n.top), pad = parseFloat(getComputedStyle(box).paddingBottom);
      // araçlar menüyle aynı satırdaysa ikisinin üstü; üst satırdaysa o satırın ucu görünmesin diye boşluk aradaki aralığı geçmez
      off = Math.max(0, Math.ceil((same ? (k.height ? Math.min(nt, k.top) : nt) - pad : nt - Math.min(pad, nt - k.bottom)) - t0));
      el.style.setProperty('--mast-top', `${-off}px`);
      root.style.setProperty('--mast-h', `${Math.round(el.offsetHeight - off)}px`);
      mark();
    };
    el.setAttribute('data-stick', '');
    measure();
    // bölüme doğrudan bağlantı (#…): tarayıcı --mast-h yazılmadan kaydırır, başlık çubuğun altında kalırdı. Geri dönülen konuma dokunulmaz
    const hedef = () => {
      let id = ''; try { id = decodeURIComponent(window.location.hash.slice(1)); } catch { /* bozuk adres */ }
      const h = id && document.getElementById(id); if (!h) return;
      const y = h.getBoundingClientRect().top; if (y > -2 && y < el.offsetHeight - off) h.scrollIntoView();
    };
    hedef(); const kare = requestAnimationFrame(hedef);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(kare); ro.disconnect(); window.removeEventListener('scroll', mark); window.removeEventListener('resize', measure); root.style.removeProperty('--mast-h'); };
  }, []);
  return null;
}
