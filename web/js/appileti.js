// Fizik iş parçacığının iletileri: tasarım ilerlemesi, yeni görev (ready), baştan başlama (restarted) ve uçuş durumu (state).
import * as E from './engine.js';
import { S } from './appstate.js';
import { makeLive } from './live.js';
import { setViewSite } from './moonsite.js';
import { $ } from './uiutil.js';
import { urlApplied, ilkAcilis } from './appadres.js';
import { preloadLaunch } from './apparac.js';
import { brief } from './appaybrif.js';
import { syncAyUrl } from './appaylink.js';
import { world, chkNbody } from './appekran.js';
import { cinema, adimBitti } from './appfilm.js';
import { ui, aymc, send, ayRefresh } from './appfizik.js';
import { gorevKaynagi, skySrc, withMission } from './appgok.js';
import { girisSil, girisKaydet } from './appkalkis.js';
import { ortuyuBeklet } from './appkare.js';
import { manual, modGoster, setPlay, oynatmaDurdu, otopilotBildirildi } from './appkumanda.js';
import { goruntuAc } from './appmotor.js';
import { refreshNominal, nomGudum } from './appnominal.js';
import { launch, compare } from './approket.js';
import { gorevKuruldu, ucusKuruldu, lastTStart, vehicleMode, syncLanding } from './appsecim.js';
import { tasarimIlerledi, designFailed, designCache, cacheKey } from './apptasarim.js';

export function fizikIleti(e) {
  const d = e.data;
  if (d.type === 'designProgress') { tasarimIlerledi(d.msg, d.frac); return; }
  if (d.type === 'error') { designFailed(d.msg); return; }
  if (S.designing && d.type === 'state') return;                  // yeni tasarım kurulurken eski görevin durumları
  if (d.type === 'ready') gorevGeldi(d);
  if (d.type === 'ready' || d.type === 'restarted') {
    manual.throttle = 0; modGoster('PRO');                        // worker yeni görevde elle kumandayı sıfırlar (newMission): düğmeler de
    gorevBasinda(d);
  } else if (d.type === 'state') durumGeldi(d);
}
const onbellekKaydi = (ms) => designCache.get(cacheKey(ms, S.DESIGN.cfg || ui.getConfig()));

function gorevGeldi(d) {
  girisSil();
  S.designing = false;
  // ana iş parçacığı da aynı başlangıçtan aynı canlı efemerisi kurar (deterministik: worker ile birebir)
  const lv = makeLive(S.K.spk, S.K.pck, S.K.eo, d.tStart);
  gorevKaynagi(lv); ui.live = lv;
  if (S.MODE === 'sky' && skySrc) { E.setProvider(skySrc.prov); world.live = skySrc; } else world.live = lv;
  S.DESIGN = d.design; world.setMoonSite(setViewSite(d.design)); ui.setDesign(d.design, d.startMs);
  gorevKuruldu(d); launch.syncRocket(); launch.showDesign(S.DESIGN);
  E.setMoonZone(S.DESIGN.profile === 'HALO' ? 1.25 * S.DESIGN.HALO.stats.raKm : E.SOI_M);
  world.resetTrail(); world.resetDynamic && world.resetDynamic(); world.setDesign(S.DESIGN);
  const ce = onbellekKaydi(d.startMs);
  ucusKuruldu(d);
  aymc.gorev({ tStart: lastTStart, design: S.DESIGN, vehicle: vehicleMode });
  syncLanding();
  refreshNominal(d.nominal, ce);
  compare.refresh();
  if (brief) brief.onReady(S.DESIGN);
  preloadLaunch();
}
// uçuş görevin başında (yeni görev) ya da istenen anda (baştan başlat, olaya atla)
function gorevBasinda(d) {
  const yeni = d.type === 'ready';
  ui.reset(d.plan, d.t0, S.DESIGN.LAUNCH.t_launch);
  if (!yeni) cinema.onRestarted();
  world.resetTrail(); world.resetDynamic && world.resetDynamic();
  if (yeni) ortuyuBeklet(); else $('#loading').style.display = 'none';
  if (d.seek) { const on = d.play !== false; if (S.running !== on) setPlay(on); }
  else oynatmaDurdu();
  if (yeni && !urlApplied) ilkAcilis();
  if (yeni || !d.seek) goruntuAc();
  if (d.type === 'ready') { syncAyUrl(); send({ cmd: 'arka', on: S.MODE === 'sky' }); }          // iş parçacığı yenilenmiş olabilir
  ayRefresh();
}
function durumGeldi(d) {
  const olay = d.events && d.events.length;
  S.latest = d;
  if (nomGudum && d.landing && d.landing !== nomGudum) refreshNominal(null, onbellekKaydi(S.START_MS));
  adimBitti(d);
  girisKaydet(d);
  if (d.nbody !== undefined && chkNbody.checked !== d.nbody) chkNbody.checked = d.nbody;          // durum iletisi saniyede ~60: DOM sorgusu önbellekte
  if (d.trail && (d.trail.length || d.trailReset)) withMission(() => { world.addTrail(d.trail, d.trailReset); ui.addSamples(d.trail, d.trailReset); });
  if (olay) ui.addEvents(d.events);
  ui.onState(d);
  if (cinema.on && (olay || (d.disp && d.disp.length))) cinema.onEvents(d.events || [], d.disp || []);   // fragman alt yazıları
  otopilotBildirildi(d.auto);
}
