#!/usr/bin/env node
// lookstar19 smoke and load test. No dependencies (Node >= 20).
//
//   node smoke.mjs [--base http://127.0.0.1:3000] [--sample 200] [--concurrency 4] [--seed 1] [--host lookstar19.org]
//                  [--no-live] [--no-sat] [--json]
//
// 1. Fixed checks: both languages, every section index, API routes, static assets (GLB models, model decoder chunk,
//    textures), redirects, 404s and security headers.
// 2. A deterministic random sample of URLs from /sitemap.xml (detail pages are rendered on first visit, then served from ISR).
// Exits 1 if any fixed check fails or if more than 2 % of sampled pages return 5xx.
// --no-live skips URLs that call third-party APIs on first render (JPL SBDB /sb/, LL2 /launches/<id>) so a load test
// does not spend the providers' rate limits. --no-sat skips the satellite API checks (they need LS19_VERI_TOKEN and the
// private CelesTrak mirror; CI runs them only when the secret is configured).
const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => {
  if (x.startsWith('--')) a.push([x.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return a;
}, []));
const BASE = String(args.base || 'http://127.0.0.1:3000').replace(/\/$/, '');
const SAMPLE = Number(args.sample ?? 60), CONC = Math.max(1, Number(args.concurrency ?? 4)), SEED = Number(args.seed ?? 1);
const HOST = args.host && args.host !== true ? String(args.host) : null;
const headers = { 'User-Agent': 'lookstar19-smoke/1.0', ...(HOST ? { Host: HOST, 'X-Forwarded-Proto': 'https' } : {}) };

const results = [];
// reason carried by a JSON error body ({"error": "GP 404"}): without it a 502 in the CI log does not say what failed upstream
const reason = (b) => { try { const e = JSON.parse(b.toString()).error; return typeof e === 'string' && e ? `: ${e.slice(0, 120)}` : ''; } catch { return ''; } };
async function hit(path, { expect = [200], check, redirect = 'manual', timeout = 60_000 } = {}) {
  const t = performance.now();
  let status = 0, err = null, body = null, res = null;
  try {
    res = await fetch(BASE + path, { headers, redirect, signal: AbortSignal.timeout(timeout) });
    status = res.status;
    body = Buffer.from(await res.arrayBuffer());
    if (expect.includes(status) && check) { const m = check(res, body); if (m !== true) err = m || 'check failed'; }
    else if (!expect.includes(status)) err = `HTTP ${status} (expected ${expect.join('/')})${reason(body)}`;
  } catch (e) { err = String(e.cause?.code || e.name || e.message); }
  const r = { path, status, ms: Math.round(performance.now() - t), bytes: body ? body.length : 0, err };
  results.push(r);
  return { ...r, res, body };
}
const html = (needle) => (res, b) => (/text\/html/.test(res.headers.get('content-type') || '') && (!needle || b.toString().includes(needle))) || `not html${needle ? ` containing ${needle}` : ''}`;
const json = (pred) => (res, b) => { try { const j = JSON.parse(b.toString()); return pred ? pred(j) || 'unexpected JSON' : true; } catch { return 'invalid JSON'; } };
const glb = (res, b) => (b.length > 1000 && b.subarray(0, 4).toString() === 'glTF') || 'not a GLB';

const fixed = [];
const F = (path, o) => fixed.push([path, o]);
// languages and section indexes
for (const l of ['en', 'tr']) {
  F(`/${l}`, { check: html(`lang="${l}"`) });
  for (const s of ['launches', 'launches/sites', 'missions', 'missions/today', 'missions/programs', 'missions/stats', 'asteroids', 'satellites',
    'satellites/stats', 'planets', 'planets/craft', 'planets/small-bodies', 'rockets', 'astronauts', 'sources']) F(`/${l}/${s}`, { check: html() });
  F(`/${l}/planets/mars`, { check: html() });
  F(`/${l}/asteroids/bennu`, { check: html() });
  F(`/${l}/missions/1958-eta`, { check: html() });
}
F('/', { expect: [307, 308] });
F('/en/asteroids/all', { expect: [308] });
F('/en/this-page-does-not-exist', { expect: [404] });
F('/robots.txt', { check: (r, b) => /User-Agent/i.test(b.toString()) || 'robots' });
F('/sitemap.xml', { check: (r, b) => b.toString().includes('<urlset') || 'sitemap' });
F('/search.json', { check: json((j) => j && typeof j === 'object') });
// APIs: missions (bundled data), satellites (private CelesTrak mirror via LS19_VERI_TOKEN), small bodies (JPL, live)
F('/api/missions?find=apollo', { check: json((j) => Array.isArray(j.rows) && j.rows.length > 0) });
F('/api/missions?q=apollo&page=0&f=1', { check: json((j) => Array.isArray(j.rows)) });
if (!args['no-sat']) {
  F('/api/sat?find=iss', { check: json((j) => Array.isArray(j.rows)) });
  F('/api/sat?regime=GEO&page=0', { check: json((j) => Array.isArray(j.rows) && j.rows.length > 0) });
}
if (!args['no-live']) F('/api/sb?find=apo', { check: json((j) => Array.isArray(j.rows)) });

