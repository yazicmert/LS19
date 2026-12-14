// data/designs_default.json (ve APOLLO kopyası data/design_default.json) üretir: varsayılan tarih için tüm hazır profillerin tasarımı + nominal Δv (bozulmasız otopilot koşusu).
// Tarayıcıdakiyle birebir aynı yol: aynı efemeris başlangıcı (seçilen günden 1 gün önce), aynı tasarım kodu, aynı koşu işlevi (js/nominalrun.js).
//   nominal   : tek kademe + ZEM güdümü (eski Δv sütunu)
//   nominalBy : öteki güdüm/araç birleşimleri (zem+2, opt, opt+2, free, free+2); varsayılan açılış (opt + iki kademe) ~5 s'lik nominal koşusunu artık çalıştırmaz
// Kullanım: node test/make_designs.js [YYYY-MM-DD] [--nominal | --nominal-by]
//   --nominal : tasarımları koruyup nominal ve nominalBy alanlarını yeniden hesaplar
//   --nominal-by : dosyadaki tasarım ve nominal değerlerine dokunmadan yalnız nominalBy alanını yeniden hesaplar
import fs from 'fs';
import * as EO from '../js/earth.js';
import { makeLive, tOfUtcMs } from '../js/live.js';
import { designMission, PROFILES } from '../js/design.js';
import { twoStageDesign } from '../js/mission.js';
import { initConic } from '../js/conic.js';
import { flyNominal, nominalKey, NOMINAL_BY } from '../js/nominalrun.js';

const args = process.argv.slice(2), day = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) || '2026-10-13';
const onlyBy = args.includes('--nominal-by'), keepDesigns = onlyBy || args.includes('--nominal');
const ab = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const SPK = ab(new URL('../data/de440s.bsp', import.meta.url)), PCK = ab(new URL('../data/moon_pa_de440_200625.bpc', import.meta.url));
const eo = JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url)));
const FILE = new URL('../data/designs_default.json', import.meta.url);
EO.loadEarthOrientation(eo);
await initConic();
const startMs = Date.parse(day + 'T00:00:00Z'), tStart = tOfUtcMs(startMs) - 86400;
const out = keepDesigns ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { date: day, startMs, tStart, profiles: {} };
if (keepDesigns && (out.startMs !== startMs || out.tStart !== tStart)) throw new Error(`dosyadaki tarih ${out.date} ≠ ${day}`);
const dvTotal = (n) => Object.values(n).filter((v) => v != null).reduce((a, b) => a + b, 0) - (n.LLOI ?? 0);   // LOI ve LLOI aynı olay
for (const [key, P] of Object.entries(PROFILES)) {
  if (!keepDesigns) {
    makeLive(SPK, PCK, eo, tStart);
    const design = designMission(tOfUtcMs(startMs), () => {}, P.cfg);
    out.profiles[key] = { design: JSON.parse(JSON.stringify(design)) };   // tarayıcıya gidecek biçim
  }
  const prof = out.profiles[key];
  const fly = (landing, two) => {
    makeLive(SPK, PCK, eo, tStart);                                        // her koşuya taze efemeris
    const r = flyNominal(two ? twoStageDesign(prof.design) : prof.design, landing);
    const name = key + ' ' + nominalKey(landing, two);
    if (!r.ok) throw new Error(name + ' inişi başarısız, nominal veri yazılmadı');
    console.log(name, 'TEMAS, toplam Δv', dvTotal(r.dv).toFixed(1), 'm/s');
    return r.dv;
  };
  if (!onlyBy) prof.nominal = fly('zem', false);
  prof.nominalBy = {};
  for (const [landing, two] of NOMINAL_BY) prof.nominalBy[nominalKey(landing, two)] = fly(landing, two);
}
fs.writeFileSync(FILE, JSON.stringify(out));
console.log('yazıldı:', (JSON.stringify(out).length / 1024).toFixed(0), 'KB');
// data/design_default.json: varsayılan profilin (APOLLO) kopyası — worker ve testler bunu yükler
const A = out.profiles.APOLLO;
if (A) { fs.writeFileSync(new URL('../data/design_default.json', import.meta.url), JSON.stringify({ startMs, tStart, label: A.design.label, design: A.design, nominal: A.nominal })); console.log('yazıldı: design_default.json'); }
