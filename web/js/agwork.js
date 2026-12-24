// STL / OBJ çözümü iş parçacığında (agcoz.js; usermodel.js açar). { buf, bicim } → { ok, ag } ya da { ok: false, hata }
import { agCoz } from './agcoz.js';
self.onmessage = (e) => {
  try { const ag = agCoz(e.data.buf, e.data.bicim); self.postMessage({ ok: true, ag }, [ag.konum.buffer, ag.normal.buffer, ...(ag.renk ? [ag.renk.buffer] : [])]); }
  catch (err) { self.postMessage({ ok: false, hata: String((err && err.message) || err) }); }
};
