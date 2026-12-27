// roketin en yüksek yörüngesinin dayanağı (roket sayfası, ölçüler): yayımlanmış yük ve o düzeydeki başarılı fırlatmalar, sonuncusu görev kaydına bağlı
import Link from 'next/link';
import { t, num } from '@/lib/i18n';
import { nameOf } from '@/lib/gorevler';

export default function RocketReach({ lang, reach }) {
  const O = t(lang).rk.orb, { pay, n, last } = reach;
  return (
    <>
      {O.basis}: {pay ? `${O.pay[pay]}; ` : null}{n ? O.flown(n, num(lang, n, 0)) : O.none}
      {last ? <> ({O.last} <Link href={`/${lang}/missions/${last.id}`} prefetch={false}>{nameOf(last, lang)}</Link>, {last.d.slice(0, 4)})</> : null}
    </>
  );
}
