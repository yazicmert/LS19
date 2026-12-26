'use client';
// gezegen görevleri dizini: metin, ülke ve hedef süzgeçleri, sütuna göre sıralama. Durum adreste (?country=JP&world=mars), paylaşılabilir.
// Ülke lib/country.js anahtarı: bir görev, parçalarının bütün ülkeleriyle eşleşir (Cassini: US ve I-ESA). Hedef gezegen düzeyinde (büyük
// uydulara gidenler gezegeninde), küçük cisimler tek seçenek. Satırlar sunucuda hazırlanır (yalnız düz veri).
import { useMemo } from 'react';
import Link from 'next/link';
import { t, num, tblName } from '@/lib/i18n';
import { rank, sortBy } from '@/lib/search';
import { countryLabel, countryCounts, countryNames } from '@/lib/country';
import { useListState, FilterBar, FText, FSelect, SortTh } from './Filters';

const DEF = { q: '', country: '', world: '', sort: 'launch', dir: 'desc' };
export default function CraftBrowser({ lang, rows, worlds }) {
  const L = t(lang), F = L.flt, CC = L.cc, K = CC.cols, [st, set, reset, dirty] = useListState(DEF);
  const countries = useMemo(() => countryCounts(lang, rows.map((c) => c.cc)), [rows, lang]);
  const worldOpts = useMemo(() => worlds.map(([k, l]) => [k, l, num(lang, rows.filter((c) => c.w.includes(k)).length, 0)]), [worlds, rows, lang]);
  const get = useMemo(() => ({ launch: (c) => c.launch, name: (c) => c.name, country: (c) => (c.cc.length ? countryLabel(lang, c.cc[0]) : null), owner: (c) => c.owner.join('/') || null }), [lang]);
  const shown = useMemo(() => {
    const r = rows.filter((c) => (!st.country || c.cc.includes(st.country)) && (!st.world || c.w.includes(st.world)));
    return st.q ? rank(r, st.q, (c) => [c.name, ...c.parts, ...c.owner, ...c.cc.flatMap(countryNames)]) : sortBy(r, Object.hasOwn(get, st.sort) ? get[st.sort] : get.launch, st.dir, lang);
  }, [rows, st, lang, get]);
  const onSort = (k) => { set('sort', k); set('dir', st.sort === k ? (st.dir === 'asc' ? 'desc' : 'asc') : (k === 'launch' ? 'desc' : 'asc')); };
  const sort = st.q ? null : { key: st.sort, dir: st.dir }, H = (k, l, cls = '') => <SortTh k={k} label={l} sort={sort} onSort={onSort} className={cls} sortLabel={F.sortBy(l)} />;
  return (
    <>
      <FilterBar label={F.title} shown={shown.length} total={rows.length} onReset={reset} dirty={dirty} L={{ ...F, shown: (n, tt) => F.shown(num(lang, n, 0), num(lang, tt, 0)) }}>
        <FText label={F.text} value={st.q} onChange={(v) => set('q', v)} placeholder={CC.ph} />
        <FSelect label={CC.label} value={st.country} onChange={(v) => set('country', v)} options={countries.map(([k, l, n]) => [k, l, num(lang, n, 0)])} all={F.all} />
        <FSelect label={CC.where} value={st.world} onChange={(v) => set('world', v)} options={worldOpts} all={F.all} />
      </FilterBar>
      {shown.length ? (
        <div className="tbl" role="region" aria-label={tblName(lang, CC.title)} tabIndex={0}>
          <table className="tbl--text">
            <thead><tr>{H('launch', K.launch)}{H('name', K.name)}{H('country', K.country)}{H('owner', K.owner)}<th scope="col">{K.where}</th></tr></thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td className="mono">{c.launch || '—'}</td>
                  <th scope="row"><Link href={`/${lang}/planets/craft/${c.id}`}>{c.name}</Link></th>
                  <td className="txt">{c.cc.length ? c.cc.map((k) => countryLabel(lang, k)).join(', ') : '—'}</td>
                  <td>{c.owner.join(', ') || '—'}</td>
                  <td className="txt">{c.places.join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="flt__none">{F.none}</p>}
    </>
  );
}
