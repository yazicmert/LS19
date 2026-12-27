// LS19 (Look Star 19) — ana iş parçacığı: yükleme, fizik worker'ı, kamera/klavye, HUD
import * as E from './engine.js';
import { S } from './appstate.js';
import { World } from './scene.js';
import { UI } from './ui.js';
import { etOf, makeLiveSource, makeLive } from './live.js';
import { EphStore } from './ephstore.js';
import * as EO from './earth.js';
import { PROFILES, normalizeConfig, designMissionAsync } from './design.js';
import { RocketSheet } from './rocketsheet.js';
import { LaunchUI } from './launchui.js';
import { WindowScanner } from './windowscan.js';
import { ProfileCompare } from './profilecompare.js';
import { AscentPlayer } from './ascentplay.js';
import { Briefing } from './brifing.js';
import { BRIEF_NAV } from './brifkabuk.js';
import { DeflectBrief } from './brifsaptirma.js';
import { LagrangeBrief } from './briflagrange.js';
import { ImpactBrief } from './brifcarpma.js';
import { DesignJob } from './designjob.js';
import { briefKind } from './brifingtext.js';
import { siteOf as padSite, padAllowed, inclRange, minIncl, LEGACY_SITE, padShort } from './pads.js';
import { ROCKET_IDS, tliCapacity, CUSTOM_ID, rocketOf, customSpec, setCustomRocket } from './rockets.js';
import { STAGES as MISSION_STAGES, twoStageDesign } from './mission.js';
import { SatLayer } from './satlayer.js';
import { AsteroidLayer } from './asteroids.js';
import { AstUI } from './astui.js';
import { LAB_HOME, EXPERIMENTS, engineFor, LabUI, resolveView } from './labui.js';
import { LINK_KEYS } from './labtext.js';
import { AyUI } from './ayui.js';
import { AyMC } from './aymc.js';
import { AyAbort } from './ayabort.js';
import { siteOf, validSite, DEFAULT_SITE, setViewSite } from './moonsite.js';
import { ayStateFromLink, ayLinkFromState, AY_LINK_KEYS } from './aytext.js';
import { DeflectUI } from './deflectui.js';
import { LagrangeUI } from './lagrangeui.js';
import { LG_LINK_KEYS } from './lagrange.js';
import { tamAdres, adresYaz } from './adres.js';
import { Updater } from './updater.js';
import { ikiKademe, secenekParam, sayiParam } from './girdi.js';
import { sayiAlanlari } from './sayialan.js';
import { kareDongusu } from './kare.js';
import { Tracker } from './tracker.js';
import { SkyClock, SkyUI } from './skyui.js';
import { applyIcons, setBtn } from './icons.js';
import { initTreeMenus, refreshTreeMenus } from './treemenu.js';
import { MODELS } from './satmodels.js';
import { srcOf } from './satcatalog.js';
import { ImpactUI } from './impactui.js';
import { Katmanlar } from './katman.js';
import { uydumPaylasilanAyarla, paylasimCoz } from './usersat.js';
import { KareHizi, sahneHali } from './karehizi.js';
import { floorRatio, PixelGovernor } from './perfgov.js';
import { FizikIsci } from './fizikisci.js';
import { $ } from './uiutil.js';
import { t as tr, workerOpts, hataMetni, isEn, setLang } from './i18n.js';
import { enEskiT } from './launchdata.js';
import { Launches } from './launches.js';
import { LaunchCal } from './launchcal.js';
import { cinema, kayitta, link, kurFilm, exporter, playCine, adimBitti, paylasilanKurgu, openDesk, desk, exportHost, openExport } from './appfilm.js';
import { SKY_CAM, followSat, focusOn, setCam, setSkyCam, lookAtSat, obsPose, kurKamera, CAM_DEFAULT } from './appkamera.js';
import { kurKlavye } from './appklavye.js';
import { setPlay, manual, modGoster, otopilotBildirildi, kurKumanda, setWarp } from './appkumanda.js';
import { kurKaynaklar, kurPaneller } from './apptelefon.js';
import { tOfUtcMs, DEFAULT_DATE, missionEtWindow } from './appzaman.js';

let brief = null;                                                                       // Ay görevi brifingi (brifing.js; aşağıda kurulur)
// Laboratuvar brifingleri: deney → brifing (ortak kabuk: brifkabuk.js). Merkezden bir deney seçilince o deneyin brifingi açılır (sayfa başına bir kez)
const briefs = {}, briefEntered = new Set();
export const briefOn = () => Object.values(briefs).find((b) => b.active) || null;
// Ay görevinin aracı ancak kullanıcı bir görev kurunca görünür: açılışta arkada hazırlanan varsayılan görev (hazır tasarım) aracı yörüngede göstermez.
// Görünür olur: tasarım (Tasarla, roket/profil seçimi, brifing), Başlat, fragman, kalkış ya da Ay görevi bağlantısıyla gelmek
let vehReady = false, designAuto = false;
const vehHidden = () => S.VIEW === 'lab' && (labui.page === LAB_HOME || !vehReady) && !ascent.active && !cinema.on;
export function setVehReady() {
  if (vehReady) return; vehReady = true;
  if (world.vehicle && !briefOn() && labui.page !== LAB_HOME && S.MODE !== 'sky') world.vehicle.visible = true;
  if (world.cam.vehWait) Object.assign(world.cam, { auto: true, key: '', vehWait: false });             // araç beklerken kurulan Dünya görünümü: otomatik kameraya dön
  syncVehClass();
  preloadLaunch();
}
// kalkışı önceden hazırla (roket, rampa, rampa çevresi: yükseklik ve uydu görüntüsü paftaları, OSM binaları, VAB/Crawler): "Kalkış" ya da brifingin
// "Rampadan fırlat"ı beklemeden açılır. Yalnız kullanıcı görevi kurunca (vehReady: tasarım, Başlat, fragman, bağlantı) ya da Ay görevi sayfasına girince
// (Kalkış düğmesi orada; vehReady'yi kurmaz): açılıştaki arka plan
// tasarımında araç gizli, kullanıcı kalkışa belki hiç gelmez; yoksa her açılışta ~3,3 MB ve 100'ü aşkın dış istek inerdi (docs/performans.md §19).
// Veri tasarrufunda yapılmaz; sürmekte olan tasarım varsa onun sonucu beklenir (ready yeniden çağırır)
function preloadLaunch() {
  if (!(vehReady || (S.VIEW === 'lab' && labui.page === 'ay')) || (navigator.connection && navigator.connection.saveData)) return;
  const D0 = S.DESIGN; if (!D0) return;
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => { if (S.DESIGN === D0 && !S.designing && S.MODE === 'mission') ascent.preloadDesign(D0); }, { timeout: 4000 });
}
// Laboratuvar ana sayfası (deney merkezi) Canlı Gökyüzü'nün Dünya'sını gösterir: gerçek saat, aynı açı, aynı günün bulutları. Görev motoru açılışta arkada
// hazırlanır (ilk karesi örtünün altında, programları derlensin diye); sonra çizim gökyüzü motoruna geçer. Uydu, asteroit ve takvim verisi burada inmez (initSky
// yalnız Canlı Gökyüzü'nde ve gökyüzü deneylerinde). Yılın efemeris parçası inene dek (ya da inmezse) görev motorunun Dünya'sı kalır, dakikada bir yeniden denenir
export const merkezde = () => S.VIEW === 'lab' && labui.page === LAB_HOME;
const merkezGokte = () => primed && !!S.K && !S.designing && !ascent.active && !ascent.starting && !cinema.on && !briefOn() && performance.now() - skyEphHata > 60000 && ensureSky(tOfUtcMs(clock.nowMs()));
// merkezin kamerası: gökyüzü kamerası Dünya'nın bütününe bakıyorsa o; değilse (gözlemci, Ay, Lagrange noktası…) varsayılan Dünya görünümü. Çıkınca eskisi geri gelir
let merkezCam = false, gokCam = null;
function merkezKamera(on) {
  if (on === merkezCam) return; merkezCam = on;
  const c = world.cam;
  if (on) { if (c.mode !== 'EARTH' || c.focus || c.auto || c.dist < 12000 || c.dist > 80000) { gokCam = c; world.cam = { mode: 'EARTH', ...SKY_CAM.EARTH, auto: false, key: '' }; } }
  else if (gokCam) { if (S.MODE === 'sky') world.cam = gokCam; else camStore.sky = gokCam; gokCam = null; }
}
function syncVehClass() { document.body.classList.toggle('veh-off', S.VIEW === 'lab' && labui.page === 'ay' && !vehReady); }
// gökyüzü motorundaki deneylerin brifingi motor kurulunca (initSky) yapılır: deney merkezinden seçilince ilk kez gerekir
const briefMakers = {
  saptirma: () => deflect && new DeflectBrief({ world, root: $('#app'), latest: () => ({ t: curT() }), dui: deflect, asts: S.asts, padOf: padOfRocket,
    rockets: () => ROCKET_IDS.filter((id) => tliCapacity(id) > 0) }),
  lagrange: () => new LagrangeBrief({ world, root: $('#app'), latest: () => ({ t: curT() }), lg: lagrange, onFly: (key) => lagrange.onFly(key) }),
  carpma: () => impactui && new ImpactBrief({ world, root: $('#app'), latest: () => ({ t: curT() }), iu: impactui, asts: S.asts, astui: S.astui,
    satPos: (id, t) => S.tracker.icrfOf(id, t), follow: (id) => followSat(id) }),
};
const briefFor = (exp) => briefs[exp] || (briefMakers[exp] && (briefs[exp] = briefMakers[exp]() || undefined)) || null;
const briefed = () => [...new Set([...Object.keys(briefs), ...Object.keys(briefMakers)])];                                                                     // görev brifingi (brifing.js; aşağıda kurulur)
let deflect = null, updater = null, impactui = null;
// iki bağımsız MOTOR: "mission" (Ay görevi: fizik motoru, görev saati) ve "sky" (gerçek saat, uydular, asteroitler).
// İki GÖRÜNÜM (arayüz alanı): sky (Canlı Gökyüzü) ve lab (Laboratuvar). Laboratuvar'da motoru açık deney seçer (labui.js EXPERIMENTS:
// Ay görevi → mission, Asteroit saptırma → sky); deney ana sayfası gökyüzü motorunu kullanır (merkezGokte). Varsayılan açılış: Laboratuvar › Ay görevi.
let missionSrc = null, skySrc = null, skyT = 0, moonRange = null;
export const clock = new SkyClock();
sayiAlanlari(document);                                                             // ön ayar ve bağlantı değerleri alanlara yazılmadan önce (sayialan.js)
applyIcons();
initTreeMenus();

