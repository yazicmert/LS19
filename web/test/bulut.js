// Testlerin ortak bulut vekili: Cloudflare işlevini (deploy/cloudflare/src) ve veri yayımlayıcısını Node'da çalıştırır; ağ, çağıranın globalThis.fetch taklididir.
// Kullananlar: test_api.js, test_vekil.js, tools/lab_deneme.mjs. Gerçek çalışma zamanı (workerd): deploy/cloudflare/test/run.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { yonlendir } from '../../deploy/cloudflare/src/yonlendir.js';
import { yayimla } from '../../deploy/cloudflare/veri/yayimla.mjs';
export { bellekTemizle } from '../../deploy/cloudflare/src/onbellek.js';

// yol: '/api/gp?group=active' → { s: durum, h: başlıklar, buf: açılmış gövde, j: JSON (değilse null) }
export async function bulut(yol, env = {}) {
  const r = await yonlendir({ request: new Request('https://ls19.example' + yol), env });
  let buf = Buffer.from(await r.arrayBuffer());
  if (r.headers.get('content-encoding') === 'gzip') buf = gunzipSync(buf);
  let j = null; try { j = JSON.parse(buf); } catch (e) { /* JSON değil */ }
  return { s: r.status, h: r.headers, buf, j };
}
// Hazır kümeler ("cf-veri" Release'i) o anki fetch taklidinden üretilir → (adres) => Response ya da null
export async function hazirVeri(kumeler) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ls19-hazir-'));
  try {
    const r = await yayimla(d, { kumeler, log: () => {} }); if (r.eksik.length) throw new Error('hazır veri eksik: ' + r.eksik.join());
    const dosya = new Map(fs.readdirSync(d).map((f) => [f, fs.readFileSync(path.join(d, f))]));
    return (url) => { const u = String(url), f = dosya.get(u.slice(u.lastIndexOf('/') + 1)); return f && u.includes('/cf-veri/') ? new Response(f) : null; };
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}
