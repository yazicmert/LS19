'use client';
// site araması (künye bandında): ilk odakta /search.json dizini bir kez yüklenir; yazdıkça asteroitler, uydular ve sayfalar süzülür
// (Türkçe/İngilizce harf duyarsız, başlayan önce). Sorgu varken son satır yaklaşan fırlatmaları bu sorguyla süzer (/launches?q=).
// Görevler (1957'den bu yana her fırlatma) /api/missions?find= ile, tüm uydular kataloğu (CelesTrak etkin kümesi) /api/sat?find= ile canlı aranır; modelli uydular dizinde olduğu için tekrar listelenmez.
// Ülke adı yazılınca (iki dilde) o ülkenin uyduları, roketleri ve gezegen görevleri süzülmüş listelere bağlanır (?country=JP).
// Bütün sözlük ve ülke adları da ilk odakta iner (lib/i18nKabuk.js): kutunun kendisi için gerekmez, her sayfanın paketinde ~80 KB tutardı.
// Klavye: ↑/↓ seçer, Enter açar, Esc kapatır. Combobox ARIA; durum iletileri listbox'ın dışında (içinde yalnız seçenek ve grup olabilir).
import { liveRows } from '@/lib/liveRows';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { kabuk } from '@/lib/i18nKabuk';
import { closeness, rank } from '@/lib/search';
import { surumlu } from '@/lib/config';

let index = null;                                                          // { promise, data }: sayfalar arası paylaşılır
const load = () => (index ? index.promise : (index = { promise: fetch(surumlu('/search.json')).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }) }).promise);

let sozluk = null;                                                         // { t, clsName, countryLabel, countryNames, num }: ilk odakta, bir kez
const loadDict = () => (sozluk ||= Promise.all([import('@/lib/i18n'), import('@/lib/country')]).then(([a, b]) => ({ t: a.t, clsName: a.clsName, countryLabel: b.countryLabel, countryNames: b.countryNames, num: a.num })));

