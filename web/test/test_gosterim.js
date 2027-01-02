// Fragman gösterimi, kalkış oynatıcısı ve video dışa aktarımının yarış durumları — cd web && node test/test_gosterim.js
//  Sahte sinema/sahne ile gerçek sınıflar: yüklenirken yenisi istenen gösterim, yüklenirken durdurulan kalkış, çift tıklama, askıda yükleme, ekran kartı kaybı
import fs from 'fs';
import { register } from 'node:module';
import { appSrc } from './appsrc.js';
register('./importmap_loader.mjs', import.meta.url);
const { sahteSayfa } = await import('./sahte_dom.js');
const { document } = sahteSayfa({ html: true });
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {} };

let fail = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek !== '' ? ' — ' + ek : ''}`); if (!ok) fail++; };
const app = appSrc();
const tur = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const elle = () => { const q = {}; q.p = new Promise((c, r) => { q.coz = c; q.kir = r; }); return q; };
const sure = (p, ms) => Promise.race([p.then((v) => ({ v }), (e) => ({ e })), tur(ms).then(() => ({ askida: true }))]);

// ---------------------------------------------------------------- gösterim sırası
{
  const { Gosterim } = await import('../js/gosterim.js');
  const C = { on: false, durdu: 0, stop() { this.on = false; this.durdu++; } }, gun = [], G = new Gosterim({ cinema: C, ac: () => gun.push('ac'), kapat: () => gun.push('kapat') });
  const a = elle(), b = elle(), ac = (q) => () => { C.on = true; return q.p; };
  const p1 = G.baslat(ac(a)), p2 = G.baslat(ac(b)); a.coz(false); const r1 = await p1; b.coz(true); const r2 = await p2;
  check('yüklenirken yeni gösterim istenir: eski çağrı yenisini kapatmaz', r1 === null && r2 === true && C.on && C.durdu === 1 && gun.join() === 'ac,ac', `${r1}, ${r2}, ${C.durdu} kapatma`);
  C.stop(); gun.length = 0; const r3 = await G.baslat(async () => false);
  check('başlayamayan gösterimin geçmiş kaydı geri alınır', r3 === false && gun.join() === 'ac,kapat');
  check('C kısayolu, masa ve ayrı pencere aynı yoldan başlatır', /k === 'c'\) \{ if \(!kayitta\(\)\) gosterim\(\(\) => playCine\(\)\); \}/.test(app) && !/pushLayer\('cine'\); playCine/.test(app));
  check('kendi geri almamızın popstate olayı bu arada başlayan kaydı durdurmaz', /const kendi = katmanlar\.geriAlinan, layer = katmanlar\.geriGeldi\(\);[\s\S]{0,260}if \(kendi\)[^\n]*\n\s*else if \(cinema\.on && layer !== 'cine'\) cinema\.stop\(\);/.test(app));
  const oe = app.slice(app.indexOf('async function openExport'), app.indexOf('function openPopOut'));
  check('dışa aktarma modülü masa kapanmadan yüklenir, inmezse söylenir', oe.indexOf("import('./exporter.js')") < oe.indexOf('desk.close()') && oe.indexOf("import('./exporter.js')") < oe.indexOf('cinema.stop()') && /catch \(e\) \{[\s\S]*desk\.say\(m\)/.test(oe));
}

// ---------------------------------------------------------------- paylaşılan kurgu, bağlantı adresi
{
  const P = await import('../js/producer.js'), parca = app.slice(app.indexOf('let sharedCut = null;'), app.indexOf('// sinematik "fragman" gösterimi')).replace(/^export /gm, '');
  const acilan = [], cinema = { start: (o) => { acilan.push(o.cut); } }, kendi = P.normalize({ title: 'KENDİ' });
  const F = new Function('decodeCut', 'loadCut', 'S', 'setWorkspace', 'setVehReady', 'cinema', 'kayitta', 'gosterici', 'matchMedia', parca + '; return { paylasilanKurgu, gecerliKurgu, playCine, playCut };')(
    P.decodeCut, () => kendi, { MODE: 'mission' }, () => {}, () => {}, cinema, () => false, { baslat: (f) => f() }, () => ({ matches: true }));
  F.paylasilanKurgu(P.encodeCut(P.normalize({ title: 'PAYLAŞILAN' }))); const gelen = F.gecerliKurgu(); F.playCut(gelen); F.playCine();
  check('paylaşılan kurgu masadan oynatılınca kaybolmaz: masa ve C yine onu açar', F.gecerliKurgu().title === 'PAYLAŞILAN' && acilan.length === 2 && acilan.every((k) => k && k.title === 'PAYLAŞILAN'), F.gecerliKurgu().title);
  F.paylasilanKurgu(null); F.playCut(kendi); F.playCine(); check('paylaşılan kurgu yokken oynatmak kayıtlı kurguyu değiştirmez', F.gecerliKurgu() === kendi && acilan.at(-1) === undefined);
  const { DeskShare } = await import('../js/producershare.js'), eskiYer = globalThis.location, eskiGez = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); let pano = '';
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async (t) => { pano = t; } } } });
  const paylas = async (adres, standalone) => { globalThis.location = new URL(adres); await Object.assign(new DeskShare(), { h: { standalone }, cut: gelen, say() {}, askSupport() {} }).share(); return new URL(pano); };
  const w = await paylas('https://ls19.test/sim/yapimci.html?ana=abc&lang=en', true), m = await paylas('https://ls19.test/sim/?lang=en&seek=5', false);
  globalThis.location = eskiYer; Object.defineProperty(globalThis, 'navigator', eskiGez);
  check('ayrı pencereden kopyalanan bağlantı filmi açar (düzenleyiciyi değil); dil korunur', w.href === m.href && w.pathname === '/sim/' && w.search === '?lang=en&cine=1' && P.decodeCut(new URLSearchParams(w.hash.slice(1)).get('kurgu')).title === 'PAYLAŞILAN', w.href.slice(0, 80));
}

// ---------------------------------------------------------------- fırlatma geçmişi: veritabanı inerken arama
{
  const { LaunchPanel } = await import('../js/launchpanel.js'), { El } = await import('./sahte_dom.js'), veri = elle(), eskiF = globalThis.fetch, kok = document.querySelector('#launchList');
  Object.defineProperty(El.prototype, 'isConnected', { configurable: true, get() { return kok.contains(this); } });
  globalThis.fetch = () => veri.p; const panel = new LaunchPanel({ launches: { cat: null }, sats: null, follow() {} }); panel.setView('gec');
  const kutu = kok.querySelector('input'); kutu.focus(); kutu.value = 'falc'; kutu.olay('input');
  veri.coz({ ok: true, json: async () => JSON.parse(fs.readFileSync(new URL('../data/launchdb.json', import.meta.url))) }); await tur(300); globalThis.fetch = eskiF;
  check('geçmiş aramasında yazarken veritabanı inince kutu ve odak yerinde kalır, süzgeçler eklenir', !!panel.db && kok.querySelector('input') === kutu && document.activeElement === kutu && kutu.value === 'falc' && panel.f.q === 'falc' && kok.querySelectorAll('select').length === 4 && panel.body.children.at(-1) === panel.list);
}

// ---------------------------------------------------------------- kalkış: yüklenirken durdurma
{
  const { AscentPlayer } = await import('../js/ascentplay.js'), E = { ...(await import('../js/engine.js')), earthIcrfToItrf: () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]], utcMsFromT: null };
  const D = JSON.parse(fs.readFileSync(new URL('../data/designs_default.json', import.meta.url))).profiles.APOLLO.design;
  const cagri = [], yuk = elle(); let olay = 0;
  const world = { cam: { mode: 'VEHICLE', auto: true, dist: 1, el: 0, az: 0 }, kalkis: { kur: (s) => { cagri.push(s ? 'kur' : 'kaldir'); return s && cagri.length === 1 ? yuk.p : Promise.resolve(); }, hava() {}, durum() {} } };
  const ins = { r: [6563, 0, 0], v: [0, 7.8, 0], t: D.LAUNCH.t_launch + 500 };
  const A = new AscentPlayer({ world, E, send() {}, getDesign: () => D, getIns: () => ins, getState: () => ({ t: 0 }), onEnd: () => { olay++; } });
  const p = A.start({ quiet: true }); await tur(); const d = A.stop(); yuk.coz(); const r = await p; await d;
  check('yüklenirken durdurulan kalkış başlamaz, sahne ve kamera geri döner', r === null && !A.active && !A.starting && cagri.join() === 'kur,kaldir' && world.cam.mode === 'VEHICLE' && olay === 0, `${r}, ${cagri.join()}`);
  const r2 = await A.start({ quiet: true }); check('ardından yeniden başlatılabilir', r2 === true && A.active); await A.stop();
}

// ---------------------------------------------------------------- fragman: kalkışı bekleme ve yeniden izleme
{
  const { Cinema } = await import('../js/cinema.js'), PR = await import('../js/producer.js');
  const mk = (A) => { const C = new Cinema({ world: { cam: {}, cine: {}, setCinematic: async () => {} }, send() {}, ui: { plan: [{ key: 'INS', t: 0 }] }, latest: () => ({ t: 0 }), play() {}, running: () => false, ascent: () => A, onStart() {}, onStop() {} });
    C.kur = function () { this.kuruldu = true; this.kurulus = A ? A.active : null; }; C.sok = () => {}; return C; };
  const A = { active: true, starting: null, durdu: 0, async stop() { this.durdu++; await tur(5); this.active = false; } }, C = mk(A);
  await C.start({ cut: PR.DEFAULT_CUT });
  check('düğmeyle açılmış kalkış film başlamadan kapanır', A.durdu === 1 && C.kurulus === false, `${A.durdu} durdurma`);
  const F = mk(null); await F.start({ cut: PR.normalize({ ...PR.DEFAULT_CUT, title: 'BİR' }), scale: 0.5 }); F.cut = PR.normalize({ ...PR.DEFAULT_CUT, title: 'İKİ' }); await F.restart();
  check('yeniden izleme, oynarken değiştirilen kurguyu ve ilk ölçeği kullanır', F.cut.title === 'İKİ' && F.opts0.scale === 0.5, F.cut.title);
  // yarıda kalan eski film: startAscent sözü geç gelirse yeni filme dokunmaz, durdurma yüklenen kalkışı da kapatır
  const B = { active: false, starting: {}, durdu: 0, stop() { this.durdu++; } }, G = mk(B); G.stopAscent(); check('film durunca yüklenmekte olan kalkış da durur', B.durdu === 1);
}

// ---------------------------------------------------------------- dışa aktarım: askıda yükleme, ekran kartı kaybı, yazı tipi
{
  const X = await import('../js/exporter.js'), PR = await import('../js/producer.js');
  globalThis.innerWidth = 1280; globalThis.innerHeight = 720;
  const kur = (o = {}) => { const kayit = [], H = { appEl: document.createElement('div'), resize() {}, send: (m) => kayit.push(m), step: async () => ({}), cinema: { on: false, state: 'boot', start: o.start || (() => { H.cinema.on = true; return new Promise(() => {}); }), stop() { H.cinema.on = false; } },
      world: { cine: {}, ctxLost: !!o.kayip, renderer: { domElement: { width: 640, height: 360 } } } };
    const Ex = new X.Exporter(H); Ex.hazirla = async (J) => { J.R = { w: 640, h: 360, cw: 640, ch: 360, level: 'high' }; J.cut = PR.DEFAULT_CUT; J.fps = 30; J.ovOk = false; }; return { H, Ex, kayit }; };
  const st = globalThis.setTimeout, { H, Ex, kayit } = kur(), p = Ex.run({}); await tur(20); Ex.cancel();
  const r = await Promise.race([p.then(() => 'bitti', (e) => e.code), new Promise((c) => st(() => c('askıda'), 800))]);
  check('fragmanın yüklenmesi askıdayken İptal hemen sonuç verir, sahne ve saat geri döner', r === 'cancel' && !Ex.busy && !H.cinema.on && globalThis.setTimeout === st && kayit.some((m) => m.cmd === 'clock' && m.manual === false), r);
  const k = kur({ start: async () => { k.H.cinema.on = true; k.H.cinema.state = 'run'; k.H.world.ctxLost = true; return true; } });
  const kr = await sure(k.Ex.run({}), 1500); check('kayıt sırasında ekran kartı kaybı kaydı hatayla bitirir', !!kr.e && kr.e.code === 'gpukayip', kr.e ? kr.e.code : JSON.stringify(kr)); globalThis.setTimeout = st;
  const { VirtualClock } = await import('../js/vclock.js'), eski = document.fonts; document.fonts = { load: () => new Promise(() => {}) };
  const V = new VirtualClock(globalThis); V.install(); const g = Object.keys(PR.FONTS).find((q) => PR.FONTS[q].g); let geldi = false; PR.loadFonts([g]).then(() => { geldi = true; });
  await new Promise((c) => st(c, 1700)); V.uninstall(); document.fonts = eski; check('sanal saat kuruluyken askıda kalan yazı tipi 1,5 saniyede bırakılır', geldi);
}

// ---------------------------------------------------------------- dışa aktarım paneli: çift tıklama; sürgü
{
  const { ExportPanel } = await import('../js/exportui.js'), EX = await import('../js/exporter.js');
  const sec = elle(); let secici = 0, kayit = 0; globalThis.window.showSaveFilePicker = () => { secici++; return secici === 1 ? sec.p : Promise.reject(new Error('zaten açık')); };
  const panel = new ExportPanel({ EX, planned: () => true, estimate: () => 60, exporter: { probe: async () => null, run: () => { kayit++; return new Promise(() => {}); }, cancel() {} } });
  panel.open({ title: 'x' }); await tur(5); panel.start(); panel.start(); await tur(5); sec.coz({ ad: 'dosya' }); await tur(5);
  check('dosya seçici açıkken ikinci tıklama ikinci kayıt başlatmaz', secici === 1 && kayit === 1 && panel.running, `${secici} seçici, ${kayit} kayıt`);
  const { ProducerDesk } = await import('../js/producerui.js'); let v = 1, muhur = 0;
  const w = ProducerDesk.prototype.slider.call({ duzenle: (f) => f(), hist: { seal: () => { muhur++; } } }, 'Başlık boyutu', [0.6, 1.6, 0.01], () => v, (x) => { v = x; }, (x) => '×' + x), r = w.querySelector('input') || w.children.find((e) => e.type === 'range');
  r.value = '1.3'; r.oninput(); r.value = '1'; r.oninput(); if (r.onpointerup) r.onpointerup(); v = 1.4; w.sync();
  check('sürgü başladığı yerde bırakılınca da modele uyar ve geri alma adımı kapanır', r.value === '1.4' && muhur === 1, `${r.value}, ${muhur}`);
}
console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
