// Uçuş telemetrisinin görüş hattı ve Güneş ışığı hesabı (telemetry.js, groundnet.js): kürelerin örttüğü doğru parçası ve Güneş diskinin açık kalan oranı.
import { add, sub, scale, dot, norm } from './vec3.js';
import { clamp } from './telemetryorbit.js';

export const R_SUN = 695700.0;                     // Güneş yarıçapı, km (IAU 2015)

// P→Q doğru parçasını c merkezli R yarıçaplı küre engelliyor mu? P küre içinde olsa da (yüzeydeki araç) dışa bakan hat engellenmez.
export function sphereBlocksSegment(P, Q, c, R) {
  const d = sub(Q, P), L2 = dot(d, d);
  if (L2 === 0) return false;
  const tc = dot(sub(c, P), d) / L2;
  if (tc <= 0 || tc >= 1) return false;
  return norm(sub(add(P, scale(d, tc)), c)) < R;
}
// Güneş diskinin (açısal yarıçap as) örten diskle (ab; merkezler th kadar ayrık) örtülen oranı: iki daire kesişim alanı
// (Montenbruck & Gill, §3.4.2). th ≥ as+ab: örtme yok; küçük disk büyüğün içinde: tam/halkalı.
export function discOverlapFraction(as, ab, th) {
  if (th >= as + ab) return 0;
  if (th <= Math.abs(ab - as)) return ab >= as ? 1 : (ab * ab) / (as * as);
  const c1 = clamp((th * th + as * as - ab * ab) / (2 * th * as), -1, 1), c2 = clamp((th * th + ab * ab - as * as) / (2 * th * ab), -1, 1);
  const A = as * as * Math.acos(c1) + ab * ab * Math.acos(c2) - 0.5 * Math.sqrt(Math.max(0, (-th + as + ab) * (th + as - ab) * (th - as + ab) * (th + as + ab)));
  return A / (Math.PI * as * as);
}
// Araçtan görülen Güneş diskinin açık kalan oranı (0 tam gölge … 1 tam ışık); bodies: [[merkez (geosentrik), yarıçap], …].
// Araç cismin içinde ya da yüzeyindeyse örten disk yarım küre (açısal yarıçap 90°) alınır: Güneş ufkun altındaysa gölgededir.
export function sunlightFraction(rv, rSun, bodies) {
  const ds = sub(rSun, rv), dsn = norm(ds), as = Math.asin(Math.min(1, R_SUN / dsn));
  let covered = 0;
  for (const [c, R] of bodies) {
    const db = sub(c, rv), dbn = norm(db);
    const ab = dbn <= R ? Math.PI / 2 : Math.asin(R / dbn), th = Math.acos(clamp(dot(ds, db) / (dsn * dbn), -1, 1));
    covered += discOverlapFraction(as, ab, th);
  }
  return Math.max(0, 1 - covered);
}
