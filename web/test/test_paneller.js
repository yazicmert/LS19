// Yan panellerin arayüz mantığı, sahte sayfada (Node 20+): cd web && node test/test_paneller.js
//  uiutil (liste, arama kutusu) · takip ve konum · uydu ve asteroit araması · çarpma riski · Lagrange deneyi · roket kartı · yük izleme · baslat.command
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { register } from 'node:module';
import { El, sahteSayfa } from './sahte_dom.js';
register('./importmap_loader.mjs', import.meta.url);

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const { $, liste, document } = sahteSayfa(), { localStorage } = globalThis;
const pencere = new El(); globalThis.addEventListener = (t, f) => pencere.addEventListener(t, f);
let WS = [];
globalThis.Worker = class { constructor(u) { this.u = String(u); this.gelen = []; WS.push(this); } postMessage(m) { this.gelen.push(m); } terminate() { this.olu = true; } };
globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => null });
const THREE = await import('three');
const { listeKur, aramaKutusu } = await import('../js/uiutil.js');

// ---------------------------------------------------------------- ortak liste ve arama kutusu
{
  const ul = new El('ul'); let sec = [];
  const kur = (on) => listeKur(ul, ['a', 'b', 'c'].map((k) => ({ li: Object.assign(new El('li'), { textContent: k }), on: k === on, sec: () => { sec.push(k); kur(k); } })).concat({ li: new El('li') }));
  kur(null); const li = () => ul.children;
  check('liste: tek sekme durağı, seçilemeyen satır atlanır', li()[0].tabIndex === 0 && li()[1].tabIndex === -1 && li()[3].getAttribute('aria-disabled') === 'true');
  li()[0].focus(); li()[0].olay('keydown', { key: 'ArrowDown' }); check('liste: ↓ sonraki satıra geçer', document.activeElement === li()[1]);
  li()[1].olay('keydown', { key: 'End' }); check('liste: End son seçilebilir satır', document.activeElement === li()[2]);
  li()[2].olay('keydown', { key: 'Enter' }); check('liste: Enter seçer, yeniden kurulunca odak seçili satırda kalır', sec.join() === 'c' && document.activeElement === li()[2] && li()[2].getAttribute('aria-selected') === 'true');
  const inp = new El('input'), ul2 = new El('ul'), al = [];
  aramaKutusu(inp, ul2, (q) => listeKur(ul2, [{ li: new El('li'), sec: () => al.push(q) }]), 30);
  inp.value = 'H'; inp.olay('input'); await bekle(50); inp.value = 'HST'; inp.olay('input'); inp.olay('keydown', { key: 'Enter' });
  check('arama: Enter önceki aramanın değil yazılanın sonucunu seçer', al.join() === 'HST');
}

