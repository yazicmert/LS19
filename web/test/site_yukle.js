// site/lib modüllerini Node'da çalıştırmak için yükleyici: "@/…" takma adı, uzantısız yollar ve JSON içe aktarma (Next bunları derlemede çözer).
// LS19_SITE: başka bir site kopyasını sınamak için kök (eski sürümle karşılaştırma)
import { registerHooks } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SITE = process.env.LS19_SITE || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site');
registerHooks({
  resolve(spec, ctx, next) {
    let p = null;
    if (spec.startsWith('@/')) p = path.join(SITE, spec.slice(2));
    else if (/^\.\.?\//.test(spec) && ctx.parentURL && ctx.parentURL.startsWith('file:')) p = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
    if (!p || !p.startsWith(SITE)) return next(spec, ctx);
    const f = [p, `${p}.js`].find((x) => fs.existsSync(x) && fs.statSync(x).isFile());
    return f ? { url: pathToFileURL(f).href, shortCircuit: true, format: f.endsWith('.json') ? 'json-modul' : undefined } : next(spec, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith('.json')) return next(url, ctx);
    return { format: 'module', shortCircuit: true, source: `export default ${fs.readFileSync(fileURLToPath(url), 'utf8')};` };
  },
});
export const al = (p) => import(pathToFileURL(path.join(SITE, p)).href);
export const oku = (p) => fs.readFileSync(path.join(SITE, p), 'utf8');
