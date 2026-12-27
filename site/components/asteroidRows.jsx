// asteroit kaydının element bloğu satırları ve değişken şemaları (etikete göre, kaydın gerçek değerleriyle).
// Satır biçimi ElementBlock'unkidir: [simge, etiket, değer, birim, tür, not]; null satır gösterilmez
import { t, num, sig, sci, dateText } from '@/lib/i18n';
import { sizeEstimate, oddsOf } from '@/lib/jpl';
import { auKm } from '@/lib/asteroids';
import { isOpen } from '@/lib/conic';
import { OrbitTop, Incl, Node, ArgPeri, MeanAnom, Ticks, Ladder, Scale, Size, Spin, Albedo, Arc, Odds, LD_KM } from '@/components/viz';

// kaynağın verdiği basamak kadar (en çok max): 14.28 saat "14,2800" diye olduğundan kesin gösterilmez
const given = (lang, x, max) => (x == null ? null : num(lang, x, Math.min(max, (String(x).split('.')[1] || '').length)));
// çapı ölçülmemiş cisim: H'den tahmin, varsayımıyla birlikte; 1 km'den küçükse metreyle
export function diameterEstimate(lang, A, P) {
  const est = P.diameter == null ? sizeEstimate(P.H) : null;
  if (!est) return null;
  const k = est.d < 1 ? 1000 : 1, f = (x) => sig(lang, x * k, 2);
  return { d: f(est.d), lo: f(est.lo), hi: f(est.hi), unit: k > 1 ? A.m : A.km };
}
export const isListed = (o) => !!o.sentry && o.sentry.status === 'listed';
const uncertainty = (o) => (o.conditionCode == null ? null : Number(o.conditionCode));

export function orbitRows(lang, o) {
  const A = t(lang).ast, el = A.el, E = o.elements, Sg = o.sigma || {}, moidKm = auKm(o.moid);
  const pm = (k) => (Sg[k] != null ? `± ${sci(lang, Sg[k])}` : null);
  return [
    ['a', el.a, num(lang, E.a, 6), 'au', null, pm('a')],
    ['e', el.e, num(lang, E.e, 6), null, null, pm('e')],
    ['i', el.i, num(lang, E.i, 4), '°', null, pm('i')],
    ['Ω', el.om, num(lang, E.om, 4), '°', null, pm('om')],
    ['ω', el.w, num(lang, E.w, 4), '°', null, pm('w')],
    ['M', el.ma, num(lang, E.ma, 4), '°', null, pm('ma')],
    ['q', el.q, num(lang, E.q, 6), 'au', null, pm('q')],
    ['Q', el.ad, num(lang, E.ad, 6), 'au', null, pm('ad')],
    ['P', el.per, num(lang, E.per, 1), A.days, null, pm('per')],
    ['MOID', el.moid, sig(lang, o.moid, 4), moidKm != null && moidKm < 1e8 ? `au · ${num(lang, moidKm, 0)} ${A.km}` : 'au'],
  ];
}
export function physRows(lang, o) {
  const A = t(lang).ast, el = A.el, P = o.phys, est = diameterEstimate(lang, A, P);
  return [
    ['H', el.H, num(lang, P.H, 2), null],
    est ? ['D', A.dEst, `≈ ${est.d}`, est.unit, null, A.dEstSub] : ['D', el.D, sig(lang, P.diameter, 3), A.km],
    ['T', el.rot, given(lang, P.rotPer, 4), A.hours],
    ['pᵥ', el.alb, given(lang, P.albedo, 3), null],
    ['λ', el.spec, [P.specB && `SMASS ${P.specB}`, P.specT && `Tholen ${P.specT}`].filter(Boolean).join(' · ') || null, null],
  ];
}
export function solutionRows(lang, o) {
  const A = t(lang).ast, S = A.sol, So = o.solution || {}, u = uncertainty(o);
  return [
    ['i:tag', S.id, So.id, null],
    ['i:cal', S.date, dateText(lang, So.date), null],
    ['i:eye', S.obs, num(lang, So.nObs, 0), null],
    (So.nDel || So.nDop) ? ['i:eye', S.radar, `${num(lang, So.nDel || 0, 0)} / ${num(lang, So.nDop || 0, 0)}`, null] : null,
    ['Δt', S.arc, So.first && So.last ? `${dateText(lang, So.first)} – ${dateText(lang, So.last)}` : null, null, null, o.dataArc != null ? `${num(lang, o.dataArc, 0)} ${o.dataArc === 1 ? A.day1 : A.days}` : null],
    ['σ', S.rms, num(lang, So.rms, 3), '″'],
    ['U', S.u, u == null ? null : String(u), null, null, S.uMeaning(u)],
  ];
}
export function riskRows(lang, sen) {
  const R = t(lang).ast.risk;
  return [
    ['Pᵢ', R.ip, sci(lang, sen.ip, 3), null, null, sen.ip > 0 ? R.oneIn(num(lang, oddsOf(sen.ip), 0)) : null],
    ['PS', R.psCum, num(lang, sen.psCum, 2), null],
    ['PSₘ', R.psMax, num(lang, sen.psMax, 2), null],
    ['TS', R.tsMax, sen.tsMax == null ? R.tsNone : String(sen.tsMax), null, null, sen.tsMax == null ? R.tsNoneWhy : null],   // boş: 100 yıldan uzak çarpmalar, ölçeğin dışında (0 değil)
    ['N', R.nImp, num(lang, sen.nImp, 0), null],
    sen.years ? ['i:cal', R.years, sen.years[0] === sen.years[1] ? String(sen.years[0]) : `${sen.years[0]}–${sen.years[1]}`, null] : null,
    ['i:cal', R.computed, sen.computed, null],
  ];
}
export function modelRows(lang, M) {
  const A = t(lang).ast, el = A.el;
  return [
    ['i:doc', el.method, A.methodLong[M.method], null, 'text'],
    M.dims ? ['L', el.dims, M.dims.map((x) => sig(lang, x, 3)).join(' × '), A.km] : ['L', A.lc.ratio, M.ratio.map((x) => num(lang, x, 2)).join(' : '), null],
    M.method === 'lightcurve' ? ['β', A.lc.pole, `λ ${num(lang, M.pole[0], 0)}°, β ${num(lang, M.pole[1], 0)}°`, null] : null,
    ['N△', el.tris, num(lang, M.tris, 0), null],
    ['i:doc', el.src, M.source[lang], null, 'text'],
  ].filter(Boolean);
}

