// Saptırma sonucu, itki anı eğrisi: aynı Δv ile B-düzlemi kayması, önceden uyarı süresine göre (iki eksen logaritmik). Çizdiren: deflectuiresult.js.
import { fmt } from './format.js';
import { sig, kmEksen } from './labtext.js';
import { baslik, cizgi, nokta } from './deflectuidraw.js';

const YAZI = '#9aa3b2', R = 8, T = 24, B = 26;
// eksen aralıkları (onluk) ve veriden piksele dönüşüm; sol pay eksen yazılarının genişliğinden
function olcek(g, w, h, r) {
  const xs = r.sweep.map((q) => q.lead), ys = r.sweep.map((q) => q.shift).filter((v) => v > 0);
  const x0 = Math.log10(Math.min(...xs)), x1 = Math.log10(Math.max(...xs));
  const y0 = Math.floor(Math.log10(Math.min(...ys, r.b0.bE / 3))), y1 = Math.ceil(Math.log10(Math.max(...ys, r.b0.bE * 3)));
  const L = 8 + Math.max(...Array.from({ length: y1 - y0 + 1 }, (_, k) => g.measureText(kmEksen(10 ** (y0 + k))).width));
  return { L, x0, x1, y0, y1,
    X: (v) => L + (Math.log10(v) - x0) / (x1 - x0 || 1) * (w - L - R),
    Y: (v) => T + (1 - (Math.log10(Math.max(v, 1e-9)) - y0) / (y1 - y0 || 1)) * (h - T - B) };
}

// P: { g, w, h } (prepTuval), r: sonuç, p: onu veren ayarlar
export function drawSweep({ g, w, h }, r, p) {
  const o = olcek(g, w, h, r), { L, Y } = o, dv = sig(r.dvMps * 1000, 3);
  g.fillStyle = YAZI; baslik(g, `Aynı Δv (${dv} mm/s) ile kayma — itki anına göre`, `Δv ${dv} mm/s`, w);
  g.strokeStyle = '#262b34';
  for (let e = o.y0; e <= o.y1; e++) { const y = Y(10 ** e); cizgi(g, [L, y], [w - R, y]); g.fillText(kmEksen(10 ** e), 2, y + 4); }
  gunler(g, w, h, o);
  g.setLineDash([4, 4]); cizgi(g, [L, Y(r.b0.bE)], [w - R, Y(r.b0.bE)], '#e66767'); g.setLineDash([]);
  g.fillStyle = '#e66767'; g.fillText('bE', w - R - 16, Y(r.b0.bE) - 4);
  egri(g, r.sweep, o);
  buItki(g, r, p, o);
  const eksen = 'önceden uyarı süresi →';
  g.fillStyle = YAZI; g.fillText(eksen, w - R - 4 - g.measureText(eksen).width, h - B - 4);
}
// düşey ızgara: 1, 10, 100… gün; sığmayan yazı atlanır
function gunler(g, w, h, { x0, x1, X }) {
  let sonX = -Infinity;
  for (const d of [1, 10, 100, 1000, 10000]) {
    if (Math.log10(d) < x0 - 0.01 || Math.log10(d) > x1 + 0.01) continue;
    const x = X(d); cizgi(g, [x, T], [x, h - B]);
    const s = `${fmt(d, 0)} gün`, b = g.measureText(s).width, sol = Math.min(x - 12, w - b - 2);
    if (sol < sonX + 6) continue;
    g.fillText(s, sol, h - 8); sonX = sol + b;
  }
}
// sıfır kaymada (logaritmik eksende yeri yok) çizgi kesilir
function egri(g, sweep, { X, Y }) {
  g.strokeStyle = '#ffb36b'; g.lineWidth = 1.6; g.beginPath();
  let kalem = false;
  for (const q of sweep) {
    if (!(q.shift > 0)) { kalem = false; continue; }
    const x = X(q.lead), y = Y(q.shift);
    if (kalem) g.lineTo(x, y); else g.moveTo(x, y);
    kalem = true;
  }
  g.stroke(); g.lineWidth = 1;
}
// hesaplanan itki; sürekli itki başından sonuna yatay çizgi (eğri tek andaki itkinindir)
function buItki(g, r, p, { x0, X, Y }) {
  const dB = Math.hypot(r.dXi, r.dZeta);
  g.strokeStyle = '#ff8a3d';
  if (p.method !== 'kinetic') { g.lineWidth = 3; cizgi(g, [X(r.leadDays), Y(dB)], [X(Math.max(10 ** x0, r.leadDays - p.days)), Y(dB)]); g.lineWidth = 1; }
  nokta(g, [X(r.leadDays), Y(dB)], 4, '#ff8a3d');
}
