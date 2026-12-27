// Canlı Gökyüzü: katmanların kurulumu (initSky), gerçek saatin efemerisi (ensureSky) ve gökyüzü karesi (skyFrame).
import * as E from './engine.js';
import { S } from './appstate.js';
import { etOf, makeLiveSource } from './live.js';
import { SatLayer } from './satlayer.js';
import { AsteroidLayer } from './asteroids.js';
import { AstUI } from './astui.js';
import { DeflectUI } from './deflectui.js';
import { Updater } from './updater.js';
import { Tracker } from './tracker.js';
import { SkyUI } from './skyui.js';
import { MODELS } from './satmodels.js';
import { srcOf } from './satcatalog.js';
import { ImpactUI } from './impactui.js';
import { $ } from './uiutil.js';
import { t as tr, hataMetni } from './i18n.js';
import { enEskiT } from './launchdata.js';
import { Launches } from './launches.js';
import { LaunchCal } from './launchcal.js';
import { labui, openLab } from './appalan.js';
import { briefs } from './appbrif.js';
import { world, curT, clock, narrowScreen, canvas } from './appekran.js';
import { ui } from './appfizik.js';
import { obsPose, focusOn, setSkyCam, lookAtSat, lookAtGok, gokYeri, followSat, yereGit, yerSec } from './appkamera.js';
import { gov, scaleDots } from './appkare.js';
import { merkezde, goruntuGunu } from './appmotor.js';
import { tOfUtcMs } from './appzaman.js';

export const uyduIstenir = () => new URLSearchParams(location.search).get('sats') !== '0';
export let deflect = null, updater = null, impactui = null;
export let missionSrc = null, skySrc = null, skyT = 0;
let moonRange = null;
// Uydular Canlı Gökyüzü'nde ve Çarpma riski deneyinde çizilir; saptırma ve Lagrange deneyleriyle açılışta uydu verisi inmez, ilk gerektiğinde istenir (uyduYukle)
let uyduYukle = null;
const uyduGorunur = () => S.VIEW !== 'lab' || labui.page === 'carpma';
export function gokAni(t) { skyT = t; }
export function gorevKaynagi(lv) { missionSrc = lv; }