async function main() {
  // security headers on a page
  const home = await hit('/en', { check: (r) => { const c = r.headers.get('content-security-policy') || ''; return (c.includes("script-src 'self'") && !c.includes('unsafe-eval')) || 'CSP missing, or allows eval/WebAssembly'; } });
  results.pop(); results.push({ ...home, path: '/en [headers]' });
  for (const [p, o] of fixed) await hit(p, o);

  // static assets referenced by real pages: GLB models, a texture, and the client chunks (the model decoder, site/lib/model3b/cozucu.js, is plain JavaScript)
  const page = await hit('/en/asteroids/bennu', { check: html() });
  // the decoder may sit behind a dynamic import: follow chunk references found inside the page's chunks (two levels, bounded)
  const refs = (txt) => (txt.match(/(?:\/_next\/)?static\/chunks\/[\w.~-]+\.js/g) || []).map((c) => (c.startsWith('/') ? c : `/_next/${c}`));
  const seen = new Set(), queue = refs(page.body?.toString() || '');
  let decoder = null;
  for (let depth = 0; depth < 2 && queue.length && !decoder; depth++) {
    const level = [...new Set(queue.splice(0))].filter((c) => !seen.has(c)).slice(0, 120);
    for (const c of level) {
      seen.add(c);
      const r = await hit(c, { check: (res) => /javascript/.test(res.headers.get('content-type') || '') || 'not js' });
      const txt = r.body ? r.body.toString() : '';
      if (txt.includes('EXT_meshopt_compression')) { decoder = c; break; }
      queue.push(...refs(txt));
    }
  }
  results.push({ path: '[model decoder chunk present]', status: decoder ? 200 : 0, ms: 0, bytes: 0, err: decoder ? null : 'no chunk contains the meshopt decoder' });
  await hit('/models/ast/bennu.glb', { check: glb });
  await hit('/models/sat/iss.glb', { check: glb });
  await hit('/tex/mars.webp', { check: (r, b) => (b.length > 10_000 && /image\//.test(r.headers.get('content-type') || '')) || 'not an image' });
  await hit('/models/craft/apollo_lm.glb', { check: glb });

  const fixedFail = results.filter((r) => r.err);

  // sitemap sample
  const sm = await hit('/sitemap.xml');
  let urls = [...(sm.body?.toString() || '').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  if (args['no-live']) urls = urls.filter((u) => !/\/sb\/|\/launches\/[0-9a-f]{8}-/.test(u));
  let s = SEED >>> 0 || 1; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = urls.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [urls[i], urls[j]] = [urls[j], urls[i]]; }
  const sample = urls.slice(0, SAMPLE), before = results.length, t0 = performance.now();
  let next = 0;
  await Promise.all(Array.from({ length: CONC }, async () => { while (next < sample.length) await hit(sample[next++], { expect: [200, 307, 308, 404] }); }));
  const sampled = results.slice(before), secs = (performance.now() - t0) / 1000;
  const lat = sampled.map((r) => r.ms).sort((a, b) => a - b), pct = (p) => lat.length ? lat[Math.min(lat.length - 1, Math.floor(p * lat.length))] : 0;
  const by = sampled.reduce((m, r) => ((m[r.status] = (m[r.status] || 0) + 1), m), {});
  const fivexx = sampled.filter((r) => r.status >= 500 || r.status === 0).length;

  const summary = {
    base: BASE, fixed: { total: results.length - sampled.length - 1, failed: fixedFail.length },
    sample: { urls: sampled.length, of: urls.length, concurrency: CONC, seconds: +secs.toFixed(1), rps: +(sampled.length / secs).toFixed(1), status: by, p50: pct(0.5), p95: pct(0.95), max: lat.at(-1) || 0 },
  };
  if (args.json) console.log(JSON.stringify({ summary, failures: results.filter((r) => r.err) }, null, 1));
  else {
    for (const r of fixedFail) console.log(`FAIL ${r.path}: ${r.err}`);
    for (const r of sampled.filter((x) => x.status >= 500 || x.status === 0).slice(0, 20)) console.log(`5xx  ${r.path}: ${r.err}`);
    console.log(`fixed checks: ${summary.fixed.total - summary.fixed.failed}/${summary.fixed.total} passed`);
    console.log(`sample: ${sampled.length} of ${urls.length} sitemap URLs, concurrency ${CONC}, ${summary.sample.seconds}s (${summary.sample.rps} req/s)`);
    console.log(`        status ${JSON.stringify(by)}; latency p50 ${summary.sample.p50} ms, p95 ${summary.sample.p95} ms, max ${summary.sample.max} ms`);
  }
  process.exit(fixedFail.length || fivexx > Math.max(1, sampled.length * 0.02) ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