export const canvas = $('#view'), chkNbody = $('#chkNbody');
export const world = new World(canvas, $('#labels'));
// GPU bağlamı 30 sn içinde ikinci kez kaybolursa dokular geri yüklenemez (bellek için bırakılmıştı) ve sayfa yenileme döngüye girerdi: kullanıcıya bildirilir
world.onContextProblem = () => {
  $('#loading').style.display = 'grid'; $('#loadBar').style.width = '100%'; $('#loadMsg').textContent = 'Grafik bağlamı kayboldu; dokular geri yüklenemedi. Sayfayı yenile.';
  $('#loadBack').hidden = false; $('#loadBack').textContent = 'Sayfayı yenile'; $('#loadBack').onclick = () => location.reload();
};
// tarayıcı kaybolan bağlamı hiç geri vermezse 'restored' olayı gelmez ve ekran kara kalırdı: 6 sn beklenir (video kaydındaysa nedeni kayıt paneli anlatır)
canvas.addEventListener('webglcontextlost', () => setTimeout(() => { if (world.renderer.getContext().isContextLost() && !kayitta()) world.onContextProblem(); }, 6000));
let lastFrame = performance.now();

// Tuval boyu ya da ekran yoğunluğu değişti (yakınlaştırma, pencerenin başka ekrana taşınması): çizim oranı sınırı ve uyarlanır çözünürlük yeni yoğunluğa göre kurulur
export function resize() {
  if (world.syncDpr()) { gov.setMax(world.prMax, floorRatio(world.prMax)); if (!cinema.on) applyPixelRatio(gov.r); scaleDots(); }
  world.resize(canvas.clientWidth, canvas.clientHeight);
}
window.addEventListener('resize', resize);
// pencere başka yoğunlukta bir ekrana taşınınca boyut değişmeyebilir ('resize' gelmez): yoğunluk ayrıca izlenir
(function dprIzle() { const q = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`); if (q.addEventListener) q.addEventListener('change', () => { resize(); dprIzle(); }, { once: true }); })();

const fizik = new FizikIsci({ ac: () => new Worker(new URL('./worker.js', import.meta.url), workerOpts()), ileti: (e) => fizikIleti(e), sorun: (m) => { if (S.designing) designFailed(m); else console.error('Fizik iş parçacığı:', m); } });
export const send = (m) => fizik.gonder(m);
export const ui = new UI(world, send);
// Laboratuvar › Ay görevi: dört adımın özetleri ve sonuç kartı (ayui.js). Yalnız durumu okur; "Baştan uçur" görev çubuğundaki Baştan başlat ile aynı komuttur
const ayui = new AyUI({ ui, restart: () => send({ cmd: 'restart' }),
  link: (gudum) => { const o = ayLinkNow(gudum); return o ? { qs: String(new URLSearchParams(o)), url: ayLinkUrl(o) } : null; },
  open: (qs) => openAyLink(qs), site: () => (S.DESIGN ? siteOf(S.DESIGN).name : ''), urlOf: (qs) => ayLinkUrl(Object.fromEntries(new URLSearchParams(qs))) });
// Laboratuvar › Ay görevi › Uçuş: görev iptali okuması (ayrı iş parçacığı; canlı uçuşa dokunmaz)
const ayabort = new AyAbort({ get: () => (S.latest && S.DESIGN && !S.designing ? { tStart: lastTStart, state: S.latest, stages: S.DESIGN.STAGES || MISSION_STAGES, halo: S.DESIGN.profile === 'HALO', utc: (t) => E.utcString(t).slice(0, 16) + ' UTC' } : null) });
// Laboratuvar › Ay görevi › Sonuç: dağılım denemesi (Monte Carlo; ayrı iş parçacıkları, canlı uçuşa dokunmaz)
const aymc = new AyMC({ get: () => (S.DESIGN && !S.designing ? { tStart: lastTStart, design: S.DESIGN, landing: optimalOk ? landingMode : 'zem', optimalOk, vehicle: vehicleMode,
  profileName: (PROFILES[ui.profileKeyOf(S.DESIGN.cfg || ui.getConfig())] || {}).name } : null) });
function ayState() {
  const key = S.DESIGN ? ui.profileKeyOf(S.DESIGN.cfg || ui.getConfig()) : ui.profileKeyOf(ui.getConfig());
  return { profileName: PROFILES[key] ? PROFILES[key].name : 'Özel', dateISO: S.DESIGN && !S.designing ? E.utcString(S.DESIGN.LAUNCH.t_launch).slice(0, 10) : pendingDate,
    designing: S.designing, ready: !!S.DESIGN && !S.designing && fizik.kuruldu, running: S.running, done: !!(S.latest && S.latest.done), result: S.latest ? S.latest.result : null,
    met: S.latest && S.DESIGN ? S.latest.t - S.DESIGN.LAUNCH.t_launch : null, started: !!(S.latest && S.latest.t > ui.t0 + 1), vehicle: vehicleMode, landing: landingMode, flown: S.latest ? S.latest.landing : null, dvUsed: S.latest ? S.latest.dv * 1000 : null, optimalOk,
    rocket: S.DESIGN && S.DESIGN.STAGES && S.DESIGN.STAGES[0] ? S.DESIGN.STAGES[0].rocket : null };
}
let lastAy = 0;
const ayRefresh = () => { lastAy = performance.now(); ayui.update(ayState()); };
kurFilm();

async function boot() {
  resize();
  // JPL çekirdekleri parçalı depodan (ephstore.js): yalnız gereken yılların kayıtları iner (~120 KB/yıl; eskiden 45,6 MB'lık iki dosyanın tamamı).
  // Açılışta: varsayılan/istenen görev tarihinin ve bugünün (Canlı Gökyüzü saati) yılı. Başka tarihler startDesign / ensureSky'da gerektikçe.
  const q0 = tamAdres().searchParams, d0 = Date.parse((q0.get('date') || DEFAULT_DATE) + 'T00:00:00Z');
  const kp = Promise.all([EphStore.open(new URL('data/eph/v1/', location.href).href), fetch('data/earth_orient.json').then((r) => r.json()),
    fetch('data/designs_default.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)])
    .then(async ([eph, eo, defs]) => {
      EO.loadEarthOrientation(eo);
      const now = etOf(tOfUtcMs(Date.now()));
      await Promise.all([eph.ensure(now - 2 * 86400, now + 2 * 86400), Number.isFinite(d0) ? eph.ensure(...missionEtWindow(tOfUtcMs(d0) - 86400)) : null]);
      S.K = { spk: eph.spk, pck: eph.pck, eph, eo, defs };
    });
  await world.load('./', (f, name) => { $('#loadBar').style.width = (100 * f).toFixed(0) + '%'; $('#loadMsg').textContent = 'Yükleniyor: ' + name; });
  $('#loadMsg').textContent = 'JPL efemeris çekirdekleri yükleniyor…';
  await kp;
  const q = tamAdres().searchParams, L = ayStateFromLink(q, { profiles: PROFILES, validSite });
  await applyAyLink(L);
  designAuto = !L;                                                            // açılış tasarımı: araç gizli kalır (bağlantıyla gelindiyse görünür)
  startDesign((L && L.date) || DEFAULT_DATE);
}
// Ay görevi bağlantısı (aytext.js › ayStateFromLink) → yapılandırma, roket, rampa, araç ve güdüm (tasarlamaz: çağıran startDesign'ı çağırır).
// Yeni biçimde (L.full) yazılmayan iniş yeri, roket ve rampa varsayılandır; eski ?profile= bağlantısı yalnız profili uygular (eskisi gibi).
async function applyAyLink(L) {
  if (!L) return;
  const base = L.profile ? PROFILES[L.profile].cfg : L.custom ? normalizeConfig(L.custom) : ui.getConfig();
  if (!L.full) { if (L.profile || L.custom) ui.setConfig(base); return; }
  const rocket = L.rocket || 'GENEL';
  let site = null;
  if (L.pad) {
    try { await launch.ready; } catch (e) { /* rampa listesi yok: varsayılan */ }
    const p = launch.pads.get(L.pad);
    if (p && padAllowed(rocket, L.pad)) site = padSite(p);
  }
  ui.setConfig({ ...base, rocket, ...(L.ozel ? { ozel: L.ozel } : {}), lander: L.lander || null, site, moonSite: L.moonSite || DEFAULT_SITE });
  launch.syncRocket();
  if (L.vehicle) vehicleMode = L.vehicle;
  if (L.landing) landingMode = L.landing;
}
// "Denemelerim" satırı: bağlantıdaki görevi kurup tasarlar (Görev adımı açılır)
async function openAyLink(qs) {
  if (S.designing) return;
  const L = ayStateFromLink(new URLSearchParams(qs), { profiles: PROFILES, validSite }); if (!L) return;
  compare.cancel(); scanner.cancel();
  await applyAyLink(L); syncLanding();
  if (L.date) $('#dateInput').value = L.date;
  ui.setTab('gorev');
  startDesign(L.date || $('#dateInput').value || DEFAULT_DATE);
}
// şu anki görevin bağlantı anahtarları (görev hazır değilse null): tarih istenen tarihtir; yapılandırma tasarımın kendisinden
function ayLinkNow(gudum = null) {
  if (!S.DESIGN || S.designing || !goodDate) return null;
  const cfg = S.DESIGN.cfg || ui.getConfig();
  return ayLinkFromState({ date: goodDate, cfg, profileKey: ui.profileKeyOf(cfg), vehicle: vehicleMode, landing: gudum || landingMode });
}
const ayLinkUrl = (o) => { const u = new URL(location.pathname, location.origin); u.searchParams.set('mode', 'lab'); u.searchParams.set('exp', 'ay'); for (const [k, v] of Object.entries(o)) u.searchParams.set(k, v); return u.href; };
// Ay görevinin anahtarları yalnız o deneyde adreste durur; görev hazır değilken (açılış) gelen bağlantı olduğu gibi kalır
function writeAyUrl(u = tamAdres()) {
  const ay = document.body.dataset.exp === 'ay' && S.VIEW === 'lab', o = ay ? ayLinkNow() : null;
  if (ay && !o) return u;
  for (const k of AY_LINK_KEYS) u.searchParams.delete(k);
  if (o) for (const [k, v] of Object.entries(o)) u.searchParams.set(k, v);
  return u;
}
function syncAyUrl() { if (!window.history || !history.replaceState) return; const u = writeAyUrl(); if (u.href !== tamAdres().href) adresYaz(u); }
// Canlı Gökyüzü katmanları: uydular (SGP4 worker + 3B modeller), asteroitler (katalog, DAMIT, worker), takip/asteroit/çarpma arayüzleri ve veri güncelleyici (canlı veri
// indirmeleri). Gökyüzü motoru ilk kez açılınca (Canlı Gökyüzü, Laboratuvar › Asteroit saptırma / Lagrange noktaları: switchEngine) tek seferlik kurulur; ?prefetch=1 ile görev
// hazır olur olmaz. Ay görevinde hiç kurulmaz: orada uydu/asteroit çizilmez; kurulum gereksiz modül, model ve veri indirmesi demekti (docs/performans.md §15).
let skyInit = false;
function initSky() {
  if (skyInit || !S.K) return; skyInit = true;
  const q = new URLSearchParams(location.search);
  // canlı uydular ve asteroitler (yerel sunucu ya da bulut vekili üzerinden); 10 dakikada bir sürüm denetimi
  S.sats = new SatLayer(world.scene, $('#labels'), S.K.eo); ui.bindSats(S.sats);
  S.asts = new AsteroidLayer(world.scene, $('#labels'));
  S.astui = new AstUI({ world, asts: S.asts, ui, getT: curT, focusOn, setCam: setSkyCam, openLab });
  deflect = new DeflectUI({ world, asts: S.asts, ui, getT: curT, setCam: setSkyCam }); S.astui.deflect = deflect; deflect.onCatalog();
  S.tracker = new Tracker(world.scene, $('#labels'), S.sats);
  S.skyui = new SkyUI({ clock, tracker: S.tracker, sats: S.sats, asts: S.asts, setSkyCam, lookAt: lookAtSat, follow: followSat });
  impactui = new ImpactUI({ sats: S.sats, asts: S.asts, astui: S.astui, follow: followSat });
  S.sats.models.onLoad = (e, st) => { if (st === 'start') S.skyui.toast(`${e.name}: gerçek 3B model yükleniyor (${srcOf(MODELS[e.key])})…`); else if (st === 'error') S.skyui.toast(`${e.name}: 3B model yüklenemedi, temsili model gösteriliyor.`); };
  S.sats.onData = () => { if (S.tracker) S.tracker.computePasses(true); if (S.VIEW === 'lab' && labui.page === 'carpma') impactui.refresh(); };            // Çarpma riski deneyi açıkken katalog yenilenirse liste yeni veriyle yeniden hesaplanır
  // fırlatma takvimi (saatin altında) ve Fırlatmalar sekmesi: LL2 (yedek RocketLaunch.Live), son fırlatmalar uydu kataloğuna COSPAR ile bağlanır
  S.launches = new Launches();
  S.launchcal = new LaunchCal({ launches: S.launches, sats: S.sats, follow: followSat,
    openTab: () => { ui.setTab('firlatma'); if (narrowScreen()) $('#skyPanel').classList.add('open'); } });
  world.obsPose = obsPose;
  // katmanların programları veri gelmeden derlensin: ilk gökyüzü karesinde, ışık ve gölge durumu kurulduktan sonra (program anahtarına girer; görev motorunun
  // ışıklarıyla derlenen program gökyüzünde kullanılmıyordu). Gökyüzüyle açılışta bu örtünün altında olur. Aile modelleri yüklenince sıraya eklenir.
  skyWarm = [S.sats.points, S.asts.points];
  if (S.sats.inst.ready) skyWarm.push(S.sats.inst.group); else S.sats.inst.onReady = () => skyWarm.push(S.sats.inst.group);
  if (gov.r !== gov.max) scaleDots();          // oran önceden düşmüşse yeni katmanlar da aynı ölçekte
  const jobs = {};
  if (q.get('sats') !== '0') jobs.gp = (v) => S.sats.load(v);
  if (q.get('ast') !== '0') Object.assign(jobs, { neo: (v) => S.asts.load('neo', v), mb: (v) => S.asts.load('mb', v), sentry: (v) => S.asts.loadSentry(v) });
  if (q.get('launch') !== '0') jobs.launch = (v) => S.launches.load(v);
  const veriAni = () => { const y = S.sats.yasMs(), n = Object.values(S.asts.sets).map((x) => x.t), c = S.launches.cat; return { gp: y == null ? null : Date.now() - y, neo: n.length ? Math.min(...n) : null, sentry: S.asts.sentryT, launch: c ? enEskiT(c) : null }; };      // birden çok bölümü olan verinin en eskisi
  updater = new Updater(jobs, { once: 'gp', geri: ['neo', 'mb'], veriAni }); if (jobs.gp) world.netFirst = updater.onceP; updater.onChange = () => { S.astui.renderUpdater(updater); impactui.yuklemeBitti(); }; updater.start();
}
// ------------------------------------------------------------------ çalışma alanları
export const curT = () => (S.MODE === 'sky' ? skyT : S.latest ? S.latest.t : 0);
// Canlı Gökyüzü'nün kendi efemerisi: gerçek saatten 1 gün önce DE440 durumundan (Ay görevininkinden bağımsız)
// Canlı Gökyüzü efemerisi: saat pencerenin dışına çıkınca yeniden kurulur. O yılın JPL kayıtları inmediyse indirilir ve kurulana dek
// gökyüzü karesi atlanır (false döner): yüklenmemiş kayıt sessizce yanlış durum vermez, ChebSegment hata atar.
let skyEphPending = null, skyEphHata = -1e9;
function ensureSky(t) {
  if (skySrc && t > skySrc.tStart - 30 * 86400 && t < skySrc.tStart + 400 * 86400) return true;
  const et = etOf(t - 86400);
  if (!S.K.eph.has(et)) {
    if (!skyEphPending) skyEphPending = S.K.eph.ensure(et - 86400, et + 2 * 86400).catch((err) => { skyEphHata = performance.now(); if (S.skyui) S.skyui.toast(tr('Efemeris parçası indirilemedi: {0}', hataMetni(err))); }).finally(() => { skyEphPending = null; });
    return false;
  }
  skySrc = makeLiveSource(S.K.spk, S.K.pck, S.K.eo, t - 86400);
  if (S.MODE === 'sky') { E.setProvider(skySrc.prov); world.live = skySrc; }
  world.resetDynamic && world.resetDynamic();
  return true;
}
// görev mesajları (iz, grafik) görev efemerisiyle işlenmeli
function withMission(fn) {
  if (S.MODE === 'sky' && missionSrc && skySrc) { E.setProvider(missionSrc.prov); try { fn(); } finally { E.setProvider(skySrc.prov); } } else fn();
}
// Gerçek bulutlar (bulutlar.js) ve mevsim (mevsim.js) çalışan motorun gününü izler: Ay görevinde kalkış günü, gökyüzü motorunda canlı saat. İlk görev hazır
// olunca başlar (açılışın indirme sırası: docs/performans.md §16–22); sonra yalnız gün ya da motor değişince istenir, aynı gün yeniden inmez.
// Canlı saatte 28 sa geriden: günlük mozaik ertesi gün ~04.00 UTC'den önce eksik olur. Hızlandırılmış gökyüzü saatinde ya da tarih kaydırılırken gün 2 sn
// aynı kalmadan istenmez: yoksa her gün geçişi ~50 bulut parçası isteyip bir öncekini yarıda keserdi
const GUN_BEKLE = 2000;
let goruntuAcik = false, goruntuKey = '', goruntuAday = '', goruntuT = 0;
function goruntuGunu(yeni = false) {
  if (!goruntuAcik || S.designing) return;
  const gok = S.MODE === 'sky' || merkezde();                                            // merkez: görev gününün görüntüsü boşuna inmesin
  const ms = gok ? clock.nowMs() - 28 * 36e5 : S.DESIGN ? E.utcMsFromT(S.DESIGN.LAUNCH.t_launch) : NaN, key = (gok ? 'sky' : S.MODE) + Math.floor(ms / 864e5);
  if (!Number.isFinite(ms) || (!yeni && key === goruntuKey)) return;
  if (!yeni && gok && goruntuKey.startsWith('sky')) {                       // görünüm değişince beklenmez
    const now = performance.now(); if (key !== goruntuAday) { goruntuAday = key; goruntuT = now; }
    if (now - goruntuT < GUN_BEKLE) return;
  }
  goruntuKey = key; world.setRealClouds(ms).catch(() => {}); world.setSeason(ms).catch(() => {});
}
const camStore = { mission: null, sky: { mode: 'EARTH', dist: 36000, el: 0.45, az: 0.6, auto: false, key: '' } };
function switchEngine(m) {                                       // mission ↔ sky motoru (lab görünümü sky motorunu kullanır)
  if (m === 'sky' && cinema.on) cinema.stop();
  if (m === 'sky') { compare.cancel(); }
  camStore[S.MODE] = world.cam; S.MODE = m;
  world.cam = camStore[m] || world.cam;
  ui.hidePick(); $('#hoverTip').hidden = true; send({ cmd: 'arka', on: m === 'sky' });
  if (m === 'sky') {
    if (!merkezde()) initSky();
    skyT = tOfUtcMs(clock.nowMs());
    if (ensureSky(skyT)) { E.setProvider(skySrc.prov); world.live = skySrc; world.resetDynamic && world.resetDynamic(); loadMoonSats(skyT); }       // değilse: o yılın kayıtları iniyor, ensureSky kurunca sağlayıcıyı kendisi bağlar
    if (S.skyui) S.skyui.setCamButtons(world.cam.mode);
    if (S.tracker) S.tracker.computePasses();
  } else if (missionSrc) {
    E.setProvider(missionSrc.prov); world.live = missionSrc; world.resetDynamic && world.resetDynamic();
    world.setSkyMode(false);
  }
  goruntuGunu();
}
// Görünüm ve motoru eşler: body[data-mode] görünümü, body[data-engine] çalışan motoru, body[data-exp] açık deneyi taşır (CSS data-for kuralları bunlara bakar).
// Motor yalnız gerekince değişir (switchEngine): Laboratuvar ↔ Canlı Gökyüzü geçişi gökyüzü motorunu yeniden kurmaz.
function syncWorkspace(push = true) {
  const exp = S.VIEW === 'lab' ? labui.page : null, m = merkezde() && merkezGokte() ? 'sky' : engineFor(S.VIEW, exp, S.MODE);
  if ((ascent.active || ascent.starting) && !cinema.on && !(S.VIEW === 'lab' && exp === 'ay')) ascent.stop();      // kalkış izlenirken başka alana geçildi: motor değişmeden durur
  if (m !== S.MODE || !camStore[m]) switchEngine(m);
  merkezKamera(m === 'sky' && merkezde());
  if (m === 'sky' && !skyInit && !merkezde()) { initSky(); if (S.skyui) { S.skyui.setCamButtons(world.cam.mode); S.tracker.computePasses(); } }      // merkezden gelindi: gökyüzü motoru çalışıyor, katmanları şimdi kurulur
  const b = document.body; b.dataset.mode = S.VIEW; b.dataset.engine = S.MODE; b.dataset.exp = exp || '';
  for (const B of Object.values(briefs)) if (B.active && !(S.VIEW === 'lab' && exp === B.id)) B.close('away');            // brifing yalnız kendi deneyinde
  // gökyüzü motorunda araç hiç çizilmez: konumu orada güncellenmez (kameranın noktasında kalır), açılırsa kamera aracın içine düşer
  if (world.vehicle && !briefOn()) world.vehicle.visible = S.MODE !== 'sky' && !(S.VIEW === 'lab' && (exp === LAB_HOME || !vehReady));
  syncVehClass();          // deney merkezinde yörüngedeki araç gizli (CSS göstergeleri de gizler)
  document.querySelectorAll('[data-workspace]').forEach((x) => { const on = x.dataset.workspace === S.VIEW; x.classList.toggle('on', on); x.setAttribute('aria-selected', on ? 'true' : 'false'); });
  if (S.VIEW === 'lab' && narrowScreen() && (exp === LAB_HOME || (EXPERIMENTS[exp] && EXPERIMENTS[exp].phoneOpen))) $('#labPanel').classList.add('open');     // telefonda deney paneli ana içerikse açılır
  if (push) {
    const u = navUrl(S.VIEW, exp);
    // alan ya da deney değişince geçmişe yeni kayıt: telefonda geri hareketi siteden çıkmak yerine bir önceki görünüme döner (popstate)
    const nav = S.VIEW + '/' + (exp || ''), st = history.state && history.state.nav;
    const based = !!(history.state && history.state.based);                       // merkez kaydı altta (initHistory): yenilemede yeniden eklenmesin
    if (st && st !== nav) adresYaz(u, { nav, based }, true); else adresYaz(u, { ...(history.state || {}), nav, based });     // aynı görünüm: katman işareti korunur
  }
  if (exp === 'lagrange') lagrange.show();
  if (exp === 'carpma' && impactui) impactui.open();                             // gökyüzü motoru (initSky) yukarıda kuruldu
  resize();
}
// alanın ve deneyin tam adresi (geçmiş kaydına yazılır, adres.js)
function navUrl(view, exp) {
  const u = tamAdres(); u.searchParams.delete('tab'); u.searchParams.set('mode', view); if (exp && exp !== LAB_HOME) u.searchParams.set('exp', exp); else u.searchParams.delete('exp');
  if (exp !== 'saptirma') for (const k of LINK_KEYS) u.searchParams.delete(k);                 // saptırma denemesinin parametreleri yalnız o deneyde adreste kalır
  writeAyUrl(u);                                                                                 // Ay görevininkiler de
  if (exp !== 'lagrange') for (const k of LG_LINK_KEYS) u.searchParams.delete(k);                // Lagrange deneyininkiler de
  return u;
}
// İlk açılış kaydı. Site bir deneyde ya da Canlı Gökyüzü'nde açıldıysa altına Laboratuvar merkezi kaydı konur: tarayıcının geri düğmesi siteden çıkmadan önce
// merkeze döner. Kayıt ilk kullanıcı dokunuşunda eklenir: tarayıcılar (Chrome, Safari) kullanıcı etkileşimi olmadan eklenen geçmiş kayıtlarını geri düğmesinde
// atlar; açılışta eklenen kayıt telefonda atlanıp siteden çıkılıyordu. pointerup/keydown kullanıcı etkinleştirmesi sayılır (pointerdown dokunmatikte sayılmaz) ve
// tıklamadan önce gelir: ilk dokunuş bir gezinme tıklamasıysa merkez kaydı onun altında kalır. Sayfa yenilenince kayıt zaten vardır (history.state.based).
function initHistory() {
  const nav = S.VIEW + '/' + (S.VIEW === 'lab' ? labui.page : ''), st = history.state || {};
  const home = nav === 'lab/' + LAB_HOME;
  adresYaz(tamAdres(), { ...st, nav, based: !!st.based || home });
  if (st.based || home) return;
  const arm = () => {
    window.removeEventListener('pointerup', arm, true); window.removeEventListener('keydown', arm, true);
    const cur = history.state || {};
    if (cur.based || !cur.nav || cur.nav === 'lab/' + LAB_HOME) return;
    const here = tamAdres();
    adresYaz(navUrl('lab', LAB_HOME), { nav: 'lab/' + LAB_HOME, based: true }); adresYaz(here, { ...cur, based: true }, true);
  };
  window.addEventListener('pointerup', arm, true); window.addEventListener('keydown', arm, true);
}
// view: 'sky' | 'lab' (eski 'mission' → Laboratuvar › Ay görevi); exp: Laboratuvar'da açılacak deney (verilmezse açık olan kalır)
export function setWorkspace(view, push = true, exp = null) {
  if (view === 'mission') { view = 'lab'; exp = 'ay'; }
  if (view !== 'sky' && view !== 'lab') return;
  S.VIEW = view;
  if (view === 'lab' && exp && exp !== labui.page) { quietShow = !push; labui.show(exp); quietShow = false; }          // labui.onShow → syncWorkspace
  else syncWorkspace(push);
}
export const narrowScreen = () => window.matchMedia('(max-width: 760px)').matches;
// Laboratuvar: deney merkezi. Deney değişince motor ve adres eşlenir. openLab: saptırma deneyini bir asteroitle açar (seçim kartı, Asteroitler sekmesi, Çarpma riski deneyi)
let quietShow = false;
// Laboratuvar › Lagrange noktaları (yalnız panel: dönen çerçeve çizimi; motor gökyüzü, değişmez). Ay görevine halo profiliyle geçiş: onFly
const lagrange = new LagrangeUI({
  onFly: (key) => { setWorkspace('lab', true, 'ay'); if (PROFILES[key]) ui.onProfile(key); },
  onLink: (o) => {
    if (document.body.dataset.exp !== 'lagrange' || !window.history || !history.replaceState) return;
    const u = tamAdres(); for (const k of LG_LINK_KEYS) u.searchParams.delete(k); for (const [k, v] of Object.entries(o)) u.searchParams.set(k, v);
    if (u.href !== tamAdres().href) adresYaz(u);
  },
});
export const labui = new LabUI({ initial: LAB_HOME });                                // açılış deney merkezi: Laboratuvar'da Ay görevinden başka deneyler de var
labui.onShow = () => { if (S.VIEW === 'lab') { syncWorkspace(!quietShow); if (labui.page === 'ay') preloadLaunch(); } };
// Brifing, Laboratuvar merkezinden Ay görevi seçilince açılır (sayfa başına bir kez; ilk görev henüz hazır değilse hazır olunca: ready işleyicisi).
// Laboratuvar'ın açılışı, yenileme, geri/ileri, K kısayolu ve Lagrange'dan "bu profille uç" geçişi brifingi açmaz (brifingtext.js briefKind).
// Deneye giriş üç yerden aynı yoldan: merkezin listesi, panel başlığındaki deney sekmeleri (#labNav) ve brifing kartının tepesindeki seçici (BRIEF_NAV).
// Her girişte önce deneyin brifingi açılır (görüldüyse kısa "kaldığım yerden devam" kartıyla); paneldeki brifing düğmesi (#labBriefBtn) de açar.
function enteredExp(exp) {
  if (!exp || !briefed().includes(exp)) return;
  briefEntered.add(exp);
  setTimeout(() => { const B = briefFor(exp), bk = B && urlApplied && briefKind({ visited: B.seen(), view: S.VIEW, exp: labui.page, entered: true, briefed: briefed() }); if (bk && !B.active) B.open(bk); }, 0);      // labui.show (ve gökyüzü motoru) kurulduktan sonra
}
for (const id of ['#lab-home', '#labNav']) $(id).addEventListener('click', (e) => { const b = e.target.closest('[data-exp]'); if (b && b.dataset.exp !== labui.page) enteredExp(b.dataset.exp); });      // labui.show panelin kendi işleyicisinde
$('#labBriefBtn').addEventListener('click', () => { const B = briefFor(labui.page); if (B && !B.active && !S.designing) B.open(B.seen() ? 'return' : 'new'); });
BRIEF_NAV.items = [{ exp: LAB_HOME, t: 'Laboratuvar', icon: 'flask' }, { exp: 'ay', t: 'Ay görevi', icon: 'rocket' }, { exp: 'saptirma', t: 'Saptırma', icon: 'shield' },
  { exp: 'carpma', t: 'Çarpma riski', icon: 'target' }, { exp: 'lagrange', t: 'Lagrange', icon: 'orbit' }];
BRIEF_NAV.go = (exp) => { labui.show(exp); enteredExp(exp); };                  // açık brifing, başka deneye geçilince kapanır (syncWorkspace)
// geri/ileri: adresteki alanı ve deneyi kur (adres yazılmaz; kayıt zaten o adreste)
// Ekranı kaplayan katmanlar (kalkış izleme, sinematik gösterim) geçmişte ayrı kayıt: telefonda geri önce katmanı kapatır, görünüm aynı kalır.
// Kayıt kullanıcı tıklamasında, beklemeden önce eklenir (etkileşimsiz eklenen kaydı tarayıcı geri düğmesinde atlar); katman kendiliğinden bitince kaydı geri alınır.
const katmanlar = new Katmanlar(history);
export function pushLayer(layer) { katmanlar.ac(layer); }
export function dropLayer(layer) { katmanlar.kapat(layer); }
window.addEventListener('popstate', () => {
  const kendi = katmanlar.geriAlinan, layer = katmanlar.geriGeldi();
  if (!urlApplied) return;
  // kendi geri almamız (katman çoktan kapandı) bu arada başlayan gösterimi kapatmaz; kullanıcının geri hareketi dışa aktarımı da iptal eder (exporter.js)
  if (kendi) { /* kapatılacak bir şey yok */ }
  else if (cinema.on && layer !== 'cine') cinema.stop();
  else if ((ascent.active || ascent.starting) && layer !== 'asc') ascent.stop();
  if (!history.state) { syncWorkspace(); return; }                                 // yalnız # kısmı değişti: görünüm aynı, yeri bu kayda da yazılır
  const q = tamAdres().searchParams;
  const r = resolveView({ mode: q.get('mode'), exp: q.get('exp'), tab: null, tabOwner: () => null }) || { view: 'lab', exp: LAB_HOME };
  setWorkspace(r.view, false, r.view === 'lab' ? (r.exp || LAB_HOME) : null);
  syncAyUrl();                                                                     // eski kaydın adresi başka bir görevi anlatıyor olabilir: kurulu göreve eşitlenir (yenileme ve kopyalama aynı görevi verir)
});
function openLab(i, opts) {
  setWorkspace('lab', true, 'saptirma');
  if (deflect) deflect.setTarget(i, opts);
}
// ayarı olmayan bölümlerin (Çarpma riski, Canlı Gökyüzü) bağlantısı
document.querySelectorAll('[data-baglanti]').forEach((b) => b.addEventListener('click', async () => {
  const url = new URL(location.pathname + b.dataset.baglanti, location.origin).href, msg = b.nextElementSibling;
  try { await navigator.clipboard.writeText(url); msg.textContent = 'Bağlantı kopyalandı.'; setTimeout(() => { msg.textContent = ''; }, 4000); }
  catch (e) { window.prompt(tr('Bağlantıyı kopyala:'), url); }
}));
document.querySelectorAll('[data-workspace]').forEach((b) => b.addEventListener('click', () => setWorkspace(b.dataset.workspace)));
// arayüz dili: düğme öteki dili gösterir; seçim hatırlanır ve sayfa yeniden yüklenir (js/i18n.js)
{
  const lb = $('#langBtn');
  if (lb) {
    lb.textContent = isEn ? 'TR' : 'EN'; lb.lang = isEn ? 'tr' : 'en';
    lb.title = isEn ? 'Türkçe arayüz' : 'English interface'; lb.setAttribute('aria-label', lb.title);
    lb.addEventListener('click', () => setLang(isEn ? 'tr' : 'en'));
  }
}
function loadMoonSats(t) {
  if (!S.sats) return;
  if (moonRange && t > moonRange[0] + 3600 && t < moonRange[1] - 3600) return;
  // aralık UTC gün başına yuvarlanır: aynı gün açılan her sayfa aynı Horizons sorgusunu sorar, bulut vekilinin CDN önbelleği paylaşılır
  // (dakika duyarlı aralıkta her ziyaretçi 6 ayrı Horizons isteği tetikliyordu)
  const day0 = t - ((E.utcMsFromT(t) / 1000) % 86400 + 86400) % 86400;
  moonRange = [day0 - 86400, day0 + 7 * 86400]; S.sats.loadMoon(moonRange[0], moonRange[1]);
}
const sameCfg = (a, b) => JSON.stringify(normalizeConfig(a)) === JSON.stringify(normalizeConfig(b));
// hazır tasarımlar (varsayılan tarih için tüm profiller) ve bu oturumda hesaplananlar: anahtar tarih|yapılandırma
const designCache = new Map();
const cacheKey = (ms, cfg) => ms + '|' + JSON.stringify(normalizeConfig(cfg));
function cachedDesign(ms, cfg) {
  const c = designCache.get(cacheKey(ms, cfg)); if (c) return c;
  const d = S.K.defs; if (!d || Math.abs(d.startMs - ms) > 1000) return null;
  for (const v of Object.values(d.profiles)) if (sameCfg(v.design.cfg, cfg)) {
    // nominalBy: öteki güdüm/araç birleşimlerinin hazır Δv'si (test/make_designs.js); önbelleğe alınır ki sonradan hesaplananlar da saklansın
    const e = { tStart: d.tStart, design: v.design, nominal: v.nominal, nominalBy: { ...(v.nominalBy || {}) } }; designCache.set(cacheKey(ms, cfg), e); return e;
  }
  return null;
}
// tarih seç -> görev o tarih için tasarlanır (ana iş parçacığında, adım adım: bazı tarayıcılarda worker'lar
// düşük öncelikte koşup birkaç kat yavaşlıyor), sonra tasarım fizik worker'ına gönderilir.
// Ölçüm (2026-11, telefon taklidi CPU ×4, Apollo 15): Apollo profili 13 sn (en uzun görev 5,3 sn), NRHO 132 sn (129 sn uzun görev). Bilerek burada
// kalır: yükleme katmanı altında beklenir, etkileşim yoktur. Canlı sayfadaki tasarımlar (profil karşılaştırması) iş parçacığındadır (designwork.js).
// Canlı efemeris seçilen günden 1 gün önce DE440 durumundan başlar.
let designSeq = 0;
async function startDesign(dateStr) {
  const ms = Date.parse(dateStr + 'T00:00:00Z');
  if (!Number.isFinite(ms)) return;
  if (designAuto) designAuto = false; else setVehReady();
  const id = ++designSeq;
  compare.cancel(); scanner.cancel();                               // yeni tasarım: süren profil karşılaştırması ve pencere taraması durur (iş parçacığı kapatılır; önbellekten anında biten tasarımı da kaçırmasın)
  S.START_MS = ms; pendingDate = dateStr; S.designing = true; S.latest = null; tasarimHatasi = false;
  $('#dateInput').value = dateStr; ui.beginDesign(dateStr);
  if (nomWorker) { nomWorker.terminate(); nomWorker = null; }
  send({ cmd: 'pause', on: true });
  S.running = false; setBtn($('#btnPlay'), 'play', 'Başlat');
  if (!(brief && brief.active)) { $('#loading').style.display = 'grid'; $('#loadBar').style.width = '0%'; $('#loadBack').hidden = true; }      // brifingde örtü yok: brifing kendi bekleme göstergesini gösterir
  $('#loadMsg').textContent = 'Görev tasarlanıyor: ' + dateStr;
  ayRefresh();
  const cfg = ui.getConfig(), pre = cachedDesign(ms, cfg);
  try { await S.K.eph.ensure(...missionEtWindow(pre ? pre.tStart : tOfUtcMs(ms) - 86400, cfg)); }           // o yılın JPL kayıtları (önbellekteyse hemen)
  catch (err) { if (id === designSeq) designFailed(String(err.message || err)); return; }
  if (id !== designSeq) return;
  let msg;
  if (pre) {
    ui.designLog('Hazır tasarım yüklendi (' + pre.design.label + ')');
    msg = { startMs: ms, tStart: pre.tStart, design: pre.design, nominal: pre.nominal || null };
  } else {
    const tStart = tOfUtcMs(ms) - 86400;
    try {
      await new Promise((r) => setTimeout(r, 30));                    // katman görünsün
      makeLive(S.K.spk, S.K.pck, S.K.eo, tStart);
      const design = await designMissionAsync(tOfUtcMs(ms), (m, f) => {
        if (id !== designSeq) return;
        $('#loadMsg').textContent = m; if (f != null) $('#loadBar').style.width = (100 * f).toFixed(0) + '%';
        ui.designLog(m);
      }, () => id !== designSeq, cfg, { retry: true });            // Tasarla: tasarlanamayan pencereden sonraki aydınlanma penceresi denenebilir
      if (!design || id !== designSeq) return;
      designCache.set(cacheKey(ms, cfg), { tStart, design, nominal: null });
      msg = { startMs: ms, tStart, design, nominal: null };
    } catch (err) {
      if (id === designSeq) designFailed(String(err.message || err));
      return;
    }
  }
  $('#loadMsg').textContent = 'Görev kuruluyor…';
  if (vehicleMode === 'two') msg = { ...msg, design: twoStageDesign(msg.design, ikiKademe(cfg.lander)) };
  fizik.gorev({ ...msg, landing: landingMode });
}
let tasarimHatasi = false;                                          // son tasarım başarısız, görev kurulu değil: çıkış yolu (geri dön düğmesi) görünür kalmalı
function designFailed(ham) {
  const m = hataMetni(ham);                                                // İngilizcede neden önce çevrilir (i18n.js)
  tasarimHatasi = true;
  if (/gönderemez/.test(ham) && ui.rocket !== rocketOk) {                     // roketin yakıtı yetmedi: önceki rokete dön (Geri dön düğmesi onunla tasarlar)
    ui.setRocket(rocketOk, m + '.');
    try { localStorage.setItem('ls19.rocket', ui.rocket); } catch (e) { /* özel pencere */ }
  }
  $('#loadMsg').textContent = tr('Tasarım başarısız: {0}', m); $('#loadBack').hidden = false;
  $('#loadBack').textContent = kurulan ? goodDate + ' görevine dön' : 'Varsayılan göreve dön';
  ui.designMsg(tr('Bu tarih için tasarım başarısız: {0}', m));
  if (brief && brief.waiting) { $('#loading').style.display = 'none'; brief.onFail(m); }          // brifing: hata brifingde gösterilir, seçimler değiştirilebilir; brifing görev kurulmadan kapanırsa örtü geri gelir (brief.onClose)
}
let pendingDate = null, goodDate = null, urlApplied = false;
ui.onDesign = startDesign;
// Geri dön: en son kurulan görevin tamamı (tarih, yörünge, roket, rampa, iniş yeri, iniş aracı, araç tipi; tasarımı önbellekte). Yalnız tarih geri alınsaydı başarısızlığa
// yol açan ayar kalır, aynı tasarım yine düşer ve örtüden çıkılamazdı. Hiç görev kurulmadıysa (bozuk bağlantı) varsayılan görev
let kurulan = null;
$('#loadBack').onclick = () => {
  const c = kurulan ? kurulan.cfg : PROFILES.APOLLO.cfg;
  if (kurulan) vehicleMode = kurulan.vehicle;
  ui.setConfig({ ...c, rocket: c.rocket || 'GENEL', lander: c.lander || null, site: c.site || null, moonSite: c.moonSite || DEFAULT_SITE });
  try { localStorage.setItem('ls19.rocket', ui.rocket); localStorage.setItem('ls19.vehicle', vehicleMode); } catch (e) { /* özel pencere */ }
  launch.syncRocket(); syncLanding();
  startDesign(kurulan ? goodDate : DEFAULT_DATE);
};
// Δv panelinin "Nominal" sütunu: aynı tarihin bozulmasız otopilot uçuşu, ayrı bir iş parçacığında (~5 s)
let nomWorker = null, nomId = 0;
function runNominal(tStart, design, landing, done) {
  if (nomWorker) nomWorker.terminate();
  const w = (nomWorker = new Worker(new URL('./nominal.js', import.meta.url), workerOpts())), id = ++nomId;
  w.onmessage = (e) => { if (e.data.id !== id) return; ui.setNominal(e.data.error ? {} : e.data.dv); if (!e.data.error && done) done(e.data.dv); w.terminate(); if (nomWorker === w) nomWorker = null; };
  w.onerror = () => { ui.setNominal({}); w.terminate(); if (nomWorker === w) nomWorker = null; };
  w.postMessage({ id, tStart, design, landing });
}

// iniş güdümü: ZEM/ZEV (eski) ya da optimal (SOCP; konik çözücü yüklenemezse ZEM'e düşer); araç: tek kademe iniş aracı ya da iki kademe (Ay yörünge kademesi + iniş kademesi).
// Δv panelinin Nominal sütunu seçilen güdüm ve araçla uçurulur (anahtar: güdüm + '+2' iki kademeliyse; hazır tasarımın nominali yalnız 'zem' + tek kademe için geçerlidir).
export let landingMode = 'opt', vehicleMode = 'two', optimalOk = true, lastTStart = null;
try {
  const v = localStorage.getItem('ls19.landing'); if (v === 'zem' || v === 'opt' || v === 'free') landingMode = v;
  const w = localStorage.getItem('ls19.vehicle'); if (w === 'one' || w === 'two') vehicleMode = w;
} catch (e) { /* özel pencere */ }
// uçulan güdüm: iniş başladıktan sonra seçilen güdüm bu uçuşu değiştirmez (worker.js 'landing'); nominal sütunu uçulanla karşılaştırılır, baştan uçurunca yeni seçime geçer
const guncelGudum = () => (S.latest && S.latest.landing) || (optimalOk ? landingMode : 'zem');
let nomGudum = null;
const nominalKey = () => nomGudum + (vehicleMode === 'two' ? '+2' : '');
function syncLanding() {
  document.querySelectorAll('[data-landing]').forEach((b) => {
    const needs = b.dataset.landing !== 'zem'; b.disabled = needs && !optimalOk; b.classList.toggle('on', b.dataset.landing === (optimalOk ? landingMode : 'zem'));
  });
  document.querySelectorAll('[data-vehicle]').forEach((b) => b.classList.toggle('on', b.dataset.vehicle === vehicleMode));
  refreshTreeMenus(); ayRefresh();
}
function refreshNominal(preNominal, ce) {
  nomGudum = guncelGudum();
  const key = nominalKey(), cached = key === 'zem' ? (preNominal || (ce && ce.nominal)) : (ce && ce.nominalBy && ce.nominalBy[key]);
  if (cached) { ui.setNominal(cached); return; }
  ui.setNominal(null);                                                              // hesap sürerken önceki güdümün sütunu yenisininmiş gibi durmasın
  runNominal(lastTStart, S.DESIGN, nomGudum, (dv) => { if (!ce) return; if (key === 'zem') ce.nominal = dv; else (ce.nominalBy ||= {})[key] = dv; });
}
function setLanding(mode) {
  if (mode === landingMode) return; landingMode = mode;
  try { localStorage.setItem('ls19.landing', mode); } catch (e) { /* özel pencere */ }
  send({ cmd: 'landing', mode }); syncLanding(); syncAyUrl();                      // nominal sütunu: durum iletisi uçulan güdümün değiştiğini bildirince (fizikIleti)
}
function setVehicle(mode) {
  if (mode === vehicleMode) return; vehicleMode = mode;
  try { localStorage.setItem('ls19.vehicle', mode); } catch (e) { /* özel pencere */ }
  syncLanding();
  if (fizik.kuruldu && pendingDate) startDesign(pendingDate);               // araç değişince görev (önbellekteki tasarımla) yeniden kurulur
}
// roket: TLI kademesini (itki, Isp, park yörüngesindeki yakıt) değiştirir → görev yeniden tasarlanır. Roket bu aracı Ay'a gönderemezse (yakıt yetmez)
// tasarım hata verir: önceki rokete dönülür ve neden gösterilir
let rocketOk = 'GENEL';
try { const r = localStorage.getItem('ls19.rocket'); if (r) ui.setRocket(r); } catch (e) { /* özel pencere */ }
const rocketSheet = new RocketSheet(document.getElementById('rocketSheet'), { onFly: (id) => ui.onRocket(id) });
ui.onRocketInfo = (id) => rocketSheet.open(id);
// kalkış canlandırması (ascentplay.js): rampadan yörüngeye girişe; bitince görev girişten sürer
let insState = null;
export const ascent = new AscentPlayer({ world, E, send, getDesign: () => S.DESIGN, getIns: () => insState, getState: () => S.latest,
  onEnd: ({ quiet }) => { if (quiet && !cinema.on) return; send({ cmd: 'seek', t: ui.t0 }); dropLayer('asc'); if (ascentThenPlay) { ascentThenPlay = false; setTimeout(() => setPlay(true), 300); } } });     // brifingden "Rampadan fırlat": kalkıştan sonra görev sürer
$('#btnAscent').addEventListener('click', async () => {
  const btn = $('#btnAscent');
  if (S.designing || ascent.active || btn.disabled) return;
  btn.disabled = true; btn.setAttribute('aria-busy', 'true');                      // model ve gökyüzü yüklenirken düğme kapalı: yeniden basılınca ikinci kez başlamaz
  setVehReady();                                                                    // kalkış aracı görünür yapar: yoksa ("Kaldığım yerden devam" ile, görev kurmadan) Laboratuvar'ın
                                                                                    // her karede gizlediği araç gizli kalıyor, kalkış sahnesinde roket görünmüyordu
  pushLayer('asc');                                                                 // geri düğmesi kalkışı kapatır (kayıt tıklama anında)
  try {
    if (!insState) { send({ cmd: 'seek', t: ui.t0 }); await new Promise((r) => setTimeout(r, 400)); }
    if (S.running) setPlay(false);
    const ok = await ascent.start();                                                // null: yüklenirken vazgeçildi (geri tuşu ya da fragman)
    if (!ok) dropLayer('asc');
    if (ok === false) { ui.designMsg && ui.designMsg('Kalkış canlandırması başlatılamadı (görev henüz hazır değil).'); }
  } catch (e) { console.error(e); dropLayer('asc'); ui.designMsg && ui.designMsg('Kalkış canlandırması başlatılamadı (görev henüz hazır değil).'); }
  finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
});
// fırlatma rampası (dünyadaki yörüngesel rampalar) ve fırlatma pencereleri tarayıcısı (launchui.js)
const siteIncl = (st) => (st ? (st.az ? inclRange(st.lat, st.az) : [minIncl(st.lat), 90]) : inclRange(LEGACY_SITE.lat, LEGACY_SITE.az));
const launch = new LaunchUI({
  getRocket: () => ui.rocket,
  onSite: (st) => {
    if (S.designing) { launch.setSite(ui.site); return; }
    // park eğimi eski rampanın en küçüğündeyse yeni rampanın en küçüğüne taşınır (ör. Baykonur 46,0° → Kourou'da da 46° kalmasın)
    const c = ui.getConfig(), lo0 = (siteIncl(ui.site) || [28.7])[0], ir = siteIncl(st);
    ui.site = st;
    if (ir && Math.abs(c.earth.inc - lo0) < 0.05) c.earth.inc = ir[0];
    ui.setConfig({ ...c, site: st || null }); $('#cfgEi').min = String(ir ? ir[0] : 0);
    compare.cancel(); scanner.cancel();
    startDesign($('#dateInput').value || pendingDate || DEFAULT_DATE);
  },
  onScan: () => scanner.scan(),
  onDay: () => scanner.day(),
  onPickInc: (inc) => {                                                           // günlük penceredeki fırsat: aynı gün, o park eğimiyle
    if (S.designing) return; scanner.cancel();
    const c = ui.getConfig(); c.earth.inc = inc; ui.setConfig(c);
    startDesign($('#dateInput').value || pendingDate || DEFAULT_DATE);
  },
  onPick: (d) => { if (!S.designing) { scanner.cancel(); $('#dateInput').value = d; startDesign(d); } },
});
const scanner = new WindowScanner({ ui, launch, siteIncl, tOfUtcMs, missionEtWindow,
  dateStr: () => $('#dateInput').value || DEFAULT_DATE });
ui.onSiteSync = (st) => { launch.setSite(st); const ir = siteIncl(st); $('#cfgEi').min = String(ir ? ir[0] : 0); };
// roketi ve (gerekirse) roketin gerçek rampasını uygular; tasarlamaz (ui.onRocket ve brifing)
function applyRocket(id) {
  ui.setRocket(id);
  try { localStorage.setItem('ls19.rocket', ui.rocket); } catch (e) { /* özel pencere */ }
  const p = launch.padFor(id);                                                  // gerçek roket yalnız kendi rampalarından: gerekirse ilkine geçilir (null = varsayılan LC-39B)
  if (p !== undefined) { const c = ui.getConfig(), lo0 = (siteIncl(ui.site) || [28.7])[0], ir = siteIncl(p); ui.site = p; if (ir && Math.abs(c.earth.inc - lo0) < 0.05) c.earth.inc = ir[0]; ui.setConfig({ ...c, site: p }); ui.setRocket(id, `Rampa ${p ? p.name : LEGACY_SITE.short} olarak değiştirildi (roketin gerçek rampası).`); }
  launch.syncRocket();
}
ui.onRocket = (id) => {
  if (S.designing || id === ui.rocket) return;
  applyRocket(id);
  compare.cancel(); scanner.cancel();
  startDesign($('#dateInput').value || pendingDate || DEFAULT_DATE);
};
// görev brifingi (brifing.js): Ay görevinin girişi. Seçimler yapılandırmaya yazılır, görev bir kez tasarlanır; sonra rampadan (kalkış), yörüngeden ya da fragmanla başlar
const missionReady = () => new Promise((r) => { const f = () => (S.latest && !S.designing ? r() : setTimeout(f, 200)); f(); });
let ascentThenPlay = false;
// brifing: seçilen yer, tarih, roket (ve rampası) ile bir profilin gerçek tasarımı: önbellek (hazır tasarımlar dahil) ya da iş parçacığı (designwork.js).
// Sonuç ortak önbelleğe yazılır: brifingin sonundaki "Görevi tasarla" aynı seçimle anında biter. Yol (design.js missionPath) çizim içindir
const briefJob = new DesignJob(), briefPaths = new Map();
async function briefDesign(sel, key, onProg, stop) {
  const ms = Date.parse(sel.date + 'T00:00:00Z'); if (!Number.isFinite(ms) || !S.K) return null;
  const p = launch.padFor(sel.rocket), site = p !== undefined ? p : ui.site;
  const cfg = { ...PROFILES[key].cfg, rocket: sel.rocket, ...(sel.rocket === CUSTOM_ID ? { ozel: sel.ozel } : {}), lander: sel.lander || undefined, site: site || undefined, moonSite: sel.site }, ck = cacheKey(ms, cfg), tFrom = tOfUtcMs(ms);
  const is = (tStart, ek) => briefJob.run({ tFrom, tStart, cfg, win: missionEtWindow(tStart, cfg), ...ek }, onProg, stop);
  let hit = cachedDesign(ms, cfg);
  if (!hit) {
    const tStart = tFrom - 86400, D = await is(tStart, { path: true });
    if (!D) return null;                                                      // iptal ya da iş parçacığı yok
    hit = { tStart, design: D, nominal: null }; designCache.set(ck, hit); briefPaths.set(ck, briefJob.lastPath);
  } else if (!briefPaths.has(ck) && !stop()) {
    // hazır tasarımın yolu yalnız çizim içindir: hesaplanamazsa tasarım yine geçerli (şematik çizim kalır)
    await is(hit.tStart, { pathFor: hit.design }).catch(() => null); if (briefJob.lastPath) briefPaths.set(ck, briefJob.lastPath);
  }
  return { D: hit.design, path: briefPaths.get(ck) || null };
}
// roketin rampası: brifinglerin roket adımındaki işaret (ad: roket · rampa)
function padOfRocket(id) { const p = launch.padFor(id), q = (p !== undefined ? p : ui.site) || LEGACY_SITE; return { lat: q.lat, lon: q.lon, name: `${rocketOf(id).short} · ${q.short || padShort((/(Space )?Launch Complex\s+\S+/.exec(q.name) || [q.name])[0])}` }; }
brief = new Briefing({ world, ui, root: $('#app'), latest: () => S.latest, defs: () => S.K && S.K.defs,
  preload: (id) => { const p = launch.padFor(id); ascent.preload(id, p !== undefined ? p : ui.site); },           // seçilen roket ve rampası: kalkış beklemeden açılsın
  live: briefDesign, liveStop: () => briefJob.drop(),
  padOf: padOfRocket,                                                                          // roket adımı: rampa işareti
  current: () => ({ site: $('#cfgMoonSite').value, date: $('#dateInput').value || DEFAULT_DATE, profile: ui.profileKeyOf(ui.getConfig()), rocket: ui.rocket, vehicle: vehicleMode, landing: landingMode,
    ozel: customSpec(), lander: ui.lander }),
  design: async (sel) => {
    compare.cancel(); scanner.cancel();
    if (sel.rocket === CUSTOM_ID) setCustomRocket(sel.ozel);                   // kullanıcının roketi önce kurulur (ui.setRocket isRocket'a bakar)
    if (sel.rocket !== ui.rocket) applyRocket(sel.rocket);
    ui.setConfig({ ...PROFILES[sel.profile].cfg, moonSite: sel.site, lander: sel.lander || null });
    if (sel.vehicle && sel.vehicle !== vehicleMode) { vehicleMode = sel.vehicle; try { localStorage.setItem('ls19.vehicle', vehicleMode); } catch (e) { /* özel pencere */ } }
    if (sel.landing) setLanding(sel.landing);
    syncLanding();
    try { localStorage.setItem('ls19.rocket', ui.rocket); } catch (e) { /* özel pencere */ }
    await startDesign(sel.date);
  },
  launch: async (how) => {
    await missionReady();
    if (how === 'pad') { ascentThenPlay = true; $('#btnAscent').click(); }
    else if (how === 'orbit') setPlay(true);
    else if (how === 'cine') playCine();
  },
  onClose: () => { if (tasarimHatasi) $('#loading').style.display = 'grid'; } });
briefs.ay = brief;
$('#btnBrief').addEventListener('click', () => { if (!S.designing) { brief.open('new'); brief.go(0); } });
document.querySelectorAll('[data-vehicle]').forEach((b) => b.addEventListener('click', () => setVehicle(b.dataset.vehicle)));
document.querySelectorAll('[data-landing]').forEach((b) => b.addEventListener('click', () => setLanding(b.dataset.landing)));

function fizikIleti(e) {
  const d = e.data;
  if (d.type === 'designProgress') {
    $('#loadMsg').textContent = d.msg; if (d.frac != null) $('#loadBar').style.width = (100 * d.frac).toFixed(0) + '%';
    ui.designLog(d.msg);
    return;
  }
  if (d.type === 'error') { designFailed(d.msg); return; }
  if (S.designing && d.type === 'state') return;                  // yeni tasarım kurulurken eski görevin durumları
  if (d.type === 'ready') {
    insState = null;                                              // yeni görev: giriş durumu ilk durum iletisinden yeniden alınır
    S.designing = false;
    // ana iş parçacığı da aynı başlangıçtan aynı canlı efemerisi kurar (deterministik: worker ile birebir)
    const lv = makeLive(S.K.spk, S.K.pck, S.K.eo, d.tStart);
    missionSrc = lv; ui.live = lv;
    if (S.MODE === 'sky' && skySrc) { E.setProvider(skySrc.prov); world.live = skySrc; } else world.live = lv; S.DESIGN = d.design; world.setMoonSite(setViewSite(d.design)); ui.setDesign(d.design, d.startMs); goodDate = pendingDate; kurulan = { cfg: d.design.cfg || ui.getConfig(), vehicle: vehicleMode }; rocketOk = ui.rocket; launch.syncRocket(); launch.showDesign(S.DESIGN);
    E.setMoonZone(S.DESIGN.profile === 'HALO' ? 1.25 * S.DESIGN.HALO.stats.raKm : E.SOI_M);
    world.resetTrail(); world.resetDynamic && world.resetDynamic(); world.setDesign(S.DESIGN);
    const ce = designCache.get(cacheKey(d.startMs, S.DESIGN.cfg || ui.getConfig()));
    lastTStart = d.tStart; if (d.type === 'ready') optimalOk = d.optimalOk !== false;
    aymc.gorev({ tStart: lastTStart, design: S.DESIGN, vehicle: vehicleMode });
    syncLanding();
    refreshNominal(d.nominal, ce);
    refreshCompare();
    if (brief) brief.onReady(S.DESIGN);
    preloadLaunch();
  }
  if (d.type === 'ready' || d.type === 'restarted') {
    manual.throttle = 0; modGoster('PRO');                        // worker yeni görevde elle kumandayı sıfırlar (newMission): düğmeler de
    ui.reset(d.plan, d.t0, S.DESIGN.LAUNCH.t_launch);
    if (d.type === 'restarted') cinema.onRestarted();
    world.resetTrail(); world.resetDynamic && world.resetDynamic();
    if (d.type === 'ready') revealAt = performance.now() + 1500; else $('#loading').style.display = 'none';      // yeni görev: örtü ilk gerçek kare bitince kalkar (frame › reveal)
    if (d.seek) { const on = d.play !== false; if (S.running !== on) setPlay(on); }
    else { S.running = false; setBtn($('#btnPlay'), 'play', 'Başlat'); }
    if (d.type === 'ready' && !urlApplied) { urlApplied = true; applyUrlParams(); { const B = briefFor(labui.page), ent = briefEntered.has(labui.page), bk = B && briefKind({ search: ent ? '' : tamAdres().search, visited: B.seen(), view: S.VIEW, exp: labui.page, entered: ent, briefed: briefed() }); if (bk) B.open(bk); } initHistory(); if (new URLSearchParams(location.search).get('prefetch') === '1') initSky(); if (narrowScreen() && S.VIEW === 'lab') $('#labPanel').classList.add('open'); }      // telefon: ilk açılışta deney paneli açık (hangi deney, geri dönüş görünsün)
    if (d.type === 'ready' || !d.seek) { goruntuAcik = true; goruntuGunu(true); }        // adresin görünümü uygulandıktan sonra: açılışta yalnız bir günün görüntüsü istenir
    if (d.type === 'ready') { syncAyUrl(); send({ cmd: 'arka', on: S.MODE === 'sky' }); }          // iş parçacığı yenilenmiş olabilir
    ayRefresh();
  } else if (d.type === 'state') {
    S.latest = d;
    if (nomGudum && d.landing && d.landing !== nomGudum) refreshNominal(null, designCache.get(cacheKey(S.START_MS, S.DESIGN.cfg || ui.getConfig())));
    adimBitti(d);
    if (!insState && Math.abs(d.t - ui.t0) < 1) insState = { t: d.t, r: d.r.slice(), v: d.v.slice() };   // yörüngeye giriş durumu (kalkış canlandırmasının varış noktası)
    if (d.nbody !== undefined && chkNbody.checked !== d.nbody) chkNbody.checked = d.nbody;          // durum iletisi saniyede ~60: DOM sorgusu önbellekte
    if (d.trail && (d.trail.length || d.trailReset)) withMission(() => { world.addTrail(d.trail, d.trailReset); ui.addSamples(d.trail, d.trailReset); });
    if (d.events && d.events.length) ui.addEvents(d.events);
    ui.onState(d);
    if (cinema.on && ((d.events && d.events.length) || (d.disp && d.disp.length))) cinema.onEvents(d.events || [], d.disp || []);   // fragman alt yazıları
    otopilotBildirildi(d.auto);
  }
}

let lastUpd = 0, lastSkyHud = 0, lastSatTab = 0;
// Uyarlanır çizim çözünürlüğü (perfgov.js): kare süresi sürekli yüksekse piksel oranı kademeli düşer. Kapalı: ?adapt=0, otomasyon (webdriver), sinematik kip (post hattı kendi kalitesini yönetir)
const gov = new PixelGovernor({ max: world.prMax, min: floorRatio(world.prMax) });          // taban: yüksek yoğunluklu ekranda en çok %25 düşüş (pikselleşme yok)
const govOn = !navigator.webdriver && new URLSearchParams(location.search).get('adapt') !== '0';
// uydu/asteroit noktalarının ekrandaki boyu: geçerli oran / en yüksek oran
function scaleDots() { const k = gov.r / world.prMax; if (S.sats) S.sats.setPixelScale(k); if (S.asts) S.asts.setPixelScale(k); }
function applyPixelRatio(r) { world.setPixelRatio(r); scaleDots(); }
// ?olcum=1: cihazda başarım okuması (perfhud.js; yalnız bu parametreyle yüklenir)
let perfHud = null;
if (new URLSearchParams(location.search).get('olcum') === '1') import('./perfhud.js').then((m) => { perfHud = new m.PerfHud(world); }).catch(() => {});
// Çizim hızı (karehizi.js): durağan sahne seyrek çizilir, kullanıcı dokununca ya da sahne hareket edince hemen tam hıza döner. ?kare=tam: her zaman ekran hızında
const kareHizi = new KareHizi(), KARE_TAM = new URLSearchParams(location.search).get('kare') === 'tam';
{
  const kart = () => document.body.classList.contains('rs-open'), dokun = (e) => { if (!kart() || e.type === 'resize') kareHizi.dokun(performance.now()); };          // roket kartı sahneyi örter: karttaki hareket sahneyi hızlandırmaz
  for (const k of ['pointerdown', 'pointerup', 'wheel', 'keydown', 'click', 'input', 'change', 'resize', 'popstate']) window.addEventListener(k, dokun, { passive: true, capture: true });
  window.addEventListener('pointermove', (e) => { if (e.buttons) dokun(); }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', dokun);
}
function kareHali() {
  return sahneHali({ kart: document.body.classList.contains('rs-open'), akiyor: KARE_TAM || !!revealAt || !!(exporter && exporter.busy) || cinema.on || ascent.active || world.akiyor, brifing: !!briefOn(), gorev: S.MODE === 'mission', ucuyor: S.running, bitti: !!(S.latest && S.latest.done),
    hiz: clock.paused ? 0 : clock.rate, merkez: merkezde(), kamera: world.cam.mode, uzaklik: world.cam.dist });
}
function frame(now) {
  if (!kareHizi.ciz(now, kareHali())) return;
  const dtMs = now - lastFrame, dt = Math.max(0, Math.min(0.1, dtMs / 1000)); lastFrame = now;          // ≥ 0: dışa aktarımın sanal saatinden dönüşte (vclock.js) bir kez geri gidebilir
  if (govOn && !cinema.on && !S.designing && !document.hidden) { const r = gov.tick(dtMs, now, !!world.tilesBusy || kareHizi.seyrek); if (r) applyPixelRatio(r); }
  if (S.MODE === 'sky' && S.K && (S.skyui || merkezde()) && !S.designing) {
    const ms = clock.nowMs(); skyT = tOfUtcMs(ms);
    if (ensureSky(skyT)) skyFrame(ms, now, dt);
  } else if (ascent.active && S.latest) {                          // kalkış canlandırması: worker duraklatılmış, ana iş parçacığı oynatır
    const x = ascent.tick(dt);
    if (x) { world.update(x, { dtReal: dt, stage: 0, debris: [], local: null, drAxis: null }); ui.hud(ascent.hud || x, now); }
  } else if (S.latest) {
    world.update(S.latest, { dtReal: dt, stage: S.latest.stage, debris: S.latest.debris, local: S.latest.local, drAxis: S.latest.drAxis });
    // uydular ve asteroitler Ay görevi alanında çizilmez (yalnız Canlı Gökyüzü'nde)
    if (S.sats && world.eye) { S.sats.obsView = false; S.sats.update(S.latest.t, world.eye, world.camera, canvas, false, false); }
    if (S.asts) { S.asts.hideAll(); S.astui.update(null); }
    if (S.tracker) S.tracker.hideAll();
    ui.hud(S.latest, now);
    if (now - lastAy > 500) ayRefresh();                          // Ay görevi adım özetleri: saniyede 2 kez yeter (değişmeyen metin yeniden yazılmaz)
  }
  { const B = briefOn(); if (B && S.MODE === EXPERIMENTS[B.id].engine && !ascent.active) B.frame(dt); }
  // Laboratuvar merkezi: görev motoru arkada çalışır ama aracın işareti, yörünge çizgileri ve izi görünmez (sahne her karede yeniden görünür yapar: burada kare sonunda)
  if (S.MODE === 'mission' && vehHidden()) {                                     // Ay görevinde de: kullanıcı görev kurana dek araç yok
    world.gorevGizle();
    // araca bakan kamera (otomatik ya da araç kipi) gizli aracın yerinden (180 km) boş ufka bakmasın: ana sayfada ve görev kurulmadan Dünya'nın bütünü;
    // görev kurulunca (setVehReady) ya da kurulu göreve dönünce (aşağıda) otomatik kameraya döner
    if (!briefOn() && (world.cam.auto || world.cam.mode === 'VEHICLE')) Object.assign(world.cam, { mode: 'EARTH', dist: 26000, el: 0.35, az: world.cam.az || 0.6, auto: false, vehWait: true });
  } else if (S.MODE === 'mission' && vehReady && world.cam.vehWait && !ascent.active && !cinema.on && !briefOn()) Object.assign(world.cam, { auto: true, key: '', vehWait: false });
  // görev motorunda ilk durum gelmeden, gökyüzü motorunda ilk skyFrame'den önce sahne konumlanmamıştır (Dünya ve Ay ince ağları ufuk bandı ve LOD olmadan, ~2,2 M üçgen): o kare çizilmez
  const placed = S.MODE === 'sky' ? skyPlaced : ascent.active || !!S.latest;           // gökyüzü: skyFrame en az bir kez çalıştı (efemeris kurulu)
  if (!S.designing && placed) { world.render(); staleCleared = false; }
  else if (S.MODE === 'sky' && !placed && !staleCleared) { world.renderer.clear(); staleCleared = true; }    // gökyüzü ilk kez kuruluyor (efemeris iniyor): görev motorunun son karesi asılı kalmasın                     // tasarım sırasında katman her şeyi örtüyor: işlemci tasarıma kalsın
  if (!primed && !S.designing && placed && S.MODE === 'mission') { primed = true; world.primeHidden(); }     // alevler vb. uçuş ortasında ilk kez görünecek nesneler: ilk çizim ilk görev karesinde (açılışta örtü altında; scene.js)
  if (S.MODE === 'mission' && merkezde() && merkezGokte()) { syncWorkspace(false); return; }          // örtü, gökyüzü motorunun ilk karesinden sonra kalkar
  if (revealAt && !S.designing && (placed || now > revealAt) && !(placed && (world.modelWait() | world.moonTexWait()) && now < revealAt + 15000)) reveal(placed);     // Araç görünüyorsa ertelenen modeller, Ay'a yakın açılışta ertelenen Ay dokuları beklenir (en çok 15 sn; scene.js modelWait, startMoonLo); ikisi de denetlenir (|) ki gerekeni hemen başlasın. Yalnız konumlanmış sahnede: öncesinde Ay sıfır noktasında, yakın sanılırdı
  if (perfHud) perfHud.frame(now, dtMs, kareHizi);
}
// Yükleme örtüsünü kaldır. İlk gerçek karenin GPU işi (gölgelendiricilerin ve dokuların ilk kullanımı) örtünün altında bitsin diye 1×1 okumayla beklenir:
// yoksa örtü kalktıktan sonra ilk kareler sırada birikip sayfa saniyelerce donmuş görünüyordu (docs/performans.md §16). Durum 1,5 sn içinde gelmezse beklemeden kalkar.
let revealAt = 0, primed = false, staleCleared = false;
function reveal(drawn) {
  revealAt = 0;
  if (drawn) { try { const gl = world.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } catch (e) { /* bağlam kaybı: beklemeden kaldır */ } }
  $('#loading').style.display = 'none';
  world.revealed(); world.netTurn().then(() => { world.startModels(); world.startMoonLo(); });                                       // ertelenen araç modelleri ve Ay dokuları (scene.js): ilk görüntüden sonra
}
// Canlı Gökyüzü karesi (efemeris kurulu iken)
let skyPlaced = false, skyWarm = null;
function skyFrame(ms, now, dt) {
    skyPlaced = true;
    world.updateSky(skyT, { dtReal: dt });
    if (skyWarm && skyWarm.length) { world.warm(skyWarm); skyWarm = []; }        // initSky: katman programları gökyüzü ışıklarıyla
    const t = skyT, full = !!world.full, eye = world.eye;
    if (merkezde()) {                                                                // deney merkezi: yalnız Dünya, Ay ve gökyüzü
      if (S.sats && eye) { S.sats.obsView = false; S.sats.update(t, eye, world.camera, canvas, false, false); }
      if (S.asts) { S.asts.hideAll(); S.astui.update(null); }
      if (S.tracker) S.tracker.hideAll();
      if (now - lastSkyHud > 200) { lastSkyHud = now; goruntuGunu(); }
      return;
    }
    if (eye) {
      S.sats.suppressLabel = (id) => S.tracker.has(id); S.sats.obsView = world.cam.mode === 'OBS';
      // Laboratuvar'daki gökyüzü deneyleri Canlı Gökyüzü'nün takip ve gözlemci etiketlerini göstermez; uydu bulutu yalnız Çarpma riski'nde (konusu uydular).
      // "Canlı göster" ayarına (sats.enabled) dokunulmaz: Canlı Gökyüzü'ne dönünce eski hâli gelir.
      const labExp = S.VIEW === 'lab' ? labui.page : null, showSats = !labExp || labExp === 'carpma';
      S.sats.update(t, eye, world.camera, canvas, showSats && !full, showSats && !full);
      S.asts.update(t, eye, world.camera, canvas, full); S.astui.update(eye);
      if (briefs.lagrange && briefs.lagrange.active) S.asts.hideAll();                // Lagrange brifingi: asteroit bulutu Güneş–Dünya noktalarını örtüyordu
      S.tracker.update(t, eye, world.camera, canvas, !labExp, full);
    }
    loadMoonSats(t);
    if (now - lastSkyHud > 200) { lastSkyHud = now; goruntuGunu(); S.skyui.hud(t, ms); S.launchcal.tick(); ui.pickTick(t, now); S.tracker.computePasses(); }
    if (ui.skyTab === 'uydular' && now - lastSatTab > 400) { lastSatTab = now; ui.satTab(t); }
    if (updater && now - lastUpd > 5000) { lastUpd = now; S.astui.renderUpdater(updater); }
}
requestAnimationFrame(kareDongusu(frame));                                       // bir karedeki hata döngüyü durdurmaz (kare.js)

// ------------------------------------------------------------------ kontroller
kurKumanda();
kurKamera();
kurKaynaklar();
kurKlavye();

// olaya atla: görev baştan, hedef ana kadar hızlı (ekransız) koşulur — fizik deterministik
ui.onSeek = (t) => send({ cmd: 'seek', t });
// ------------------------------------------------------------------ profil karşılaştırması (yörünge optimizasyonu görünümü)
const compare = new ProfileCompare({ ui, cachedDesign, designCache, cacheKey, tOfUtcMs, missionEtWindow });
const refreshCompare = (status) => compare.refresh(status);
ui.onCompare = () => compare.run();
ui.onProfile = (key) => {
  if (!PROFILES[key] || S.designing) return;
  compare.cancel();
  ui.setConfig(PROFILES[key].cfg);
  startDesign($('#dateInput').value || DEFAULT_DATE);
};
function applyUrlParams() {
  const q = tamAdres().searchParams;
  const cam = secenekParam(q, 'cam', ['AUTO', ...Object.keys(CAM_DEFAULT)]), seek = sayiParam(q, 'seek'), wp = sayiParam(q, 'warp', 0);      // geçersiz değer yok sayılır (girdi.js)
  if (cam) setCam(cam);
  if (seek != null) send({ cmd: 'seek', t: seek });
  if (wp) setWarp(wp);
  if (q.get('play') === '1' && seek == null) setPlay(true);
  // ?mode=sky | lab [&exp=ay|saptirma]; eski adresler: ?mode=mission → Laboratuvar › Ay görevi, ?tab=<görev sekmesi> → Ay görevi, ?tab=saptirma → saptırma
  // yer adresten ya da (yenilemede) geçmiş kaydından gelir; önceki ziyaretin yeri hatırlanmaz: yeni açılış ana sayfadan başlar
  const tab = q.get('tab');
  const r = resolveView({ mode: q.get('mode'), exp: q.get('exp'), tab, tabOwner: (t) => (ui.isSkyTab(t) ? 'sky' : ui.isMissionTab(t) ? 'mission' : null) });
  if (r) setWorkspace(r.view, false, r.exp); else syncWorkspace(false);                     // değer yok: açılış deney merkezi (HTML ilk durumu; motor ve araç görünürlüğü eşlenir)
  if (tab) ui.setTab(tab);
  const sc = secenekParam(q, 'skycam', Object.keys(SKY_CAM)); if (sc) setSkyCam(sc);
  // paylaşılan kurgu: #kurgu=… (adresin # kısmı sunucuya gitmez); ?cine= ile açılışta oynar, yoksa Yapımcı masası açılır
  const hp = new URLSearchParams(location.hash.slice(1)), hk = hp.get('kurgu'), kurgu = paylasilanKurgu(hk);
  uydumPaylasilanAyarla(paylasimCoz(hp.get('uydu')));                             // bağlantıdaki kullanıcı uydusu (arşiv adresi; usersat.js)
  if (q.get('cine') && seek == null) setTimeout(() => playCine({ scale: Math.max(0.2, parseFloat(q.get('cine')) || 1) }), 800);       // ?cine=1: açılışta sinematik gösterim (sayı: süre ölçeği)
  else if (kurgu) setTimeout(() => openDesk(), 800);
}
kurPaneller();
window.LS19 = { get brief() { return brief; }, briefs, world, ui, send, ascent, setCam, setPlay, cinema, desk, link, exportHost, openExport, focusOn, setWorkspace, setSkyCam, clock, followSat, lookAtSat, labui, openLab, aymc, ayabort, lagrange, compare, get mode() { return S.MODE; }, get view() { return S.VIEW; }, get skyT() { return skyT; }, get deflect() { return deflect; },
  get sats() { return S.sats; }, get asts() { return S.asts; }, get astui() { return S.astui; }, get updater() { return updater; }, get tracker() { return S.tracker; }, get skyui() { return S.skyui; }, get launches() { return S.launches; } };
window.ROCSIM = window.LS19;

// modüller çalıştı: açılış bekçisi (index.html) susar; açılış verisi inmezse nedeni ve "Sayfayı yenile" yine onunla gösterilir
window.LS19_ACILIS.hazir();
boot().catch((err) => { window.LS19_ACILIS.hata(/fetch|load|network|http|json|\b[45]\d\d\b/i.test(err.message) ? 'veri' : 'kod', err.message); console.error(err); });
