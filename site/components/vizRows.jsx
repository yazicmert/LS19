// sayfa satırlarının değişken şemaları: her işlev satır etiketine göre { node, text } eşlemi döndürür (viz.jsx'teki withViz ile satırlara
// eklenir; ElementBlock etiketi VarTip düğmesine çevirir). Şemalar kaydın gerçek değerleriyle, açıklamalar i18n "viz" ve "vz2" sözlüklerinden.
// Sunucu bileşenlerinde çağrılır: istemciye işlev değil yalnız JSX ve düz metin gider. Şeması anlamsız satırlarda node null (yalnız açıklama).
import { t, num, sig, sci } from '@/lib/i18n';
import { OrbitTop, Incl, Ticks, Scale, Albedo, Mass, Size } from '@/components/viz';
import { Globes, LogAxis, Bars, Tilt, Rotation, MoonDots, PlaneTilt, FuelSplit, SizeBars, Flyby, RocketSide, Cross, Share, GroundSpeed, MinInc, Azimuth } from '@/components/vizBody';
import { bodyBySlug, moonBySlug, derived, moonDerived, majorMoons } from '@/lib/planets';
import { V_EQ } from '@/lib/launchsite';

const G0 = 9.80665, MOON_P = 27.321661;
const pctTxt = (lang, x) => `${num(lang, 100 * x, x < 0.1 ? 1 : 0)} %`;

// yoğunluk ölçeği: su, kaya, (Dünya), demir işaretli
function density(lang, rho, earth = true) {
  const tr = lang === 'tr';
  const ticks = [[1, tr ? 'su 1' : 'water 1'], [3, tr ? 'kaya ≈ 3' : 'rock ≈ 3'], ...(earth ? [[5.51, tr ? 'Dünya' : 'Earth']] : []), [7.87, tr ? 'demir 7,9' : 'iron 7.9']];
  return <Scale v={rho} min={0} max={9} ticks={ticks} lang={lang} label={`ρ = ${num(lang, rho, 2)} g/cm³`} left="0 g/cm³" right="9" />;
}
// çubuklu karşılaştırma (çekim, kaçış hızı): cisim ve başvurular
function cmpBars(lang, rows, unit, prec) {
  return rows.map(([v, name, obj, extra]) => [v, `${name}: ${sig(lang, v, prec)} ${unit}${extra || ''}`, obj]);
}

