// Ay görevinin aracı ne zaman görünür (vehReady) ve kalkışın önceden hazırlanması.
import { S } from './appstate.js';
import { LAB_HOME } from './labui.js';
import { labui } from './appalan.js';
import { briefOn } from './appbrif.js';
import { world } from './appekran.js';
import { cinema } from './appfilm.js';
import { ascent } from './appkalkis.js';

// Ay görevinin aracı ancak kullanıcı bir görev kurunca görünür: açılışta arkada hazırlanan varsayılan görev (hazır tasarım) aracı yörüngede göstermez.
// Görünür olur: tasarım (Tasarla, roket/profil seçimi, brifing), Başlat, fragman, kalkış ya da Ay görevi bağlantısıyla gelmek
export let vehReady = false;
export const vehHidden = () => S.VIEW === 'lab' && (labui.page === LAB_HOME || !vehReady) && !ascent.active && !cinema.on;
export function setVehReady() {
  if (vehReady) return; vehReady = true;
  if (world.vehicle && !briefOn() && labui.page !== LAB_HOME && S.MODE !== 'sky') world.vehicle.visible = true;
  if (world.cam.vehWait) Object.assign(world.cam, { auto: true, key: '', vehWait: false });             // araç beklerken kurulan Dünya görünümü: otomatik kameraya dön
  syncVehClass();
  preloadLaunch();
}
export function syncVehClass() { document.body.classList.toggle('veh-off', S.VIEW === 'lab' && labui.page === 'ay' && !vehReady); }
// kalkışı önceden hazırla (roket, rampa, rampa çevresi: yükseklik ve uydu görüntüsü paftaları, OSM binaları, VAB/Crawler): "Kalkış" ya da brifingin
// "Rampadan fırlat"ı beklemeden açılır. Yalnız kullanıcı görevi kurunca (vehReady: tasarım, Başlat, fragman, bağlantı) ya da Ay görevi sayfasına girince
// (Kalkış düğmesi orada; vehReady'yi kurmaz): açılıştaki arka plan
// tasarımında araç gizli, kullanıcı kalkışa belki hiç gelmez; yoksa her açılışta ~3,3 MB ve 100'ü aşkın dış istek inerdi (docs/performans.md §19).
// Veri tasarrufunda yapılmaz; sürmekte olan tasarım varsa onun sonucu beklenir (ready yeniden çağırır)
export function preloadLaunch() {
  if (!(vehReady || (S.VIEW === 'lab' && labui.page === 'ay')) || (navigator.connection && navigator.connection.saveData)) return;
  const D0 = S.DESIGN; if (!D0) return;
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => { if (S.DESIGN === D0 && !S.designing && S.MODE === 'mission') ascent.preloadDesign(D0); }, { timeout: 4000 });
}
