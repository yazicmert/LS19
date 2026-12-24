// Lagrange noktaları ve Çarpma riski brifingleri sınaması (Node): cd web && node test/test_briflagrange.js
//  1) briflagrangetext.js: adımlar, nokta özetleri (Dünya–Ay, Güneş–Dünya), çıkış süresi kuramı ve tümlemeyle karşılaştırma, öneriler, gerekçeler, olgular
//  2) brifcarpmatext.js: adımlar, çarpma enerjisi, uydu ve asteroit önerisi, gerekçeler
//  2b) ImpactUI.topSats/topAsts brifingin her karesinde istenir: sonuç saklanır (aynı nesne), yeni hesapta, yeni Sentry listesinde ve 1 dk sonra yenilenir
//  3) arayüz sözleşmesi: ortak kabuğun alt sınıfları; deneylerin kendi hesabı (LagrangeUI.applyBrief, ImpactUI olayları); app.js kaydı; 3B sahne
import fs from 'fs';
import * as L from '../js/briflagrangetext.js';
import * as C from '../js/brifcarpmatext.js';
import * as G from '../js/lagrange.js';
import { register } from 'node:module';
register('./importmap_loader.mjs', import.meta.url);
const { ImpactUI } = await import('../js/impactui.js');
const I = await import('../js/impact.js');

