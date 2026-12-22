// İstemcisi kopan istek (sayfa yenilendi, sekme kapandı). Cloudflare o isteğin bağlamını yok eder: waitUntil'e verilmeyen sözleri hiç çözülmez,
// zamanlayıcıları durur. Yalıtımdaki öteki istekler bundan etkilenmemeli. `wrangler pages dev` ve `wrangler dev` araya kendi vekillerini koyar ve
// kopmayı işleve iletmez; bu yüzden workerd burada doğrudan çalıştırılır. Bağlamın bitmesi, x-kop başlığıyla yanıtı erken bitirerek üretilir.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const BURASI = path.dirname(fileURLToPath(import.meta.url)), SRC = path.resolve(BURASI, '../src/yonlendir.js'), bekle = (ms) => new Promise((z) => setTimeout(z, ms));
const dinle = (f) => new Promise((c) => { const s = http.createServer(f); s.listen(0, '127.0.0.1', () => c(s)); }), kapi = (s) => s.address().port;

// Cache API'nin yerine: workerd önbellek işlemlerini HTTP olarak dışarı sorar (GET / PUT, gövdede ham yanıt)
function onbellekSunucusu() {
  const depo = new Map();
  return dinle((q, s) => {
    const a = []; q.on('data', (d) => a.push(d)); q.on('end', () => {
      const key = q.headers.host + q.url;
      if (q.method === 'PUT') { const b = Buffer.concat(a), i = b.indexOf('\r\n\r\n'); depo.set(key, { h: b.subarray(0, i).toString('latin1').split('\r\n').slice(1), b: b.subarray(i + 4) }); s.writeHead(204); s.end(); return; }
      const e = q.method === 'GET' && depo.get(key); if (!e) { s.writeHead(504, { 'cf-cache-status': 'MISS' }); s.end(); return; }
      const h = { 'cf-cache-status': 'HIT' }; let b = e.b;
      for (const l of e.h) { const j = l.indexOf(':'); h[l.slice(0, j).toLowerCase()] = l.slice(j + 1).trim(); }
      if (h['transfer-encoding']) { delete h['transfer-encoding']; const o = []; for (let p = 0; ;) { const x = b.indexOf('\r\n', p), n = parseInt(b.subarray(p, x).toString(), 16); if (!n) break; o.push(b.subarray(x + 2, x + 2 + n)); p = x + n + 4; } b = Buffer.concat(o); }
      s.writeHead(200, { ...h, 'content-length': b.length }); s.end(b);
    });
  });
}

