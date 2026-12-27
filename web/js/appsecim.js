// Görevin seçimleri: iniş güdümü, araç tipi ve en son kurulan görev (başarısız tasarımdan geri dönüş için).
import { PROFILES } from './design.js';
import { DEFAULT_SITE } from './moonsite.js';
import { refreshTreeMenus } from './treemenu.js';
import { $ } from './uiutil.js';
import { syncAyUrl } from './appaylink.js';
import { sakla } from './appekran.js';
import { ui, ayRefresh, send, fizik } from './appfizik.js';
import { launch } from './approket.js';
import { pendingDate, startDesign } from './apptasarim.js';
import { DEFAULT_DATE } from './appzaman.js';

// iniş güdümü: ZEM/ZEV (eski) ya da optimal (SOCP; konik çözücü yüklenemezse ZEM'e düşer); araç: tek kademe iniş aracı ya da iki kademe (Ay yörünge kademesi + iniş kademesi)
let landingMode = 'opt', vehicleMode = 'two', optimalOk = true, lastTStart = null;
let goodDate = null, kurulan = null, rocketOk = 'GENEL';                            // son kurulan görev: günü, ayarları ve roketi
export { landingMode, vehicleMode, optimalOk, lastTStart, goodDate, kurulan, rocketOk };

export function aracSakla(mode) { vehicleMode = mode; sakla('ls19.vehicle', mode); }
// bağlantıdaki seçim: hatırlanmaz (yalnız bu görev)
export function secimiYaz({ vehicle, landing }) {
  if (vehicle) vehicleMode = vehicle;
  if (landing) landingMode = landing;
}
// görev kuruldu (worker 'ready')
export function gorevKuruldu(d) { goodDate = pendingDate; kurulan = { cfg: d.design.cfg || ui.getConfig(), vehicle: vehicleMode }; rocketOk = ui.rocket; }
export function ucusKuruldu(d) { lastTStart = d.tStart; optimalOk = d.optimalOk !== false; }

export function syncLanding() {
  document.querySelectorAll('[data-landing]').forEach((b) => {
    const needs = b.dataset.landing !== 'zem'; b.disabled = needs && !optimalOk; b.classList.toggle('on', b.dataset.landing === (optimalOk ? landingMode : 'zem'));
  });
  document.querySelectorAll('[data-vehicle]').forEach((b) => b.classList.toggle('on', b.dataset.vehicle === vehicleMode));
  refreshTreeMenus(); ayRefresh();
}
export function setLanding(mode) {
  if (mode === landingMode) return; landingMode = mode;
  sakla('ls19.landing', mode);
  send({ cmd: 'landing', mode }); syncLanding(); syncAyUrl();                      // nominal sütunu: durum iletisi uçulan güdümün değiştiğini bildirince (fizikIleti)
}
function setVehicle(mode) {
  if (mode === vehicleMode) return;
  aracSakla(mode);
  syncLanding();
  if (fizik.kuruldu && pendingDate) startDesign(pendingDate);               // araç değişince görev (önbellekteki tasarımla) yeniden kurulur
}
export function kurSecimDugmeleri() {
  document.querySelectorAll('[data-vehicle]').forEach((b) => b.addEventListener('click', () => setVehicle(b.dataset.vehicle)));
  document.querySelectorAll('[data-landing]').forEach((b) => b.addEventListener('click', () => setLanding(b.dataset.landing)));
}

// önceki ziyaretin güdümü, aracı ve roketi
function hatirlananlar() {
  try {
    const v = localStorage.getItem('ls19.landing'); if (v === 'zem' || v === 'opt' || v === 'free') landingMode = v;
    const w = localStorage.getItem('ls19.vehicle'); if (w === 'one' || w === 'two') vehicleMode = w;
  } catch (e) { /* özel pencere */ }
  try { const r = localStorage.getItem('ls19.rocket'); if (r) ui.setRocket(r); } catch (e) { /* özel pencere */ }
}
export function kurSecimler() {
  ui.onDesign = startDesign;
  // Geri dön: en son kurulan görevin tamamı (tarih, yörünge, roket, rampa, iniş yeri, iniş aracı, araç tipi; tasarımı önbellekte). Yalnız tarih geri alınsaydı başarısızlığa
  // yol açan ayar kalır, aynı tasarım yine düşer ve örtüden çıkılamazdı. Hiç görev kurulmadıysa (bozuk bağlantı) varsayılan görev
  $('#loadBack').onclick = () => {
    const c = kurulan ? kurulan.cfg : PROFILES.APOLLO.cfg;
    if (kurulan) vehicleMode = kurulan.vehicle;
    ui.setConfig({ ...c, rocket: c.rocket || 'GENEL', lander: c.lander || null, site: c.site || null, moonSite: c.moonSite || DEFAULT_SITE });
    sakla('ls19.rocket', ui.rocket); sakla('ls19.vehicle', vehicleMode);
    launch.syncRocket(); syncLanding();
    startDesign(kurulan ? goodDate : DEFAULT_DATE);
  };
  hatirlananlar();
}
