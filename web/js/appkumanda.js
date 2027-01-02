// Görev çubuğu: oynat/duraklat, zaman hızı, otopilot ve elle kumanda.
import { S } from './appstate.js';
import { setBtn } from './icons.js';
import { refreshTreeMenus } from './treemenu.js';
import { $ } from './uiutil.js';
import { setVehReady } from './apparac.js';
import { chkNbody } from './appekran.js';
import { BG, exporter, kayitta, cinema, openDesk } from './appfilm.js';
import { send, bastanUcur } from './appfizik.js';

export function setPlay(on) {
  if (on) setVehReady();
  S.running = on; send({ cmd: 'pause', on: !on });
  setBtn($('#btnPlay'), on ? 'pause' : 'play', on ? 'Duraklat' : 'Devam');
}
export function oynatmaDurdu() { S.running = false; setBtn($('#btnPlay'), 'play', 'Başlat'); }         // yeni görev: henüz başlamadı
// Sekme arka plandayken görev benzetimi duraklar: fizik worker'ı gizli sekmede de tam hızda koşar (CPU/pil), kimse izlemiyor. Sekmeye dönünce kaldığı yerden sürer
// (kullanıcı kendisi duraklattıysa dokunulmaz). ?bg=1: arka planda sürsün.
let bgPaused = false;
function sekmeDegisti() {
  if (BG) return;
  if (exporter && exporter.busy) return;                                       // video dışa aktarımı: fizik elle ilerler, duraklatılmaz (sekme arka planda da sürer)
  if (document.hidden) { if (S.running && !S.designing) { bgPaused = true; setPlay(false); } }
  else if (bgPaused) { bgPaused = false; setPlay(true); }
}
// yönetmenin oynat/duraklat komutu: sekme gizliyken oynatma dönüşe bırakılır (gösterim de bekler)
export function cinePlay(on) { bgPaused = on && document.hidden && !BG && !kayitta(); setPlay(on && !bgPaused); }

let warp = 1;
export const setWarp = (w) => { warp = Math.max(1, Math.min(100000, w)); send({ cmd: 'warp', value: warp }); $('#chkAutoWarp').checked = false; send({ cmd: 'autoWarp', on: false }); };
const simdikiHiz = () => (S.latest ? S.latest.warp : warp);
export const hizlan = () => setWarp(simdikiHiz() * 2);
export const yavasla = () => setWarp(simdikiHiz() / 2);

// ---------------------------------------------------------------- otopilot ve elle kumanda
export let autoPilot = true;
export const manual = { throttle: 0, mode: 'PRO' };
const chkAuto = $('#chkAuto');
// fizik iş parçacığından. Kutuya da bakılır: uçuş bitince komut yok sayılır, iş parçacığının durumu değişmez ama tıklanan kutu değişmiştir
export function otopilotBildirildi(on) { if (on !== autoPilot || chkAuto.checked !== on) { autoPilot = on; syncAuto(); } }
function syncAuto() {
  chkAuto.checked = autoPilot; $('#manual').hidden = autoPilot; document.body.classList.toggle('elle-kumanda', !autoPilot); refreshTreeMenus();          // sınıf: yerleşim kuralları (:has() her DOM değişiminde bütün sayfayı yeniden eşleştirir)
  if (!autoPilot) { manual.throttle = 0; $('#thrSlider').value = 0; $('#thrSet').textContent = '%0'; }
}
export function setMode(m) {
  send({ cmd: 'manual', mode: m }); modGoster(m);
}
export function modGoster(m) {
  manual.mode = m;
  document.querySelectorAll('#manual [data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
}
export function setThrottle(v) {
  manual.throttle = Math.max(0, Math.min(1, v)); const yuzde = Math.round(manual.throttle * 100);
  $('#thrSlider').value = yuzde; $('#thrSet').textContent = '%' + yuzde; send({ cmd: 'manual', throttle: manual.throttle });
}
export function kurKumanda() {
  $('#btnPlay').onclick = () => setPlay(!S.running);
  document.addEventListener('visibilitychange', sekmeDegisti);
  $('#btnCine').onclick = () => { if (cinema.on) cinema.stop(); else openDesk(); };          // film düğmesi Yapımcı masasını açar ("Fragmanı oynat"); C kısayolu doğrudan oynatır
  $('#btnFast').onclick = () => hizlan();
  $('#btnSlow').onclick = () => yavasla();
  $('#chkAutoWarp').onchange = (e) => send({ cmd: 'autoWarp', on: e.target.checked });
  chkNbody.onchange = (e) => send({ cmd: 'solver', nbody: e.target.checked });
  chkAuto.onchange = (e) => { send({ cmd: 'auto', on: e.target.checked }); };
  $('#btnPerturb').onclick = () => send({ cmd: 'perturb', dv: 2.0 });
  $('#btnRestart').onclick = () => bastanUcur();
  $('#thrSlider').oninput = (e) => { manual.throttle = e.target.value / 100; $('#thrSet').textContent = '%' + e.target.value; send({ cmd: 'manual', throttle: manual.throttle }); };
  document.querySelectorAll('#manual [data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#btnSeparate').addEventListener('click', () => send({ cmd: 'separate' }));          // B kısayolunun dokunmatik karşılığı
}