export default function SiteSearch({ lang }) {
  const [dict, setDict] = useState(null), L = dict ? dict.t(lang) : null, S = L ? L.search : kabuk(lang).search, id = useId(), router = useRouter(), box = useRef(null);
  const [live, setLive] = useState({ q: '', rows: [] }), [liveSat, setLiveSat] = useState({ q: '', rows: [] }), [liveMs, setLiveMs] = useState({ q: '', rows: [] });
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [picked, setPicked] = useState(null), [data, setData] = useState(null), [state, setState] = useState('idle');
  const ensure = () => {
    if (!dict) loadDict().then(setDict, () => { sozluk = null; setState('error'); });
    if (data || state === 'loading') return; setState('loading'); load().then((d) => { setData(d); setState('ready'); }, () => { index = null; setState('error'); });
  };
  const pages = useMemo(() => (L ? [
    ['/', L.home.title.split(' — ')[0]], ['/asteroids', L.nav.asteroids], ['/planets', L.pl.title], ['/missions', L.gv.title], ['/missions/today', L.gvt.title], ['/missions/programs', L.gvp.title], ['/astronauts', L.as.title], ['/planets/small-bodies', L.sb.title], ['/satellites', L.nav.satellites], ['/rockets', L.rk.title], ['/companies', L.co.title], ['/launches', L.launch.title], ['/launches/sites', L.ls.title], ['/sources', L.src.title], ['/satellites/stats', L.sst.title], ['/missions/stats', L.gvs.title], ['/planets/craft', L.cc.title],
  ] : []).map(([p, n]) => ({ id: p, n })), [L]);
  const groups = useMemo(() => {
    if (!q.trim() || !data || !L) return [];
    const { clsName, countryLabel, countryNames, num } = dict;
    const ast = rank(data.ast, q, (o) => [o.n, o.d, o.f, o.k != null ? String(o.k) : '']).slice(0, 5).map((o) => ({ href: `/${lang}/asteroids/${o.id}`, name: o.n, meta: clsName(lang, { code: o.c, name: o.cn }), num: o.k }));
    const sat = rank(data.sat, q, (s) => [s[lang], s.en, s.tr, s.g, String(s.k), s.c, ...s.o]).slice(0, 5).map((s) => ({ href: `/${lang}/satellites/${s.id}`, name: s[lang], meta: s.r, num: s.k }));
    const rk = rank(data.rk || [], q, (v) => [v.n, v.f, ...v.m]).slice(0, 5).map((v) => ({ href: `/${lang}/rockets/${v.id}`, name: v.n, meta: v.m.join('/'), num: null }));
    const ls = rank(data.ls || [], q, (x) => [x[lang], x.en, x.tr, x.n, x.f]).slice(0, 4).map((x) => ({ href: `/${lang}/launches/sites/${x.id}`, name: x[lang], meta: x.f === x[lang] ? '' : x.f, num: num(lang, x.k, 0) }));
    const pl = rank(data.pl || [], q, (s) => ['en', 'tr'].map((x) => dict.t(x).pl.names[s])).slice(0, 4).map((s) => ({ href: `/${lang}/planets/${s}`, name: L.pl.names[s], meta: '', num: null }));
    const mo = rank(data.mo || [], q, (m) => [m.n]).slice(0, 4).map((m) => ({ href: `/${lang}/planets/${m.p}/${m.id}`, name: m.n, meta: L.pl.names[m.p], num: null }));
    const sb = rank(data.sb || [], q, (s) => [s.n, s.f, ...s.m]).slice(0, 4).map((s) => ({ href: `/${lang}/planets/small-bodies/${s.id}`, name: s.n, meta: [L.sb.kinds[s.k], s.m.join(', ')].join(' · '), num: null }));
    const cr = rank(data.cr || [], q, (c) => [c.n, ...c.x, ...c.o]).slice(0, 5).map((c) => ({ href: `/${lang}/planets/craft/${c.id}`, name: c.n, meta: [c.o.join('/'), c.y].filter(Boolean).join(' · '), num: null }));
    const CC = L.cc, ccPath = { sat: '/satellites', rk: '/rockets', cr: '/planets/craft' };
    const cc = rank(data.cc || [], q, (c) => countryNames(c.k)).slice(0, 2)
      .flatMap((c) => ['sat', 'rk', 'cr'].map((w, i) => (c.n[i] ? { href: `/${lang}${ccPath[w]}?country=${encodeURIComponent(c.k)}`, name: `${countryLabel(lang, c.k)} · ${CC.searchWhat[w]}`, meta: '', num: num(lang, c.n[i], 0), aka: countryNames(c.k) } : null)).filter(Boolean));
    const pg = rank(pages, q, (p) => [p.n]).slice(0, 3).map((p) => ({ href: `/${lang}${p.id === '/' ? '' : p.id}`, name: p.n, meta: '' }));
    const known = new Set(data.ast.map((o) => o.d)), shape = Object.fromEntries(data.ast.map((o) => [o.d, o.id]));
    const jpl = live.q === q.trim() ? live.rows.filter((r) => !known.has(r.des)).slice(0, 6).map((r) => ({ href: shape[r.des] ? `/${lang}/asteroids/${shape[r.des]}` : `/${lang}/sb/${String(r.des).replace(/ /g, '_')}`, name: r.full, meta: '', num: null })) : [];
    const satIds = new Set(data.sat.map((s) => s.id));
    const sc = liveSat.q === q.trim() ? liveSat.rows.filter((r) => !satIds.has(String(r.k))).slice(0, 6).map((r) => ({ href: r.M ? `/${lang}/satellites/${r.k}` : `/${lang}/sat/${r.k}`, name: r.n, meta: r.r, num: r.k })) : [];
    const pr = rank(data.pr || [], q, (x) => [x.en, x.tr]).slice(0, 3).map((x) => ({ href: `/${lang}/missions/programs/${x.id}`, name: x[lang], meta: L.gvp.title, num: null }));
    const co = rank(data.co || [], q, (x) => [x.n, ...x.f]).slice(0, 3).map((x) => ({ href: `/${lang}/companies/${x.id}`, name: x.n, meta: countryLabel(lang, x.c), num: null }));
    const as = rank(data.as || [], q, (a) => [a.n]).slice(0, 4).map((a) => ({ href: `/${lang}/astronauts/${a.id}`, name: a.n, meta: [a.ag, a.y].filter(Boolean).join(' · '), num: null }));
    const ms = liveMs.q === q.trim() ? liveMs.rows.map((r) => ({ href: `/${lang}/missions/${r.id}`, name: r.n, meta: `${r.d.slice(0, 4)} · ${L.gv.kinds[r.kind]}`, num: null })) : [];
    // aynı sayfa iki grupta çıkarsa ilkinde kalır (seçim adresle tutulur: adres listede tek)
    const seen = new Set(), once = (r) => r.filter((x) => !seen.has(x.href) && seen.add(x.href));
    // adı sorguya tam uyan sonucun grubu önce: "Ay" yazan Ay'ı, "Çin" yazan ülkeyi görür, içinde "çin" geçen fırlatmayı değil
    const yakin = (r) => Math.min(...r.flatMap((x) => (x.aka || [x.name.split(' · ')[0]]).map((n) => closeness(n, q))));   // ülke satırı "Çin · uydular": ad ülke
    return [['ast', ast], ['jpl', jpl], ['ms', ms], ['pr', pr], ['as', as], ['sat', sat], ['satcat', sc], ['pl', pl], ['sb', sb], ['mo', mo], ['cr', cr], ['rk', rk], ['co', co], ['ls', ls], ['cc', cc], ['page', pg]].map(([g, r]) => [g, once(r)]).filter(([, r]) => r.length)
      .map((x) => [...x, yakin(x[1])]).sort((a, b) => a[2] - b[2]);
  }, [q, data, lang, pages, live, liveSat, liveMs, dict]);
  const flat = useMemo(() => [...groups.flatMap(([, r]) => r), ...(q.trim() && L ? [{ href: `/${lang}/asteroids?q=${encodeURIComponent(q.trim())}`, name: S.catalog(q.trim()), meta: '', action: true }, { href: `/${lang}/satellites?q=${encodeURIComponent(q.trim())}`, name: L.satcat.searchAll(q.trim()), meta: '', action: true }, { href: `/${lang}/launches?q=${encodeURIComponent(q.trim())}`, name: S.launches(q.trim()), meta: '', action: true }] : [])], [groups, q, lang, S]);
  // seçili satır adresiyle tutulur: canlı sonuçlar listenin ortasına girince vurgu ve Enter aynı sonuçta kalır; adres listede yoksa ilk satır
  const active = Math.max(0, flat.findIndex((r) => r.href === picked)), step = (d) => { const r = flat[Math.max(0, Math.min(active + d, flat.length - 1))]; setPicked(r ? r.href : null); };
  useEffect(() => { setPicked(null); }, [q]);
  // JPL kataloğu (1,6 milyon): 2 karakterden sonra, kısa bir beklemeyle ön ekli arama (/api/sb?find=)
  useEffect(() => {
    const s = q.trim(); if (s.length < 2) { setLive({ q: '', rows: [] }); return undefined; }
    const c = new AbortController(), tm = setTimeout(() => {
      for (const [uc, yaz] of [['sb', setLive], ['sat', setLiveSat], ['missions', setLiveMs]]) liveRows(uc === 'missions' ? surumlu(`/api/missions?find=${encodeURIComponent(s)}&lang=${lang}`) : `/api/${uc}?find=${encodeURIComponent(s)}`, s, c.signal).then((r) => { if (r) yaz(r); });
    }, 280);
    return () => { clearTimeout(tm); c.abort(); };
  }, [q, lang]);
  // seçili satır kaydırılan listede görünür kalsın (yalnız klavyeyle seçerken; fareyle gezinmek listeyi kaydırmaz)
  const kbd = useRef(false);
  useEffect(() => { if (kbd.current) { kbd.current = false; document.getElementById(`${id}-o${active}`)?.scrollIntoView({ block: 'nearest' }); } }, [active, id]);
  const go = (r) => { if (!r) return; setOpen(false); setQ('');
    // sonuç açık olan listenin süzülmüş hali: sayfa yeniden kurulmaz, liste adresi bu olayla okur (Filters.jsx useListState)
    if (new URL(r.href, window.location.origin).pathname === window.location.pathname) { window.history.pushState(null, '', r.href); window.dispatchEvent(new Event('ls19:query')); return; }
    router.push(r.href);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); kbd.current = true; step(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); kbd.current = true; step(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); go(flat[active]); }
    else if (e.key === 'Escape') { if (q) { e.preventDefault(); setQ(''); } else { setOpen(false); e.currentTarget.blur(); } }
  };
  const listed = open && q.trim() !== '' && (!!L || state === 'error'), down = [live, liveSat, liveMs].some((l) => l.failed && l.q === q.trim());
  let k = -1;
  return (
    <div className="ss" ref={box} role="search">
      <label className="ss__label" htmlFor={`${id}-q`}>{S.label}</label>
      <svg className="ss__icon" width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="6.8" cy="6.8" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10.4 10.4 14.5 14.5" stroke="currentColor" strokeWidth="1.6" /></svg>
      <input id={`${id}-q`} type="search" value={q} placeholder={S.ph} autoComplete="off" spellCheck="false"
        role="combobox" aria-expanded={listed} aria-controls={`${id}-list`} aria-activedescendant={listed && flat[active] ? `${id}-o${active}` : undefined}
        onFocus={() => { ensure(); setOpen(true); }} onBlur={(e) => { if (!box.current.contains(e.relatedTarget)) setOpen(false); }}
        onChange={(e) => { setQ(e.target.value); setOpen(true); ensure(); }} onKeyDown={onKey} />
      {listed ? (
        <div className="ss__pop">
          {state === 'loading' && !data ? <p className="ss__msg" role="status">{S.loading}</p> : null}
          {state === 'error' ? <p className="ss__msg" role="status">{S.error}</p> : null}
          {L && data && !groups.length ? <p className="ss__msg" role="status">{down ? S.failed(q.trim()) : S.none(q.trim())}</p> : null}
          {L && data && groups.length && down ? <p className="ss__msg" role="status">{S.partial}</p> : null}
          <div id={`${id}-list`} role="listbox" aria-label={L ? S.results(flat.filter((r) => !r.action).length) : S.label}>
          {groups.map(([g, rows]) => (
            <div key={g} role="group" aria-label={S.groups[g] || (g === 'cc' ? L.cc.searchGroup : g === 'pr' ? L.gvp.searchGroup : L.satcat.searchGroup)}>
              <p className="ss__grp" aria-hidden="true">{S.groups[g] || (g === 'cc' ? L.cc.searchGroup : g === 'pr' ? L.gvp.searchGroup : L.satcat.searchGroup)}</p>
              {rows.map((r) => { k += 1; const me = k; return (
                <div key={r.href} id={`${id}-o${me}`} role="option" aria-selected={active === me} className={active === me ? 'ss__opt is-on' : 'ss__opt'}
                  onMouseEnter={() => setPicked(r.href)} onMouseDown={(e) => { e.preventDefault(); go(r); }}>
                  <span className="ss__num">{r.num ?? ''}</span><span className="ss__name">{r.name}</span><span className="ss__meta">{r.meta}</span>
                </div>
              ); })}
            </div>
          ))}
          {flat.map((r, me) => (r.action ? (
            <div key={r.href} id={`${id}-o${me}`} role="option" aria-selected={active === me} className={`ss__opt ss__opt--act${active === me ? ' is-on' : ''}${flat[me - 1] && flat[me - 1].action ? ' ss__opt--act2' : ''}`}
              onMouseEnter={() => setPicked(r.href)} onMouseDown={(e) => { e.preventDefault(); go(r); }}>
              <span className="ss__num" /><span className="ss__name">{r.name}</span><span className="ss__meta" />
            </div>
          ) : null))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
