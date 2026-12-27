// Kontrol panelinin iki grafiği (controlpanel.js'ten ayrıldı; ControlPanel'e karıştırılır): oskülatör yörünge ve iniş faz düzlemi.
import { velEnvelope } from './touchdown.js';
import { fmtEksi as fmt } from './format.js';
import { km } from './controlformat.js';

const YAZI = '11px system-ui, sans-serif';
function daire(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function cizgi(g, x0, y0, x1, y1) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
// şimdiki konum: zemin renginde halka içinde dolu nokta
function nokta(g, x, y, zemin, renk) {
  g.fillStyle = zemin; daire(g, x, y, 6);
  g.fillStyle = renk; daire(g, x, y, 4);
}

// ---------------------------------------------------------------- yörünge
// yörünge noktaları (periapsis +x, hareket saat yönünün tersine; ĥ yönünden bakış)
function yorungeNoktalari({ e, p, rp }, r, R) {
  const pts = [], rClip = e < 1 ? Infinity : Math.max(3 * rp, 1.6 * r, 3 * R);
  const nuMax = e < 1 ? Math.PI : Math.min(Math.acos(-1 / e) - 0.02, Math.acos(Math.max(-1, Math.min(1, (p / rClip - 1) / e))));
  for (let i = -180; i <= 180; i++) {
    const nu = (i / 180) * nuMax, q = p / (1 + e * Math.cos(nu));
    if (q > 0 && q <= rClip * 1.001) pts.push([q * Math.cos(nu), q * Math.sin(nu)]);
  }
  return pts;
}
// yörünge, araç ve cisim tuvale sığacak ölçek: { X, Y (km → piksel), sc (piksel/km) }
function yorungeOlcegi(pts, veh, R, W, H) {
  let x0 = Math.min(veh[0], -R), x1 = Math.max(veh[0], R), y0 = Math.min(veh[1], -R), y1 = Math.max(veh[1], R);
  for (const q of pts) {
    x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]);
    y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
  }
  const m = 16, sc = Math.min((W - 2 * m) / (x1 - x0 || 1), (H - 2 * m) / (y1 - y0 || 1));
  const ox = W / 2 - ((x0 + x1) / 2) * sc, oy = H / 2 + ((y0 + y1) / 2) * sc;
  return { sc, X: (x) => ox + x * sc, Y: (y) => oy - y * sc };
}
function yolRengi(tel, col) {
  if (tel.isMoon) return '#c084fc';
  return tel.orbit.e < 1 ? col('--series-1') : '#f08a3c';
}
function cismiCiz({ g, col }, { X, Y, sc }, tel) {
  g.fillStyle = tel.isMoon ? 'rgba(150,155,165,.45)' : 'rgba(59,130,246,.35)';
  g.strokeStyle = col('--line-2'); g.lineWidth = 1;
  daire(g, X(0), Y(0), Math.max(2, tel.R * sc));
  g.stroke();
}
function yoluCiz({ g, col }, { X, Y }, tel, pts) {
  g.strokeStyle = yolRengi(tel, col); g.lineWidth = 2; g.lineJoin = 'round';
  g.beginPath();
  pts.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))));
  if (tel.orbit.e < 1) g.closePath();
  g.stroke();
}
function apsisleriCiz({ g, col }, { X, Y }, o) {
  g.font = YAZI; g.fillStyle = col('--text-secondary');
  const isaretle = (x, yazi, dx, dy, hiza) => {
    daire(g, X(x), Y(0), 3);
    g.textAlign = hiza; g.fillText(yazi, X(x) + dx, Y(0) + dy);
  };
  isaretle(o.rp, 'Pe ' + km(o.altPeri), -4, -8, 'right');
  if (o.e < 1) isaretle(-o.ra, 'Ap ' + km(o.altApo), 4, 16, 'left');
}
// araç ve hız yönü
function araciCiz({ g, col }, { X, Y }, o, veh) {
  const vx = -Math.sin(o.nu), vy = o.e + Math.cos(o.nu), vn = Math.hypot(vx, vy) || 1, x = X(veh[0]), y = Y(veh[1]);
  g.strokeStyle = '#ffe0a3'; g.lineWidth = 1.5;
  cizgi(g, x, y, x + (vx / vn) * 18, y - (vy / vn) * 18);
  nokta(g, x, y, col('--surface-1'), '#ffe0a3');
}

