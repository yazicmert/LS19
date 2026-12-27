// araçların herkese açık ölçümlerinden grafikler (data/olcum.json): sayfaya düşen kayıtlar, açıklaması, işlemi, kaynağı ve verisi (public/olcum/*.csv).
// norad: uydu sayfaları; missions: katalogda etkin olmayan araçların görev sayfası. Kaydı olmayan araçta hiçbir şey.
import DATA from '@/data/olcum.json';
import { t } from '@/lib/i18n';
import { ArrowOut } from '@/components/Icon';
import MeasureChart from '@/components/MeasureChart';

export default function Measurements({ lang, norad = null, mission = null }) {
  const X = DATA.filter((c) => (norad != null && c.norad.includes(+norad)) || (mission && c.missions.includes(mission))); if (!X.length) return null;
  const S = t(lang).olc, k = lang === 'tr' ? 'tr' : 'en';
  return (
    <section className="rec__sec" aria-labelledby="olc-h">
      <div className="sec__head"><h2 id="olc-h" className="sec__title">{S.title}</h2></div>
      {X.map((c) => { const T = c[k], { en, tr, norad: _n, missions: _m, s, m, ...rest } = c; return (
        <div key={c.key} className="olc">
          <h3 className="olc__t">{T.t}</h3>
          <p className="olc__x">{T.x}</p>
          <MeasureChart lang={k} label={`${T.t}. ${S.keys}`} hint={S.hint} xl={T.xl} yl={T.yl} c={{ ...rest, s: s.map((q) => ({ p: q.p, n: q[k] })), m: (m || []).map(([v, e, r]) => [v, k === 'tr' ? r : e]) }} />
          <p className="alt__m">{s[0].p[0].length > 2 ? `${S.band} ` : ''}{T.note}</p>
          <p className="alt__m">{S.source}: {[T.src, T.src2].filter(Boolean).map(([ad, u], i) => <span key={u}>{i ? ' · ' : ''}<a href={u} rel="noopener">{ad}<ArrowOut size={11} /></a></span>)} · <a href={`/olcum/${c.key}.csv`} download>{S.csv}</a></p>
        </div>
      ); })}
    </section>
  );
}
