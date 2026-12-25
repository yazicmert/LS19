// uydu tablosu: sirkülerdeki gibi sabit genişlikli sütunlar; ad bağlantı, NORAD, işletmeci, fırlatma yılı, yörünge bölgesi, yükseklikler, eğim, dönem, kütle
import Link from 'next/link';
import { orgText } from '@/lib/kurum';
import { t, num, tblName } from '@/lib/i18n';
import { massNum } from '@/lib/sat';
import { satName } from '@/lib/satellites';
import { SortTh } from './Filters';

// note: GCAT kaydı uydunun bütününü anlatmıyor (istasyonun yalnız ilk modülü); kütlesi tabloda uydununmuş gibi yazılmaz
// sort/onSort verilirse başlıklar sıralama düğmesi olur (SatBrowser)
export default function SatTable({ lang, sats, label, sort = null, onSort = null }) {
  const S = t(lang).sat, C = S.cols, F = t(lang).flt, H = (k, l, cls = '') => <SortTh k={k} label={l} sort={sort} onSort={onSort} className={cls} sortLabel={F.sortBy(l)} />;
  return (
    <div className="tbl" role="region" aria-label={tblName(lang, label || S.title)} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {H('name', C.name)}
            {H('norad', C.norad, 'r')}
            {H('owner', C.owner)}
            {H('launched', C.launched, 'r')}
            {H('regime', C.regime)}
            {H('alt', C.alt, 'r')}
            {H('i', C.i, 'r')}
            {H('period', C.period, 'r')}
            {H('mass', C.mass, 'r')}
          </tr>
        </thead>
        <tbody>
          {sats.map((s) => (
            <tr key={s.id}>
              <th scope="row"><Link href={`/${lang}/satellites/${s.id}`}>{satName(s, lang)}</Link></th>
              <td className="r">{s.norad}</td>
              <td className="txt">{s.gcat && s.gcat.ownerShort.length ? s.gcat.ownerShort.map((x) => orgText(lang, x)).join(' / ') : '—'}</td>
              <td className="r">{s.gcat && s.gcat.launch.date ? s.gcat.launch.date.iso.slice(0, 4) : '—'}</td>
              <td className="txt">{s.derived.regime}{s.derived.sso ? ' · SSO' : ''}</td>
              <td className="r">{num(lang, s.derived.perigee, 0)} × {num(lang, s.derived.apogee, 0)}</td>
              <td className="r">{num(lang, s.elements.i, 2)}</td>
              <td className="r">{num(lang, s.derived.period, 1)}</td>
              <td className="r">{s.gcat && s.gcat.mass != null && !s.note ? `${s.gcat.est && s.gcat.est.mass ? '≈ ' : ''}${massNum(lang, s.gcat.mass)}` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
