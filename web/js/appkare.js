// Kare döngüsü: hangi motorun karesi çizilir, çizim hızı ve çözünürlüğü, yükleme örtüsünün kalkışı.
import { S } from './appstate.js';
import { EXPERIMENTS } from './labui.js';
import { kareDongusu } from './kare.js';
import { KareHizi, sahneHali } from './karehizi.js';
import { PixelGovernor, floorRatio } from './perfgov.js';
import { $ } from './uiutil.js';
import { syncWorkspace } from './appalan.js';
import { vehHidden, vehReady } from './apparac.js';
import { briefOn } from './appbrif.js';
import { world, clock } from './appekran.js';
import { exporter, cinema } from './appfilm.js';
import { ui, lastAy, ayRefresh } from './appfizik.js';
import { skyFrame, skyPlaced, gokAni, ensureSky, skyT, katmanlariGizle } from './appgok.js';
import { ascent } from './appkalkis.js';
import { merkezde, merkezGokte } from './appmotor.js';
import { tOfUtcMs } from './appzaman.js';

let lastFrame = performance.now(), perfHud = null;
// Uyarlanır çizim çözünürlüğü (perfgov.js): kare süresi sürekli yüksekse piksel oranı kademeli düşer. Kapalı: ?adapt=0, otomasyon (webdriver), sinematik kip (post hattı kendi kalitesini yönetir)
export let gov;
const govOn = !navigator.webdriver && new URLSearchParams(location.search).get('adapt') !== '0';
// uydu/asteroit noktalarının ekrandaki boyu: geçerli oran / en yüksek oran
export function scaleDots() { const k = gov.r / world.prMax; if (S.sats) S.sats.setPixelScale(k); if (S.asts) S.asts.setPixelScale(k); }
export function applyPixelRatio(r) { world.setPixelRatio(r); scaleDots(); }

