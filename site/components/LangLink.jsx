'use client';
// dil bağlantısı: aynı sayfanın öbür dili. Süzgeçler, seçili gün ve bölüm adreste durur (?…#…; Filters replaceState ile yazar), bu yüzden sorgu
// bağlantıya dokunulduğu anda okunur: tıklama, orta tuş ve klavye aynı adrese gider. Sunucu HTML'inde bağlantı sorgusuzdur (betiksiz de çalışır).
import Link from 'next/link';
import { useState } from 'react';

export default function LangLink({ href, lang, children }) {
  const [q, setQ] = useState(''), read = () => setQ(window.location.search + window.location.hash);
  return <Link className="mast__lang" href={href + q} hrefLang={lang} lang={lang} onPointerEnter={read} onPointerDown={read} onFocus={read} onKeyDown={read}>{children}</Link>;
}
