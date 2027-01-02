// Fizik iş parçacığı, görev arayüzü (UI) ve Laboratuvar › Ay görevi'nin okumaları: adım özetleri, görev iptali, dağılım denemesi.
import * as E from './engine.js';
import { S } from './appstate.js';
import { UI } from './ui.js';
import { PROFILES } from './design.js';
import { STAGES as MISSION_STAGES } from './mission.js';
import { AyUI } from './ayui.js';
import { AyMC } from './aymc.js';
import { AyAbort } from './ayabort.js';
import { siteOf } from './moonsite.js';
import { FizikIsci } from './fizikisci.js';
import { workerOpts } from './i18n.js';
import { ayLinkNow, ayLinkUrl, openAyLink } from './appaylink.js';
import { world } from './appekran.js';
import { fizikIleti } from './appileti.js';
import { lastTStart, optimalOk, landingMode, vehicleMode } from './appsecim.js';
import { designFailed, pendingDate } from './apptasarim.js';

let fizik, ui, ayui, ayabort, aymc;
export { fizik, ui, ayui, ayabort, aymc };
export const send = (m) => fizik.gonder(m);
export const bastanUcur = () => fizik.bastan({ landing: landingMode });          // Baştan başlat / Baştan uçur: ölmüş iş parçacığı yenilenir
// uçuş sırasında yakalanmamış hata: son durumla taşınır (gösterge her karede ondan çizilir), durum satırında yazar; fizik sürüyorsa sonraki durum iletisi siler
function ucusSorunu(m) {
  console.error('Fizik iş parçacığı:', m);
  if (S.latest) S.latest = { ...S.latest, status: 'Uçuş hesabı hata verdi, görev durdu. Baştan başlat ya da Görev adımından yeniden tasarla.' };
}

// Laboratuvar › Ay görevi: dört adımın özetleri ve sonuç kartı (ayui.js). Yalnız durumu okur; "Baştan uçur" görev çubuğundaki Baştan başlat ile aynı komuttur
function ayArayuzu() {
  return new AyUI({ ui, restart: bastanUcur,
    link: (gudum) => { const o = ayLinkNow(gudum); return o ? { qs: String(new URLSearchParams(o)), url: ayLinkUrl(o) } : null; },
    open: (qs) => openAyLink(qs), site: () => (S.DESIGN ? siteOf(S.DESIGN).name : ''), urlOf: (qs) => ayLinkUrl(Object.fromEntries(new URLSearchParams(qs))) });
}
// görev iptali okumasının gördüğü uçuş (yoksa null)
function iptalGirdisi() {
  if (!(S.latest && S.DESIGN && !S.designing)) return null;
  return { tStart: lastTStart, state: S.latest, stages: S.DESIGN.STAGES || MISSION_STAGES, halo: S.DESIGN.profile === 'HALO', utc: (t) => E.utcString(t).slice(0, 16) + ' UTC' };
}
const tasarimProfili = () => ui.profileKeyOf(S.DESIGN.cfg || ui.getConfig());
function dagilimGirdisi() {
  if (!S.DESIGN || S.designing) return null;
  return { tStart: lastTStart, design: S.DESIGN, landing: optimalOk ? landingMode : 'zem', optimalOk, vehicle: vehicleMode, profileName: (PROFILES[tasarimProfili()] || {}).name };
}
export function kurFizik() {
  fizik = new FizikIsci({ ac: () => new Worker(new URL('./worker.js', import.meta.url), workerOpts()), ileti: (e) => fizikIleti(e),
    sorun: (m) => { if (S.designing) designFailed(m); else ucusSorunu(m); } });
  ui = new UI(world, send);
  ayui = ayArayuzu();
  ayabort = new AyAbort({ get: iptalGirdisi });                                       // Uçuş: görev iptali okuması (ayrı iş parçacığı; canlı uçuşa dokunmaz)
  aymc = new AyMC({ get: dagilimGirdisi });                                           // Sonuç: dağılım denemesi (Monte Carlo; ayrı iş parçacıkları, canlı uçuşa dokunmaz)
}

// son durum iletisinin Ay görevi kartlarına giden bölümü
function ucusOzeti(L) {
  if (!L) return { done: false, result: null, met: null, started: false, flown: null, dvUsed: null };
  return { done: !!L.done, result: L.result, met: S.DESIGN ? L.t - S.DESIGN.LAUNCH.t_launch : null, started: L.t > ui.t0 + 1, flown: L.landing, dvUsed: L.dv * 1000 };
}
function ayState() {
  const D = S.DESIGN, p = PROFILES[D ? tasarimProfili() : ui.profileKeyOf(ui.getConfig())], hazir = !!D && !S.designing, ilk = D && D.STAGES && D.STAGES[0];
  return { profileName: p ? p.name : 'Özel', dateISO: hazir ? E.utcString(D.LAUNCH.t_launch).slice(0, 10) : pendingDate, designing: S.designing, ready: hazir && fizik.kuruldu, running: S.running,
    ...ucusOzeti(S.latest), vehicle: vehicleMode, landing: landingMode, optimalOk, rocket: ilk ? ilk.rocket : null };
}
export let lastAy = 0;
export function ayRefresh() { lastAy = performance.now(); ayui.update(ayState()); }
