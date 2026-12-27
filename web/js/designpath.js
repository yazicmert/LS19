// Tasarlanan görevin gerçek yolu (brifing çizimi, brifing.js; designwork.js hesaplar): TLI yakışı ve Ay'a aktarma, halo profillerinde bir halo turu.
import * as E from './engine.js';
import { normalizeConfig } from './designconfig.js';
import { designContext } from './designcontext.js';
import { tliPropagator } from './designtli.js';

const { scale, dot, cross, norm, unit } = E;
const BURN_PTS = 8, HALO_PTS = 160;

// konum → Dünya–Ay dönen çerçevesi (x Ay'a doğru, z yörünge normali), birim Ay'ın o anki uzaklığı
function rotating({ s }) {
  const r = s.geo()[0], rm = E.moonPos(s.t), vm = E.moonVel(s.t), d = norm(rm);
  const x = scale(rm, 1 / d), z = unit(cross(rm, vm)), y = cross(z, x);
  return [dot(r, x) / d, dot(r, y) / d, dot(r, z) / d];
}
// TLI yakışı ve aktarma (tasarımın kuvvet modeli ve güdümü, designtli.js)
function transferPath(D, n) {
  const { TLI, ARRIVAL } = D, dur = TLI.x[1], { P, steer } = tliPropagator(designContext(normalizeConfig(D.cfg), D.STAGES), TLI, TLI.x);
  const pts = [rotating(P)];
  for (let k = 1; k <= BURN_PTS; k++) { P.runUntil(TLI.t_ign + dur * k / BURN_PTS, steer); pts.push(rotating(P)); }
  const t0 = P.s.t, t1 = ARRIVAL.t_P;
  for (let k = 1; k <= n; k++) { P.runUntil(t0 + (t1 - t0) * (1 - Math.cos(Math.PI * (k / n))) / 2); pts.push(rotating(P)); }      // varışta sık örnek (yol Ay çevresinde kıvrılır)
  return pts;
}
// NRI'den sonra bir halo turu (doğal hareket, istasyon tutmasız)
function haloPath({ ARRIVAL: A, HALO }) {
  const P = new E.Propagator(new E.State(A.t_P, A.rP, A.vHalo, 'M'), E.dummyVehicle(), 60, 1.0, { nbody: true }), pts = [];
  for (let k = 0; k <= HALO_PTS; k++) { P.runUntil(A.t_P + HALO.T * k / HALO_PTS); pts.push(rotating(P)); }
  return pts;
}
// Dönüş: [{ kind: 'transfer' | 'halo', pts: [[x, y, z]] }] (brifingtext.js profilePath ile aynı birim) ya da null.
// Canlı efemeris tasarımla aynı başlangıçtan kurulu olmalı (designwork.js).
export function missionPath(D, n = 140) {
  if (!D || !D.TLI || !D.ARRIVAL || !D.TLI.x) return null;
  const pts = transferPath(D, n), e = pts[pts.length - 1];
  if (Math.hypot(e[0] - 1, e[1], e[2]) > 0.25) return null;          // Ay'a ulaşmadı (ör. yükseltmeli profilin TLI'ı ayrı yoldan): çizilmez
  const out = [{ kind: 'transfer', pts }];
  if (D.ARRIVAL.vHalo && D.HALO && D.HALO.T) out.push({ kind: 'halo', pts: haloPath(D) });
  return out;
}
