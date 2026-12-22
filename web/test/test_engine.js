// Uçuş motoru (js/engine.js) Python başvurusuna karşı (ref_engine.json): efemeris, dönüşümler, ivme, tarih yazımı ve 3 günlük süzülme.
import * as E from '../js/engine.js';
import { check, enCok, bitir, okuJson, enBuyukFark as f, uzunluk } from './denetim.js';

E.loadEphemeris(okuJson('../data/rocsim_eph_2026Q4.json'));
const R = okuJson('./ref_engine.json');
R.ts.forEach((t, i) => {
  enCok(`t ${t}: Ay konumu`, f(E.moonPos(t), R.moon[i]), 1e-9, 'km');
  enCok(`t ${t}: Ay hızı`, f(E.moonVel(t), R.moonv[i]), 1e-14, 'km/s');
  enCok(`t ${t}: Güneş konumu`, f(E.sunPos(t), R.sun[i]), 1e-6, 'km');
  enCok(`t ${t}: Ay ve Dünya yönelim matrisleri`, Math.max(f(E.moonIcrfToMe(t), R.me[i]), f(E.earthIcrfToItrf(t), R.itrf[i])), 1e-11);
});
const bagil = (a, b) => f(a, b) / uzunluk(b), ayIvme = () => E.accel(1434000.0, [1200, -900, 700], 'M');
enCok('Dünya çevresinde ivme (bağıl)', bagil(E.accel(1200000.0, [7000, 1000, 500], 'E'), R.accE), 1e-12);
// Başvuru yalnız J2/C22 kullanır; motorun varsayılanı 60. dereceye kadar GRAIL alanıdır: aynı alanla birebir, varsayılanla o terimler kadar fark
const derece = E.OPTS.moonGravDeg, tam = ayIvme();
E.OPTS.moonGravDeg = 0; const yalin = ayIvme(); E.OPTS.moonGravDeg = derece;
enCok('Ay çevresinde ivme, J2/C22 ile (bağıl)', bagil(yalin, R.accM), 1e-12);
const pay = bagil(tam, R.accM);
check(`Ay çevresinde ${derece}. derece alanın payı ${pay.toExponential(1)} (10⁻⁶–10⁻⁴)`, pay > 1e-6 && pay < 1e-4);
check(`UTC yazımı (${R.utc})`, E.utcString(1451718.0653762019) === R.utc);
const P = new E.Propagator(new E.State(1100000.0, [-20000.0, 150000.0, 80000.0], [-0.8, 0.6, 0.35], 'E'), E.dummyVehicle(), 1800.0);
P.runUntil(1100000.0 + 3 * 86400);
check(`3 günlük süzülme: merkez cisim ${P.s.central}`, P.s.central === R.coast.central);
enCok('3 günlük süzülme: konum farkı', f(P.s.r, R.coast.r), 1e-6, 'km');
enCok('3 günlük süzülme: hız farkı', f(P.s.v, R.coast.v), 1e-11, 'km/s');
bitir('test_engine', 23);
