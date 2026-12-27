// Δv panelinin "Nominal" sütunu: aynı tarihin bozulmasız otopilot uçuşu, ayrı bir iş parçacığında (~5 s). Seçilen güdüm ve araçla uçurulur
// (anahtar: güdüm + '+2' iki kademeliyse; hazır tasarımın nominali yalnız 'zem' + tek kademe için geçerlidir).
import { S } from './appstate.js';
import { workerOpts } from './i18n.js';
import { ui } from './appfizik.js';
import { optimalOk, landingMode, vehicleMode, lastTStart } from './appsecim.js';

let nomWorker = null, nomId = 0;
export let nomGudum = null;
// uçulan güdüm: iniş başladıktan sonra seçilen güdüm bu uçuşu değiştirmez (worker.js 'landing'); nominal sütunu uçulanla karşılaştırılır, baştan uçurunca yeni seçime geçer
const guncelGudum = () => (S.latest && S.latest.landing) || (optimalOk ? landingMode : 'zem');
const nominalKey = () => nomGudum + (vehicleMode === 'two' ? '+2' : '');
export function nominalDurdur() { if (nomWorker) { nomWorker.terminate(); nomWorker = null; } }
function runNominal(tStart, design, landing, done) {
  if (nomWorker) nomWorker.terminate();
  const w = (nomWorker = new Worker(new URL('./nominal.js', import.meta.url), workerOpts())), id = ++nomId;
  const bitir = () => { w.terminate(); if (nomWorker === w) nomWorker = null; };
  w.onmessage = (e) => { if (e.data.id !== id) return; if (e.data.error) ui.setNominal({}); else { ui.setNominal(e.data.dv, e.data.ay); done(e.data); } bitir(); };
  w.onerror = () => { ui.setNominal({}); bitir(); };
  w.postMessage({ id, tStart, design, landing });
}
// ce: tasarımın önbellek kaydı (cachedDesign); hesaplanan nominal orada saklanır
export function refreshNominal(preNominal, ce) {
  nomGudum = guncelGudum();
  const key = nominalKey(), cached = key === 'zem' ? (preNominal || (ce && ce.nominal)) : (ce && ce.nominalBy && ce.nominalBy[key]);
  if (cached) { ui.setNominal(cached, ce && ce.ay && ce.ay[key]); return; }
  ui.setNominal(null);                                                              // hesap sürerken önceki güdümün sütunu yenisininmiş gibi durmasın
  runNominal(lastTStart, S.DESIGN, nomGudum, ({ dv, ay }) => { if (!ce) return; if (key === 'zem') ce.nominal = dv; else (ce.nominalBy ||= {})[key] = dv; (ce.ay ||= {})[key] = ay; });
}