let fail = 0;
const check = (name, ok) => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}`); if (!ok) fail++; };
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ---------------------------------------------------------------- 1) Lagrange
check('Lagrange: dört adım (sistem → nokta → hata → brifing); iki gerçek sistem', L.LG_STEPS.map((s) => s.k).join() === 'sistem,nokta,deney,brifing' && L.LG_ORDER.join() === 'em,se');
{
  const em = G.systemOf('em'), se = G.systemOf('se'), P = L.pointsOf(em), Q = L.pointsOf(se);
  const nearEm = G.nearRadius(G.points(em.mu), em.mu) * em.L_km;
  check('Dünya–Ay: L1 Ay\'a ~58.000 km, e-katlanma ~1,5 gün; L4/L5 kararlı (salınım ~92 gün)', Math.abs(P[0].d2Km - 58072) < 50 && Math.abs(P[0].efoldDays - 1.48) < 0.02 && P[3].efoldDays == null && Math.abs(Math.max(...P[3].oscDays) - 91.6) < 0.5);
  check('Güneş–Dünya: L2 Dünya\'ya ~1,5 milyon km, e-katlanma ~23 gün', Math.abs(Q[1].d2Km - 1.5077e6) < 5e3 && Math.abs(Q[1].efoldDays - 23.4) < 0.2);
  const lv = L.leaveDays(P[0], nearEm, 10), run = G.runFrom(em, 'L1', { dr: [10, 0, 0], days: 30 });
  check('çıkış süresi kuramı (τ·ln(yakın / (k·hata))) tümlemeyle uyumlu: L1, 10 km → ~12,5 gün (tümleme ~12,2); L3 → ~126,8 gün (tümleme ~126,7)', Math.abs(run.tLeave - lv) / lv < 0.03 && Math.abs(L.leaveDays(P[2], nearEm, 10) / G.runFrom(em, 'L3', { dr: [10, 0, 0], days: 180 }).tLeave - 1) < 0.01);
  check('hatayı 10 kat küçültmek yalnız τ·ln10 gün kazandırır', Math.abs(L.leaveDays(P[0], nearEm, 1) - lv - P[0].efoldDays * Math.log(10)) < 1e-9 && L.leaveDays(P[3], nearEm, 10) === null);
  check('izleme süresi önerisi: çıkışın en az 1,5 katı (L1 → 30 gün); kararlıda salınım (L4 → 180 gün); Güneş–Dünya L2 → 730 gün',
    L.daysFor('em', P[0], nearEm, 10) === 30 && L.daysFor('em', P[3], nearEm, 10) === 180 && L.daysFor('se', Q[1], G.nearRadius(G.points(se.mu), se.mu) * se.L_km, 10) === 730);
  const ctx = { sys: em, points: P, point: P[0], nearKm: nearEm, run };
  check('LS19 önerileri: Dünya–Ay; en hızlı kararsız nokta (L1); Güneş–Dünya\'da L2 (JWST); 10 km ve uygun süre',
    L.recommendLg('sistem', {}).v === 'em' && L.recommendLg('nokta', { sys: 'em' }, ctx).v === 'L1' && L.recommendLg('nokta', { sys: 'se' }, { points: Q }).v === 'L2' && L.recommendLg('deney', { sys: 'em' }, ctx).v === '10|30');
  const rs = L.reasonsLg('deney', { sys: 'em', point: 'L1', errKm: 10 }, ctx).map((q) => q.t).join(' | ');
  check('deney gerekçeleri: yakın sınırı, kuramın çıkış süresi, tümlemenin sonucu, üstel kararsızlık', /yakını/.test(rs) && /Kurama göre/.test(rs) && /Tümleme: araç/.test(rs) && /10 kat/.test(rs));
  check('olgular: ARTEMIS Lissajous (halo değil), Gaia L2\'de değil (2025\'te ayrıldı), iki Dünya Truvalısı da L4\'te', /Lissajous/.test(L.RESIDENTS.em.L1) && !/Gaia/.test(L.RESIDENTS.se.L2) && /2010 TK7, 2020 XL5/.test(L.RESIDENTS.se.L4) && /bilinen bir Truva asteroidi yok/.test(L.RESIDENTS.se.L5));
}

// ---------------------------------------------------------------- 2) Çarpma riski
check('Çarpma riski: üç adım (tür → cisim → brifing); uydular ve asteroitler', C.CP_STEPS.map((s) => s.k).join() === 'tur,cisim,brifing' && C.CP_ORDER.join() === 'sat,ast');
{
  const mt = C.impactMt(0.007, 5.1), e = 0.5 * Math.PI / 6 * 7 ** 3 * 2600 * ((5.1 ** 2 + 11.19 ** 2) * 1e6) / 4.184e15;
  check('çarpma enerjisi: ½·m·v², v² = v∞² + v_kaçış² (7 m, 5,1 km/s, 2.600 kg/m³ → ~8,4 kt)', Math.abs(mt - e) < 1e-12 && Math.abs(mt * 1000 - 8.44) < 0.01 && C.mtText(mt) === '8,4 kt' && C.mtText(12.3) === '12 Mt' && C.impactMt(null, 5) === null);
  const sat = (id, conf, ms) => ({ id, o: { OBJECT_NAME: 'S' + id }, r: { conf, reentryMs: ms, perigeeKm: 300, apogeeKm: 320 } });
  check('uydu önerisi: güveni yüksek en yakın; yoksa orta; yoksa ilk', C.recommendSat([sat(1, 'low', 1), sat(2, 'mid', 2), sat(3, 'high', 3)]) === 3 && C.recommendSat([sat(1, 'low', 1), sat(2, 'mid', 2)]) === 2 && C.recommendSat([sat(1, 'low', 1)]) === 1 && C.recommendSat([]) === null);
  check('asteroit önerisi: en yüksek çarpma olasılığı', C.recommendAst([{ des: 'a', ip: 1e-5 }, { des: 'b', ip: 0.1 }]) === 'b' && C.recommendAst([]) === null);
  const d = { des: '2010 RF12', ip: 0.1, ps: -2.96, ts: '0', y0: 2095, y1: 2122, D: 0.007, vinf: '5.1' };
  const rs = C.reasonsCp('cisim', { type: 'ast', id: '2010 RF12' }, { asts: { list: [d], all: [d] } }).map((q) => q.t).join(' | ');
  check('asteroit gerekçeleri: yıl ve olasılık, çap ve hız, enerji (varsayımıyla), Palermo (sıfırın altı: arka plandan küçük)', /Olası çarpma yılı/.test(rs) && /varış hızı/.test(rs) && /2\.600 kg\/m³/.test(rs) && /arka plan riskinden küçük/.test(rs));
  check('tür gerekçesi: kesin çarpacağı bilinen asteroit yok', /Kesin çarpacağı bilinen asteroit yok/.test(C.reasonsCp('tur', { type: 'ast' }, { asts: { list: [d], all: [d] } }).map((q) => q.t).join()));
}

// ---------------------------------------------------------------- 2b) kare başına istenen listeler saklanır
{
  const NOW = Date.parse('2026-11-20T00:00:00Z'), mk = (id, days) => ({ o: { OBJECT_NAME: 'S' + id, OBJECT_ID: '2005-001A' }, id, h: null, r: { durum: 'decaying', reentryMs: NOW + days * 864e5, conf: 'high' } });
  const res = Array.from({ length: 50 }, (_, k) => mk(k + 1, 10 + k));
  const fake = { satsReady: () => true, res, groupOf: new Map(), asts: { sentry: new Map([['a', { des: 'a', ip: 0.1, ps: -3, n: 1 }], ['b', { des: 'b', ip: 0.2, ps: -2, n: 1 }]]) } };
  const realNow = Date.now; let clock = NOW; Date.now = () => clock;
  try {
    const a = ImpactUI.prototype.topSats.call(fake, 6), b = ImpactUI.prototype.topSats.call(fake, 6);
    const ref = I.selectSats(res, { now: NOW, ctl: '10', groupOf: () => undefined });
    clock += 61e3; const c = ImpactUI.prototype.topSats.call(fake, 6);
    clock += 1e3; fake.res = res.slice(1); const d = ImpactUI.prototype.topSats.call(fake, 6);
    check('uydu listesi: ikinci istekte aynı nesne (süzgeç yeniden koşmaz); sonuç süzgecin kendisiyle aynı; 1 dk sonra ve yeni hesapta yenilenir',
      a === b && a.list.map((x) => x.id).join() === ref.sel.slice(0, 6).map((x) => x.id).join() && a.n1 === ref.n1 && c !== a && d !== c && d.list[0].id === 2);
    const x = ImpactUI.prototype.topAsts.call(fake, 6), y = ImpactUI.prototype.topAsts.call(fake, 6);
    fake.asts.sentry = new Map([['c', { des: 'c', ip: 0.3, ps: -1, n: 1 }]]); const z = ImpactUI.prototype.topAsts.call(fake, 6);
    check('Sentry listesi: aynı Map için aynı nesne; yeni liste gelince yenilenir; olasılığa göre sıralı', x === y && x.list.map((q) => q.des).join() === 'b,a' && z !== x && z.list[0].des === 'c');
  } finally { Date.now = realNow; }
}

// ---------------------------------------------------------------- 3) arayüz sözleşmesi
const lg = read('js/briflagrange.js'), cp = read('js/brifcarpma.js'), lui = read('js/lagrangeui.js'), iui = read('js/impactui.js'), app = read('js/app.js'), html = read('index.html');
check('ortak kabuğun alt sınıfları', /export class LagrangeBrief extends BriefShell/.test(lg) && /export class ImpactBrief extends BriefShell/.test(cp) && !/setViewOffset/.test(lg + cp));
check('Lagrange: brifing kapanınca deney panelde aynı seçimlerle (LagrangeUI.applyBrief → Deney adımı, koşulmuş); halo adımına ve Ay görevine (NRHO) geçiş',
  /applyBrief\(\{ sys, point, errKm, days \}\)/.test(lui) && /this\.open\(3\); this\.doRun\(\);/.test(lui) && /this\.h\.lg\.applyBrief\(sel\)/.test(lg) && /this\.h\.lg\.open\(4\)/.test(lg) && /this\.h\.onFly\('NRHO'\)/.test(lg));
check('Lagrange sahnesi: dönen çerçeveden gerçek konuma (Dünya–Ay: Ay\'ın yörünge normali; Güneş–Dünya: ekliptik); noktalar dokununca seçilir; deney yolu çizilir',
  /zz = unit\(E\.cross\(rm, vm\)\)/.test(lg) && /zz = ECL/.test(lg) && /pick = c\.k === 'nokta' && !on \? \(\) => this\.pickPoint\(p\.id\)/.test(lg) && /put\(L\.path, r\.pts, \[p\.x, p\.y, 0\]\)/.test(lg));
check('Çarpma riski: hesap deneyin kendi motorunda (ImpactUI: olaylar, en yakın yeniden girişler, Sentry sıralaması); panelde aynı cisim açılır',
  /emit\('sats'\)/.test(iui) && /topSats\(n = 6\)/.test(iui) && /topAsts\(n = 6\)/.test(iui) && /this\.iu\.pickSat\(x\)/.test(cp) && /this\.iu\.pickAst\(d\)/.test(cp) && /openLab\(i, \{ hypo: true \}\)/.test(cp));
check('Lagrange: noktalar girişte de görünür; Hangi nokta? adımı bütün sistemi kartın üstündeki alana sığdırır (beş nokta dokunularak seçilir); seçili işaret soluklaşmaz',
  !/if \(c\.k === 'intro'\) continue;/.test(lg) && /nokta: \{ mode: 'SYSTEM'[^}]*sys: true, fit: true \}/.test(lg) && /this\.cam\.fit && !intro && !this\.full/.test(read('js/brifkabuk.js'))
  && /button\.brief-pin:disabled \{ opacity: 1;/.test(read('css/brifing.css')) && /cen \|\| o\.pick !== undefined \? '' : ' body'/.test(read('js/brifkabuk.js')));
check('Lagrange brifingi: gökyüzünün Ay yörüngesi (çift çizgi) ve asteroit bulutu gizli', /const HIDE = \['moonPath', 'embEarth', 'embMoon'/.test(lg) && /briefs\.lagrange && briefs\.lagrange\.active\) S\.asts\.hideAll\(\)/.test(app));
{
  const { lagrangeLeft } = await import('../js/briflagrange.js');
  const P = G.points(0.01215).map((q) => ({ id: q.id, x: q.x, y: q.y }));
  check('lagrangeLeft: ekranda solda kalan iç noktanın adı solda (Ay sağdaysa L1, soldaysa L2)', lagrangeLeft(P, (q) => q[0]).has('L1') && !lagrangeLeft(P, (q) => q[0]).has('L2') && lagrangeLeft(P, (q) => -q[0]).has('L2') && !lagrangeLeft(P, (q) => -q[0]).has('L1'));
}
check('app.js: iki brifing deney merkezinden seçilince yapılır', /lagrange: \(\) => new LagrangeBrief\(/.test(app) && /carpma: \(\) => impactui && new ImpactBrief\(/.test(app) && /satPos: \(id, t\) => S\.tracker\.icrfOf\(id, t\)/.test(app));
check('modül ön yüklemesi', ['briflagrange', 'briflagrangetext', 'brifcarpma', 'brifcarpmatext'].every((m) => html.includes(`modulepreload" href="js/${m}.js"`)));

{ // veri alınamadıysa "henüz yüklenmedi" / "hesaplanıyor…" sonsuza dek kalmaz; tur bitince boş liste ve brifing yenilenir
  const olay = [], u = Object.assign(Object.create(ImpactUI.prototype), { sats: { hata: true }, asts: { sentry: new Map(), sentryHata: false }, mode: 'sat', opened: true, render: () => olay.push('render'), hook: (t) => olay.push(t) });
  const once = [u.yokNeden('sat'), u.yokNeden('ast')]; u.asts.sentryHata = true; u.yuklemeBitti(); const ilk = olay.splice(0).join();
  u.sats = { gp: [{}] }; u.asts.sentry.set('x', {}); u.yuklemeBitti();
  check('uydu ya da Sentry verisi alınamayınca panel ve brifing bunu söyler', /alınamadı/.test(once[0]) && /henüz/.test(once[1]) && /alınamadı/.test(u.yokNeden('ast')) && ilk === 'render,sats,asts' && !olay.length && /impactui\.yuklemeBitti\(\)/.test(app)); }

console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
