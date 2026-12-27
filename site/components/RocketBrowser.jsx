'use client';
// roket dizini: metin, ülke, üretici ve yörünge süzgeçleri (yörünge iç içe: lib/roketYorunge.js); "en az 10 fırlatma" ve "başarısızlığı olan" düğmeleri; sütuna göre sıralama. Durum adreste
// (?country=CN&ten=1). Ülke lib/country.js anahtarı; Ariane ve Vega hem Avrupa (ESA) hem üreticinin ülkesiyle eşleşir (lib/rockets.js)
import { useMemo } from 'react';
import Link from 'next/link';
import { t, num, pct, tblName } from '@/lib/i18n';
import { countryLabel, countryCounts, countryNames } from '@/lib/country';
import { rank, sortBy } from '@/lib/search';
import { TIERS, reaches } from '@/lib/roketYorunge';
import { useListState, FilterBar, FText, FSelect, FToggles, SortTh } from './Filters';

const DEF = { q: '', country: '', maker: '', orbit: '', ten: false, fail: false, sort: 'total', dir: 'desc' };
const GET = { name: (v) => v.name, maker: (v) => v.maker.join('/'), total: (v) => v.total, rate: (v) => (v.total ? v.success / v.total : null), first: (v) => v.first, last: (v) => v.last, height: (v) => v.length, leo: (v) => v.leo };
const year = (d) => (d ? d.slice(0, 4) : '—');
export default function RocketBrowser({ lang, rows }) {
  const L = t(lang), F = L.flt, R = L.rk, C = R.cols, CC = L.cc, [st, set, reset, dirty] = useListState(DEF);
  const countries = useMemo(() => countryCounts(lang, rows.map((v) => v.cc)), [rows, lang]);
  const get = useMemo(() => ({ ...GET, country: (v) => (v.cc.length ? countryLabel(lang, v.cc[0]) : null) }), [lang]);
  const makers = useMemo(() => {
    const m = new Map(); for (const v of rows) for (const o of v.maker) m.set(o, (m.get(o) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([o, n]) => [o, o, n]);
  }, [rows]);
  const orbits = useMemo(() => TIERS.map((k) => [k, k, num(lang, rows.filter((v) => reaches(v.orb, k)).length, 0)]), [rows, lang]);
  const shown = useMemo(() => {
    const r = rows.filter((v) => (!st.country || v.cc.includes(st.country)) && (!st.maker || v.maker.includes(st.maker)) && reaches(v.orb, st.orbit) && (!st.ten || v.total >= 10) && (!st.fail || v.failure > 0));
    return st.q ? rank(r, st.q, (v) => [v.name, v.aka || '', v.family || '', ...v.maker, ...v.cc.flatMap(countryNames)]) : sortBy(r, Object.hasOwn(get, st.sort) ? get[st.sort] : get.total, st.dir, lang);
  }, [rows, st, lang, get]);
  const onSort = (k) => { set('sort', k); set('dir', st.sort === k ? (st.dir === 'asc' ? 'desc' : 'asc') : (['name', 'maker', 'country'].includes(k) ? 'asc' : 'desc')); };
  const sort = st.q ? null : { key: st.sort, dir: st.dir }, H = (k, l, cls = '') => <SortTh k={k} label={l} sort={sort} onSort={onSort} className={cls} sortLabel={F.sortBy(l)} />;
  return (
    <>
      <FilterBar label={F.title} shown={shown.length} total={rows.length} onReset={reset} dirty={dirty} L={F}>
        <FText label={F.text} value={st.q} onChange={(v) => set('q', v)} placeholder={F.ph.rk} />
        <FSelect label={CC.label} value={st.country} onChange={(v) => set('country', v)} options={countries.map(([k, l, n]) => [k, l, num(lang, n, 0)])} all={F.all} />
        <FSelect label={F.maker} value={st.maker} onChange={(v) => set('maker', v)} options={makers} all={F.all} />
        <FSelect label={R.orb.label} value={st.orbit} onChange={(v) => set('orbit', v)} options={orbits} all={F.all} />
        <FToggles label={F.flags} items={[['ten', F.minLaunches, st.ten, (v) => set('ten', v)], ['fail', F.failures, st.fail, (v) => set('fail', v)]]} />
      </FilterBar>
      <p className="flt__note">{R.orb.note}</p>
      {shown.length ? (
        <div className="tbl" role="region" aria-label={tblName(lang, R.title)} tabIndex={0}>
          <table>
            <thead><tr>{H('name', C.name)}{H('country', CC.label)}{H('maker', C.maker)}{H('total', C.total, 'r')}{H('rate', C.rate, 'r')}{H('first', C.first, 'r')}{H('last', C.last, 'r')}{H('height', C.height, 'r')}{H('leo', C.leo, 'r')}</tr></thead>
            <tbody>
              {shown.map((v) => (
                <tr key={v.slug}>
                  <th scope="row"><Link href={`/${lang}/rockets/${v.slug}`}>{v.name}</Link>{v.orb ? <span className="flag flag--sm" title={`${R.orb.row}: ${R.orb.tier[v.orb]}`}>{v.orb}</span> : null}{v.aka ? <span className="rkx__sub">{v.aka}</span> : null}</th>
                  <td className="txt">{v.cc.length ? v.cc.map((k) => countryLabel(lang, k)).join(' / ') : '—'}</td>
                  <td className="txt">{v.maker.join(' / ') || '—'}</td>
                  <td className="r">{num(lang, v.total, 0)}</td>
                  <td className="r">{v.total ? pct(lang, v.success / v.total) : '—'}</td>
                  <td className="r">{year(v.first)}</td>
                  <td className="r">{v.last || '—'}</td>
                  <td className="r">{v.length != null ? num(lang, v.length, 1) : '—'}</td>
                  <td className="r">{v.leo != null ? num(lang, v.leo, 0) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="flt__none">{F.none}</p>}
    </>
  );
}