// ---------------------------------------------------------------- iniş faz düzlemi: x = dikey hız (m/s), y = √irtifa; tam gazla durdurma sınırı v² = 2(a−g)h bu eksenlerde doğrudur
const KENAR = { sol: 46, sag: 10, ust: 14, alt: 38 }, V_MAX = 10, H_MAX = 3000;
function fazOlcegi(L, trail, W, H) {
  const en = W - KENAR.sol - KENAR.sag, boy = H - KENAR.ust - KENAR.alt, vSimdi = L.h * 1000 <= H_MAX ? L.vz * 1000 : 0;
  const v0 = Math.min(-70, 10 * Math.floor((Math.min(vSimdi, ...trail.map((q) => q.v)) - 3) / 10));     // serbest optimal iniş −70 m/s'yi aşar: eksen ize göre genişler
  const adim = [20, 40, 100, 200, 500].find((a) => (a / (V_MAX - v0)) * en >= 28) || 1000;
  return { v0, adim,
    px: (v) => KENAR.sol + ((v - v0) / (V_MAX - v0)) * en,
    py: (h) => KENAR.ust + (1 - Math.sqrt(Math.max(0, Math.min(h, H_MAX)) / H_MAX)) * boy };
}
function eksenleriCiz({ g, W, H, col }, { v0, adim, px, py }) {
  g.font = YAZI; g.fillStyle = col('--text-secondary'); g.strokeStyle = col('--grid'); g.lineWidth = 1;
  g.textAlign = 'right';
  for (const h of [0, 10, 100, 500, 1000, 3000]) {
    const y = Math.round(py(h)) + 0.5;
    cizgi(g, KENAR.sol, y, W - KENAR.sag, y);
    g.fillText(h >= 1000 ? fmt(h / 1000, 0) + ' km' : fmt(h, 0) + ' m', KENAR.sol - 5, y + 4);
  }
  g.textAlign = 'center';
  for (let v = 0; v >= v0; v -= adim) {
    const x = Math.round(px(v)) + 0.5;
    cizgi(g, x, KENAR.ust, x, H - KENAR.alt);
    g.fillText(fmt(v, 0), x, H - KENAR.alt + 14);
  }
  g.fillText('dikey hız (m/s)', (KENAR.sol + W - KENAR.sag) / 2, H - 4);
}
// erişilemez bölge: tam gazla durdurulamayan dikey hızlar (sınırın solu). aNet: m/s²
function durmaBolgesiniCiz(g, { v0, px, py }, aNet) {
  const sinir = [];
  for (let i = 0; i <= 200; i++) {
    const h = (H_MAX * i * i) / 40000;
    sinir.push([aNet > 0 ? -Math.sqrt(2 * aNet * h) : 0, h]);
  }
  g.fillStyle = 'rgba(248,113,113,.16)'; g.strokeStyle = '#f87171'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(px(v0), py(0)); g.lineTo(px(0), py(0));
  for (const [v, h] of sinir) g.lineTo(px(Math.max(v, v0)), py(h));
  g.lineTo(px(v0), py(H_MAX)); g.closePath(); g.fill();
  g.beginPath();
  let kalemde = false;                                                          // eksenin dışında kalan sınır noktaları çizilmez
  for (const [v, h] of sinir) {
    if (v < v0) kalemde = false;
    else if (kalemde) g.lineTo(px(v), py(h));
    else { g.moveTo(px(v), py(h)); kalemde = true; }
  }
  g.stroke();
}
// temas sınırı: son 10 m'de dikey hız, o anki yatay hızın izin verdiği kadar (velEnvelope)
function temasKutusunuCiz(g, { px, py }, L) {
  const vz = velEnvelope(L.vz * 1000, L.vh * 1000).vzMax;
  g.strokeStyle = '#34d399'; g.setLineDash([4, 3]);
  g.strokeRect(px(-vz), py(10), px(0) - px(-vz), py(0) - py(10));
  g.setLineDash([]);
}
function iziCiz({ g, col }, { px, py }, trail) {
  if (trail.length <= 1) return;
  g.strokeStyle = col('--series-1'); g.lineWidth = 2;
  g.beginPath();
  trail.forEach((q, i) => (i ? g.lineTo(px(q.v), py(q.h)) : g.moveTo(px(q.v), py(q.h))));
  g.stroke();
}
function simdikiNokta({ g, col }, { px, py }, L, guvenli) {
  if (!(L.h * 1000 <= H_MAX)) {
    g.textAlign = 'left'; g.fillStyle = col('--text-muted');
    g.fillText('irtifa 3 km altına inince çizilir', KENAR.sol + 8, KENAR.ust + 16);
    return;
  }
  nokta(g, Math.max(px(L.vz * 1000), KENAR.sol + 5), py(L.h * 1000), col('--surface-1'), guvenli ? '#ffe0a3' : '#f87171');
}

