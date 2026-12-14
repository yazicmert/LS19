// Uydu bozunma iş parçacığı (Laboratuvar › Çarpma riski): tüm GP kataloğunun yeniden giriş tahmini (decayhist.js decayOf → impact.js assessSat).
// ~17.000 cisim, cisim başına ~1 ms: ana iş parçacığında 12 ms'lik dilimlerle ~20 sn sürüyor, çizim kareleriyle yarışıyordu (yazılım çiziminde dakikalar).
// Duraklatıldığında yeni ileti bekler; ana iş parçacığı yalnız sonucu alır. Geçmiş özeti ve F10.7 tablosu burada ayrıca yüklenir (tarayıcı önbelleğinden).
//   iste: { cmd: 'warm' } (erken kurulum) · { cmd: 'run', id, n, cols, now } (gpdata.js packOmm: impact.js SAT_FIELDS alanları sütun sütun)  →  { type: 'progress', id, i, n } … { type: 'done', id, out: [{ h, r }…] (omm sırasıyla), ms }
// Yeni bir istek (yeni katalog) süreni bırakır: dilimler arasında sıra numarasına bakılır.
import { loadHist, decayOf } from './decayhist.js';
import { unpackOmm } from './gpdata.js';

let current = null;
function resume(job) {
  job.paused = false;
  job.wake?.();
  job.wake = null;
}
globalThis.onmessage = async ({ data: d }) => {
  if (d.cmd === 'warm') { await loadHist(); return; }
  if (d.cmd !== 'run') {
    if (!current || current.id !== d.id) return;
    if (d.cmd === 'pause') current.paused = true;
    if (d.cmd === 'resume') resume(current);
    if (d.cmd === 'cancel') { resume(current); current = null; }
    return;
  }
  if (current) resume(current);
  const { id, now } = d, job = current = { id, paused: false };
  try {
    await loadHist();
    if (current !== job) return;
    const omm = unpackOmm(d), n = omm.length, out = new Array(n);
    let ms = 0, i = 0, last = 0;
    while (i < n) {
      while (job.paused) await new Promise((wake) => { job.wake = wake; });
      if (current !== job) return;
      const start = performance.now(), end = Math.min(i + 64, n);
      for (; i < end; i++) {
        const { h, r } = decayOf(omm[i], now, false);
        out[i] = { h, r };
      }
      ms += performance.now() - start;
      if (i - last >= 500) { last = i; postMessage({ type: 'progress', id, i, n }); }
      if (i < n) await new Promise((r) => setTimeout(r, 0));
    }
    postMessage({ type: 'done', id, out, ms });
  } catch (err) {
    if (current === job) postMessage({ type: 'error', id, error: String(err) });
  } finally {
    if (current === job) current = null;
  }
};
