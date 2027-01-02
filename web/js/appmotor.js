// Çizim motoru: Ay görevi (mission) ↔ Canlı Gökyüzü (sky) geçişi, deney merkezinin gösterdiği Dünya ve günün görüntüsü (bulut, mevsim).
import * as E from './engine.js';
import { S } from './appstate.js';
import { israrla } from './israr.js';
import { LAB_HOME } from './labui.js';
import { $ } from './uiutil.js';
import { labui } from './appalan.js';
import { briefOn } from './appbrif.js';
import { clock, world } from './appekran.js';
import { cinema } from './appfilm.js';
import { ui, send } from './appfizik.js';
import { initSky, skyEphHata, ensureSky, gokAni, skyT, skySrc, missionSrc } from './appgok.js';
import { ascent } from './appkalkis.js';
import { SKY_CAM } from './appkamera.js';
import { primed } from './appkare.js';
import { compare } from './approket.js';
import { tOfUtcMs } from './appzaman.js';

// Laboratuvar ana sayfası (deney merkezi) Canlı Gökyüzü'nün Dünya'sını gösterir: gerçek saat, aynı açı, aynı günün bulutları. Görev motoru açılışta arkada
// hazırlanır (ilk karesi örtünün altında, programları derlensin diye); sonra çizim gökyüzü motoruna geçer. Uydu, asteroit ve takvim verisi burada inmez (initSky
// yalnız Canlı Gökyüzü'nde ve gökyüzü deneylerinde). Yılın efemeris parçası inene dek (ya da inmezse) görev motorunun Dünya'sı kalır, dakikada bir yeniden denenir
export const merkezde = () => S.VIEW === 'lab' && labui.page === LAB_HOME;
export const merkezGokte = () => primed && !!S.K && !S.designing && !ascent.active && !ascent.starting && !cinema.on && !briefOn() && performance.now() - skyEphHata > 60000 && ensureSky(tOfUtcMs(clock.nowMs()));
// merkezin kamerası: gökyüzü kamerası Dünya'nın bütününe bakıyorsa o; değilse (gözlemci, Ay, Lagrange noktası…) varsayılan Dünya görünümü. Çıkınca eskisi geri gelir
let merkezCam = false, gokCam = null;
const butunDunya = (c) => c.mode === 'EARTH' && !c.focus && !c.auto && !(c.dist < 12000 || c.dist > 80000);
export function merkezKamera(on) {
  if (on === merkezCam) return; merkezCam = on;
  const c = world.cam;
  if (on) { if (!butunDunya(c)) { gokCam = c; world.cam = { mode: 'EARTH', ...SKY_CAM.EARTH, auto: false, key: '' }; } }
  else if (gokCam) { if (S.MODE === 'sky') world.cam = gokCam; else camStore.sky = gokCam; gokCam = null; }
}

// Gerçek bulutlar (yuzey3b/bulutlar.js) ve mevsim (yuzey3b/mevsim.js) çalışan motorun gününü izler: Ay görevinde kalkış günü, gökyüzü motorunda canlı saat. İlk görev hazır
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
  goruntuKey = key;
  const iste = (is) => israrla(() => key !== goruntuKey || is());                // ağ hatasında yeniden denenir; gün ya da motor değişince eski istek bırakılır
  iste(() => world.canli.setRealClouds(ms)); iste(() => world.canli.setSeason(ms));
}
function goruntuAc() { goruntuAcik = true; goruntuGunu(true); }                   // adresin görünümü uygulandıktan sonra: açılışta yalnız bir günün görüntüsü istenir

const camStore = { mission: null, sky: { mode: 'EARTH', dist: 36000, el: 0.45, az: 0.6, auto: false, key: '' } };
export { goruntuGunu, goruntuAc, camStore };
export function switchEngine(m) {                                       // mission ↔ sky motoru (lab görünümü sky motorunu kullanır)
  if (m === 'sky' && cinema.on) cinema.stop();
  if (m === 'sky') { compare.cancel(); }
  camStore[S.MODE] = world.cam; S.MODE = m;
  world.cam = camStore[m] || world.cam;
  ui.hidePick(); $('#hoverTip').hidden = true; send({ cmd: 'arka', on: m === 'sky' });
  if (m === 'sky') {
    if (!merkezde()) initSky();
    gokAni(tOfUtcMs(clock.nowMs()));
    if (ensureSky(skyT)) kaynagiBagla(skySrc);       // değilse: o yılın kayıtları iniyor, ensureSky kurunca sağlayıcıyı kendisi bağlar
    if (S.skyui) S.skyui.setCamButtons(world.cam.mode);
    if (S.tracker) S.tracker.computePasses();
  } else if (missionSrc) {
    kaynagiBagla(missionSrc);
    world.setSkyMode(false);
  }
  goruntuGunu();
}
function kaynagiBagla(src) { E.setProvider(src.prov); world.live = src; world.resetDynamic && world.resetDynamic(); }