// ---------------------------------------------------------------- tuval girdisi: üç parmaktan ikiye, uydu kartı NORAD numarasına bağlı
{
  const { attachCanvasInput } = await import('../js/canvasinput.js'), { S } = await import('../js/appstate.js');
  const cv = new El('canvas'); cv.setPointerCapture = () => {}; let kart = null;
  let secim = null;
  const cam = { mode: 'EARTH', dist: 40000, az: 0, el: 0 }, ctx = { yerSecildi: (x, y) => { if (!secim) return false; secim.push([x, y]); return true; }, world: { cam, camera: {}, eye: [0, 0, 0], pickPlanet: () => null }, curT: () => 0, followSat() {}, lookAtSat() {}, ui: { showPick: (k) => { kart = k; }, hidePick() {} } };
  attachCanvasInput(cv, ctx);
  const p = (t, id, x, y = 0) => cv.olay(t, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch' });
  p('pointerdown', 1, 0); p('pointerdown', 2, 100); p('pointerdown', 3, 1000); p('pointerup', 1, 0); p('pointermove', 2, 101);
  check('üç parmaktan biri kalkınca yakınlık sıçramaz', Math.abs(cam.dist / 40000 - 1) < 0.01, `${cam.dist.toFixed(0)}`);
  p('pointermove', 3, 551); check('kalan iki parmak yakınlaştırmayı sürdürür', Math.abs(cam.dist / 80000 - 1) < 0.03, `${cam.dist.toFixed(0)}`);
  p('pointerup', 2, 101); p('pointerup', 3, 551);
  const E = await import('../js/engine.js'), saglayici = E.getProvider(); E.setProvider({ ttMinusUtc: () => 69.184 });
  const eski = { MODE: S.MODE, sats: S.sats, asts: S.asts, tracker: S.tracker };
  let ids = [100, 200]; const secilen = [];
  S.MODE = 'sky'; S.asts = null; S.tracker = { has: () => false, state: () => null, passes: [] };
  S.sats = { get ids() { return ids; }, names: ['A', 'B'], pick: () => ({ kind: 'sat', i: 1, d2: 0 }), modelOf: () => null, indexOf: (id) => ids.indexOf(id), satDetails: (i) => ({ id: ids[i] }), select: (i) => secilen.push(ids[i]), familySizeM: () => 1 };
  cv.getBoundingClientRect = () => ({ left: 0, top: 10, width: 100, height: 100 }); secim = []; kart = null;
  p('pointerdown', 1, 5, 30); p('pointerup', 1, 5, 30); p('pointerdown', 1, 5, 30); p('pointermove', 1, 60, 30); p('pointerup', 1, 60, 30);
  check('gözlemci için yer seçilirken dokunuş yere gider, uydu kartı açılmaz; sürükleme seçim sayılmaz', JSON.stringify(secim) === '[[5,20]]' && kart === null, JSON.stringify(secim)); secim = null;
  p('pointerdown', 1, 5); p('pointerup', 1, 5);
  ids = [50, 100, 200]; check('uydu kartı: katalog yenilenip sıra kayınca aynı uyduyu gösterir', kart.refresh(0).id === 200);
  kart.actions.find((a) => a.label === 'Yörüngesini göster').fn(); check('uydu kartı: yörünge düğmesi aynı uyduyu seçer', secilen.join() === '200');
  ids = [50, 100]; check('uydu listeden çıkınca kart kapanır', kart.refresh(0) === null);
  Object.assign(S, eski); E.setProvider(saglayici);
}

// ---------------------------------------------------------------- geçmiş yörünge verisi: eksik dosya yeniden denenir
{
  const H = await import('../js/decayhist.js'), f0 = globalThis.fetch, saat = Date.now; let an = 1e12, istek = [], acik = false;
  Date.now = () => an; globalThis.fetch = async (u) => { istek.push(String(u).split('/').pop()); return { ok: acik, json: async () => ({ sats: {} }) }; };
  await H.loadHist(); check('geçmiş inmeyince eksik bildirilir', H.histData() === null && H.histEksik().gecmis && istek.length === 2);
  await H.loadHist(); check('bir dakika dolmadan yeniden istenmez', istek.length === 2);
  an += 61e3; acik = true; const v = H.dataVersion(); istek = []; await H.loadHist();
  check('sonra yeniden denenir, gelen dosya sürümü artırır', istek.length === 2 && !H.histEksik().gecmis && H.dataVersion() > v);
  an += 61e3; istek = []; await H.loadHist(); check('yalnız eksik dosya istenir', istek.every((x) => x === 'f107.json'));
  Date.now = saat; globalThis.fetch = f0;
}

// ---------------------------------------------------------------- takip listesi ve konum
const iss = { OBJECT_NAME: 'ISS (ZARYA)', OBJECT_ID: '1998-067A', NORAD_CAT_ID: 25544, EPOCH: new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 23), MEAN_MOTION: 15.5, ECCENTRICITY: 0.0005, INCLINATION: 51.63, RA_OF_ASC_NODE: 100, ARG_OF_PERICENTER: 60, MEAN_ANOMALY: 300, BSTAR: 1.5e-4, MEAN_MOTION_DOT: 1e-4, MEAN_MOTION_DDOT: 0, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U', ELEMENT_SET_NO: 999, REV_AT_EPOCH: 1 };
{
  const { Tracker, takipOku, gozlemciOku, TAKIP_MAX } = await import('../js/tracker.js'), { SkyUI, SkyClock } = await import('../js/skyui.js');
  const S = await import('../lib/satellite.esm.js');
  check('saklanan liste: bozuk biçim null, yinelenen ve geçersiz numara atılır', takipOku({}) === null && takipOku(5) === null && takipOku(['25544', 25544, -1, 1.5, 20580]).join() === '25544,20580');
  check('gözlemci: boş ya da aralık dışı değer geçersiz, 0–360 boylam çevrilir', !gozlemciOku({ name: 'a' }) && !gozlemciOku({ lat: '', lon: 5 }) && !gozlemciOku({ lat: 123, lon: 5 }) && !gozlemciOku({ lat: 5, lon: 999 }) && gozlemciOku({ lat: 5, lon: 350 }).lon === -10);
  localStorage.setItem('ls19.watch.v1', '{}'); localStorage.setItem('ls19.observer.v1', '{"name":"a"}');
  const sats = { n: 1, ids: [25544], names: ['ISS (ZARYA)'], byId: null, satrec: (id) => (sats.byId && +id === 25544 ? S.json2satrec(iss) : null), recordOf: (id) => (+id === 25544 ? iss : null), search: () => [0], yasMs: () => null };
  const sahne = new THREE.Scene(), T = new Tracker(sahne, new El(), sats); check('bozuk depo kurucuyu düşürmez', T.watch.length === 3 && Number.isFinite(T.observer.lat));
  const ui = new SkyUI({ clock: new SkyClock(), tracker: T, sats, asts: { n: 0 }, setSkyCam() {}, lookAt() {}, follow() {} });
  for (const id of [1, 2, 3, 4, 5].map((x) => 100 + x)) T.add(id);
  const renk = new Map(T.watch.map((id) => [id, T.colorOf(id)])); T.remove(25544);
  check('takipten çıkarınca kalanların rengi değişmez, ilk 8 uydunun rengi ayrıdır', T.watch.every((id) => T.colorOf(id) === renk.get(id)) && new Set(renk.values()).size === renk.size);
  for (let k = 0; T.watch.length < TAKIP_MAX; k++) T.add(1000 + k);
  let ileti = ''; T.onToast = (m) => { ileti = m; }; const dolu = T.add(9999);
  check('sınırda ekleme reddedilir ve söylenir; kaydedilen liste yeniden aynen okunur', dolu === false && /dolu/.test(ileti) && new Tracker(sahne, new El(), sats).watch.length === TAKIP_MAX);
  // liste katalogdan önce kurulur; katalog gelince (geçişler çizilirken liste yeniden kurulmaz) ad saniyelik yenilemeyle yerleşir
  const kayit = sats.recordOf; sats.recordOf = () => null; check('katalog gelmeden de istasyon adıyla yazılır', T.name(25544) === 'ISS (ZARYA)' && T.name(101) === 'NORAD 101'); T.watch = [101]; ui.renderWatch(); const satir = $('#watchList').children[0], adi = () => satir.querySelector('.wname').textContent, once = adi();
  sats.recordOf = () => ({ OBJECT_NAME: 'DENEME 1' }); liste.set('#watchList .witem', [satir]); ui.renderWatchValues(Date.now()); check('takip satırının adı katalog gelince yerleşir', once === 'NORAD 101' && adi() === 'DENEME 1'); liste.delete('#watchList .witem'); sats.recordOf = kayit; T.watch = [25544];
  { T.watch = [25544]; T.passes = []; const d0 = ui.gecisDurumu(); sats.hata = true; sats.aramaNotu = () => 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.'; const d1 = ui.gecisDurumu(); ui.renderPasses(); check('uydu verisi alınamayınca geçiş kartı beklemede kalmaz', d0 === 'veri' && d1 === 'verihata' && /alınamadı/.test($('#passList').textContent), [d0, d1].join()); sats.hata = false; }
  // konum formu: enlem değişince başlayan geçiş hesabı biterken boylam yazılıyor
  sats.byId = new Map(); T.watch = [25544]; T.renkVer(25544); ui.render();
  $('#obsLat').value = '39.9334'; $('#obsLon').value = '29'; $('#obsH').value = '900'; $('#obsLat').olay('change');
  check('özel konum alanlardan okunur', T.observer.lat === 39.9334 && T.observer.lon === 29);
  // Güneş, Ay, gezegenler: burada hepsi ekvatorda, Greenwich'in üstünde (29° D'den batıda); olay anı bir kez hesaplanır
  { const an0 = Date.now(), kac = { n: 0 }; ui.gokAni = () => ({ M: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], konum: () => () => { kac.n++; return [1e6, 0, 0]; } }); $('#gokList').open = true; ui.renderGok(an0); const n1 = kac.n; ui.renderGok(an0 + 1000);
    const g = ui.gok[1]; check('ufkun üstündekiler listesi: yön ve batış saati, olay anı yeniden aranmaz', ui.gok.length === 7 && /^4\d° GB · batış \d\d:\d\d$/.test(g.m) && !g.b.disabled && kac.n - n1 === 7 && /^Ufkun üstünde: Güneş, Ay, Merkür/.test($('#gokList').querySelector('summary').textContent)); $('#gokList').open = false; }
  T.computePasses(true); $('#obsLon').value = '32.85'; for (let k = 0; T.passBusy && k < 400; k++) await bekle(10);
  check('geçiş hesabı bitince yazılmakta olan boylam ezilmez', !T.passBusy && $('#obsLon').value === '32.85');
  $('#obsLat').value = ''; $('#obsLat').olay('change');
  check('boş enlem 0° sayılmaz: eski konum kalır, neden yazılır', T.observer.lat === 39.9334 && /Enlem/.test($('#obsInfo').textContent) && $('#obsLat').getAttribute('aria-invalid') === 'true');
  $('#obsLat').value = '40'; $('#obsLat').olay('change');
  $('#liveBadge').append(new El('span'));
  const ust = () => { ui.hud(0, Date.now()); return $('#skyNext').textContent; };
  T.watch = []; T.passes = []; check('liste boşken üst kart "hesaplanıyor" demez', /takip listesi boş/.test(ust()));
  T.watch = [25544]; T.passBusy = false; T.passT = Date.now(); check('hesap bitip geçiş yoksa üst kart bunu söyler', /geçiş yok/.test(ust()) && !/hesaplanıyor/.test(ust()));
  // aynı geçiş, liste yeniden hesaplansa da bir kez bildirilir; ileti görünür olduğu andaki yönü söyler (doğuş yönünü değil)
  const gc = (id, ms) => ({ id, name: 'X', rise: { ms, az: 270 }, max: { ms, az: 0, el: 40 }, set: { ms: ms + 6e5, az: 90 }, visible: true, visFrom: ms + 1e5, visTo: ms + 3e5, visAz: 180 }), bil = []; T.onToast = (m) => bil.push(m);
  const yak = Date.now() + 2e5; T.fire(gc(25544, yak)); T.fire(gc(25544, yak + 3000)); check('aynı geçiş iki kez bildirilmez', bil.length === 1 && /yön G:/.test(bil[0]) && /Saat \d\d:\d\d \(\S+\)/.test(bil[0]) && !/'de/.test(bil[0])); T.fire(gc(25544, yak + 5.6e6)); T.fire(gc(20580, yak)); check('sonraki geçiş ve başka uydu bildirilir', bil.length === 3);
  // uyku: geç çalışan zamanlayıcı başlamış ya da bitmiş geçişi bildirmez; başlamamışsa gerçek kalan süre yazılır
  { const n = bil.length; T.fire(gc(101, Date.now() - 3 * 3600e3)); T.fire(gc(102, Date.now() - 1.2e5)); check('uykudan dönünce bayat geçiş bildirilmez', bil.length === n); T.fire(gc(103, Date.now() + 2e4)); check('geç kalan bildirim kalan süreyi söyler', /geçişi 2 dk sonra/.test(bil[n]), bil[n]); }
  // doğuşu bilinmeyen geçiş: uydurma saat ve süre yazılmaz
  { const n = Date.now(), p = { ...gc(25544, n - 864e5), name: 'Y', onceden: true, visible: false, kind: 'gündüz', set: { ms: n + 36e5, az: 90 }, duration: 9e4, path: [], max: { ms: n, az: 0, el: 40, range: 1 } }; T.passes = [p]; ui.visOnly = false; ui.selPass = { id: 25544, ms: p.set.ms }; globalThis.ResizeObserver ||= class { observe() {} }; ui.renderPasses(); const m = $('#passList').textContent;
    check('önceden beri gökte olan: açıkça yazılır, süre yok', /önceden beri gökte · batış/.test(m) && /Doğuşönceden beri gökte/.test(m) && !/Süre/.test(m), m);
    // klavye: satır açılıp kapanınca ve yer izi düğmesinde odak aynı düğmede kalır; satır gidince sıradakine geçer
    const odak = () => document.activeElement, pl = $('#passList'), wl = $('#watchList'); let b = pl.querySelectorAll('button')[0]; b.focus(); b.olay('click'); check('geçiş satırında odak korunur', pl.contains(odak()) && odak() !== b && odak() === pl.querySelectorAll('button')[0]);
    T.watch = [25544, 101, 102]; ui.renderWatch(); b = wl.children[1].querySelectorAll('button')[3]; b.focus(); b.olay('click'); check('yer izi düğmesinde odak korunur', odak() === wl.children[1].querySelectorAll('button')[3] && odak() !== b);
    b = wl.children[1].querySelectorAll('button')[0]; b.focus(); b.olay('click'); check('çıkarılan uydunun yerine gelen satır odaklanır', T.watch.join() === '25544,102' && odak() === wl.children[1].querySelectorAll('button')[0]); document.body.focus(); T.passes = []; T.watch = [25544]; ui.selPass = null; ui.visOnly = true; }
  // uçakta konum: yer alınır, sınırı aşan yükseklik kullanılmaz ve söylenir
  { const n0 = Object.getOwnPropertyDescriptor(globalThis, 'navigator'); Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: { getCurrentPosition: (f) => f({ coords: { latitude: 48.1, longitude: 11.5, altitude: 10700 } }) } } });
    $('#toasts').replaceChildren(); $('#obsGeo').olay('click'); check('9000 m üstünde konum alınır, neden yazılır', T.observer.lat === 48.1 && T.observer.h === 0 && T.hYok && /10\.700 m.*9\.000 m/.test($('#toasts').textContent), $('#toasts').textContent); if (n0) Object.defineProperty(globalThis, 'navigator', n0); else delete globalThis.navigator; }
  // görünür geçiş uydu gölgeye girince biter, batınca değil
  { const n = Date.now(), p = { ...gc(25544, n - 4e5), set: { ms: n + 2e5, az: 90 } }; T.passes = [p]; const a = T.nextPass(true), b = T.nextPass(false); T.passes = [{ ...p, visTo: n + 6e4 }];
    check('üst kart: görünürlük bitince (gölge) "ŞİMDİ" denmez; sürerken bitişi yazılır', a === null && b === p && T.nextPass(true) && /ŞİMDİ görünür · bitiş \d\d:\d\d \(\S+\)/.test(ust())); T.passes = []; }
  // saatler konumun diliminde ve dilimin adıyla; dilimi bilinmeyen konumda cihazınki
  { const G = await import('../js/gecissaati.js'), { CITIES } = await import('../js/tracker.js'), ms = Date.parse('2026-12-24T22:30:00Z'), ist = CITIES[0], ny = { tz: 'America/New_York', name: 'NY' };
    check('geçiş saati konumun diliminde', G.saat(ms, ist) === '01:30' && G.saat(ms, ny) === '17:30' && G.dilimAdi(ist, ms) === 'İstanbul saati (GMT+3)' && G.fark(ms, ny) === 'GMT−5' && G.dilimAdi({ name: 'Özel konum' }, ms).startsWith('cihazının saati: '));
    check('bugün/yarın da o dilimde', G.gun(ms, ist, ms - 2 * 3600e3) === 'Yarın' && G.gun(ms, ny, ms - 2 * 3600e3) === 'Bugün');
    check('eski kayıtta dilim yerleşik kentten tamamlanır, başka yerde ya da bozuksa boş kalır', gozlemciOku({ name: 'İstanbul', lat: 41.0082, lon: 28.9784 }).tz === 'Europe/Istanbul' && !gozlemciOku({ name: 'İstanbul', lat: 10, lon: 20 }).tz && !gozlemciOku({ name: 'x', lat: 1, lon: 2, tz: 'Yok/Yer' }).tz);
    check('JPL tarihleri arayüz biçiminde', G.jplTarih('2027-Dec-29 14:23') === '29 Ara 2027 14:23' && G.jplTarih('2004-Jun-19') === '19 Haz 2004' && G.jplTarih('?') === '?', G.jplTarih('2027-Dec-29 14:23')); }
  // gökyüzü çiziminde saat etiketleri birbirine binmez, çizimin dışına taşmaz
  { const { etiketYerlestir } = await import('../js/skyui.js'); let kotu = 0, s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 500; k++) { const a = r() * 6.28, b = a + 0.4 + r() * 2.7, n = (q, R) => ({ x: 118 + R * Math.cos(q), y: 118 + R * Math.sin(q) }), L = etiketYerlestir([{ ...n((a + b) / 2, r() * 90), w: 82 }, { ...n(a, 100), w: 50 }, { ...n(b, 100), w: 50 }], 236, 236);
      if (L.some((e) => e.lx < 0 || e.lx + e.w > 236 || e.ly < 9 || e.ly > 236) || L.some((e, i) => L.slice(i + 1).some((f) => e.lx < f.lx + f.w && f.lx < e.lx + e.w && Math.abs(e.ly - f.ly) < 11))) kotu++; }
    check('gökyüzü çizimi: etiketler çizimin içinde ve ayrık (500 rastgele geçiş)', kotu === 0, `${kotu} kötü`); }
  // yer izi: geçmiş ve gelecek parçalar uydunun altında birleşir; işaret uydu noktasıyla (temeToIcrf) aynı yerdedir; yörünge verisi yenilenince iz de yenilenir
  const E = await import('../js/engine.js'), PS = await import('../js/passes.js'), EO = await import('../js/earth.js'); EO.loadEarthOrientation(JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url))));
  E.setProvider({ ttMinusUtc: EO.ttMinusUtc, earthIcrfToItrf: (t) => EO.icrfToItrfFast(E.jdTdb(t)) }); const kam = new THREE.PerspectiveCamera(), tuval = { clientWidth: 800, clientHeight: 600 };
  let kay = S.json2satrec(iss); sats.satrec = (id) => (+id === 25544 ? kay : null); T.trackOn = new Set([25544]); T.watch = [25544]; const goz = [20000, 1000, 500], n3 = (v) => Math.hypot(...v);
  const bak = (t) => { T.update(t, goz, kam, tuval, true, false); const it = T.items.get(25544), nk = (l, k) => new THREE.Vector3().fromBufferAttribute(l.geometry.attributes.position, k).applyQuaternion(l.quaternion).add(l.position).toArray().map((x, j) => x + goz[j]);
    const alt = E.mtv(E.earthIcrfToItrf(t), PS.izNoktasi(PS.stateAt(kay, E.utcMsFromT(t)).ecf)), p = E.mv(EO.temeToIcrf(E.jdTdb(t)), PS.propagate(kay, E.utcMsFromT(t)).p), g = it.trackPast.geometry.drawRange.count;
    return { it, uc: Math.max(n3(nk(it.trackPast, g - 1).map((x, j) => x - alt[j])), n3(nk(it.track, 0).map((x, j) => x - alt[j]))), isaret: n3(it.sprite.position.toArray().map((x, j) => x + goz[j] - p[j])), g, f: it.track.geometry.drawRange.count, foot: it.foot.visible }; };
  const t0 = E.tFromUtcMs(Date.now()), a = bak(t0), iz0 = a.it.iz, b = bak(t0 + 60);
  check('yer izi uydunun altında birleşir (60 s sonra da), işaret uydu noktasında', a.uc < 0.01 && b.uc < 0.01 && a.isaret < 1e-3 && b.isaret < 1e-3 && a.foot && a.g > 10 && a.f > 10 && a.it.iz === b.it.iz);
  kay = S.json2satrec({ ...iss, MEAN_ANOMALY: 10 }); check('yörünge verisi yenilenince yer izi yeniden hesaplanır', bak(t0 + 60).it.iz !== iz0);
}

