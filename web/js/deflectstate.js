// Saptırma iş parçacığının (deflectwork.js) ortak durumu: motor, efemeris deposu, taranmış hedef ve bunların üstündeki yörünge yardımcıları.
//   H.T: { el, et0, y0, name, cas (yakın geçişler), cov }; hedef taranmadan null
import { AU, DAY, DeflectEngine } from './deflect.js';
import { sub3 } from './deflectmath.js';

// Saptırılmış geçiş nominalden en çok bu kadar uzakta aranır. İtki geçişi günlerce kaydırabilir (2010 RF12: 10 yıl önceden 1 N ile −37 güne dek), ama
// bundan uzaktaki en yakın an başka bir turun geçişidir (aynı cisimde 2095 yerine 2094: −371 gün)
const GECIS_PAYI = 40 * DAY;

export function hedefDurumu(store) {
  const eng = new DeflectEngine(store.spk);
  const H = { eng, T: null };
  // [a, b] (ET) aralığının kayıtları: tümleyicinin adım taşması ve yakın geçiş aramasının +40 günü için pay
  H.need = (a, b) => store.ensure(a - 2 * DAY, b + 60 * DAY);
  H.stateAt = (et) => {                               // T.y0 (T.et0) -> et
    if (Math.abs(et - H.T.et0) < 1e-6) return Float64Array.from(H.T.y0);
    return eng.integrate(H.T.et0, H.T.y0, et).y;
  };
  // Güneş merkezli [konum, hız]: asteroidin durumundan ve Dünya için; tersi: Güneş merkezliden Güneş Sistemi kütle merkezine
  H.helioRV = (et, y) => { const [ps, vs] = eng.sun(et); return [[y[0] - ps[0], y[1] - ps[1], y[2] - ps[2]], [y[3] - vs[0], y[4] - vs[1], y[5] - vs[2]]]; };
  H.earthRV = (et) => { const [pE, vE] = eng.earth(et), [ps, vs] = eng.sun(et); return [sub3(pE, ps), sub3(vE, vs)]; };
  H.ssbState = (et, [r, v]) => { const [ps, vs] = eng.sun(et); return [r[0] + ps[0], r[1] + ps[1], r[2] + ps[2], v[0] + vs[0], v[1] + vs[1], v[2] + vs[2]]; };
  // yakın geçişi bul: nominal CA zamanına en yakın yerel minimum, en çok GECIS_PAYI uzakta; yoksa null (itki geçişi 0,2 AB'nin dışına taşıdı)
  H.findCa = (et0, y0, caEt, opt) => {
    const { list } = eng.scan(et0, y0, caEt + GECIS_PAYI, { maxDist: 0.2 * AU, ...opt });
    const c = list.length ? list.reduce((a, b) => (Math.abs(a.et - caEt) < Math.abs(b.et - caEt) ? a : b)) : null;
    return c && Math.abs(c.et - caEt) <= GECIS_PAYI ? c : null;
  };
  // Dünya merkezli yol: yakın geçişten ±4 gün, n nokta (tek sayı: ortadaki tam yakın geçişte). Aralık geçişte saniyelere iner, uçlarda saatlere çıkar:
  // eşit aralıkta (48 dk) komşu noktalar ~20.000 km uzaktı, Dünya'nın hemen yanındaki kıvrım tek köşe olarak çiziliyordu
  H.geoPath = (et0, y0, etCa, n, thrust, cuts) => {
    const out = [], W = 4 * DAY;
    let et = et0, y = y0;
    for (let k = 0; k < n; k++) {
      const q = 2 * k / (n - 1) - 1, s = etCa + W * q * q * q;
      if (s < et) continue;                                                // yol tarama ya da itki anından önce başlamaz
      const r = eng.integrateSegments(et, y, s, { thrust, cuts });
      if (r) { et = r.et; y = r.y; }
      const [pE] = eng.earth(et);
      out.push(y[0] - pE[0], y[1] - pE[1], y[2] - pE[2]);
    }
    return out;
  };
  return H;
}

// seçilen yakın geçiş; hedef taranmamışsa ya da geçiş yoksa hata
export function secilenGecis(H, k) {
  if (!H.T) throw new Error('önce hedef seç');
  const ca = H.T.cas[k];
  if (!ca) throw new Error('yakın geçiş yok');
  return ca;
}
