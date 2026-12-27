'use client';
// site araması (künye bandında ve telefon menüsünde): bütün kayıt türleri; ayrıntı useSiteAra.js ve lib/siteAra.js
import { useId } from 'react';
import AramaKutusu from './AramaKutusu';
import { useSiteAra } from './useSiteAra';

export default function SiteSearch({ lang }) {
  const s = useSiteAra(lang), id = useId();
  return <AramaKutusu s={s} id={id} label={s.S.label} ph={s.S.ph} />;
}
