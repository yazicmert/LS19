// Kameralar: görev motorunun kamera düğmeleri, Canlı Gökyüzü kameraları, uydu izleme ve seçilen cisme odaklanma.
import * as E from './engine.js';
import { S } from './appstate.js';
import { attachCanvasInput } from './canvasinput.js';
import { dunyaNoktasi } from './gozlemci.js';
import { $ } from './uiutil.js';
import * as PS from './passes.js';
import { t as tr } from './i18n.js';
import { tarih, saat, fark } from './gecissaati.js';
import { setWorkspace } from './appalan.js';
import { world, curT, clock, canvas } from './appekran.js';
import { ui } from './appfizik.js';
import { merkezde } from './appmotor.js';
import { tOfUtcMs } from './appzaman.js';

export const CAM_DEFAULT = { VEHICLE: { dist: 0.06, el: 0.2, az: -2.3 }, EARTH: { dist: 30000, el: 0.35, az: 0.4 }, MOON: { dist: 8000, el: 0.35, az: 0.6 },
  SYSTEM: { dist: 900000, ref: 900000, el: 1.05, az: -1.2 }, EMB: { dist: 32000, el: 0.5, az: -0.6 }, SOLAR: { dist: 6.0e8, el: 1.2, az: -1.0 }, SITE: {} };
export const SKY_CAM = { EARTH: { dist: 36000, el: 0.45, az: 0.6 }, MOON: { dist: 9000, el: 0.35, az: 0.6 }, SYSTEM: { dist: 900000, ref: 900000, el: 1.05, az: -1.2 },
  SOLAR: { dist: 8.5e8, el: 1.05, az: -1.0 }, OBS: { el: 0.4, az: Math.PI } };
export function setCam(mode) {
  document.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('on', b.dataset.cam === mode));
  world.cam.focus = null; world.cam.vehWait = false;                                    // kullanıcı kamera seçti: kendiliğinden değişmez
  if (mode === 'AUTO') { world.cam.auto = true; world.cam.key = ''; return; }
  world.cam.auto = false; world.cam.userFov = false; Object.assign(world.cam, { mode }, CAM_DEFAULT[mode]);
}
// seçilen gezegen ya da uydu etrafında kamera
export function focusOn(focus, dist) {
  document.querySelectorAll('[data-cam]').forEach((b) => b.classList.remove('on'));
  Object.assign(world.cam, { auto: false, userFov: false, mode: 'FOCUS', focus, dist, el: 0.25, az: world.cam.az || 0.5 });
  if (S.MODE === 'sky' && S.skyui) S.skyui.setCamButtons('');                       // Canlı Gökyüzü kamera düğmeleri: hiçbiri seçili değil
}