// Çizim hızı (karehizi.js): durağan sahne seyrek çizilir, kullanıcı dokununca ya da sahne hareket edince hemen tam hıza döner. ?kare=tam: her zaman ekran hızında
const kareHizi = new KareHizi(), KARE_TAM = new URLSearchParams(location.search).get('kare') === 'tam';
const kart = () => document.body.classList.contains('rs-open');
function dokunusuIzle() {
  const dokun = (e) => { if (!kart() || e.type === 'resize') kareHizi.dokun(performance.now()); };          // roket kartı sahneyi örter: karttaki hareket sahneyi hızlandırmaz
  for (const k of ['pointerdown', 'pointerup', 'wheel', 'keydown', 'click', 'input', 'change', 'resize', 'popstate']) window.addEventListener(k, dokun, { passive: true, capture: true });
  window.addEventListener('pointermove', (e) => { if (e.buttons) dokun(); }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', dokun);
}
function kareHali() {
  return sahneHali({ kart: kart(), akiyor: KARE_TAM || !!revealAt || !!(exporter && exporter.busy) || cinema.on || ascent.active || world.akiyor, brifing: !!briefOn(), gorev: S.MODE === 'mission', ucuyor: S.running, bitti: !!(S.latest && S.latest.done),
    merkez: merkezde(), kamera: world.cam.mode, uzaklik: world.cam.dist, yerde: world.cam.mode === 'OBS' && !!world.gozlemYeri && world.camera.fov > 30 });
}

function frame(now) {
  if (!kareHizi.ciz(now, kareHali())) return;
  const dtMs = now - lastFrame, dt = Math.max(0, Math.min(0.1, dtMs / 1000)); lastFrame = now;          // ≥ 0: dışa aktarımın sanal saatinden dönüşte (vclock.js) bir kez geri gidebilir
  if (govOn && !cinema.on && !S.designing && !document.hidden) { const r = gov.tick(dtMs, now, !!world.tilesBusy || kareHizi.seyrek); if (r) applyPixelRatio(r); }
  sahneyiGuncelle(now, dt);
  { const B = briefOn(); if (B && S.MODE === EXPERIMENTS[B.id].engine && !ascent.active) B.frame(dt); }
  aracGorunumu();
  // görev motorunda ilk durum gelmeden, gökyüzü motorunda ilk skyFrame'den önce sahne konumlanmamıştır (Dünya ve Ay ince ağları ufuk bandı ve LOD olmadan, ~2,2 M üçgen): o kare çizilmez
  const placed = S.MODE === 'sky' ? skyPlaced : ascent.active || !!S.latest;           // gökyüzü: skyFrame en az bir kez çalıştı (efemeris kurulu)
  ciz(placed);
  if (S.MODE === 'mission' && merkezde() && merkezGokte()) { syncWorkspace(false); return; }          // örtü, gökyüzü motorunun ilk karesinden sonra kalkar
  if (revealAt && !S.designing && ortuKalkabilir(now, placed)) reveal(placed);
  if (perfHud) perfHud.frame(now, dtMs, kareHizi);
}
// çalışan motorun anı → sahne ve göstergeler
function sahneyiGuncelle(now, dt) {
  if (S.MODE === 'sky' && S.K && (S.skyui || merkezde()) && !S.designing) {
    const ms = clock.nowMs(); gokAni(tOfUtcMs(ms));
    if (ensureSky(skyT)) skyFrame(ms, now, dt);
  } else if (ascent.active && S.latest) {                          // kalkış canlandırması: worker duraklatılmış, ana iş parçacığı oynatır
    const x = ascent.tick(dt);
    if (x) { world.update(x, { dtReal: dt, stage: 0, debris: [], local: null, drAxis: null }); ui.hud(ascent.hud || x, now); }
  } else if (S.latest) {
    world.update(S.latest, { dtReal: dt, stage: S.latest.stage, debris: S.latest.debris, local: S.latest.local, drAxis: S.latest.drAxis });
    katmanlariGizle(S.latest.t);                                   // uydular ve asteroitler Ay görevi alanında çizilmez (yalnız Canlı Gökyüzü'nde)
    ui.hud(S.latest, now);
    if (now - lastAy > 500) ayRefresh();                          // Ay görevi adım özetleri: saniyede 2 kez yeter (değişmeyen metin yeniden yazılmaz)
  }
}
// Laboratuvar merkezi: görev motoru arkada çalışır ama aracın işareti, yörünge çizgileri ve izi görünmez (sahne her karede yeniden görünür yapar: burada kare sonunda)
function aracGorunumu() {
  if (S.MODE === 'mission' && vehHidden()) {                                     // Ay görevinde de: kullanıcı görev kurana dek araç yok
    world.gorevGizle();
    // araca bakan kamera (otomatik ya da araç kipi) gizli aracın yerinden (180 km) boş ufka bakmasın: ana sayfada ve görev kurulmadan Dünya'nın bütünü;
    // görev kurulunca (setVehReady) ya da kurulu göreve dönünce (aşağıda) otomatik kameraya döner
    if (!briefOn() && (world.cam.auto || world.cam.mode === 'VEHICLE')) Object.assign(world.cam, { mode: 'EARTH', dist: 26000, el: 0.35, az: world.cam.az || 0.6, auto: false, vehWait: true });
  } else if (S.MODE === 'mission' && vehReady && world.cam.vehWait && !ascent.active && !cinema.on && !briefOn()) Object.assign(world.cam, { auto: true, key: '', vehWait: false });
}
let staleCleared = false;
export let primed = false;
// tasarım sırasında katman her şeyi örtüyor: çizilmez, işlemci tasarıma kalsın
function ciz(placed) {
  if (!S.designing && placed) { world.render(); staleCleared = false; }
  else if (S.MODE === 'sky' && !placed && !staleCleared) { world.renderer.clear(); staleCleared = true; }    // gökyüzü ilk kez kuruluyor (efemeris iniyor): görev motorunun son karesi asılı kalmasın
  if (!primed && !S.designing && placed && S.MODE === 'mission') { primed = true; world.primeHidden(); }     // alevler vb. uçuş ortasında ilk kez görünecek nesneler: ilk çizim ilk görev karesinde (açılışta örtü altında; scene.js)
}

// ---------------------------------------------------------------- yükleme örtüsü
let revealAt = 0;
export function ortuyuBeklet() { revealAt = performance.now() + 1500; }                    // yeni görev: örtü ilk gerçek kare bitince kalkar; durum 1,5 sn içinde gelmezse beklemeden
// Araç görünüyorsa ertelenen modeller, Ay'a yakın açılışta ertelenen Ay dokuları beklenir (en çok 15 sn; arac3b bekliyor, startMoonLo); ikisi de denetlenir (|) ki
// gerekeni hemen başlasın. Yalnız konumlanmış sahnede: öncesinde Ay sıfır noktasında, yakın sanılırdı
function ortuKalkabilir(now, placed) {
  return (placed || now > revealAt) && !(placed && (world.arac.bekliyor() | world.moonTexWait()) && now < revealAt + 15000);
}
// Yükleme örtüsünü kaldır. İlk gerçek karenin GPU işi (gölgelendiricilerin ve dokuların ilk kullanımı) örtünün altında bitsin diye 1×1 okumayla beklenir:
// yoksa örtü kalktıktan sonra ilk kareler sırada birikip sayfa saniyelerce donmuş görünüyordu (docs/performans.md §16).
function reveal(drawn) {
  revealAt = 0;
  if (drawn) { try { const gl = world.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } catch (e) { /* bağlam kaybı: beklemeden kaldır */ } }
  $('#loading').style.display = 'none';
  world.revealed(); world.netTurn().then(() => { world.arac.modelleriBaslat(); world.startMoonLo(); });                                       // ertelenen araç modelleri ve Ay dokuları (scene.js): ilk görüntüden sonra
}
export function kurKare() {
  gov = new PixelGovernor({ max: world.prMax, min: floorRatio(world.prMax) });          // taban: yüksek yoğunluklu ekranda en çok %25 düşüş (pikselleşme yok)
  // ?olcum=1: cihazda başarım okuması (perfhud.js; yalnız bu parametreyle yüklenir)
  if (new URLSearchParams(location.search).get('olcum') === '1') import('./perfhud.js').then((m) => { perfHud = new m.PerfHud(world); }).catch(() => {});
  dokunusuIzle();
  requestAnimationFrame(kareDongusu(frame));                                       // bir karedeki hata döngüyü durdurmaz (kare.js)
}
