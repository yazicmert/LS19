// Klavye kısayolları.
import { S } from './appstate.js';
import { LAB_HOME } from './labui.js';
import { kisayolTusu } from './girdi.js';
import { refreshTreeMenus } from './treemenu.js';
import { $ } from './uiutil.js';
import { bakisCevir } from './gozlemci.js';
import { setWorkspace, labui } from './appalan.js';
import { briefOn } from './appbrif.js';
import { kayitta, gosterim, playCine, openDesk } from './appfilm.js';
import { world } from './appekran.js';
import { send, ui } from './appfizik.js';
import { ascent } from './appkalkis.js';
import { setSkyCam, setCam, yerSec, yerSeciliyor } from './appkamera.js';
import { setPlay, hizlan, yavasla, setThrottle, manual, autoPilot, setMode } from './appkumanda.js';
import { merkezde } from './appmotor.js';

const ELLE_KIP = { w: 'PRO', s: 'RETRO', a: 'NML', d: 'ANML', q: 'RADOUT', e: 'RADIN', r: 'SRFRETRO', h: 'HOLD' };
const GOREV_KAMERA = ['AUTO', 'VEHICLE', 'EARTH', 'MOON', 'SYSTEM', 'SITE', 'EMB', 'SOLAR'], GOK_KAMERA = ['EARTH', 'OBS', 'SYSTEM', 'MOON', 'SOLAR'];
const GOREV_TUSU = {
  ' ': (e) => { e.preventDefault(); setPlay(!S.running); },
  '.': () => hizlan(),
  ',': () => yavasla(),
  g: () => { $('#chkAuto').checked = !$('#chkAuto').checked; send({ cmd: 'auto', on: $('#chkAuto').checked }); refreshTreeMenus(); },
  p: () => send({ cmd: 'perturb', dv: 2.0 }),
};
const OK_TUSU = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] };
const GAZ_TUSU = { shift: () => setThrottle(manual.throttle + 0.1), control: () => setThrottle(manual.throttle - 0.1), z: () => setThrottle(1), x: () => setThrottle(0) };

function tusaBasildi(e) {
  const k = kisayolTusu(e); if (!k) return;                                        // Ctrl/⌘ birleşimleri, yazı alanları, odaktaki düğmede Boşluk: kısayol değil (girdi.js)
  if (briefOn() && k !== 'escape') return;                                        // brifing açıkken uçuş kısayolları yok
  if (k === 'escape') { if (!e.defaultPrevented) kacis(); return; }
  if (k === 'm') { setWorkspace(S.VIEW === 'sky' ? 'lab' : 'sky'); return; }                        // M: Canlı Gökyüzü ↔ Laboratuvar
  if (S.MODE === 'sky') gokyuzuTusu(k, e); else gorevTusu(k, e);
}
// Esc: önce bilgi kartı, sonra deneyden Laboratuvar ana sayfasına
function kacis() {
  if (yerSeciliyor()) yerSec(false); else if (!$('#pick').hidden) ui.hidePick(); else if (ascent.active || ascent.starting) ascent.stop(); else if (S.VIEW === 'lab' && labui.page !== LAB_HOME) labui.show(LAB_HOME);
}
// görev alanında ve deney merkezinde aynı: kontrol paneli, fragman, Yapımcı masası
function ortakTus(k) {
  if (k === 'k') { setWorkspace('lab', true, 'ay'); ui.setTab('kontrol'); $('#labPanel').classList.add('open'); }
  else if (k === 'c') { if (!kayitta()) gosterim(() => playCine()); }
  else if (k === 'y') openDesk({ key: true });
  else return false;
  return true;
}
// Canlı Gökyüzü: yalnız kamera (zaman hep gerçek; Boşluk/N/virgül/nokta saati değiştirmez)
function gokyuzuTusu(k, e) {
  if (merkezde()) ortakTus(k);                                                      // merkez: görev kısayolları sürer, Dünya görünümü sabit
  else if (/^[1-5]$/.test(k)) setSkyCam(GOK_KAMERA[+k - 1]);
  else if (Object.hasOwn(OK_TUSU, k) && world.cam.mode === 'OBS' && !e.defaultPrevented) { e.preventDefault(); bakTusu(OK_TUSU[k]); }
}
// ok tuşları: yerden bakış yönü, her basışta görüş açısının onda biri
function bakTusu([x, y]) { const f = world.camera.fov * Math.PI / 180 / 10; bakisCevir(world.cam, x * f, y * f); }
function gorevTusu(k, e) {
  if (ortakTus(k)) return;
  if (Object.hasOwn(GOREV_TUSU, k)) GOREV_TUSU[k](e);
  else if (/^[1-8]$/.test(k)) setCam(GOREV_KAMERA[+k - 1]);
  else if (!autoPilot) elleTusu(k);
}
function elleTusu(k) {
  if (Object.hasOwn(ELLE_KIP, k)) setMode(ELLE_KIP[k]);
  else if (Object.hasOwn(GAZ_TUSU, k)) GAZ_TUSU[k]();
  else if (k === 'b') send({ cmd: 'separate' });
}
export function kurKlavye() { window.addEventListener('keydown', tusaBasildi); }
