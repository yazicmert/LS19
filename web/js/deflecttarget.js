// Saptırma iş parçacığının hedef istekleri (deflectwork.js): yakın geçiş taraması (target) ve bir geçişin nominal yolu (path).
import { AU, DAY, ET_MAX, ET_MIN, YEAR, etFromJd, keplerHelio } from './deflect.js';
import { secilenGecis } from './deflectstate.js';

const gecisOzeti = (eng, c) => {
  const b = eng.bplaneAt(c);
  return { et: c.et, dist: c.dist, vrel: c.vrel, bp: b && { xi: b.xi, zeta: b.zeta, b: b.b, bE: b.bE, rp: b.rp, vinf: b.vinf, impact: b.impact } };
};

// d: { el, ng, cov, etStart, years, name }
export async function hedefTara(H, is, d) {
  const { eng } = H, { el, etStart } = d, etEp = etFromJd(el.epoch);
  if (!(etStart > ET_MIN && etStart < ET_MAX)) throw new Error('başlangıç tarihi 6 Şubat 1851 – 26 Kasım 2148 aralığının dışında');
  const et1 = Math.min(ET_MAX, etStart + d.years * YEAR), etCov = d.cov ? etFromJd(d.cov.epoch) : etEp;
  eng.ng = d.ng || null;                                                 // Yarkovsky (JPL model_pars); katalog öğelerinde yok
  is.ilerle('Efemeris yükleniyor…', 0.01);
  const aralik = [Math.min(etEp, etCov, etStart), Math.max(etEp, et1)];
  await H.need(...aralik);
  if (is.stopped()) return;
  const yEp = H.ssbState(etEp, keplerHelio(el, etEp));
  is.ilerle('Başlangıç anına taşınıyor…', 0.02);
  const y0 = eng.integrate(etEp, yEp, etStart).y, T0 = performance.now();
  const sc = eng.scan(etStart, y0, et1, { maxDist: 0.05 * AU, stopped: is.stopped, onProgress: (f) => is.ilerle(`Yakın geçişler taranıyor… %${Math.round(100 * f)}`, f) });
  if (is.stopped()) return;
  H.T = { el, et0: etStart, y0, name: d.name, cas: sc.list, cov: d.cov || null };
  const cas = sc.list.map((c) => gecisOzeti(eng, c));
  is.yolla('target', { cas, et0: etStart, et1, ms: performance.now() - T0, steps: sc.steps, iz: { T: H.T, ng: eng.ng, aralik } });
}

// brifing: seçilen yakın geçişin çevresinde nominal yol (Dünya merkezli, ±4 gün; tam tümleme, sonuçtaki "nominal" yolla aynı)
export function nominalYol(H, is, p) {
  const { geoPath, stateAt } = H, ca = secilenGecis(H, p.ca), etA = Math.max(H.T.et0, ca.et - 4 * DAY);
  is.yolla('path', { ca: p.ca, path: geoPath(etA, stateAt(etA), ca.et, 161, null, []) });
}
