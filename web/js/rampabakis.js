// Brifinglerin rampa adımı (Ay görevi, Asteroit saptırma): seçili roketin rampası Dünya üzerinde ortada, hafif güneyden; Dünya görünüm için aydınlatılır
// (rampa gecede olabilir). b: brifing (BriefShell), t: görev anı. Döner: kamera açısı
import * as E from './engine.js';
import { ecfFromGeodetic } from './geo.js';
import { unit } from './brifkabuk.js';

export function rampaBakisi(b, t) {
  const P = b.h.padOf(b.sel.rocket), W = b.h.world, d = unit(E.mtv(E.earthIcrfToItrf(t), ecfFromGeodetic(P.lat, P.lon, 0)));
  const east = unit(E.cross([0, 0, 1], d)), north = E.cross(d, east), v = unit(E.add(d, E.scale(north, -0.12)));
  if (W.earthU && W.earthU.sunDir) W.earthU.sunDir.value.set(...unit(E.add(E.add(E.scale(d, 0.8), E.scale(east, 0.5)), E.scale(north, 0.3))));
  b.placePin('pad', E.scale(d, E.R_E * 1.001), P.name, [0, 0, 0]);
  return { az: Math.atan2(v[1], v[0]), el: Math.asin(Math.max(-1, Math.min(1, v[2]))) };
}