// ---------------------------------------------------------------- uydu katmanı: seçim, arama, yükleme sırası
{
  const { SatLayer } = await import('../js/satlayer.js'), { gpKayit, gpListe } = await import('../js/gpdata.js');
  check('GP kaydı: adsız kayda ad verilir, bozuk kayıt atılır', gpKayit({ ...iss, OBJECT_NAME: undefined }).OBJECT_NAME === 'NORAD 25544' && !gpKayit({ ...iss, MEAN_MOTION: 'x' }) && !gpKayit({ ...iss, EPOCH: null }) && !gpKayit(null) && !gpKayit({ ...iss, RA_OF_ASC_NODE: null }) && gpListe([null, iss]).length === 1);
  // gerçek uydu iş parçacığı kodu (sats.js) aynı süreçte; 'kur' iletileri bekletilir, ver() ile işlenir: yükleme sırası denetlenebilsin
  let hedef = null; globalThis.self = globalThis; globalThis.onmessage = null; globalThis.postMessage = (m) => hedef(structuredClone(m)); await import('../js/sats.js'); const isci = globalThis.onmessage;
  const L = new SatLayer(new THREE.Scene(), new El(), null), w = L.worker, sat = (id, ad) => ({ ...iss, NORAD_CAT_ID: id, OBJECT_NAME: ad }), kurlar = [];
  hedef = (m) => w.onmessage({ data: m }); w.postMessage = (m) => { m = structuredClone(m); if (m.cmd === 'kur') kurlar.push(m); else isci({ data: m }); };
  const son = () => kurlar[kurlar.length - 1], ver = (m) => isci({ data: m });
  const A = sat(11, 'ISS DEB'), B = sat(12, 'IRIDIUM 7'), C = sat(13, 'ışık-1'), yukle = async (o) => { L.setGp(await L.oku({ txt: JSON.stringify(o) })); };
  await yukle([A, B, C]); ver(son()); L.select(1);
  await yukle([B, C]); check('yeni liste kurulurken seçim durur', L.selId === 12); ver(son());
  check('sıralar kayınca seçim aynı uyduda kalır', L.selId === 12 && L.ids[L.sel] === 12 && L.selLabel.textContent === 'IRIDIUM 7');
  await yukle([A, C]); L.select(1); ver(son()); check('yükleme sürerken yapılan seçim korunur', L.selId === 13 && +L.ids[L.sel] === 13);
  await yukle([A]); ver(son()); check('listeden çıkan uydunun seçimi kalkar', L.sel === -1 && L.selId === null);
  await yukle([A, B, C]); ver(son()); const ad = (q) => L.search(q).map((i) => L.names[i]).join();
  check('uydu araması büyük/küçük ve I/İ/ı ayrımı yapmaz', ad('iss') === 'ISS DEB' && ad('İRİDİUM') === 'IRIDIUM 7' && ad('ISIK') === 'ışık-1' && ad('12') === 'IRIDIUM 7');
  await yukle([sat(25544, 'ISS (ZARYA)'), sat(44714, 'STARLINK-1008')]); ver(son()); check('uydu araması sözcük sözcüktür: ayraç ve tire gerekmez', ad('iss zarya') === 'ISS (ZARYA)' && ad('ISS (ZARYA)') === 'ISS (ZARYA)' && ad('starlink 1008') === 'STARLINK-1008' && ad('starlink zarya') === '');
  // kart, takip listesiyle aynı irtifa ve yer noktasını söyler (WGS-84); tam numara, adında o rakamlar geçenlerden önce gelir; bilinen ad katalog adını bulur
  await yukle([...Array.from({ length: 14 }, (_, k) => sat(200 + k, 'DEB 20580-' + k)), sat(20580, 'HST')]); ver(son());
  const PS = await import('../js/passes.js'), E = await import('../js/engine.js'), t0 = E.tFromUtcMs(Date.now()), i = L.indexOf(20580), det = L.satDetails(i, t0), st = PS.stateAt(L.satrec(20580), E.utcMsFromT(t0)); L.select(i); const sec = L.selInfo(t0);
  check('uydu kartı ile takip listesi aynı irtifa ve yer noktasını verir', det.alt === st.alt && det.lat === st.lat && det.lon === st.lon && sec.alt === st.alt && Math.abs(st.lat) <= 90); L.select(-1);
  check('tam NORAD numarası ve bilinen ad ilk sırada', L.search('20580')[0] === i && L.search('hubble')[0] === i && L.search('20580').length === 12);
  const { familyOf } = await import('../js/uydu3b/tur.js'), aile = (x) => familyOf(sat(1, x)); check('Starlink kuşakları: 11xxx (telefona doğrudan) ve 30000 sonrası v2 mini', aile('STARLINK-1008') === 'starlink_v1' && aile('STARLINK-11072 [DTC]') === 'starlink_v2' && aile('STARLINK-32000') === 'starlink_v2'); check('YAM küçük uydudur, YAMAL (yer eşzamanlı haberleşme) değildir', aile('YAM-2') === 'microsat' && aile('YAMAL 402') !== 'microsat');
  // tek uydu ekleme, yoldaki eski yüklemenin yanıtıyla bitmez
  await yukle([A, B]); const eski = son(); globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => [sat(77, 'YENI')] });
  let bitti = false; const p = L.addByNorad(77).then(() => { bitti = true; }); await bekle(20); ver(eski); await bekle(5);
  const erken = bitti; ver(son()); await p; check('addByNorad kendi yüklemesini bekler', !erken && L.indexOf(77) >= 0);
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => null });
}

