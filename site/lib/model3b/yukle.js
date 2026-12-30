// Model yükleyici: sıraya koyar (en çok dört dosya birden; önceliği yüksek olan önce), indirir, iş parçacığında çözdürür (glb.js).
//  - Susan bağlantı: 20 sn hiç bayt gelmezse istek kesilir. Ağ hatası, zaman aşımı ve 5xx iki kez daha denenir; 4xx ve bozuk dosya denenmez.
//  - iptal (AbortSignal): sıradaki ya da inen iş hemen bırakılır. İş parçacığı kurulamazsa çözme ana iş parçacığında yapılır.
// Sınama: test_model3b.js.
import { glbCoz } from './glb.js';
import { normalOnar } from './onar.js';

export const AYAR = { ayni: 4, susma: 20e3, aralik: [1e3, 4e3] };
const bekle = (ms, iptal) => new Promise((ok, no) => { const z = setTimeout(ok, ms); if (iptal) iptal.addEventListener('abort', () => { clearTimeout(z); no(iptal.reason); }, { once: true }); });

async function birKez(yol, iptal) {
  const K = new AbortController(), kes = () => K.abort(iptal.reason); let z; const kur = () => { clearTimeout(z); z = setTimeout(() => K.abort(new Error('sunucu yanıt vermiyor')), AYAR.susma); };
  if (iptal) { iptal.throwIfAborted(); iptal.addEventListener('abort', kes); }
  try {
    kur(); const r = await fetch(yol, { signal: K.signal });
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { kalici: r.status < 500 && r.status !== 408 && r.status !== 429 });
    if (!r.body) return await r.arrayBuffer();
    const P = [], o = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await o.read(); if (done) break; kur(); P.push(value); n += value.length; }
    const U = new Uint8Array(n); let k = 0; for (const p of P) { U.set(p, k); k += p.length; } return U.buffer;
  } catch (e) { throw K.signal.aborted ? K.signal.reason : e; } finally { clearTimeout(z); if (iptal) iptal.removeEventListener('abort', kes); }
}
export async function indir(yol, iptal) {
  for (let n = 0; ; n++) try { return await birKez(yol, iptal); } catch (e) {
    if (e.kalici || (iptal && iptal.aborted) || n >= AYAR.aralik.length) throw e;
    await bekle(AYAR.aralik[n], iptal);
  }
}

const burada = async (buf, secenek) => normalOnar(await glbCoz(buf, secenek));
let isci, no = 0; const soru = new Map();
function isciAl() {
  if (isci !== undefined) return isci;
  try { isci = new Worker(new URL('./isci.js', import.meta.url), { type: 'module' }); } catch { return (isci = null); }
  isci.onmessage = ({ data: d }) => { const s = soru.get(d.no); soru.delete(d.no); if (!s) return; if (d.hata) s.no(new Error(d.hata)); else s.ok(d.model); };
  isci.onerror = () => { isci = null; for (const s of soru.values()) s.yedek(); soru.clear(); };       // kurulamadı ya da belleği yetmedi
  return isci;
}
export function coz(buf, secenek) {
  const w = isciAl(); if (!w) return burada(buf, secenek);
  return new Promise((ok, hata) => {                                         // dosya kopyalanır (taşınmaz): iş parçacığı çökerse aynı dosya burada çözülür
    const n = ++no; soru.set(n, { ok, no: hata, yedek: () => burada(buf, secenek).then(ok, hata) }); w.postMessage({ no: n, buf, secenek });
  });
}

const sira = []; let calisan = 0;
function ilerle() {
  while (calisan < AYAR.ayni && sira.length) {
    sira.sort((a, b) => b.oncelik - a.oncelik); const s = sira.shift(); if (s.iptal && s.iptal.aborted) { s.no(s.iptal.reason); continue; }
    calisan++; s.is().then(s.ok, s.no).finally(() => { calisan--; ilerle(); });
  }
}
const siraya = (is, oncelik, iptal) => new Promise((ok, no) => { sira.push({ is, oncelik, iptal, ok, no }); ilerle(); });
// Dönen model { J, B, G } (glb.js). secenek: { butceMB, azami }; cozucu: GLB olmayan dosya için (buf → model)
export const modelYukle = (yol, { oncelik = 0, iptal = null, secenek = {}, cozucu = coz } = {}) => siraya(async () => cozucu(await indir(yol, iptal), secenek), oncelik, iptal);