export class ControlDraw {
  // tuvali ekran çözünürlüğüne getirip siler; col(ad): CSS renk değişkeni. Döner: { g, W, H, col } ya da (tuval görünmüyorsa) null
  canvas(cv) {
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return null;
    const dpr = window.devicePixelRatio || 1, w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    this.renkleriTazele();
    return { g, W, H, col: (ad) => this.renk(ad) };
  }
  // getComputedStyle stil hesabını zorlar: 1 sn önbellek
  renkleriTazele() {
    const now = performance.now();
    if (this._cs && now - this._csT <= 1000) return;
    this._cs = getComputedStyle(document.documentElement); this._cc = new Map(); this._csT = now;
  }
  renk(ad) {
    let v = this._cc.get(ad);
    if (v === undefined) { v = this._cs.getPropertyValue(ad).trim(); this._cc.set(ad, v); }
    return v;
  }
  draw() {
    const tel = this.tel, { yorunge, inis } = this.sections;
    if (!tel) return;
    if (!yorunge.hidden && yorunge.open) this.drawOrbit(tel);
    if (!inis.hidden && inis.open) this.drawPhase(tel);
  }
  drawOrbit(tel) {
    const C = this.canvas(this.orbitCv);
    if (!C) return;
    const o = tel.orbit, pts = yorungeNoktalari(o, tel.r, tel.R), veh = [tel.r * Math.cos(o.nu), tel.r * Math.sin(o.nu)];
    const olcek = yorungeOlcegi(pts, veh, tel.R, C.W, C.H);
    cismiCiz(C, olcek, tel);
    yoluCiz(C, olcek, tel, pts);
    apsisleriCiz(C, olcek, o);
    araciCiz(C, olcek, o, veh);
  }
  drawPhase(tel) {
    const L = tel.land, C = this.canvas(this.phaseCv);
    if (!C || !L) return;
    const olcek = fazOlcegi(L, this.trail, C.W, C.H), son = this.s.done && this.s.result;
    eksenleriCiz(C, olcek);
    durmaBolgesiniCiz(C.g, olcek, L.aNet * 1000);
    temasKutusunuCiz(C.g, olcek, L);
    iziCiz(C, olcek, this.trail);
    simdikiNokta(C, olcek, L, L.stopMargin >= 0 || !!(son && son.ok));             // yüzeyde duran araçta pay yuvarlama gürültüsüdür
  }
}
