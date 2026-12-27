// bir aracın bir yerdeki gerçek yolu (yollar.mjs kullanır; sorgu dışarıdan verilir): yakın geçişte en yakın nokta çevresi, yörüngeye girişte
// yakalanma turları ve son bilim yörüngesi. Yol noktaları: [{ t (ms), x, y, z (km) }], cismin merkezine göre
import { DAY, closedEvents, period, flybyWindow, chordShare, KIRIS, kirisAt, siklastir, early, closestPass } from './yolkesit.mjs';

const rOf = (p) => Math.hypot(p.x, p.y, p.z);
const nearest = (pts) => { let m = 0; pts.forEach((p, i) => { if (rOf(p) < rOf(pts[m])) m = i; }); return m; };   // en yakın noktanın sırası
const inRadii = (pts, R) => pts.flatMap((q) => [q.x / R, q.y / R, q.z / R]);
const drawable = (pts) => pts && pts.length > 2;

// p noktasının a–b doğru parçasına uzaklığı
function offLine(p, a, b) {
  const d = [b.x - a.x, b.y - a.y, b.z - a.z], q = [p.x - a.x, p.y - a.y, p.z - a.z], L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const u = Math.max(0, Math.min(1, L2 ? (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / L2 : 0));
  return Math.hypot(q[0] - u * d[0], q[1] - u * d[1], q[2] - u * d[2]);
}
// ölçeğe duyarlı Douglas–Peucker: izin verilen sapma, uçlardan merkeze yakın olanın uzaklığının k katı
export function simplify(pts, k = 0.004) {
  if (pts.length < 3) return pts;
  // en yakın nokta her zaman kalır: düz geçen yolda sadeleştirme onu atar, köşelerden ölçülen en yakın mesafe ve an kayardı
  const end = pts.length - 1, mid = nearest(pts), keep = new Set([0, mid, end]), stack = mid > 0 && mid < end ? [[0, mid], [mid, end]] : [[0, end]];
  while (stack.length) {
    const [a, b] = stack.pop(); let worst = -1, wi = -1;
    for (let i = a + 1; i < b; i++) { const d = offLine(pts[i], pts[a], pts[b]); if (d > worst) { worst = d; wi = i; } }
    if (wi > 0 && (worst > k * Math.min(rOf(pts[a]), rOf(pts[b])) || b - a > 120)) { keep.add(wi); stack.push([a, wi], [wi, b]); }
  }
  return pts.filter((_, i) => keep.has(i));
}
// fark yöntemiyle bulunan geçişte en yakın mesafe cismin yörünge belirsizliği kadar şaşabilir (eski görevlerde yüzlerce km): yolun
// biçimi ve yaklaşma doğrultusu korunur, bütün yol ötelenerek en yakın nokta GCAT'in kaydettiği uzaklığa (r) getirilir
function anchorFlyby(pts, r) {
  const mi = nearest(pts), a = pts[Math.max(0, mi - 1)], b = pts[Math.min(pts.length - 1, mi + 1)], v = [b.x - a.x, b.y - a.y, b.z - a.z], vl = Math.hypot(...v) || 1, u = v.map((x) => x / vl);
  const c = [pts[mi].x, pts[mi].y, pts[mi].z], cu = c[0] * u[0] + c[1] * u[1] + c[2] * u[2], perp = c.map((x, k) => x - cu * u[k]), pl = Math.hypot(...perp) || 1;
  const d = perp.map((x) => (x / pl) * r - x);
  return pts.map((p) => ({ t: p.t, x: p.x + d[0], y: p.y + d[1], z: p.z + d[2] }));
}

// ——— yakın geçiş ———
// kaba tarama en yakın noktayı uzak ölçmüşse pencere yine uzun kalabilir: yol cismin içinden geçiyorsa en yakın noktanın çevresine daralt
async function narrowed(pts, s0, s1, { ask, R }) {
  for (let k = 0; k < 3 && pts && pts.length > 4 && chordShare(inRadii(pts, R)) > KIRIS; k++) {
    const tm = pts[nearest(pts)].t, half = (s1 - s0) / 8;
    s0 = Math.max(s0, tm - half); s1 = Math.min(s1, tm + half); pts = await ask(s0, s1);
  }
  return pts;
}
// hızlı geçişte örnek aralığı en yakın noktayı atlayabilir (Rosetta–Steins: 8,6 km/s, 6 dakikada 3000 km): en yakın örneğin iki
// komşusu arasını sık örnekle yeniden iste, aralık en yakın mesafenin %2'sinden küçülene dek (en çok 3 kez)
async function refined(pts, { ask }) {
  for (let k = 0; k < 3 && pts && pts.length > 4; k++) {
    const j = nearest(pts), i0 = Math.max(0, j - 1), i1 = Math.min(pts.length - 1, j + 1), a = pts[i0], b = pts[i1];
    const step = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / Math.max(1, i1 - i0);
    if (step < 0.02 * rOf(pts[j]) || b.t - a.t < 120000) break;
    const sub = await ask(a.t, b.t, 300); if (!drawable(sub)) break;
    // Horizons pencerenin dışına taşan örnek verirse sıra bozulmasın
    const next = [...pts.slice(0, i0), ...sub.filter((q) => q.t >= a.t && q.t <= b.t), ...pts.slice(i1 + 1)].sort((p, q) => p.t - q.t).filter((q, i, arr) => !i || q.t > arr[i - 1].t);
    pts = Object.assign(next, { diff: pts.diff });
  }
  return pts;
}
// etki alanı boyunca kaba tarama, sonra en yakın noktanın çevresinde ince kesit
async function flyby(o) {
  const { ask, R, GM, small, t0, tEnd, landedAt, closeKm } = o, coarse = await ask(t0, tEnd, 400);
  if (!drawable(coarse)) return [];
  // pencere: gezegen ve uydularda en az 200 000 km (çevredeki uydular görünsün); küçük cisimde en yakın mesafenin 8 katı. En az iki örnek öncesi ve sonrası
  const mi = nearest(coarse), rMin = rOf(coarse[mi]), lim = Math.max(60 * R, small ? 8 * rMin : 2e5);
  let a = Math.max(0, mi - 2), b = Math.min(coarse.length - 1, mi + 2);
  while (a > 0 && rOf(coarse[a]) < lim) a--;
  while (b < coarse.length - 1 && rOf(coarse[b]) < lim) b++;
  const end = Math.min(coarse[b].t, landedAt || Infinity);
  const [s0, s1] = flybyWindow(coarse[a].t, end, coarse[mi].t, Math.max(R, rMin), GM, { landed: end === landedAt ? landedAt : null });
  let pts = await refined(await narrowed(await ask(s0, s1), s0, s1, o), o); const anchored = !!(pts && pts.diff);
  if (anchored) { if (closeKm == null) return []; pts = anchorFlyby(pts, R + closeKm); }   // kayıtlı en yakın mesafe yoksa güvenilmez: şematiğe bırak
  return drawable(pts) ? [{ kind: 'arrive', pts, anchored }] : [];
}

// ——— yörüngeye giriş ———
async function arrival(s0, s1, first, { ask, dense, R, tEnd, landedAt }) {
  let a = await ask(s0, s1);
  // GCAT evresi etki alanına girişte başlar; pencere yakalanmadan önce bittiyse 3'er gün ileri uzatılır (2001 Mars Odyssey: giriş 20, yakalanma 24 Ekim)
  for (let k = 1; k <= 3 && !landedAt && drawable(a) && early({ p: inRadii(a, R) }, R, first.apo); k++) a = await ask(s0, Math.min(tEnd, s1 + 3 * k * DAY));
  if (!a) return null;
  a = await dense(a);
  // seyrek örnek alçak turlarda cismin içinden geçer: pencere ilk kirişten 3 gün sonrasına kısaltılıp yeniden alınır (örnek sıklaşır, yakalanmadan
  // sonraki ilk turlar görünür), kalan kiriş kesilir
  for (let k = 0, j; k < 2 && (j = kirisAt(a, R)) > 2; k++) {
    const end = a[j].t + 3 * DAY; if (end >= a[a.length - 1].t) break;
    const short = await ask(s0, end); if (!drawable(short)) break;
    a = await dense(short);
  }
  const cut = kirisAt(a, R);
  return cut >= 0 ? a.slice(0, cut + 1) : a;
}
// son 12 günde yakın nokta geçişleri arasındaki ortalama süre; üçten az geçişte null
function measuredPeriod(pts) {
  const r = pts.map(rOf), lows = pts.filter((_, i) => i > 0 && i < pts.length - 1 && r[i] < r[i - 1] && r[i] <= r[i + 1]);
  return pts.length > 5 && lows.length >= 3 ? (lows[lows.length - 1].t - lows[0].t) / (lows.length - 1) : null;
}
// bilim yörüngesi: görevin sonundan geriye 2,2 tur. Dönem Horizons'tan; bulunamazsa GCAT'in son yörüngesinden (gcatP: GCAT bazı araçlarda yalnız
// ilk yakalanma yörüngesini tutar: MRO). Varış kesitine (s1'de biter) yakınsa çizilmez
async function science(s1, gcatP, { ask, dense, tEnd }) {
  const probe = (await ask(tEnd - 12 * DAY, tEnd, 600)) || [], P = measuredPeriod(probe) || gcatP;
  const end = probe.length ? probe[probe.length - 1].t : tEnd, start = end - 2.2 * P;
  if (start - s1 <= 5 * P || P >= 300 * DAY) return null;
  const pts = await ask(start, end, 900);
  return drawable(pts) ? dense(pts) : null;
}
async function orbiter(closed, o) {
  const { ask, R, GM, t0, tEnd, landedAt } = o, turn = (e) => period(R + e.peri, R + e.apo, GM) || DAY;
  const first = closed[0], P = turn(first), d = Date.parse(first.d), s0 = Math.max(t0, d - Math.min(3 * DAY, P)), s1 = Math.min(tEnd, landedAt || Infinity, d + Math.min(400 * DAY, Math.max(2 * DAY, 3 * P)));
  const q = { ...o, dense: (l) => siklastir(l, R, (a, b) => ask(a, b, 60)) };
  const a = await arrival(s0, s1, first, q), s = await science(s1, turn(closed[closed.length - 1]), q);
  return [...(drawable(a) ? [{ kind: 'arrive', pts: a }] : []), ...(s ? [{ kind: 'science', pts: s }] : [])];
}

// yazılacak kesit: zaman dakika (t0'dan), konum yarıçap birimi
function packed({ kind, pts, anchored }, R) {
  const p = simplify(pts), t0 = p[0].t;
  return { kind, ...(anchored ? { anchored } : {}), t0: new Date(t0).toISOString(), t: p.map((q) => Math.round((q.t - t0) / 60000)), p: inRadii(p, R).map((v) => Math.round(v * 1000) / 1000) };
}
// ask(t0, t1, n): aracın konumu; body: { R, GM, small }; now: verinin tarihi. Yol yoksa null
export async function realTrack(c, place, { ask, body, landedAt, closeKm, now }) {
  const closed = closedEvents(c.events, place, c.main); let ev = c.events.filter((e) => e.at === place);
  if (!ev.length) return null;
  const pass = !closed.length && !landedAt ? closestPass(ev, place) : null; if (pass) ev = [pass];   // çok geçişte (Galileo–Io, Cassini–Dione) en yakını
  let t0 = Date.parse(ev[0].d), tEnd = Math.min(now, Math.max(...ev.map((e) => (e.end ? Date.parse(e.end) : now))));
  if (tEnd - t0 < 2 * DAY) { t0 -= 3 * DAY; tEnd = Math.min(now, tEnd + 3 * DAY); }   // GCAT geçişi gün olarak verir (başı ve sonu aynı gün): ±3 gün
  const o = { ask, ...body, t0, tEnd, landedAt, closeKm }, segs = closed.length ? await orbiter(closed, o) : await flyby(o);
  return segs.length ? segs.map((s) => packed(s, body.R)) : null;
}
