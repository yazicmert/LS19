// Görev grafikleri (ui.js'ten ayrıldı; UI'ya karıştırılır): irtifa ve hız serileri, iniş görünümü. Örnekler worker'ın yol noktalarından gelir.
import * as E from './engine.js';
import { VIEW } from './moonsite.js';
import { ellipsoidAlt } from './geo.js';
import { t as tr } from './i18n.js';
import { LANDING_PHASES } from './telemetry.js';
import { $ } from './uiutil.js';

const EN_COK = 8000;                     // seri bundan uzunsa seyreltilir
export const bosSeri = () => ({ t: [], alt: [], spd: [], gecis: [] });
// Yol noktasındaki irtifa (km) ve hız (km/s). Ay: ortalama yarıçapa göre (Ay yörüngesi panel ve günlükle aynı); motorlu inişte (q.ph: PDI → temas) iniş yeri
// yüzeyine göre ve yüzeye göre hız. vDikey: iniş izi için dikey hız (m/s)
function olc(q) {
  const rsv = E.sub(q.r, E.moonPos(q.t)), rs = E.norm(rsv), nearM = rs < E.MOON_ZONE;
  if (!nearM) return { nearM, powered: false, alt: ellipsoidAlt(q.r, E.earthIcrfToItrf(q.t)[2]), vv: E.norm(q.v) };
  const vs = E.sub(q.v, E.moonVel(q.t));
  if (!LANDING_PHASES.has(q.ph)) return { nearM, powered: false, alt: rs - E.R_M, vv: E.norm(vs) };
  return { nearM, powered: true, alt: rs - VIEW.site.r, vv: E.norm(E.sub(vs, E.cross(E.omegaMoon(q.t), rsv))), vDikey: E.dot(vs, rsv) / rs * 1000 };
}

export class MissionCharts {
  // İniş görünümü: ~100 saatlik eksende ~10 dakikalık motorlu iniş bir pikseldir; düğme (PDI'dan sonra görünür) ekseni inişe daraltır
  drawCharts() {
    const S = this.series, inisVar = S.inis != null, b = $('#chartInis'), basili = () => b.getAttribute('aria-pressed') === 'true';
    b.hidden = !inisVar;
    if (!inisVar && basili()) b.setAttribute('aria-pressed', 'false');                  // yeni görev: tam görünüme dön
    const k = basili() ? Math.max(0, S.t.findIndex((x) => x >= S.inis)) : 0, kes = (a) => (k ? a.slice(k) : a);
    this.charts.forEach((c, i) => { c.set(kes(S.t), kes(i === 0 ? S.alt : S.spd), S.gecis); c.draw(); });
  }
  // olaya atlamada geçmiş de gelir (reset)
  addSamples(points, reset) {
    if (reset) { this.series = bosSeri(); this.cp.reset(); }
    const S = this.series;
    for (const q of points) {
      const { nearM, powered, alt, vv, vDikey } = olc(q), saat = (q.t - this.tLaunch) / 3600;
      if (powered) this.cp.izEkle(q.t, vDikey, alt * 1000);
      if (powered && S.inis == null) S.inis = saat;       // motorlu inişin başı (iniş görünümü)
      if (S.ay !== undefined && S.ay !== nearM) S.gecis.push({ x: saat, ad: nearM ? tr("Ay'a göre") : tr("Dünya'ya göre") });      // irtifa ve hızın merkezi değişti
      S.ay = nearM;
      S.t.push(saat); S.alt.push(Math.max(alt, 0.001)); S.spd.push(vv);
    }
    // eskiler atılmaz (kalkış kaybolurdu): iki örnekten biri kalır
    const n = S.t.length;
    if (n > EN_COK) for (const k of ['t', 'alt', 'spd']) S[k] = S[k].filter((_, i) => i % 2 === 0 || i === n - 1);
  }
}
