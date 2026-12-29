// Kendi uydum: STEP / IGES (CAD) → üçgen ağ. Ayrı iş parçacığında (klasik worker) çalışır: büyük montajlar sayfayı dondurmasın.
// Dönüştürücü: occt-import-js (OpenCascade, WebAssembly; LGPL-2.1) — web/lib/occt/ (tools/occt_kopyala.mjs). Yalnız bu worker açılınca indirilir.
// Giriş: { bicim: 'step' | 'iges', buf: ArrayBuffer }. Çıkış: { ok, parca: [{ renk | null, konum, normal, indis }] } (renk başına tek ağ) ya da { ok: false, hata }.
// İnceltme: sınır kutusuna göre (model birimi önemsiz; sahnede gerçek boya ölçeklenir).
const KOK = new URL('../../lib/occt/', self.location.href).href;
let occt = null;
self.onmessage = async (ev) => {
  try {
    if (!occt) {
      self.importScripts(KOK + 'occt-import-js.js');
      occt = await self.occtimportjs({ locateFile: (p) => KOK + p });
    }
    const { bicim, buf } = ev.data;
    const r = occt.ReadFile(bicim === 'iges' ? 'iges' : 'step', new Uint8Array(buf), { linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.0015, angularDeflection: 0.35 });
    if (!r || !r.success) { self.postMessage({ ok: false, hata: 'cad' }); return; }
    const parca = renkGrupla(r.meshes || []);
    self.postMessage({ ok: true, parca }, parca.flatMap((p) => [p.konum.buffer, p.normal.buffer, p.indis.buffer]));
  } catch (e) {
    self.postMessage({ ok: false, hata: String((e && e.message) || e).includes('occtimportjs') ? 'occt' : 'cad' });
  }
};
// Montajın bütün parçaları renge göre tek ağda: parça rengi ya da yüz rengi (BREP yüz aralıkları). Yüzleri ayrı renkli bir montaj binlerce çizim çağrısı yerine renk sayısı kadarla çizilir.
function renkGrupla(meshes) {
  const G = new Map(), al = (c) => { const k = c ? c.join() : ''; if (!G.has(k)) G.set(k, { renk: c || null, tri: 0, liste: [] }); return G.get(k); };
  for (const m of meshes) {
    const ix = m.index.array, n = Math.floor(ix.length / 3), kendi = m.color || null, yuz = (m.brep_faces || []).filter((f) => f.color).sort((a, b) => a.first - b.first);
    const ekle = (a, b, c) => { b = Math.min(b, n); if (b > a) { const g = al(c); g.liste.push({ m, a, b }); g.tri += b - a; } };
    let son = 0; for (const f of yuz) { ekle(son, f.first, kendi); ekle(Math.max(son, f.first), f.last + 1, f.color); son = Math.max(son, f.last + 1); }
    ekle(son, n, kendi);
  }
  return [...G.values()].map(({ renk, tri, liste }) => {
    const indis = new Uint32Array(tri * 3), konum = [], normal = []; let o = 0, sonM = null, yeni = null;
    for (const { m, a, b } of liste) {
      const P = m.attributes.position.array, N = m.attributes.normal && m.attributes.normal.array.length === P.length ? m.attributes.normal.array : yuzNormali(m), ix = m.index.array;
      if (m !== sonM) { sonM = m; yeni = new Map(); }                               // köşe → bu renkteki ağdaki sırası (yalnız kullanılan köşeler taşınır)
      for (let i = 3 * a; i < 3 * b; i++) {
        const v = ix[i]; let y = yeni.get(v);
        if (y === undefined) { y = konum.length / 3; yeni.set(v, y); konum.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); normal.push(N[3 * v], N[3 * v + 1], N[3 * v + 2]); }
        indis[o++] = y;
      }
    }
    return { renk, konum: new Float32Array(konum), normal: new Float32Array(normal), indis };
  });
}
// dönüştürücü normal vermediyse: komşu üçgenlerin alan ağırlıklı ortalaması
function yuzNormali(m) {
  if (m.yn) return m.yn;
  const P = m.attributes.position.array, ix = m.index.array, N = m.yn = new Float64Array(P.length);
  for (let i = 0; i + 2 < ix.length; i += 3) {
    const a = 3 * ix[i], b = 3 * ix[i + 1], c = 3 * ix[i + 2], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), w = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += n[k];
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}