// gezegen kaydı (ve Ay): fiziksel ve yörünge satırları
export function planetViz(lang, b, slug) {
  const L = t(lang), P = L.pl, R = P.rows, V = L.viz, V2 = L.vz2, tr = lang === 'tr', D = derived(b), Ph = b.phys, O = b.orbit;
  const E = bodyBySlug('earth'), Mo = bodyBySlug('moon'), nm = (s) => P.names[s], isE = slug === 'earth', isMoon = slug === 'moon', name = nm(slug);
  const ref = isE ? Mo : E, refName = nm(isE ? 'moon' : 'earth'), refText = !tr && isE ? 'the Moon' : refName, giant = !!b.tempAt1bar;
  const gR = Ph.g / E.phys.g;
  const massRefs = ['moon', 'mars', 'earth', 'neptune', 'jupiter'].filter((s) => s !== slug).map((s) => [bodyBySlug(s).phys.mass / E.phys.mass, nm(s)]);
  const presRefs = [[bodyBySlug('mars').pressure, 'mars'], [0.33, 'everest'], [1.013, 'earth'], [bodyBySlug('venus').pressure, 'venus']].filter(([, k]) => k !== slug).map(([v, k]) => [v, k === 'everest' ? 'Everest' : nm(k)]);
  const vz = {
    [R.r]: { node: <Globes items={[{ r: Ph.r, label: name, sub: `${sig(lang, Ph.r / ref.phys.r, 3)} × ${refName}`, obj: true }, { r: ref.phys.r, label: `${refName} = 1` }]} />, text: V2.r(refText) },
    [R.mass]: { node: <LogAxis v={Ph.mass / E.phys.mass} lo={-3} hi={3} refs={massRefs} lang={lang} label={isE ? `${name} = 1` : `M = ${sig(lang, Ph.mass / E.phys.mass, 3)} × ${nm('earth')}`} caption={tr ? 'Dünya kütlesi (log ölçek)' : 'Earth masses (log scale)'} />, text: V2.massE },
    [R.rho]: { node: density(lang, Ph.rho, !isE), text: V2.rho },
    [R.g]: { node: <Bars rows={cmpBars(lang, [[Ph.g, name, true, isE ? '' : ` = ${sig(lang, gR, 3)} × ${nm('earth')}`], ...(isE ? [] : [[E.phys.g, nm('earth'), false]]), ...(isMoon ? [] : [[Mo.phys.g, nm('moon'), false]])], 'm/s²', 3)}
      foot={isE ? null : tr ? `Dünya’da 100 kg → burada ${sig(lang, 100 * gR, 3)} kg` : `100 kg on Earth → ${sig(lang, 100 * gR, 3)} kg here`} />, text: V2.g(giant, !isE) },
    [R.vesc]: { node: <Bars rows={cmpBars(lang, [[Ph.vesc, name, true, isE ? '' : ` = ${sig(lang, Ph.vesc / E.phys.vesc, 3)} × ${nm('earth')}`], ...(isE ? [] : [[E.phys.vesc, nm('earth'), false]]), ...(isMoon ? [] : [[Mo.phys.vesc, nm('moon'), false]])], 'km/s', 3)} />, text: V2.vesc },
    [R.rot]: { node: <Rotation h={D.rotH} retro={D.retro} lang={lang} />, text: V2.rot(D.retro) },
    [R.ob]: b.obliquity != null ? { node: <Tilt deg={b.obliquity} lang={lang} />, text: V2.ob } : null,
    [b.tempAt1bar ? R.temp1bar : R.temp]: b.temp != null ? {
      node: <Scale v={b.temp} min={0} max={800} lang={lang} label={`T = ${num(lang, b.temp, 0)} K = ${num(lang, D.tempC, 0)} °C`} left={tr ? 'mutlak sıfır' : 'absolute zero'} right="800 K"
        ticks={[[0, '0 K'], [273.15, '0 °C'], [373.15, '100 °C', true], [600, '600 K']]} />,
      text: b.tempAt1bar ? V2.temp1bar : V2.temp,
    } : null,
    [R.p]: b.pressure != null ? { node: <LogAxis v={b.pressure} lo={-4} hi={3} refs={presRefs} lang={lang} label={`p = ${sig(lang, b.pressure, 3)} bar`} caption={tr ? 'bar (log ölçek)' : 'bar (log scale)'} />, text: V2.p } : null,
    [R.alb]: { node: <Albedo p={Ph.albedo} lang={lang} />, text: V.alb },
    [R.moons]: { node: <MoonDots n={b.moons} big={isE ? 1 : majorMoons(b).length} lang={lang} />, text: V2.moons },
    [R.e]: { node: isMoon ? <OrbitTop a={O.aKm} e={O.e} mark="e" central="earth" lang={lang} /> : <OrbitTop a={O.a} e={O.e} mark="e" lang={lang} />, text: V.e(isMoon ? 'earth' : 'sun') },
    [R.i]: { node: <Incl i={Math.abs(O.i) < 0.005 ? 0 : O.i} lang={lang} />, text: V.i('ecliptic') },
    [R.per]: { node: <Ticks value={D.perD} unit={365.25} lang={lang} unitLabel={tr ? 'Dünya yılı: 365,25 gün' : 'Earth year: 365.25 days'} valueLabel={`P = ${num(lang, D.perD, D.perD < 100 ? 2 : 0)} ${P.days}`} />, text: isMoon ? V2.perMoon : V.per },
  };
  if (isMoon) vz[R.aMoon] = { node: <OrbitTop a={O.aKm} e={O.e} mark="a" central="earth" lang={lang} />, text: V2.aMoon };
  else {
    vz[R.a] = { node: <OrbitTop a={O.a} e={O.e} mark="a" lang={lang} />, text: V.a };
    vz[R.qQ] = { node: <OrbitTop a={O.a} e={O.e} mark="qQ" lang={lang} />, text: V2.qQ };
  }
  return vz;
}

