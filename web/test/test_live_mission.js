// Hazır görev (varsayılan tasarım) canlı efemerisle baştan sona uçar: evreler, Ay yörüngesi, iniş ve Δv.
import { canli, ucur, denetleUcus } from './gorevucus.js';
import { check, bitir } from './denetim.js';

const { L } = canli(1083171.0725 - 86400), M = ucur();
const r = denetleUcus('hazır görev', M, { sira: ['PARK', 'TLI', 'SUZULME', 'MCC-1', 'MCC-2', 'LOI', 'LOI-2', 'DOI', 'PDI', 'YAKLASMA', 'SON_INIS', 'INDI'], dv: [5870, 5965], mcc: 3, loi: 110 });
check(`iniş anı tasarımdaki gibi (${r.utc})`, /^2026-10-17 19:1[2-4]/.test(r.utc || ''));
check(`efemeris yalnız gerektiği kadar tümlenir (${L.steps} adım)`, L.steps > 20 && L.steps < 500);
bitir('test_live_mission', 8);