// ---------------------------------------------------------------- asteroit araması, çarpma riski
{
  const { AsteroidLayer } = await import('../js/asteroids.js'), { AstUI } = await import('../js/astui.js'), { ImpactUI } = await import('../js/impactui.js');
  const A = new AsteroidLayer(new THREE.Scene(), new El()), kat = (L) => ({ t: 1, n: L.length, cols: Object.fromEntries([['des', L.map((x) => x[0])], ['name', L.map((x) => x[1])], ...['cls'].map((k) => [k, L.map(() => 'APO')]), ...[['pha', 0], ['H', 20], ['D', 0.3], ['alb', 0.2], ['ep', 61000], ['a', 1.2], ['e', 0.2], ['i', 5], ['om', 1], ['w', 1], ['ma', 1], ['moid', 0.01]].map(([k, v]) => [k, L.map(() => v)])]) });
  const L1 = [['25143', 'Itokawa'], ['99942', 'Apophis'], ['243', 'Ida'], ['1981', 'Midas'], ['2010 RF12', null]];
  const AV = new (await import('../js/astveri.js')).AstVeri(), yukle = (L) => { AV.sets.neo = kat(L); A.kur(AV.birlestir()); };                // iş parçacığı kodu aynı süreçte
  A.soru.sor = (m) => (m.cmd === 'epok' ? AV.epokOku(m) : AV.oku(m));
  yukle(L1); const ad = (q) => A.search(q).map((i) => A.C.des[i]).join();
  check('asteroit araması I/i ayrımı yapmaz', ad('itokawa') === '25143' && ad('APOPHIS') === '99942' && ad('ıtokawa') === '25143');
  check('asteroit araması: tam ad önce, içinde geçen sonra; tam tanımlayıcı bulunur', ad('ida') === '243,1981' && ad('2010 rf12') === '2010 RF12' && ad('') === '');
  check('asteroit araması: sitenin yazdığı adla bulunur', ['243 Ida', '(243) Ida', '243 Ida (1884 SB)', '243 id'].every((q) => ad(q) === '243') && A.C.des.every((_, i) => A.search(A.label(i))[0] === i) && ad('(2010 RF12)') === '2010 RF12' && ad('243 midas') === '', ad('243 Ida'));
  // epok dosyası inmezse yeniden istenir
  let istek = 0; globalThis.fetch = async (u) => { if (/neo_epok/.test(u)) istek++; return { ok: false, status: 503, json: async () => null }; };
  A.epokAl(); await bekle(5); clearTimeout(A.epokT); A.epokAl(); await bekle(5); clearTimeout(A.epokT); check('taşınmış NEO öğeleri inmezse yeniden istenir', istek === 2 && A.epokAra === 120e3);
  { // yakın küme inmez, ana kuşak iner: sahte sıfır yok, eksik küme adıyla söylenir; arama eksikliğini söyler
    const B = new AsteroidLayer(new THREE.Scene(), new El()), BV = new (await import('../js/astveri.js')).AstVeri(), uyari = console.warn; console.warn = () => {};
    B.soru.sor = async (m) => { if (m.set === 'neo') throw new Error('JPL SBDB verisi alınamadı: HTTP 503'); BV.sets.mb = kat([['1', 'Ceres']]); return { n: 1, t: Date.now(), kaynak: 'JPL SBDB' }; };
    B.worker.postMessage = (m) => { if (m.cmd === 'birlestir') B.onMsg({ type: 'birlesti', no: m.no, ...BV.birlestir() }); };
    const P = new AstUI({ world: { cam: {} }, asts: B, ui: {}, getT: () => 0, focusOn() {}, setCam() {} }); B.nearCount = 0;
    globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({ hata: 'Sentry verisi alınamadı', ayrinti: 'HTTP 503' }) });
    await B.load('neo'); check('hiç küme yokken tek cümle', $('#astStatus').textContent === 'Asteroit verisi alınamadı; 10 dakikada bir yeniden denenir.', $('#astStatus').textContent);
    await B.load('mb'); await B.loadSentry(); clearTimeout(B.combineT); B.combine(); B.nearCount = 0; B.changed(); const st = $('#astStatus').textContent, gr = [...$('#astGroups').children].map((li) => li.children[1].textContent);
    check('yakın küme alınamadı: 0,05 AB sayısı yazılmaz, küme ve Sentry adıyla söylenir, sunucu ayrıntısı görünmez', !/0,05 AB/.test(st) && /Dünya'ya yakın asteroitler \(tümü\): alınamadı/.test(st) && /Sentry risk listesi: alınamadı/.test(st) && !/HTTP|SBDB verisi/.test(st), st);
    check('grup sayıları: eksik kümeninki "alınamadı", inenler sayı', gr.slice(0, 3).join() === 'alınamadı,alınamadı,alınamadı' && gr[4 - 1] !== 'alınamadı' && /^\d/.test(gr[4]), gr.join());
    P.search('apophis'); check('arama: eksik küme varken "eşleşen yok" denmez', /arama eksik/.test($('#astResults').textContent), $('#astResults').textContent);
    console.warn = uyari; clearTimeout(B.epokT); }
  const izle = []; const astui = new AstUI({ world: { cam: {} }, asts: A, ui: {}, getT: () => 0, focusOn() {}, setCam() {}, openLab: (i) => izle.push('lab ' + A.C.des[i]) });
  astui.follow = (i) => izle.push('izle ' + A.C.des[i]);
  const sats = { gp: null, omm: null, ids: [], groups: [], indexOf: () => -1, select() {} }, I = new ImpactUI({ sats, asts: A, astui, follow() {} });
  $('#cpYear').value = '9999'; $('#cpSort').value = 'ip'; $('#cpAstQ').value = '';
  I.mode = 'ast'; I.opened = true; I.render(); check('Sentry inmeden: "henüz yüklenmedi"', /henüz/.test($('#cpAstSum').textContent)); const olay = []; I.hook = (t) => olay.push(t);
  const s = (des, ip) => ({ des, ip, ps: -3, ts: 0, range: '2050-2090', n_imp: 3, h: 22, diameter: 0.1, v_inf: 10, last_obs: '2020' });
  A.sentry = new Map([['25143', s('25143', 1e-4)], ['99942', s('99942', 1e-5)], ['2099 ZZ', s('2099 ZZ', 1e-6)]]); A.changed();
  check('Sentry sonradan gelince asteroit listesi kendiliğinden dolar, brifinge haber verilir', $('#cpAstList').children.length === 3 && olay.includes('asts'));
  const once = olay.length; A.changed(); check('değişmeyen veride yeniden kurulmaz', olay.length === once);
  $('#cpAstList').children[0].olay('keydown', { key: 'Enter' });
  check('risk listesi klavyeyle seçilir, kart açılır', I.selAst === '25143' && !$('#cpAstDet').hidden && A.sel === 0);
  yukle([['1', 'Başka'], ...L1]); $('#cpAstDet').querySelectorAll('button')[0].click(); $('#cpAstDet').querySelectorAll('button')[1].click();
  check('katalog yenilenince karttaki düğmeler aynı asteroidi açar', izle.join() === 'izle 25143,lab 25143');
  const eskiDugme = $('#cpAstDet').querySelectorAll('button')[0]; A.index.delete('25143'); izle.length = 0; eskiDugme.click();
  check('asteroit katalogdan çıktıysa düğme başka cisme gitmez, kart söyler', !izle.length && /katmanda yok/.test($('#cpAstDet').textContent));
  $('#cpAstQ').value = 'ITOK'; yukle(L1); I.renderAstList(); check('risk listesinin süzgeci de I/i ayrımı yapmaz', $('#cpAstList').children.length === 1);
}