// büyük uydu kaydı: fiziksel ve yörünge satırları; başvuru Ay (bizim uydumuz)
export function moonViz(lang, body, slug, m) {
  const L = t(lang), M = L.mo, R = M.rows, V2 = L.vz2, P = L.pl, tr = lang === 'tr', D = moonDerived(m), Mo = bodyBySlug('moon'), E = bodyBySlug('earth');
  const moonN = P.names.moon, earthN = P.names.earth, Rp = body.phys.rEq || body.phys.r, planet = P.names[slug];
  const md = (s, k) => { const x = moonBySlug(s, k).m; return x ? [moonDerived(x).mass, x.name] : null; };
  const massRefs = [md('mars', 'phobos'), md('saturn', 'mimas'), [bodyBySlug('pluto').phys.mass, P.names.pluto], [Mo.phys.mass, moonN], [E.phys.mass, earthN]]
    .filter((x) => x && x[0] && x[1] !== m.name).map(([kg, n]) => [kg / Mo.phys.mass, n]);
  const gRows = (v, unit, ev, mv) => cmpBars(lang, [[v, m.name, true], [mv, moonN, false], [ev, earthN, false]], unit, 3);
  const rows = {
    [R.r]: m.r != null ? (m.r < 50 ? { node: <Size km={2 * m.r} lang={lang} />, text: V2.rSmall }
      : { node: <Globes items={[{ r: m.r, label: m.name, sub: `${sig(lang, D.rRel, 3)} × ${moonN}`, obj: true }, { r: Mo.phys.r, label: `${moonN} = 1` }]} />, text: V2.r(tr ? moonN : 'our Moon') }) : null,
    [R.mass]: D.mass != null ? { node: <LogAxis v={D.mass / Mo.phys.mass} lo={-8} hi={2} refs={massRefs} lang={lang} label={`M = ${sci(lang, D.mass / Mo.phys.mass, 3)} × ${moonN}`} caption={tr ? 'Ay kütlesi (log ölçek)' : 'Moon masses (log scale)'} />, text: V2.massM } : null,
    [R.rho]: m.rho != null ? { node: density(lang, m.rho), text: V2.rho } : null,
    [R.g]: D.g != null ? { node: <Bars rows={gRows(D.g, 'm/s²', E.phys.g, Mo.phys.g)} foot={tr ? `Dünya’da 100 kg → burada ${sig(lang, (100 * D.g) / E.phys.g, 2)} kg` : `100 kg on Earth → ${sig(lang, (100 * D.g) / E.phys.g, 2)} kg here`} />, text: V2.g(false, true) } : null,
    [R.vesc]: D.vesc != null ? { node: <Bars rows={gRows(D.vesc, 'km/s', E.phys.vesc, Mo.phys.vesc)} />, text: V2.vesc } : null,
    [R.a]: { node: <OrbitTop a={m.a} e={m.e} mark="a" rc={Rp} cName={planet} lang={lang} />, text: V2.ma },
    [R.e]: { node: <OrbitTop a={m.a} e={m.e} mark="e" rc={Rp} cName={planet} lang={lang} />, text: V2.me },
    [R.i]: { node: <PlaneTilt i={m.i} refLabel={M.frames[m.frame] || m.frame} axis={m.frame === 'equatorial'} lang={lang} />, text: V2.mi(m.frame) },
    [R.P]: { node: <Ticks value={Math.abs(m.P)} unit={MOON_P} lang={lang} unitLabel={tr ? 'Ay: 27,32 gün' : 'our Moon: 27.32 days'} valueLabel={`P = ${sig(lang, Math.abs(m.P), 4)} ${M.days}`} />, text: V2.mP },
    [R.frame]: { node: null, text: V2.frame(m.frame) },
  };
  return rows;
}