// yörünge şemaları. Açık yol (e ≥ 1; HYA sınıfı): günöte, dönem ve "bir turun payı" (M) yok, a uzaklık ortalaması değil → o şemalar çizilmez
function orbitViz(lang, o) {
  const L = t(lang), V = L.viz, A = L.ast, el = A.el, E = o.elements, tr = lang === 'tr', open = isOpen(E.e);
  const top = (mark) => <OrbitTop a={E.a} e={E.e} q={E.q} mark={mark} lang={lang} />, ld = (au) => (au * 149597870.7) / LD_KM;
  return {
    [el.a]: open ? null : { node: top('a'), text: V.a },
    [el.e]: open && E.a == null ? null : { node: top('e'), text: open ? V.eOpen : V.e('sun') },
    [el.i]: { node: <Incl i={E.i} lang={lang} />, text: V.i('ecliptic') },
    [el.om]: { node: <Node om={E.om} lang={lang} />, text: V.om('ecliptic') },
    [el.w]: { node: <ArgPeri w={E.w} e={E.e} lang={lang} />, text: V.w('sun') },
    [el.ma]: open ? null : { node: <MeanAnom M={E.ma} lang={lang} />, text: V.ma('sun') },
    [el.q]: { node: top('q'), text: V.q },
    [el.ad]: open ? null : { node: top('Q'), text: V.Q },
    [el.per]: open ? null : { node: <Ticks value={E.per} unit={365.25} lang={lang} unitLabel={tr ? 'Dünya yılı: 365,25 gün' : 'Earth year: 365.25 days'} valueLabel={`P = ${num(lang, E.per, 1)} ${A.days}`} />, text: V.per },
    [el.moid]: o.moid != null ? { node: <Ladder ld={ld(o.moid)} lang={lang} label={`MOID = ${sig(lang, ld(o.moid), 3)} ${tr ? 'Ay uzaklığı' : 'lunar distances'}`} />, text: V.moid } : null,
  };
}
function physViz(lang, o) {
  const L = t(lang), V = L.viz, el = L.ast.el, P = o.phys, tr = lang === 'tr';
  return {
    [el.H]: P.H != null ? { node: <Scale v={P.H} min={Math.min(0, Math.floor(P.H))} max={Math.max(30, Math.ceil(P.H))} lang={lang} label={`H = ${num(lang, P.H, 2)}`} ticks={[[0, '0'], [10, '10'], [17.75, '1 km'], [22, '140 m'], [30, '30']]} left={tr ? 'parlak' : 'bright'} right={tr ? 'sönük' : 'faint'} />, text: V.H } : null,
    [el.D]: P.diameter != null ? { node: <Size km={P.diameter} lang={lang} />, text: V.D } : null,
    [el.rot]: P.rotPer != null ? { node: <Spin h={P.rotPer} lang={lang} />, text: V.rot } : null,
    [el.alb]: P.albedo != null ? { node: <Albedo p={P.albedo} lang={lang} />, text: V.alb } : null,
  };
}
function solutionViz(lang, o) {
  const L = t(lang), V = L.viz, S = L.ast.sol, So = o.solution || {}, u = uncertainty(o), tr = lang === 'tr';
  return {
    [S.u]: u != null ? { node: <Scale v={u} min={-0.5} max={9.5} boxes={10} lang={lang} label={`U = ${u}`} ticks={[[0, '0'], [9, '9']]} left={tr ? 'iyi bilinen' : 'well known'} right={tr ? 'zayıf bilinen' : 'poorly known'} />, text: V.U } : null,
    [S.arc]: So.first && So.last ? { node: <Arc first={So.first} last={So.last} lang={lang} />, text: V.arc } : null,
  };
}
function riskViz(lang, sen) {
  const L = t(lang), V = L.viz, R = L.ast.risk, tr = lang === 'tr';
  const pal = (v) => <Scale v={v} min={-10} max={2} zero={0} lang={lang} label={num(lang, v, 2)} ticks={[[-10, '−10'], [-6, '−6'], [-2, '−2'], [0, '0'], [2, '+2']]} left={tr ? 'arka plan riskinin altında' : 'below background'} right={tr ? 'üstünde' : 'above'} />;
  return {
    [R.ip]: { node: <Odds ip={sen.ip} lang={lang} />, text: V.ip },
    [R.psCum]: { node: pal(sen.psCum), text: V.ps },
    [R.psMax]: { node: pal(sen.psMax), text: V.ps },
    [R.tsMax]: sen.tsMax != null ? { node: <Scale v={sen.tsMax} min={-0.5} max={10.5} boxes={11} lang={lang} label={`${sen.tsMax}`} ticks={[[0, '0'], [10, '10']]} />, text: V.ts } : null,
  };
}
export const recordViz = (lang, o) => ({ ...orbitViz(lang, o), ...physViz(lang, o), ...solutionViz(lang, o), ...(isListed(o) ? riskViz(lang, o.sentry) : {}) });
