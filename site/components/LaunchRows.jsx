'use client';
// uzun fırlatma listelerinin satırları (üs ve roket sayfaları; Plesetsk'te 1700, Falcon 9'da 600'ü aşar). Sunucu HTML'inde bütün satırlar vardır.
// İstemci bileşeni olmasının nedeni yük: sunucu bileşeni olarak çizilince her satır sayfada bir de ağaç olarak (satır başına ~600 bayt) taşınıyordu;
// burada satır yalnız kısa bir dizi. Bağlantılar önceden yüklenmez: görünen her satır için ayrı bir sayfa üretilmesin.
import Link from 'next/link';

const Out = ({ o, out, sm }) => <span className={`flag${sm ? ' flag--sm' : ''}${o === 'F' ? ' flag--ink' : ''}`}>{out[o]}</span>;
// rows: [tarih, roket, roket adresi | 0, görev, görev adresi, işaretler, rampa, eğim, sonuç]
export function SiteLaunchRows({ rows, out }) {
  return rows.map(([d, lv, lh, m, mh, fl, pad, inc, o]) => (
    <tr key={mh}>
      <td className="mono">{d}</td>
      <td>{lh ? <Link href={lh} prefetch={false}>{lv}</Link> : lv}</td>
      <td><Link href={mh} prefetch={false}>{m}</Link>{fl.map((x) => <span key={x} className="flag flag--sm">{x}</span>)}</td>
      <td className="mono">{pad}</td>
      <td className="r mono">{inc}</td>
      <td><Out o={o} out={out} sm /></td>
    </tr>
  ));
}
// rows: [tarih, uçuş, görev, görev adresi, yer, üs adresi | 0, rampa, sonuç]
export function RocketLaunchRows({ rows, out }) {
  return rows.map(([d, f, m, mh, st, sh, pad, o]) => (
    <tr key={mh}>
      <td>{d}</td>
      <td>{f}</td>
      <th scope="row" className="txt"><Link href={mh} prefetch={false}>{m}</Link></th>
      <td className="txt">{sh ? <Link href={sh} prefetch={false}>{st}</Link> : st}{pad ? `${st ? ' · ' : ''}${pad}` : ''}{!st && !pad ? '—' : ''}</td>
      <td className="txt">{o === 'S' ? out.S : <Out o={o} out={out} />}</td>
    </tr>
  ));
}
