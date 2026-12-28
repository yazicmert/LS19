// Alçak Ay yörüngesi (Node): iniş başlamadan Ay'a çarpan plan başarısız sayılır (nominalrun.js, canlı görevdeki denetimle aynı: missionlive.js adim).
import fs from 'fs';
import * as EO from '../js/earth.js';
import { makeLive } from '../js/live.js';
import { designMission } from '../js/design.js';
import { DEFAULT_CONFIG } from '../js/designconfig.js';
import { flyNominal, flyDispersed } from '../js/nominalrun.js';

let ok = true;
const check = (c, m, info = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + m + (info ? ' — ' + info : '')); ok = ok && !!c; };
const rd = (f) => fs.readFileSync(new URL(f, import.meta.url)), ab = (f) => { const b = rd(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const SPK = ab('../data/de440s.bsp'), PCK = ab('../data/moon_pa_de440_200625.bpc'), eo = JSON.parse(rd('../data/earth_orient.json')), { tStart } = JSON.parse(rd('../data/designs_default.json'));
EO.loadEarthOrientation(eo);
const kur = () => makeLive(SPK, PCK, eo, tStart);
const tasarla = (h, revs) => { kur(); const c = structuredClone(DEFAULT_CONFIG); c.moon.llo = { h, revs }; c.moonSite = 'A14'; return designMission(tStart + 86400, () => {}, c); };

const D = tasarla(30, 40);
kur(); const n = flyNominal(D, 'zem');
check(!n.ok && n.ay.enAzKm === 0 && Math.abs(n.ay.carpmaSa - 61.3) < 1, 'Apollo 14 yeri, 30 km, 40 tur: plan inişten önce Ay\'a çarpar', `${n.ay.carpmaSa.toFixed(1)} sa`);
kur(); const d = flyDispersed(D, 'zem', { seed: 1 });
check(!d.ok && d.why[0] === 'inişten önce Ay\'a çarptı', 'dağılımlı koşu nedeni yazar', d.why.join('; '));
kur(); const y = flyNominal(tasarla(110, 2), 'zem');
check(y.ok && y.ay.carpmaSa === null && y.ay.enAzKm > 100 && y.ay.enAzKm < 112, '110 km, 2 tur: iner, en az yükseklik yazılır', `${y.ay.enAzKm.toFixed(1)} km`);
console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
