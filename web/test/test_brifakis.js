// Brifinglerin akışı, sahte sayfada (Node 20+): cd web && node test/test_brifakis.js
//  tasarım iş parçacığı (designjob.js: iş ↔ yanıt eşlemesi) · Ay brifingi (iki akışın ayrılığı, tarih, araç formu, odak) · saptırma ve çarpma brifingleri (geçici hata, geç gelen veri)
import { register } from 'node:module';
import fs from 'fs';
import { sahteSayfa } from './sahte_dom.js';
register('./importmap_loader.mjs', import.meta.url);

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const tur = () => new Promise((r) => setTimeout(r, 0)), bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const { document } = sahteSayfa({ html: true });
globalThis.CSS = { escape: (s) => String(s) };
let WS = [];
globalThis.Worker = class { constructor() { this.gelen = []; WS.push(this); } postMessage(m) { this.gelen.push(m); } terminate() { this.olu = true; } yanit(m) { if (!this.olu) this.onmessage({ data: m }); } };

// ---------------------------------------------------------------- iş parçacığı: her yanıt kendi işine
{
  const { DesignJob } = await import('../js/designjob.js');
  const J = new DesignJob(), dur = () => false;
  const a = J.run({ cfg: 'A' }, () => {}, dur), w1 = WS[0], ilerleme = [];
  const b = J.run({ cfg: 'B' }, (m) => ilerleme.push(m), dur), w2 = WS.at(-1);
  check('süren iş varken yeni iş: önceki null ile biter, iş parçacığı kapanır', (await a) === null && w1.olu && w2 !== w1);
  w1.onmessage({ data: { no: w1.gelen[0].no, type: 'done', design: 'A tasarımı' } });
  w2.yanit({ no: w1.gelen[0].no, type: 'done', design: 'A tasarımı' });
  w2.yanit({ no: w2.gelen[0].no, type: 'progress', msg: 'x' }); w2.yanit({ no: w2.gelen[0].no, type: 'done', design: 'B tasarımı', path: 'yol' });
  check('önceki işin geç yanıtı yenisinin sonucu sayılmaz', (await b) === 'B tasarımı' && J.lastPath === 'yol' && ilerleme.join() === 'x');
  const c = J.run({ cfg: 'C' }, () => {}, dur); check('ardışık iş aynı iş parçacığında, önceki yol taşınmaz', WS.at(-1) === w2 && w2.gelen.length === 2 && J.lastPath === null);
  w2.yanit({ no: w2.gelen[1].no, type: 'error', msg: 'yakınsamadı' });
  check('hata söz olarak döner, sonraki iş çalışır', await c.then(() => false, (e) => e.message === 'yakınsamadı'));
  let iptal = false; const d = J.run({ cfg: 'D' }, () => {}, () => iptal); iptal = true;
  check('cancelled() doğruysa iş null ile biter', (await Promise.race([d, bekle(1000).then(() => 'bitmedi')])) === null && w2.olu);
  const e = J.run({}, () => {}, dur); WS.at(-1).onerror({ preventDefault() {} }); check('iş parçacığı kurulamazsa undefined (çağıran ana iş parçacığına düşer)', (await e) === undefined);
  check('designwork.js her iletiye işin numarasını yazar', (fs.readFileSync(new URL('../js/designwork.js', import.meta.url), 'utf8').match(/postMessage\(\{ no, /g) || []).length === 3);
}

// ---------------------------------------------------------------- Ay brifingi
{
  const { Briefing } = await import('../js/brifing.js'), { customSpec, setCustomRocket, ROCKET_IDS } = await import('../js/rockets.js');
  const D0 = (site) => ({ site, LAUNCH: { t_launch: 8.4e8 }, STAGES: [{ prop: 60000 }, { prop: 9000 }], LANDER_NEED: 8000, TLI_NEED: 50000, DV: { TLI: 3100 }, sunElAtLanding: 10, T: {}, t_end: 8.45e8, events: [] });
  const cagri = [], tasarim = []; let durdu = 0;
  const cur = { site: 'A11', date: '2026-10-13', profile: 'APOLLO', rocket: 'GENEL', vehicle: 'two', landing: 'opt', ozel: null, lander: null };
  const host = { world: { cam: {} }, root: document.body, latest: () => null, defs: () => null, current: () => ({ ...cur }), preload() {}, padOf: () => null, onClose() {}, launch() {},
    live: (sel, key, prog, stop) => new Promise((res) => cagri.push({ sel, key, stop, res })), liveStop: () => { durdu++; }, design: async (sel) => { tasarim.push(sel); } };
  const B = new Briefing(host), q = (s) => B.card.querySelector(s), body = () => q('.brief-body'), next = () => q('[data-act="next"]'), sec = (v) => body().querySelector(`[data-v="${v}"]`);
  B.open('new'); B.go(0);
  sec('A15').focus(); sec('A15').click();
  check('seçenek seçilince klavye odağı seçili seçenekte kalır', B.sel.site === 'A15' && document.activeElement === sec('A15') && sec('A15').getAttribute('aria-checked') === 'true');
  const oneri = body().querySelector('.chip'); if (oneri) { oneri.focus(); oneri.click(); }
  check('"LS19 seçsin" basılınca odak seçilen seçeneğe geçer', !oneri || (body().contains(document.activeElement) && document.activeElement.classList.contains('on')));
  const n0 = next(); B.redraw(); check('aynı adım yenilenince gezinme düğmeleri aynı öğelerdir (basılan düğme kaybolmaz)', next() === n0);
  check('geri düğmesi: ilk adımda "Giriş", sonrakilerde "Önceki adım" (elle uçuşun "Geri" anahtarı değil)', q('[data-act="back"]').textContent === 'Giriş' && (B.go(1), q('[data-act="back"]').textContent === 'Önceki adım'));
  // tarih
  const inp = body().querySelector('input'); inp.focus();
  inp.value = '0002-10-13'; inp.olay('change');
  check('yazarken ara değer (0002): alan yerinde, seçim değişmez, ilerleme kapalı ve aralık yazılı', body().querySelector('input') === inp && B.sel.date === '2026-10-13' && next().disabled && inp.getAttribute('aria-invalid') === 'true' && /1850-01-01/.test(body().textContent));
  inp.value = '2027-03-01'; inp.olay('change');
  check('geçerli tarih: seçim yazılır, alan ve odak yerinde, ilerleme açık', B.sel.date === '2027-03-01' && body().querySelector('input') === inp && document.activeElement === inp && !next().disabled);
  // canlı hesap ve akış değişimi
  B.go(2); await tur(); const ilk = cagri.at(-1);
  check('profil adımında canlı hesap başlar', ilk && !ilk.stop());
  const once = durdu; B.intro('new'); B.onAct('vehicle');
  check('"Kendi aracımla"ya geçince süren profil hesabı durdurulur', ilk.stop() && durdu > once);
  // araç formu
  const alan = (id) => body().querySelectorAll('input').find((x) => x.id === id), tank = alan('bf-l-tank'), n1 = next();
  tank.focus(); tank.value = '4000'; tank.olay('input');
  check('sayı değişince form ve düğme yerinde, odak alanda', alan('bf-l-tank') === tank && next() === n1 && document.activeElement === tank && B.veh.lander.tank === 4000);
  tank.value = '999999999'; tank.olay('input');
  check('sınır dışı sayı: uyarı izinli aralığı yazar, ilerleme kapalı', next().disabled && tank.getAttribute('aria-invalid') === 'true' && /100\.000/.test(tank.parentNode.querySelector('small').textContent));
  tank.value = ''; tank.olay('input'); check('boş alan geçersizdir', next().disabled);
  tank.value = '5000'; tank.olay('input'); check('düzeltilince uyarı kalkar', !next().disabled && tank.parentNode.querySelector('small').hidden);
  B.go(1); await tur();
  const bitir = async () => { for (let i = 0; i < 6; i++) { const c = cagri.at(-1); c.res({ D: D0(c.sel.site), path: null }); await tur(); await tur(); } };
  await bitir();
  check('iniş yerleri girilen araçla hesaplanır', cagri.at(-1).sel.lander.tank === 5000 && cagri.at(-1).sel.rocket === 'OZEL');
  sec('A11').click(); B.renderSummary = () => {}; B.go(2);
  check('görev bu araçla tasarlanır', tasarim.length === 1 && tasarim[0].lander.tank === 5000);
  B.onReady(D0('A11')); const k1 = B.key();
  B.go(0); const t2 = alan('bf-l-tank'); t2.value = '6000'; t2.olay('input'); B.go(1); await tur(); await bitir(); sec('A11').click(); B.go(2);
  check('araç değişip aynı yer seçilince eski özet gösterilmez, görev yeniden tasarlanır', B.key() !== k1 && tasarim.length === 2 && tasarim[1].lander.tank === 6000);
  B.redraw(); check('tasarım sürerken yenileme ikinci tasarım başlatmaz', tasarim.length === 2 && B.waiting);
  B.onFail('ağ'); body().querySelector('[data-act="yeniden"]').click(); check('tasarım hatasında "Yeniden dene" tasarımı yeniden başlatır', tasarim.length === 3);
  B.onReady(D0('A11'));
  // normal akışa dönüş
  B.intro('new'); check('adım adım akış kendi araç denemesinden etkilenmez', B.sel.rocket === 'GENEL' && !B.sel.lander && !B.sel.ozel && B.sel.vehicle === 'two' && B.sel.date === '2027-03-01');
  B.close(null); check('kapanınca kurulu görevin roketi yerinde (son tasarlanan)', customSpec() && customSpec().dry === tasarim[2].ozel.dry);
  // kendi roketiyle kurulu görevden açılış
  Object.assign(cur, { rocket: 'OZEL', ozel: customSpec(), lander: { dry: 2000, tank: 4000, T: 40, isp: 320 }, vehicle: 'one' });
  B.open('return'); check('kendi aracıyla görev kuruluyken de adım adım akış listedeki bir roketle başlar', ROCKET_IDS.includes(B.sel.rocket) && !B.sel.lander && B.sel.vehicle === 'two');
  const eski = customSpec().dry; B.onAct('vehicle'); const kuru = alan('bf-r-dry'); kuru.value = String(eski + 500); kuru.olay('input');
  B.close(null); check('formdaki deneme kapanınca süren görevin roketini değiştirmez', customSpec().dry === eski); setCustomRocket(null);
}

// ---------------------------------------------------------------- saptırma brifingi: geçici hata kalıcı değil
{
  const { DeflectBrief } = await import('../js/brifsaptirma.js');
  const say = { scan: 0, ic: 0, compute: 0 };
  const cas = [{ et: 9e8, dist: 200000, vinf: 10, b: 1e4 }];
  const dui = { target: { des: '99942', name: 'Apophis', i: 0, el: {} }, cas, caSel: 0, scanEt0: 8.4e8, scanned: false, scanSt: 'hata', busy: false, leads: [], leadId: null, mode: '',
    hypo: () => true, method: () => 'ion', mass: () => 4e10, setScenario() {}, setMethod() {}, pickLead() {}, prepareStep3() {}, readParams: () => ({ days: 365 }), requestPath: () => false, selectCa(k) { dui.caSel = k; },
    scan() { say.scan++; }, intercepts() { say.ic++; dui.mode = 'porkchop'; return true; }, compute() { say.compute++; } };
  const B = new DeflectBrief({ world: { cam: {} }, root: document.body, latest: () => ({ t: 0 }), dui, asts: { n: 1, index: new Map([['99942', 0]]), details: () => null, search: () => [], label: () => '', diam: () => 0, info: {} }, rockets: () => ['FH'], padOf: () => null });
  B.recommendFor = () => null; B.reasonsFor = () => [];
  B.open('new'); check('panelde hatada kalmış tarama brifingde "hata" sayılır', B.scan === 'err');
  B.go(1); check('geçiş adımına girilince tarama yeniden denenir', say.scan === 1 && B.scan === 'busy');
  dui.hook('error', 'efemeris indirilemedi'); const d1 = B.card.querySelector('[data-act="yeniden"]');
  check('tarama hatası düğmesiyle gösterilir, kendiliğinden döngüye girmez', say.scan === 1 && d1 && /indirilemedi/.test(B.card.textContent)); d1.click(); check('"Yeniden dene" taramayı yeniden başlatır', say.scan === 2);
  dui.scanned = true; B.scan = 'ok'; B.sel.method = 'kinetic'; B.go(3); check('fırlatma penceresi istenir', say.ic === 1);
  dui.hook('error', 'ağ'); check('pencere hatası gösterilir', B.card.querySelector('[data-act="yeniden"]') && say.ic === 1);
  B.go(2); check('adıma yeniden girilince pencere yeniden denenir', say.ic === 2);
  B.sel.method = 'ion'; B.go(4); check('hesap başlar', say.compute === 1);
  dui.hook('error', 'ağ'); check('hesap hatası kutuda', say.compute === 1 && /ağ/.test(B.card.textContent));
  B.go(3); B.go(4); check('aynı seçimle yeniden gelinince hesap yeniden denenir', say.compute === 2 && B.waiting);
  B.close(null);
}

// ---------------------------------------------------------------- çarpma brifingi: Sentry sonradan gelir
{
  const { ImpactBrief } = await import('../js/brifcarpma.js'), { ImpactUI } = await import('../js/impactui.js');
  let asts = null;
  const iu = { mode: 'ast', hook: null, topSats: () => null, topAsts: () => asts, render() {}, sats: {}, asts: {}, yokNeden: ImpactUI.prototype.yokNeden };
  const B = new ImpactBrief({ world: { cam: {} }, root: document.body, latest: () => ({ t: 0 }), iu, asts: { index: null } });
  B.recommendFor = () => null; B.reasonsFor = () => [];
  B.open('new'); B.go(1);
  const next = () => B.card.querySelector('[data-act="next"]');
  check('Sentry yokken söylenir, ilerleme kapalı', /Sentry verisi henüz/.test(B.card.textContent) && next().disabled);
  iu.asts.sentryHata = true; iu.hook('asts'); check('Sentry alınamayınca nedeni söylenir', /Sentry verisi alınamadı/.test(B.card.textContent) && next().disabled);
  const d = { des: '101955', ip: 5.7e-4, y0: 2178, y1: 2290, D: 0.49, ps: -1.4, vinf: 5 }; asts = { all: [d], list: [d] };
  iu.hook('asts'); check('Sentry gelince liste kendiliğinden dolar', B.card.querySelectorAll('.brief-opt').length === 1 && !next().disabled);
  B.close(null);
}

console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