// ---------------------------------------------------------------- Lagrange deneyi
{
  const { LagrangeUI } = await import('../js/lagrangeui.js'), G = await import('../js/lagrange.js');
  for (const s of ['em', 'se', 'ozel']) { const b = new El('button'); b.dataset.lgsys = s; liste.set('[data-lgsys]', [...(liste.get('[data-lgsys]') || []), b]); }
  const U = new LagrangeUI(); U.shown = true; U.renderSys(); U.fill();
  U.setSys('ozel'); U.st.mu = 1e-3; U.renderSys(); U.st.point = 'L4'; $('#lgDays').value = '60'; $('#lgDr').value = '10'; $('#lgDir').value = 'x'; U.doRun();
  check('deney koşar', !!U.run && !$('#lgVerdict').hidden);
  $('#lgMu').value = '-0.5'; $('#lgMu').olay('input');
  check('μ değişince eski deneyin hükmü kalkar', U.run === null && $('#lgVerdict').hidden && !/kalır/.test($('#lgSum3').textContent));
  $('#lgDays').value = ''; $('#lgDays').olay('change'); check('boş süre: son geçerli değer alana döner; durum ve bağlantı aynı', $('#lgDays').value === '60' && U.st.days === 60 && U.linkState().sure === '60');
  $('#lgDays').value = '99999'; $('#lgDays').olay('change'); check('sınır dışı süre kırpılır ve alanda görünür', $('#lgDays').value === '3650' && U.st.days === 3650);
  U.setSys('se'); U.open(4); const c = U.cerceve();
  check('halo adımı Güneş–Dünya seçiliyken de Dünya–Ay çerçevesinde çizilir', c.S.id === 'em' && c.P[0].x === G.points(G.systemOf('em').mu)[0].x);
  U.open(2); check('öteki adımlar seçilen sistemde', U.cerceve().S.id === 'se');
  $('#lgDv').value = '0,5'; $('#lgDr').value = '1.234,5'; $('#lgDr').olay('change');
  check('ondalık virgül: 0,5 m/s ve 1.234,5 km okunur, alan arayüz dilinin ayracıyla yazılır', U.st.dvMps === 0.5 && U.st.drKm === 1234.5 && $('#lgDv').value === '0,5' && $('#lgDr').value === '1234,5');
  $('#lgDr').value = '1.000'; $('#lgDr').olay('change');
  check('"1.000" bin okunur ve okunan değer yanında yazılır', U.st.drKm === 1000 && $('#lgDr').value === '1000' && !$('#lgFormMsg').hidden && /1\.000 km/.test($('#lgFormMsg').textContent), $('#lgFormMsg').textContent);
  U.formOku(); check('deney başlarken not silinmez', !$('#lgFormMsg').hidden);
  $('#lgDr').value = 'on'; $('#lgDr').olay('change'); check('okunamayan değer söylenir, eskisi kalır', U.st.drKm === 1000 && /"on"/.test($('#lgFormMsg').textContent));
  $('#lgDr').value = '1,5'; $('#lgDr').olay('change'); check('ondalık değerde not kalkar', U.st.drKm === 1.5 && $('#lgFormMsg').hidden);
  // harita: 10 km'lik hatanın yolu L4'te bütün sistemde bir pikselden küçüktür; deneyden sonra pencere yola oturur. Zamanı olmayan deneyde grafik yok
  U.setSys('em'); U.open(3); U.st.point = 'L4'; U.deneyiBirak(); $('#lgDr').value = '10'; $('#lgDv').value = '0'; $('#lgDays').value = '60'; const once = U.viewMode(); U.doRun();
  check('L4 deneyinden sonra harita noktaya ve yola yaklaşır, grafik görünür', once === 'all' && U.viewMode() === 'point' && !$('#lgDist').hidden);
  U.st.point = 'L1'; U.doRun(); check('L1\'den ayrılan araçta Ay da görünür', U.run.tLeave > 0 && U.viewMode() === 'near');
  $('#lgDr').value = '58000'; U.doRun(); check('Ay\'ın içinde başlayan deneyde boş grafik yok', U.run.outcome === 'in2' && $('#lgDist').hidden && $('#lgDistNote').hidden);
  // düzeltme bağlantıda: açan kişide aynı deney koşar; düzeltmesiz (eski) bağlantı düzeltmesiz kalır
  U.setSys('em'); U.st.point = 'L1'; U.deneyiBirak(); $('#lgDr').value = '10'; $('#lgDays').value = '60'; U.formOku(); const sade = U.linkState(); U.st.tut = true; U.st.araGun = 1.5; U.tutYaz(); const B = U.linkState(), ac = G.lgStateFromLink(new URLSearchParams(B));
  check('bağlantı yerinde tutmayı ve düzeltme aralığını taşır', B.duzeltme === '1.5' && ac.tut === true && ac.araGun === 1.5 && !('duzeltme' in sade) && !G.lgStateFromLink(new URLSearchParams(sade)).tut);
  U.st.point = 'L4'; U.tutYaz(); check('düzeltme yapılmayan noktada bağlantı düzeltme yazmaz', !('duzeltme' in U.linkState())); U.st.tut = false;
  // brifing: önceki noktanın düzeltme aralığı yeni noktaya taşınmaz (L3: 27 gün, L1: 1,6 gün)
  U.st.point = 'L3'; U.deneyiBirak(); const l3 = U.st.araGun; U.applyBrief({ sys: 'em', point: 'L1', errKm: 10, days: 30 });
  check('brifingden gelen deneyde düzeltme aralığı yeni noktanındır', l3 > 20 && U.st.araGun < 2 && $('#lgAra').value === '1,6', `${l3} → ${U.st.araGun}`);
  // uzun deney iş parçacığında; araya giren yeni düzenek eski yanıtı geçersiz kılar
  const W = U.haloWk, kos = () => W.gelen.filter((m) => m.kos), son = () => kos()[kos().length - 1], cevap = (m) => W.onmessage({ data: { id: m.id, kos: G.runFrom(G.systemOf(m.kos.sys, m.kos.mu), m.kos.point, { ...m.kos.opts, days: 5 }) } });
  U.setSys('em'); U.st.point = 'L1'; $('#lgDays').value = '3650'; $('#lgDr').value = '10'; $('#lgDv').value = '0'; U.doRun(); const ilk = son();
  check('10 yıllık deney iş parçacığına gider, beklenirken eski sonuç görünmez', ilk && ilk.kos.opts.days === 3650 && U.run === null && /hesaplanıyor/.test($('#lgVT').textContent));
  U.st.point = 'L2'; U.deneyiBirak(); U.doRun(); cevap(ilk); check('eski deneyin geç gelen yanıtı atılır', U.run === null);
  cevap(son()); check('son deneyin yanıtı gösterilir', U.run && U.run.id === 'L2' && U.run.girdi.drKm === 10 && /L2/.test($('#lgVT').textContent));
  W.onerror(); check('iş parçacığı sonradan ölürse gösterilen sonuç silinmez', U.run && U.run.id === 'L2'); U.haloWk = W;
  // halo: ilk istek sürerken gelenlerden yalnız sonuncusu hesaplanır
  U.haloSeq = 0; U.haloCb.clear(); U.haloSira = null; W.gelen.length = 0; U.st.haloL = '2';
  for (const az of [5000, 6000, 7000, 8000]) { U.st.haloAz = az; U.computeHalo(); }
  U.halo = null; U.st.step = 1; check('halo hesaplanırken adres ailesini ve genliğini taşır (bağlantıyla açılış onları silmesin)', U.linkState().aile === '2' && U.linkState().genlik === '8000');
  check('hızlı kaydırılan genlikte tek istek yolda', W.gelen.length === 1 && W.gelen[0].spec.Az === 5000);
  W.onmessage({ data: { id: W.gelen[0].id, h: null } }); check('yanıttan sonra yalnız son genlik gönderilir', W.gelen.length === 2 && W.gelen[1].spec.Az === 8000);
}

