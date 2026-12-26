'use client';
// astronotlar dizini (~870 kişi; Launch Library 2): metin (ad, kurum), ülke, durum ve tür süzgeçleri, "uzaya çıkmış" anahtarı, sıralanabilir sütunlar.
// Satırlar sunucuda hazırlanır (düz veri). Durum adreste: ?country=SU&st=active&sort=tis&dir=desc (paylaşılabilir).
import { useMemo } from 'react';
import Link from 'next/link';
import { t, num, tblName } from '@/lib/i18n';
import { rank, sortBy } from '@/lib/search';
import { countryLabel, countryCounts, countryNames } from '@/lib/country';
import { fmtDur, fmtEva } from '@/lib/duration';
import { useListState, FilterBar, FText, FSelect, FToggles, SortTh } from './Filters';

const DEF = { q: '', country: '', st: '', ty: '', flew: true, sort: 'first', dir: 'asc' };
export default function AstronautBrowser({ lang, rows, asked }) {
  const L = t(lang), F = L.flt, A = L.as, K = A.cols, [st, set, reset, dirty] = useListState(DEF);
  const base = useMemo(() => rows.filter((r) => !st.flew || r.nf > 0), [rows, st.flew]);
  const countries = useMemo(() => countryCounts(lang, base.map((r) => r.cc)), [base, lang]);
  const cnt = (f) => { const m = new Map(); for (const r of base) m.set(f(r), (m.get(f(r)) || 0) + 1); return m; };
  const sts = useMemo(() => [...cnt((r) => r.st).entries()].sort((a, b) => b[1] - a[1]), [base]); // eslint-disable-line react-hooks/exhaustive-deps
  const tys = useMemo(() => [...cnt((r) => r.ty).entries()].filter(([k]) => k).sort((a, b) => b[1] - a[1]), [base]); // eslint-disable-line react-hooks/exhaustive-deps
  const get = useMemo(() => ({ name: (r) => r.n, country: (r) => (r.cc.length ? countryLabel(lang, r.cc[0]) : null), ag: (r) => r.ag, nf: (r) => r.nf, tis: (r) => r.tis, eva: (r) => r.eva, first: (r) => r.f }), [lang]);
  // hidden: aynı süzgeçlere uyan ama uzaya çıkmamış olanlar ("uzaya çıkmış" açıkken listede yoklar; arayan bulabilsin diye altta söylenir)
  const [shown, hidden] = useMemo(() => {
    const keep = (x) => (!st.country || x.cc.includes(st.country)) && (!st.st || x.st === st.st) && (!st.ty || x.ty === st.ty);
    const find = (r) => (st.q ? rank(r, st.q, (x) => [x.n, x.ag, ...x.cc.flatMap(countryNames)]) : r), r = base.filter(keep);
    return [st.q ? find(r) : sortBy(r, Object.hasOwn(get, st.sort) ? get[st.sort] : get.first, st.dir, lang), st.flew ? find(rows.filter((x) => !x.nf && keep(x))).length : 0];
  }, [rows, base, st, lang, get]);
  const tag = (r) => (r.st === 'lost' || r.st === 'lostT' ? <span className="flag flag--sm flag--ink">{A.st[r.st]}</span> : null);
  const onSort = (k) => { set('sort', k); set('dir', st.sort === k ? (st.dir === 'asc' ? 'desc' : 'asc') : (['nf', 'tis', 'eva'].includes(k) ? 'desc' : 'asc')); };
  const sort = st.q ? null : { key: st.sort, dir: st.dir }, H = (k, l, cls = '') => <SortTh k={k} label={l} sort={sort} onSort={onSort} className={cls} sortLabel={F.sortBy(l)} />;
  return (
    <>
      <FilterBar label={F.title} shown={shown.length} total={rows.length} onReset={reset} dirty={dirty} L={{ ...F, shown: (n, tt) => F.shown(num(lang, n, 0), num(lang, tt, 0)) }}>
        <FText label={A.f.find} value={st.q} onChange={(v) => set('q', v)} placeholder={A.f.ph} />
        <FSelect label={A.f.country} value={st.country} onChange={(v) => set('country', v)} all={F.all} options={countries.map(([k, l, n]) => [k, l, num(lang, n, 0)])} />
        <FSelect label={A.f.status} value={st.st} onChange={(v) => set('st', v)} all={F.all} options={sts.map(([k, n]) => [k, A.st[k] || k, num(lang, n, 0)])} />
        <FSelect label={A.f.type} value={st.ty} onChange={(v) => set('ty', v)} all={F.all} options={tys.map(([k, n]) => [k, A.ty[k] || k, num(lang, n, 0)])} />
        <FToggles label={F.flags} items={[['flew', A.f.flew, st.flew, (v) => set('flew', v)]]} />
      </FilterBar>
      {shown.length ? (
        <div className="tbl" role="region" aria-label={tblName(lang, A.title)} tabIndex={0}>
          <table className="tbl--text">
            <thead><tr>{H('first', K.first)}{H('name', K.name)}{H('country', K.country)}{H('ag', K.ag)}{H('nf', K.nf, 'r')}{H('tis', K.tis, 'r')}{H('eva', K.eva, 'r')}</tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.s}>
                  <td className="mono">{r.f || '—'}</td>
                  <th scope="row"><Link href={`/${lang}/astronauts/${r.s}`}>{r.n}</Link>{r.now ? <span className="flag flag--sm">{A.nowOn(asked)}</span> : null}{r.no ? <span className="flag flag--sm">{A.noSpace}</span> : null}{tag(r)}</th>
                  <td className="txt">{r.cc.length ? r.cc.map((k) => countryLabel(lang, k)).join(', ') : '—'}</td>
                  <td>{r.ag || '—'}</td>
                  <td className="r">{num(lang, r.nf, 0)}</td>
                  <td className="r mono">{r.tis ? fmtDur(lang, r.tis, 2) : '—'}</td>
                  <td className="r mono">{r.eva ? fmtEva(lang, r.eva) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="flt__none">{F.none}</p>}
      {hidden ? <p className="flt__none">{A.hidden(num(lang, hidden, 0))} <button type="button" className="flt__reset" onClick={() => set('flew', false)}>{A.hiddenShow}</button></p> : null}
    </>
  );
}