// GCAT biçim kodu → sözcükler ("Cyl + Dish + 2 Ant" → "cylinder + dish antenna + 2 antennas"); bilinmeyen parça olduğu gibi
export function shapeWords(lang, code) {
  const tok = t(lang).vz2.shapeTok;
  return String(code).split('+').map((part) => {
    const mm = /^(\d+)\s*(.*)$/.exec(part.trim()), n = mm ? +mm[1] : 1, raw = (mm ? mm[2] : part).trim(), q = raw.endsWith('?'), key = raw.replace(/\?$/, '').trim().toLowerCase();
    let w = tok[key] || tok[key.replace(/s$/, '')];
    if (!w) return part.trim();
    if (n > 1 && lang !== 'tr') w = /(x|s|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`;
    return `${n > 1 ? `${n} ` : ''}${w}${q ? '?' : ''}`;
  }).join(' + ');
}

// uzay aracının ana parçası (GCAT): kütle, kuru kütle, boyutlar, biçim, platform, üretici, motor
export function craftViz(lang, main) {
  const L = t(lang), R = L.cr.rows, V = L.viz, V2 = L.vz2;
  const dims = (mark) => [['len', main.len], ['dia', main.dia], ['span', main.span]].filter(([, v]) => v).map(([k, v]) => [v, `${R[k]} ${num(lang, v, 1)} m`, k === mark]);
  return {
    [R.mass]: main.mass ? { node: <Mass kg={main.mass} lang={lang} />, text: V.mass } : null,
    [R.dry]: main.mass && main.dry && main.dry < main.mass ? { node: <FuelSplit wet={main.mass} dry={main.dry} lang={lang} />, text: V2.dry } : null,
    [R.len]: main.len ? { node: <SizeBars dims={dims('len')} lang={lang} />, text: V2.len } : null,
    [R.dia]: main.dia ? { node: <SizeBars dims={dims('dia')} lang={lang} />, text: V2.dia } : null,
    [R.span]: main.span ? { node: <SizeBars dims={dims('span')} lang={lang} />, text: V2.span } : null,
    [R.shape]: main.shape ? { node: null, text: V2.shape(shapeWords(lang, main.shape)) } : null,
    [R.bus]: main.bus ? { node: null, text: V2.bus } : null,
    [R.mfr]: main.mfr && main.mfr.length ? { node: null, text: V2.mfr } : null,
    [R.motor]: main.motor ? { node: null, text: V2.motor(/AOCS/i.test(main.motor)) } : null,
  };
}
// araç sayfasındaki "gittiği yerler": en yakın geçiş (yüzeyden km) cisimle aynı ölçekte
export function flybyViz(lang, a) {
  if (a.close == null) return null;
  const P = t(lang).pl, mo = a.moon ? moonBySlug(a.slug, a.moon).m : null, b = bodyBySlug(a.slug);
  const r = mo ? mo.r : b ? b.phys.r : null, name = mo ? mo.name : P.names[a.slug];
  return r ? { node: <Flyby r={r} alt={a.close} name={name} lang={lang} />, text: t(lang).vz2.close } : null;
}

// roket ölçüleri (roket sayfası ve fırlatma ayrıntısı): boy, çap, kalkış kütlesi (t), itki (kN), yük kapasiteleri (kg); lab: satır etiketleri
export function rocketViz(lang, s, lab) {
  const V2 = t(lang).vz2, tr = lang === 'tr', mt = s.massT || null;
  const refsT = [[12, tr ? 'şehir otobüsü' : 'city bus'], [150, tr ? 'mavi balina' : 'blue whale'], [400, tr ? 'yüklü Boeing 747' : 'loaded Boeing 747'], [7300, tr ? 'Eiffel Kulesi’nin demiri' : 'iron of the Eiffel Tower']];
  const pay = (kg, text) => (kg ? { node: mt ? <Share part={kg} whole={mt * 1000} lang={lang} label={`${num(lang, kg, 0)} kg = ${pctTxt(lang, kg / (mt * 1000))}`} sub={tr ? `kalkış kütlesinin (${num(lang, mt, 0)} t) payı` : `of the launch mass (${num(lang, mt, 0)} t)`} /> : <Mass kg={kg} lang={lang} />, text } : null);
  const w = mt ? mt * G0 : null;
  const out = {
    [lab.length]: s.length ? { node: <RocketSide h={s.length} d={s.diameter || 0} lang={lang} />, text: V2.rh } : null,
    [lab.diameter]: s.diameter ? { node: <Cross d={s.diameter} lang={lang} />, text: V2.rd } : null,
    [lab.mass]: mt ? { node: <Mass kg={mt} unit="t" refs={refsT} lang={lang} />, text: V2.rm } : null,
    [lab.thrust]: s.thrust ? { node: w ? <Bars rows={[[s.thrust, `${tr ? 'itki' : 'thrust'} ${num(lang, s.thrust, 0)} kN`, true], [w, `${tr ? 'ağırlık' : 'weight'} ${num(lang, mt, 0)} t × g = ${num(lang, w, 0)} kN`, false]]} foot={`${tr ? 'itki / ağırlık' : 'thrust / weight'} = ${num(lang, s.thrust / w, 2)}`} /> : null, text: V2.thrust } : null,
    [lab.leo]: pay(s.leo, V2.leo),
    [lab.gto]: pay(s.gto, V2.gto),
  };
  if (lab.sso) out[lab.sso] = pay(s.sso, V2.sso);
  return out;
}
// başarı oranı (roket kaydı)
export function rateViz(lang, success, total) {
  return total ? { node: <Share part={success} whole={total} lang={lang} label={`${num(lang, (100 * success) / total, 1)} %`} sub={`${num(lang, success, 0)} / ${num(lang, total, 0)}`} />, text: t(lang).vz2.rate } : null;
}

// fırlatma üssü: konumun bedeli satırları (E: siteSummary; ir: izinli yönlerin verdiği eğimler)
export function siteViz(lang, s, E, ir) {
  const L = t(lang), F = L.ls.eff, V2 = L.vz2, tr = lang === 'tr';
  const burn = <Bars rows={[[E.geoDv, `${tr ? 'bu üs' : 'this site'} ${num(lang, E.geoDv, 0)} m/s`, true], [E.geoDv - E.geoExtra, `${tr ? 'ekvator' : 'equator'} ${num(lang, E.geoDv - E.geoExtra, 0)} m/s`, false]]} foot={`+${num(lang, E.geoExtra, 0)} m/s`} />;
  return {
    [F.rot]: { node: <GroundSpeed lat={s.lat} v={E.rot} veq={V_EQ} lang={lang} />, text: V2.grot },
    [F.minInc]: { node: <MinInc lat={s.lat} lang={lang} />, text: V2.minInc },
    [F.geo]: { node: burn, text: V2.geo },
    [F.extra]: { node: burn, text: V2.extra },
    [F.range]: E.range ? { node: <Azimuth az0={E.range.az[0]} az1={E.range.az[1]} inc={ir} lang={lang} />, text: V2.range } : null,
  };
}
// en düşük eğim (fırlatma ayrıntısındaki hedef yörünge bloğu): rampanın enlemi
export const minIncViz = (lang, lat) => (Number.isFinite(lat) ? { node: <MinInc lat={lat} lang={lang} />, text: t(lang).vz2.minInc } : null);
