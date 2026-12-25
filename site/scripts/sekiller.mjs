// lookstar19'un ışık eğrisi şekil modelleri: LS19'un DAMIT paketindeki (web/models/ast/damit) her modeli doğrular, geçenleri JPL SBDB'nin katalog
// satırıyla birlikte site/data/damit.json'a yazar (/sb/<gösterim> sayfasındaki 3B model ve "3B şekil modeli olan" süzgeci). Doğrulama (lib/damit.js):
//   şekil  — geçerli köşe sıraları, hacim eşdeğeri yarıçap 1 ±%3, ağırlık merkezi merkezde
//   süre   — modelin dönme süresi JPL'ninkiyle ±%5 içinde (JPL'de yoksa p = 0: bağımsız olarak doğrulanmadı, sayfada yazar)
//   eksen  — cisim en kısa eksenine yakın dönüyor (eylemsizlik oranı ≥ 0,9)
//   kimlik — asteroit JPL'de var
// Kullanım (depo kökünden; paket inmiş olmalı: node tools/varliklar.mjs indir): node site/scripts/sekiller.mjs [paket klasörü]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { measure, reject, Q, kaynakYaz, adsUrl } from '../lib/damit.js';
import { partialDate } from '../lib/sbdb-live.js';
import { csv } from '../../tools/model/ortak.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(ROOT, 'site/data/damit.json');
const DIR = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'web/models/ast/damit');
const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library)' };
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'web/models/ast/damit/damit.json'), 'utf8')).m;
const num = (x) => (x == null || x === '' || !Number.isFinite(+x) ? null : +x), r3 = (x) => +x.toFixed(3);

const FIELDS = 'full_name,pdes,name,neo,pha,class,H,diameter,a,e,i,moid,first_obs,rot_per';
const ask = async (cd) => {
  const u = `https://ssd-api.jpl.nasa.gov/sbdb_query.api?${new URLSearchParams({ fields: FIELDS, 'sb-kind': 'a', 'sb-cdata': JSON.stringify(cd) })}`;
  for (let k = 1; ; k++) {
    try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(120_000) }), j = await r.json(); if (!r.ok || !Array.isArray(j.data) || j.data.length !== +j.count) throw new Error(`JPL ${r.status}`); return j; }
    catch (e) { if (k >= 3) throw e; await new Promise((s) => setTimeout(s, 3000 * k)); }
  }
};
const j = await ask({ OR: ['H|LE|13.6', 'rot_per|DF'] }), ix = Object.fromEntries(j.fields.map((k, i) => [k, i])), J = new Map(j.data.map((r) => [String(r[ix.pdes]).trim(), r]));

const shards = new Map(), rows = [], out = { geometry: [], period: [], spin: [], jpl: [] };
for (const [des, m] of Object.entries(idx)) {
  const [sh, off, nv, nf, lam, bet, P, , , eqd, cal, nc] = m, r = J.get(des);
  if (!r) { out.jpl.push(des); continue; }
  if (!shards.has(sh)) shards.set(sh, zlib.gunzipSync(fs.readFileSync(path.join(DIR, `damit_${String(sh).padStart(3, '0')}.bin.gz`))));
  const b = Uint8Array.from(shards.get(sh).subarray(off, off + (nv + nf) * 6)).buffer, v = Float64Array.from(new Int16Array(b, 0, nv * 3), (x) => x / Q), f = new Uint16Array(b, nv * 6, nf * 3);
  const g = measure(v, f), jp = num(r[ix.rot_per]), why = reject(g, P, jp);
  if (why) { out[why].push(des); continue; }
  const D = num(r[ix.diameter]);
  rows.push([des, r[ix.name] || null, String(r[ix.full_name]).trim(), (r[ix.neo] === 'Y' ? 1 : 0) + (r[ix.pha] === 'Y' ? 2 : 0), r[ix.class], num(r[ix.H]), D, num(r[ix.a]), num(r[ix.e]), num(r[ix.i]), num(r[ix.moid]), partialDate(r[ix.first_obs]),
    r3(lam), r3(bet), P, g.ext.map(r3), nf, nc ? 1 : 0, jp == null ? 0 : 1, D == null && cal && eqd ? eqd : null]);
}
const n = Object.fromEntries(Object.entries(out).map(([k, a]) => [k, a.length])), total = Object.keys(idx).length;
if (rows.length < total * 0.8) { console.error(`sekiller: ${total} modelden yalnız ${rows.length} geçti (${JSON.stringify(n)}); veri yazılmadı`); process.exit(1); }
const cols = ['des', 'name', 'full', 'flags', 'cls', 'H', 'D', 'a', 'e', 'i', 'moid', 'first', 'lam', 'bet', 'P', 'ext', 'tris', 'nc', 'p', 'Dm'];
fs.writeFileSync(OUT, `{"retrieved":"${new Date().toISOString().slice(0, 10)}","source":"DAMIT (CC BY 4.0) + JPL SBDB","total":${total},"rejected":${JSON.stringify(n)},"cols":${JSON.stringify(cols)},"rows":[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`);
console.log(`${total} DAMIT modeli: ${rows.length} geçti; elenen: şekil ${n.geometry}, dönme süresi ${n.period}, dönme ekseni ${n.spin}, JPL'de yok ${n.jpl}. Süresi JPL'de olmayan ${rows.filter((r) => !r[18]).length}, çapı olmayan ${rows.filter((r) => r[6] == null && r[19] == null).length}.`);

// her modelin yayını (DAMIT'in iki küçük tablosu, ~0,4 MB); alınamazsa eskisi kalır
{
  const kp = path.join(ROOT, 'site/data/damit-kaynak.json'), K = JSON.parse(fs.readFileSync(kp, 'utf8'));
  const tablo = async (ad) => { const r = await fetch(`https://damit.cuni.cz/projects/damit/exports/table/${ad}`, { headers: UA, signal: AbortSignal.timeout(120_000) }); if (!r.ok) throw new Error(`DAMIT ${ad} ${r.status}`); return csv((await r.text()).replace(/^\uFEFF/, '')); };
  try {
    const R = new Map((await tablo('references')).map((r) => [r.id, r])), B = await tablo('asteroid_models_references'), M = new Map(), refs = [], ix = new Map();
    if (R.size < 300 || B.length < 5000) throw new Error('DAMIT yayın tablosu eksik');
    for (const b of B) { if (!M.has(b.asteroid_model_id)) M.set(b.asteroid_model_id, []); M.get(b.asteroid_model_id).push(b.reference_id); }
    for (const v of Object.values(K.m)) {
      const L = [];
      for (const id of M.get(String(v[0])) || []) {
        const r = R.get(id), u = r && adsUrl(r.url); if (!u) continue;
        const ad = `${r.author_short} (${r.year})`, k = `${ad}|${u}`; if (!ix.has(k)) { ix.set(k, refs.length); refs.push([ad, u]); }
        if (!L.includes(ix.get(k))) L.push(ix.get(k));
      }
      v.length = 1; if (L.length) v.push(L);
    }
    fs.writeFileSync(kp, kaynakYaz({ refs, m: K.m }));
    console.log(`kaynak: ${Object.keys(K.m).length} model sayfası, ${Object.values(K.m).filter((v) => v[1]).length} asteroidin yayını (${refs.length} yayın)`);
  } catch (e) { console.log(`kaynak: yayınlar yenilenemedi (${e.message}); eskisi kaldı`); }
}