// ---------------------------------------------------------------- roket kartı
{
  const { RocketSheet } = await import('../js/rocketsheet.js');
  const govde = new El('body'), sayfa = new El('main'), kok = new El(); kok.hidden = true; govde.append(sayfa, kok);
  const R = new RocketSheet(kok), V = []; let ac;
  const modul = new Promise((r) => { ac = r; }); R.modul = () => modul;
  class RocketViewer { constructor() { V.push(this); } async show() {} dispose() { this.atildi = true; } }
  const bir = R.open('SATURN_V'); check('kart açıkken arkadaki sayfa inert', sayfa.inert === true && R.isOpen);
  R.close(); const iki = R.open('SATURN_V'); ac({ RocketViewer }); await bir; await iki;
  check('ilk yükleme sürerken kapatılıp açılınca tek görüntüleyici kurulur', V.length === 1 && R.viewer === V[0]);
  pencere.olay('keydown', { key: 'Escape', target: document.body });
  check('Esc odak kartın dışındayken de kapatır, görüntüleyici bırakılır', !R.isOpen && V[0].atildi && sayfa.inert === false);
}

// ---------------------------------------------------------------- 3B'de izle (yükler)
{
  const { PayloadUI } = await import('../js/payloadui.js').then((m) => ({ PayloadUI: Object.values(m).find((x) => typeof x === 'function' && x.prototype && x.prototype.watchBtn) }));
  const coz = {}, git = [], P = Object.assign(Object.create(PayloadUI.prototype), { busy: new Set(), err: new Map(), refresh() {}, follow: (n) => git.push(n), sats: { addByNorad: (n) => new Promise((r) => { coz[n] = r; }) } });
  P.watchBtn({ n: 1, ad: 'A' }, () => {}).click(); P.watchBtn({ n: 2, ad: 'B' }, () => {}).click(); coz[2](); await bekle(1); coz[1](); await bekle(1);
  check('geç gelen ilk istek kamerayı sonradan seçilenden almaz', git.join() === '2');
}

