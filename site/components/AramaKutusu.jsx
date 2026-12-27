'use client';
// arama kutusu ve açılan sonuç listesi (durumu useSiteAra.js'ten gelir). Klavye: ↑/↓ seçer, Enter açar, Esc kapatır.
// Combobox ARIA; durum iletileri listbox'ın dışında (içinde yalnız seçenek ve küme olabilir). id: useId; label, ph: kutunun etiketi ve örnek metni
import { useEffect, useRef } from 'react';

const Buyutec = () => <svg className="ss__icon" width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="6.8" cy="6.8" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10.4 10.4 14.5 14.5" stroke="currentColor" strokeWidth="1.6" /></svg>;

function Secenek({ s, id, r }) {
  const me = s.flat.indexOf(r), on = s.active === me, ilk = r.action && !s.flat[me - 1]?.action;
  const cls = ['ss__opt', r.action && 'ss__opt--act', r.action && !ilk && 'ss__opt--act2', on && 'is-on'].filter(Boolean).join(' ');
  return (
    <div id={`${id}-o${me}`} role="option" aria-selected={on} className={cls} onMouseEnter={() => s.setPicked(r.href)} onMouseDown={(e) => { e.preventDefault(); s.go(r); }}>
      <span className="ss__num">{r.num ?? ''}</span><span className="ss__name">{r.name}</span><span className="ss__meta">{r.meta}</span>
    </div>
  );
}
function Liste({ s, id }) {
  const { S, gruplar, flat } = s;
  return (
    <div id={`${id}-list`} role="listbox" aria-label={S.results ? S.results(flat.filter((r) => !r.action).length) : S.label}>
      {gruplar.map(([g, rows]) => (
        <div key={g} role="group" aria-label={S.groups[g]}>
          <p className="ss__grp" aria-hidden="true">{S.groups[g]}</p>
          {rows.map((r) => <Secenek key={r.href} s={s} id={id} r={r} />)}
        </div>
      ))}
      {flat.filter((r) => r.action).map((r) => <Secenek key={r.href} s={s} id={id} r={r} />)}
    </div>
  );
}
export default function AramaKutusu({ s, id, label, ph, className = '' }) {
  const box = useRef(null), klavye = useRef(false), { active, flat, open } = s, acik = open && (flat.length > 0 || !!s.durum);
  // seçili satır kaydırılan listede görünür kalsın (yalnız klavyeyle seçerken; fareyle gezinmek listeyi kaydırmaz)
  useEffect(() => { if (klavye.current) { klavye.current = false; document.getElementById(`${id}-o${active}`)?.scrollIntoView({ block: 'nearest' }); } }, [active, id]);
  const adim = (d) => { s.setOpen(true); klavye.current = true; s.step(d); };
  const kapat = (e) => { if (s.yazi) { e.preventDefault(); s.yaz(''); } else { s.setOpen(false); e.currentTarget.blur(); } };
  const TUS = { ArrowDown: () => adim(1), ArrowUp: () => adim(-1), Enter: () => { if (s.q || s.picked) s.go(flat[active]); } };
  const onKey = (e) => { if (e.key === 'Escape') kapat(e); else if (TUS[e.key]) { e.preventDefault(); TUS[e.key](); } };
  return (
    <div className={`ss ${className}`.trim()} ref={box} role="search">
      <label className="ss__label" htmlFor={`${id}-q`}>{label}</label>
      <div className="ss__field">
        <Buyutec />
        <input id={`${id}-q`} type="search" value={s.yazi} placeholder={ph} autoComplete="off" spellCheck="false"
          role="combobox" aria-expanded={acik} aria-controls={`${id}-list`} aria-activedescendant={acik && flat[active] ? `${id}-o${active}` : undefined}
          onFocus={() => { s.ensure(); s.setOpen(true); }} onBlur={(e) => { if (!box.current.contains(e.relatedTarget)) { s.setOpen(false); s.setPicked(null); } }}
          onChange={(e) => { s.yaz(e.target.value); s.setOpen(true); s.ensure(); }} onKeyDown={onKey} />
      </div>
      {acik ? (
        <div className="ss__pop">
          {s.durum ? <p className="ss__msg" role="status">{s.durum}</p> : null}
          <Liste s={s} id={id} />
        </div>
      ) : null}
    </div>
  );
}