export async function kopanIstemci(check, tmp) {
  const rq = createRequire(import.meta.url), workerd = rq('workerd').default, esbuild = rq('esbuild'), istek = [];
  const kaynak = await dinle((q, s) => { istek.push(q.url); setTimeout(() => { s.writeHead(200, { 'content-type': 'application/json' }); s.end(q.url.includes('celestrak') ? '[{"OBJECT_NAME":"A","NORAD_CAT_ID":5}]' : '{"object":{"des":"1"}}'); }, 800); });
  const onb = await onbellekSunucusu(), bos = await dinle(() => {}), port = kapi(bos); await new Promise((z) => bos.close(z));
  const d = path.join(tmp, 'kopan'); fs.mkdirSync(d, { recursive: true });
  await esbuild.build({ stdin: { contents: `import { yonlendir } from ${JSON.stringify(SRC)};
    export default { fetch(request, env, ctx) { const kop = Number(request.headers.get('x-kop')), y = yonlendir({ request, env, waitUntil: (p) => { if (!env.BEKLETMEZ) ctx.waitUntil(p); } });
      return kop ? Promise.race([y, new Promise((z) => setTimeout(() => z(new Response('koptu')), kop))]) : y; } }`, resolveDir: BURASI, loader: 'js' }, bundle: true, format: 'esm', outfile: path.join(d, 'w.mjs'), logLevel: 'error' });
  // BEKLETMEZ: waitUntil hiç işlemez. En kötü durum (Cloudflare waitUntil'i de en çok 30 sn tutar): düzen yine de kilitlenmemeli
  const isci = (ad, ek) => `const ${ad} :Workerd.Worker = ( modules=[(name="w.mjs", esModule=embed "w.mjs")], compatibilityDate="2026-12-01", globalOutbound="net", cacheApiOutbound="onb",
  bindings=[(name="LS19_TEST_UPSTREAM", text="http://127.0.0.1:${kapi(kaynak)}/")${ek}] );`;
  fs.writeFileSync(path.join(d, 'c.capnp'), `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = ( services = [(name="a", worker = .a), (name="b", worker = .b), (name="net", network=(allow=["private", "local"])), (name="onb", external=(address="127.0.0.1:${kapi(onb)}", http=()))],
  sockets = [(name="a", address="127.0.0.1:${port}", http=(), service="a"), (name="b", address="127.0.0.1:${port + 1}", http=(), service="b")] );
${isci('a', '')}
${isci('b', ', (name="BEKLETMEZ", text="1")')}
`);
  const gunluk = [], w = spawn(workerd, ['serve', path.join(d, 'c.capnp')], { stdio: ['ignore', 'pipe', 'pipe'] }); for (const s of [w.stdout, w.stderr]) s.on('data', (x) => gunluk.push(String(x)));
  try {
    const dene = async (kok, ad, onek) => {
      let hazir = false; for (let i = 0; i < 50 && !hazir; i++) { await bekle(100); try { hazir = (await fetch(kok + '/api/surum')).ok; } catch (e) { hazir = false; } }
      if (!hazir) { check('kopan istemci: workerd açıldı', false, gunluk.join('').slice(-300)); return; }
      const al = async (p) => { const t = Date.now(); try { const r = await fetch(kok + p, { signal: AbortSignal.timeout(20000) }); await r.arrayBuffer(); return { s: r.status, ms: Date.now() - t }; } catch (e) { return { s: 0, ms: Date.now() - t }; } };
      const kopar = async (p, ms) => { const r = await fetch(kok + p, { headers: { 'x-kop': String(ms) } }); return r.text(); }, sb = (n) => '/api/sbdb?des=' + onek + n, iyi = (r, ms = 9000) => r.s === 200 && r.ms < ms;
      const ilk = al(sb(1)); await bekle(100); const k = await kopar(sb(2), 200); await ilk; const a = await al(sb(3));
      check(`kopan istemci (${ad}): sırada beklerken kopan istek JPL sırasını kilitlemez`, k === 'koptu' && iyi(a), JSON.stringify([k, a]));
      await kopar(sb(4), 200); const b = await al(sb(5));
      check(`kopan istemci (${ad}): JPL yanıtını beklerken kopan istek sırayı kapatmaz`, iyi(b), JSON.stringify(b));
      const uzun = al(sb(10)); await bekle(100); await Promise.all(Array.from({ length: 8 }, (_, i) => kopar(sb(11 + i), 200))); await uzun; await bekle(3500); const c = await al(sb(30));
      check(`kopan istemci (${ad}): 8 kopmuş bekleyen sırayı doldurmaz`, iyi(c, 15000), JSON.stringify(c));
      await kopar(sb(40), 200); const e = await al(sb(40));
      check(`kopan istemci (${ad}): aynı kaydı isteyen sonraki istek yanıt alır`, iyi(e), JSON.stringify(e));
      const grup = ad === 'waitUntil' ? 'beidou' : 'galileo'; await kopar('/api/gp?group=' + grup, 200); const f = await al('/api/gp?group=' + grup);
      check(`kopan istemci (${ad}): aynı listeyi isteyen sonraki istek yanıt alır (akışlı)`, iyi(f), JSON.stringify(f));
    };
    await Promise.all([dene(`http://127.0.0.1:${port}`, 'waitUntil', '1'), dene(`http://127.0.0.1:${port + 1}`, 'waitUntil yok', '2')]);
  } finally { w.kill('SIGKILL'); for (const s of [kaynak, onb]) { s.closeAllConnections(); s.close(); } }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'ls19-kop-')); let n = 0;
  await kopanIstemci((ad, ok, e) => { console.log(`${ok ? '✓' : '✗'} ${ad}${ok ? '' : ' — ' + e}`); if (!ok) n++; }, t); fs.rmSync(t, { recursive: true, force: true }); process.exit(n ? 1 : 0);
}
