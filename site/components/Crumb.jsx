// sayfa yolu: üst sayfalara bağlantılar ve aynı yolun yapılandırılmış verisi. path: [[dil öneksiz adres, metin]…]; here: bulunulan sayfanın adı
import { Fragment } from 'react';
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { crumbLd } from '@/lib/seo';
import JsonLd from './JsonLd';

export default function Crumb({ lang, path, here }) {
  const { nav } = t(lang);
  return (
    <nav className="crumb" aria-label={nav.crumb}>
      {path.map(([href, label], i) => <Fragment key={href}>{i ? <span aria-hidden="true"> / </span> : null}<Link href={`/${lang}${href}`}>{label}</Link></Fragment>)}
      <JsonLd data={crumbLd(lang, nav, path, here)} />
    </nav>
  );
}
