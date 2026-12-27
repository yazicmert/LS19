'use client';
// tüm uydular (CelesTrak etkin kümesi, ~17 000): metin (ad, NORAD, COSPAR, işletmeci) ve yörünge/ülke/işletmeci/program süzgeçleri,
// sıralanabilir sütunlar, 50'lik sayfalar. Sorgular sitenin /api/sat ucuna gider; süzme ve sıralama sunucuda. Durum adreste:
// ?q=starlink&regime=LEO&country=US&sort=alt&dir=desc&page=3. Ülke lib/country.js anahtarı (JP, FR, I-ESA; adı dile göre); eski bağlantılardaki
// GCAT kodu (?state=J) da süzer. 3B modeli olanlar işaretli ve zengin sayfalarına bağlı.
import { useEffect, useRef, useState } from 'react';
import { waitPlan } from '@/lib/bekle';
import { kabuk } from '@/lib/i18nKabuk';
import Link from 'next/link';
import { orgText } from '@/lib/kurum';
import { t, num, tblName } from '@/lib/i18n';
import { countryLabel, ccKey } from '@/lib/country';
import { massNum } from '@/lib/sat';
import { useListState, FilterBar, FText, FSelect, FToggles, SortTh } from './Filters';

const DEF = { q: '', regime: '', country: '', state: '', owner: '', maker: '', prog: '', sso: false, model: false, cizim: false, sort: 'norad', dir: 'asc', page: '0' };
const PLAN = waitPlan('sat');
const KEYS = ['q', 'regime', 'country', 'state', 'owner', 'maker', 'prog', 'sort', 'dir', 'page'];
export default function SatCatalogBrowser({ lang, total }) {
  const L = t(lang), F = L.flt, C = L.satcat, K = C.cols, S = L.sat, [st, set, reset, dirty] = useListState(DEF);
  const [res, setRes] = useState(null), [facets, setFacets] = useState(null), [state, setState] = useState('loading'), [tick, setTick] = useState(0), ctl = useRef(null), [hazir, setHazir] = useState(false);
  useEffect(() => { setHazir(true); }, []);                                    // adresteki süzgeçler okunduktan sonra sorulur: bağlantıyla gelene önce süzgeçsiz liste istenmesin
  // eski bağlantı (?state=J): GCAT kodu ülke anahtarına çevrilir (?country=JP), seçim kutusu da onu gösterir
  useEffect(() => { if (st.state && !st.country && ccKey(st.state)) { set('country', ccKey(st.state)); set('state', ''); } }, [st.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const href = (r) => (r.M ? `/${lang}/satellites/${r.k}` : `/${lang}/sat/${r.k}`);
  useEffect(() => {
    if (!hazir) return undefined;
    const p = new URLSearchParams();
    for (const k of KEYS) if (st[k] && st[k] !== DEF[k]) p.set(k, k === 'q' ? st.q.trim() : st[k]);
    if (st.sort === 'state') p.set('lang', lang);
    if (st.sso) p.set('sso', '1'); if (st.model) p.set('model', '1'); if (st.cizim) p.set('cizim', '1'); if (!facets) p.set('f', '1');
    const tm = setTimeout(() => {
      if (ctl.current) ctl.current.abort(); const c = new AbortController(); ctl.current = c; setState('loading');
      fetch(`/api/sat?${p}`, { signal: c.signal }).then((r) => r.json()).then((j) => { if (j.error) throw new Error(j.error); if (j.facets) setFacets(j.facets); setRes(j); setState('ready'); })
        .catch((e) => { if (e.name !== 'AbortError') setState('error'); });
    }, st.q.trim() ? 260 : 0);
    return () => clearTimeout(tm);
  }, [st.q, st.regime, st.country, st.state, st.owner, st.maker, st.prog, st.sso, st.model, st.cizim, st.sort, st.dir, st.page, tick, hazir]); // eslint-disable-line react-hooks/exhaustive-deps
  // liste inmezse kendiliğinden yeniden istenir (sunucu yeni başladıysa katalog birkaç saniyede hazır olur); denemeler bitince ileti ve düğme kalır
  const say = useRef(0), bekle = state === 'error' ? PLAN[say.current] : undefined;
  useEffect(() => {
    if (state === 'ready') say.current = 0;
    if (state !== 'error' || bekle == null) return undefined;
    const tm = setTimeout(() => { say.current++; setTick((x) => x + 1); }, bekle * 1000); return () => clearTimeout(tm);
  }, [state, bekle]);
  const change = (k, v) => { set(k, v); if (k !== 'page') set('page', '0'); };
  const onSort = (k) => { change('sort', k); set('dir', st.sort === k && st.dir === 'asc' ? 'desc' : 'asc'); };
  const pages = res ? Math.max(1, Math.ceil(res.count / 50)) : 1, page = res ? res.page : +st.page || 0;
  const sort = { key: st.sort, dir: st.dir }, H = (k, l, cls = '') => <SortTh k={k} label={l} sort={sort} onSort={onSort} className={cls} sortLabel={F.sortBy(l)} />;
  const fo = facets || { regimes: [], states: [], countries: [], owners: [], makers: [], progs: [], models: null };
  // az uydulu işletmeci ve program listede yok; bağlantıyla seçilmişse eklenir, yoksa süzgeç açıkken "Tümü" yazardı
  const secili = (l, v, ad) => (!v || l.some(([k]) => k === v) ? l : [...l, [v, ad || v, null]]);
  const go = (p) => set('page', String(p));
  return (
    <>
      <FilterBar label={F.title} shown={res ? res.count : 0} total={res ? res.total : total} onReset={reset} dirty={dirty} L={{ ...F, shown: (n, tt) => (res ? F.shown(num(lang, n, 0), num(lang, tt, 0)) : C.all(num(lang, tt, 0))) }}>
        <FText label={C.find} value={st.q} onChange={(v) => change('q', v)} placeholder={C.ph} />
        <FSelect label={C.regime} value={st.regime} onChange={(v) => change('regime', v)} all={F.all} options={fo.regimes.map(([k, n]) => [k, S.regime[k], num(lang, n, 0)])} />
        <FSelect label={C.state} value={st.country} onChange={(v) => { change('country', v); set('state', ''); }} all={F.all} options={(fo.countries || []).map(([k, n]) => [k, countryLabel(lang, k), num(lang, n, 0)])} />
        <FSelect label={C.owner} value={st.owner} onChange={(v) => change('owner', v)} all={F.all} options={secili(fo.owners, st.owner, res?.on).map(([k, l, n]) => [k, orgText(lang, l), n == null ? null : num(lang, n, 0)])} />
        <FSelect label={C.maker} value={st.maker} onChange={(v) => change('maker', v)} all={F.all} options={secili(fo.makers || [], st.maker, res?.mn).map(([k, l, n]) => [k, orgText(lang, l), n == null ? null : num(lang, n, 0)])} />
        <FSelect label={C.prog} value={st.prog} onChange={(v) => change('prog', v)} all={F.all} options={secili(fo.progs, st.prog).map(([k, l, n]) => [k, l, n == null ? null : num(lang, n, 0)])} />
        <FToggles label={F.flags} items={[['sso', F.sso, st.sso, (v) => change('sso', v)], ['model', C.model, st.model, (v) => change('model', v)], ['cizim', C.cizim, st.cizim, (v) => change('cizim', v)]]} />
      </FilterBar>
      {state === 'error' ? <p className="flt__none" role="status">{bekle != null ? kabuk(lang).errWait.list : C.error} <button type="button" className="flt__reset" onClick={() => setTick((x) => x + 1)}>{C.retry}</button></p> : null}
      <div className={state === 'loading' ? 'cat is-loading' : 'cat'} aria-busy={state === 'loading'}>
        {state === 'loading' && !res ? <p className="flt__none" role="status">{C.loading}</p> : null}
        {res && res.rows.length ? (
          <>
            <div className="tbl" role="region" aria-label={tblName(lang, C.title)} tabIndex={0}>
              <table>
                <thead><tr>{H('norad', K.norad, 'r')}{H('name', K.name)}<th scope="col">{K.cospar}</th>{H('owner', K.owner)}{H('state', K.state)}{H('launched', K.launched, 'r')}{H('regime', K.regime)}{H('alt', K.alt, 'r')}{H('i', K.i, 'r')}{H('period', K.period, 'r')}{H('mass', K.mass, 'r')}</tr></thead>
                <tbody>
                  {res.rows.map((r) => (
                    <tr key={r.k}>
                      <td className="r">{r.k}</td>
                      <th scope="row"><Link href={href(r)} prefetch={false}>{r.n}</Link>{r.M || r.T ? <span className="flag flag--sm" title={r.M ? C.flag3d : C.flagCizim}>{F.t3d}</span> : null}</th>
                      <td className="txt">{r.c || '—'}</td>
                      <td className="txt">{r.o.length ? r.o.map((x) => orgText(lang, x)).join(' / ') : '—'}</td>
                      <td className="txt">{r.cc ? countryLabel(lang, r.cc) : '—'}</td>
                      <td className="r">{r.y || '—'}</td>
                      <td className="txt" title={S.regime[r.r]}>{r.r === 'HIGH' ? C.high : r.r}{r.sso ? ' · SSO' : ''}</td>
                      <td className="r">{num(lang, r.hp, 0)} × {num(lang, r.ha, 0)}</td>
                      <td className="r">{num(lang, r.i, 2)}</td>
                      <td className="r">{num(lang, r.p, 1)}</td>
                      <td className="r">{r.m != null ? `${r.mq ? '≈ ' : ''}${massNum(lang, r.m)}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="pager" aria-label={C.page(page + 1, pages)}>
              <button type="button" className="btn btn--ink" disabled={page <= 0} onClick={() => go(page - 1)}>{C.prev}</button>
              <span className="mono">{C.page(num(lang, page + 1, 0), num(lang, pages, 0))}</span>
              <button type="button" className="btn btn--ink" disabled={page + 1 >= pages} onClick={() => go(page + 1)}>{C.next}</button>
            </nav>
          </>
        ) : res ? <p className="flt__none">{F.none}</p> : null}
      </div>
      <p className="note">{C.liveNote}</p>
    </>
  );
}