// Canlı Gökyüzü katmanları: uydular (SGP4 worker + 3B modeller), asteroitler (katalog, DAMIT, worker), takip/asteroit/çarpma arayüzleri ve veri güncelleyici (canlı veri
// indirmeleri). Gökyüzü motoru ilk kez açılınca (Canlı Gökyüzü, Laboratuvar › Asteroit saptırma / Lagrange noktaları: switchEngine) tek seferlik kurulur; ?prefetch=1 ile görev
// hazır olur olmaz. Ay görevinde hiç kurulmaz: orada uydu/asteroit çizilmez; kurulum gereksiz modül, model ve veri indirmesi demekti (docs/performans.md §15).
export let skyInit = false;
// Uydu katmanı (iş parçacığıyla). Uyduları gösteren bir görünümle açılışta erken kurulur (apptasarim.js boot): iş parçacığının modülleri ana iş parçacığı üzerinden
// yüklenir, o da ilk çizimde saniyelerce meşguldür; geç kurulursa liste örtü kalkmadan okunmaya başlayamaz (docs/performans.md §27)
const uyduKatmani = () => S.sats || (S.sats = new SatLayer(world.scene, $('#labels')));
export function uyduSaati() { const ms = clock.nowMs(); uyduKatmani().eoVer(S.K.eo, ms, tOfUtcMs(ms)); }
// ilk listeyi iste; olmazsa S.sats.load yeniden dener ve bildirir. sira: önce bitmesi beklenen söz (satload.js basla)
export function uyduBasla(sira) { uyduKatmani().basla(sira).catch(() => { /* yükleme bildirir */ }); }
export function initSky() {
  if (skyInit || !S.K) return; skyInit = true;
  gokKatmanlari();
  S.sats.models.onLoad = modelBildirimi;
  S.sats.onData = () => { if (S.tracker) S.tracker.computePasses(true); if (S.VIEW === 'lab' && labui.page === 'carpma') impactui.refresh(); };            // Çarpma riski deneyi açıkken katalog yenilenirse liste yeni veriyle yeniden hesaplanır
  firlatmaTakvimi();
  world.obsPose = obsPose; world.yerBilgi = (yer, b) => S.tracker.yeriTamamla(yer, b);
  // katmanların programları veri gelmeden derlensin: ilk gökyüzü karesinde, ışık ve gölge durumu kurulduktan sonra (program anahtarına girer; görev motorunun
  // ışıklarıyla derlenen program gökyüzünde kullanılmıyordu). Gökyüzüyle açılışta bu örtünün altında olur. Aile modelleri yüklenince sıraya eklenir.
  skyWarm = [S.sats.points, S.asts.points];
  if (S.sats.inst.ready) skyWarm.push(S.sats.inst.group); else S.sats.inst.onReady = () => skyWarm.push(S.sats.inst.group);
  if (gov.r !== gov.max) scaleDots();          // oran önceden düşmüşse yeni katmanlar da aynı ölçekte
  veriGuncelleyici();
}
// canlı uydular ve asteroitler (yerel sunucu ya da bulut vekili üzerinden) ve arayüzleri
function gokKatmanlari() {
  ui.bindSats(uyduKatmani()); uyduSaati();
  if (uyduIstenir() && uyduGorunur()) uyduBasla();                         // sürüm yanıtı beklenmeden
  S.asts = new AsteroidLayer(world.scene, $('#labels'));
  S.astui = new AstUI({ world, asts: S.asts, ui, getT: curT, focusOn, setCam: setSkyCam, openLab });
  deflect = new DeflectUI({ world, asts: S.asts, getT: curT, setCam: setSkyCam }); S.astui.deflect = deflect; deflect.onCatalog();
  S.tracker = new Tracker(world.scene, $('#labels'), S.sats);
  S.skyui = new SkyUI({ clock, tracker: S.tracker, sats: S.sats, asts: S.asts, setSkyCam, lookAt: lookAtSat, follow: followSat, gokBak: lookAtGok, gokAni: gokEfemerisi, yereGit, yerSec });
  impactui = new ImpactUI({ sats: S.sats, asts: S.asts, astui: S.astui, follow: followSat });
}
// gözlemci listesi (skyui.js renderGok) için ms anının efemerisi; ilk gökyüzü karesinden önce null
const gokEfemerisi = (ms) => (skyPlaced ? { M: E.earthIcrfToItrf(tOfUtcMs(ms)), konum: (i) => (x) => gokYeri(i, tOfUtcMs(x)) } : null);
function modelBildirimi(e, st) {
  if (st === 'start') S.skyui.toast(`${e.name}: gerçek 3B model yükleniyor (${srcOf(MODELS[e.key])})…`);
  else if (st === 'error') S.skyui.toast(`${e.name}: 3B model yüklenemedi, temsili model gösteriliyor.`);
}
// fırlatma takvimi (saatin altında) ve Fırlatmalar sekmesi: LL2 (yedek RocketLaunch.Live), son fırlatmalar uydu kataloğuna COSPAR ile bağlanır
function firlatmaTakvimi() {
  S.launches = new Launches();
  S.launchcal = new LaunchCal({ launches: S.launches, sats: S.sats, follow: followSat,
    openTab: () => { ui.setTab('firlatma'); if (narrowScreen()) $('#skyPanel').classList.add('open'); } });
}
// 10 dakikada bir sürüm denetimi (updater.js); ?sats=0, ?ast=0, ?launch=0 o veriyi istemez
function veriGuncelleyici() {
  const q = new URLSearchParams(location.search), jobs = {};
  const uydular = (v) => S.sats.load(v);
  if (uyduIstenir()) { if (uyduGorunur() || q.get('prefetch') === '1') jobs.gp = uydular; else uyduYukle = uydular; }
  if (q.get('ast') !== '0') Object.assign(jobs, { neo: (v) => S.asts.load('neo', v), mb: (v) => S.asts.load('mb', v), sentry: (v) => S.asts.loadSentry(v) });
  if (q.get('launch') !== '0') jobs.launch = (v) => S.launches.load(v);
  updater = new Updater(jobs, { once: 'gp', geri: ['neo', 'mb'], veriAni, arkada: () => S.tracker.notify });
  if (jobs.gp) world.netFirst = updater.onceP;
  updater.onChange = () => { S.astui.renderUpdater(updater); impactui.yuklemeBitti(); };
  updater.start();
}
// eldeki verinin tarihi; birden çok bölümü olan verinin en eskisi
function veriAni() {
  const y = S.sats.yasMs(), n = Object.values(S.asts.sets).map((x) => x.t), c = S.launches.cat;
  return { gp: y == null ? null : Date.now() - y, neo: n.length ? Math.min(...n) : null, sentry: S.asts.sentryT, launch: c ? enEskiT(c) : null };
}

