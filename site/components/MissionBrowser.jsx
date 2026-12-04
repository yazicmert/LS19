'use client';
// görevler dizini (1957'den bu yana ~7 500 fırlatma): metin (ad, roket, yük, fırlatma kimliği) ve tür/ülke/on yıl/sonuç/roket süzgeçleri,
// sıralanabilir sütunlar, 50'lik sayfalar. Sorgular sitenin /api/missions ucuna gider; süzme ve sıralama sunucuda. Durum adreste:
// ?q=apollo&kind=crew&country=US&decade=1960&ok=F&lv=Saturn%20V&sort=date&dir=asc&page=2 (paylaşılabilir). İstatistik grafiklerinin
// parçaları buraya bağlanır: ?year=1965&lg=SU&orb=1 (yıl, fırlatan ülke grubu, alt yörünge hariç; sayı grafikteki parçayla aynı).
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { t, num, tblName } from '@/lib/i18n';
import { countryLabel } from '@/lib/country';
import { useListState, FilterBar, FText, FSelect, FToggles, SortTh } from './Filters';

const DEF = { q: '', kind: '', to: '', country: '', decade: '', year: '', lg: '', ok: '', lv: '', fe: false, orb: false, sort: 'date', dir: 'desc', page: '0' };
const KEYS = ['q', 'kind', 'to', 'country', 'decade', 'year', 'lg', 'ok', 'lv', 'sort', 'dir', 'page'];
export default function MissionBrowser({ lang, total }) {
  const L = t(lang), F = L.flt, G = L.gv, K = G.cols, [st, set, reset, dirty] = useListState(DEF);
  const [res, setRes] = useState(null), [facets, setFacets] = useState(null), [state, setState] = useState('loading'), [tick, setTick] = useState(0), ctl = useRef(null);
  useEffect(() => {
    const p = new URLSearchParams();
    for (const k of KEYS) if (st[k] && st[k] !== DEF[k]) p.set(k, k === 'q' ? st.q.trim() : st[k]);
    if (st.fe) p.set('fe', '1'); if (st.orb) p.set('orb', '1'); if (lang === 'tr') p.set('lang', 'tr'); if (!facets) p.set('f', '1');
    const tm = setTimeout(() => {
      if (ctl.current) ctl.current.abort(); const c = new AbortController(); ctl.current = c; setState('loading');
      fetch(`/api/missions?${p}`, { signal: c.signal }).then((r) => r.json()).then((j) => { if (j.facets) setFacets(j.facets); setRes(j); setState('ready'); })
        .catch((e) => { if (e.name !== 'AbortError') setState('error'); });
    }, st.q.trim() ? 260 : 0);
    return () => clearTimeout(tm);
  }, [st.q, st.kind, st.to, st.country, st.decade, st.year, st.lg, st.ok, st.lv, st.fe, st.orb, st.sort, st.dir, st.page, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (k, v) => { set(k, v); if (k !== 'page') set('page', '0'); };
  const onSort = (k) => { change('sort', k); set('dir', st.sort === k ? (st.dir === 'asc' ? 'desc' : 'asc') : (k === 'date' || k === 'n' ? 'desc' : 'asc')); };
  const pages = res ? Math.max(1, Math.ceil(res.count / 50)) : 1, page = res ? res.page : +st.page || 0, go = (p) => set('page', String(p));
  const sort = { key: st.sort, dir: st.dir }, H = (k, l, cls = '') => <SortTh k={k} label={l} sort={sort} onSort={onSort} className={cls} sortLabel={F.sortBy(l)} />;
  const fo = facets || { kinds: [], targets: [], countries: [], decades: [], years: [], lgs: [], outcomes: [], lvs: [] };
  return (
    <>
      <FilterBar label={F.title} shown={res ? res.count : 0} total={res ? res.total : total} onReset={reset} dirty={dirty} L={{ ...F, shown: (n, tt) => F.shown(num(lang, n, 0), num(lang, tt, 0)) }}>
        <FText label={G.f.find} value={st.q} onChange={(v) => change('q', v)} placeholder={G.f.ph} />
        <FSelect label={G.f.kind} value={st.kind} onChange={(v) => change('kind', v)} all={F.all} options={fo.kinds.map(([k, n]) => [k, G.kinds[k], num(lang, n, 0)])} />
        <FSelect label={G.f.to} value={st.to} onChange={(v) => change('to', v)} all={F.all} options={fo.targets.map(([k, n]) => [k, k === 'sb' ? L.sb.title : L.pl.names[k], num(lang, n, 0)])} />
        <FSelect label={G.f.country} value={st.country} onChange={(v) => change('country', v)} all={F.all} options={fo.countries.map(([k, n]) => [k, countryLabel(lang, k), num(lang, n, 0)])} />
        <FSelect label={G.f.decade} value={st.decade} onChange={(v) => change('decade', v)} all={F.all} options={fo.decades.map(([k, n]) => [k, `${k}s`.replace(/s$/, lang === 'tr' ? '’ler' : 's'), num(lang, n, 0)])} />
        <FSelect label={G.f.year} value={st.year} onChange={(v) => change('year', v)} all={F.all} options={fo.years.map(([k, n]) => [k, k, num(lang, n, 0)])} />
        <FSelect label={G.f.lg} value={st.lg} onChange={(v) => change('lg', v)} all={F.all} options={fo.lgs.map(([k, n]) => [k, L.gvs.grp[k], num(lang, n, 0)])} />
        <FSelect label={G.f.ok} value={st.ok} onChange={(v) => change('ok', v)} all={F.all} options={fo.outcomes.map(([k, n]) => [k, G.ok[k], num(lang, n, 0)])} />
        <FToggles label={F.flags} items={[['fe', G.f.fe, st.fe, (v) => change('fe', v)], ['orb', G.f.orb, st.orb, (v) => change('orb', v)]]} />
        <FSelect label={G.f.lv} value={st.lv} onChange={(v) => change('lv', v)} all={F.all} options={fo.lvs.map(([k, n]) => [k, k, num(lang, n, 0)])} />
      </FilterBar>
      {state === 'error' ? <p className="flt__none" role="status">{G.error} <button type="button" className="flt__reset" onClick={() => setTick((x) => x + 1)}>{G.retry}</button></p> : null}
      <div className={state === 'loading' ? 'cat is-loading' : 'cat'} aria-busy={state === 'loading'}>
        {state === 'loading' && !res ? <p className="flt__none" role="status">{G.loading}</p> : null}
        {res && res.rows.length ? (
          <>
            <div className="tbl" role="region" aria-label={tblName(lang, G.title)} tabIndex={0}>
              {/* sabit sütun genişlikleri: sıralama ya da sayfa değişince başlıklar (ve sıralama düğmeleri) yerinde kalır */}
              <table className="tbl--text tbl--fixed gv__tbl">
                <colgroup><col className="gv__c-date" /><col /><col className="gv__c-kind" /><col className="gv__c-ok" /><col className="gv__c-lv" /><col className="gv__c-site" /><col className="gv__c-cc" /><col className="gv__c-n" /></colgroup>
                <thead><tr>{H('date', K.date)}{H('name', K.name)}<th scope="col">{K.kind}</th><th scope="col">{K.ok}</th>{H('lv', K.lv)}{H('site', K.site)}<th scope="col">{K.country}</th>{H('n', K.n, 'r')}</tr></thead>
                <tbody>
                  {res.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{r.d}</td>
                      <th scope="row"><Link href={`/${lang}/missions/${r.id}`}>{r.n}</Link>{r.fe ? <span className="flag flag--sm gv__fe">{G.fe}</span> : null}{r.hw ? <span className="plm__parts">{r.hw}</span> : null}</th>
                      <td><span className={`flag flag--sm gv__k--${r.kind}`}>{G.kinds[r.kind]}</span></td>
                      <td className={`gv__ok gv__ok--${r.ok}`}>{G.ok[r.ok]}</td>
                      <td>{r.lvs ? <Link href={`/${lang}/rockets/${r.lvs}`}>{r.lv}</Link> : r.lv || '—'}</td>
                      <td>{r.ss ? <Link href={`/${lang}/launches/sites/${r.ss}`}>{r.st}</Link> : r.st || '—'}</td>
                      <td className="txt">{r.cc.length ? r.cc.map((k) => countryLabel(lang, k)).join(', ') : '—'}</td>
                      <td className="r">{r.np == null ? <span className="gv__pq" title={G.payPendingShort}>—<span className="sr-only"> ({G.payPendingShort})</span></span> : num(lang, r.np, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="pager" aria-label={G.page(page + 1, pages)}>
              <button type="button" className="btn btn--ink" disabled={page <= 0} onClick={() => go(page - 1)}>{G.prev}</button>
              <span className="mono">{G.page(num(lang, page + 1, 0), num(lang, pages, 0))}</span>
              <button type="button" className="btn btn--ink" disabled={page + 1 >= pages} onClick={() => go(page + 1)}>{G.next}</button>
            </nav>
          </>
        ) : res ? <p className="flt__none">{F.none}</p> : null}
      </div>
    </>
  );
}
