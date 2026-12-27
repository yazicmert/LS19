// Görev profilini tasarlar ve uçurur. Kullanım: node test/test_profiles.js [PROFIL] [YYYY-AA-GG]   (varsayılan NRHO ve L2; profiller: js/design.js PROFILES)
// Olay günlüğü için: --gunluk
import * as E from '../js/engine.js';
import * as EO from '../js/earth.js';
import { designMission, PROFILES } from '../js/design.js';
import { earthTargets } from '../js/designback.js';
import { parkState } from '../js/missionmath.js';
import { dvFromEvents, dvKeys } from '../js/dvbudget.js';
import { canli, ucur, denetleUcus } from './gorevucus.js';
import { check, bitir, okuJson } from './denetim.js';
import { parca } from './parca.js';

function profil(key) {
  if (!PROFILES[key]) { console.log(`profil yok: ${key} (${Object.keys(PROFILES).join(', ')})`); process.exit(2); }
  const ms = Date.parse(day + 'T00:00:00Z'), jdU = ms / 86400000 + 2440587.5, t0 = (jdU + EO.ttMinusUtc(jdU + 69 / 86400) / 86400 - E.jdTdb(0)) * 86400;
  const halo = PROFILES[key].cfg.moon.type === 'HALO', llo = PROFILES[key].cfg.moon.llo.h, saat = performance.now();
  canli(t0 - 86400);
  const D = designMission(t0, gunluk ? (m) => console.log('  ', m) : () => {}, PROFILES[key].cfg);
  const say = Object.entries(D.DV).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ');
  check(`${key}: tasarım (${((performance.now() - saat) / 1000).toFixed(0)} sn; ${say} m/s): bütün yakışlar sonlu ve pozitif`, Object.values(D.DV).every((v) => Number.isFinite(v) && v >= 0) && D.DV.TLI > 2500);
  {
    const R = D.RAISE, rp = E.R_E + PROFILES[key].cfg.earth.h, { inc } = earthTargets(parkState(rp, R && R.n ? E.R_E + R.ha : rp, D.TLI, D.TLI.x[0], D.TLI.x[3]));
    check(`${key}: TLI hedeflemesi park eğimini korur (istenen ${D.inc}°, gerçek ${inc.toFixed(3)}°)`, Math.abs(inc - D.inc) < 0.5);
  }
  canli(t0 - 86400);
  const M = ucur({ design: D });
  if (gunluk) for (const e of M.events) console.log(e.utc, (e.phase || '').padEnd(13), e.msg.slice(0, 110), (e.dv * 1000).toFixed(1));
  const tasarim = Object.values(D.DV).reduce((s, v) => s + v, 0);
  denetleUcus(key, M, { sira: ['PARK', 'TLI', 'SUZULME', ...(halo ? ['NRI', 'DEP'] : []), 'LOI', 'DOI', 'PDI', 'YAKLASMA', 'SON_INIS', 'INDI'], dv: [Math.round(0.97 * tasarim), Math.round(1.05 * tasarim)], mcc: 15, loi: llo });
  const B = dvFromEvents(M.events), ucan = dvKeys(D).reduce((s, k) => s + B[k], 0);
  check(`${key}: Δv dökümü olay günlüğünden toplam Δv'yi verir (${ucan.toFixed(0)} m/s)`, Math.abs(ucan - M.P.dvUsed * 1000) < 5);
}

EO.loadEarthOrientation(okuJson('../data/earth_orient.json'));
const gunluk = process.argv.includes('--gunluk'), arg = process.argv.includes('--parca') ? [] : process.argv.slice(2).filter((a) => a !== '--gunluk');
const P = parca({ L2: 75, NRHO: 35 }), day = arg[1] || '2026-10-13';                 // ölçülen süreler (s); tools/testler.mjs iki profili ayrı süreçte koşar
const adlar = arg[0] ? [arg[0]] : ['NRHO', 'L2'].filter((k) => P(k)), nCheck = 9 * adlar.length;
adlar.forEach(profil);
if (!P.bitir(nCheck)) process.exit(1);
bitir('test_profiles' + P.label, nCheck);