// ---------------------------------------------------------------- efemeris
// Canlı Gökyüzü'nün kendi efemerisi: gerçek saatten 1 gün önce DE440 durumundan (Ay görevininkinden bağımsız). Saat pencerenin dışına çıkınca yeniden kurulur.
// O yılın JPL kayıtları inmediyse indirilir ve kurulana dek gökyüzü karesi atlanır (false döner): yüklenmemiş kayıt sessizce yanlış durum vermez, ChebSegment hata atar.
export let skyEphHata = -1e9;
let skyEphPending = null;
export function ensureSky(t) {
  if (skySrc && t > skySrc.tStart - 30 * 86400 && t < skySrc.tStart + 400 * 86400) return true;
  const et = etOf(t - 86400);
  if (!S.K.eph.has(et)) { if (!skyEphPending) skyEphPending = efemerisIndir(et); return false; }
  skySrc = makeLiveSource(S.K.spk, S.K.pck, S.K.eo, t - 86400);
  if (S.MODE === 'sky') { E.setProvider(skySrc.prov); world.live = skySrc; }
  world.resetDynamic && world.resetDynamic();
  return true;
}
function efemerisIndir(et) {
  const hata = (err) => { skyEphHata = performance.now(); if (S.skyui) S.skyui.toast(tr('Efemeris parçası indirilemedi: {0}', hataMetni(err))); };
  return S.K.eph.ensure(et - 86400, et + 2 * 86400).catch(hata).finally(() => { skyEphPending = null; });
}
// görev mesajları (iz, grafik) görev efemerisiyle işlenmeli
export function withMission(fn) {
  if (S.MODE === 'sky' && missionSrc && skySrc) { E.setProvider(missionSrc.prov); try { fn(); } finally { E.setProvider(skySrc.prov); } } else fn();
}
function loadMoonSats(t) {
  if (moonRange && t > moonRange[0] + 3600 && t < moonRange[1] - 3600) return;
  // aralık UTC gün başına yuvarlanır: aynı gün açılan her sayfa aynı Horizons sorgusunu sorar, bulut vekilinin CDN önbelleği paylaşılır
  // (dakika duyarlı aralıkta her ziyaretçi 6 ayrı Horizons isteği tetikliyordu)
  const day0 = t - ((E.utcMsFromT(t) / 1000) % 86400 + 86400) % 86400;
  moonRange = [day0 - 86400, day0 + 7 * 86400]; S.sats.loadMoon(moonRange[0], moonRange[1]);
}

// ---------------------------------------------------------------- Canlı Gökyüzü karesi (efemeris kurulu iken)
export let skyPlaced = false;
let skyWarm = null, lastUpd = 0, lastSkyHud = 0, lastSatTab = 0;
export function skyFrame(ms, now, dt) {
  skyPlaced = true;
  world.updateSky(skyT, { dtReal: dt });
  if (skyWarm && skyWarm.length) { world.warm(skyWarm); skyWarm = []; }        // initSky: katman programları gökyüzü ışıklarıyla
  const t = skyT;
  if (merkezde()) { merkezKaresi(t, now); return; }
  if (world.eye) katmanKaresi(t, world.eye, !!world.full);
  if (now - lastSkyHud > 200) { lastSkyHud = now; goruntuGunu(); S.skyui.hud(ms); S.launchcal.tick(); ui.pickTick(t, now); S.tracker.computePasses(); }
  if (ui.skyTab === 'uydular' && now - lastSatTab > 400) { lastSatTab = now; ui.satTab(t); }
  if (updater && now - lastUpd > 5000) { lastUpd = now; S.astui.renderUpdater(updater); }
}
// deney merkezi: yalnız Dünya, Ay ve gökyüzü
function merkezKaresi(t, now) {
  katmanlariGizle(t);
  if (now - lastSkyHud > 200) { lastSkyHud = now; goruntuGunu(); }
}
// uydular, asteroitler ve takip çizilmez (deney merkezi, Ay görevi)
export function katmanlariGizle(t) {
  if (S.sats && world.eye) { S.sats.obsView = false; S.sats.update(t, world.eye, world.camera, canvas, false, false); }
  if (S.asts) { S.asts.hideAll(); S.astui.update(null); }
  if (S.tracker) S.tracker.hideAll();
}
function katmanKaresi(t, eye, full) {
  S.sats.suppressLabel = (id) => S.tracker.has(id); S.sats.obsView = world.cam.mode === 'OBS';
  // Laboratuvar'daki gökyüzü deneyleri Canlı Gökyüzü'nün takip ve gözlemci etiketlerini göstermez; uydu bulutu yalnız Çarpma riski'nde (konusu uydular).
  // "Canlı göster" ayarına (sats.enabled) dokunulmaz: Canlı Gökyüzü'ne dönünce eski hâli gelir.
  const labExp = S.VIEW === 'lab' ? labui.page : null, showSats = uyduGorunur();
  if (showSats && uyduYukle) { updater.ekle('gp', uyduYukle); uyduYukle = null; }
  S.sats.update(t, eye, world.camera, canvas, showSats && !full, showSats && !full);
  S.asts.update(t, eye, world.camera, canvas, full); S.astui.update(eye);
  if (briefs.lagrange && briefs.lagrange.active) S.asts.hideAll();                // Lagrange brifingi: asteroit bulutu Güneş–Dünya noktalarını örtüyordu
  S.tracker.update(t, eye, world.camera, canvas, !labExp, full);
  if (showSats && S.sats.moonEnabled) loadMoonSats(t);
}