// ---------------------------------------------------------------- baslat.command (sahte lsof/ps/kill)
if (spawnSync('bash', ['-c', 'true']).status === 0) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ls19-baslat-')), yaz = (ad, s) => fs.writeFileSync(path.join(d, ad), '#!/bin/bash\n' + s, { mode: 0o755 });
  const kopya = path.join(d, 'site'); fs.mkdirSync(kopya); fs.copyFileSync(new URL('../baslat.command', import.meta.url), path.join(kopya, 'baslat.command'));
  // dinleyen süreç 111; bağlı tarayıcı 222 yalnız LISTEN süzgeci yoksa listelenir
  yaz('lsof', 'case "$*" in *LISTEN*) echo 111;; *) echo 111; echo 222;; esac'); yaz('ps', 'echo "$KOMUT"'); yaz('python3', 'echo SUNUCU'); yaz('xdg-open', ':'); yaz('open', ':'); yaz('sleep', ':');
  const kos = (KOMUT) => spawnSync('bash', ['-c', `kill() { echo "KILL $*"; }; export -f kill; bash "${path.join(kopya, 'baslat.command')}"`], { env: { PATH: d + ':' + process.env.PATH, KOMUT }, encoding: 'utf8' });
  const eski = kos('python3 sunucu.py'), baska = kos('/usr/bin/node baska.js');
  check('baslat.command: yalnız kapıyı dinleyen eski sunucu kapatılır, bağlı tarayıcıya dokunulmaz', /KILL 111/.test(eski.stdout) && !/222/.test(eski.stdout) && /SUNUCU/.test(eski.stdout));
  check('baslat.command: kapı başka programdaysa kapatmaz, söyler ve çıkar', baska.status === 1 && !/KILL/.test(baska.stdout) && /baska\.js/.test(baska.stdout) && !/SUNUCU/.test(baska.stdout));
  fs.rmSync(d, { recursive: true, force: true });
}

console.log(`\n${fail ? fail + ' HATA' : 'Tümü geçti'}`);
process.exit(fail ? 1 : 0);
