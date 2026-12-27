// Görev tasarımı (js/design.js designMission) verilen tarihten bir Apollo benzeri iniş kurar ve kurduğu görev uçurulur.
// Kullanım: node test/test_design.js [tarih,tarih…]     (ör. 2026-10-13T00:00:00Z,2027-03-01T00:00:00Z)
import * as E from '../js/engine.js';
import { designMission } from '../js/design.js';
import { canli, ucur, denetleUcus } from './gorevucus.js';
import { check, bitir } from './denetim.js';

// 2028-03-24: fazlama kaydırmasından sonra varış geometrisi yeniden taranır, ilk fırsat çözümsüz; 2029-01-16: TLI uzak alan hedeflemesi 15'ten çok adım ister
// (ikisi de "TLI tasarımı yakınsamadı" ile bitiyordu; 24 tarihlik taramada dördü)
// 2028-04-12: aynı eğimli iki varış düzlemi birbirine yakın; rota düzeltmesi yanlışına kayıyor, araç Ay'a çarpıyordu. Aktarma 180°'ye yakın olduğundan düzeltmesi ~8 m/s
const MCC = { '2028-04-12': 10 };
const tarihler = (process.argv[2] || '2026-10-13T00:00:00Z,2028-03-24T00:00:00Z,2029-01-16T00:00:00Z,2028-04-12T00:00:00Z').split(',');
for (const ds of tarihler) {
  E.setProvider(null);
  const ms = Date.parse(ds), gun = ds.slice(0, 10), t0 = performance.now();
  canli((ms / 86400000 + 2440587.5 + 69.18 / 86400 - E.jdTdb(0)) * 86400);
  const D = designMission(E.tFromUtcMs(ms), () => {}), sure = (performance.now() - t0) / 1000;
  check(`${gun}: tasarım ${sure.toFixed(1)} sn'de bitti; iniş yerinde Güneş ${D.sunElAtLanding.toFixed(1)}° (5–25° penceresi)`, D.sunElAtLanding > 5 && D.sunElAtLanding < 25);
  const M = ucur({ design: D }), r = denetleUcus(gun, M, { sira: ['PARK', 'TLI', 'SUZULME', 'LOI', 'DOI', 'PDI', 'YAKLASMA', 'SON_INIS', 'INDI'], dv: [5800, 6050], mcc: MCC[gun] || 5, loi: 110 });
  check(`${gun}: fırlatma ve iniş istenen tarihten sonra, 40 gün içinde`, r.t > E.tFromUtcMs(ms) && r.t < E.tFromUtcMs(ms) + 40 * 86400 && M.events[0].t > E.tFromUtcMs(ms) - 60);
}
bitir('test_design', 8 * tarihler.length);
