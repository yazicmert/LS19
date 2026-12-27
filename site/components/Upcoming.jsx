// bir şirketin, roketin ya da üssün yaklaşan fırlatmaları (Launch Library 2). Takvim okunamazsa sayfanın geri kalanı yine çıkar, bölümde okunamadığı yazılır
import Link from 'next/link';
import Doubt from './Doubt';
import { t, num, netLabel } from '@/lib/i18n';
import { getUpcoming, isDone } from '@/lib/launches';
import { launchTitle } from '@/lib/gorevAdi';

export async function upcomingOf(match) {
  try {
    const up = await getUpcoming(); if (!up.ok) return { ok: false };
    return { ok: true, n: up.launches.length, list: up.launches.filter((l) => !isDone(l.status) && match(l)) };
  } catch { return { ok: false }; }
}
const ILK = 5;
function Row({ lang, l }) {
  const L = t(lang).launch;
  return <li><Link href={`/${lang}/launches/${l.id}`} prefetch={false}>{launchTitle(L, l)}</Link><Doubt L={L} mission={l.mission} /><span className="mono">{netLabel(lang, l.net, l.precision)}</span></li>;
}
const Rows = ({ lang, list }) => <ul className="co__list">{list.map((l) => <Row key={l.id} lang={lang} l={l} />)}</ul>;
export default function Upcoming({ lang, up, title = null }) {
  const C = t(lang).co, more = up.ok ? up.list.slice(ILK) : [];
  return (
    <section className="rec__sec" aria-labelledby="up-h">
      <div className="sec__head"><h2 id="up-h" className="sec__title">{title || C.next}</h2></div>
      {!up.ok ? <p className="ca__lead">{C.nextFail}</p> : null}
      {up.ok && !up.list.length ? <p className="ca__lead">{C.nextNone(up.n)}</p> : null}
      {up.ok && up.list.length ? <Rows lang={lang} list={up.list.slice(0, ILK)} /> : null}
      {more.length ? <details className="lcd__more"><summary>{C.nextMore(num(lang, more.length, 0))}</summary><Rows lang={lang} list={more} /></details> : null}
      <p><Link className="lnk" href={`/${lang}/launches`}>{C.nextAll}</Link></p>
    </section>
  );
}
