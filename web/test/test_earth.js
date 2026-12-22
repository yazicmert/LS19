// Dünya yönelimi (js/earth.js): IAU 2006/2000A presesyon–nütasyon, GAST ve ICRF→ITRF dönüşümü, ERFA ile üretilmiş başvuruya karşı (ref_earth.json).
import * as EO from '../js/earth.js';
import { check, enCok, bitir, okuJson, enBuyukFark } from './denetim.js';

const R2AS = 180 / Math.PI * 3600;
EO.loadEarthOrientation(okuJson('../data/earth_orient.json'));
for (const r of okuJson('./ref_earth.json')) {
  const yil = (2000 + (r.jd_tt - 2451545) / 365.25).toFixed(1), jdut1 = r.jd_tt - EO.deltaT(r.jd_tt) / 86400, [dpsi, deps] = EO.nutation2000A(r.jd_tt);
  enCok(`${yil}: ΔT farkı`, Math.abs(EO.deltaT(r.jd_tt) - r.dt), 0.005, 's');
  enCok(`${yil}: nütasyon farkı`, Math.max(Math.abs(dpsi - r.dpsi), Math.abs(deps - r.deps)) * R2AS * 1e6, 60, 'µas');
  enCok(`${yil}: presesyon–nütasyon matrisi farkı`, enBuyukFark(EO.npb(r.jd_tt).R, r.rnpb) * R2AS * 1e3, 0.1, 'mas');
  // GAST ve tam dönüşüm, iki ΔT tablosu arasındaki farkı da taşır: 15 mas/ms. O pay çıkarılınca 1 mas kalır
  const dtPay = Math.abs(EO.deltaT(r.jd_tt) - r.dt) * 15041;
  enCok(`${yil}: GAST farkı (ΔT payı ${dtPay.toFixed(1)} mas dışında)`, Math.abs(EO.gast(jdut1, r.jd_tt) - r.gst) * R2AS * 1e3 - dtPay, 1, 'mas');
  enCok(`${yil}: ICRF→ITRF farkı (ΔT payı dışında)`, enBuyukFark(EO.icrfToItrf(r.jd_tt), r.rc2t) * R2AS * 1e3 - dtPay, 1, 'mas');
}
let enk = 0;
for (let i = 0; i < 400; i++) { const jd = 2461320 + i * 0.0137; enk = Math.max(enk, enBuyukFark(EO.icrfToItrf(jd), EO.icrfToItrfFast(jd))); }
enCok('hızlı sürüm (5,5 gün, 400 an) tam sürümden farkı', enk * R2AS * 1e6, 150, 'µas');
const M = EO.icrfToItrf(2461327.3), birim = enBuyukFark(M.map((a) => M.map((b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
check(`dönüşüm matrisi dik (${birim.toExponential(1)})`, birim < 1e-14);
bitir('test_earth', 27);