// ---------------------------------------------------------------- Canlı Gökyüzü
// gözlemci kamerası: küresel Dünya yüzeyinde (çizimle uyumlu), yerel doğu/başucu yönleri
export function obsPose(t) {
  // gerçek gözlemci: WGS-84 noktası ve jeodezik dikey (geçiş tablosunun az/el'iyle aynı geometri). Gözlemci kipinde Dünya küresi çizilmez.
  const { eye, up, east } = S.tracker.obsTrue(t);
  return { eye, up, east, yer: S.tracker.observer };
}
export function setSkyCam(mode) {
  if (S.MODE !== 'sky' || merkezde()) setWorkspace('sky');
  Object.assign(world.cam, { mode, focus: null, lookFn: null, auto: false, userFov: false }, SKY_CAM[mode] || {});
  if (mode === 'EARTH') {                                        // gözlemcinin üstünden başla (Dünya döndüğü için ICRF yönü)
    const d = E.unit(S.tracker.obsIcrf(curT() || tOfUtcMs(clock.nowMs())));
    Object.assign(world.cam, { az: Math.atan2(d[1], d[0]) + 0.35, el: Math.asin(d[2]) * 0.85 });
  }
  S.skyui.setCamButtons(mode);
}
export function followSat(id, dist = 60) {
  if (S.MODE !== 'sky' || merkezde()) setWorkspace('sky');
  // konumu bilinmeyen uyduya kilitlenilmez (kamera Dünya'nın merkezine düşerdi); veri sonradan kesilirse son konumda kalınır
  let son = S.tracker.icrfOf(id, curT());
  if (!son) { S.skyui.toast(S.sats.byId ? tr('{0}: güncel yörünge verisi yok', S.tracker.name(id)) : tr('Uydu verisi henüz yüklenmedi.')); return; }
  const i = S.sats.indexOf(id); if (i >= 0) S.sats.select(i);
  focusOn({ kind: 'sat', fn: (tt) => (son = S.tracker.icrfOf(id, tt) || son), R: S.sats.boyM(id) / 2000 }, dist); S.skyui.setCamButtons('');
}
export function lookAtSat(id) {
  setSkyCam('OBS');
  const s = S.tracker.state(id, clock.nowMs());
  world.cam.lookFn = (tt) => { const st = S.tracker.state(id, E.utcMsFromT(tt)); return st && st.el > 0 ? S.tracker.icrfOf(id, tt) : null; };
  if (!s || !(s.el <= 0)) return;
  ufukAltinda(id);
  Object.assign(world.cam, { az: s.az * Math.PI / 180, el: 0.15 });
}
// Güneş, Ay ve gezegenler (efemeristeki sırasıyla): yer merkezli konum; gökyüzünde bak, batınca bırakılır
export const gokYeri = (i, t) => (i === 0 ? E.sunPos(t) : i === 4 ? E.moonPos(t) : world.planetGeo(i, t));
export function lookAtGok(i) {
  setSkyCam('OBS');
  world.cam.lookFn = (tt) => { const p = gokYeri(i, tt), { eye, up } = obsPose(tt); return E.dot(E.sub(p, eye), up) > 0 ? p : null; };
}
// seçilen yere git: gözlemci orada durur, görünüm yerden bakışa geçer
export function yereGit(o) { if (S.tracker.setObserver(o)) setSkyCam('OBS'); }
// Dünya'ya dokunarak yer seçme: açıkken ilk dokunuş (sürükleme değil) seçer, Esc ya da aynı düğme vazgeçer
let yerSecimi = false;
export const yerSeciliyor = () => yerSecimi;
export function yerSec(ac) {
  yerSecimi = ac && !yerSecimi; document.body.classList.toggle('yer-secimi', yerSecimi); $('#obsHarita').setAttribute('aria-pressed', yerSecimi);
  if (yerSecimi) { setSkyCam('EARTH'); S.skyui.paneliCek(); S.skyui.toast('Dünya’yı döndür, görmek istediğin yere dokun. Vazgeçmek için aynı düğmeye yeniden bas.'); }
}
// tuvaldeki nokta (piksel) → seçim açıksa true; Dünya'nın dışına dokunulursa seçim sürer
function yerSecildi(mx, my) {
  if (!yerSecimi) return false;
  if (S.MODE !== 'sky' || merkezde() || world.cam.mode === 'OBS') { yerSec(false); return false; }          // bu arada başka görünüme geçildi
  const g = dunyaNoktasi(world, mx / canvas.clientWidth * 2 - 1, 1 - my / canvas.clientHeight * 2, E.earthIcrfToItrf(curT()));
  if (g) { yerSec(false); yereGit({ name: 'Haritadan seçilen yer', lat: +g.lat.toFixed(4), lon: +g.lon.toFixed(4) }); }
  return true;
}
// uydu şimdi görünmüyor: bir sonraki geçişi söylenir
function ufukAltinda(id) {
  const np = S.tracker.passes.find((p) => p.id === +id && p.rise && p.rise.ms > Date.now()), yer = S.tracker.observer;
  S.skyui.toast(`${S.tracker.name(id)} şu an ufkun altında.` + (np ? ` Sonraki geçiş ${tarih(np.rise.ms, yer, { weekday: 'short' })} ${saat(np.rise.ms, yer)} (${fark(np.rise.ms, yer)}), ${PS.compass(np.rise.az)} yönünden.` : ''));
}
export function kurKamera() {
  document.querySelectorAll('[data-cam]').forEach((b) => b.addEventListener('click', () => setCam(b.dataset.cam)));
  attachCanvasInput(canvas, { world, ui, curT, focusOn, followSat, lookAtSat, setCam, setSkyCam, yerSecildi });                 // fare: sürükle döndür, tekerlek yakınlaştır
}
